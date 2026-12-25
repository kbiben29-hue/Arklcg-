/// <reference types="vite/client" />
// Two browsers talking to each other over WebRTC, through PeerJS: its free public broker only introduces them, then the
// game goes straight from one to the other. Loaded on demand (it is no part of a game played alone).
// Phones close connections whenever the app is in the background (sending the invite in Messages does it), so both
// sides keep trying again until told to stop.
import type { DataConnection, Peer as PeerType, PeerOptions } from 'peerjs'

export type Status = 'off' | 'opening' | 'waiting' | 'connected' | 'lost'
type Hooks = { status: (s: Status, why?: string) => void; message: (m: any) => void }
export interface Line {
	send(m: unknown): void
	stop(): void
	/** let go of whoever is connected now, and stay open */
	drop(): void
}

const PREFIX = 'arklcg-kris-'
const BEAT = 4000
const SILENT = 14000

/** Development only: `?broker=9000` uses a peerjs-server on this computer. */
const options = (): PeerOptions => {
	const port = import.meta.env.DEV ? new URLSearchParams(location.search).get('broker') : null
	return port ? { host: 'localhost', port: Number(port), path: '/', debug: 1 } : { debug: 0 }
}

/** Letters and digits that can't be mistaken for each other, easy to read out loud. */
export const newCode = () => {
	const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
	return [...crypto.getRandomValues(new Uint32Array(6))].map((n) => a[n % a.length]).join('')
}
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
export const joinLink = (code: string) => {
	const u = new URL(location.href)
	u.hash = ''
	u.searchParams.delete('join')
	u.searchParams.set('join', code)
	return u.toString()
}

const trouble = (type?: string) =>
	type === 'peer-unavailable'
		? "Your friend's game isn't open right now. Ask them to open it; this page keeps trying."
		: type === 'unavailable-id'
			? 'Getting your code back… If this stays, the game is open in another tab.'
			: type === 'browser-incompatible'
				? "This browser can't connect to another one."
				: "Can't reach the connection service. Check the internet connection; this page keeps trying."

/** One open connection, with a heartbeat: a phone that went to sleep never says goodbye. */
function watch(c: DataConnection, onMessage: (m: any) => void, onEnd: () => void) {
	let last = Date.now()
	let over = false
	const end = () => {
		if (over) return
		over = true
		clearInterval(timer)
		c.close()
		onEnd()
	}
	const send = (m: unknown) => {
		if (c.open) c.send(JSON.stringify(m))
	}
	const timer = setInterval(() => {
		if (Date.now() - last > SILENT) return end()
		send({ t: 'beat' })
	}, BEAT)
	c.on('data', (d) => {
		last = Date.now()
		try {
			const m = JSON.parse(d as string)
			if (m.t !== 'beat') onMessage(m)
		} catch (e) {
			console.error(e)
		}
	})
	c.on('close', end)
	c.on('error', end)
	return { send, end, quiet: () => ((over = true), clearInterval(timer), c.close()), stale: () => Date.now() - last > SILENT }
}
type Watched = ReturnType<typeof watch>

function onWake(f: () => void) {
	const g = () => document.visibilityState === 'visible' && f()
	document.addEventListener('visibilitychange', g)
	window.addEventListener('online', g)
	return () => {
		document.removeEventListener('visibilitychange', g)
		window.removeEventListener('online', g)
	}
}

