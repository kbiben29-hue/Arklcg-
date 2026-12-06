// The Silent Heath (The Feast of Hemlock Vale, the Day 3 survey): Pearl Ridge's starting locations and their
// connections, the carry-over from Dawn of the Final Day, A Lost Legacy and the Warrens (cards beneath locations, the
// Lairs and their codex), the Crystal Remains, aloof Insects, the Brood Queen (codex Σ), the encounter cards, the
// chaos tokens, and the resolutions with the campaign log.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import {
	actCard,
	agendaCard,
	apply,
	beneathCount,
	connected,
	enemyHp,
	enemyStat,
	engagedWith,
	fightTargets,
	HEATH,
	isAloof,
	locAbilities,
	locAt,
	newGame,
	parleyOptions,
	remainsInVictory,
	ROCK,
	shroud,
	soakers,
	tokenValue,
	totalDoom,
	VALE,
	weaknessPool,
	type Enemy,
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
	seed?: number
	carry?: { hand: string[]; asset?: string; resources: number; clues: number }[]
	trauma?: { physical: number; mental: number }[]
	decks?: string[][]
	difficulty?: 'easy' | 'standard' | 'hard' | 'expert'
}
const deckOf = (k: number) => starterDeck(INVESTIGATORS.find((c) => c.name === NAMES[k])!, weaknessPool()[0], 1)
function fresh(o: Opts = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c, k) => ({ code: c.code, deck: o.decks?.[k] ?? deckOf(k) })),
		difficulty: o.difficulty ?? 'standard',
		seed: o.seed ?? 3,
		scenario: 'the_silent_heath',
		carry: o.carry,
		trauma: o.trauma,
		vale: { rel: { rachel: 1 }, added: ['tablet'], why: 'work', day: 3, flags: o.flags ?? [] },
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
const mk = (o: Opts = {}) => toTurn(fresh(o))
function runSteps(g: Game, ...steps: Step[]): Game {
	const x = structuredClone(g)
	x.steps.unshift(...steps)
	x.prompt = { kind: 'notice', title: 'test', style: 'phase' }
	return apply(x, { t: 'continue' })
}
function read(g: Game): Game {
	let n = 0
	while ((g.prompt?.kind === 'notice' || g.prompt?.kind === 'result' || g.prompt?.kind === 'manual') && n++ < 60) g = apply(g, { t: 'continue' })
	return g
}
function testWith(g: Game, tok: string): Game {
	const x = structuredClone(g)
	x.bag = [tok]
	return read(apply(x, { t: 'reveal' }))
}
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code)!
const put = (g: Game, k: number, l: Location) => {
	g.invs[k].loc = l.id
	l.revealed = true
}
/** Act 2 with the caves out (and a known card beneath the Ruins). */
function act2(o: Opts = {}): Game {
	let g = mk(o)
	g = runSteps(g, { k: 'advanceAct' })
	return toTurn(g)
}
function spawn(g: Game, code: string, loc: string, extra: Partial<Enemy> = {}): Enemy {
	const e: Enemy = { uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc, keys: [], ...extra }
	g.enemies.push(e)
	return e
}
const remainsCard = (g: Game, k: number, code: string) => {
	g.invs[k].play.push({ uid: g.uid++, code, owner: k, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0 })
	return g.invs[k].play[g.invs[k].play.length - 1]
}

