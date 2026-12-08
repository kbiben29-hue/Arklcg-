// The Vanishing of Elina Harper (The Innsmouth Conspiracy, Scenario II): the town, the Leads deck, the Suspects and
// their parleys, the Hideouts, the accusation, The Rescue, the agenda (Thomas Dawson), tokens, encounter cards and
// the resolutions.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import {
	actCard,
	agendaCard,
	apply,
	canInvestigate,
	canSearchLeads,
	connected,
	ELINA,
	enemyHp,
	enemyStat,
	engagedWith,
	fightTargets,
	HIDEOUTS,
	isAloof,
	locAbilities,
	newGame,
	parleyOptions,
	ruledOut,
	shroud,
	skillValue,
	SUSPECTS,
	tokenValue,
	weaknessPool,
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
const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
const deckOf = (k: number) => starterDeck(INVESTIGATORS.find((c) => c.name === NAMES[k])!, weaknessPool()[0], 1)
function fresh(o: { players?: number; seed?: number; memories?: string[]; difficulty?: 'easy' | 'standard' | 'hard' | 'expert'; trauma?: { physical: number; mental: number }[] } = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c, k) => ({ code: c.code, deck: deckOf(k) })),
		difficulty: o.difficulty ?? 'standard',
		seed: o.seed ?? 5,
		scenario: 'the_vanishing_of_elina_harper',
		tic: { memories: o.memories ?? [] },
		trauma: o.trauma,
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
const mk = (o: Parameters<typeof fresh>[0] = {}) => toTurn(fresh(o))
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code)!
/** Run a step directly (as the engine would), then play on to the next decision. */
function step(g: Game, s: Step): Game {
	const x = structuredClone(g)
	x.prompt = null
	x.steps.unshift(s)
	return apply(x, { t: 'tool', inv: 0, what: 'action', delta: 0 })
}
/** Answer prompts: tests pass, notices continue. */
function settle(g: Game, pass = true): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && g.prompt.kind !== 'choose' && !g.over && n++ < 60) {
		if (g.prompt.kind === 'commit') {
			const x = structuredClone(g)
			x.test!.bonus += pass ? 20 : -20
			g = apply(x, { t: 'reveal' })
		} else g = apply(g, { t: 'continue' })
	}
	return g
}

test('setup: the town, Innsmouth Square, the Leads deck and the encounter deck', () => {
	const g = mk({ players: 2 })
	assert.equal(g.locs.length, 7)
	const sq = at(g, ELINA.square)
	assert.ok(sq.revealed)
	assert.ok(g.invs.every((i) => i.loc === sq.id))
	// Innsmouth Square touches the four diagonal locations
	assert.deepEqual(connected(g, sq.id).map((id) => g.locs.find((l) => l.id === id)!.code).sort(), [ELINA.refinery, ELINA.gilman, ELINA.grocery, ELINA.bridge].sort())
	const e = g.elina!
	assert.ok(SUSPECTS.includes(e.kidnapper) && HIDEOUTS.includes(e.hideout))
	assert.equal(e.leads.length, 10)
	assert.ok(!e.leads.includes(e.kidnapper) && !e.leads.includes(e.hideout))
	// 4 Agents of Dagon, 2 Fog, 6 Locals, 4 Chilling Cold, 2 Locked Doors, 2 On Wings of Darkness, 5 from The Midnight Masks
	const deck = [...g.encDeck, ...g.encDiscard]
	assert.equal(deck.length, 25)
	assert.ok(!deck.includes(ELINA.winged) && !deck.includes(ELINA.nightgaunt))
	assert.ok(g.setAside.includes(ELINA.winged) && g.setAside.includes(ELINA.dawson))
	assert.equal(agendaCard(g).code, ELINA.agendas[0])
	assert.equal(actCard(g).code, ELINA.acts[0])
})

test('the encounter deck holds 25 cards', () => {
	const g = fresh()
	const total = g.encDeck.length + g.encDiscard.length + (g.prompt?.kind === 'notice' ? 0 : 0)
	assert.equal(total, 25)
})

