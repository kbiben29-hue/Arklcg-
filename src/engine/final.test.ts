// Dawn of the Final Day (The Feast of Hemlock Vale, Day 3 prelude): setup (Day Three, Morning Crossroads and Old Mill,
// Rachel and Judith at The Crossroads, residents removed), the codex reading the campaign log, Simeon's fireworks,
// the Miasmatic Shadow, Judith under control, The Bliss, the agenda (Bertie's Choice) and the end.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS, PCARDS } from '../data/data'
import { starterDeck } from '../data/decks'
import { apply, canFlipAct, FINAL, finalCodexOpen, isVale, killedIn, locAbilities, newGame, parleyOptions, tokenValue, VALE, valeCode, weaknessPool, connected, bonusAction, type Game, type Step } from './engine'
import { botMove } from './bot'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}
const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
const ALL_MET = { rachel: 1, leah: 1, simeon: 1, william: 1, river: 1, gideon: 1, judith: 1, theo: 1 }
interface Opts {
	players?: number
	flags?: string[]
	rel?: Record<string, number>
	seed?: number
	trauma?: { physical: number; mental: number }[]
}
function fresh(o: Opts = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[0], 1) })),
		difficulty: 'standard',
		seed: o.seed ?? 3,
		scenario: 'dawn_of_the_final_day',
		vale: { rel: o.rel ?? { ...ALL_MET }, added: ['tablet', 'auto_fail'], why: 'work', day: 3, flags: o.flags ?? ['the_longest_night', 'dr_marquez_has_a_plan'] },
		trauma: o.trauma,
	})
}
function toTurn(g: Game): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && n++ < 100) {
		if (g.prompt.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else if (g.prompt.kind === 'pickInv') g = apply(g, { t: 'pickInv', inv: g.prompt.options[0] })
		else g = apply(g, { t: 'continue' })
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
	while (g.prompt?.kind === 'notice') g = apply(g, { t: 'continue' })
	return g
}
const codex = (g: Game, n: number, inv = 0) => read(runSteps(g, { k: 'valeCodex', inv, n }))
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code || valeCode(l.code) === code)!
const resident = (g: Game, code: string) => g.vale!.residents.find((r) => r.code === code)
const options = (g: Game) => (g.prompt as Extract<Game['prompt'], { kind: 'choose' }>).options

test('Final Day: setup — Day 3, Morning Crossroads and Old Mill, Boarding House start, doom per investigator, Rachel and Judith at The Crossroads', () => {
	const g = fresh({ players: 3 })
	assert.ok(isVale(g))
	assert.equal(g.vale!.day, 3)
	assert.equal(g.locs.length, 8)
	assert.ok(g.locs.some((l) => l.code === FINAL.crossroads))
	assert.ok(g.locs.some((l) => l.code === FINAL.mill))
	assert.ok(!g.locs.some((l) => l.code === VALE.crossroads || l.code === VALE.mill))
	assert.equal(at(g, VALE.mill).clues, 1, 'the Morning Old Mill has 1 clue, not per investigator')
	assert.ok(g.invs.every((i) => i.loc === at(g, VALE.boarding).id))
	assert.equal(g.agenda.doom, 3)
	assert.equal(g.encDeck.length, 0)
	assert.equal(resident(g, VALE.rachel)?.loc, at(g, VALE.crossroads).id)
	assert.equal(resident(g, VALE.judith)?.loc, at(g, VALE.crossroads).id)
	// the Morning Crossroads keeps the Day connections
	assert.deepEqual(connected(g, at(g, VALE.crossroads).id).length, 5)
	const t = mk()
	assert.equal(t.prompt?.kind, 'turn')
	assert.equal(tokenValue(t, 'skull', t.invs[0]).v, -3, 'skull is -3 on Day 3')
	assert.equal(t.dawn!.fatigue.length, 2, 'fatigue again')
})