test('Silent Heath: setup — Ruins, Grove and Slope, everyone at the revealed Ruins, Mother Rachel on the Ashen Slope', () => {
	const g = mk({ players: 2 })
	assert.equal(g.campaign, 'fhv')
	assert.equal(g.vale!.day, 3)
	assert.equal(g.locs.length, 3)
	assert.equal(locAt(g, 2, 0)!.code, HEATH.ruins)
	assert.equal(locAt(g, 3, 1)!.code, HEATH.grove)
	assert.equal(locAt(g, 4, 0)!.code, HEATH.slope)
	assert.ok(at(g, HEATH.ruins).revealed && !at(g, HEATH.grove).revealed && !at(g, HEATH.slope).revealed)
	assert.equal(at(g, HEATH.ruins).clues, 1, 'the Ruins have 1 clue, not per investigator')
	assert.ok(g.invs.every((i) => i.loc === at(g, HEATH.ruins).id))
	assert.deepEqual(g.vale!.residents, [{ code: VALE.rachel, loc: at(g, HEATH.slope).id }])
	assert.equal(agendaCard(g).code, HEATH.agendas[0])
	assert.equal(actCard(g).code, HEATH.acts[0])
	assert.equal(HEATH.agendas[1], '10551', 'Desolation (v.I): v.II is removed on Day 3')
	assert.ok(g.setAside.includes(HEATH.queen) && g.setAside.filter((c) => c === HEATH.parasite).length === 2)
	for (const c of [HEATH.salt, HEATH.larval, HEATH.nursery]) assert.ok(g.setAside.includes(c))
	assert.deepEqual([...g.heath!.remainsAside].sort(), [...HEATH.remains].sort())
	assert.equal(g.heath!.horrors.length, 3)
	assert.ok(g.heath!.horrors.every((c) => ENC_CAVES.includes(c)))
	// the encounter deck: no Queen, Parasites, locations or remains; the Day Three Otherworldly Visions are in
	assert.ok(!g.encDeck.some((c) => c === HEATH.queen || c === HEATH.parasite || HEATH.remains.includes(c)))
	assert.equal(g.encDeck.filter((c) => c === HEATH.larva).length, 3)
	assert.equal(g.encDeck.filter((c) => c === HEATH.soldier).length, 3)
	assert.equal(g.encDeck.filter((c) => c === HEATH.visions).length, 3)
	assert.ok(g.encDeck.includes(HEATH.resonance) && g.encDeck.includes(HEATH.defend) && g.encDeck.includes(ROCK.chroma) && g.encDeck.includes(HEATH.frozen))
	// codex 2 (Leah) is closed; codex Θ too without Dr. Marquez
	assert.ok(g.heath!.codex.includes('c2') && g.heath!.codex.includes('theta1') && g.heath!.codex.includes('theta2'))
})
const ENC_CAVES = [ROCK.dryBurrow, ROCK.alkalineForest, ROCK.iridescent, ROCK.overgrown, ROCK.mineral]

test('Silent Heath: the three starting locations connect by their icons; others by grid adjacency', () => {
	const g = mk()
	const [r, gr, s] = [at(g, HEATH.ruins), at(g, HEATH.grove), at(g, HEATH.slope)]
	assert.deepEqual(connected(g, r.id).sort(), [gr.id, s.id].sort())
	assert.deepEqual(connected(g, gr.id).sort(), [r.id, s.id].sort())
	const x = act2()
	const cave = locAt(x, 3, 2)!
	assert.deepEqual(connected(x, cave.id), [at(x, HEATH.grove).id], 'the cave below the Grove connects to it')
	assert.ok(connected(x, at(x, HEATH.grove).id).includes(cave.id))
})

test('Silent Heath: carry-over — kept hand, asset, resources, clues; trauma; 1 doom on the lead investigator', () => {
	const deck = deckOf(0)
	const assets = deck.filter((c, k) => deck.indexOf(c) === k).slice(0, 4)
	const g = mk({ carry: [{ hand: assets.slice(0, 2), asset: assets[3], resources: 7, clues: 2 }], trauma: [{ physical: 1, mental: 2 }], flags: ['doom_on_lead'] })
	const i = g.invs[0]
	assert.equal(i.hand.length, 2)
	assert.ok(i.play.some((c) => c.code === assets[3]))
	assert.equal(i.resources, 5, 'at most 5 resources')
	assert.equal(i.clues, 2)
	assert.equal(i.damage, 1)
	assert.equal(i.horror, 2)
	assert.equal(i.doom, 1)
	assert.equal(totalDoom(g), 1, 'doom on the investigator counts toward the agenda')
	const n = mk()
	assert.equal(n.invs[0].doom ?? 0, 0)
})

test('Silent Heath: A Lost Legacy — at the end of the round the investigators at the Ruins may spend 2 per investigator clues', () => {
	let g = mk({ players: 2 })
	const x = structuredClone(g)
	x.invs[0].clues = 3
	x.invs[1].clues = 1
	g = runSteps(x, { k: 'heathRoundEnds' })
	assert.equal(g.prompt?.kind, 'choose')
	assert.equal((g.prompt as { then: string }).then, 'heathActAnswer')
	g = read(apply(g, { t: 'choose', id: 'yes' }))
	assert.equal(g.act.stage, 2)
	assert.equal(g.invs[0].clues + g.invs[1].clues, 0, '4 clues spent')
	// the Warrens: a cave next to each starting location, unrevealed; a card beneath each of the six locations
	assert.equal(g.locs.length, 6)
	for (const [x0, y0] of [[1, 0], [3, 2], [5, 0]]) assert.ok(locAt(g, x0, y0) && !locAt(g, x0, y0)!.revealed)
	assert.ok(g.locs.every((l) => beneathCount(g, l.id) === 1))
	const under = g.locs.map((l) => g.heath!.beneath[l.id][0])
	for (const c of [HEATH.salt, HEATH.larval, HEATH.nursery]) assert.ok(under.includes(c), `${c} is beneath a location`)
	assert.ok(!g.setAside.includes(HEATH.salt))
	// not enough clues: no question
	const y = structuredClone(mk({ players: 2 }))
	y.invs[0].clues = 3
	const z = runSteps(y, { k: 'heathRoundEnds' })
	assert.notEqual((z.prompt as { then?: string } | null)?.then, 'heathActAnswer')
})

