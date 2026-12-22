// A Light in the Fog (The Innsmouth Conspiracy, Scenario VI): the lighthouse and its rows, the locked basement, Oceiros
// Marsh and his keys, the Holding Cells, the rising water, the encounter cards, the ways out and the campaign log.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ENC, GUIDE, INVESTIGATORS, PCARDS } from '../data/data'
import { starterDeck } from '../data/decks'
import { actClues, agendaCard, apply, canAdvanceAct, captive, connected, enemyHp, enemyStat, fightTargets, floodMax, lampLit, lightBelow, LIGHT, LIGHT_LINKS, lightOpen, locAbilities, newGame, PIT, playable, REEF, shroud, skillValue, tokenValue, weaknessPool, type Enemy, type Game, type Intent, type Key, type Step } from './engine'
import { botMove } from './bot'
import { lightApply, type TicLog } from '../store'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}
const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
const ALL_RELICS = ['idol_brought_to_the_lighthouse', 'mantle_brought_to_the_lighthouse', 'headdress_brought_to_the_lighthouse']
type O = { players?: number; seed?: number; flags?: string[]; added?: string[]; difficulty?: 'standard' | 'hard' }
function fresh(o: O = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[0], 1) })),
		difficulty: o.difficulty ?? 'standard', seed: o.seed ?? 5, scenario: 'a_light_in_the_fog', tic: { memories: [], flags: o.flags ?? [], added: o.added },
	})
}
function toTurn(g: Game): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && n++ < 100) {
		const p = g.prompt
		if (p.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else if (p.kind === 'pickInv') g = apply(g, { t: 'pickInv', inv: p.options[0] })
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
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code)!
const abil = (g: Game, k = 0) => locAbilities(g, g.invs[k]).map((x) => x.what)
const use = (g: Game, what: string, k = 0) => step(g, { k: 'locAbility', inv: k, what })
const pickId = (g: Game, id: string) => apply(g, { t: 'choose', id })
const oce = (g: Game) => g.enemies.find((e) => e.code === LIGHT.oceiros)
const count = (a: string[], c: string) => a.filter((x) => x === c).length
function edit(g: Game, f: (g: Game) => void): Game {
	const x = structuredClone(g)
	f(x)
	return x
}
const put = (g: Game, code: string, k = 0, reveal = true) =>
	edit(g, (g) => {
		const l = at(g, code)
		g.invs[k].loc = l.id
		if (reveal) l.revealed = true
	})
const bring = (g: Game, code: string, loc: string, engaged: number | null = null) => edit(g, (g) => void g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged, loc, keys: [] } as Enemy))
/** Act 2 by spending the clues (Oceiros exhausted at the Cottage), or by agenda 1 running out. */
const two = (g: Game) => settle(step(edit(g, (g) => void (g.invs[0].clues = 3 * g.invs.length)), { k: 'advanceAct' }))
/** Act 3: the first investigator walks into the basement with the blue key. */
function three(g: Game): Game {
	const x = edit(two(g), (g) => { g.invs[0].keys.push('blue'); g.enemies = [] })
	return settle(step(x, { k: 'moveTo', inv: 0, loc: at(x, LIGHT.upper).id }))
}
const calm = (g: Game) => edit(g, (g) => void (g.enemies = []))

test('setup: the row at the lighthouse, the Lantern Room above the Stairwell, the keys, the cards set aside, the doom', () => {
	const g = mk({ players: 2 })
	assert.deepEqual(g.locs.map((l) => l.code).sort(), [LIGHT.gatehouse, LIGHT.stairwell, LIGHT.lantern, LIGHT.cliffside, LIGHT.cottage].sort())
	assert.equal(at(g, LIGHT.lantern).x, at(g, LIGHT.stairwell).x)
	assert.equal(at(g, LIGHT.lantern).y, at(g, LIGHT.stairwell).y - 1)
	assert.ok(g.invs.every((i) => i.loc === at(g, LIGHT.gatehouse).id))
	assert.deepEqual([...g.keysAside.up].sort(), ['black', 'blue', 'red', 'white', 'yellow'])
	assert.deepEqual([...g.keysAside.down].sort(), ['green', 'purple'])
	const t = [...g.light!.tunnels].sort()
	assert.deepEqual(t, [LIGHT.shrine, LIGHT.nursery, LIGHT.moon, LIGHT.archives, LIGHT.pump, PIT.underwaterCavern, PIT.underwaterCavern, PIT.tidalPool, PIT.tidalPool].sort())
	for (const c of [LIGHT.oceiros, LIGHT.salt, LIGHT.taken]) assert.ok(!g.encDeck.includes(c))
	// 2 Nursemaids, 4 Hatchlings, 3 Lullabies, 2 Kisses, 2 Totality; Creatures of the Deep 6; Rising Tide 6; Syzygy 4; Striking Fear 7
	assert.equal(g.encDeck.length, 13 + 6 + 6 + 4 + 7)
	assert.equal(g.agenda.doom, 0)
	assert.equal(mk({ flags: ['reached_falcon_point_after_sunrise'] }).agenda.doom, 1)
	assert.equal(mk({ flags: ['reached_falcon_point_after_sunrise', 'tide_has_grown_stronger'] }).agenda.doom, 2)
	assert.equal(mk({ flags: ['reached_falcon_point_before_sunrise'] }).agenda.doom, 0)
})

test('the table follows you down: above or below, and whether the lamp is still lit', () => {
	const g = mk({ players: 2 })
	assert.ok(lampLit(g))
	assert.equal(lightBelow(g), false)
	const down = three(mk({ players: 2 }))
	assert.equal(lightBelow(down), false) // one of two is not most
	const both = edit(down, (g) => void (g.invs[1].loc = at(g, LIGHT.lower).id))
	assert.equal(lightBelow(both), true)
	assert.ok(lampLit(both))
	const shut = settle(step(both, { k: 'advanceAgenda' }))
	assert.equal(shut.agenda.stage, 4)
	assert.equal(lampLit(shut), false)
})

