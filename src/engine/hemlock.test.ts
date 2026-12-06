// Hemlock House (The Feast of Hemlock Vale, the Day 2 survey): the house's floors and columns, seals, rooms coming
// alive as enemy-locations, the predation bag, the residents (William, Judith, codex Σ), the encounter cards, both
// act 2 paths and the campaign log at the end.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HEMLOCK_CURSE, INVESTIGATORS, PCARDS } from '../data/data'
import { starterDeck } from '../data/decks'
import {
	apply,
	canInvestigate,
	connected,
	enemyHp,
	engagedWith,
	floorOf,
	HOUSE,
	houseSeals,
	isLiving,
	locAbilities,
	locAt,
	newGame,
	parleyOptions,
	shroud,
	siteEnemy,
	skillValue,
	tokenValue,
	VALE,
	weaknessPool,
	type Game,
	type Location,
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
interface Opts {
	players?: number
	flags?: string[]
	rel?: Record<string, number>
	seed?: number
	carry?: { hand: string[]; asset?: string; resources: number; clues: number }[]
	trauma?: { physical: number; mental: number }[]
	decks?: string[][]
}
function fresh(o: Opts = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c, k) => ({ code: c.code, deck: o.decks?.[k] ?? starterDeck(c, weaknessPool()[0], 1) })),
		difficulty: 'standard',
		seed: o.seed ?? 3,
		scenario: 'hemlock_house',
		carry: o.carry,
		trauma: o.trauma,
		vale: { rel: o.rel ?? { judith: 1, william: 1 }, added: ['tablet'], why: 'work', day: 2, flags: o.flags ?? [] },
	})
}
/** Answer notices, mulligans and investigator picks until it's someone's turn. */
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
const mk = (o: Opts = {}) => toTurn(fresh(o))
/** Run engine steps directly (the test pretends a notice is open, then continues). */
function runSteps(g: Game, ...steps: Step[]): Game {
	const x = structuredClone(g)
	x.steps.unshift(...steps)
	x.prompt = { kind: 'notice', title: 'test', style: 'phase' }
	return apply(x, { t: 'continue' })
}
function read(g: Game): Game {
	let n = 0
	while ((g.prompt?.kind === 'notice' || g.prompt?.kind === 'result') && n++ < 60) g = apply(g, { t: 'continue' })
	return g
}
/** Reveal (with the only token in the bag) and read on. */
function testWith(g: Game, tok: string): Game {
	const x = structuredClone(g)
	x.bag = [tok]
	return read(apply(x, { t: 'reveal' }))
}
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code || l.code === code + 'b')!
const put = (g: Game, k: number, l: Location) => {
	g.invs[k].loc = l.id
}

test('Hemlock House: setup — the 1st floor in a row, six random rooms above, a Bedroom on the 4th floor, everyone in the Foyer', () => {
	const g = mk({ players: 2 })
	assert.equal(g.campaign, 'fhv')
	assert.equal(g.locs.length, 10)
	assert.equal(locAt(g, 0, 3)!.code, HOUSE.parlor)
	assert.equal(locAt(g, 1, 3)!.code, HOUSE.foyer)
	assert.equal(locAt(g, 2, 3)!.code, HOUSE.dining)
	for (const [x, y] of [[0, 2], [1, 2], [2, 2], [0, 1], [1, 1], [2, 1]]) assert.ok(locAt(g, x, y), `a room at ${x},${y}`)
	assert.ok(HOUSE.bedrooms.includes(locAt(g, 1, 0)!.code), 'a Bedroom on the 4th floor, middle column')
	assert.ok(!locAt(g, 0, 0) && !locAt(g, 2, 0))
	assert.ok(g.locs.every((l) => l.revealed && !isLiving(l)), 'every room Dormant side up')
	assert.equal(floorOf(locAt(g, 1, 0)!), 4)
	assert.ok(g.invs.every((i) => i.loc === at(g, HOUSE.foyer).id))
	assert.deepEqual(g.vale!.residents.map((r) => r.code).sort(), [VALE.william, VALE.judith].sort())
	assert.equal(g.vale!.residents.find((r) => r.code === VALE.william)!.loc, locAt(g, 1, 0)!.id)
	assert.equal(g.vale!.residents.find((r) => r.code === VALE.judith)!.loc, at(g, HOUSE.parlor).id)
	// encounter deck: the Day Two Downpour, the house's other sets; Out of the Walls, Pulled In and Fire! wait
	assert.ok(g.encDeck.includes(HOUSE.downpour) && g.encDeck.includes(HOUSE.spawn) && g.encDeck.includes(HOUSE.shadow) && g.encDeck.includes(HOUSE.locked))
	assert.ok(![HOUSE.walls, HOUSE.pulled, HOUSE.fire].some((c) => g.encDeck.includes(c)))
	assert.equal(g.setAside.filter((c) => c === HOUSE.walls).length, 4)
	assert.equal(g.setAside.filter((c) => c === HOUSE.pulled).length, 2)
	assert.equal(g.setAside.filter((c) => c === HOUSE.fire).length, 5)
	assert.ok(g.setAside.includes(HOUSE.cellar) && g.setAside.includes(HOUSE.story))
	assert.equal(g.agenda.stage, 1)
	assert.equal(g.house!.bagMade, false)
	assert.ok(g.bag.includes('tablet'))
	assert.equal(g.vale!.day, 2)
})

