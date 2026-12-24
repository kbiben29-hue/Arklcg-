// Children of Blood: the Epilogue (campaign guide step `cob_epilogue`) and the summary of the whole campaign, read from the
// campaign log. The step stays `cob_epilogue` (nothing is played after it); the flag `cob_epilogue` says it has been read.
// Pure data in, data out.

export interface CobEndLog {
	investigators: string[]
	flags: string[]
	step: string
}
export type CobEpiloguePage = 'intro_1' | 'intro_2' | 'intro_3' | 'intro_4'
/** Which parts of the Epilogue are read. The guide text in the data names the first three checks; the last one it leaves out. Our
 * reading: Julia Stern walks by in a city that recovers, if she was spared. */
export function cobEpiloguePages(l: Pick<CobEndLog, 'flags'>): CobEpiloguePage[] {
	const has = (f: string) => l.flags.includes(f)
	if (!has('stopped_the_children_of_blood')) return ['intro_1']
	if (!has('defeated_zburamoarte')) return ['intro_3']
	return has('spared_julia_stern') ? ['intro_2', 'intro_4'] : ['intro_2']
}
/** The Epilogue has been read. Twice changes nothing. */
export function cobEpilogueDone<L extends CobEndLog>(l: L): L {
	return l.step !== 'cob_epilogue' || l.flags.includes('cob_epilogue') ? l : { ...l, flags: [...l.flags, 'cob_epilogue'] }
}
export type CobOutcome = 'healed' | 'returned' | 'fled' | 'lost'
/** Won for good, won for now (Zburamoarte lives), got out alive, or lost. */
export function cobOutcome(l: Pick<CobEndLog, 'flags'>): CobOutcome {
	const has = (f: string) => l.flags.includes(f)
	if (has('stopped_the_children_of_blood')) return has('defeated_zburamoarte') ? 'healed' : 'returned'
	return has('won_the_campaign') ? 'fled' : 'lost'
}
/** The campaign as it went, a line for every part the log knows was played. */
export function cobChapters(l: Pick<CobEndLog, 'flags'>): { name: string; text: string; good: boolean | null }[] {
	const has = (f: string) => l.flags.includes(f)
	const out: ReturnType<typeof cobChapters> = []
	if (has('river_of_blood')) {
		const [spared, killed] = [has('spared_julia_stern'), has('killed_julia_stern')]
		out.push({ name: 'River of Blood', text: spared ? 'You spared Julia Stern.' : killed ? 'You killed Julia Stern.' : 'Julia Stern got away.', good: spared || killed })
	}
	if (has('new_horizons')) {
		const slain = has('defeated_zburamoarte')
		const when = has('searched_after_dark') ? 'After dark' : 'By day'
		out.push({ name: 'New Horizons', text: slain ? `${when}, under the plant, you defeated Zburamoarte.` : has('left_to_the_cults_mercy') ? 'You were left to the cult’s mercy.' : has('completed_their_search') ? `${when}, you completed your search, but Zburamoarte lived.` : 'You did not complete your search, and Zburamoarte lived.', good: slain })
	}
	if (has('blood_money')) {
		const end = cobOutcome(l)
		out.push({ name: 'Blood Money', text: end === 'lost' ? 'Nobody stopped what Howard Wilkes had begun.' : end === 'fled' ? 'You got out of the penthouse. The Children of Blood did too.' : 'You stopped Howard Wilkes, and the Children of Blood with him.', good: end === 'healed' || end === 'returned' })
	}
	return out
}
