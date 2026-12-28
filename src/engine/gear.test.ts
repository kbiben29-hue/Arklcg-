// Horror in High Gear (The Innsmouth Conspiracy, Scenario V): the Road deck and its columns, the two cars (running and
// stopped, drivers, malfunctions), what a vehicle pays when it leaves, the hunters, the agendas, the encounter cards,
// the chaos tokens, the way out and the campaign log.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ENC, INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import { agendaCard, apply, carOf, carStuck, connected, enemyHp, engagedWith, GEAR, GEAR_LEAVE, GEAR_ROADS, gearMoveCost, locAbilities, newGame, shroud, tokenValue, weaknessPool, type Enemy, type Game, type Intent, type Step } from './engine'
import { botMove } from './bot'
import { gearApply, type TicLog } from '../store'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}
const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
type O = { players?: number; seed?: number; flags?: string[]; added?: string[]; difficulty?: 'standard' | 'hard'; cars?: string[] }
function fresh(o: O = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[0], 1) })),
		difficulty: o.difficulty ?? 'standard', seed: o.seed ?? 5, scenario: 'horror_in_high_gear', tic: { memories: [], flags: o.flags ?? [], added: o.added },
	})
}
function toTurn(g: Game, cars: string[] = []): Game {
	let n = 0
	let k = 0
	while (g.prompt && g.prompt.kind !== 'turn' && n++ < 100) {
		const p = g.prompt
		if (p.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else if (p.kind === 'pickInv') g = apply(g, { t: 'pickInv', inv: p.options[0] })
		else if (p.kind === 'choose') g = apply(g, { t: 'choose', id: p.then === 'gearBoard' && cars[k] ? cars[k++] : p.options.find((x) => !x.disabled)!.id })
		else if (['notice', 'manual', 'result'].includes(p.kind)) g = apply(g, { t: 'continue' })
		else break
	}
	return g
}
const mk = (o: O = {}) => toTurn(fresh(o), o.cars)
function step(g: Game, ...s: Step[]): Game {
	const x = structuredClone(g)
	x.prompt = null
	x.steps.unshift(...s)
	return apply(x, { t: 'tool', inv: 0, what: 'action', delta: 0 })
}
/** Click through windows and tests (passing or failing them) and take damage on the investigator, up to a real choice. */
function settle(g: Game, pass = true, until: string[] = []): Game {
	let n = 0
	while (g.prompt && !['turn', 'choose', 'pickInv', 'pickHand'].includes(g.prompt.kind) && !until.includes(g.prompt.kind) && !g.over && n++ < 120) {
		const p = g.prompt
		if (p.kind === 'commit') {
			const x = structuredClone(g)
			x.bag = ['0']
			x.test!.base = pass ? 30 : Math.max(0, x.test!.diff - 2)
			g = { ...apply(x, { t: 'reveal' }), bag: g.bag }
		} else if (p.kind === 'assign') g = apply(g, { t: 'assign', target: 'inv', kind: p.damage > 0 ? 'damage' : 'horror' })
		else g = apply(g, { t: 'continue' })
	}
	return g
}
const here = (g: Game, k = 0) => g.locs.find((l) => l.id === g.invs[k].loc)!
/** Turn the front location into a given road, revealed, with clues on it. */
function road(g: Game, code: string, clues = 0): Game {
	g = structuredClone(g)
	const l = here(g)
	l.code = code
	l.revealed = true
	l.clues = clues
	return g
}
function bring(g: Game, code: string, loc: string, engaged: number | null = null): Game {
	g = structuredClone(g)
	g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged, loc, keys: [] } as Enemy)
	return g
}
const abil = (g: Game, k = 0) => locAbilities(g, g.invs[k]).map((x) => x.what)
const col = (g: Game, x: number) => g.locs.filter((l) => l.x === x)
/** Drive a car to a location through its real steps. */
const drive = (g: Game, code: string, to: string) => step(g, { k: 'gearTo', data: code, choice: to })
const count = (a: string[], c: string) => a.filter((x) => x === c).length

test('setup: 15 road cards with Falcon Point in the bottom three, three in play, everyone in a running car at the front', () => {
	for (let seed = 1; seed <= 30; seed++) {
		const g0 = fresh({ seed })
		assert.equal(g0.locs.length, 3)
		assert.deepEqual(g0.locs.map((l) => [l.x, l.y]), [[0, 0], [1, 0], [2, 0]])
		assert.equal(g0.gear!.road.length, 12)
		assert.ok(g0.gear!.road.slice(-3).includes(GEAR.falcon))
		assert.deepEqual([...g0.locs.map((l) => l.code), ...g0.gear!.road].sort(), [...GEAR_ROADS, GEAR.falcon].sort())
		const g = toTurn(g0)
		assert.ok(here(g).revealed && here(g).x === 2)
		assert.equal(g.gear!.cars.length, 1, 'the other car is out of the game')
		const c = g.gear!.cars[0]
		assert.ok(c.running && c.driver === 0 && c.loc === g.invs[0].loc)
		assert.equal(g.gear!.road.length, 11)
		const x = Number(ENC[here(g).code].text!.match(/Road (\d)/)![1])
		assert.equal(col(g, 3).length, x, `${here(g).code}: Road ${x}`)
		assert.equal(g.gear!.longWay, 6 - (x - 1))
		assert.equal(g.enemies.length, 0)
		assert.equal(g.encDeck.length, 28)
	}
})

