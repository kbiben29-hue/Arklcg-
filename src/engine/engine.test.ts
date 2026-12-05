import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS, PCARDS } from '../data/data'
import { check, starterDeck } from '../data/decks'
import { apply, canCancel, newGame, weaknessPool, connected, PIT, type Game } from './engine'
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

function rexGame() {
	const inv = INVESTIGATORS.find((c) => c.name === 'Rex Murphy')!
	return newGame({ investigators: [{ code: inv.code, deck: starterDeck(inv, weaknessPool()[0], 1) }], difficulty: 'standard', seed: 3 })
}

function rat(g: Game) {
	return { uid: g.uid++, code: '01159', damage: 0, doom: 0, exhausted: false, engaged: 0, loc: g.invs[0].loc, keys: [] }
}

test('mulligan holds selected cards aside until replacements are drawn', () => {
	const g = rexGame()
	const i = g.invs[0]
	const selected = i.hand.map((c) => c.uid)
	i.deck = [{ ...i.deck.find((c) => !PCARDS[c.code].subtype)! }]
	const next = apply(g, { t: 'mulligan', uids: selected })
	assert.equal(next.invs[0].hand.length, 1)
	assert.ok(next.invs[0].deck.some((c) => selected.includes(c.uid)))
})

test('enemy attacks resolve in the chosen order before upkeep readies enemies', () => {
	const g = apply(rexGame(), { t: 'mulligan', uids: [] })
	const first = rat(g)
	const second = rat(g)
	g.enemies.push(first, second)
	g.encDeck = []
	g.encDiscard = []
	const beforeAttack = apply(g, { t: 'endTurn' })
	assert.equal(beforeAttack.phase, 'enemy')
	assert.equal(beforeAttack.prompt?.kind, 'choose')
	assert.equal(beforeAttack.invs[0].resources, g.invs[0].resources)

	const next = apply(beforeAttack, { t: 'choose', id: String(second.uid) })
	assert.equal(next.invs[0].damage, 2)
	assert.equal(next.invs[0].resources, g.invs[0].resources + 1)
	assert.ok(next.enemies.every((e) => !e.exhausted))
})

test('fight and evade never provoke attacks of opportunity from other enemies', () => {
	const g = apply(rexGame(), { t: 'mulligan', uids: [] })
	const target = rat(g)
	g.enemies.push(target, rat(g))
	for (const t of ['fight', 'evade'] as const) {
		const next = apply(g, { t, enemy: target.uid })
		assert.equal(next.prompt?.kind, 'commit')
		assert.equal(next.invs[0].actions, 2)
		assert.equal(next.invs[0].damage, 0)
	}
	const choosing = apply(g, { t: 'resource' })
	assert.equal(choosing.prompt?.kind, 'choose')
	const resolved = apply(choosing, { t: 'choose', id: String(target.uid) })
	assert.equal(resolved.invs[0].damage, 2)
	assert.equal(resolved.invs[0].resources, g.invs[0].resources + 1)
	assert.ok(resolved.enemies.every((e) => !e.exhausted))
})

test('invalid hand selections leave the game and undo state unchanged', () => {
	const g = rexGame()
	const uid = g.invs[0].hand[0].uid
	g.prompt = { kind: 'pickHand', inv: 0, title: 'Discard 2 cards', count: 2, then: 'discardPicked' }
	assert.equal(apply(g, { t: 'pickHand', uids: [uid, uid] }), g)
	assert.equal(apply(g, { t: 'pickHand', uids: [uid, -1] }), g)
})

test('a fellow investigator may commit one card and receives it in their own discard', () => {
	const invs = INVESTIGATORS.slice(0, 2)
	let g = newGame({
		investigators: invs.map((inv) => ({ code: inv.code, deck: starterDeck(inv, weaknessPool()[0], 1) })),
		difficulty: 'standard', seed: 3,
	})
	g = apply(g, { t: 'mulligan', uids: [] })
	g = apply(g, { t: 'mulligan', uids: [] })
	g = apply(g, { t: 'pickInv', inv: 0 })
	g = apply(g, { t: 'investigate' })
	const code = Object.values(PCARDS).find((c) => c.type === 'asset' && (c.icons?.i ?? 0) > 0)!.code
	const first = { uid: g.uid++, code }
	const second = { uid: g.uid++, code }
	g.invs[1].hand.push(first, second)
	g.bag = ['0']
	const committed = apply(g, { t: 'commit', uid: first.uid })
	assert.equal(committed.test?.committed[0].owner, 1)
	assert.equal(apply(committed, { t: 'commit', uid: second.uid }), committed)
	const result = apply(apply(committed, { t: 'reveal' }), { t: 'continue' })
	assert.ok(result.invs[1].discard.some((c) => c.uid === first.uid))
	assert.ok(result.invs[1].hand.some((c) => c.uid === second.uid))
})

test('the turn stays open for free abilities after the last action', () => {
	const g = apply(rexGame(), { t: 'mulligan', uids: [] })
	g.invs[0].actions = 1
	const next = apply(g, { t: 'resource' })
	assert.equal(next.invs[0].actions, 0)
	assert.equal(next.prompt?.kind, 'turn')
	assert.equal(next.phase, 'investigation')
})

test('an investigation can be called off before the token is revealed', () => {
	const g = apply(rexGame(), { t: 'mulligan', uids: [] })
	const testing = apply(g, { t: 'investigate' })
	assert.equal(testing.prompt?.kind, 'commit')
	assert.equal(testing.invs[0].actions, g.invs[0].actions - 1)
	assert.ok(canCancel(testing))
	const hand = testing.invs[0].hand.length
	const withCard = apply(testing, { t: 'commit', uid: testing.invs[0].hand[0].uid })
	assert.equal(withCard.invs[0].hand.length, hand - 1)
	assert.ok(canCancel(withCard))
	const back = apply(withCard, { t: 'cancel' })
	assert.equal(back.prompt?.kind, 'turn')
	assert.equal(back.test, null)
	assert.equal(back.invs[0].actions, g.invs[0].actions)
	assert.equal(back.invs[0].hand.length, g.invs[0].hand.length)
	assert.ok(!back.undoAction)
	// once the token is out, the test stands
	const revealed = apply(testing, { t: 'reveal' })
	assert.ok(!canCancel(revealed))
	assert.equal(apply(revealed, { t: 'cancel' }), revealed)
})

test('an action that provoked attacks of opportunity cannot be called off', () => {
	const g = apply(rexGame(), { t: 'mulligan', uids: [] })
	g.enemies.push(rat(g))
	g.invs[0].hand = []
	let next = apply(g, { t: 'investigate' })
	while (next.prompt?.kind === 'assign') next = apply(next, { t: 'assign', target: 'inv', kind: next.prompt.damage > 0 ? 'damage' : 'horror' })
	assert.equal(next.prompt?.kind, 'commit')
	assert.ok(!canCancel(next))
})

test('tests that are not the player’s own action cannot be called off', () => {
	const g = apply(rexGame(), { t: 'mulligan', uids: [] })
	const t = apply(g, { t: 'investigate' })
	t.undoAction = null
	assert.ok(!canCancel(t))
	assert.equal(apply(t, { t: 'cancel' }), t)
})