test('Silent Heath: Searching the Heath — draw the top card beneath your location only when it has no clues', () => {
	let g = act2()
	const r = at(g, HEATH.ruins)
	const x = structuredClone(g)
	at(x, HEATH.ruins).clues = 1
	x.heath!.beneath[r.id] = [HEATH.salt]
	assert.ok(!locAbilities(x, x.invs[0]).some((a) => a.what === 'search'))
	at(x, HEATH.ruins).clues = 0
	assert.ok(locAbilities(x, x.invs[0]).some((a) => a.what === 'search'))
	// a Lair comes out next to the location it was drawn from; its codex puts a stack of 3 beneath it, 1 Crystal Remains
	g = read(apply(x, { t: 'loc', loc: r.id, what: 'search' }))
	const salt = at(g, HEATH.salt)
	assert.ok(salt && salt.revealed)
	assert.equal(Math.abs(salt.x - r.x) + Math.abs(salt.y - r.y), 1)
	assert.equal(salt.clues, 3)
	assert.equal(beneathCount(g, salt.id), 3)
	assert.equal(g.heath!.beneath[salt.id].filter((c) => HEATH.remains.includes(c)).length, 1)
	assert.equal(g.heath!.remainsAside.length, 2)
	assert.ok(g.heath!.codex.includes('omega'))
	assert.equal(beneathCount(g, r.id), 0)
	assert.equal(g.invs[0].actions, 2)
})

test('Silent Heath: Larval Tunnel brings a Colorless Larva out with it (aloof: it does not engage)', () => {
	const g0 = act2()
	const x = structuredClone(g0)
	const r = at(x, HEATH.ruins)
	r.clues = 0
	x.heath!.beneath[r.id] = [HEATH.larval]
	const g = read(apply(x, { t: 'loc', loc: r.id, what: 'search' }))
	const tunnel = at(g, HEATH.larval)
	const larva = g.enemies.find((e) => e.code === HEATH.larva)!
	assert.equal(larva.loc, tunnel.id)
	assert.equal(larva.engaged, null)
	assert.ok(isAloof(g, larva))
	assert.equal([...g.encDeck, ...g.encDiscard, ...Object.values(g.heath!.beneath).flat()].filter((c) => c === HEATH.larva).length, 2, 'one Larva left the deck')
	assert.ok(g.heath!.codex.includes('psi'))
})

test('Silent Heath: drawing a Crystal Remains puts it in your play area; its Forced effect at the start of your turn', () => {
	const x = structuredClone(act2())
	const r = at(x, HEATH.ruins)
	r.clues = 0
	x.heath!.beneath[r.id] = [HEATH.remains[2]]
	let g = read(apply(x, { t: 'loc', loc: r.id, what: 'search' }))
	assert.ok(g.invs[0].play.some((c) => c.code === HEATH.remains[2]))
	assert.ok(soakers(g.invs[0]).some((c) => c.code === HEATH.remains[2]), 'it can soak damage (1 health)')
	// the Mother: 1 damage when your turn begins; the Father: 1 horror
	remainsCard(g, 0, HEATH.remains[1])
	g.invs[0].play = g.invs[0].play.filter((c) => !c.code.startsWith('0') || true)
	const before = { d: g.invs[0].damage, h: g.invs[0].horror }
	const y = structuredClone(g)
	y.invs[0].play = y.invs[0].play.filter((c) => HEATH.remains.includes(c.code))
	g = runSteps(y, { k: 'turnStart', inv: 0 })
	// with the remains to soak onto, the assignment asks
	let n = 0
	while (g.prompt?.kind === 'assign' && n++ < 5) g = apply(g, { t: 'assign', target: 'inv', kind: g.prompt.damage > 0 ? 'damage' : 'horror' })
	assert.equal(g.invs[0].damage, before.d + 1)
	assert.equal(g.invs[0].horror, before.h + 1)
})

test('Silent Heath: the Child — take 1 damage or 1 horror (your choice)', () => {
	const x = structuredClone(act2())
	x.invs[0].play = []
	remainsCard(x, 0, HEATH.remains[0])
	let g = runSteps(x, { k: 'turnStart', inv: 0 })
	assert.equal((g.prompt as { then?: string }).then, 'heathChild')
	g = apply(g, { t: 'choose', id: 'hor' })
	while (g.prompt?.kind === 'assign') g = apply(g, { t: 'assign', target: 'inv', kind: 'horror' })
	assert.equal(g.invs[0].horror, 1)
	assert.equal(g.invs[0].damage, 0)
})

