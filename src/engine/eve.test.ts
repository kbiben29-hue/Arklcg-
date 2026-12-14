// The Final Evening (The Feast of Hemlock Vale, Day 3 prelude): the intro choice (believe, lie, interrupt), setup
// (Evening Crossroads and Old Mill, residents on their asset or enemy side, Frenzied Revelers, Bertie, Dr. Marquez),
// parleys on both sides, the codex, Mother Rachel (→R1 → R4), Lambs to the Slaughter (→R3, devoured), The Sleep,
// and the bot playing it to the end.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import { apply, enemyHp, EVE, isVale, locAbilities, newGame, parleyOptions, skillValue, tokenValue, VALE, valeCode, weaknessPool, connected, bonusAction, type Game, type Step } from './engine'
import { botMove } from './bot'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}
const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
const ALL_MET = { rachel: 3, leah: 1, simeon: 1, william: 1, river: 1, gideon: 1, judith: 1, theo: 1 }
const BASE = ['dr_marquez_has_a_plan', 'area:north_point_mine', 'area:hemlock_house', 'area:pearl_ridge', 'area:southern_fields']
interface Opts {
	players?: number
	flags?: string[]
	rel?: Record<string, number>
	seed?: number
	trauma?: { physical: number; mental: number }[]
	marquez?: boolean
}
function fresh(o: Opts = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c, k) => ({ code: c.code, deck: [...starterDeck(c, weaknessPool()[0], 1), ...(o.marquez && k === 0 ? [EVE.marquez] : [])] })),
		difficulty: 'standard',
		seed: o.seed ?? 3,
		scenario: 'the_final_evening',
		vale: { rel: o.rel ?? { ...ALL_MET }, added: ['tablet'], why: 'work', day: 3, flags: o.flags ?? BASE },
		trauma: o.trauma,
	})
}
const isChoice = (g: Game, then: string) => g.prompt?.kind === 'choose' && g.prompt.then === then
/** Read story windows until the intro choice (or the table). */
function toChoice(g: Game): Game {
	let n = 0
	while (g.prompt && g.prompt.kind === 'notice' && n++ < 50) g = apply(g, { t: 'continue' })
	return g
}
function toTurn(g: Game): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && n++ < 100) {
		if (g.prompt.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else if (g.prompt.kind === 'pickInv') g = apply(g, { t: 'pickInv', inv: g.prompt.options[0] })
		else if (g.prompt.kind === 'choose' && g.prompt.then === 'eveMarquez') g = apply(g, { t: 'choose', id: '0' })
		else g = apply(g, { t: 'continue' })
	}
	return g
}
const mk = (choice: 'believed' | 'lied' | 'interrupted', o: Opts = {}) => {
	let g = toChoice(fresh(o))
	if (isChoice(g, 'eveChoice')) g = apply(g, { t: 'choose', id: choice })
	return toTurn(g)
}
function runSteps(g: Game, ...steps: Step[]): Game {
	const x = structuredClone(g)
	x.steps.unshift(...steps)
	x.prompt = { kind: 'notice', title: 'test', style: 'phase' }
	return apply(x, { t: 'continue' })
}
function read(g: Game): Game {
	while (g.prompt?.kind === 'notice') g = apply(g, { t: 'continue' })
	return g
}
const codex = (g: Game, n: number | string, inv = 0) => read(runSteps(g, { k: 'valeCodex', inv, n }))
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code || valeCode(l.code) === code)!
const resident = (g: Game, code: string) => g.vale!.residents.find((r) => r.code === code)
const foe = (g: Game, code: string) => g.enemies.find((e) => e.code === code)
const options = (g: Game) => (g.prompt as Extract<Game['prompt'], { kind: 'choose' }>).options

