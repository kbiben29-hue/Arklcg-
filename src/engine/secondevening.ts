// The Feast of Hemlock Vale — Prelude: The Second Evening (campaign guide step `the_second_evening`, after the Day 2
// survey). No table: the dance in the Commons on a rainy night, told in story windows like The First Evening. Simeon
// may be missing (Leah is searching for him); then each investigator picks a different dance partner (a codex entry
// each; a lone investigator picks two). Residents dance only at Relationship Level 3 or higher. Dr. Marquez then takes
// the investigators aside (Resolutions 1–6) and they choose what to do tonight. Pure data in, data out.
import { crossedOut, inLog } from './engine'
import { NIGHT_SURVEYS, residentName } from './evening'

/** What The Second Evening reads from the campaign log. */
export interface SecLog {
	investigators: string[]
	names: string[]
	rel: Record<string, number>
	/** campaign log keys so far (simeon_survived, the_peters_family_was_reunited, bertie_was_rescued…) */
	flags: string[]
	/** areas surveyed (north_point_mine, hemlock_house…) */
	areas: string[]
}

export interface SecOption {
	id: string
	label: string
	code?: string
	sub?: string
	/** the guide's line for this choice (shown when held / hovered) */
	text?: string
	disabled?: boolean
}
export interface SecPage {
	kind: 'story' | 'choose'
	title: string
	/** campaign guide story id (GUIDE.the_second_evening.story) */
	story?: string
	/** a resolution (GUIDE.the_second_evening.resolutions) */
	res?: string
	text?: string
	code?: string
	who?: number
	options?: SecOption[]
}

/** The result, written into the campaign log when the evening is over. */
export interface SecResult {
	flags: string[]
	notes: string[]
	/** bonus experience each investigator earned (locked until the end of the next scenario) */
	bonus: number
	adds: { inv: number; code: string }[]
	added: string[]
	/** the hidden dance_count: how many residents shared a dance */
	dances: number
	/** extra resources each investigator starts the next scenario with (codex Θ) */
	resources: number
	next?: string
	survey?: string
}

export type DanceId = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'omega' | 'theta'

type Q =
	| { k: 'story'; id?: string; res?: string; title: string; code?: string }
	| { k: 'dance'; inv: number; first: boolean }
	| { k: 'flag'; flag: string; text: string; dance?: boolean }
	| { k: 'cross'; key: string }
	| { k: 'xp' }
	| { k: 'res'; n: number }
	| { k: 'give'; code: string }
	| { k: 'branch'; on: 'pearl' | 'bertie' }
	| { k: 'next' }
	| { k: 'area' }

export interface Sec {
	log: SecLog
	out: SecResult
	/** codex entries chosen so far */
	chosen: DanceId[]
	queue: Q[]
	page: SecPage | null
	at: Q | null
	done: boolean
}

export const SEC_CARDS = {
	rachel: '10693',
	leah: '10694',
	simeon: '10695',
	william: '10696',
	river: '10697',
	gideon: '10698',
	judith: '10699',
	theo: '10700',
	bertie: '10701',
	marquez: '10702',
	helen: '10703',
	diary: '10715',
	commons: '10712b',
}

/** The dance partners (choose_dance), in the guide's order. Codex 1–8 are residents. */
export const DANCES: { id: DanceId; key?: string; text: string; code: string }[] = [
	{ id: '1', key: 'rachel', text: 'Mother Rachel watches the room.', code: SEC_CARDS.rachel },
	{ id: '2', key: 'leah', text: 'Next to the dinner spread, Leah looks utterly exhausted.', code: SEC_CARDS.leah },
	{ id: '3', key: 'simeon', text: 'Simeon makes bird noises to a gaggle of children.', code: SEC_CARDS.simeon },
	{ id: '4', key: 'william', text: 'William sits in a corner, penning the first lines of what is sure to be an overwrought poem about his family legacy.', code: SEC_CARDS.william },
	{ id: '5', key: 'river', text: 'River is tearing it up on the dance floor.', code: SEC_CARDS.river },
	{ id: '6', key: 'gideon', text: 'Gideon sits on a stool near the dancing.', code: SEC_CARDS.gideon },
	{ id: '7', key: 'judith', text: 'Standing by the entrance, Judith watches the door.', code: SEC_CARDS.judith },
	{ id: '8', key: 'theo', text: 'Theo bobs his head in rhythm in the crowd.', code: SEC_CARDS.theo },
	{ id: '9', text: 'Dance by yourself.', code: SEC_CARDS.commons },
	{ id: 'omega', text: 'A woman in hunting clothes stands at the edge of the room.', code: SEC_CARDS.helen },
	{ id: 'theta', text: 'Dr. Marquez eyes you from across the room.', code: SEC_CARDS.marquez },
]
export const codexLabel = (id: DanceId) => (id === 'omega' ? 'Ω' : id === 'theta' ? 'Θ' : id)

