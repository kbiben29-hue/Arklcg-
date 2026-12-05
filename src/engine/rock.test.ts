// Written in Rock (The Feast of Hemlock Vale, Day 1): setup, scraps, the Control Station, the rail maze and the Mine Cart.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS, PCARDS } from '../data/data'
import { starterDeck } from '../data/decks'
import { apply, canShift, connected, emptySpaces, locAbilities, locAt, newGame, parleyOptions, railsOf, ROCK, tokenValue, VALE, weaknessPool, type Game, type Step } from './engine'
import { botMove } from './bot'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}
const roland = INVESTIGATORS.find((c) => c.name === 'Roland Banks')!
const deckOf = (c = roland, seed = 1) => starterDeck(c, weaknessPool()[0], seed)

function mk(players = 1, seed = 4, carry = true): Game {
	const invs = Array.from({ length: players }, (_, k) => INVESTIGATORS[(k * 17 + 3) % INVESTIGATORS.length])
	invs[0] = roland
	return newGame({
		investigators: invs.map((c) => ({ code: c.code, deck: deckOf(c) })),
		difficulty: 'standard',
		seed,
		scenario: 'written_in_rock',
		carry: carry ? invs.map(() => ({ hand: [], resources: 9, clues: 3 })) : undefined,
		vale: { rel: { simeon: 1 }, added: ['tablet', 'auto_fail'], why: 'work' },
	})
}
/** Answer everything but turns with the bot (notices, tests…), until it's someone's turn. */
function toTurn(g: Game, r = rand(1)): Game {
	let n = 0
	while (!g.over && g.prompt?.kind !== 'turn' && n++ < 400) g = apply(g, botMove(g, r))
	return g
}
/** Run engine steps directly (the test pretends a notice is open, then continues). */
function runSteps(g: Game, ...steps: Step[]): Game {
	const x = structuredClone(g)
	x.steps.unshift(...steps)
	x.prompt = { kind: 'notice', title: 'test', style: 'phase' }
	return apply(x, { t: 'continue' })
}
/** Everyone walks into the Control Station; end turns until the Mine Cart is placed. */
function toActTwo(g0: Game, r = rand(2)): Game {
	let g = structuredClone(g0)
	const st = g.locs.find((l) => l.code === ROCK.station)!
	st.revealed = true
	for (const i of g.invs) i.loc = st.id
	let n = 0
	while (!g.rock!.cart && !g.over && n++ < 600) g = apply(g, g.prompt?.kind === 'turn' ? { t: 'endTurn' } : botMove(g, r))
	return g
}

test('Written in Rock: setup puts four caves and the Control Station in a row, with a scrap on each', () => {
	const g = mk(2)
	assert.equal(g.campaign, 'fhv')
	assert.equal(g.locs.length, 5)
	assert.deepEqual(g.locs.map((l) => l.x).sort(), [1, 2, 3, 4, 5])
	assert.ok(g.locs.slice(0, 4).every((l) => l.code !== ROCK.station))
	assert.equal(locAt(g, 5, 0)!.code, ROCK.station)
	assert.ok(g.locs.every((l) => l.scrap === 1))
	assert.ok(locAt(g, 1, 0)!.revealed && !locAt(g, 5, 0)!.revealed)
	assert.ok(g.invs.every((i) => i.loc === locAt(g, 1, 0)!.id))
	assert.deepEqual(g.vale!.residents, [{ code: VALE.river, loc: locAt(g, 3, 0)!.id }])
	assert.ok(g.setAside.includes(VALE.simeon) && g.setAside.includes(ROCK.cart) && g.setAside.includes(ROCK.shard))
	assert.equal(g.encDeck.length, 20)
	assert.ok(!g.encDeck.includes(ROCK.hybrid) && g.setAside.filter((c) => c === ROCK.hybrid).length === 3)
	assert.ok(!g.encDeck.includes(ROCK.beast) && !g.setAside.includes(ROCK.beast), 'no Subterranean Beast by day')
	assert.ok(g.bag.includes('tablet') && g.bag.includes('auto_fail'))
	assert.equal(g.vale!.rel.simeon, 1)
})