test('Hemlock House: Judith comes only if her log section exists and she is not crossed out', () => {
	assert.ok(!mk({ rel: { william: 1 } }).vale!.residents.some((r) => r.code === VALE.judith))
	assert.ok(!mk({ flags: ['judith_crossed_out'], rel: { judith: 2 } }).vale!.residents.some((r) => r.code === VALE.judith))
	assert.ok(mk({ rel: {}, flags: ['judith_saved_your_ass'] }).vale!.residents.some((r) => r.code === VALE.judith))
	const g = mk({ rel: { william: 1 } })
	assert.ok(g.house!.codex.includes('c7') && g.house!.codex.includes('sigma'), 'no Judith: codex 7 and Σ are closed')
})

test('Hemlock House: the kept hand is the opening hand, The Hemlock Curse comes back to it, trauma starts as damage', () => {
	const deck = starterDeck(INVESTIGATORS.find((c) => c.name === 'Roland Banks')!, weaknessPool()[0], 1).filter((c) => !PCARDS[c]?.permanent)
	const g = mk({
		decks: [[...deck, HEMLOCK_CURSE]],
		carry: [{ hand: deck.slice(0, 3), resources: 8, clues: 2 }],
		flags: ['curse_opening:' + INVESTIGATORS.find((c) => c.name === 'Roland Banks')!.code],
		trauma: [{ physical: 1, mental: 2 }],
	})
	const i = g.invs[0]
	assert.equal(g.prompt?.kind, 'turn', 'no mulligan')
	assert.ok(i.hand.some((c) => c.code === HEMLOCK_CURSE), 'The Hemlock Curse is in the opening hand')
	assert.equal(i.hand.length, 4)
	assert.equal(i.resources, 5)
	assert.equal(i.clues, 2)
	assert.equal(i.damage, 1)
	assert.equal(i.horror, 2)
})

test('Hemlock House: rooms connect to the rooms next to them; a Bedroom’s shroud is its floor + 1; the skull is the floor', () => {
	const g = mk()
	const foyer = at(g, HOUSE.foyer)
	assert.deepEqual(connected(g, foyer.id).sort(), [locAt(g, 0, 3)!.id, locAt(g, 2, 3)!.id, locAt(g, 1, 2)!.id].sort())
	const top = locAt(g, 1, 0)!
	assert.equal(shroud(g, top), 5)
	const i = g.invs[0]
	assert.equal(tokenValue(g, 'skull', i).v, -1, '1st floor')
	put(g, 0, top)
	assert.equal(tokenValue(g, 'skull', i).v, -4, '4th floor')
	assert.equal(tokenValue(g, 'tablet', i).v, -3)
	assert.equal(tokenValue(g, 'elder_thing', i).v, -4)
})

test('Hemlock House: seal a room with 1 clue per investigator, as a group (a Bedroom also draws or gives 2 resources)', () => {
	let g = mk({ players: 2 })
	const bed = locAt(g, 1, 0)!
	put(g, 0, bed)
	put(g, 1, bed)
	g.invs[0].clues = 1
	g.invs[1].clues = 1
	g.invs[0].resources = 0
	const ab = locAbilities(g, g.invs[0]).find((a) => a.what === 'seal')
	assert.ok(ab, 'seal ability')
	g = apply(g, { t: 'loc', loc: bed.id, what: 'seal' })
	assert.equal(g.prompt?.kind, 'choose')
	g = apply(g, { t: 'choose', id: 'gain' })
	assert.equal(locAt(g, 1, 0)!.seal, 1)
	assert.equal(houseSeals(g), 1)
	assert.equal(g.invs[0].clues + g.invs[1].clues, 0)
	assert.equal(g.invs[0].resources, 2)
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'seal'), 'already sealed')
})

