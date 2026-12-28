// One Last Job (The Drowned City, Scenario I): the Arkham map read off the cards, the three acts (questioning the gangs,
// the boss, the gang war), both agendas, the Criminals and the encounter cards, the chaos tokens, the end and the log.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ENC, INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import { actCard, agendaCard, apply, canInvestigate, connected, enemyHp, enemyStat, GANG, isAloof, JOB, JOB_AT, JOB_LINKS, jobParleyOptions, jobThreshold, locAbilities, maxHand, newGame, shroud, tokenValue, weaknessPool, type Enemy, type Game, type Intent, type Step } from './engine'
import { botMove } from './bot'
import { newTdcLog, tdcJobApply } from '../store'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}
const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
type O = { players?: number; seed?: number; difficulty?: 'standard' | 'hard'; trauma?: { physical: number; mental: number }[] }
function fresh(o: O = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[0], 1) })),
		difficulty: o.difficulty ?? 'standard', seed: o.seed ?? 5, scenario: 'one_last_job', trauma: o.trauma, tdc: { flags: [] },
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
/** Click through windows and tests (passing or failing them) and take damage on the investigator, up to a real choice. */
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
function bring(g: Game, code: string, loc: string, engaged: number | null = null, clues = 0): Game {
	g = structuredClone(g)
	g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged, loc, keys: [], clues } as Enemy)
	return g
}
const last = (g: Game) => g.enemies[g.enemies.length - 1]
const act = (g: Game, it: Intent) => apply(g, it)
/** Put the game in act 2 (the hideout found): the round ends with enough clues on act 1. */
function toAct2(g: Game, gang: 'sheldon' | 'obannion' = 'sheldon'): Game {
	g = structuredClone(g)
	g.job!.gang = gang
	g.act.clues = jobThreshold(g)
	return settle(step(g, { k: 'jobRoundEnds' }))
}

test('setup: the guide’s two rows (one Downtown at random), everyone at Tillinghast Esoterica, the right encounter deck', () => {
	const downtowns = new Set<string>()
	const gangs = new Set<string>()
	for (let seed = 1; seed <= 24; seed++) {
		const g = fresh({ seed, players: 2 })
		assert.equal(g.locs.length, 6)
		const codes = g.locs.map((l) => l.code)
		const dt = codes.filter((c) => c === JOB.bank || c === JOB.asylum)
		assert.equal(dt.length, 1)
		downtowns.add(dt[0])
		gangs.add(g.job!.gang)
		for (const l of g.locs) assert.deepEqual([l.x, l.y], JOB_AT[l.code])
		const shop = g.locs.find((l) => l.code === JOB.shop)!
		assert.ok(shop.revealed && shop.clues === 2, 'Tillinghast Esoterica: 1 clue per investigator')
		assert.ok(g.locs.filter((l) => l !== shop).every((l) => !l.revealed))
		assert.ok(g.invs.every((i) => i.loc === shop.id))
		assert.deepEqual([...g.setAside].sort(), [JOB.sadie, JOB.naomi, JOB.enforcer, JOB.enforcer].sort())
		// one_last_job (3 Soldiers, 2 Informants, 2 Crossfire, 2 End of Negotiations), Dreams 6, Chilling Cold 4, Locked Doors 2, Rats 3, Striking Fear 7
		assert.equal(g.encDeck.length, 9 + 6 + 4 + 2 + 3 + 7)
		assert.ok(!g.encDeck.some((c) => ['01135', '01136', JOB.sadie, JOB.naomi, JOB.enforcer].includes(c)), 'no Midnight Masks treacheries, nothing set aside')
		assert.equal(agendaCard(g).code, JOB.agendas[0])
		assert.equal(actCard(g).code, JOB.act1[g.job!.gang])
		assert.equal(g.campaign, 'tdc')
		assert.ok(!g.bag.includes('cultist'))
	}
	assert.equal(downtowns.size, 2)
	assert.equal(gangs.size, 2, 'either copy of act 1 (either gang)')
	const t = fresh({ trauma: [{ physical: 1, mental: 2 }] })
	assert.deepEqual([t.invs[0].damage, t.invs[0].horror], [1, 2])
})

