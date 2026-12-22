import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GUIDE, PCARDS } from '../data/data'
import { newTdcLog, reinforce, tdcOfferApply } from '../store'
import { offerPages, recommended, seesThrough, takeTask, TASKS } from './offer'

const at = () => ({ ...newTdcLog(['01001', '01002'], [[], []], 'standard', 1), step: 'an_offer_you_cant_refuse' })

test('every Task has its card, its completed side and its story', () => {
	for (const t of TASKS) {
		assert.ok(PCARDS[t.code]?.permanent, t.key)
		assert.ok(GUIDE.an_offer_you_cant_refuse.story[`${t.key}_story`]?.text, t.key)
	}
	for (const id of ['intro', 'intro_cont', 'intro_2', 'detective_story', 'accept_story', 'refuse_story']) assert.ok(GUIDE.an_offer_you_cant_refuse.story[id]?.text, id)
})

test('the pages stop at each choice, and a Task is held once', () => {
	const invs = ['01001', '01002']
	assert.ok(seesThrough(invs)) // Roland Banks: Agency. Detective.
	assert.deepEqual(offerPages(invs, [null, null], null).at(-1), { kind: 'task', who: 0 })
	assert.deepEqual(offerPages(invs, ['toe_the_line', null], null).at(-1), { kind: 'task', who: 1 })
	assert.equal(offerPages(invs, ['toe_the_line', 'plumb_the_depths'], null).at(-1)!.kind, 'choose')
	assert.equal(offerPages(invs, ['toe_the_line', 'plumb_the_depths'], 'accept').at(-1)!.kind, 'outcome')
	assert.deepEqual(takeTask(['good_money', null], 1, 'good_money'), ['good_money', null])
	assert.deepEqual(takeTask(['good_money', 'do_no_harm'], 0, 'do_no_harm'), ['do_no_harm', null])
	assert.ok(recommended('01001', 'toe_the_line') && !recommended('01001', 'good_money'))
})

test('accepting adds each Task card and moves on; it applies once', () => {
	const l = tdcOfferApply(at(), ['toe_the_line', 'plumb_the_depths'], 'accept', 2)
	assert.equal(l.step, 'expedition_to_ryleh')
	assert.deepEqual(l.story, [['11755a'], ['11760a']])
	assert.deepEqual(l.tasks, ['toe_the_line', 'plumb_the_depths'])
	assert.equal(tdcOfferApply(l, ['good_money', 'do_no_harm'], 'refuse', 3), l)
	// a replacement keeps the Task and its card
	const r = reinforce(l, 0, '01003', [])
	assert.deepEqual(r.story[0], ['11755a'])
	assert.equal(r.tasks[0], 'toe_the_line')
})

test('refusing loses the campaign; two of the same Task are not accepted', () => {
	const l = tdcOfferApply(at(), ['good_money', 'do_no_harm'], 'refuse', 2)
	assert.equal(l.step, 'campaign_ended')
	assert.ok(l.flags.includes('lost_the_campaign'))
	const a = at()
	assert.equal(tdcOfferApply(a, ['good_money', 'good_money'], 'accept', 2), a)
})