test('Silent Heath: a defeated Crystal Remains goes beneath the nearest Lair with the top 2 encounter cards', () => {
	const x = structuredClone(act2())
	x.invs[0].play = []
	const r = at(x, HEATH.ruins)
	r.clues = 0
	x.heath!.beneath[r.id] = [HEATH.nursery]
	let g = read(apply(x, { t: 'loc', loc: r.id, what: 'search' }))
	const nursery = at(g, HEATH.nursery)
	const had = beneathCount(g, nursery.id)
	remainsCard(g, 0, HEATH.remains[2])
	g = runSteps(g, { k: 'damage', inv: 0, dmg: 1, hor: 0, direct: false, src: 'test' })
	assert.equal(g.prompt?.kind, 'assign')
	const rem = g.invs[0].play.find((c) => c.code === HEATH.remains[2])!
	g = read(apply(g, { t: 'assign', target: rem.uid, kind: 'damage' }))
	assert.ok(!g.invs[0].play.some((c) => c.code === HEATH.remains[2]))
	assert.equal(beneathCount(g, nursery.id), had + 3)
	assert.ok(g.heath!.beneath[nursery.id].includes(HEATH.remains[2]))
	assert.equal(g.invs[0].damage, 0)
})

test('Silent Heath: Crystal Grove adds a Crystal Remains you control to the victory display (1 clue per investigator)', () => {
	const x = structuredClone(act2())
	const grove = at(x, HEATH.grove)
	put(x, 0, grove)
	remainsCard(x, 0, HEATH.remains[1])
	x.invs[0].clues = 0
	assert.ok(!locAbilities(x, x.invs[0]).some((a) => a.what === 'grove'))
	x.invs[0].clues = 1
	const g = read(apply(x, { t: 'loc', loc: grove.id, what: 'grove' }))
	assert.equal(remainsInVictory(g), 1)
	assert.equal(g.invs[0].clues, 0)
	assert.ok(!g.invs[0].play.some((c) => HEATH.remains.includes(c.code)))
})

test('Silent Heath: resigning at the Ruins adds your Crystal Remains to the victory display; all three → R1 → R3 → R4', () => {
	const x = structuredClone(act2())
	remainsCard(x, 0, HEATH.remains[0])
	remainsCard(x, 0, HEATH.remains[1])
	x.victory.push(HEATH.remains[2])
	const g = read(apply(x, { t: 'loc', loc: at(x, HEATH.ruins).id, what: 'resign' }))
	assert.ok(g.over)
	assert.equal(g.over!.resolution, 'R1')
	assert.deepEqual(g.over!.chain, ['R1', 'R3', 'R4'])
	assert.ok(g.over!.log!.includes('#laid_the_pearl_family_to_rest'))
	assert.ok(g.over!.log!.includes('#madame_pearls_diary_was_recovered'))
	assert.ok(g.over!.log!.includes('Areas surveyed: Pearl Ridge.'))
	assert.equal(g.over!.xp, 3, 'Victory 1 on each Crystal Remains')
})

test('Silent Heath: one or two Crystal Remains → R2 → R3 → R4; none → no resolution → R4', () => {
	const x = structuredClone(act2())
	remainsCard(x, 0, HEATH.remains[0])
	const g = read(apply(x, { t: 'loc', loc: at(x, HEATH.ruins).id, what: 'resign' }))
	assert.equal(g.over!.resolution, 'R2')
	assert.deepEqual(g.over!.chain, ['R2', 'R3', 'R4'])
	assert.ok(g.over!.log!.includes('#remains_were_partially_recovered'))
	const y = structuredClone(mk())
	const h = read(apply(y, { t: 'loc', loc: at(y, HEATH.ruins).id, what: 'resign' }))
	assert.equal(h.over!.resolution, 'R4')
	assert.deepEqual(h.over!.chain, ['no_resolution', 'R4'])
	assert.ok(!h.over!.log!.some((l) => l.includes('diary')))
	// the remains of a defeated investigator still count if someone laid them in the victory display
	const z = structuredClone(act2({ players: 2 }))
	z.victory.push(HEATH.remains[0], HEATH.remains[1])
	z.invs[1].defeated = true
	const w = read(apply(z, { t: 'loc', loc: at(z, HEATH.ruins).id, what: 'resign' }))
	assert.equal(w.over!.resolution, 'R2')
})

