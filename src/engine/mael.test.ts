// Into the Maelstrom (The Innsmouth Conspiracy, Scenario VIII) and Interlude IV: the keys from the log, the tunnels, the
// city by number of investigators, the Sanctums, Dagon and Hydra, the acts, the encounter cards, every ending.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ENC, GUIDE, INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import { actCard, agendaCard, apply, connected, DEEP, ELINA, engagedWith, enemyStat, fightTargets, floodMax, locAbilities, MAEL, MAEL_CITY, MAEL_KEYS, maelProgress, maelReady, newGame, NO_HEALTH, enemyHp, PIT, REEF, LAIR, sanctumsKeyed, SANCTUMS, shroud, suitOf, tokenValue, weaknessPool, type Enemy, type Game, type Intent, type Key, type Step } from './engine'
import { botMove } from './bot'
import { truthsApply, truthsPages } from './truths'
import { maelApply, type TicLog } from '../store'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}
const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
const FOUR = MAEL_KEYS.map((k) => k.flag)
type O = { players?: number; seed?: number; flags?: string[]; difficulty?: 'standard' | 'hard'; extra?: string[]; memories?: string[] }
const invs = (n: number) => NAMES.slice(0, n).map((x) => INVESTIGATORS.find((c) => c.name === x)!)
function fresh(o: O = {}): Game {
	return newGame({
		investigators: invs(o.players ?? 1).map((c, k) => ({ code: c.code, deck: [...starterDeck(c, weaknessPool()[0], 1), ...(k ? [] : (o.extra ?? []))] })),
		difficulty: o.difficulty ?? 'standard', seed: o.seed ?? 5, scenario: 'into_the_maelstrom', tic: { memories: o.memories ?? [], flags: o.flags ?? [] },
	})
}
function toTurn(g: Game): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && n++ < 100) {
		const p = g.prompt
		if (p.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else if (p.kind === 'pickInv') g = apply(g, { t: 'pickInv', inv: p.options[0] })
		else if (p.kind === 'choose') g = apply(g, { t: 'choose', id: p.then === 'maelGate' ? 'no' : p.options[0].id })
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
/** Click through windows and tests, take damage on the investigator; stop at a real choice. */
function settle(g: Game, pass = true, by = 2): Game {
	let n = 0
	while (g.prompt && !['turn', 'choose', 'pickInv', 'pickHand'].includes(g.prompt.kind) && !g.over && n++ < 120) {
		const p = g.prompt
		if (p.kind === 'commit') {
			const x = structuredClone(g)
			x.bag = ['0']
			x.test!.base = pass ? 30 : Math.max(0, x.test!.diff - by)
			g = { ...apply(x, { t: 'reveal' }), bag: g.bag }
		} else if (p.kind === 'assign') g = apply(g, { t: 'assign', target: 'inv', kind: p.damage > 0 ? 'damage' : 'horror' })
		else if (p.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else g = apply(g, { t: 'continue' })
	}
	return g
}
const edit = (g: Game, f: (g: Game) => void) => { const x = structuredClone(g); f(x); return x }
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code)!
const en = (g: Game, code: string) => g.enemies.find((e) => e.code === code)
const pickId = (g: Game, id: string) => apply(g, { t: 'choose', id })
const opts = (g: Game) => (g.prompt?.kind === 'choose' ? g.prompt.options.filter((o) => !o.disabled).map((o) => o.id) : [])
const abil = (g: Game, k = 0) => locAbilities(g, g.invs[k]).map((a) => a.what)
const use = (g: Game, what: string) => { const x = apply(g, { t: 'loc', loc: g.invs[0].loc!, what }); assert.notEqual(x, g, `${what} works`); return x }
const put = (g: Game, code: string, clues = 0) => edit(g, (g) => { const l = at(g, code); l.revealed = true; l.clues = clues; for (const i of g.invs) i.loc = l.id; g.invs[0].actions = 9 })
const hold = (g: Game, keys: Key[], clues = 0) => edit(g, (g) => { g.invs[0].keys = [...keys]; g.invs[0].clues = clues })
const bring = (g: Game, code: string, l: string) => edit(g, (g) => void g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: l, keys: [] } as Enemy))
const draw = (g: Game, code: string) => step(g, { k: 'revealEnc', inv: 0, code })
/** Into the city: everyone at the Gateway with the four keys. */
const city = (o: O = {}) => {
	const g = edit(mk({ ...o, flags: [...FOUR, ...(o.flags ?? [])] }), (g) => void (g.encDeck = []))
	return toTurn(settle(use(g, 'gate')))
}

