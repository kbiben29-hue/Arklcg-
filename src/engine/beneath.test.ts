import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GUIDE } from '../data/data'
import { beneathApply, beneathPages, keysKept, type BeneathLog } from './beneath'

const log = (flags: string[], extra: Partial<BeneathLog> = {}): BeneathLog => ({
	investigators: ['01001', '01002'],
	xp: [3, 1],
	flags: ['devil_reef', ...flags],
	notes: [],
	step: 'beneath_the_waves',
	...extra,
})

test('Beneath the Waves: the guide has every page the interlude shows', () => {
	const st = GUIDE.beneath_the_waves.story
	for (const id of ['intro', 'purple_key_story', 'white_key_story', 'black_key_story', 'no_keys_story', 'outro']) assert.ok(st[id]?.text, id)
})

test('Beneath the Waves: pages follow the kept keys, in the guide order', () => {
	assert.deepEqual(beneathPages(['black_key_kept', 'purple_key_kept']).map((p) => p.id), ['intro', 'purple_key_story', 'black_key_story', 'outro'])
	assert.deepEqual(beneathPages([]).map((p) => p.id), ['intro', 'no_keys_story', 'outro'])
	assert.deepEqual(keysKept(['white_key_kept']), ['white'])
})

test('Beneath the Waves: each key gives 2 XP, its token and the relic at the lighthouse; XP becomes spendable', () => {
	const out = beneathApply(log(['purple_key_kept', 'white_key_kept', 'black_key_kept'], { spendable: [1, 0], added: ['+1'] }), ['A', 'B'])
	assert.deepEqual(out.spendable, [1 + 3 + 6, 0 + 1 + 6])
	assert.deepEqual(out.xp, [0, 0])
	assert.deepEqual(out.added, ['+1', 'cultist', 'tablet', 'elder_thing'])
	for (const f of ['idol_brought_to_the_lighthouse', 'mantle_brought_to_the_lighthouse', 'headdress_brought_to_the_lighthouse', 'beneath_the_waves']) assert.ok(out.flags.includes(f), f)
	assert.equal(out.step, 'horror_in_high_gear')
	assert.equal(beneathApply(out, ['A', 'B']), out, 'recorded once')
})

test('Beneath the Waves: only the kept keys count; no keys adds nothing', () => {
	const one = beneathApply(log(['white_key_kept']), ['A', 'B'])
	assert.deepEqual(one.added, ['tablet'])
	assert.deepEqual(one.spendable, [5, 3])
	assert.ok(one.flags.includes('mantle_brought_to_the_lighthouse') && !one.flags.includes('idol_brought_to_the_lighthouse'))
	const none = beneathApply(log([]), ['A', 'B'])
	assert.deepEqual(none.added, [])
	assert.deepEqual(none.spendable, [3, 1])
	assert.equal(none.step, 'horror_in_high_gear')
})

test('Beneath the Waves: Elina Harper comes back unless her investigator leaves her out', () => {
	const l = log([], { story: [['07083', '07159'], []] })
	assert.deepEqual(beneathApply(l, ['A', 'B']).story, [['07083', '07159'], []])
	const out = beneathApply(l, ['A', 'B'], [0])
	assert.deepEqual(out.story, [['07159'], []])
	assert.ok(out.notes.some((n) => n.includes('Elina Harper')))
})