test('Final Evening: the intro — believing or lying needs Mother Rachel at Relationship Level 3; no plan means interrupting', () => {
	let g = toChoice(fresh())
	assert.ok(isChoice(g, 'eveChoice'))
	assert.deepEqual(options(g).filter((o) => !o.disabled).map((o) => o.id), ['believed', 'lied', 'interrupted'])
	g = toChoice(fresh({ rel: { ...ALL_MET, rachel: 2 } }))
	assert.deepEqual(options(g).filter((o) => !o.disabled).map((o) => o.id), ['interrupted'])
	// without Dr. Marquez's plan the investigators interrupt the feast at once
	const t = mk('believed', { flags: BASE.filter((f) => f !== 'dr_marquez_has_a_plan') })
	assert.equal(t.eve!.choice, 'interrupted')
})

test('Final Evening: tokens for the rest of the campaign, and Dr. Marquez removed when you believed', () => {
	const b = mk('believed', { marquez: true })
	assert.deepEqual(b.vale!.added, ['tablet', 'cultist'])
	assert.ok(!b.invs[0].deck.concat(b.invs[0].hand).some((c) => c.code === EVE.marquez))
	assert.ok(b.dawn!.flags.includes('believed'))
	const l = mk('lied')
	assert.deepEqual(l.vale!.added, ['tablet', 'cultist', 'elder_thing'])
	assert.ok(l.dawn!.flags.includes('lied_to_mother_rachel'))
	const i = mk('interrupted')
	assert.deepEqual(i.vale!.added, ['tablet', 'tablet', 'elder_thing'])
	assert.equal(i.bag.filter((t) => t === 'elder_thing').length, 1)
})

test('Final Evening: setup — Day 3, Evening Crossroads and Old Mill, Rachel at The Crossroads, Revelers, start location', () => {
	const g = mk('lied', { players: 3 })
	assert.ok(isVale(g))
	assert.equal(g.vale!.day, 3)
	assert.equal(g.locs.length, 8)
	assert.ok(g.locs.some((l) => l.code === EVE.crossroads) && g.locs.some((l) => l.code === EVE.mill))
	assert.equal(at(g, VALE.mill).clues, 3, 'the Evening Old Mill has 1 clue per investigator')
	assert.ok(g.invs.every((i) => i.loc === at(g, VALE.crossroads).id), 'they begin at The Crossroads')
	assert.equal(resident(g, VALE.rachel)?.loc, at(g, VALE.crossroads).id)
	assert.equal(g.enemies.filter((e) => e.code === EVE.reveler).length, 2, 'a second Reveler with 3 or 4 investigators')
	assert.equal(foe(g, EVE.reveler)!.loc, at(g, VALE.commons).id)
	assert.equal(g.agenda.doom, 0)
	assert.equal(g.encDeck.length, 0)
	assert.equal(connected(g, at(g, VALE.crossroads).id).length, 5)
	assert.equal(tokenValue(g, 'skull', g.invs[0]).v, -3)
	const i = mk('interrupted')
	assert.equal(i.invs[0].loc, at(i, VALE.boarding).id, 'interrupting: they begin at the Boarding House')
	assert.equal(i.enemies.filter((e) => e.code === EVE.reveler).length, 1)
})

test('Final Evening: residents come out by Relationship Level — asset side above it, enemy side at or below', () => {
	const g = mk('lied', { rel: { ...ALL_MET, leah: 3, simeon: 3, gideon: 4, judith: 2, theo: 5 } })
	assert.ok(resident(g, VALE.leah), 'Leah above 2: asset at the chapel')
	assert.equal(resident(g, VALE.leah)!.loc, at(g, VALE.chapel).id)
	assert.equal(foe(g, '10695b')!.loc, at(g, VALE.school).id, 'Simeon at 3: enemy at the schoolhouse')
	assert.ok(resident(g, VALE.gideon))
	assert.equal(foe(g, '10699b')!.loc, at(g, VALE.mill).id, 'Judith at 2: enemy at the mill')
	assert.ok(resident(g, VALE.theo))
	assert.ok(g.vale!.codex.includes('3') && g.vale!.codex.includes('7'), 'enemy-side residents close their codex')
	assert.deepEqual(g.eve!.aside.sort(), ['river', 'william'])
})

