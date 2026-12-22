// The Drowned City — Interlude I: An Offer You Can't Refuse (campaign guide step `an_offer_you_cant_refuse`). No
// table: Tillinghast's offer told in parchment pages, each investigator choosing a different Task, then accept or
// refuse (refusing loses the campaign). Pure data in, data out: the pages are rebuilt from the choices made so far.
import { PCARDS } from '../data/data'
import type { TdcTask } from '../store'

/** Each Task: its card (front: the weakness side; `b`: completed) and who the guide recommends it for. */
export const TASKS: { key: TdcTask; code: string; cls: string[]; traits: string[] }[] = [
	{ key: 'no_place_like_home', code: '11753a', cls: ['survivor'], traits: ['Drifter', 'Hunter', 'Wayfarer'] },
	{ key: 'walk_in_faith', code: '11754a', cls: ['guardian', 'mystic'], traits: ['Believer', 'Blessed', 'Chosen', 'Hunter', 'Sorcerer'] },
	{ key: 'toe_the_line', code: '11755a', cls: ['guardian'], traits: ['Agency', 'Detective', 'Hunter', 'Police', 'Veteran'] },
	{ key: 'good_money', code: '11756a', cls: ['rogue'], traits: ['Civic', 'Criminal', 'Entrepreneur', 'Socialite'] },
	{ key: 'prove_your_worth', code: '11757a', cls: [], traits: ['Agency', 'Performer', 'Silver Twilight', 'Socialite'] },
	{ key: 'do_no_harm', code: '11758a', cls: [], traits: ['Assistant', 'Civic', 'Medic', 'Veteran', 'Warden'] },
	{ key: 'dreams_of_destruction', code: '11759a', cls: ['mystic'], traits: ['Artist', 'Clairvoyant', 'Cultist', 'Cursed', 'Dreamer', 'Performer', 'Sorcerer'] },
	{ key: 'plumb_the_depths', code: '11760a', cls: ['seeker'], traits: ['Agency', 'Clairvoyant', 'Detective', 'Miskatonic', 'Scholar', 'Reporter'] },
]
export const taskCard = (key: TdcTask) => TASKS.find((t) => t.key === key)!.code
export const completedSide = (code: string) => code.replace(/a$/, 'b')

const traitsOf = (code: string) => (PCARDS[code]?.traits ?? '').split('.').map((t) => t.trim())

export function recommended(investigator: string, key: TdcTask): boolean {
	const t = TASKS.find((x) => x.key === key)!
	return t.cls.includes(PCARDS[investigator]?.cls ?? '') || traitsOf(investigator).some((x) => t.traits.includes(x))
}
/** The guide's aside: an Agency, Detective or Criminal investigator sees through the story of the statue. */
export const seesThrough = (investigators: string[]) => investigators.some((c) => traitsOf(c).some((t) => ['Agency', 'Detective', 'Criminal'].includes(t)))

export type OfferChoice = 'accept' | 'refuse'
export type OfferPage =
	| { kind: 'story'; id: string; title: string }
	| { kind: 'task'; who: number }
	| { kind: 'taken'; who: number; task: TdcTask }
	| { kind: 'choose' }
	| { kind: 'outcome'; choice: OfferChoice }

/** The pages so far. It stops at the first choice not made yet. */
export function offerPages(investigators: string[], tasks: (TdcTask | null)[], choice: OfferChoice | null): OfferPage[] {
	const pages: OfferPage[] = [{ kind: 'story', id: 'intro', title: 'The statue' }]
	if (seesThrough(investigators)) pages.push({ kind: 'story', id: 'detective_story', title: 'A thin story' })
	pages.push({ kind: 'story', id: 'intro_cont', title: 'The offer' })
	for (let k = 0; k < investigators.length; k++) {
		pages.push({ kind: 'task', who: k })
		const task = tasks[k]
		if (!task) return pages
		pages.push({ kind: 'taken', who: k, task })
	}
	pages.push({ kind: 'story', id: 'intro_2', title: 'The catch' }, { kind: 'choose' })
	if (choice) pages.push({ kind: 'outcome', choice })
	return pages
}

/** Investigator k takes a Task. One already held by someone before them can't be taken; anyone after them who held it
 * has to choose again. */
export function takeTask(tasks: (TdcTask | null)[], k: number, task: TdcTask): (TdcTask | null)[] {
	if (tasks.slice(0, k).includes(task)) return tasks
	return tasks.map((t, m) => (m === k ? task : m > k && t === task ? null : t))
}
