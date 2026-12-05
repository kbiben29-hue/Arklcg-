import { useEffect, useState } from 'react'
import { PCARDS } from './data/data'
import { starterDeck, type Deck } from './data/decks'
import { apply, newGame, weaknessPool, type Game, type Intent } from './engine/engine'
import { clearGame, deckById, loadParty, loadSaved, saveDeck, saveGame, saveParty, uid, type Party } from './store'
import { Stage } from './ui/Stage'
import { ZoomLayer } from './ui/Card'
import { Home, InvSelect } from './ui/Select'
import { Builder } from './ui/Builder'
import { Intro } from './ui/Intro'
import { Table } from './ui/Table'

type Screen = 'home' | 'select' | 'build' | 'intro' | 'play'

/** Makes sure every party member has a deck (a starter deck if none). */
export function ensureDecks(p: Party): Party {
	const members = p.members.map((m) => {
		if (m.deck && deckById(m.deck)) return m
		const inv = PCARDS[m.code]
		const pool = weaknessPool()
		const d: Deck = {
			id: uid(),
			name: `${inv.name} starter deck`,
			inv: m.code,
			cards: starterDeck(inv, pool[Math.floor(Math.random() * pool.length)]),
			updated: Date.now(),
		}
		saveDeck(d)
		return { ...m, deck: d.id }
	})
	return { ...p, members }
}

export default function App() {
	const saved = loadSaved()
	const [screen, setScreen] = useState<Screen>('home')
	const [party, setPartyState] = useState<Party>(loadParty())
	const [editing, setEditing] = useState(0)
	const [game, setGame] = useState<Game | null>(saved?.game ?? null)
	const [history, setHistory] = useState<Game[]>(saved?.history ?? [])

	const setParty = (p: Party) => {
		setPartyState(p)
		saveParty(p)
	}
	useEffect(() => {
		if (game && screen === 'play') saveGame({ party, game, history: history.slice(-15), updated: Date.now() })
	}, [game, history, party, screen])

	const start = () => {
		const p = ensureDecks(party)
		setParty(p)
		const ordered = [...p.members.slice(p.lead), ...p.members.slice(0, p.lead)]
		const g = newGame({
			investigators: ordered.map((m) => ({ code: m.code, deck: deckById(m.deck)!.cards })),
			difficulty: p.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	const act = (it: Intent) => {
		if (!game) return
		try {
			const next = apply(game, it)
			if (next === game) return
			setHistory((h) => [...h.slice(-30), game])
			setGame(next)
		} catch (e) {
			console.error(e)
			alert('Something went wrong with that move: ' + (e as Error).message)
		}
	}
	const undo = () => {
		if (!history.length) return
		setGame(history[history.length - 1])
		setHistory((h) => h.slice(0, -1))
	}

	let body
	if (screen === 'home')
		body = (
			<Home
				canContinue={!!game}
				onContinue={() => setScreen('play')}
				onNew={() => setScreen('select')}
			/>
		)
	else if (screen === 'select')
		body = (
			<InvSelect
				party={party}
				setParty={setParty}
				onBack={() => setScreen('home')}
				onBuild={(i) => {
					setParty(ensureDecks(party))
					setEditing(i)
					setScreen('build')
				}}
			/>
		)
	else if (screen === 'build')
		body = (
			<Builder
				party={party}
				setParty={setParty}
				editing={editing}
				setEditing={setEditing}
				onBack={() => setScreen('select')}
				onStart={start}
			/>
		)
	else if (screen === 'intro' && game) body = <Intro game={game} onDone={() => setScreen('play')} />
	else if (screen === 'play' && game)
		body = (
			<Table
				game={game}
				act={act}
				undo={history.length ? undo : undefined}
				onHome={() => setScreen('home')}
				onNew={() => {
					clearGame()
					setGame(null)
					setScreen('select')
				}}
			/>
		)
	else body = <Home canContinue={false} onContinue={() => {}} onNew={() => setScreen('select')} />

	return (
		<Stage className={screen === 'play' || screen === 'home' ? 'sky' : 'tentacles'}>
			{body}
			<ZoomLayer />
		</Stage>
	)
}
