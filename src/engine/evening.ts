// The Feast of Hemlock Vale — Prelude: The First Evening (campaign guide step `the_first_evening`).
// No table: dinner in the Commons, told in story windows. Each investigator decides whether to keep eating, then
// chooses where to sit (a codex entry each; a lone investigator chooses two, and may not sit alone first). The
// choices raise Relationship Levels, write Notes and award bonus experience (which cannot be spent until the end of
// the next scenario). Last, the investigators choose what to do tonight. Pure data in, data out: no randomness.

export type SeatId = 'theta' | 'delta' | 'sigma' | 'omega' | 'gamma' | 'pi'

/** What The First Evening reads from (and writes to) the campaign log. */
export interface EveLog {
	investigators: string[]
	names: string[]
	rel: Record<string, number>
	/** campaign log keys so far (simeon_disappeared, the_peters_family_was_reunited, leah_searched_the_pearl_ruins…) */
	flags: string[]
	/** areas surveyed (north_point_mine…) */
	areas: string[]
	/** chaos tokens added to the bag for the rest of the campaign */
	added: string[]
}

export interface EveOption {
	id: string
	label: string
	/** a card picture to show for this choice */
	code?: string
	sub?: string
	disabled?: boolean
}
export interface EvePage {
	kind: 'story' | 'choose'
	title: string
	/** campaign guide story id (GUIDE.the_first_evening.story) */
	story?: string
	text?: string
	/** a card picture beside the text */
	code?: string
	/** whose decision it is (investigator index) */
	who?: number
	options?: EveOption[]
}

/** The result, written into the campaign log when the evening is over. */
export interface EveResult {
	rel: Record<string, number>
	flags: string[]
	notes: string[]
	/** bonus experience earned by each investigator (unspendable until the end of the next scenario) */
	bonus: number
	/** story assets added to decks */
	adds: { inv: number; code: string }[]
	added: string[]
	/** the next scenario: the_twisted_hollow, or a survey by night */
	next?: string
	/** a night survey: which area */
	survey?: string
}

type Q =
	| { k: 'story'; id?: string; title: string; text?: string; code?: string }
	| { k: 'eat'; inv: number }
	| { k: 'seat'; inv: number; first: boolean }
	| { k: 'ask'; seat: 'theta' | 'delta' | 'sigma'; inv: number }
	| { k: 'rel'; key: string }
	| { k: 'xp' }
	| { k: 'note'; flag: string; text: string }
	| { k: 'add'; inv: number; code: string }
	| { k: 'helen' }
	| { k: 'next' }
	| { k: 'area' }

export interface Eve {
	log: EveLog
	out: EveResult
	seats: SeatId[]
	queue: Q[]
	page: EvePage | null
	/** the queue item that made the page */
	at: Q | null
	done: boolean
}

export const EVE_CARDS = {
	rachel: '10693',
	leah: '10694',
	simeon: '10695',
	william: '10696',
	river: '10697',
	gideon: '10698',
	judith: '10699',
	theo: '10700',
	helen: '10703',
	worryRock: '10713',
	commons: '10712a',
}
const NAME: Record<string, string> = {
	rachel: 'Mother Rachel',
	leah: 'Leah Atwood',
	simeon: 'Simeon Atwood',
	william: 'William Hemlock',
	river: 'River Hawthorne',
	gideon: 'Gideon Mizrah',
	judith: 'Judith Park',
	theo: 'Theo Peters',
}
export const residentName = (key: string) => NAME[key] ?? key