// Read off the card pictures: each location's own symbol and the symbols it leads to (both sides show the same).
const PRINTED: Record<string, { own: string; to: string[] }> = {
	[LIGHT.lantern]: { own: 'triangle', to: ['equals'] },
	[LIGHT.stairwell]: { own: 'equals', to: ['triangle', 'slash'] },
	[LIGHT.upper]: { own: 'slash', to: ['equals', 'square', 'T'] },
	[LIGHT.lower]: { own: 'square', to: ['slash', 'diamond', 'T'] },
	[LIGHT.final]: { own: 'diamond', to: ['square', 'T'] },
	[LIGHT.cells]: { own: 'T', to: ['slash', 'square', 'diamond'] },
}
test('connections: whole rows, plus the symbols printed on the cards; no line crosses another', () => {
	const links = new Set(LIGHT_LINKS.map(([a, b]) => [a, b].sort().join()))
	for (const [a, x] of Object.entries(PRINTED)) for (const [b, y] of Object.entries(PRINTED)) {
		if (a >= b) continue
		assert.equal(x.to.includes(y.own), y.to.includes(x.own), `${a} ${b} agree`)
		assert.equal(links.has([a, b].sort().join()), x.to.includes(y.own), `${a} ${b}`)
	}
	let g = settle(step(two(calm(mk({ players: 2 }))), { k: 'advanceAgenda' })) // everyone captured: the whole map
	assert.equal(g.locs.length, 5 + 12 + 1)
	for (const l of g.locs) {
		const to = connected(g, l.id)
		for (const id of to) assert.ok(connected(g, id).includes(l.id), 'both ways')
		if (l.code === LIGHT.cells) assert.equal(to.length, 3)
		else if (l.y > 0) assert.equal(g.locs.filter((o) => o !== l && o.y === l.y && o.code !== LIGHT.cells && to.includes(o.id)).length, 3)
	}
	// the drawn lines: neighbours on a row, and the printed links; none passes over a third place
	const lines = g.locs.flatMap((a) => connected(g, a.id).filter((id) => id > a.id).map((id) => [a, g.locs.find((l) => l.id === id)!] as const)).filter(([a, b]) => !(a.y === b.y && Math.abs(a.x - b.x) > 1.5))
	for (const [a, b] of lines) for (const c of g.locs) {
		if (c === a || c === b) continue
		const len = Math.hypot(b.x - a.x, b.y - a.y)
		const u = ((c.x - a.x) * (b.x - a.x) + (c.y - a.y) * (b.y - a.y)) / len ** 2
		if (u <= 0 || u >= 1) continue
		assert.ok(Math.abs((b.x - a.x) * (a.y - c.y) - (a.x - c.x) * (b.y - a.y)) / len > 0.6, `${a.code}–${b.code} over ${c.code}`)
	}
})

test('the lighthouse floors flood only partially; the Lantern Room and the Holding Cells never', () => {
	const g = settle(step(two(calm(mk())), { k: 'advanceAgenda' }))
	assert.deepEqual([LIGHT.gatehouse, LIGHT.cliffside, LIGHT.stairwell, LIGHT.cottage].map((c) => floodMax(at(g, c))), [1, 1, 1, 1])
	assert.deepEqual([LIGHT.lantern, LIGHT.cells].map((c) => floodMax(at(g, c))), [0, 0])
	assert.equal(floodMax(at(g, LIGHT.moon)), 2)
})

test('revealing: keys come out, the water rushes in', () => {
	let g = three(calm(mk()))
	assert.equal(g.act.stage, 3)
	const show = (code: string) => (g = settle(step(g, { k: 'revealLoc', loc: at(g, code).id })))
	show(LIGHT.lantern)
	assert.deepEqual(at(g, LIGHT.lantern).keys, ['white'])
	show(LIGHT.cottage)
	assert.deepEqual(at(g, LIGHT.cottage).keys, ['yellow'])
	show(LIGHT.shrine)
	assert.deepEqual(at(g, LIGHT.shrine).keys, ['red'])
	assert.equal(shroud(g, at(g, LIGHT.shrine)), 5)
	show(LIGHT.archives)
	assert.deepEqual([at(g, LIGHT.archives).keys, at(g, LIGHT.archives).flood], [['black'], 2])
	show(LIGHT.moon)
	show(LIGHT.nursery)
	assert.deepEqual([at(g, LIGHT.moon).flood, at(g, LIGHT.nursery).flood], [1, 1])
	const pools = g.locs.filter((l) => l.code === PIT.tidalPool)
	for (const p of pools) g = settle(step(g, { k: 'revealLoc', loc: p.id }))
	assert.deepEqual(g.locs.filter((l) => l.code === PIT.tidalPool).flatMap((l) => l.hiddenKeys).sort(), ['green', 'purple'])
	// the green key at the Shrine: -3 shroud; its clues only by investigating
	g = put(g, LIGHT.shrine)
	g = edit(g, (g) => void g.invs[0].keys.push('green'))
	assert.equal(shroud(g, at(g, LIGHT.shrine)), 2)
	assert.equal(step(g, { k: 'discover', inv: 0, n: 1 }).invs[0].clues, g.invs[0].clues)
	assert.equal(settle(step(g, { k: 'investigated', inv: 0, loc: at(g, LIGHT.shrine).id })).invs[0].clues, g.invs[0].clues + 1)
	// no clues at the Archives while they are flooded
	g = put(g, LIGHT.archives)
	assert.equal(step(g, { k: 'investigated', inv: 0, loc: at(g, LIGHT.archives).id }).invs[0].clues, g.invs[0].clues)
	g = edit(g, (g) => void (at(g, LIGHT.archives).flood = 0))
	assert.equal(step(g, { k: 'investigated', inv: 0, loc: at(g, LIGHT.archives).id }).invs[0].clues, g.invs[0].clues + 1)
})

test('act 1: 3 clues per investigator → Oceiros exhausted at the Cottage with the blue key, the basement, the doom moves on', () => {
	let g = calm(mk({ players: 2 }))
	assert.equal(actClues(g), 6)
	g = edit(g, (g) => { g.agenda.doom = 3; g.invs[0].clues = 4; g.invs[1].clues = 3 })
	assert.ok(canAdvanceAct(g))
	g = settle(step(g, { k: 'advanceAct' }))
	assert.deepEqual([g.act.stage, g.agenda.stage, g.agenda.doom], [2, 2, 3])
	assert.equal(g.invs[0].clues + g.invs[1].clues, 1)
	const o = oce(g)!
	assert.ok(o.exhausted && o.loc === at(g, LIGHT.cottage).id)
	assert.deepEqual(o.keys, ['blue'])
	assert.equal(count(g.encDeck, LIGHT.salt), 2)
	assert.ok(!at(g, LIGHT.upper).revealed)
})

