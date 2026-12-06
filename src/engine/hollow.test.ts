// The Twisted Hollow (The Feast of Hemlock Vale, Night 1): the Woods deck, darkness, the pursuit area, the Vale
// Lantern, codex Σ (the bear), act 2b's diagram and the way back to the Vale.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import {
	apply,
	connected,
	enemyHp,
	engagedWith,
	HOLLOW,
	HOLLOW_DIAGRAM,
	isDark,
	locAbilities,
	locAt,
	newGame,
	pursuitBest,
	shroud,
	skillValue,
	tokenValue,
	weaknessPool,
	type Enemy,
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
const roland = INVESTIGATORS.find((c) => c.name === 'Roland Banks')!

interface Opts {
	players?: number
	choice?: 'truth' | 'lie'
	seed?: number
	rel?: Record<string, number>
	trauma?: { physical: number; mental: number }[]
	difficulty?: 'easy' | 'standard' | 'hard' | 'expert'
}
function fresh(o: Opts = {}): Game {
	const players = o.players ?? 1
	const invs = Array.from({ length: players }, (_, k) => INVESTIGATORS[(k * 17 + 3) % INVESTIGATORS.length])
	invs[0] = roland
	return newGame({
		investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[0], 1) })),
		difficulty: o.difficulty ?? 'standard',
		seed: o.seed ?? 4,
		scenario: 'the_twisted_hollow',
		vale: { rel: o.rel ?? {}, added: ['tablet', 'auto_fail'], why: 'work' },
		trauma: o.trauma,
	})
}
/** Set up (answer the intro, hand out the lantern and Dr. Marquez to the first investigator) until the first turn. */
function mk(o: Opts = {}): Game {
	let g = fresh(o)
	const r = rand(1)
	let n = 0
	while (!g.over && g.prompt?.kind !== 'turn' && n++ < 300) {
		const p = g.prompt!
		if (p.kind === 'choose' && p.then === 'hollowIntro') g = apply(g, { t: 'choose', id: o.choice ?? 'truth' })
		else if (p.kind === 'choose' && p.then === 'hollowGiven') g = apply(g, { t: 'choose', id: '0' })
		else g = apply(g, botMove(g, r))
	}
	return g
}
/** Answer everything but turns with the bot, until it's someone's turn. */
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
/** Continue through notices only. */
function read(g: Game): Game {
	while (g.prompt?.kind === 'notice') g = apply(g, { t: 'continue' })
	return g
}
const add = (g: Game, code: string, x: number, y: number, revealed = true) => {
	const l = { id: 'T' + g.uid++, code, revealed, clues: revealed ? 1 : 0, doom: 0, flood: 0 as const, keys: [], hiddenKeys: [], x, y }
	g.locs.push(l)
	return l
}
const foe = (g: Game, code: string, at: string | null, extra: Partial<Enemy> = {}): Enemy => ({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at, keys: [], ...extra })
const here = (g: Game, k = 0) => g.locs.find((l) => l.id === g.invs[k].loc)!
/** Make a location show another card, swapping with wherever that card is (Woods deck, table, set aside), so no card is lost. */
function become(g: Game, l: { code: string }, code: string) {
	if (l.code === code) return
	const h = g.hollow!
	const k = h.woods.indexOf(code)
	const other = g.locs.find((x) => x !== l && x.code === code)
	const aside = g.setAside.indexOf(code)
	if (k >= 0) h.woods[k] = l.code
	else if (other) other.code = l.code
	else if (aside >= 0) g.setAside[aside] = l.code
	l.code = code
}