test('pursuers at the rearmost location: 1 for 2–3 investigators, 2 for 4; no more than two to a car', () => {
	for (const [players, n] of [[2, 1], [3, 1], [4, 2]] as const) {
		const g = mk({ players })
		assert.equal(g.enemies.length, n)
		assert.ok(g.enemies.every((e) => g.locs.find((l) => l.id === e.loc)!.x === 0 && [GEAR.motorcar, GEAR.van, GEAR.assassin].includes(e.code)))
		assert.equal(g.encDeck.length, 28 - n)
		assert.ok(g.gear!.cars.every((c) => c.crew.length <= 2 && c.crew.includes(c.driver!)))
		assert.equal(g.gear!.cars.flatMap((c) => c.crew).length, players)
	}
	let g = fresh({ players: 3 })
	const boards = []
	while (g.prompt?.kind !== 'turn' && boards.length < 3) {
		if (g.prompt?.kind === 'choose' && g.prompt.then === 'gearBoard') {
			boards.push(g.prompt.options.map((o) => !!o.disabled))
			g = apply(g, { t: 'choose', id: g.prompt.options.find((o) => !o.disabled)!.id })
		} else g = apply(g, { t: 'continue' })
	}
	assert.deepEqual(boards, [[false, false], [false, false], [true, false]])
})

test('agenda 1 follows the log: v. II if the Terror of Devil Reef is dead, else v. I; added tokens join the bag', () => {
	assert.equal(agendaCard(mk()).code, GEAR.agendaV1)
	assert.equal(agendaCard(mk({ flags: ['terror_of_devil_reef_is_still_alive'] })).code, GEAR.agendaV1)
	assert.equal(agendaCard(mk({ flags: ['terror_of_devil_reef_is_dead'] })).code, GEAR.agendaV2)
	assert.equal(count(mk({ added: ['cultist'] }).bag, 'cultist'), count(mk().bag, 'cultist') + 1)
})

test('roads connect to the whole column behind and ahead, never within their own column', () => {
	let g = road(mk(), GEAR.crossA)
	g.locs = g.locs.filter((l) => l.x < 3)
	here(g).revealed = false
	g = settle(step(g, { k: 'revealLoc', loc: here(g).id }))
	assert.equal(col(g, 3).length, 3)
	assert.equal(new Set(col(g, 3).map((l) => l.y)).size, 3)
	assert.deepEqual(connected(g, here(g).id).sort(), [...col(g, 3), ...col(g, 1)].map((l) => l.id).sort())
	for (const l of col(g, 3)) assert.deepEqual(connected(g, l.id), [here(g).id])
	assert.equal(col(g, 3).filter((l) => l.code === GEAR.longWay).length, 2)
	// nothing more is placed when something is already ahead
	const n = g.gear!.road.length
	const g2 = settle(step(g, { k: 'revealLoc', loc: col(g, 1)[0].id }))
	assert.equal(g2.gear!.road.length, n)
	// every connection holds from both sides
	for (const l of g.locs) for (const o of connected(g, l.id)) assert.ok(connected(g, o).includes(l.id))
})

test('a Long Way Around in the new column doesn’t show: it takes any of the places', () => {
	const ys = new Set<number>()
	for (let seed = 1; seed < 300; seed++) {
		const g = mk({ seed })
		if (col(g, 3).length === 3) for (const l of col(g, 3)) if (l.code !== GEAR.longWay) ys.add(l.y)
	}
	assert.equal(ys.size, 3)
})

