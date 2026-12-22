// The Lair of Dagon (The Innsmouth Conspiracy, Scenario VII): the hall and its crests, the caves around the Entryway,
// Dagon asleep and awake, curse and bless tokens, the encounter cards, the campaign log.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ENC, GUIDE, INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import { actCard, agendaCard, apply, connected, dagonWakesAt, DEEP, ELINA, enemyHp, enemyStat, engagedWith, fightTargets, floodMax, inBag, isAloof, LAIR, LAIR_CAVES, lairKnows, lairOpen, locAbilities, newGame, PIT, REEF, skillValue, tokenValue, weaknessPool, type Enemy, type Game, type Intent, type Key, type Step } from './engine'
import { botMove } from './bot'
import { lairApply, type TicLog } from '../store'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}
const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
const CULT = 'an encounter with a secret cult'
const TOGETHER = 'a decision to stick together'
const JAIL = 'a jailbreak'
type O = { players?: number; seed?: number; memories?: string[]; flags?: string[]; added?: string[]; difficulty?: 'standard' | 'hard'; extra?: string[] }
function fresh(o: O = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c, k) => ({ code: c.code, deck: [...starterDeck(c, weaknessPool()[0], 1), ...(k ? [] : (o.extra ?? []))] })),
		difficulty: o.difficulty ?? 'standard', seed: o.seed ?? 5, scenario: 'the_lair_of_dagon', tic: { memories: o.memories ?? [], flags: o.flags ?? [], added: o.added },
	})
}
function toTurn(g: Game): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && n++ < 100) {
		const p = g.prompt
		if (p.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else if (p.kind === 'pickInv') g = apply(g, { t: 'pickInv', inv: p.options[0] })
		else if (p.kind === 'choose') g = apply(g, { t: 'choose', id: p.options[0].id })
		else if (['notice', 'manual', 'result'].includes(p.kind)) g = apply(g, { t: 'continue' })
		else break
	}
	return g
}
const mk = (o: O = {}) => toTurn(fresh(o))
function step(g: Game, ...s: Step[]): Game {
	const x = structuredClone(g)
	x.prompt = null
	x.steps.unshift(...s)
	return apply(x, { t: 'tool', inv: 0, what: 'action', delta: 0 })
}
/** Click through windows and tests (passing or failing them), take damage on the investigator; stop at a real choice. */
function settle(g: Game, pass = true): Game {
	let n = 0
	while (g.prompt && !['turn', 'choose', 'pickInv', 'pickHand'].includes(g.prompt.kind) && !g.over && n++ < 120) {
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
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code)!
const abil = (g: Game, k = 0) => locAbilities(g, g.invs[k]).map((x) => x.what)
const use = (g: Game, what: string, k = 0) => {
	assert.ok(abil(g, k).includes(what), `${what} is offered: ${abil(g, k)}`)
	return step(g, { k: 'locAbility', inv: k, what })
}
const pickId = (g: Game, id: string) => {
	const x = apply(g, { t: 'choose', id })
	assert.notEqual(x, g, `can choose ${id}`)
	return x
}
const opts = (g: Game) => (g.prompt?.kind === 'choose' ? g.prompt.options.map((o) => o.id) : [])
const count = (a: string[], c: string) => a.filter((x) => x === c).length
function edit(g: Game, f: (g: Game) => void): Game {
	const x = structuredClone(g)
	f(x)
	return x
}
/** Stand an investigator at a location (revealed quietly, its clues gone). */
const put = (g: Game, code: string, k = 0) =>
	edit(g, (g) => {
		const l = at(g, code)
		g.invs[k].loc = l.id
		l.revealed = true
	})
const bring = (g: Game, code: string, loc: string, o: Partial<Enemy> = {}) => edit(g, (g) => void g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc, keys: [], ...o } as Enemy))
const en = (g: Game, code: string) => g.enemies.find((e) => e.code === code)
const draw = (g: Game, code: string, k = 0) => step(g, { k: 'revealEnc', inv: k, code })
const hold = (g: Game, keys: Key[], k = 0) => edit(g, (g) => { g.invs[k].keys.push(...keys); g.keysAside.up = g.keysAside.up.filter((x) => !keys.includes(x)); g.keysAside.down = g.keysAside.down.filter((x) => !keys.includes(x)) })
const calm = (g: Game) => edit(g, (g) => void (g.enemies = []))
/** Act 2: the purple key and the clues, everyone at the Entryway. */
function two(g: Game): Game {
	const x = edit(hold(calm(g), ['purple']), (g) => { g.invs[0].clues = 3 * g.invs.length; for (const i of g.invs) i.loc = at(g, LAIR.entryway).id })
	return settle(use(x, 'caves'))
}
/** Act 3: the Doorway found, the green key and the clues spent. */
function three(g: Game): Game {
	let x = put(two(g), LAIR.doorway)
	x = edit(hold(x, ['green']), (g) => void (g.invs[0].clues = 3 * g.invs.length))
	return settle(use(x, 'depths'))
}