test('Final Day: residents crossed out (or never recorded) are removed, and their codex entries closed', () => {
	const g = mk({ flags: ['simeon_crossed_out', 'judith_crossed_out', 'the_longest_night'], rel: { rachel: 1, leah: 1, william: 1, river: 1, gideon: 1 } })
	assert.deepEqual([...g.final!.gone].sort(), ['judith', 'simeon', 'theo'])
	assert.ok(!resident(g, VALE.judith))
	assert.ok(resident(g, VALE.rachel), 'Mother Rachel always stays')
	assert.ok(g.vale!.codex.includes('7') && g.vale!.codex.includes('8'))
	assert.ok(!g.vale!.codex.includes('2'))
})

test('Final Day: damage and horror can be taken now (no protection from the act)', () => {
	let g = mk()
	const dmg = g.invs[0].damage
	g = read(runSteps(g, { k: 'damage', inv: 0, dmg: 1, hor: 0, direct: true }))
	assert.equal(g.invs[0].damage, dmg + 1)
})

test('Final Day: codex 1 — Mother Rachel only if the Southern Fields were surveyed', () => {
	let g = codex(mk({ flags: [] }), 1)
	assert.equal(g.prompt?.kind, 'turn', 'you cannot reach the matron')
	assert.ok(g.vale!.codex.includes('1'))
	g = codex(mk({ rel: { ...ALL_MET, rachel: 2 } }), 1)
	assert.equal(g.prompt?.kind, 'choose')
	const t = read(apply(g, { t: 'choose', id: 'thanks' }))
	assert.equal(t.vale!.rel.rachel, 3)
	assert.ok(t.dawn!.flags.includes('learned_their_place'))
	assert.deepEqual(t.dawn!.xp, [1])
	const a = read(apply(g, { t: 'choose', id: 'accuse' }))
	assert.equal(a.vale!.rel.rachel, 1)
	assert.deepEqual(a.dawn!.xp, [1])
})

test('Final Day: codex 2 — Leah +1 if Simeon is crossed out, +2 (and 2 XP) if he is alive', () => {
	let g = codex(mk({ players: 2 }), 2)
	assert.equal(g.vale!.rel.leah, 3)
	assert.deepEqual(g.dawn!.xp, [2, 2])
	g = codex(mk({ flags: ['the_longest_night', 'simeon_crossed_out'] }), 2)
	assert.equal(g.vale!.rel.leah, 2)
	assert.deepEqual(g.dawn!.xp, [1])
})

test('Final Day: codex 4, 5, 6, 8 read who stood by you in The Longest Night', () => {
	let g = codex(mk({ flags: ['william_stood_by_you', 'william_took_heart'] }), 4)
	assert.ok(g.dawn!.flags.includes('william_is_resolved'))
	assert.equal(g.vale!.rel.william, 2)
	g = codex(mk(), 4)
	assert.ok(!g.dawn!.flags.includes('william_is_resolved'))
	assert.equal(g.vale!.rel.william, 2)
	// River: both stood by you and the scheme is in motion
	g = codex(mk({ flags: ['river_stood_by_you', 'scheme_is_in_motion'] }), 5)
	assert.ok(g.dawn!.flags.includes('river_is_reclaiming_their_legacy'))
	assert.equal(g.vale!.rel.river, 2)
	const res = mk().invs[0].resources
	g = codex(mk({ flags: ['river_stood_by_you'] }), 5)
	assert.equal(g.vale!.rel.river, 1)
	assert.equal(g.invs[0].resources, res + 3)
	// Gideon
	g = codex(mk({ flags: ['gideon_stood_by_you'] }), 6)
	assert.equal(g.vale!.rel.gideon, 2)
	const hand = mk().invs[0].hand.length
	g = codex(mk(), 6)
	assert.equal(g.invs[0].hand.length, hand + 3)
	// Theo: second thoughts, or a package to deliver to The Commons (codex 16)
	g = codex(mk({ flags: ['theo_stood_by_you'] }), 8)
	assert.ok(g.dawn!.flags.includes('theo_is_having_second_thoughts'))
	g = codex(mk(), 8)
	assert.ok(g.final!.package)
	g = codex(g, 16)
	assert.equal(g.vale!.rel.theo, 2)
	assert.deepEqual(g.dawn!.xp, [1])
	assert.ok(!g.final!.package)
})

