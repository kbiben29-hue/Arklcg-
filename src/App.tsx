import { useEffect, useState } from 'react'
import type { Deck } from './data/decks'
import { apply, isOtherworld, lightBelow, newGame, type Game, type Intent } from './engine/engine'
import { CAMPAIGNS, GUIDE } from './data/data'
import { canPlayFate, cobEnded, clearGame, deckById, deleteDeck, loadParty, loadSaved, loadTdcLog, loadTicLog, loadValeLog, needsReinforcements, newTdcLog, saveGame, saveParty, saveTdcLog, ticCanUpgrade, ticDecks, ticHasUpgrades, saveTdcPage, loadCobLog, newCobLog, saveCobLog, type CobLog, type DeckLog, type Party, type TdcLog } from './store'
import { Stage } from './ui/Stage'
import { ZoomLayer } from './ui/Card'
import { Home, InvSelect } from './ui/Select'
import { Builder } from './ui/Builder'
import { Upgrade } from './ui/Upgrade'
import { Intro } from './ui/Intro'
import { Beneath, Truths, Syzygy, Table } from './ui/Table'
import { Evening } from './ui/Evening'
import { ValeManualScenario } from './ui/ValeManualScenario'
import { SecondEvening } from './ui/SecondEvening'
import { CobReinforce, Reinforce, TicReinforce } from './ui/Reinforce'
import { BloodChoice, BloodInterlude, BloodLog, BloodPrologue } from './ui/Blood'
import { plantPlace } from './ui/PlantScene'
import { partyOver } from './ui/PartyScene'
import { BloodEpilogue } from './ui/BloodEpilogue'
import { DrownedLog, DrownedPrologue } from './ui/Drowned'
import { TicEpilogue } from './ui/Epilogue'
import { DrownedOffer } from './ui/Offer'
import { play, setAmbience, unlockAudio } from './ui/sound'
import { SoundButton } from './ui/fx'

type Screen = 'cobEpilogue' | 'cobInterlude' | 'home' | 'select' | 'build' | 'intro' | 'play' | 'evening' | 'second' | 'finalEvening' | 'fate' | 'reinforce' | 'syzygy' | 'beneath' | 'truths' | 'prologue' | 'tdcReinforce' | 'offer' | 'ticReinforce' | 'ticEpilogue' | 'upgrade' | 'cobPrologue' | 'cobReinforce' | 'cobUpgrade' | 'cobChoice'

const COB_BOOK = { load: loadCobLog, save: (l: DeckLog) => saveCobLog(l as CobLog) }