test('Final Evening: residents crossed out or never recorded are removed; Leah too if North Point Mine was never surveyed', () => {
	const g = mk('lied', { flags: ['dr_marquez_has_a_plan', 'simeon_crossed_out'], rel: { rachel: 3, leah: 1, william: 1, gideon: 1 } })
	assert.deepEqual([...g.dawn!.gone].sort(), ['judith', 'leah', 'river', 'simeon', 'theo'])
	assert.ok(!foe(g, '10694b') && !resident(g, VALE.leah))
	assert.ok(g.dawn!.flags.includes('leah_crossed_out'))
	assert.deepEqual(g.eve!.aside, ['william'])
})

test('Final Evening: Bertie at The Crossroads if he had an epiphany (else codex Ω is closed)', () => {
	const g = mk('lied', { flags: [...BASE, 'bertie_had_an_epiphany'] })
	assert.equal(foe(g, EVE.bertie)!.loc, at(g, VALE.crossroads).id)
	assert.ok(!g.vale!.codex.includes('omega'))
	assert.ok(mk('lied').vale!.codex.includes('omega'))
})

test('Final Evening: interrupting puts Dr. Marquez under control (+1 intellect, +1 agility, no ally slot), taken from the deck', () => {
	const g = mk('interrupted', { marquez: true })
	assert.deepEqual(g.eve!.allies, [{ code: EVE.marquez, owner: 0 }])
	assert.equal(g.eve!.marquezFrom, 0)
	assert.ok(![...g.invs[0].deck, ...g.invs[0].hand].some((c) => c.code === EVE.marquez))
	const base = mk('lied')
	assert.equal(skillValue(g, g.invs[0], 'i'), skillValue(base, base.invs[0], 'i') + 1)
	assert.equal(skillValue(g, g.invs[0], 'a'), skillValue(base, base.invs[0], 'a') + 1)
	// two players: the lead chooses who takes her
	let t = toChoice(fresh({ players: 2, flags: BASE.filter((f) => f !== 'dr_marquez_has_a_plan') }))
	while (t.prompt?.kind === 'notice') t = apply(t, { t: 'continue' })
	assert.ok(isChoice(t, 'eveMarquez'))
	t = apply(t, { t: 'choose', id: '1' })
	assert.deepEqual(t.eve!.allies, [{ code: EVE.marquez, owner: 1 }])
})

test('Final Evening: investigators can be hurt; trauma starts as damage and horror', () => {
	let g = mk('lied', { trauma: [{ physical: 1, mental: 2 }] })
	assert.equal(g.invs[0].damage, 1)
	assert.equal(g.invs[0].horror, 2)
	g = read(runSteps(g, { k: 'damage', inv: 0, dmg: 1, hor: 0, direct: true }))
	assert.equal(g.invs[0].damage, 2)
})

test('Final Evening: codex 1 (lied) — Mother Rachel turns, with 2 damage; +2 health per investigator', () => {
	const g = codex(mk('lied', { players: 2 }), 1)
	const r = foe(g, EVE.rachel)!
	assert.ok(r)
	assert.equal(r.damage, 2)
	assert.equal(enemyHp(g, r), 6)
	assert.ok(!resident(g, VALE.rachel))
	const i = codex(mk('interrupted'), 1)
	assert.equal(foe(i, EVE.rachel)!.damage, 0)
})

test('Final Evening: codex 1 (believed) — every other resident turns, the set-aside ones come out, Lambs to the Slaughter', () => {
	const g0 = mk('believed', { rel: { ...ALL_MET, leah: 3, theo: 3 } })
	assert.ok(resident(g0, VALE.leah))
	const g = codex(g0, 1)
	assert.ok(resident(g, VALE.rachel), 'Mother Rachel stays on her asset side')
	assert.ok(foe(g, '10694b') && foe(g, '10700b') && foe(g, '10696b') && foe(g, '10697b'))
	assert.deepEqual(g.eve!.aside, [])
	assert.ok(g.eve!.lambs)
	assert.equal(g.agenda.doom, 0)
	// no codex while Lambs to the Slaughter is the agenda
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'codex'))
	assert.ok(!parleyOptions(g, g.invs[0]).some((o) => !o.code.startsWith('e')))
})