/** Where to sit (choose_conversation), with the resident shown on each choice. */
export const SEATS: Record<SeatId, { codex: string; text: string; where: string; code: string }> = {
	theta: { codex: 'Θ', text: 'Dr. Marquez, Mother Rachel, and William sit at the head of the room at a large open table.', where: 'Sit with them', code: EVE_CARDS.rachel },
	delta: { codex: 'Δ', text: 'Judith’s face is pinched in frustration as she talks to River.', where: 'Join them at the outer edge of the Commons', code: EVE_CARDS.judith },
	sigma: { codex: 'Σ', text: 'Leah is watching the room as Gideon talks to her.', where: 'Join them in the center of the Commons', code: EVE_CARDS.leah },
	omega: { codex: 'Ω', text: 'Theo leans against the doorpost looking outside.', where: 'Join him at the entrance to the Commons', code: EVE_CARDS.theo },
	gamma: { codex: 'Γ', text: 'Some children in animal masks eat honeyed cake in the corner.', where: 'Sit with the Vale’s youth', code: EVE_CARDS.simeon },
	pi: { codex: 'Π', text: 'To sit alone.', where: 'Step outside for some fresh air', code: EVE_CARDS.commons },
}
const SEAT_ORDER: SeatId[] = ['theta', 'delta', 'sigma', 'omega', 'gamma', 'pi']

/** The night surveys (areas not yet surveyed may be chosen instead of searching for Bertie). */
export const NIGHT_SURVEYS: [string, string, string][] = [
	['written_in_rock', 'north_point_mine', 'North Point Mine'],
	['hemlock_house', 'hemlock_house', 'Hemlock House'],
	['the_silent_heath', 'the_silent_heath', 'The Silent Heath'],
	['the_lost_sister', 'the_lost_sister', 'Akwan'],
	['the_thing_in_the_depths', 'the_thing_in_the_depths', 'Eastwick Bog'],
]

/** Simeon Atwood's name is crossed out (Written in Rock: Simeon disappeared). */
export const simeonCrossedOut = (l: EveLog) => l.flags.includes('simeon_disappeared') || l.flags.includes('simeon_crossed_out')

export function eveStart(log: EveLog): Eve {
	const n = log.investigators.length
	const queue: Q[] = [{ k: 'story', id: 'intro', title: 'The First Evening' }]
	for (let k = 0; k < n; k++) queue.push({ k: 'eat', inv: k })
	queue.push({ k: 'story', id: 'conversation_explanation', title: 'The Community Meal' })
	for (let k = 0; k < n; k++) queue.push({ k: 'seat', inv: k, first: true })
	// a lone investigator chooses two codex entries
	if (n === 1) queue.push({ k: 'seat', inv: 0, first: false })
	queue.push({ k: 'story', title: 'Resolution 1' }, { k: 'next' })
	const e: Eve = {
		log,
		out: { rel: {}, flags: [], notes: [], bonus: 0, adds: [], added: [] },
		seats: [],
		queue,
		page: null,
		at: null,
		done: false,
	}
	return advance(e)
}

/** Answer the page that is showing ('continue' for a story page). Returns the next state (the input is not changed). */
export function eveAnswer(e0: Eve, id: string): Eve {
	if (e0.done || !e0.page) return e0
	const e: Eve = structuredClone(e0)
	const at = e.at!
	const p = e.page!
	if (p.kind === 'choose' && !p.options!.some((o) => o.id === id && !o.disabled)) return e0
	if (p.kind === 'story' && id !== 'continue') return e0
	e.page = null
	e.at = null
	const now = (...q: Q[]) => e.queue.unshift(...q)
	switch (at.k) {
		case 'eat':
			if (id === 'eat') {
				const name = e.log.names[at.inv]
				e.out.flags.push(`ate:${e.log.investigators[at.inv]}`)
				e.out.notes.push(`${name} finished their meal.`)
			}
			break
		case 'seat':
			e.seats.push(id as SeatId)
			now(...seatSteps(e, id as SeatId, at.inv))
			break
		case 'ask':
			now(...answerSteps(e, at.seat, id))
			break
		case 'helen':
			e.out.adds.push({ inv: Number(id), code: EVE_CARDS.helen })
			e.out.notes.push(`${e.log.names[Number(id)]} adds Helen Peters to their deck (it does not count toward deck size).`)
			break
		case 'next':
			if (id === 'search') {
				e.out.next = 'the_twisted_hollow'
				e.out.notes.push('The investigators search for Bertie Musgrave with Dr. Marquez.')
			} else {
				e.out.added.push('tablet', 'elder_thing')
				e.out.notes.push('The investigators gather more information on Hemlock Isle’s ecosystem at night. 1 tablet and 1 elder thing token are added to the chaos bag for the rest of the campaign.')
				now({ k: 'area' })
			}
			break
		case 'area': {
			const s = NIGHT_SURVEYS.find(([id2]) => id2 === id)!
			e.out.next = id
			e.out.survey = s[1]
			e.out.notes.push(`Next: a night survey of ${s[2]}.`)
			break
		}
	}
	return advance(e)
}

