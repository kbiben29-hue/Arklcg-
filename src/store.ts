import { taskCard } from './engine/offer'
// Decks and the game in progress, kept in this browser (localStorage).
import { check, disciplineRoom, type Deck } from './data/decks'
import type { CampaignId } from './data/data'
import type { FinalEveningProgress } from './engine/finaleveningguide'
import type { ManualTableState } from './engine/manualtable'
import type { Difficulty, Game, Investigator } from './engine/types'
import { CHOSEN, COB, BLOOD_BLIGHT, COB_STORY, GUIDE, INVESTIGATORS, PCARDS, TIC_STORY, requirements } from './data/data'
import { upgradeCost, upgradeErrors } from './data/upgrade'
import { settleHideouts, settleReef } from './engine/engine'

export interface Party {
	/** `friend`: brought by a friend from their own device */
	members: { code: string; deck: string | null; friend?: boolean }[]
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

// ---------------------------------------------------------------- Reinforcements (Hemlock Vale, The Drowned City)
/** What reinforcements read and write: the slots of any campaign log. */
export interface RosterLog {
	investigators: string[]
	decks?: string[][]
	trauma?: { physical: number; mental: number }[]
	xp?: number[]
	xpLocked?: number[]
	spendable?: number[]
	notes?: string[]
	flags?: string[]
	updated: number
}
/** Investigators taken out of the campaign: `killed:<code>` or `insane:<code>` in the log's flags. */
export const lostIn = (flags: string[]) => flags.filter((f) => f.startsWith('killed:') || f.startsWith('insane:')).map((f) => f.slice(f.indexOf(':') + 1))
/** Which slots of the campaign log need a new investigator. */
export function needsReinforcements(log: RosterLog | null) {
	if (!log) return []
	const lost = lostIn(log.flags ?? [])
	return log.investigators.flatMap((code, k) => (lost.includes(code) ? [k] : []))
}
/** Half the old investigator's earned experience, rounded up. */
export const reinforcementXp = (log: RosterLog, k: number) => Math.ceil(((log.xp?.[k] ?? 0) + (log.xpLocked?.[k] ?? 0) + (log.spendable?.[k] ?? 0)) / 2)

/** The campaign log with the lost investigator in slot k replaced (deck, no trauma, half the experience). */
export function reinforce<L extends RosterLog>(log: L, k: number, code: string, deck: string[]): L {
	const n = log.investigators.length
	const xp = reinforcementXp(log, k)
	const old = log.investigators[k]
	const at = <T,>(a: T[] | undefined, v: T, d: T) => Array.from({ length: n }, (_, m) => (m === k ? v : (a?.[m] ?? d)))
	return {
		...log,
		investigators: log.investigators.map((c, m) => (m === k ? code : c)),
		decks: (log.decks ?? []).map((d, m) => (m === k ? deck : d)),
		trauma: at(log.trauma, { physical: 0, mental: 0 }, { physical: 0, mental: 0 }),
		xp: at(log.xp, xp, 0),
		...(log.xpLocked ? { xpLocked: at(log.xpLocked, 0, 0) } : {}),
		...(log.spendable ? { spendable: at(log.spendable, 0, 0) } : {}),
		notes: [...(log.notes ?? []), `Reinforcements: ${PCARDS[code]?.name} replaces ${PCARDS[old]?.name} (${xp} experience to upgrade their deck).`],
		flags: [...new Set([...(log.flags ?? []), `reinforced:${code}`])],
		updated: Date.now(),
	}
}


// ---------------------------------------------------------------- The Innsmouth Conspiracy: the campaign log
/** An investigator's whole deck after a scenario, without the story assets (the log keeps those apart): the deck they came
 * with, wherever its cards ended up. A game saved before `start` existed is gathered from the table. */
export const deckCodes = (i: Investigator) =>
	(i.start ?? [...i.deck, ...i.hand, ...i.discard, ...i.play, ...i.threat.filter((t) => !t.enc)].map((c) => c.code.replace(/^(0801[1-4])b$/, '$1a'))).filter((c) => !!PCARDS[c] && !TIC_STORY.includes(c) && !COB_STORY.includes(c))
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
	/** experience made spendable (The Syzygy: "each investigator may now spend…"), spent on the Upgrade decks screen */
	spendable?: number[]
	/** experience already spent (missing in older logs: see `ticSpent`) */
	spent?: number[]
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
/** Scenario VI (A Light in the Fog) in the campaign log: its experience stays unspent (the guide says when), the relics
 * go into the decks of whoever takes them, tokens and memories, diving suits, the map and the key. Drowned (R3): the
 * campaign is over. Recording the same game twice changes nothing. */
export function lightApply(log: TicLog, g: Game, decks: string[][], relics: { code: string; inv: number }[]): TicLog {
	const mark = `light:${g.seed}`
	if (log.flags.includes(mark)) return log
	const n = log.investigators.length
	const lines = g.over?.log ?? []
	const lost = g.over?.resolution === 'R3'
	return {
		...log,
		decks,
		xp: log.investigators.map((_, k) => (log.xp[k] ?? 0) + (g.over?.xp ?? 0)),
		memories: [...new Set([...log.memories, ...g.light!.memories])],
		removed: [...log.removed, ...g.light!.removed],
		trauma: addTrauma({ trauma: log.trauma } as never, n, g.over?.trauma ?? {}),
		story: log.investigators.map((_, k) => [...new Set([...(log.story?.[k] ?? []), ...relics.filter((r) => r.inv === k).map((r) => r.code)])]),
		notes: [...log.notes, ...lines.filter((l) => !l.startsWith('#'))],
		flags: [...new Set([...log.flags, ...lines.filter((l) => l.startsWith('#')).map((l) => l.slice(1)), 'a_light_in_the_fog', mark])],
		step: lost ? 'campaign_ended' : 'the_lair_of_dagon',
	}
}
/** What the lead investigator tells Oceiros Marsh at the end of The Lair of Dagon, and the token it adds to the bag. */
export const OCEIROS: { id: 'R2' | 'R3' | 'R4'; label: string; token: string }[] = [
	{ id: 'R2', label: 'Tell Oceiros nothing', token: 'elder_thing' },
	{ id: 'R3', label: 'Lie to Oceiros', token: 'tablet' },
	{ id: 'R4', label: 'Tell Oceiros everything', token: 'cultist' },
]
/** Scenario VII (The Lair of Dagon) in the campaign log: its experience stays unspent (Interlude IV frees it), what
 * happened to Dagon and the ritual, trauma, and the token the answer to Oceiros adds. Recording it twice changes nothing. */
export function lairApply(log: TicLog, g: Game, decks: string[][], answer: 'R2' | 'R3' | 'R4'): TicLog {
	const mark = `lair:${g.seed}`
	if (log.flags.includes(mark)) return log
	const lines = g.over?.log ?? []
	const said = OCEIROS.find((o) => o.id === answer)!
	return {
		...log,
		decks,
		xp: log.investigators.map((_, k) => (log.xp[k] ?? 0) + (g.over?.xp ?? 0)),
		added: [...(log.added ?? []), said.token],
		trauma: addTrauma({ trauma: log.trauma } as never, log.investigators.length, g.over?.trauma ?? {}),
		notes: [...log.notes, ...lines.filter((l) => !l.startsWith('#'))],
		flags: [...new Set([...log.flags, ...lines.filter((l) => l.startsWith('#')).map((l) => l.slice(1)), 'the_lair_of_dagon', mark])],
		step: 'hidden_truths',
	}
}
/** Scenario VIII (Into the Maelstrom) in the campaign log: how it ended, its experience (free to spend), trauma, the
 * memory of Flashback XIV. The Epilogue follows when the plot was thwarted; otherwise the campaign is over. Recording the
 * same game twice changes nothing. */
export function maelApply(log: TicLog, g: Game, decks: string[][]): TicLog {
	const mark = `mael:${g.seed}`
	if (log.flags.includes(mark)) return log
	const lines = g.over?.log ?? []
	const won = lines.includes('#plot_of_the_deep_ones_was_thwarted')
	const lost = g.over?.resolution === 'R8'
	return {
		...log,
		decks,
		spendable: log.investigators.map((_, k) => (log.spendable?.[k] ?? 0) + (log.xp[k] ?? 0) + (lost ? 0 : (g.over?.xp ?? 0))),
		xp: log.investigators.map(() => 0),
		memories: [...new Set([...log.memories, ...g.mael!.memories])],
		trauma: addTrauma({ trauma: log.trauma } as never, log.investigators.length, g.over?.trauma ?? {}),
		notes: [...log.notes, ...lines.filter((l) => !l.startsWith('#'))],
		flags: [...new Set([...log.flags, ...lines.filter((l) => l.startsWith('#')).map((l) => l.slice(1)), 'into_the_maelstrom', mark])],
		step: won ? 'tic_epilogue' : 'campaign_ended',
	}
}
/** Trauma equal to an investigator's health kills them, equal to their sanity drives them insane: note it in the log's
 * flags, so a replacement is chosen before anything else happens. Logs saved before this are caught on load. */
export function ticSettle(l: TicLog): TicLog {
	// saved before The Pit's experience was free to spend at Elina Harper's setup
	if (l.step === 'the_vanishing_of_elina_harper' && l.xp.some(Boolean)) l = { ...l, spendable: l.xp.map((x, k) => x + (l.spendable?.[k] ?? 0)), xp: l.xp.map(() => 0) }
	return settleLost(l)
}
function settleLost<L extends { investigators: string[]; trauma: { physical: number; mental: number }[]; flags: string[] }>(l: L): L {
	const lost = l.investigators.flatMap((code, k) => {
		const t = l.trauma?.[k]
		const c = PCARDS[code]
		if (!t || !c) return []
		const f = t.physical >= (c.hp ?? 99) ? `killed:${code}` : t.mental >= (c.san ?? 99) ? `insane:${code}` : null
		return f && !l.flags.includes(f) ? [f] : []
	})
	return lost.length ? { ...l, flags: [...l.flags, ...lost] } : l
}
/** An Innsmouth replacement, by the standard campaign rules: a new deck, no trauma, no experience, and none of the
 * story assets the old investigator had earned. Memories, tokens and the campaign's flags stay. */
export function ticReinforce<L extends DeckLog>(log: L, k: number, code: string, deck: string[]): L {
	const next = reinforce(log, k, code, deck)
	const n = log.investigators.length
	const zero = (a?: number[]) => Array.from({ length: n }, (_, m) => (m === k ? 0 : (a?.[m] ?? 0)))
	return {
		...next,
		xp: zero(log.xp),
		spendable: zero(log.spendable),
		...(log.spent ? { spent: zero(log.spent) } : {}),
		story: Array.from({ length: n }, (_, m) => (m === k ? [] : (log.story?.[m] ?? []))),
		notes: [...log.notes, `${PCARDS[code]?.name} replaces ${PCARDS[log.investigators[k]]?.name}.`],
		flags: [...next.flags, `newdeck:${code}:${ticScenario(log.step)}`],
	}
}
/** What upgrading decks and replacing investigators read and write: The Innsmouth Conspiracy's log, or Children of Blood's. */
export type DeckLog = Pick<TicLog, 'updated' | 'investigators' | 'decks' | 'xp' | 'trauma' | 'notes' | 'flags' | 'step' | 'story' | 'spendable' | 'spent'>
/** The scenario a step of the campaign leads to: an interlude's is the one after it. */
export const ticScenario = (step: string) => ({ friends_in_low_places: 'blood_money', cob_prologue: 'river_of_blood', the_syzygy: 'in_too_deep', beneath_the_waves: 'horror_in_high_gear', hidden_truths: 'into_the_maelstrom' })[step] ?? step
/** A replacement who hasn't played a scenario yet: their deck may still be changed for free (level 0 cards). */
export const ticFresh = (log: DeckLog, k: number) => log.flags.includes(`newdeck:${log.investigators[k]}:${ticScenario(log.step)}`)
/** Whether decks may be upgraded now. Not while the next scenario is on the table (or its result isn't recorded yet): its
 * end screen puts the decks it was played with back into the log. */
export const ticCanUpgrade = <L extends DeckLog>(log: L | null, onTable?: string): log is L =>
	!!log && log.step !== 'campaign_ended' && log.step !== 'tic_epilogue' && log.step !== onTable && !needsReinforcements(log).length
/** A deck short of cards (one was exiled): level 0 cards fill it up for free. */
const ticShort = (log: DeckLog, k: number) => {
	const inv = PCARDS[log.investigators[k]]
	const c = inv && log.decks[k]?.length ? check(inv, log.decks[k], {}, Infinity) : null
	return !!c && c.count < c.size
}
/** Is there anything to do on the "Upgrade decks" screen? */
export const ticHasUpgrades = (log: DeckLog) => log.investigators.some((_, k) => (log.spendable?.[k] ?? 0) > 0 || ticFresh(log, k) || ticShort(log, k) || disciplineRoom(PCARDS[log.investigators[k]], log.decks[k], ticEarned(log, k)) > 0)
/** Experience spent so far. Logs from before it was written down: at least what the cards in the deck are worth. */
export const ticSpent = (log: DeckLog, k: number) => log.spent?.[k] ?? check(PCARDS[log.investigators[k]], log.decks[k]).xp
/** All the experience an investigator has earned in this campaign: spent, free to spend and recorded for later. */
export const ticEarned = (log: DeckLog, k: number) => ticSpent(log, k) + (log.spendable?.[k] ?? 0) + (log.xp[k] ?? 0)
/** What decides which upgrades investigator k may take. */
export const ticOpts = (log: DeckLog, k: number) => ({ fresh: ticFresh(log, k), earned: ticEarned(log, k) })
/** Upgraded decks, one per investigator, paid with their spendable experience. All or nothing: if one of them costs too
 * much or isn't legal, the log stays as it was. */
export function ticUpgrade<L extends DeckLog>(log: L, decks: string[][]): L {
	const cost = log.investigators.map((code, k) => upgradeCost(PCARDS[code], log.decks[k], decks[k], ticOpts(log, k)))
	const ok = log.investigators.every((code, k) => cost[k] <= (log.spendable?.[k] ?? 0) && !upgradeErrors(PCARDS[code], log.decks[k], decks[k], ticOpts(log, k)).length)
	if (!ok) return log
	return { ...log, decks: decks.map((d) => [...d]), spendable: log.investigators.map((_, k) => (log.spendable?.[k] ?? 0) - cost[k]), spent: cost.map((c, k) => ticSpent(log, k) + c) }
}
/** The decks the next scenario is played with: the log's own, plus the story assets the campaign added. */
export const ticDecks = (log: DeckLog) =>
	log.investigators.map((_, k) => [...log.decks[k].filter((c) => !(log.story?.[k] ?? []).includes(c)), ...(log.story?.[k] ?? [])])
/** Logs saved before weakness enemies stopped going missing: put back an investigator's own cards, take out someone else's
 * weakness, and find the lost basic weakness in the deck they were built with. */
export function mendDeck(code: string, deck: string[], built?: string[]): string[] {
	const inv = PCARDS[code]
	if (!inv) return deck
	const req = requirements(inv)
	const own = req.cards.flat()
	const out = deck.filter((c) => PCARDS[c]?.subtype !== 'weakness' || own.includes(c) || !INVESTIGATORS.some((x) => requirements(x).cards.flat().includes(c)))
	for (const alts of req.cards) if (!alts.some((a) => out.includes(a))) out.push(alts.find((a) => built?.includes(a)) ?? alts.find((a) => PCARDS[a]) ?? alts[0])
	const basic = (d: string[]) => d.filter((c) => PCARDS[c]?.subtype === 'basicweakness')
	if (basic(out).length < req.random && built) {
		const have = basic(out)
		for (const c of basic(built)) {
			if (have.includes(c)) have.splice(have.indexOf(c), 1)
			else if (basic(out).length < req.random) out.push(c)
		}
	}
	return out
}
export const loadTicLog = (): TicLog | null => {
	const l = read<TicLog | null>('ark.tic', null)
	if (!l) return l
	const party = loadParty()
	const built = (code: string) => deckById(party.members.find((m) => m.code === code)?.deck ?? null)?.cards
	return ticSettle({ ...l, decks: l.investigators.map((code, k) => mendDeck(code, l.decks[k] ?? [], built(code))) })
}
export const saveTicLog = (l: TicLog) => write('ark.tic', ticSettle(l))

/** Traces to Nowhere (side story): the games played, and the reward cards earned (Aziza Steer, Hardboiled → the pool). */
export type TtnPlay = { seed: number; resolution: string; investigators: string[]; xp: number[]; flags: string[]; updated: number }
export type TtnLog = { plays: TtnPlay[]; rewards: string[] }
export const loadTtn = (): TtnLog => read<TtnLog>('ark.ttn', { plays: [], rewards: [] })
export function saveTtnPlay(p: TtnPlay, reward?: string) {
	const l = loadTtn()
	if (l.plays.some((x) => x.seed === p.seed)) return write('ark.ttn', { ...l, plays: l.plays.map((x) => (x.seed === p.seed ? p : x)), rewards: [...new Set([...l.rewards, ...(reward ? [reward] : [])])] })
	return write('ark.ttn', { plays: [p, ...l.plays].slice(0, 30), rewards: [...new Set([...l.rewards, ...(reward ? [reward] : [])])] })
}

// ---------------------------------------------------------------- The Drowned City: the campaign log
/** The eight Tasks (Interlude I: each investigator picks a different one; progress is marked and erased under it). */
export const TDC_TASKS = [
	{ key: 'no_place_like_home', name: 'No Place Like Home' },
	{ key: 'walk_in_faith', name: 'Walk in Faith' },
	{ key: 'toe_the_line', name: 'Toe the Line' },
	{ key: 'good_money', name: 'Good Money' },
	{ key: 'prove_your_worth', name: 'Prove Your Worth' },
	{ key: 'do_no_harm', name: 'Do No Harm' },
	{ key: 'dreams_of_destruction', name: 'Dreams of Destruction' },
	{ key: 'plumb_the_depths', name: 'Plumb the Depths' },
] as const
export type TdcTask = (typeof TDC_TASKS)[number]['key']
/** The R'lyeh map in the Campaign Log: each place is crossed out once it has been explored. */
export const RLYEH = ['the_western_wall', 'the_drowned_quarter', 'the_apiary', 'the_grand_vault', 'court_of_the_ancients', 'obsidian_canyons', 'sepulchre_of_the_sleeper'] as const
/** The Alien Glyphs on the Campaign Log's second page (the guide's $record_rune_a … z). */
export const GLYPHS = 'abcdefghijklmnopqrstuvwxyz'.split('')

/** The Drowned City campaign log so far, carried from scenario to scenario (`ark.tdc`). */
export interface TdcLog {
	updated: number
	investigators: string[]
	difficulty?: Difficulty
	/** each investigator's whole deck (card codes) */
	decks: string[][]
	/** Unspent Experience by investigator (recorded, not spent yet: the guide says when) */
	xp: number[]
	/** experience the guide has made spendable: spend it in the deck builder */
	spendable?: number[]
	/** each investigator's trauma so far */
	trauma: { physical: number; mental: number }[]
	/** Campaign Notes, in words */
	notes: string[]
	/** campaign log keys the guide's branches check (tdc_prologue, killed:<code>, insane:<code>, reinforced:<code>…) */
	flags: string[]
	/** the next step of the campaign (tdc_prologue, one_last_job, an_offer_you_cant_refuse, …) */
	step: string
	/** chaos tokens removed from / added to the bag for the rest of the campaign */
	removed: string[]
	added: string[]
	/** story assets each investigator has added to their deck (their Task's permanent asset, Ruby or Andy…) */
	story: string[][]
	/** each investigator's Task (null until Interlude I) and the progress marked under it */
	tasks: (TdcTask | null)[]
	progress: number[]
	/** Artifacts earned (card codes) and the ones crossed out again */
	artifacts: string[]
	artifactsLost: string[]
	/** Alien Glyphs translated: glyph letter → the translation written beneath it */
	glyphs: Record<string, string>
	/** the Locations of R'lyeh crossed out on the map (`RLYEH` keys) */
	rlyeh: string[]
	/** Flooded Neighborhoods (Arkham location names, The Doom of Arkham reads them) */
	flooded: string[]
}

/** A new Drowned City campaign: the party picked, at the Prologue. */
export function newTdcLog(investigators: string[], decks: string[][], difficulty: Difficulty, updated: number): TdcLog {
	const each = <T,>(v: () => T) => investigators.map(v)
	return {
		updated,
		investigators,
		difficulty,
		decks,
		xp: each(() => 0),
		spendable: each(() => 0),
		trauma: each(() => ({ physical: 0, mental: 0 })),
		notes: [],
		flags: [],
		step: 'tdc_prologue',
		removed: [],
		added: [],
		story: each(() => []),
		tasks: each(() => null),
		progress: each(() => 0),
		artifacts: [],
		artifactsLost: [],
		glyphs: {},
		rlyeh: [],
		flooded: [],
	}
}
/** Fill in anything missing (a log saved before a section existed) so every list is as long as the party. */
export function settleTdc(l: Partial<TdcLog> & { investigators: string[] }): TdcLog {
	const fresh = newTdcLog(l.investigators, l.investigators.map(() => []), l.difficulty ?? 'standard', l.updated ?? 0)
	const n = l.investigators.length
	const fit = <T,>(a: T[] | undefined, d: T[]) => Array.from({ length: n }, (_, k) => a?.[k] ?? d[k])
	return {
		...fresh,
		...l,
		decks: fit(l.decks, fresh.decks),
		xp: fit(l.xp, fresh.xp),
		spendable: fit(l.spendable, fresh.spendable!),
		trauma: fit(l.trauma, fresh.trauma),
		story: fit(l.story, fresh.story),
		tasks: fit(l.tasks, fresh.tasks),
		progress: fit(l.progress, fresh.progress),
	} as TdcLog
}
/** The Prologue has been read: on to Scenario I. Reading it again changes nothing. */
export function tdcPrologueDone(l: TdcLog, updated: number): TdcLog {
	if (l.flags.includes('tdc_prologue')) return l
	return { ...l, flags: [...l.flags, 'tdc_prologue'], step: l.step === 'tdc_prologue' ? 'one_last_job' : l.step, updated }
}
/** One Last Job is over: experience (spendable at once: the guide upgrades decks next), trauma (and anyone killed or driven
 * insane by it), the bet, the alien language (glyph a: "Depths"), and on to Interlude I. Saved once per game. */
export function tdcJobApply(l: TdcLog, g: Game, notes: string[], flags: string[], decks: string[][], updated: number): TdcLog {
	const mark = `job:${g.seed}`
	if (l.flags.includes(mark)) return l
	const n = l.investigators.length
	const xp = g.over?.xp ?? 0
	const trauma = addTrauma(l as never, n, g.over?.trauma ?? {})
	const lost: string[] = []
	l.investigators.forEach((code, k) => {
		const c = PCARDS[code]
		if (trauma[k].physical >= (c?.hp ?? 99)) lost.push(`killed:${code}`)
		else if (trauma[k].mental >= (c?.san ?? 99)) lost.push(`insane:${code}`)
	})
	const alien = flags.includes('discovered_an_alien_language') || l.flags.includes('discovered_an_alien_language')
	return {
		...l,
		decks,
		spendable: l.investigators.map((_, k) => (l.spendable?.[k] ?? 0) + (l.xp[k] ?? 0) + xp),
		xp: l.investigators.map(() => 0),
		trauma,
		notes: [...l.notes, ...notes],
		flags: [...new Set([...l.flags, ...flags, ...lost, 'one_last_job', mark])],
		glyphs: alien ? { ...l.glyphs, a: 'Depths' } : l.glyphs,
		step: l.step === 'one_last_job' ? 'an_offer_you_cant_refuse' : l.step,
		updated,
	}
}
/** Interlude I is over: each investigator's Task (its permanent story asset joins their deck), then the answer to
 * Tillinghast. Accepting leads on to the expedition; refusing loses the campaign. Only applies at Interlude I. */
export function tdcOfferApply(l: TdcLog, tasks: TdcTask[], choice: 'accept' | 'refuse', updated: number): TdcLog {
	if (l.step !== 'an_offer_you_cant_refuse' || tasks.length !== l.investigators.length || tasks.some((t) => !t) || new Set(tasks).size !== tasks.length) return l
	const accept = choice === 'accept'
	return {
		...l,
		tasks: [...tasks],
		progress: l.investigators.map(() => 0),
		story: l.investigators.map((_, k) => [...new Set([...(l.story[k] ?? []), taskCard(tasks[k])])]),
		notes: [
			...l.notes,
			...l.investigators.map((c, k) => `${PCARDS[c]?.name ?? c}’s Task: ${TDC_TASKS.find((t) => t.key === tasks[k])!.name}.`),
			accept ? 'You accepted Tillinghast’s offer.' : 'You refused Tillinghast’s offer. The investigators lose the campaign.',
		],
		flags: [...new Set([...l.flags, 'an_offer_you_cant_refuse', 'tasks_active', ...(accept ? [] : ['lost_the_campaign'])])],
		step: accept ? 'expedition_to_ryleh' : 'campaign_ended',
		updated,
	}
}
/** Mark (n > 0) or erase (n < 0) progress under investigator k's Task. Never below 0; without a Task nothing changes. */
export function tdcProgress(l: TdcLog, k: number, n: number): TdcLog {
	if (!l.tasks[k]) return l
	return { ...l, progress: l.progress.map((p, m) => (m === k ? Math.max(0, p + n) : p)) }
}
/** Cross out a place on the R'lyeh map. */
export const tdcCrossOut = (l: TdcLog, place: string): TdcLog => (l.rlyeh.includes(place) ? l : { ...l, rlyeh: [...l.rlyeh, place] })
/** Earn an Artifact, or cross one out (lost when no investigator controlled it at the end). */
export const tdcArtifact = (l: TdcLog, code: string, lost = false): TdcLog =>
	lost ? (l.artifactsLost.includes(code) ? l : { ...l, artifactsLost: [...l.artifactsLost, code] }) : l.artifacts.includes(code) ? l : { ...l, artifacts: [...l.artifacts, code] }
/** Write a translation beneath an Alien Glyph. */
export const tdcGlyph = (l: TdcLog, glyph: string, text: string): TdcLog => ({ ...l, glyphs: { ...l.glyphs, [glyph]: text } })

export const loadTdcLog = (): TdcLog | null => {
	const l = read<(Partial<TdcLog> & { investigators: string[] }) | null>('ark.tdc', null)
	return l?.investigators ? settleTdc(l) : null
}
export const saveTdcLog = (l: TdcLog) => write('ark.tdc', l)
export const clearTdcLog = () => write('ark.tdc', null)
/** The page of the Prologue or an interlude being read (a reload opens it again). */
export type TdcPage = { key: number; page: number; tasks?: (TdcTask | null)[]; choice?: 'accept' | 'refuse' | null }
export const loadTdcPage = (): TdcPage | null => read('ark.tdcpage', null)
export const saveTdcPage = (v: TdcPage | null) => write('ark.tdcpage', v)

// ---------------------------------------------------------------- Children of Blood: the campaign log
/** The Children of Blood campaign log so far, carried from scenario to scenario (`ark.cob`). */
export interface CobLog extends DeckLog {
	difficulty?: Difficulty
	/** experience free to spend (the guide offers it after every scenario but New Horizons, whose waits in `xp`) */
	spendable: number[]
	/** story assets and The Blood Blight, by investigator: part of every deck, kept apart from it */
	story: string[][]
	/** tokens added to and removed from the bag for the rest of the campaign (not the blood tokens) */
	added: string[]
	removed: string[]
	/** every blood token of the campaign (12 at most) */
	blood: number
}
export function newCobLog(investigators: string[], decks: string[][], difficulty: Difficulty, updated: number): CobLog {
	const each = <T,>(v: () => T) => investigators.map(v)
	return {
		updated,
		investigators,
		difficulty,
		decks,
		xp: each(() => 0),
		spendable: each(() => 0),
		trauma: each(() => ({ physical: 0, mental: 0 })),
		notes: [],
		flags: [],
		step: 'cob_prologue',
		story: each(() => []),
		added: [],
		removed: [],
		blood: COB.bags[difficulty].filter((t) => t === 'blood').length,
	}
}
const hardLog = (l: { difficulty?: Difficulty }) => l.difficulty === 'hard' || l.difficulty === 'expert'
/** The Prologue has been read: 5 experience each on Hard and Expert, and on to Scenario I. Reading it again changes nothing. */
export function cobPrologueDone(l: CobLog, updated: number): CobLog {
	if (l.flags.includes('cob_prologue')) return l
	return { ...l, flags: [...l.flags, 'cob_prologue'], step: 'river_of_blood', spendable: l.spendable.map((x) => x + (hardLog(l) ? 5 : 0)), updated }
}
/** What the guide hands out at the end of a scenario: who may carry it, and what the investigators had to find for it. */
export const COB_REWARDS: Record<string, { code: string; flag?: string }[]> = {
	river_of_blood: [{ code: '13029' }, { code: '13030', flag: 'found_a_sacrificial_dagger' }],
	new_horizons: [{ code: '13066', flag: 'found_a_sheet_of_arcane_symbols' }, { code: '13067', flag: 'found_forged_permits' }],
}
export const cobRewards = (g: Game) => (COB_REWARDS[g.scenario] ?? []).filter((r) => !r.flag || g.over?.log?.includes('#' + r.flag)).map((r) => r.code)
/** These resolutions let the group spend 2 experience per investigator to take a blood token out of the bag. */
export const cobMayPay = (g: Game) => g.scenario !== 'blood_money' && (g.over?.resolution === 'R1' || (g.scenario === 'new_horizons' && g.over?.resolution === 'R2')) && (g.over?.blood ?? 0) > 0
const COB_NEXT: Record<string, string> = { river_of_blood: 'new_horizons', new_horizons: 'friends_in_low_places', blood_money: 'cob_epilogue' }
/** A scenario is over: experience, trauma, notes, the blood tokens, who carries what. `pay`: experience each investigator
 * gives up to remove a blood token (null: they don't). Recording the same game twice changes nothing. */
export function cobApply(l: CobLog, g: Game, decks: string[][], o: { bearers: Record<string, number>; pay: number[] | null }, updated: number): CobLog {
	const mark = `${g.scenario}:${g.seed}`
	if (l.flags.includes(mark)) return l
	const n = l.investigators.length
	const lines = g.over?.log ?? []
	const story = l.story.map((s) => [...s])
	for (const [code, k] of Object.entries(o.bearers)) if (story[k] && !story.some((s) => s.includes(code))) story[k].push(code)
	for (const a of g.over?.adds ?? []) if (!story[a.inv].includes(a.code)) story[a.inv].push(a.code)
	const names = Object.entries(o.bearers).map(([code, k]) => `${PCARDS[l.investigators[k]]?.name} carries ${PCARDS[code]?.name}.`)
	// after New Horizons nobody upgrades yet: its experience waits (`xp`) for the interlude
	const wait = g.scenario === 'new_horizons'
	const all = l.investigators.map((_, k) => l.spendable[k] + l.xp[k] + (g.over?.xp ?? 0) - (o.pay?.[k] ?? 0))
	return cobSettle({
		...l,
		decks,
		spendable: all.map((x, k) => (wait ? Math.min(x, l.spendable[k]) : x)),
		xp: all.map((x, k) => (wait ? x - Math.min(x, l.spendable[k]) : 0)),
		...(o.pay ? { spent: o.pay.map((x, k) => ticSpent(l, k) + x) } : {}),
		added: g.scenario === 'new_horizons' || g.scenario === 'blood_money' ? [...l.added, 'cultist'] : l.added,
		trauma: addTrauma({ trauma: l.trauma } as never, n, g.over?.trauma ?? {}),
		notes: [...l.notes, ...lines.filter((x) => !x.startsWith('#')), ...names, ...(o.pay ? ['A blood token was taken out of the chaos bag, for experience.'] : [])],
		flags: [...new Set([...l.flags, ...lines.filter((x) => x.startsWith('#')).map((x) => x.slice(1)), g.scenario, mark])],
		blood: Math.max(0, (g.over?.blood ?? l.blood) - (o.pay ? 1 : 0)),
		story,
		step: COB_NEXT[g.scenario] ?? l.step,
		updated,
	})
}
/** Nothing is left to play: the last scenario is in the log. */
export const cobEnded = (l: { step: string }) => l.step === 'cob_epilogue'
/** Friends in Low Places. With exactly 12 blood tokens Charlie Kane runs (1 mental trauma each); else the lead thanks him (2
 * experience each) or asks him along: he comes if Julia Stern's story is over, the search was completed and nobody carries The Blood Blight. */
export type CobMeeting = 'flees' | 'thank' | 'comes' | 'refuses'
export function cobMeeting(l: CobLog, choice: 'thank' | 'join'): CobMeeting {
	if (l.blood === MAX_BLOOD_TOKENS) return 'flees'
	if (choice === 'thank') return 'thank'
	const met = (l.flags.includes('spared_julia_stern') || l.flags.includes('killed_julia_stern')) && l.flags.includes('completed_their_search') && !l.story.some((s) => s.includes(BLOOD_BLIGHT))
	return met ? 'comes' : 'refuses'
}
const MAX_BLOOD_TOKENS = 12
/** The interlude is over: what came of it, the experience of New Horizons can be spent, and on to Scenario III. Twice changes nothing. */
export function cobInterludeDone(l: CobLog, how: CobMeeting, bearer: number, updated: number): CobLog {
	if (l.step !== 'friends_in_low_places') return l
	const note = { flees: 'Charlie Kane fled from the investigators.', thank: 'The investigators thanked Charlie Kane, and let him go.', comes: `${PCARDS[l.investigators[bearer]]?.name} brings Charlie Kane to the party.`, refuses: 'Charlie Kane would not come along.' }[how]
	return cobSettle({
		...l,
		spendable: l.spendable.map((x, k) => x + l.xp[k] + (how === 'thank' ? 2 : 0)),
		xp: l.xp.map(() => 0),
		trauma: l.trauma.map((t) => ({ ...t, mental: t.mental + (how === 'flees' ? 1 : 0) })),
		story: l.story.map((s, k) => (how === 'comes' && k === bearer && !s.includes('13105') ? [...s, '13105'] : s)),
		notes: [...l.notes, note],
		flags: [...new Set([...l.flags, 'friends_in_low_places'])],
		step: 'blood_money',
		updated,
	})
}
/** Fill in anything missing, and flag whoever trauma has killed or driven insane (a replacement comes first). */
export function cobSettle(l: Partial<CobLog> & { investigators: string[] }): CobLog {
	const d = newCobLog(l.investigators, l.investigators.map(() => []), l.difficulty ?? 'standard', l.updated ?? 0)
	const fit = <T,>(a: T[] | undefined, b: T[]) => b.map((x, k) => a?.[k] ?? x)
	return settleLost({ ...d, ...l, decks: fit(l.decks, d.decks), xp: fit(l.xp, d.xp), spendable: fit(l.spendable, d.spendable), trauma: fit(l.trauma, d.trauma), story: fit(l.story, d.story) } as CobLog)
}
export const loadCobLog = (): CobLog | null => {
	const l = read<(Partial<CobLog> & { investigators: string[] }) | null>('ark.cob', null)
	return l?.investigators ? cobSettle(l) : null
}
export const saveCobLog = (l: CobLog) => {
	// a new campaign writes over the log: what the last one earned stays earned
	const old = read<{ flags?: string[] } | null>('ark.cob', null)
	if ([l, old].some(chosenEarned)) write('ark.rewards', [...new Set([...read<string[]>('ark.rewards', []), CHOSEN])])
	return write('ark.cob', cobSettle(l))
}
const chosenEarned = (l: { flags?: string[] } | null) => !!l?.flags?.includes('earned_chosen_of_zburamoarte')
/** Campaign reward cards that decks may take: Aziza Steer (Traces to Nowhere) and Chosen of Zburamoarte (Children of Blood, for
 * the other campaigns only). A campaign won before `ark.rewards` existed counts too: its log says so. */
export const loadRewards = (campaign?: string): string[] => [
	...loadTtn().rewards,
	...(campaign !== 'cob' && (read<string[]>('ark.rewards', []).includes(CHOSEN) || chosenEarned(read<{ flags?: string[] } | null>('ark.cob', null))) ? [CHOSEN] : []),
]

/** Playing with a friend on another device: is the invitation open, its code, and the investigators the friend plays. */
export interface Net {
	on: boolean
	code: string
	codes: string[]
}
export const loadNet = (): Net => read<Net>('ark.net', { on: false, code: '', codes: [] })
export const saveNet = (n: Net) => write('ark.net', n)
/** The friend's side: their own investigators and decks to bring (not the party of their own games), and who they are. */
export const loadGuestParty = (): Party => read<Party>('ark.guest', { members: [], lead: 0, difficulty: 'standard', campaign: 'tic' })
export const saveGuestParty = (p: Party) => write('ark.guest', p)
export const guestId = () => {
	const old = read<string>('ark.who', '')
	if (old) return old
	const id = uid() + uid()
	write('ark.who', id)
	return id
}