export default function App() {
	const saved = loadSaved()
	const [screen, setScreen] = useState<Screen>('home')
	const [party, setPartyState] = useState<Party>(loadParty())
	const [editing, setEditing] = useState(0)
	const [pendingDelete, setPendingDelete] = useState<Deck | null>(null)
	const [deleteError, setDeleteError] = useState(false)
	const [game, setGame] = useState<Game | null>(saved?.game ?? null)
	const [history, setHistory] = useState<Game[]>(saved?.history ?? [])
	const [tdcLogOpen, setTdcLogOpen] = useState(false)
	const [cobLogOpen, setCobLogOpen] = useState(false)

	useEffect(() => {
		const tap = (e: Event) => {
			unlockAudio()
			if (e.type !== 'pointerdown') return
			const el = (e.target as HTMLElement | null)?.closest?.('button, .btn, .card, .hand-card, .art, [role="button"]')
			if (!el) return
			if (el.matches('button, .btn')) play((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true' ? 'dull' : 'tap')
			else play('flick')
		}
		window.addEventListener('pointerdown', tap, true)
		window.addEventListener('keydown', tap, true)
		return () => {
			window.removeEventListener('pointerdown', tap, true)
			window.removeEventListener('keydown', tap, true)
		}
	}, [])
	const vale = game?.campaign === 'fhv'
	const mine = game?.scenario === 'written_in_rock'
	const woods = game?.scenario === 'the_twisted_hollow'
	const rain = game?.scenario === 'dawn_of_the_second_day'
	const house = game?.scenario === 'hemlock_house'
	const farm = game?.scenario === 'the_longest_night'
	const morning = game?.scenario === 'dawn_of_the_final_day'
	const heath = game?.scenario === 'the_silent_heath'
	const evening = game?.scenario === 'the_final_evening'
	const town = game?.scenario === 'the_vanishing_of_elina_harper' || game?.scenario === 'in_too_deep'
	const reef = game?.scenario === 'devil_reef'
	// A Light in the Fog: the cliff and its foghorn, or the drowned tunnels once most of the investigators are down there
	const light = game?.scenario === 'a_light_in_the_fog'
	const below = !!game && light && lightBelow(game)
	const road = game?.scenario === 'horror_in_high_gear'
	// The Lair of Dagon: the Order chanting in its hall, the caves under it, and the dark where Dagon breathes
	// Into the Maelstrom: the water turning about the Gateway, the city singing, then the sea on the move
	const lair = game?.scenario === 'into_the_maelstrom' ? (game.agenda.stage === 3 ? 'cataclysm' : game.act.stage === 1 ? 'maelstrom' : 'yhanthlei') : game?.scenario === 'the_lair_of_dagon' ? (game.act.stage === 1 ? 'order' : game.act.stage === 2 ? 'undertow' : 'dagon') : null
	const traces = game?.scenario === 'traces_to_nowhere'
	const job = game?.scenario === 'one_last_job'
	// Children of Blood: River of Blood by day or by night; New Horizons: the plant, the tunnels, the lair, wherever most of you are
	const blood = game?.scenario === 'river_of_blood' ? (game.agenda.stage % 2 ? 'waterfront' : 'bloodmoon') : game?.scenario === 'new_horizons' ? { floor: game.horizon?.night ? 'afterhours' : game.act.stage > 1 ? 'closing' : 'packing', tunnels: 'burrow', brood: 'brood' }[screen === 'intro' ? 'floor' : plantPlace(game)] as 'packing' | 'afterhours' | 'closing' | 'burrow' | 'brood' : game?.scenario === 'blood_money' ? (partyOver(game) ? 'bloodmoon' : 'penthouse') : null
	// Traces to Nowhere: the Otherworld's bed once most of the investigators are beyond the Black Door
	const here = traces && game ? game.invs.filter((i) => !i.defeated && !i.resigned) : []
	const beyond = here.filter((i) => isOtherworld(game!.locs.find((l) => l.id === i.loc)?.code ?? '')).length * 2 > here.length
	useEffect(
		() => setAmbience(screen === 'evening' ? 'feast' : screen === 'second' ? 'dance' : (screen === 'finalEvening' || screen === 'fate') ? 'commons' : screen === 'cobPrologue' || screen === 'cobInterlude' || screen === 'cobEpilogue' || screen === 'cobReinforce' || screen === 'cobUpgrade' || screen === 'cobChoice' ? 'bloodmoon' : screen === 'play' || screen === 'intro' ? (blood ? blood : traces ? (beyond ? 'otherworld' : 'arkham') : job ? 'gangland' : road ? 'road' : light ? (below ? 'grotto' : 'lighthouse') : lair ? lair : reef ? 'reef' : town ? 'innsmouth' : evening ? 'commons' : mine ? 'mine' : woods ? 'forest' : rain ? 'rain' : house ? 'house' : farm ? 'farm' : morning ? 'morning' : heath ? 'heath' : vale ? 'vale' : 'caves') : screen === 'reinforce' ? 'morning' : screen === 'ticReinforce' || screen === 'upgrade' || screen === 'truths' || screen === 'syzygy' ? 'innsmouth' : screen === 'beneath' ? 'reef' : screen === 'ticEpilogue' ? 'homeward' : screen === 'prologue' || screen === 'tdcReinforce' || screen === 'offer' ? 'arkham' : 'menu'),
		[screen, vale, mine, woods, rain, house, farm, morning, heath, evening, town, reef, light, below, lair, road, traces, beyond, job, blood],
	)

	const setParty = (p: Party) => {
		setPartyState(p)
		saveParty(p)
	}
	useEffect(() => {
		if (game && screen === 'play') saveGame({ party, game, history: history.slice(-15), updated: Date.now() })
	}, [game, history, party, screen])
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

	const start = () => {
		const ordered = [...party.members.slice(party.lead), ...party.members.slice(0, party.lead)]
		const investigators = ordered.flatMap((m) => {
			const deck = deckById(m.deck)
			return deck ? [{ code: m.code, deck: deck.cards }] : []
		})
		if (!investigators.length || investigators.length !== ordered.length) return
		// The Drowned City starts with a new campaign log and the Prologue (no table yet)
		if (party.campaign === 'tdc') {
			saveTdcLog(newTdcLog(investigators.map((i) => i.code), investigators.map((i) => i.deck), party.difficulty, Date.now()))
			saveTdcPage(null)
			setScreen('prologue')
			return
		}
		// Children of Blood: a new log too, and its Prologue
		if (party.campaign === 'cob') {
			saveCobLog(newCobLog(investigators.map((i) => i.code), investigators.map((i) => i.deck), party.difficulty, Date.now()))
			setScreen('cobPrologue')
			return
		}
		const g = newGame({
			investigators,
			difficulty: party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: CAMPAIGNS[party.campaign ?? 'tic'].first as Game['scenario'],
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** The Feast of Hemlock Vale, Day 1: the survey chosen after the prelude, with what each investigator kept. */
	const log = loadValeLog()
	const surveyReady = !!log?.carry && !!log.decks && log.nextSurvey === 'written_in_rock' && !log.areas?.includes('north_point_mine')
	const eveningReady = !!log?.decks && log.step === 'the_first_evening'
	const hollowReady = !!log?.decks && log.step === 'the_twisted_hollow'
	const dawnReady = !!log?.decks && log.step === 'dawn_of_the_second_day'
	const houseReady = !!log?.decks && log.step === 'hemlock_house'
	const secondReady = !!log?.decks && log.step === 'the_second_evening'
	const nightReady = !!log?.decks && log.step === 'the_longest_night'
	const finalReady = !!log?.decks && log.step === 'dawn_of_the_final_day' && !log.flags?.includes('lost_the_campaign')
	const eveReady = !!log?.decks && log.step === 'the_final_evening' && !log.flags?.includes('lost_the_campaign')
	/** Day 3, The Final Evening: the whole decks, the campaign log (flags + areas surveyed), trauma and the bag. The
	 * intro choice (believe, lie, interrupt) is made on the table. */
	const startEve = () => {
		const l = loadValeLog()
		if (!l?.decks) return
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: l.decks![k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'the_final_evening',
			vale: { rel: l.rel, added: l.added, why: l.why, day: 3, flags: [...(l.flags ?? []), ...(l.areas ?? []).map((a) => `area:${a}`)] },
			trauma: l.trauma,
			removedTokens: l.removed,
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	const openFinalEvening = startEve
	const openFate = () => {
		if (canPlayFate(loadValeLog())) setScreen('fate')
	}
	const heathReady = !!log?.decks && log.step === 'the_silent_heath' && !log.areas?.includes('pearl_ridge')
	/** Day 3, The Silent Heath: what Dawn of the Final Day kept (opening hand, an asset, resources, clues), the whole
	 * decks, the log's flags (doom_on_lead…), trauma and the bag (fatigue); the prelude's XP unlocks at the end. */
	const startHeath = () => {
		const l = loadValeLog()
		if (!l?.decks) return
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: l.decks![k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'the_silent_heath',
			carry: l.carry,
			vale: { rel: l.rel, added: l.added, why: l.why, day: 3, flags: l.flags },
			trauma: l.trauma,
			removedTokens: l.removed,
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** Day 3, Dawn of the Final Day: reinforcements first (a new investigator for each one killed in The Longest
	 * Night), then the whole decks, the campaign log (flags + areas surveyed for the codex), trauma and the bag. */
	const startFinal = () => {
		const l = loadValeLog()
		if (!l?.decks) return
		if (needsReinforcements(l).length) return setScreen('reinforce')
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: l.decks![k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'dawn_of_the_final_day',
			vale: { rel: l.rel, added: l.added, why: l.why, day: 3, flags: [...(l.flags ?? []), ...(l.areas ?? []).map((a) => `area:${a}`)] },
			trauma: l.trauma,
			removedTokens: l.removed,
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** Night 2, The Longest Night: the whole decks, the campaign log (flags, the hidden dance count), trauma, the bag,
	 * and The Second Evening's extra starting resources (codex Θ) */
	const startNight = () => {
		const l = loadValeLog()
		if (!l?.decks) return
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: l.decks![k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'the_longest_night',
			vale: { rel: l.rel, added: l.added, why: l.why, day: 2, flags: l.flags },
			trauma: l.trauma,
			removedTokens: l.removed,
			startResources: l.startResources,
			counts: l.counts,
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** Day 2, Hemlock House: what Dawn kept (opening hand, an asset, resources, clues), the whole decks, the log's flags,
	 * trauma and the bag (fatigue) */
	const startHouse = () => {
		const l = loadValeLog()
		if (!l?.decks) return
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: l.decks![k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'hemlock_house',
			carry: l.carry,
			vale: { rel: l.rel, added: l.added, why: l.why, day: 2, flags: l.flags },
			trauma: l.trauma,
			removedTokens: l.removed,
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** Day 2, Dawn of the Second Day: the whole decks, the campaign log (flags for the codex), trauma and the bag. */
	const startDawn = () => {
		const l = loadValeLog()
		if (!l?.decks) return
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: l.decks![k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'dawn_of_the_second_day',
			vale: { rel: l.rel, added: l.added, why: l.why, day: 2, flags: l.flags },
			trauma: l.trauma,
			removedTokens: l.removed,
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** Night 1, The Twisted Hollow: the whole decks, the campaign log, and each investigator's trauma. */
	const startHollow = () => {
		const l = loadValeLog()
		if (!l?.decks) return
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: l.decks![k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'the_twisted_hollow',
			vale: { rel: l.rel, added: l.added, why: l.why, day: 1 },
			trauma: l.trauma,
			removedTokens: l.removed,
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** The Innsmouth Conspiracy, Scenario II: the campaign log from The Pit of Despair (memories, trauma, the bag). The
	 * decks are always the log's own (`ticDecks`): the Upgrade decks screen changes them there. */
	const tic = loadTicLog()
	const elinaReady = tic?.step === 'the_vanishing_of_elina_harper'
	const startElina = () => {
		const l = loadTicLog()
		if (!l) return
		if (needsReinforcements(l).length) return setScreen('ticReinforce')
		const decks = ticDecks(l)
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: decks[k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'the_vanishing_of_elina_harper',
			trauma: l.trauma,
			removedTokens: l.removed,
			tic: { memories: l.memories, flags: l.flags },
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** Interlude III (Beneath the Waves), after Devil Reef: from the title screen. */
	const beneathReady = tic?.step === 'beneath_the_waves'
	/** Interlude II (The Syzygy), after Elina Harper: from the title screen. */
	const syzygyReady = tic?.step === 'the_syzygy'
	/** Scenario III, In Too Deep: the log's decks plus
	 * the story assets the campaign added (Elina Harper, Teachings of the Order). */
	const deepReady = tic?.step === 'in_too_deep'
	const startDeep = () => {
		const l = loadTicLog()
		if (!l) return
		if (needsReinforcements(l).length) return setScreen('ticReinforce')
		const decks = ticDecks(l)
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: decks[k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'in_too_deep',
			trauma: l.trauma,
			removedTokens: l.removed,
			tic: { memories: l.memories, flags: l.flags, added: l.added },
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** Scenario IV, Devil Reef (three weeks earlier): the same decks as In Too Deep with the
	 * story assets (Elina Harper sits this one out), the memories and flags (mission_succeeded brings Agent Dawson). */
	const reefReady = tic?.step === 'devil_reef'
	const startReef = () => {
		const l = loadTicLog()
		if (!l) return
		if (needsReinforcements(l).length) return setScreen('ticReinforce')
		const decks = ticDecks(l)
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: decks[k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'devil_reef',
			trauma: l.trauma,
			removedTokens: l.removed,
			tic: { memories: l.memories, flags: l.flags, added: l.added },
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** Scenario V, Horror in High Gear: the decks with the story assets; the log decides agenda 1
	 * (terror_of_devil_reef_is_dead). */
	const gearReady = tic?.step === 'horror_in_high_gear'
	const startGear = () => {
		const l = loadTicLog()
		if (!l) return
		if (needsReinforcements(l).length) return setScreen('ticReinforce')
		const decks = ticDecks(l)
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: decks[k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'horror_in_high_gear',
			trauma: l.trauma,
			removedTokens: l.removed,
			tic: { memories: l.memories, flags: l.flags, added: l.added },
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** Scenario VI, A Light in the Fog: the decks with the story assets; the log decides the relics
	 * waiting at the lighthouse and the doom the agenda starts with. */
	const lightReady = tic?.step === 'a_light_in_the_fog'
	const startLight = () => {
		const l = loadTicLog()
		if (!l) return
		if (needsReinforcements(l).length) return setScreen('ticReinforce')
		const decks = ticDecks(l)
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: decks[k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'a_light_in_the_fog',
			trauma: l.trauma,
			removedTokens: l.removed,
			tic: { memories: l.memories, flags: l.flags, added: l.added },
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** Scenario VII, The Lair of Dagon: the decks with the story assets (Elina Harper sits out); the memories decide the
	 * tokens, the agendas, Thomas Dawson and the guard. */
	const lairReady = tic?.step === 'the_lair_of_dagon'
	const startLair = () => {
		const l = loadTicLog()
		if (!l) return
		if (needsReinforcements(l).length) return setScreen('ticReinforce')
		const decks = ticDecks(l)
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: decks[k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'the_lair_of_dagon',
			trauma: l.trauma,
			removedTokens: l.removed,
			tic: { memories: l.memories, flags: l.flags, added: l.added },
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	const truthsReady = tic?.step === 'hidden_truths'
	/** Scenario VIII, Into the Maelstrom: the decks with the story assets; the log decides the keys you begin with, the
	 * diving suits and whether Dagon is awake. */
	const maelReady = tic?.step === 'into_the_maelstrom'
	const startMael = () => {
		const l = loadTicLog()
		if (!l) return
		if (needsReinforcements(l).length) return setScreen('ticReinforce')
		const decks = ticDecks(l)
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: decks[k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'into_the_maelstrom',
			trauma: l.trauma,
			removedTokens: l.removed,
			tic: { memories: l.memories, flags: l.flags, added: l.added },
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** The Epilogue (a thwarted plot), or the summary of a campaign that is over. */
	const epilogueReady = tic?.step === 'tic_epilogue'
	/** The Epilogue is closed: back to the title screen, and the finished table is put away. */
	const endTic = () => {
		if (game?.campaign !== 'fhv' && game?.campaign !== 'ttn' && game?.campaign !== 'tdc' && game?.campaign !== 'cob' && game?.over && loadTicLog()?.step === 'campaign_ended') {
			clearGame()
			setGame(null)
			setHistory([])
		}
		setScreen('home')
	}
	/** After a replacement investigator has joined: on to whatever the Innsmouth log says is next. */
	const ticNext = () => {
		const step = loadTicLog()?.step
		if (step === 'the_vanishing_of_elina_harper') startElina()
		else if (step === 'the_syzygy') setScreen('syzygy')
		else if (step === 'in_too_deep') startDeep()
		else if (step === 'devil_reef') startReef()
		else if (step === 'beneath_the_waves') setScreen('beneath')
		else if (step === 'horror_in_high_gear') startGear()
		else if (step === 'a_light_in_the_fog') startLight()
		else if (step === 'the_lair_of_dagon') startLair()
		else if (step === 'hidden_truths') setScreen('truths')
		else if (step === 'into_the_maelstrom') startMael()
		else if (step === 'tic_epilogue') setScreen('ticEpilogue')
		else setScreen('home')
	}
	/** Spending experience (Innsmouth): not while the scenario it would be spent for is on the table. */
	const openUpgrade = () => (ticCanUpgrade(loadTicLog(), game?.scenario) ? setScreen('upgrade') : setScreen('home'))
	const upgradeReady = ticCanUpgrade(tic, game?.scenario) && ticHasUpgrades(tic)
	const startSurvey = () => {
		const l = loadValeLog()
		if (!l?.carry || !l.decks) return
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: l.decks![k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'written_in_rock',
			carry: l.carry,
			vale: { rel: l.rel, added: l.added, why: l.why, day: 1 },
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	/** The Drowned City: the campaign log, what comes next from the title screen. */
	const tdc = loadTdcLog()
	/** Scenario I, One Last Job: the decks saved in the deck builder (else the log's) with their story assets, trauma, the
	 * bag. A game of it still going is continued instead. */
	const startJob = () => {
		const l = loadTdcLog()
		if (!l) return
		if (needsReinforcements(l).length) return setScreen('tdcReinforce')
		if (game?.scenario === 'one_last_job' && !game.over) return setScreen('play')
		const decks = l.investigators.map((code, k) => {
			const m = party.members.find((x) => x.code === code)
			const base = (m ? deckById(m.deck)?.cards : undefined) ?? l.decks[k]
			return [...base.filter((c) => !(l.story?.[k] ?? []).includes(c)), ...(l.story?.[k] ?? [])]
		})
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: decks[k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario: 'one_last_job',
			trauma: l.trauma,
			removedTokens: l.removed,
			tdc: { flags: l.flags, added: l.added },
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	const tdcNext = (l: TdcLog) => (needsReinforcements(l).length ? setScreen('tdcReinforce') : l.step === 'tdc_prologue' ? setScreen('prologue') : l.step === 'one_last_job' ? startJob() : l.step === 'an_offer_you_cant_refuse' ? setScreen('offer') : setTdcLogOpen(true))
	/** Children of Blood: the campaign log, and what comes next. Every scenario starts from the log's own decks. */
	const cob = loadCobLog()
	const startBlood = (scenario: 'river_of_blood' | 'new_horizons' | 'blood_money', time?: 'day' | 'night') => {
		const l = loadCobLog()
		if (!l) return
		if (game?.scenario === scenario && !game.over) return setScreen('play')
		const decks = ticDecks(l)
		const g = newGame({
			investigators: l.investigators.map((code, k) => ({ code, deck: decks[k] })),
			difficulty: l.difficulty ?? party.difficulty,
			seed: Math.floor(Math.random() * 2 ** 31),
			scenario,
			trauma: l.trauma,
			removedTokens: l.removed,
			cob: { flags: l.flags, added: l.added, blood: l.blood, time },
		})
		setGame(g)
		setHistory([])
		setScreen('intro')
	}
	const cobNext = () => {
		const l = loadCobLog()
		if (!l) return setScreen('home')
		if (!cobEnded(l) && needsReinforcements(l).length) return setScreen('cobReinforce')
		if (l.step === 'cob_prologue') return setScreen('cobPrologue')
		if (l.step === 'river_of_blood') return startBlood('river_of_blood')
		if (l.step === 'friends_in_low_places') return setScreen('cobInterlude')
		if (l.step === 'blood_money') return startBlood('blood_money')
		if (l.step === 'cob_epilogue') return setScreen('cobEpilogue')
		// New Horizons: by day or after dark, unless a game of it is still on the table
		if (l.step === 'new_horizons') return game?.scenario === 'new_horizons' && !game.over ? setScreen('play') : setScreen('cobChoice')
		setScreen('home')
		setCobLogOpen(true)
	}
	const cobUpgradeReady = ticCanUpgrade(cob, game?.over ? undefined : game?.scenario) && cob.step !== 'cob_prologue' && cob.step !== 'friends_in_low_places' && !cobEnded(cob) && ticHasUpgrades(cob)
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
				canContinue={!!game && !(vale && (log?.step === 'campaign_ended' || canPlayFate(log)))}
				continueName={game ? GUIDE[game.scenario]?.name : undefined}
				onContinue={() => setScreen('play')}
				onSurvey={log?.step !== 'campaign_ended' && !canPlayFate(log) && surveyReady ? startSurvey : undefined}
				onEvening={eveningReady ? () => setScreen('evening') : undefined}
				onHollow={hollowReady ? startHollow : undefined}
				onDawn={dawnReady ? startDawn : undefined}
				onHouse={houseReady ? startHouse : undefined}
				onSecond={secondReady ? () => setScreen('second') : undefined}
				onNight={nightReady ? startNight : undefined}
				onFinal={finalReady ? startFinal : undefined}
				onHeath={heathReady ? startHeath : undefined}
				onElina={elinaReady && !(game?.scenario === 'the_vanishing_of_elina_harper' && !game.over) ? startElina : undefined}
				onSyzygy={syzygyReady ? () => setScreen('syzygy') : undefined}
				onBeneath={beneathReady ? () => setScreen('beneath') : undefined}
				onDeep={deepReady && !(game?.scenario === 'in_too_deep' && !game.over) ? startDeep : undefined}
				onReef={reefReady && !(game?.scenario === 'devil_reef' && !game.over) ? startReef : undefined}
				onGear={gearReady && !(game?.scenario === 'horror_in_high_gear' && !game.over) ? startGear : undefined}
				onLight={lightReady && !(game?.scenario === 'a_light_in_the_fog' && !game.over) ? startLight : undefined}
				onLair={lairReady && !(game?.scenario === 'the_lair_of_dagon' && !game.over) ? startLair : undefined}
				onTruths={truthsReady ? () => setScreen('truths') : undefined}
				onMael={maelReady && !(game?.scenario === 'into_the_maelstrom' && !game.over) ? startMael : undefined}
				onUpgrade={upgradeReady ? { xp: (tic?.spendable ?? []).reduce((a, b) => a + b, 0), open: openUpgrade } : undefined}
				onEpilogue={epilogueReady ? () => setScreen('ticEpilogue') : undefined}
				onTicSummary={tic?.step === 'campaign_ended' ? () => setScreen('ticEpilogue') : undefined}
				onFinalEvening={eveReady && !(game?.scenario === 'the_final_evening' && !game.over) ? openFinalEvening : undefined}
				onFate={canPlayFate(log) ? openFate : undefined}
				blood={cob ? { log: cob, onContinue: cobNext, onLog: () => setCobLogOpen(true), onUpgrade: cobUpgradeReady ? () => setScreen('cobUpgrade') : undefined } : undefined}
				drowned={tdc ? { log: tdc, onContinue: () => tdcNext(tdc), onLog: () => setTdcLogOpen(true) } : undefined}
				onNew={(campaign) => {
					setParty({ ...party, campaign })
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
			/>
		)
	else if (screen === 'intro' && game) body = <Intro game={game} onDone={() => setScreen('play')} />
	else if (screen === 'play' && game)
		body = (
			<Table
				onBlood={cobNext}
				onOffer={() => (loadTdcLog()?.step === 'an_offer_you_cant_refuse' ? setScreen('offer') : setScreen('home'))}
				game={game}
				act={act}
				undo={history.length ? undo : undefined}
				onHome={() => setScreen('home')}
				onNew={() => {
					// a scenario of the Innsmouth campaign still in play: the same one again, not a new campaign
					if (game.campaign === 'cob' && game.over && cob?.step === game.scenario) return cobNext()
					if (tic && game.over && game.scenario !== 'the_pit_of_despair' && tic.step === game.scenario) return ticNext()
					clearGame()
					setGame(null)
					setScreen('select')
				}}
				onSurvey={startSurvey}
				onEvening={() => setScreen('evening')}
				onDawn={startDawn}
				onHouse={startHouse}
				onSecond={() => setScreen('second')}
				onFinal={startFinal}
				onHeath={startHeath}
				onFinalEvening={openFinalEvening}
				onElina={startElina}
				onDeep={startDeep}
				onReef={startReef}
				onGear={startGear}
				onLight={startLight}
				onLair={startLair}
				onTruths={() => setScreen('truths')}
				onEpilogue={() => setScreen('ticEpilogue')}
				onUpgrade={game.campaign === 'cob' ? () => setScreen('cobUpgrade') : openUpgrade}
			/>
		)
	else if (screen === 'cobPrologue' && cob) body = <BloodPrologue log={cob} onHome={() => setScreen('home')} onNext={cobNext} onUpgrade={() => setScreen('cobUpgrade')} />
	else if (screen === 'cobInterlude' && cob) body = <BloodInterlude log={cob} onHome={() => setScreen('home')} onNext={cobNext} onUpgrade={() => setScreen('cobUpgrade')} />
	else if (screen === 'cobEpilogue') body = <BloodEpilogue onDone={() => setScreen('home')} />
	else if (screen === 'cobChoice') body = <BloodChoice onHome={() => setScreen('home')} onPick={(time) => startBlood('new_horizons', time)} />
	else if (screen === 'cobReinforce') body = <CobReinforce onBack={() => setScreen('home')} onStart={cobNext} onEdit={() => setScreen('cobUpgrade')} />
	else if (screen === 'cobUpgrade') body = <Upgrade book={COB_BOOK} onHome={() => setScreen('home')} onNext={cobNext} />
	else if (screen === 'ticReinforce') body = <TicReinforce onBack={() => setScreen('home')} onStart={ticNext} onEdit={openUpgrade} />
	else if (screen === 'upgrade') body = <Upgrade onHome={() => setScreen('home')} onNext={ticNext} />
	else if (screen === 'evening') body = <Evening onHome={() => setScreen('home')} onHollow={startHollow} />
	else if (screen === 'finalEvening' || screen === 'fate')
		body = <ValeManualScenario key={screen} scenario={screen === 'fate' ? 'fate_of_the_vale' : 'the_final_evening'} onHome={() => setScreen('home')} onFate={openFate} />
	else if (screen === 'second') body = <SecondEvening onHome={() => setScreen('home')} onNight={startNight} />
	else if (screen === 'prologue' && tdc) body = <DrownedPrologue log={tdc} onHome={() => setScreen('home')} onLog={() => setTdcLogOpen(true)} onJob={startJob} />
	else if (screen === 'offer' && tdc) body = <DrownedOffer log={tdc} onHome={() => setScreen('home')} onLog={() => setTdcLogOpen(true)} />
	else if (screen === 'tdcReinforce' && tdc)
		body = (
			<Reinforce
				log={tdc}
				save={saveTdcLog}
				onBack={() => setScreen('home')}
				onStart={() => tdcNext(loadTdcLog() ?? tdc)}
				words={{ story: () => 'A member of the crew is gone: killed or driven insane. Another investigator takes their place, their Task and its progress, and builds a new deck.', lost: 'killed', done: 'The crew is whole again.', join: 'Join the crew ›', start: 'Back to the campaign ›' }}
			/>
		)
	else if (screen === 'reinforce' && log) body = <Reinforce log={log} onBack={() => setScreen('home')} onStart={startFinal} />
	else if (screen === 'beneath') body = <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(120% 90% at 50% 30%, #13283a, #04080c)' }}><Beneath onHome={() => setScreen('home')} onGear={startGear} onUpgrade={openUpgrade} /></div>
	else if (screen === 'truths') body = <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(120% 90% at 50% 30%, #10302e, #03090a)' }}><Truths onHome={() => setScreen('home')} onMael={startMael} onUpgrade={openUpgrade} /></div>
	else if (screen === 'ticEpilogue') body = <TicEpilogue onDone={endTic} />
	else if (screen === 'syzygy') body = <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(120% 90% at 50% 30%, #17302c, #050b0a)' }}><Syzygy g={null} onHome={() => setScreen('home')} onDeep={startDeep} onUpgrade={openUpgrade} /></div>
	else
		body = (
			<Home
				canContinue={false}
				onContinue={() => {}}
				onNew={(campaign) => {
					setParty({ ...party, campaign })
					setScreen('select')
				}}
			/>
		)

	return (
		<Stage className={screen === 'play' || screen === 'home' || screen === 'prologue' || screen === 'offer' || screen === 'evening' || screen === 'second' || screen === 'finalEvening' || screen === 'fate' ? 'sky' : 'tentacles'}>
			{body}
			{screen !== 'play' && <SoundButton style={{ right: 12, bottom: 12, zIndex: 40 }} />}
			{tdcLogOpen && tdc && <DrownedLog log={tdc} onClose={() => setTdcLogOpen(false)} />}
			{cobLogOpen && cob && <BloodLog log={cob} onClose={() => setCobLogOpen(false)} />}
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
