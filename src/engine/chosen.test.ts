// Chosen of Zburamoarte, the Children of Blood reward, in the other campaigns.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CHOSEN, CHOSEN_FED, INVESTIGATORS, PCARDS } from '../data/data'
import { check, pool, starterDeck } from '../data/decks'
import { loadRewards, newCobLog, saveCobLog } from '../store'
import { bring, rand, reveal, settle, step, titleOf, toTurn } from './cobtest'
import { botMove } from './bot'
import { abilityOptions, apply, bloodOn, inBag, newGame, skillValue, weaknessPool, type Game } from './engine'

const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
const blood = (g: Game) => inBag(g, 'blood') + (g.chosen?.sealed ?? 0)
function start(o: { players?: number; seed?: number; scenario?: Game['scenario']; owners?: number[]; difficulty?: 'easy' | 'standard' | 'hard' | 'expert' } = {}) {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c, k) => ({ code: c.code, deck: [...starterDeck(c, weaknessPool()[0], 1), ...((o.owners ?? [0]).includes(k) ? [CHOSEN] : [])] })),
		difficulty: o.difficulty ?? 'standard', seed: o.seed ?? 5, scenario: o.scenario ?? 'the_pit_of_despair',
	})
}
const face = (g: Game) => g.invs[g.chosen!.owner].play.find((c) => c.code === CHOSEN || c.code === CHOSEN_FED)!
/** A Willpower test with exactly these tokens in the bag. */
function tested(g: Game, bag: string[], base = 3, inv = 0) {
	g = step(g, { k: 'test', inv, skill: 'w', diff: 3, kind: 'other', label: 'Test', onWin: [], onFail: [] } as never)
	while (g.prompt && !['commit', 'turn'].includes(g.prompt.kind)) g = apply(g, { t: 'continue' })
	assert.equal(g.prompt?.kind, 'commit')
	return reveal(g, bag, base)
}

test('it starts in play, unfed, with 5 blood tokens in the bag; one copy only; Children of Blood leaves it in the box', () => {
	const g = start({ players: 3, owners: [1, 2] })
	assert.deepEqual(g.chosen, { owner: 1, sealed: 0 })
	assert.equal(inBag(g, 'blood'), 5)
	assert.equal(face(g).code, CHOSEN)
	assert.ok(!g.invs[2].play.some((c) => c.code === CHOSEN))
	const c = start({ scenario: 'river_of_blood' })
	assert.equal(c.chosen, undefined)
	assert.ok(!c.invs[0].play.some((x) => x.code === CHOSEN))
	assert.equal(start({ owners: [] }).chosen, undefined)
	assert.equal(inBag(start({ owners: [] }), 'blood'), 0)
})

test('each blood token is −1 and reveals another; after the test all are sealed on the owner, even on a success; the card flips', () => {
	let g = toTurn(start({ players: 2, owners: [1] }))
	const [w, a] = [skillValue(g, g.invs[1], 'c'), skillValue(g, g.invs[1], 'a')]
	// the first investigator takes the test, the second carries the card
	g = tested(g, ['blood', 'blood', 'blood', 'blood', '0'].reverse(), 10)
	const n = g.test!.seen!.filter((x) => x === 'blood').length
	assert.equal(g.test!.seen!.at(-1), '0')
	assert.equal(g.test!.tokenValue, -n)
	assert.ok(g.test!.success)
	// only blood in the bag: the chain ends when it is empty (more than 3 may be sealed: no campaign limit)
	let h = tested(toTurn(start({ players: 2, owners: [1] })), ['blood', 'blood', 'blood', 'blood', 'blood'], 10)
	assert.equal(h.test!.tokenValue, -5)
	h = settle(h)
	assert.equal(bloodOn(h, h.invs[1]), 5)
	assert.equal(bloodOn(h, h.invs[0]), 0)
	assert.equal(inBag(h, 'blood'), 0)
	assert.equal(face(h).code, CHOSEN_FED)
	assert.equal(skillValue(h, h.invs[1], 'c'), w + 1)
	assert.equal(skillValue(h, h.invs[1], 'a'), a + 1)
})

test('Compelled to Feed: exhaust, release 1, 1 damage to an enemy here and heal 1; without blood it flips back', () => {
	let g = toTurn(start())
	const uid = face(g).uid
	g = structuredClone(g)
	g.chosen!.sealed = 1
	g.bag.splice(g.bag.indexOf('blood'), 1)
	face(g).code = CHOSEN_FED
	g.invs[0].damage = 2
	const ok = (x: Game) => abilityOptions(x, x.invs[0], 'turn').find((o) => o.uid === uid)?.ok
	const at = g.invs[0].loc!
	g = bring(bring(g, '01159', at), '01159', at)
	const foes = g.enemies.slice(-2)
	assert.equal(ok(g), true)
	g = apply(g, { t: 'ability', uid, ab: 0 })
	assert.match(titleOf(g)!, /feed on which enemy/)
	if (g.prompt?.kind === 'choose') for (const o of g.prompt.options) assert.ok(o.code, 'the enemies’ cards are the choices')
	const was = foes[1].damage
	g = settle(apply(g, { t: 'choose', id: String(foes[1].uid) }))
	const hit = g.enemies.find((e) => e.uid === foes[1].uid)
	assert.ok(!hit || hit.damage === was + 1)
	assert.equal(g.enemies.find((e) => e.uid === foes[0].uid)!.damage, 0)
	assert.equal(g.invs[0].damage, 1)
	assert.equal(g.chosen!.sealed, 0)
	assert.equal(blood(g), 5)
	assert.equal(face(g).code, CHOSEN)
	assert.ok(face(g).exhausted)
	// nothing to feed on and nothing to heal: not offered
	const h = toTurn(start())
	h.chosen!.sealed = 2
	face(h).code = CHOSEN_FED
	h.enemies = []
	assert.equal(abilityOptions(h, h.invs[0], 'turn').find((o) => o.uid === face(h).uid)?.ok, false)
})