test('running: no getting in or out, no walking; stop, get out, get back in (once per round), start', () => {
	let g = mk()
	assert.ok(abil(g).includes('drive') && abil(g).includes('stop') && !abil(g).includes('leave'))
	const ahead = col(g, 3)[0].id
	assert.equal(gearMoveCost(g, g.invs[0], ahead), null)
	assert.equal(apply(g, { t: 'move', loc: ahead }), g)
	const id = here(g).id
	g = apply(g, { t: 'loc', loc: id, what: 'stop' })
	assert.equal(g.invs[0].actions, 2)
	assert.ok(!g.gear!.cars[0].running && abil(g).includes('start') && !abil(g).includes('drive'))
	g = apply(g, { t: 'loc', loc: id, what: 'leave' })
	assert.equal(g.invs[0].actions, 2, 'free')
	assert.equal(g.gear!.cars[0].driver, null)
	assert.ok(!abil(g).some((x) => x.startsWith('board')), 'once per round')
	assert.equal(apply(g, { t: 'move', loc: ahead }), g, '3 actions needed on foot')
	g.invs[0].actions = 3
	const walked = settle(apply(g, { t: 'move', loc: ahead }))
	assert.equal(walked.invs[0].loc, ahead)
	assert.equal(walked.gear!.cars[0].loc, id, 'the car stays')
	g.invs[0].used = []
	const w = abil(g).find((x) => x.startsWith('board'))!
	g = apply(g, { t: 'loc', loc: id, what: w })
	assert.equal(g.gear!.cars[0].driver, 0)
})

test('the driver gets out: the other investigator takes the wheel', () => {
	let g = mk({ players: 2, cars: [GEAR.harperCar, GEAR.harperCar] })
	const c = g.gear!.cars[0]
	assert.deepEqual([c.code, c.crew.length, c.driver], [GEAR.harperCar, 2, 0])
	assert.ok(!abil(g, 1).some((x) => ['drive', 'stop'].includes(x)), 'only the driver drives')
	g = apply(g, { t: 'loc', loc: here(g).id, what: 'stop' })
	g = apply(g, { t: 'loc', loc: here(g).id, what: 'leave' })
	assert.equal(g.gear!.cars[0].driver, 1)
	// the same when the driver is defeated
	let h = structuredClone(mk({ players: 2, cars: [GEAR.harperCar, GEAR.harperCar] }))
	h.invs[0].damage = 99
	h = settle(step(h, { k: 'checkDefeat' }))
	assert.deepEqual(h.gear!.cars[0].crew, [1])
	assert.equal(h.gear!.cars[0].driver, 1)
})

test('drive on: draws an encounter card, then the car moves with everyone in it; max once per round', () => {
	let g = road(mk({ players: 2, cars: [GEAR.harperCar, GEAR.harperCar] }), GEAR.falcon)
	g.encDeck = [GEAR.evils, ...g.encDeck]
	const doom = g.agenda.doom
	const target = col(g, 3)[0].id
	g = apply(g, { t: 'loc', loc: here(g).id, what: 'drive' })
	assert.equal(g.prompt?.kind, 'notice')
	g = settle(g)
	assert.equal(g.agenda.doom, doom + 1)
	assert.ok(g.prompt?.kind === 'choose' && g.prompt.then === 'gearTo')
	assert.ok(g.prompt.options.every((o) => connected(g, g.invs[0].loc!).includes(o.id)))
	g = settle(apply(g, { t: 'choose', id: target }))
	assert.ok(g.invs.every((i) => i.loc === target) && g.gear!.cars[0].loc === target)
	assert.ok(here(g).revealed)
	assert.ok(!abil(g).includes('drive'))
})

test('the investigation phase ends: a running car must move, a stopped one stays', () => {
	let g = road(mk(), GEAR.falcon)
	const still = structuredClone(g)
	g.act.stage = 2 // (keep the objective out of the way)
	g = apply(g, { t: 'endTurn' })
	assert.ok(g.prompt?.kind === 'choose' && g.prompt.then === 'gearTo')
	still.act.stage = 2
	still.gear!.cars[0].running = false
	const s = apply(still, { t: 'endTurn' })
	assert.ok(!(s.prompt?.kind === 'choose' && s.prompt.then === 'gearTo'))
	assert.equal(s.invs[0].loc, still.invs[0].loc)
})

test('the leaving costs match the cards', () => {
	for (const [code, t] of Object.entries(GEAR_LEAVE)) {
		const text = ENC[code].text!
		assert.equal(t.per, Number(text.match(/must spend (\d) clue/)![1]), code)
		const m = text.match(/vehicle takes (\d) (damage|horror)\./)
		if (m) assert.equal(m[2] === 'damage' ? t.dmg : t.hor, Number(m[1]), code)
		else assert.ok(t.cliff || t.desolate, code)
	}
	assert.deepEqual(GEAR_ROADS.filter((c) => /When a vehicle leaves/.test(ENC[c].text!)).sort(), Object.keys(GEAR_LEAVE).sort())
})