test('the campaign log deals the keys: yours, facedown, out of the game', () => {
	for (let n = 0; n <= 4; n++) {
		const g = mk({ flags: FOUR.slice(0, n) })
		assert.deepEqual([...g.invs[0].keys].sort(), MAEL_KEYS.slice(0, n).map((k) => k.key).sort())
		assert.equal(g.keysAside.down.length, n === 4 ? 3 : 4)
		assert.equal(g.mael!.out.length, Math.max(0, 3 - n))
		assert.equal(new Set([...g.invs[0].keys, ...g.keysAside.down, ...g.mael!.out]).size, 7)
	}
	const two = fresh({ players: 2, flags: [FOUR[0]] })
	assert.equal(two.prompt?.kind, 'choose')
	assert.deepEqual(pickId(two, '1').invs[1].keys, ['blue'])
})

test('act 1: eight tunnels around the flooded Gateway, the Dark Abyss, facedown keys', () => {
	const g = mk()
	assert.equal(g.locs.length, 9)
	const gate = at(g, MAEL.gateway)
	assert.deepEqual([gate.flood, gate.x, gate.y, connected(g, gate.id).length], [1, 1, 1, 4])
	const enter = (g: Game, code: string) => settle(step(g, { k: 'moveTo', inv: 0, loc: at(g, code).id }))
	for (const code of [MAEL.abyss, PIT.tidalPool]) assert.deepEqual(at(enter(g, code), code).keys, ['?'])
	assert.equal(at(enter(g, PIT.underwaterCavern), PIT.underwaterCavern).flood, 2)
	let x = enter(g, MAEL.abyss)
	const near = connected(x, at(x, MAEL.abyss).id)
	const before = near.map((id) => x.locs.find((l) => l.id === id)!.flood)
	x = settle(step(x, { k: 'discover', inv: 0, n: 9 }))
	assert.equal(at(x, MAEL.abyss).flood, 2)
	near.forEach((id, k) => { const l = x.locs.find((l) => l.id === id)!; assert.equal(l.flood, Math.min(floodMax(l), before[k] + 1)) })
	assert.ok(!g.encDeck.some((c) => [REEF.lloigor, MAEL.abomination, MAEL.dagon, MAEL.hydra].includes(c)))
})

test('into the city: offered when all four keys are at the Gateway, laid out by the number of investigators', () => {
	const none = mk({ flags: FOUR.slice(0, 3) })
	assert.ok(!abil(none).includes('gate') && !maelReady(none))
	// offered once a turn begins, and again only after leaving
	const offered = settle(fresh({ flags: FOUR }))
	assert.equal(offered.prompt?.kind === 'choose' && offered.prompt.then, 'maelGate')
	assert.equal(settle(pickId(offered, 'no')).prompt?.kind, 'turn')
	for (let n = 1; n <= 4; n++) {
		const g = city({ players: n, seed: n })
		assert.equal(g.act.stage, 2)
		const flat = MAEL_CITY[n].join('')
		assert.equal(g.locs.length, flat.replace(/\./g, '').length)
		assert.equal(g.locs.filter((l) => l.code in SANCTUMS).length, 4)
		for (const l of g.locs) assert.equal(l.flood, l.code in SANCTUMS ? 2 : [MAEL.dagonLair, MAEL.hydraLair].includes(l.code) ? 0 : 1, l.code)
		// every place can be reached
		const seen = new Set([at(g, MAEL.gateway).id])
		for (const id of seen) for (const x of connected(g, id)) seen.add(x)
		assert.equal(seen.size, g.locs.length)
		assert.equal(en(g, MAEL.dagon)!.loc, at(g, MAEL.dagonLair).id)
		assert.equal(en(g, MAEL.hydra)!.loc, at(g, MAEL.hydraLair).id)
		assert.equal(new Set([...g.invs.flatMap((i) => i.keys), ...g.mael!.out]).size, 7)
	}
	assert.ok(en(city({ flags: ['dagon_has_awakened'] }), MAEL.dagonAwake))
	// what is left in the tunnels goes
	let g = edit(mk({ flags: FOUR }), (g) => { const r = at(g, PIT.undergroundRiver); r.revealed = true; r.clues = 0 })
	g = bring(g, MAEL.dagonBrood, at(g, PIT.undergroundRiver).id)
	g = toTurn(settle(use(g, 'gate')))
	assert.ok(g.victory.includes(PIT.undergroundRiver) && g.encDiscard.includes(MAEL.dagonBrood) && !en(g, MAEL.dagonBrood))
})

