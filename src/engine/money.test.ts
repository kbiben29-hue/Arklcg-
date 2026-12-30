// Children of Blood, the interlude Friends in Low Places and Scenario III: Blood Money.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BLOOD_BLIGHT, ENC } from '../data/data'
import { cobApply, cobInterludeDone, cobMeeting, newCobLog, type CobLog } from '../store'
import { actCard, agendaCard, apply, bloodTotal, COBC, cobMoveCost, connected, enemyHp, enemyStat, inBag, locAbilities, MONEY, MONEY_AT, MONEY_LINKS, parleyOptions, type Game, type Step } from './engine'
import { bring, by, fresh, last, pickOf, playOut, put, settle, step, titleOf, toTurn, type O } from './cobtest'

const mk = (o: O = {}) => toTurn(fresh(o, 'blood_money'))
const steps = (g: Game, ...s: Step[]) => settle(step(g, ...s))
const foe = (g: Game, code: string) => g.enemies.find((e) => e.code === code)!
/** Everyone in one room, seen, with nobody on them. */
const go = (g: Game, code: string, clues = 0) => {
	g = structuredClone(g)
	by(g, code).revealed = true
	for (const i of g.invs) (i.loc = by(g, code).id), (i.clues = clues)
	return g
}
const use = (g: Game, what: string) => apply(g, { t: 'loc', loc: g.invs[0].loc!, what })
const can = (g: Game, what: string) => locAbilities(g, g.invs[0]).some((a) => a.what === what)
/** First answer to every question until the next turn. */
function click(g: Game, pass = true): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && !g.over && n++ < 80) {
		g = settle(g, pass)
		if (g.prompt?.kind === 'choose') g = pickOf(g, g.prompt.options[0].id)
		else if (g.prompt?.kind === 'pickHand') g = apply(g, { t: 'pickHand', uids: g.invs[g.prompt.inv].hand.slice(0, g.prompt.count).map((c) => c.uid) } as never)
	}
	return g
}
const act2 = (o: O = {}) => {
	const g = mk(o)
	g.enemies = g.enemies.filter((e) => e.code !== MONEY.priscilla)
	return steps(g, { k: 'moneyRoundEnds' })
}
const act3 = (o: O = {}) => {
	let g = go(act2(o), MONEY.study, 3)
	g = click(apply(g, { t: 'move', loc: by(g, MONEY.bedroom).id }))
	assert.equal(g.act.stage, 3)
	return g
}

