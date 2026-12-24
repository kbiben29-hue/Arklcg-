// The investigators' own reactions and ⚡ abilities, run by the engine.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { INVESTIGATORS, PCARDS } from '../data/data'
import { starterDeck } from '../data/decks'
import { abilityOptions, apply, canCancel, connected, heroTests, newGame, testTotal, weaknessPool, type Game } from './engine'
import { botMove } from './bot'
import { abilities } from './cards'
import { bring, fresh, last, pickOf, put, rand, reveal, settle, step, toTurn } from './cobtest'

function start(code: string, others: string[] = [], seed = 5): Game {
	let g = toTurn(newGame({
		investigators: [code, ...others].map((c) => ({ code: c, deck: starterDeck(INVESTIGATORS.find((x) => x.code === c)!, weaknessPool()[0], 1) })),
		difficulty: 'standard', seed, scenario: 'the_pit_of_despair',
	}))
	// Leo may be offered an Ally at once
	if (g.prompt?.kind === 'choose') g = toTurn(apply(g, { t: 'choose', id: 'skip' }))
	assert.equal(g.prompt?.kind, 'turn')
	const x = structuredClone(g)
	x.invs[0].resources = 9
	// no weakness on top of a deck
	for (const i of x.invs) for (let n = 0; n < 5; n++) i.deck.unshift({ uid: x.uid++, code: ASSET })
	return x
}
const opts = (g: Game) => (g.prompt?.kind === 'choose' ? g.prompt.options : [])
const quiet = (g: Game) => assert.equal(g.prompt?.kind, 'turn', JSON.stringify(g.prompt)?.slice(0, 200))
const clues = (g: Game, n: number) => ((g = structuredClone(g)), (g.locs.find((l) => l.id === g.invs[0].loc)!.clues = n), g)
const foe = (g: Game, o = {}) => bring(g, '01170', g.invs[0].loc!, { engaged: 0, ...o })
/** Defeat the enemy just brought in. */
const kill = (g: Game) => settle(step(g, { k: 'hitEnemy', inv: 0, enemy: last(g).uid, n: 20 }))
const hand = (g: Game, ...codes: string[]) => ((g = structuredClone(g)), (g.invs[0].hand = codes.map((code) => ({ uid: g.uid++, code }))), g)
const cardOf = (f: (c: (typeof PCARDS)[string]) => boolean) => Object.values(PCARDS).find(f)!.code
const ASSET = cardOf((c) => c.type === 'asset' && c.cost === 2 && !c.unique && !c.permanent && !c.subtype && c.slot === 'Hand')
const ASSET2 = cardOf((c) => c.type === 'asset' && c.cost === 3 && !c.unique && !c.permanent && !c.subtype && c.slot === 'Hand' && c.name !== PCARDS[ASSET].name)
const ALLY = cardOf((c) => c.type === 'asset' && c.cost === 3 && !c.permanent && !c.subtype && c.slot === 'Ally' && (c.icons?.w ?? 0) === 1)
const use = (g: Game) => apply(g, { t: 'ability', uid: 'inv', ab: abilityOptions(g, g.invs[0], g.prompt?.kind === 'commit' ? 'test' : 'turn').find((a) => a.uid === 'inv')!.ab })
const testing = (g: Game) => step(g, { k: 'test', inv: 0, skill: 'w', diff: 3, kind: 'other', label: 'Test', onWin: [], onFail: [] } as never)

test('Roland: a clue after defeating an enemy, once per round; Skip keeps it', () => {
	let g = kill(foe(clues(start('01501'), 3)))
	assert.deepEqual(opts(g).map((o) => o.code), ['01501'])
	assert.ok(!canCancel(g))
	quiet(pickOf(g, 'skip'))
	const again = kill(foe(pickOf(g, 'skip')))
	assert.equal(again.prompt?.kind, 'choose')
	g = pickOf(g, 'yes')
	assert.equal(g.invs[0].clues, 1)
	quiet(kill(foe(g)))
	// a hit that does not kill asks nothing, and neither does a location with no clues
	const h = foe(clues(start('01501'), 3))
	quiet(settle(step(h, { k: 'hitEnemy', inv: 0, enemy: last(h).uid, n: 0 })))
	quiet(kill(foe(clues(start('01501'), 0))))
	assert.ok(!abilityOptions(h, h.invs[0], 'turn').some((a) => a.uid === 'inv'))
})

