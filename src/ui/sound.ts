// Atmosphere: every sound is synthesized live with Web Audio (no audio files to load).
// Ambience beds (sea caves, windy night), creature cries, stings, bells, water, heartbeat.

type Ambience = 'menu' | 'caves' | null

const KEY = 'ark.sound'
let enabled = (() => {
	try {
		return localStorage.getItem(KEY) !== 'off'
	} catch {
		return true
	}
})()
const listeners = new Set<(on: boolean) => void>()

let ctx: AudioContext | null = null
let master: GainNode
let fxBus: GainNode
let ambBus: GainNode
let verb: ConvolverNode
let white: AudioBuffer
let brown: AudioBuffer

let wanted: Ambience = null
let playing: Ambience = null
let bed: { stop: () => void } | null = null
let eventTimer: ReturnType<typeof setTimeout> | undefined
let heartTimer: ReturnType<typeof setTimeout> | undefined
let heartOn = false

const rnd = (a: number, b: number) => a + Math.random() * (b - a)

function noiseBuffer(c: AudioContext, kind: 'white' | 'brown', secs = 4) {
	const len = c.sampleRate * secs
	const b = c.createBuffer(2, len, c.sampleRate)
	for (let ch = 0; ch < 2; ch++) {
		const d = b.getChannelData(ch)
		let last = 0
		for (let i = 0; i < len; i++) {
			const w = Math.random() * 2 - 1
			if (kind === 'white') d[i] = w
			else {
				last = (last + 0.02 * w) / 1.02
				d[i] = last * 3.5
			}
		}
	}
	return b
}

function impulse(c: AudioContext, secs: number, decay: number) {
	const len = Math.floor(c.sampleRate * secs)
	const b = c.createBuffer(2, len, c.sampleRate)
	for (let ch = 0; ch < 2; ch++) {
		const d = b.getChannelData(ch)
		for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay)
	}
	return b
}

function boot(): AudioContext | null {
	if (!enabled) return null
	if (!ctx) {
		const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
		if (!AC) return null
		try {
			// iPhone: play even with the ringer switch on silent
			const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession
			if (s) s.type = 'playback'
		} catch {}
		ctx = new AC()
		const comp = ctx.createDynamicsCompressor()
		comp.threshold.value = -14
		comp.ratio.value = 4
		master = ctx.createGain()
		master.gain.value = 0.9
		master.connect(comp).connect(ctx.destination)
		fxBus = ctx.createGain()
		fxBus.connect(master)
		ambBus = ctx.createGain()
		ambBus.gain.value = 0.55
		ambBus.connect(master)
		verb = ctx.createConvolver()
		verb.buffer = impulse(ctx, 4, 3)
		const verbOut = ctx.createGain()
		verbOut.gain.value = 0.7
		verb.connect(verbOut).connect(master)
		white = noiseBuffer(ctx, 'white')
		brown = noiseBuffer(ctx, 'brown')
	}
	if (ctx.state === 'suspended') ctx.resume().catch(() => {})
	return ctx
}

/** Call from a tap: browsers only allow sound after the player touches the page. */
export function unlockAudio() {
	const c = boot()
	if (c && wanted !== playing) startBed(wanted)
}

export const soundOn = () => enabled
export function setSoundOn(on: boolean) {
	enabled = on
	try {
		localStorage.setItem(KEY, on ? 'on' : 'off')
	} catch {}
	if (!on) {
		startBed(null)
		stopHeart()
		ctx?.suspend().catch(() => {})
	} else {
		boot()
		startBed(wanted)
		if (heartOn) heartLoop()
	}
	listeners.forEach((f) => f(on))
}
export function onSoundChange(f: (on: boolean) => void) {
	listeners.add(f)
	return () => void listeners.delete(f)
}

if (typeof document !== 'undefined') {
	document.addEventListener('visibilitychange', () => {
		if (!ctx || !enabled) return
		if (document.hidden) ctx.suspend().catch(() => {})
		else ctx.resume().catch(() => {})
	})
}

