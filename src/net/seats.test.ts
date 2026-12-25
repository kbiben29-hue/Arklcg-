import assert from 'node:assert/strict'
import test from 'node:test'
import { INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import { apply, newGame, weaknessPool, type Game } from '../engine/engine'
import { botMove } from '../engine/bot'
import { friendSeats, mayAct, packGame, waitingFor } from './seats'

const named = (n: string) => INVESTIGATORS.find((c) => c.name === n)!
const start = (names: string[], seed: number, scenario?: Game['scenario']) => newGame({ investigators: names.map((n) => ({ code: named(n).code, deck: starterDeck(named(n), weaknessPool()[seed % 6], seed) })), difficulty: 'standard', seed, scenario })
const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff)

test('two devices: every move the game waits for belongs to one of them, and the friend sees the same game', () => {
	for (const scenario of [undefined, 'traces_to_nowhere'] as const)
		for (let seed = 1; seed <= 4; seed++) {
			let g = start(['Roland Banks', 'Daisy Walker'], seed, scenario)
			const theirs = friendSeats(g, [g.invs[1].code])
			assert.deepEqual(theirs, [1])
			const r = rng(seed)
			let friend = 0
			let moves = 0
			while (!g.over && moves++ < 4000) {
				const seen = JSON.parse(packGame(g)) as Game
				const it = botMove(g, r)
				const host = mayAct(seen, it, (k) => !theirs.includes(k))
				const guest = mayAct(seen, it, (k) => theirs.includes(k))
				assert.ok(host || guest, `nobody may ${it.t}`)
				const p = g.prompt!
				if ('inv' in p && it.t !== 'commit') assert.equal(guest, p.inv === 1)
				if ('inv' in p) assert.ok(waitingFor(g).startsWith(g.invs[p.inv].name))
				if (guest && !host) friend++
				g = apply(g, it)
			}
			assert.ok(g.over)
			assert.ok(friend > 0, `the friend made ${friend} moves`)
		}
})

test('a card is committed by whoever holds it, on either side of the test', () => {
	const g = start(['Roland Banks', 'Daisy Walker'], 2)
	const [a, b] = g.invs
	g.prompt = { kind: 'commit', inv: 0 }
	const host = (k: number) => k === 0
	const guest = (k: number) => k === 1
	assert.ok(mayAct(g, { t: 'commit', uid: b.hand[0].uid }, guest))
	assert.ok(!mayAct(g, { t: 'commit', uid: b.hand[0].uid }, host))
	assert.ok(!mayAct(g, { t: 'commit', uid: a.hand[0].uid }, guest))
	assert.ok(mayAct(g, { t: 'reveal' }, host))
	assert.ok(!mayAct(g, { t: 'reveal' }, guest))
	assert.ok(!mayAct(g, { t: 'cancel' }, guest))
	assert.ok(mayAct(g, { t: 'tool', inv: 0, what: 'res', delta: 1 }, guest))
})

test('the copy kept for taking an action back stays home, but the friend knows there is one', () => {
	const g = start(['Roland Banks', 'Daisy Walker'], 2)
	const seen = JSON.parse(packGame({ ...g, undoAction: g })) as Game
	assert.deepEqual(seen.undoAction, {})
	assert.deepEqual(JSON.parse(packGame(g)), JSON.parse(JSON.stringify(g)))
})