test('agenda 1: ambushed — Oceiros engages the lead, every clue is lost, the act moves on too', () => {
	let g = edit(mk({ players: 2 }), (g) => { g.enemies = []; g.agenda.doom = 4; g.invs[1].clues = 2 })
	g = settle(step(g, { k: 'checkDoom' }))
	assert.deepEqual([g.act.stage, g.agenda.stage, g.agenda.doom], [2, 2, 4])
	assert.deepEqual(g.invs.map((i) => i.clues), [0, 0])
	assert.equal(oce(g)!.engaged, g.lead)
	assert.ok(!oce(g)!.exhausted)
})

test('the basement is locked without the blue key; entering it opens the depths', () => {
	let g = put(two(calm(mk())), LIGHT.stairwell)
	const base = at(g, LIGHT.upper).id
	assert.ok(connected(g, g.invs[0].loc!).includes(base))
	assert.ok(!lightOpen(g, g.invs[0], base))
	assert.equal(apply(toTurn(g), { t: 'move', loc: base }).invs[0].loc, g.invs[0].loc)
	g = edit(g, (g) => { g.invs[0].keys = ['blue']; g.agenda.doom = 5 })
	g = settle(step(g, { k: 'moveTo', inv: 0, loc: base }))
	assert.deepEqual([g.act.stage, g.agenda.stage, g.agenda.doom], [3, 3, 5])
	assert.ok(at(g, LIGHT.upper).revealed)
	for (const y of [2, 3, 4]) assert.equal(g.locs.filter((l) => l.y === y).length, 4)
	assert.ok(g.victory.includes(LIGHT.oceiros), 'he goes to the victory display')
	assert.ok(!oce(g))
	assert.equal(count(g.encDeck, LIGHT.taken), 2)
	assert.ok(!g.locs.some((l) => l.code === PIT.undergroundRiver))
})

test('Oceiros: +2 evade at a flooded location, a key for each point you evade him by, retaliate, +2 health at agenda 4', () => {
	let g = two(calm(mk({ players: 2 })))
	g = edit(g, (g) => { const o = oce(g)!; o.exhausted = false; o.keys = ['blue', 'white', 'yellow']; o.loc = g.invs[0].loc; o.engaged = 0 })
	const o = oce(g)!
	assert.deepEqual([enemyStat(g, o, 'fight'), enemyStat(g, o, 'evade'), enemyHp(g, o)], [4, 2, 6])
	at(g, LIGHT.gatehouse).flood = 1
	assert.equal(enemyStat(g, o, 'evade'), 4)
	assert.equal(enemyHp(edit(g, (g) => void (g.agenda.stage = 4)), o), 10)
	at(g, LIGHT.gatehouse).flood = 0
	let e = settle(apply(g, { t: 'evade', enemy: o.uid }), true, ['commit'])
	e = edit(e, (g) => { g.bag = ['0']; g.test!.base = 4 })
	e = settle(apply(e, { t: 'reveal' }))
	assert.equal(e.prompt?.kind, 'choose')
	e = settle(pickId(e, 'blue'))
	e = settle(e.prompt?.kind === 'choose' ? pickId(e, 'yellow') : e)
	assert.deepEqual([...e.invs[0].keys].sort(), ['blue', 'yellow'])
	assert.deepEqual(oce(e)!.keys, ['white'])
	// a failed attack: he strikes back, but only an attack in the enemy phase captures
	const f = settle(apply(g, { t: 'fight', enemy: o.uid }), false)
	assert.equal(f.invs[0].damage, 1)
	assert.ok(!captive(f, f.invs[0]))
	// defeated: his killer takes the keys, 2 victory
	const d = settle(step(g, { k: 'hitEnemy', inv: 0, enemy: o.uid, n: 9 }))
	assert.deepEqual([...d.invs[0].keys].sort(), ['blue', 'white', 'yellow'])
	assert.ok(d.victory.includes(LIGHT.oceiros))
})

test('captured by Oceiros in the enemy phase at agenda 2: everyone is taken, the agenda and act move on', () => {
	let g = two(calm(mk({ players: 2 })))
	g = edit(g, (g) => {
		const o = oce(g)!
		o.exhausted = false
		o.loc = g.invs[0].loc
		o.engaged = 0
		g.invs[0].keys = ['white']
		g.invs[1].keys = ['yellow']
		g.phase = 'enemy'
		g.agenda.doom = 5
		const hand = Object.values(PCARDS).find((c) => c.type === 'asset' && c.slot === 'Hand' && !c.permanent)!
		g.invs[1].play.push({ uid: g.uid++, code: hand.code, owner: 1, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0 })
	})
	const inHand = g.invs[1].hand.length
	g = settle(step(g, { k: 'attack', enemy: oce(g)!.uid, inv: 0, exhaust: true }))
	const cells = at(g, LIGHT.cells)
	assert.ok(g.invs.every((i) => i.loc === cells.id && captive(g, i)))
	assert.deepEqual([g.act.stage, g.agenda.stage, g.agenda.doom], [3, 3, 5])
	assert.ok(!oce(g) && g.setAside.includes(LIGHT.oceiros))
	assert.ok(cells.keys.includes('yellow'))
	// the first one's keys were on Oceiros: when he leaves play they stay where he stood
	assert.ok(at(g, LIGHT.gatehouse).keys.includes('white') && at(g, LIGHT.gatehouse).keys.includes('blue'))
	assert.equal(g.invs[1].hand.length, inHand + 1, 'hand-slot assets go back to hand')
	assert.ok(at(g, LIGHT.upper).revealed)
	assert.equal(cells.clues, 2)
	// captives can't move or be engaged; they break out with a test, or for sure with the yellow key
	assert.ok(connected(g, cells.id).every((id) => !lightOpen(g, g.invs[0], id)))
	assert.ok(abil(g).includes('free'))
	let f = use(g, 'free')
	f = settle(pickId(f, 'c'), false)
	assert.ok(captive(f, f.invs[0]))
	f = settle(pickId(use(g, 'free'), 'a'))
	assert.equal(f.prompt?.kind, 'choose')
	f = settle(pickId(f, '1'))
	assert.deepEqual(f.light!.captured, [0])
	const y = use(edit(g, (g) => { g.invs[0].keys = ['yellow']; g.light!.captured = [0] }), 'free')
	assert.ok(!captive(y, y.invs[0]) && !y.test)
	assert.ok(connected(y, cells.id).every((id) => lightOpen(y, y.invs[0], id)))
})