const hasLair = (code: string) => [HOLLOW.clearing, HOLLOW.corpse, HOLLOW.den].includes(code)
/** Everyone at a revealed Lair with enough clues; the round ends; advance; answer the codex until act 2. */
function toActTwo(g0: Game, r = rand(2)): Game {
	let g = structuredClone(g0)
	const at = here(g)
	const lair = [HOLLOW.clearing, HOLLOW.corpse, HOLLOW.den].find((c) => g.hollow!.woods.includes(c) || g.locs.some((l) => l.code === c && l !== at)) ?? HOLLOW.clearing
	if (!hasLair(at.code)) become(g, at, lair)
	at.revealed = true
	for (const i of g.invs) (i.loc = at.id), (i.clues = 3)
	g = runSteps(g, { k: 'hollowRoundEnds' })
	g = read(g)
	assert.equal(g.prompt?.kind === 'choose' && g.prompt.then, 'hollowActAnswer')
	g = apply(g, { t: 'choose', id: 'yes' })
	let n = 0
	while (g.act.stage < 2 && !g.over && n++ < 200) g = apply(g, botMove(g, r))
	return g
}
/** Act 2: put the Twisted Hollow next to everyone, gather there with clues, and advance to act 2b. */
function toActThree(g0: Game, r = rand(3)): Game {
	let g = structuredClone(g0)
	const th = here(g)
	become(g, th, HOLLOW.hollow)
	th.revealed = true
	for (const i of g.invs) (i.loc = th.id), (i.clues = 2)
	g = read(runSteps(g, { k: 'hollowRoundEnds' }))
	assert.ok(g.prompt?.kind === 'choose' && g.prompt.then === 'hollowActAnswer')
	g = apply(g, { t: 'choose', id: 'yes' })
	let n = 0
	while (g.act.stage < 3 && !g.over && n++ < 200) g = apply(g, botMove(g, r))
	return g
}

test('The Twisted Hollow: telling the truth — Glimmering Meadow, the Boon lantern, a cultist token, 4 woods around', () => {
	const g = mk({ players: 2, choice: 'truth' })
	assert.equal(g.campaign, 'fhv')
	assert.equal(g.vale!.time, 'night')
	const start = here(g)
	assert.equal(start.code, HOLLOW.meadow)
	assert.ok(start.revealed)
	assert.equal(g.locs.length, 5)
	for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) assert.ok(locAt(g, start.x + dx, start.y + dy) && !locAt(g, start.x + dx, start.y + dy)!.revealed)
	// 13 Western Woods, 2 removed for 2 investigators, 4 in play
	assert.equal(g.hollow!.woods.length, 13 - 2 - 4)
	assert.ok(!g.hollow!.woods.includes(HOLLOW.hollow) && g.setAside.includes(HOLLOW.hollow))
	assert.ok(g.hollow!.lantern.boon && g.hollow!.lantern.lit && g.hollow!.lantern.owner === 0)
	assert.deepEqual(g.hollow!.allies, [{ code: HOLLOW.rosa, owner: 0 }])
	assert.ok(g.bag.includes('cultist') && g.vale!.added.includes('cultist'))
	assert.ok(g.hollow!.notes.includes('mother_rachel_showed_the_way'))
	assert.equal(g.hollow!.dark, 1)
	assert.equal(g.encDeck.length + g.encDiscard.length, 28)
	assert.ok(!g.encDeck.includes(HOLLOW.ursine))
	assert.deepEqual(g.hollow!.aside, [HOLLOW.bertie])
})

test('The Twisted Hollow: lying — a random Western Woods start, the faint lantern, an elder thing token, the Meadow in the Woods deck', () => {
	const g = mk({ players: 3, choice: 'lie' })
	const start = here(g)
	assert.notEqual(start.code, HOLLOW.meadow)
	assert.ok(start.revealed)
	assert.ok(g.hollow!.woods.includes(HOLLOW.meadow) || g.locs.some((l) => l.code === HOLLOW.meadow && !l.revealed))
	// 13 - 1 removed (3 investigators) - 1 start + the Meadow - 4 around
	assert.equal(g.hollow!.woods.length, 13 - 1 - 1 + 1 - 4)
	assert.ok(!g.hollow!.lantern.boon)
	assert.ok(g.bag.includes('elder_thing'))
	assert.ok(g.hollow!.notes.includes('lost_the_path'))
})