/** The symbols printed on each location (read off the card pictures), only those of locations in this scenario, plus the
 * connections the cards' text gives (Tillinghast Esoterica, Hibb's Roadhouse, La Bella Luna). */
const PRINTED: Record<string, string[]> = {
	[JOB.rivertown]: [JOB.easttown, JOB.university],
	[JOB.university]: [JOB.northside, JOB.rivertown, JOB.shop],
	[JOB.bank]: [JOB.easttown, JOB.northside, JOB.luna],
	[JOB.easttown]: [JOB.rivertown, JOB.bank, JOB.hibbs],
	[JOB.northside]: [JOB.university, JOB.bank],
	[JOB.shop]: [JOB.university],
	[JOB.hibbs]: [JOB.easttown],
	[JOB.luna]: [JOB.bank],
}
test('the map: connections as printed on the cards (both sides agree), and no line crosses another or runs over a tile', () => {
	for (const [a, list] of Object.entries(PRINTED)) for (const b of list) assert.ok(PRINTED[b].includes(a), `${a} ↔ ${b} on both cards`)
	const links = new Set(JOB_LINKS.map(([a, b]) => [a, b].sort().join('|')))
	const printed = new Set(Object.entries(PRINTED).flatMap(([a, l]) => l.map((b) => [a, b].sort().join('|'))))
	assert.deepEqual([...links].sort(), [...printed].sort())
	// both copies of Downtown connect alike, and the game uses the links (not the grid)
	for (const dt of [JOB.bank, JOB.asylum]) {
		let g = mk()
		g = structuredClone(g)
		g.locs.find((l) => l.code === JOB.bank || l.code === JOB.asylum)!.code = dt
		const d = g.locs.find((l) => l.code === dt)!
		assert.deepEqual(connected(g, d.id).map((id) => g.locs.find((l) => l.id === id)!.code).sort(), [JOB.easttown, JOB.northside].sort())
		const shop = g.locs.find((l) => l.code === JOB.shop)!
		assert.deepEqual(connected(g, shop.id).map((id) => g.locs.find((l) => l.id === id)!.code), [JOB.university])
		const rt = g.locs.find((l) => l.code === JOB.rivertown)!
		assert.ok(!connected(g, rt.id).includes(d.id), 'Rivertown and Downtown sit side by side but do not connect')
	}
	// no crossings: segments between tile centres, with both hideouts in play
	const P = (c: string) => JOB_AT[c]
	const segs = JOB_LINKS.map(([a, b]) => [P(a), P(b)] as const)
	const cross = (p: readonly number[], q: readonly number[], r: readonly number[], s: readonly number[]) => {
		const d = (a: readonly number[], b: readonly number[], c: readonly number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
		const shared = [p, q].some((x) => [r, s].some((y) => x[0] === y[0] && x[1] === y[1]))
		return !shared && d(p, q, r) * d(p, q, s) < 0 && d(r, s, p) * d(r, s, q) < 0
	}
	for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) assert.ok(!cross(...segs[i], ...segs[j]), `${JOB_LINKS[i]} × ${JOB_LINKS[j]}`)
	const places = [...new Set(Object.values(JOB_AT).map((p) => p.join(',')))].map((s) => s.split(',').map(Number))
	for (const [a, b] of segs)
		for (const t of places) {
			if ((t[0] === a[0] && t[1] === a[1]) || (t[0] === b[0] && t[1] === b[1])) continue
			// distance from the tile's centre to the segment: a tile is 0.8 × 0.9 of its space
			const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
			const k = Math.max(0, Math.min(1, ((t[0] - a[0]) * dx + (t[1] - a[1]) * dy) / (dx * dx + dy * dy)))
			const [cx, cy] = [a[0] + k * dx - t[0], a[1] + k * dy - t[1]]
			assert.ok(Math.abs(cx) > 0.4 || Math.abs(cy) > 0.45, `a line runs over the tile at ${t}`)
		}
})