/** Open the table under `code`. One friend at a time; the same friend (by `who`) coming back takes their old place. */
export function host(code: string, on: Hooks): Line {
	let peer: PeerType | null = null
	let friend: { who: string; line: Watched } | null = null
	let stopped = false
	let timer = 0
	const again = (ms: number) => {
		clearTimeout(timer)
		if (!stopped) timer = window.setTimeout(open, ms)
	}
	const open = async () => {
		if (stopped) return
		if (peer && !peer.destroyed) {
			if (peer.disconnected) peer.reconnect()
			return
		}
		if (!friend) on.status('opening')
		let P: typeof PeerType
		try {
			P = (await import('peerjs')).Peer
		} catch {
			on.status('opening', trouble())
			return again(4000)
		}
		if (stopped || (peer && !peer.destroyed)) return
		const mine = (peer = new P(PREFIX + code, options()))
		mine.on('open', () => !friend && on.status('waiting'))
		mine.on('disconnected', () => again(1500))
		mine.on('error', (e) => {
			if (stopped || mine !== peer) return
			if (e.type === 'peer-unavailable' || e.type === 'webrtc') return
			if (!friend) on.status('opening', trouble(e.type))
			// a code already taken: the broker hasn't noticed yet that this page was reloaded
			if (e.type === 'unavailable-id') mine.destroy()
			again(3000)
		})
		mine.on('connection', (c) => {
			let line: Watched | null = null
			c.on('open', () => {
				line = watch(
					c,
					(m) => {
						if (m.t === 'hello') {
							if (friend && friend.who !== m.who && !friend.line.stale()) {
								line!.send({ t: 'full' })
								window.setTimeout(() => line!.quiet(), 500)
								return
							}
							const old = friend
							friend = { who: m.who, line: line! }
							if (old && old.line !== line) old.line.quiet()
							on.status('connected')
							on.message(m)
						} else if (friend?.line === line) on.message(m)
					},
					() => {
						if (friend?.line !== line) return
						friend = null
						if (!stopped) on.status('lost')
					},
				)
			})
		})
	}
	const asleep = onWake(() => void open())
	void open()
	return {
		send: (m) => friend?.line.send(m),
		drop: () => {
			const f = friend
			friend = null
			f?.line.send({ t: 'bye' })
			window.setTimeout(() => f?.line.quiet(), 400)
			if (!stopped) on.status('waiting')
		},
		stop: () => {
			stopped = true
			clearTimeout(timer)
			asleep()
			friend?.line.send({ t: 'bye' })
			const p = peer
			window.setTimeout(() => p?.destroy(), 400)
			on.status('off')
		},
	}
}

/** Sit down at a friend's table. `hello` is said every time the line opens. */
export function join(code: string, hello: () => unknown, on: Hooks): Line {
	let peer: PeerType | null = null
	let line: Watched | null = null
	let stopped = false
	let timer = 0
	let been = false
	const retry = (why?: string) => {
		if (stopped) return
		line = null
		const old = peer
		peer = null
		old?.destroy()
		on.status(been ? 'lost' : 'opening', why)
		clearTimeout(timer)
		timer = window.setTimeout(open, 3000)
	}
	const open = async () => {
		clearTimeout(timer)
		if (stopped || line) return
		let P: typeof PeerType
		try {
			P = (await import('peerjs')).Peer
		} catch {
			return retry(trouble())
		}
		if (stopped || line) return
		const old = peer
		const mine = (peer = new P(options()))
		old?.destroy()
		timer = window.setTimeout(() => mine === peer && !line && retry("Couldn't get through. One of the two networks may block direct connections: try mobile data, or the same Wi-Fi."), 15000)
		mine.on('error', (e) => mine === peer && !line && retry(trouble(e.type)))
		mine.on('open', () => {
			const c = mine.connect(PREFIX + code, { reliable: true })
			c.on('open', () => {
				if (mine !== peer || stopped) return
				clearTimeout(timer)
				been = true
				line = watch(c, on.message, () => mine === peer && retry())
				line.send(hello())
				on.status('connected')
			})
		})
	}
	const asleep = onWake(() => {
		if (line?.stale()) line.end()
		if (!line) void open()
	})
	on.status('opening')
	void open()
	const stop = () => {
		stopped = true
		clearTimeout(timer)
		asleep()
		line?.quiet()
		peer?.destroy()
		on.status('off')
	}
	return { send: (m) => line?.send(m), stop, drop: stop }
}
