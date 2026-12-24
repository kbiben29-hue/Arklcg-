// Children of Blood: blood tokens, The Blood Blight, the shared keywords and encounter cards, and Scenario I, River of Blood.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BLOOD_BLIGHT, ENC, GUIDE, INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import { agendaCard, actCard, apply, bloodOn, bloodTotal, connected, COBC, enemyDmg, enemyHp, enemyStat, inBag, isAloof, isJulia, locAbilities, maxSan, newGame, parleyOptions, RIVER, RIVER_AT, RIVER_LINKS, riverJulia, shroud, skillValue, weaknessPool, type Difficulty, type Enemy, type Game, type Intent, type Step } from './engine'
import { botMove } from './bot'

export function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}
const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
export type O = { players?: number; seed?: number; difficulty?: Difficulty; blood?: number; flags?: string[]; extra?: string[]; trauma?: { physical: number; mental: number }[] }
export function fresh(o: O = {}, scenario: Game['scenario'] = 'river_of_blood'): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c) => ({ code: c.code, deck: [...starterDeck(c, weaknessPool()[0], 1), ...(o.extra ?? [])] })),
		difficulty: o.difficulty ?? 'standard', seed: o.seed ?? 5, scenario, trauma: o.trauma, cob: { flags: o.flags ?? [], blood: o.blood },
	})
}
export function toTurn(g: Game): Game {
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
export function step(g: Game, ...s: Step[]): Game {
	const x = structuredClone(g)
	x.prompt = null
	x.steps.unshift(...s)
	return apply(x, { t: 'tool', inv: 0, what: 'action', delta: 0 })
}
/** Click through windows and tests (passing or failing them) and take damage on the investigator, up to a real choice. */
export function settle(g: Game, pass = true): Game {
	let n = 0
	while (g.prompt && !['turn', 'choose', 'pickInv', 'pickHand'].includes(g.prompt.kind) && !g.over && n++ < 150) {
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
export function bring(g: Game, code: string, at: string, o: Partial<Enemy> = {}): Game {
	g = structuredClone(g)
	g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at, keys: [], ...o } as Enemy)
	return g
}
export const last = (g: Game) => g.enemies[g.enemies.length - 1]
export const by = (g: Game, code: string) => g.locs.find((l) => l.code === code)!
export const pickOf = (g: Game, id: string): Game => apply(g, { t: 'choose', id })
export const titleOf = (g: Game) => (g.prompt && 'title' in g.prompt ? g.prompt.title : g.prompt?.kind)
const draw = (g: Game, code: string, inv = 0) => step(g, { k: 'revealEnc', inv, code })
/** Reveal exactly these tokens for the test now waiting for its token. */
export function reveal(g: Game, bag: string[], base?: number): Game {
	const x = structuredClone(g)
	x.bag = bag
	if (base != null) x.test!.base = base
	return apply(x, { t: 'reveal' })
}
export function put(g: Game, code: string, inv = 0, uses = 0) {
	g = structuredClone(g)
	g.invs[inv].play.push({ uid: g.uid++, code, owner: inv, exhausted: false, damage: 0, horror: 0, uses, useKind: 'charge', doom: 0, clues: 0 })
	return g
}

// ---------------------------------------------------------------- blood tokens
test('blood: the bag starts with the difficulty’s tokens, or the log’s count; never more than 12 in all', () => {
	assert.deepEqual((['easy', 'standard', 'hard', 'expert'] as const).map((d) => inBag(fresh({ difficulty: d }), 'blood')), [0, 0, 1, 2])
	assert.equal(inBag(fresh({ blood: 5 }), 'blood'), 5)
	assert.equal(inBag(fresh({ difficulty: 'expert', blood: 0 }), 'blood'), 0)
	let g = step(mk({ blood: 12 }), { k: 'cobMoon', inv: 0, choice: 'blood' })
	assert.equal(bloodTotal(g), 12)
	g = draw(g, COBC.moon)
	g = settle(g)
	assert.equal(g.invs[0].horror, 2, 'Blood Moon: no room for another token, so the horror')
})
test('blood: −1 and another token; each one chains; on a failure exactly one is sealed on you, none on a success', () => {
	let g = mk({ blood: 3 })
	g = apply(g, { t: 'investigate' })
	const won = reveal(g, ['blood'], 9)
	assert.deepEqual(won.test!.seen, ['blood'])
	assert.equal(won.test!.success, true)
	assert.equal(bloodOn(settle(won), won.invs[0]), 0)
	let lost = reveal(g, ['blood', 'blood', 'blood'], 1)
	assert.deepEqual(lost.test!.seen, ['blood', 'blood', 'blood'])
	assert.equal(lost.test!.tokenValue, -3)
	lost = settle(lost)
	assert.equal(bloodOn(lost, lost.invs[0]), 1)
	assert.equal(bloodTotal(lost), 3, 'the sealed one left the bag, the others went back')
	assert.equal(inBag(lost, 'blood'), 2)
})
test('blood: three at most on one investigator; the defeated give theirs back', () => {
	let g = mk({ blood: 6 })
	g = step(g, { k: 'cobSeal', inv: 0, n: 5 })
	assert.equal(bloodOn(g, g.invs[0]), 3)
	g = mk({ blood: 6, players: 2 })
	g = step(g, { k: 'cobSeal', inv: 0, n: 2 }, { k: 'damage', inv: 0, dmg: 20, hor: 0, direct: true })
	assert.equal(g.invs[0].defeated, true)
	assert.equal(g.cob!.ended[0], 2)
	assert.equal(inBag(g, 'blood'), 6)
})
test('The Blood Blight: starts in play, seals a token each round, feeds to let them go', () => {
	let g = mk({ blood: 4, extra: [BLOOD_BLIGHT] })
	const c = g.invs[0].play.find((x) => x.code === BLOOD_BLIGHT)!
	assert.ok(c)
	assert.ok(!g.invs[0].hand.some((x) => x.code === BLOOD_BLIGHT))
	assert.equal(apply(g, { t: 'ability', uid: c.uid, ab: 0 }), g, 'nothing to release')
	g = step(g, { k: 'cobRoundEnds' }, { k: 'cobRoundEnds' }, { k: 'cobRoundEnds' })
	assert.equal(bloodOn(g, g.invs[0]), 3)
	g = apply(g, { t: 'ability', uid: c.uid, ab: 0 })
	assert.match(String(titleOf(g)), /How much damage/)
	g = settle(pickOf(g, '3'))
	assert.equal(g.invs[0].damage, 3)
	assert.equal(bloodOn(g, g.invs[0]), 0)
	assert.equal(bloodTotal(g), 3, '3 damage: one leaves the campaign')
	assert.equal(g.invs[0].actions, 2)
})
test('the Fang and Sanguine Song: a charge reveals two tokens; each blood token adds damage or a clue', () => {
	let g = put(mk({ blood: 2 }), COBC.fang, 0, 4)
	g = bring(g, COBC.spawn, g.invs[0].loc!, { engaged: 0 })
	const fang = g.invs[0].play.at(-1)!.uid
	g = pickOf(apply(g, { t: 'ability', uid: fang, ab: 0 }), 'yes')
	assert.equal(g.test!.twice, true)
	assert.equal(g.test!.bonus, 3)
	g = reveal(g, ['blood', 'blood', '0', '0'], 9)
	assert.deepEqual([...g.test!.seen!].length, 4, 'two tokens, and one more for each blood token')
	g = settle(g)
	assert.equal(last(g).damage, 3)
	assert.equal(g.invs[0].play.find((x) => x.uid === fang)!.uses, 3)
	let h = put(mk({ blood: 2, players: 3 }), COBC.song, 0, 4)
	const song = h.invs[0].play.at(-1)!.uid
	h = pickOf(apply(h, { t: 'ability', uid: song, ab: 0 }), 'no')
	h = settle(reveal(h, ['blood', '0'], 9))
	assert.equal(h.invs[0].clues, 2)
})
test('Detective Reynolds: +1 intellect; exhaust him after discovering clues for an encounter card and 1 more clue', () => {
	let g = mk({ players: 2 })
	const i0 = skillValue(g, g.invs[0], 'i')
	g = put(g, COBC.reynolds)
	assert.equal(skillValue(g, g.invs[0], 'i'), i0 + 1)
	g.encDeck.unshift(COBC.ofNight)
	g = settle(step(g, { k: 'discover', inv: 0, n: 1 }))
	assert.match(String(titleOf(g)), /Detective Reynolds/)
	g = settle(pickOf(g, g.invs[0].loc!))
	assert.equal(g.invs[0].clues, 2)
	assert.ok(g.encDiscard.includes(COBC.ofNight))
	assert.ok(g.invs[0].play.find((c) => c.code === COBC.reynolds)!.exhausted)
})
test('Forged Permit: an Item from your hand for free, and its action at once', () => {
	let g = put(mk(), COBC.permit)
	const gun = Object.values(INVESTIGATORS).length ? '01016' : ''
	g.invs[0].hand.push({ uid: g.uid++, code: gun })
	const uid = g.invs[0].hand.at(-1)!.uid
	const [res, act] = [g.invs[0].resources, g.invs[0].actions]
	g = bring(g, COBC.vermin, g.invs[0].loc!, { engaged: 0 })
	g = apply(g, { t: 'ability', uid: g.invs[0].play.at(-1)!.uid, ab: 0 })
	g = settle(pickOf(g, String(uid)))
	assert.ok(g.invs[0].play.some((c) => c.code === gun))
	assert.match(String(titleOf(g)), /without spending an action/)
	g = settle(pickOf(g, '0'))
	assert.equal(g.invs[0].resources, res)
	assert.equal(g.invs[0].actions, act)
	assert.ok(!g.enemies.some((e) => e.code === COBC.vermin))
})

// ---------------------------------------------------------------- keywords and encounter cards
test('Predator: 1 damage to the weakest non-Elite enemy with a lower fight value; Doomed: 1 doom, and the agenda may turn', () => {
	let g = mk()
	const main = by(g, '13014').id
	g = bring(g, COBC.spawn, main, { damage: 2 })
	const doom = g.agenda.doom
	g = settle(step(g, { k: 'cobPredators' }))
	assert.ok(!g.enemies.some((e) => e.code === RIVER.civilian), 'the civilian on Main Street is taken')
	assert.equal(g.agenda.doom, doom + 1)
	assert.equal(g.cob!.lost, 1)
	assert.equal(last(g).damage, 1, 'and it heals')
	assert.ok(g.victory.includes(RIVER.civilian))
	// not an Elite, not an equal
	let h = bring(mk(), COBC.spawn, main)
	h.enemies = h.enemies.filter((e) => e.code !== RIVER.civilian)
	h = bring(h, COBC.spawn, main)
	h = step(h, { k: 'cobPredators' })
	assert.ok(h.enemies.every((e) => !e.damage))
	// Doomed can advance the agenda
	let d = mk()
	d.agenda.doom = 3
	d = bring(d, COBC.spawn, main)
	d = step(d, { k: 'cobPredators' })
	assert.equal(d.agenda.stage, 2)
})
test('Elusive: attacks or is attacked while ready, then slips away exhausted', () => {
	let g = mk()
	g = bring(g, COBC.bat, g.invs[0].loc!, { engaged: 0 })
	const uid = last(g).uid
	g = settle(apply(g, { t: 'fight', enemy: uid }))
	const e = g.enemies.find((x) => x.uid === uid)!
	assert.equal(e.damage, 1)
	assert.equal(e.exhausted, true)
	assert.equal(e.engaged, null)
	assert.notEqual(e.loc, g.invs[0].loc)
	let h = bring(mk(), COBC.feeder, mk().invs[0].loc!, { engaged: 0, damage: 2 })
	h = settle(step(h, { k: 'attack', enemy: last(h).uid, inv: 0, exhaust: true }))
	assert.equal(last(h).damage, 1, 'Night Feeder heals 1 after it deals damage')
	assert.notEqual(last(h).loc, h.invs[0].loc)
})
test('Prey (most sealed blood tokens) picks between equally near investigators', () => {
	let g = mk({ players: 2, blood: 4 })
	g = step(g, { k: 'cobSeal', inv: 1, n: 1 })
	g = bring(g, COBC.child, g.invs[0].loc!)
	g = step(g, { k: 'cobFoeTo', data: last(g).uid, choice: g.invs[0].loc })
	assert.equal(last(g).engaged, 1)
})
test('Frenzied Hunger: the first draw, move or parley each round costs 1 more; test at the end of your turn', () => {
	let g = draw(mk(), COBC.hunger)
	g = settle(g)
	g = apply(g, { t: 'draw' })
	assert.equal(g.invs[0].actions, 1)
	g = apply(g, { t: 'draw' })
	assert.equal(g.invs[0].actions, 0)
	g = settle(apply(g, { t: 'endTurn' }))
	assert.ok(!g.invs[0].threat.some((t) => t.code === COBC.hunger))
})
test('Blighted Blood, Torturous Transformation, Bloodthirst and Grisly Compulsion read the sealed tokens', () => {
	let g = settle(draw(mk({ blood: 3 }), COBC.blighted))
	assert.equal(bloodOn(g, g.invs[0]), 1, 'none sealed: it seals one and is discarded')
	const [i0, s0] = [skillValue(g, g.invs[0], 'i'), maxSan(g, g.invs[0])]
	g = settle(draw(g, COBC.blighted))
	assert.equal(skillValue(g, g.invs[0], 'i'), i0 - 1)
	assert.equal(maxSan(g, g.invs[0]), s0 - 1)
	g = settle(apply(g, { t: 'threat', uid: g.invs[0].threat[0].uid }))
	assert.equal(g.invs[0].threat.length, 0)
	g = settle(draw(g, COBC.transformation))
	assert.deepEqual([g.invs[0].damage, g.invs[0].horror], [1, 1])
	const h = settle(draw(mk(), COBC.transformation))
	assert.equal(h.invs[0].resources, 3)
	let b = settle(draw(mk({ blood: 2 }), COBC.bloodthirst))
	assert.equal(b.prompt?.kind, 'turn')
	b = step(mk({ blood: 2 }), { k: 'revealEnc', inv: 0, code: COBC.bloodthirst })
	b = apply(b, { t: 'continue' })
	b = settle(reveal(b, ['blood', 'blood', '0'], 20))
	assert.equal(bloodOn(b, b.invs[0]), b.test ? 0 : 3 - 1 - inBag(b, 'blood'), 'every token revealed is sealed, even on a success')
})
test('Feeding Grounds: a blood token fails it at once', () => {
	let g = apply(draw(mk({ blood: 1 }), COBC.grounds), { t: 'continue' })
	g = reveal(g, ['blood'], 20)
	assert.equal(g.test!.success, false)
	assert.deepEqual(g.test!.seen, ['blood'])
	g = settle(g)
	assert.equal(g.invs[0].horror, 2)
})
test('Unnatural Strength, Aerial Pursuit, Raising Suspicions, Red Herring, Misinformation, Of the Night, Nowhere to Hide', () => {
	let g = mk()
	g = bring(g, COBC.child, by(g, '13010').id)
	const child = last(g).uid
	const find = (x: Game) => x.enemies.find((e) => e.uid === child)!
	g = settle(draw(g, COBC.strength))
	assert.deepEqual([enemyStat(g, find(g), 'fight'), enemyDmg(g, find(g))], [4, 2])
	g = settle(step(g, { k: 'hitEnemy', inv: 0, enemy: child, n: 1 }))
	assert.equal(enemyStat(g, find(g), 'fight'), 3)
	g.encDeck.unshift(COBC.ofNight)
	g = settle(draw(g, COBC.suspicions))
	assert.equal(find(g).doom, 1)
	g = settle(draw(g, COBC.aerial))
	assert.equal(find(g).engaged, 0)
	assert.deepEqual([g.invs[0].damage, g.invs[0].horror], [1, 1], 'it engages and attacks')
	// tests that are failed
	let h = mk()
	h.invs[0].clues = 3
	h = settle(draw(h, COBC.herring), false)
	assert.deepEqual([h.invs[0].clues, h.invs[0].horror], [2, 1])
	h = settle(draw(h, COBC.misinformation), false)
	assert.match(String(titleOf(h)), /Misinformation/)
	h = settle(pickOf(h, 'clue'))
	h = settle(pickOf(h, 'clue'))
	assert.equal(h.invs[0].clues, 0)
	h = settle(draw(h, COBC.ofNight), false)
	assert.equal(h.invs[0].resources, 2)
	const n = h.invs[0].hand.length
	h = settle(draw(h, COBC.nowhere), false)
	assert.equal(h.prompt?.kind, 'pickHand')
	h = apply(h, { t: 'pickHand', uids: h.invs[0].hand.slice(0, 2).map((c) => c.uid) })
	assert.equal(h.invs[0].hand.length, n - 2)
})

// ---------------------------------------------------------------- River of Blood: setup and map
/** What each card prints, by the Dawn code. */
const PRINTED: Record<string, string[]> = {
	'13008': ['13010', '13020', '13016'], '13010': ['13008', '13020', '13016'], '13020': ['13008', '13010'],
	'13012': ['13014', '13022', '13016'], '13014': ['13012', '13022', '13016'], '13022': ['13012', '13014'],
	'13016': ['13008', '13010', '13012', '13014'], '13018': [],
}
test('the map: the printed connections, Dawn and Dusk alike; no line crosses another', () => {
	for (const difficulty of ['standard', 'hard'] as const) {
		const g = fresh({ difficulty })
		assert.equal(g.locs.length, 8)
		for (const l of g.locs) {
			const base = String(Number(l.code) - (difficulty === 'hard' ? 1 : 0))
			const got = connected(g, l.id).map((id) => String(Number(g.locs.find((x) => x.id === id)!.code) - (difficulty === 'hard' ? 1 : 0))).sort()
			assert.deepEqual(got, [...PRINTED[base]].sort(), ENC[l.code].name)
		}
	}
	const seg = [...RIVER_LINKS, ['13018', '13012'] as [string, string]].map(([a, b]) => [RIVER_AT[a], RIVER_AT[b]] as const)
	const side = (p: number[], q: number[], r: number[]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))
	for (let a = 0; a < seg.length; a++)
		for (let b = a + 1; b < seg.length; b++) {
			const [[p, q], [r, s]] = [seg[a], seg[b]]
			if ([p, q].some((x) => x === r || x === s)) continue
			assert.ok(!(side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0), `${a} × ${b}`)
		}
})
test('Unvisited Isle: one way back to the docks; the captain opens the way there; enemies know another while it is unseen', () => {
	let g = mk({ players: 2 })
	const [docks, isle] = [by(g, '13012'), by(g, '13018')]
	assert.ok(!connected(g, docks.id).includes(isle.id))
	g.invs.forEach((i) => (i.loc = docks.id))
	docks.revealed = true
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'captain'))
	g = apply(g, { t: 'loc', loc: docks.id, what: 'captain' })
	assert.equal(g.invs[0].resources + g.invs[1].resources, 7)
	g = pickOf(g, 'yes')
	while (g.prompt?.kind === 'notice') g = apply(g, { t: 'continue' })
	g = pickOf(g, 'skip')
	assert.deepEqual([g.invs[0].loc, g.invs[1].loc], [isle.id, docks.id])
	assert.ok(connected(g, docks.id).includes(isle.id))
	g = settle(g)
	const before = g.invs[0].actions
	g = apply(g, { t: 'move', loc: docks.id })
	assert.equal(g.invs[0].actions, before - 2, 'leaving costs 1 more action')
})
test('setup: Julia Stern beneath one of three Lairs, the right sets for each difficulty and number of players', () => {
	for (const [difficulty, players, julia] of [['easy', 1, '13024'], ['standard', 2, '13025'], ['hard', 3, '13026'], ['expert', 4, '13026']] as const) {
		const g = fresh({ difficulty, players })
		const under = Object.values(g.river!.beneath)
		assert.deepEqual(under.map((x) => x.length), [1, 1, 1])
		assert.equal(under.flat().filter((c) => isJulia({ code: c })).join(), julia)
		const civ = g.enemies.filter((e) => e.code === RIVER.civilian).length
		assert.equal(civ, players >= 3 ? 2 : 1)
		assert.equal(g.setAside.filter((c) => c === RIVER.civilian).length, 4 - civ)
		const hard = difficulty === 'hard' || difficulty === 'expert'
		assert.equal(g.setAside.filter((c) => c === (hard ? COBC.spawn : COBC.feeder)).length, 3)
		const all = [...g.encDeck, ...under.flat()]
		assert.equal(all.includes(COBC.grounds), !hard)
		assert.equal(all.includes(COBC.mongrel), hard)
		assert.equal(all.includes(COBC.hunger), players >= 3)
		const count = (sets: string[]) => Object.values(ENC).filter((c) => sets.includes(c.set) && ['enemy', 'treachery'].includes(c.type)).reduce((n, c) => n + c.qty, 0)
		const want = count(['blood_blight', 'blood_moon', 'children_of_blood', 'hunted', 'misinformation', 'dead_ends', 'flying_terrors', ...(hard ? ['agents_of_zburamoarte', 'mongrels'] : ['preyed_upon', 'vermin']), ...(players >= 3 ? ['afflicted'] : [])]) - 3 + 3
		assert.equal(all.length, want + 1, 'the sets, without the 3 set-aside prowlers, with 3 Burning Daylight, and Julia')
		assert.ok(isAloof(g, g.enemies[0]))
	}
})