// ---------------------------------------------------------------- building blocks

/** An output that goes dry to the effects bus and wet into the reverb, panned. */
function out(c: AudioContext, vol = 1, wet = 0.3, pan = 0, bus: AudioNode = fxBus) {
	const g = c.createGain()
	g.gain.value = vol
	let last: AudioNode = g
	if (pan && c.createStereoPanner) {
		const p = c.createStereoPanner()
		p.pan.value = pan
		g.connect(p)
		last = p
	}
	last.connect(bus)
	if (wet > 0) {
		const w = c.createGain()
		w.gain.value = wet
		last.connect(w).connect(verb)
	}
	return g
}

function env(p: AudioParam, t: number, a: number, peak: number, hold: number, rel: number) {
	p.setValueAtTime(0.0001, t)
	p.linearRampToValueAtTime(peak, t + a)
	p.setValueAtTime(peak, t + a + hold)
	p.exponentialRampToValueAtTime(0.0001, t + a + hold + rel)
}

function tone(
	c: AudioContext,
	dest: AudioNode,
	o: { f: number; to?: number; type?: OscillatorType; t: number; a?: number; hold?: number; rel?: number; peak?: number; vib?: number; vibRate?: number; lp?: number; glide?: number },
) {
	const osc = c.createOscillator()
	osc.type = o.type ?? 'sine'
	osc.frequency.setValueAtTime(o.f, o.t)
	if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, o.t + (o.glide ?? (o.a ?? 0.01) + (o.hold ?? 0) + (o.rel ?? 0.3)))
	if (o.vib) {
		const l = c.createOscillator()
		const lg = c.createGain()
		l.frequency.value = o.vibRate ?? 5
		lg.gain.value = o.vib
		l.connect(lg).connect(osc.frequency)
		l.start(o.t)
		l.stop(o.t + (o.a ?? 0.01) + (o.hold ?? 0) + (o.rel ?? 0.3) + 0.1)
	}
	const g = c.createGain()
	env(g.gain, o.t, o.a ?? 0.01, o.peak ?? 0.3, o.hold ?? 0, o.rel ?? 0.3)
	let n: AudioNode = osc
	if (o.lp) {
		const f = c.createBiquadFilter()
		f.type = 'lowpass'
		f.frequency.value = o.lp
		n.connect(f)
		n = f
	}
	n.connect(g).connect(dest)
	osc.start(o.t)
	osc.stop(o.t + (o.a ?? 0.01) + (o.hold ?? 0) + (o.rel ?? 0.3) + 0.1)
	return osc
}

function noise(
	c: AudioContext,
	dest: AudioNode,
	o: { t: number; a?: number; hold?: number; rel?: number; peak?: number; type?: BiquadFilterType; f?: number; to?: number; q?: number; brown?: boolean; trem?: number },
) {
	const s = c.createBufferSource()
	s.buffer = o.brown ? brown : white
	s.loop = true
	const f = c.createBiquadFilter()
	f.type = o.type ?? 'bandpass'
	f.frequency.setValueAtTime(o.f ?? 1000, o.t)
	const dur = (o.a ?? 0.01) + (o.hold ?? 0) + (o.rel ?? 0.2)
	if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, o.t + dur)
	f.Q.value = o.q ?? 1
	const g = c.createGain()
	env(g.gain, o.t, o.a ?? 0.01, o.peak ?? 0.3, o.hold ?? 0, o.rel ?? 0.2)
	let last: AudioNode = g
	if (o.trem) {
		const am = c.createGain()
		am.gain.value = 0.5
		const l = c.createOscillator()
		const lg = c.createGain()
		l.frequency.value = o.trem
		lg.gain.value = 0.5
		l.connect(lg).connect(am.gain)
		l.start(o.t)
		l.stop(o.t + dur + 0.1)
		g.connect(am)
		last = am
	}
	s.connect(f).connect(g)
	last.connect(dest)
	s.start(o.t, Math.random() * 3)
	s.stop(o.t + dur + 0.1)
}