test('a [reaction] is not an action: using one by hand costs none', () => {
	assert.equal(abilities('01501')[0].timing, 'reaction')
	assert.equal(abilities('09008')[1].timing, 'reaction')
})

test('Agnes: horror on her hits an enemy, once per phase; damage or no enemy asks nothing', () => {
	let g = foe(start('01504'))
	const hurt = (x: Game, dmg: number, hor: number) => step(x, { k: 'damage', inv: 0, dmg, hor, direct: true })
	quiet(hurt(g, 1, 0))
	quiet(hurt(start('01504'), 0, 1))
	g = hurt(g, 0, 1)
	assert.equal(opts(g)[0].code, last(g).code)
	const uid = last(g).uid
	g = pickOf(g, String(uid))
	assert.ok(!g.enemies.some((e) => e.uid === uid) || g.enemies.find((e) => e.uid === uid)!.damage === 1)
	quiet(hurt(foe(g), 0, 1))
})

test('investigating: Joe draws, Rex finds one more clue by 2 or more', () => {
	const look = (code: string, by: number) => {
		let g = apply(clues(start(code), 5), { t: 'investigate' })
		g = structuredClone(g)
		g.bag = ['0']
		g.test!.base = g.test!.diff + by
		g = apply(apply(g, { t: 'reveal' }), { t: 'continue' })
		return g
	}
	let g = look('12004', 0)
	const n = g.invs[0].hand.length
	assert.equal(pickOf(g, 'yes').invs[0].hand.length, n + 1)
	assert.equal(look('02002', 1).invs[0].clues, 1)
	g = look('02002', 2)
	assert.equal(g.invs[0].clues, 2)
	quiet(g)
})

test('Zoey gains 1 resource when an enemy engages her', () => {
	const g = foe(start('02001'), { engaged: null })
	const h = settle(step(g, { k: 'engageNow', inv: 0, enemy: last(g).uid }))
	assert.equal(h.invs[0].resources, 10)
})

test('Daniela strikes back or evades, but not after an attack of opportunity', () => {
	const g = foe(start('08001'))
	const uid = last(g).uid
	quiet(settle(step(g, { k: 'attack', inv: 0, enemy: uid, exhaust: false, aoo: true })))
	const h = settle(step(g, { k: 'attack', inv: 0, enemy: uid, exhaust: false }))
	assert.deepEqual(opts(h).map((o) => o.id), ['hit', 'evade'])
	const e = pickOf(h, 'evade').enemies.find((x) => x.uid === uid)!
	assert.ok(e.exhausted && e.engaged == null)
})

test('Mark, Marie and Tommy answer damage', () => {
	let g = step(start('03001'), { k: 'damage', inv: 0, dmg: 1, hor: 0, direct: true })
	let n = g.invs[0].hand.length
	g = pickOf(g, 'yes')
	assert.equal(g.invs[0].hand.length, n + 1)
	quiet(step(g, { k: 'damage', inv: 0, dmg: 1, hor: 0, direct: true }))
	g = step(start('60451'), { k: 'damage', inv: 0, dmg: 1, hor: 0, direct: true })
	n = g.invs[0].hand.length
	g = pickOf(g, 'yes')
	if (opts(g).length === 2) {
		g = pickOf(g, opts(g)[0].id)
		assert.equal(g.invs[0].hand.length, n + 1)
	}
	// Tommy: the defeated ally pays its damage and horror back and goes into the deck
	g = put(start('06001'), ALLY)
	const c = g.invs[0].play.at(-1)!
	c.damage = PCARDS[ALLY].hp! - 1
	const deck = g.invs[0].deck.length
	g = step(g, { k: 'damage', inv: 0, dmg: 1, hor: 0, direct: false })
	g = apply(g, { t: 'assign', target: c.uid, kind: 'damage' })
	assert.equal(opts(g)[0].code, ALLY)
	g = pickOf(g, 'yes')
	assert.equal(g.invs[0].resources, 9 + PCARDS[ALLY].hp!)
	assert.equal(g.invs[0].deck.length, deck + 1)
	assert.ok(!g.invs[0].discard.some((x) => x.uid === c.uid))
})

