// Decks and the game in progress, kept in this browser (localStorage).
import type { Deck } from './data/decks'
import type { CampaignId } from './data/data'
import type { FinalEveningProgress } from './engine/finaleveningguide'
import type { ManualTableState } from './engine/manualtable'
import type { Difficulty, Game } from './engine/types'
import { GUIDE, PCARDS } from './data/data'
import { settleHideouts, settleReef } from './engine/engine'

export interface Party {
	members: { code: string; deck: string | null }[]
	lead: number
	difficulty: Difficulty
	/** which campaign the next game starts (default The Innsmouth Conspiracy) */
	campaign?: CampaignId
}
export interface Saved {
	party: Party
	game: Game
	history: Game[]
	updated: number
}

const read = <T,>(k: string, d: T): T => {
	try {
		const s = localStorage.getItem(k)
		return s ? (JSON.parse(s) as T) : d
	} catch {
		return d
	}
}
const write = (k: string, v: unknown) => {
	try {
		localStorage.setItem(k, JSON.stringify(v))
		return true
	} catch {
		return false
	}
}

export const loadDecks = (): Deck[] => read<Deck[]>('ark.decks', [])
export function saveDeck(d: Deck) {
	return write('ark.decks', [{ ...d, updated: Date.now() }, ...loadDecks().filter((x) => x.id !== d.id)])
}
export const deleteDeck = (id: string) => write('ark.decks', loadDecks().filter((x) => x.id !== id))
export const deckById = (id: string | null) => loadDecks().find((d) => d.id === id) ?? null

export const loadParty = (): Party => read<Party>('ark.party', { members: [], lead: 0, difficulty: 'standard' })
export const saveParty = (p: Party) => write('ark.party', p)

export function loadSaved(): Saved | null {
	const s = read<Saved | null>('ark.game', null)
	// saved on an older map of The Vanishing of Elina Harper or Devil Reef: the tiles take their new places (undo steps too)
	for (const g of [s?.game, ...(s?.history ?? [])]) if (g) settleReef(settleHideouts(g))
	return s
}
export function saveGame(s: Saved) {
	if (!write('ark.game', s)) write('ark.game', { ...s, history: s.history.slice(-3) })
}
export const clearGame = () => write('ark.game', null)

/** Deck history for the builder's History button. */
export const loadHistory = (deckId: string): string[][] => read<string[][]>('ark.hist.' + deckId, [])
export function pushHistory(deckId: string, cards: string[]) {
	const h = loadHistory(deckId)
	if (h.length && h[0].join() === cards.join()) return
	write('ark.hist.' + deckId, [cards, ...h].slice(0, 20))
}

/** The Feast of Hemlock Vale campaign log so far: what the prelude recorded, carried into the next scenario. */
export interface ValeLog {
	fateGuidePage?: string
	fateTable?: ManualTableState
	fateOutcome?: ManualOutcome
	finalEveningGuide?: FinalEveningProgress
	finalEveningTable?: ManualTableState
	finalEveningOutcome?: FinalEveningOutcome
	updated: number
	investigators: string[]
	rel: Record<string, number>
	added: string[]
	why?: 'work' | 'feast'
	nextSurvey?: string
	difficulty?: Difficulty
	/** each investigator's full deck (card codes) */
	decks?: string[][]
	/** what each investigator keeps from the prelude: hand, one asset, resources, clues */
	carry?: { hand: string[]; asset?: string; resources: number; clues: number }[]
	/** areas surveyed so far (e.g. north_point_mine) */
	areas?: string[]
	/** unspent experience by investigator */
	xp?: number[]
	/** campaign log notes ("Simeon survived", …) */
	notes?: string[]
	/** campaign log keys the guide's branches check (simeon_disappeared, william_shared_his_legacy, first_evening…) */
	flags?: string[]
	/** bonus experience from a prelude: it cannot be spent until the end of the next scenario */
	xpLocked?: number[]
	/** the next step of the campaign (the_first_evening, the_twisted_hollow, …) */
	step?: string
	/** each investigator's trauma so far (they start each scenario with that much damage / horror) */
	trauma?: { physical: number; mental: number }[]
	/** chaos tokens taken out of the bag for the rest of the campaign (fatigue) */
	removed?: string[]
	/** the current day (1–3) */
	day?: number
	/** hidden campaign log counts (dance_count: residents who shared a dance at The Second Evening) */
	counts?: Record<string, number>
	/** extra resources each investigator starts the next scenario with (The Second Evening, codex Θ) */
	startResources?: number
	/** the log as it was before the last prelude's end screen saved it (so saving again doesn't count it twice) */
	before?: ValeLog
}

export interface ManualOutcome {
	resolution: string
	awards: { xp: number; physical: number; mental: number }[]
	notes: string
}

export interface FinalEveningOutcome extends ManualOutcome {
	next: 'fate_of_the_vale' | 'campaign_ended'
}