/** Every campaign log key so far, with tonight's. */
const allFlags = (s: Sec) => [...s.log.flags, ...s.out.flags]
/** A resident's codex can be chosen: their section exists in the log and their name isn't crossed out. */
export function canDanceWith(s: Sec, key: string) {
	const f = allFlags(s)
	return !crossedOut(f, key) && inLog(s.log.rel, f, key)
}

export function secStart(log: SecLog): Sec {
	const n = log.investigators.length
	const queue: Q[] = [{ k: 'story', id: 'intro_1', title: 'The Second Evening' }]
	if (log.flags.includes('simeon_survived') && !crossedOut(log.flags, 'simeon')) queue.push({ k: 'story', id: 'intro_2', title: 'The Second Evening' })
	else
		queue.push(
			{ k: 'story', id: 'intro_3', title: 'The Second Evening', code: SEC_CARDS.leah },
			{ k: 'story', id: 'leah_is_searching_for_simeon', title: 'Campaign Log', code: SEC_CARDS.leah },
			{ k: 'flag', flag: 'leah_is_searching_for_simeon', text: 'In Leah Atwood’s Notes: Leah is searching for Simeon.' },
			{ k: 'cross', key: 'simeon' },
		)
	queue.push({ k: 'story', id: 'intro_4', title: 'The Shortest Night' }, { k: 'story', id: 'dance_explanation', title: 'The Dance' })
	// a lone investigator chooses two (choose_dance_solo, then choose_dance)
	if (n === 1) queue.push({ k: 'dance', inv: 0, first: true }, { k: 'dance', inv: 0, first: false })
	else for (let k = 0; k < n; k++) queue.push({ k: 'dance', inv: k, first: true })
	queue.push({ k: 'story', res: 'R1', title: 'Resolution 1', code: SEC_CARDS.marquez }, { k: 'branch', on: 'pearl' })
	const s: Sec = {
		log,
		out: { flags: [], notes: [], bonus: 0, adds: [], added: [], dances: 0, resources: 0 },
		chosen: [],
		queue,
		page: null,
		at: null,
		done: false,
	}
	return advance(s)
}

/** Answer the page that is showing ('continue' for a story page). Returns the next state (the input is unchanged). */
export function secAnswer(s0: Sec, id: string): Sec {
	if (s0.done || !s0.page) return s0
	const p = s0.page
	if (p.kind === 'choose' && !p.options!.some((o) => o.id === id && !o.disabled)) return s0
	if (p.kind === 'story' && id !== 'continue') return s0
	const s: Sec = structuredClone(s0)
	const at = s.at!
	s.page = null
	s.at = null
	const now = (...q: Q[]) => s.queue.unshift(...q)
	switch (at.k) {
		case 'dance':
			s.chosen.push(id as DanceId)
			now(...danceSteps(s, id as DanceId))
			break
		case 'give':
			if (id !== 'none') {
				s.out.adds.push({ inv: Number(id), code: at.code })
				s.out.notes.push(`${s.log.names[Number(id)]} adds ${at.code === SEC_CARDS.helen ? 'Helen Peters' : 'The Pearl Diary'} to their deck (it does not count toward deck size).`)
			}
			break
		case 'next':
			if (id === 'search') {
				s.out.next = 'the_longest_night'
				s.out.notes.push('The investigators follow Dr. Marquez’s lead out to the Atwood Farm.')
			} else {
				s.out.added.push('tablet', 'skull', 'elder_thing')
				s.out.notes.push('The investigators gather more information on Hemlock Isle’s ecosystem at night. 1 tablet, 1 skull and 1 elder thing token are added to the chaos bag for the rest of the campaign.')
				now({ k: 'area' })
			}
			break
		case 'area': {
			const a = NIGHT_SURVEYS.find(([x]) => x === id)!
			s.out.next = id
			s.out.survey = a[1]
			s.out.notes.push(`Next: a night survey of ${a[2]}.`)
			break
		}
	}
	return advance(s)
}

