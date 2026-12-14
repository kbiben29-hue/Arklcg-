// The Innsmouth Conspiracy — Interlude III: Beneath the Waves (campaign guide step `beneath_the_waves`).
// No table: story windows read by the keys Devil Reef left on the act or in an investigator's hands
// (`#<purple|white|black>_key_kept` in the campaign log). Each key: its story, +2 Unspent Experience for every
// investigator, its chaos token for the rest of the campaign, and its relic brought to the lighthouse. No keys: the
// no-keys story. Then the outro, Thomas Dawson goes back to the collection (Elina Harper may come back), and every
// investigator may spend their Unspent Experience. Step → horror_in_high_gear. Pure data in, data out.

export type ReefKey = 'purple' | 'white' | 'black'
export const REEF_KEYS: ReefKey[] = ['purple', 'white', 'black']

/** Per key: the chaos token it adds, the relic and the campaign log key that records it at the lighthouse. */
export const KEY_REWARD: Record<ReefKey, { token: string; relic: string; flag: string }> = {
	purple: { token: 'cultist', relic: 'the idol', flag: 'idol_brought_to_the_lighthouse' },
	white: { token: 'tablet', relic: 'the mantle', flag: 'mantle_brought_to_the_lighthouse' },
	black: { token: 'elder_thing', relic: 'the headdress', flag: 'headdress_brought_to_the_lighthouse' },
}
export const KEY_XP = 2

/** What the interlude reads from (and writes to) the Innsmouth campaign log. */
export interface BeneathLog {
	investigators: string[]
	xp: number[]
	flags: string[]
	notes: string[]
	added?: string[]
	story?: string[][]
	spendable?: number[]
	step: string
}

/** The keys kept at the end of Devil Reef, in the guide's order. */
export const keysKept = (flags: string[]): ReefKey[] => REEF_KEYS.filter((k) => flags.includes(`${k}_key_kept`))

export type BeneathPage = { id: string; key?: ReefKey }
/** The story windows, in order: intro, each kept key (or no keys), the outro. */
export function beneathPages(flags: string[]): BeneathPage[] {
	const keys = keysKept(flags)
	return [
		{ id: 'intro' },
		...(keys.length ? keys.map((k) => ({ id: `${k}_key_story`, key: k })) : [{ id: 'no_keys_story' }]),
		{ id: 'outro' },
	]
}

/** Who earned Elina Harper (07083 among their story assets). */
export const elinaHolders = (l: BeneathLog) => l.investigators.map((_, k) => k).filter((k) => (l.story?.[k] ?? []).includes('07083'))

/**
 * Record the interlude: +2 XP and a token per kept key, the relic flags, Elina Harper back (or left out by `dropElina`),
 * then all Unspent Experience becomes spendable (xp → 0) and the next step is Scenario V. Applying it twice changes
 * nothing (the `beneath_the_waves` flag).
 */
export function beneathApply<L extends BeneathLog>(l: L, names: string[], dropElina: number[] = []): L {
	if (l.flags.includes('beneath_the_waves')) return l
	const keys = keysKept(l.flags)
	const bonus = keys.length * KEY_XP
	const earned = l.investigators.map((_, k) => (l.xp[k] ?? 0) + bonus)
	const story = l.investigators.map((_, k) => (l.story?.[k] ?? []).filter((c) => !(c === '07083' && dropElina.includes(k))))
	const notes = [
		...keys.map((k) => `The ${k} key's relic (${KEY_REWARD[k].relic}) was brought to the lighthouse.`),
		...(keys.length ? [] : ['No keys were kept: nothing was remembered of the reef.']),
		...dropElina.filter((k) => elinaHolders(l).includes(k)).map((k) => `${names[k] ?? l.investigators[k]} left Elina Harper out of their deck.`),
	]
	return {
		...l,
		xp: l.investigators.map(() => 0),
		spendable: l.investigators.map((_, k) => (l.spendable?.[k] ?? 0) + earned[k]),
		added: [...(l.added ?? []), ...keys.map((k) => KEY_REWARD[k].token)],
		story,
		notes: [...l.notes, ...notes],
		flags: [...new Set([...l.flags, ...keys.map((k) => KEY_REWARD[k].flag), 'beneath_the_waves'])],
		step: 'horror_in_high_gear',
	}
}