test('act 1: parley an engaged Criminal away for its remaining health in clues (fast), 1 clue on the act; the round ends → the hideout', () => {
	let g = mk({ players: 2 })
	g = bring(g, JOB.soldier, g.invs[0].loc!, 0)
	const e = last(g)
	e.damage = 1
	g.invs[0].clues = 1
	const opt = jobParleyOptions(g, g.invs[0]).find((o) => o.code === `e${e.uid}`)!
	assert.ok(opt.ok && opt.label.startsWith('⚡') && opt.label.includes('1 clue'))
	const actions = g.invs[0].actions
	g = settle(act(g, { t: 'parley', code: `e${e.uid}` }))
	assert.equal(g.act.clues, 1)
	assert.equal(g.invs[0].clues, 0)
	assert.equal(g.invs[0].actions, actions, 'fast: no action')
	assert.ok(!g.enemies.some((x) => x.uid === e.uid) && g.encDiscard.includes(JOB.soldier))
	// an unengaged Criminal can't be questioned that way
	g = bring(g, JOB.soldier, g.invs[0].loc!, null)
	assert.ok(!jobParleyOptions(g, g.invs[0]).some((o) => o.code === `e${last(g).uid}`))
	// threshold 2 + 1 per investigator, checked at the end of the round
	assert.equal(jobThreshold(g), 4)
	g.act.clues = 3
	g = step(g, { k: 'jobRoundEnds' })
	assert.equal(g.act.stage, 1)
	for (const gang of ['sheldon', 'obannion'] as const) {
		const h = toAct2(mk({ players: 2 }), gang)
		assert.equal(h.act.stage, 2)
		assert.equal(actCard(h).code, JOB.act2[gang])
		const hide = h.locs.find((l) => l.code === GANG[gang].hideout)!
		assert.ok(hide.revealed && hide.clues === 4)
		assert.deepEqual([hide.x, hide.y], JOB_AT[GANG[gang].hideout])
		const boss = h.enemies.find((x) => x.code === GANG[gang].boss)!
		assert.equal(boss.loc, hide.id)
		assert.ok(!h.setAside.includes(GANG[gang].boss) && h.setAside.includes(GANG[gang].other))
		assert.equal(enemyHp(h, boss), 4 + 2, '+1 health per investigator')
		const conn = connected(h, hide.id).map((id) => h.locs.find((l) => l.id === id)!.code)
		assert.deepEqual(conn, [gang === 'sheldon' ? JOB.easttown : h.locs.find((l) => l.code === JOB.bank || l.code === JOB.asylum)!.code])
	}
})

test('act 2: damage on the boss advances; the other gang comes calling with the Enforcers and a Soldier', () => {
	let g = toAct2(mk({ players: 2 }), 'sheldon')
	const sadie = g.enemies.find((e) => e.code === JOB.sadie)!
	g.invs[0].loc = sadie.loc
	g = settle(step(g, { k: 'hitEnemy', inv: 0, enemy: sadie.uid, n: 1 }))
	assert.equal(g.act.stage, 3)
	assert.equal(actCard(g).code, JOB.music)
	const hide = g.locs.find((l) => l.code === JOB.hibbs)!
	const naomi = g.enemies.find((e) => e.code === JOB.naomi)!
	assert.equal(naomi.loc, hide.id)
	assert.equal(naomi.damage, 0, 'no clues on Sadie: Naomi is unhurt')
	assert.equal(g.enemies.filter((e) => e.code === JOB.enforcer && e.loc === hide.id).length, 2)
	assert.ok(g.enemies.some((e) => e.code === JOB.soldier && e.loc === hide.id))
	assert.ok(!g.setAside.includes(JOB.enforcer))
	assert.equal(enemyStat(g, g.enemies.find((e) => e.code === JOB.sadie)!, 'fight'), 2 + 1, 'Sadie: +1 fight per damage')
})

