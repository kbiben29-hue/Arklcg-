// Children of Blood: which pages of the Epilogue are read, and the summary.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GUIDE } from '../data/data'
import { cobEnded, cobSettle } from '../store'
import { cobChapters, cobEpilogueDone, cobEpiloguePages, cobOutcome } from './cobepilogue'

const log = (...flags: string[]) => cobSettle({ investigators: ['01001'], step: 'cob_epilogue', flags })

test('the Epilogue follows the log', () => {
	const pages = (...f: string[]) => cobEpiloguePages(log(...f))
	assert.deepEqual(pages('failed_to_stop_the_children_of_blood', 'defeated_zburamoarte', 'spared_julia_stern'), ['intro_1'])
	assert.deepEqual(pages('stopped_the_children_of_blood'), ['intro_3'])
	assert.deepEqual(pages('stopped_the_children_of_blood', 'spared_julia_stern'), ['intro_3'])
	assert.deepEqual(pages('stopped_the_children_of_blood', 'defeated_zburamoarte', 'killed_julia_stern'), ['intro_2'])
	assert.deepEqual(pages('stopped_the_children_of_blood', 'defeated_zburamoarte', 'spared_julia_stern'), ['intro_2', 'intro_4'])
	for (const id of ['intro_1', 'intro_2', 'intro_3', 'intro_4']) assert.ok(GUIDE.cob_epilogue.story[id]!.text!.length > 100)
})

test('reading it is written down once, and a log saved before the Epilogue existed can still read it', () => {
	const old = log('blood_money', 'stopped_the_children_of_blood', 'won_the_campaign')
	const read = cobEpilogueDone(old)
	assert.ok(read.flags.includes('cob_epilogue') && cobEnded(read))
	assert.equal(cobEpilogueDone(read), read)
	const early = { ...old, step: 'blood_money' }
	assert.equal(cobEpilogueDone(early), early)
})

test('the summary: how it ended, and a line for each scenario played', () => {
	assert.equal(cobOutcome(log('stopped_the_children_of_blood', 'defeated_zburamoarte', 'won_the_campaign')), 'healed')
	assert.equal(cobOutcome(log('stopped_the_children_of_blood', 'won_the_campaign')), 'returned')
	assert.equal(cobOutcome(log('failed_to_stop_the_children_of_blood', 'won_the_campaign')), 'fled')
	assert.equal(cobOutcome(log('failed_to_stop_the_children_of_blood', 'lost_the_campaign')), 'lost')
	const all = cobChapters(log('river_of_blood', 'failed_to_stop_julia_stern', 'new_horizons', 'defeated_zburamoarte', 'blood_money', 'failed_to_stop_the_children_of_blood', 'won_the_campaign'))
	assert.deepEqual(all.map((c) => c.good), [false, true, false])
	assert.deepEqual(cobChapters(log()), [])
})
