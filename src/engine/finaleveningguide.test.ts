import assert from 'node:assert/strict'
import test from 'node:test'
import { GUIDE } from '../data/data'
import { finalEveningAnswer, finalEveningOptions, finalEveningStart, type FinalEveningProgress } from './finaleveningguide'

test('the guide follows the selected intro and resumes at the saved story ID', () => {
	const log = { rel: { rachel: 3 }, flags: ['dr_marquez_has_a_plan'], areas: ['north_point_mine'] }
	const intro = finalEveningStart(log)
	const choice = finalEveningAnswer(log, finalEveningAnswer(log, intro, 'continue'), 'continue')
	assert.equal(choice.page, 'intro_choice')
	assert.deepEqual(finalEveningOptions(log, choice).map(({ id }) => id), ['good', 'good_lie', 'death'])
	assert.deepEqual(finalEveningOptions({ ...log, rel: { rachel: 2 } }, choice).map(({ id }) => id), ['death'])
	assert.equal(finalEveningAnswer(log, choice, 'continue'), choice)
	const selected = finalEveningAnswer(log, choice, 'good_lie')
	assert.deepEqual(selected, { page: 'intro_4', choices: { intro_choice: 'good_lie' } })
	assert.deepEqual(finalEveningStart(log, JSON.parse(JSON.stringify(selected))), selected)
	let progress: FinalEveningProgress = selected
	const pages: string[] = []
	for (let i = 0; i < 50 && progress.page !== '$play_scenario'; i++) {
		pages.push(progress.page)
		assert.ok(GUIDE.the_final_evening.story[progress.page])
		progress = finalEveningAnswer(log, progress, 'continue')
	}
	assert.ok(pages.includes('start_at_crossroads'))
	assert.equal(progress.page, '$play_scenario')
	assert.equal(finalEveningAnswer(log, progress, 'continue'), progress)
	assert.equal(progress.choices.intro_choice, 'good_lie')
})

test('the guide can reach the handoff with no intro choice', () => {
	const log = { rel: {}, flags: ['bertie_had_an_epiphany'] }
	let progress = finalEveningStart(log)
	const pages: string[] = []
	for (let i = 0; i < 50 && progress.page !== '$play_scenario'; i++) {
		pages.push(progress.page)
		progress = finalEveningAnswer(log, progress, 'continue')
	}
	assert.ok(pages.includes('intro_5'))
	assert.ok(pages.includes('cross_out_leah'))
	assert.ok(pages.includes('start_at_boarding_house'))
	assert.ok(pages.includes('bertie_at_crossroads'))
	assert.ok(!pages.includes('intro_choice'))
	assert.deepEqual(progress, { page: '$play_scenario', choices: {} })
})
