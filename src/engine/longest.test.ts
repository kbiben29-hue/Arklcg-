// The Longest Night (The Feast of Hemlock Vale, Night 2): the cross of locations around The Farmhouse, the Enemy deck,
// patrols to The Farmhouse, The Captives, barriers / decoys / traps, the residents' codex, the encounter cards, the
// agenda's Final Sacrifice, the resolutions and the campaign log.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS, PCARDS } from '../data/data'
import { starterDeck } from '../data/decks'
import {
	apply,
	barriersAt,
	connected,
	edgeKey,
	enemyDmg,
	enemyHp,
	enemyStat,
	engagedWith,
	farmhouse,
	keywordStep,
	locAbilities,
	newGame,
	NIGHT,
	parleyOptions,
	playable,
	shroud,
	skillValue,
	spotName,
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
	rel?: Record<string, number>
	seed?: number
	trauma?: { physical: number; mental: number }[]
	decks?: string[][]
	startResources?: number
	difficulty?: 'easy' | 'standard' | 'hard' | 'expert'
}
function fresh(o: Opts = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c, k) => ({ code: c.code, deck: o.decks?.[k] ?? starterDeck(c, weaknessPool()[0], 1) })),
		difficulty: o.difficulty ?? 'standard',
		seed: o.seed ?? 3,
		scenario: 'the_longest_night',
		trauma: o.trauma,
		startResources: o.startResources,
		vale: { rel: o.rel ?? { leah: 3, william: 3 }, added: ['tablet'], why: 'work', day: 2, flags: o.flags ?? [] },
	})
}
/** Answer the setup (confront or hide, everyone starts at The Farmhouse, defenses on the first options) until a turn. */
type Choose = Extract<NonNullable<Game['prompt']>, { kind: 'choose' }>
function drive(g: Game, answer: (p: Choose) => string | undefined = () => undefined): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && n++ < 200) {
		const p = g.prompt
		if (p.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else if (p.kind === 'pickInv') g = apply(g, { t: 'pickInv', inv: p.options[0] })
		else if (p.kind === 'notice' || p.kind === 'manual' || p.kind === 'result') g = apply(g, { t: 'continue' })
		else if (p.kind === 'choose') {
			const mine = answer(p)
			const fh = g.locs.find((l) => l.code === NIGHT.farmhouse)!
			const id = mine ?? (p.then === 'nightConfront' ? 'confront' : p.then === 'nightStartPick' ? fh.id : p.options.find((o) => !o.disabled)!.id)
			g = apply(g, { t: 'choose', id })
		} else break
	}
	return g
}
const mk = (o: Opts = {}, answer?: (p: Choose) => string | undefined) => drive(fresh(o), answer)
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
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code)!
const spot = (g: Game, where: string, outer: boolean) => g.locs.find((l) => g.night!.spots[l.id] === where && NIGHT.outer.includes(l.code) === outer)!
const reveal = (g: Game) => {
	for (const l of g.locs) if (!l.revealed) (l.revealed = true), (l.clues = 1)
}
function addEnemy(g: Game, code: string, l: Location, extra: Partial<Enemy> = {}): Enemy {
	const e: Enemy = { uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: l.id, keys: [], ...extra }
	g.enemies.push(e)
	return e
}
/** Clear the board of enemies (the Ursine Hybrid) for a clean test. */
const clear = (g: Game) => {
	g.enemies = []
	g.night!.barriers = {}
	g.night!.decoys = []
	g.night!.traps = []
	return g
}

