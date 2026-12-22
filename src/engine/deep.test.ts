// In Too Deep (The Innsmouth Conspiracy, Scenario III): the flooded town, barriers, keys and flashbacks, the agenda's
// tide, the encounter cards, the chaos tokens and the resolution.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import {
	apply,
	barriersAround,
	barriersBetween,
	DEEP,
	deepOpen,
	enemyHp,
	enemyStat,
	locAbilities,
	newGame,
	shroud,
	tokenValue,
	weaknessPool,
	type Game,
	type Step,
} from './engine'
import { botMove } from './bot'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}
const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
function fresh(o: { players?: number; seed?: number; flags?: string[]; memories?: string[]; difficulty?: 'easy' | 'standard' | 'hard' | 'expert' } = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c, k) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[0], 1) })),
		difficulty: o.difficulty ?? 'standard',
		seed: o.seed ?? 5,
		scenario: 'in_too_deep',
		tic: { memories: o.memories ?? [], flags: o.flags ?? [] },
	})
}
function toTurn(g: Game): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && n++ < 100) {
		if (g.prompt.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else if (g.prompt.kind === 'pickInv') g = apply(g, { t: 'pickInv', inv: g.prompt.options[0] })
		else if (g.prompt.kind === 'notice' || g.prompt.kind === 'manual' || g.prompt.kind === 'result') g = apply(g, { t: 'continue' })
		else break
	}
	return g
}
const mk = (o: Parameters<typeof fresh>[0] = {}) => toTurn(fresh(o))
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code)!
function step(g: Game, s: Step): Game {
	const x = structuredClone(g)
	x.prompt = null
	x.steps.unshift(s)
	return apply(x, { t: 'tool', inv: 0, what: 'action', delta: 0 })
}
function settle(g: Game, pass = true): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && g.prompt.kind !== 'choose' && !g.over && n++ < 60) {
		if (g.prompt.kind === 'commit') {
			const x = structuredClone(g)
			x.test!.bonus += pass ? 20 : -20
			g = apply(x, { t: 'reveal' })
		} else g = apply(g, { t: 'continue' })
	}
	return g
}
/** Put investigator 0 at a location (revealed) and give back the game. */
function put(g: Game, code: string, k = 0): Game {
	g = structuredClone(g)
	const l = at(g, code)
	l.revealed = true
	g.invs[k].loc = l.id
	return g
}

test('setup: 15 streets in the guide’s grid with 24 barriers, Desolate Coastline, floods and 33 encounter cards', () => {
	const g = mk({ players: 2 })
	assert.equal(g.locs.length, 15)
	assert.equal(Object.values(g.deep!.barriers).reduce((a, b) => a + b, 0), 24)
	const coast = at(g, DEEP.coastline)
	assert.ok(coast.revealed && coast.x === 4 && coast.y === 2)
	assert.ok(g.invs.every((i) => i.loc === coast.id))
	assert.equal(at(g, DEEP.station).x, 0)
	assert.equal(barriersBetween(g, at(g, DEEP.station).id, at(g, DEEP.order).id), 4)
	assert.equal(barriersBetween(g, at(g, DEEP.slums).id, coast.id), 2)
	assert.ok(deepOpen(g, coast.id, at(g, DEEP.harbour).id))
	for (const c of [DEEP.water, DEEP.harbour, DEEP.coastline]) assert.equal(at(g, c).flood, 1)
	assert.equal(g.encDeck.length + g.encDiscard.length, 33)
	assert.ok(g.setAside.includes(DEEP.shoggoth) && g.setAside.includes(DEEP.mob))
	assert.equal(g.keysAside.down.length, 7)
})

test('the black key waits at the circled hideout; suspects out for blood are in play', () => {
	const g = mk({ flags: ['hideout:innsmouth_jail', 'burnham_out_for_blood'] })
	assert.deepEqual(at(g, DEEP.jail).keys, ['black'])
	assert.equal(g.keysAside.down.length, 6)
	const b = g.enemies.find((e) => e.code === '07078')!
	assert.equal(b.loc, at(g, DEEP.grocery).id)
	assert.ok(!b.clues)
})

test('barriers block movement; the act clears them for 1 per investigator + 1 clues', () => {
	let g = mk()
	g = put(g, DEEP.coastline)
	const slums = at(g, DEEP.slums)
	assert.equal(apply(g, { t: 'move', loc: slums.id }).log.length, g.log.length, 'blocked')
	g.invs[0].clues = 2
	const ab = locAbilities(g, g.invs[0]).find((a) => a.what === 'actClear')
	assert.ok(ab)
	g = apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'actClear' })
	g = settle(g)
	assert.equal(g.invs[0].clues, 0)
	assert.equal(barriersBetween(g, slums.id, at(g, DEEP.coastline).id), 1)
})