test('Hemlock House: agenda 1 advances — the predation bag, Out of the Walls and Pulled In, a room comes alive near the most investigators', () => {
	let g = mk({ players: 2 })
	const dining = at(g, HOUSE.dining)
	put(g, 0, dining)
	put(g, 1, dining)
	g = read(runSteps(g, { k: 'advanceAgenda' }))
	assert.equal(g.agenda.stage, 2)
	assert.ok(g.house!.bagMade)
	// (the Living Dining Room's own predation test may already have drawn one)
	assert.deepEqual([...g.house!.pred, ...g.house!.predAside].sort(), ['cultist', 'cultist', 'elder_thing', 'tablet'])
	assert.equal(g.encDeck.filter((c) => c === HOUSE.walls).length, 4)
	assert.equal(g.encDeck.filter((c) => c === HOUSE.pulled).length, 2)
	assert.equal(g.enemies.filter((e) => e.site).length, 1)
	assert.equal(at(g, HOUSE.dining).code, HOUSE.dining + 'b', 'the Dining Room (where everyone is) wakes')
})

test('Hemlock House: an enemy-location is Massive, makes no attacks of opportunity, stays put and attacks in the enemy phase', () => {
	let g = mk()
	const foyer = at(g, HOUSE.foyer)
	g.bag = ['0']
	g = read(runSteps(g, { k: 'houseFlipPick', choice: foyer.id, inv: 0 }))
	const e = siteEnemy(g, at(g, HOUSE.foyer))!
	assert.ok(e, 'the Living Foyer is an enemy')
	assert.ok(g.invs[0].damage > 0, 'it attacked when it came alive')
	assert.ok(engagedWith(g, e, g.invs[0]), 'Massive: engaged with each investigator there')
	assert.equal(enemyHp(g, e), 3)
	// no attack of opportunity when you draw
	g = toTurn(g)
	const dmg = g.invs[0].damage
	g = toTurn(apply(g, { t: 'draw' }))
	assert.equal(g.invs[0].damage, dmg)
	// moving away leaves it behind
	const parlor = at(g, HOUSE.parlor)
	g = toTurn(apply(g, { t: 'move', loc: parlor.id }))
	assert.equal(siteEnemy(g, at(g, HOUSE.foyer))!.loc, at(g, HOUSE.foyer).id)
	assert.ok(!engagedWith(g, siteEnemy(g, at(g, HOUSE.foyer))!, g.invs[0]))
})

test('Hemlock House: a defeated enemy-location goes to the victory display and the rooms above slide down', () => {
	let g = mk()
	const mid = locAt(g, 1, 2)!
	const above = [locAt(g, 1, 1)!.id, locAt(g, 1, 0)!.id]
	put(g, 0, mid)
	g = read(runSteps(g, { k: 'houseFlipPick', choice: mid.id, inv: 0 }))
	g = toTurn(g)
	const e = siteEnemy(g, g.locs.find((l) => l.id === mid.id)!)!
	g = toTurn(read(runSteps(g, { k: 'hitEnemy', inv: 0, enemy: e.uid, n: 30, src: 'enc' })))
	assert.ok(!g.locs.some((l) => l.id === mid.id))
	assert.equal(g.house!.defeated, 1)
	assert.ok(g.victory.includes(mid.code + 'b'))
	assert.equal(g.locs.find((l) => l.id === above[0])!.y, 2, 'the 3rd floor room is now on the 2nd floor')
	assert.equal(g.locs.find((l) => l.id === above[1])!.y, 1)
	assert.equal(g.invs[0].loc, above[0], 'the investigator lands in the room that slid down')
	assert.equal(g.vale!.residents.find((r) => r.code === VALE.william)!.loc, above[1], 'William slid down with his room')
})