/** What a chosen codex entry resolves. */
function danceSteps(s: Sec, id: DanceId): Q[] {
	const d = DANCES.find((x) => x.id === id)!
	const story = (sid: string, title: string, code = d.code): Q => ({ k: 'story', id: sid, title, code })
	switch (id) {
		case '1':
			return [story('codex_1_story', 'Codex 1: Mother Rachel'), { k: 'flag', flag: 'mother_rachel_shared_her_doubts', text: 'In Mother Rachel’s Notes: Mother Rachel shared her doubts.' }]
		case '2':
			return allFlags(s).includes('leah_is_searching_for_simeon')
				? [story('leah_busy', 'Codex 2: Leah Atwood')]
				: [story('leah_dance', 'Codex 2: Leah Atwood'), { k: 'flag', flag: 'leah_shared_a_dance', text: 'In Leah Atwood’s Notes: Leah shared a dance.', dance: true }]
		case '9':
			return [story('dance_alone_story', 'Codex 9: Dancing Alone'), { k: 'xp' }]
		case 'omega': {
			const t = 'Codex Ω: Helen Peters'
			if (allFlags(s).includes('helen_peters_joined_the_survey'))
				return [story('helen_joined_story', t), { k: 'flag', flag: 'helen_shared_a_dance', text: 'Helen shared a dance.', dance: true }]
			if (allFlags(s).includes('the_peters_family_was_reunited'))
				return [
					story('helen_peters_joined_the_survey_story', t),
					{ k: 'flag', flag: 'helen_peters_joined_the_survey', text: 'Helen Peters joined the survey.' },
					{ k: 'give', code: SEC_CARDS.helen },
				]
			return [story('theo_rejected_story', t, SEC_CARDS.theo), { k: 'flag', flag: 'theo_rejected_his_family', text: 'In Theo Peters’ Notes: Theo rejected his family.' }]
		}
		case 'theta':
			return [story('codex_theta_story', 'Codex Θ: Dr. Rosa Marquez'), { k: 'res', n: 2 }]
		default: {
			// codex 3–8: a resident dances only at Relationship Level 3 or higher
			const key = d.key!
			const title = `Codex ${id}: ${residentName(key)}`
			const short = residentName(key).split(' ')[0]
			const notes = key === 'theo' ? 'Theo Peters’' : `${residentName(key)}’s`
			return (s.log.rel[key] ?? 0) >= 3
				? [story(`${key}_dance`, title), { k: 'flag', flag: `${key}_shared_a_dance`, text: `In ${notes} Notes: ${short} shared a dance.`, dance: true }]
				: [story(`${key}_refused`, title)]
		}
	}
}

