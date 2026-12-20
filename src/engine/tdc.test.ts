import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CAMPAIGNS, ENC, GUIDE, INVESTIGATORS, TDC, TDC_CHAPTERS } from '../data/data'

// The Drowned City: the data, the campaign log (ark.tdc) and the Prologue (DROWNED-TODO.md).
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

test('The Drowned City: the home screen begins it with the Prologue, and its investigators can be picked', () => {
	assert.equal(CAMPAIGNS.tdc.name, 'The Drowned City')
	assert.ok(!CAMPAIGNS.tdc.soon)
	assert.equal(CAMPAIGNS.tdc.first, 'tdc_prologue')
	assert.ok(GUIDE[CAMPAIGNS.tdc.first].story.intro?.text?.includes('April 15'))
	assert.ok(INVESTIGATORS.some((c) => c.name === 'Marion Tavares'))
})

test('The Drowned City: a new campaign log has every section, one entry per investigator', async () => {
	const { newTdcLog, RLYEH, GLYPHS, TDC_TASKS } = await import('../store')
	const l = newTdcLog(['01001', '01004'], [['a'], ['b']], 'hard', 5)
	assert.equal(l.step, 'tdc_prologue')
	assert.equal(l.difficulty, 'hard')
	assert.deepEqual(l.decks, [['a'], ['b']])
	assert.deepEqual(l.xp, [0, 0])
	assert.deepEqual(l.tasks, [null, null])
	assert.deepEqual(l.progress, [0, 0])
	assert.deepEqual(l.story, [[], []])
	assert.deepEqual(l.trauma, [{ physical: 0, mental: 0 }, { physical: 0, mental: 0 }])
	assert.deepEqual([l.artifacts, l.artifactsLost, l.rlyeh, l.flooded, l.glyphs], [[], [], [], [], {}])
	assert.equal(RLYEH.length, 7)
	for (const r of RLYEH) assert.ok(GUIDE[r], r)
	assert.equal(GLYPHS.length, 26)
	for (const t of TDC_TASKS) assert.ok(GUIDE.an_offer_you_cant_refuse.story[`${t.key}_card`], t.key)
})

test('The Drowned City: the Prologue moves the log on to One Last Job, once', async () => {
	const { newTdcLog, tdcPrologueDone } = await import('../store')
	const l = tdcPrologueDone(newTdcLog(['01001'], [['a']], 'standard', 1), 2)
	assert.equal(l.step, 'one_last_job')
	assert.ok(l.flags.includes('tdc_prologue'))
	assert.equal(tdcPrologueDone(l, 3), l)
})

test('The Drowned City: Task progress, the R’lyeh map, artifacts and glyphs', async () => {
	const { newTdcLog, tdcProgress, tdcCrossOut, tdcArtifact, tdcGlyph } = await import('../store')
	let l = newTdcLog(['01001', '01004'], [['a'], ['b']], 'standard', 1)
	assert.equal(tdcProgress(l, 0, 2), l, 'no Task yet: nothing to mark')
	l = { ...l, tasks: ['good_money', 'do_no_harm'] }
	l = tdcProgress(tdcProgress(l, 1, 2), 1, -1)
	assert.deepEqual(l.progress, [0, 1])
	assert.deepEqual(tdcProgress(l, 0, -1).progress, [0, 1], 'never below 0')
	l = tdcCrossOut(tdcCrossOut(l, 'the_apiary'), 'the_apiary')
	assert.deepEqual(l.rlyeh, ['the_apiary'])
	l = tdcArtifact(tdcArtifact(l, '11552'), '11552', true)
	assert.deepEqual([l.artifacts, l.artifactsLost], [['11552'], ['11552']])
	assert.equal(tdcGlyph(l, 'q', 'The sleeper').glyphs.q, 'The sleeper')
})

test('The Drowned City: an older saved log is filled in', async () => {
	const { settleTdc } = await import('../store')
	const l = settleTdc({ investigators: ['01001', '01004'], decks: [['a']], step: 'one_last_job', flags: ['tdc_prologue'], xp: [3] } as never)
	assert.equal(l.step, 'one_last_job')
	assert.deepEqual(l.xp, [3, 0])
	assert.deepEqual(l.decks, [['a'], []])
	assert.deepEqual(l.tasks, [null, null])
	assert.deepEqual(l.glyphs, {})
})

test('The Drowned City: reinforcements for the killed or insane keep the slot’s Task', async () => {
	const { newTdcLog, needsReinforcements, reinforce, reinforcementXp } = await import('../store')
	const l = { ...newTdcLog(['01001', '01004', '01003'], [['a'], ['b'], ['c']], 'standard', 1), xp: [2, 3, 0], spendable: [0, 2, 0], tasks: ['good_money', 'do_no_harm', null] as never, progress: [1, 2, 0], trauma: [{ physical: 1, mental: 0 }, { physical: 0, mental: 2 }, { physical: 0, mental: 0 }], flags: ['killed:01004', 'insane:01003'] }
	assert.deepEqual(needsReinforcements(l), [1, 2])
	assert.equal(reinforcementXp(l, 1), 3)
	const n = reinforce(l, 1, '01002', ['d'])
	assert.deepEqual(n.investigators, ['01001', '01002', '01003'])
	assert.deepEqual(n.decks, [['a'], ['d'], ['c']])
	assert.deepEqual(n.xp, [2, 3, 0])
	assert.deepEqual(n.spendable, [0, 0, 0])
	assert.deepEqual(n.trauma[1], { physical: 0, mental: 0 })
	assert.equal(n.tasks[1], 'do_no_harm')
	assert.equal(n.progress[1], 2)
	assert.deepEqual(needsReinforcements(n), [2])
})