function seatSteps(e: Eve, seat: SeatId, inv: number): Q[] {
	const s = SEATS[seat]
	const head = `Codex ${s.codex}`
	switch (seat) {
		case 'theta':
			return [{ k: 'story', id: 'codex_theta_story', title: `${head}: The Hemlock Legacy`, code: EVE_CARDS.william }, { k: 'ask', seat, inv }]
		case 'delta':
			return [{ k: 'story', id: 'codex_delta_story', title: `${head}: Best “Friends”`, code: EVE_CARDS.river }, { k: 'ask', seat, inv }]
		case 'sigma':
			return [{ k: 'story', id: 'codex_sigma_story', title: `${head}: Old Blood`, code: EVE_CARDS.gideon }, { k: 'ask', seat, inv }]
		case 'omega':
			return e.log.flags.includes('the_peters_family_was_reunited')
				? [
						{ k: 'story', id: 'omega_reunited_story', title: `${head}: Family Matters`, code: EVE_CARDS.theo },
						{ k: 'rel', key: 'theo' },
						{ k: 'xp' },
						{ k: 'note', flag: 'helen_peters_joined_the_survey', text: 'Helen Peters joined the survey.' },
						{ k: 'helen' },
					]
				: [{ k: 'story', id: 'omega_lost_story', title: `${head}: Family Matters`, code: EVE_CARDS.theo }, { k: 'rel', key: 'theo' }, { k: 'xp' }]
		case 'gamma':
			return simeonCrossedOut(e.log)
				? [{ k: 'story', id: 'simeon_dead_story', title: `${head}: The Rabbit`, code: EVE_CARDS.commons }, { k: 'xp' }]
				: [
						{ k: 'story', id: 'simeon_alive_story', title: `${head}: The Rabbit`, code: EVE_CARDS.simeon },
						{ k: 'rel', key: 'simeon' },
						{ k: 'xp' },
						{ k: 'note', flag: 'simeon_hatched_a_plan', text: 'In Simeon Atwood’s Notes: Simeon hatched a plan.' },
					]
		case 'pi':
			return [
				{ k: 'story', id: 'codex_pi_story', title: `${head}: Friendly Strangers`, code: EVE_CARDS.worryRock },
				{ k: 'add', inv, code: EVE_CARDS.worryRock },
			]
	}
}