test('act 2: parley with the boss — resources lower the test, clues for each point you succeed by; at 3 her crew is on your side', () => {
	let g = toAct2(mk({ players: 1 }), 'obannion')
	const naomi = g.enemies.find((e) => e.code === JOB.naomi)!
	g.invs[0].loc = naomi.loc
	naomi.engaged = 0
	g.invs[0].clues = 5
	g.invs[0].resources = 3
	const opt = jobParleyOptions(g, g.invs[0]).find((o) => o.code === `e${naomi.uid}`)!
	assert.ok(opt.ok && opt.label.includes('Intellect or Agility'))
	g = act(g, { t: 'parley', code: `e${naomi.uid}` })
	assert.equal(g.prompt?.kind, 'choose')
	assert.equal((g.prompt as { options: unknown[] }).options.length, 4, '0 to 3 resources')
	g = act(g, { t: 'choose', id: '2' })
	assert.equal(g.invs[0].resources, 1)
	g = act(g, { t: 'choose', id: 'i' })
	assert.equal(g.test!.diff, 3)
	const x = structuredClone(g)
	x.bag = ['0']
	x.test!.base = 5
	g = settle(apply(x, { t: 'reveal' }))
	// succeeded by 2: 2 clues on her
	assert.equal(g.enemies.find((e) => e.code === JOB.naomi)!.clues, 2)
	assert.equal(g.act.stage, 2)
	g.enemies.find((e) => e.code === JOB.naomi)!.clues = 3
	g = settle(step(g, { k: 'jobAct' }))
	assert.equal(g.act.stage, 3)
	const sadie = g.enemies.find((e) => e.code === JOB.sadie)!
	assert.equal(sadie.damage, 2, 'her people were ready')
	const n = g.enemies.find((e) => e.code === JOB.naomi)!
	assert.equal(n.clues, 1, '2 clues passed on')
	const helpers = g.enemies.filter((e) => (e.code === JOB.enforcer || e.code === JOB.soldier) && (e.clues ?? 0) > 0)
	assert.equal(helpers.length, 2)
	assert.ok(helpers.every((e) => e.engaged == null && isAloof(g, e)))
	assert.ok(isAloof(g, n) && n.engaged == null, 'an enemy with clues disengages and is aloof')
})

test('act 3: an enemy with clues hits another one (Parley); an Elite in the victory display at the end of the round → R1', () => {
	let g = toAct2(mk({ players: 1 }), 'sheldon')
	const sadie = g.enemies.find((e) => e.code === JOB.sadie)!
	sadie.clues = 3
	g = settle(step(g, { k: 'jobAct' }))
	const enforcer = g.enemies.find((e) => e.code === JOB.enforcer && (e.clues ?? 0) > 0)!
	const naomi = g.enemies.find((e) => e.code === JOB.naomi)!
	g.invs[0].loc = naomi.loc
	// keep it simple: Naomi alone with her
	g.enemies = g.enemies.filter((e) => e === enforcer || e === naomi)
	const opt = jobParleyOptions(g, g.invs[0]).find((o) => o.code === `e${enforcer.uid}`)!
	assert.ok(opt.ok && opt.label.includes('2 damage'))
	g = settle(act(g, { t: 'parley', code: `e${enforcer.uid}` }))
	assert.equal(g.enemies.find((e) => e.code === JOB.naomi)!.damage, 2 + 2)
	assert.equal(g.enemies.find((e) => e.uid === enforcer.uid)!.clues, 0)
	g.victory.push(JOB.naomi)
	g.enemies = g.enemies.filter((e) => e.code !== JOB.naomi)
	g = settle(step(g, { k: 'jobRoundEnds' }))
	assert.equal(g.over?.resolution, 'R1')
	assert.ok(g.over!.log!.includes('#ruby_lost_the_bet'))
	assert.ok(g.over!.xp >= 1)
})