test('Hemlock House: when the whole middle column is gone, the left column slides next to the right one', () => {
	let g = mk()
	g.vale!.residents = []
	const ids = [0, 1, 2, 3].map((y) => locAt(g, 1, y)!.id)
	put(g, 0, at(g, HOUSE.parlor))
	for (const id of ids) {
		const l = g.locs.find((x) => x.id === id)!
		g = read(runSteps(g, { k: 'houseFlipPick', choice: id, inv: 0 }))
		const e = siteEnemy(g, l) ?? g.enemies.find((x) => x.site === id)!
		g = read(runSteps(g, { k: 'hitEnemy', inv: 0, enemy: e.uid, n: 30, src: 'enc' }))
		if (g.prompt?.kind === 'choose') g = read(apply(g, { t: 'choose', id: g.prompt.options[0].id }))
	}
	assert.ok(!g.locs.some((l) => l.x === 0), 'nothing left in column 0')
	assert.ok(g.locs.some((l) => l.x === 1) && g.locs.some((l) => l.x === 2))
	assert.equal(at(g, HOUSE.parlor).x, 1)
})

test('Hemlock House: predation tests — cultist sets aside, tablet attacks (or draws) and refills, elder thing wakes a room near the lead', () => {
	let g = mk()
	g = read(runSteps(g, { k: 'advanceAgenda' }))
	g = toTurn(g)
	const h = () => g.house!
	g.house!.pred = ['cultist']
	g.house!.predAside = []
	g = read(runSteps(g, { k: 'housePredation' }))
	assert.deepEqual(h().predAside, ['cultist'])
	// elder thing: the unsealed Dormant room nearest to the lead investigator wakes
	const living = g.enemies.filter((e) => e.site).length
	g.house!.pred = ['elder_thing']
	put(g, 0, at(g, HOUSE.foyer))
	g = read(runSteps(g, { k: 'housePredation' }))
	if (g.prompt?.kind === 'choose') g = read(apply(g, { t: 'choose', id: g.prompt.options[0].id }))
	assert.equal(g.enemies.filter((e) => e.site).length, living + 1)
	// tablet: no investigator at an enemy-location → the lead draws an encounter card; every token goes back
	g = toTurn(g)
	g.invs[0].loc = g.locs.find((l) => !isLiving(l))!.id
	g.house!.pred = ['tablet']
	const deck = g.encDeck.length
	g = runSteps(g, { k: 'housePredation' })
	g = toTurn(g)
	assert.ok(g.encDeck.length < deck || g.encDiscard.length > 0, 'the lead drew from the encounter deck')
	assert.deepEqual([...h().pred].sort(), ['cultist', 'elder_thing', 'tablet'])
	assert.equal(h().predAside.length, 0)
})

test('Hemlock House: chaos tokens — cultist exhausts your enemy-location, tablet heals the nearest one, elder thing joins the predation bag', () => {
	let g = mk()
	g = toTurn(read(runSteps(g, { k: 'advanceAgenda' })))
	g.bag.push('elder_thing')
	const foyer = at(g, HOUSE.foyer)
	if (!isLiving(foyer)) g = toTurn(read(runSteps(g, { k: 'houseFlipPick', choice: foyer.id, inv: 0 })))
	const e = siteEnemy(g, at(g, HOUSE.foyer))!
	e.exhausted = false
	e.damage = 2
	g.invs[0].loc = at(g, HOUSE.foyer).id
	g.prompt = { kind: 'turn', inv: 0 }
	g.active = 0
	g.invs[0].actions = 3
	g = apply(g, { t: 'draw' })
	g = toTurn(g)
	// a test at the Living Foyer: cultist
	g = runSteps(g, { k: 'test', inv: 0, skill: 'w', diff: 9, kind: 'other', label: 'x', bonus: 0, bonusNotes: [], extraDamage: 0, extraClues: 0, onWin: [], onFail: [] })
	g = testWith(g, 'cultist')
	assert.ok(siteEnemy(g, at(g, HOUSE.foyer))!.exhausted)
	g = runSteps(g, { k: 'test', inv: 0, skill: 'w', diff: 9, kind: 'other', label: 'x', bonus: 0, bonusNotes: [], extraDamage: 0, extraClues: 0, onWin: [], onFail: [] })
	g = testWith(g, 'tablet')
	assert.equal(siteEnemy(g, at(g, HOUSE.foyer))!.damage, 1)
	const before = g.house!.pred.filter((t) => t === 'elder_thing').length
	g.bag.push('elder_thing')
	g = runSteps(g, { k: 'test', inv: 0, skill: 'w', diff: 9, kind: 'other', label: 'x', bonus: 0, bonusNotes: [], extraDamage: 0, extraClues: 0, onWin: [], onFail: [] })
	g = testWith(g, 'elder_thing')
	assert.equal(g.house!.pred.filter((t) => t === 'elder_thing').length, before + 1)
})