function answerSteps(e: Eve, seat: 'theta' | 'delta' | 'sigma', id: string): Q[] {
	const t = (story: string, title: string, code: string): Q => ({ k: 'story', id: story, title, code })
	switch (`${seat}:${id}`) {
		case 'theta:atwood':
			return [t('hemlock_legacy_2', 'Codex Θ: The Hemlock Legacy', EVE_CARDS.rachel), { k: 'rel', key: 'rachel' }, { k: 'xp' }]
		case 'theta:stars':
			return [t('hemlock_legacy_3', 'Codex Θ: The Hemlock Legacy', EVE_CARDS.rachel), { k: 'rel', key: 'rachel' }, { k: 'xp' }]
		case 'theta:hemlock':
			return [
				t('hemlock_legacy_4', 'Codex Θ: The Hemlock Legacy', EVE_CARDS.william),
				{ k: 'rel', key: 'william' },
				{ k: 'xp' },
				{ k: 'note', flag: 'william_shared_his_legacy', text: 'In William Hemlock’s Notes: William shared his legacy.' },
			]
		case 'delta:good':
			return [
				t('best_friends_2', 'Codex Δ: Best “Friends”', EVE_CARDS.river),
				{ k: 'rel', key: 'river' },
				{ k: 'xp' },
				{ k: 'note', flag: 'river_shared_their_ambitions', text: 'In River Hawthorne’s Notes: River shared their ambitions.' },
			]
		case 'delta:bad':
			return [t('best_friends_3', 'Codex Δ: Best “Friends”', EVE_CARDS.judith), { k: 'rel', key: 'judith' }, { k: 'xp' }]
		case 'sigma:gideon':
			return [
				t('old_blood_2', 'Codex Σ: Old Blood', EVE_CARDS.gideon),
				{ k: 'rel', key: 'gideon' },
				{ k: 'xp' },
				{ k: 'note', flag: 'gideon_told_the_story_of_captain_hemlock', text: 'In Gideon Mizrah’s Notes: Gideon told the story of Captain Hemlock.' },
			]
		case 'sigma:leah': {
			const out: Q[] = [t('old_blood_3', 'Codex Σ: Old Blood', EVE_CARDS.leah), { k: 'rel', key: 'leah' }, { k: 'xp' }]
			if (e.log.flags.includes('leah_searched_the_pearl_ruins'))
				out.push(t('old_blood_4', 'Codex Σ: Old Blood', EVE_CARDS.leah), { k: 'note', flag: 'leah_shared_her_frustrations', text: 'In Leah Atwood’s Notes: Leah shared her frustrations.' })
			return out
		}
	}
	return []
}

const QUESTIONS: Record<'theta' | 'delta' | 'sigma', { title: string; options: EveOption[] }> = {
	theta: {
		title: 'You must decide what to say:',
		options: [
			{ id: 'atwood', label: '“Who are the Atwoods?”', code: EVE_CARDS.rachel, sub: 'Mother Rachel' },
			{ id: 'stars', label: '“Who are the Children of the Stars?”', code: EVE_CARDS.rachel, sub: 'Mother Rachel' },
			{ id: 'hemlock', label: '“Who are the Hemlocks?”', code: EVE_CARDS.william, sub: 'William Hemlock' },
		],
	},
	delta: {
		title: 'You must decide:',
		options: [
			{ id: 'good', label: '“River, jazz is delightful.”', code: EVE_CARDS.river, sub: 'River Hawthorne' },
			{ id: 'bad', label: '“Jazz is hell, Judith.”', code: EVE_CARDS.judith, sub: 'Judith Park' },
		],
	},
	sigma: {
		title: 'You must decide:',
		options: [
			{ id: 'gideon', label: '“I heard you were a sailor, Gideon.”', code: EVE_CARDS.gideon, sub: 'Gideon Mizrah' },
			{ id: 'leah', label: '“Leah, tell me about your work.”', code: EVE_CARDS.leah, sub: 'Leah Atwood' },
		],
	},
}