test('Tight Turn / Dimly Lit Road: spend what you can, someone in the car takes the rest; once per game for each car', () => {
	const g0 = road(mk(), GEAR.turnC)
	g0.invs[0].clues = 1
	const back = col(g0, 1)[0].id
	let g = settle(drive(g0, GEAR.harperCar, back))
	assert.equal(g.invs[0].clues, 0)
	assert.equal(g.invs[0].damage, 2)
	assert.equal(g.invs[0].loc, back)
	// back there and out again: no second toll
	g = structuredClone(g)
	g.enemies = []
	g = settle(drive(g, GEAR.harperCar, here(g0).id))
	const dmg = g.invs[0].damage
	g = structuredClone(g)
	if (GEAR_LEAVE[here(g).code]) g = settle(drive(g, GEAR.harperCar, back))
	assert.equal(g.invs[0].damage, dmg)
	// two in the car: the driver's seat chooses who takes each one
	const two = road(mk({ players: 2, cars: [GEAR.harperCar, GEAR.harperCar] }), GEAR.dimC)
	two.enemies = []
	for (const i of two.invs) i.horror = 0
	two.invs[1].clues = 2
	let h = settle(drive(two, GEAR.harperCar, col(two, 1)[0].id))
	assert.ok(h.prompt?.kind === 'choose' && h.prompt.then === 'gearHurtPick')
	h = settle(apply(h, { t: 'choose', id: '1' }))
	h = settle(apply(h, { t: 'choose', id: '0' }))
	assert.deepEqual(h.invs.map((i) => i.horror), [2, 2])
	assert.equal(h.invs[1].loc, col(two, 1)[0].id)
})

test('Cliffside Road: test for the clues you lack; a failed driver loses the car and 10 damage each', () => {
	const g = road(mk(), GEAR.cliffA)
	const back = col(g, 1)[0].id
	g.invs[0].clues = 2
	assert.equal(settle(drive(g, GEAR.harperCar, back)).invs[0].loc, back, 'paid in full')
	g.invs[0].clues = 1
	let p = settle(drive(g, GEAR.harperCar, back))
	assert.ok(p.prompt?.kind === 'choose' && p.prompt.then === 'gearCliff')
	p = apply(p, { t: 'choose', id: 'a' })
	assert.equal(p.test!.diff, 1)
	const ok = settle(p)
	assert.equal(ok.invs[0].loc, back)
	const x = structuredClone(p)
	x.invs[0].hp = 30
	const bad = settle(x, false)
	assert.equal(bad.gear!.cars.length, 0)
	assert.equal(bad.invs[0].damage, 10)
	assert.equal(bad.invs[0].loc, here(g).id, 'on foot where the car went over')
})

test('Desolate Road: without the clues a Vehicle enemy from the encounter deck spawns there', () => {
	const g = road(mk(), GEAR.desolateA)
	g.invs[0].clues = 1
	const back = col(g, 1)[0].id
	const r = settle(drive(g, GEAR.harperCar, back))
	assert.equal(r.enemies.length, 1)
	assert.ok([GEAR.motorcar, GEAR.van, GEAR.assassin].includes(r.enemies[0].code))
	assert.equal(r.invs[0].clues, 1, 'nothing spent')
	g.invs[0].clues = 2
	const paid = settle(drive(g, GEAR.harperCar, back))
	assert.equal(paid.enemies.length, 0)
	assert.equal(paid.invs[0].clues, 0)
})

test('Long Way Around: 1 doom, and the car is stuck until the end of the next round', () => {
	const g = road(mk(), GEAR.falcon)
	g.act.stage = 2
	const t = col(g, 3)[0]
	t.code = GEAR.longWay
	const doom = g.agenda.doom
	let r = settle(drive(g, GEAR.harperCar, t.id))
	assert.equal(r.agenda.doom, doom + 1)
	const c = r.gear!.cars[0]
	assert.ok(carStuck(r, c) && !abil(r).includes('drive'))
	r = structuredClone(r)
	r.round++
	assert.ok(carStuck(r, r.gear!.cars[0]))
	const at = r.invs[0].loc
	assert.equal(settle(step(r, { k: 'gearInvEnds' })).invs[0].loc, at)
	r.round++
	assert.ok(!carStuck(r, r.gear!.cars[0]) && abil(r).includes('drive'))
})

test('Fork in the Road / Intersection: spend 1 clue per investigator to look at a location ahead', () => {
	let g = road(mk(), GEAR.forkA)
	assert.ok(!abil(g).includes('look'))
	g.invs[0].clues = 1
	assert.ok(abil(g).includes('look'))
	g = apply(g, { t: 'loc', loc: here(g).id, what: 'look' })
	assert.ok(g.prompt?.kind === 'choose')
	const id = g.prompt.options[0].id
	g = settle(apply(g, { t: 'choose', id }))
	assert.deepEqual(g.gear!.peeked, [id])
	assert.ok(!g.locs.find((l) => l.id === id)!.revealed)
	assert.equal(g.invs[0].clues, 0)
})

