import { next } from './rng'
import { PHASES, type Phase } from './types'

export const TABLE_ZONES = ['Set aside', 'In play', 'Discard', 'Victory'] as const
export type TableZone = typeof TABLE_ZONES[number]
export type InvestigatorCounters = { damage: number; horror: number; resources: number; clues: number }

export interface ManualTableState {
	seed: number
	bag: string[]
	lastToken?: string
	round: number
	phase?: Phase
	clues: number
	doom: number
	cards: { id: number; name: string; zone: TableZone; code?: string }[]
	investigators?: Record<number, InvestigatorCounters>
	nextCard: number
	notes: string
}

export function advanceManualPhase(table: ManualTableState): ManualTableState {
	const index = PHASES.indexOf(table.phase ?? 'investigation')
	const phase = PHASES[(index + 1) % PHASES.length]
	return { ...table, phase, round: table.round + Number(phase === 'mythos') }
}

export function startManualTable(seed: number, base: string[], removed: string[], added: string[]): ManualTableState {
	const bag = [...base]
	for (const token of removed) {
		const index = bag.indexOf(token)
		if (index >= 0) bag.splice(index, 1)
	}
	return { seed, bag: [...bag, ...added], round: 1, clues: 0, doom: 0, cards: [], nextCard: 1, notes: '' }
}

export function drawManualToken(table: ManualTableState): ManualTableState {
	if (!table.bag.length) return table
	const [roll, seed] = next(table.seed)
	return { ...table, seed, lastToken: table.bag[Math.floor(roll * table.bag.length)] }
}

export function addManualCard(table: ManualTableState, label: string, zone: TableZone = 'Set aside', code?: string): ManualTableState {
	const name = label.trim()
	if (!name) return table
	const card = { id: table.nextCard, name, zone, ...(code ? { code } : {}) }
	return { ...table, nextCard: table.nextCard + 1, cards: [...table.cards, card] }
}