test('Yorick plays an asset from his discard pile and pays for it; Leo plays an Ally for 1 less as his turn begins', () => {
	let g = foe(start('03005'))
	g.invs[0].discard = [{ uid: g.uid++, code: ASSET }]
	g = kill(g)
	assert.deepEqual(opts(g).map((o) => o.code), [ASSET])
	g = settle(pickOf(g, opts(g)[0].id))
	assert.ok(g.invs[0].play.some((c) => c.code === ASSET))
	assert.ok(!g.invs[0].discard.some((c) => c.code === ASSET))
	assert.equal(g.invs[0].resources, 7)
	g = hand(start('04001'), ALLY, ASSET)
	g.invs[0].resources = 2
	g = step(g, { k: 'turnStart', inv: 0 })
	assert.deepEqual(opts(g).map((o) => o.code), [ALLY])
	g = settle(pickOf(g, opts(g)[0].id))
	assert.equal(g.invs[0].resources, 0)
	assert.equal(g.invs[0].actions, 3)
	assert.ok(g.invs[0].play.some((c) => c.code === ALLY))
})

test('both Dexters swap assets', () => {
	let g = put(hand(start('12010'), ASSET2, ASSET), ALLY)
	g = settle(apply(g, { t: 'play', uid: g.invs[0].hand[0].uid }))
	assert.ok(opts(g).some((o) => o.code === ALLY) && opts(g).some((o) => o.code === ASSET))
	g = pickOf(g, opts(g).find((o) => o.code === ALLY)!.id)
	assert.ok(g.invs[0].hand.some((c) => c.code === ALLY) && !g.invs[0].play.some((c) => c.code === ALLY))
	g = put(hand(start('07004'), ASSET2), ASSET)
	const acts = g.invs[0].actions
	g = use(g)
	g = pickOf(g, opts(g).find((o) => o.code === ASSET)!.id)
	g = settle(pickOf(g, opts(g)[0].id))
	assert.ok(g.invs[0].play.some((c) => c.code === ASSET2) && g.invs[0].discard.some((c) => c.code === ASSET))
	assert.equal(g.invs[0].resources, 7)
	assert.equal(g.invs[0].actions, acts)
	assert.ok(!abilityOptions(g, g.invs[0], 'turn').find((a) => a.uid === 'inv')!.ok)
})

test('Ursula investigates for free after a move, once per round', () => {
	let g = start('04002')
	const to = connected(g, g.invs[0].loc!)[0]
	g.locs.find((l) => l.id === to)!.clues = 3
	g = apply(g, { t: 'move', loc: to })
	for (let n = 0; n < 9 && ['notice', 'manual', 'assign'].includes(g.prompt!.kind); n++) g = settle(g)
	if (g.prompt?.kind === 'choose' && opts(g)[0].id === 'yes') {
		const acts = g.invs[0].actions
		g = pickOf(g, 'yes')
		assert.equal(g.prompt?.kind, 'commit')
		assert.equal(g.test!.kind, 'investigate')
		assert.equal(g.invs[0].actions, acts)
	} else assert.fail(JSON.stringify(g.prompt))
})

test('evading: Rita hurts it or moves on; Lucius finds a clue by 2 or more', () => {
	let g = foe(start('05005'))
	const uid = last(g).uid
	g = settle(step(g, { k: 'evaded', inv: 0, enemy: uid }))
	assert.equal(opts(g)[0].id, 'hit')
	assert.ok(opts(g).slice(1).every((o) => o.code && connected(g, g.invs[0].loc!).includes(o.id)) && opts(g).length > 1)
	const to = opts(g)[1].id
	assert.equal(settle(pickOf(g, to)).invs[0].loc, to)
	const evade = (by: number) => {
		let h = foe(clues(start('11004'), 2))
		h = structuredClone(apply(h, { t: 'evade', enemy: last(h).uid }))
		h.bag = ['0']
		h.test!.base = h.test!.diff + by
		return settle(apply(h, { t: 'reveal' }))
	}
	quiet(evade(1))
	assert.equal(pickOf(evade(2), 'yes').invs[0].clues, 1)
})