test('every enemy hunts; a Hybrid Assassin goes twice if it doesn’t reach you; a Hit Van that moved cannot attack', () => {
	const g = mk()
	g.enemies = []
	const [rear, mid] = [col(g, 0)[0].id, col(g, 1)[0].id]
	let a = bring(g, GEAR.assassin, rear)
	a = settle(step(a, { k: 'enemyMoves' }))
	assert.equal(a.enemies[0].loc, g.invs[0].loc)
	assert.equal(a.enemies[0].engaged, 0)
	// the Van moves in and holds its fire, then attacks next time
	const v = settle(step(bring(g, GEAR.van, mid), { k: 'enemyMoves' }, { k: 'enemyAttacks' }))
	assert.equal(v.enemies[0].engaged, 0)
	assert.equal(v.invs[0].damage + v.invs[0].horror, 0)
	const v2 = settle(step(v, { k: 'enemyMoves' }, { k: 'enemyAttacks' }))
	assert.deepEqual([v2.invs[0].damage, v2.invs[0].horror], [1, 1])
	// the Winged One (no Vehicle) hunts too, and its evade is the shroud
	const w = bring(g, GEAR.winged, mid)
	assert.equal(settle(step(w, { k: 'enemyMoves' })).enemies[0].loc, g.invs[0].loc)
})

test('Pursuing Motorcar: hits everyone in the car; +2 damage to someone on foot', () => {
	const g = mk({ players: 2, cars: [GEAR.harperCar, GEAR.harperCar] })
	g.enemies = []
	const e = bring(g, GEAR.motorcar, g.invs[0].loc!, 0)
	const r = settle(step(e, { k: 'enemyAttacks' }))
	assert.deepEqual(r.invs.map((i) => i.damage), [2, 2])
	const f = structuredClone(e)
	f.gear!.cars[0].crew = [1]
	f.gear!.cars[0].driver = 1
	assert.deepEqual(settle(step(f, { k: 'enemyAttacks' })).invs.map((i) => i.damage), [4, 0])
})

test('The Terror of Devil Reef (agenda 1 v. I): Massive at the rear, never defeated, attacks each investigator once', () => {
	const g = mk({ players: 2, cars: [GEAR.harperCar, GEAR.dawsonCar] })
	g.enemies = []
	let r = settle(step(g, { k: 'advanceAgenda' }))
	const t = r.enemies.find((e) => e.code === GEAR.terror)!
	assert.equal(r.agenda.stage, 2)
	assert.equal(agendaCard(r).code, GEAR.agenda2)
	assert.equal(r.locs.find((l) => l.id === t.loc)!.x, 0)
	assert.equal(enemyHp(r, t), 6)
	r = structuredClone(r)
	const e = r.enemies[0]
	e.loc = r.invs[0].loc
	assert.ok(r.invs.every((i) => engagedWith(r, e, i)))
	const down = settle(step(r, { k: 'hitEnemy', inv: 0, enemy: e.uid, n: 9 }))
	assert.deepEqual([down.enemies[0].damage, down.enemies[0].exhausted], [0, true])
	assert.ok(down.gear!.stalled.includes(e.uid))
	// with a second enemy engaged, the Massive enemy still attacks only once
	let two = bring(r, GEAR.van, r.invs[0].loc!, 0)
	for (const i of two.invs) (i.hp = 30), (i.san = 30)
	two = step(two, { k: 'enemyAttacks' })
	assert.ok(two.prompt?.kind === 'choose')
	two = settle(apply(two, { t: 'choose', id: String(e.uid) }))
	assert.deepEqual(two.invs.map((i) => i.damage), [3, 2])
})

test('Just Our Luck (agenda 1 v. II): the cars stop, the discard pile is shuffled in; 3–4 investigators draw a pursuer', () => {
	const g = mk({ flags: ['terror_of_devil_reef_is_dead'] })
	g.encDiscard = g.encDeck.splice(0, 10)
	const r = settle(step(g, { k: 'advanceAgenda' }))
	assert.ok(r.gear!.cars.every((c) => !c.running))
	assert.equal(r.encDeck.length, 28)
	assert.equal(r.encDiscard.length, 0)
	const three = mk({ players: 3, flags: ['terror_of_devil_reef_is_dead'] })
	const n = three.enemies.length
	let q = settle(step(three, { k: 'advanceAgenda' }))
	if (q.prompt?.kind === 'choose') q = settle(apply(q, { t: 'choose', id: q.prompt.options[0].id }))
	assert.equal(q.enemies.length - n + q.gear!.cars.reduce((m, c) => m + c.malfunction, 0), 1)
})

