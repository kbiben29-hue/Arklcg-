// Who may do what when two people play on two devices. Pure, so it can be tested: no DOM, no network.
import type { Intent } from '../engine/engine'
import type { Game } from '../engine/types'

/** The investigators the friend plays, by code (they outlive one game: the same friend goes on in the next scenario). */
export const friendSeats = (g: Game, codes: string[]) => g.invs.filter((i) => codes.includes(i.code)).map((i) => i.idx)

/** Whose card is this (in a hand, beneath an investigator, or committed to the test)? */
function cardOwner(g: Game, uid: number): number | null {
	const c = g.test?.committed.find((x) => x.uid === uid)
	if (c) return c.owner ?? g.test!.inv
	return g.invs.find((i) => i.hand.some((x) => x.uid === uid) || i.beneath?.some((x) => x.uid === uid))?.idx ?? null
}

/** Which investigator a move belongs to. null: it belongs to everyone (reading on, who goes next, the by-hand tools). */
export function moveOwner(g: Game, it: Intent): number | null {
	const p = g.prompt
	if (it.t === 'tool' || it.t === 'toolCard' || it.t === 'toolEnemy') return null
	if (it.t === 'commit') return cardOwner(g, it.uid)
	if (it.t === 'hero') return it.inv
	return p && 'inv' in p ? p.inv : null
}

export const mayAct = (g: Game, it: Intent, mine: (inv: number) => boolean) => {
	const o = moveOwner(g, it)
	return o == null || mine(o)
}

/** The game as it goes over the wire: without the copy kept for taking an action back (only that there is one). */
export const packGame = (g: Game): string => JSON.stringify(g.undoAction ? { ...g, undoAction: {} } : g)

/** What the table is waiting for, in a few words. */
export function waitingFor(g: Game): string {
	const p = g.prompt
	if (!p || !('inv' in p)) return ''
	const n = g.invs[p.inv]?.name ?? ''
	switch (p.kind) {
		case 'turn':
			return `${n} is taking a turn`
		case 'mulligan':
			return `${n}: opening hand`
		case 'commit':
			return `${n}: skill test`
		case 'result':
			return `${n}: test result`
		case 'assign':
			return `${n}: damage and horror`
		case 'manual':
			return `${n}: a card by hand`
		default:
			return `${n} is choosing`
	}
}