test('Final Day: codex 7 spawns the Miasmatic Shadow; Judith comes with you if she stood by you, else a random discard', () => {
	let g = codex(mk({ flags: ['judith_stood_by_you'] }), 7)
	const sh = g.enemies.find((e) => e.code === FINAL.shadow)
	assert.ok(sh)
	assert.equal(sh!.loc, at(g, VALE.crossroads).id)
	assert.equal(sh!.engaged, null, 'Aloof')
	assert.deepEqual(g.final!.allies, [{ code: VALE.judith, owner: 0 }])
	assert.ok(!resident(g, VALE.judith))
	assert.ok(g.dawn!.flags.includes('you_backed_judith_up'))
	assert.equal(g.vale!.rel.judith, 2)
	g = runSteps(g, { k: 'say', text: 'turn' })
	assert.ok(bonusAction(g, g.invs[0], 'fight'), "Judith's extra fight action")
	// spend it: with no actions left, fighting the Shadow still works once
	g.invs[0].actions = 0
	g.invs[0].loc = g.enemies[0].loc
	g.enemies[0].engaged = 0
	const f = apply(g, { t: 'fight', enemy: g.enemies[0].uid })
	assert.notEqual(f, g)
	assert.deepEqual(f.final!.extra[0], ['fight'])
	// Relationship Level 4 is enough too
	assert.equal(codex(mk({ rel: { ...ALL_MET, judith: 4 } }), 7).final!.allies.length, 1)
	// otherwise: 1 card at random from your hand
	const h = mk()
	const n = h.invs[0].hand.length
	g = codex(h, 7)
	assert.equal(g.final!.allies.length, 0)
	assert.equal(g.invs[0].hand.length + g.invs[0].discard.length, n, 'one card from hand went to the discard pile')
	assert.equal(g.invs[0].discard.length, 1)
	assert.equal(g.vale!.rel.judith, 2)
})

test('Final Day: the Miasmatic Shadow can only be hurt by Spell/Relic/Science cards, and lunges when you discard at its location', () => {
	let g = codex(mk({ flags: ['judith_stood_by_you'] }), 7)
	const uid = g.enemies.find((e) => e.code === FINAL.shadow)!.uid
	g = runSteps(g, { k: 'hitEnemy', inv: 0, enemy: uid, n: 2 })
	assert.equal(g.enemies.find((e) => e.uid === uid)?.damage ?? 0, 0)
	// discarding at its location wakes it
	g.invs[0].loc = at(g, VALE.crossroads).id
	const c = g.invs[0].hand[0]
	g = runSteps(g, { k: 'valeDiscardPaid', inv: 0, uids: [c.uid], data: 0 })
	assert.ok(g.log.some((l) => /lunges/.test(l)))
})

test('Final Day: codex 9 — Ms. Olmstead sends William to the Mill, Theo to Tad’s, River to the Boarding House', () => {
	let g = codex(mk({ players: 2 }), 9)
	assert.deepEqual(options(g).map((o) => o.id), ['william', 'theo', 'river'])
	g = read(apply(g, { t: 'choose', id: 'river' }))
	assert.equal(resident(g, VALE.river)?.loc, at(g, VALE.boarding).id)
	g = apply(g, { t: 'choose', id: '1' })
	g = read(apply(g, { t: 'choose', id: 'william' }))
	assert.equal(resident(g, VALE.william)?.loc, at(g, FINAL.mill).id)
	// a crossed-out resident can't come
	const x = codex(mk({ flags: ['theo_crossed_out', 'the_longest_night'] }), 9)
	assert.ok(options(x).find((o) => o.id === 'theo')!.disabled)
})

test('Final Day: without Simeon’s plan — codex 10/15 draw or gain, 11 brings Gideon, 13 Leah, 14 costs 5 for an Item (once each)', () => {
	let g = codex(mk(), 10)
	assert.deepEqual(options(g).map((o) => o.id), ['draw', 'gain'])
	g = read(apply(g, { t: 'choose', id: 'gain' }))
	assert.ok(!finalCodexOpen(g, g.invs[0], 10))
	g = codex(g, 11)
	assert.equal(resident(g, VALE.gideon)?.loc, at(g, VALE.chapel).id)
	g = codex(g, 13)
	assert.equal(resident(g, VALE.leah)?.loc, at(g, VALE.atwood).id)
	g.invs[0].resources = 6
	g = codex(g, 14)
	assert.equal(g.prompt?.kind, 'choose')
	g = apply(g, { t: 'choose', id: 'yes' })
	assert.equal(g.invs[0].resources, 1)
	assert.ok(!finalCodexOpen(g, g.invs[0], 14))
	const two = mk({ players: 2 })
	assert.ok(finalCodexOpen(codex(two, 14, 0), two.invs[1], 14), 'another investigator may read it again')
})