test('The Longest Night: setup — the cross around The Farmhouse, 4 of 5 Outer Fields, the Ursine Hybrid in the west, the Enemy deck', () => {
	const g = fresh({ players: 2 })
	assert.equal(g.campaign, 'fhv')
	assert.equal(g.vale!.time, 'night')
	assert.equal(g.locs.length, 10)
	const fh = farmhouse(g)!
	assert.deepEqual([fh.x, fh.y], [3, 2])
	assert.equal(g.locs.filter((l) => NIGHT.outer.includes(l.code)).length, 4)
	for (const code of [NIGHT.milkhouse, NIGHT.vineyard, NIGHT.coop, NIGHT.barn, NIGHT.pasture]) assert.equal(g.locs.filter((l) => l.code === code).length, 1)
	// four Atwood Farm around The Farmhouse, the fifth further west; an Outer Fields at the end of each arm
	assert.deepEqual(connected(g, fh.id).length, 4)
	assert.ok(g.locs.every((l) => !l.revealed))
	assert.equal(spotName(g, spot(g, 'west', true)), 'Outer Fields (west)')
	assert.equal(spotName(g, spot(g, 'far west', false)), 'Atwood Farm (far west)')
	const bear = g.enemies.find((e) => e.code === NIGHT.ursine)!
	assert.equal(bear.loc, spot(g, 'west', true).id)
	assert.equal(enemyHp(g, bear), 6 + 3 * 2)
	assert.equal(g.night!.enemyDeck.length, 14)
	assert.ok(!g.night!.enemyDeck.includes(NIGHT.ursine))
	// the encounter deck: treacheries only (the Fire! and Ajax are set aside)
	assert.ok(g.encDeck.every((c) => !NIGHT.deck.includes(c) && c !== NIGHT.fire))
	assert.ok(g.encDeck.includes(NIGHT.endless) && g.encDeck.includes('01135') && g.encDeck.includes('01164'))
	assert.equal(g.setAside.filter((c) => c === NIGHT.fire).length, 5)
	assert.ok(g.setAside.includes(NIGHT.ajax))
})

test('The Longest Night: a wounded bear starts damaged and exhausted; trauma, extra resources and Helen Peters', () => {
	const roland = INVESTIGATORS.find((c) => c.name === 'Roland Banks')!
	const deck = [...starterDeck(roland, weaknessPool()[0], 1), NIGHT.helen]
	const g = fresh({ flags: ['the_bear_was_wounded', 'helen_shared_a_dance'], trauma: [{ physical: 1, mental: 2 }], startResources: 2, decks: [deck] })
	const bear = g.enemies.find((e) => e.code === NIGHT.ursine)!
	assert.equal(bear.damage, 2)
	assert.ok(bear.exhausted)
	const i = g.invs[0]
	assert.equal(i.damage, 1)
	assert.equal(i.horror, 2)
	assert.equal(i.resources, 7)
	assert.ok(i.play.some((c) => c.code === NIGHT.helen))
	// Helen (Night): +1 agility
	assert.equal(skillValue(g, i, 'a'), i.skills.a + 1)
})

test('The Longest Night: confront adds a tablet, hiding a skull; two dances a cultist; no dance an elder thing and 3 clues each', () => {
	const a = mk({ flags: ['leah_shared_a_dance', 'william_shared_a_dance'] })
	assert.ok(a.vale!.added.includes('tablet') && a.vale!.added.includes('cultist'))
	assert.equal(a.invs[0].clues, 2)
	const b = mk({ flags: ['leah_shared_a_dance'] }, (p) => (p.then === 'nightConfront' ? 'hide' : undefined))
	assert.deepEqual(b.vale!.added.slice(1), ['skull', 'cultist', 'elder_thing'])
	const c = mk({ flags: [] })
	assert.deepEqual(c.vale!.added.slice(1), ['tablet', 'elder_thing'])
	assert.ok(c.night!.flags.includes('faced_the_night_alone'))
	assert.equal(c.invs[0].clues, 3)
	assert.ok(c.bag.filter((t) => t === 'elder_thing').length >= 1)
})

test('The Longest Night: each investigator picks where to begin (revealed); defenses: 1 decoy, 1 trap, 1 barrier per investigator', () => {
	let picks = 0
	const g = mk({ players: 2 }, (p) => {
		if (p.then === 'nightStartPick') return p.options[picks++ === 0 ? 0 : 1].id
		return undefined
	})
	assert.notEqual(g.invs[0].loc, g.invs[1].loc)
	for (const i of g.invs) assert.ok(g.locs.find((l) => l.id === i.loc)!.revealed)
	const n = g.night!
	assert.equal(n.decoys.length, 1)
	assert.equal(n.traps.length, 1)
	assert.equal(Object.values(n.barriers).reduce((a, b) => a + b, 0), 2)
	// The Farmhouse cannot have decoys or traps
	assert.ok(!n.decoys.includes(farmhouse(g)!.id) && !n.traps.includes(farmhouse(g)!.id))
})