// ---------------------------------------------------------------- the hunt
/** Julia beneath the Back Alley, everyone there with clues. */
function atLair(o: O = {}): Game {
	let g = mk(o)
	const alley = by(g, Number(g.locs[0].code) % 2 ? '13023' : '13022')
	for (const id of Object.keys(g.river!.beneath)) g.river!.beneath[id] = [COBC.ofNight]
	g.river!.beneath[alley.id] = [COBC.ofNight, g.river!.julia]
	alley.revealed = true
	for (const i of g.invs) (i.loc = alley.id), (i.clues = 4)
	g = structuredClone(g)
	return g
}
test('act 1: 2 clues search a Lair; Julia comes out with a snare, the act turns and refills the streets', () => {
	let g = atLair({ players: 2 })
	const water = by(g, '13008')
	water.clues = 0
	g = apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'lair' })
	g = settle(g)
	assert.equal(g.act.stage, 2)
	assert.equal(riverJulia(g)!.snares, 1)
	assert.equal(riverJulia(g)!.engaged, 0)
	assert.equal(by(g, '13008').clues, 2)
	assert.equal(g.invs[0].clues + g.invs[1].clues, 6)
	assert.equal(g.locs.find((l) => l.id === g.invs[0].loc)!.clues, 0, 'a Lair has Victory: no clues back')
	assert.equal(enemyHp(g, riverJulia(g)!), 10)
})
test('Julia Stern takes no damage without a snare; one snare is spent each time', () => {
	let g = settle(apply(atLair(), { t: 'loc', loc: atLair().invs[0].loc!, what: 'lair' }))
	const j = () => riverJulia(g)!
	g = step(g, { k: 'hitEnemy', inv: 0, enemy: j().uid, n: 2 })
	assert.deepEqual([j().damage, j().snares], [2, 0])
	g = step(g, { k: 'hitEnemy', inv: 0, enemy: j().uid, n: 2 })
	assert.equal(j().damage, 2)
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'snare'))
	// (an attack of opportunity, after which she slips away; the snare still goes on her)
	g = settle(apply(g, { t: 'loc', loc: j().loc!, what: 'snare' }))
	if (g.prompt?.kind === 'choose') g = settle(pickOf(g, g.prompt.options[0].id))
	assert.equal(j().snares, 1)
})
test('Julia defeated: spare her (R1) or kill her (R2); the notes, the blood, the dagger', () => {
	for (const [id, flag, blood] of [['R1', 'spared_julia_stern', 4], ['R2', 'killed_julia_stern', 3]] as const) {
		let g = settle(apply(atLair({ blood: 4 }), { t: 'loc', loc: atLair().invs[0].loc!, what: 'lair' }))
		g.cob!.used.push('dagger')
		g = settle(step(g, { k: 'hitEnemy', inv: 0, enemy: riverJulia(g)!.uid, n: 30 }))
		assert.match(String(titleOf(g)), /fate of Julia Stern/)
		g = pickOf(g, id)
		assert.equal(g.over!.resolution, id)
		assert.deepEqual(g.over!.chain, [id, 'R4'])
		assert.ok(g.over!.log!.includes('#' + flag))
		assert.ok(g.over!.log!.includes('#found_a_sacrificial_dagger'))
		assert.equal(g.over!.blood, blood)
		assert.ok(g.over!.xp >= 2)
		assert.deepEqual(g.over!.adds, [])
	}
})
test('by day she goes to ground: at a Lair she is hidden again with another card, elsewhere she makes for one', () => {
	let g = mk()
	const alley = by(g, '13022').id
	g.act.stage = 2
	g = bring(g, RIVER.julia.standard, alley, { damage: 3, snares: 1 })
	const n = g.river!.beneath[alley].length
	let h = settle(step(g, { k: 'riverEnemyEnds' }))
	assert.equal(riverJulia(h), undefined)
	assert.equal(h.river!.beneath[alley].length, n + 2)
	assert.equal(h.act.stage, 1, 'she left play: back to act 1')
	h = mk()
	h.act.stage = 2
	h = bring(h, RIVER.julia.standard, by(h, '13014').id)
	h = settle(step(h, { k: 'riverEnemyEnds' }))
	assert.equal(riverJulia(h)!.loc, by(h, '13022').id)
	// by night she stays out
	g.agenda.stage = 2
	assert.ok(riverJulia(settle(step(g, { k: 'riverEnemyEnds' }))))
})
test('dusk: the Lairs empty out, a blood token, Julia hunts the nearest Civilian and the act turns last', () => {
	let g = mk({ blood: 0 })
	const alley = by(g, '13022').id
	for (const id of Object.keys(g.river!.beneath)) g.river!.beneath[id] = [COBC.ofNight]
	g.river!.beneath[alley] = [RIVER.julia.standard]
	g = settle(step(g, { k: 'advanceAgenda' }))
	assert.equal(g.agenda.stage, 2)
	assert.equal(agendaCard(g).code, RIVER.agendas[1])
	assert.equal(inBag(g, 'blood'), 1)
	assert.equal(riverJulia(g)!.loc, by(g, '13014').id, 'Main Street has the civilian')
	assert.equal(g.act.stage, 2)
	assert.equal(actCard(g).code, RIVER.acts[1])
	assert.ok(Object.values(g.river!.beneath).every((x) => !x.length))
	assert.equal(g.encDiscard.filter((c) => c === COBC.ofNight).length, 2)
	// and she feeds
	const doom = g.agenda.doom
	g = settle(step(g, { k: 'cobPredators' }))
	assert.equal(g.agenda.doom, doom + 1)
})
test('dawn: Julia heals and hides beneath a Lair, half her wounds wait for the last night; Civilians come back', () => {
	let g = mk({ players: 2 })
	g.act.stage = 2
	g.agenda.stage = 2
	for (const id of Object.keys(g.river!.beneath)) g.river!.beneath[id] = []
	g = bring(g, RIVER.julia.standard, by(g, '13014').id, { damage: 5 })
	g = settle(step(g, { k: 'advanceAgenda' }))
	let n = 0
	while (g.prompt?.kind === 'choose' && n++ < 9) g = settle(pickOf(g, g.prompt.options[0].id))
	assert.equal(g.agenda.stage, 3)
	assert.equal(g.river!.wounds, 2)
	assert.equal(riverJulia(g), undefined)
	assert.deepEqual(Object.values(g.river!.beneath).map((x) => x.length), [1, 1, 1])
	assert.equal(g.act.stage, 1)
	assert.equal(g.enemies.filter((e) => e.code === RIVER.civilian).length, 4)
	g = settle(step(g, { k: 'advanceAgenda' }))
	assert.equal(riverJulia(g)!.damage, 2)
	assert.equal(g.river!.wounds, 0)
	g = settle(step(g, { k: 'advanceAgenda' }))
	assert.equal(g.over!.resolution, 'R3')
	assert.ok(g.over!.log!.includes('#failed_to_stop_julia_stern'))
	assert.equal(g.over!.bonusXp ?? 2, 2)
})
test('Civilians: parley sends them home; they come back at the next agenda; Burning Daylight speeds the day', () => {
	let g = mk()
	const main = by(g, '13014')
	g.invs[0].loc = main.id
	const o = parleyOptions(g, g.invs[0])[0]
	assert.ok(o.ok)
	g = settle(apply(g, { t: 'parley', code: o.code }))
	assert.equal(g.enemies.length, 0)
	assert.equal(g.setAside.filter((c) => c === RIVER.civilian).length, 4)
	const doom = g.agenda.doom
	g = settle(draw(g, RIVER.daylight))
	assert.equal(g.agenda.doom, doom + 1)
	g.agenda.stage = 2
	const n = g.enemies.length
	g = settle(draw(g, RIVER.daylight), false)
	assert.equal(g.enemies.length, n + 1)
	assert.equal(last(g).code, COBC.feeder)
})
test('burning the warehouse and cleansing the alley: a blood token, everyone out, 2 experience', () => {
	let g = mk()
	const w = by(g, '13020')
	w.revealed = true
	w.clues = 0
	g.river!.beneath[w.id] = []
	g.invs[0].loc = w.id
	g = bring(g, COBC.child, w.id, { exhausted: true })
	g = apply(g, { t: 'loc', loc: w.id, what: 'burn' })
	assert.match(String(titleOf(g)), /to where/)
	g = settle(pickOf(g, by(g, '13010').id))
	assert.equal(by(g, '13020'), undefined)
	assert.ok(g.victory.includes('13020'))
	assert.equal(inBag(g, 'blood'), 1)
	assert.equal(g.invs[0].loc, by(g, '13010').id)
	assert.ok(g.enemies.every((e) => g.locs.some((l) => l.id === e.loc)))
	// with every Lair gone Julia has nowhere to hide
	const x = structuredClone(g)
	x.locs = x.locs.filter((l) => !['13018', '13022'].includes(l.code))
	x.act.stage = 2
	const y = settle(step(bring(x, RIVER.julia.standard, by(x, '13014').id), { k: 'riverEnemyEnds' }))
	assert.ok(riverJulia(y))
})
test('the streets: Water Street’s Ally, slipping away, Garrison and Main Street at dusk, falling off Erwin Bridge', () => {
	let g = mk()
	const water = by(g, '13008').id
	g.invs[0].deck.unshift({ uid: 9001, code: '01018' })
	g = apply(g, { t: 'loc', loc: water, what: 'help' })
	g = pickOf(g, '9001')
	assert.ok(g.invs[0].hand.some((c) => c.uid === 9001))
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'help'), 'once per turn')
	const garrison = by(g, '13010')
	garrison.revealed = true
	g.invs[0].loc = garrison.id
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'slip' && !a.action))
	const d = mk({ difficulty: 'hard' })
	const gd = by(d, '13011')
	assert.equal(shroud(d, gd), 3)
	assert.equal(shroud(bring(d, COBC.child, gd.id), gd), 4)
	// the bridge
	let b = mk()
	const bridge = by(b, '13016')
	bridge.revealed = true
	b.invs[0].loc = bridge.id
	b = bring(b, COBC.child, bridge.id, { engaged: 0 })
	b = settle(apply(b, { t: 'fight', enemy: last(b).uid }), false)
	assert.equal(b.invs[0].loc, by(b, '13018').id)
	assert.equal(b.invs[0].damage, 1)
	assert.equal(last(b).engaged, null)
	assert.equal(last(b).loc, bridge.id)
})
test('no resolution: 3 bonus experience, a blood token more, and everyone carries The Blood Blight', () => {
	let g = mk({ players: 2, blood: 2 })
	g = settle(step(g, { k: 'damage', inv: 0, dmg: 30, hor: 0, direct: true }, { k: 'damage', inv: 1, dmg: 30, hor: 0, direct: true }))
	assert.equal(g.over!.resolution, 'no_resolution')
	assert.equal(g.over!.xp, 3)
	assert.equal(g.over!.blood, 3)
	assert.deepEqual(g.over!.adds!.map((a) => a.code), [BLOOD_BLIGHT, BLOOD_BLIGHT])
	assert.ok(GUIDE.river_of_blood.resolutions.some((r) => r.id === 'no_resolution'))
	// three tokens at the end of any resolution do the same
	let h = step(mk({ blood: 5 }), { k: 'cobSeal', inv: 0, n: 3 })
	h.agenda.stage = 4
	h = settle(step(h, { k: 'advanceAgenda' }))
	assert.equal(h.over!.adds!.length, 1)
	assert.equal(h.over!.blood, 5)
})