test('Trish: after clues beside an enemy, 1 more clue or an evasion', () => {
	let g = step(foe(clues(start('07003'), 4)), { k: 'discover', inv: 0, n: 1 })
	assert.deepEqual(opts(g).map((o) => o.id), ['yes', String(last(g).uid)])
	assert.ok(pickOf(g, opts(g)[1].id).enemies.at(-1)!.exhausted)
	g = pickOf(g, 'yes')
	assert.equal(g.invs[0].clues, 2)
	quiet(g)
	quiet(step(clues(start('07003'), 4), { k: 'discover', inv: 0, n: 1 }))
})

test('healing horror: Carolyn gains a resource, or finds a clue', () => {
	const heal = (code: string) => {
		const g = clues(start(code), 2)
		g.invs[0].horror = 2
		return step(g, { k: 'eff', inv: 0, src: ASSET, eff: { k: 'heal', dmg: 0, hor: 1 } })
	}
	assert.equal(heal('05001').invs[0].resources, 10)
	assert.equal(pickOf(heal('60251'), 'yes').invs[0].clues, 1)
})

test('Harvey: whoever draws beside him in the investigation phase may draw 1 more', () => {
	const g = step(start('60201', ['01501']), { k: 'draw', inv: 1, n: 1 })
	const n = g.invs[1].hand.length
	assert.equal(opts(g)[0].code, '01501')
	const h = pickOf(g, 'yes')
	assert.equal(h.invs[1].hand.length, n + 1)
	quiet(h)
})

test('extra actions: Skids pays, André succeeds by 2, Stella fails (now, or on her coming turn)', () => {
	let g = use(start('01503'))
	assert.equal(g.invs[0].actions, 4)
	assert.equal(g.invs[0].resources, 7)
	assert.ok(!abilityOptions(g, g.invs[0], 'turn').find((a) => a.uid === 'inv')!.ok)
	assert.equal(settle(testing(start('60351')), true).invs[0].actions, 4)
	g = settle(testing(start('60501')), false)
	assert.equal(g.invs[0].actions, 4)
	assert.equal(settle(testing(g), false).invs[0].actions, 4)
	const x = start('60501')
	x.active = null
	x.phase = 'mythos'
	g = settle(testing(x), false)
	assert.ok(g.invs[0].used.includes('hero-action@round'))
	assert.equal(step(g, { k: 'turnStart', inv: 0 }).invs[0].actions, 4)
})

test('Pete readies an asset for a card; Kymani engages an exhausted enemy', () => {
	let g = put(hand(start('02005'), ASSET2), ASSET)
	g.invs[0].play.forEach((c) => (c.exhausted = c.code === ASSET))
	g = use(g)
	assert.ok(canCancel(g))
	g = pickOf(pickOf(g, opts(g)[0].id), String(g.invs[0].hand[0].uid))
	assert.ok(!g.invs[0].play.at(-1)!.exhausted)
	assert.equal(g.invs[0].hand.length, 0)
	g = foe(start('09008'), { engaged: null, exhausted: true })
	g = settle(use(g))
	g = settle(pickOf(g, opts(g)[0].id))
	assert.equal(last(g).engaged, 0)
})

test('during a test: Charlie sends an Ally, Winifred draws for two different cards, and the test goes on', () => {
	let g = testing(put(start('09018'), ALLY))
	g = use(g)
	assert.equal(opts(g)[0].code, ALLY)
	g = pickOf(g, opts(g)[0].id)
	assert.equal(g.prompt?.kind, 'commit')
	assert.equal(g.test!.bonus, 2)
	assert.ok(g.invs[0].play.at(-1)!.exhausted)
	const a = cardOf((c) => c.type === 'skill' && (c.icons?.w ?? 0) > 0 && !c.subtype)
	const b = cardOf((c) => c.type === 'skill' && (c.icons?.w ?? 0) > 0 && !c.subtype && c.name !== PCARDS[a].name)
	g = testing(hand(start('60301'), a, b))
	assert.ok(!abilityOptions(g, g.invs[0], 'test').find((x) => x.uid === 'inv')!.ok)
	for (const c of [...g.invs[0].hand]) g = apply(g, { t: 'commit', uid: c.uid })
	const deck = g.invs[0].deck.length
	g = use(g)
	assert.equal(g.prompt?.kind, 'commit')
	assert.equal(g.invs[0].deck.length, deck - 1)
	assert.ok(!abilityOptions(g, g.invs[0], 'test').find((x) => x.uid === 'inv')!.ok)
})