test('Written in Rock: what the prelude kept is the opening hand (no mulligan), resources up to 5', () => {
	const deck = deckOf().filter((c) => !PCARDS[c]?.permanent)
	const assets = deck.slice(4).filter((c) => PCARDS[c]?.type === 'asset' && !deck.slice(0, 4).includes(c))
	const g = newGame({
		investigators: [{ code: roland.code, deck }],
		difficulty: 'easy',
		seed: 2,
		scenario: 'written_in_rock',
		carry: [{ hand: deck.slice(0, 4), asset: assets[0], resources: 8, clues: 2 }],
	})
	const i = g.invs[0]
	assert.equal(i.hand.length, 4)
	assert.ok(i.play.some((c) => c.code === assets[0]))
	assert.equal(i.resources, 5)
	assert.equal(i.clues, 2)
	assert.equal(i.deck.length + i.hand.length + i.play.length, deck.length)
	const t = toTurn(g)
	assert.equal(t.prompt?.kind, 'turn', 'no mulligan')
})

test('Written in Rock: entering the Control Station costs 2 clues per investigator from those next to it', () => {
	let g = toTurn(mk(1))
	g = structuredClone(g)
	const i = g.invs[0]
	const four = locAt(g, 4, 0)!
	const st = locAt(g, 5, 0)!
	four.revealed = true
	i.loc = four.id
	i.clues = 1
	assert.equal(apply(g, { t: 'move', loc: st.id }), g, 'not enough clues')
	i.clues = 3
	const after = toTurn(apply(g, { t: 'move', loc: st.id }))
	assert.equal(after.invs[0].loc, st.id)
	assert.equal(after.invs[0].clues, 1)
	assert.ok(after.locs.find((l) => l.id === st.id)!.revealed)
})

test('Written in Rock: the agenda ability draws an encounter card and moves your scrap to the scenario reference card', () => {
	let g = toTurn(mk(1))
	const la = locAbilities(g, g.invs[0])
	assert.ok(la.some((a) => a.what === 'survey'))
	g = toTurn(apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'survey' }))
	assert.equal(g.rock!.ref, 1)
	assert.equal(g.locs.find((l) => l.id === g.invs[0].loc)!.scrap, 0)
	assert.ok(g.log.some((l) => / draws /.test(l)))
})

test('Written in Rock: chaos tokens (skull is the column, cultist adds a scrap, tablet removes one)', () => {
	const g = toTurn(mk(1))
	const i = g.invs[0]
	assert.equal(tokenValue(g, 'skull', i).v, -1)
	const g2 = structuredClone(g)
	g2.invs[0].loc = locAt(g2, 3, 0)!.id
	assert.equal(tokenValue(g2, 'skull', g2.invs[0]).v, -3)
	g2.difficulty = 'hard'
	assert.equal(tokenValue(g2, 'skull', g2.invs[0]).v, -6)
	assert.equal(tokenValue(g, 'elder_thing', i).v, -3)
	const s = runSteps(g, { k: 'rockRef', n: 1 }, { k: 'rockRef', n: 1 }, { k: 'rockRef', n: -1 })
	assert.equal(s.rock!.ref, 1)
})

test('Written in Rock: everyone at the Control Station at the end of the round opens the rail maze', () => {
	const g0 = toTurn(mk(2))
	const scraps = 2
	const pre = structuredClone(g0)
	pre.rock!.ref = scraps
	const g = toActTwo(pre)
	assert.equal(g.act.stage, 2)
	assert.equal(g.agenda.stage, 2)
	assert.ok(!g.locs.some((l) => l.code === ROCK.dryBurrow || l.code === ROCK.mineral), 'caves removed')
	assert.equal(g.locs.length, 16, 'Control Station, Rail Exit and 14 Rail Tunnels')
	assert.equal(emptySpaces(g).length, 5)
	const st = locAt(g, 1, 4)!
	assert.equal(st.code, ROCK.station)
	assert.equal(g.rock!.cart!.loc, st.id)
	assert.ok(['N', 'E'].includes(g.rock!.cart!.dir))
	assert.ok(g.invs.every((i) => i.loc === st.id))
	assert.equal(locAt(g, 5, 0)!.code, ROCK.exit)
	assert.deepEqual(g.vale!.residents, [{ code: VALE.simeon, loc: locAt(g, 2, 1)!.id }])
	assert.equal(g.rock!.shard.loc, locAt(g, 5, 4)!.id)
	assert.ok(g.rock!.ref >= scraps + 1 - 1, 'scraps became switches, +1')
	assert.ok(g.invs.every((i) => i.clues <= 2), 'lose all but 2 clues')
	assert.ok([...g.encDeck, ...g.encDiscard].includes(ROCK.hybrid), 'Written in Rock cards shuffled in')
	// investigators can't walk in act 2
	assert.ok(g.prompt?.kind !== 'turn' || connected(g, st.id).every((id) => apply(g, { t: 'move', loc: id }) === g))
})