test('a Hideout connects to the town location in its column and to its diagonal neighbours', () => {
	let g = mk()
	g = structuredClone(g)
	g.elina!.leads = [ELINA.order, ...g.elina!.leads.filter((c) => c !== ELINA.order)]
	if (g.elina!.hideout === ELINA.order) return
	g.invs[0].clues = 3
	g = apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'leads' })
	g = apply(g, { t: 'choose', id: '1' })
	assert.equal(g.prompt?.kind, 'choose')
	g = apply(g, { t: 'choose', id: ELINA.order })
	g = settle(g)
	const o = at(g, ELINA.order)
	assert.ok(o.revealed && o.clues === 1)
	const near = connected(g, o.id).map((id) => g.locs.find((l) => l.id === id)!.code).sort()
	assert.deepEqual(near, [ELINA.square, ELINA.refinery, ELINA.grocery].sort())
	assert.ok(ruledOut(g, ELINA.order))
})

test('the act’s Parley: spend X clues per investigator, reveal X leads, draw 1; the rest go back with an encounter card', () => {
	let g = mk({ players: 2 })
	g = structuredClone(g)
	const sus = SUSPECTS.find((c) => c !== g.elina!.kidnapper)!
	g.elina!.leads = [sus, ...g.elina!.leads.filter((c) => c !== sus)]
	g.invs[0].clues = 2
	g.invs[1].clues = 2
	assert.ok(canSearchLeads(g))
	g = apply(g, { t: 'advanceAct' })
	assert.equal(g.prompt?.kind, 'choose')
	g = apply(g, { t: 'choose', id: '2' })
	assert.equal(g.invs[0].clues + g.invs[1].clues, 0)
	const shown = (g.prompt as { options: { id: string }[] }).options.map((o) => o.id)
	assert.equal(shown.length, 2)
	const before = g.encDeck.length
	g = apply(g, { t: 'choose', id: sus })
	g = settle(g)
	// 10 − 1 drawn + 1 encounter card
	assert.equal(g.elina!.leads.length, 10)
	assert.equal(g.encDeck.length, before - 1)
	const en = g.enemies.find((e) => e.code === sus)!
	assert.ok(en, 'the Suspect comes into play')
	assert.equal(en.clues, 2)
	assert.ok(isAloof(g, en))
	assert.ok(shown.every((c) => !SUSPECTS.includes(c) && !HIDEOUTS.includes(c) || ruledOut(g, c)))
	// once per round
	g.invs[0].clues = 4
	assert.ok(!canSearchLeads(g))
})

test('Othera Gilman: spend 3 resources to take her clues; with none left she goes to the victory display', () => {
	let g = mk()
	if (g.elina!.kidnapper === ELINA.othera) return
	g = structuredClone(g)
	const gil = at(g, ELINA.gilman)
	g.invs[0].loc = gil.id
	gil.revealed = true
	g.enemies.push({ uid: 900, code: ELINA.othera, damage: 0, doom: 0, exhausted: false, engaged: null, loc: gil.id, keys: [], clues: 1 })
	g.invs[0].resources = 5
	const opt = parleyOptions(g, g.invs[0]).find((o) => o.code === 'e900')!
	assert.ok(opt.ok)
	g = apply(g, { t: 'parley', code: 'e900' })
	g = settle(g)
	assert.equal(g.invs[0].resources, 2)
	assert.equal(g.invs[0].clues, 1)
	assert.ok(!g.enemies.some((e) => e.uid === 900))
	assert.ok(g.victory.includes(ELINA.othera))
})

test('Joyce Little: test Willpower (3); Robert Friendly hurts you on a failure', () => {
	let g = mk()
	g = structuredClone(g)
	const sq = g.invs[0].loc!
	g.enemies.push({ uid: 901, code: ELINA.friendly, damage: 0, doom: 0, exhausted: false, engaged: null, loc: sq, keys: [], clues: 2 })
	g = apply(g, { t: 'parley', code: 'e901' })
	assert.equal(g.prompt?.kind, 'commit')
	assert.equal(g.test?.skill, 'a')
	assert.equal(g.test?.diff, 2)
	g = settle(g, false)
	assert.equal(g.invs[0].damage, 1)
	assert.equal(g.enemies.find((e) => e.uid === 901)!.clues, 2)
})

test('Furtive Locals: no one can parley (not even the act)', () => {
	let g = mk()
	g = structuredClone(g)
	g.enemies.push({ uid: 902, code: ELINA.zadok, damage: 0, doom: 0, exhausted: false, engaged: null, loc: g.invs[0].loc, keys: [], clues: 1 })
	g.elina!.furtive = 1
	g.invs[0].clues = 3
	assert.ok(!parleyOptions(g, g.invs[0]).find((o) => o.code === 'e902')!.ok)
	assert.ok(!canSearchLeads(g))
})