test('whole games with these investigators play to the end', () => {
	const all = ['01501', '01503', '01504', '12004', '12010', '07004', '08001', '02001', '02002', '02005', '03001', '03005', '04001', '04002', '05001', '60251', '05005', '06001', '07003', '09008', '09018', '11004', '60201', '60301', '60351', '60451', '60501', '90084']
	const scenes = ['the_pit_of_despair', 'devil_reef', 'the_twisted_hollow', 'river_of_blood'] as const
	const met = new Set<string>()
	all.forEach((c, k) => {
		let g = start2(c, all[(k + 5) % all.length], scenes[k % 4], k)
		const r = rand(k * 17 + 3)
		for (let n = 0; !g.over && n < 6000; n++) {
			if (g.prompt?.kind === 'choose' && g.prompt.then.startsWith('hero')) met.add(g.invs[g.prompt.inv].code)
			const own = g.prompt?.kind === 'turn' || g.prompt?.kind === 'commit' ? abilityOptions(g, g.invs[g.prompt.inv], g.prompt.kind === 'turn' ? 'turn' : 'test').find((a) => a.uid === 'inv' && a.ok) : undefined
			const it = own && r() < 0.3 ? ({ t: 'ability', uid: 'inv', ab: own.ab } as const) : botMove(g, r)
			const next = apply(g, it)
			g = next === g && g.prompt?.kind === 'turn' ? apply(g, { t: 'endTurn' }) : next
		}
		assert.ok(g.over, `${c} is stuck on ${JSON.stringify(g.prompt)?.slice(0, 300)}`)
	})
	assert.ok(met.size >= 12, [...met].join())
})
function start2(a: string, b: string, scenario: Game['scenario'], seed: number) {
	return newGame({ investigators: [a, b].map((c) => ({ code: c, deck: starterDeck(INVESTIGATORS.find((x) => x.code === c)!, weaknessPool()[0], 1) })), difficulty: 'standard', seed: seed + 1, scenario, ...(scenario === 'river_of_blood' ? { cob: { flags: [], blood: 5 } } : {}) } as Parameters<typeof newGame>[0])
}

// ---------------------------------------------------------------- on the skill test itself
const SKILL = cardOf((c) => c.type === 'skill' && !c.subtype && (c.icons?.w ?? 0) === 1 && !c.icons?.x)
const edit = (g: Game, f: (x: Game) => void) => ((g = structuredClone(g)), f(g), g)
const help = (g: Game, inv = 0) => apply(g, { t: 'hero', inv })
const helps = (g: Game) => heroTests(g).map((h) => h.inv)
/** A willpower 3 test at base `base`, its token still to come. */
const at = (g: Game, base: number, bag: string[]) => ((g = structuredClone(testing(g))), (g.test!.base = base), (g.bag = bag), g)
/** The bag as it will be if the token is cancelled. */
const next = (g: Game, bag: string[]) => ((g = structuredClone(g)), (g.test!.before!.bag = bag), g)
const commit = (g: Game, uid: number) => apply(g, { t: 'commit', uid })

test('Wendy: a discarded card cancels the token for a new one, once per test; Skip keeps the token', () => {
	let g = apply(at(hand(start('01505'), ASSET, ALLY), 3, ['-4', '-4']), { t: 'reveal' })
	assert.equal(g.test!.success, false)
	assert.deepEqual(helps(g), [0])
	const kept = pickOf(help(g), 'skip')
	assert.equal(kept.prompt?.kind, 'result')
	assert.equal(kept.test!.token, '-4')
	assert.deepEqual(opts(help(g)).map((o) => o.code), [ASSET, ALLY])
	g = pickOf(help(next(g, ['+1'])), opts(help(g))[0].id)
	assert.equal(g.prompt?.kind, 'result')
	assert.equal(g.test!.token, '+1')
	assert.equal(g.test!.success, true)
	assert.equal(g.invs[0].hand.length, 1)
	assert.deepEqual(g.bag, ['+1'])
	assert.deepEqual(helps(g), [])
	assert.equal(apply(g, { t: 'hero', inv: 0 }).test!.token, '+1')
	g = settle(g)
	quiet(g)
	assert.deepEqual(helps(apply(at(g, 3, ['0']), { t: 'reveal' })), [0], 'again in the next test')
	assert.deepEqual(helps(apply(at(hand(g), 3, ['0']), { t: 'reveal' })), [], 'nothing to discard')
})

