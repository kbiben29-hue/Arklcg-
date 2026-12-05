// Decks and the game in progress, kept in this browser (localStorage).
import type { Deck } from './data/decks'
import type { Difficulty, Game } from './engine/types'

export interface Party {
	members: { code: string; deck: string | null }[]
	lead: number
	difficulty: Difficulty
}
export interface Saved {
	party: Party
	game: Game
	history: Game[]
	updated: number
	/** the game is a scenario of the campaign in progress */
	campaign?: boolean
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

export const loadSaved = (): Saved | null => {
	const s = read<Saved | null>('ark.game', null)
	// games saved before the whole campaign was added can't be continued
	return s && s.game?.v === 2 ? s : null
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

export const uid = () => Math.random().toString(36).slice(2, 10)

// ---------------------------------------------------------------- the campaign
import type { Campaign } from './campaign/guide'
export const loadCampaign = (): Campaign | null => read<Campaign | null>('ark.campaign', null)
export const saveCampaign = (c: Campaign | null) => write('ark.campaign', c)