test('Written in Rock: the Mine Cart rolls along aligned rails, and off the rails defeats everyone', () => {
	const g = toTurn(toActTwo(toTurn(mk(1))))
	const st = locAt(g, 1, 4)!
	const next = locAt(g, 2, 4)!
	// aligned: the next location has a west icon
	const ok = structuredClone(g)
	ok.rock!.rails[next.id] = 'NW'
	ok.rock!.cart!.dir = 'E'
	ok.rock!.ref = 0
	const rolled = runSteps(ok, { k: 'rockCart', n: 1 })
	assert.equal(rolled.rock!.cart!.loc, next.id)
	assert.equal(rolled.invs[0].loc, next.id)
	assert.ok(rolled.locs.find((l) => l.id === next.id)!.revealed)
	// not aligned: off the rails
	const bad = structuredClone(g)
	bad.rock!.rails[next.id] = 'NS'
	bad.rock!.cart!.dir = 'E'
	bad.rock!.ref = 0
	let crashed = runSteps(bad, { k: 'rockCart', n: 1 })
	crashed = toTurn(crashed)
	assert.ok(crashed.over)
	assert.ok(crashed.invs[0].defeated)
	assert.equal(crashed.over!.trauma[0].physical, 1)
	assert.equal(crashed.over!.resolution, 'R3', 'Day 1: no resolution → R3')
	void st
})

test('Written in Rock: a switch can cancel the cart move (twice per phase)', () => {
	const g = toTurn(toActTwo(toTurn(mk(1))))
	const x = structuredClone(g)
	x.rock!.ref = 3
	x.rock!.cart!.dir = 'E'
	x.rock!.rails[locAt(x, 2, 4)!.id] = 'S'
	let s = runSteps(x, { k: 'rockCart', n: 1 })
	assert.equal(s.prompt?.kind, 'choose')
	assert.ok(s.prompt?.kind === 'choose' && /OFF THE RAILS/.test(s.prompt.title))
	s = apply(s, { t: 'choose', id: 'cancel' })
	assert.equal(s.rock!.ref, 2)
	assert.equal(s.rock!.switchUses, 1)
	assert.equal(s.rock!.cart!.loc, locAt(s, 1, 4)!.id)
	assert.ok(!s.over)
})