test('a Sanctum: its key and the clues drain it for good and evade the Ancient Ones', () => {
	for (const [code, key] of Object.entries(SANCTUMS)) {
		const g = put(city({ players: 2, flags: ['dagon_has_awakened'] }), code)
		assert.ok(!abil(hold(g, [key], 1)).includes('sanctum'))
		assert.ok(!abil(hold(g, MAEL_KEYS.map((k) => k.key).filter((k) => k !== key), 2)).includes('sanctum'))
		const x = settle(use(hold(g, [key], 3), 'sanctum'))
		const l = at(x, code)
		assert.deepEqual([l.flood, l.dry, floodMax(l), l.keys, x.invs[0].clues, x.invs[0].keys], [0, true, 0, [key], 1, []])
		assert.ok(en(x, MAEL.dagonAwake)!.exhausted && en(x, MAEL.hydra)!.exhausted)
		assert.equal(sanctumsKeyed(x), 1)
		assert.equal(enemyStat(x, en(x, MAEL.dagonAwake)!, 'fight'), 6)
		assert.equal(shroud(x, at(x, MAEL.dagonLair)), 5)
	}
})

test('the keys of the city: the trap, the vault, the corridors, the strike', () => {
	let g = city({ players: 2, flags: ['dagon_has_awakened'] })
	g = settle(use(hold(put(g, MAEL.halls), ['black']), 'place:black'))
	const halls = at(g, MAEL.halls)
	const next = connected(g, halls.id)[0]
	const t = settle(step(bring(edit(g, (g) => void (g.phase = 'enemy')), MAEL.abomination, next), { k: 'enemyMoves' }))
	assert.deepEqual([en(t, MAEL.abomination)!.loc, en(t, MAEL.abomination)!.damage], [halls.id, 2])
	// spawning there counts as entering
	assert.equal(en(settle(draw(edit(g, (g) => void (g.act.stage = 2)), MAEL.abomination)), MAEL.abomination)!.damage, 2)
	// it moved by hunter: it cannot attack this phase
	assert.equal(settle(step(t, { k: 'enemyAttacksFor', inv: 0 })).invs[0].damage, 0)
	if (at(g, MAEL.vault)) {
		const far = at(g, MAEL.gateway).id
		let v = hold(put(bring(g, MAEL.abomination, far), MAEL.vault), ['purple'])
		v = settle(pickId(use(v, 'vault'), String(en(v, MAEL.abomination)!.uid)))
		assert.deepEqual([en(v, MAEL.abomination)!.loc, en(v, MAEL.abomination)!.exhausted], [at(v, MAEL.vault).id, true])
		const up = step(v, { k: 'upkeep' })
		assert.ok(en(up, MAEL.abomination)!.exhausted)
		assert.ok(!abil(hold(v, ['purple'])).includes('vault'))
	}
	const c = city({ players: 4 })
	let w = settle(use(hold(put(c, MAEL.corridors), ['white']), 'place:white'))
	w = use(w, 'corridor')
	assert.deepEqual(opts(w).sort(), connected(w, at(w, MAEL.corridors).id).sort())
	const h = hold(put(g, MAEL.hydraLair), ['white'])
	const hit = settle(use(h, 'strike:white'))
	assert.equal(en(hit, MAEL.dagonAwake)!.damage, 3)
	assert.ok(!abil(hold(hit, ['purple'])).some((x) => x.startsWith('strike')))
	assert.ok(!abil(hold(put(city(), MAEL.hydraLair), ['white'])).some((x) => x.startsWith('strike')), 'both asleep')
})

test('asleep: out of reach, disturbed at the end of the investigation phase, soothed or stirred by Willpower (4)', () => {
	const g = put(city(), MAEL.dagonLair)
	const d = en(g, MAEL.dagon)!
	assert.ok(!fightTargets(g, g.invs[0]).includes(d))
	assert.equal(en(settle(step(g, { k: 'hitEnemy', inv: 0, enemy: d.uid, n: 5 })), MAEL.dagon)!.damage, 0)
	let x = step(g, { k: 'maelInvEnds' })
	assert.deepEqual([en(x, MAEL.dagon)!.doom, en(x, MAEL.hydra)!.doom], [1, 0])
	const s = settle(use(x, `soothe:${d.uid}`))
	assert.equal(en(settle(pickId(s, 'doom')), MAEL.dagon)!.doom, 0)
	const ex = settle(pickId(s, 'exhaust'))
	assert.ok(en(ex, MAEL.dagon)!.exhausted)
	assert.equal(en(step(ex, { k: 'maelInvEnds' }), MAEL.dagon)!.doom, 1)
	assert.equal(en(settle(use(x, `soothe:${d.uid}`), false, 2), MAEL.dagon)!.doom, 1)
	assert.equal(en(settle(use(x, `soothe:${d.uid}`), false, 3), MAEL.dagon)!.doom, 2)
})