test('Out of Gas: everyone is defeated with 1 physical trauma, after sunrise', () => {
	const g = mk({ players: 2 })
	g.agenda.stage = 2
	const r = settle(step(g, { k: 'advanceAgenda' }))
	assert.equal(r.over?.resolution, 'no_resolution')
	assert.deepEqual(r.invs.map((i) => i.physical), [1, 1])
	assert.ok(r.over!.log!.includes('#reached_falcon_point_after_sunrise'))
})

test('the road falls away behind you: up to the location behind the rearmost investigator, stopping at an enemy', () => {
	const g = mk()
	g.enemies = []
	const c0 = col(g, 0)[0]
	const c1 = col(g, 1)[0]
	// the investigator is at x 2: x 1 is the location behind them and stays
	const r = step(g, { k: 'gearRoundEnds' })
	assert.ok(!r.locs.some((l) => l.id === c0.id) && r.locs.some((l) => l.id === c1.id))
	const held = step(bring(g, GEAR.van, c0.id), { k: 'gearRoundEnds' })
	assert.ok(held.locs.some((l) => l.id === c0.id))
	// Victory: only revealed and without clues; a Long Way Around goes back to the set-aside ones
	const v = structuredClone(g)
	Object.assign(v.locs.find((l) => l.id === c0.id)!, { code: GEAR.forkA, revealed: true, clues: 0 })
	assert.deepEqual(step(v, { k: 'gearRoundEnds' }).victory, [GEAR.forkA])
	v.locs.find((l) => l.id === c0.id)!.revealed = false
	assert.deepEqual(step(v, { k: 'gearRoundEnds' }).victory, [])
	const lw = structuredClone(g)
	lw.locs.find((l) => l.id === c0.id)!.code = GEAR.longWay
	assert.equal(step(lw, { k: 'gearRoundEnds' }).gear!.longWay, g.gear!.longWay + 1)
})

test('Malfunction: no ➤ on that car until it is repaired — but a running car still has to move', () => {
	let g = settle(step(mk(), { k: 'revealEnc', inv: 0, code: GEAR.malfunction }))
	assert.equal(g.gear!.cars[0].malfunction, 1)
	assert.ok(!abil(g).some((x) => ['drive', 'stop', 'start'].includes(x)))
	const moved = settle(step(g, { k: 'gearInvEnds' }))
	assert.ok(moved.prompt?.kind === 'choose' && moved.prompt.then === 'gearTo')
	g = settle(apply(g, { t: 'loc', loc: here(g).id, what: 'fix:' + GEAR.harperCar }))
	assert.equal(g.gear!.cars[0].malfunction, 0)
	assert.ok(g.encDiscard.includes(GEAR.malfunction))
	// both cars equally near: the lead investigator chooses
	const two = settle(step(mk({ players: 2, cars: [GEAR.harperCar, GEAR.dawsonCar] }), { k: 'revealEnc', inv: 1, code: GEAR.malfunction }))
	assert.ok(two.prompt?.kind === 'choose' && two.prompt.inv === two.lead && two.prompt.options.length === 2)
})

test('Bumpy Ride and “I can’t see!”: the driver tests for the whole car; on foot it is harder', () => {
	const g = mk({ players: 2, cars: [GEAR.harperCar, GEAR.harperCar] })
	for (const [code, what] of [[GEAR.bumpy, 'damage'], [GEAR.blind, 'horror']] as const) {
		const r = settle(step(g, { k: 'revealEnc', inv: 1, code }), true, ['commit'])
		assert.deepEqual([r.test!.inv, r.test!.diff], [0, 3])
		assert.deepEqual(settle(r, false).invs.map((i) => i[what]), [2, 2])
		const f = structuredClone(g)
		f.gear!.cars[0].crew = [0]
		const t = settle(step(f, { k: 'revealEnc', inv: 1, code }), true, ['commit'])
		assert.deepEqual([t.test!.inv, t.test!.diff], [1, 5])
		assert.deepEqual(settle(t, false).invs.map((i) => i[what]), [0, 3])
	}
})

test('Eyes in the Trees: a failure costs everyone in the car an asset or that many cards', () => {
	const g = mk({ players: 2, cars: [GEAR.harperCar, GEAR.harperCar] })
	for (const i of g.invs) i.play = []
	const before = g.invs.map((i) => i.hand.length)
	let r = settle(step(g, { k: 'revealEnc', inv: 0, code: GEAR.eyes }), false)
	for (let k = 0; k < 2; k++) {
		assert.ok(r.prompt?.kind === 'pickHand' && r.prompt.inv === k && r.prompt.count === 2)
		r = settle(apply(r, { t: 'pickHand', uids: r.invs[k].hand.slice(0, 2).map((c) => c.uid) }))
	}
	assert.deepEqual(r.invs.map((i) => i.hand.length), before.map((n) => n - 2))
})