test('Final Evening: Lambs — evading a Resident enemy by 2 adds it to the victory display; 1 + 1 per investigator → R3 (devoured)', () => {
	let g = codex(mk('believed'), 1)
	const two = g.enemies.filter((e) => e.code.endsWith('b') && e.code !== EVE.bertie && e.code !== EVE.rachel).slice(0, 2)
	g = read(runSteps(g, { k: 'eveLamb', inv: 0, choice: 'yes', data: two[0].uid }))
	assert.equal(g.victory.length, 1)
	assert.ok(!g.over)
	g = read(runSteps(g, { k: 'eveLamb', inv: 0, choice: 'yes', data: two[1].uid }))
	assert.equal(g.over?.resolution, 'R3')
	assert.deepEqual(g.over?.chain, ['R3'])
	assert.ok(g.over?.log?.includes('#devoured'))
})

test('Final Evening: defeating Mother Rachel → R1, then R4', () => {
	let g = codex(mk('lied'), 1)
	const r = foe(g, EVE.rachel)!
	g = read(runSteps(g, { k: 'hitEnemy', inv: 0, enemy: r.uid, n: 9 }))
	assert.equal(g.over?.resolution, 'R4')
	assert.deepEqual(g.over?.chain, ['R1', 'R4'])
	assert.ok(g.victory.includes(EVE.rachel))
	assert.equal(g.over?.xp, 1, 'Mother Rachel is Victory 1')
})

test('Final Evening: hurting Mother Rachel makes a Resident enemy at her location attack you; Bertie takes the damage for her', () => {
	let g = codex(mk('lied', { flags: [...BASE, 'bertie_had_an_epiphany'] }), 1)
	const r = foe(g, EVE.rachel)!
	const b = foe(g, EVE.bertie)!
	g = read(runSteps(g, { k: 'hitEnemy', inv: 0, enemy: r.uid, n: 1 }))
	assert.equal(foe(g, EVE.rachel)!.damage, 2, 'Bertie is ready: the damage goes to him')
	assert.equal(foe(g, EVE.bertie)!.damage, 1)
	// exhausted, he can't protect her; with a reveler next to her, it attacks
	g.enemies.find((e) => e.uid === b.uid)!.exhausted = true
	const rev = foe(g, EVE.reveler)!
	rev.loc = r.loc
	const dmg = g.invs[0].damage
	g = read(runSteps(g, { k: 'hitEnemy', inv: 0, enemy: r.uid, n: 1 }))
	assert.equal(foe(g, EVE.rachel)!.damage, 3)
	while (g.prompt?.kind === 'assign') g = apply(g, { t: 'assign', target: 'inv', kind: 'damage' })
	assert.equal(g.invs[0].damage, dmg + 1, 'the Frenzied Reveler attacks')
})

test('Final Evening: Bertie defeated → codex Ω (discard 3, Bertie perished)', () => {
	let g = mk('lied', { flags: [...BASE, 'bertie_had_an_epiphany'] })
	const b = foe(g, EVE.bertie)!
	g = read(runSteps(g, { k: 'hitEnemy', inv: 0, enemy: b.uid, n: 3 }))
	assert.ok(!foe(g, EVE.bertie))
	assert.ok(g.vale!.codex.includes('omega'))
	assert.ok(g.dawn!.flags.includes('bertie_perished'))
	assert.equal(g.prompt?.kind, 'pickHand')
})

test('Final Evening: Frenzied Reveler defeated places 1 doom; its Parley removes it', () => {
	let g = mk('lied')
	const rev = foe(g, EVE.reveler)!
	g = read(runSteps(g, { k: 'hitEnemy', inv: 0, enemy: rev.uid, n: 2 }))
	assert.equal(g.agenda.doom, 1)
	g = mk('lied')
	g = read(runSteps(g, { k: 'eveParleyWon', inv: 0, enemy: foe(g, EVE.reveler)!.uid }))
	assert.ok(!foe(g, EVE.reveler))
	assert.equal(g.agenda.doom, 0)
})