test('awake: no health, Massive, Retaliate, and the Brood shares what is done to them', () => {
	const base = put(city({ players: 2, flags: ['dagon_has_awakened'] }), MAEL.dagonLair)
	const d = en(base, MAEL.dagonAwake)!
	assert.equal(enemyHp(base, d), NO_HEALTH)
	assert.ok(engagedWith(base, d, base.invs[0]) && engagedWith(base, d, base.invs[1]))
	const g = bring(base, MAEL.dagonBrood, at(base, MAEL.gateway).id)
	const hit = settle(step(g, { k: 'hitEnemy', inv: 0, enemy: d.uid, n: 2 }))
	assert.deepEqual([en(hit, MAEL.dagonAwake)!.damage, en(hit, MAEL.dagonBrood)!.damage], [2, 2])
	const ev = settle(step(g, { k: 'evaded', inv: 0, enemy: d.uid }))
	assert.ok(en(ev, MAEL.dagonAwake)!.exhausted && en(ev, MAEL.dagonBrood)!.exhausted)
	const two = step(bring(g, MAEL.dagonBrood, at(g, MAEL.gateway).id), { k: 'hitEnemy', inv: 0, enemy: d.uid, n: 1 })
	assert.equal(opts(two).length, 2)
	const miss = settle(apply(g, { t: 'fight', enemy: d.uid }), false)
	assert.deepEqual([miss.invs[0].damage, miss.invs[0].horror], [1, 2], 'Retaliate')
	// a Brood engages you: doom, or its parent attacks from wherever it is
	const b = put(g, MAEL.gateway)
	const e = step(b, { k: 'afterEngage', inv: 0, enemy: en(b, MAEL.dagonBrood)!.uid })
	assert.equal(en(settle(pickId(e, 'doom')), MAEL.dagonAwake)!.doom, 1)
	assert.equal(settle(pickId(e, 'attack')).invs[0].horror, 2)
	const h = bring(b, MAEL.hydraBrood, at(b, MAEL.gateway).id)
	assert.equal(en(settle(step(h, { k: 'afterEngage', inv: 0, enemy: en(h, MAEL.hydraBrood)!.uid })), MAEL.hydra)!.doom, 1, 'asleep: only doom')
	// Onyx Guardians: they reach you there
	const o = edit(put(base, MAEL.onyx), (g) => { g.phase = 'enemy'; g.enemies = g.enemies.filter((x) => x.code === MAEL.dagonAwake) })
	assert.equal(settle(step(o, { k: 'enemyAttacksFor', inv: 0 })).invs[0].horror, 2)
	assert.equal(settle(step(edit(o, (g) => void (g.phase = 'investigation')), { k: 'enemyAttacksFor', inv: 0 })).invs[0].horror, 0)
})

test('Broods spawn at the lair or the Gateway, whichever is farther', () => {
	const g = city()
	assert.equal(en(settle(draw(put(g, MAEL.gateway), MAEL.dagonBrood)), MAEL.dagonBrood)!.loc, at(g, MAEL.dagonLair).id)
	assert.equal(en(settle(draw(put(g, MAEL.dagonLair), MAEL.dagonBrood)), MAEL.dagonBrood)!.loc, at(g, MAEL.gateway).id)
	const one = settle(draw(mk(), MAEL.hydraBrood))
	assert.equal(en(one, MAEL.hydraBrood)!.loc, at(one, MAEL.gateway).id)
})

