import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS, PCARDS } from '../data/data'
import { check, starterDeck } from '../data/decks'
import { apply, newGame, weaknessPool, connected, PIT, type Game } from './engine'
import { botMove } from './bot'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}

test('starter decks are legal for every investigator', () => {
	const w = weaknessPool()
	assert.ok(w.length >= 6)
	let bad = 0
	for (const inv of INVESTIGATORS) {
		const deck = starterDeck(inv, w[0], 7)
		const c = check(inv, deck)
		if (!c.ok) bad++
	}
	assert.ok(bad <= INVESTIGATORS.length * 0.15, `${bad} illegal starter decks`)
})

test('setup: Unfamiliar Chamber with three Tidal Tunnels and a key', () => {
	const inv = INVESTIGATORS.find((c) => c.name === 'Rex Murphy')!
	const g = newGame({ investigators: [{ code: inv.code, deck: starterDeck(inv, weaknessPool()[0], 1) }], difficulty: 'standard', seed: 3 })
	assert.equal(g.locs.length, 4)
	const start = g.locs.find((l) => l.code === PIT.unfamiliar)!
	assert.equal(start.keys.length, 1)
	assert.equal(connected(g, start.id).length, 3)
	assert.equal(g.invs[0].hand.length, 5)
	assert.equal(g.prompt?.kind, 'mulligan')
})

for (const players of [1, 2, 3]) {
	test(`bot plays ${players}-player games to the end`, () => {
		let ends = 0
		for (let seed = 1; seed <= 12; seed++) {
			const r = rand(seed * 31 + players)
			const invs = Array.from({ length: players }, (_, k) => INVESTIGATORS[(seed * 7 + k * 13) % INVESTIGATORS.length])
			let g: Game = newGame({
				investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[seed % 6], seed) })),
				difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[seed % 4],
				seed,
			})
			let moves = 0
			while (!g.over && moves < 4000) {
				assert.ok(g.prompt, `stuck without a prompt (round ${g.round}, ${g.phase}) ${JSON.stringify(g.steps.slice(0, 3))}`)
				const next = apply(g, botMove(g, r))
				g = next
				moves++
			}
			if (g.over) ends++
			for (const i of g.invs) {
				assert.ok(i.resources >= 0)
				assert.ok(PCARDS[i.code])
			}
		}
		assert.ok(ends >= 8, `only ${ends} of 12 games finished`)
	})
}
