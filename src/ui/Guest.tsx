// The friend's side (`?join=CODE`): everything shown here comes from the other device, and every move goes there.
// Nothing of the game or its campaign is saved on this one; your own games are not touched.
import { useEffect, useRef, useState } from 'react'
import { PCARDS } from '../data/data'
import type { Intent } from '../engine/engine'
import type { Game } from '../engine/types'
import { friendSeats, mayAct } from '../net/seats'
import { join, type Line, type Status } from '../net/transport'
import { NET_VERSION, useAwake, type ToGuest, type ToHost } from '../net/useFriend'
import { deckById, deleteDeck, guestId, loadGuestParty, saveGuestParty, type Party } from '../store'
import { ambienceFor, useTapSounds } from './ambience'
import { Builder } from './Builder'
import { Art, CROP, ZoomLayer } from './Card'
import type { Seat } from './Friend'
import { SoundButton } from './fx'
import { Intro } from './Intro'
import { InvSelect } from './Select'
import { setAmbience } from './sound'
import { Stage } from './Stage'
import { Table } from './Table'

type State = Extract<ToGuest, { t: 'state' }>

const leave = () => {
	const u = new URL(location.href)
	u.searchParams.delete('join')
	location.assign(u)
}

export function Guest({ code }: { code: string }) {
	useTapSounds()
	const [status, setStatus] = useState<Status>('opening')
	const [why, setWhy] = useState<string>()
	const [ended, setEnded] = useState<'bye' | 'full' | null>(null)
	const [state, setState] = useState<State | null>(null)
	const [game, setGame] = useState<Game | null>(null)
	const [read, setRead] = useState(0)
	const [party, setPartyState] = useState<Party>(loadGuestParty)
	const [picking, setPicking] = useState<'select' | 'build' | null>(null)
	const [editing, setEditing] = useState(0)
	const [taken, setTaken] = useState<string[]>([])
	const line = useRef<Line | null>(null)
	const setParty = (p: Party) => {
		setPartyState(p)
		saveGuestParty(p)
	}
	useEffect(() => {
		const who = guestId()
		const l = (line.current = join(code, () => ({ t: 'hello', v: NET_VERSION, who }) satisfies ToHost, {
			status: (s, w) => {
				if (s === 'off') return
				setStatus(s)
				setWhy(w)
			},
			message: (m: ToGuest) => {
				if (m.t === 'bye' || m.t === 'full') {
					setEnded(m.t)
					l.stop()
				} else if (m.t === 'taken') setTaken(m.names)
				else if (m.t === 'state') {
					setState(m)
					setGame(m.game ? JSON.parse(m.game) : null)
				}
			},
		}))
		return () => {
			line.current = null
			l.stop()
		}
	}, [code])
	useAwake(status === 'connected' && !ended)

	const here = status === 'connected'
	const theirs = game && state ? friendSeats(game, state.codes) : []
	const mine = (k: number) => theirs.includes(k)
	const say = (m: ToHost) => here && line.current?.send(m)
	const act = (it: Intent) => {
		if (game && state && mayAct(game, it, mine)) say({ t: 'act', seq: state.seq, it })
	}
	/** the intro is read at your own pace; joining later goes straight to the table */
	const key = game && state ? state.table : 0
	const atStart = !!game && (state?.view === 'intro' || game.prompt?.kind === 'mulligan') && read !== key
	useEffect(() => {
		if (game && !atStart && read !== key) setRead(key)
	}, [key, atStart])
	const screen = !ended && game ? (atStart ? 'intro' : 'play') : 'home'
	const ambience = ambienceFor(screen, game)
	useEffect(() => setAmbience(ambience), [ambience])

	const bring = () => {
		const members = party.members.flatMap((m) => deckById(m.deck) ?? [])
		if (!members.length) return
		setTaken([])
		say({ t: 'bring', members })
		setPicking(null)
	}
	const seat: Seat = { guest: true, status, mine }
	const brought = (state?.brought ?? []).filter((c) => PCARDS[c])

	let body
	if (ended)
		body = (
			<Wait title={ended === 'bye' ? 'Your friend closed the table' : 'Someone else is already here'}>
				<p>{ended === 'bye' ? 'Ask them for a new invitation to go on.' : 'This table has room for one friend, and they are connected now.'}</p>
			</Wait>
		)
	else if (screen === 'intro' && game) body = <Intro game={game} onDone={() => setRead(key)} />
	else if (game && state) body = <Table key={key} game={game} seat={seat} act={act} undo={state.undo ? () => say({ t: 'undo', seq: state.seq }) : undefined} onHome={leave} onNew={() => {}} />
	else if (picking === 'select')
		body = (
			<InvSelect
				party={party}
				setParty={setParty}
				note="The investigator you bring to your friend's table"
				onBack={() => setPicking(null)}
				onBuild={(i) => {
					setEditing(i)
					setPicking('build')
				}}
			/>
		)
	else if (picking === 'build' && party.members.length)
		body = (
			<Builder
				party={party}
				setParty={setParty}
				editing={Math.min(editing, party.members.length - 1)}
				setEditing={setEditing}
				onBack={() => setPicking('select')}
				onStart={bring}
				startLabel="Bring to the table"
				onDeleteDeck={(d) => {
					if (!confirm(`Delete “${d.name}”? This removes the deck from your saved decks.`) || !deleteDeck(d.id)) return
					setParty({ ...party, members: party.members.map((m) => (m.deck === d.id ? { ...m, deck: null } : m)) })
				}}
			/>
		)
	else if (!state)
		body = (
			<Wait title="Joining your friend's game">
				<p>
					Code <b className="gold">{code}</b>
				</p>
				<p role="status">{why ?? 'Connecting…'}</p>
			</Wait>
		)
	else
		body = (
			<Wait title={here ? "You're at your friend's table" : 'Reconnecting to your friend…'}>
				{state.v !== NET_VERSION && <p>One of you has an older version of the game. Reload the page on both devices.</p>}
				{!here && why && <p role="status">{why}</p>}
				{brought.length > 0 && (
					<div style={{ display: 'flex', gap: 14, justifyContent: 'center' }}>
						{brought.map((c) => (
							<div key={c} style={{ width: 110 }}>
								<Art code={c} crop={CROP.portrait} style={{ width: 110, height: 124, borderRadius: 4, border: '3px solid #7fb8c9' }} />
								<div>{PCARDS[c].name}</div>
							</div>
						))}
					</div>
				)}
				{taken.length > 0 && <p>Your friend already plays {taken.join(' and ')}. Pick someone else.</p>}
				<p>{brought.length ? 'You are ready. The table appears here when your friend starts.' : 'For a new campaign or side story, pick your investigator and build a deck. For a game already going, just wait here.'}</p>
				<button className={'btn' + (brought.length ? '' : ' glow')} style={{ width: 320, fontSize: 19 }} disabled={!here} onClick={() => setPicking('select')}>
					{brought.length ? 'Change investigator or deck' : 'Pick your investigator'}
				</button>
			</Wait>
		)
	return (
		<Stage className={screen === 'play' || !picking ? 'sky' : 'tentacles'}>
			{body}
			{screen !== 'play' && <SoundButton style={{ right: 12, bottom: 12, zIndex: 40 }} />}
			<ZoomLayer />
		</Stage>
	)
}

function Wait({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', placeItems: 'center' }}>
			<div className="frame fade-in friend-panel">
				<div className="title gold" style={{ fontSize: 28 }}>
					{title}
				</div>
				<div className="flourish" />
				{children}
				<div style={{ marginTop: 16 }}>
					<button className="btn" onClick={leave}>
						Leave
					</button>
				</div>
			</div>
		</div>
	)
}
