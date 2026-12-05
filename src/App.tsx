import { useEffect, useState } from 'react'
import type { Deck } from './data/decks'
import { PCARDS } from './data/data'
import { apply, newGame, type Game, type Intent } from './engine/engine'
import { advance, campaignCtx, finishScenario, newCampaign, respond, upgradeCost, type Campaign } from './campaign/guide'
import { clearGame, deckById, deleteDeck, loadCampaign, loadParty, loadSaved, saveCampaign, saveGame, saveParty, uid, type Party } from './store'
import { Stage } from './ui/Stage'
import { ZoomLayer } from './ui/Card'
import { Home, InvSelect } from './ui/Select'
import { Builder } from './ui/Builder'
import { Intro } from './ui/Intro'
import { Table } from './ui/Table'
import { CampaignScreen } from './ui/Campaign'

type Screen = 'home' | 'select' | 'build' | 'campaign' | 'upgrade' | 'intro' | 'play'

export default function App() {
	const saved = loadSaved()
	const [screen, setScreen] = useState<Screen>('home')
	const [party, setPartyState] = useState<Party>(loadParty())
	const [editing, setEditing] = useState(0)
	const [pendingDelete, setPendingDelete] = useState<Deck | null>(null)
	const [deleteError, setDeleteError] = useState(false)
	const [game, setGame] = useState<Game | null>(saved?.game ?? null)
	const [history, setHistory] = useState<Game[]>(saved?.history ?? [])
	const [inCampaign, setInCampaign] = useState<boolean>(saved?.campaign ?? false)
	const [campaign, setCampaignState] = useState<Campaign | null>(loadCampaign())
	const [mode, setMode] = useState<{ kind: 'campaign' } | { kind: 'single'; scenario: string }>({ kind: 'campaign' })
	const [upgrade, setUpgrade] = useState<{ member: number; before: string[] } | null>(null)

	const setParty = (p: Party) => {
		setPartyState(p)
		saveParty(p)
	}
	const setCampaign = (c: Campaign | null) => {
		setCampaignState(c)
		saveCampaign(c)
	}
	useEffect(() => {
		if (game && screen === 'play') saveGame({ party, game, history: history.slice(-15), updated: Date.now(), campaign: inCampaign })
	}, [game, history, party, screen, inCampaign])
	useEffect(() => {
		if (!pendingDelete) return
		const dismiss = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return
			event.stopImmediatePropagation()
			setPendingDelete(null)
		}
		window.addEventListener('keydown', dismiss, true)
		return () => window.removeEventListener('keydown', dismiss, true)
	}, [pendingDelete])

	const requestDelete = (deck: Deck) => {
		setDeleteError(false)
		setPendingDelete(deck)
	}
	const confirmDelete = () => {
		if (!pendingDelete) return
		if (!deleteDeck(pendingDelete.id)) {
			setDeleteError(true)
			return
		}
		setParty({
			...party,
			members: party.members.map((m) => (m.deck === pendingDelete.id ? { ...m, deck: null } : m)),
		})
		setPendingDelete(null)
	}

	/** The party is ready: start the campaign, or the single scenario. */
	const start = () => {
		const ordered = [...party.members.slice(party.lead), ...party.members.slice(0, party.lead)]
		if (!ordered.length || !ordered.every((m) => deckById(m.deck))) return
		if (mode.kind === 'campaign') {
			clearGame()
			setGame(null)
			setCampaign(newCampaign({ id: uid(), difficulty: party.difficulty, members: ordered, lead: 0 }))
			setScreen('campaign')
			return
		}
		const g = newGame({
			scenario: mode.scenario,
			investigators: ordered.map((m) => ({ code: m.code, deck: deckById(m.deck)!.cards })),
			difficulty: party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
		})
		setInCampaign(false)
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** The Campaign Guide says: play the next scenario. */
	const playCampaignScenario = () => {
		const c = campaign
		const sc = c?.pending?.screen
		if (!c || sc?.kind !== 'play') return
		const alive = c.members.filter((m) => !m.killed && !m.insane)
		const missing = alive.find((m) => !deckById(m.deck))
		if (missing) return alert(`${PCARDS[missing.code]?.name ?? 'An investigator'} has no deck. Open “Upgrade deck” or pick a deck first.`)
		const g = newGame({
			scenario: sc.scenario,
			investigators: alive.map((m) => ({ code: m.code, deck: [...deckById(m.deck)!.cards, ...m.cards], physical: m.physical, mental: m.mental })),
			difficulty: c.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			bag: c.bag,
			campaign: campaignCtx(c),
		})
		setInCampaign(true)
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** Back to the Campaign Guide after a scenario ends. */
	const finishCampaignScenario = () => {
		if (!campaign || !game?.over) return
		const c = structuredClone(campaign)
		finishScenario(c, game)
		advance(c)
		setCampaign(c)
		clearGame()
		setGame(null)
		setHistory([])
		setScreen('campaign')
	}
	const answerGuide = (value: unknown) => {
		if (!campaign) return
		const c = structuredClone(campaign)
		respond(c, value)
		setCampaign(c)
	}
	const openUpgrade = (member: number) => {
		if (!campaign) return
		const m = campaign.members[member]
		setUpgrade({ member, before: [...(deckById(m.deck)?.cards ?? [])] })
		setScreen('upgrade')
	}
	const finishUpgrade = () => {
		if (!campaign || !upgrade) return setScreen('campaign')
		const c = structuredClone(campaign)
		const m = c.members[upgrade.member]
		const after = deckById(m.deck)?.cards ?? []
		const cost = upgradeCost(upgrade.before, after, (code) => PCARDS[code] && { name: PCARDS[code].name, xp: PCARDS[code].xp, free: !!PCARDS[code].subtype || !!PCARDS[code].story })
		m.xp = Math.max(0, m.xp - cost)
		m.spent += cost
		setCampaign(c)
		setUpgrade(null)
		setScreen('campaign')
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

	const campaignParty: Party | null = campaign ? { members: campaign.members.map((m) => ({ code: m.code, deck: m.deck })), lead: 0, difficulty: campaign.difficulty } : null
	const setCampaignParty = (p: Party) => {
		if (!campaign) return
		setCampaign({ ...campaign, members: campaign.members.map((m, n) => ({ ...m, deck: p.members[n]?.deck ?? m.deck })) })
	}

	let body
	if (screen === 'home')
		body = (
			<Home
				canContinue={!!game || (!!campaign && campaign.pending?.screen.kind !== 'end')}
				continueLabel={game ? 'Continue the game' : 'Continue the campaign'}
				onContinue={() => setScreen(game ? 'play' : 'campaign')}
				onNewCampaign={() => {
					setMode({ kind: 'campaign' })
					setScreen('select')
				}}
				onScenario={(scenario) => {
					setMode({ kind: 'single', scenario })
					setScreen('select')
				}}
			/>
		)
	else if (screen === 'select')
		body = (
			<InvSelect
				party={party}
				setParty={setParty}
				onBack={() => setScreen('home')}
				onBuild={(i) => {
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
				onDeleteDeck={requestDelete}
				editing={editing}
				setEditing={setEditing}
				onBack={() => setScreen('select')}
				onStart={start}
				startLabel={mode.kind === 'campaign' ? 'Begin the Campaign' : 'Start Scenario'}
			/>
		)
	else if (screen === 'campaign' && campaign)
		body = <CampaignScreen c={campaign} onAnswer={answerGuide} onPlay={playCampaignScenario} onUpgrade={openUpgrade} onHome={() => setScreen('home')} />
	else if (screen === 'upgrade' && campaign && campaignParty && upgrade)
		body = (
			<Builder
				party={campaignParty}
				setParty={setCampaignParty}
				onDeleteDeck={requestDelete}
				editing={upgrade.member}
				setEditing={(n) => openUpgrade(n)}
				onBack={finishUpgrade}
				onStart={finishUpgrade}
				upgrade={{ budget: campaign.members[upgrade.member].xp, before: upgrade.before }}
				startLabel="Done upgrading"
			/>
		)
	else if (screen === 'intro' && game) body = <Intro game={game} campaign={inCampaign} onDone={() => setScreen('play')} />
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
					setScreen(inCampaign && campaign ? 'campaign' : 'select')
				}}
				onCampaign={inCampaign && campaign ? finishCampaignScenario : undefined}
			/>
		)
	else body = <Home canContinue={false} onContinue={() => {}} onNewCampaign={() => setScreen('select')} onScenario={() => setScreen('select')} />

	return (
		<Stage className={screen === 'play' || screen === 'home' ? 'sky' : 'tentacles'}>
			{body}
			<ZoomLayer />
			{pendingDelete && (
				<div className="overlay" style={{ zIndex: 100 }} onClick={() => setPendingDelete(null)}>
					<div className="frame pop" role="alertdialog" aria-modal="true" aria-labelledby="delete-deck-title" style={{ position: 'relative', width: 430, padding: 22 }} onClick={(event) => event.stopPropagation()}>
						<div className="title gold" id="delete-deck-title" style={{ fontSize: 22 }}>Delete “{pendingDelete.name}”?</div>
						<p>This removes the deck from your saved decks.</p>
						{deleteError && <p role="alert">Could not delete the deck. Try again.</p>}
						<div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
							<button className="btn" autoFocus onClick={() => setPendingDelete(null)}>Cancel</button>
							<button className="btn" onClick={confirmDelete}>Delete deck</button>
						</div>
					</div>
				</div>
			)}
		</Stage>
	)
}