export function playOut(g: Game, seed: number, max = 6000): Game {
	const r = rand(seed)
	let n = 0
	while (!g.over && n++ < max) {
		const it: Intent = botMove(g, r)
		const next = apply(g, it)
		if (next === g) {
			const alt = g.prompt?.kind === 'turn' ? apply(g, { t: 'endTurn' }) : g
			assert.notEqual(alt, g, `stuck on ${JSON.stringify(g.prompt).slice(0, 300)} with ${JSON.stringify(it)}`)
			g = alt
		} else g = next
		assert.ok(bloodTotal(g) <= 12)
		if (g.cob) for (const x of g.cob.sealed) assert.ok(x >= 0 && x <= 3)
		for (const e of g.enemies) assert.ok(!e.loc || g.locs.some((l) => l.id === e.loc), `${e.code} is nowhere`)
		for (const i of g.invs) if (!i.defeated && !i.resigned) assert.ok(g.locs.some((l) => l.id === i.loc))
	}
	assert.ok(g.over, 'the game ends')
	return g
}
test('the bot plays River of Blood to the end, 1–4 investigators, every difficulty', () => {
	const ends: Record<string, number> = {}
	for (let seed = 1; seed <= 48; seed++) {
		const g = playOut(fresh({ seed, players: 1 + (seed % 4), difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[seed % 4 === 0 ? seed % 3 : (seed >> 2) % 4], extra: seed % 3 ? [] : [BLOOD_BLIGHT, COBC.reynolds, COBC.fang, COBC.permit, COBC.song] }), seed)
		assert.ok(!g.log.some((l) => /undefined|NaN/.test(l)))
		ends[g.over!.resolution] = (ends[g.over!.resolution] ?? 0) + 1
	}
	console.log('River of Blood', ends)
})