test('at agenda 4 Oceiros captures only the one he attacks, and keeps their keys', () => {
	let g = edit(three(calm(mk({ players: 2 }))), (g) => {
		g.agenda.stage = 4
		g.phase = 'enemy'
		g.invs[0].keys = ['red']
		g.invs[1].loc = at(g, LIGHT.upper).id
	})
	g = bring(g, LIGHT.oceiros, at(g, LIGHT.upper).id, 0)
	g = settle(step(g, { k: 'attack', enemy: oce(g)!.uid, inv: 0, exhaust: true }))
	assert.ok(captive(g, g.invs[0]) && !captive(g, g.invs[1]))
	assert.deepEqual(oce(g)!.keys, ['red'])
	assert.equal(oce(g)!.engaged, null)
	assert.equal(g.agenda.stage, 4)
})

test('Worth His Salt: +1/+1 on his next attack then discarded; a second hunt, but no attack this phase', () => {
	let g = two(calm(mk()))
	g = settle(step(g, { k: 'revealEnc', inv: 0, code: LIGHT.salt }))
	assert.equal(g.light!.salt.length, 1)
	const o = edit(g, (g) => { const o = oce(g)!; o.exhausted = false; o.loc = g.invs[0].loc; o.engaged = 0 })
	const hit = settle(step(o, { k: 'attack', enemy: oce(o)!.uid, inv: 0, exhaust: false }))
	assert.deepEqual([hit.invs[0].damage, hit.invs[0].horror], [2, 2])
	assert.equal(hit.light!.salt.length, 0)
	assert.equal(count(hit.encDiscard, LIGHT.salt), 1)
	// from the Lantern Room to the Gatehouse is two steps: he does both, and is held
	let h = edit(g, (g) => { const o = oce(g)!; o.exhausted = false; o.loc = at(g, LIGHT.lantern).id; g.phase = 'enemy' })
	h = settle(step(h, { k: 'enemyMoves' }))
	assert.equal(oce(h)!.engaged, 0)
	assert.ok(h.light!.held.includes(oce(h)!.uid))
	h = settle(step(h, { k: 'enemyAttacks' }))
	assert.equal(h.invs[0].damage, 0)
	// set aside: nobody to attach it to; in the victory display: it waits for him there
	const none = settle(step(mk(), { k: 'revealEnc', inv: 0, code: LIGHT.salt }))
	assert.equal(none.light!.salt.length, 0)
	const won = settle(step(edit(three(calm(mk())), (g) => void g.victory.push(LIGHT.oceiros)), { k: 'revealEnc', inv: 0, code: LIGHT.salt }))
	assert.equal(won.light!.salt.length, 1)
})

test('agenda 3: the lighthouse is lost, everyone falls to the Upper Depths, Oceiros returns, the 4 bottommost flood', () => {
	let g = three(calm(mk({ players: 2 })))
	g = edit(g, (g) => {
		if (!g.victory.includes(LIGHT.oceiros)) g.victory.push(LIGHT.oceiros)
		g.invs[1].loc = at(g, LIGHT.lantern).id
		at(g, LIGHT.lantern).revealed = true
		at(g, LIGHT.lantern).clues = 0
		at(g, LIGHT.cottage).revealed = true
		at(g, LIGHT.cottage).clues = 1
	})
	g = settle(step(g, { k: 'advanceAgenda' }))
	assert.equal(g.agenda.stage, 4)
	assert.equal(g.agenda.doom, 0)
	assert.ok(!g.locs.some((l) => l.y < 2))
	assert.equal(g.invs[1].loc, at(g, LIGHT.upper).id)
	assert.ok(g.victory.includes(LIGHT.lantern) && !g.victory.includes(LIGHT.cottage))
	assert.ok(oce(g)!.loc === at(g, LIGHT.upper).id && !g.victory.includes(LIGHT.oceiros))
	assert.deepEqual(g.locs.map((l) => [l.y, l.flood]).filter(([, f]) => f).map(([y]) => y), [4, 4, 4, 4])
	// Full Tide comes again and again, from the bottom up; the lead chooses within a row
	g = settle(step(calm(g), { k: 'advanceAgenda' }))
	assert.ok(g.locs.filter((l) => l.y === 4).every((l) => l.flood === 2))
	assert.equal(g.agenda.stage, 4)
	g = edit(g, (g) => { const [a, b] = g.locs.filter((l) => l.y === 4); a.flood = 1; b.flood = 0 })
	g = settle(step(g, { k: 'advanceAgenda' }))
	assert.equal(g.prompt?.kind, 'choose')
	const row = g.locs.filter((l) => l.y === 3)
	g = pickId(g, row[0].id)
	g = settle(pickId(g, row[2].id))
	assert.deepEqual(g.locs.filter((l) => l.y === 3).map((l) => l.flood), [1, 0, 1, 0].map((v, k) => (row[k].id === row[0].id || row[k].id === row[2].id ? 1 : v)))
	assert.deepEqual(g.locs.filter((l) => l.y === 4).map((l) => l.flood).sort(), [1, 2, 2, 2])
	// nothing left to flood → R3: the campaign is lost
	g = settle(step(edit(g, (g) => { for (const l of g.locs) if (l.code !== LIGHT.cells) l.flood = 2 }), { k: 'advanceAgenda' }))
	assert.equal(g.over?.resolution, 'R3')
	assert.ok(g.over!.log!.includes('#lost_the_campaign'))
})