test('Final Day: Simeon’s plan — codex 10/11/14/15 are skill tests to hide fireworks, repeatable until they succeed', () => {
	let g = mk({ players: 2, flags: ['the_longest_night', 'simeon_plan_is_underway'] })
	assert.ok(g.final!.plan)
	g = codex(g, 10)
	assert.deepEqual(options(g).map((o) => o.id), ['w', 'c'])
	g = apply(g, { t: 'choose', id: 'c' })
	assert.equal(g.test?.skill, 'c')
	assert.equal(g.test?.diff, 3)
	// the chapel plan brings Gideon if he isn't in play, and tests agility (2)
	let c = codex(mk({ flags: ['plan_is_underway'] }), 11)
	assert.ok(resident(c, VALE.gideon))
	assert.equal(c.test?.skill, 'a')
	assert.equal(c.test?.diff, 2)
	// a failure leaves the codex open; a success tallies a firework and closes it
	let x = mk({ players: 2, flags: ['simeon_plan_is_underway'] })
	assert.ok(finalCodexOpen(x, x.invs[0], 15))
	x = read(runSteps(x, { k: 'finalFirework', inv: 0, n: 15 }))
	assert.equal(x.final!.fireworks, 1)
	assert.ok(!finalCodexOpen(x, x.invs[0], 15))
	x = read(runSteps(x, { k: 'finalFirework', inv: 1, n: 14 }))
	x = read(runSteps(x, { k: 'end', res: 'R2' }))
	assert.ok(x.over!.log!.some((l) => /full of fireworks/.test(l)))
	assert.ok(x.dawn!.flags.includes('the_vale_is_full_of_fireworks'))
	// too few: no fireworks
	let y = mk({ players: 2, flags: ['simeon_plan_is_underway'] })
	y = read(runSteps(y, { k: 'finalFirework', inv: 0, n: 10 }))
	y = read(runSteps(y, { k: 'end', res: 'R2' }))
	assert.ok(!y.dawn!.flags.includes('the_vale_is_full_of_fireworks'))
})

test('Final Day: The Old Mill (Morning) — ➤➤ discover its clue instead of a codex', () => {
	let g = mk()
	g = read(runSteps(g, { k: 'say', text: 'x' }))
	g.invs[0].loc = at(g, FINAL.mill).id
	const ab = locAbilities(g, g.invs[0])
	assert.deepEqual(ab.map((a) => a.what), ['millClue'])
	g = read(apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'millClue' }))
	assert.equal(g.invs[0].clues, 1)
	assert.equal(g.invs[0].actions, 1)
	assert.equal(locAbilities(g, g.invs[0]).length, 0)
})

test('Final Day: parley — Mother Rachel at The Crossroads (codex 1), Judith costs 3 resources on Day 3', () => {
	const g = mk()
	g.invs[0].loc = at(g, VALE.crossroads).id
	const p = parleyOptions(g, g.invs[0])
	assert.ok(p.some((o) => o.code === VALE.rachel && /codex 1/.test(o.label)))
	assert.ok(p.some((o) => o.code === VALE.judith && /spend 3 resources/.test(o.label)))
})

test('Final Day: flipping the act (The Bliss) — 2 bonus XP for you, and 1 mental trauma or a basic Madness weakness', () => {
	let g = mk({ players: 2 })
	assert.ok(canFlipAct(g))
	g = apply(g, { t: 'advanceAct' })
	g = read(apply(g, { t: 'choose', id: 'yes' }))
	assert.deepEqual(g.dawn!.xp, [2, 0])
	const t = read(apply(g, { t: 'choose', id: 'trauma' }))
	assert.equal(t.invs[0].mental, 1)
	assert.ok(!canFlipAct(t))
	const m = read(apply(g, { t: 'choose', id: 'madness' }))
	const code = m.final!.bliss!.madness!
	assert.ok(PCARDS[code]?.subtype === 'basicweakness')
	assert.ok(m.invs[0].deck.some((c) => c.code === code))
	assert.equal(m.invs[0].mental, 0)
})