/** Apply effects until the next page to show. */
function advance(e: Eve): Eve {
	while (!e.page && !e.done) {
		const q = e.queue.shift()
		if (!q) {
			e.done = true
			break
		}
		switch (q.k) {
			case 'rel':
				e.out.rel[q.key] = (e.out.rel[q.key] ?? 0) + 1
				e.out.notes.push(`${residentName(q.key)}’s Relationship Level increases.`)
				break
			case 'xp':
				e.out.bonus++
				e.out.notes.push('Each investigator earns 1 bonus experience.')
				break
			case 'note':
				if (!e.out.flags.includes(q.flag)) e.out.flags.push(q.flag)
				e.out.notes.push(q.text)
				break
			case 'add':
				e.out.adds.push({ inv: q.inv, code: q.code })
				e.out.notes.push(`${e.log.names[q.inv]} adds the Worry Rock to their deck (it does not count toward deck size).`)
				break
			case 'story':
				e.page = { kind: 'story', title: q.title, story: q.id, text: q.text, code: q.code }
				break
			case 'eat':
				e.page = {
					kind: 'choose', title: `${e.log.names[q.inv]}: the cakes are honeyed, the fruit a robust red…`, who: q.inv, code: e.log.investigators[q.inv],
					text: 'One at a time, each investigator must decide individually:',
					options: [
						{ id: 'eat', label: 'Keep eating.' },
						{ id: 'stop', label: 'Don’t eat any more.' },
					],
				}
				break
			case 'seat': {
				const n = e.log.investigators.length
				e.page = {
					kind: 'choose', title: `${e.log.names[q.inv]}: choose where to sit`, who: q.inv,
					text: n === 1 ? (q.first ? 'You may resolve two codex entries. (You cannot sit alone first.)' : 'Choose your second codex entry.') : 'Each investigator chooses a different codex entry.',
					options: SEAT_ORDER.map((id) => ({
						id,
						label: `${SEATS[id].where} (codex ${SEATS[id].codex})`,
						sub: SEATS[id].text,
						code: SEATS[id].code,
						disabled: e.seats.includes(id) || (id === 'pi' && n === 1 && q.first),
					})),
				}
				break
			}
			case 'ask':
				e.page = { kind: 'choose', title: QUESTIONS[q.seat].title, who: q.inv, options: QUESTIONS[q.seat].options }
				break
			case 'helen':
				e.page = {
					kind: 'choose', title: 'Any one investigator may add Helen Peters to their deck', code: EVE_CARDS.helen,
					options: e.log.names.map((name, k) => ({ id: String(k), label: name, code: e.log.investigators[k] })),
				}
				break
			case 'next':
				e.page = {
					kind: 'choose', title: 'Dr. Marquez grips her cane. The investigators must decide:',
					options: [
						{ id: 'search', label: 'Search for Bertie Musgrave with Dr. Marquez.', code: '10605', sub: 'Night 1: The Twisted Hollow' },
						{
							id: 'survey', label: 'Gather more information on Hemlock Isle’s unique ecosystem at night.', code: '10605', sub: 'Adds 1 tablet and 1 elder thing token to the chaos bag for the rest of the campaign',
							disabled: !NIGHT_SURVEYS.some(([, area]) => !e.log.areas.includes(area)),
						},
					],
				}
				break
			case 'area':
				e.page = {
					kind: 'choose', title: 'Choose an area that has not yet been surveyed:',
					options: NIGHT_SURVEYS.filter(([, area]) => !e.log.areas.includes(area)).map(([id, , name]) => ({ id, label: name })),
				}
				break
		}
		if (e.page) e.at = q
	}
	return e
}

/** The campaign log after The First Evening: relationships, notes, tokens, locked bonus XP, decks, the next step. */
export function eveApply<
	L extends {
		rel: Record<string, number>
		added: string[]
		notes?: string[]
		flags?: string[]
		decks?: string[][]
		xpLocked?: number[]
		investigators: string[]
		step?: string
		nextSurvey?: string
	},
>(log: L, r: EveResult): L {
	const rel = { ...log.rel }
	for (const [k, n] of Object.entries(r.rel)) rel[k] = (rel[k] ?? 0) + n
	const decks = (log.decks ?? log.investigators.map(() => [])).map((d) => [...d])
	for (const a of r.adds) decks[a.inv]?.push(a.code)
	return {
		...log,
		rel,
		added: [...log.added, ...r.added],
		notes: [...(log.notes ?? []), ...r.notes],
		flags: [...new Set([...(log.flags ?? []), ...r.flags, 'first_evening'])],
		decks,
		xpLocked: log.investigators.map((_, k) => (log.xpLocked?.[k] ?? 0) + r.bonus),
		step: r.next,
		nextSurvey: r.survey ? r.next : log.nextSurvey,
	}
}