test('Silent Heath: Insects are aloof until Desolation, or while the Brood Queen is at their location', () => {
	const g = structuredClone(mk())
	const r = at(g, HEATH.ruins)
	const larva = spawn(g, HEATH.larva, r.id)
	const soldier = spawn(g, HEATH.soldier, r.id)
	assert.ok(isAloof(g, larva) && isAloof(g, soldier))
	assert.ok(!fightTargets(g, g.invs[0]).includes(larva))
	const q = structuredClone(g)
	spawn(q, HEATH.queen, r.id)
	assert.ok(!isAloof(q, q.enemies[0]), 'the Brood Queen is here: they lose aloof')
	const d = structuredClone(g)
	d.agenda.stage = 2
	assert.ok(!isAloof(d, d.enemies[0]))
	// drawn from the encounter deck: an aloof Insect spawns unengaged at your location
	let e = runSteps(mk(), { k: 'revealEnc', inv: 0, code: HEATH.soldier })
	e = read(e)
	const s = e.enemies.find((x) => x.code === HEATH.soldier)!
	assert.equal(s.engaged, null)
	assert.equal(s.loc, e.invs[0].loc)
	const f = structuredClone(mk())
	f.agenda.stage = 2
	const f2 = read(runSteps(f, { k: 'revealEnc', inv: 0, code: HEATH.soldier }))
	assert.equal(f2.enemies.find((x) => x.code === HEATH.soldier)!.engaged, 0, 'Desolation: it engages you')
})

test('Silent Heath: Brood Soldier — +2 shroud while ready; patrols toward the nearest Cave with clues', () => {
	const g = structuredClone(act2())
	const r = at(g, HEATH.ruins)
	const base = shroud(g, r)
	const s = spawn(g, HEATH.soldier, r.id)
	assert.equal(shroud(g, r), base + 2)
	s.exhausted = true
	assert.equal(shroud(g, r), base)
	s.exhausted = false
	const cave = locAt(g, 1, 0)!
	cave.revealed = true
	cave.clues = 1
	g.invs[0].loc = at(g, HEATH.slope).id
	const m = runSteps(g, { k: 'enemyMoves' })
	assert.equal(m.enemies.find((e) => e.uid === s.uid)!.loc, cave.id)
})

test('Silent Heath: Colorless Larva is defeated after it attacks (to the victory display: Victory 0)', () => {
	const g = structuredClone(mk())
	const l = spawn(g, HEATH.larva, g.invs[0].loc!, { engaged: 0 })
	const x = read(runSteps(g, { k: 'attack', enemy: l.uid, inv: 0, exhaust: true }))
	let y = x
	while (y.prompt?.kind === 'assign') y = read(apply(y, { t: 'assign', target: 'inv', kind: 'horror' }))
	assert.ok(!y.enemies.some((e) => e.uid === l.uid))
	assert.ok(y.victory.includes(HEATH.larva))
	assert.equal(y.invs[0].horror, 1)
})

test('Silent Heath: chaos tokens — skull counts Insects in play and in the victory display', () => {
	const g = structuredClone(mk())
	const i = g.invs[0]
	spawn(g, HEATH.larva, i.loc!)
	spawn(g, HEATH.soldier, i.loc!)
	g.victory.push(HEATH.larva)
	assert.equal(tokenValue(g, 'skull', i).v, -2, 'half of 3, rounded up')
	g.difficulty = 'hard'
	assert.equal(tokenValue(g, 'skull', i).v, -3)
	g.difficulty = 'standard'
	assert.equal(tokenValue(g, 'cultist', i).v, -1)
	assert.equal(tokenValue(g, 'tablet', i).v, -3)
	assert.equal(tokenValue(g, 'elder_thing', i).v, -2)
	assert.ok(!tokenValue(g, 'elder_thing', i).again)
	// at a Lair: reveal another token (Hard: automatic failure)
	const lair = { id: 'LX', code: HEATH.salt, revealed: true, clues: 0, doom: 0, flood: 0 as const, keys: [], hiddenKeys: [], x: 9, y: 9 }
	g.locs.push(lair)
	i.loc = lair.id
	assert.ok(tokenValue(g, 'elder_thing', i).again)
	g.difficulty = 'hard'
	assert.ok(tokenValue(g, 'elder_thing', i).auto)
})

test('Silent Heath: the tablet token — if you fail, an Insect at your location engages you and attacks', () => {
	let g = mk()
	const x = structuredClone(g)
	const s = spawn(x, HEATH.soldier, x.invs[0].loc!)
	g = apply(x, { t: 'investigate' })
	g = testWith(g, 'tablet')
	assert.equal(g.enemies.find((e) => e.uid === s.uid)!.engaged, 0)
	assert.ok(g.log.some((l) => l.includes('Brood Soldier attacks')))
})