test('revealing a keyed street places a facedown key; Innsmouth Square wakes the Shoggoth', () => {
	let g = mk()
	g = step(g, { k: 'revealLoc', loc: at(g, DEEP.gilman).id })
	assert.deepEqual(at(g, DEEP.gilman).keys, ['?'])
	g = settle(g)
	g = step(g, { k: 'revealLoc', loc: at(g, DEEP.square).id })
	g = settle(g)
	const s = g.enemies.find((e) => e.code === DEEP.shoggoth)!
	assert.ok(s && s.exhausted && s.loc === at(g, DEEP.square).id)
	assert.equal(enemyHp(g, s), 4 + 2)
})

test('Shoreward Slums: take 1 damage to remove a barrier (Parley)', () => {
	let g = put(mk(), DEEP.slums)
	const before = barriersAround(g, at(g, DEEP.slums).id)
	g = apply(g, { t: 'loc', loc: at(g, DEEP.slums).id, what: 'slums' })
	g = settle(g)
	if (g.prompt?.kind === 'choose') g = settle(apply(g, { t: 'choose', id: (g.prompt as { options: { id: string }[] }).options[0].id }))
	assert.equal(g.invs[0].damage, 1)
	assert.equal(barriersAround(g, at(g, DEEP.slums).id), before - 1)
})

test('Furtive Locals: no parley at the locations', () => {
	let g = put(mk(), DEEP.slums)
	g.deep!.furtive = 1
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'slums'))
})

test('First National Grocery puts a barrier behind you; Fish Street Bridge gets +1 shroud per barrier', () => {
	let g = put(mk(), DEEP.gilman)
	const gro = at(g, DEEP.grocery)
	gro.revealed = true
	assert.ok(deepOpen(g, at(g, DEEP.gilman).id, gro.id))
	g = apply(g, { t: 'move', loc: gro.id })
	g = settle(g)
	assert.equal(barriersBetween(g, at(g, DEEP.gilman).id, gro.id), 1)
	const br = at(g, DEEP.bridge)
	br.revealed = true
	assert.equal(shroud(g, br), 1 + barriersAround(g, br.id))
})

test('chaos tokens: skull counts the locations to the east; elder thing the barriers around you; the cultist pushes you east', () => {
	let g = put(mk(), DEEP.bookshop)
	assert.equal(tokenValue(g, 'skull', g.invs[0]).v, -4)
	assert.equal(tokenValue(g, 'elder_thing', g.invs[0]).v, -barriersAround(g, at(g, DEEP.bookshop).id))
	const h = put(mk({ difficulty: 'hard' }), DEEP.bookshop)
	assert.equal(tokenValue(h, 'skull', h.invs[0]).v, -8)
	g = step(g, { k: 'deepPushEast', inv: 0, keys: false })
	g = settle(g)
	assert.equal(g.invs[0].loc, at(g, DEEP.grocery).id, 'ignoring the barriers')
})

test('Pulled Back: on a failure you are dragged east and drop your keys', () => {
	let g = put(mk(), DEEP.square)
	g.invs[0].keys = ['red', 'blue']
	g = step(g, { k: 'deepPushEast', inv: 0, keys: true })
	g = settle(g)
	const br = at(g, DEEP.bridge)
	assert.equal(g.invs[0].loc, br.id)
	assert.equal(g.invs[0].keys.length, 0)
	assert.equal(br.keys.length, 2)
})

test('Inundated: a barrier on each open way out of your location (never at Desolate Coastline)', () => {
	let g = put(mk(), DEEP.harbour)
	const h = at(g, DEEP.harbour).id
	g.encDeck.unshift(DEEP.inundated)
	g = step(g, { k: 'mythosDraw', inv: 0 })
	g = settle(g)
	assert.equal(barriersBetween(g, h, at(g, DEEP.water).id), 1)
	assert.equal(barriersBetween(g, h, at(g, DEEP.coastline).id), 0)
})

test('the flashbacks: 2 keys at Innsmouth Square bring Joe Sargent (3 tickets)', () => {
	let g = put(mk(), DEEP.square)
	g.invs[0].keys = ['red', 'green']
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'fb5'))
	g = apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'fb5' })
	g = settle(g)
	const joe = g.invs[0].play.find((c) => c.code === DEEP.joe)!
	assert.ok(joe)
	assert.equal(joe.uses, 3)
	assert.ok(g.deep!.memories.includes('a deal with Joe Sargent'))
})

test('Flashback VII adds a +1 token for the campaign; Flashback VIII removes a token', () => {
	let g = put(mk(), DEEP.sawbone)
	g.invs[0].keys = ['red', 'green', 'blue', 'yellow', 'purple', 'white', 'black']
	g = apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'fb7' })
	g = settle(g)
	assert.ok(g.deep!.added.includes('+1'))
	g = put(g, DEEP.jail)
	g.prompt = { kind: 'turn', inv: 0 }
	g = apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'fb8' })
	g = settle(g)
	assert.equal(g.prompt?.kind, 'choose')
	const n = g.bag.filter((t) => t === 'tablet').length
	g = apply(g, { t: 'choose', id: 'tablet' })
	assert.equal(g.bag.filter((t) => t === 'tablet').length, n - 1)
	assert.deepEqual(g.deep!.removed, ['tablet'])
	assert.ok(g.deep!.memories.includes('a jailbreak'))
})