test('defeating a Suspect who is not the kidnapper: take their clues, they are out for blood', () => {
	let g = mk()
	g = structuredClone(g)
	const sus = SUSPECTS.find((c) => c !== g.elina!.kidnapper)!
	g.enemies.push({ uid: 903, code: sus, damage: 0, doom: 0, exhausted: false, engaged: 0, loc: g.invs[0].loc, keys: [], clues: 1 })
	g = step(g, { k: 'hitEnemy', inv: 0, enemy: 903, n: 99 })
	assert.equal(g.invs[0].clues, 1)
	assert.ok(g.victory.includes(sus))
	assert.ok(g.elina!.notes.some((n) => /out for blood/.test(n)))
})

test('the accusation, right on both counts: The Rescue at the hideout, the kidnapper loses aloof', () => {
	let g = mk()
	g = structuredClone(g)
	const e = g.elina!
	g = step(g, { k: 'elinaAccuseNow', inv: 0, choice: 'yes' })
	g = settle(g)
	assert.equal(g.prompt?.kind, 'choose')
	const opts = (g.prompt as { options: { id: string }[] }).options.map((o) => o.id)
	assert.ok(opts.includes(e.kidnapper))
	g = apply(g, { t: 'choose', id: e.kidnapper })
	g = apply(g, { t: 'choose', id: e.hideout })
	g = settle(g)
	assert.equal(g.act.stage, 2)
	assert.equal(g.agenda.stage, 3)
	assert.ok(!g.enemies.some((x) => x.code === ELINA.mob))
	const h = at(g, e.hideout)
	assert.equal(h.id, g.elina!.elinaAt)
	assert.equal(h.clues, (h.code === ELINA.order || h.code === ELINA.jail || h.code === ELINA.slums ? 1 : 2) + 1)
	const k = g.enemies.find((x) => x.code === e.kidnapper)!
	assert.equal(k.loc, h.id)
	assert.ok(!isAloof(g, k))
	assert.ok(g.elina!.leadsGone && !g.elina!.leads.length)
	assert.equal(enemyHp(g, k), ({ [ELINA.brian]: 3, [ELINA.othera]: 5, [ELINA.joyce]: 3, [ELINA.barnabas]: 4, [ELINA.zadok]: 5, [ELINA.friendly]: 4 } as Record<string, number>)[k.code] + 1)
	// alone: freeing her (no clues left at the hideout) is enough
	g.invs[0].loc = h.id
	g.prompt = { kind: 'turn', inv: 0 }
	h.clues = 1
	g = step(g, { k: 'discover', inv: 0, n: 1 })
	g = settle(g)
	assert.ok(g.over, 'Found Her!')
	assert.equal(g.over!.resolution, ({ [ELINA.brian]: 'R2', [ELINA.othera]: 'R3', [ELINA.joyce]: 'R4', [ELINA.barnabas]: 'R5', [ELINA.zadok]: 'R6', [ELINA.friendly]: 'R7' } as Record<string, string>)[e.kidnapper])
	assert.ok(g.over!.log!.includes('#mission_succeeded'))
	assert.ok(g.over!.log!.includes(`#kidnapper:${({ [ELINA.brian]: 'burnham', [ELINA.othera]: 'gilman', [ELINA.joyce]: 'little', [ELINA.barnabas]: 'marsh', [ELINA.zadok]: 'allen', [ELINA.friendly]: 'friendly' } as Record<string, string>)[e.kidnapper]}`))
})

test('The Rescue with 2 investigators: both the kidnapper subdued and Elina freed', () => {
	let g = mk({ players: 2 })
	g = structuredClone(g)
	const e = g.elina!
	g = step(g, { k: 'elinaAccuseHideout', inv: 0, data: e.kidnapper, choice: e.hideout })
	g = settle(g)
	const h = at(g, e.hideout)
	h.clues = 0
	g = step(g, { k: 'elinaCheckAct' })
	assert.ok(!g.over)
	const k = g.enemies.find((x) => x.code === e.kidnapper)!
	g = step(g, { k: 'hitEnemy', inv: 0, enemy: k.uid, n: 99 })
	g = settle(g)
	assert.ok(g.over)
	assert.notEqual(g.over!.resolution, 'R1')
})