const PRINTED: Record<string, string[]> = {
	[LAIR.entryway]: [LAIR.blood, LAIR.deep, LAIR.foul],
	[LAIR.blood]: [LAIR.entryway],
	[LAIR.deep]: [LAIR.entryway],
	[LAIR.foul]: [LAIR.entryway, LAIR.loyalty, LAIR.rebirth, LAIR.silence],
	[LAIR.loyalty]: [LAIR.foul],
	[LAIR.rebirth]: [LAIR.foul],
	[LAIR.silence]: [LAIR.foul],
}

test('setup: the seven places of the hall, the printed connections, the keys, the cards set aside', () => {
	const g = mk({ players: 2 })
	assert.deepEqual(g.locs.map((l) => l.code).sort(), Object.keys(PRINTED).sort())
	for (const l of g.locs) assert.deepEqual(connected(g, l.id).map((id) => g.locs.find((x) => x.id === id)!.code).sort(), [...PRINTED[l.code]].sort())
	assert.ok(g.invs.every((i) => i.loc === at(g, LAIR.entryway).id))
	assert.deepEqual([...g.keysAside.up].sort(), ['black', 'blue', 'green', 'purple', 'red'])
	assert.deepEqual([...g.keysAside.down].sort(), ['white', 'yellow'])
	// Lair 13, Agents of Dagon 4, Dark Cult 6, Locked Doors 2
	assert.equal(g.encDeck.length + g.encDiscard.length, 15 + 4 + 6 + 2)
	for (const c of [LAIR.apostle, LAIR.dagon, LAIR.awake, LAIR.tidal, LAIR.syzygy]) assert.ok(!g.encDeck.includes(c))
	// the pairs of halls are shuffled: nothing gives away which is which
	const seen = new Set(Array.from({ length: 12 }, (_, k) => { const x = fresh({ seed: k + 1 }); return `${at(x, LAIR.blood).x}${at(x, LAIR.loyalty).x}` }))
	assert.equal(seen.size, 4)
})

test('the campaign log decides the tokens, the agendas, Dawson and the guard', () => {
	const bag = (n: number) => { const g = fresh({ memories: Array.from({ length: n }, (_, k) => 'm' + k) }); return [inBag(g, 'bless'), inBag(g, 'curse')] }
	assert.deepEqual([bag(0), bag(4), bag(5), bag(7), bag(8)], [[5, 0], [5, 0], [0, 2], [0, 2], [0, 5]])
	const none = mk()
	assert.equal(agendaCard(none).code, LAIR.agenda1.v2)
	assert.ok(!none.invs[0].play.some((c) => c.code === ELINA.dawson))
	const g = mk({ memories: [CULT, TOGETHER, JAIL], flags: ['kidnapper:marsh'] })
	assert.equal(agendaCard(g).code, LAIR.agenda1.v1)
	assert.equal(g.lair!.agenda2, 'v1')
	assert.equal(g.lair!.guard, ELINA.barnabas)
	assert.ok(g.invs[0].play.some((c) => c.code === ELINA.dawson))
	assert.ok(!mk({ extra: ['07083'] }).invs[0].deck.some((c) => c.code === '07083'))
	assert.ok(mk({ extra: [DEEP.teachings] }).invs[0].play.some((c) => c.code === DEEP.teachings))
})