function bellAt(c: AudioContext, dest: AudioNode, f: number, t: number, len = 4, peak = 0.25) {
	const parts: [number, number][] = [
		[0.5, 1],
		[1, 0.8],
		[1.19, 0.5],
		[1.56, 0.4],
		[2, 0.35],
		[2.51, 0.2],
		[2.66, 0.15],
		[3.01, 0.12],
	]
	for (const [m, a] of parts) tone(c, dest, { f: f * m, t, a: 0.005, rel: len / (0.6 + m * 0.5), peak: peak * a })
}

// ---------------------------------------------------------------- sound effects

const SFX = {
	growl(c: AudioContext, t: number, big = false) {
		const o = out(c, big ? 1 : 0.8, 0.35)
		const len = big ? 2.6 : 1.7
		noise(c, o, { t, a: 0.15, hold: len * 0.4, rel: len * 0.6, peak: 0.7, brown: true, f: big ? 260 : 380, to: 110, q: 5, trem: big ? 24 : 32 })
		tone(c, o, { f: big ? 62 : 85, to: big ? 38 : 55, type: 'sawtooth', t, a: 0.2, hold: len * 0.4, rel: len * 0.6, peak: 0.35, vib: 6, vibRate: 13, lp: 380 })
		if (big) tone(c, o, { f: 640, to: 330, type: 'sawtooth', t: t + 0.25, a: 0.3, hold: 0.5, rel: 1.4, peak: 0.07, vib: 40, vibRate: 9, lp: 1800 })
	},
	howl(c: AudioContext, t: number, vol = 1) {
		// a small pack of wolves, one voice after another
		const voices = 2 + Math.floor(Math.random() * 2)
		for (let v = 0; v < voices; v++) {
			const s = t + v * rnd(0.5, 1.3)
			const base = rnd(330, 440) * (v ? rnd(1.05, 1.25) : 1)
			const o = out(c, 0.18 * vol, 0.8, rnd(-0.7, 0.7))
			const osc = c.createOscillator()
			osc.frequency.setValueAtTime(base * 0.8, s)
			osc.frequency.exponentialRampToValueAtTime(base * 1.45, s + 0.7)
			osc.frequency.setValueAtTime(base * 1.45, s + 1.6)
			osc.frequency.exponentialRampToValueAtTime(base * 0.95, s + 3.2)
			const vib = c.createOscillator()
			const vg = c.createGain()
			vib.frequency.value = 5.5
			vg.gain.value = 6
			vib.connect(vg).connect(osc.frequency)
			const g = c.createGain()
			env(g.gain, s, 0.5, 1, 1.2, 1.6)
			const bp = c.createBiquadFilter()
			bp.type = 'bandpass'
			bp.frequency.value = 900
			bp.Q.value = 0.8
			osc.connect(g).connect(bp).connect(o)
			osc.start(s)
			vib.start(s)
			osc.stop(s + 3.5)
			vib.stop(s + 3.5)
			noise(c, o, { t: s, a: 0.5, hold: 1.2, rel: 1.6, peak: 0.08, f: base * 2, q: 6 })
		}
	},
	wings(c: AudioContext, t: number) {
		const o = out(c, 0.8, 0.3)
		for (let i = 0; i < 7; i++) noise(c, o, { t: t + i * 0.23, a: 0.06, rel: 0.16, peak: 0.5 - i * 0.05, f: 600, to: 250, q: 1.2, brown: true })
	},
	chant(c: AudioContext, t: number) {
		const o = out(c, 0.5, 0.7)
		const notes = [110, 116.5, 164.8]
		for (const f of notes) {
			const osc = c.createOscillator()
			osc.type = 'sawtooth'
			osc.frequency.value = f
			const g = c.createGain()
			env(g.gain, t, 0.8, 0.12, 1.6, 1.2)
			const f1 = c.createBiquadFilter()
			f1.type = 'bandpass'
			f1.Q.value = 6
			f1.frequency.setValueAtTime(400, t)
			f1.frequency.linearRampToValueAtTime(800, t + 1.2)
			f1.frequency.linearRampToValueAtTime(350, t + 2.6)
			osc.connect(f1).connect(g).connect(o)
			osc.start(t)
			osc.stop(t + 3.8)
		}
	},
	rats(c: AudioContext, t: number) {
		const o = out(c, 0.5, 0.2)
		for (let i = 0; i < 9; i++) {
			const s = t + rnd(0, 1.4)
			const f = rnd(2400, 3600)
			tone(c, out(c, 0.5, 0.15, rnd(-0.8, 0.8)), { f, to: f * rnd(1.1, 1.4), t: s, a: 0.01, hold: 0.03, rel: 0.06, peak: 0.12 })
		}
		for (let i = 0; i < 14; i++) noise(c, o, { t: t + i * 0.1, a: 0.005, rel: 0.04, peak: 0.25, type: 'highpass', f: 3000 })
	},
	sting(c: AudioContext, t: number) {
		const o = out(c, 0.7, 0.6)
		noise(c, o, { t: t - 0.05, a: 0.7, rel: 0.05, peak: 0.25, f: 300, to: 3000, q: 1.5 })
		for (const f of [146.8, 155.6, 207.7, 311.1, 329.6]) tone(c, o, { f, t: t + 0.65, a: 0.02, hold: 0.2, rel: 2.6, peak: 0.12, type: 'triangle' })
		tone(c, o, { f: 55, t: t + 0.65, a: 0.02, rel: 2.5, peak: 0.5 })
	},
	whispers(c: AudioContext, t: number, vol = 1, len = 1.8) {
		const n = Math.floor(len * 14)
		for (let i = 0; i < n; i++) {
			const s = t + rnd(0, len)
			noise(c, out(c, 0.45 * vol, 0.6, rnd(-1, 1)), { t: s, a: rnd(0.02, 0.08), hold: rnd(0, 0.08), rel: rnd(0.05, 0.15), peak: rnd(0.2, 0.5), f: rnd(1600, 5200), q: rnd(4, 10) })
		}
	},
	bell(c: AudioContext, t: number, f = 98, n = 1, vol = 1) {
		const o = out(c, vol, 0.6)
		for (let i = 0; i < n; i++) bellAt(c, o, f, t + i * 2.2, 5, 0.22)
	},
	creak(c: AudioContext, t: number) {
		const o = out(c, 0.5, 0.4)
		const osc = c.createOscillator()
		osc.type = 'square'
		osc.frequency.setValueAtTime(rnd(18, 26), t)
		osc.frequency.linearRampToValueAtTime(rnd(9, 14), t + 0.6)
		osc.frequency.linearRampToValueAtTime(rnd(24, 34), t + 1.3)
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = rnd(700, 1300)
		bp.Q.value = 12
		const g = c.createGain()
		env(g.gain, t, 0.1, 0.6, 1, 0.3)
		osc.connect(bp).connect(g).connect(o)
		osc.start(t)
		osc.stop(t + 1.5)
	},
	reveal(c: AudioContext, t: number) {
		SFX.creak(c, t)
		const o = out(c, 0.6, 0.6)
		tone(c, o, { f: 73.4, t, a: 0.8, hold: 0.6, rel: 1.6, peak: 0.25 })
		tone(c, o, { f: 110, t, a: 0.8, hold: 0.6, rel: 1.6, peak: 0.12, type: 'triangle' })
		SFX.drip(c, t + 0.9)
	},
	drip(c: AudioContext, t: number, vol = 1) {
		const f = rnd(900, 1500)
		tone(c, out(c, 0.35 * vol, 0.9, rnd(-0.6, 0.6)), { f, to: f * 2.2, t, a: 0.002, rel: 0.06, peak: 0.6, glide: 0.04 })
	},
	water(c: AudioContext, t: number) {
		const o = out(c, 0.6, 0.4)
		noise(c, o, { t, a: 0.5, hold: 0.6, rel: 1.4, peak: 0.6, brown: true, type: 'lowpass', f: 300, to: 900 })
		for (let i = 0; i < 24; i++) {
			const s = t + rnd(0, 1.8)
			const f = rnd(250, 700)
			tone(c, out(c, 0.5, 0.2, rnd(-0.7, 0.7)), { f, to: f * rnd(2, 3), t: s, a: 0.005, rel: 0.05, peak: 0.25, glide: 0.05 })
		}
	},
	thud(c: AudioContext, t: number) {
		const o = out(c, 1, 0.15)
		tone(c, o, { f: 140, to: 38, t, a: 0.005, rel: 0.4, peak: 0.9, glide: 0.25 })
		noise(c, o, { t, a: 0.002, rel: 0.12, peak: 0.6, type: 'lowpass', f: 1200 })
	},
	horror(c: AudioContext, t: number) {
		SFX.whispers(c, t, 1, 1.2)
		const o = out(c, 0.35, 0.7)
		tone(c, o, { f: 1244, to: 1318, t, a: 0.3, hold: 0.3, rel: 1, peak: 0.08, vib: 20, vibRate: 7 })
		tone(c, o, { f: 1318, to: 1174, t, a: 0.3, hold: 0.3, rel: 1, peak: 0.08, vib: 20, vibRate: 6 })
	},
	shriek(c: AudioContext, t: number) {
		const o = out(c, 0.55, 0.7)
		tone(c, o, { f: 700, to: 1500, type: 'sawtooth', t, a: 0.05, hold: 0.4, rel: 0.9, peak: 0.25, vib: 60, vibRate: 17, lp: 3000 })
		tone(c, o, { f: 760, to: 1380, type: 'sawtooth', t, a: 0.05, hold: 0.4, rel: 0.9, peak: 0.2, vib: 50, vibRate: 13, lp: 3000 })
		SFX.growl(c, t + 0.05, true)
	},
	chime(c: AudioContext, t: number) {
		const o = out(c, 0.6, 0.7)
		bellAt(c, o, 880, t, 2.5, 0.15)
		bellAt(c, o, 1318, t + 0.12, 2, 0.1)
	},
	click(c: AudioContext, t: number) {
		const o = out(c, 0.6, 0.15)
		noise(c, o, { t, a: 0.001, rel: 0.03, peak: 0.5, f: 2500, q: 3 })
		tone(c, o, { f: 520, t, a: 0.001, rel: 0.08, peak: 0.2, type: 'triangle' })
	},
	rattle(c: AudioContext, t: number) {
		for (let i = 0; i < 6; i++) SFX.click(c, t + i * rnd(0.05, 0.09))
	},
	creepy(c: AudioContext, t: number) {
		const o = out(c, 0.5, 0.7)
		tone(c, o, { f: 233, to: 207, type: 'triangle', t, a: 0.05, hold: 0.3, rel: 1.4, peak: 0.25 })
		tone(c, o, { f: 329.6, to: 311, type: 'triangle', t, a: 0.05, hold: 0.3, rel: 1.4, peak: 0.18 })
	},
	success(c: AudioContext, t: number) {
		const o = out(c, 0.45, 0.6)
		for (const f of [146.8, 220, 293.7]) tone(c, o, { f, t, a: 0.3, hold: 0.4, rel: 1.4, peak: 0.25, type: 'triangle' })
	},
	fail(c: AudioContext, t: number) {
		const o = out(c, 0.5, 0.5)
		tone(c, o, { f: 196, to: 174.6, type: 'sawtooth', t, a: 0.05, hold: 0.3, rel: 1.3, peak: 0.25, lp: 700 })
		tone(c, o, { f: 233, to: 207.7, type: 'sawtooth', t, a: 0.05, hold: 0.3, rel: 1.3, peak: 0.2, lp: 700 })
	},
	tick(c: AudioContext, t: number) {
		const o = out(c, 0.7, 0.5)
		noise(c, o, { t, a: 0.001, rel: 0.05, peak: 0.6, f: 3200, q: 4 })
		tone(c, o, { f: 65, t, a: 0.005, rel: 0.6, peak: 0.4 })
	},
	heartbeat(c: AudioContext, t: number) {
		const o = out(c, 0.9, 0.05)
		tone(c, o, { f: 70, to: 40, t, a: 0.01, rel: 0.18, peak: 0.8, glide: 0.12 })
		tone(c, o, { f: 60, to: 36, t: t + 0.22, a: 0.01, rel: 0.2, peak: 0.55, glide: 0.12 })
	},
	paper(c: AudioContext, t: number) {
		const o = out(c, 0.4, 0.2)
		for (let i = 0; i < 4; i++) noise(c, o, { t: t + i * 0.06, a: 0.01, rel: 0.06, peak: 0.3, f: 4500, q: 1 })
		bellAt(c, out(c, 0.4, 0.6), 1568, t + 0.15, 1.2, 0.06)
	},
	death(c: AudioContext, t: number) {
		const o = out(c, 0.7, 0.6)
		tone(c, o, { f: 220, to: 55, type: 'sawtooth', t, a: 0.05, hold: 0.2, rel: 1.4, peak: 0.3, vib: 15, vibRate: 8, lp: 900, glide: 1.5 })
		noise(c, o, { t, a: 0.05, rel: 1, peak: 0.4, brown: true, f: 500, to: 80, q: 3 })
	},
	swell(c: AudioContext, t: number) {
		const o = out(c, 0.5, 0.7)
		for (const f of [55, 82.4, 110, 116.5]) tone(c, o, { f, t, a: 1.5, hold: 0.8, rel: 2.5, peak: 0.14, type: 'triangle' })
	},
	defeat(c: AudioContext, t: number) {
		SFX.thud(c, t)
		SFX.bell(c, t + 0.2, 73.4, 3)
		SFX.whispers(c, t + 0.5, 0.8, 3)
	},
	victory(c: AudioContext, t: number) {
		const o = out(c, 0.45, 0.7)
		for (const [f, d] of [[146.8, 0], [220, 0.3], [293.7, 0.6], [370, 0.9]] as const) tone(c, o, { f, t: t + d, a: 0.4, hold: 1, rel: 2, peak: 0.2, type: 'triangle' })
	},
}