export function canPlayFate(log: ValeLog | null): log is ValeLog {
	return log?.step === 'fate_of_the_vale' && !log.fateOutcome
}

function validManualOutcome(log: ValeLog, scenario: string, outcome: ManualOutcome) {
	return GUIDE[scenario].resolutions.some(({ id }) => id === outcome.resolution)
		&& outcome.awards.length === log.investigators.length
		&& outcome.awards.every(({ xp, physical, mental }) =>
			[xp, physical, mental].every((value) => Number.isSafeInteger(value) && value >= 0),
		)
}

export function completeFate(log: ValeLog, outcome: ManualOutcome, updated: number): ValeLog | null {
	if (!canPlayFate(log) || !log.fateTable || log.fateGuidePage !== '$play_scenario') return null
	if (!validManualOutcome(log, 'fate_of_the_vale', outcome)) return null
	const notes = outcome.notes.trim()
	return {
		...log,
		updated,
		fateOutcome: { ...outcome, notes },
		step: 'campaign_ended',
		xp: outcome.awards.map(({ xp }, i) => (log.xp?.[i] ?? 0) + xp),
		trauma: addTrauma(log, log.investigators.length, outcome.awards),
		notes: notes ? [...(log.notes ?? []), notes] : log.notes,
	}
}

export function completeFinalEvening(log: ValeLog, outcome: FinalEveningOutcome, updated: number): ValeLog | null {
	if (log.step !== 'the_final_evening' || log.finalEveningOutcome || !log.finalEveningTable || log.finalEveningGuide?.page !== '$play_scenario') return null
	if (!validManualOutcome(log, 'the_final_evening', outcome)) return null
	if (outcome.next !== 'fate_of_the_vale' && outcome.next !== 'campaign_ended') return null
	const notes = outcome.notes.trim()
	const advancing = outcome.next === 'fate_of_the_vale'
	return {
		...log,
		updated,
		finalEveningOutcome: { ...outcome, notes },
		step: outcome.next,
		xp: outcome.awards.map(({ xp }, i) => (log.xp?.[i] ?? 0) + xp + (advancing ? log.xpLocked?.[i] ?? 0 : 0)),
		xpLocked: advancing ? outcome.awards.map(() => 0) : log.xpLocked,
		trauma: addTrauma(log, log.investigators.length, outcome.awards),
		notes: notes ? [...(log.notes ?? []), notes] : log.notes,
		flags: [...new Set([...(log.flags ?? []), 'the_final_evening', ...(outcome.next === 'campaign_ended' ? ['lost_the_campaign'] : [])])],
	}
}
/** Add a scenario's new trauma to the campaign log's. */
export function addTrauma(log: ValeLog, n: number, t: Record<number, { physical: number; mental: number }>) {
	return Array.from({ length: n }, (_, k) => ({
		physical: (log.trauma?.[k]?.physical ?? 0) + (t[k]?.physical ?? 0),
		mental: (log.trauma?.[k]?.mental ?? 0) + (t[k]?.mental ?? 0),
	}))
}
export const loadValeLog = (): ValeLog | null => {
	const l = read<ValeLog | null>('ark.fhv', null)
	if (!l) return l
	// logs saved before flags/steps existed: read them from the notes
	const flags = new Set(l.flags ?? [])
	for (const n of l.notes ?? []) {
		if (/Simeon disappeared/.test(n)) flags.add('simeon_disappeared')
		if (/Simeon survived/.test(n)) flags.add('simeon_survived')
		if (/You helped River/.test(n)) flags.add('you_helped_river')
	}
	const step = l.step ?? (l.areas?.includes('north_point_mine') && !flags.has('first_evening') ? 'the_first_evening' : undefined)
	return { ...l, flags: [...flags], step }
}
export const saveValeLog = (l: ValeLog) => write('ark.fhv', l)

/** The First Evening in progress (so a reload picks up at the same story window). */
export const loadEvening = <T,>(): T | null => read<T | null>('ark.eve', null)
export const saveEvening = (e: unknown) => write('ark.eve', e)

/** The Second Evening in progress (so a reload picks up at the same story window). */
export const loadSecond = <T,>(): T | null => read<T | null>('ark.sec', null)
export const saveSecond = (e: unknown) => write('ark.sec', e)

export const uid = () => Math.random().toString(36).slice(2, 10)

// ---------------------------------------------------------------- Dawn of the Final Day: reinforcements
/** Which slots of the campaign log need a new investigator. */
export function needsReinforcements(log: ValeLog | null) {
	if (!log) return []
	const dead = (log.flags ?? []).filter((f) => f.startsWith('killed:')).map((f) => f.slice(7))
	return log.investigators.flatMap((code, k) => (dead.includes(code) ? [k] : []))
}
/** Half the old investigator's earned experience, rounded up. */
export const reinforcementXp = (log: ValeLog, k: number) => Math.ceil(((log.xp?.[k] ?? 0) + (log.xpLocked?.[k] ?? 0)) / 2)