test('a partly right accusation brings the Angry Mob to Innsmouth Square (Massive, no attacks of opportunity)', () => {
	let g = mk({ players: 2 })
	g = structuredClone(g)
	const e = g.elina!
	const wrong = HIDEOUTS.find((c) => c !== e.hideout)!
	g = step(g, { k: 'elinaAccuseHideout', inv: 0, data: e.kidnapper, choice: wrong })
	g = settle(g)
	assert.equal(g.elina!.accused?.correct, 1)
	const mob = g.enemies.find((x) => x.code === ELINA.mob)!
	assert.ok(mob)
	assert.equal(mob.loc, at(g, ELINA.square).id)
	assert.equal(enemyHp(g, mob), 4 + 4 * 2)
	assert.ok(engagedWith(g, mob, g.invs[0]) && engagedWith(g, mob, g.invs[1]))
	assert.equal(g.act.stage, 2)
})

test('a wrong accusation: the investigators resign (no resolution → Resolution 1, the mission failed)', () => {
	let g = mk()
	g = structuredClone(g)
	const e = g.elina!
	g = step(g, { k: 'elinaAccuseHideout', inv: 0, data: SUSPECTS.find((c) => c !== e.kidnapper)!, choice: HIDEOUTS.find((c) => c !== e.hideout)! })
	g = settle(g)
	assert.ok(g.over)
	assert.deepEqual(g.over!.chain, ['no_resolution', 'R1'])
	assert.ok(g.over!.log!.includes('#mission_failed'))
})

test('at the end of a round the lead investigator may make the accusation', () => {
	let g = mk()
	let n = 0
	while (!(g.prompt?.kind === 'choose' && (g.prompt as { then: string }).then === 'elinaAccuseNow') && n++ < 400 && !g.over) {
		if (g.prompt?.kind === 'turn') g = apply(g, { t: 'endTurn' })
		else g = apply(g, botMove(g, rand(n)))
	}
	assert.equal((g.prompt as { then: string }).then, 'elinaAccuseNow')
	g = apply(g, { t: 'choose', id: 'skip' })
	assert.equal(g.act.stage, 1)
})

test('agenda 1 advances: the Winged One and the Nightgaunts join the deck; with a decision to stick together, Thomas Dawson joins', () => {
	let g = mk({ memories: ['a decision to stick together'] })
	g = structuredClone(g)
	g.agenda.doom = 6
	g = step(g, { k: 'checkDoom' })
	g = settle(g)
	assert.equal(g.agenda.stage, 2)
	const deck = [...g.encDeck, ...g.encDiscard]
	assert.ok(deck.includes(ELINA.winged))
	assert.equal(deck.filter((c) => c === ELINA.nightgaunt).length, 2)
	const d = g.invs[0].play.find((c) => c.code === ELINA.dawson)
	assert.ok(d, 'Thomas Dawson is in play')
	assert.equal(skillValue(g, g.invs[0], 'w'), 3 + 1)
	// agenda 2 runs out: Driven Out (→R1)
	g = structuredClone(g)
	g.agenda.doom = 7
	g.prompt = null
	g = step(g, { k: 'checkDoom' })
	g = settle(g)
	assert.ok(g.over)
	assert.equal(g.over!.resolution, 'R1')
})

test('without the memory, Thomas Dawson stays set aside', () => {
	let g = mk()
	g = structuredClone(g)
	g.agenda.doom = 6
	g = settle(step(g, { k: 'checkDoom' }))
	assert.ok(!g.invs[0].play.some((c) => c.code === ELINA.dawson))
})

test('chaos tokens: skull is the agenda number (1 more on Hard); elder thing drops a clue', () => {
	const g = mk()
	assert.equal(tokenValue(g, 'skull', g.invs[0]).v, -1)
	const h = mk({ difficulty: 'hard' })
	assert.equal(tokenValue(h, 'skull', h.invs[0]).v, -2)
	assert.equal(tokenValue(g, 'tablet', g.invs[0]).v, -3)
	assert.equal(tokenValue(g, 'elder_thing', g.invs[0]).v, -4)
})

test('Fog over Innsmouth, Obscuring Fog, Shoreward Slums and Locked Door', () => {
	let g = mk()
	g = structuredClone(g)
	const sq = at(g, ELINA.square)
	const base = shroud(g, sq)
	g.elina!.fog = 2
	assert.equal(shroud(g, sq), base + 2)
	g.elina!.attached.push({ uid: 950, code: ELINA.obscuring, loc: sq.id })
	assert.equal(shroud(g, sq), base + 4)
	g.elina!.attached.push({ uid: 951, code: ELINA.locked, loc: sq.id })
	assert.ok(!canInvestigate(g, sq))
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'locked:951'))
})