test('Silent Heath: the cultist token — you may shuffle a non-Elite enemy in the victory display into the encounter deck', () => {
	let g = mk()
	const x = structuredClone(g)
	x.victory.push(HEATH.soldier)
	x.invs[0].skills.i = 9
	g = apply(x, { t: 'investigate' })
	g = testWith(g, 'cultist')
	assert.equal((g.prompt as { then?: string }).then, 'heathCultistPick')
	g = read(apply(g, { t: 'choose', id: HEATH.soldier }))
	assert.ok(!g.victory.includes(HEATH.soldier))
	assert.ok(g.encDeck.includes(HEATH.soldier))
})

test('Silent Heath: Unsettling Silence — a skull among the tokens for the Insects in the victory display brings the Brood Queen (codex Σ)', () => {
	const g = structuredClone(act2({ players: 2 }))
	g.victory.push(HEATH.larva, HEATH.soldier)
	g.bag = ['0']
	let x = runSteps(g, { k: 'heathSilence' })
	x = read(x)
	assert.ok(x.setAside.includes(HEATH.queen), 'no skull: she stays')
	g.bag = ['skull']
	x = read(runSteps(g, { k: 'heathSilence' }))
	const q = x.enemies.find((e) => e.code === HEATH.queen)!
	assert.ok(q && !x.setAside.includes(HEATH.queen))
	assert.ok(x.heath!.codex.includes('sigma'))
	// the brood comes back from the victory display, at her location
	assert.equal(x.victory.length, 0)
	assert.equal(x.enemies.filter((e) => e.loc === q.loc && e.code !== HEATH.queen).length, 2)
	// none in the victory display: no tokens
	const y = structuredClone(act2())
	y.bag = ['skull']
	assert.ok(read(runSteps(y, { k: 'heathSilence' })).setAside.includes(HEATH.queen))
	// Desolation: any symbol token
	const z = structuredClone(act2())
	z.agenda.stage = 2
	z.victory.push(HEATH.larva)
	z.bag = ['tablet']
	assert.ok(!read(runSteps(z, { k: 'heathSilence' })).setAside.includes(HEATH.queen))
})

test('Silent Heath: the Brood Queen — 5 + 3 per investigator health, +1 fight per other Insect, Massive, Alert', () => {
	const g = structuredClone(mk({ players: 2 }))
	const r = at(g, HEATH.ruins)
	const q = spawn(g, HEATH.queen, r.id)
	assert.equal(enemyHp(g, q), 5 + 3 * 2)
	assert.equal(enemyStat(g, q, 'fight'), 1)
	spawn(g, HEATH.larva, r.id)
	spawn(g, HEATH.soldier, 'elsewhere')
	assert.equal(enemyStat(g, q, 'fight'), 3)
	assert.ok(g.invs.every((i) => engagedWith(g, q, i)), 'Massive: engaged with everyone at her location')
	// Alert: failing to evade her, she attacks
	let x = apply(g, { t: 'evade', enemy: q.uid })
	x = testWith(x, 'auto_fail')
	assert.ok(x.log.some((l) => l.includes('Brood Queen attacks')))
})

test('Silent Heath: Strange Creatures — the lead investigator draws the first Insect enemy; Swarmed! defeats everyone with 1 physical trauma', () => {
	const g = structuredClone(mk())
	g.encDeck = [HEATH.rotting, HEATH.frozen, HEATH.larva, HEATH.visions]
	let x = read(runSteps(g, { k: 'advanceAgenda' }))
	assert.equal(x.agenda.stage, 2)
	assert.ok(x.enemies.some((e) => e.code === HEATH.larva && e.engaged === 0), 'it engages: Insects lose aloof')
	assert.ok(x.encDeck.includes(HEATH.rotting), 'the discards are shuffled back in')
	assert.equal(x.encDiscard.length, 0)
	const y = structuredClone(x)
	y.prompt = null
	x = read(runSteps(y, { k: 'advanceAgenda' }))
	assert.ok(x.over)
	assert.equal(x.over!.trauma[0].physical, 1)
	assert.equal(x.over!.resolution, 'R4')
})

test('Silent Heath: Commanding Resonance — a different option for each point you fail by', () => {
	const g = structuredClone(mk())
	const s = spawn(g, HEATH.soldier, at(g, HEATH.slope).id)
	at(g, HEATH.slope).revealed = true
	g.invs[0].skills.w = 0
	let x = read(runSteps(g, { k: 'revealEnc', inv: 0, code: HEATH.resonance }))
	x = testWith(x, '0')
	// failed by 3: all three options
	assert.equal((x.prompt as { then?: string }).then, 'heathResonancePick')
	x = apply(x, { t: 'choose', id: 'insect' })
	x = read(x)
	assert.equal(x.enemies.find((e) => e.uid === s.uid)!.loc, x.invs[0].loc, 'the nearest Insect comes to you')
	assert.equal(x.enemies.find((e) => e.uid === s.uid)!.engaged, 0)
	while (x.prompt?.kind === 'assign') x = read(apply(x, { t: 'assign', target: 'inv', kind: x.prompt.damage ? 'damage' : 'horror' }))
	const opts = (x.prompt as { options: { id: string }[] }).options.map((o) => o.id)
	assert.ok(!opts.includes('insect'))
})