test('The Longest Night: Dr. Marquez always comes; each resident who shared a dance, divided as evenly as possible', () => {
	const g = mk({ players: 2, flags: ['leah_shared_a_dance', 'william_shared_a_dance', 'judith_shared_a_dance'] })
	const n = g.night!
	assert.deepEqual(n.allies.map((a) => a.code).sort(), [NIGHT.rosa, VALE.leah, VALE.william, VALE.judith].sort())
	assert.equal(n.allies.filter((a) => a.owner === 0).length, 2)
	assert.equal(n.allies.filter((a) => a.owner === 1).length, 2)
	// Rosa: +1 intellect and agility; Leah: +1 combat
	const rosa = g.invs[n.allies.find((a) => a.code === NIGHT.rosa)!.owner]
	assert.equal(skillValue(g, rosa, 'a'), rosa.skills.a + 1)
	const leah = g.invs[n.allies.find((a) => a.code === VALE.leah)!.owner]
	assert.equal(skillValue(g, leah, 'c'), leah.skills.c + 1)
	// residents who didn't dance aren't here (their codex can't be read)
	assert.ok(n.codex.includes('c3') && !n.codex.includes('c2'))
})

test('The Longest Night: patrols head for The Farmhouse; a barrier stops the move and is removed; Molting ignores barriers', () => {
	const g = clear(mk())
	reveal(g)
	const fh = farmhouse(g)!
	const af = spot(g, 'north', false)
	const of = spot(g, 'north', true)
	g.invs[0].loc = spot(g, 'far west', false).id
	const capra = addEnemy(g, NIGHT.capra, of)
	assert.equal(keywordStep(g, capra), af.id)
	g.night!.barriers[edgeKey(of.id, af.id)] = 1
	let x = runSteps(g, { k: 'enemyMoves' })
	assert.equal(x.enemies[0].loc, of.id)
	assert.equal(barriersAt(x, af.id), 0)
	x = runSteps(x, { k: 'enemyMoves' })
	assert.equal(x.enemies[0].loc, af.id)
	x = runSteps(x, { k: 'enemyMoves' })
	assert.equal(x.enemies[0].loc, fh.id)
	// Molting Hybrid ignores barriers
	const y = clear(structuredClone(g))
	addEnemy(y, '10644a', of)
	y.night!.barriers[edgeKey(of.id, af.id)] = 2
	const z = runSteps(y, { k: 'enemyMoves' })
	assert.equal(z.enemies[0].loc, af.id)
	assert.equal(z.night!.barriers[edgeKey(of.id, af.id)], 2)
})

test('The Longest Night: a trap deals 2 damage (Molting / Equine take only 1); a decoy deals 1 and stalls it through upkeep', () => {
	const g = clear(mk())
	reveal(g)
	const af = spot(g, 'north', false)
	const of = spot(g, 'north', true)
	g.invs[0].loc = spot(g, 'far west', false).id
	g.night!.traps = [af.id]
	addEnemy(g, NIGHT.capra, of)
	let x = runSteps(g, { k: 'enemyMoves' })
	assert.equal(x.enemies[0].damage, 2)
	assert.deepEqual(x.night!.traps, [])
	const y = clear(structuredClone(g))
	y.night!.traps = [af.id]
	addEnemy(y, '10647a', of)
	// Equine ignores traps
	x = runSteps(y, { k: 'enemyMoves' })
	assert.equal(x.enemies[0].damage, 0)
	assert.deepEqual(x.night!.traps, [af.id])
	// a decoy: 1 damage (Molting reduces any damage to 1 anyway), disengage, exhaust; it does not ready in upkeep
	const d = clear(structuredClone(g))
	d.night!.traps = []
	d.night!.decoys = [af.id]
	const m = addEnemy(d, '10644b', of)
	x = runSteps(d, { k: 'enemyMoves' })
	const e = x.enemies.find((e) => e.uid === m.uid)!
	assert.equal(e.damage, 1)
	assert.ok(e.exhausted)
	assert.ok(x.night!.stalled.includes(m.uid))
	x = runSteps(x, { k: 'upkeep' })
	assert.ok(x.enemies.find((e) => e.uid === m.uid)!.exhausted)
	assert.deepEqual(x.night!.stalled, [])
	// Capra Hybrid ignores decoys
	const c = clear(structuredClone(g))
	c.night!.traps = []
	c.night!.decoys = [af.id]
	addEnemy(c, NIGHT.capra, of)
	x = runSteps(c, { k: 'enemyMoves' })
	assert.ok(!x.enemies[0].exhausted)
	assert.deepEqual(x.night!.decoys, [af.id])
})

