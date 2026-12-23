import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PCARDS } from '../data/data'
import { needsReinforcements, ticReinforce, ticSettle, type TicLog } from '../store'

const roland = PCARDS['01001']
const log = (over: Partial<TicLog> = {}): TicLog => ({
	updated: 0,
	investigators: ['01001', '01002'],
	decks: [['a'], ['b']],
	xp: [3, 4],
	spendable: [5, 6],
	story: [['07083'], ['x']],
	memories: ['a meeting'],
	removed: [],
	trauma: [{ physical: 0, mental: 0 }, { physical: 0, mental: 1 }],
	notes: [],
	flags: ['the_pit_of_despair'],
	step: 'in_too_deep',
	...over,
})

test('Innsmouth: trauma up to health kills, up to sanity drives insane; anything less does not', () => {
	assert.deepEqual(needsReinforcements(ticSettle(log())), [])
	const dead = ticSettle(log({ trauma: [{ physical: roland.hp!, mental: 0 }, { physical: 0, mental: 0 }] }))
	assert.ok(dead.flags.includes('killed:01001'))
	assert.deepEqual(needsReinforcements(dead), [0])
	const mad = ticSettle(log({ trauma: [{ physical: 0, mental: 0 }, { physical: 0, mental: PCARDS['01002'].san! }] }))
	assert.ok(mad.flags.includes('insane:01002'))
	assert.deepEqual(needsReinforcements(mad), [1])
	// settling twice changes nothing
	assert.equal(ticSettle(mad), mad)
})

test('Innsmouth: the replacement has no trauma, experience or story assets; the other investigator keeps theirs', () => {
	const l = ticSettle(log({ trauma: [{ physical: roland.hp!, mental: 0 }, { physical: 0, mental: 1 }] }))
	const n = ticReinforce(l, 0, '01003', ['c'])
	assert.deepEqual(n.investigators, ['01003', '01002'])
	assert.deepEqual(n.decks, [['c'], ['b']])
	assert.deepEqual(n.xp, [0, 4])
	assert.deepEqual(n.spendable, [0, 6])
	assert.deepEqual(n.story, [[], ['x']])
	assert.deepEqual(n.trauma, [{ physical: 0, mental: 0 }, { physical: 0, mental: 1 }])
	assert.deepEqual(n.memories, l.memories)
	assert.equal(n.step, 'in_too_deep')
	assert.deepEqual(needsReinforcements(ticSettle(n)), [])
})

test('an older log on its way to Elina Harper: The Pit\'s experience becomes spendable, once', () => {
	const l = { updated: 0, investigators: ['01001'], decks: [[]], xp: [6], memories: [], removed: [], trauma: [{ physical: 0, mental: 0 }], notes: [], flags: [], step: 'the_vanishing_of_elina_harper' }
	const a = ticSettle(l)
	assert.deepEqual([a.xp, a.spendable], [[0], [6]])
	assert.deepEqual(ticSettle(a), a)
	assert.deepEqual(ticSettle({ ...l, step: 'the_syzygy' }).xp, [6])
})