test('The Twisted Hollow: investigators start with damage and horror equal to their trauma; Theo and Judith wait at Relationship 2+', () => {
	const g = mk({ players: 2, trauma: [{ physical: 2, mental: 1 }, { physical: 0, mental: 3 }], rel: { theo: 2, judith: 1 } })
	assert.deepEqual([g.invs[0].damage, g.invs[0].horror, g.invs[1].damage, g.invs[1].horror], [2, 1, 0, 3])
	assert.ok(g.hollow!.aside.includes(HOLLOW.theo) && !g.hollow!.aside.includes(HOLLOW.judith))
	assert.equal(g.invs[0].physical, 0, 'old trauma is not counted again')
})

test('The Twisted Hollow: Dark — unrevealed locations are Dark; the Boon lantern lights its location and each connecting one', () => {
	let g = mk({ players: 1, choice: 'truth' })
	const start = here(g)
	const up = locAt(g, start.x, start.y - 1)!
	assert.ok(!isDark(g, start) && !isDark(g, up), 'lit by the Boon lantern')
	g = structuredClone(g)
	const far = add(g, HOLLOW.grove, start.x, start.y - 2)
	assert.ok(isDark(g, far))
	g.hollow!.lantern.boon = false
	assert.ok(!isDark(g, here(g)) && isDark(g, locAt(g, start.x, start.y - 1)!), 'the faint lantern lights only its location')
	g.hollow!.lantern.lit = false
	assert.ok(isDark(g, here(g)))
	// Mushroom Grove: +2 shroud while it is not Dark
	far.x = start.x + 1
	far.y = start.y + 1
	g.hollow!.lantern = { boon: true, lit: true, owner: 0, loc: null, exhausted: false }
	g.invs[0].loc = far.id
	assert.equal(shroud(g, far), 2 + 2)
	g.hollow!.lantern.lit = false
	assert.equal(shroud(g, far), 2)
})

test('The Twisted Hollow: revealing a location grows the woods around it (Deepening Dark) and resolves its forced effect', () => {
	let g = mk({ players: 1 })
	g = structuredClone(g)
	const start = here(g)
	const up = locAt(g, start.x, start.y - 1)!
	become(g, up, HOLLOW.corpse)
	g.hollow!.lantern.boon = false // the faint lantern can't cancel forced effects
	const before = g.locs.length
	const deck = g.hollow!.woods.length
	g = apply(g, { t: 'move', loc: up.id })
	g = read(g)
	const u = g.locs.find((l) => l.id === up.id)!
	assert.ok(u.revealed)
	assert.equal(g.locs.length, before + 3, 'three new spaces around it (the fourth is where you came from)')
	assert.equal(g.hollow!.woods.length, deck - 3)
	if (g.prompt?.kind === 'assign') g = apply(g, { t: 'assign', target: 'inv', kind: 'horror' })
	assert.equal(g.invs[0].horror, 1, 'Corpse Grove: take 1 horror')
})

test('The Twisted Hollow: the Boon lantern can let you ignore a revealed location’s forced effect', () => {
	let g = mk({ players: 1 })
	g = structuredClone(g)
	const start = here(g)
	const up = locAt(g, start.x, start.y - 1)!
	become(g, up, HOLLOW.corpse)
	g = read(apply(g, { t: 'move', loc: up.id }))
	assert.ok(g.prompt?.kind === 'choose' && g.prompt.then === 'hollowLanternIgnore')
	g = apply(g, { t: 'choose', id: 'ignore' })
	g = toTurn(g)
	assert.equal(g.invs[0].horror, 0)
	assert.ok(g.hollow!.lantern.exhausted)
})

test('The Twisted Hollow: Bear Den spawns the highest-fight enemy in pursuit engaged with you', () => {
	let g = mk({ players: 1 })
	g = structuredClone(g)
	g.hollow!.lantern.boon = false
	const up = locAt(g, here(g).x, here(g).y - 1)!
	become(g, up, HOLLOW.den)
	g.hollow!.pursuit.push(foe(g, HOLLOW.poison, null), foe(g, HOLLOW.lichen, null))
	g = read(apply(g, { t: 'move', loc: up.id }))
	const e = g.enemies.find((x) => x.code === HOLLOW.lichen)
	assert.ok(e && e.engaged === 0 && e.loc === up.id, 'Corpse Lichen (fight 4) finds you')
	assert.equal(g.hollow!.pursuit.length, 1)
})