test('Wendy: only the last token of a chain is cancelled, and nothing of the first reveal is kept (Children of Blood)', () => {
	let g = toTurn(fresh({ players: 1 }))
	g = structuredClone(g)
	g.invs[0].code = '01505'
	g.invs[0].hand = [{ uid: g.uid++, code: ASSET }]
	g = apply(at(g, 3, ['-2']), { t: 'reveal' })
	const after = g.test!.after.length
	g.test!.before!.bag = ['0']
	g = pickOf(help(g), String(g.invs[0].hand[0].uid))
	assert.deepEqual(g.test!.draws, ['0'])
	assert.equal(g.test!.after.length, after)
	assert.equal(g.test!.success, true)
})

test('Father Mateo: an auto-fail becomes an elder sign, once per game; his own succeeds and gives a choice', () => {
	let g = apply(at(start('04004'), 0, ['auto_fail']), { t: 'reveal' })
	assert.equal(g.test!.success, false)
	g = help(g)
	assert.equal(g.test!.token, 'elder_sign')
	assert.equal(g.test!.success, true)
	assert.equal(g.test!.autoFail, false)
	g = settle(g)
	assert.deepEqual(opts(g).map((o) => o.id), ['card', 'action'])
	const { resources, actions } = g.invs[0]
	const cards = g.invs[0].hand.length
	const c = pickOf(g, 'card')
	assert.deepEqual([c.invs[0].hand.length, c.invs[0].resources], [cards + 1, resources + 1])
	assert.equal(pickOf(g, 'action').invs[0].actions, actions + 1)
	assert.deepEqual(helps(apply(at(c, 0, ['auto_fail']), { t: 'reveal' })), [])
	// on somebody else's test it is their elder sign
	const two = apply(at(start('01501', ['04004']), 1, ['auto_fail']), { t: 'reveal' })
	assert.deepEqual(helps(two), [1])
	const r = help(two, 1)
	assert.equal(r.test!.token, 'elder_sign')
	assert.equal(r.test!.after.some((s) => s.k === 'heroMateo'), false)
})

test('Silas: a committed skill comes back, and the same token is weighed without it', () => {
	let g = at(hand(start('07005'), SKILL, ASSET), 3, ['0'])
	g = commit(g, g.invs[0].hand[0].uid)
	assert.equal(testTotal(g), 4)
	g = help(apply(g, { t: 'reveal' }))
	assert.deepEqual(opts(g).map((o) => o.code), [SKILL])
	g = pickOf(g, opts(g)[0].id)
	assert.deepEqual([g.test!.token, g.test!.total, g.test!.success, g.test!.committed.length], ['0', 3, true, 0])
	assert.ok(g.invs[0].hand.some((c) => c.code === SKILL))
	g = settle(g)
	assert.ok(!g.invs[0].discard.some((c) => c.code === SKILL))
	g = at(g, 3, ['0'])
	g = apply(commit(g, g.invs[0].hand.find((c) => c.code === SKILL)!.uid), { t: 'reveal' })
	assert.deepEqual(helps(g), [], 'once per round')
})

test('Isabelle: 1 direct horror commits a skill from the discard pile, which goes into her deck', () => {
	let g = edit(start('12013'), (x) => x.invs[0].discard.push({ uid: x.uid++, code: SKILL }, { uid: x.uid++, code: ASSET }))
	const uid = g.invs[0].discard.find((c) => c.code === SKILL)!.uid
	const horror = g.invs[0].horror
	g = help(at(g, 3, ['0']))
	assert.deepEqual(opts(g).map((o) => o.code), [SKILL])
	g = pickOf(g, String(uid))
	assert.equal(g.prompt?.kind, 'commit')
	assert.equal(g.invs[0].horror, horror + 1)
	assert.equal(testTotal(g), 4)
	assert.equal(commit(g, uid).test!.committed.length, 1, 'it cannot be taken to hand')
	assert.deepEqual(helps(g), [])
	g = settle(g)
	assert.ok(g.invs[0].deck.some((c) => c.uid === uid))
	assert.ok(!g.invs[0].discard.some((c) => c.uid === uid))
})