test('“They’re catching up!”: everything hunts; if nothing moves another Vehicle joins at the rear', () => {
	const g = mk()
	g.enemies = []
	const r = settle(step(g, { k: 'revealEnc', inv: 0, code: GEAR.catching }))
	assert.equal(r.enemies.length, 1)
	assert.equal(r.locs.find((l) => l.id === r.enemies[0].loc)!.x, 0)
	const m = settle(step(bring(g, GEAR.van, col(g, 0)[0].id), { k: 'revealEnc', inv: 0, code: GEAR.catching }))
	assert.equal(m.enemies.length, 1)
	assert.equal(m.locs.find((l) => l.id === m.enemies[0].loc)!.x, 1)
})

test('Fog over Innsmouth: +1 shroud everywhere, one copy lifts at the end of the round', () => {
	const g = mk()
	const s = shroud(g, here(g))
	const r = settle(step(g, { k: 'revealEnc', inv: 0, code: GEAR.fog }), false)
	assert.equal(shroud(r, here(r)), s + 1)
	assert.equal(r.invs[0].horror, 1)
	assert.equal(step(r, { k: 'gearRoundEnds' }).gear!.fog, 0)
})

test('chaos tokens, standard and hard', () => {
	for (const [difficulty, sk, sk6, cu, ta] of [['standard', -1, -3, -1, -2], ['hard', -2, -4, -2, -3]] as const) {
		const g = mk({ difficulty })
		const v = (t: string) => tokenValue(g, t, g.invs[0]).v
		assert.deepEqual([v('skull'), v('cultist'), v('tablet'), v('elder_thing')], [sk, cu, ta, -4])
		g.gear!.road.length = 6
		assert.equal(v('skull'), sk6)
	}
	// cultist: a clue from the car for each point; tablet: a resource; elder thing: the chase closes in
	const fail = (tok: string, f: (g: Game) => void = () => {}) => {
		let g = structuredClone(mk())
		g.enemies = []
		g.invs[0].clues = 3
		f(g)
		g = settle(step(g, { k: 'revealEnc', inv: 0, code: GEAR.bumpy }), true, ['commit'])
		g = structuredClone(g)
		g.bag = [tok]
		g.test!.base = tok === 'elder_thing' ? 5 : tok === 'cultist' ? 2 : 3
		g = apply(g, { t: 'reveal' })
		return { g: settle(g), by: g.test!.by! }
	}
	const c = fail('cultist')
	assert.equal(c.by, 2)
	assert.equal(c.g.invs[0].clues, 1)
	const t = fail('tablet')
	assert.equal(t.g.invs[0].resources, 5 - t.by)
	const e = fail('elder_thing', (g) => void g.enemies.push(bring(g, GEAR.van, col(g, 0)[0].id).enemies[0]))
	assert.equal(e.g.locs.find((l) => l.id === e.g.enemies[0].loc)!.x, 1)
})

test('everyone undefeated at Falcon Point Approach → Resolution 1, before sunrise', () => {
	let g = mk({ players: 2, cars: [GEAR.harperCar, GEAR.dawsonCar] })
	g.enemies = []
	here(g).code = GEAR.forkA
	here(g).clues = 0
	const fp = col(g, 3)[0]
	fp.code = GEAR.falcon
	g = settle(drive(g, GEAR.harperCar, fp.id))
	assert.ok(!g.over, 'one is still on the road')
	// the last one arrives — or is defeated
	const r = settle(drive(g, GEAR.dawsonCar, fp.id))
	assert.equal(r.over?.resolution, 'R1')
	assert.ok(r.over!.log!.includes('#reached_falcon_point_before_sunrise'))
	assert.ok(r.over!.xp >= 1, 'Fork in the Road without clues: Victory 1')
	const d = structuredClone(g)
	d.invs[1].damage = 99
	assert.equal(settle(step(d, { k: 'checkDefeat' })).over?.resolution, 'R1')
})

test('the road always leads to Falcon Point: drive ahead and it turns up within the Road deck', () => {
	for (let seed = 1; seed <= 25; seed++) {
		let g = mk({ seed })
		let n = 0
		while (!g.over && n++ < 40) {
			g = structuredClone(g)
			g.enemies = []
			g.invs[0].clues = 9
			g.invs[0].damage = g.invs[0].horror = 0
			g.gear!.cars[0].stuck = undefined
			g.agenda.doom = 0
			const ahead = col(g, here(g).x + 1)
			assert.ok(ahead.length, `seed ${seed}: the road goes on`)
			g = settle(drive(g, GEAR.harperCar, (ahead.find((l) => l.code !== GEAR.longWay) ?? ahead[0]).id))
		}
		assert.equal(g.over?.resolution, 'R1')
	}
})