test('The Twisted Hollow: during act 1 enemies go to the pursuit area; the Forest Watcher spawns at an empty location with 1 doom', () => {
	let g = mk({ players: 1 })
	g = runSteps(g, { k: 'revealEnc', inv: 0, code: HOLLOW.stalking })
	g = toTurn(g)
	assert.equal(g.hollow!.pursuit.length, 1)
	assert.ok(!g.enemies.some((e) => e.code === HOLLOW.stalking))
	g = runSteps(g, { k: 'revealEnc', inv: 0, code: HOLLOW.watcher })
	g = read(g)
	if (g.prompt?.kind === 'choose' && g.prompt.then === 'hollowWatcherAt') g = apply(g, { t: 'choose', id: g.prompt.options[0].id })
	const w = g.enemies.find((e) => e.code === HOLLOW.watcher)!
	assert.ok(w && w.loc !== g.invs[0].loc && w.doom === 1)
})

test('The Twisted Hollow: chaos tokens — skull is the darkness level; a failed tablet spawns the highest evade in pursuit at your location', () => {
	let g = mk({ players: 1 })
	g = structuredClone(g)
	g.hollow!.dark = 3
	assert.equal(tokenValue(g, 'skull', g.invs[0]).v, -3)
	assert.equal(tokenValue(g, 'cultist', g.invs[0]).v, -1)
	g.difficulty = 'hard'
	assert.equal(tokenValue(g, 'skull', g.invs[0]).v, -6)
	g.difficulty = 'standard'
	g.hollow!.pursuit.push(foe(g, HOLLOW.poison, null), foe(g, HOLLOW.stag, null))
	assert.equal(pursuitBest(g, 'evade')!.code, HOLLOW.stag)
	g = runSteps(g, { k: 'hollowSpawnBest', by: 'evade', inv: 0 })
	assert.ok(g.enemies.some((e) => e.code === HOLLOW.stag && e.loc === g.invs[0].loc))
	// cultist heals 1 damage
	g = structuredClone(g)
	g.invs[0].damage = 2
	g = runSteps(g, { k: 'hollowHeal', inv: 0, dmg: 1 })
	assert.equal(g.invs[0].damage, 1)
})

test('The Twisted Hollow: Deepening Dark — at the end of the investigation phase, an investigator in the Dark takes 1 horror or draws from pursuit', () => {
	let g = mk({ players: 1 })
	g = structuredClone(g)
	g.hollow!.lantern.lit = false
	g.hollow!.pursuit.push(foe(g, HOLLOW.stalking, null))
	g = read(runSteps(g, { k: 'hollowInvEnds' }))
	assert.ok(g.prompt?.kind === 'choose' && g.prompt.then === 'hollowDarkPick')
	const draw = read(apply(g, { t: 'choose', id: 'draw' }))
	assert.ok(draw.enemies.some((e) => e.code === HOLLOW.stalking && e.engaged === 0))
	let hor = apply(g, { t: 'choose', id: 'horror' })
	if (hor.prompt?.kind === 'assign') hor = apply(hor, { t: 'assign', target: 'inv', kind: 'horror' })
	assert.equal(hor.invs[0].horror, 1)
	// in the light: nothing happens
	const lit = runSteps(mk({ players: 1 }), { k: 'hollowInvEnds' })
	assert.equal(lit.prompt?.kind, 'turn')
})