test('Minh: a card committed at her location gains a wild icon, once per investigator each round', () => {
	let g = at(hand(start('01501', ['03002']), SKILL, SKILL), 3, ['0'])
	assert.deepEqual(helps(g), [])
	const [a, b] = g.invs[0].hand.map((c) => c.uid)
	g = commit(g, a)
	assert.deepEqual(helps(g), [1])
	g = pickOf(help(g, 1), String(a))
	assert.equal(g.prompt?.kind, 'commit')
	assert.equal(testTotal(g), 5)
	assert.deepEqual(helps(commit(g, b)), [])
	// taken back: the icon goes, and she may use it on another
	const back = commit(g, a)
	assert.equal(testTotal(back), 3)
	assert.deepEqual(helps(commit(back, b)), [1])
	g = settle(g)
	assert.ok(g.invs[0].discard.some((c) => c.uid === a))
	const apart = commit(at(edit(start('01501', ['03002']), (x) => { x.invs[1].loc = x.locs.find((l) => l.id !== x.invs[0].loc)!.id; x.invs[0].hand = [{ uid: 9999, code: SKILL }] }), 3, ['0']), 9999)
	assert.deepEqual(helps(apart), [])
})

test('Jim (90049): a skull gives a charge back, never above what the card starts with', () => {
	const SPELL = cardOf((c) => c.type === 'asset' && !c.subtype && /Uses \(\d charges\)/.test(c.text ?? ''))
	const play = (uses: number) => edit(start('90049'), (x) => x.invs[0].play.push({ uid: 9999, code: SPELL, owner: 0, exhausted: false, uses, useKind: 'charge', damage: 0, horror: 0, doom: 0 } as never))
	const go = (g: Game, tok: string) => settle(reveal(testing(g), [tok], 9))
	const g = go(play(1), 'skull')
	assert.deepEqual(opts(g).map((o) => o.code), [SPELL])
	const h = pickOf(g, '9999')
	assert.equal(h.invs[0].play.find((c) => c.uid === 9999)!.uses, 2)
	quiet(go(h, 'skull'))
	quiet(go(play(1), '0'))
	quiet(go(play(9), 'skull'))
})

test('"Skids" (90008): stakes up to 3 resources on a base 3 test for twice as many, once per round', () => {
	const g = use(start('90008'))
	assert.deepEqual(opts(g).map((o) => o.id), ['1', '2', '3'])
	const t = pickOf(g, '3')
	assert.deepEqual([t.test!.base, t.test!.diff, t.test!.skill, t.invs[0].resources], [3, 3, 'a', 6])
	const won = settle(reveal(t, ['0']))
	assert.equal(won.invs[0].resources, 12)
	const lost = settle(reveal(t, ['-1']))
	assert.equal(lost.invs[0].resources, 6)
	quiet(lost)
	assert.ok(!abilityOptions(lost, lost.invs[0], 'turn').some((a) => a.uid === 'inv' && a.ok))
	assert.equal(pickOf(g, 'skip').invs[0].resources, 9)
})

test('a game saved with a token on the table (before this version) goes on', () => {
	const g = structuredClone(apply(at(hand(start('01505'), ASSET), 3, ['0']), { t: 'reveal' }))
	delete g.test!.before
	delete g.test!.draws
	assert.deepEqual(helps(g), [])
	quiet(settle(g))
})

test('whole games with the test abilities used whenever they can be', () => {
	for (const [n, code] of ['01505', '04004', '07005', '12013', '03002', '90049', '90008'].entries()) {
		let used = 0
		for (let seed = 0; seed < 12; seed++) {
			const r = rand(n * 20 + seed + 1)
			let g = edit(start(code, ['01501'], 20 + seed), (x) => x.invs[0].discard.push({ uid: x.uid++, code: SKILL }))
			for (let k = 0; k < 6000 && !g.over; k++) {
				const h = heroTests(g)
				if (h.length && r() < 0.7) {
					g = help(g, h[0].inv)
					if (g.prompt?.kind === 'choose') g = pickOf(g, opts(g)[0].id)
					used++
				} else g = apply(g, botMove(g, r))
			}
			assert.ok(g.over, `${code} ends`)
		}
		if (!['90049', '90008'].includes(code)) assert.ok(used, `${code} used it`)
	}
})
