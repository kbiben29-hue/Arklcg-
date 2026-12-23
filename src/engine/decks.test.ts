// Decks come through every Innsmouth scenario whole: what the campaign log keeps is the deck each investigator came with.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS, PCARDS, TIC_STORY } from '../data/data'
import { starterDeck } from '../data/decks'
import { deckCodes } from '../store'
import { botMove } from './bot'
import { apply, newGame, weaknessPool, type Game } from './engine'

const two = ['Roland Banks', 'Wendy Adams'].map((n) => INVESTIGATORS.find((c) => c.name === n)!)
const enemies = weaknessPool().filter((c) => (PCARDS[c].type as string) === 'enemy')
const whole = (d: string[]) => d.filter((c) => PCARDS[c] && !TIC_STORY.includes(c)).sort()
const rand = (s: number) => () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
const make = (scenario: Game['scenario'], seed: number) =>
	newGame({ investigators: two.map((x, k) => ({ code: x.code, deck: starterDeck(x, enemies[(seed + k) % enemies.length], seed) })), difficulty: 'standard', seed, scenario, tic: { memories: [], flags: [] } })

test('every Innsmouth scenario gives the decks back whole, weakness enemies included', () => {
	for (const s of ['the_pit_of_despair', 'the_vanishing_of_elina_harper', 'in_too_deep', 'devil_reef', 'horror_in_high_gear', 'a_light_in_the_fog', 'the_lair_of_dagon', 'into_the_maelstrom'] as const)
		for (let seed = 1; seed < 5; seed++) {
			let g = make(s, seed)
			const before = g.invs.map((i) => whole(i.start!))
			const r = rand(seed)
			let n = 0
			while (!g.over && n++ < 9000) g = apply(g, botMove(g, r))
			assert.ok(g.over, `${s} ends`)
			assert.deepEqual(g.invs.map((i) => deckCodes(i).sort()), before, s)
		}
})

test('a weakness enemy goes to its owner’s discard pile, whoever defeats it', () => {
	const g = make('the_pit_of_despair', 3)
	const i = g.invs[0]
	const pile = i.deck.some((c) => enemies.includes(c.code)) ? i.deck : i.hand
	const c = pile.splice(pile.findIndex((x) => enemies.includes(x.code)), 1)[0]
	g.enemies.push({ uid: c.uid, code: c.code, damage: 0, doom: 0, exhausted: false, engaged: 0, loc: i.loc, keys: [], owner: 0 })
	g.prompt = null
	g.steps.unshift({ k: 'hitEnemy', enemy: c.uid, inv: 1, n: 20 })
	const x = apply(g, { t: 'tool', inv: 0, what: 'action', delta: 0 })
	assert.ok(x.invs[0].discard.some((d) => d.uid === c.uid) && !x.invs[1].discard.some((d) => d.uid === c.uid))
})