/** The campaign log with the killed investigator in slot k replaced (deck, no trauma, half the experience). */
export function reinforce(log: ValeLog, k: number, code: string, deck: string[]): ValeLog {
	const n = log.investigators.length
	const xp = reinforcementXp(log, k)
	const old = log.investigators[k]
	return {
		...log,
		investigators: log.investigators.map((c, m) => (m === k ? code : c)),
		decks: (log.decks ?? []).map((d, m) => (m === k ? deck : d)),
		trauma: Array.from({ length: n }, (_, m) => (m === k ? { physical: 0, mental: 0 } : (log.trauma?.[m] ?? { physical: 0, mental: 0 }))),
		xp: Array.from({ length: n }, (_, m) => (m === k ? xp : (log.xp?.[m] ?? 0))),
		xpLocked: Array.from({ length: n }, (_, m) => (m === k ? 0 : (log.xpLocked?.[m] ?? 0))),
		notes: [...(log.notes ?? []), `Reinforcements: ${PCARDS[code]?.name} replaces ${PCARDS[old]?.name} (${xp} experience to upgrade their deck).`],
		flags: [...new Set([...(log.flags ?? []), `reinforced:${code}`])],
		updated: Date.now(),
	}
}


// ---------------------------------------------------------------- The Innsmouth Conspiracy: the campaign log
/** The Innsmouth Conspiracy campaign log so far, carried from scenario to scenario. */
export interface TicLog {
	updated: number
	investigators: string[]
	difficulty?: Difficulty
	/** each investigator's whole deck (card codes) */
	decks: string[][]
	/** Unspent Experience by investigator (recorded, not spent yet: the guide says when) */
	xp: number[]
	/** Memories Recovered (a meeting with Thomas Dawson, a decision to stick together…) */
	memories: string[]
	/** chaos tokens removed from the bag for the rest of the campaign */
	removed: string[]
	/** each investigator's trauma so far */
	trauma: { physical: number; mental: number }[]
	/** Campaign Notes, in words */
	notes: string[]
	/** campaign log keys the guide's branches check (mission_succeeded, burnham_out_for_blood, kidnapper:<key>…) */
	flags: string[]
	/** the next step of the campaign (the_vanishing_of_elina_harper, the_syzygy, …) */
	step: string
	/** chaos tokens added to the bag for the rest of the campaign (Flashback VII's +1) */
	added?: string[]
	/** story assets each investigator has added to their deck (Elina Harper, Teachings of the Order) */
	story?: string[][]
	/** experience made spendable (The Syzygy: "each investigator may now spend…"), spend it in the deck builder */
	spendable?: number[]
}
/** Scenario V (Horror in High Gear) in the campaign log: before or after sunrise, trauma, the decks, and its experience —
 * free to spend ($upgrade_decks). Recording the same game twice changes nothing. */
export function gearApply(log: TicLog, g: Game, notes: string[], flags: string[], decks: string[][]): TicLog {
	const mark = `gear:${g.seed}`
	if (log.flags.includes(mark)) return log
	const n = log.investigators.length
	return {
		...log,
		decks,
		spendable: log.investigators.map((_, k) => (log.spendable?.[k] ?? 0) + (log.xp[k] ?? 0) + (g.over?.xp ?? 0)),
		xp: log.investigators.map(() => 0),
		trauma: addTrauma({ trauma: log.trauma } as never, n, g.over?.trauma ?? {}),
		notes: [...log.notes, ...notes],
		flags: [...new Set([...log.flags, ...flags, 'horror_in_high_gear', mark])],
		step: 'a_light_in_the_fog',
	}
}
export const loadTicLog = (): TicLog | null => read<TicLog | null>('ark.tic', null)
export const saveTicLog = (l: TicLog) => write('ark.tic', l)

/** Traces to Nowhere (side story): the games played, and the reward cards earned (Aziza Steer, Hardboiled → the pool). */
export type TtnPlay = { seed: number; resolution: string; investigators: string[]; xp: number[]; flags: string[]; updated: number }
export type TtnLog = { plays: TtnPlay[]; rewards: string[] }
export const loadTtn = (): TtnLog => read<TtnLog>('ark.ttn', { plays: [], rewards: [] })
export function saveTtnPlay(p: TtnPlay, reward?: string) {
	const l = loadTtn()
	if (l.plays.some((x) => x.seed === p.seed)) return write('ark.ttn', { ...l, plays: l.plays.map((x) => (x.seed === p.seed ? p : x)), rewards: [...new Set([...l.rewards, ...(reward ? [reward] : [])])] })
	return write('ark.ttn', { plays: [p, ...l.plays].slice(0, 30), rewards: [...new Set([...l.rewards, ...(reward ? [reward] : [])])] })
}