test('Worshippers of the Deep: at the end of the investigation phase, 3 damage or down one level', () => {
	let g = calm(three(calm(mk())))
	g = edit(g, (g) => void (at(g, LIGHT.upper).flood = 2))
	const ask = settle(step(g, { k: 'lightInvEnds' }))
	assert.equal(ask.prompt?.kind, 'choose')
	assert.equal(settle(pickId(ask, 'hurt')).invs[0].damage, 3)
	const down = settle(pickId(ask, 'down'))
	assert.equal(down.invs[0].loc, at(g, LIGHT.lower).id)
	assert.ok(at(down, LIGHT.lower).revealed)
	// at the very bottom there is no choice
	const b = edit(put(g, LIGHT.final), (g) => void (at(g, LIGHT.final).flood = 2))
	assert.equal(settle(step(b, { k: 'lightInvEnds' })).invs[0].damage, 3)
	assert.equal(settle(step(edit(b, (g) => void (at(g, LIGHT.final).flood = 1)), { k: 'lightInvEnds' })).invs[0].damage, 0)
})

test('Grottos look into a tunnel on their row; the Pump Room moves the water; the Moon Room asks for dry stone', () => {
	let g = edit(calm(three(calm(mk({ players: 2 })))), (g) => { g.invs[0].clues = 1; g.invs[1].clues = 1; g.invs[1].loc = g.invs[0].loc })
	assert.ok(abil(g).includes('look'))
	let k = use(g, 'look')
	assert.equal(k.prompt?.kind === 'choose' && k.prompt.options.length, 3)
	assert.deepEqual(k.invs.map((i) => i.clues), [0, 0])
	const target = k.prompt!.kind === 'choose' ? k.prompt!.options[1].id : ''
	assert.equal(k.locs.find((l) => l.id === target)!.y, 2)
	k = settle(pickId(k, target))
	assert.deepEqual(k.light!.peeked, [target])
	assert.ok(!k.locs.find((l) => l.id === target)!.revealed)
	// pump: by 2 or more you may skip raising another
	g = edit(put(g, LIGHT.pump), (g) => void (at(g, LIGHT.moon).flood = 1))
	const pump = (base: number) => {
		let x = settle(pickId(use(g, 'pump'), 'i'), true, ['commit'])
		x = edit(x, (g) => { g.bag = ['0']; g.test!.base = base })
		return settle(pickId(settle(apply(x, { t: 'reveal' })), at(g, LIGHT.moon).id))
	}
	const big = pump(4)
	assert.equal(at(big, LIGHT.moon).flood, 0)
	assert.ok(big.prompt?.kind === 'choose' && big.prompt.optional)
	assert.ok(settle(pickId(big, 'skip')).locs.every((l) => l.flood === g.locs.find((o) => o.id === l.id)!.flood || l.code === LIGHT.moon))
	const small = pump(2)
	assert.ok(small.prompt?.kind === 'choose' && !small.prompt.optional)
	assert.equal(at(settle(pickId(small, at(g, LIGHT.pump).id)), LIGHT.pump).flood, 1)
	// the Moon Room
	assert.ok(!abil(put(g, LIGHT.moon)).includes('resign'))
	assert.ok(abil(put(big, LIGHT.moon)).includes('resign'))
})

test('flashbacks: a memory and a token removed each; XII gives the lead 1 clue per investigator', () => {
	let g = put(calm(mk({ players: 2 })), LIGHT.cliffside)
	assert.ok(!abil(g).includes('fb:xii'))
	g = edit(g, (g) => void g.invs[0].keys.push('white'))
	g = settle(use(g, 'fb:xii'))
	assert.equal(g.prompt?.kind, 'choose')
	const before = count(g.bag, 'tablet')
	g = settle(pickId(g, 'tablet'))
	assert.equal(count(g.bag, 'tablet'), before - 1)
	assert.equal(g.invs[g.lead].clues, 2)
	assert.ok(g.light!.memories.includes('a conversation with Mr. Moore'))
	assert.ok(!abil(g).includes('fb:xii'))
	let h = edit(put(calm(three(calm(mk()))), LIGHT.nursery), (g) => { g.invs[0].keys = ['purple']; g.invs[0].clues = 0 })
	h = settle(pickId(settle(use(h, 'fb:xiii')), 'cultist'))
	assert.ok(h.light!.memories.some((m) => m.startsWith('the lifecycle')))
	assert.deepEqual(h.light!.removed, ['cultist'])
	assert.equal(h.invs[0].clues, 0)
	for (const s of ['flashback_12_story', 'flashback_13_story']) assert.ok(GUIDE.a_light_in_the_fog.story[s]?.text)
})

test('the relics wait at the Stairwell, and work once played', () => {
	assert.ok(!abil(put(mk(), LIGHT.stairwell)).some((x) => x.startsWith('relic')))
	let g = put(calm(mk({ flags: ALL_RELICS })), LIGHT.stairwell)
	for (const code of [REEF.idol, REEF.mantle, REEF.headdress]) {
		assert.ok(abil(g).includes(`relic:${code}`))
		g = use(g, `relic:${code}`)
		const c = g.invs[0].hand.find((c) => c.code === code)!
		assert.ok(playable(g, g.invs[0], c).ok, code)
		g = settle(step(g, { k: 'playCard', inv: 0, uid: c.uid }))
		assert.ok(g.invs[0].play.some((c) => c.code === code))
	}
	assert.deepEqual(g.light!.aside, [])
	const dry = skillValue(g, g.invs[0], 'i', 'investigate')
	g.active = 0
	const acts = g.invs[0].actions
	const wet = step(g, { k: 'lightRise', inv: 0, hard: false })
	assert.equal(skillValue(wet, wet.invs[0], 'i', 'investigate'), dry + 1)
	assert.equal(wet.invs[0].actions, acts + 1, 'the Waveworn Idol')
	assert.ok(!abil(wet).includes('mantle'))
	const both = edit(wet, (g) => void (at(g, LIGHT.cottage).flood = 1))
	assert.ok(abil(both).includes('mantle'))
	const m = settle(pickId(use(both, 'mantle'), at(both, LIGHT.cottage).id))
	assert.equal(m.invs[0].loc, at(both, LIGHT.cottage).id)
})