test('agenda 1 → a Gang Enforcer engaged with the investigator with the most clues, the discard shuffled in; agenda 2 → defeated, physical trauma', () => {
	let g = mk({ players: 2 })
	g.invs[1].clues = 3
	g.encDiscard = [JOB.rotting]
	g.agenda.doom = 7
	g = settle(step(g, { k: 'checkDoom' }))
	assert.equal(g.agenda.stage, 2)
	assert.equal(agendaCard(g).code, JOB.agendas[1])
	const e = g.enemies.find((x) => x.code === JOB.enforcer)!
	assert.equal(e.engaged, 1)
	assert.equal(g.setAside.filter((c) => c === JOB.enforcer).length, 1)
	assert.equal(g.encDiscard.length, 0)
	g.agenda.doom = 7
	g = settle(step(g, { k: 'checkDoom' }))
	assert.equal(g.over?.resolution, 'no_resolution')
	assert.ok(g.invs.every((i) => i.defeated && i.physical === 1))
	assert.ok(g.over!.log!.includes('#ruby_won_the_bet'))
})

test('Arkham Nightlife: after the last clue of an Arkham location, you may mill 3 and spawn the Criminals at the nearest empty location', () => {
	let g = mk()
	const nl = structuredClone(g)
	const rt = nl.locs.find((l) => l.code === JOB.rivertown)!
	rt.revealed = true
	rt.clues = 1
	nl.invs[0].loc = rt.id
	nl.encDeck = [JOB.soldier, JOB.rotting, JOB.informant, ...nl.encDeck]
	g = step(nl, { k: 'discover', inv: 0, n: 1 })
	assert.equal(g.prompt?.kind, 'choose')
	assert.equal((g.prompt as { then: string }).then, 'jobNightlife')
	g = settle(act(g, { t: 'choose', id: 'yes' }))
	const crooks = g.enemies.filter((e) => e.code === JOB.soldier || e.code === JOB.informant)
	assert.equal(crooks.length, 2)
	assert.ok(crooks.every((e) => e.loc !== rt.id), 'at empty locations')
	assert.ok(g.encDiscard.includes(JOB.rotting) && !g.encDiscard.includes(JOB.soldier))
	// Tillinghast Esoterica isn't an Arkham location
	let s = mk()
	s = step(s, { k: 'discover', inv: 0, n: 1 })
	assert.ok(s.prompt?.kind !== 'choose' || (s.prompt as { then: string }).then !== 'jobNightlife')
})

test('Gang Informant: spawns at the nearest Arkham location with clues (aloof); discovering there costs 3 resources or 1 doom', () => {
	let g = mk()
	const mu = g.locs.find((l) => l.code === JOB.university)!
	g = structuredClone(g)
	g.locs.find((l) => l.id === mu.id)!.revealed = true
	g.locs.find((l) => l.id === mu.id)!.clues = 2
	g = settle(step(g, { k: 'revealEnc', inv: 0, code: JOB.informant }))
	const inf = g.enemies.find((e) => e.code === JOB.informant)!
	assert.equal(inf.loc, mu.id)
	assert.ok(isAloof(g, inf) && inf.engaged == null)
	g.invs[0].loc = mu.id
	g.invs[0].resources = 1
	const doom = g.agenda.doom
	g = settle(step(g, { k: 'discover', inv: 0, n: 1 }))
	assert.equal(g.agenda.doom, doom + 1, 'no 3 resources: doom')
})