test('Final Day: the agenda (Bertie’s Choice) — R2 if Bertie had an epiphany, R1 otherwise (Dr. Marquez has a hunch)', () => {
	let g = read(runSteps(mk({ flags: ['the_longest_night', 'bertie_had_an_epiphany'] }), { k: 'advanceAgenda' }))
	assert.equal(g.over?.resolution, 'R2')
	g = read(runSteps(mk(), { k: 'advanceAgenda' }))
	assert.equal(g.over?.resolution, 'R1')
	assert.ok(g.dawn!.flags.includes('dr_marquez_has_a_hunch'))
	assert.ok(g.dawn!.flags.includes('dr_marquez_ready_for_fate_of_vale'))
	// everyone defeated: no resolution, 1 doom on the lead investigator next time
	let x = mk()
	x = read(runSteps(x, { k: 'damage', inv: 0, dmg: 20, hor: 0, direct: true }))
	assert.equal(x.over?.resolution, 'no_resolution')
	assert.ok(x.dawn!.flags.includes('doom_on_lead'))
})

test('Final Day: killed investigators show up in the log as reinforcements', () => {
	assert.deepEqual(killedIn(['killed:01001', 'x', 'killed:02002']), ['01001', '02002'])
	const roland = INVESTIGATORS.find((c) => c.name === 'Roland Banks')!
	const g = fresh({ flags: ['the_longest_night', 'killed:01004', `reinforced:${roland.code}`] })
	assert.ok(g.log.some((l) => l === 'Roland Banks joins the survey.'))
})

for (const players of [1, 2, 3, 4]) {
	test(`Final Day: the bot plays the whole prelude with ${players} investigator${players > 1 ? 's' : ''}`, () => {
		for (const seed of [1, 2, 3]) {
			const r = rand(seed * 11 + players)
			const flags = seed === 2 ? ['the_longest_night', 'bertie_had_an_epiphany', 'simeon_plan_is_underway', 'judith_stood_by_you', 'theo_stood_by_you'] : seed === 3 ? ['simeon_crossed_out', 'plan_is_underway'] : ['the_longest_night']
			let g = fresh({ players, seed, flags })
			let moves = 0
			while (!g.over && moves < 6000) {
				assert.ok(g.prompt, `stuck without a prompt (round ${g.round}, ${g.phase}) ${JSON.stringify(g.steps.slice(0, 3))}`)
				g = apply(g, botMove(g, r))
				moves++
			}
			assert.ok(g.over, `seed ${seed} did not finish`)
			assert.ok(['R1', 'R2', 'no_resolution'].includes(g.over!.resolution))
		}
	})
}

test('Final Day: reinforcements — the killed investigator is replaced, no trauma, half the earned experience (rounded up)', async () => {
	const { needsReinforcements, reinforce, reinforcementXp } = await import('../store')
	const log = {
		updated: 0, investigators: ['01001', '01004'], rel: {}, added: [], decks: [['a'], ['b']], xp: [4, 7], xpLocked: [0, 0],
		trauma: [{ physical: 1, mental: 0 }, { physical: 2, mental: 1 }], flags: ['killed:01004'],
	}
	assert.deepEqual(needsReinforcements(log), [1])
	assert.equal(reinforcementXp(log, 1), 4)
	const next = reinforce(log, 1, '01002', ['c'])
	assert.deepEqual(next.investigators, ['01001', '01002'])
	assert.deepEqual(next.decks, [['a'], ['c']])
	assert.deepEqual(next.trauma![1], { physical: 0, mental: 0 })
	assert.deepEqual(next.trauma![0], { physical: 1, mental: 0 })
	assert.deepEqual(next.xp, [4, 4])
	assert.ok(next.flags!.includes('reinforced:01002'))
	assert.deepEqual(needsReinforcements(next), [])
})