test('the brood: Hatchlings surge, bite or cost an action, and call others; a Nursemaid shelters and brings more', () => {
	let g = edit(calm(mk()), (g) => void (g.encDeck = [LIGHT.lullaby, ...g.encDeck]))
	let h = settle(step(g, { k: 'revealEnc', inv: 0, code: LIGHT.hatchling }))
	assert.equal(h.prompt?.kind === 'choose' && h.prompt.then, 'lightHatch')
	assert.equal(settle(pickId(h, 'lose')).invs[0].actions, h.invs[0].actions - 1)
	h = settle(pickId(h, 'hit'), true, ['commit'])
	assert.equal(h.invs[0].horror, 1)
	assert.ok(h.test?.label.includes('Hideous Lullaby'), 'it surges')
	assert.equal(h.test!.diff, 1, 'the highest fight value in play')
	// a Nursemaid next door: +1/+1 to others, not to herself; aloof
	g = bring(bring(g, LIGHT.hatchling, g.invs[0].loc!, 0), LIGHT.nursemaid, at(g, LIGHT.stairwell).id)
	const [a, n] = g.enemies
	assert.deepEqual([enemyStat(g, a, 'fight'), enemyStat(g, a, 'evade'), enemyStat(g, n, 'fight')], [2, 2, 3])
	assert.ok(!fightTargets(g, g.invs[0]).includes(n))
	// defeating the Hatchling draws her in; engaging, she draws a card that loses surge
	g.encDeck = [LIGHT.hatchling, LIGHT.kiss, ...g.encDeck]
	g = settle(step(g, { k: 'hitEnemy', inv: 0, enemy: a.uid, n: 1 }))
	assert.equal(g.enemies.find((e) => e.code === LIGHT.nursemaid)!.engaged, 0)
	assert.equal(g.prompt?.kind === 'choose' && g.prompt.then, 'lightHatch')
	g = settle(pickId(g, 'lose'))
	assert.equal(g.encDeck[0], LIGHT.kiss, 'the drawn Hatchling lost surge')
	// drawn from the deck she stays aloof
	const d = settle(step(calm(mk()), { k: 'revealEnc', inv: 0, code: LIGHT.nursemaid }))
	assert.equal(d.enemies[0].engaged, null)
})

test('nothing can enter or spawn in the Holding Cells', () => {
	let g = calm(settle(step(two(calm(mk())), { k: 'advanceAgenda' })))
	assert.ok(captive(g, g.invs[0]))
	const s = step(g, { k: 'revealEnc', inv: 0, code: '07089' })
	const p = settle(s)
	assert.ok(p.prompt?.kind === 'choose' && p.prompt.options.length === 3)
	const e = settle(pickId(p, at(g, LIGHT.lower).id))
	assert.deepEqual([e.enemies[0].loc, e.enemies[0].engaged], [at(g, LIGHT.lower).id, null])
	const a = settle(step(g, { k: 'revealEnc', inv: 0, code: '07090' }))
	assert.ok(a.prompt?.kind === 'choose' && a.prompt.then === 'lightSpawnAt')
	// a visitor's pursuers wait outside
	const v = settle(step(bring(edit(g, (g) => { g.light!.captured = []; g.invs[0].loc = at(g, LIGHT.lower).id }), '07089', at(g, LIGHT.lower).id, 0), { k: 'moveTo', inv: 0, loc: at(g, LIGHT.cells).id }))
	assert.deepEqual([v.enemies[0].loc, v.enemies[0].engaged], [at(g, LIGHT.lower).id, null])
	// hunters and lured enemies stop at the bars
	let h = bring(g, LIGHT.oceiros, at(g, LIGHT.upper).id)
	for (let k = 0; k < 3; k++) h = settle(step(h, { k: 'enemyMoves' }, { k: 'lightLure', inv: 0, only: 'any' }))
	assert.notEqual(oce(h)!.loc, at(g, LIGHT.cells).id)
})

test('treacheries: Kiss of Brine, Totality, Taken Captive, Tidal Alignment, Syzygy, Dissonant Voices', () => {
	let g = calm(mk({ players: 2 }))
	const draw = (g: Game, code: string, pass = false) => settle(step(g, { k: 'revealEnc', inv: 0, code }), pass)
	assert.equal(settle(step(g, { k: 'revealEnc', inv: 0, code: LIGHT.kiss }), true, ['commit']).test!.diff, 2)
	assert.equal(settle(step(edit(g, (g) => void (at(g, LIGHT.gatehouse).flood = 1)), { k: 'revealEnc', inv: 0, code: LIGHT.kiss }), true, ['commit']).test!.diff, 4)
	const k = draw(g, LIGHT.kiss)
	assert.equal(k.invs[0].damage, 1)
	const poor = step(k, { k: 'gain', inv: 0, n: 1 }, { k: 'draw', inv: 0, n: 1 })
	assert.deepEqual([poor.invs[0].resources, poor.invs[0].hand.length], [k.invs[0].resources, k.invs[0].hand.length])
	assert.equal(step(k, { k: 'lightEnemyEnds' }).invs[0].threat.length, 0)
	assert.equal(draw(g, LIGHT.kiss, true).invs[0].threat.length, 0)
	const t = draw(g, LIGHT.totality)
	assert.equal(t.invs[0].threat.length, 1)
	assert.equal(settle(step(edit(t, (g) => void (at(g, LIGHT.cliffside).flood = 1)), { k: 'moveTo', inv: 0, loc: at(t, LIGHT.cliffside).id })).invs[0].horror, 1)
	assert.equal(settle(step(t, { k: 'moveTo', inv: 0, loc: at(t, LIGHT.cliffside).id })).invs[0].horror, 0)
	const deep = edit(calm(three(g)), (g) => void (g.invs[0].keys = ['red'] as Key[]))
	const c = draw(deep, LIGHT.taken)
	assert.ok(captive(c, c.invs[0]) && !captive(c, c.invs[1]))
	assert.ok(at(c, LIGHT.cells).keys.includes('red'))
	const al = settle(pickId(draw(g, LIGHT.tidal), at(g, LIGHT.gatehouse).id))
	assert.equal(at(al, LIGHT.gatehouse).flood, 1)
	assert.deepEqual(al.invs.map((i) => i.damage), [1, 1])
	assert.equal(settle(pickId(draw(g, LIGHT.syzygy), 'doom')).agenda.doom, g.agenda.doom + 1)
	const v = draw(g, LIGHT.voices)
	assert.ok(!playable(v, v.invs[0], v.invs[0].hand[0]).ok)
	assert.equal(step(v, { k: 'lightRoundEnds' }).invs[0].threat.length, 0)
})