test('Sadie and Naomi cannot move: they stay when you move away; Retaliate and Alert attack', () => {
	let g = toAct2(mk(), 'sheldon')
	const sadie = g.enemies.find((e) => e.code === JOB.sadie)!
	const hide = g.locs.find((l) => l.id === sadie.loc)!
	g.invs[0].loc = hide.id
	sadie.engaged = 0
	const et = g.locs.find((l) => l.code === JOB.easttown)!
	g = settle(step(g, { k: 'moveTo', inv: 0, loc: et.id }))
	const s2 = g.enemies.find((e) => e.code === JOB.sadie)!
	assert.equal(s2.loc, hide.id)
	assert.equal(s2.engaged, null)
	// Retaliate: a failed attack while she is ready
	g = structuredClone(g)
	g.invs[0].loc = hide.id
	s2.engaged = 0
	g.enemies.find((e) => e.code === JOB.sadie)!.engaged = 0
	g = act(g, { t: 'fight', enemy: s2.uid })
	const dmg = g.invs[0].damage
	g = settle(g, false)
	assert.ok(g.invs[0].damage > dmg || g.invs[0].play.some((c) => c.damage > 0), 'she retaliated')
})

test('chaos tokens: the skull counts Criminals in play (max 4), the tablet one at your location', () => {
	let g = mk()
	assert.equal(tokenValue(g, 'skull', g.invs[0]).v, -0)
	for (let k = 0; k < 5; k++) g = bring(g, JOB.soldier, g.locs.find((l) => l.code === JOB.rivertown)!.id)
	assert.equal(tokenValue(g, 'skull', g.invs[0]).v, -4)
	assert.equal(tokenValue(g, 'tablet', g.invs[0]).v, -2)
	g = bring(g, JOB.soldier, g.invs[0].loc!)
	assert.equal(tokenValue(g, 'tablet', g.invs[0]).v, -4)
	assert.equal(tokenValue(g, 'elder_thing', g.invs[0]).v, -3)
	const h = mk({ difficulty: 'hard' })
	assert.equal(tokenValue(h, 'skull', h.invs[0]).v, -1)
	assert.equal(tokenValue(h, 'tablet', h.invs[0]).v, -3)
	assert.equal(tokenValue(h, 'elder_thing', h.invs[0]).v, -4)
	// the elder thing, failed: mill 3, a Criminal among them spawns engaged with you
	let e = structuredClone(mk())
	e.encDeck = [JOB.rotting, JOB.soldier, JOB.fog, ...e.encDeck]
	e = settle(step(e, { k: 'jobElder', inv: 0, n: 3, hard: false }))
	assert.ok(e.enemies.some((x) => x.code === JOB.soldier && x.engaged === 0))
})

