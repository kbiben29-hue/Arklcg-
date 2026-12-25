// The inviting side: this device runs the game. It sends the table to the friend after every change and plays their
// moves here, after checking that they are theirs to make and were made on the table as it stands now.
import { useEffect, useRef, useState, type RefObject } from 'react'
import { PCARDS } from '../data/data'
import type { Deck } from '../data/decks'
import type { Intent } from '../engine/engine'
import type { Game } from '../engine/types'
import { loadNet, saveDeck, saveNet, type Net, type Party } from '../store'
import { friendSeats, mayAct, packGame } from './seats'
import { host, newCode, type Line, type Status } from './transport'

/** Raise this when the messages change: two devices on different versions are told to reload. */
export const NET_VERSION = 1

export type ToGuest =
	| { t: 'state'; v: number; seq: number; /** which game this is: a new number for every scenario begun (g.seed moves on with every shuffle) */ table: number; view: 'play' | 'intro' | 'away'; game: string | null; codes: string[]; undo: boolean; brought: string[] }
	| { t: 'taken'; names: string[] }
	| { t: 'full' }
	| { t: 'bye' }
export type ToHost = { t: 'hello'; v: number; who: string } | { t: 'act'; seq: number; it: Intent } | { t: 'undo'; seq: number } | { t: 'bring'; members: Deck[] }

export type Friend = ReturnType<typeof useFriend>

export function useFriend({ live, game, view, act, undo, party, setParty }: { live: RefObject<Game | null>; game: Game | null; view: 'play' | 'intro' | 'away'; act: (it: Intent) => void; undo?: () => void; party: Party; setParty: (p: Party) => void }) {
	const [net, setNetState] = useState<Net>(loadNet)
	const [status, setStatus] = useState<Status>('off')
	const [why, setWhy] = useState<string>()
	const [hellos, setHellos] = useState(0)
	const [old, setOld] = useState(false)
	const line = useRef<Line | null>(null)
	const seq = useRef(0)
	const sent = useRef<Game | null>(null)
	const table = useRef(Date.now())
	const was = useRef(view)
	if (view === 'intro' && was.current !== 'intro') table.current++
	was.current = view
	const setNet = (n: Net) => {
		saveNet(n)
		setNetState(n)
	}

	const onMessage = (m: ToHost) => {
		if (m.t === 'hello') {
			setOld(m.v !== NET_VERSION)
			setHellos((n) => n + 1)
			return
		}
		if (m.t === 'bring') {
			const own = party.members.filter((x) => !x.friend)
			const names = own.map((x) => PCARDS[x.code]?.name)
			const fresh = m.members.filter((x) => PCARDS[x.inv] && x.cards.every((c) => PCARDS[c]))
			const taken = fresh.filter((x) => names.includes(PCARDS[x.inv].name))
			if (taken.length) line.current?.send({ t: 'taken', names: taken.map((x) => PCARDS[x.inv].name) } satisfies ToGuest)
			const come = fresh.filter((x) => !taken.includes(x)).slice(0, 4 - own.length)
			for (const x of come) saveDeck({ ...x, id: `friend-${x.inv}` })
			const members = [...own, ...come.map((x) => ({ code: x.inv, deck: `friend-${x.inv}`, friend: true }))]
			setParty({ ...party, members, lead: party.lead < members.length ? party.lead : 0 })
			setNet({ ...net, codes: [...new Set([...net.codes, ...come.map((x) => x.inv)])] })
			return
		}
		// a move made on a table that has changed since (both tapped Continue): not played twice
		const g = live.current
		if (!g || view !== 'play' && view !== 'intro' || m.seq !== seq.current || g !== sent.current) return
		if (m.t === 'undo') return undo?.()
		const theirs = friendSeats(g, net.codes)
		if (mayAct(g, m.it, (k) => theirs.includes(k))) act(m.it)
	}
	const latest = useRef(onMessage)
	latest.current = onMessage

	useEffect(() => {
		if (!net.on || !net.code) return
		const l = (line.current = host(net.code, {
			status: (s, w) => {
				setStatus(s)
				setWhy(w)
			},
			message: (m) => latest.current(m),
		}))
		return () => {
			line.current = null
			l.stop()
		}
	}, [net.on, net.code])

	const here = net.on && status === 'connected'
	const shown = view === 'away' ? null : game
	// a friend at a table where nobody is theirs yet: they get the last investigator (change it in the friend window)
	const seats = game ? friendSeats(game, net.codes) : []
	useEffect(() => {
		if (here && shown && shown.invs.length > 1 && !seats.length) setNet({ ...net, codes: [...net.codes, shown.invs[shown.invs.length - 1].code] })
	}, [here, !!shown, table.current])

	const brought = party.members.filter((m) => m.friend).map((m) => m.code)
	useEffect(() => {
		if (!here) return
		seq.current++
		sent.current = shown
		line.current?.send({ t: 'state', v: NET_VERSION, seq: seq.current, table: table.current, view, game: shown && packGame(shown), codes: net.codes, undo: !!undo, brought } satisfies ToGuest)
	}, [here, hellos, shown, view, net.codes.join(), !!undo, brought.join()])
	useAwake(here)

	return {
		guest: false,
		on: net.on,
		code: net.code,
		status: net.on ? status : ('off' as Status),
		why,
		old: here && old,
		codes: net.codes,
		/** everyone is yours to play until your friend is here (and again whenever they are away) */
		mine: (k: number) => !here || !seats.includes(k),
		invite: () => setNet({ ...net, on: true, code: net.code || newCode() }),
		/** closes the invitation; the next one has a new code */
		close: () => {
			setStatus('off')
			setNet({ on: false, code: '', codes: [] })
			setParty({ ...party, members: party.members.map(({ friend: _, ...m }) => m) })
		},
		toggle: (code: string) => setNet({ ...net, codes: net.codes.includes(code) ? net.codes.filter((c) => c !== code) : [...net.codes, code] }),
	}
}

/** Keep the screen on while two people are connected: a sleeping phone hangs up. */
export function useAwake(on: boolean) {
	useEffect(() => {
		if (!on || !('wakeLock' in navigator)) return
		let lock: { release(): Promise<void> } | null = null
		let over = false
		const ask = () => {
			if (document.visibilityState !== 'visible') return
			navigator.wakeLock.request('screen').then((l) => (over ? void l.release() : (lock = l)), () => {})
		}
		ask()
		document.addEventListener('visibilitychange', ask)
		return () => {
			over = true
			document.removeEventListener('visibilitychange', ask)
			void lock?.release()
		}
	}, [on])
}
