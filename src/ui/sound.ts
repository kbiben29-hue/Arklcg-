// Atmosphere: every sound is synthesized live with Web Audio (no audio files to load).
// Ambience beds (sea caves, windy night), creature cries, stings, bells, water, heartbeat.

type Ambience = 'menu' | 'caves' | 'vale' | 'mine' | 'feast' | 'forest' | 'rain' | 'house' | 'commons' | 'dance' | 'farm' | 'morning' | 'heath' | 'innsmouth' | 'arkham' | 'otherworld' | 'reef' | 'road' | 'gangland' | 'lighthouse' | 'grotto' | 'order' | 'undertow' | 'dagon' | 'maelstrom' | 'yhanthlei' | 'cataclysm' | 'homeward' | 'waterfront' | 'bloodmoon' | 'packing' | 'afterhours' | 'closing' | 'burrow' | 'brood' | 'penthouse' | null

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
	/** the Mine Cart rattling over old rails */
	cart(c: AudioContext, t: number) {
		const o = out(c, 0.7, 0.25)
		noise(c, o, { t, a: 0.15, hold: 1.1, rel: 0.5, peak: 0.35, brown: true, type: 'lowpass', f: 260 })
		for (let i = 0; i < 12; i++) {
			const s = t + i * 0.13 + rnd(-0.02, 0.02)
			noise(c, o, { t: s, a: 0.003, rel: 0.05, peak: 0.5, f: rnd(1800, 2600), q: 3 })
			if (i % 4 === 0) tone(c, o, { f: rnd(900, 1300), t: s, a: 0.002, rel: 0.25, peak: 0.05, type: 'square', lp: 2400 })
		}
	},
	/** off the rails: a screech, then the crash */
	crash(c: AudioContext, t: number) {
		const o = out(c, 1, 0.4)
		tone(c, o, { f: 1900, to: 1100, type: 'sawtooth', t, a: 0.05, hold: 0.5, rel: 0.2, peak: 0.08, vib: 60, vibRate: 30, lp: 4000 })
		noise(c, o, { t: t + 0.6, a: 0.005, hold: 0.25, rel: 1.6, peak: 1, brown: true, type: 'lowpass', f: 900, to: 120 })
		tone(c, o, { f: 70, to: 30, t: t + 0.6, a: 0.005, rel: 1.2, peak: 0.8 })
		for (let i = 0; i < 10; i++) noise(c, out(c, 0.6, 0.3, rnd(-0.8, 0.8)), { t: t + 0.8 + rnd(0, 1.2), a: 0.003, rel: rnd(0.05, 0.15), peak: 0.4, f: rnd(600, 3000), q: 2 })
	},
	/** rocks coming down */
	rumble(c: AudioContext, t: number) {
		const o = out(c, 0.9, 0.5)
		noise(c, o, { t, a: 0.4, hold: 0.8, rel: 1.4, peak: 0.9, brown: true, type: 'lowpass', f: 220, to: 90, trem: 9 })
		for (let i = 0; i < 7; i++) {
			const s = t + 0.3 + rnd(0, 1.6)
			tone(c, o, { f: rnd(60, 110), to: 35, t: s, a: 0.004, rel: 0.35, peak: 0.5 })
			noise(c, o, { t: s, a: 0.003, rel: 0.12, peak: 0.3, f: rnd(400, 1500), q: 1.5 })
		}
	},
	/** stone grinding over stone: a tunnel slides or swaps */
	grind(c: AudioContext, t: number) {
		const o = out(c, 0.8, 0.35)
		noise(c, o, { t, a: 0.1, hold: 0.7, rel: 0.4, peak: 0.6, brown: true, f: 300, to: 180, q: 3, trem: 17 })
		noise(c, o, { t: t + 0.05, a: 0.1, hold: 0.6, rel: 0.3, peak: 0.12, f: 1400, to: 900, q: 5 })
		tone(c, o, { f: 48, t: t + 0.9, a: 0.004, rel: 0.5, peak: 0.45 })
	},
	/** the crystals hum and ring */
	crystal(c: AudioContext, t: number, vol = 1) {
		const base = rnd(1200, 2200)
		for (let i = 0; i < 3; i++) tone(c, out(c, 0.25 * vol, 0.9, rnd(-0.8, 0.8)), { f: base * [1, 1.5, 2.01][i], t: t + i * rnd(0.05, 0.3), a: 0.004, rel: rnd(1.5, 3), peak: 0.06, vib: 3, vibRate: 6 })
	},
	/** a noisome clicking from deeper in the mine */
	chitter(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.5 * vol, 0.6, rnd(-0.7, 0.7))
		const n = 6 + Math.floor(Math.random() * 8)
		for (let i = 0; i < n; i++) noise(c, o, { t: t + i * rnd(0.05, 0.09), a: 0.002, rel: 0.03, peak: 0.6, f: rnd(2500, 4200), q: 8 })
		tone(c, o, { f: 2300, to: 3100, t: t + n * 0.07, a: 0.01, hold: 0.08, rel: 0.2, peak: 0.05, type: 'sawtooth', lp: 5000 })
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
	/** a songbird: a few quick whistled chirps */
	/** cutlery on plates, a glass touched: The First Evening */
	clink(c: AudioContext, t: number, vol = 1) {
		const pan = rnd(-0.7, 0.7)
		const n = 1 + Math.floor(Math.random() * 3)
		for (let i = 0; i < n; i++) {
			const f = rnd(2600, 4800)
			bellAt(c, out(c, 0.18 * vol, 0.45, pan), f, t + i * rnd(0.07, 0.18), 0.35, 0.12)
		}
	},
	/** the hearth: a few dry pops */
	crackle(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.5 * vol, 0.2, rnd(-0.4, 0.4))
		const n = 3 + Math.floor(Math.random() * 6)
		for (let i = 0; i < n; i++) noise(c, o, { t: t + rnd(0, 0.9), a: 0.001, rel: rnd(0.01, 0.04), peak: rnd(0.2, 0.6), type: 'highpass', f: rnd(1500, 4000) })
	},
	/** crickets beyond the open barn doors */
	cricket(c: AudioContext, t: number, vol = 1) {
		const pan = rnd(-0.9, 0.9)
		const f = rnd(4200, 4900)
		for (let i = 0; i < 4; i++) tone(c, out(c, 0.05 * vol, 0.6, pan), { f, t: t + i * 0.07, a: 0.004, hold: 0.025, rel: 0.02, peak: 0.5, vib: 40, vibRate: 60 })
	},
	/** a voice laughing a little too long */
	laugh(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.12 * vol, 0.6, rnd(-0.6, 0.6))
		const base = rnd(180, 320)
		for (let i = 0; i < 5; i++) tone(c, o, { f: base * rnd(0.95, 1.08), to: base * 0.8, type: 'sawtooth', t: t + i * 0.16, a: 0.02, rel: 0.12, peak: 0.25, lp: 1200, glide: 0.1 })
	},
	/** a great horned owl somewhere up in the canopy: hoo, hoo-hoo, hooo */
	owl(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.16 * vol, 0.85, rnd(-0.8, 0.8))
		const f = rnd(330, 390)
		const pattern = [0, 0.55, 0.8, 1.25]
		pattern.forEach((d, k) => tone(c, o, { f: f * (k === 3 ? 0.93 : 1), to: f * 0.9, t: t + d, a: 0.06, hold: k === 3 ? 0.35 : 0.12, rel: 0.2, peak: 0.55, lp: 900, glide: 0.4 }))
	},
	/** a twig snapping under something heavy, close by */
	twig(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.5 * vol, 0.25, rnd(-0.9, 0.9))
		noise(c, o, { t, a: 0.001, rel: 0.05, peak: 0.9, type: 'highpass', f: 1800, q: 0.7 })
		noise(c, o, { t: t + 0.03, a: 0.001, rel: 0.09, peak: 0.5, type: 'bandpass', f: 900, q: 2 })
	},
	/** leaves stirring as something moves through the undergrowth */
	rustle(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.22 * vol, 0.4, rnd(-0.9, 0.9))
		const n = 3 + Math.floor(Math.random() * 4)
		for (let i = 0; i < n; i++) noise(c, o, { t: t + i * rnd(0.08, 0.22), a: 0.02, hold: 0.04, rel: 0.12, peak: rnd(0.3, 0.7), f: rnd(2500, 4500), q: 0.8 })
	},
	/** the bear's wet, wheezing cough, far off in the dark */
	wheeze(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.35 * vol, 0.6, rnd(-0.5, 0.5))
		for (let i = 0; i < 3; i++) {
			const s = t + i * rnd(0.35, 0.55)
			noise(c, o, { t: s, a: 0.03, hold: 0.08, rel: 0.25, peak: 0.6, brown: true, f: 420, to: 180, q: 3, trem: 30 })
			tone(c, o, { f: 70, to: 48, type: 'sawtooth', t: s, a: 0.03, hold: 0.06, rel: 0.25, peak: 0.25, lp: 300 })
		}
	},
	bird(c: AudioContext, t: number, vol = 1) {
		const pan = rnd(-0.8, 0.8)
		const base = rnd(2200, 3600)
		const n = 2 + Math.floor(Math.random() * 5)
		let s = t
		for (let i = 0; i < n; i++) {
			const f = base * rnd(0.85, 1.2)
			tone(c, out(c, 0.12 * vol, 0.5, pan), { f, to: f * rnd(1.15, 1.5), t: s, a: 0.006, rel: rnd(0.05, 0.11), peak: 0.5, glide: 0.06 })
			s += rnd(0.08, 0.2)
		}
	},
	/** a crow (or two) cawing over the fields: rough, nasal, a little too loud in the quiet */
	/** a herring gull's laughing cry over the harbour */
	gull(c: AudioContext, t: number, vol = 1) {
		const pan = rnd(-0.9, 0.9)
		const n = 3 + Math.floor(Math.random() * 4)
		const base = rnd(1150, 1450)
		for (let i = 0; i < n; i++) {
			const s = t + i * rnd(0.16, 0.26)
			const o = out(c, 0.1 * vol, 0.7, pan)
			tone(c, o, { f: base * (i ? 0.92 : 1.1), to: base * 0.7, type: 'sawtooth', t: s, a: 0.01, hold: 0.06, rel: 0.1, peak: 0.35, lp: 2600, glide: 0.14 })
		}
	},
	/** something croaking and bleating in a black alley — not quite a frog, not quite a man */
	croak(c: AudioContext, t: number, vol = 1) {
		const pan = rnd(-0.8, 0.8)
		const n = 2 + Math.floor(Math.random() * 3)
		const base = rnd(70, 110)
		for (let i = 0; i < n; i++) {
			const s = t + i * rnd(0.35, 0.7)
			const o = out(c, 0.22 * vol, 0.5, pan)
			tone(c, o, { f: base, to: base * 1.6, type: 'sawtooth', t: s, a: 0.03, hold: 0.18, rel: 0.25, peak: 0.5, lp: 600, glide: 0.3 })
			noise(c, o, { t: s, a: 0.02, hold: 0.15, rel: 0.2, peak: 0.18, f: base * 6, q: 4 })
		}
	},
	/** waves breaking on the old breakwater */
	surf(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.5 * vol, 0.4, rnd(-0.5, 0.5))
		noise(c, o, { t, a: 1.4, hold: 0.5, rel: 2.6, peak: 0.5, brown: true, type: 'lowpass', f: 380, to: 1200 })
	},
	crow(c: AudioContext, t: number, vol = 1) {
		const pan = rnd(-0.9, 0.9)
		const n = 2 + Math.floor(Math.random() * 3)
		const base = rnd(520, 680)
		for (let i = 0; i < n; i++) {
			const s = t + i * rnd(0.32, 0.5)
			const o = out(c, 0.16 * vol, 0.55, pan)
			tone(c, o, { f: base, to: base * 0.72, type: 'sawtooth', t: s, a: 0.015, hold: 0.09, rel: 0.12, peak: 0.45, lp: 1500, glide: 0.2 })
			noise(c, o, { t: s, a: 0.01, hold: 0.08, rel: 0.1, peak: 0.25, f: base * 2.2, q: 3 })
		}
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
	/** thunder rolling in over the island, far off */
	thunder(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.8 * vol, 0.6)
		noise(c, o, { t, a: 0.6, hold: 0.9, rel: 3.2, peak: 0.9, brown: true, type: 'lowpass', f: 160, to: 60, trem: 5 })
		for (let i = 0; i < 4; i++) tone(c, o, { f: rnd(38, 60), to: 30, t: t + rnd(0.2, 1.8), a: 0.2, rel: 1.4, peak: 0.35 })
	},
	/** the ragtag band in the corner of the Commons: oom-pah bass, piano stabs, a muted cornet (a little out of tune) */
	band(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.12 * vol, 0.55, rnd(-0.4, 0.4))
		const beat = rnd(0.27, 0.32)
		// C, A7, D7, G7 — four bars, two beats each (oom on 1, pah on 2)
		const bars: [number, number[]][] = [
			[65.4, [261.6, 329.6, 392]],
			[55, [277.2, 329.6, 392]],
			[73.4, [293.7, 370, 440]],
			[49, [246.9, 293.7, 349.2]],
		]
		const start = Math.floor(Math.random() * 4)
		for (let b = 0; b < 4; b++) {
			const [bass, chord] = bars[(start + b) % 4]
			const s = t + b * beat * 2
			tone(c, o, { f: bass, t: s, a: 0.01, rel: beat * 0.9, peak: 0.6, type: 'triangle' })
			for (const f of chord) tone(c, o, { f: f * rnd(0.997, 1.004), t: s + beat, a: 0.005, rel: beat * 0.7, peak: 0.14, type: 'square', lp: 1600 })
			// the cornet: a few syncopated notes from the chord, now and then one that slides flat
			for (let k = 0; k < 3; k++) {
				if (Math.random() < 0.3) continue
				const f = chord[Math.floor(Math.random() * 3)] * 2
				const at = s + k * beat * 0.66
				tone(c, o, { f, to: Math.random() < 0.15 ? f * 0.94 : undefined, t: at, a: 0.03, hold: beat * 0.3, rel: beat * 0.4, peak: 0.22, type: 'sawtooth', lp: 1300, vib: 5, vibRate: 6, glide: beat * 0.6 })
			}
		}
	},
	/** dancing feet on the wooden floor: a stamp, a shuffle, a heel-click */
	feet(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.4 * vol, 0.35, rnd(-0.5, 0.5))
		const beat = rnd(0.13, 0.17)
		for (let i = 0; i < 12; i++) {
			if (Math.random() < 0.2) continue
			const at = t + i * beat + rnd(-0.015, 0.015)
			if (i % 3 === 2) noise(c, o, { t: at, a: 0.01, hold: 0.04, rel: 0.08, peak: 0.25, type: 'highpass', f: 2500, q: 0.6 })
			else {
				tone(c, o, { f: rnd(70, 95), to: 45, t: at, a: 0.003, rel: 0.12, peak: 0.6 })
				noise(c, o, { t: at, a: 0.002, rel: 0.05, peak: 0.35, type: 'bandpass', f: 600, q: 1.2 })
			}
		}
	},
	/** something off underneath the music: a low, slow, out-of-tune swell that doesn't belong to the band */
	offkey(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.16 * vol, 0.9)
		tone(c, o, { f: 51.9, t, a: 1.6, hold: 1.2, rel: 2.2, peak: 0.6, type: 'triangle' })
		tone(c, o, { f: 55.6, t, a: 1.8, hold: 1, rel: 2.2, peak: 0.5, type: 'triangle' })
		tone(c, o, { f: 415.3, to: 392, t: t + 0.8, a: 1.2, hold: 0.6, rel: 1.6, peak: 0.07, type: 'sine', glide: 3 })
		SFX.whispers(c, t + 1, 0.25, 2.2)
	},
	/** a gust of heavier rain across the roofs */
	patter(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.35 * vol, 0.3, rnd(-0.6, 0.6))
		noise(c, o, { t, a: 0.8, hold: 1.2, rel: 1.6, peak: 0.25, f: 3200, q: 0.6 })
		for (let i = 0; i < 16; i++) SFX.drip(c, t + rnd(0, 2.4), 0.25 * vol)
	},
	/** children in animal masks singing somewhere in the Vale: a lilting tune, one note slightly off */
	lilt(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.09 * vol, 0.85, rnd(-0.5, 0.5))
		const tune = [587.3, 659.3, 587.3, 493.9, 440, 493.9, 587.3, 554.4]
		let s = t
		for (const [k, f] of tune.entries()) {
			const d = k % 4 === 3 ? 0.7 : 0.36
			tone(c, o, { f, t: s, a: 0.06, hold: d * 0.5, rel: d, peak: 0.5, type: 'triangle', vib: 6, vibRate: 5 })
			tone(c, o, { f: f * 1.005, t: s + 0.02, a: 0.06, hold: d * 0.5, rel: d, peak: 0.3, type: 'sine' })
			s += d
		}
	},
	/** the effigy's mirrors ringing like chimes under the tarps */
	mirrors(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.18 * vol, 0.8, rnd(-0.7, 0.7))
		for (let i = 0; i < 5; i++) bellAt(c, o, rnd(2400, 4200), t + i * rnd(0.05, 0.2), 1.2, 0.06)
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
		SFX.stamp(c, t)
		const o = out(c, 0.45, 0.6)
		for (const f of [146.8, 220, 293.7, 370]) tone(c, o, { f, t: t + 0.08, a: 0.25, hold: 0.4, rel: 1.6, peak: 0.22, type: 'triangle' })
		bellAt(c, out(c, 0.35, 0.8), 1174.7, t + 0.15, 1.6, 0.08)
		bellAt(c, out(c, 0.3, 0.8), 1760, t + 0.3, 1.4, 0.06)
	},
	fail(c: AudioContext, t: number) {
		SFX.stamp(c, t)
		const o = out(c, 0.5, 0.5)
		tone(c, o, { f: 196, to: 174.6, type: 'sawtooth', t: t + 0.08, a: 0.05, hold: 0.3, rel: 1.3, peak: 0.25, lp: 700 })
		tone(c, o, { f: 233, to: 207.7, type: 'sawtooth', t: t + 0.08, a: 0.05, hold: 0.3, rel: 1.3, peak: 0.2, lp: 700 })
		tone(c, o, { f: 55, to: 41, t: t + 0.08, a: 0.02, rel: 1.2, peak: 0.4 })
	},
	// ---- tactile: the feel of wood, card stock, brass and paper
	/** a button pressed: a soft wooden click with a little body */
	tap(c: AudioContext, t: number) {
		const o = out(c, 0.55, 0.08)
		noise(c, o, { t, a: 0.001, rel: 0.025, peak: 0.45, f: rnd(1800, 2300), q: 2.5 })
		tone(c, o, { f: rnd(300, 340), to: 180, t, a: 0.001, rel: 0.07, peak: 0.28, type: 'triangle', glide: 0.05 })
	},
	/** a disabled button: a dull muffled knock */
	dull(c: AudioContext, t: number) {
		const o = out(c, 0.5, 0.05)
		tone(c, o, { f: 120, to: 80, t, a: 0.002, rel: 0.09, peak: 0.35, glide: 0.06 })
		noise(c, o, { t, a: 0.001, rel: 0.03, peak: 0.2, type: 'lowpass', f: 500 })
	},
	/** a finger on card stock */
	flick(c: AudioContext, t: number) {
		const o = out(c, 0.5, 0.06, rnd(-0.3, 0.3))
		noise(c, o, { t, a: 0.001, rel: 0.035, peak: 0.5, type: 'highpass', f: 3500 })
		noise(c, o, { t: t + 0.01, a: 0.002, rel: 0.05, peak: 0.25, f: 1400, q: 1.5 })
	},
	/** a card drawn off the deck */
	swish(c: AudioContext, t: number) {
		const o = out(c, 0.5, 0.1, rnd(-0.4, 0.4))
		noise(c, o, { t, a: 0.06, rel: 0.12, peak: 0.45, f: 1800, to: 5000, q: 1.2 })
	},
	/** a card played down onto the table */
	slap(c: AudioContext, t: number) {
		const o = out(c, 0.7, 0.12)
		noise(c, o, { t, a: 0.03, rel: 0.03, peak: 0.25, f: 3000, to: 1500, q: 1 })
		noise(c, o, { t: t + 0.06, a: 0.001, rel: 0.09, peak: 0.6, type: 'lowpass', f: 1600 })
		tone(c, o, { f: 150, to: 70, t: t + 0.06, a: 0.001, rel: 0.12, peak: 0.4, glide: 0.08 })
	},
	/** a card slid across into a test */
	slide(c: AudioContext, t: number) {
		const o = out(c, 0.5, 0.15)
		noise(c, o, { t, a: 0.12, hold: 0.05, rel: 0.12, peak: 0.35, f: 2500, to: 1200, q: 0.9 })
		SFX.flick(c, t + 0.28)
	},
	/** resources: brass coins */
	coin(c: AudioContext, t: number) {
		const o = out(c, 0.45, 0.35, rnd(-0.3, 0.3))
		for (const [f, d] of [[2093, 0], [2637, 0.004], [3520, 0.002]] as const) tone(c, o, { f: f * rnd(0.98, 1.02), t: t + d, a: 0.001, rel: 0.35, peak: 0.12 })
		tone(c, o, { f: 2349, t: t + 0.07, a: 0.001, rel: 0.25, peak: 0.08 })
		noise(c, o, { t, a: 0.001, rel: 0.02, peak: 0.3, f: 5000, q: 2 })
	},
	/** footsteps on stone, splashing if the floor is wet */
	steps(c: AudioContext, t: number, wet = 0) {
		for (let i = 0; i < 3; i++) {
			const s = t + i * 0.32
			const o = out(c, 0.55 - i * 0.08, 0.35, i % 2 ? 0.25 : -0.25)
			noise(c, o, { t: s, a: 0.005, rel: 0.1, peak: 0.6, type: 'lowpass', f: 700 })
			tone(c, o, { f: 90, to: 60, t: s, a: 0.002, rel: 0.1, peak: 0.35, glide: 0.08 })
			if (wet) {
				noise(c, o, { t: s + 0.01, a: 0.02, rel: 0.2, peak: 0.25 * wet, f: 1800, to: 900, q: 1.5 })
				for (let k = 0; k < 3; k++) tone(c, o, { f: rnd(400, 800), to: rnd(1200, 2000), t: s + rnd(0.02, 0.15), a: 0.003, rel: 0.04, peak: 0.12 * wet, glide: 0.04 })
			}
		}
	},
	/** a parchment page turned */
	page(c: AudioContext, t: number) {
		const o = out(c, 0.45, 0.15)
		noise(c, o, { t, a: 0.08, hold: 0.05, rel: 0.15, peak: 0.3, f: 1200, to: 4200, q: 0.8, trem: 40 })
		noise(c, o, { t: t + 0.25, a: 0.002, rel: 0.06, peak: 0.25, type: 'lowpass', f: 1200 })
	},
	/** dodging past: a rush of air */
	whoosh(c: AudioContext, t: number) {
		const o = out(c, 0.6, 0.25)
		noise(c, o, { t, a: 0.15, rel: 0.25, peak: 0.6, f: 400, to: 2400, q: 2 })
	},
	/** a strike landing on flesh */
	hit(c: AudioContext, t: number) {
		const o = out(c, 0.9, 0.2)
		noise(c, o, { t, a: 0.001, rel: 0.06, peak: 0.7, f: 2500, q: 0.8 })
		tone(c, o, { f: 180, to: 50, t, a: 0.002, rel: 0.3, peak: 0.8, glide: 0.2 })
		noise(c, o, { t: t + 0.02, a: 0.01, rel: 0.25, peak: 0.4, brown: true, type: 'lowpass', f: 800 })
	},
	/** the SUCCESS / FAILURE stamp coming down */
	stamp(c: AudioContext, t: number) {
		const o = out(c, 0.9, 0.2)
		tone(c, o, { f: 110, to: 45, t, a: 0.002, rel: 0.25, peak: 0.9, glide: 0.15 })
		noise(c, o, { t, a: 0.001, rel: 0.08, peak: 0.7, type: 'lowpass', f: 2200 })
		noise(c, o, { t, a: 0.001, rel: 0.02, peak: 0.4, type: 'highpass', f: 4000 })
	},
	/** turn ends: an hourglass set down */
	endTurn(c: AudioContext, t: number) {
		const o = out(c, 0.6, 0.3)
		tone(c, o, { f: 196, to: 98, t, a: 0.002, rel: 0.35, peak: 0.35, type: 'triangle', glide: 0.2 })
		noise(c, o, { t: t + 0.05, a: 0.2, rel: 0.5, peak: 0.12, type: 'highpass', f: 5000 })
	},
	/** a key picked up */
	key(c: AudioContext, t: number) {
		const o = out(c, 0.5, 0.5)
		bellAt(c, o, 1975, t, 0.8, 0.1)
		SFX.coin(c, t + 0.08)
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
	/** Hemlock House: the whole house groans — old timbers bending and something huge breathing behind the walls */
	groan(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.75 * vol, 0.6)
		tone(c, o, { f: rnd(52, 64), to: rnd(34, 40), type: 'sawtooth', t, a: 0.6, hold: 0.9, rel: 1.6, peak: 0.28, vib: 3, vibRate: rnd(3, 5), lp: 320 })
		tone(c, o, { f: rnd(78, 92), to: rnd(50, 58), type: 'sawtooth', t: t + 0.2, a: 0.5, hold: 0.7, rel: 1.4, peak: 0.12, vib: 4, vibRate: 6, lp: 500 })
		noise(c, o, { t, a: 0.5, hold: 0.8, rel: 1.5, peak: 0.35, brown: true, f: 180, to: 90, q: 3, trem: 7 })
		SFX.creak(c, t + 0.35)
	},
	/** a seal goes on: planks hammered over the cracks, then the slosh of the foul mixture */
	hammer(c: AudioContext, t: number) {
		for (let i = 0; i < 4; i++) {
			const s = t + i * rnd(0.17, 0.24)
			const o = out(c, 0.7, 0.25, rnd(-0.3, 0.3))
			tone(c, o, { f: rnd(150, 190), to: 70, t: s, a: 0.001, rel: 0.12, peak: 0.6, glide: 0.08 })
			noise(c, o, { t: s, a: 0.001, rel: 0.05, peak: 0.6, f: rnd(2200, 3200), q: 3 })
			tone(c, o, { f: rnd(2600, 3200), t: s + 0.005, a: 0.001, rel: 0.08, peak: 0.05 })
		}
		const w = out(c, 0.4, 0.3)
		noise(c, w, { t: t + 0.95, a: 0.1, hold: 0.1, rel: 0.4, peak: 0.25, f: 700, to: 300, q: 2, trem: 14 })
	},
	/** a room comes down: splintering beams, falling plaster, then a long rumble */
	collapse(c: AudioContext, t: number) {
		const o = out(c, 1, 0.45)
		for (let i = 0; i < 6; i++) {
			const s = t + i * rnd(0.05, 0.14)
			noise(c, o, { t: s, a: 0.002, rel: 0.12, peak: 0.6, f: rnd(1500, 3500), q: 2 })
			tone(c, o, { f: rnd(200, 320), to: rnd(80, 120), type: 'square', t: s, a: 0.002, rel: 0.09, peak: 0.07, lp: 1400 })
		}
		SFX.rumble(c, t + 0.25)
		for (let i = 0; i < 9; i++) noise(c, out(c, 0.3, 0.3, rnd(-0.6, 0.6)), { t: t + 0.6 + rnd(0, 1.8), a: 0.002, rel: 0.05, peak: 0.25, f: rnd(3000, 6000), q: 4 })
	},
	/** something scratching and scurrying inside the walls */
	scratch(c: AudioContext, t: number, vol = 1) {
		const pan = rnd(-0.8, 0.8)
		const n = 5 + Math.floor(Math.random() * 7)
		for (let i = 0; i < n; i++) {
			const o = out(c, 0.35 * vol, 0.35, pan)
			noise(c, o, { t: t + i * rnd(0.05, 0.13), a: 0.004, hold: rnd(0.01, 0.04), rel: 0.04, peak: 0.4, f: rnd(2500, 5200), q: 3 })
		}
	},
	/** a slithering drag across old boards */
	slither(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.45 * vol, 0.5, rnd(-0.6, 0.6))
		noise(c, o, { t, a: 0.4, hold: 0.6, rel: 0.8, peak: 0.35, f: 900, to: 380, q: 1.2, trem: 11 })
		noise(c, o, { t: t + 0.2, a: 0.3, hold: 0.4, rel: 0.6, peak: 0.25, brown: true, type: 'lowpass', f: 300 })
	},
	/** a goat (or something that was one) bleating — the pitch wobbles and slides the wrong way */
	bleat(c: AudioContext, t: number, vol = 1) {
		const pan = rnd(-0.8, 0.8)
		const n = 2 + Math.floor(Math.random() * 3)
		const base = rnd(260, 360)
		for (let i = 0; i < n; i++) {
			const s = t + i * rnd(0.22, 0.34)
			const o = out(c, 0.22 * vol, 0.55, pan)
			// a bleat that slides down then lurches up a little too far
			tone(c, o, { f: base * (i === n - 1 ? 1.35 : 1), to: base * (i === n - 1 ? 0.62 : 0.85), type: 'sawtooth', t: s, a: 0.03, hold: 0.12, rel: 0.16, peak: 0.5, vib: 28, vibRate: 22, lp: 1700 })
			tone(c, o, { f: base * 1.51, to: base * 1.18, type: 'sawtooth', t: s, a: 0.03, hold: 0.1, rel: 0.14, peak: 0.12, vib: 30, vibRate: 23, lp: 2400 })
		}
	},
	/** behind the barn door: the captives murmuring and moaning, a fist on the boards */
	captives(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.5 * vol, 0.7, rnd(-0.3, 0.3))
		noise(c, o, { t, a: 0.8, hold: 1.4, rel: 1.4, peak: 0.25, brown: true, type: 'bandpass', f: 380, to: 300, q: 2.2, trem: 3 })
		for (let i = 0; i < 2; i++) tone(c, o, { f: rnd(170, 230), to: rnd(130, 160), type: 'sawtooth', t: t + 0.3 + i * rnd(0.4, 0.9), a: 0.35, hold: 0.5, rel: 0.9, peak: 0.08, vib: 5, vibRate: 4, lp: 600 })
		if (Math.random() < 0.6) for (let i = 0; i < 3; i++) {
			const s = t + 1.4 + i * rnd(0.25, 0.4)
			tone(c, o, { f: rnd(90, 120), to: 60, t: s, a: 0.002, rel: 0.15, peak: 0.35, glide: 0.08 })
			noise(c, o, { t: s, a: 0.002, rel: 0.08, peak: 0.18, brown: true, f: 400, q: 1 })
		}
	},
	/** Pearl Ridge: a long gust over the ash heath, lifting a hiss of fine white ash */
	ashwind(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.4 * vol, 0.45, rnd(-0.7, 0.7))
		noise(c, o, { t, a: 1.8, hold: 1.2, rel: 2.6, peak: 0.3, f: 380, to: 900, q: 0.7 })
		noise(c, out(c, 0.12 * vol, 0.5, rnd(-0.8, 0.8)), { t: t + 0.8, a: 1.2, hold: 0.8, rel: 1.8, peak: 0.25, type: 'highpass', f: 6000 })
	},
	/** something many-legged skittering through the caves, there and gone */
	skitter(c: AudioContext, t: number, vol = 1) {
		const pan = rnd(-0.9, 0.9)
		const o = out(c, 0.45 * vol, 0.7, pan)
		const n = 18 + Math.floor(Math.random() * 16)
		let s = t
		for (let i = 0; i < n; i++) {
			s += rnd(0.015, 0.05)
			noise(c, o, { t: s, a: 0.001, rel: rnd(0.01, 0.025), peak: rnd(0.25, 0.6), f: rnd(1800, 4800), q: 6 })
		}
	},
	/** the sound of a hundred beating wings: a whirring swarm rising and passing over */
	swarm(c: AudioContext, t: number, vol = 1) {
		for (let v = 0; v < 6; v++) {
			const o = out(c, 0.16 * vol, 0.5, rnd(-0.9, 0.9))
			noise(c, o, { t: t + v * rnd(0.05, 0.25), a: 1, hold: 1.4, rel: 1.6, peak: 0.5, f: rnd(180, 420), to: rnd(260, 600), q: 2.5, trem: rnd(42, 70) })
		}
		tone(c, out(c, 0.12 * vol, 0.5), { f: 140, to: 210, type: 'sawtooth', t, a: 1, hold: 1.2, rel: 1.6, peak: 0.08, vib: 8, vibRate: 55, lp: 700 })
	},
	/** the Crystal Nursery: a low, subsonic hum that you feel more than hear, and crystals singing over it */
	hum(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.5 * vol, 0.6)
		for (const [f, p] of [[38, 0.5], [38.6, 0.5], [57, 0.18], [76, 0.08]] as const) tone(c, o, { f, t, a: 2, hold: 2.5, rel: 3, peak: p * 0.35, type: 'triangle', vib: 0.6, vibRate: 0.4 })
		SFX.crystal(c, t + 1.5, 0.6 * vol)
	},
	/** a gust of wind racing across the dry fields, rattling the cornstalks */
	gust(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.45 * vol, 0.3, rnd(-0.6, 0.6))
		noise(c, o, { t, a: 1.1, hold: 0.6, rel: 1.6, peak: 0.35, f: 500, to: 1300, q: 0.8 })
		for (let i = 0; i < 8; i++) noise(c, out(c, 0.18 * vol, 0.2, rnd(-0.8, 0.8)), { t: t + 0.5 + rnd(0, 1.5), a: 0.004, rel: 0.05, peak: 0.25, f: rnd(3000, 6500), q: 4 })
	},
	/** a trap springs: iron jaws snap shut on something that screams */
	snap(c: AudioContext, t: number) {
		const o = out(c, 0.9, 0.3)
		noise(c, o, { t, a: 0.001, rel: 0.06, peak: 0.9, f: 3200, q: 2 })
		tone(c, o, { f: 1800, to: 900, type: 'square', t, a: 0.001, rel: 0.08, peak: 0.12, lp: 4000 })
		tone(c, o, { f: 2400, t: t + 0.01, a: 0.001, rel: 0.35, peak: 0.05 })
		SFX.shriek(c, t + 0.12)
	},
	/** a streetcar a few blocks off: the rumble of iron wheels on the rails, and its bell, twice */
	streetcar(c: AudioContext, t: number, vol = 1) {
		const pan = rnd(-0.8, 0.8)
		const o = out(c, 0.35 * vol, 0.6, pan)
		noise(c, o, { t, a: 2.2, hold: 1.2, rel: 2.8, peak: 0.45, brown: true, type: 'lowpass', f: 140, to: 260 })
		noise(c, o, { t: t + 0.8, a: 1.5, hold: 1, rel: 2, peak: 0.06, type: 'bandpass', f: 1900, q: 6 })
		const b = out(c, 0.09 * vol, 0.8, pan)
		for (const d of [1.2, 1.55]) tone(c, b, { f: 1318, t: t + d, a: 0.002, rel: 0.9, peak: 0.5, type: 'triangle' })
	},
	/** a jazz band behind a speakeasy door: muffled piano and a muted horn, a bar or two, then the door shuts */
	jazz(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.12 * vol, 0.5, rnd(-0.7, 0.7))
		const scale = [196, 233.1, 261.6, 277.2, 293.7, 349.2, 392, 466.2]
		const beat = rnd(0.22, 0.28)
		const notes = 8 + Math.floor(Math.random() * 8)
		let s = t
		for (let i = 0; i < notes; i++) {
			// swung eighths: long, short
			s += beat * (i % 2 ? 0.66 : 1.34)
			tone(c, o, { f: scale[(i * 3) % 4] / 2, t: s, a: 0.005, rel: 0.25, peak: 0.35, type: 'triangle', lp: 500 })
			if (Math.random() < 0.55) tone(c, o, { f: scale[Math.floor(Math.random() * scale.length)], t: s, a: 0.03, hold: beat * 0.6, rel: 0.12, peak: 0.22, type: 'sawtooth', lp: 750, vib: 4, vibRate: 5.5 })
		}
	},
	/** the band in the penthouse: a walking bass, brushes on two and four, piano off the beat, a muted cornet over it */
	swing(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.13 * vol, 0.45, rnd(-0.35, 0.1))
		const beat = rnd(0.34, 0.4)
		const bars: [number[], number[]][] = [
			[[87.3, 110, 130.8, 146.8], [220, 261.6, 311.1, 392]],
			[[116.5, 146.8, 174.6, 164.8], [233.1, 293.7, 349.2, 415.3]],
			[[98, 116.5, 146.8, 138.6], [233.1, 293.7, 349.2, 440]],
			[[130.8, 110, 98, 82.4], [233.1, 261.6, 329.6, 440]],
		]
		bars.forEach(([walk, chord], b) => {
			const s = t + b * beat * 4
			walk.forEach((f, k) => {
				tone(c, o, { f, t: s + k * beat, a: 0.008, rel: beat * 0.95, peak: 0.6, type: 'triangle', lp: 700 })
				if (k % 2) noise(c, o, { t: s + k * beat, a: 0.015, rel: 0.12, peak: 0.14, type: 'highpass', f: 5000, q: 0.5 })
			})
			for (const at of [0.67, 2.67]) if (Math.random() < 0.8) for (const f of chord.slice(0, 3)) tone(c, o, { f, t: s + at * beat, a: 0.004, rel: 0.22, peak: 0.13, type: 'triangle' })
			for (const at of [0, 0.67, 1.67, 2, 2.67, 3.67]) {
				if (Math.random() < 0.45) continue
				tone(c, o, { f: chord[Math.floor(Math.random() * 4)] * 2, t: s + at * beat, a: 0.025, hold: beat * 0.35, rel: 0.12, peak: 0.16, type: 'sawtooth', lp: 1500, vib: 5, vibRate: 5.5 })
			}
		})
	},
	/** the band stops: the cornet falls off its note, a glass breaks, and nobody says anything */
	bandstops(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.3 * vol, 0.5)
		tone(c, o, { f: 523.3, to: 196, t, a: 0.02, hold: 0.25, rel: 0.5, peak: 0.3, type: 'sawtooth', lp: 1500, glide: 0.7 })
		tone(c, o, { f: 87.3, to: 58, t: t + 0.1, a: 0.01, rel: 1, peak: 0.6, type: 'triangle', glide: 0.8 })
		noise(c, o, { t: t + 0.9, a: 0.001, rel: 0.2, peak: 0.6, type: 'highpass', f: 3500 })
		for (let i = 0; i < 7; i++) bellAt(c, o, rnd(2600, 6000), t + 0.9 + i * rnd(0.02, 0.09), 0.5, 0.12)
	},
	/** wet clicks in the dark: something with too many mouths, close */
	clicks(c: AudioContext, t: number, vol = 1) {
		const pan = rnd(-0.9, 0.9)
		const n = 4 + Math.floor(Math.random() * 7)
		for (let i = 0; i < n; i++) {
			const s = t + i * rnd(0.05, 0.16)
			const o = out(c, 0.22 * vol, 0.7, pan)
			noise(c, o, { t: s, a: 0.002, rel: 0.03, peak: 0.6, f: rnd(1800, 3600), q: 9 })
			tone(c, o, { f: rnd(240, 420), to: rnd(90, 160), t: s, a: 0.003, rel: 0.05, peak: 0.25, glide: 0.05 })
		}
	},
	/** the Dimensional Shambler: a tearing, rising screech that bends back down into a gurgle */
	screech(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.24 * vol, 0.8, rnd(-0.5, 0.5))
		tone(c, o, { f: 380, to: 2400, type: 'sawtooth', t, a: 0.15, hold: 0.35, rel: 0.8, peak: 0.4, lp: 3200, glide: 0.5, vib: 60, vibRate: 23 })
		tone(c, o, { f: 401, to: 2280, type: 'square', t, a: 0.15, hold: 0.3, rel: 0.7, peak: 0.12, lp: 2600, glide: 0.55 })
		noise(c, o, { t, a: 0.1, hold: 0.4, rel: 0.9, peak: 0.3, f: 1500, to: 300, q: 2 })
		tone(c, o, { f: 140, to: 55, type: 'sawtooth', t: t + 0.9, a: 0.1, hold: 0.3, rel: 0.6, peak: 0.25, lp: 400, vib: 12, vibRate: 9 })
	},
	/** something abducts a card: a sucking rush downward into nothing */
	abduct(c: AudioContext, t: number) {
		const o = out(c, 0.4, 0.9)
		noise(c, o, { t, a: 0.05, hold: 0.25, rel: 0.7, peak: 0.6, f: 2400, to: 120, q: 3 })
		tone(c, o, { f: 330, to: 40, type: 'sawtooth', t, a: 0.02, hold: 0.2, rel: 0.6, peak: 0.25, lp: 900, glide: 0.8 })
	},
	/** a rescue: a hand pulled up out of the dark, a rising, hopeful chord */
	rescue(c: AudioContext, t: number) {
		const o = out(c, 0.3, 0.8)
		noise(c, o, { t, a: 0.3, hold: 0.1, rel: 0.5, peak: 0.3, f: 200, to: 2000, q: 2 })
		for (const [f, d] of [[293.7, 0.1], [370, 0.25], [440, 0.4], [587.3, 0.55]] as const) tone(c, o, { f, t: t + d, a: 0.02, hold: 0.3, rel: 1.2, peak: 0.25, type: 'triangle' })
	},
	/** a chaos token sealed on the scenario reference card: a heavy click and a low ring */
	seal(c: AudioContext, t: number) {
		const o = out(c, 0.4, 0.6)
		noise(c, o, { t, a: 0.002, rel: 0.08, peak: 0.8, f: 900, q: 2 })
		tone(c, o, { f: 196, t, a: 0.005, hold: 0.2, rel: 1.6, peak: 0.3, type: 'triangle' })
		tone(c, o, { f: 293.7, t: t + 0.02, a: 0.005, hold: 0.1, rel: 1.2, peak: 0.15, type: 'sine' })
	},
	/** Mr. Moore's boat: the old engine coughing into life and chugging away (Devil Reef) */
	engine(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.4 * vol, 0.3)
		noise(c, o, { t, a: 0.02, rel: 0.12, peak: 0.5, brown: true, type: 'lowpass', f: 300 })
		const n = 14
		for (let i = 0; i < n; i++) {
			const s = t + 0.25 + i * (0.16 - i * 0.004)
			const fade = 1 - i / (n + 2)
			tone(c, o, { f: 58, to: 44, type: 'sawtooth', t: s, a: 0.005, rel: 0.11, peak: 0.42 * fade, lp: 260, glide: 0.1 })
			noise(c, o, { t: s, a: 0.003, rel: 0.07, peak: 0.16 * fade, brown: true, type: 'lowpass', f: 520 })
		}
		noise(c, o, { t: t + 0.4, a: 0.6, hold: 1.2, rel: 1.4, peak: 0.12, brown: true, type: 'lowpass', f: 260, to: 520 })
	},
	/** a 1920s motorcar pulling away: the engine winding up through two gears, gravel under the tyres */
	drive(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.42 * vol, 0.2)
		for (const [d, f, to, len] of [[0, 46, 98, 0.75], [0.9, 62, 128, 1.3]] as const) {
			tone(c, o, { f, to, type: 'sawtooth', t: t + d, a: 0.06, hold: len, rel: 0.25, peak: 0.34, lp: 420, glide: len, vib: 3, vibRate: 23 })
			tone(c, o, { f: f * 1.5, to: to * 1.5, type: 'square', t: t + d, a: 0.06, hold: len, rel: 0.25, peak: 0.08, lp: 600, glide: len })
		}
		noise(c, o, { t, a: 0.25, hold: 1.5, rel: 0.9, peak: 0.2, f: 1500, q: 0.6 })
		for (let i = 0; i < 12; i++) noise(c, o, { t: t + rnd(0.1, 2), a: 0.002, rel: 0.03, peak: 0.2, f: rnd(1800, 4200), q: 3 })
	},
	/** the engine cut: a few last coughs, a tick of cooling metal */
	stall(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.4 * vol, 0.3)
		for (let i = 0; i < 6; i++) tone(c, o, { f: 64 - i * 4, to: 36, type: 'sawtooth', t: t + i * (0.1 + i * 0.03), a: 0.005, rel: 0.12, peak: 0.4 - i * 0.05, lp: 300, glide: 0.1 })
		for (const d of [1.3, 1.75, 2.5]) tone(c, o, { f: 2100, to: 1900, t: t + d, a: 0.001, rel: 0.05, peak: 0.07, glide: 0.04 })
	},
	/** tyres losing the road */
	skid(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.34 * vol, 0.4)
		tone(c, o, { f: 980, to: 700, type: 'sawtooth', t, a: 0.04, hold: 0.45, rel: 0.3, peak: 0.16, lp: 2400, vib: 40, vibRate: 31, glide: 0.7 })
		noise(c, o, { t, a: 0.04, hold: 0.5, rel: 0.4, peak: 0.4, f: 1300, to: 800, q: 4 })
	},
	/** pistol shots a few blocks off: dull cracks bouncing between brick walls (One Last Job) */
	gunfire(c: AudioContext, t: number, vol = 1) {
		const pan = rnd(-0.9, 0.9)
		const n = 1 + Math.floor(Math.random() * 4)
		let s = t
		for (let i = 0; i < n; i++) {
			const o = out(c, 0.28 * vol, 0.85, pan)
			noise(c, o, { t: s, a: 0.001, rel: 0.09, peak: 0.9, f: rnd(700, 1100), q: 0.7 })
			noise(c, o, { t: s, a: 0.002, rel: 0.5, peak: 0.25, brown: true, type: 'lowpass', f: 420 })
			s += rnd(0.18, 0.9)
		}
	},
	/** a Thompson gun rattling off a burst, far away, then a second answering it */
	tommy(c: AudioContext, t: number, vol = 1) {
		for (const [d, pan] of [[0, rnd(-0.9, -0.2)], [rnd(0.9, 2.2), rnd(0.2, 0.9)]] as const) {
			const n = 6 + Math.floor(Math.random() * 8)
			for (let i = 0; i < n; i++) {
				const o = out(c, 0.16 * vol, 0.9, pan)
				noise(c, o, { t: t + d + i * 0.075, a: 0.001, rel: 0.06, peak: 0.8, f: 900, q: 0.8 })
				noise(c, o, { t: t + d + i * 0.075, a: 0.002, rel: 0.25, peak: 0.12, brown: true, type: 'lowpass', f: 380 })
			}
		}
	},
	/** a beat cop's whistle, two shrill blasts down a side street */
	whistle(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.07 * vol, 0.8, rnd(-0.8, 0.8))
		for (const [d, len] of [[0, 0.35], [0.5, 0.9]] as const) tone(c, o, { f: 2650, type: 'sine', t: t + d, a: 0.02, hold: len, rel: 0.1, peak: 0.5, vib: 90, vibRate: 31 })
	},
	/** a car horn somewhere behind you on the dark road: two flat reeds, a little out of tune */
	horn(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.3 * vol, 0.6, rnd(-0.5, 0.1))
		for (const [d, len] of [[0, 0.22], [0.36, 0.75]] as const) {
			tone(c, o, { f: 311, to: 306, type: 'sawtooth', t: t + d, a: 0.02, hold: len, rel: 0.12, peak: 0.24, lp: 1500 })
			tone(c, o, { f: 376, to: 368, type: 'sawtooth', t: t + d, a: 0.02, hold: len, rel: 0.12, peak: 0.2, lp: 1500 })
		}
	},
	/** somebody going over the side, or climbing back in: a slap of water and a wash of drops */
	splash(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.5 * vol, 0.4, rnd(-0.4, 0.4))
		noise(c, o, { t, a: 0.005, hold: 0.04, rel: 0.5, peak: 0.7, f: 900, to: 300, q: 0.8 })
		noise(c, o, { t: t + 0.05, a: 0.1, hold: 0.2, rel: 0.9, peak: 0.25, brown: true, type: 'lowpass', f: 700 })
		for (let i = 0; i < 10; i++) {
			const f = rnd(600, 1600)
			tone(c, out(c, 0.3 * vol, 0.5, rnd(-0.7, 0.7)), { f, to: f * 2, t: t + rnd(0.1, 0.9), a: 0.002, rel: 0.05, peak: 0.25, glide: 0.04 })
		}
	},
	/** the hull straining against the swell: a long wooden groan and a knock of rope */
	hull(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.3 * vol, 0.5, rnd(-0.6, 0.6))
		tone(c, o, { f: rnd(95, 130), to: rnd(70, 90), type: 'sawtooth', t, a: 0.4, hold: 0.5, rel: 0.6, peak: 0.25, lp: 420, vib: 7, vibRate: 11 })
		noise(c, o, { t: t + 0.3, a: 0.2, hold: 0.4, rel: 0.4, peak: 0.12, f: 380, q: 6 })
		noise(c, o, { t: t + 1.4, a: 0.002, rel: 0.08, peak: 0.25, f: 1100, q: 3 })
	},
	/** The Terror of Devil Reef breaking the surface: a wall of water and a bellow from somewhere under it */
	terror(c: AudioContext, t: number) {
		const o = out(c, 0.9, 0.45)
		noise(c, o, { t, a: 0.6, hold: 0.8, rel: 2.4, peak: 0.7, brown: true, type: 'lowpass', f: 200, to: 900 })
		tone(c, o, { f: 48, to: 30, type: 'sawtooth', t: t + 0.5, a: 0.4, hold: 1.2, rel: 1.6, peak: 0.5, lp: 260, vib: 3, vibRate: 7 })
		tone(c, o, { f: 97, to: 61, type: 'sawtooth', t: t + 0.6, a: 0.3, hold: 1, rel: 1.4, peak: 0.25, lp: 520, vib: 9, vibRate: 13 })
		tone(c, o, { f: 410, to: 190, type: 'sawtooth', t: t + 0.9, a: 0.4, hold: 0.6, rel: 1.2, peak: 0.06, lp: 1400, vib: 30, vibRate: 8 })
	},
	/** the foghorn at Falcon Point: two reeds and a lot of air, then the grunt as it cuts off, coming back off the cliffs */
	foghorn(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.42 * vol, 0.9)
		for (const [f, p] of [[87.3, 0.34], [88.1, 0.26], [130.8, 0.1], [174.6, 0.07]] as const) tone(c, o, { f, type: 'sawtooth', t, a: 0.35, hold: 1.9, rel: 0.5, peak: p, lp: 420 })
		noise(c, o, { t, a: 0.4, hold: 1.8, rel: 0.6, peak: 0.1, f: 260, q: 1.5 })
		tone(c, o, { f: 74, to: 52, type: 'sawtooth', t: t + 2.3, a: 0.05, hold: 0.15, rel: 0.5, peak: 0.36, lp: 300 })
		const far = out(c, 0.1 * vol, 1, rnd(-0.7, 0.7))
		tone(c, far, { f: 86.6, type: 'sawtooth', t: t + 3.1, a: 0.5, hold: 1.2, rel: 1.4, peak: 0.3, lp: 260 })
	},
	/** the Holding Cells: an iron door slammed, the bolt, a chain dropped on wet stone */
	gate(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.55 * vol, 0.75)
		noise(c, o, { t, a: 0.002, rel: 0.25, peak: 0.8, brown: true, type: 'lowpass', f: 500 })
		for (const [f, p] of [[173, 0.3], [287, 0.22], [461, 0.16], [733, 0.1], [1190, 0.05]] as const) tone(c, o, { f, t, a: 0.002, rel: 1.5, peak: p, type: 'triangle' })
		noise(c, o, { t: t + 0.42, a: 0.002, rel: 0.06, peak: 0.6, f: 1500, q: 3 })
		for (let i = 0; i < 9; i++) tone(c, o, { f: rnd(1700, 3600), t: t + 0.7 + i * rnd(0.05, 0.09), a: 0.001, rel: 0.07, peak: 0.07, type: 'triangle' })
	},
	/** a chain shifting somewhere in the dark */
	chains(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.3 * vol, 0.9, rnd(-0.8, 0.8))
		for (let i = 0; i < 12; i++) tone(c, o, { f: rnd(1500, 3400), t: t + i * rnd(0.05, 0.11), a: 0.001, rel: 0.08, peak: 0.12, type: 'triangle' })
	},
	/** Hideous Lullaby: a mother's humming, underwater, every third note sagging out of tune */
	lullaby(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.24 * vol, 1, rnd(-0.4, 0.4))
		const notes = [329.6, 392, 293.7, 329.6, 261.6, 233.1]
		notes.forEach((f, i) => {
			tone(c, o, { f: f / 2, to: (f / 2) * (i % 3 === 2 ? 0.93 : 1.003), t: t + i * 0.62, a: 0.14, hold: 0.28, rel: 0.5, peak: 0.42, vib: 5, vibRate: 5.5 })
			tone(c, o, { f: f / 2 + 1.7, t: t + i * 0.62 + 0.04, a: 0.18, hold: 0.24, rel: 0.6, peak: 0.16, type: 'triangle', lp: 700 })
		})
	},
	/** the great lamp turning over on its rollers: a slow iron tick and a hum of clockwork */
	lamp(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.22 * vol, 0.6, 0.4)
		noise(c, o, { t, a: 0.4, hold: 1.4, rel: 0.6, peak: 0.12, f: 240, q: 5 })
		for (let i = 0; i < 4; i++) noise(c, o, { t: t + i * 0.55, a: 0.002, rel: 0.05, peak: 0.5, f: 1900, q: 5 })
	},
	/** the Esoteric Order at prayer: one voice calls, the hall answers a half-step off, a drum under every second word */
	litany(c: AudioContext, t: number, vol = 1) {
		const say = (o: AudioNode, f: number, s: number, len: number, vowel: number, peak: number) => {
			const osc = c.createOscillator()
			osc.type = 'sawtooth'
			osc.frequency.setValueAtTime(f * 1.02, s)
			osc.frequency.exponentialRampToValueAtTime(f, s + 0.12)
			const g = c.createGain()
			env(g.gain, s, 0.07, peak, len * 0.55, len * 0.4)
			for (const [m, q] of [[1, 5], [2.4, 8]] as const) {
				const b = c.createBiquadFilter()
				b.type = 'bandpass'
				b.Q.value = q
				b.frequency.setValueAtTime(vowel * m * 0.8, s)
				b.frequency.linearRampToValueAtTime(vowel * m, s + len * 0.4)
				osc.connect(b).connect(g)
			}
			g.connect(o)
			osc.start(s)
			osc.stop(s + len + 0.3)
		}
		const vowels = [420, 620, 350, 560, 300]
		const priest = out(c, 0.75 * vol, 0.8, rnd(-0.3, 0.3))
		;[146.8, 146.8, 155.6, 138.6].forEach((f, i) => say(priest, f, t + i * 0.46, i === 3 ? 0.9 : 0.42, vowels[i], 0.5))
		const hall = t + 2.3
		const lines = [73.4, 73.4, 77.8, 73.4, 69.3]
		for (let v = 0; v < 5; v++) {
			const o = out(c, 0.5 * vol, 0.9, -0.8 + v * 0.4)
			const late = rnd(0, 0.07)
			lines.forEach((f, i) => say(o, f * (v % 2 ? 1.498 : 2) * rnd(0.994, 1.006), hall + late + i * 0.52, i === 4 ? 1.5 : 0.46, vowels[(i + 1) % 5], 0.3))
		}
		const drum = out(c, 0.55 * vol, 0.7)
		for (const d of [0, 1.04, 2.08]) tone(c, drum, { f: 92, to: 48, t: hall + d, a: 0.004, rel: 0.5, peak: 0.7, glide: 0.12 })
	},
	/** a bronze gong struck once under the hall: the note blooms after the blow and takes its time to go */
	gong(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.5 * vol, 0.8)
		noise(c, o, { t, a: 0.003, rel: 0.2, peak: 0.25, f: 420, q: 1 })
		for (const [f, p, a] of [[82, 0.42, 0.02], [121, 0.26, 0.05], [167, 0.22, 0.2], [229, 0.14, 0.5], [351, 0.08, 0.7], [517, 0.04, 0.8]] as const) tone(c, o, { f, to: f * 0.985, t, a, hold: 0.2, rel: 4.2 - a, peak: p, vib: f * 0.004, vibRate: 3.1 })
	},
	/** a slab of stone dragged over stone, and the boom as it seats */
	stone(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.7 * vol, 0.6)
		noise(c, o, { t, a: 0.15, hold: 0.9, rel: 0.2, peak: 0.7, brown: true, f: 240, to: 170, q: 2, trem: 19 })
		noise(c, o, { t, a: 0.2, hold: 0.8, rel: 0.2, peak: 0.1, f: 1300, q: 1.5, trem: 27 })
		tone(c, o, { f: 78, to: 38, t: t + 1.2, a: 0.004, rel: 0.9, peak: 0.8, glide: 0.2 })
		noise(c, o, { t: t + 1.2, a: 0.003, rel: 0.6, peak: 0.7, brown: true, type: 'lowpass', f: 320 })
	},
	/** Dagon asleep: one breath, in like a tide going out, held, then let go through a throat the size of a church */
	slumber(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.8 * vol, 0.7)
		noise(c, o, { t, a: 1.7, hold: 0.1, rel: 0.4, peak: 0.4, brown: true, type: 'lowpass', f: 150, to: 520 })
		noise(c, o, { t: t + 2.6, a: 0.5, hold: 0.7, rel: 2, peak: 0.65, brown: true, type: 'lowpass', f: 420, to: 110, trem: 11 })
		tone(c, o, { f: 58, to: 41, type: 'sawtooth', t: t + 2.6, a: 0.5, hold: 0.8, rel: 1.8, peak: 0.4, lp: 260, vib: 3, vibRate: 11 })
		tone(c, o, { f: 116, to: 80, type: 'sawtooth', t: t + 2.7, a: 0.5, hold: 0.6, rel: 1.5, peak: 0.12, lp: 460, vib: 5, vibRate: 11 })
	},
	/** Dagon awake: a heartbeat of nothing, then the bellow, the rock shaking loose and the whole sea answering */
	awaken(c: AudioContext, t: number) {
		const o = out(c, 1, 0.6)
		tone(c, o, { f: 64, to: 30, t, a: 0.004, rel: 0.8, peak: 0.9, glide: 0.3 })
		const s = t + 0.55
		for (const [f, to, p, lp] of [[52, 33, 0.5, 300], [79, 47, 0.36, 520], [156, 88, 0.2, 900], [167, 97, 0.16, 1100], [470, 208, 0.07, 1900]] as const) tone(c, o, { f, to, type: 'sawtooth', t: s, a: 0.25, hold: 1.5, rel: 2.2, peak: p, lp, vib: f * 0.07, vibRate: 9 })
		noise(c, o, { t: s, a: 0.3, hold: 1.6, rel: 2.2, peak: 0.7, brown: true, f: 520, to: 160, q: 2, trem: 21 })
		noise(c, o, { t: s + 1.4, a: 0.7, hold: 0.6, rel: 2.6, peak: 0.6, brown: true, type: 'lowpass', f: 240, to: 1000 })
		for (let i = 0; i < 9; i++) noise(c, out(c, 0.5, 0.5, rnd(-0.8, 0.8)), { t: s + rnd(0.6, 3.2), a: 0.002, rel: 0.18, peak: 0.5, brown: true, f: rnd(200, 600), q: 1.4 })
	},
	/** the maelstrom: a mass of water going round you, ear to ear, with the drain howling in the middle of it */
	whirl(c: AudioContext, t: number, vol = 1) {
		for (let i = 0; i < 6; i++) noise(c, out(c, 0.6 * vol, 0.4, Math.sin((i * Math.PI) / 2.5) * 0.9), { t: t + i * 0.42, a: 0.32, hold: 0.06, rel: 0.55, peak: 0.55, brown: true, f: 300 + i * 90, to: 620 + i * 60, q: 1.2 })
		const o = out(c, 0.4 * vol, 0.7)
		tone(c, o, { f: 92, to: 58, type: 'sawtooth', t, a: 0.9, hold: 0.8, rel: 1.4, peak: 0.22, lp: 240, vib: 5, vibRate: 2.4 })
	},
	/** Y'ha-nthlei singing: glassy voices that slide into a chord no choir would hold */
	choir(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.3 * vol, 1)
		for (const [f, to, d, p] of [[196, 207.7, 0, 0.2], [293.7, 277.2, 0.5, 0.16], [415.3, 392, 1, 0.12], [587.3, 622.3, 1.5, 0.07], [98, 92.5, 0.2, 0.26]] as const) tone(c, o, { f, to, type: 'triangle', t: t + d, a: 1.1, hold: 1.1, rel: 2.2, peak: p, vib: f * 0.012, vibRate: rnd(3.2, 5.4), lp: 1700, glide: 2.6 })
		noise(c, o, { t: t + 0.4, a: 1.2, hold: 0.8, rel: 1.8, peak: 0.05, f: 2300, q: 7 })
	},
	/** water let out of a hall: a rush, then the last of it going down in gulps */
	gurgle(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.6 * vol, 0.5)
		noise(c, o, { t, a: 0.12, hold: 0.7, rel: 1.1, peak: 0.55, brown: true, f: 900, to: 220, q: 1 })
		for (let i = 0; i < 7; i++) tone(c, o, { f: rnd(150, 230), to: rnd(330, 520), t: t + 0.7 + i * rnd(0.12, 0.17), a: 0.015, hold: 0.02, rel: 0.09, peak: 0.24, glide: 0.09 })
	},
	/** Hydra asleep: a higher breath than his, through many teeth, with something singing in it */
	hydraSleeps(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.7 * vol, 0.8)
		noise(c, o, { t, a: 1.2, hold: 0.2, rel: 0.4, peak: 0.12, f: 900, to: 2100, q: 2 })
		noise(c, o, { t: t + 2, a: 0.4, hold: 0.8, rel: 1.8, peak: 0.16, f: 2400, to: 700, q: 2.4, trem: 23 })
		tone(c, o, { f: 104, to: 78, type: 'sawtooth', t: t + 2, a: 0.5, hold: 0.8, rel: 1.6, peak: 0.24, lp: 420, vib: 5, vibRate: 14 })
		tone(c, o, { f: 311, to: 277, t: t + 2.3, a: 0.7, hold: 0.4, rel: 1.3, peak: 0.05, vib: 7, vibRate: 5 })
	},
	/** Hydra awake: the breath stops; a shriek that starts under the sea and ends over it, and a second one inside it */
	hydraWakes(c: AudioContext, t: number) {
		const o = out(c, 0.9, 0.7)
		noise(c, o, { t, a: 0.3, hold: 0, rel: 0.15, peak: 0.2, f: 1200, to: 3200, q: 2 })
		const s = t + 0.55
		for (const [f, to, p, lp] of [[88, 61, 0.42, 420], [176, 311, 0.22, 1200], [187, 293, 0.2, 1300], [622, 988, 0.07, 2600], [660, 932, 0.06, 2600]] as const) tone(c, o, { f, to, type: 'sawtooth', t: s, a: 0.2, hold: 1.4, rel: 1.9, peak: p, lp, vib: f * 0.06, vibRate: 13, glide: 1.4 })
		noise(c, o, { t: s, a: 0.2, hold: 1.4, rel: 1.8, peak: 0.24, f: 1500, to: 480, q: 1.6, trem: 27 })
		noise(c, o, { t: s, a: 0.4, hold: 1.4, rel: 2.4, peak: 0.6, brown: true, type: 'lowpass', f: 700, to: 160 })
	},
	/** the campaign is lost: the horn of the sea, the city answering, and the water closing over */
	drowned(c: AudioContext, t: number) {
		SFX.surf(c, t, 1.5)
		SFX.gong(c, t + 0.4, 1)
		SFX.choir(c, t + 1, 1.5)
		SFX.surf(c, t + 2.6, 1.7)
		const o = out(c, 0.7, 0.8)
		tone(c, o, { f: 65.4, to: 32.7, type: 'sawtooth', t: t + 1, a: 1.2, hold: 2, rel: 3, peak: 0.3, lp: 260 })
	},
	/** a carthorse on cobbles, iron-rimmed wheels behind it */
	hooves(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.4 * vol, 0.3, rnd(-0.6, 0.6))
		for (let i = 0; i < 14; i++) {
			const s = t + i * 0.21 + (i % 2) * 0.06
			noise(c, o, { t: s, a: 0.002, rel: 0.05, peak: 0.5 - Math.abs(i - 7) * 0.05, f: i % 2 ? 900 : 1250, q: 7 })
			tone(c, o, { f: i % 2 ? 210 : 260, to: 120, t: s, a: 0.002, rel: 0.05, peak: 0.16 })
		}
		noise(c, o, { t, a: 0.9, hold: 1.2, rel: 1.1, peak: 0.1, brown: true, f: 320, q: 0.8, trem: 11 })
	},
	/** somebody, streets away: it starts, climbs, and is cut off */
	scream(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.22 * vol, 1, rnd(-0.7, 0.7))
		const f = rnd(560, 700)
		tone(c, o, { f, to: f * 1.75, type: 'sawtooth', t, a: 0.08, hold: 0.5, rel: 0.35, peak: 0.3, vib: 26, vibRate: 8, lp: 2300 })
		tone(c, o, { f: f * 1.5, to: f * 2.5, type: 'triangle', t: t + 0.05, a: 0.1, hold: 0.45, rel: 0.3, peak: 0.16, vib: 40, vibRate: 11 })
		noise(c, o, { t, a: 0.1, hold: 0.45, rel: 0.25, peak: 0.12, f: 2600, q: 2 })
	},
	/** Julia Stern: a breath drawn in through too many teeth, then the hiss */
	hiss(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.75 * vol, 0.45)
		noise(c, o, { t, a: 0.5, rel: 0.12, peak: 0.22, f: 900, to: 2600, q: 2.5 })
		noise(c, o, { t: t + 0.62, a: 0.03, hold: 0.7, rel: 1.1, peak: 0.42, type: 'highpass', f: 3000, trem: 27 })
		tone(c, o, { f: 340, to: 92, type: 'sawtooth', t: t + 0.6, a: 0.04, hold: 0.4, rel: 1.3, peak: 0.24, vib: 34, vibRate: 19, lp: 1300 })
		tone(c, o, { f: 1480, to: 690, type: 'sawtooth', t: t + 0.6, a: 0.05, hold: 0.25, rel: 0.7, peak: 0.07, vib: 90, vibRate: 23, lp: 3600 })
	},
	/** feeding: something wet, close to the ground */
	feed(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.7 * vol, 0.25)
		for (let i = 0; i < 5; i++) {
			const s = t + i * rnd(0.17, 0.26)
			noise(c, o, { t: s, a: 0.02, rel: 0.12, peak: 0.45, f: rnd(420, 900), to: 180, q: 4, brown: true })
			tone(c, o, { f: rnd(190, 260), to: 70, t: s + 0.02, a: 0.01, rel: 0.11, peak: 0.2 })
		}
	},
	/** a blood token: one heavy drop, and the pulse under it */
	blood(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.8 * vol, 0.55)
		tone(c, o, { f: 620, to: 1250, t, a: 0.004, rel: 0.09, peak: 0.22, glide: 0.06 })
		tone(c, o, { f: 66, to: 40, t: t + 0.05, a: 0.01, rel: 0.4, peak: 0.6 })
		tone(c, o, { f: 60, to: 38, t: t + 0.33, a: 0.01, rel: 0.5, peak: 0.42 })
	},
	/** a cleaver on the block: bone, wood, the blade still ringing */
	cleaver(c: AudioContext, t: number, vol = 1, blows = 0) {
		const o = out(c, 0.55 * vol, 0.4, rnd(-0.6, 0.6))
		const n = blows || 2 + Math.floor(Math.random() * 3)
		for (let i = 0; i < n; i++) {
			const s = t + i * 0.62 + rnd(0, 0.05)
			noise(c, o, { t: s, a: 0.001, rel: 0.05, peak: 0.6, f: 1700, q: 1.2 })
			tone(c, o, { f: 170, to: 70, t: s, a: 0.002, rel: 0.13, peak: 0.6 })
			tone(c, o, { f: 2630, t: s, a: 0.002, rel: 0.4, peak: 0.045 })
			tone(c, o, { f: 3890, t: s, a: 0.002, rel: 0.25, peak: 0.025 })
		}
	},
	/** a side of beef pushed along the overhead rail: the trolley's wheels, then the hooks knocking together */
	hooks(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.5 * vol, 0.5, rnd(-0.6, 0.6))
		noise(c, o, { t, a: 0.3, hold: 0.7, rel: 0.4, peak: 0.12, f: 1900, to: 1300, q: 3, trem: 14 })
		noise(c, o, { t, a: 0.3, hold: 0.7, rel: 0.4, peak: 0.3, brown: true, f: 260, q: 1.5, trem: 14 })
		for (let i = 0; i < 5; i++) {
			const s = t + 1.15 + i * rnd(0.12, 0.2)
			const f = rnd(1500, 2300)
			tone(c, o, { f, t: s, a: 0.002, rel: 0.32, peak: 0.13 / (1 + i * 0.4) })
			tone(c, o, { f: f * 1.51, t: s, a: 0.002, rel: 0.2, peak: 0.07 / (1 + i * 0.4) })
		}
	},
	/** the line shaft taking up a load: thump and clank, thump and clank */
	machine(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.5 * vol, 0.3, rnd(-0.4, 0.4))
		for (let i = 0; i < 7; i++) {
			const s = t + i * 0.42
			const p = 1 - Math.abs(i - 3) * 0.2
			tone(c, o, { f: 96, to: 52, t: s, a: 0.005, rel: 0.17, peak: 0.6 * p })
			noise(c, o, { t: s + 0.2, a: 0.002, rel: 0.08, peak: 0.2 * p, f: 2100, q: 5 })
		}
	},
	/** a valve lets go */
	steam(c: AudioContext, t: number, vol = 1) {
		noise(c, out(c, 0.5 * vol, 0.3, rnd(-0.6, 0.6)), { t, a: 0.04, hold: 0.5, rel: 0.9, peak: 0.24, type: 'highpass', f: 2600, to: 5200 })
	},
	/** the plant's whistle: the shift is over */
	shift(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.4 * vol, 0.8)
		for (const [f, p] of [[392, 0.2], [493.9, 0.15], [587.3, 0.11]] as const) tone(c, o, { f: f * 0.93, to: f, type: 'triangle', t, a: 0.12, hold: 1.1, rel: 0.5, peak: p, glide: 0.2, vib: 3, vibRate: 7 })
		noise(c, o, { t, a: 0.05, hold: 1.2, rel: 0.6, peak: 0.12, type: 'highpass', f: 2400 })
	},
	/** a ring of keys on somebody's belt */
	keys(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.4 * vol, 0.4, rnd(-0.5, 0.5))
		for (let i = 0; i < 9; i++) tone(c, o, { f: rnd(2800, 5200), t: t + Math.floor(i / 3) * 0.44 + (i % 3) * rnd(0.03, 0.06), a: 0.001, rel: 0.11, peak: 0.1 })
	},
	/** the beat in the walls: two strokes of a heart the size of a room, and what it pushes */
	throb(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.9 * vol, 0.6)
		for (const s of [0, 1.7]) {
			tone(c, o, { f: 58, to: 34, t: t + s, a: 0.02, rel: 0.45, peak: 0.75 })
			tone(c, o, { f: 50, to: 31, t: t + s + 0.38, a: 0.02, rel: 0.55, peak: 0.5 })
			noise(c, o, { t: t + s + 0.1, a: 0.12, rel: 0.6, peak: 0.24, brown: true, f: 320, to: 140, q: 1.4 })
		}
	},
	/** Zburamoarte feeding: long pulls, each swallowed, and a purr under it that is not contentment */
	gorge(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.8 * vol, 0.35)
		for (let i = 0; i < 4; i++) {
			const s = t + i * 0.52
			noise(c, o, { t: s, a: 0.2, rel: 0.1, peak: 0.42, f: 420, to: 1300, q: 4, brown: true })
			tone(c, o, { f: 230, to: 74, t: s + 0.3, a: 0.012, rel: 0.13, peak: 0.42 })
			noise(c, o, { t: s + 0.31, a: 0.01, rel: 0.09, peak: 0.3, f: 700, to: 240, q: 3 })
		}
		tone(c, o, { f: 49, to: 44, type: 'sawtooth', t, a: 0.4, hold: 1.2, rel: 0.9, peak: 0.24, lp: 260, vib: 5, vibRate: 21 })
	},
	/** Zburamoarte: a breath through the teeth, a shriek that splits in two, the bellow under it, and the wings coming open */
	zburamoarte(c: AudioContext, t: number, vol = 1) {
		const o = out(c, 0.9 * vol, 0.7)
		noise(c, o, { t, a: 0.6, rel: 0.12, peak: 0.24, f: 500, to: 2300, q: 2.2 })
		const s = t + 0.75
		for (const [f, to, p, lp] of [[58, 37, 0.5, 320], [87, 52, 0.36, 560], [311, 740, 0.17, 2100], [330, 587, 0.15, 2000], [880, 1480, 0.05, 3400]] as const) tone(c, o, { f, to, type: 'sawtooth', t: s, a: 0.09, hold: 1.1, rel: 1.6, peak: p, lp, vib: f * 0.08, vibRate: 17, glide: 0.8 })
		noise(c, o, { t: s, a: 0.1, hold: 1.1, rel: 1.5, peak: 0.6, brown: true, f: 640, to: 170, q: 2, trem: 29 })
		for (let i = 0; i < 4; i++) noise(c, o, { t: s + 0.9 + i * 0.44, a: 0.09, rel: 0.26, peak: 0.75 - i * 0.12, brown: true, type: 'lowpass', f: 520, to: 130 })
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

	// low drone, two voices beating against each other (in the Vale: a soft summer chord with one note slightly wrong)
	const drone: (readonly [number, number])[] = a === 'commons' ? [[65.4, 0.012], [66, 0.01], [98, 0.008]] : a === 'farm' ? [[43.7, 0.06], [44.1, 0.06], [65.4, 0.02], [87.3, 0.008]] : a === 'house' ? [[46.2, 0.07], [46.7, 0.07], [69.3, 0.025], [92.5, 0.012], [97.9, 0.006]] : a === 'rain' ? [[98, 0.02], [123.5, 0.014], [146.8, 0.012], [103.8, 0.005]] : a === 'forest' ? [[41.2, 0.07], [41.6, 0.07], [61.7, 0.025], [2093, 0.0015], [2099, 0.0015]] : a === 'penthouse' ? [[87.3, 0.014], [130.8, 0.009], [92.5, 0.003]] : a === 'feast' ? [[98, 0.025], [146.8, 0.018], [196, 0.012], [103.8, 0.006]] : a === 'dance' ? [[65.4, 0.02], [98, 0.014], [69.3, 0.008], [130.8, 0.006]] : a === 'mine' ? [[49, 0.08], [49.4, 0.08], [73.4, 0.03], [1567, 0.0025], [1574, 0.0025]] : a === 'vale' ? [[110, 0.03], [138.6, 0.02], [164.8, 0.02], [116.5, 0.008]] : a === 'morning' ? [[110, 0.022], [164.8, 0.016], [220, 0.01], [233.1, 0.004]] : a === 'heath' ? [[41.2, 0.06], [41.5, 0.06], [61.7, 0.015], [1975, 0.0012], [1983, 0.0012]] : a === 'innsmouth' ? [[48.9, 0.06], [49.3, 0.06], [73.4, 0.02], [77.8, 0.008]] : a === 'waterfront' ? [[73.4, 0.022], [110, 0.014], [146.8, 0.008], [155.6, 0.003]] : a === 'bloodmoon' ? [[41.2, 0.075], [41.7, 0.075], [61.7, 0.02], [58.3, 0.012], [87.3, 0.005]] : a === 'packing' ? [[58.3, 0.05], [58.9, 0.05], [116.5, 0.018], [174.6, 0.006]] : a === 'afterhours' || a === 'closing' ? [[49, 0.06], [49.3, 0.06], [98, 0.018], [103.8, 0.006]] : a === 'burrow' ? [[36.7, 0.085], [37.1, 0.085], [55, 0.022], [51.9, 0.012]] : a === 'brood' ? [[32.7, 0.1], [33.2, 0.1], [46.2, 0.03], [49, 0.018], [69.3, 0.008]] : a === 'arkham' || a === 'gangland' ? [[55, 0.04], [55.4, 0.04], [82.4, 0.015], [110, 0.006]] : a === 'otherworld' ? [[36.7, 0.09], [37.3, 0.09], [51.9, 0.03], [1244, 0.002], [1251, 0.002]] : a === 'road' ? [[48, 0.085], [48.7, 0.08], [96.5, 0.022], [73, 0.012]] : a === 'lighthouse' ? [[43.7, 0.06], [44, 0.06], [65.4, 0.022], [69.3, 0.006]] : a === 'grotto' ? [[36.7, 0.09], [37.1, 0.09], [55, 0.025], [58.3, 0.012]] : a === 'order' ? [[49, 0.06], [49.4, 0.06], [73.4, 0.026], [77.8, 0.01]] : a === 'undertow' ? [[36.7, 0.09], [37.2, 0.09], [55, 0.022], [77.8, 0.007]] : a === 'dagon' ? [[32.7, 0.1], [33.1, 0.1], [46.2, 0.035], [65.4, 0.016], [69.3, 0.008]] : a === 'maelstrom' ? [[36.7, 0.09], [37.4, 0.09], [51.9, 0.03], [73.4, 0.012]] : a === 'yhanthlei' ? [[41.2, 0.075], [41.6, 0.075], [61.7, 0.022], [87.3, 0.012], [233.1, 0.0035], [234.4, 0.0035]] : a === 'cataclysm' ? [[30.9, 0.11], [31.4, 0.11], [43.7, 0.04], [46.2, 0.03], [92.5, 0.01]] : a === 'homeward' ? [[55, 0.05], [55.6, 0.05], [110.4, 0.012], [82.4, 0.006]] : a === 'reef' ? [[41.2, 0.07], [41.7, 0.07], [61.7, 0.02], [82.4, 0.006]] : [[55, 0.09], [55.6, 0.09], [82.6, 0.04]]
	for (const [f, v] of drone) {
		const o = c.createOscillator()
		o.type = 'triangle'
		o.frequency.value = f
		const og = c.createGain()
		og.gain.value = v
		o.connect(og).connect(g)
		o.start(t)
		nodes.push(o)
	}

	if (a === 'mine') {
		// the mine breathes: a slow rumble deep in the rock
		const s = c.createBufferSource()
		s.buffer = brown
		s.loop = true
		const lp = c.createBiquadFilter()
		lp.type = 'lowpass'
		lp.frequency.value = 140
		const sg = c.createGain()
		sg.gain.value = 0.28
		lfo(0.04, 0.18, sg.gain)
		s.connect(lp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
	} else if (a === 'caves' || a === 'grotto' || a === 'undertow') {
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
	} else if (a === 'maelstrom' || a === 'yhanthlei' || a === 'cataclysm') {
		// the tunnels: water going round, from one ear to the other. The city: the slow pressure of the deep, with a bright
		// line of moving water over it. The Flood: the whole sea on the move
		const s = c.createBufferSource()
		s.buffer = brown
		s.loop = true
		const lp = c.createBiquadFilter()
		lp.type = 'lowpass'
		const sg = c.createGain()
		const city = a === 'yhanthlei'
		const turn = a === 'maelstrom' ? 0.17 : city ? 0.06 : 0.28
		lp.frequency.value = city ? 230 : a === 'maelstrom' ? 460 : 540
		sg.gain.value = city ? 0.24 : a === 'maelstrom' ? 0.34 : 0.42
		lfo(turn, city ? 80 : 240, lp.frequency)
		lfo(turn * 0.5, 0.12, sg.gain)
		s.connect(lp).connect(sg)
		if (c.createStereoPanner) {
			const pan = c.createStereoPanner()
			lfo(turn, city ? 0.25 : 0.75, pan.pan)
			sg.connect(pan).connect(g)
		} else sg.connect(g)
		s.start(t)
		nodes.push(s)
		if (city) {
			const w = c.createBufferSource()
			w.buffer = white
			w.loop = true
			const bp = c.createBiquadFilter()
			bp.type = 'bandpass'
			bp.frequency.value = 1500
			bp.Q.value = 6
			const wg = c.createGain()
			wg.gain.value = 0.011
			lfo(0.08, 600, bp.frequency)
			lfo(0.21, 0.007, wg.gain)
			w.connect(bp).connect(wg).connect(g)
			w.start(t)
			nodes.push(w)
		}
	} else if (a === 'order' || a === 'dagon') {
		// the hall: a hundred people murmuring the same words behind closed doors. The depths: something enormous breathing,
		// eight seconds in and out, in time with the eyes behind the table
		const deep = a === 'dagon'
		const s = c.createBufferSource()
		s.buffer = brown
		s.loop = true
		const bp = c.createBiquadFilter()
		bp.type = deep ? 'lowpass' : 'bandpass'
		bp.frequency.value = deep ? 260 : 340
		bp.Q.value = deep ? 0.8 : 3
		const sg = c.createGain()
		sg.gain.value = deep ? 0.3 : 0.12
		lfo(deep ? 0.125 : 0.24, deep ? 0.22 : 0.05, sg.gain)
		lfo(deep ? 0.125 : 1.9, deep ? 140 : 70, bp.frequency)
		s.connect(bp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
	} else if (a === 'feast' || a === 'commons' || a === 'penthouse') {
		// the Commons at dinner: a murmur of fifty voices, rising and falling
		const s = c.createBufferSource()
		s.buffer = brown
		s.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = 420
		bp.Q.value = 1.4
		const sg = c.createGain()
		sg.gain.value = a === 'commons' ? 0.055 : 0.16
		lfo(0.13, a === 'commons' ? 0.02 : 0.06, sg.gain)
		lfo(0.31, a === 'commons' ? 0.01 : 0.04, sg.gain)
		lfo(0.07, 120, bp.frequency)
		s.connect(bp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
	} else if (a === 'dance') {
		// a crowded hall on a rainy night: the murmur of the dancers, the rain on the roof beyond the open doors
		const s = c.createBufferSource()
		s.buffer = brown
		s.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = 460
		bp.Q.value = 1.2
		const sg = c.createGain()
		sg.gain.value = 0.15
		lfo(0.17, 0.06, sg.gain)
		lfo(0.06, 140, bp.frequency)
		s.connect(bp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
		const r = c.createBufferSource()
		r.buffer = white
		r.loop = true
		const hp = c.createBiquadFilter()
		hp.type = 'bandpass'
		hp.frequency.value = 4800
		hp.Q.value = 0.5
		const rg = c.createGain()
		rg.gain.value = 0.03
		lfo(0.05, 0.01, rg.gain)
		r.connect(hp).connect(rg).connect(g)
		r.start(t)
		nodes.push(r)
	} else if (a === 'forest') {
		// wind high in the canopy, and the forest floor breathing below it
		const s = c.createBufferSource()
		s.buffer = white
		s.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = 700
		bp.Q.value = 0.9
		const sg = c.createGain()
		sg.gain.value = 0.045
		lfo(0.04, 350, bp.frequency)
		lfo(0.06, 0.03, sg.gain)
		s.connect(bp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
		const b = c.createBufferSource()
		b.buffer = brown
		b.loop = true
		const lp = c.createBiquadFilter()
		lp.type = 'lowpass'
		lp.frequency.value = 180
		const bg = c.createGain()
		bg.gain.value = 0.12
		lfo(0.03, 0.06, bg.gain)
		b.connect(lp).connect(bg).connect(g)
		b.start(t)
		nodes.push(b)
	} else if (a === 'farm') {
		// the wind over the open fields (gusting), the dry cornstalks hissing, and the low thrum of the night under it
		const s = c.createBufferSource()
		s.buffer = white
		s.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = 620
		bp.Q.value = 0.8
		const sg = c.createGain()
		sg.gain.value = 0.07
		lfo(0.05, 380, bp.frequency)
		lfo(0.09, 0.045, sg.gain)
		s.connect(bp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
		const h = c.createBufferSource()
		h.buffer = white
		h.loop = true
		const hp = c.createBiquadFilter()
		hp.type = 'highpass'
		hp.frequency.value = 5200
		const hg = c.createGain()
		hg.gain.value = 0.012
		lfo(0.13, 0.008, hg.gain)
		h.connect(hp).connect(hg).connect(g)
		h.start(t)
		nodes.push(h)
	} else if (a === 'house') {
		// the storm outside (rain on the roof and the windows) and the house's slow breathing below it
		const s = c.createBufferSource()
		s.buffer = white
		s.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = 3200
		bp.Q.value = 0.6
		const sg = c.createGain()
		sg.gain.value = 0.035
		lfo(0.06, 0.012, sg.gain)
		s.connect(bp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
		const b = c.createBufferSource()
		b.buffer = brown
		b.loop = true
		const lp = c.createBiquadFilter()
		lp.type = 'lowpass'
		lp.frequency.value = 160
		const bg = c.createGain()
		bg.gain.value = 0.22
		// breathing: in, out, every ~7 seconds
		lfo(0.14, 0.12, bg.gain)
		b.connect(lp).connect(bg).connect(g)
		b.start(t)
		nodes.push(b)
	} else if (a === 'morning') {
		// the last morning: a thin breeze after the rain, and far off the murmur of the Feast being set up
		const s = c.createBufferSource()
		s.buffer = white
		s.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = 900
		bp.Q.value = 0.7
		const sg = c.createGain()
		sg.gain.value = 0.025
		lfo(0.05, 300, bp.frequency)
		lfo(0.04, 0.012, sg.gain)
		s.connect(bp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
		const m = c.createBufferSource()
		m.buffer = brown
		m.loop = true
		const mb = c.createBiquadFilter()
		mb.type = 'bandpass'
		mb.frequency.value = 380
		mb.Q.value = 1.3
		const mg = c.createGain()
		mg.gain.value = 0.06
		lfo(0.09, 0.035, mg.gain)
		m.connect(mb).connect(mg).connect(g)
		m.start(t)
		nodes.push(m)
	} else if (a === 'packing' || a === 'afterhours' || a === 'closing' || a === 'burrow' || a === 'brood') {
		// the plant: belts and the line shaft by day (it chugs), the cold rooms' compressor by night; under it, air that is
		// breathed in and out of the tunnels; at the bottom that breath is close, and wet
		const day = a === 'packing'
		const under = a === 'burrow' || a === 'brood'
		const w = c.createBufferSource()
		w.buffer = brown
		w.loop = true
		const lp = c.createBiquadFilter()
		lp.type = 'lowpass'
		lp.frequency.value = day ? 420 : under ? 240 : 170
		const wg = c.createGain()
		wg.gain.value = day ? 0.12 : under ? 0.1 : 0.08
		lfo(day ? 2.1 : under ? 0.13 : 7.3, day ? 0.05 : under ? 0.06 : 0.012, wg.gain)
		if (under) lfo(0.13, a === 'brood' ? 130 : 80, lp.frequency)
		w.connect(lp).connect(wg).connect(g)
		w.start(t)
		nodes.push(w)
		const m = c.createBufferSource()
		m.buffer = white
		m.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = day ? 1500 : under ? 620 : 900
		bp.Q.value = day ? 0.9 : 2.2
		const mg = c.createGain()
		mg.gain.value = day ? 0.013 : 0.007
		lfo(day ? 4.2 : 0.09, day ? 0.009 : 0.005, mg.gain)
		m.connect(bp).connect(mg).connect(g)
		m.start(t)
		nodes.push(m)
	} else if (a === 'waterfront' || a === 'bloodmoon') {
		// the Miskatonic against its pilings, slow and close; by day the hum of the docks over it, by night a wind off the water
		const w = c.createBufferSource()
		w.buffer = brown
		w.loop = true
		const lp = c.createBiquadFilter()
		lp.type = 'lowpass'
		lp.frequency.value = a === 'waterfront' ? 520 : 340
		const wg = c.createGain()
		wg.gain.value = 0.11
		lfo(0.19, 0.055, wg.gain)
		lfo(0.11, 0.03, wg.gain)
		w.connect(lp).connect(wg).connect(g)
		w.start(t)
		nodes.push(w)
		const m = c.createBufferSource()
		m.buffer = a === 'waterfront' ? brown : white
		m.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = a === 'waterfront' ? 640 : 480
		bp.Q.value = a === 'waterfront' ? 1.1 : 1.8
		const mg = c.createGain()
		mg.gain.value = a === 'waterfront' ? 0.05 : 0.03
		lfo(0.07, a === 'waterfront' ? 0.02 : 0.02, mg.gain)
		lfo(0.05, 160, bp.frequency)
		m.connect(bp).connect(mg).connect(g)
		m.start(t)
		nodes.push(m)
	} else if (a === 'arkham' || a === 'otherworld' || a === 'gangland') {
		// Arkham at night: steady rain on the cobbles and the gutters; beyond the Black Door: a low wind with no air in it
		const ark = a !== 'otherworld'
		const s = c.createBufferSource()
		s.buffer = ark ? white : brown
		s.loop = true
		const f = c.createBiquadFilter()
		f.type = ark ? 'highpass' : 'lowpass'
		f.frequency.value = ark ? 2400 : 220
		const sg = c.createGain()
		sg.gain.value = ark ? 0.022 : 0.09
		lfo(ark ? 0.05 : 0.03, ark ? 0.006 : 0.06, sg.gain)
		if (!ark) lfo(0.02, 90, f.frequency)
		s.connect(f).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
		const r = c.createBufferSource()
		r.buffer = brown
		r.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = ark ? 520 : 90
		bp.Q.value = 0.8
		const rg = c.createGain()
		rg.gain.value = 0.05
		lfo(0.07, 0.02, rg.gain)
		r.connect(bp).connect(rg).connect(g)
		r.start(t)
		nodes.push(r)
	} else if (a === 'innsmouth') {
		// fog off the sea: the slow wash of water against the wharves, and a damp, low wind through the empty streets
		const s = c.createBufferSource()
		s.buffer = brown
		s.loop = true
		const lp = c.createBiquadFilter()
		lp.type = 'lowpass'
		lp.frequency.value = 340
		const sg = c.createGain()
		sg.gain.value = 0.07
		lfo(0.08, 0.05, sg.gain)
		lfo(0.06, 120, lp.frequency)
		s.connect(lp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
		const w = c.createBufferSource()
		w.buffer = white
		w.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = 600
		bp.Q.value = 0.9
		const wg = c.createGain()
		wg.gain.value = 0.018
		lfo(0.03, 160, bp.frequency)
		w.connect(bp).connect(wg).connect(g)
		w.start(t)
		nodes.push(w)
	} else if (a === 'road' || a === 'homeward') {
		// inside the car: the tyres on the dirt road, rising and falling with the bumps, and the wind at the window
		const s = c.createBufferSource()
		s.buffer = brown
		s.loop = true
		const lp = c.createBiquadFilter()
		lp.type = 'lowpass'
		lp.frequency.value = 300
		const sg = c.createGain()
		sg.gain.value = 0.15
		lfo(0.9, 0.035, sg.gain)
		lfo(0.13, 90, lp.frequency)
		s.connect(lp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
		const w = c.createBufferSource()
		w.buffer = white
		w.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = 750
		bp.Q.value = 0.9
		const wg = c.createGain()
		wg.gain.value = 0.02
		lfo(0.06, 320, bp.frequency)
		lfo(0.1, 0.012, wg.gain)
		w.connect(bp).connect(wg).connect(g)
		w.start(t)
		nodes.push(w)
	} else if (a === 'reef' || a === 'lighthouse') {
		// open water off Devil Reef (and under the cliffs of Falcon Point): a long, heavy swell rolling under the boat, and the wind across the sea
		const s = c.createBufferSource()
		s.buffer = brown
		s.loop = true
		const lp = c.createBiquadFilter()
		lp.type = 'lowpass'
		lp.frequency.value = 420
		const sg = c.createGain()
		sg.gain.value = 0.16
		lfo(0.11, 0.12, sg.gain)
		lfo(0.11, 260, lp.frequency)
		s.connect(lp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
		const w = c.createBufferSource()
		w.buffer = white
		w.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = 900
		bp.Q.value = 0.7
		const wg = c.createGain()
		wg.gain.value = 0.02
		lfo(0.04, 380, bp.frequency)
		lfo(0.07, 0.012, wg.gain)
		w.connect(bp).connect(wg).connect(g)
		w.start(t)
		nodes.push(w)
	} else if (a === 'heath') {
		// wind over the open ash heath: a hollow, dry moan that rises and falls, and almost nothing else
		const s = c.createBufferSource()
		s.buffer = white
		s.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = 420
		bp.Q.value = 1.1
		const sg = c.createGain()
		sg.gain.value = 0.05
		lfo(0.035, 220, bp.frequency)
		lfo(0.05, 0.035, sg.gain)
		s.connect(bp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
	} else if (a === 'rain') {
		// steady rain: a high hiss on the leaves, and a soft drumming on the roofs below it
		const s = c.createBufferSource()
		s.buffer = white
		s.loop = true
		const hp = c.createBiquadFilter()
		hp.type = 'bandpass'
		hp.frequency.value = 5200
		hp.Q.value = 0.5
		const sg = c.createGain()
		sg.gain.value = 0.05
		lfo(0.05, 0.015, sg.gain)
		s.connect(hp).connect(sg).connect(g)
		s.start(t)
		nodes.push(s)
		const b = c.createBufferSource()
		b.buffer = brown
		b.loop = true
		const lp = c.createBiquadFilter()
		lp.type = 'lowpass'
		lp.frequency.value = 420
		const bg = c.createGain()
		bg.gain.value = 0.09
		lfo(0.07, 0.03, bg.gain)
		b.connect(lp).connect(bg).connect(g)
		b.start(t)
		nodes.push(b)
	} else if (a === 'vale') {
		// a warm breeze through the meadow
		const s = c.createBufferSource()
		s.buffer = white
		s.loop = true
		const bp = c.createBiquadFilter()
		bp.type = 'bandpass'
		bp.frequency.value = 1400
		bp.Q.value = 0.7
		const sg = c.createGain()
		sg.gain.value = 0.025
		lfo(0.05, 500, bp.frequency)
		lfo(0.08, 0.015, sg.gain)
		s.connect(bp).connect(sg).connect(g)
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
			} else if (a === 'mine') {
				// drips, singing crystals, a far-off clicking, timbers creaking, pebbles falling
				const r = Math.random()
				if (r < 0.3) {
					const n = 1 + Math.floor(Math.random() * 3)
					for (let i = 0; i < n; i++) SFX.drip(ctx, t + i * rnd(0.3, 0.9), 0.7)
				} else if (r < 0.5) SFX.crystal(ctx, t, 0.8)
				else if (r < 0.65) SFX.chitter(ctx, t, 0.35)
				else if (r < 0.8) SFX.creak(ctx, t)
				else if (r < 0.9) quiet(ctx, () => SFX.rumble(ctx!, t), 0.25)
				else SFX.whispers(ctx, t, 0.25, 2)
			} else if (a === 'feast') {
				// cutlery and glasses, the hearth, crickets at dusk, a laugh; once in a while the room goes wrong
				const r = Math.random()
				if (r < 0.35) SFX.clink(ctx, t, 0.9)
				else if (r < 0.55) SFX.crackle(ctx, t, 0.8)
				else if (r < 0.75) {
					const n = 2 + Math.floor(Math.random() * 3)
					for (let i = 0; i < n; i++) SFX.cricket(ctx, t + i * rnd(0.5, 1.1), 0.9)
				} else if (r < 0.86) SFX.laugh(ctx, t, 0.8)
				else if (r < 0.94) SFX.bell(ctx, t, 196, 2, 0.2)
				else SFX.whispers(ctx, t, 0.22, 2.5)
			} else if (a === 'commons') {
				if (Math.random() < 0.5) SFX.feet(ctx, t, 0.18)
				else SFX.whispers(ctx, t, 0.09, 2.5)
			} else if (a === 'dance') {
				// the band, dancing feet, laughter, glasses, the rain; and underneath, something off
				const r = Math.random()
				if (r < 0.4) {
					SFX.band(ctx, t, 0.9)
					if (Math.random() < 0.5) SFX.feet(ctx, t + rnd(0.3, 1.2), 0.7)
				} else if (r < 0.55) SFX.feet(ctx, t, 0.8)
				else if (r < 0.7) SFX.laugh(ctx, t, 0.8)
				else if (r < 0.78) SFX.clink(ctx, t, 0.8)
				else if (r < 0.86) SFX.patter(ctx, t, 0.6)
				else if (r < 0.9) quiet(ctx, () => SFX.thunder(ctx!, t), 0.35)
				else if (r < 0.97) SFX.offkey(ctx, t, 0.8)
				else SFX.whispers(ctx, t, 0.2, 2.2)
			} else if (a === 'forest') {
				// crickets and an owl; twigs snap, leaves rustle; wolves far off; and, now and then, the bear
				const r = Math.random()
				if (r < 0.3) {
					const n = 3 + Math.floor(Math.random() * 4)
					for (let i = 0; i < n; i++) SFX.cricket(ctx, t + i * rnd(0.3, 0.8), 0.8)
				} else if (r < 0.45) SFX.owl(ctx, t, 0.9)
				else if (r < 0.58) SFX.twig(ctx, t, 0.7)
				else if (r < 0.72) SFX.rustle(ctx, t, 0.8)
				else if (r < 0.82) SFX.howl(ctx, t, 0.35)
				else if (r < 0.9) quiet(ctx, () => SFX.wheeze(ctx!, t), 0.35)
				else if (r < 0.95) SFX.whispers(ctx, t, 0.2, 2.2)
				else SFX.creak(ctx, t)
			} else if (a === 'farm') {
				// gusts over the fields; hybrids howling and bleating wrong; boards hammered over windows; the captives
				// behind the barn door; the bear somewhere out in the corn
				const r = Math.random()
				if (r < 0.2) SFX.gust(ctx, t, 0.9)
				else if (r < 0.38) SFX.howl(ctx, t, 0.45)
				else if (r < 0.54) SFX.bleat(ctx, t, 0.7)
				else if (r < 0.64) quiet(ctx, () => SFX.hammer(ctx!, t), 0.35)
				else if (r < 0.76) SFX.captives(ctx, t, 0.7)
				else if (r < 0.84) SFX.creak(ctx, t)
				else if (r < 0.9) quiet(ctx, () => SFX.wheeze(ctx!, t), 0.3)
				else if (r < 0.95) SFX.rustle(ctx, t, 0.8)
				else SFX.whispers(ctx, t, 0.18, 2)
			} else if (a === 'house') {
				// creaks and groans, scratching in the walls, something slithering upstairs, drips, thunder, whispers
				const r = Math.random()
				if (r < 0.22) SFX.creak(ctx, t)
				else if (r < 0.4) SFX.scratch(ctx, t, 0.8)
				else if (r < 0.52) SFX.slither(ctx, t, 0.7)
				else if (r < 0.64) {
					const n = 1 + Math.floor(Math.random() * 3)
					for (let i = 0; i < n; i++) SFX.drip(ctx, t + i * rnd(0.3, 0.9), 0.6)
				} else if (r < 0.75) quiet(ctx, () => SFX.thunder(ctx!, t), 0.45)
				else if (r < 0.84) quiet(ctx, () => SFX.groan(ctx!, t, 0.8), 0.4)
				else if (r < 0.92) SFX.rats(ctx, t)
				else SFX.whispers(ctx, t, 0.2, 2.2)
			} else if (a === 'morning') {
				// crows over the fields, the last drips off the eaves, hammers and laughter as the Feast is set up,
				// a song, the chapel bell; and stretches of uneasy quiet
				const r = Math.random()
				if (r < 0.22) SFX.crow(ctx, t, 0.8)
				else if (r < 0.36) {
					const n = 1 + Math.floor(Math.random() * 3)
					for (let i = 0; i < n; i++) SFX.drip(ctx, t + i * rnd(0.4, 1.1), 0.45)
				} else if (r < 0.48) quiet(ctx, () => SFX.hammer(ctx!, t), 0.25)
				else if (r < 0.58) SFX.lilt(ctx, t, 0.7)
				else if (r < 0.66) quiet(ctx, () => SFX.laugh(ctx!, t, 0.6), 0.5)
				else if (r < 0.76) SFX.bell(ctx, t, 196, 3, 0.2)
				else if (r < 0.84) SFX.bird(ctx, t, 0.5)
				else if (r < 0.9) SFX.whispers(ctx, t, 0.14, 2)
				// else: nothing at all, for a while
			} else if (a === 'arkham') {
				// a streetcar a few blocks off, a jazz band behind a speakeasy door, steps on wet cobbles, rain off the
				// awnings, the clock tower — and now and then, something that isn't there
				const r = Math.random()
				if (r < 0.16) quiet(ctx, () => SFX.streetcar(ctx!, t, 0.8), 0.6)
				else if (r < 0.34) quiet(ctx, () => SFX.jazz(ctx!, t, 0.9), 0.45)
				else if (r < 0.48) quiet(ctx, () => SFX.steps(ctx!, t, 0.6), 0.4)
				else if (r < 0.6) SFX.patter(ctx, t, 0.7)
				else if (r < 0.7) {
					const n = 2 + Math.floor(Math.random() * 3)
					for (let i = 0; i < n; i++) SFX.drip(ctx, t + i * rnd(0.3, 0.8), 0.5)
				} else if (r < 0.78) SFX.bell(ctx, t, 130.8, 3, 0.18)
				else if (r < 0.84) SFX.creak(ctx, t)
				else if (r < 0.9) quiet(ctx, () => SFX.thunder(ctx!, t), 0.3)
				else if (r < 0.94) quiet(ctx, () => SFX.clicks(ctx!, t, 0.5), 0.3)
				// else: only the rain
			} else if (a === 'packing') {
				// the line at work: cleavers, sides rattling along the rail, a valve, crates nailed shut, a cart at the dock, talk that stops
				const r = Math.random()
				if (r < 0.28) quiet(ctx, () => SFX.cleaver(ctx!, t), rnd(0.35, 0.6))
				else if (r < 0.5) quiet(ctx, () => SFX.hooks(ctx!, t), 0.55)
				else if (r < 0.64) quiet(ctx, () => SFX.machine(ctx!, t), 0.5)
				else if (r < 0.75) quiet(ctx, () => SFX.steam(ctx!, t), 0.4)
				else if (r < 0.83) quiet(ctx, () => SFX.hammer(ctx!, t), 0.18)
				else if (r < 0.9) quiet(ctx, () => SFX.hooves(ctx!, t), 0.4)
				else if (r < 0.96) quiet(ctx, () => SFX.laugh(ctx!, t, 0.6), 0.4)
				// else: for a moment, only the belts
			} else if (a === 'afterhours' || a === 'closing') {
				// nobody here: a chain settling, a drip in a steel pan, the watchman's keys and his steps, a hook that swings by itself
				const r = Math.random()
				if (r < 0.2) quiet(ctx, () => SFX.hooks(ctx!, t, 0.7), 0.4)
				else if (r < 0.38) {
					const n = 2 + Math.floor(Math.random() * 3)
					for (let i = 0; i < n; i++) SFX.drip(ctx, t + i * rnd(0.6, 1.1), 0.6)
				} else if (r < 0.5) SFX.creak(ctx, t)
				else if (r < 0.62) quiet(ctx, () => SFX.steps(ctx!, t), 0.35)
				else if (r < 0.7) quiet(ctx, () => SFX.keys(ctx!, t), 0.5)
				else if (r < 0.77) quiet(ctx, () => SFX.scratch(ctx!, t, 0.8), 0.35)
				else if (r < 0.83) quiet(ctx, () => SFX.throb(ctx!, t), 0.3)
				else if (r < 0.88) quiet(ctx, () => SFX.cleaver(ctx!, t, 1, 1), 0.3)
				else if (r < 0.93) SFX.whispers(ctx, t, 0.14, 2)
				// else: too quiet
			} else if (a === 'burrow') {
				// dug in a hurry: drips, grit coming down, wings a long way off, something drinking, and the beat in the walls
				const r = Math.random()
				if (r < 0.26) {
					const n = 2 + Math.floor(Math.random() * 4)
					for (let i = 0; i < n; i++) SFX.drip(ctx, t + i * rnd(0.3, 0.9), 0.7)
				} else if (r < 0.46) quiet(ctx, () => SFX.throb(ctx!, t), 0.55)
				else if (r < 0.58) quiet(ctx, () => SFX.wings(ctx!, t), 0.3)
				else if (r < 0.66) quiet(ctx, () => SFX.gorge(ctx!, t, 0.8), 0.25)
				else if (r < 0.74) quiet(ctx, () => SFX.chains(ctx!, t, 0.8), 0.4)
				else if (r < 0.81) quiet(ctx, () => SFX.skitter(ctx!, t, 0.8), 0.35)
				else if (r < 0.87) quiet(ctx, () => SFX.scratch(ctx!, t, 0.8), 0.4)
				else if (r < 0.94) SFX.whispers(ctx, t, 0.2, 2)
				// else: it holds its breath
			} else if (a === 'brood') {
				// right in front of you: the beat, the wings shifting, its chains, its breath, and feeding
				const r = Math.random()
				if (r < 0.34) SFX.throb(ctx, t)
				else if (r < 0.52) quiet(ctx, () => SFX.wings(ctx!, t), 0.6)
				else if (r < 0.68) quiet(ctx, () => SFX.gorge(ctx!, t), 0.5)
				else if (r < 0.8) quiet(ctx, () => SFX.chains(ctx!, t), 0.6)
				else if (r < 0.92) quiet(ctx, () => SFX.wheeze(ctx!, t), 0.6)
				else quiet(ctx, () => SFX.zburamoarte(ctx!, t), 0.2)
			} else if (a === 'waterfront') {
				// gulls, carts on the cobbles, a tug's horn, boats rubbing on the pilings, crates being nailed shut, the noon bell
				const r = Math.random()
				if (r < 0.24) SFX.gull(ctx, t, 0.6)
				else if (r < 0.42) quiet(ctx, () => SFX.hooves(ctx!, t), 0.6)
				else if (r < 0.54) SFX.hull(ctx, t, 0.6)
				else if (r < 0.66) SFX.surf(ctx, t, 0.45)
				else if (r < 0.74) quiet(ctx, () => SFX.foghorn(ctx!, t, 0.5), 0.35)
				else if (r < 0.83) quiet(ctx, () => SFX.hammer(ctx!, t), 0.18)
				else if (r < 0.9) SFX.bell(ctx, t, 146.8, 3, 0.14)
				else if (r < 0.95) quiet(ctx, () => SFX.streetcar(ctx!, t, 0.8), 0.35)
				// else: only the river
			} else if (a === 'penthouse') {
				// the band, glasses, laughter, somebody crossing the parquet; now and then what is under it
				const r = Math.random()
				if (r < 0.5) {
					SFX.swing(ctx, t, 0.9)
					if (Math.random() < 0.5) SFX.clink(ctx, t + rnd(0.5, 4), 0.7)
				} else if (r < 0.66) SFX.clink(ctx, t, 0.9)
				else if (r < 0.84) SFX.laugh(ctx, t, 0.8)
				else if (r < 0.93) quiet(ctx, () => SFX.steps(ctx!, t), 0.3)
				else SFX.whispers(ctx, t, 0.18, 2.2)
			} else if (a === 'bloodmoon') {
				// footsteps that stop when you do, a scream streets away, dogs, the river, a clock counting, something on the roof
				const r = Math.random()
				if (r < 0.22) quiet(ctx, () => SFX.steps(ctx!, t), 0.4)
				else if (r < 0.34) SFX.scream(ctx, t, 0.7)
				else if (r < 0.46) SFX.surf(ctx, t, 0.4)
				else if (r < 0.56) SFX.howl(ctx, t, 0.3)
				else if (r < 0.64) SFX.bell(ctx, t, 98, 3, 0.2)
				else if (r < 0.73) SFX.hull(ctx, t, 0.5)
				else if (r < 0.8) quiet(ctx, () => SFX.scratch(ctx!, t, 0.8), 0.35)
				else if (r < 0.86) quiet(ctx, () => SFX.hiss(ctx!, t, 0.7), 0.2)
				else if (r < 0.92) SFX.whispers(ctx, t, 0.14, 2)
				// else: too quiet
			} else if (a === 'gangland') {
				// One Last Job: rain on the cobbles, a streetcar, a speakeasy door, and the gang war a few blocks off —
				// gunfire, a Thompson gun, a cop's whistle, a car tearing away; the clock tower
				const r = Math.random()
				if (r < 0.14) quiet(ctx, () => SFX.gunfire(ctx!, t, 0.9), 0.5)
				else if (r < 0.22) quiet(ctx, () => SFX.tommy(ctx!, t, 0.9), 0.4)
				else if (r < 0.34) quiet(ctx, () => SFX.streetcar(ctx!, t, 0.8), 0.6)
				else if (r < 0.48) quiet(ctx, () => SFX.jazz(ctx!, t, 0.9), 0.45)
				else if (r < 0.56) quiet(ctx, () => SFX.whistle(ctx!, t, 0.8), 0.5)
				else if (r < 0.62) quiet(ctx, () => SFX.drive(ctx!, t, 0.6), 0.35)
				else if (r < 0.7) quiet(ctx, () => SFX.horn(ctx!, t, 0.6), 0.4)
				else if (r < 0.78) quiet(ctx, () => SFX.steps(ctx!, t, 0.6), 0.4)
				else if (r < 0.86) SFX.patter(ctx, t, 0.7)
				else if (r < 0.91) SFX.bell(ctx, t, 130.8, 3, 0.18)
				// else: only the rain
			} else if (a === 'otherworld') {
				// the Otherworld: wet clicks from every side, whispers, bones shifting in the pit, and the Shambler's screech
				const r = Math.random()
				if (r < 0.3) SFX.clicks(ctx, t, 0.8)
				else if (r < 0.44) SFX.whispers(ctx, t, 0.22, 2)
				else if (r < 0.56) quiet(ctx, () => SFX.screech(ctx!, t, 0.8), 0.5)
				else if (r < 0.68) SFX.rattle(ctx, t)
				else if (r < 0.78) quiet(ctx, () => SFX.slither(ctx!, t), 0.6)
				else if (r < 0.86) SFX.drip(ctx, t, 0.6)
				// else: the silence between the stars
			} else if (a === 'innsmouth') {
				// gulls over the harbour, the bell buoy past the breakwater, waves, a shutter creaking, shuffling feet that
				// stop when you turn, and from the alleys something croaking — and the chanting from the Order's hall
				const r = Math.random()
				if (r < 0.2) SFX.gull(ctx, t, 0.7)
				else if (r < 0.34) SFX.bell(ctx, t, 87.3, 2, 0.22)
				else if (r < 0.48) SFX.surf(ctx, t, 0.8)
				else if (r < 0.58) SFX.creak(ctx, t)
				else if (r < 0.68) quiet(ctx, () => SFX.steps(ctx!, t, 0.6), 0.35)
				else if (r < 0.78) quiet(ctx, () => SFX.croak(ctx!, t, 0.8), 0.55)
				else if (r < 0.84) quiet(ctx, () => SFX.chant(ctx!, t), 0.25)
				else if (r < 0.9) SFX.drip(ctx, t, 0.5)
				else SFX.whispers(ctx, t, 0.14, 2)
			} else if (a === 'road') {
				// gusts, the chassis rattling over a rut, an owl, branches, a horn far behind, wolves; something in the trees
				const r = Math.random()
				if (r < 0.22) SFX.gust(ctx, t)
				else if (r < 0.4) quiet(ctx, () => SFX.rattle(ctx!, t), 0.35)
				else if (r < 0.52) SFX.owl(ctx, t)
				else if (r < 0.62) SFX.rustle(ctx, t)
				else if (r < 0.75) SFX.horn(ctx, t, 0.25)
				else if (r < 0.85) SFX.howl(ctx, t, 0.35)
				else if (r < 0.9) quiet(ctx, () => SFX.chant(ctx!, t), 0.16)
				else if (r < 0.95) SFX.whispers(ctx, t, 0.14, 2)
				// else: the engine, and the dark
			} else if (a === 'lighthouse') {
				// Falcon Point: the foghorn, waves on the rocks far below, gusts over the cliff, the lamp turning on its
				// rollers, gulls that should be asleep, the cottage creaking; now and then somebody walking up the path
				const r = Math.random()
				if (r < 0.26) SFX.foghorn(ctx, t, 0.5)
				else if (r < 0.46) SFX.surf(ctx, t, 1)
				else if (r < 0.6) SFX.gust(ctx, t)
				else if (r < 0.7) SFX.lamp(ctx, t)
				else if (r < 0.78) SFX.gull(ctx, t, 0.4)
				else if (r < 0.84) SFX.creak(ctx, t)
				else if (r < 0.9) quiet(ctx, () => SFX.steps(ctx!, t, 0.6), 0.35)
				else if (r < 0.95) quiet(ctx, () => SFX.croak(ctx!, t, 0.8), 0.35)
				// else: the wind, and the light going round
			} else if (a === 'grotto') {
				// under the lighthouse: drips, water moving through the tunnels, chains in the cells, croaks answering each
				// other, the nursery's lullaby through the rock, and the foghorn, so far up it could be a voice
				const r = Math.random()
				if (r < 0.26) {
					const n = 2 + Math.floor(Math.random() * 4)
					for (let i = 0; i < n; i++) SFX.drip(ctx, t + i * rnd(0.25, 0.9), 0.8)
				} else if (r < 0.4) SFX.surf(ctx, t, 0.7)
				else if (r < 0.5) SFX.chains(ctx, t, 0.7)
				else if (r < 0.62) {
					quiet(ctx, () => SFX.croak(ctx!, t, 0.8), 0.5)
					quiet(ctx, () => SFX.croak(ctx!, t + rnd(1.2, 2.4), 0.8), 0.25)
				} else if (r < 0.72) quiet(ctx, () => SFX.lullaby(ctx!, t), 0.5)
				else if (r < 0.8) quiet(ctx, () => SFX.foghorn(ctx!, t, 0.6), 0.25)
				else if (r < 0.87) quiet(ctx, () => SFX.splash(ctx!, t, 0.7), 0.4)
				else if (r < 0.92) SFX.whispers(ctx, t, 0.14, 2)
				// else: the water, rising
			} else if (a === 'order') {
				// the Order's hall: the prayer through the walls, a gong under the floor, a stair, robed feet that stop outside
				// the door, candles, water dripping somewhere it shouldn't; whispers
				const r = Math.random()
				if (r < 0.3) quiet(ctx, () => SFX.litany(ctx!, t, 0.9), rnd(0.25, 0.5))
				else if (r < 0.4) quiet(ctx, () => SFX.gong(ctx!, t), 0.35)
				else if (r < 0.53) SFX.creak(ctx, t)
				else if (r < 0.64) quiet(ctx, () => SFX.steps(ctx!, t), 0.35)
				else if (r < 0.75) SFX.crackle(ctx, t, 0.5)
				else if (r < 0.84) SFX.drip(ctx, t, 0.6)
				else if (r < 0.93) SFX.whispers(ctx, t, 0.18, 2.4)
				// else: they have stopped to listen
			} else if (a === 'undertow') {
				// the caves: dripping stone, water moving, the prayer still going on overhead, croaks, a slab shifting
				const r = Math.random()
				if (r < 0.34) {
					const n = 2 + Math.floor(Math.random() * 5)
					for (let i = 0; i < n; i++) SFX.drip(ctx, t + i * rnd(0.25, 0.8), 0.9)
				} else if (r < 0.48) SFX.surf(ctx, t, 0.8)
				else if (r < 0.62) quiet(ctx, () => SFX.litany(ctx!, t), 0.16)
				else if (r < 0.74) quiet(ctx, () => SFX.croak(ctx!, t, 0.9), 0.45)
				else if (r < 0.82) quiet(ctx, () => SFX.stone(ctx!, t), 0.25)
				else if (r < 0.9) quiet(ctx, () => SFX.splash(ctx!, t, 0.7), 0.4)
				else if (r < 0.95) quiet(ctx, () => SFX.slumber(ctx!, t), 0.25)
				// else: the water
			} else if (a === 'dagon') {
				// the depths: his breath, the ritual at full voice, the gong, drips from very high up, rock settling
				const r = Math.random()
				if (r < 0.28) quiet(ctx, () => SFX.slumber(ctx!, t), 0.7)
				else if (r < 0.56) quiet(ctx, () => SFX.litany(ctx!, t), 0.5)
				else if (r < 0.66) quiet(ctx, () => SFX.gong(ctx!, t), 0.4)
				else if (r < 0.78) {
					const n = 1 + Math.floor(Math.random() * 3)
					for (let i = 0; i < n; i++) SFX.drip(ctx, t + i * rnd(0.4, 1.1), 0.8)
				} else if (r < 0.86) quiet(ctx, () => SFX.rumble(ctx!, t), 0.35)
				else if (r < 0.94) SFX.whispers(ctx, t, 0.16, 2.5)
				// else: a breath held
			} else if (a === 'maelstrom') {
				// the tunnels around the Gateway: the water turning, the drain, drips, croaks, and singing through the threshold
				const r = Math.random()
				if (r < 0.26) quiet(ctx, () => SFX.whirl(ctx!, t), 0.55)
				else if (r < 0.42) for (let i = 0; i < 4; i++) SFX.drip(ctx, t + i * rnd(0.25, 0.8), 0.9)
				else if (r < 0.54) SFX.surf(ctx, t, 0.9)
				else if (r < 0.66) quiet(ctx, () => SFX.croak(ctx!, t, 0.9), 0.45)
				else if (r < 0.78) quiet(ctx, () => SFX.choir(ctx!, t), 0.35)
				else if (r < 0.86) quiet(ctx, () => SFX.stone(ctx!, t), 0.25)
				else if (r < 0.92) SFX.whispers(ctx, t, 0.16, 2.4)
				// else: the pull of it
			} else if (a === 'yhanthlei') {
				// the city: its people singing, the two of them breathing in turn, a gong streets away, water let through a gate,
				// stone doors, croaks answering each other
				const r = Math.random()
				if (r < 0.24) quiet(ctx, () => SFX.choir(ctx!, t), 0.7)
				else if (r < 0.38) quiet(ctx, () => SFX.slumber(ctx!, t), 0.5)
				else if (r < 0.52) quiet(ctx, () => SFX.hydraSleeps(ctx!, t), 0.5)
				else if (r < 0.62) quiet(ctx, () => SFX.gong(ctx!, t), 0.3)
				else if (r < 0.72) quiet(ctx, () => SFX.gurgle(ctx!, t), 0.35)
				else if (r < 0.8) quiet(ctx, () => SFX.stone(ctx!, t), 0.25)
				else if (r < 0.9) {
					quiet(ctx, () => SFX.croak(ctx!, t, 0.9), 0.45)
					quiet(ctx, () => SFX.croak(ctx!, t + rnd(1.4, 2.4), 0.9), 0.22)
				} else if (r < 0.95) SFX.whispers(ctx, t, 0.16, 2.6)
				// else: the weight of the sea
			} else if (a === 'cataclysm') {
				// The Flood: both of them up and moving, the halls coming down, the prayer at full voice, the water going round
				const r = Math.random()
				if (r < 0.2) quiet(ctx, () => SFX.whirl(ctx!, t), 0.7)
				else if (r < 0.34) quiet(ctx, () => SFX.awaken(ctx!, t), 0.22)
				else if (r < 0.48) quiet(ctx, () => SFX.hydraWakes(ctx!, t), 0.18)
				else if (r < 0.62) quiet(ctx, () => SFX.litany(ctx!, t), 0.45)
				else if (r < 0.74) quiet(ctx, () => SFX.choir(ctx!, t), 0.6)
				else if (r < 0.86) quiet(ctx, () => SFX.collapse(ctx!, t), 0.3)
				else if (r < 0.94) quiet(ctx, () => SFX.thunder(ctx!, t), 0.5)
				else quiet(ctx, () => SFX.gong(ctx!, t), 0.5)
			} else if (a === 'homeward') {
				// the drive home: the car, an owl, a gust; and once in a while something that is only in your head
				const r = Math.random()
				if (r < 0.26) quiet(ctx, () => SFX.rattle(ctx!, t), 0.25)
				else if (r < 0.42) SFX.gust(ctx, t)
				else if (r < 0.56) SFX.owl(ctx, t)
				else if (r < 0.66) SFX.whispers(ctx, t, 0.12, 2)
				else if (r < 0.74) quiet(ctx, () => SFX.choir(ctx!, t), 0.12)
				// else: just an empty road
			} else if (a === 'reef') {
				// gulls wheeling over the rocks, waves breaking on the reef, the hull groaning, the far bell buoy off
				// Innsmouth, a splash where nothing should be — and under the water, something croaking back
				const r = Math.random()
				if (r < 0.2) SFX.gull(ctx, t, 0.6)
				else if (r < 0.4) SFX.surf(ctx, t, 1)
				else if (r < 0.54) SFX.hull(ctx, t, 0.8)
				else if (r < 0.62) SFX.bell(ctx, t, 87.3, 2, 0.16)
				else if (r < 0.72) quiet(ctx, () => SFX.splash(ctx!, t, 0.7), 0.4)
				else if (r < 0.82) quiet(ctx, () => SFX.croak(ctx!, t, 0.8), 0.45)
				else if (r < 0.88) SFX.drip(ctx, t, 0.5)
				else if (r < 0.93) SFX.whispers(ctx, t, 0.12, 2)
				// else: the sea, and nothing else
			} else if (a === 'heath') {
				// the dread silence of Pearl Ridge: long stretches of nothing but wind; ash gusting; something skittering
				// in the caves below; now and then the whir of a hundred wings, or the nursery's hum through the rock
				const r = Math.random()
				if (r < 0.2) SFX.ashwind(ctx, t, 0.9)
				else if (r < 0.34) SFX.skitter(ctx, t, 0.6)
				else if (r < 0.42) quiet(ctx, () => SFX.swarm(ctx!, t, 0.6), 0.35)
				else if (r < 0.5) quiet(ctx, () => SFX.hum(ctx!, t, 0.8), 0.5)
				else if (r < 0.58) SFX.crystal(ctx, t, 0.5)
				else if (r < 0.63) SFX.chitter(ctx, t, 0.3)
				else if (r < 0.67) SFX.whispers(ctx, t, 0.12, 2)
				// else: silence
			} else if (a === 'rain') {
				// drips off the eaves, gusts across the roofs, far thunder, the children's song, the mirrors under the tarps
				const r = Math.random()
				if (r < 0.32) {
					const n = 2 + Math.floor(Math.random() * 4)
					for (let i = 0; i < n; i++) SFX.drip(ctx, t + i * rnd(0.2, 0.7), 0.6)
				} else if (r < 0.5) SFX.patter(ctx, t, 0.9)
				else if (r < 0.64) quiet(ctx, () => SFX.thunder(ctx!, t), 0.5)
				else if (r < 0.76) SFX.lilt(ctx, t, 0.9)
				else if (r < 0.86) SFX.mirrors(ctx, t, 0.8)
				else if (r < 0.93) SFX.bell(ctx, t, 196, 3, 0.18)
				else SFX.whispers(ctx, t, 0.16, 2)
			} else if (a === 'vale') {
				// birdsong, the chapel bell on the hill, and once in a while something that doesn't belong
				const r = Math.random()
				if (r < 0.6) {
					const n = 1 + Math.floor(Math.random() * 3)
					for (let i = 0; i < n; i++) SFX.bird(ctx, t + i * rnd(0.6, 1.6), 0.8)
				} else if (r < 0.8) SFX.bell(ctx, t, 196, 3, 0.25)
				else if (r < 0.92) SFX.creak(ctx, t)
				else SFX.whispers(ctx, t, 0.18, 2)
			} else {
				const r = Math.random()
				if (r < 0.35) SFX.howl(ctx, t, 0.6)
				else if (r < 0.55) SFX.bell(ctx, t, 98, 2, 0.4)
				else if (r < 0.75) SFX.creak(ctx, t)
				else SFX.whispers(ctx, t, 0.3, 2)
			}
			next()
		}, a === 'penthouse' ? rnd(3500, 7000) : a === 'dance' ? rnd(1800, 4500) : a === 'vale' || a === 'feast' || a === 'rain' || a === 'house' || a === 'farm' ? rnd(2500, 8000) : a === 'morning' ? rnd(3000, 10000) : a === 'heath' ? rnd(4000, 12000) : a === 'packing' || a === 'brood' ? rnd(1800, 5000) : a === 'afterhours' || a === 'closing' || a === 'burrow' ? rnd(3000, 9000) : a === 'waterfront' || a === 'bloodmoon' || a === 'innsmouth' || a === 'arkham' || a === 'gangland' || a === 'reef' || a === 'road' || a === 'lighthouse' || a === 'grotto' || a === 'undertow' ? rnd(2500, 8000) : a === 'order' || a === 'dagon' || a === 'yhanthlei' ? rnd(4000, 9000) : a === 'maelstrom' ? rnd(3000, 7500) : a === 'cataclysm' ? rnd(2500, 6000) : a === 'homeward' ? rnd(5000, 12000) : a === 'otherworld' ? rnd(2000, 6000) : a === 'forest' ? rnd(3000, 9000) : rnd(7000, 18000))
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