test('draining the city: with clues at a Lair or the blood of an Ancient One; everything dry ends it (R1, R2)', () => {
	let g = hold(put(city({ players: 2 }), MAEL.dagonLair), [], 2)
	const lair = at(g, MAEL.dagonLair).id
	const gate = at(g, MAEL.gateway).id
	const p = use(g, `drain:${lair}`)
	assert.ok(opts(p).includes(gate) && !opts(p).some((id) => p.locs.find((l) => l.id === id)!.code in SANCTUMS))
	const x = settle(pickId(p, gate))
	assert.deepEqual([at(x, MAEL.gateway).flood, x.invs[0].clues], [0, 0])
	assert.equal(pickId(p, 'skip').invs[0].clues, 2)
	const hurt = edit(put(city({ players: 2, flags: ['dagon_has_awakened'] }), MAEL.dagonLair), (g) => void (en(g, MAEL.dagonAwake)!.damage = 3))
	const b = settle(pickId(use(hurt, `bleed:${en(hurt, MAEL.dagonAwake)!.uid}`), gate))
	assert.deepEqual([at(b, MAEL.gateway).flood, en(b, MAEL.dagonAwake)!.damage], [0, 1])
	g = edit(g, (g) => { for (const l of g.locs) l.flood = l.id === gate ? 1 : 0 })
	const [done, all] = maelProgress(g, 'v1')
	assert.equal(done, all - 1)
	const end = settle(pickId(use(g, `drain:${lair}`), gate))
	assert.deepEqual([end.over?.resolution, end.over?.chain], ['R2', ['R1', 'R2']])
	assert.deepEqual(end.over!.trauma[0], { physical: 2, mental: 0 })
	assert.equal(end.over!.xp, 2)
	assert.ok(end.over!.log!.includes('#plot_of_the_deep_ones_was_thwarted'))
})

/** All seven keys on the city's locations, at the Lair of Dagon. */
const seven = (n = 1) => edit(put(city({ players: n, flags: ['orders_ritual_was_disrupted'], extra: ['07083'] }), MAEL.dagonLair), (g) => {
	for (const i of g.invs) i.keys = []
	const keys: Key[] = ['blue', 'red', 'green', 'yellow', 'black', 'white', 'purple']
	keys.forEach((k, j) => { const l = j < 4 ? g.locs.find((l) => SANCTUMS[l.code] === k)! : at(g, MAEL.hydraLair); l.keys.push(k); l.hiddenKeys.push(k) })
})

test('Flashback XIV: help Agent Harper or defy her; the second act; every ending', () => {
	const g = seven()
	assert.ok(!abil(edit(g, (g) => void (at(g, MAEL.hydraLair).keys.pop()))).includes('xiv'))
	assert.ok(!abil(edit(g, (g) => void (g.mael!.flags = []))).includes('xiv'))
	const ask = settle(use(g, 'xiv'))
	assert.deepEqual(opts(ask), ['v2', 'v3'])
	assert.ok(ask.mael!.memories.includes('a stinging betrayal'))
	const help = settle(pickId(ask, 'v2'))
	const defy = settle(pickId(ask, 'v3'))
	assert.deepEqual([help.mael!.acts, defy.mael!.acts], [['v1', 'v2'], ['v1', 'v3']])
	const elina = (g: Game) => [...g.invs[0].deck, ...g.invs[0].hand, ...g.invs[0].discard].some((c) => c.code === ELINA.harper)
	assert.deepEqual([elina(help), elina(defy)], [true, false])
	const dry = (g: Game) => step(edit(g, (g) => { for (const l of g.locs) l.flood = 0 }), { k: 'say' })
	const riches = (g: Game) => step(edit(g, (g) => {
		const v = at(g, MAEL.vault) ?? g.locs.find((l) => l.code === MAEL.halls || l.code === MAEL.corridors)!
		v.code = MAEL.vault
		for (const l of [v, at(g, MAEL.dagonLair), at(g, MAEL.hydraLair)]) (l.revealed = true), (l.clues = 0)
		v.keys.push('purple')
	}), { k: 'say' })
	const crush = (g: Game) => step(edit(g, (g) => { for (const e of g.enemies) { e.code = e.code === MAEL.dagon ? MAEL.dagonAwake : MAEL.hydraAwake; e.damage = 4 } }), { k: 'say' })
	const end = (g: Game, stay: boolean) => { const x = settle(g); return x.over ? x : settle(pickId(x, stay ? 'stay' : 'go')) }
	const cases: [Game, string[], number, number][] = [
		[end(dry(help), false), ['R1', 'R2'], 2, 0],
		[end(riches(end(dry(help), true)), false), ['R1', 'R2', 'R4'], 7, 0],
		[end(crush(end(dry(defy), true)), false), ['R1', 'R2', 'R5'], 7, 0],
		[end(riches(help), false), ['R1', 'R3', 'R6'], 2, 2],
		[end(crush(defy), false), ['R1', 'R3', 'R7'], 2, 2],
	]
	for (const [x, chain, xp, mental] of cases) {
		assert.deepEqual(x.over?.chain, chain)
		assert.equal(x.over!.xp, xp, chain.join())
		assert.deepEqual(x.over!.trauma[0], { physical: 2, mental })
		for (const id of chain) assert.ok(GUIDE.into_the_maelstrom.resolutions.some((r) => r.id === id))
	}
})