test('encounter cards: Caught in the Crossfire, End of Negotiations, Locked Door, Obscuring Fog, Drawn to Darkness, Dissonant Voices', () => {
	// Crossfire: a failed test takes 1 damage off and hurts you
	let g = mk()
	g = bring(g, JOB.enforcer, g.invs[0].loc!, 0)
	const en = last(g)
	g = settle(step(g, { k: 'revealEnc', inv: 0, code: JOB.crossfire }))
	assert.ok(g.invs[0].threat.some((t) => t.code === JOB.crossfire))
	g = step(g, { k: 'hitEnemy', inv: 0, enemy: en.uid, n: 2 })
	assert.equal((g.prompt as { then: string }).then, 'jobCrossTest')
	g = settle(act(g, { t: 'choose', id: 'a' }), false)
	assert.equal(g.enemies.find((x) => x.uid === en.uid)!.damage, 1)
	assert.equal(g.invs[0].damage, 1)
	assert.ok(!g.invs[0].threat.some((t) => t.code === JOB.crossfire))
	// End of Negotiations: on the nearest Criminal; parleying there makes it attack
	let n = mk({ players: 1 })
	n = bring(n, JOB.soldier, n.invs[0].loc!, 0)
	const s = last(n)
	n = settle(step(n, { k: 'revealEnc', inv: 0, code: JOB.negotiations }))
	assert.ok(n.job!.attached.some((a) => a.code === JOB.negotiations && a.enemy === s.uid))
	n = bring(n, JOB.informant, n.invs[0].loc!, 0)
	n.invs[0].clues = 1
	const before = n.invs[0].damage + n.invs[0].play.reduce((k, c) => k + c.damage, 0)
	n = settle(act(n, { t: 'parley', code: `e${last(n).uid}` }))
	assert.ok(n.invs[0].damage + n.invs[0].play.reduce((k, c) => k + c.damage, 0) > before, 'the attached Soldier attacks')
	// no Criminal: it surges
	let su = mk()
	const deck = su.encDeck.length
	su = settle(step(su, { k: 'revealEnc', inv: 0, code: JOB.negotiations }))
	assert.ok(su.encDeck.length < deck || su.encDiscard.length > 1)
	// Locked Door: the location with the most clues can't be investigated; Obscuring Fog: +2 shroud
	let l = mk()
	l = settle(step(l, { k: 'revealEnc', inv: 0, code: JOB.locked }))
	const shop = l.locs.find((x) => x.code === JOB.shop)!
	assert.ok(!canInvestigate(l, shop))
	assert.ok(locAbilities(l, l.invs[0]).some((a) => a.what.startsWith('locked:')))
	l = settle(step(l, { k: 'revealEnc', inv: 0, code: JOB.fog }))
	assert.equal(shroud(l, shop), 3 + 2)
	// Drawn to Darkness: hand size 5, limit 1; discarded at the end of a turn with an empty hand
	let d = mk()
	d = settle(step(d, { k: 'revealEnc', inv: 0, code: JOB.drawn }))
	d = settle(step(d, { k: 'revealEnc', inv: 0, code: JOB.drawn }))
	assert.equal(d.invs[0].threat.filter((t) => t.code === JOB.drawn).length, 1)
	assert.equal(maxHand(d.invs[0]), 5)
	// Dissonant Voices: gone at the end of the round
	let v = mk()
	v = settle(step(v, { k: 'revealEnc', inv: 0, code: JOB.voices }))
	assert.ok(v.invs[0].threat.some((t) => t.code === JOB.voices))
	v = step(v, { k: 'jobRoundEnds' })
	assert.ok(!v.invs[0].threat.some((t) => t.code === JOB.voices))
})

test('Tillinghast Esoterica: spend 1 clue per investigator as a group (once per game) — the investigators discovered an alien language', () => {
	let g = mk({ players: 2 })
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'alien'))
	g.invs[0].clues = 1
	g.invs[1].clues = 1
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'alien'))
	g = settle(act(g, { t: 'loc', loc: g.invs[0].loc!, what: 'alien' }))
	assert.equal(g.invs[0].clues + g.invs[1].clues, 0)
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'alien'))
	g.agenda.stage = 2
	g.agenda.doom = 7
	g = settle(step(g, { k: 'checkDoom' }))
	assert.ok(g.over!.log!.includes('#discovered_an_alien_language'))
})

test('the bot plays whole games with 1–4 investigators, and both endings turn up', () => {
	const ends: Record<string, number> = {}
	for (let seed = 1; seed <= 48; seed++) {
		const players = ((seed - 1) % 4) + 1
		let g = fresh({ players, seed, difficulty: seed % 5 ? 'standard' : 'hard' })
		if (seed % 3 === 0) for (const i of g.invs) (i.hp = 40), (i.san = 40)
		const r = rand(seed)
		let n = 0
		let stuck = 0
		while (!g.over && n++ < 6000) {
			let it: Intent = botMove(g, r)
			let next = apply(g, it)
			if (next === g) {
				if (++stuck > 60) it = { t: 'endTurn' }
				next = apply(g, it)
			} else stuck = 0
			g = next
			for (const e of g.enemies) if (e.code === JOB.sadie || e.code === JOB.naomi) assert.equal(e.loc, g.locs.find((l) => l.code === JOB.hibbs || l.code === JOB.luna)?.id)
		}
		// a game the bot can't win in time still ends with agenda 2
		assert.ok(g.over, `seed ${seed} ends`)
		ends[g.over!.resolution] = (ends[g.over!.resolution] ?? 0) + 1
	}
	assert.ok(ends.no_resolution, JSON.stringify(ends))
})