test('the halls: keys and the Apostle on reveal, the locked third floor, the crests spent on the scenario card', () => {
	let g = mk()
	const enter = (g: Game, code: string) => settle(step(g, { k: 'moveTo', inv: 0, loc: at(g, code).id }))
	assert.deepEqual(at(enter(g, LAIR.blood), LAIR.blood).keys, ['red'])
	assert.equal(at(enter(g, LAIR.deep), LAIR.deep).flood, 1)
	g = enter(g, LAIR.foul)
	assert.equal(lairOpen(g, g.invs[0], at(g, LAIR.silence).id), false)
	assert.equal(apply(g, { t: 'move', loc: at(g, LAIR.silence).id }), g)
	const reb = enter(g, LAIR.rebirth)
	const ap = en(reb, LAIR.apostle)!
	assert.deepEqual([ap.engaged, ap.keys, enemyHp(reb, ap)], [0, ['black'], 4])
	// damage adds a curse; its killer takes the black key
	const c0 = inBag(reb, 'curse')
	const hit = settle(step(reb, { k: 'hitEnemy', inv: 0, enemy: ap.uid, n: 1 }))
	assert.equal(inBag(hit, 'curse'), c0 + 1)
	const dead = settle(step(hit, { k: 'hitEnemy', inv: 0, enemy: ap.uid, n: 3 }))
	assert.ok(dead.invs[0].keys.includes('black') && dead.victory.includes(LAIR.apostle))
	g = settle(use(put(dead, LAIR.foul), 'third'))
	assert.ok(lairKnows(g, 'third'))
	assert.deepEqual(g.lair!.spent, ['black'])
	g = enter(g, LAIR.silence)
	assert.deepEqual(at(g, LAIR.silence).keys, ['purple'])
	assert.equal(tokenValue(g, 'skull', g.invs[0]).v, -1)
})

test('the Y’ha-nthlei Statue: from the altar, its strike, its Blessed side; Hall of Loyalty; keys change hands', () => {
	let g = hold(put(calm(mk({ players: 2, memories: ['1', '2', '3', '4', '5'] })), LAIR.deep), ['red', 'blue'])
	g = settle(use(g, 'statue'))
	assert.ok(g.invs[0].play.some((c) => c.code === LAIR.statue))
	assert.ok(!abil(g).includes('strike'))
	g = bring(g, LAIR.acolyte, at(g, LAIR.deep).id)
	const c0 = inBag(g, 'curse')
	const s = settle(use(g, 'strike'))
	assert.equal(inBag(s, 'curse'), c0 + 2)
	assert.ok(!en(s, LAIR.acolyte))
	const b = settle(use(s, 'turn'))
	assert.ok(b.invs[0].play.some((c) => c.code === LAIR.blessed && !c.exhausted))
	const p = settle(use(b, 'purify'))
	assert.deepEqual([inBag(p, 'curse'), inBag(p, 'bless')], [c0, 2])
	// Hall of Loyalty: three different boons
	let l = edit(hold(put(calm(mk()), LAIR.loyalty), ['blue']), (g) => void (g.invs[0].damage = 2))
	const [bl, res, hand] = [inBag(l, 'bless'), l.invs[0].resources, l.invs[0].hand.length]
	l = use(l, 'loyalty')
	for (const id of ['heal', 'bless', 'res']) l = settle(pickId(l, id))
	assert.equal(l.prompt?.kind, 'turn')
	assert.deepEqual([l.invs[0].damage, inBag(l, 'bless') - bl, l.invs[0].resources - res, l.invs[0].hand.length], [1, 4, 3, hand])
	// give keys
	const two = edit(hold(calm(mk({ players: 2 })), ['blue', 'red']), () => {})
	const gave = settle(pickId(use(two, 'give'), '1:all'))
	assert.deepEqual([gave.invs[0].keys, gave.invs[1].keys], [[], ['blue', 'red']])
})