test('agendas: new things in the water, the awakening, the flood (R8)', () => {
	const adv = (g: Game) => settle(step(g, { k: 'advanceAgenda' }))
	const a = adv(edit(mk(), (g) => void g.encDiscard.push(MAEL.depths)))
	assert.ok(a.encDeck.includes(REEF.lloigor) && a.encDeck.includes(MAEL.abomination) && !a.encDiscard.length)
	const b = adv(edit(city(), (g) => void (g.agenda.stage = 2)))
	assert.ok(en(b, MAEL.dagonAwake) && en(b, MAEL.hydraAwake))
	// The Flood is already out when you enter the city: they are awake at once
	const late = edit(mk({ flags: FOUR }), (g) => void (g.agenda.stage = 3))
	const l = settle(use(late, 'gate'))
	assert.ok(en(l, MAEL.dagonAwake) && en(l, MAEL.hydraAwake))
	const c = adv(b)
	assert.deepEqual([c.over?.resolution, c.over?.chain], ['R8', ['R8']])
	const dead = settle(step(mk(), { k: 'damage', inv: 0, dmg: 99, hor: 0, direct: true }))
	assert.deepEqual(dead.over?.chain, ['no_resolution', 'R8'])
})

test('struggle for air and the Diving Suit', () => {
	const wet = (o: O) => edit(mk(o), (g) => void (at(g, MAEL.gateway).flood = 2))
	const turn = (g: Game) => settle(step(step(g, { k: 'turnStart', inv: 0 }), { k: 'endTurn', inv: 0 }))
	assert.equal(turn(wet({})).invs[0].damage, 5)
	const s = wet({ flags: [`possesses_a_diving_suit:${invs(1)[0].code}`] })
	assert.ok(suitOf(s.invs[0]))
	assert.equal(turn(s).invs[0].damage, 0)
	// it takes 1 of any damage placed on you, but never direct damage, and once torn it is gone from the game
	let g = settle(step(s, { k: 'damage', inv: 0, dmg: 3, hor: 0, direct: false }))
	assert.deepEqual([g.invs[0].damage, suitOf(g.invs[0])!.damage], [2, 1])
	g = settle(step(g, { k: 'damage', inv: 0, dmg: 1, hor: 0, direct: true }))
	assert.deepEqual([g.invs[0].damage, suitOf(g.invs[0])!.damage], [3, 1], 'direct damage cannot be re-assigned')
	for (let k = 0; k < 2; k++) g = settle(step(g, { k: 'damage', inv: 0, dmg: 1, hor: 0, direct: false }))
	assert.deepEqual([g.invs[0].damage, suitOf(g.invs[0])], [3, undefined])
	assert.ok(!g.invs[0].discard.some((c) => c.code === MAEL.suit))
})

test('tokens: the skull by dry places, doom, the tablet’s choice, the elder thing by a key', () => {
	for (const hard of [false, true]) {
		const g = city({ players: 2, difficulty: hard ? 'hard' : 'standard' })
		assert.equal(tokenValue(g, 'skull', g.invs[0]).v, hard ? -2 : -1)
		assert.equal(tokenValue(edit(g, (g) => { for (const l of g.locs.slice(0, 3)) l.flood = 0 }), 'skull', g.invs[0]).v, hard ? -4 : -3)
		const run = (g: Game, tok: string) => {
			const x = step(g, { k: 'test', inv: 0, skill: 'w', diff: 9, kind: 'other', label: 'x', onWin: [], onFail: [] })
			return settle(apply(edit(x, (x) => { x.bag = [tok]; x.test!.base = 0 }), { t: 'reveal' }))
		}
		assert.equal(run(g, 'cultist').agenda.doom, g.agenda.doom + 1)
		const t = run(g, 'tablet')
		assert.deepEqual(opts(t), ['flood', 'dmg'])
		assert.equal(at(settle(pickId(t, 'flood')), MAEL.gateway).flood, 2)
		assert.equal(settle(pickId(t, 'dmg')).invs[0].damage, 1)
		assert.equal(run(g, 'elder_thing').invs[0].horror, 0)
		assert.equal(run(edit(g, (g) => { at(g, MAEL.gateway).keys = ['black']; at(g, MAEL.gateway).hiddenKeys = ['black'] }), 'elder_thing').invs[0].horror, 1)
	}
})