test('Written in Rock: slide and swap with the act; story assets pin their locations', () => {
	const g = toActTwo(toTurn(mk(1)))
	let x = toTurn(g)
	x = structuredClone(x)
	x.invs[0].clues = 2
	assert.ok(!canShift(x, locAt(x, 1, 4)!), 'the Mine Cart is here')
	assert.ok(!canShift(x, locAt(x, 2, 1)!), 'Simeon is here')
	assert.ok(!canShift(x, locAt(x, 5, 4)!), 'the Prismatic Shard is here')
	assert.ok(!canShift(x, locAt(x, 5, 0)!), 'the Rail Exit')
	const mover = locAt(x, 5, 2)!
	assert.ok(canShift(x, mover))
	let s = apply(x, { t: 'loc', loc: x.invs[0].loc!, what: 'mazeClues' })
	assert.equal(s.prompt?.kind, 'choose')
	s = apply(s, { t: 'choose', id: mover.id })
	assert.ok(s.prompt?.kind === 'choose' && s.prompt.options.some((o) => o.id === 'E:5,1'))
	s = apply(s, { t: 'choose', id: 'E:5,1' })
	const moved = s.locs.find((l) => l.id === mover.id)!
	assert.deepEqual([moved.x, moved.y], [5, 1])
	assert.equal(s.invs[0].clues, 1)
	// now the Rail Exit (S) and the slid Alkaline Rail (NS) line up
	assert.ok(connected(s, locAt(s, 5, 0)!.id).includes(mover.id))
	assert.equal(railsOf(s, moved), 'NS')
	// swap
	s = toTurn(s)
	const a = locAt(s, 4, 3)!
	const b = locAt(s, 4, 4)!
	s = apply(s, { t: 'loc', loc: s.invs[0].loc!, what: 'mazeClues' })
	s = apply(s, { t: 'choose', id: a.id })
	s = apply(s, { t: 'choose', id: b.id })
	assert.deepEqual([s.locs.find((l) => l.id === a.id)!.y, s.locs.find((l) => l.id === b.id)!.y], [4, 3])
	assert.equal(s.invs[0].clues, 0)
})

test('Written in Rock: rescue Simeon and ride into the Rail Exit (R1)', () => {
	let g = toTurn(toActTwo(toTurn(mk(1))))
	g = structuredClone(g)
	// put the cart at Simeon's location
	const sim = locAt(g, 2, 1)!
	g.rock!.cart!.loc = sim.id
	g.invs[0].loc = sim.id
	assert.ok(parleyOptions(g, g.invs[0]).some((o) => o.code === VALE.simeon))
	g = runSteps(g, { k: 'valeCodex', inv: 0, n: 3 })
	g = toTurn(g)
	assert.ok(g.rock!.allies.some((a) => a.code === VALE.simeon && a.owner === 0))
	assert.ok(!g.vale!.residents.some((r) => r.code === VALE.simeon))
	// a second parley: 2 switches
	const before = g.rock!.ref
	g = toTurn(runSteps(g, { k: 'valeCodex', inv: 0, n: 3 }))
	assert.equal(g.rock!.ref, before + 2)
	assert.ok(!parleyOptions(g, g.invs[0]).some((o) => o.code === VALE.simeon), 'codex 3 is done')
	// roll into the exit from below
	g = structuredClone(g)
	const below = locAt(g, 5, 1) ?? locAt(g, 5, 2)!
	below.x = 5
	below.y = 1
	g.rock!.rails[below.id] = 'NS'
	g.rock!.cart = { loc: below.id, dir: 'N' }
	g.invs[0].loc = below.id
	g.rock!.ref = 0
	g = toTurn(runSteps(g, { k: 'rockCart', n: 1 }))
	assert.ok(g.over)
	assert.equal(g.over!.resolution, 'R1')
	assert.equal(g.vale!.rel.simeon, 3, '1 from the prelude, +2')
	assert.ok(g.over!.xp >= 3, 'Rail Exit victory 1 + 2 bonus')
})

for (const players of [1, 2, 3, 4]) {
	test(`bot plays Written in Rock with ${players} investigator${players > 1 ? 's' : ''}`, () => {
		for (let seed = 1; seed <= 6; seed++) {
			const r = rand(seed * 13 + players)
			const invs = Array.from({ length: players }, (_, k) => INVESTIGATORS[(seed * 7 + k * 13) % INVESTIGATORS.length])
			let g: Game = newGame({
				investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[seed % 6], seed) })),
				difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[seed % 4],
				seed,
				scenario: 'written_in_rock',
			})
			let moves = 0
			while (!g.over && moves < 6000) {
				assert.ok(g.prompt, `stuck without a prompt (round ${g.round}, ${g.phase}) ${JSON.stringify(g.steps.slice(0, 3))}`)
				g = apply(g, botMove(g, r))
				moves++
			}
			assert.ok(g.over, `seed ${seed} did not finish`)
			assert.ok(['R1', 'R3'].includes(g.over!.resolution))
			for (const i of g.invs) assert.ok(i.resources >= 0 && i.clues >= 0)
		}
	})
}