test('setup: rooms, guests, bosses by difficulty and by the log, sets, a cultist token', () => {
	for (const players of [1, 2, 3, 4]) {
		const g = mk({ players })
		assert.deepEqual(g.locs.map((l) => l.code).sort(), [MONEY.foyer, MONEY.dining, MONEY.study, MONEY.kitchen, MONEY.office].sort())
		assert.equal(g.enemies.filter((e) => e.code === MONEY.guest).length, Math.min(3, players))
		assert.equal(foe(g, MONEY.priscilla).loc, by(g, MONEY.dining).id)
		assert.equal(g.encDeck.filter((c) => c === MONEY.guest).length, 3)
		assert.equal(g.encDeck.some((c) => ENC[c].set === 'afflicted'), players >= 3)
		assert.ok(![...g.encDeck, ...g.setAside].includes(COBC.rituals), 'Morbid Rituals are not gathered')
		assert.equal(g.setAside.filter((c) => MONEY.children.includes(c)).length, 6)
		assert.equal(g.setAside.filter((c) => ENC[c].set === 'sanguine_secrets').length, 4)
		assert.equal(g.encDeck.filter((c) => c === MONEY.lock).length, 2)
		assert.equal(inBag(g, 'cultist'), 1)
	}
	assert.equal(mk({ difficulty: 'easy' }).money!.howard, '13084')
	assert.equal(mk({ difficulty: 'hard' }).money!.julia, '13089')
	const g = mk({ flags: ['killed_julia_stern', 'defeated_zburamoarte'] })
	assert.equal(g.money!.julia, null)
	assert.equal(agendaCard({ ...g, agenda: { ...g.agenda, stage: 2 } }).code, '13071')
	assert.equal(agendaCard({ ...mk(), agenda: { ...g.agenda, stage: 2 } }).code, '13070')
})
test('the map: the printed connections, card by card; no line crosses another', () => {
	const PRINTED: Record<string, string[]> = {
		'13076': ['13077', '13078'], '13077': ['13076', '13078', '13079', '13080'], '13078': ['13076', '13077', '13079', '13081'],
		'13079': ['13077', '13078', '13082'], '13080': ['13077'], '13081': ['13078'], '13082': ['13079'],
	}
	const g = act2()
	for (const l of g.locs) assert.deepEqual(connected(g, l.id).map((id) => g.locs.find((x) => x.id === id)!.code).sort(), PRINTED[l.code])
	const h = act3()
	assert.equal(connected(h, by(h, MONEY.night).id).length, 2)
	const side = (p: number[], q: number[], r: number[]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))
	const seg = MONEY_LINKS.map(([a, b]) => [MONEY_AT[a], MONEY_AT[b]])
	for (const [p, q] of seg) for (const [r, s] of seg) {
		if ([p, q].some((x) => x === r || x === s)) continue
		assert.ok(!(side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0))
	}
})
test('Codex A: every symbol; a symbol sealed on an enemy is passed over', () => {
	const talk = (tok: string, her = true, extra: string[] = []) => {
		let g = go(mk(), MONEY.study)
		g.invs[0].resources = 5
		if (!her) g.enemies = g.enemies.filter((e) => e.code !== MONEY.priscilla)
		g.bag = ['0', '-1', tok, ...extra]
		const e = foe(g, MONEY.guest)
		g = apply(g, { t: 'parley', code: `e${e.uid}` })
		assert.equal(g.invs[0].resources, 3)
		assert.equal(g.invs[0].actions, 3, 'it takes no action')
		return { g: settle(g), uid: e.uid }
	}
	for (const tok of ['skull', 'blood', 'tablet', 'elder_thing']) {
		const { g, uid } = talk(tok)
		const on = ['skull', 'blood'].includes(tok) ? foe(g, MONEY.priscilla).uid : uid
		assert.deepEqual(g.money!.sealed, { [on]: [tok] })
		assert.ok(!g.bag.includes(tok))
		assert.equal(g.enemies.find((e) => e.uid === uid)!.exhausted, true)
		if (tok === 'elder_thing') assert.match(titleOf(g)!, /swift exit/)
	}
	const alone = talk('skull', false)
	assert.deepEqual(alone.g.money!.sealed, { [alone.uid]: ['skull'] })
	const b = talk('blood').g
	assert.equal(bloodTotal(b), 1, 'a blood token sealed on an enemy still counts')
	const s = talk('elder_sign').g
	assert.equal(s.invs[0].clues, 1)
	assert.deepEqual(s.money!.sealed, {})
	const c = talk('cultist')
	assert.ok(!c.g.enemies.some((e) => e.uid === c.uid))
	assert.ok(c.g.encDiscard.includes(MONEY.guest))
	assert.equal(c.g.enemies.filter((e) => [COBC.cultist, COBC.zealot].includes(e.code)).length, 1)
	assert.equal(c.g.setAside.filter((x) => ENC[x].set === 'sanguine_secrets').length, 3)
	const f = talk('auto_fail')
	assert.equal(f.g.invs[0].damage + f.g.invs[0].horror, 1)
	assert.match(titleOf(f.g)!, /staggers off/)
	// a second skull in the bag is no new symbol
	let g = go(mk(), MONEY.study)
	g.bag = ['skull', '0']
	g.money!.sealed = { [foe(g, MONEY.priscilla).uid]: ['skull'] }
	g = settle(step(g, { k: 'moneyChat', inv: 0, choice: 'money', data: foe(g, MONEY.guest).uid }))
	assert.equal(foe(g, MONEY.guest).exhausted, false)
	assert.deepEqual(g.bag, ['skull', '0'])
})
test('Codex B: sealed tokens become doubts, a test adds one; with 4 she leaves, and act 1 ends with the round', () => {
	let g = go(mk({ players: 2 }), MONEY.dining, 2)
	const her = foe(g, MONEY.priscilla)
	g.money!.sealed = { [her.uid]: ['skull', 'cultist', 'blood'] }
	const o = parleyOptions(g, g.invs[0]).find((x) => x.code === `e${her.uid}`)!
	assert.ok(o.ok)
	assert.equal(parleyOptions({ ...g, invs: g.invs.map((i) => ({ ...i, clues: 1 })) }, { ...g.invs[0], clues: 1 }).find((x) => x.code === o.code)!.ok, false, 'your own clues')
	const doom = g.agenda.doom
	g = settle(apply(g, { t: 'parley', code: o.code }))
	assert.equal(g.invs[0].clues, 0)
	assert.equal(g.money!.horror, 3)
	assert.deepEqual(g.money!.sealed, {})
	g.invs[1].horror = 2
	g = settle(pickOf(g, '1:w'))
	assert.ok(!g.enemies.some((e) => e.code === MONEY.priscilla))
	assert.equal(g.agenda.doom, doom, 'she was not defeated')
	g = settle(pickOf(g, 'gain'))
	g = settle(pickOf(g, 'heal'))
	assert.equal(g.invs[1].horror, 0)
	g = steps(g, { k: 'moneyRoundEnds' })
	assert.equal(g.act.stage, 2)
	assert.equal(actCard(g).code, '13074')
	assert.ok(by(g, MONEY.bedroom) && by(g, MONEY.balcony))
	assert.equal(g.setAside.filter((c) => c === MONEY.rebirth || ENC[c].set === 'sanguine_secrets').length, 0)
	const h = act2({ difficulty: 'hard' })
	assert.ok(!by(h, MONEY.balcony), 'no Balcony on Hard')
})
test('the rooms: Foyer, Dining Hall, Study, Kitchen, Office', () => {
	let g = go(mk({ players: 2 }), MONEY.foyer)
	assert.ok(!can(g, 'mingle'))
	by(g, MONEY.study).revealed = true
	by(g, MONEY.kitchen).revealed = true
	g = settle(use(g, 'mingle'))
	assert.equal(by(g, MONEY.study).clues, 1)
	assert.equal(by(g, MONEY.kitchen).clues, 0, 'not where there is Victory')
	g = go(mk(), MONEY.dining)
	const her = foe(g, MONEY.priscilla)
	assert.equal(enemyStat(g, her, 'fight'), 2)
	assert.equal(enemyStat(g, her, 'evade'), 1)
	g = settle(step(g, { k: 'moneyTrip', inv: 0, enemy: her.uid }))
	g = settle(pickOf(g, 'yes'))
	assert.equal(foe(g, MONEY.priscilla).damage, 1)
	assert.equal(settle(step(g, { k: 'moneyTrip', inv: 0, enemy: her.uid })).prompt?.kind, 'turn', 'once per turn')
	g = go(mk(), MONEY.study)
	by(g, MONEY.study).clues = 1
	g.encDeck = [COBC.voices, ...g.encDeck]
	g = settle(apply(g, { t: 'investigate' }), false)
	assert.ok(g.invs[0].threat.some((t) => t.code === COBC.voices), 'a failed investigation draws a card')
	g = go(mk({ players: 2 }), MONEY.kitchen)
	by(g, MONEY.kitchen).clues = 1
	g = steps(g, { k: 'discover', inv: 0, n: 1 })
	assert.deepEqual(g.invs.map((i) => i.horror), [1, 1])
	g = go(mk(), MONEY.office)
	by(g, MONEY.office).clues = 2
	const r = g.invs[0].resources
	g = settle(pickOf(step(g, { k: 'discover', inv: 0, n: 1 }), 'money'))
	assert.equal(g.invs[0].resources, r + 2)
	assert.equal(by(g, MONEY.office).clues, 2)
	g = steps(g, { k: 'discover', inv: 0, n: 1 })
	assert.equal(by(g, MONEY.office).clues, 1, 'only once per game')
})
test('the Master Bedroom asks 3 clues each where you come from; Howard Wilkes attacks, or arrives exhausted', () => {
	let g = go(act2({ players: 2 }), MONEY.study, 2)
	const bed = by(g, MONEY.bedroom).id
	assert.ok(cobMoveCost(g, g.invs[0], bed) >= 9)
	assert.equal(apply(g, { t: 'move', loc: bed }), g)
	g.invs[0].clues = 4
	g = settle(apply(g, { t: 'move', loc: bed }))
	assert.equal(g.invs[0].clues + g.invs[1].clues, 0)
	assert.equal(g.act.stage, 3)
	assert.equal(g.invs[0].damage, 2)
	assert.equal(g.invs[0].horror, 2)
	assert.equal(g.invs[1].damage, 0)
	assert.equal(enemyHp(g, foe(g, '13085')), 10)
	g = click(g)
	assert.ok(by(g, MONEY.night), 'Bloody Night')
	assert.equal(g.agenda.stage, 2, 'agenda 1 advances at once')
	assert.ok(foe(g, '13088'), 'Julia Stern is back')
	const h = act3({ flags: ['defeated_zburamoarte', 'killed_julia_stern'] })
	assert.equal(foe(h, '13085').exhausted, true)
	assert.equal(h.invs[0].damage, 0)
	assert.ok(foe(h, MONEY.spawn), 'a Spawn of Zburamoarte in her place')
})
test('Howard Wilkes: damage readies him, or he lashes out; Julia Stern and he hurt each other', () => {
	let g = act3()
	g.enemies = g.enemies.filter((e) => e.code === '13085')
	const e = foe(g, '13085')
	Object.assign(e, { exhausted: true, engaged: null })
	g = settle(step(g, { k: 'hitEnemy', inv: 0, enemy: e.uid, n: 1 }))
	assert.equal(foe(g, '13085').exhausted, false)
	const [d, h] = [g.invs[0].damage, g.invs[0].horror]
	g = settle(step(g, { k: 'hitEnemy', inv: 0, enemy: e.uid, n: 1 }))
	assert.deepEqual([g.invs[0].damage, g.invs[0].horror], [d + 1, h + 1])
	g = bring(g, '13088', e.loc!, { exhausted: true })
	g = steps(g, { k: 'moneyEnemyEnds' })
	assert.equal(foe(g, '13085').damage, 4)
	assert.equal(foe(g, '13088').damage, 2)
	foe(g, '13085').damage = 7
	g = steps(g, { k: 'hitEnemy', inv: 0, enemy: e.uid, n: 1 })
	assert.equal(g.over?.resolution, 'R1')
	assert.equal(g.over!.xp >= 2, true)
	assert.ok(g.over!.log!.includes('#stopped_the_children_of_blood'))
})
test('act 3: lead the guests away, get them out, resign (R2); before that, leaving is no resolution', () => {
	let g = go(act3(), MONEY.dining, 1)
	g.enemies = []
	g = bring(bring(g, MONEY.guest, by(g, MONEY.dining).id), MONEY.guest, by(g, MONEY.dining).id)
	g = settle(pickOf(use(g, 'usher'), 'clues'))
	g = settle(pickOf(g, by(g, MONEY.night).id))
	assert.equal(g.enemies.filter((e) => e.loc === by(g, MONEY.night).id).length, 2)
	g = go(g, MONEY.night)
	g.invs[0].actions = 3
	g = settle(pickOf(use(g, 'hide'), String(last(g).uid)))
	assert.deepEqual(g.money!.beneath, [MONEY.guest])
	const before = g.victory.reduce((n, c) => n + (ENC[c]?.victory ?? 0), 0) + g.locs.filter((l) => l.revealed && !l.clues).reduce((n, l) => n + (ENC[l.code].victory ?? 0), 0)
	g = settle(use(g, 'resign'))
	assert.equal(g.over?.resolution, 'R2')
	assert.equal(g.over!.xp, before + 1)
	assert.deepEqual(g.over!.trauma[0], { physical: 1, mental: 1 })
	const n = settle(use(mk(), 'resign'))
	assert.equal(n.over?.resolution, 'no_resolution')
	assert.ok(n.over!.log!.includes('#lost_the_campaign'))
})
test('the Balcony: three tests, and even an Elite goes over', () => {
	let g = go(act3(), MONEY.balcony)
	g.enemies = g.enemies.filter((e) => e.code === '13085')
	Object.assign(g.enemies[0], { loc: by(g, MONEY.balcony).id, engaged: 0 })
	g.enemies[0].exhausted = true
	g = settle(use(g, 'shove'))
	assert.equal(g.over?.resolution, 'R1')
})
test('agendas: Victory 0, the Children rise, blood for those who cannot; then predators bring up Monsters', () => {
	let g = mk()
	g.enemies.find((e) => e.code === MONEY.guest)!.damage = 0
	g = steps(g, { k: 'hitEnemy', inv: 0, enemy: foe(g, MONEY.guest).uid, n: 1 })
	assert.deepEqual(g.victory, [MONEY.guest])
	assert.equal(g.agenda.doom, 1, 'Doomed')
	g.victory = Array(8).fill(MONEY.guest)
	g.agenda.stage = 2
	const blood = bloodTotal(g)
	g = steps(g, { k: 'advanceAgenda' })
	assert.equal(g.agenda.stage, 3)
	assert.equal(g.enemies.filter((e) => MONEY.children.includes(e.code) && e.exhausted).length, 6)
	assert.equal(bloodTotal(g), blood + 2)
	const at = by(g, MONEY.kitchen).id
	g.enemies = []
	g.encDeck.push(MONEY.children[0])
	g = bring(bring(g, MONEY.guest, at), MONEY.spawn, at)
	g = steps(g, { k: 'cobPredate', enemy: last(g).uid })
	if (g.prompt?.kind === 'choose') g = settle(pickOf(g, g.prompt.options[0].id))
	assert.ok(!g.enemies.some((e) => e.code === MONEY.guest) && !g.encDiscard.includes(MONEY.guest))
	assert.equal(g.enemies.length, 2)
	assert.ok(last(g).exhausted)
	g = steps(g, { k: 'advanceAgenda' })
	assert.equal(g.over?.resolution, 'investigator_defeat')
	assert.ok(g.over!.log!.includes(`#killed:${g.invs[0].code}`))
})
test('a defeated Ally goes to the victory display under agendas 1 and 2', () => {
	let g = put(mk(), COBC.reynolds)
	g = steps(g, { k: 'cobGrislyHit', inv: 0, choice: `a${g.invs[0].play.at(-1)!.uid}` })
	g = steps(g, { k: 'cobGrislyHit', inv: 0, choice: `a${g.invs[0].play.at(-1)!.uid}` })
	assert.ok(g.victory.includes(COBC.reynolds))
})
test('Arcane Lock, Sanguine Rebirth, the Master Bedroom’s surge', () => {
	let g = go(mk(), MONEY.study)
	g.enemies = []
	g = steps(g, { k: 'revealEnc', inv: 0, code: MONEY.lock })
	assert.equal(cobMoveCost(g, g.invs[0], by(g, MONEY.dining).id), 1)
	g = steps(g, { k: 'revealEnc', inv: 0, code: MONEY.lock })
	assert.equal(g.encDiscard.filter((c) => c === MONEY.lock).length, 1, 'one per location')
	g = settle(pickOf(use(g, 'unlock'), 'i'))
	assert.equal(cobMoveCost(g, g.invs[0], by(g, MONEY.dining).id), 0)
	g = bring(g, COBC.zealot, by(g, MONEY.office).id)
	g = steps(g, { k: 'revealEnc', inv: 0, code: MONEY.rebirth })
	g = steps(g, { k: 'hitEnemy', inv: 0, enemy: last(g).uid, n: 9 })
	assert.equal(foe(g, MONEY.spawn).loc, by(g, MONEY.office).id)
	assert.ok(!g.encDiscard.includes(MONEY.rebirth))
	let h = go(act2(), MONEY.bedroom)
	h.phase = 'mythos'
	h.encDeck = [COBC.voices, COBC.voices, COBC.voices, ...h.encDeck]
	h = steps(h, { k: 'mythosDraw', inv: 0 })
	assert.equal(h.invs[0].threat.length, 2, 'only the first one')
})
test('Charlie Kane: two more ally slots, and an Ally for 2 less', () => {
	let g = mk({ players: 1 })
	g.invs[0].resources = 9
	const ally = '01018' // Beat Cop
	g.invs[0].hand.push({ uid: g.uid++, code: COBC.charlie }, { uid: g.uid++, code: ally })
	g = settle(apply(g, { t: 'play', uid: g.invs[0].hand.at(-2)!.uid }))
	assert.match(titleOf(g)!, /knows a guy/)
	const had = g.invs[0].resources
	g = settle(pickOf(g, String(g.invs[0].hand.find((c) => c.code === ally)!.uid)))
	assert.equal(g.invs[0].resources, had - 2)
	assert.ok([COBC.charlie, ally].every((c) => g.invs[0].play.some((x) => x.code === c)))
})
test('the interlude: 12 tokens, thanks, or Charlie Kane; New Horizons’ experience is free at last', () => {
	const base: CobLog = { ...newCobLog(['01001', '02002'], [[], []], 'standard', 1), step: 'friends_in_low_places', xp: [4, 3], spendable: [1, 0], flags: ['killed_julia_stern', 'completed_their_search'] }
	assert.equal(cobMeeting({ ...base, blood: 12 }, 'join'), 'flees')
	assert.deepEqual(cobInterludeDone({ ...base, blood: 12 }, 'flees', 0, 2).trauma.map((t) => t.mental), [1, 1])
	const t = cobInterludeDone(base, cobMeeting(base, 'thank'), 0, 2)
	assert.deepEqual([t.spendable, t.xp, t.step], [[7, 5], [0, 0], 'blood_money'])
	assert.deepEqual(cobInterludeDone(t, 'thank', 0, 3), t)
	assert.equal(cobMeeting(base, 'join'), 'comes')
	assert.deepEqual(cobInterludeDone(base, 'comes', 1, 2).story, [[], ['13105']])
	assert.equal(cobMeeting({ ...base, flags: ['killed_julia_stern'] }, 'join'), 'refuses')
	assert.equal(cobMeeting({ ...base, story: [[BLOOD_BLIGHT], []] }, 'join'), 'refuses')
})
test('the campaign log after Blood Money', () => {
	const g = settle(use(mk(), 'resign'))
	const l: CobLog = { ...newCobLog([g.invs[0].code], [[]], 'standard', 1), step: 'blood_money' }
	const n = cobApply(l, g, [[]], { bearers: {}, pay: null }, 2)
	assert.equal(n.step, 'cob_epilogue')
	assert.ok(n.flags.includes('failed_to_stop_the_children_of_blood'))
	assert.deepEqual(n.trauma[0], { physical: 1, mental: 1 })
	assert.deepEqual(cobApply(n, g, [[]], { bearers: {}, pay: null }, 3), n)
})
test('the bot plays Blood Money to the end, 1–4 investigators, every difficulty', () => {
	const seen: Record<string, number> = {}
	let far = 0
	// (any ending but defeat is about 1 game in 20 for the bot: 40 games were too few to count on one)
	for (let k = 0; k < 100; k++) {
		const g = fresh({ players: 1 + (k % 4), seed: 1900 + k, difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[(k >> 2) % 4], blood: k % 7, flags: k % 3 ? ['killed_julia_stern'] : ['defeated_zburamoarte'], extra: k % 5 ? [] : [COBC.charlie, COBC.reynolds] }, 'blood_money')
		if (k % 2) for (const i of g.invs) (i.hp = 30), (i.san = 30)
		// one in three begins with Priscilla Thomas gone and clues in hand, to get to the last act more often
		if (k % 3 === 0) {
			g.enemies = g.enemies.filter((e) => e.code !== MONEY.priscilla)
			for (const i of g.invs) i.clues = 3
		}
		const o = playOut(g, k + 1)
		seen[o.over!.resolution] = (seen[o.over!.resolution] ?? 0) + 1
		if (o.act.stage === 3) far++
	}
	console.log(`act 3 in ${far} of 100: ${JSON.stringify(seen)}`)
	assert.ok(far > 12, `act 3 in ${far}: ${JSON.stringify(seen)}`)
	assert.ok(Object.keys(seen).length >= 2, JSON.stringify(seen))
})
