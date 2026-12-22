// The Innsmouth Conspiracy — Interlude IV: Hidden Truths (campaign guide step `hidden_truths`).
// No table: story windows read by the campaign log. The Terror of Devil Reef dead and the lifecycle of a "Deep One"
// remembered: the guardian of Y'ha-nthlei is dispatched. The gatekeeper defeated (The Lair of Dagon) and a relic of Devil
// Reef in someone's deck: the gateway recognizes you as its rightful keeper. Each is a key you begin Into the Maelstrom
// with. Then Thomas Dawson goes back to the collection, whoever earned Elina Harper may take her back, and every
// investigator may spend their Unspent Experience. Step → into_the_maelstrom. Pure data in, data out.
import type { BeneathLog } from './beneath'

export interface TruthsLog extends BeneathLog {
	memories: string[]
	decks: string[][]
}
const HARPER = '07083'
const DAWSON = '07082'
const RELICS = ['07179', '07180', '07181']

export type TruthsPage = { id: 'intro' | 'story_1' | 'story_2' | 'end'; key?: 'green' | 'yellow'; flag?: string; note?: string }
const GUARDIAN: TruthsPage = { id: 'story_1', key: 'green', flag: 'guardian_of_yhanthlei_is_dispatched', note: 'The guardian of Y’ha-nthlei is dispatched.' }
const KEEPER: TruthsPage = { id: 'story_2', key: 'yellow', flag: 'gateway_to_yhanthlei_recognizes_you_as_its_rightful_keeper', note: 'The gateway to Y’ha-nthlei recognizes you as its rightful keeper.' }

/** Does any investigator's deck hold one of the relics of Devil Reef? */
const relicHeld = (l: TruthsLog) => l.investigators.some((_, k) => [...(l.story?.[k] ?? []), ...(l.decks[k] ?? [])].some((c) => RELICS.includes(c)))

export function truthsPages(l: TruthsLog): TruthsPage[] {
	return [
		{ id: 'intro' },
		...(l.flags.includes('terror_of_devil_reef_is_dead') && l.memories.includes('the lifecycle of a "Deep One"') ? [GUARDIAN] : []),
		...(l.flags.includes('gatekeeper_has_been_defeated') && relicHeld(l) ? [KEEPER] : []),
		{ id: 'end' },
	]
}

/** Who earned Elina Harper at any point: she is in their deck now, or they left her out at Beneath the Waves. */
export const elinaEarned = (l: BeneathLog, names: string[]) =>
	l.investigators.map((_, k) => k).filter((k) => (l.story?.[k] ?? []).includes(HARPER) || l.notes.some((n) => n === `${names[k]} left Elina Harper out of their deck.`))

/** Record the interlude; `dropElina` are those who leave her out. Applying it twice changes nothing. */
export function truthsApply<L extends TruthsLog>(l: L, names: string[], dropElina: number[] = []): L {
	if (l.flags.includes('hidden_truths')) return l
	const found = truthsPages(l).filter((p) => p.flag)
	const elina = elinaEarned(l, names).filter((k) => !dropElina.includes(k))
	return {
		...l,
		xp: l.investigators.map(() => 0),
		spendable: l.investigators.map((_, k) => (l.spendable?.[k] ?? 0) + (l.xp[k] ?? 0)),
		decks: l.decks.map((d) => d.filter((c) => c !== DAWSON)),
		story: l.investigators.map((_, k) => [...(l.story?.[k] ?? []).filter((c) => c !== HARPER && c !== DAWSON), ...(elina.includes(k) ? [HARPER] : [])]),
		notes: [...l.notes, ...found.map((p) => p.note!)],
		flags: [...new Set([...l.flags, ...found.map((p) => p.flag!), 'hidden_truths'])],
		step: 'into_the_maelstrom',
	}
}