test('Silent Heath: Defend the Nest — +1 difficulty per Lair; 1 doom on the nearest Insect, or 2 horror', () => {
	const g = structuredClone(mk())
	let x = read(runSteps(g, { k: 'revealEnc', inv: 0, code: HEATH.defend }))
	assert.equal(x.test!.diff, 2)
	x = testWith(x, 'auto_fail')
	while (x.prompt?.kind === 'assign') x = read(apply(x, { t: 'assign', target: 'inv', kind: 'horror' }))
	assert.equal(x.invs[0].horror, 2)
	const y = structuredClone(g)
	const l = spawn(y, HEATH.larva, y.invs[0].loc!)
	let z = read(runSteps(y, { k: 'revealEnc', inv: 0, code: HEATH.defend }))
	z = testWith(z, 'auto_fail')
	assert.equal(z.enemies.find((e) => e.uid === l.uid)!.doom, 1)
	assert.equal(totalDoom(z), 1)
})

test('Silent Heath: Otherworldly Visions (Day Three) — 1 horror or a random discard per point failed', () => {
	const g = structuredClone(mk())
	g.invs[0].skills.w = 1
	let x = read(runSteps(g, { k: 'revealEnc', inv: 0, code: HEATH.visions }))
	assert.equal(x.test!.diff, 3)
	x = testWith(x, '0')
	assert.equal((x.prompt as { then?: string }).then, 'heathVisionsPick')
	x = apply(x, { t: 'choose', id: 'discard' })
	assert.equal((x.prompt as { then?: string }).then, 'heathVisionsPick')
})

test('Silent Heath: Ashen Slope — revealing it tests Agility (4), 2 damage on a failure', () => {
	let g = mk()
	g = apply(g, { t: 'move', loc: at(g, HEATH.slope).id })
	g = read(g)
	assert.equal(g.test?.label, 'Ashen Slope')
	g = testWith(g, 'auto_fail')
	while (g.prompt?.kind === 'assign') g = read(apply(g, { t: 'assign', target: 'inv', kind: 'damage' }))
	assert.equal(g.invs[0].damage, 2)
})

test('Silent Heath: Mother Rachel — parley (Willpower 2) for codex 1: her Relationship Level, 1 bonus experience', () => {
	const x = structuredClone(mk())
	put(x, 0, at(x, HEATH.slope))
	const p = parleyOptions(x, x.invs[0]).find((o) => o.code === VALE.rachel)!
	assert.ok(p.ok)
	let g = apply(x, { t: 'parley', code: VALE.rachel })
	g = testWith(g, 'elder_sign')
	g = read(g)
	assert.equal(g.vale!.rel.rachel, 2)
	assert.equal(g.heath!.xp, 1)
	assert.ok(!parleyOptions(g, g.invs[0]).some((o) => o.code === VALE.rachel), 'once per scenario')
})

test('Silent Heath: codex Θ — Dr. Marquez in a deck opens it: draw 3 in act 1, again in act 2 to clear the treacheries beneath a location', () => {
	const deck = [...deckOf(0).slice(0, -1), HEATH.rosa]
	const g0 = mk({ decks: [deck] })
	assert.ok(!g0.heath!.codex.includes('theta1'))
	const x = structuredClone(g0)
	x.invs[0].play.push({ uid: x.uid++, code: HEATH.rosa, owner: 0, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0 })
	const hand = x.invs[0].hand.length
	let g = read(runSteps(x, { k: 'discover', inv: 0, n: 1 }))
	assert.equal(g.invs[0].hand.length, hand + 3)
	assert.ok(g.heath!.codex.includes('theta1'))
	// act 2: reveal the cards beneath a location, discard the treacheries
	g = toTurn(read(runSteps(g, { k: 'advanceAct' })))
	const r = at(g, HEATH.ruins)
	const y = structuredClone(g)
	y.heath!.beneath[r.id] = [HEATH.rotting, HEATH.remains[0], HEATH.frozen]
	g = read(runSteps(y, { k: 'heathTheta', inv: 0 }))
	g = read(apply(g, { t: 'choose', id: r.id }))
	assert.deepEqual(g.heath!.beneath[r.id], [HEATH.remains[0]])
	assert.ok(g.heath!.codex.includes('theta2'))
})

