import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CAMPAIGNS, ENC, GUIDE, INVESTIGATORS, TDC, TDC_CHAPTERS } from '../data/data'

// The Drowned City: the data is in and the home screen offers its guide. Not playable yet (DROWNED-TODO.md).
test('The Drowned City: the guide has every chapter, in order', () => {
	assert.equal(TDC_CHAPTERS[0], 'tdc_prologue')
	assert.equal(TDC_CHAPTERS[1], 'one_last_job')
	for (const id of ['the_western_wall', 'the_drowned_quarter', 'the_apiary', 'the_grand_vault', 'court_of_the_ancients', 'obsidian_canyons', 'sepulchre_of_the_sleeper', 'the_doom_of_arkham_part_1', 'the_doom_of_arkham_part_2', 'tdc_epilogue'])
		assert.ok(GUIDE[id], id)
	assert.equal(GUIDE.one_last_job.name, 'One Last Job')
	assert.ok(GUIDE.one_last_job.story.intro?.text)
	assert.ok(TDC.prologue.length > 100)
	assert.deepEqual(Object.keys(TDC.bags), ['easy', 'standard', 'hard', 'expert'])
})

test('The Drowned City: every scenario’s encounter cards are loaded', () => {
	for (const id of TDC_CHAPTERS) {
		const s = GUIDE[id]
		for (const set of s.sets) assert.ok(Object.values(ENC).some((c) => c.set === set), `${id}: ${set}`)
		if (s.chaos) assert.ok(ENC[s.chaos], `${id}: chaos card ${s.chaos}`)
	}
})

test('The Drowned City: on the home screen as a guide, and its investigators can be picked', () => {
	assert.equal(CAMPAIGNS.tdc.name, 'The Drowned City')
	assert.ok(CAMPAIGNS.tdc.soon)
	assert.ok(GUIDE[CAMPAIGNS.tdc.first])
	assert.ok(INVESTIGATORS.some((c) => c.name === 'Marion Tavares'))
})