test('The Longest Night: Pasture sends an enemy on (unless a barrier is at Pasture); the Vineyard heals', () => {
	const g = clear(mk())
	reveal(g)
	g.invs[0].loc = spot(g, 'far west', false).id
	// put the Pasture on the north arm
	const af = spot(g, 'north', false)
	const pas = at(g, NIGHT.pasture)
	;[af.code, pas.code] = [pas.code, af.code]
	const of = spot(g, 'north', true)
	addEnemy(g, NIGHT.capra, of)
	let x = runSteps(g, { k: 'enemyMoves' })
	assert.equal(x.enemies[0].loc, farmhouse(x)!.id)
	const y = structuredClone(g)
	y.night!.barriers[edgeKey(af.id, farmhouse(y)!.id)] = 1
	x = runSteps(y, { k: 'enemyMoves' })
	assert.equal(x.enemies[0].loc, af.id)
	// Vineyard: an enemy entering it heals 1 damage
	const v = clear(structuredClone(g))
	const vin = at(v, NIGHT.vineyard)
	const north = spot(v, 'north', false)
	;[north.code, vin.code] = [vin.code, north.code]
	addEnemy(v, NIGHT.capra, spot(v, 'north', true), { damage: 2 })
	x = runSteps(v, { k: 'enemyMoves' })
	assert.equal(x.enemies[0].damage, 1)
})

test('The Longest Night: the Ursine Hybrid hunts the nearest investigator — every Field connects while it moves; Massive', () => {
	const g = clear(mk({ players: 2 }))
	reveal(g)
	const bear = addEnemy(g, NIGHT.ursine, spot(g, 'west', true))
	g.invs[0].loc = spot(g, 'east', true).id
	g.invs[1].loc = spot(g, 'east', true).id
	assert.equal(keywordStep(g, bear), spot(g, 'east', true).id)
	const x = runSteps(g, { k: 'enemyMoves' })
	const b = x.enemies[0]
	assert.equal(b.loc, spot(x, 'east', true).id)
	assert.ok(engagedWith(x, b, x.invs[0]) && engagedWith(x, b, x.invs[1]))
	// it ignores barriers and decoys
	const y = clear(structuredClone(g))
	const b2 = addEnemy(y, NIGHT.ursine, spot(y, 'north', false))
	y.invs[0].loc = y.invs[1].loc = farmhouse(y)!.id
	y.night!.barriers[edgeKey(b2.loc!, farmhouse(y)!.id)] = 3
	assert.equal(runSteps(y, { k: 'enemyMoves' }).enemies[0].loc, farmhouse(y)!.id)
})

test('The Longest Night: each mythos phase, the agenda makes each investigator draw from the Enemy deck; spawns in the Outer Fields', () => {
	const g = clear(mk({ players: 2 }))
	g.night!.enemyDeck = ['10645a', NIGHT.capra, NIGHT.slither]
	g.encDeck = [NIGHT.downpour, NIGHT.downpour]
	let x = runSteps(g, { k: 'nightEnemyDraw', inv: 0 })
	x = read(x)
	const lup = x.enemies.find((e) => e.code === '10645a')!
	assert.equal(lup.loc, spot(x, 'north', true).id)
	// Capra: the Outer Fields with the fewest enemies (tied: chosen); Slithering: the most
	x = read(runSteps(x, { k: 'nightEnemyDraw', inv: 0 }))
	if (x.prompt?.kind === 'choose') x = read(apply(x, { t: 'choose', id: x.prompt.options[0].id }))
	const capra = x.enemies.find((e) => e.code === NIGHT.capra)!
	assert.notEqual(capra.loc, lup.loc)
	x = read(runSteps(x, { k: 'nightEnemyDraw', inv: 0 }))
	if (x.prompt?.kind === 'choose') x = read(apply(x, { t: 'choose', id: x.prompt.options[0].id }))
	const sl = x.enemies.find((e) => e.code === NIGHT.slither)!
	assert.ok([lup.loc, capra.loc].includes(sl.loc))
	// empty: the discard pile is shuffled back in; codex 6 discards the next draw
	x.night!.enemyDeck = []
	x.night!.enemyDiscard = ['10647b']
	x.night!.cancelDraw = true
	x = read(runSteps(x, { k: 'nightEnemyDraw', inv: 1 }))
	assert.ok(!x.enemies.some((e) => e.code === '10647b'))
	assert.deepEqual(x.night!.enemyDiscard, ['10647b'])
	// the mythos phase: doom on the agenda, then each investigator draws from the Enemy deck
	const m = clear(mk({ players: 2 }))
	m.night!.enemyDeck = ['10645a', '10645b', '10645c']
	m.encDeck = [NIGHT.downpour, NIGHT.downpour]
	const y = read(runSteps(m, { k: 'phase', p: 'mythos' }))
	assert.equal(y.agenda.doom, 1)
	assert.equal(y.night!.enemyDeck.length, 1)
})

