import assert from 'node:assert/strict'
import test from 'node:test'
import { canPlayFate, completeFate, completeFinalEvening, type FinalEveningOutcome, type ValeLog } from '../store'
import { startManualTable } from './manualtable'

const log: ValeLog = {
	updated: 10,
	investigators: ['01001', '01002'],
	rel: { theodore: 3 },
	added: ['cultist'],
	flags: ['earlier_flag'],
	notes: ['Earlier note'],
	xp: [3, 0],
	xpLocked: [1, 0],
	trauma: [{ physical: 1, mental: 2 }, { physical: 0, mental: 1 }],
	step: 'the_final_evening',
	finalEveningGuide: { page: '$play_scenario', choices: {} },
	finalEveningTable: startManualTable(7, ['0'], [], ['cultist']),
}

const outcome: FinalEveningOutcome = {
	resolution: 'R4',
	next: 'fate_of_the_vale',
	awards: [{ xp: 2, physical: 1, mental: 0 }, { xp: 4, physical: 0, mental: 1 }],
	notes: '  Recorded from the physical campaign guide. ',
}

test('Final Evening saves different awards per investigator and advances only once', () => {
	const saved = completeFinalEvening(log, outcome, 20)
	assert.ok(saved)
	assert.equal(saved.step, 'fate_of_the_vale')
	assert.equal(saved.updated, 20)
	assert.deepEqual(saved.xp, [6, 4])
	assert.deepEqual(saved.xpLocked, [0, 0])
	assert.deepEqual(saved.trauma, [{ physical: 2, mental: 2 }, { physical: 0, mental: 2 }])
	assert.deepEqual(saved.notes, ['Earlier note', 'Recorded from the physical campaign guide.'])
	assert.deepEqual(saved.flags, ['earlier_flag', 'the_final_evening'])
	assert.equal(saved.finalEveningOutcome?.resolution, 'R4')
	assert.equal(saved.finalEveningTable, log.finalEveningTable)
	assert.deepEqual(log.xp, [3, 0])
	assert.equal(completeFinalEvening(saved, outcome, 30), null)
})

test('Final Evening records defeat and rejects an unfinished or malformed result', () => {
	const defeated = completeFinalEvening(log, { ...outcome, next: 'campaign_ended' }, 20)
	assert.equal(defeated?.step, 'campaign_ended')
	assert.ok(defeated?.flags?.includes('lost_the_campaign'))
	assert.deepEqual(defeated?.xpLocked, [1, 0])
	assert.equal(completeFinalEvening({ ...log, finalEveningTable: undefined }, outcome, 20), null)
	assert.equal(completeFinalEvening(log, { ...outcome, resolution: 'missing' }, 20), null)
	assert.equal(completeFinalEvening(log, { ...outcome, awards: [{ xp: -1, physical: 0, mental: 0 }, outcome.awards[1]] }, 20), null)
})

test('Fate opens only for an advancing campaign and finishing it closes that campaign', () => {
	const advancing = completeFinalEvening(log, outcome, 20)
	assert.ok(canPlayFate(advancing))
	assert.equal(canPlayFate(completeFinalEvening(log, { ...outcome, next: 'campaign_ended' }, 20)), false)
	assert.equal(completeFate(advancing, { ...outcome, resolution: 'R1' }, 30), null)

	const ready = { ...advancing, fateGuidePage: '$play_scenario', fateTable: startManualTable(8, ['0'], [], []) }
	const finish = { resolution: 'R1', awards: outcome.awards, notes: 'Finale note' }
	const closed = completeFate(ready, finish, 30)
	assert.ok(closed)
	assert.deepEqual(closed.xp, [8, 8])
	assert.deepEqual(closed.trauma, [{ physical: 3, mental: 2 }, { physical: 0, mental: 3 }])
	assert.deepEqual(closed.notes, [...advancing.notes!, 'Finale note'])
	assert.equal(closed.finalEveningOutcome, advancing.finalEveningOutcome)
	assert.equal(closed.step, 'campaign_ended')
	assert.equal(canPlayFate(closed), false)
	assert.equal(completeFate(closed, finish, 40), null)
})