/** Apply effects until the next page to show. */
function advance(s: Sec): Sec {
	while (!s.page && !s.done) {
		const q = s.queue.shift()
		if (!q) {
			s.done = true
			break
		}
		switch (q.k) {
			case 'flag':
				if (!s.out.flags.includes(q.flag)) s.out.flags.push(q.flag)
				s.out.notes.push(q.text)
				if (q.dance) s.out.dances++
				break
			case 'cross':
				if (!s.out.flags.includes(`${q.key}_crossed_out`)) s.out.flags.push(`${q.key}_crossed_out`)
				s.out.notes.push(`${residentName(q.key)}’s name is crossed out.`)
				break
			case 'xp':
				s.out.bonus++
				s.out.notes.push('Each investigator earns 1 bonus experience.')
				break
			case 'res':
				s.out.resources += q.n
				s.out.notes.push(`Each investigator begins the next scenario with ${q.n} additional resources.`)
				break
			case 'branch':
				if (q.on === 'pearl') {
					// R1 → R2 (the diary may be added) → R3, or straight to R3
					const diary: Q[] = allFlags(s).includes('madame_pearls_diary_was_recovered')
						? [{ k: 'story', res: 'R2', title: 'Resolution 2', code: SEC_CARDS.diary }, { k: 'give', code: SEC_CARDS.diary }]
						: []
					s.queue.unshift(...diary, { k: 'story', res: 'R3', title: 'Resolution 3', code: SEC_CARDS.marquez }, { k: 'branch', on: 'bertie' })
				} else {
					const tail: Q[] = allFlags(s).includes('bertie_was_rescued')
						? [{ k: 'story', res: 'R4', title: 'Resolution 4', code: SEC_CARDS.bertie }]
						: [
								{ k: 'story', res: 'R5', title: 'Resolution 5', code: SEC_CARDS.bertie },
								{ k: 'flag', flag: 'bertie_had_an_epiphany', text: 'Bertie had an epiphany.' },
							]
					s.queue.unshift(...tail, { k: 'story', res: 'R6', title: 'Resolution 6', code: SEC_CARDS.marquez }, { k: 'story', id: 'earn_xp', title: 'Bonus Experience' }, { k: 'next' })
				}
				break
			case 'story':
				s.page = { kind: 'story', title: q.title, story: q.id, res: q.res, code: q.code }
				break
			case 'dance': {
				const n = s.log.investigators.length
				s.page = {
					kind: 'choose',
					title: `${s.log.names[q.inv]}: choose whom to dance with`,
					who: q.inv,
					text: n === 1 ? (q.first ? 'You may resolve two codex entries.' : 'Choose your second codex entry.') : 'Each investigator chooses a different codex entry.',
					options: DANCES.map((d) => {
						const out = d.key ? !canDanceWith(s, d.key) : false
						const head = `Codex ${codexLabel(d.id)}`
						return {
							id: d.id,
							label: d.key ? `${head}: ${residentName(d.key)}` : d.id === '9' ? `${head}: dance by yourself` : d.id === 'omega' ? `${head}: the woman in hunting clothes` : `${head}: Dr. Marquez`,
							// dancing alone: your own card
							code: d.id === '9' ? s.log.investigators[q.inv] : d.code,
							sub: out ? (d.key && crossedOut(allFlags(s), d.key) ? 'Crossed out' : 'Not in your campaign log') : d.key ? `Relationship ${s.log.rel[d.key] ?? 0}` : undefined,
							text: d.text,
							disabled: s.chosen.includes(d.id) || out,
						}
					}),
				}
				break
			}
			case 'give':
				s.page = {
					kind: 'choose',
					title: `Any one investigator may add ${q.code === SEC_CARDS.helen ? 'Helen Peters' : 'The Pearl Diary'} to their deck`,
					code: q.code,
					text: 'It does not count toward deck size.',
					options: [...s.log.names.map((name, k) => ({ id: String(k), label: name, code: s.log.investigators[k] })), { id: 'none', label: 'No one takes it.' }],
				}
				break
			case 'next':
				s.page = {
					kind: 'choose',
					title: 'The investigators must decide:',
					options: [
						{ id: 'search', label: 'Follow Dr. Marquez’s lead out to the Atwood Farm. What is the Vale hiding?', code: SEC_CARDS.marquez, sub: 'Night 2: The Longest Night' },
						{
							id: 'survey',
							label: 'Gather more information on Hemlock Isle’s unique ecosystem at night.',
							code: SEC_CARDS.commons,
							sub: 'Adds 1 tablet, 1 skull and 1 elder thing token to the chaos bag for the rest of the campaign',
							disabled: !NIGHT_SURVEYS.some(([, area]) => !s.log.areas.includes(area)),
						},
					],
				}
				break
			case 'area':
				s.page = {
					kind: 'choose',
					title: 'Choose an area that has not yet been surveyed:',
					options: NIGHT_SURVEYS.filter(([, area]) => !s.log.areas.includes(area)).map(([id, , name]) => ({ id, label: name })),
				}
				break
		}
		if (s.page) s.at = q
	}
	return s
}

/** The campaign log after The Second Evening: notes, flags, decks, tokens, locked bonus XP, the next step. */
export function secApply<
	L extends {
		added: string[]
		notes?: string[]
		flags?: string[]
		decks?: string[][]
		xpLocked?: number[]
		investigators: string[]
		step?: string
		nextSurvey?: string
		counts?: Record<string, number>
		startResources?: number
	},
>(log: L, r: SecResult): L {
	const decks = (log.decks ?? log.investigators.map(() => [])).map((d) => [...d])
	for (const a of r.adds) decks[a.inv]?.push(a.code)
	return {
		...log,
		added: [...log.added, ...r.added],
		notes: [...(log.notes ?? []), ...r.notes],
		flags: [...new Set([...(log.flags ?? []), ...r.flags, 'the_second_evening'])],
		decks,
		xpLocked: log.investigators.map((_, k) => (log.xpLocked?.[k] ?? 0) + r.bonus),
		counts: { ...(log.counts ?? {}), dance_count: (log.counts?.dance_count ?? 0) + r.dances },
		startResources: r.resources || undefined,
		step: r.next,
		nextSurvey: r.survey ? r.next : log.nextSurvey,
	}
}