test('act 1b: the hall is gone, seven caves around the Entryway, everything rises, the omens join the deck', () => {
	let g = calm(mk({ players: 2 }))
	// not everyone is at the Entryway: nothing happens until they are
	g = edit(hold(g, ['purple']), (g) => { g.invs[0].clues = 6; g.invs[1].loc = at(g, LAIR.foul).id; at(g, LAIR.foul).revealed = true; at(g, LAIR.deep).revealed = true })
	g = bring(g, LAIR.wizard, at(g, LAIR.blood).id)
	g = settle(use(g, 'caves'))
	assert.equal(g.act.stage, 1)
	assert.equal(g.invs[0].clues, 0)
	g = settle(step(g, { k: 'moveTo', inv: 1, loc: at(g, LAIR.entryway).id }))
	assert.equal(g.act.stage, 2)
	assert.equal(g.locs.length, 8)
	assert.ok(g.victory.includes(LAIR.deep))
	assert.equal(g.enemies.length, 0)
	assert.deepEqual(g.locs.slice(1).map((l) => `${l.x},${l.y}`).sort(), LAIR_CAVES.map((c) => c.join()).sort())
	assert.ok(g.locs.every((l) => l.flood === 1))
	const entry = at(g, LAIR.entryway)
	assert.equal(connected(g, entry.id).length, 7)
	for (const l of g.locs.slice(1)) assert.deepEqual(connected(g, l.id), [entry.id])
	assert.deepEqual([count(g.encDeck, LAIR.syzygy), count(g.encDeck, LAIR.tidal)], [2, 2])
	assert.ok(g.encDeck.includes(LAIR.wizard))
	// the doorway's green key goes where the most clues are
	const e = settle(step(edit(g, (g) => { const r = at(g, PIT.undergroundRiver); r.revealed = true; r.clues = 4 }), { k: 'moveTo', inv: 0, loc: at(g, LAIR.doorway).id }))
	assert.deepEqual(at(e, PIT.undergroundRiver).keys, ['green'])
	// Tidal Pools hold the white and yellow keys, facedown
	const pool = settle(step(g, { k: 'moveTo', inv: 0, loc: at(g, PIT.tidalPool).id }))
	assert.deepEqual(at(pool, PIT.tidalPool).keys, ['?'])
	assert.equal(settle(step(g, { k: 'moveTo', inv: 0, loc: at(g, PIT.underwaterCavern).id })).locs.find((l) => l.id === at(g, PIT.underwaterCavern).id)!.flood, 2)
})

test('no two lines of the map cross, wherever the Doorway is', () => {
	for (let seed = 1; seed < 25; seed++) {
		const g = three(mk({ seed }))
		const lair = at(g, LAIR.lair)
		assert.equal(g.locs.filter((l) => l.x === lair.x && l.y === lair.y).length, 1)
		assert.deepEqual(connected(g, lair.id), [at(g, LAIR.doorway).id])
		const near = Math.hypot(lair.x - at(g, LAIR.doorway).x, lair.y - at(g, LAIR.doorway).y)
		assert.equal(near, 1)
	}
})

test('act 2b by the agenda: 10 or 5 curses; Dagon asleep cannot be touched; the ritual; Resolution 1', () => {
	const g = three(mk({ players: 2 }))
	assert.equal(g.act.stage, 3)
	assert.equal(inBag(g, 'curse'), 10)
	assert.equal(inBag(three(edit(mk(), (g) => void (g.agenda.stage = 2))), 'curse'), 5)
	assert.equal(inBag(three(edit(mk(), (g) => void (g.agenda.stage = 3))), 'curse'), 0)
	assert.equal(at(g, LAIR.lair).flood, 2)
	const d = en(g, LAIR.dagon)!
	let x = edit(put(g, LAIR.lair), (g) => { g.invs[0].clues = 6; at(g, LAIR.lair).clues = 0 })
	assert.ok(isAloof(x, d) && !fightTargets(x, x.invs[0]).some((e) => e.code === LAIR.dagon))
	assert.equal(apply(x, { t: 'engage', enemy: d.uid }), x)
	assert.equal(en(settle(step(x, { k: 'hitEnemy', inv: 0, enemy: d.uid, n: 9 })), LAIR.dagon)!.damage, 0)
	x = settle(pickId(use(hold(x, ['white']), 'ritual'), 'w'))
	assert.equal(x.act.clues, 1)
	x = settle(pickId(x, 'white'))
	assert.deepEqual([x.act.clues, x.invs[0].clues, x.lair!.spent.includes('white')], [2, 4, true])
	for (let k = 0; k < 4; k++) x = settle(pickId(use(x, 'ritual'), 'a'))
	assert.equal(x.over?.resolution, 'R1')
	assert.deepEqual(x.over!.chain, ['R1'])
	for (const f of ['#orders_ritual_was_disrupted', '#dagon_still_slumbers']) assert.ok(x.over!.log!.includes(f))
	assert.ok(x.victory.includes(LAIR.lair))
})