test('The Twisted Hollow: Gathering Darkness — darkness rises, the unexplored woods sink back, empty clearings go dark, enemies withdraw', () => {
	let g = mk({ players: 1 })
	g = structuredClone(g)
	const start = here(g)
	// an explored, empty, Dark clearing two steps away, with an enemy on an unrevealed space
	const far = add(g, HOLLOW.path, start.x + 2, start.y)
	const right = locAt(g, start.x + 1, start.y)!
	g.enemies.push(foe(g, HOLLOW.poison, far.id))
	g.agenda.doom = 3
	const deck = g.hollow!.woods.length
	g = read(runSteps(g, { k: 'advanceAgenda' }))
	assert.equal(g.hollow!.dark, 2)
	assert.equal(g.agenda.doom, 0)
	assert.equal(g.agenda.stage, 1, 'flips back to 1a')
	assert.ok(g.hollow!.pursuit.some((e) => e.code === HOLLOW.poison), 'the enemy withdrew into pursuit')
	// the unrevealed spaces next to you are lit by the Boon lantern, so they stay
	assert.ok(g.locs.some((l) => l.id === right.id))
	const f = g.locs.find((l) => l.id === far.id)
	assert.ok(!f || !f.revealed, 'the empty Dark clearing went dark')
	assert.ok(g.hollow!.woods.length <= deck + 1)
	// the lantern bearer tests willpower against the darkness level
	assert.ok(g.test?.label.includes('lantern') || g.log.some((l) => l.includes('Gathering Darkness')))
})

test('The Twisted Hollow: darkness 6 — everyone is defeated and suffers 1 physical trauma', () => {
	let g = mk({ players: 2 })
	g = structuredClone(g)
	g.hollow!.dark = 5
	g = runSteps(g, { k: 'advanceAgenda' })
	while (g.prompt && !g.over) g = apply(g, botMove(g, rand(1)))
	assert.ok(g.over)
	assert.equal(g.over!.resolution, 'no_resolution')
	assert.ok(g.invs.every((i) => i.defeated && i.physical >= 1))
	assert.ok(g.over!.log!.includes('Bertie was lost in the woods.'))
})

test('The Twisted Hollow: act 1 — everyone at a Lair with 3 clues each meets the bear (codex Σ); the Twisted Hollow goes to the bottom of the Woods deck', () => {
	let g = mk({ players: 1 })
	g = toActTwo(g)
	assert.equal(g.act.stage, 2)
	const bear = g.enemies.find((e) => e.code === HOLLOW.ursine)!
	assert.ok(bear && bear.exhausted && bear.damage === 1 && bear.loc === g.invs[0].loc)
	assert.equal(enemyHp(g, bear), 5 + 2)
	assert.ok(g.hollow!.used.includes('sigma'))
	assert.ok(g.hollow!.woods.slice(-4).includes(HOLLOW.hollow), 'in the bottom 4')
	assert.ok(!g.setAside.includes(HOLLOW.hollow))
	// no Theo or Judith: the bravest suffers trauma and Mother Rachel intervenes
	assert.ok(g.invs[0].physical + g.invs[0].mental === 1)
	assert.ok(g.hollow!.notes.includes('mother_rachel_intervened'))
	assert.equal(g.invs[0].clues, 0)
})

test('The Twisted Hollow: codex Σ — Judith Park comes to your aid instead (2 damage on her, a note, and her extra fight action)', () => {
	let g = mk({ players: 1, rel: { judith: 2 } })
	let r = rand(5)
	g = structuredClone(g)
	const at = here(g)
	become(g, at, HOLLOW.den)
	g.invs[0].clues = 3
	g = read(runSteps(g, { k: 'hollowRoundEnds' }))
	g = apply(g, { t: 'choose', id: 'yes' })
	let n = 0
	while (!(g.prompt?.kind === 'choose' && g.prompt.then === 'hollowRescue') && n++ < 50) g = apply(g, botMove(g, r))
	g = apply(g, { t: 'choose', id: HOLLOW.judith })
	while (g.act.stage < 2 && n++ < 200) g = apply(g, botMove(g, r))
	assert.ok(g.hollow!.allies.some((a) => a.code === HOLLOW.judith && a.owner === 0))
	assert.deepEqual(g.hollow!.hurt[HOLLOW.judith], { d: 2, h: 0 })
	assert.ok(g.hollow!.notes.includes('judith_saved_your_ass'))
	assert.equal(g.invs[0].physical + g.invs[0].mental, 0)
	// Judith: an additional action, fight only
	g = toTurn(g, r)
	g = structuredClone(g)
	g.invs[0].actions = 0
	const e = foe(g, HOLLOW.poison, g.invs[0].loc, { engaged: 0 })
	g.enemies.push(e)
	assert.equal(apply(g, { t: 'draw' }), g, 'no action left to draw')
	const f = apply(g, { t: 'fight', enemy: e.uid })
	assert.notEqual(f, g)
	assert.ok(f.hollow!.extra[0].includes('fight'))
})