test('the bot plays whole games with 1–4 investigators, and both endings turn up', () => {
	const ends: Record<string, number> = {}
	// the bot escapes in about 1 game in 11: enough seeds that a change elsewhere doesn't leave none
	for (let seed = 1; seed <= 80; seed++) {
		const players = ((seed - 1) % 4) + 1
		let g = fresh({ players, seed, difficulty: seed % 5 ? 'standard' : 'hard', flags: seed % 2 ? ['terror_of_devil_reef_is_dead'] : [] })
		// every other game with hardier investigators, so the chase goes all the way
		if (seed % 8 > 3) for (const i of g.invs) (i.hp = 90), (i.san = 90), (i.skills = { w: 7, i: 7, c: 7, a: 7 })
		const r = rand(seed)
		let n = 0
		let stuck = 0
		while (!g.over && n++ < 6000) {
			let it: Intent = botMove(g, r)
			let next = apply(g, it)
			if (next === g) {
				if (++stuck > 60) it = { t: 'endTurn' }
				next = apply(g, it)
			} else stuck = 0
			g = next
			for (const c of g.gear!.cars) {
				assert.ok(c.crew.length <= 2)
				if (c.crew.length && g.gear!.road.length < 12) assert.ok(c.driver != null && c.crew.includes(c.driver))
				assert.ok(g.locs.some((l) => l.id === c.loc), 'a car never falls off the map')
			}
			for (const i of g.invs) {
				if (i.defeated) continue
				assert.ok(g.locs.some((l) => l.id === i.loc))
				const c = carOf(g, i)
				if (c && !g.steps.length && g.prompt?.kind === 'turn') assert.equal(c.loc, i.loc)
			}
		}
		assert.ok(g.over, `seed ${seed} ends`)
		ends[g.over!.resolution] = (ends[g.over!.resolution] ?? 0) + 1
	}
	assert.ok(ends.R1 && ends.no_resolution, JSON.stringify(ends))
})

test('the map stays clean: no two places share room, and a column never spreads beyond three', () => {
	for (let seed = 1; seed <= 24; seed++) {
		let g = fresh({ players: ((seed - 1) % 4) + 1, seed })
		for (const i of g.invs) (i.hp = 40), (i.san = 40)
		const r = rand(seed)
		for (let n = 0; n < 1500 && !g.over; n++) {
			g = apply(g, botMove(g, r))
			for (const a of g.locs) {
				assert.ok(Number.isInteger(a.x) && Math.abs(a.y) <= 1)
				for (const b of g.locs) if (a !== b) assert.ok(a.x !== b.x || Math.abs(a.y - b.y) >= 1, `${a.code} on ${b.code}`)
			}
			const xs = [...new Set(g.locs.map((l) => l.x))].sort((a, b) => a - b)
			xs.forEach((x, k) => assert.equal(x, xs[0] + k, 'no gap in the road'))
		}
	}
})

test('a game saved mid-chase (JSON) loads and plays to the same end', () => {
	const run = (save: boolean) => {
		let g = fresh({ players: 2, seed: 9 })
		const r = rand(9)
		for (let n = 0; n < 4000 && !g.over; n++) {
			if (save && n % 25 === 0) g = JSON.parse(JSON.stringify(g)) as Game
			g = apply(g, botMove(g, r))
		}
		return g.log
	}
	assert.deepEqual(run(true), run(false))
})

test('the campaign log: before or after sunrise, trauma, experience free to spend, next is A Light in the Fog — once', () => {
	let g = mk({ players: 2 })
	g.agenda.stage = 2
	g.victory = [GEAR.forkA]
	g = settle(step(g, { k: 'advanceAgenda' }))
	const log: TicLog = { updated: 1, investigators: g.invs.map((i) => i.code), decks: [[], []], xp: [1, 0], memories: [], removed: [], trauma: [{ physical: 1, mental: 0 }, { physical: 0, mental: 0 }], notes: [], flags: ['beneath_the_waves'], step: 'horror_in_high_gear', spendable: [4, 2] }
	const flags = g.over!.log!.filter((l) => l.startsWith('#')).map((l) => l.slice(1))
	const n = gearApply(log, g, ['note'], flags, [['01016'], []])
	assert.equal(n.step, 'a_light_in_the_fog')
	assert.ok(n.flags.includes('reached_falcon_point_after_sunrise') && n.flags.includes('beneath_the_waves'))
	assert.deepEqual(n.spendable, [4 + 1 + g.over!.xp, 2 + g.over!.xp])
	assert.deepEqual(n.xp, [0, 0])
	assert.deepEqual(n.trauma.map((t) => t.physical), [2, 1])
	assert.equal(gearApply(n, g, ['note'], flags, [[], []]), n)
})