test('The Longest Night: unengaged enemies at The Farmhouse attack The Captives (horror as damage); at 10 damage → R3', () => {
	const g = clear(mk())
	reveal(g)
	g.invs[0].loc = spot(g, 'far west', false).id
	const fh = farmhouse(g)!
	addEnemy(g, NIGHT.capra, fh)
	addEnemy(g, NIGHT.slither, fh)
	let x = runSteps(g, { k: 'nightCaptives' })
	assert.equal(x.night!.captives, 3 + 2)
	assert.ok(x.enemies.every((e) => e.exhausted))
	// engaged enemies attack the investigator instead
	const y = clear(structuredClone(g))
	y.invs[0].loc = fh.id
	addEnemy(y, NIGHT.capra, fh, { engaged: 0 })
	x = runSteps(y, { k: 'nightCaptives' })
	assert.equal(x.night!.captives, 0)
	const z = structuredClone(g)
	z.night!.captives = 8
	x = read(runSteps(z, { k: 'nightCaptives' }))
	assert.ok(x.over)
	assert.equal(x.over!.resolution, 'R3')
	assert.ok(x.over!.log!.includes('#all_the_captives_were_lost'))
})

test('The Longest Night: doom on other cards subtracts from the agenda; at 10, A Final Sacrifice — then R1 (4 or less damage) or R2', () => {
	const g = clear(mk({ flags: ['leah_shared_a_dance'] }))
	g.agenda.doom = 9
	g.night!.captiveDoom = 1
	assert.equal(totalDoom(g), 8)
	g.night!.captiveDoom = 0
	g.agenda.doom = 10
	g.night!.captives = 3
	let x = read(runSteps(g, { k: 'checkDoom' }))
	assert.equal(x.prompt?.kind, 'choose')
	assert.ok(x.prompt?.kind === 'choose' && x.prompt.options.some((o) => o.id === VALE.leah))
	x = read(apply(x, { t: 'choose', id: VALE.leah }))
	assert.equal(x.over!.resolution, 'R1')
	assert.ok(x.over!.log!.includes('#leah_crossed_out'))
	assert.equal(x.over!.bonusXp, 3)
	assert.ok(x.over!.log!.includes('#captives_were_saved'))
	// R2: more than 4 damage; trauma for each undefeated investigator
	const y = structuredClone(g)
	y.night!.captives = 6
	x = read(runSteps(y, { k: 'checkDoom' }))
	x = read(apply(x, { t: 'choose', id: 'trauma' }))
	assert.equal(x.over!.resolution, 'R2')
	assert.equal(x.over!.trauma[0].mental, 1)
	assert.equal(x.over!.bonusXp, 3)
	assert.ok(x.over!.log!.includes('#many_captives_were_lost'))
	// Dr. Rosa Marquez always joins a deck; Ajax too, if someone has him
	assert.ok(x.over!.adds!.some((a) => a.code === NIGHT.rosa))
	assert.ok(PCARDS[NIGHT.rosa] && PCARDS[NIGHT.ajax])
})

test('The Longest Night: chaos tokens — skull is half the doom in play, cultist a barrier, tablet another token, elder thing removes one', () => {
	const g = clear(mk())
	reveal(g)
	g.agenda.doom = 5
	const i = g.invs[0]
	assert.equal(tokenValue(g, 'skull', i).v, -3)
	assert.ok(tokenValue(g, 'tablet', i).again)
	g.difficulty = 'hard'
	assert.equal(tokenValue(g, 'skull', i).v, -5)
	g.difficulty = 'standard'
	// cultist: place 1 barrier at your location
	let x = runSteps(g, { k: 'test', inv: 0, skill: 'w', diff: 9, kind: 'other', label: 'x', bonus: 0, bonusNotes: [], extraDamage: 0, extraClues: 0, onWin: [], onFail: [] })
	const before = barriersAt(x, i.loc!)
	x = testWith(x, 'cultist')
	if (x.prompt?.kind === 'choose') x = read(apply(x, { t: 'choose', id: x.prompt.options[0].id }))
	assert.equal(barriersAt(x, i.loc!), before + 1)
	// elder thing (failed): remove a barrier, decoy or trap at your location
	x = runSteps(x, { k: 'test', inv: 0, skill: 'w', diff: 9, kind: 'other', label: 'x', bonus: 0, bonusNotes: [], extraDamage: 0, extraClues: 0, onWin: [], onFail: [] })
	x = testWith(x, 'elder_thing')
	if (x.prompt?.kind === 'choose') x = read(apply(x, { t: 'choose', id: x.prompt.options[0].id }))
	assert.equal(barriersAt(x, i.loc!), before)
})