test('Dagon stirs with every failed test there, wakes, and then answers each failure', () => {
	let g = put(three(mk({ players: 2 })), LAIR.lair)
	const fail = (g: Game) => settle(step(g, { k: 'test', inv: 0, skill: 'w', diff: 3, kind: 'other', label: 'x', onWin: [], onFail: [] }), false)
	g = fail(g)
	assert.equal(g.lair!.dagon, 1)
	const eased = settle(use(hold(g, ['white']), 'calm'))
	assert.equal(eased.lair!.dagon, 0)
	for (let k = 1; k < dagonWakesAt(g); k++) g = fail(g)
	const d = en(g, LAIR.awake)!
	assert.ok(d && !en(g, LAIR.dagon))
	assert.equal(enemyHp(g, d), 18)
	assert.ok(engagedWith(g, d, g.invs[0]))
	assert.equal(g.invs[0].damage, 0)
	const hurt = fail(edit(g, (g) => void (en(g, LAIR.awake)!.exhausted = true)))
	assert.deepEqual([hurt.invs[0].damage, hurt.invs[0].horror], [2, 3])
	assert.equal(en(hurt, LAIR.awake)!.exhausted, false)
	// awake or beaten, the log says he has awakened
	const won = settle(step(edit(g, (g) => { g.act.clues = 6 }), { k: 'lairCheck' }))
	assert.ok(won.over!.log!.includes('#dagon_has_awakened') && won.over!.log!.includes('#orders_ritual_was_disrupted'))
	// entering the lair: your lowest skill
	const y = three(mk())
	const inn = settle(step(y, { k: 'moveTo', inv: 0, loc: at(y, LAIR.lair).id }), false)
	const t = opts(inn).length ? settle(pickId(inn, opts(inn)[0]), false) : inn
	assert.equal(t.invs[0].horror, 1)
	assert.equal(t.lair!.dagon, 1)
})

test('struggle for air: a turn begun in deep water must end out of it', () => {
	const g = edit(mk(), (g) => void (at(g, LAIR.entryway).flood = 2))
	const x = step(g, { k: 'turnStart', inv: 0 })
	assert.equal(x.invs[0].gasping, true)
	assert.equal(settle(step(x, { k: 'endTurn', inv: 0 })).invs[0].damage, 5)
})

test('tokens: skulls by spent keys, the cultist with curses, the tablet and elder thing; curses chain and leave the bag', () => {
	for (const hard of [false, true]) {
		const g = hold(edit(calm(mk({ difficulty: hard ? 'hard' : 'standard' })), (g) => void (g.lair!.spent = ['red', 'black'])), ['blue'])
		assert.equal(tokenValue(g, 'skull', g.invs[0]).v, hard ? -4 : -2)
		assert.equal(tokenValue(g, 'cultist', g.invs[0]).v, hard ? -2 : 0)
		const run = (bag: string[], base: number, by = 3) => {
			let x = step(g, { k: 'test', inv: 0, skill: 'w', diff: by, kind: 'other', label: 'x', onWin: [], onFail: [] })
			x = edit(x, (x) => { x.bag = bag; x.test!.base = base })
			return apply(x, { t: 'reveal' })
		}
		const two = run(['cultist', 'curse'], 30)
		assert.equal(two.test!.success, false, 'a curse with the cultist fails')
		assert.deepEqual([...two.test!.seen!].sort(), ['cultist', 'curse'])
		assert.equal(count(two.bag, 'curse'), 0)
		const chain = run(['curse', 'curse', 'curse'], 9)
		assert.deepEqual([chain.test!.seen!.length, chain.test!.total, chain.bag.length], [3, 3, 0])
		assert.equal(run(['bless', 'bless'], 0).test!.total, 4)
		const tab = settle(run(['tablet'], hard ? 30 : 0))
		assert.deepEqual([tab.invs[0].keys.length, tab.invs[0].damage], [0, hard ? 1 : 0])
		assert.ok(at(tab, LAIR.entryway).keys.includes('blue'))
		assert.equal(count(settle(run(['elder_thing'], hard ? 30 : 0)).bag, 'curse'), hard ? 2 : 1)
	}
})

