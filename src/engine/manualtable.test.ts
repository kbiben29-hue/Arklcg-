import assert from 'node:assert/strict'
import test from 'node:test'
import { addManualCard, advanceManualPhase, drawManualToken, startManualTable } from './manualtable'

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

test('legacy tables resume at investigation and roll the round only upon entering mythos', () => {
	const saved = { ...startManualTable(1, ['0'], [], []), round: 3, doom: 4 }
	const enemy = advanceManualPhase(saved)
	const upkeep = advanceManualPhase(enemy)
	const mythos = advanceManualPhase(upkeep)
	assert.deepEqual([enemy.phase, upkeep.phase, mythos.phase], ['enemy', 'upkeep', 'mythos'])
	assert.deepEqual([enemy.round, upkeep.round, mythos.round], [3, 3, 4])
	assert.equal(mythos.doom, 4)
	assert.equal(advanceManualPhase(mythos).phase, 'investigation')
	assert.equal(advanceManualPhase(mythos).round, 4)
})