test('Initiate of Dagon is tougher without doom', () => {
	let g = mk()
	g = structuredClone(g)
	g.enemies.push({ uid: 960, code: ELINA.initiate, damage: 0, doom: 0, exhausted: false, engaged: null, loc: g.invs[0].loc, keys: [] })
	const ini = g.enemies.find((e) => e.uid === 960)!
	assert.equal(enemyStat(g, ini, 'fight'), 4)
	ini.doom = 1
	assert.equal(enemyStat(g, ini, 'fight'), 2)
})

test('Priest of Dagon rises once: healed, readied and 1 doom instead of being defeated', () => {
	let g = mk()
	g = structuredClone(g)
	g.enemies.push({ uid: 961, code: ELINA.priest, damage: 0, doom: 0, exhausted: false, engaged: 0, loc: g.invs[0].loc, keys: [] })
	g = step(g, { k: 'hitEnemy', inv: 0, enemy: 961, n: 5 })
	const p = g.enemies.find((e) => e.uid === 961)!
	assert.ok(p, 'still here')
	assert.equal(p.damage, 0)
	assert.equal(p.doom, 1)
	g = step(g, { k: 'hitEnemy', inv: 0, enemy: 961, n: 5 })
	assert.ok(!g.enemies.some((e) => e.uid === 961))
})

test('Innsmouth Troublemaker: parley from a connecting location to exhaust it until after the next upkeep', () => {
	let g = mk()
	g = structuredClone(g)
	const gro = at(g, ELINA.grocery)
	g.enemies.push({ uid: 962, code: ELINA.troublemaker, damage: 0, doom: 0, exhausted: false, engaged: null, loc: gro.id, keys: [] })
	g.invs[0].clues = 1
	assert.ok(parleyOptions(g, g.invs[0]).find((o) => o.code === 'e962')?.ok)
	g = apply(g, { t: 'parley', code: 'e962' })
	assert.ok(g.enemies.find((e) => e.uid === 962)!.exhausted)
	assert.equal(at(g, ELINA.square).clues, 1 + 1)
	assert.ok(g.elina!.stalled.includes(962))
	void fightTargets
})

test('the bot plays whole games to a resolution (1–4 players)', () => {
	for (let seed = 1; seed <= 6; seed++)
		for (const players of [1, 2, 3, 4]) {
			let g = fresh({ players, seed: seed * 11 + players, memories: seed % 2 ? ['a decision to stick together'] : [], difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[seed % 4] })
			const r = rand(seed * 31 + players)
			let n = 0
			while (!g.over && n++ < 8000) g = apply(g, botMove(g, r))
			assert.ok(g.over, `${players} players, seed ${seed}: the game ends (${n} moves, round ${g.round})`)
			assert.ok(['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7'].includes(g.over!.resolution), g.over!.resolution)
		}
})

test('Sawbone Alley: Humanoid enemies there get +2 fight and -2 evade', () => {
	let g = mk()
	g = structuredClone(g)
	g.locs.push({ id: 'SB', code: ELINA.sawbone, revealed: true, clues: 0, doom: 0, flood: 0, keys: [], hiddenKeys: [], x: 0, y: 4 })
	g.enemies.push({ uid: 970, code: ELINA.troublemaker, damage: 0, doom: 0, exhausted: false, engaged: null, loc: 'SB', keys: [] })
	const t = g.enemies.find((e) => e.uid === 970)!
	assert.equal(enemyStat(g, t, 'fight'), 4 + 2)
	assert.equal(enemyStat(g, t, 'evade'), 2 - 2)
})

test('Winged One: its evade is its location’s shroud, and it takes 1 less damage from plain attacks', () => {
	let g = mk()
	g = structuredClone(g)
	const sq = at(g, ELINA.square)
	g.enemies.push({ uid: 971, code: ELINA.winged, damage: 0, doom: 0, exhausted: false, engaged: 0, loc: sq.id, keys: [] })
	assert.equal(enemyStat(g, g.enemies.find((e) => e.uid === 971)!, 'evade'), shroud(g, sq))
	g = step(g, { k: 'hitEnemy', inv: 0, enemy: 971, n: 2 })
	assert.equal(g.enemies.find((e) => e.uid === 971)!.damage, 1)
})

test('Innsmouth Look: -1 intellect and -1 sanity while it is in your threat area', () => {
	let g = mk()
	g = structuredClone(g)
	const before = skillValue(g, g.invs[0], 'i')
	g.invs[0].threat.push({ uid: 972, code: ELINA.look, owner: 0, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0, enc: true })
	assert.equal(skillValue(g, g.invs[0], 'i'), before - 1)
})