test('Hemlock House: Dark and Stormy sets the leftmost top-floor room on fire; Fire! burns everything with health there', () => {
	let g = mk()
	g = toTurn(read(runSteps(g, { k: 'advanceAgenda' })))
	g = toTurn(read(runSteps(g, { k: 'advanceAgenda' })))
	assert.equal(g.agenda.stage, 3)
	const fire = g.house!.attached.find((a) => a.code === HOUSE.fire)!
	assert.ok(fire)
	const top = Math.min(...g.locs.map((l) => l.y))
	const burning = g.locs.find((l) => l.id === fire.loc)!
	assert.equal(burning.y, top)
	assert.equal(burning.x, Math.min(...g.locs.filter((l) => l.y === top).map((l) => l.x)))
	assert.equal(g.encDeck.filter((c) => c === HOUSE.fire).length, 4)
	put(g, 0, burning)
	const dmg = g.invs[0].damage
	g = toTurn(runSteps(g, { k: 'houseRoundEnds' }))
	assert.equal(g.invs[0].damage, dmg + 1, '1 direct damage at the end of the round')
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what.startsWith('fire:')), 'you can try to put it out')
})

test('Hemlock House: during agenda 2, place your clues on a Dormant room (or remove its seal) to wake it', () => {
	let g = mk()
	g = toTurn(read(runSteps(g, { k: 'advanceAgenda' })))
	const room = g.locs.find((l) => !isLiving(l) && !g.invs.some((i) => i.loc === l.id))!
	put(g, 0, room)
	g.invs[0].clues = 2
	g = toTurn(read(apply(g, { t: 'loc', loc: room.id, what: 'stirClues' })))
	const l = g.locs.find((x) => x.id === room.id)!
	assert.ok(isLiving(l))
	assert.equal(g.invs[0].clues, 1)
	const room2 = g.locs.find((x) => !isLiving(x) && x.id !== room.id)!
	room2.seal = 1
	put(g, 0, room2)
	g = toTurn(read(apply(g, { t: 'loc', loc: room2.id, what: 'stirSeal' })))
	assert.ok(isLiving(g.locs.find((x) => x.id === room2.id)!))
	assert.equal(g.locs.find((x) => x.id === room2.id)!.seal, 0)
})

test('Hemlock House: 7 rooms sealed at the end of the round opens The Heart of the House and the Shapeless Cellar', () => {
	let g = mk({ players: 2 })
	const rooms = g.locs.slice(0, 7)
	for (const l of rooms) l.seal = 1
	g = toTurn(runSteps(g, { k: 'houseObjective' }))
	assert.equal(g.act.stage, 2)
	assert.equal(g.house!.act2, 'heart')
	const cellar = at(g, HOUSE.cellar)
	assert.equal(cellar.y, 4)
	assert.equal(cellar.x, 1)
	assert.equal(floorOf(cellar), 0)
	assert.equal(cellar.clues, 6)
	assert.ok(siteEnemy(g, cellar))
	assert.equal(enemyHp(g, siteEnemy(g, cellar)!), 10)
	assert.ok(connected(g, cellar.id).includes(at(g, HOUSE.foyer).id))
})

test('Hemlock House: more rooms torn down than sealed opens Against the House; the last room falling wins (R1)', () => {
	let g = mk()
	g.house!.defeated = 7
	g = toTurn(runSteps(g, { k: 'houseObjective' }))
	assert.equal(g.house!.act2, 'against')
	g.vale!.residents = []
	g.locs = [at(g, HOUSE.foyer)]
	put(g, 0, g.locs[0])
	g = read(runSteps(g, { k: 'houseFlipPick', choice: g.locs[0].id, inv: 0 }))
	g = toTurn(g)
	const e = siteEnemy(g, g.locs[0])!
	g = read(runSteps(g, { k: 'hitEnemy', inv: 0, enemy: e.uid, n: 99, src: 'enc' }))
	assert.ok(g.over)
	assert.equal(g.over!.resolution, 'R1')
	assert.ok(!g.invs[0].defeated)
	assert.ok(g.over!.log!.some((l) => l.includes('Hemlock House')))
})