test('enemies: empty locations, doom on Cultists, the Priest, the Initiate, the Cerenerian', () => {
	const g = calm(mk())
	let x = draw(g, LAIR.acolyte)
	x = settle(x)
	assert.ok(!opts(x).includes(at(g, LAIR.entryway).id) && opts(x).length === 6)
	x = settle(pickId(x, at(g, LAIR.foul).id))
	assert.equal(en(x, LAIR.acolyte)!.doom, 1)
	// that place isn't empty any more
	assert.ok(!opts(settle(draw(x, LAIR.wizard))).includes(at(g, LAIR.foul).id))
	const cult = bring(bring(bring(g, LAIR.wizard, at(g, LAIR.foul).id), ELINA.initiate, at(g, LAIR.foul).id), ELINA.priest, at(g, LAIR.foul).id)
	assert.equal(enemyStat(cult, en(cult, ELINA.initiate)!, 'fight'), 4)
	const r = settle(step(cult, { k: 'lairMythosEnds' }, { k: 'lairRoundEnds' }))
	assert.deepEqual([en(r, LAIR.wizard)!.doom, en(r, ELINA.initiate)!.doom, en(r, ELINA.priest)!.doom], [1, 1, 1])
	const rise = settle(step(cult, { k: 'hitEnemy', inv: 0, enemy: en(cult, ELINA.priest)!.uid, n: 5 }))
	assert.deepEqual([en(rise, ELINA.priest)!.damage, en(rise, ELINA.priest)!.doom], [0, 1])
	const c = settle(draw(g, LAIR.cerenerian))
	assert.deepEqual([en(c, LAIR.cerenerian)!.engaged, inBag(c, 'curse') - inBag(g, 'curse')], [0, 2])
	// Mysterious Chanting: 2 doom on the nearest Cultist, or draw one
	assert.equal(settle(draw(bring(g, LAIR.wizard, at(g, LAIR.foul).id), LAIR.chanting)).enemies[0].doom, 2)
	assert.ok(opts(settle(draw(g, LAIR.chanting))).includes(LAIR.wizard))
})

test('treacheries: the oaths by act, the gathering, the ritual, the heralds, the omens', () => {
	const g = calm(mk({ memories: ['1', '2', '3', '4', '5'] }))
	const oaths = (stage: number) => settle(draw(edit(g, (g) => void (g.act.stage = stage)), LAIR.oaths), false).invs[0].damage
	assert.deepEqual([oaths(1), oaths(2), oaths(3)], [1, 2, 3])
	const cult = bring(g, LAIR.wizard, at(g, LAIR.foul).id)
	const sg = settle(draw(cult, LAIR.gathering), false)
	assert.deepEqual([sg.enemies[0].doom, sg.invs[0].horror, inBag(sg, 'curse')], [1, 1, 3])
	const seen = (code: string) => {
		let x = draw(cult, code)
		while (x.prompt?.kind === 'notice') x = apply(x, { t: 'continue' })
		x = edit(x, (x) => { x.bag = ['curse', '0']; x.test!.base = 0; x.seed = 1 })
		for (let s = 1; s < 40; s++) {
			const y = apply({ ...x, seed: s }, { t: 'reveal' })
			if (y.test!.seen!.includes('curse')) return settle(y)
		}
		throw new Error('no curse')
	}
	assert.equal(seen(LAIR.gathering).invs[0].horror, 2)
	assert.equal(seen(LAIR.ritual).prompt?.kind, 'pickHand')
	const er = settle(draw(g, LAIR.ritual), false)
	assert.ok(er.prompt?.kind === 'pickHand' && er.prompt.count === 2)
	// Heralds: 1 curse for each point you fail by; a full bag surges
	const h = settle(draw(g, LAIR.heralds), false)
	assert.equal(inBag(h, 'curse'), 2 + 2)
	const full = settle(draw(edit(g, (g) => { g.bag = Array(10).fill('curse'); g.encDeck = [LAIR.oaths] }), LAIR.heralds), false)
	assert.ok(full.log.some((l) => l.includes('surges')) && full.encDiscard.includes(LAIR.oaths))
	const td = settle(pickId(settle(draw(g, LAIR.tidal)), at(g, LAIR.entryway).id))
	assert.deepEqual([at(td, LAIR.entryway).flood, td.invs[0].damage], [1, 1])
	const sy = settle(draw(edit(g, (g) => void (g.agenda.doom = 5)), LAIR.syzygy))
	assert.equal(settle(pickId(sy, 'doom')).agenda.stage, 2)
	assert.equal(settle(pickId(sy, 'hor')).invs[0].horror, 2)
})