test('The Twisted Hollow: act 2b — all at the Twisted Hollow with 2 clues each; the woods are laid out by the diagram; Bertie joins; the bear returns', () => {
	for (const players of [1, 2, 3, 4]) {
		let g = toActTwo(mk({ players }))
		g = toActThree(g)
		assert.equal(g.act.stage, 3)
		assert.equal(g.agenda.stage, 2)
		const th = g.locs.find((l) => l.code === HOLLOW.hollow)!
		const want = HOLLOW_DIAGRAM[players <= 2 ? 'small' : 'big']
		assert.equal(want.length, players <= 2 ? 12 : 13)
		assert.equal(g.locs.length, 1 + want.length, `${players} investigators: the diagram is full`)
		assert.equal(g.hollow!.woods.length, 0, 'every Western Woods is on the table')
		for (const [dx, dy] of want) assert.ok(locAt(g, th.x + dx, th.y + dy) && !locAt(g, th.x + dx, th.y + dy)!.revealed)
		assert.equal(g.locs.filter((l) => l.code === HOLLOW.meadow).length, 1, 'Glimmering Meadow is out there somewhere')
		assert.ok(g.hollow!.allies.some((a) => a.code === HOLLOW.bertie))
		const bear = g.enemies.find((e) => e.code === HOLLOW.ursine)
		assert.ok(bear && bear.damage === 0 && bear.loc === th.id)
	}
})

test('The Twisted Hollow: the Ursine Hybrid cannot die in act 2 — it heals and retreats into pursuit', () => {
	let g = toTurn(toActTwo(mk({ players: 1 })))
	g = structuredClone(g)
	const bear = g.enemies.find((e) => e.code === HOLLOW.ursine)!
	g = runSteps(g, { k: 'hitEnemy', inv: 0, enemy: bear.uid, n: 99 })
	assert.ok(!g.enemies.some((e) => e.code === HOLLOW.ursine))
	const p = g.hollow!.pursuit.find((e) => e.code === HOLLOW.ursine)!
	assert.ok(p && p.damage === 0)
	assert.ok(!g.victory.includes(HOLLOW.ursine))
})

test('The Twisted Hollow: resigning at Glimmering Meadow on the way back with Bertie (R1, +1 bonus XP twice)', () => {
	let g = toTurn(toActThree(toActTwo(mk({ players: 1 }))))
	g = structuredClone(g)
	const m = g.locs.find((l) => l.code === HOLLOW.meadow)!
	m.revealed = true
	g.invs[0].loc = m.id
	for (const e of g.enemies) (e.engaged = null), (e.loc = null)
	g.enemies = []
	const ab = locAbilities(g, g.invs[0]).find((a) => a.what === 'resign')
	assert.ok(ab)
	g = apply(g, { t: 'loc', loc: m.id, what: 'resign' })
	g = toTurn(g)
	assert.ok(g.over)
	assert.equal(g.over!.resolution, 'R1')
	assert.ok(g.over!.log!.includes('Bertie was rescued.'))
	assert.equal(g.over!.bonusXp, 2)
	assert.ok(g.over!.log!.includes('#bertie_was_rescued'))
})