test('Hemlock House: The Heart of the House — an enemy-location drags you to the Cellar; clearing it lays the house to rest (R1)', () => {
	let g = mk()
	for (const l of g.locs.slice(0, 7)) l.seal = 1
	g = toTurn(runSteps(g, { k: 'houseObjective' }))
	const cellar = at(g, HOUSE.cellar)
	// an enemy-location attacks you: you are pulled down to the Shapeless Cellar
	const top = locAt(g, 1, 0)!
	top.seal = 0
	put(g, 0, top)
	g = read(runSteps(g, { k: 'houseFlipPick', choice: top.id, inv: 0 }))
	g = toTurn(g)
	const e = siteEnemy(g, g.locs.find((l) => l.id === top.id)!)!
	g = toTurn(runSteps(g, { k: 'attack', enemy: e.uid, inv: 0, exhaust: false, force: true }))
	assert.equal(g.invs[0].loc, cellar.id)
	// discover the Cellar's last clue: it goes to the victory display → Laid to Rest
	g.locs.find((l) => l.id === cellar.id)!.clues = 1
	g = read(runSteps(g, { k: 'discover', inv: 0, n: 1 }))
	assert.ok(g.over, 'the scenario ended')
	assert.equal(g.over!.resolution, 'R1')
	assert.ok(g.locs.every((l) => !isLiving(l) && l.seal === 1), 'every room flipped back and sealed')
	assert.ok(g.victory.includes(HOUSE.cellar))
	assert.ok(g.over!.log!.some((l) => l.startsWith('8 or more seals')), 'the seal bonus')
	assert.ok(g.over!.xp >= 2)
})

test('Hemlock House: The Walls Close In — everyone still inside is defeated with 1 mental trauma (no resolution)', () => {
	let g = mk({ players: 2 })
	g.agenda.stage = 3
	g.house!.bagMade = true
	g.invs[1].resigned = true
	g = read(runSteps(g, { k: 'advanceAgenda' }))
	assert.ok(g.over)
	assert.equal(g.over!.resolution, 'no_resolution')
	assert.ok(g.invs[0].defeated)
	assert.equal(g.over!.trauma[0].mental, 1)
	assert.equal(g.over!.trauma[1].mental, 0)
})

test('Hemlock House: codex 4 and 7 — take control of William, bring him to Judith, and settle the argument (codex Σ)', () => {
	let g = mk()
	const i = g.invs[0]
	const top = locAt(g, 1, 0)!
	put(g, 0, top)
	assert.ok(parleyOptions(g, i).some((o) => o.code === VALE.william && o.ok), 'parley with William')
	g.bag = ['0']
	i.skills.i = 5
	g = apply(g, { t: 'parley', code: VALE.william })
	g = testWith(g, '0')
	g = toTurn(g)
	assert.ok(g.house!.allies.some((a) => a.code === VALE.william && a.owner === 0), 'William comes along')
	assert.ok(!g.vale!.residents.some((r) => r.code === VALE.william))
	assert.equal(skillValue(g, g.invs[0], 'i'), 6, '+1 intellect while you control William')
	assert.ok(!parleyOptions(g, g.invs[0]).some((o) => o.code === VALE.william), 'again only with Judith in the same room')
	// to the Parlor, where Judith is
	g.invs[0].loc = at(g, HOUSE.parlor).id
	g.invs[0].resources = 5
	assert.ok(parleyOptions(g, g.invs[0]).some((o) => o.code === VALE.judith && o.ok))
	g = apply(g, { t: 'parley', code: VALE.judith })
	g = read(g)
	assert.equal(g.prompt?.kind, 'choose')
	assert.equal(g.invs[0].resources, 3, 'Judith’s parley costs 2 resources on Day 2')
	g = read(apply(g, { t: 'choose', id: 'judith' }))
	while (g.prompt?.kind === 'choose') g = read(apply(g, { t: 'choose', id: 'skip' }))
	assert.ok(g.house!.aside.includes(VALE.william), 'William leaves')
	assert.equal(g.vale!.rel.judith, 2)
	assert.equal(g.house!.xp, 1)
	assert.ok(g.house!.codex.includes('c4') && g.house!.codex.includes('c7') && g.house!.codex.includes('sigma'))
})