test('The Longest Night: the act — spend 1 clue for a barrier, decoy or trap; The Farmhouse refuses decoys and traps; resign → R3', () => {
	const g = clear(mk())
	reveal(g)
	const i = g.invs[0]
	i.loc = at(g, NIGHT.coop).id
	g.night!.decoys = []
	g.night!.traps = []
	i.clues = 2
	assert.ok(locAbilities(g, i).some((a) => a.what === 'defend'))
	let x = apply(g, { t: 'loc', loc: i.loc, what: 'defend' })
	x = apply(x, { t: 'choose', id: 'decoy' })
	if (x.prompt?.kind === 'choose') x = apply(x, { t: 'choose', id: x.prompt.options[0].id })
	assert.deepEqual(x.night!.decoys, [i.loc])
	assert.equal(x.invs[0].clues, 1)
	// Coop: a decoy on it gives -2 shroud; enemies there get +1 fight and evade
	assert.equal(shroud(x, at(x, NIGHT.coop)), 2)
	const e = addEnemy(x, '10645a', at(x, NIGHT.coop), { exhausted: true })
	assert.equal(enemyStat(x, e, 'fight'), 4)
	// The Farmhouse: no decoys or traps there
	const f = structuredClone(g)
	f.invs[0].loc = farmhouse(f)!.id
	let y = apply(f, { t: 'loc', loc: f.invs[0].loc!, what: 'defend' })
	assert.ok(y.prompt?.kind === 'choose' && y.prompt.options.find((o) => o.id === 'trap')!.disabled)
	// resigning alone ends the night (→R3)
	y = read(apply(g, { t: 'loc', loc: i.loc, what: 'resign' }))
	assert.equal(y.over!.resolution, 'R3')
	// R3: a random basic Madness weakness for each investigator
	assert.ok(y.over!.adds!.some((a) => PCARDS[a.code]?.subtype === 'basicweakness'))
})

test('The Longest Night: The Farmhouse gives 1 clue a round and a paid move; Barn brings Ajax (codex Ω) and +1 damage', () => {
	let g = clear(mk())
	const i = g.invs[0]
	assert.equal(i.loc, farmhouse(g)!.id)
	const clues = i.clues
	g = apply(g, { t: 'loc', loc: i.loc!, what: 'farmClue' })
	assert.equal(g.invs[0].clues, clues + 1)
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'farmClue'))
	// Barn: revealed by moving in, Ajax comes under your control
	const barn = at(g, NIGHT.barn)
	g.invs[0].loc = connected(g, barn.id)[0]
	g.invs[0].actions = 3
	let x = read(runSteps(g, { k: 'moveTo', inv: 0, loc: barn.id }))
	assert.ok(x.night!.allies.some((a) => a.code === NIGHT.ajax && a.owner === 0))
	assert.ok(x.night!.codex.includes('omega'))
	const e = addEnemy(x, NIGHT.capra, at(x, NIGHT.barn))
	assert.equal(enemyDmg(x, e), 2)
	// Ajax: ride to any Field location
	x = clear(x)
	x.prompt = { kind: 'turn', inv: 0 }
	x = apply(x, { t: 'loc', loc: barn.id, what: 'ajax' })
	const west = spot(x, 'west', true)
	x = read(apply(x, { t: 'choose', id: west.id }))
	assert.equal(x.invs[0].loc, west.id)
})

test('The Longest Night: the Outer Fields — the last clue heals The Captives, or places a barrier / trap / decoy there', () => {
	const g = clear(mk())
	reveal(g)
	const i = g.invs[0]
	const of = spot(g, 'east', true)
	of.code = NIGHT.bloodied
	of.clues = 1
	i.loc = of.id
	g.night!.captives = 5
	let x = read(runSteps(g, { k: 'discoverHere', inv: 0, n: 1 }))
	assert.equal(x.night!.captives, 3)
	const y = structuredClone(g)
	const k = spot(y, 'east', true)
	k.code = NIGHT.knoll
	y.night!.traps = []
	x = read(runSteps(y, { k: 'discoverHere', inv: 0, n: 1 }))
	if (x.prompt?.kind === 'choose' && x.prompt.then === 'nightPlaced') x = read(apply(x, { t: 'choose', id: x.prompt.options[0].id }))
	assert.deepEqual(x.night!.traps, [k.id])
})