test('The Twisted Hollow: The Hungering Forest — at darkness 6 on the way back, R2', () => {
	let g = toTurn(toActThree(toActTwo(mk({ players: 2 }))))
	g = structuredClone(g)
	g.hollow!.dark = 5
	g = runSteps(g, { k: 'advanceAgenda' })
	while (g.prompt && !g.over) g = apply(g, botMove(g, rand(1)))
	assert.equal(g.over?.resolution, 'R2')
	assert.ok(g.over!.log!.includes('Bertie was lost in the woods.'))
})

test('The Twisted Hollow: The Hungering Forest — otherwise each player spawns an enemy from pursuit at the nearest Dark location', () => {
	let g = toTurn(toActThree(toActTwo(mk({ players: 1 }))))
	g = structuredClone(g)
	g.hollow!.pursuit.push(foe(g, HOLLOW.poison, null))
	const n = g.enemies.length
	g = read(runSteps(g, { k: 'advanceAgenda' }))
	assert.ok(g.prompt?.kind === 'choose' && g.prompt.then === 'hollowPursuitPick')
	g = read(apply(g, { t: 'choose', id: g.prompt.options[0].id }))
	assert.equal(g.enemies.length, n + 1)
	const e = g.enemies.find((x) => x.code === HOLLOW.poison)!
	assert.ok(isDark(g, g.locs.find((l) => l.id === e.loc)!) || e.loc === g.invs[0].loc)
	assert.equal(g.hollow!.dark, 2)
})

test('The Twisted Hollow: Stalking Hybrid — health is the darkness level, it only hunts the lantern bearer, and knocks the lantern out', () => {
	let g = mk({ players: 2 })
	g = structuredClone(g)
	g.hollow!.dark = 3
	const e = foe(g, HOLLOW.stalking, g.invs[1].loc)
	g.enemies.push(e)
	assert.equal(enemyHp(g, e), 3)
	// both investigators are here: it engages the one with the lantern (investigator 0)
	g = runSteps(g, { k: 'enemyMoves' })
	const s = g.enemies.find((x) => x.uid === e.uid)!
	assert.equal(s.engaged, 0)
	g = read(runSteps(g, { k: 'attack', enemy: e.uid, inv: 0, exhaust: true }))
	let n = 0
	while (g.prompt?.kind === 'assign' && n++ < 5) g = apply(g, { t: 'assign', target: 'inv', kind: g.prompt.damage > 0 ? 'damage' : 'horror' })
	g = toTurn(g)
	assert.ok(!g.hollow!.lantern.lit && g.hollow!.lantern.owner == null)
	assert.equal(g.hollow!.lantern.loc, g.invs[0].loc)
	// anyone there can pick it up again
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'lanternTake'))
})

test('The Twisted Hollow: Black Amanita (Night) is Massive — engaged with everyone at its location, attacking each in the enemy phase', () => {
	let g = mk({ players: 2 })
	g = structuredClone(g)
	const at = g.invs[0].loc!
	const e = foe(g, HOLLOW.amanita, at)
	g.enemies.push(e)
	assert.ok(engagedWith(g, e, g.invs[0]) && engagedWith(g, e, g.invs[1]))
	g = runSteps(g, { k: 'enemyAttacks' }, { k: 'hollowEnemyEnds' })
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && n++ < 20) g = apply(g, botMove(g, rand(n)))
	assert.ok(g.log.filter((l) => l.startsWith('Black Amanita attacks')).length >= 2)
	assert.ok(g.enemies.find((x) => x.uid === e.uid)!.exhausted)
})

test('The Twisted Hollow: Forest Watcher (Night) is Elusive — after it is attacked it slips away and exhausts', () => {
	let g = mk({ players: 1 })
	g = structuredClone(g)
	const e = foe(g, HOLLOW.watcher, g.invs[0].loc)
	g.enemies.push(e)
	g = runSteps(g, { k: 'hollowElusive', enemy: e.uid })
	const w = g.enemies.find((x) => x.uid === e.uid)!
	assert.ok(w.exhausted && w.loc !== g.invs[0].loc && connected(g, g.invs[0].loc!).includes(w.loc!))
})