test('Hemlock House: encounter cards — Out of the Walls wakes your room, Locked Door blocks investigating, Desiccation costs damage', () => {
	let g = mk()
	const foyer = at(g, HOUSE.foyer)
	g = toTurn(runSteps(g, { k: 'revealEnc', inv: 0, code: HOUSE.walls }))
	g = testWith(g, '-8')
	assert.ok(isLiving(g.locs.find((l) => l.id === foyer.id)!))
	// Locked Door goes to the room with the most clues
	g = toTurn(g)
	g = toTurn(runSteps(g, { k: 'revealEnc', inv: 0, code: HOUSE.locked }))
	const locked = g.house!.attached.find((a) => a.code === HOUSE.locked)!
	const l = g.locs.find((x) => x.id === locked.loc)!
	assert.equal(l.clues, Math.max(...g.locs.map((x) => x.clues)))
	assert.ok(!canInvestigate(g, l))
	// Desiccation: playing a card costs 1 damage
	g = toTurn(runSteps(g, { k: 'revealEnc', inv: 0, code: HOUSE.desiccation }))
	assert.equal(g.house!.desiccation, 1)
	const i = g.invs[0]
	i.resources = 20
	i.hand.push({ uid: 9999, code: Object.values(PCARDS).find((c) => c.type === 'event' && c.cost === 0 && /Emergency Cache/.test(c.name))!.code })
	const dmg = i.damage
	g.prompt = { kind: 'turn', inv: 0 }
	g.active = 0
	i.actions = 3
	g = toTurn(apply(g, { t: 'play', uid: 9999 }))
	while (g.prompt?.kind === 'assign') g = apply(g, { t: 'assign', target: 'inv', kind: 'damage' })
	assert.equal(g.invs[0].damage, dmg + 1)
	g = toTurn(runSteps(g, { k: 'houseRoundEnds' }))
	assert.equal(g.house!.desiccation, 0, 'discarded at the end of the round')
})

test('Hemlock House: Downpour costs actions (next turn if it’s not yours); Miasmatic Shadow shrugs off plain attacks', () => {
	let g = mk()
	g.active = null
	g.phase = 'mythos'
	g = runSteps(g, { k: 'revealEnc', inv: 0, code: HOUSE.downpour })
	g = read(g)
	g = testWith(g, '-8')
	assert.equal(g.prompt?.kind, 'choose')
	g = apply(g, { t: 'choose', id: 'action' })
	while (g.prompt?.kind === 'choose') g = apply(g, { t: 'choose', id: 'action' })
	assert.ok((g.house!.lose[0] ?? 0) >= 1)
	// the Shadow: a fight with no Spell, Relic or Science deals no damage
	g = mk()
	g = toTurn(runSteps(g, { k: 'revealEnc', inv: 0, code: HOUSE.shadow }))
	const e = g.enemies.find((x) => x.code === HOUSE.shadow)!
	assert.equal(e.engaged, null, 'Aloof: it does not engage')
	g = read(runSteps(g, { k: 'hitEnemy', inv: 0, enemy: e.uid, n: 2 }))
	assert.equal(g.enemies.find((x) => x.code === HOUSE.shadow)!.damage, 0)
	g = read(runSteps(g, { k: 'hitEnemy', inv: 0, enemy: e.uid, n: 2, src: 'enc' }))
	assert.equal(g.enemies.find((x) => x.code === HOUSE.shadow)!.damage, 2)
})

test('Hemlock House: Fungal Rot blanks an Item; Washroom sends a clue down; a Library’s secret passage connects', () => {
	let g = mk()
	const i = g.invs[0]
	const item = Object.values(PCARDS).find((c) => c.type === 'asset' && /\bItem\b/.test(c.traits ?? '') && /Magnifying Glass/.test(c.name))!
	i.play.push({ uid: 7777, code: item.code, owner: 0, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0 })
	const intel = skillValue(g, i, 'i', 'investigate')
	g = toTurn(runSteps(g, { k: 'revealEnc', inv: 0, code: HOUSE.rot }))
	assert.ok(g.invs[0].threat.some((t) => t.code === HOUSE.rot))
	assert.equal(skillValue(g, g.invs[0], 'i', 'investigate'), intel - 1, 'the Magnifying Glass no longer helps')
	// Washroom
	const wash = g.locs.find((l) => HOUSE.washrooms.includes(l.code) && locAt(g, l.x, l.y + 1))
	if (wash) {
		put(g, 0, wash)
		const below = locAt(g, wash.x, wash.y + 1)!
		const n = below.clues
		g = toTurn(apply(g, { t: 'loc', loc: wash.id, what: 'wash' }))
		assert.equal(locAt(g, wash.x, wash.y + 1)!.clues, n + 1)
		assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'wash'), 'once per turn')
	}
	// Library passage
	const lib = g.locs.find((l) => HOUSE.libraries.includes(l.code))
	if (lib) {
		put(g, 0, lib)
		lib.clues = 1
		g = runSteps(g, { k: 'discover', inv: 0, n: 1 })
		assert.equal(g.prompt?.kind, 'choose')
		const target = at(g, HOUSE.dining)
		g = toTurn(apply(g, { t: 'choose', id: target.id }))
		assert.ok(connected(g, lib.id).includes(target.id))
		assert.ok(connected(g, target.id).includes(lib.id))
	}
})