test('The Longest Night: residents’ codex — Leah hits the nearest enemy, William gives clues, Judith a trap, Gideon cancels a draw', () => {
	const g = clear(mk({ flags: ['leah_shared_a_dance', 'william_shared_a_dance', 'judith_shared_a_dance', 'gideon_shared_a_dance'] }))
	reveal(g)
	const i = g.invs[0]
	assert.ok(parleyOptions(g, i).some((o) => o.code === VALE.leah))
	const e = addEnemy(g, '10645a', spot(g, 'north', false))
	let x = read(runSteps(g, { k: 'valeCodex', inv: 0, n: 2 }))
	assert.equal(x.enemies.find((z) => z.uid === e.uid)!.damage, 3)
	assert.ok(x.night!.flags.includes('leah_stood_by_you'))
	assert.ok(!parleyOptions(x, x.invs[0]).some((o) => o.code === VALE.leah))
	x = read(runSteps(x, { k: 'valeCodex', inv: 0, n: 4 }))
	assert.equal(x.invs[0].clues, i.clues + 1)
	x.night!.traps = []
	x = read(runSteps(x, { k: 'valeCodex', inv: 0, n: 7 }))
	if (x.prompt?.kind === 'choose') x = read(apply(x, { t: 'choose', id: x.prompt.options[0].id }))
	assert.equal(x.night!.traps.length, 1)
	x = read(runSteps(x, { k: 'valeCodex', inv: 0, n: 6 }))
	assert.ok(x.night!.cancelDraw)
	// Dr. Rosa Marquez (codex Θ): 2 barriers at your location after you discover its last clue
	const r = structuredClone(g)
	r.night!.barriers = {}
	const l = r.locs.find((l) => l.id === r.invs[0].loc)!
	l.clues = 1
	x = read(runSteps(r, { k: 'discoverHere', inv: 0, n: 1 }))
	for (let k = 0; k < 2 && x.prompt?.kind === 'choose'; k++) x = read(apply(x, { t: 'choose', id: x.prompt.options[0].id }))
	assert.equal(barriersAt(x, l.id), 2)
})

test('The Longest Night: Endless Night, Incursion, Frozen in Fear, Dissonant Voices, Hunting Shadow, Fire! at The Farmhouse', () => {
	const g = clear(mk())
	reveal(g)
	const i = g.invs[0]
	g.agenda.doom = 2
	// Endless Night: remove 1 doom / 2 damage to The Captives / 3 direct damage and horror
	let x = read(runSteps(g, { k: 'revealEnc', inv: 0, code: NIGHT.endless }))
	x = read(apply(x, { t: 'choose', id: 'captives' }))
	assert.equal(x.night!.captives, 2)
	x = read(runSteps(g, { k: 'revealEnc', inv: 0, code: NIGHT.endless }))
	x = read(apply(x, { t: 'choose', id: 'doom' }))
	assert.equal(x.agenda.doom, 1)
	// Incursion: X = half the doom in play; the Mutated enemy nearest to The Farmhouse rushes in
	const inc = structuredClone(g)
	inc.agenda.doom = 6
	inc.invs[0].loc = spot(inc, 'far west', false).id
	addEnemy(inc, NIGHT.capra, spot(inc, 'north', false), { exhausted: true })
	x = read(runSteps(inc, { k: 'revealEnc', inv: 0, code: NIGHT.incursion }))
	assert.equal(x.test?.diff, 3)
	x = testWith(x, 'auto_fail')
	// the Capra Hybrid readies, patrols into The Farmhouse and mauls The Captives (1 damage + 2 horror as damage)
	assert.equal(x.night!.captives, 3)
	// Frozen in Fear: the first move each round costs an extra action
	const fz = structuredClone(g)
	fz.invs[0].threat.push({ uid: fz.uid++, code: NIGHT.frozen, owner: 0, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0, enc: true })
	fz.invs[0].actions = 3
	x = apply(fz, { t: 'move', loc: connected(fz, i.loc!)[0] })
	x = read(x)
	assert.equal(x.invs[0].actions, 1)
	// Dissonant Voices: no assets or events; discarded at the end of the round
	const dv = structuredClone(g)
	dv.invs[0].threat.push({ uid: dv.uid++, code: NIGHT.voices, owner: 0, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0, enc: true })
	dv.invs[0].resources = 20
	const card = dv.invs[0].hand.find((c) => ['asset', 'event'].includes(PCARDS[c.code]?.type))
	if (card) assert.ok(!playable(dv, dv.invs[0], card).ok)
	x = read(runSteps(dv, { k: 'nightRoundEnds' }))
	assert.ok(!x.invs[0].threat.some((t) => t.code === NIGHT.voices))
	// Hunting Shadow: spend 1 clue or take 2 damage
	x = read(runSteps(g, { k: 'revealEnc', inv: 0, code: '01135' }))
	x = read(apply(x, { t: 'choose', id: 'clue' }))
	assert.equal(x.invs[0].clues, i.clues - 1)
	// Fire! at The Farmhouse burns The Captives at the end of the round
	const fire = structuredClone(g)
	fire.night!.attached.push({ uid: fire.uid++, code: NIGHT.fire, loc: farmhouse(fire)!.id })
	fire.invs[0].loc = spot(fire, 'far west', false).id
	x = read(runSteps(fire, { k: 'nightRoundEnds' }))
	assert.equal(x.night!.captives, 1)
})