test('locations that bite: Syzygy Chamber, Statues in the Deep, Submerged Temple', () => {
	const g = put(city(), MAEL.chamber)
	assert.equal(settle(step(g, { k: 'maelDepths', inv: 0, choice: 'flood', data: 0 })).invs[0].horror, 0, 'already full')
	const rise = settle(step(edit(g, (g) => { g.agenda.doom = 0; at(g, MAEL.chamber).flood = 1 }), { k: 'say' }, { k: 'maelDepths', inv: 0, choice: 'flood', data: 0 }))
	assert.equal(rise.invs[0].horror, 1)
	const s = put(city(), MAEL.statues, 1)
	assert.equal(settle(apply(s, { t: 'investigate' }), false).invs[0].damage, 1)
	const t = bring(put(city(), MAEL.temple), MAEL.dagonBrood, at(city(), MAEL.temple).id)
	assert.equal(enemyStat(t, en(t, MAEL.dagonBrood)!, 'fight'), 3)
})

test('treacheries: the depths, the conspiracy, Thalassophobia, Psychic Pull, the omens', () => {
	const g = edit(city(), (g) => void (g.agenda.doom = 0))
	const d = settle(draw(g, MAEL.depths))
	assert.deepEqual(opts(d), ['flood'])
	assert.equal(at(settle(pickId(d, 'flood')), MAEL.gateway).flood, 2)
	const rich = edit(g, (g) => { for (const code of ['01020', '01020']) g.invs[0].play.push({ uid: g.uid++, code, owner: 0, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0 }) })
	let a = settle(pickId(settle(draw(rich, MAEL.depths)), 'assets'))
	assert.equal(opts(a).length, 2)
	while (opts(a).length) a = settle(pickId(a, opts(a)[0]))
	assert.ok(a.invs[0].play.length < 2 && a.prompt?.kind === 'turn')
	assert.equal(settle(draw(g, MAEL.conspiracy), false).agenda.doom, 1, 'the nearest sleeps: only doom')
	const awake = put(city({ flags: ['dagon_has_awakened'] }), MAEL.dagonLair)
	assert.deepEqual(opts(settle(draw(awake, MAEL.conspiracy), false)), ['doom', 'attack'])
	assert.equal(settle(draw(g, MAEL.thalassophobia)).invs[0].horror, 1)
	const dry = settle(draw(edit(g, (g) => { at(g, MAEL.gateway).flood = 0; g.encDeck = [MAEL.evils] }), MAEL.thalassophobia))
	assert.equal(dry.agenda.doom, 1)
	const pull = settle(draw(edit(g, (g) => void (g.encDeck = [])), REEF.pull), false)
	assert.equal(pull.invs[0].hand.length, g.invs[0].hand.length - 1)
	assert.ok(opts(settle(draw(g, LAIR.syzygy))).includes('doom'))
	assert.equal(at(settle(pickId(settle(draw(g, LAIR.tidal)), at(g, MAEL.gateway).id)), MAEL.gateway).flood, 2)
	// Lloigor waits aloof, then feeds
	const l = settle(draw(g, REEF.lloigor))
	assert.equal(en(l, REEF.lloigor)!.engaged, null)
	assert.equal(step(l, { k: 'maelEnemyEnds' }).invs[0].hand.length, g.invs[0].hand.length - 1)
	for (const c of Object.values(ENC).filter((c) => c.set === 'into_the_maelstrom' && c.type === 'treachery')) assert.ok(Object.values(MAEL).includes(c.code as never), c.name)
})

const log = (o: Partial<TicLog> = {}): TicLog => ({ updated: 1, investigators: invs(2).map((c) => c.code), decks: [['01016'], ['01016', '07082']], xp: [5, 3], memories: [], removed: [], trauma: [], notes: [], flags: [], step: 'hidden_truths', spendable: [1, 0], story: [['07083'], []], ...o })

test('Interlude IV: the guardian, the keeper, Dawson leaves, Harper returns, the experience is free', () => {
	const ids = (l: TicLog) => truthsPages(l).map((p) => p.id)
	assert.deepEqual(ids(log()), ['intro', 'end'])
	assert.deepEqual(ids(log({ flags: ['terror_of_devil_reef_is_dead'] })), ['intro', 'end'])
	const full = log({ flags: ['terror_of_devil_reef_is_dead', 'gatekeeper_has_been_defeated'], memories: ['the lifecycle of a "Deep One"'], story: [[], ['07181', '07083']], notes: ['Roland Banks left Elina Harper out of their deck.'] })
	assert.deepEqual(ids(full), ['intro', 'story_1', 'story_2', 'end'])
	assert.deepEqual(ids({ ...full, story: [[], ['07083']] }), ['intro', 'story_1', 'end'], 'no relic')
	const n = truthsApply(full, ['Roland Banks', 'Rex Murphy'], [1])
	assert.deepEqual([n.step, n.xp, n.spendable, n.story, n.decks[1]], ['into_the_maelstrom', [0, 0], [6, 3], [['07083'], ['07181']], ['01016']])
	for (const f of [FOUR[2], FOUR[3], 'hidden_truths']) assert.ok(n.flags.includes(f))
	assert.equal(truthsApply(n, []), n)
	for (const id of ['intro', 'story_1', 'story_2']) assert.ok(GUIDE.hidden_truths.story[id]?.text)
})