test('Final Evening: enemy-side Parleys — Judith (5 resources), Gideon (3 actions) set aside', () => {
	let g = mk('lied', { rel: { ...ALL_MET, judith: 1, gideon: 1 } })
	const j = foe(g, '10699b')!
	g.invs[0].loc = j.loc
	g.invs[0].resources = 5
	const opt = parleyOptions(g, g.invs[0]).find((o) => o.code === `e${j.uid}`)!
	assert.ok(opt.ok)
	g = read(apply(g, { t: 'parley', code: opt.code }))
	assert.ok(!foe(g, '10699b'))
	assert.ok(g.eve!.aside.includes('judith'))
	assert.equal(g.invs[0].resources, 0)
	const gi = foe(g, '10698b')!
	g.invs[0].loc = gi.loc
	assert.ok(!parleyOptions(g, g.invs[0]).find((o) => o.code === `e${gi.uid}`)!.ok, 'only 2 actions left')
})

test('Final Evening: codex 3 with the Vale full of fireworks — Simeon +2, 2 XP, under your control (+1 agility)', () => {
	const g0 = mk('lied', { flags: [...BASE, 'the_vale_is_full_of_fireworks'], rel: { ...ALL_MET, simeon: 4 } })
	const g = codex(g0, 3)
	assert.equal(g.vale!.rel.simeon, 6)
	assert.deepEqual(g.dawn!.xp, [2])
	assert.deepEqual(g.eve!.allies, [{ code: VALE.simeon, owner: 0 }])
	assert.equal(skillValue(g, g.invs[0], 'a'), skillValue(g0, g0.invs[0], 'a') + 1)
})

test('Final Evening: codex 4 — William joins you, River set to 0 and comes out as an enemy at the Atwood House', () => {
	const g = codex(mk('lied', { rel: { ...ALL_MET, river: 2 } }), 4)
	assert.equal(g.vale!.rel.william, 2)
	assert.equal(g.vale!.rel.river, 0)
	assert.deepEqual(g.dawn!.xp, [2])
	assert.ok(g.eve!.allies.some((a) => a.code === VALE.william))
	assert.equal(foe(g, '10697b')!.loc, at(g, VALE.atwood).id)
	assert.ok(g.vale!.codex.includes('5'))
})

test('Final Evening: codex 8 — Theo always joins you; Judith/Theo give their extra actions', () => {
	let g = codex(mk('lied', { rel: { ...ALL_MET, theo: 3 } }), 8)
	assert.ok(g.eve!.allies.some((a) => a.code === VALE.theo))
	assert.deepEqual(g.dawn!.xp, [0])
	assert.ok(bonusAction(g, g.invs[0], 'move'))
	g = codex(mk('lied', { flags: [...BASE, 'theo_is_having_second_thoughts'], rel: { ...ALL_MET, theo: 3 } }), 8)
	assert.equal(g.vale!.rel.theo, 4)
	assert.deepEqual(g.dawn!.xp, [1])
})

test('Final Evening: codex 13 — fight it out remembers the Hemlocks are hashing it out; reading it again makes a truce', () => {
	let g = codex(mk('lied', { flags: [...BASE, 'william_is_resolved'] }), 13)
	assert.ok(isChoice(g, 'eveHashing'))
	assert.ok(options(g).find((o) => o.id === 'river')!.disabled)
	assert.ok(!options(g).find((o) => o.id === 'william')!.disabled)
	g = read(apply(g, { t: 'choose', id: 'fight' }))
	assert.ok(g.eve!.hashing)
	assert.ok(!g.vale!.codex.includes('13'))
	g = codex(g, 13)
	assert.ok(g.dawn!.flags.includes('the_hemlocks_made_a_truce'))
	assert.equal(g.vale!.rel.william, 2)
	assert.equal(g.vale!.rel.river, 2)
	assert.ok(isChoice(g, 'eveHeir'))
	g = read(apply(g, { t: 'choose', id: 'river' }))
	assert.ok(g.eve!.allies.some((a) => a.code === VALE.river))
	assert.ok(g.vale!.codex.includes('4') && g.vale!.codex.includes('5') && g.vale!.codex.includes('13'))
	// with neither note, fighting it out has no effect and closes the codex
	g = read(apply(codex(mk('lied'), 13), { t: 'choose', id: 'fight' }))
	assert.ok(g.vale!.codex.includes('13') && !g.eve!.hashing)
})