test('The Longest Night: a defeated investigator is devoured (killed); with no survivors the campaign is lost', () => {
	const g = clear(mk())
	g.invs[0].damage = g.invs[0].hp
	const x = read(runSteps(g, { k: 'checkDefeat' }))
	assert.ok(x.over)
	assert.equal(x.over!.resolution, 'R3')
	assert.ok(x.over!.log!.some((l) => l === `#killed:${g.invs[0].code}`))
	assert.ok(x.over!.log!.includes('#lost_the_campaign'))
	assert.ok(x.over!.log!.includes('#dr_marquez_has_a_plan'))
})

for (const players of [1, 2, 3, 4]) {
	test(`bot plays The Longest Night with ${players} investigator${players > 1 ? 's' : ''}`, () => {
		for (let seed = 1; seed <= 5; seed++) {
			const r = rand(seed * 13 + players)
			const invs = Array.from({ length: players }, (_, k) => INVESTIGATORS[(seed * 7 + k * 13) % INVESTIGATORS.length])
			let g: Game = newGame({
				investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[seed % 6], seed) })),
				difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[seed % 4],
				seed,
				scenario: 'the_longest_night',
				vale: { rel: { leah: 3, judith: 3, theo: 3 }, added: ['tablet'], day: 2, flags: seed % 2 ? ['leah_shared_a_dance', 'judith_shared_a_dance', 'theo_shared_a_dance', 'the_bear_was_wounded'] : [] },
				startResources: seed % 3 ? 0 : 2,
			})
			let moves = 0
			while (!g.over && moves < 8000) {
				assert.ok(g.prompt, `stuck without a prompt (round ${g.round}, ${g.phase}) ${JSON.stringify(g.steps.slice(0, 3))}`)
				g = apply(g, botMove(g, r))
				moves++
			}
			assert.ok(g.over, `seed ${seed} did not finish`)
			assert.ok(['R1', 'R2', 'R3'].includes(g.over!.resolution))
			for (const i of g.invs) assert.ok(i.resources >= 0 && i.clues >= 0)
		}
	})
}

test('bot survives The Longest Night to dawn (sturdy investigators)', () => {
	let dawn = 0
	for (let seed = 1; seed <= 6; seed++) {
		const r = rand(seed * 31)
		let g = mk({ players: 1 + (seed % 3), seed, flags: ['leah_shared_a_dance', 'river_shared_a_dance', 'simeon_shared_a_dance', 'william_shared_a_dance', 'gideon_shared_a_dance'] })
		for (const i of g.invs) (i.hp = 60), (i.san = 60)
		// late in the night already: dawn is two mythos phases away
		g.agenda.doom = 8
		let moves = 0
		while (!g.over && moves < 12000) {
			assert.ok(g.prompt, `stuck without a prompt (round ${g.round}, ${g.phase}) ${JSON.stringify(g.steps.slice(0, 3))}`)
			// never resign
			const m = botMove(g, r)
			g = apply(g, m.t === 'loc' && m.what === 'resign' ? { t: 'endTurn' } : m)
			moves++
		}
		assert.ok(g.over, `seed ${seed} did not finish`)
		if (['R1', 'R2'].includes(g.over!.resolution)) dawn++
	}
	assert.ok(dawn > 0, 'no game reached dawn')
})