test('Hemlock House: the Parlor deals 2 damage to an enemy next door; the Foyer moves you for free and lets you resign', () => {
	let g = mk()
	const foyer = at(g, HOUSE.foyer)
	put(g, 0, at(g, HOUSE.parlor))
	g = read(runSteps(g, { k: 'houseFlipPick', choice: foyer.id, inv: 0 }))
	g = toTurn(g)
	g.invs[0].clues = 1
	const e = siteEnemy(g, g.locs.find((l) => l.id === foyer.id)!)!
	g = apply(g, { t: 'loc', loc: at(g, HOUSE.parlor).id, what: 'parlor' })
	g = apply(g, { t: 'choose', id: String(e.uid) })
	assert.equal(g.enemies.find((x) => x.uid === e.uid)!.damage, 2)
	g = toTurn(apply(g, { t: 'choose', id: 'skip' }))
	assert.equal(g.invs[0].clues, 0)
	// Foyer: resign
	let h = mk({ players: 2 })
	h = toTurn(apply(h, { t: 'loc', loc: at(h, HOUSE.foyer).id, what: 'resign' }))
	assert.ok(h.invs[0].resigned)
	assert.ok(!h.over)
})

for (const players of [1, 2, 3, 4]) {
	test(`bot plays Hemlock House with ${players} investigator${players > 1 ? 's' : ''}`, () => {
		for (let seed = 1; seed <= 5; seed++) {
			const r = rand(seed * 13 + players)
			const invs = Array.from({ length: players }, (_, k) => INVESTIGATORS[(seed * 7 + k * 13) % INVESTIGATORS.length])
			let g: Game = newGame({
				investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[seed % 6], seed) })),
				difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[seed % 4],
				seed,
				scenario: 'hemlock_house',
				vale: { rel: { judith: 1, william: 1 }, added: ['tablet'], day: 2 },
			})
			let moves = 0
			while (!g.over && moves < 8000) {
				assert.ok(g.prompt, `stuck without a prompt (round ${g.round}, ${g.phase}) ${JSON.stringify(g.steps.slice(0, 3))}`)
				g = apply(g, botMove(g, r))
				moves++
			}
			assert.ok(g.over, `seed ${seed} did not finish`)
			assert.ok(['R1', 'no_resolution'].includes(g.over!.resolution))
			for (const i of g.invs) assert.ok(i.resources >= 0 && i.clues >= 0)
		}
	})
}

for (const which of ['heart', 'against'] as const)
	test(`bot plays act 2 of Hemlock House (${which === 'heart' ? 'The Heart of the House' : 'Against the House'}) to the end`, () => {
		for (let seed = 1; seed <= 6; seed++) {
			const r = rand(seed * 31)
			let g = mk({ players: 1 + (seed % 3), seed })
			for (const i of g.invs) (i.hp = 30), (i.san = 30)
			if (which === 'heart') for (const l of g.locs.slice(0, 7)) l.seal = 1
			else g.house!.defeated = 7
			g = runSteps(g, { k: 'houseObjective' })
			let moves = 0
			while (!g.over && moves < 8000) {
				assert.ok(g.prompt, `stuck without a prompt (round ${g.round}, ${g.phase}) ${JSON.stringify(g.steps.slice(0, 3))}`)
				g = apply(g, botMove(g, r))
				moves++
			}
			assert.ok(g.over, `seed ${seed} did not finish`)
		}
	})