test('The Twisted Hollow: Deep Shadows and Lurking Fear are 2 harder in the Dark', () => {
	let g = mk({ players: 1 })
	g = structuredClone(g)
	g.hollow!.lantern.lit = false
	g = read(runSteps(g, { k: 'revealEnc', inv: 0, code: HOLLOW.shadows }))
	assert.equal(g.test?.diff, 5)
	let l = read(runSteps(mk({ players: 1 }), { k: 'revealEnc', inv: 0, code: HOLLOW.fear }))
	assert.equal(l.test?.diff, 3, 'in the lantern light')
	void l
})

test('The Twisted Hollow: Psychotropic Spores — 1 direct horror the first time you draw each round', () => {
	let g = mk({ players: 1 })
	g = toTurn(read(runSteps(g, { k: 'revealEnc', inv: 0, code: HOLLOW.spores })))
	assert.ok(g.invs[0].threat.some((t) => t.code === HOLLOW.spores))
	const h0 = g.invs[0].horror
	g = toTurn(apply(g, { t: 'draw' }))
	assert.equal(g.invs[0].horror, h0 + 1)
	g = toTurn(apply(g, { t: 'draw' }))
	assert.equal(g.invs[0].horror, h0 + 1, 'only the first draw each round')
})

test('The Twisted Hollow: Dr. Rosa Marquez gives +1 intellect and +1 agility', () => {
	const g = mk({ players: 1 })
	const base = INVESTIGATORS.find((c) => c.code === g.invs[0].code)!.skills!
	assert.equal(skillValue(g, g.invs[0], 'i'), base.i + 1)
	assert.equal(skillValue(g, g.invs[0], 'a'), base.a + 1)
})

test('The Twisted Hollow: the Woods deck never runs the map into a lonely location (it slides next to the others)', () => {
	let g = mk({ players: 1 })
	g = structuredClone(g)
	const lonely = add(g, HOLLOW.path, 9, 9, false)
	g = read(runSteps(g, { k: 'hollowGather' }))
	const l = g.locs.find((x) => x.id === lonely.id)
	if (l) assert.ok(g.locs.some((o) => o !== l && Math.abs(o.x - l.x) + Math.abs(o.y - l.y) === 1))
})

for (const players of [1, 2, 3, 4]) {
	test(`bot plays The Twisted Hollow with ${players} investigator${players > 1 ? 's' : ''} (from the start, from act 2 and from act 2b)`, () => {
		for (let seed = 1; seed <= 4; seed++) {
			for (const from of [1, 2, 3]) {
				const r = rand(seed * 13 + players + from)
				const invs = Array.from({ length: players }, (_, k) => INVESTIGATORS[(seed * 7 + k * 13) % INVESTIGATORS.length])
				let g: Game = newGame({
					investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[seed % 6], seed) })),
					difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[seed % 4],
					seed,
					scenario: 'the_twisted_hollow',
					vale: { rel: { theo: seed % 2 ? 2 : 0, judith: seed % 3 ? 0 : 2 }, added: ['tablet'] },
					trauma: invs.map((_, k) => ({ physical: k % 2, mental: seed % 2 })),
				})
				g = toTurn(g, r)
				if (from >= 2) g = toTurn(toActTwo(g, r), r)
				if (from >= 3 && !g.over) g = toTurn(toActThree(g, r), r)
				let moves = 0
				while (!g.over && moves < 8000) {
					assert.ok(g.prompt, `stuck without a prompt (round ${g.round}, ${g.phase}) ${JSON.stringify(g.steps.slice(0, 3))}`)
					g = apply(g, botMove(g, r))
					moves++
				}
				assert.ok(g.over, `seed ${seed} from act ${from} did not finish`)
				assert.ok(['R1', 'R2', 'no_resolution'].includes(g.over!.resolution))
				for (const i of g.invs) assert.ok(i.resources >= 0 && i.clues >= 0)
				assert.ok(g.hollow!.dark <= 6)
			}
		}
	})
}