export type Sfx = keyof typeof SFX

export function play(name: Sfx, delay = 0, ...args: number[]) {
	const c = boot()
	if (!c || c.state !== 'running') {
		// the first sound can come before resume finishes
		if (c) c.resume().then(() => play2(c, name, delay, args)).catch(() => {})
		return
	}
	play2(c, name, delay, args)
}
function play2(c: AudioContext, name: Sfx, delay: number, args: number[]) {
	try {
		;(SFX[name] as (c: AudioContext, t: number, ...a: number[]) => void)(c, c.currentTime + 0.02 + delay, ...args)
	} catch (e) {
		console.warn('sound', e)
	}
}

// ---------------------------------------------------------------- ambience

export function setAmbience(a: Ambience) {
	wanted = a
	if (!enabled || !ctx) return // starts on the first tap
	startBed(a)
}

function startBed(a: Ambience) {
	if (playing === a && bed) return
	bed?.stop()
	bed = null
	clearTimeout(eventTimer)
	playing = a
	const c = a && enabled ? boot() : null
	if (!c || !a) {
		playing = null
		return
	}
	const t = c.currentTime + 0.05
	const g = c.createGain()
	g.gain.setValueAtTime(0.0001, t)
	g.gain.exponentialRampToValueAtTime(1, t + 3)
	g.connect(ambBus)
	const nodes: AudioScheduledSourceNode[] = []
	const lfo = (rate: number, depth: number, param: AudioParam) => {
		const l = c.createOscillator()
		const lg = c.createGain()
		l.frequency.value = rate
		lg.gain.value = depth
		l.connect(lg).connect(param)
		l.start(t)
		nodes.push(l)
	}

	// low drone, two voices beating against each other
	for (const [f, v] of [[55, 0.09], [55.6, 0.09], [82.6, 0.04]] as const) {
		const o = c.createOscillator()
		o.type = 'triangle'
		o.frequency.value = f
		const og = c.createGain()
		og.gain.value = v
		o.connect(og).connect(g)
		o.start(t)
		nodes.push(o)
	}

	if (a === 'caves') {
		// surf in the tunnels: brown noise swelling like waves
		const s = c.createBufferSource()
		s.buffer = brown
		s.loop = true
		const lp = c.createBiquadFilter()
		lp.type = 'lowpass'
		lp.frequency.value = 500
		const sg = c.createGain()
		sg.gain.value = 0.35
		lfo(0.09, 0.25, sg.gain)
		lfo(0.09, 300, lp.frequency)
		s.connect(lp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
	} else {
		// night wind
		const s = c.createBufferSource()
		s.buffer = white
		s.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = 500
		bp.Q.value = 1.2
		const sg = c.createGain()
		sg.gain.value = 0.06
		lfo(0.07, 250, bp.frequency)
		lfo(0.11, 0.04, sg.gain)
		s.connect(bp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
	}
	bed = {
		stop() {
			const now = c.currentTime
			g.gain.cancelScheduledValues(now)
			g.gain.setValueAtTime(g.gain.value, now)
			g.gain.exponentialRampToValueAtTime(0.0001, now + 1.5)
			nodes.forEach((n) => n.stop(now + 1.6))
		},
	}

	// now and then, something in the dark
	const next = () => {
		eventTimer = setTimeout(() => {
			if (playing !== a || !ctx || ctx.state !== 'running') return next()
			const t = ctx.currentTime + 0.05
			if (a === 'caves') {
				const r = Math.random()
				if (r < 0.4) {
					const n = 1 + Math.floor(Math.random() * 3)
					for (let i = 0; i < n; i++) SFX.drip(ctx, t + i * rnd(0.3, 0.9), 0.7)
				} else if (r < 0.55) SFX.whispers(ctx, t, 0.35, 2.5)
				else if (r < 0.7) SFX.creak(ctx, t)
				else if (r < 0.82) quiet(ctx, () => SFX.growl(ctx!, t), 0.25)
				else if (r < 0.92) SFX.bell(ctx, t, 82.4, 1, 0.35)
				else SFX.howl(ctx, t, 0.4)
			} else {
				const r = Math.random()
				if (r < 0.35) SFX.howl(ctx, t, 0.6)
				else if (r < 0.55) SFX.bell(ctx, t, 98, 2, 0.4)
				else if (r < 0.75) SFX.creak(ctx, t)
				else SFX.whispers(ctx, t, 0.3, 2)
			}
			next()
		}, rnd(7000, 18000))
	}
	next()
}

/** Plays a sound quieter by temporarily routing the fx bus lower (for distant noises). */
function quiet(c: AudioContext, f: (o: AudioNode) => void, vol: number) {
	const save = fxBus
	const g = c.createGain()
	g.gain.value = vol
	g.connect(save)
	fxBus = g
	try {
		f(g)
	} finally {
		fxBus = save
	}
}

// ---------------------------------------------------------------- heartbeat when close to death or madness

function heartLoop() {
	clearTimeout(heartTimer)
	if (!heartOn || !enabled) return
	play('heartbeat')
	heartTimer = setTimeout(heartLoop, 1100)
}
function stopHeart() {
	clearTimeout(heartTimer)
}
export function setHeartbeat(on: boolean) {
	if (on === heartOn) return
	heartOn = on
	if (on) heartLoop()
	else stopHeart()
}