test('obstacles: a Locked Door bars the clues, a Stone Barrier the way out; a crest clears both', () => {
	const g = calm(mk())
	let b = settle(draw(g, LAIR.barrier))
	const a = b.lair!.attached[0]
	assert.equal(a.loc, at(g, LAIR.entryway).id)
	assert.equal(apply(b, { t: 'move', loc: at(g, LAIR.foul).id }), b)
	const crest = settle(use(hold(b, ['yellow']), 'clear'))
	assert.equal(crest.lair!.attached.length, 0)
	b = settle(pickId(use(b, `barrier:${a.uid}`), 'a'))
	assert.equal(b.lair!.attached[0].exhausted, true)
	assert.ok(lairOpen(b, b.invs[0], at(g, LAIR.foul).id))
	const up = settle(step(b, { k: 'upkeep' }))
	assert.equal(up.lair!.attached[0]?.exhausted ?? false, false)
	const l = settle(draw(edit(g, (g) => { const x = at(g, LAIR.foul); x.revealed = true; x.clues = 2 }), LAIR.locked))
	assert.equal(l.lair!.attached[0].loc, at(g, LAIR.foul).id)
	const there = put(l, LAIR.foul)
	assert.equal(apply(there, { t: 'investigate' }), there)
	assert.equal(settle(pickId(use(there, `locked:${there.lair!.attached[0].uid}`), 'c')).lair!.attached.length, 0)
	// in water it surges
	const wet = settle(draw(edit(g, (g) => { at(g, LAIR.entryway).flood = 1; g.encDeck = [LAIR.oaths] }), LAIR.barrier))
	assert.ok(wet.encDiscard.includes(LAIR.oaths))
})

test('agendas: the guard with the blue key, a Cultist next door, Dawson returns, the awakening', () => {
	const adv = (g: Game) => settle(step(g, { k: 'advanceAgenda' }))
	const jail = calm(mk({ players: 2, memories: [CULT, JAIL], flags: ['kidnapper:marsh'] }))
	const g1 = adv(jail)
	const m = en(g1, ELINA.barnabas)!
	assert.deepEqual([m.loc, m.keys, m.exhausted, enemyHp(g1, m), isAloof(g1, m)], [at(g1, LAIR.silence).id, ['blue'], false, 6, false])
	assert.equal(inBag(g1, 'curse'), 2)
	const quiet = adv(calm(mk({ memories: [JAIL], flags: ['kidnapper:marsh'] })))
	assert.deepEqual([en(quiet, ELINA.barnabas)!.exhausted, en(quiet, ELINA.barnabas)!.keys], [true, []])
	// the guard beaten: the log remembers; act 1b removes one who still stands
	const beat = settle(step(g1, { k: 'hitEnemy', inv: 0, enemy: m.uid, n: 6 }))
	assert.ok(beat.victory.includes(ELINA.barnabas) && beat.invs[0].keys.includes('blue'))
	assert.ok(settle(step(beat, { k: 'end', res: 'no_resolution' })).over!.log!.includes('#gatekeeper_has_been_defeated'))
	const cult = adv(calm(mk({ memories: [CULT] })))
	const pick = opts(cult)
	assert.ok(pick.includes(LAIR.acolyte))
	const where = settle(pickId(cult, LAIR.acolyte))
	assert.equal(opts(where).length, 3)
	assert.ok(en(settle(pickId(where, opts(where)[0])), LAIR.acolyte))
	// agenda 2: v.I four curses, v.II Dawson and a spent key
	const a2 = edit(calm(mk()), (g) => { g.agenda.stage = 2; g.lair!.spent = ['black']; g.bag.push('curse', 'curse', 'curse', 'curse', 'curse') })
	const back = settle(pickId(adv(a2), 'black'))
	assert.ok(back.invs[0].play.some((c) => c.code === ELINA.dawson) && back.invs[0].keys.includes('black'))
	assert.equal(inBag(back, 'curse'), 1)
	assert.equal(back.agenda.stage, 3)
	const end = adv(edit(back, () => {}))
	assert.deepEqual([end.over?.resolution, end.over?.chain, end.over?.trauma[0].mental], ['R1', ['R1'], 1])
	assert.ok(end.over!.log!.includes('#dagon_has_awakened') && !end.over!.log!.includes('#orders_ritual_was_disrupted'))
})

test('relics from the lighthouse still work in this scenario', () => {
	const g = edit(calm(mk()), (g) => { at(g, LAIR.entryway).flood = 1; g.invs[0].play.push({ uid: g.uid++, code: REEF.headdress, owner: 0, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0 }) })
	assert.equal(skillValue(g, g.invs[0], 'i', 'investigate'), skillValue(g, g.invs[0], 'i') + 1)
})