test('Final Evening: Old Mill (Evening) reads codex 12; The Crossroads parley moves your damage to a Resident enemy', () => {
	let g = mk('lied', { trauma: [{ physical: 2, mental: 0 }] })
	g.invs[0].loc = at(g, VALE.mill).id
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'codex'))
	g.invs[0].loc = at(g, VALE.crossroads).id
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'exhort'), 'no Resident enemy at The Crossroads yet')
	g = codex(g, 1)
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'exhort'))
	g = read(runSteps(g, { k: 'eveExhort', inv: 0 }))
	assert.equal(g.invs[0].damage, 1)
	assert.equal(foe(g, EVE.rachel)!.damage, 3)
})

test('Final Evening: Around the Table runs out — The Sleep: defeated with 1 trauma each → no resolution → R4', () => {
	let g = mk('lied', { players: 2 })
	g = read(runSteps(g, { k: 'advanceAgenda' }))
	assert.ok(isChoice(g, 'eveSlept'))
	g = read(apply(g, { t: 'choose', id: 'mental' }))
	g = read(apply(g, { t: 'choose', id: 'physical' }))
	assert.deepEqual(g.over?.chain, ['no_resolution', 'R4'])
	assert.equal(g.over?.trauma[0].mental, 1)
	assert.equal(g.over?.trauma[1].physical, 1)
})

test('Final Evening: believed and no resolution → R2 → R3 (devoured)', () => {
	let g = mk('believed')
	g = read(runSteps(g, { k: 'advanceAgenda' }))
	g = read(apply(g, { t: 'choose', id: 'mental' }))
	assert.deepEqual(g.over?.chain, ['no_resolution', 'R2', 'R3'])
	assert.ok(g.over?.log?.includes('#devoured'))
})

test('Final Evening: Dr. Marquez goes back into her controller’s deck at the end (interrupted)', () => {
	let g = codex(mk('interrupted', { marquez: true }), 1)
	g = read(runSteps(g, { k: 'hitEnemy', inv: 0, enemy: foe(g, EVE.rachel)!.uid, n: 9 }))
	assert.deepEqual(g.over?.adds, [{ inv: 0, code: EVE.marquez }])
})

test('Final Evening: the bot plays it to the end, 1–4 investigators, every way in', () => {
	const seen = new Set<string>()
	for (let seed = 1; seed <= 24; seed++) {
		const players = 1 + (seed % 4)
		const choice = (['believed', 'lied', 'interrupted'] as const)[seed % 3]
		const flags = [...BASE, ...(seed % 2 ? ['bertie_had_an_epiphany'] : []), ...(seed % 5 === 0 ? ['the_vale_is_full_of_fireworks', 'william_is_resolved'] : [])]
		let g = toChoice(fresh({ players, seed, flags, rel: { rachel: 3, leah: seed % 4, simeon: seed % 5, william: 1, river: 2, gideon: seed % 6, judith: seed % 4, theo: 3 } }))
		if (isChoice(g, 'eveChoice')) g = apply(g, { t: 'choose', id: choice })
		const r = rand(seed)
		let n = 0
		while (!g.over && n++ < 6000) {
			const next = apply(g, botMove(g, r))
			if (next === g) {
				// a refused move: end the turn or continue
				const alt = g.prompt?.kind === 'turn' ? apply(g, { t: 'endTurn' }) : g
				assert.notEqual(alt, g, `stuck at ${g.prompt?.kind} ${JSON.stringify(g.prompt).slice(0, 200)}`)
				g = alt
			} else g = next
		}
		assert.ok(g.over, `seed ${seed}: the game ended`)
		seen.add(g.over!.chain!.join('>'))
	}
	assert.ok(seen.size >= 2, `several endings: ${[...seen].join(', ')}`)
})
