import assert from 'node:assert/strict'
import test from 'node:test'
import { addManualCard, drawManualToken, startManualTable } from './manualtable'

test('manual table restores an adjusted bag and deterministic draws', () => {
	const base = ['-1', '-1', 'skull']
	const table = startManualTable(12, base, ['-1', 'tablet'], ['cultist'])
	assert.deepEqual(table.bag, ['-1', 'skull', 'cultist'])
	assert.deepEqual(base, ['-1', '-1', 'skull'])
	const drawn = drawManualToken(table)
	assert.ok(table.bag.includes(drawn.lastToken!))
	assert.deepEqual(drawn.bag, table.bag)
	assert.deepEqual(drawManualToken(JSON.parse(JSON.stringify(drawn))), drawManualToken(drawn))
	const empty = { ...table, bag: [] }
	assert.equal(drawManualToken(empty), empty)
})

test('manual table supports duplicate named cards and rejects blank labels', () => {
	const table = startManualTable(1, [], [], [])
	assert.equal(addManualCard(table, '  '), table)
	const added = addManualCard(addManualCard(table, ' Card '), 'Card')
	assert.deepEqual(added.cards, [
		{ id: 1, name: 'Card', zone: 'Set aside' },
		{ id: 2, name: 'Card', zone: 'Set aside' },
	])
})
