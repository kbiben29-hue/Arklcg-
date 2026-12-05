// Decks and the game in progress, kept in this browser (localStorage).
import type { Deck } from './data/decks'
import type { CampaignId } from './data/data'
import type { Difficulty, Game } from './engine/types'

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

export const loadSaved = (): Saved | null => read<Saved | null>('ark.game', null)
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
}
export const loadValeLog = (): ValeLog | null => read<ValeLog | null>('ark.fhv', null)
export const saveValeLog = (l: ValeLog) => write('ark.fhv', l)

export const uid = () => Math.random().toString(36).slice(2, 10)