test('leaving: everyone resigned → no resolution, then Resolution 1; the log, the answer to Oceiros — once', () => {
	const g = settle(use(calm(mk({ players: 1 })), 'resign'))
	assert.deepEqual([g.over?.resolution, g.over?.chain], ['R1', ['no_resolution', 'R1']])
	for (const id of ['no_resolution', 'R1', 'R2', 'R3', 'R4']) assert.ok(GUIDE.the_lair_of_dagon.resolutions.some((r) => r.id === id))
	const log: TicLog = { updated: 1, investigators: g.invs.map((i) => i.code), decks: [[]], xp: [3], memories: [], removed: [], added: ['cultist'], trauma: [{ physical: 1, mental: 0 }], notes: [], flags: ['a_light_in_the_fog'], step: 'the_lair_of_dagon', spendable: [2] }
	const n = lairApply(log, g, [['01016']], 'R3')
	assert.deepEqual([n.step, n.added, n.xp, n.spendable], ['hidden_truths', ['cultist', 'tablet'], [3 + g.over!.xp], [2]])
	assert.ok(n.flags.includes('dagon_has_awakened') && n.flags.includes('the_lair_of_dagon'))
	assert.equal(lairApply(n, g, [[]], 'R2'), n)
})

test('the bot plays whole games with 1–4 investigators, and the state stays sane', () => {
	const ends: Record<string, number> = {}
	const acts: Record<number, number> = {}
	for (let seed = 1; seed <= 60; seed++) {
		const players = ((seed - 1) % 4) + 1
		let g = fresh({ players, seed, difficulty: seed % 5 ? 'standard' : 'hard', memories: seed % 2 ? [CULT, JAIL, '3', '4', '5'] : [TOGETHER], flags: ['kidnapper:little'], extra: [REEF.idol, REEF.mantle, DEEP.teachings] })
		if (seed % 8 > 3) for (const i of g.invs) (i.hp = 90), (i.san = 90), (i.skills = { w: 7, i: 7, c: 7, a: 7 })
		// the bot rarely gets far on its own: a third of the games begin in the caves, a third at the Lair
		if (seed % 3) g = seed % 3 === 1 ? two(toTurn(g)) : three(toTurn(g))
		const r = rand(seed)
		let n = 0
		let stuck = 0
		while (!g.over && n++ < 9000) {
			let it: Intent = botMove(g, r)
			let next = apply(g, it)
			if (next === g) {
				if (++stuck > 60) it = { t: 'endTurn' }
				next = apply(g, it)
			} else stuck = 0
			g = next
			if (g.over) break
			assert.ok(actCard(g) && agendaCard(g))
			for (const l of g.locs) assert.ok(l.flood <= floodMax(l), `${l.code} flood`)
			for (const e of g.enemies) assert.ok(g.locs.some((l) => l.id === e.loc), `${e.code} is somewhere`)
			for (const i of g.invs) if (!i.defeated && !i.resigned) assert.ok(g.locs.some((l) => l.id === i.loc))
			assert.ok(inBag(g, 'curse') <= 10 && inBag(g, 'bless') <= 10)
			if (!g.steps.length) {
				const keys = [...g.keysAside.up, ...g.keysAside.down, ...g.invs.flatMap((i) => i.keys), ...g.enemies.flatMap((e) => e.keys), ...g.locs.flatMap((l) => l.hiddenKeys), ...g.lair!.spent, ...(g.lair!.lost ?? [])]
				assert.equal(keys.length, 7, `seed ${seed}: ${keys.join()}`)
				assert.equal(new Set(keys).size, 7)
			}
		}
		assert.ok(g.over, `seed ${seed} ends`)
		const how = g.lair!.how ?? 'none'
		ends[how] = (ends[how] ?? 0) + 1
		acts[g.act.stage] = (acts[g.act.stage] ?? 0) + 1
	}
	assert.ok(ends.agenda && ends.act && ends.none && acts[2] && acts[3], JSON.stringify([ends, acts]))
})

test('a game saved in the middle (JSON) loads and plays to the same end', () => {
	const run = (save: boolean) => {
		let g = fresh({ players: 2, seed: 9 })
		const r = rand(9)
		for (let n = 0; n < 5000 && !g.over; n++) {
			if (save && n % 25 === 0) g = JSON.parse(JSON.stringify(g)) as Game
			g = apply(g, botMove(g, r))
		}
		return g.log
	}
	assert.deepEqual(run(true), run(false))
})

test('every card of the scenario has a script', () => {
	for (const c of Object.values(ENC).filter((c) => ['the_lair_of_dagon', 'pentagram', 'locked_doors', 'syzygy'].includes(c.set) && c.type === 'treachery')) assert.ok(Object.values(LAIR).includes(c.code as never), c.name)
})