test('chaos tokens on both sides of the reference card; skulls at a flooded location keep drawing', () => {
	for (const [difficulty, skull, tablet] of [['standard', -1, 1], ['hard', -2, 2]] as const) {
		let g = calm(mk({ difficulty }))
		const v = (t: string) => tokenValue(g, t, g.invs[0])
		assert.deepEqual(['skull', 'cultist', 'tablet', 'elder_thing'].map((t) => v(t).v), [skull, -2, -3, -4])
		assert.ok(!v('skull').again)
		g = edit(g, (g) => void (at(g, LIGHT.gatehouse).flood = 1))
		assert.ok(v('skull').again)
		const test = (tok: string, base: number, g0 = g) => {
			let x = settle(step(g0, { k: 'revealEnc', inv: 0, code: LIGHT.totality }), true, ['commit'])
			x = edit(x, (g) => { g.bag = [tok]; g.test!.base = base })
			return settle(apply(x, { t: 'reveal' }))
		}
		assert.equal(test('tablet', 0).invs[0].damage, tablet)
		// partially flooded is the Gatehouse's most: on Hard the cultist turns to horror
		assert.equal(test('cultist', 0).invs[0].horror, difficulty === 'hard' ? 1 : 0)
		assert.equal(at(test('cultist', 0, edit(g, (g) => void (at(g, LIGHT.gatehouse).flood = 0))), LIGHT.gatehouse).flood, 1)
		const far = bring(g, LIGHT.nursemaid, at(g, LIGHT.lantern).id)
		assert.equal(test('elder_thing', 0, far).enemies[0].loc, at(g, LIGHT.stairwell).id)
		assert.equal(test('elder_thing', 20, far).enemies[0].loc, difficulty === 'hard' ? at(g, LIGHT.stairwell).id : at(g, LIGHT.lantern).id)
		assert.ok(test('skull', 60).log.some((l) => l.includes('Totality')), 'a bag of skulls does not hang the game')
	}
})

/** Resign everyone, each at a location, holding some keys. */
function leave(g: Game, where: string[], keys: Key[][] = []): Game {
	where.forEach((code, k) => {
		if (g.over) return
		g = edit(put(g, code, k), (g) => { at(g, code).flood = 0; g.invs[k].keys = keys[k] ?? [] })
		assert.ok(abil(g, k).includes('resign'))
		g = settle(use(g, 'resign', k))
	})
	return g
}
test('ways out: the Moon Room → R1 with diving suits, the Gatehouse → R2, before act 3 or defeated → R4, at agenda 4 → R3', () => {
	const deep = calm(three(calm(mk({ players: 2 }))))
	const r1 = leave(deep, [LIGHT.gatehouse, LIGHT.moon], [['red', 'purple'], ['black']])
	assert.equal(r1.over?.resolution, 'R1')
	const log = r1.over!.log!
	assert.ok(log.includes('#possess_a_map_of_yhanthlei') && log.includes('#possess_the_key_to_yhanthlei'))
	assert.deepEqual(log.filter((l) => l.startsWith('#possesses_a_diving_suit')), [`#possesses_a_diving_suit:${r1.invs[1].code}`])
	const r2 = leave(deep, [LIGHT.gatehouse, LIGHT.gatehouse], [['red']])
	assert.equal(r2.over?.resolution, 'R2')
	assert.ok(!r2.over!.log!.includes('#possess_a_map_of_yhanthlei') && r2.over!.log!.includes('#possess_the_key_to_yhanthlei'))
	assert.equal(leave(calm(mk()), [LIGHT.gatehouse]).over?.resolution, 'R4')
	const kill = (g: Game) => settle(step(edit(g, (g) => { for (const i of g.invs) if (!i.resigned) i.damage = 99 }), { k: 'checkDefeat' }))
	const r4 = kill(deep)
	assert.deepEqual([r4.over?.resolution, r4.over?.chain], ['R4', ['no_resolution_defeated', 'R4']])
	assert.equal(kill(edit(deep, (g) => void (g.agenda.stage = 4))).over?.resolution, 'R3')
	// one got out through the Moon Room, the other didn't make it
	const half = edit(leave(deep, [LIGHT.moon]), () => {})
	assert.ok(!half.over)
	assert.equal(kill(half).over?.resolution, 'R1')
})

test('the campaign log: experience kept for later, notes, relics into decks, tokens, next is The Lair of Dagon — once', () => {
	let g = put(calm(mk({ players: 2, flags: ALL_RELICS })), LIGHT.stairwell, 1)
	g = use(g, `relic:${REEF.idol}`, 1)
	g = calm(three(g))
	g = edit(g, (g) => { g.light!.removed = ['tablet']; g.light!.memories.push('a conversation with Mr. Moore') })
	g = leave(g, [LIGHT.moon, LIGHT.moon], [['black']])
	assert.deepEqual(g.over!.adds, [{ code: REEF.idol, inv: 1 }])
	const log: TicLog = { updated: 1, investigators: g.invs.map((i) => i.code), decks: [[], []], xp: [1, 0], memories: ['x'], removed: ['cultist'], trauma: [{ physical: 1, mental: 0 }, { physical: 0, mental: 0 }], notes: [], flags: ['horror_in_high_gear'], step: 'a_light_in_the_fog', story: [['07083'], []], spendable: [4, 2] }
	const n = lightApply(log, g, [['01016'], []], g.over!.adds!)
	assert.equal(n.step, 'the_lair_of_dagon')
	assert.deepEqual(n.xp, [1 + g.over!.xp, g.over!.xp])
	assert.deepEqual(n.spendable, [4, 2])
	assert.deepEqual(n.story, [['07083'], [REEF.idol]])
	assert.deepEqual(n.removed, ['cultist', 'tablet'])
	assert.ok(n.memories.includes('a conversation with Mr. Moore') && n.memories.includes('x'))
	assert.ok(n.flags.includes('possess_a_map_of_yhanthlei') && n.flags.includes('a_light_in_the_fog'))
	assert.equal(lightApply(n, g, [[], []], []), n)
	// the lighthouse drowned them: the campaign is over
	const lost = settle(step(edit(three(calm(mk({ players: 2 }))), (g) => { g.agenda.stage = 4; for (const l of g.locs) l.flood = 2 }), { k: 'advanceAgenda' }))
	assert.equal(lightApply(log, lost, [[], []], []).step, 'campaign_ended')
})