test('Ravager from the Deep is stronger in the flood; the Angry Mob arrives at agenda 2b with a key', () => {
	let g = mk()
	g = structuredClone(g)
	const h = at(g, DEEP.harbour)
	g.enemies.push({ uid: 900, code: DEEP.ravager, damage: 0, doom: 0, exhausted: false, engaged: null, loc: h.id, keys: [] })
	assert.equal(enemyStat(g, g.enemies.find((e) => e.uid === 900)!, 'fight'), 2 + 1)
	g.agenda.doom = 6
	g = settle(step(g, { k: 'checkDoom' }))
	assert.equal(g.agenda.stage, 2)
	assert.equal(at(g, DEEP.coastline).flood, 2, 'Coastal locations flood')
	assert.ok([...g.encDeck, ...g.encDiscard].filter((c) => c === DEEP.ravager).length === 2)
	g.agenda.doom = 5
	g = settle(step(g, { k: 'checkDoom' }))
	const mob = g.enemies.find((e) => e.code === DEEP.mob)!
	assert.ok(mob && mob.loc === at(g, DEEP.square).id && mob.keys.length === 1)
})

test('ending a turn in deep water hurts (more as the agenda advances)', () => {
	let g = put(mk(), DEEP.coastline)
	at(g, DEEP.coastline).flood = 2
	g = settle(apply(g, { t: 'endTurn' }))
	assert.ok(g.log.some((l) => /takes 1 damage \(Barricaded Streets\)/.test(l)))
})

test('escaping at the Railroad Station: R1, made it safely to their vehicles (+2 experience)', () => {
	let g = put(mk(), DEEP.station)
	g = apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'resign' })
	g = settle(g)
	assert.ok(g.over)
	assert.equal(g.over!.resolution, 'R1')
	assert.deepEqual(g.over!.chain, ['R1'])
	assert.ok(g.over!.log!.includes('#made_it_safely_to_their_vehicles'))
	assert.ok(g.over!.xp >= 2)
})

test('Rage of the Deep: Innsmouth is consumed; everyone left is defeated with 1 physical trauma', () => {
	let g = mk()
	g = structuredClone(g)
	g.agenda.stage = 4
	g.agenda.doom = 3
	g = settle(step(g, { k: 'checkDoom' }))
	assert.ok(g.over)
	assert.deepEqual(g.over!.chain, ['no_resolution_defeated', 'R1'])
	assert.ok(g.over!.log!.includes('#innsmouth_was_consumed_by_the_rising_tide'))
	assert.ok(!g.over!.log!.includes('#made_it_safely_to_their_vehicles'))
	assert.ok(g.over!.trauma[0].physical >= 1)
})

test('the bot plays whole games to the end (1–4 players)', () => {
	for (let seed = 1; seed <= 5; seed++)
		for (const players of [1, 2, 3, 4]) {
			let g = fresh({ players, seed: seed * 11 + players, flags: seed % 2 ? ['hideout:order_of_dagon', 'little_out_for_blood'] : [], difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[seed % 4] })
			const r = rand(seed * 31 + players)
			let n = 0
			while (!g.over && n++ < 9000) g = apply(g, botMove(g, r))
			assert.ok(g.over, `${players} players, seed ${seed}: the game ends (${n} moves, round ${g.round})`)
			assert.equal(g.over!.resolution, 'R1')
		}
})

test('Joe Sargent leaves the game when he leaves play; Undertow can be fought off by discarding a card', () => {
	let g = structuredClone(mk())
	g.invs[0].play.push({ uid: 9001, code: DEEP.joe, owner: 0, exhausted: false, damage: 0, horror: 0, uses: 3, useKind: 'tickets', doom: 0, clues: 0 })
	const gone = apply(g, { t: 'toolCard', inv: 0, uid: 9001, what: 'discard' } as never)
	assert.ok(!gone.invs[0].play.some((c) => c.code === DEEP.joe))
	assert.ok(!gone.invs[0].discard.some((c) => c.code === DEEP.joe), 'not into your discard pile')
	g.invs[0].threat.push({ uid: 9002, code: '07091' } as never)
	const hand = g.invs[0].hand.length
	const actions = g.invs[0].actions
	g = apply(g, { t: 'threat', uid: 9002 } as never)
	assert.equal(g.prompt?.kind, 'pickHand')
	g = apply(g, { t: 'pickHand', uids: [g.invs[0].hand[0].uid] })
	assert.equal(g.invs[0].hand.length, hand - 1)
	assert.equal(g.invs[0].actions, actions, 'no action spent')
	assert.ok(g.prompt?.kind === 'choose' && g.prompt.then === 'undertowTest')
})
