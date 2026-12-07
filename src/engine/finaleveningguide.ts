import { GUIDE } from '../data/data'
import { crossedOut, inLog } from './engine'

const guide = GUIDE.the_final_evening
const residents = ['leah', 'simeon', 'river', 'judith', 'william', 'theo', 'gideon']
const residentThresholds = { leah: 2, simeon: 3, gideon: 3, judith: 2, theo: 2 }

// Card captions for the viewer's choices. The guide prose comes from fhv.json.
export const FINAL_EVENING_CHOICES = [
	{ id: 'good', label: 'Believe Mother Rachel', code: '10693', story: ['intro_3', 'add_cultist', 'remove_dr_marquez', 'believed'] },
	{ id: 'good_lie', label: 'Lie to Mother Rachel', code: '10693', story: ['intro_4', 'add_cultist_and_elder_thing'] },
	{ id: 'death', label: 'Interrupt the feast', code: '10702', story: ['intro_5', 'add_tablet_and_elder_thing'] },
] as const

type Choice = typeof FINAL_EVENING_CHOICES[number]['id']
export interface FinalEveningProgress {
	page: string
	choices: { intro_choice?: Choice }
}

interface GuideLog {
	flags?: string[]
	areas?: string[]
	rel: Record<string, number>
}

function options(log: GuideLog) {
	return FINAL_EVENING_CHOICES.filter(({ id }) => id === 'death' || (log.rel.rachel ?? 0) >= 3)
}

function pages(log: GuideLog, choice?: Choice): string[] {
	const selected = FINAL_EVENING_CHOICES.find(({ id }) => id === choice)
	const hasPlan = log.flags?.includes('dr_marquez_has_a_plan')
	const interrupted = !hasPlan || choice === 'death'
	const mineSurveyed = log.areas?.includes('north_point_mine')
	const flags = log.flags ?? []
	const hasResident = (name: string) => inLog(log.rel, flags, name)
	// Select which setup instructions to display. No cards are moved by the viewer.
	const residentPages = Object.entries(residentThresholds).flatMap(([name, threshold]) =>
		hasResident(name) && !crossedOut(flags, name) && (name !== 'leah' || mineSurveyed)
			? [`spawn_${name}${(log.rel[name] ?? 0) > threshold ? '' : '_enemy'}`]
			: [],
	)
	return guide.setup.flatMap(({ id }) => {
		switch (id) {
			case 'check_dr_marquez_has_a_plan':
				return hasPlan ? ['intro_2', 'intro_choice', ...(selected?.story ?? [])] : [...FINAL_EVENING_CHOICES[2].story]
			case 'check_north_point_mine':
				return mineSurveyed ? [] : [id, 'cross_out_leah']
			case 'check_interrupted_the_feast':
				return [interrupted ? 'start_at_boarding_house' : 'start_at_crossroads']
			case 'gather_residents':
				return [
					id, ...residents.filter((name) => !hasResident(name)).map((name) => `remove_${name}`), 'rachel_at_crossroads',
					...(log.flags?.includes('bertie_had_an_epiphany') ? ['check_bertie_had_an_epiphany', 'bertie_at_crossroads'] : []),
					...(interrupted ? ['take_marquez'] : []),
					...residentPages, 'set_aside_residents',
				]
			default:
				return [id]
		}
	})
}

export function finalEveningStart(log: GuideLog, saved?: FinalEveningProgress): FinalEveningProgress {
	if (saved && pages(log, saved.choices.intro_choice).includes(saved.page)) return saved
	return { page: 'intro_1', choices: {} }
}

export function finalEveningOptions(log: GuideLog, progress: FinalEveningProgress) {
	return progress.page === 'intro_choice' ? options(log) : []
}

export function finalEveningAnswer(log: GuideLog, progress: FinalEveningProgress, answer: string): FinalEveningProgress {
	if (progress.page === '$play_scenario') return progress
	let choices = progress.choices
	if (progress.page === 'intro_choice') {
		const choice = options(log).find(({ id }) => id === answer)
		if (!choice) return progress
		choices = { ...choices, intro_choice: choice.id }
	} else if (answer !== 'continue') return progress
	const sequence = pages(log, choices.intro_choice)
	const next = sequence[sequence.indexOf(progress.page) + 1]
	return next ? { page: next, choices } : progress
}