test('Silent Heath: Salt Chamber (spend clues, once per round), Larval Tunnel (after an evade), Crystal Nursery (end of turn)', () => {
	const x = structuredClone(act2({ players: 1 }))
	const r = at(x, HEATH.ruins)
	r.clues = 0
	x.heath!.beneath[r.id] = [HEATH.salt]
	let g = read(apply(x, { t: 'loc', loc: r.id, what: 'search' }))
	const salt = at(g, HEATH.salt)
	const y = structuredClone(g)
	put(y, 0, at(y, HEATH.salt))
	y.invs[0].clues = 1
	y.heath!.beneath[salt.id] = [HEATH.remains[1], HEATH.rotting]
	g = read(apply(y, { t: 'loc', loc: salt.id, what: 'salt' }))
	assert.ok(g.invs[0].play.some((c) => c.code === HEATH.remains[1]))
	assert.ok(g.heath!.used.includes('salt@round'))
	g.invs[0].clues = 1
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'salt'), 'group limit once per round')
	// Crystal Nursery: end your turn there, take 1 direct horror, draw
	const z = structuredClone(g)
	const nursery = { id: 'LN', code: HEATH.nursery, revealed: true, clues: 0, doom: 0, flood: 0 as const, keys: [], hiddenKeys: [], x: 9, y: 9 }
	z.locs.push(nursery)
	z.invs[0].loc = nursery.id
	z.heath!.beneath[nursery.id] = [HEATH.remains[0]]
	let n = read(apply(z, { t: 'endTurn' }))
	assert.equal((n.prompt as { then?: string }).then, 'heathNurseryDraw')
	n = read(apply(n, { t: 'choose', id: 'yes' }))
	assert.equal(n.invs[0].horror, 1)
	assert.ok(n.invs[0].play.some((c) => c.code === HEATH.remains[0]))
	// Larval Tunnel: after you evade an enemy there
	const w = structuredClone(g)
	const tunnel = { id: 'LT', code: HEATH.larval, revealed: true, clues: 0, doom: 0, flood: 0 as const, keys: [], hiddenKeys: [], x: 8, y: 9 }
	w.locs.push(tunnel)
	w.invs[0].loc = tunnel.id
	w.heath!.beneath[tunnel.id] = [HEATH.remains[2]]
	const e = spawn(w, HEATH.parasite, tunnel.id, { engaged: 0 })
	w.invs[0].skills.a = 9
	let v = apply(w, { t: 'evade', enemy: e.uid })
	v = testWith(v, '0')
	assert.equal((v.prompt as { then?: string }).then, 'heathLarvalDraw')
	v = read(apply(v, { t: 'choose', id: 'yes' }))
	assert.ok(v.invs[0].play.some((c) => c.code === HEATH.remains[2]))
})

test('Silent Heath: Overgrown Tunnel costs 1 more action to leave while it has clues; Dry Burrow moves you for free', () => {
	const g = structuredClone(act2())
	const og = { id: 'LO', code: ROCK.overgrown, revealed: true, clues: 1, doom: 0, flood: 0 as const, keys: [], hiddenKeys: [], x: 2, y: 1 }
	g.locs.push(og)
	g.invs[0].loc = og.id
	const x = apply(g, { t: 'move', loc: at(g, HEATH.ruins).id })
	assert.equal(x.invs[0].actions, 1)
	og.clues = 0
	const y = apply(g, { t: 'move', loc: at(g, HEATH.ruins).id })
	assert.equal(y.invs[0].actions, 2)
	const b = structuredClone(act2())
	const burrow = { id: 'LB', code: ROCK.dryBurrow, revealed: true, clues: 0, doom: 0, flood: 0 as const, keys: [], hiddenKeys: [], x: 2, y: 1 }
	b.locs.push(burrow)
	b.invs[0].loc = burrow.id
	let z = apply(b, { t: 'loc', loc: burrow.id, what: 'burrow' })
	z = read(apply(z, { t: 'choose', id: at(z, HEATH.ruins).id }))
	assert.equal(z.invs[0].loc, at(z, HEATH.ruins).id)
	assert.equal(z.invs[0].actions, 3)
})

test('Silent Heath: the bot plays whole games (1–4 investigators) to a resolution', () => {
	for (const players of [1, 2, 3, 4])
		for (const seed of [1, 2, 3]) {
			let g = fresh({ players, seed: seed * 7 + players })
			const r = rand(seed * 31 + players)
			let n = 0
			while (!g.over && n++ < 6000) g = apply(g, botMove(g, r))
			assert.ok(g.over, `${players} players, seed ${seed}: the game ends (${n} moves, round ${g.round})`)
			assert.ok(['R1', 'R2', 'R4'].includes(g.over!.resolution), g.over!.resolution)
			assert.equal(g.over!.chain?.at(-1), 'R4')
		}
})