test('the bot plays whole games with 1–4 investigators, and the state stays sane', () => {
	const ends: Record<string, number> = {}
	for (let seed = 1; seed <= 60; seed++) {
		const players = ((seed - 1) % 4) + 1
		let g = fresh({ players, seed, difficulty: seed % 5 ? 'standard' : 'hard', flags: seed % 2 ? ALL_RELICS : ['tide_has_grown_stronger'] })
		if (seed % 8 > 3) for (const i of g.invs) (i.hp = 40), (i.san = 40)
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
			const cells = at(g, LIGHT.cells)
			for (const l of g.locs) assert.ok(l.flood <= floodMax(l), `${l.code} flood`)
			for (const e of g.enemies) assert.ok(g.locs.some((l) => l.id === e.loc) && e.loc !== cells?.id, `${e.code} is somewhere it can be`)
			for (const i of g.invs) if (!i.defeated && !i.resigned) {
				assert.ok(g.locs.some((l) => l.id === i.loc))
				if (captive(g, i)) assert.ok(i.loc === cells.id && !g.enemies.some((e) => e.engaged === i.idx))
			}
			// no key is ever lost or doubled while the lighthouse stands
			if (g.agenda.stage < 4 && !g.steps.length) {
				const keys = [...g.keysAside.up, ...g.keysAside.down, ...g.invs.flatMap((i) => i.keys), ...g.enemies.flatMap((e) => e.keys), ...g.locs.flatMap((l) => l.hiddenKeys), ...g.light!.actKeys]
				assert.equal(keys.length, 7, keys.join())
				assert.equal(new Set(keys).size, 7)
			}
			assert.ok(agendaCard(g))
		}
		assert.ok(g.over, `seed ${seed} ends`)
		ends[g.over!.resolution] = (ends[g.over!.resolution] ?? 0) + 1
	}
	assert.ok(ends.R2 && ends.R3 && ends.R4, JSON.stringify(ends))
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
	for (const c of Object.values(ENC).filter((c) => c.set === 'a_light_in_the_fog' && c.type === 'treachery')) assert.ok(Object.values(LIGHT).includes(c.code as never), c.name)
})

test('hunters come for the nearest investigator, even a captive: they wait outside the bars', () => {
	let g = mk({ players: 2 })
	g = edit(g, (g) => {
		// a small stretch of the depths: two Grottos, the cells, and an investigator far away at the Gatehouse
		const cells = structuredClone(at(g, LIGHT.gatehouse))
		const mkLoc = (code: string, x: number, y: number) => ({ ...structuredClone(cells), id: `T${code}`, code, x, y, revealed: true, clues: 0, keys: [], hiddenKeys: [] })
		g.locs.push(mkLoc(LIGHT.upper, 3, 2), mkLoc(LIGHT.cells, 4.2, 3))
		g.invs[0].loc = `T${LIGHT.cells}`
		g.light!.captured = [0]
		g.invs[1].loc = at(g, LIGHT.gatehouse).id
		g.enemies = [{ uid: 9001, code: LIGHT.oceiros, damage: 0, doom: 0, exhausted: false, engaged: null, loc: `T${LIGHT.upper}`, keys: [] }]
		g.phase = 'enemy'
		g.active = null
		g.steps = []
	})
	const after = step(g, { k: 'enemyMoves' })
	assert.equal(oce(after)!.loc, `T${LIGHT.upper}`, 'the captive is nearest and out of reach')
	const free = step(edit(g, (g) => { g.invs[0].defeated = true; g.light!.captured = [] }), { k: 'enemyMoves' })
	assert.notEqual(oce(free)!.loc, `T${LIGHT.upper}`, 'with no captive it hunts the other investigator')
})
test('a Hatchling in the enemy phase has no action left to take from you; in the mythos phase it takes one of your next turn’s', () => {
	const g = edit(mk(), (g) => {
		g.enemies = [{ uid: 9002, code: LIGHT.hatchling, damage: 0, doom: 0, exhausted: false, engaged: 0, loc: g.invs[0].loc, keys: [] }]
		g.active = null
		g.steps = []
	})
	const lose = (phase: 'enemy' | 'mythos') => pickId(step(edit(g, (g) => void (g.phase = phase)), { k: 'lightHatchAsk', inv: 0, enemy: 9002 }), 'lose')
	assert.deepEqual(lose('enemy').light!.lose, [])
	assert.deepEqual(lose('mythos').light!.lose, [0])
})
test('the Waveworn Idol answers rising water in the mythos phase', () => {
	let g = edit(mk(), (g) => {
		g.invs[0].play.push({ uid: 9003, code: REEF.idol, owner: 0, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0 })
		at(g, LIGHT.gatehouse).flood = 0
		g.invs[0].loc = at(g, LIGHT.gatehouse).id
		g.phase = 'mythos'
		g.active = null
		g.steps = []
	})
	g = step(g, { k: 'lightRise', inv: 0 })
	assert.ok(g.prompt?.kind === 'choose' && g.prompt.then === 'idolAct')
	g = pickId(g, 'act')
	assert.ok(g.prompt?.kind === 'turn' && g.invs[0].actions === 1)
	assert.ok(g.invs[0].play.find((c) => c.uid === 9003)!.exhausted)
	g = apply(g, { t: 'resource' })
	assert.equal(g.outOfTurn, undefined)
})