test('the campaign log at the end: once, and on to the Epilogue only if the plot was thwarted', () => {
	const won = settle(step(edit(city({ players: 2 }), (g) => { for (const l of g.locs) l.flood = 0 }), { k: 'say' }))
	const l = log({ step: 'into_the_maelstrom', xp: [0, 0] })
	const n = maelApply(l, won, [[], []])
	assert.deepEqual([n.step, n.spendable, n.trauma[1].physical], ['tic_epilogue', [3, 2], 2])
	assert.equal(maelApply(n, won, []), n)
	const lost = settle(step(edit(mk({ players: 2 }), (g) => void (g.agenda.stage = 3)), { k: 'advanceAgenda' }))
	assert.equal(maelApply(l, lost, [[], []]).step, 'campaign_ended')
})

test('the bot plays whole games with 1–4 investigators, and the state stays sane', () => {
	const ends: Record<string, number> = {}
	for (let seed = 1; seed <= 60; seed++) {
		const n = ((seed - 1) % 4) + 1
		const o: O = { players: n, seed, difficulty: seed % 5 ? 'standard' : 'hard', flags: ['orders_ritual_was_disrupted', ...(seed % 2 ? ['dagon_has_awakened'] : [])], extra: [REEF.idol, REEF.mantle, DEEP.teachings, ELINA.harper] }
		let g = seed % 3 ? city(o) : fresh({ ...o, flags: [...o.flags!, ...FOUR.slice(0, seed % 5)] })
		if (seed % 8 > 2) for (const i of g.invs) (i.hp = 90), (i.san = 90), (i.skills = { w: 9, i: 9, c: 9, a: 9 })
		const r = rand(seed)
		let k = 0
		let stuck = 0
		while (!g.over && k++ < 9000) {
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
			for (const i of g.invs) if (!i.defeated) assert.ok(g.locs.some((l) => l.id === i.loc))
			if (!g.steps.length) {
				const keys = [...g.keysAside.up, ...g.keysAside.down, ...g.invs.flatMap((i) => i.keys), ...g.locs.flatMap((l) => l.hiddenKeys), ...g.mael!.out]
				assert.equal(keys.length, 7, `seed ${seed}: ${keys.join()}`)
				assert.equal(new Set(keys).size, 7)
			}
		}
		assert.ok(g.over, `seed ${seed} ends`)
		ends[g.over!.resolution] = (ends[g.over!.resolution] ?? 0) + 1
	}
	console.log(JSON.stringify(ends))
	assert.ok(ends.R8 && Object.keys(ends).length > 1, JSON.stringify(ends))
})

test('a game saved in the middle (JSON) loads and plays to the same end', () => {
	const run = (save: boolean) => {
		let g = fresh({ players: 2, seed: 9, flags: FOUR.slice(0, 2) })
		const r = rand(9)
		for (let n = 0; n < 5000 && !g.over; n++) {
			if (save && n % 25 === 0) g = JSON.parse(JSON.stringify(g)) as Game
			g = apply(g, botMove(g, r))
		}
		return g.log
	}
	assert.deepEqual(run(true), run(false))
})

test('falling to an attack of opportunity while giving keys away leaves no empty window behind', () => {
	let g = structuredClone(mk({ players: 2 }))
	const [a, b] = g.invs
	b.loc = a.loc
	a.keys = [...a.keys, ...g.keysAside.down.splice(0, 1)]
	g.prompt = null
	g.active = 0
	a.damage = a.hp - 1
	g = step(g, { k: 'turnStart', inv: 0 } as Step)
	g = settle(g)
	g = structuredClone(g)
	g.prompt = { kind: 'choose', inv: 0, title: 'Give which keys to whom?', options: [], then: 'lairGive' }
	g.steps = []
	g = apply(g, { t: 'tool', inv: 1, what: 'action', delta: 0 })
	assert.notEqual(g.prompt?.kind, 'choose')
	assert.ok(g.prompt)
})