test('later tokens of a chain keep their effects, and an auto-fail at the end of it still fails', () => {
	let g = toTurn(start())
	for (let k = 0; k < 20; k++) {
		const h = tested(g, ['blood', 'auto_fail'], 10)
		if (h.test!.seen![0] !== 'blood') { g = { ...g, seed: g.seed + 1 }; continue }
		assert.deepEqual(h.test!.seen, ['blood', 'auto_fail'])
		assert.equal(h.test!.success, false)
		return
	}
	assert.fail('no blood token first in 20 tries')
})

test('the owner is out of the game: the sealed tokens go back into the bag, and later ones are sealed on nobody', () => {
	let g = toTurn(start({ players: 2, owners: [1] }))
	g = settle(tested(g, ['blood', 'blood', '0'], 10))
	g = structuredClone(g)
	g.invs[1].damage = 90
	g = settle(step(g, { k: 'damage', inv: 1, dmg: 1, hor: 0, direct: true, src: 'Test' }))
	assert.ok(g.invs[1].defeated)
	assert.equal(g.chosen!.sealed, 0)
	g = settle(tested(g, ['blood', '0'], 10))
	assert.equal(g.chosen!.sealed, 0)
})

test('a reward for the deck builder: free, one per deck, only once earned, kept when a new campaign starts', () => {
	const inv = INVESTIGATORS.find((c) => c.name === 'Roland Banks')!
	const has = (r: string[]) => pool(inv, {}, r).some((c) => c.code === CHOSEN)
	assert.ok(PCARDS[CHOSEN].permanent && !has([]) && has([CHOSEN]))
	const deck = starterDeck(inv, weaknessPool()[0], 1)
	assert.deepEqual(check(inv, [...deck, CHOSEN]).errors, check(inv, deck).errors)
	assert.equal(check(inv, [...deck, CHOSEN, CHOSEN]).ok, false)
	const store = new Map<string, string>()
	const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
	Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } })
	try {
		assert.deepEqual(loadRewards(), [])
		// a campaign won before this reward worked: only its log says so
		store.set('ark.cob', JSON.stringify({ ...newCobLog([inv.code], [[]], 'standard', 1), flags: ['earned_chosen_of_zburamoarte'] }))
		assert.deepEqual(loadRewards(), [CHOSEN])
		saveCobLog(newCobLog([inv.code], [[]], 'standard', 2))
		assert.deepEqual(loadRewards(), [CHOSEN], 'a new campaign wrote over the log')
		assert.deepEqual(loadRewards('cob'), [], 'not for Children of Blood itself')
	} finally {
		if (was) Object.defineProperty(globalThis, 'localStorage', was)
		else delete (globalThis as { localStorage?: unknown }).localStorage
	}
})

test('the bot plays every other scenario with it: 5 blood tokens all the way', () => {
	const all = ['the_pit_of_despair', 'the_vanishing_of_elina_harper', 'in_too_deep', 'devil_reef', 'horror_in_high_gear', 'a_light_in_the_fog', 'the_lair_of_dagon', 'into_the_maelstrom', 'fhv_prologue', 'written_in_rock', 'the_twisted_hollow', 'hemlock_house', 'the_longest_night', 'the_silent_heath', 'the_final_evening', 'traces_to_nowhere', 'one_last_job'] as const
	let fed = 0
	all.forEach((scenario, k) => {
		let g = start({ scenario, players: 1 + (k % 2), seed: 40 + k, difficulty: k % 3 ? 'standard' : 'hard' })
		const r = rand(40 + k)
		for (let n = 0; !g.over && n < 5000; n++) {
			const next = apply(g, botMove(g, r))
			g = next === g && g.prompt?.kind === 'turn' ? apply(g, { t: 'endTurn' }) : next
			if (g.over || !g.chosen) break
			assert.equal(blood(g), 5, scenario)
			if (g.chosen.sealed) fed++
			// choosing whom to feed on: it flips afterwards
			if (g.prompt?.kind === 'choose' && g.prompt.then === 'chosenBite') continue
			assert.equal(face(g)?.code ?? CHOSEN, g.chosen.sealed ? CHOSEN_FED : CHOSEN, scenario)
		}
		assert.ok(g.over, scenario)
	})
	assert.ok(fed > 0)
})