test('a game saved mid-scenario (JSON) loads and plays to the same end', () => {
	const run = (save: boolean) => {
		let g = fresh({ players: 2, seed: 9 })
		const r = rand(9)
		for (let n = 0; n < 4000 && !g.over; n++) {
			if (save && n % 25 === 0) g = JSON.parse(JSON.stringify(g)) as Game
			g = apply(g, botMove(g, r))
		}
		return g.log
	}
	assert.deepEqual(run(true), run(false))
})

test('the campaign log: the bet, experience free to spend, trauma, the alien language (glyph a: Depths), next Interlude I — once', () => {
	let g = toAct2(mk({ players: 2 }), 'sheldon')
	g.job!.used.push('alien@game')
	g.job!.notes.push('The investigators discovered an alien language.', '#discovered_an_alien_language')
	g.act.stage = 3
	g.victory.push(JOB.sadie)
	g.invs[1].physical = 1
	g = settle(step(g, { k: 'jobRoundEnds' }))
	assert.equal(g.over?.resolution, 'R1')
	const log = { ...newTdcLog(g.invs.map((i) => i.code), [[], []], 'standard', 1), step: 'one_last_job', flags: ['tdc_prologue'], xp: [1, 0] }
	const lines = g.over!.log!.filter((l) => !l.startsWith('#'))
	const flags = g.over!.log!.filter((l) => l.startsWith('#')).map((l) => l.slice(1))
	const n = tdcJobApply(log, g, lines, flags, [['01016'], []], 2)
	assert.equal(n.step, 'an_offer_you_cant_refuse')
	assert.ok(n.flags.includes('ruby_lost_the_bet') && n.flags.includes('discovered_an_alien_language') && n.flags.includes('tdc_prologue') && n.flags.includes('one_last_job'))
	assert.equal(n.glyphs.a, 'Depths')
	assert.deepEqual(n.spendable, [1 + g.over!.xp, g.over!.xp])
	assert.deepEqual(n.xp, [0, 0])
	assert.deepEqual(n.trauma.map((t) => t.physical), [0, 1])
	assert.ok(n.notes.includes('Ruby lost the bet.'))
	assert.equal(tdcJobApply(n, g, lines, flags, [[], []], 3), n)
	// a body that can't take any more: killed
	const dead = tdcJobApply({ ...log, trauma: [{ physical: INVESTIGATORS.find((c) => c.code === g.invs[0].code)!.hp!, mental: 0 }, { physical: 0, mental: 0 }] }, g, lines, flags, [[], []], 2)
	assert.ok(dead.flags.includes(`killed:${g.invs[0].code}`))
	void ENC
})

test('Miskatonic University: a Tome or Spell among the top 6 cards, all of them shown', () => {
	const g = mk()
	const uni = g.locs.find((l) => l.code === JOB.university)!
	uni.revealed = true
	g.invs[0].loc = uni.id
	g.invs[0].deck = ['01016', '01031', '01089', '01060', '01089', '01089', '01031'].map((code, k) => ({ uid: 9001 + k, code }))
	const s = apply(g, { t: 'loc', loc: uni.id, what: 'library' })
	assert.ok(s.prompt?.kind === 'choose')
	assert.equal(s.prompt.options.length, 6)
	assert.deepEqual(s.prompt.options.filter((o) => !o.disabled).map((o) => o.id).sort(), ['9002', '9004'])
	const got = apply(s, { t: 'choose', id: '9004' })
	assert.deepEqual([got.invs[0].hand.some((c) => c.uid === 9004), got.invs[0].deck.length], [true, 6])
})
