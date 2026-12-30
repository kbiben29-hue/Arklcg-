// The investigators' own reactions and ⚡ abilities, run by the engine.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ENC, INVESTIGATORS, PCARDS } from '../data/data'
import { check, starterDeck } from '../data/decks'
import { abilityOptions, apply, canCancel, connected, costOf, enemyHp, heroExtra, heroTests, inBag, maxHand, maxSan, maySoak, moveBarred, newGame, packed, parleyOptions, playable, sealsOn, skillValue, testTotal, totalDoom, weaknessPool, type Game } from './engine'
import { deckCodes } from '../store'
import { botMove } from './bot'
import { abilities, skillBonus } from './cards'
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
	// (twice round, so that enough of the reactions come up)
	;[...all, ...all].forEach((c, k) => {
		let g = start2(c, all[(k + 5) % all.length], scenes[(k + (k >= all.length ? 1 : 0)) % 4], k)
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

// ---------------------------------------------------------------- bless and curse tokens
const count = (g: Game) => [inBag(g, 'bless'), inBag(g, 'curse')]
const draw = (g: Game, base: number, bag: string[]) => apply(at(g, base, bag), { t: 'reveal' })
const ids = (g: Game) => opts(g).map((o) => o.id)

test('bless and curse tokens chain, and leave the bag, in every scenario', () => {
	for (const s of ['the_pit_of_despair', 'the_vanishing_of_elina_harper', 'devil_reef', 'horror_in_high_gear', 'a_light_in_the_fog', 'the_lair_of_dagon', 'into_the_maelstrom', 'in_too_deep', 'fhv_prologue', 'written_in_rock', 'the_twisted_hollow', 'hemlock_house', 'the_longest_night', 'the_silent_heath', 'the_final_evening', 'traces_to_nowhere', 'one_last_job', 'river_of_blood', 'new_horizons', 'blood_money'] as Game['scenario'][]) {
		const g0 = newGame({ investigators: [{ code: '01501', deck: starterDeck(INVESTIGATORS.find((x) => x.code === '01501')!, weaknessPool()[0], 1) }], difficulty: 'standard', seed: 3, scenario: s, cob: { flags: [], blood: 0 } } as Parameters<typeof newGame>[0])
		for (const [bag, v] of [[['bless', 'bless', '0'], [0, 2, 4]], [['curse', '0'], [0, -2]], [['curse', 'bless'], [0]]] as [string[], number[]][])
			for (let seed = 1; seed < 6; seed++) {
				const g = draw(edit(g0, (x) => void ((x.seed = seed), (x.notices = []), (x.steps = []))), 5, bag)
				assert.equal(g.prompt?.kind, 'result', s)
				assert.ok(v.includes(g.test!.tokenValue!), `${s}: ${g.test!.draws} is ${g.test!.tokenValue}`)
				assert.equal(g.bag.length, bag.filter((x) => x === '0').length + bag.filter((x) => x !== '0').length - g.test!.seen!.filter((x) => x !== '0').length, s)
				assert.equal(new Set(g.test!.seen).size === 1 && g.test!.seen![0] !== '0' && bag.includes('0'), false, `${s}: a number ends the chain`)
			}
	}
})

test('Sister Mary: 2 bless tokens to begin with, 1 more each round, 1 for her elder sign if she succeeds', () => {
	let g = start('07001')
	assert.deepEqual(count(g), [2, 0])
	const s = settle(draw(g, 5, ['elder_sign']))
	assert.deepEqual(count(s), [1, 0])
	assert.deepEqual(count(settle(draw(g, 0, ['elder_sign']))), [0, 0])
	g = settle(step(g, { k: 'heroTokens', inv: 0, bless: 20 }))
	assert.deepEqual(count(g), [10, 0], 'never more than 10')
	let r = start('07001')
	for (let n = 0; n < 200 && r.round < 2; n++) r = apply(r, r.prompt?.kind === 'turn' ? { t: 'endTurn' } : botMove(r, rand(n + 1)))
	assert.equal(count(r)[0] >= 1, true)
	assert.ok(r.log.some((x) => /1 bless token is added/.test(typeof x === 'string' ? x : JSON.stringify(x))))
})

test('Kōhaku: the rarer token, a free choice in a tie, or 2 of each for an action', () => {
	const turn = (bag: string[]) => step(edit(start('10012'), (x) => void (x.bag = ['0', ...bag])), { k: 'heroTry', inv: 0, when: 'turn' })
	assert.deepEqual(ids(turn([])), ['bless', 'curse'])
	assert.deepEqual(ids(turn(['bless'])), ['curse'])
	assert.deepEqual(count(pickOf(turn(['bless']), 'curse')), [1, 1])
	const g = turn(['bless', 'bless', 'curse', 'curse'])
	assert.deepEqual(ids(g), ['bless', 'curse', 'action'])
	const a = pickOf(g, 'action')
	assert.deepEqual([...count(a), a.invs[0].actions], [0, 0, g.invs[0].actions + 1])
	assert.deepEqual(count(settle(draw(start('10012'), 5, ['elder_sign']))), [1, 1])
})

test('Zoey (90059): a bless token for damage once per phase, 3 for +1 damage, her elder sign counts them', () => {
	let g = foe(start('90059'), { damage: -20 })
	const uid = last(g).uid
	const hit = (x: Game) => settle(step(x, { k: 'hitEnemy', inv: 0, enemy: uid, n: 1 }))
	const n = count(g)[0]
	g = hit(g)
	assert.equal(count(g)[0], n + 1)
	assert.equal(count(hit(g))[0], n + 1)
	g = edit(g, (x) => void (x.bag = ['0', 'bless', 'bless', 'bless']))
	const f = apply(g, { t: 'fight', enemy: uid } as never)
	assert.equal(f.prompt?.kind, 'commit')
	const p = use(f)
	assert.equal(p.prompt?.kind, 'commit')
	assert.equal(count(p)[0], 0)
	assert.equal(settle(p).enemies.find((e) => e.uid === uid)!.damage, g.enemies.find((e) => e.uid === uid)!.damage + 2)
	assert.ok(!abilityOptions(p, p.invs[0], 'test').some((a) => a.uid === 'inv' && a.ok))
	assert.equal(draw(start('90059'), 0, ['elder_sign']).test!.tokenValue, 0)
	for (let seed = 1; seed < 9; seed++) {
		const t = draw(edit(start('90059'), (x) => void (x.seed = seed)), 0, ['elder_sign', 'bless', 'bless']).test!
		const drawn = t.draws!.filter((x) => x === 'bless').length
		if (t.draws!.includes('elder_sign')) assert.equal(t.tokenValue, 2 * drawn + (2 - drawn))
	}

})

test('Rex (90078): his elder sign counts the curse tokens revealed and draws for them', () => {
	for (let seed = 1; seed < 12; seed++) {
		const g = draw(edit(start('90078'), (x) => void (x.seed = seed)), 5, ['elder_sign', 'curse', 'curse'])
		const c = g.test!.seen!.filter((x) => x === 'curse').length
		assert.equal(g.test!.tokenValue, 0, 'each curse is -2 and the sign gives 2 back')
		assert.equal(settle(g).invs[0].hand.length, g.invs[0].hand.length + c)
	}
})

test('Father Mateo (90081): a bless token sealed on an investigator is resolved in a test, and goes back', () => {
	let g = edit(start('90081', ['01501']), (x) => void (x.bag = ['0', 'bless']))
	g = use(g)
	assert.deepEqual(opts(g).map((o) => o.code), ['90081', '01501'])
	g = pickOf(g, '1')
	assert.deepEqual([count(g)[0], sealsOn(g, { inv: 1 })], [0, ['bless']])
	assert.ok(!abilityOptions(g, g.invs[0], 'turn').some((a) => a.uid === 'inv' && a.ok), 'once per round')
	const t = edit(step(g, { k: 'test', inv: 1, skill: 'w', diff: 3, kind: 'other', label: 'Test', onWin: [], onFail: [] } as never), (x) => void (x.test!.base = 1))
	assert.deepEqual(helps(t), [0])
	const r = help(t)
	assert.deepEqual([r.test!.draws, r.test!.tokenValue, r.test!.success], [['bless', '0'], 2, true])
	assert.deepEqual([count(r)[0], sealsOn(r, { inv: 1 })], [1, []])
	// sealed tokens come back when the investigator is out of the game
	const out = settle(edit(g, (x) => void (x.invs[1].resigned = true)))
	assert.equal(count(step(out))[0], 1)
	// the elder sign, with the round's use spent
	const e = settle(edit(draw(g, 5, ['elder_sign']), (x) => void x.bag.push('bless')))
	assert.deepEqual(opts(e).map((o) => o.code), ['90081'], 'Roland has one already')
})

test('Wendy (90037): seals a token on an enemy she evades; it comes back when the enemy goes', () => {
	const g = foe(edit(start('90037'), (x) => void (x.bag = ['0', 'bless'])), { damage: -20 })
	const uid = last(g).uid
	let e = step(g, { k: 'evaded', inv: 0, enemy: uid, auto: true })
	assert.deepEqual(ids(e), ['bag:bless'])
	e = pickOf(e, 'bag:bless')
	assert.deepEqual([count(e)[0], sealsOn(e, { enemy: uid })], [0, ['bless']])
	assert.equal(count(settle(step(e, { k: 'hitEnemy', inv: 0, enemy: uid, n: 99 })))[0], 1)
	// tokens revealed in the test itself, and those her elder sign finds
	let t = apply(g, { t: 'evade', enemy: uid } as never)
	t = apply(edit(t, (x) => void ((x.test!.base = 9), (x.bag = ['elder_sign', '0', 'curse', 'bless']))), { t: 'reveal' })
	for (let seed = 1; !t.test!.draws!.includes('elder_sign') || t.test!.draws!.length > 1; seed++) t = apply(edit(apply(g, { t: 'evade', enemy: uid } as never), (x) => void ((x.seed = seed), (x.test!.base = 9), (x.bag = ['elder_sign', '0', 'curse', 'bless']))), { t: 'reveal' })
	t = apply(t, { t: 'continue' })
	assert.deepEqual(ids(t), ['bless', 'curse', 'bless,curse'])
	t = pickOf(t, 'bless,curse')
	assert.deepEqual(ids(t), ['seen:bless', 'seen:curse', 'seen:bless,curse'])
	t = settle(pickOf(t, 'seen:bless,curse'))
	assert.deepEqual([sealsOn(t, { enemy: uid }), count(t)], [['bless', 'curse'], [0, 0]])
	quiet(step(bring(g, '01170', g.invs[0].loc!), { k: 'noop' } as never))
})

test('Jacqueline: 2 more tokens, 2 cancelled (or 1 auto-fail), once per round, and no way back', () => {
	const g = at(start('60401', ['01501']), 3, ['-4', '0', 'auto_fail'])
	assert.deepEqual(helps(g), [0])
	let j = help(g)
	assert.equal(opts(j).length, 2)
	assert.ok(!canCancel(j))
	const off = opts(j).find((o) => o.tokens!.length === 1)!
	const k = pickOf(j, off.id)
	assert.deepEqual([[...k.test!.draws!].sort(), k.test!.tokenValue, k.test!.autoFail], [['-4', '0'], -4, false])
	assert.equal(k.bag.length, 3)
	assert.deepEqual(helps(edit(k, (x) => void ((x.prompt = { kind: 'commit', inv: 0 }), (x.test!.token = undefined)))), [])
	j = help(at(start('60401'), 3, ['-4', '0', 'elder_sign']))
	const sign = opts(j).find((o) => o.tokens!.includes('elder_sign') && o.tokens!.includes('-4'))!
	const s = pickOf(j, sign.id)
	assert.deepEqual([s.test!.draws, s.test!.success], [['0'], true])
	assert.equal(settle(s).invs[0].hand.length, s.invs[0].hand.length + 1)
	// a bless token she keeps still reveals another, never one she cancelled
	const b = help(at(start('60401'), 3, ['bless', '-1', '-1']))
	const two = pickOf(b, opts(b).find((o) => o.tokens!.join() === '-1,-1')!.id)
	assert.deepEqual([two.test!.draws, two.bag], [['bless'], ['-1', '-1']])
	// two tokens in Children of Blood's own reveal too
	let c = edit(toTurn(fresh({ players: 1 })), (x) => void (x.invs[0].code = '60401'))
	c = help(at(c, 3, ['0', '+1', '-3']))
	const c1 = pickOf(c, opts(c).find((o) => [...o.tokens!].sort().join() === '-3,0')!.id)
	assert.deepEqual(c1.test!.draws, ['+1'])
})

test('Agatha: cancels her elder sign for a new token and a card; then an event from the discard pile as her turn ends', () => {
	const EVENT = cardOf((c) => c.type === 'event' && !c.subtype && c.cost === 1 && /insight/i.test(c.traits ?? '') && !/^Fast/.test(c.text ?? ''))
	for (const code of ['11007', '11008']) {
		let g = edit(start(code), (x) => x.invs[0].discard.push({ uid: x.uid++, code: EVENT }))
		const uid = g.invs[0].discard.at(-1)!.uid
		assert.notEqual(apply(g, { t: 'endTurn' }).prompt?.kind, 'choose', 'nothing cancelled')
		let t = draw(g, 5, ['elder_sign'])
		assert.deepEqual([t.test!.tokenValue, helps(t)], [2, [0]])
		t = help(next(t, ['elder_sign', '-1']))
		assert.deepEqual([t.test!.draws, helps(t)], [['-1'], []])
		const h = t.invs[0].hand.length
		g = settle(t)
		assert.equal(g.invs[0].hand.length, h + 1)
		g = apply(g, { t: 'endTurn' })
		assert.ok(ids(g).includes(String(uid)))
		const no = pickOf(g, 'skip')
		assert.ok(no.invs[0].turnDone && no.invs[0].discard.some((c) => c.uid === uid))
		g = pickOf(g, String(uid))
		for (let n = 0; n < 60 && g.round === t.round && !g.invs[0].turnDone; n++) g = g.prompt?.kind === 'choose' && ids(g).length ? pickOf(g, ids(g)[0]) : settle(g)
		assert.ok(g.invs[0].turnDone || g.round > t.round, 'the turn still ends')
		assert.ok(![...g.invs[0].discard, ...g.invs[0].hand].some((c) => c.uid === uid), 'out of the game')
	}
})

test('whole games with the bless and curse investigators, everywhere their abilities can be used', () => {
	for (const [n, code] of ['07001', '10012', '90081', '90059', '90037', '90078', '60401', '11007'].entries())
		for (const [k, scenario] of (['the_pit_of_despair', 'devil_reef', 'written_in_rock', 'the_lair_of_dagon', 'river_of_blood'] as Game['scenario'][]).entries()) {
			const r = rand(n * 20 + k + 1)
			let g = start2(code, '01501', scenario, n * 10 + k)
			for (let m = 0; m < 8000 && !g.over; m++) {
				const h = heroTests(g)
				const own = g.prompt?.kind === 'turn' && g.prompt.inv === 0 ? abilityOptions(g, g.invs[0], 'turn').find((a) => a.uid === 'inv' && a.ok) : undefined
				const it = h.length && r() < 0.7 ? ({ t: 'hero', inv: h[0].inv } as const) : own && r() < 0.3 ? ({ t: 'ability', uid: 'inv', ab: own.ab } as const) : botMove(g, r)
				const x = apply(g, it)
				g = x === g && g.prompt?.kind === 'turn' ? apply(g, { t: 'endTurn' }) : x
				for (const tok of ['bless', 'curse']) assert.ok(inBag(g, tok) + (g.seals ?? []).filter((s) => s.tok === tok).length <= 10)
			}
			assert.ok(g.over, `${code} in ${scenario} is stuck on ${JSON.stringify(g.prompt)?.slice(0, 300)}`)
		}
})

// ---- 12c: additional actions for one thing only, and more reactions
const spent = (g: Game) => ((g = structuredClone(g)), (g.invs[0].actions = 0), g)
const handUid = (g: Game, code: string) => g.invs[0].hand.find((c) => c.code === code)!.uid
const SPELL = '01560'
const BOOK = '01531'
const SLOW = '01535' // (ASSET is fast)

test('Finn and Trish (12007): one evade a round on top of the three actions', () => {
	for (const code of ['04003', '12007']) {
		let g = foe(start(code))
		assert.equal(heroExtra(g, g.invs[0]), 'evade')
		assert.equal(apply(spent(g), { t: 'fight', enemy: last(g).uid }).prompt?.kind, 'turn', 'not to fight')
		g = apply(g, { t: 'evade', enemy: last(g).uid })
		assert.equal(g.prompt?.kind, 'commit')
		assert.equal(g.invs[0].actions, 3, 'the additional action goes first')
		g = foe(settle(g, false))
		quiet(g)
		assert.equal(heroExtra(g, g.invs[0]), null)
		g = apply(g, { t: 'evade', enemy: last(g).uid })
		assert.equal(g.invs[0].actions, 2)
		// with nothing left but it
		assert.equal(apply(spent(foe(start(code))), { t: 'evade', enemy: last(foe(start(code))).uid }).prompt?.kind, 'commit')
	}
	// an event that evades is an evade action too
	const g = spent(hand(foe(start('04003')), '12079', SLOW))
	assert.ok(playable(g, g.invs[0], g.invs[0].hand[0]).ok)
	assert.ok(!playable(g, g.invs[0], g.invs[0].hand[1]).ok)
})

test('Daisy: a Tome ability with no action left, once; no other card', () => {
	let g = spent(put(put(start('01502'), BOOK), SPELL, 0, 4))
	const [book, spell] = g.invs[0].play.slice(-2)
	const can = (x: Game, uid: number) => abilityOptions(x, x.invs[0], 'turn').find((a) => a.uid === uid)!.ok
	assert.ok(can(g, book.uid) && !can(g, spell.uid))
	g = settle(apply(g, { t: 'ability', uid: book.uid, ab: 0 }))
	assert.equal(g.invs[0].actions, 0)
	assert.ok(g.invs[0].play.find((c) => c.uid === book.uid)!.exhausted)
	g = structuredClone(g)
	g.invs[0].play.find((c) => c.uid === book.uid)!.exhausted = false
	assert.ok(!can(g, book.uid))
})

test('Miguel plays an event, Marie (05006) a Spell while she has doom', () => {
	let g = spent(hand(start('60551'), '12089', SLOW))
	assert.ok(!playable(g, g.invs[0], g.invs[0].hand[1]).ok)
	const res = g.invs[0].resources
	g = settle(apply(g, { t: 'play', uid: handUid(g, '12089') }))
	assert.equal(g.invs[0].resources, res + 3)
	g = hand(g, '12089')
	assert.ok(!playable(g, g.invs[0], g.invs[0].hand[0]).ok, 'once a round')
	let m = spent(hand(start('05006'), SPELL, SLOW))
	assert.ok(!playable(m, m.invs[0], m.invs[0].hand[0]).ok, 'no doom')
	m = put(m, ASSET2)
	m.invs[0].play.at(-1)!.doom = 1
	assert.ok(playable(m, m.invs[0], m.invs[0].hand[0]).ok && !playable(m, m.invs[0], m.invs[0].hand[1]).ok)
	m = settle(apply(m, { t: 'play', uid: handUid(m, SPELL) }))
	assert.ok(m.invs[0].play.some((c) => c.code === SPELL) && m.invs[0].actions === 0)
})

test('Alessandra parleys with no action left, once', () => {
	const x = newGame({ investigators: [{ code: '10009', deck: starterDeck(INVESTIGATORS.find((c) => c.code === '10009')!, weaknessPool()[0], 1) }], difficulty: 'standard', seed: 4, scenario: 'the_vanishing_of_elina_harper' })
	let g = toTurn(x)
	for (let n = 0; n < 40 && g.prompt?.kind !== 'turn'; n++) g = apply(g, botMove(g, rand(n + 1)))
	g = bring(spent(g), '07076', g.invs[0].loc!, { clues: 1 })
	const zadok = Object.values(ENC).find((c) => c.name === 'Zadok Allen')!.code
	last(g).code = zadok
	const o = () => parleyOptions(g, g.invs[0]).find((p) => p.code === `e${last(g).uid}`)!
	assert.ok(o().ok, o().why)
	g = apply(g, { t: 'parley', code: o().code })
	assert.equal(g.prompt?.kind, 'commit')
	assert.equal(g.invs[0].actions, 0)
	g = settle(g, false)
	assert.ok(!o().ok)
})

test('Carson gives an action to somebody beside him, each once a round', () => {
	let g = start('09001', ['01501'])
	g = structuredClone(g)
	if (g.active !== 0) return assert.fail('Carson acts first')
	assert.equal(heroExtra(g, g.invs[0]), 'carson')
	g = use(g)
	assert.deepEqual(opts(g).map((o) => o.code), ['01501'])
	g = pickOf(g, '1')
	assert.ok(g.prompt?.kind === 'turn' && g.prompt.inv === 1 && g.active === 1)
	const r = g.invs[1].resources
	g = settle(apply(g, { t: 'resource' }))
	assert.equal(g.invs[1].resources, r + 1)
	assert.ok(g.prompt?.kind === 'turn' && g.prompt.inv === 0 && g.active === 0)
	assert.equal(g.invs[0].actions, 3)
	assert.ok(!abilityOptions(g, g.invs[0], 'turn').find((a) => a.uid === 'inv')!.ok, 'nobody left to give one to')
	assert.ok(!g.invs[1].turnDone)
	// alone there is nobody
	const solo = start('09001')
	assert.ok(!abilityOptions(solo, solo.invs[0], 'turn').find((a) => a.uid === 'inv')!.ok)
})

test('Daniela (12001) fights back, also in the middle of a skill test', () => {
	let g = foe(start('12001'))
	const uid = last(g).uid
	g = settle(step(g, { k: 'attack', enemy: uid, inv: 0, exhaust: false }))
	assert.deepEqual(opts(g).map((o) => o.code), ['01170'])
	const f = pickOf(g, 'yes')
	assert.equal(f.prompt?.kind, 'commit')
	assert.equal(f.test?.kind, 'fight')
	assert.equal(f.invs[0].actions, 3)
	quiet(settle(f, false))
	quiet(settle(step(settle(f, false), { k: 'attack', enemy: uid, inv: 0, exhaust: false })))
	// a failed test that lets the enemy attack: that test ends first
	let t = settle(step(foe(start('12001')), { k: 'test', inv: 0, skill: 'w', diff: 9, kind: 'other', label: 'Test', onWin: [], onFail: [{ k: 'attack', enemy: uid, inv: 0, exhaust: false }] } as never), false)
	t = pickOf(t, 'yes')
	assert.ok(t.prompt?.kind === 'commit' && t.test?.kind === 'fight')
	t = settle(t, false)
	quiet(t)
	assert.equal(t.test, null)
})

test('Monterey (08007): a resource or a card one location away, both from two', () => {
	const base = start('08007')
	assert.equal(base.invs[0].from, base.invs[0].loc)
	const near = connected(base, base.invs[0].loc!)[0]
	let g = structuredClone(base)
	g.invs[0].from = near
	g = apply(g, { t: 'endTurn' })
	assert.deepEqual(opts(g).map((o) => o.id), ['res', 'card'])
	const r = g.invs[0].resources
	assert.equal(pickOf(g, 'res').invs[0].resources, r + 1 + (pickOf(g, 'res').round > g.round ? 1 : 0))
	assert.ok(pickOf(g, 'skip').invs[0].turnDone || pickOf(g, 'skip').round > g.round)
	// two away
	const far = base.locs.find((l) => l.id !== base.invs[0].loc && !connected(base, base.invs[0].loc!).includes(l.id) && connected(base, l.id).some((n) => connected(base, base.invs[0].loc!).includes(n)))
	if (far) {
		g = structuredClone(base)
		g.invs[0].from = far.id
		g = apply(g, { t: 'endTurn' })
		assert.ok(g.log.some((x) => JSON.stringify(x).includes('Monterey Jack gains 1 resource')))
	}
	// staying put, and a game saved before this was kept
	for (const from of [base.invs[0].loc, undefined]) {
		g = structuredClone(base)
		g.invs[0].from = from
		assert.notEqual(apply(g, { t: 'endTurn' }).prompt?.kind, 'choose')
	}
})

test('Monterey (90062) searches for a Charm or Relic after the last clue', () => {
	let g = clues(start('90062'), 1)
	g.invs[0].deck.unshift({ uid: 9001, code: '01559' })
	const size = g.invs[0].deck.length
	g = step(g, { k: 'eff', inv: 0, eff: { k: 'discover', n: 1 }, src: ASSET })
	assert.deepEqual(opts(g).map((o) => o.id), ['yes'])
	assert.equal(pickOf(g, 'skip').invs[0].deck.length, size)
	g = pickOf(g, 'yes')
	assert.deepEqual(opts(g).filter((o) => !o.disabled).map((o) => o.id), ['9001'])
	const r = g.invs[0].resources
	const x = ENC[g.locs.find((l) => l.id === g.invs[0].loc)!.code].shroud!
	g = settle(pickOf(g, '9001'))
	assert.ok(g.invs[0].play.some((c) => c.uid === 9001))
	assert.equal(g.invs[0].resources, r - Math.max(0, 2 - x))
	assert.equal(g.invs[0].deck.length, size - 1)
	// clues left: nothing
	quiet(step(clues(start('90062'), 2), { k: 'eff', inv: 0, eff: { k: 'discover', n: 1 }, src: ASSET }))
})

test('Kymani: intellect on an exhausted enemy, and out of the game', () => {
	let g = foe(start('09008'), { exhausted: true })
	const uid = last(g).uid
	const plain = apply(foe(start('09008')), { t: 'evade', enemy: uid })
	g = apply(g, { t: 'evade', enemy: uid })
	assert.equal(testTotal(g), testTotal(plain) + skillValue(g, g.invs[0], 'i'))
	g = settle(g)
	assert.deepEqual(opts(g).map((o) => o.code), ['01170'])
	assert.ok(pickOf(g, 'skip').enemies.some((e) => e.uid === uid))
	const v = g.victory.length
	g = pickOf(g, 'yes')
	assert.ok(!g.enemies.some((e) => e.uid === uid) && g.victory.length === v)
	quiet(settle(plain))
})

test('Amina: 3 less for 1 doom, once a round', () => {
	let g = hand(start('09011'), ASSET2, ASSET)
	g.invs[0].resources = 1
	assert.ok(playable(g, g.invs[0], g.invs[0].hand[0]).ok)
	g = apply(g, { t: 'play', uid: handUid(g, ASSET2) })
	assert.deepEqual(opts(g).map((o) => o.id), ['cut'], 'she cannot pay 3')
	assert.ok(canCancel(g))
	const rich = hand(start('09011'), ASSET2)
	const full = settle(pickOf(apply(rich, { t: 'play', uid: handUid(rich, ASSET2) }), 'full'))
	assert.ok(full.invs[0].play.find((x) => x.code === ASSET2)!.doom === 0 && full.invs[0].resources === 6)
	g = settle(pickOf(g, 'cut'))
	const c = g.invs[0].play.find((x) => x.code === ASSET2)!
	assert.ok(c.doom === 1 && g.invs[0].resources === 1 && g.invs[0].actions === 2)
	assert.ok(!playable(g, g.invs[0], g.invs[0].hand[0]).ok, 'the next one costs what it says')
})

test('Nathaniel: 1 more damage by an event, once a phase', () => {
	const g = foe(start('60101'), { damage: -10 })
	const hit = (x: Game, src?: string) => settle(step(x, { k: 'hitEnemy', inv: 0, enemy: last(x).uid, n: 1, src }))
	assert.equal(last(hit(g)).damage, -9)
	const a = hit(g, '01551')
	assert.equal(last(a).damage, -8)
	assert.equal(last(hit(a, '01551')).damage, -7)
})

test('Michael: a resource for the first shot of each Firearm', () => {
	let g = put(foe(start('11011'), { damage: -10 }), '01516', 0, 4)
	g.invs[0].play.at(-1)!.useKind = 'ammo'
	const gun = g.invs[0].play.at(-1)!.uid
	const r = g.invs[0].resources
	for (const n of [1, 1]) {
		g = settle(apply(g, { t: 'ability', uid: gun, ab: 0 }), false)
		assert.equal(g.invs[0].resources, r + n)
	}
	assert.equal(g.invs[0].play.find((c) => c.uid === gun)!.uses, 2)
})

test('Marion: a card after an event, then a different event; one hand slot', () => {
	let g = hand(start('11001'), '12089', '12089', '01557')
	g = settle(apply(g, { t: 'play', uid: handUid(g, '12089') }))
	assert.deepEqual(opts(g).map((o) => o.code), ['11001'])
	g = settle(pickOf(g, 'yes'))
	assert.deepEqual(opts(g).map((o) => o.code), ['01557'])
	g = settle(pickOf(g, opts(g)[0].id))
	quiet(g)
	assert.equal(g.invs[0].actions, 2)
	let h = hand(start('11001'), ASSET, ASSET2)
	h = settle(apply(h, { t: 'play', uid: handUid(h, ASSET) }))
	h = settle(apply(h, { t: 'play', uid: handUid(h, ASSET2) }))
	assert.equal(h.prompt?.kind, 'choose', 'the second hand asset pushes the first out')
})

test('whole games with the investigators of 12c', () => {
	for (const [n, code] of ['01502', '04003', '12007', '10009', '60551', '05006', '09001', '12001', '08007', '90062', '09008', '09011', '60101', '11011', '11001'].entries())
		for (const [k, scenario] of (['the_pit_of_despair', 'the_vanishing_of_elina_harper', 'river_of_blood'] as Game['scenario'][]).entries()) {
			const r = rand(n * 30 + k + 1)
			let g = start2(code, '01501', scenario, n * 10 + k)
			for (let m = 0; m < 8000 && !g.over; m++) {
				const own = g.prompt?.kind === 'turn' && g.prompt.inv === 0 ? abilityOptions(g, g.invs[0], 'turn').find((a) => a.uid === 'inv' && a.ok) : undefined
				const x = apply(g, own && r() < 0.4 ? { t: 'ability', uid: 'inv', ab: own.ab } : botMove(g, r))
				g = x === g && g.prompt?.kind === 'turn' ? apply(g, { t: 'endTurn' }) : x
				for (const i of g.invs) assert.ok(i.actions >= 0 && i.resources >= 0, `${code}: ${i.actions} actions, ${i.resources} resources`)
			}
			assert.ok(g.over, `${code} in ${scenario} is stuck on ${JSON.stringify(g.prompt)?.slice(0, 300)}`)
		}
})

// ---------------------------------------------------------------- 12d, first half
const isPc = (code: string, f: (c: (typeof PCARDS)[string]) => boolean) => f(PCARDS[code])
const kept = (code: string) => ['the_pit_of_despair'].map(() => newGame({ investigators: [{ code, deck: starterDeck(INVESTIGATORS.find((x) => x.code === code)!, weaknessPool()[0], 1) }], difficulty: 'standard', seed: 5, scenario: 'the_pit_of_despair' }))[0]
const sign = (g: Game) => settle(reveal(testing(g), ['elder_sign'], 9))
const GUN = '01516'

test('Jenny sells Talents, 5 resources a round at most; her elder sign pays 3', () => {
	const t3 = cardOf((c) => c.type === 'asset' && /Talent/.test(c.traits ?? '') && c.cost === 3 && !c.permanent && !c.subtype)
	let g = put(put(start('90084'), t3), t3)
	g = use(g)
	assert.deepEqual(opts(g).map((o) => o.code), [t3, t3])
	g = use(pickOf(g, opts(g)[0].id))
	assert.equal(g.invs[0].resources, 12)
	g = pickOf(g, opts(g)[0].id)
	assert.equal(g.invs[0].resources, 14)
	assert.equal(g.invs[0].actions, 3)
	g = put(g, t3)
	assert.ok(!abilityOptions(g, g.invs[0], 'turn').find((a) => a.uid === 'inv')!.ok)
	assert.equal(sign(start('90084')).invs[0].resources, 12)
})

test('Tommy (60151): a Firearm with 2 more ammo, for a resource or another Firearm', () => {
	let g = hand(start('60151'), GUN)
	const cost = PCARDS[GUN].cost!
	const a = pickOf(use(g), String(g.invs[0].hand[0].uid))
	assert.deepEqual(opts(a).map((o) => o.id), ['yes'])
	const b = settle(pickOf(a, 'yes'))
	const gun = b.invs[0].play.find((c) => c.code === GUN)!
	assert.ok(gun.uses === 6 && b.invs[0].resources === 9 - cost - 1 && b.invs[0].actions === 2)
	// no resource to spare: the Firearm in play goes
	g = edit(put(g, GUN, 0, 1), (x) => (x.invs[0].resources = cost))
	const c = pickOf(use(g), String(g.invs[0].hand[0].uid))
	assert.equal(opts(c).length, 1)
	const d = settle(pickOf(c, opts(c)[0].id))
	assert.ok(d.invs[0].play.filter((x) => x.code === GUN).length === 1 && d.invs[0].resources === 0 && d.invs[0].discard.some((x) => x.code === GUN))
	assert.ok(!abilityOptions(edit(g, (x) => (x.invs[0].resources = 0)), { ...g.invs[0], resources: 0 }, 'turn').find((x) => x.uid === 'inv')!.ok)
	const e = sign(b)
	assert.equal(pickOf(e, String(gun.uid)).invs[0].play.find((x) => x.uid === gun.uid)!.uses, 7)
})

test('Daisy (90001): stronger for each Tome, and one reading of them all', () => {
	const g0 = start('90001')
	let g = put(put(g0, '01531'), '01535')
	assert.equal(skillValue(g, g.invs[0], 'w'), skillValue(g0, g0.invs[0], 'w') + 2)
	assert.equal(maxSan(g, g.invs[0]), maxSan(g0, g0.invs[0]) + 2)
	g = use(foe(g))
	assert.equal(opts(g).length, 2)
	quiet(pickOf(g, 'skip'))
	assert.ok(abilityOptions(pickOf(g, 'skip'), g.invs[0], 'turn').find((a) => a.uid === 'inv')!.ok, 'not used up by looking')
	// Old Book of Lore searches first, then the next Tome
	g = settle(pickOf(g, opts(g).find((o) => o.code === '01531')!.id))
	assert.equal(g.prompt?.kind === 'choose' && g.prompt.then, 'heroFind')
	g = settle(pickOf(g, 'skip'))
	assert.equal(opts(g).length, 1)
	g = settle(pickOf(g, opts(g)[0].id))
	quiet(g)
	assert.ok(g.invs[0].actions === 3 && g.invs[0].damage + g.invs[0].horror === 0, 'no action, no attack of opportunity')
	assert.ok(!abilityOptions(g, g.invs[0], 'turn').find((a) => a.uid === 'inv')!.ok)
})

test('Vincent: On the Mend is set aside, comes with healing, and goes back aside', () => {
	const MEND = '09006'
	let g = edit(start('09004', ['01501']), (x) => ((x.invs[0].damage = 3), (x.invs[1].damage = 3)))
	const all = (x: Game) => x.invs.flatMap((i) => [...i.hand, ...i.deck, ...i.discard]).filter((c) => c.code === MEND).length
	assert.equal(all(g), 0)
	g = step(g, { k: 'eff', inv: 0, eff: { k: 'heal', dmg: 1, hor: 0 }, src: '01501' })
	assert.ok(g.invs[0].hand.some((c) => c.code === MEND) && g.invs[0].damage === 2)
	// by hand, for Roland; then none is left
	g = use(g)
	assert.deepEqual(opts(g).map((o) => o.id), ['1'])
	g = pickOf(g, '1')
	assert.equal(all(g), 2)
	assert.ok(!abilityOptions(g, g.invs[0], 'turn').find((a) => a.uid === 'inv')!.ok)
	const mine = g.invs[0].hand.find((c) => c.code === MEND)!.uid
	const his = g.invs[1].hand.find((c) => c.code === MEND)!.uid
	const t = testing(g)
	assert.equal(apply(t, { t: 'commit', uid: his }).test!.committed.length, 0, 'only to a test of his own')
	g = apply(t, { t: 'commit', uid: mine })
	assert.equal(g.test!.committed.length, 1)
	g = settle(reveal(g, ['elder_sign'], 9))
	assert.ok(opts(g).some((o) => o.id === 'inv:1'))
	g = settle(pickOf(g, 'inv:0'))
	// the copy committed was still in the test then; now it is aside, not in the discard pile
	assert.ok(g.invs[0].damage === 1 && all(g) === 1)
	assert.deepEqual(opts(use(g)).map((o) => o.id), ['0'])
})

test('Sefina: 13 cards, up to 5 events beneath her, 8 kept', () => {
	let g = settle(kept('03003'))
	assert.equal(g.invs[0].hand.length, 13)
	let n = 0
	while (g.prompt?.kind === 'choose') {
		assert.ok(opts(g).every((o) => isPc(o.code!, (c) => c.type === 'event' && c.name !== 'The Painted World')))
		g = pickOf(g, opts(g)[0].id)
		n++
	}
	assert.ok(n > 0 && n <= 5 && g.invs[0].beneath!.length === n)
	if (g.prompt?.kind === 'pickHand') g = apply(g, { t: 'pickHand', uids: g.invs[0].hand.slice(0, g.prompt.count).map((c) => c.uid) })
	g = toTurn(settle(g))
	assert.equal(g.invs[0].hand.length, 8)
	assert.equal(g.invs[0].discard.length, 5 - n)
	const h = foe(g)
	const a = use(h)
	const b = pickOf(a, opts(a)[0].id)
	quiet(b)
	assert.ok(b.invs[0].hand.length === 9 && b.invs[0].beneath!.length === n - 1 && b.invs[0].actions === 2 && b.invs[0].damage === 0)
	// a game saved before: nothing tracked, the ability is done by hand
	const old = use(edit(g, (x) => void delete x.invs[0].beneath))
	assert.equal(old.prompt?.kind, 'manual')
})

test('Lola: a role after her opening hand; only its cards and neutral ones', () => {
	let g = settle(apply(kept('03006'), { t: 'mulligan', uids: [] }))
	assert.equal(opts(g).length, 6)
	g = toTurn(pickOf(g, 'seeker'))
	assert.equal(g.invs[0].role, 'seeker')
	const of = (cls: string, type = 'asset') => cardOf((c) => c.type === type && c.cls === cls && !c.cls2 && !c.subtype && !c.permanent && !c.unique && (type !== 'asset' || c.cost === 3) && (type !== 'skill' || (c.icons?.w ?? 0) > 0))
	const [S, R] = [of('seeker'), of('rogue')]
	g = edit(hand(g, S, R, of('mystic', 'skill')), (x) => (x.invs[0].resources = 9))
	const ok = (x: Game) => x.invs[0].hand.map((c) => playable(x, x.invs[0], c).ok)
	assert.deepEqual(ok(g).slice(0, 2), [true, false])
	const t = testing(g)
	const sk = g.invs[0].hand[2].uid
	assert.equal(apply(t, { t: 'commit', uid: sk }).test!.committed.length, 0)
	// ⚡ in the middle of a test
	const m = pickOf(use(t), 'mystic')
	assert.equal(m.prompt?.kind, 'commit')
	assert.equal(apply(m, { t: 'commit', uid: sk }).test!.committed.length, 1)
	g = pickOf(use(g), 'rogue')
	assert.deepEqual(ok(g).slice(0, 2), [false, true])
	assert.ok(!abilityOptions(g, g.invs[0], 'turn').find((a) => a.uid === 'inv')!.ok, 'once per round')
	// Improvisation: a new role, 3 less for its next card, 1 card
	let h = edit(g, (x) => (x.invs[0].hand.push({ uid: x.uid++, code: '03018' }), x.invs[0].deck.unshift({ uid: x.uid++, code: S })))
	h = pickOf(settle(apply(h, { t: 'play', uid: h.invs[0].hand.at(-1)!.uid })), 'seeker')
	assert.ok(costOf(h, h.invs[0], S) === 0 && costOf(h, h.invs[0], R) === 3 && h.invs[0].hand.length === 4)
	h = settle(apply(h, { t: 'play', uid: h.invs[0].hand[0].uid }))
	assert.ok(h.invs[0].resources === 9 && costOf(h, h.invs[0], S) === 3)
	// Crisis of Identity: her Seeker cards go, and the top card of the deck says what she is
	h = edit(h, (x) => x.invs[0].deck.unshift({ uid: x.uid++, code: R }))
	h = settle(step(h, { k: 'weakness', inv: 0, uid: 99999, code: '03019' }))
	assert.ok(h.invs[0].role === 'rogue' && !h.invs[0].play.some((c) => c.code === S))
	// a game saved before has no role yet: nothing is barred
	assert.deepEqual(ok(edit(g, (x) => void delete x.invs[0].role)).slice(0, 2), [true, true])
})

test('Lola (90087): neutral at first, a new role each turn; Leading Lady plays any class', () => {
	let g = toTurn(kept('90087'))
	assert.deepEqual(opts(g).map((o) => o.id), ['guardian', 'seeker', 'rogue', 'mystic', 'survivor'])
	g = pickOf(g, 'mystic')
	quiet(g)
	const G = cardOf((c) => c.type === 'asset' && c.cls === 'guardian' && !c.cls2 && c.cost === 2 && !c.unique && !c.permanent && !c.subtype)
	g = edit(hand(g, G, '90088'), (x) => (x.invs[0].resources = 9))
	assert.ok(!playable(g, g.invs[0], g.invs[0].hand[0]).ok)
	g = apply(g, { t: 'play', uid: g.invs[0].hand[1].uid })
	g = pickOf(g, opts(g)[0].id)
	assert.ok(g.invs[0].play.some((c) => c.code === G) && g.invs[0].resources === 9 - 2 - (PCARDS['90088'].cost ?? 0))
	assert.equal(g.invs[0].role, 'mystic')
	assert.equal(g.prompt?.kind, 'manual', 'its Guardian bonus is done by hand')
})

test('whole games with the investigators of 12d', () => {
	for (const [n, code] of ['90084', '60151', '90001', '09004', '03003', '03006', '90087'].entries())
		for (const [k, scenario] of (['the_pit_of_despair', 'the_vanishing_of_elina_harper', 'river_of_blood'] as Game['scenario'][]).entries()) {
			const r = rand(n * 30 + k + 7)
			let g = start2(code, '01501', scenario, n * 10 + k)
			for (let m = 0; m < 8000 && !g.over; m++) {
				const at = g.prompt?.kind === 'turn' && g.prompt.inv === 0 ? 'turn' : g.prompt?.kind === 'commit' && g.test!.inv === 0 ? 'test' : null
				const own = at ? abilityOptions(g, g.invs[0], at).find((a) => a.uid === 'inv' && a.ok) : undefined
				const x = apply(g, own && r() < 0.3 ? { t: 'ability', uid: 'inv', ab: own.ab } : botMove(g, r))
				g = x === g && g.prompt?.kind === 'turn' ? apply(g, { t: 'endTurn' }) : x
				for (const i of g.invs) assert.ok(i.actions >= 0 && i.resources >= 0, `${code}: ${i.actions} actions, ${i.resources} resources`)
			}
			assert.ok(g.over, `${code} in ${scenario} is stuck on ${JSON.stringify(g.prompt)?.slice(0, 300)}`)
		}
})

// ---------------------------------------------------------------- 12e, first part
test('George: cards from the opening hand beneath him set his hand size', () => {
	let g = settle(kept('11017'))
	if (g.prompt?.kind === 'mulligan') g = settle(apply(g, { t: 'mulligan', uids: [] }))
	const n = g.invs[0].hand.length
	assert.equal(g.prompt?.kind, 'choose')
	g = pickOf(g, opts(g)[0].id)
	g = pickOf(g, opts(g)[0].id)
	g = pickOf(g, 'skip')
	assert.ok(g.invs[0].beneath!.length === 2 && g.invs[0].hand.length === n - 2 && maxHand(g.invs[0]) === 2)
	// a game saved before: 8 as ever, and he chooses at his next turn
	const old = edit(g, (x) => void delete x.invs[0].beneath)
	assert.equal(maxHand(old.invs[0]), 8)
	const later = step(toTurn(old), { k: 'heroGeorge', inv: 0 })
	assert.equal(later.prompt?.kind, 'choose')
})

const george = (beneath: string[], ...cards: string[]) =>
	edit(hand(start('11017'), ...cards), (x) => (x.invs[0].beneath = beneath.map((code) => ({ uid: x.uid++, code }))))

test('George: one of the discarded cards goes beneath him for a card, once per phase, 5 at most', () => {
	const g = george([], ASSET, SLOW, BOOK)
	const all = { k: 'discardPicked', inv: 0, uids: g.invs[0].hand.map((c) => c.uid) }
	const a = step(g, all)
	assert.deepEqual(opts(a).map((o) => o.code).sort(), [ASSET, SLOW, BOOK].sort())
	const b = pickOf(a, String(handUid(g, BOOK)))
	quiet(b)
	assert.deepEqual(b.invs[0].beneath!.map((c) => c.code), [BOOK])
	assert.ok(b.invs[0].hand.length === 1 && b.invs[0].discard.length === g.invs[0].discard.length + 2 && maxHand(b.invs[0]) === 1)
	quiet(step(b, { k: 'discardPicked', inv: 0, uids: b.invs[0].hand.map((c) => c.uid) }))
	const no = pickOf(a, 'skip')
	assert.ok(!no.invs[0].beneath!.length && !no.invs[0].hand.length)
	const full = george([ASSET, ASSET, ASSET, ASSET, ASSET], BOOK)
	quiet(step(full, { ...all, uids: full.invs[0].hand.map((c) => c.uid) }))
})

test('George: a card beneath him is committed, taken back, and discarded after the test', () => {
	const g = at(george([ALLY]), 0, ['elder_sign'])
	const uid = g.invs[0].beneath![0].uid
	let c = commit(g, uid)
	assert.ok(c.test!.committed.length === 1 && !c.invs[0].beneath!.length)
	const back = commit(c, uid)
	assert.ok(back.invs[0].beneath!.length === 1 && !back.invs[0].hand.length && !back.test!.committed.length)
	// discarding in the middle of a test: the choice comes up and the test goes on
	const mid = edit(g, (x) => x.invs[0].hand.push({ uid: x.uid++, code: BOOK }))
	const asked = apply(mid, { t: 'toolCard', what: 'discard', uid: mid.invs[0].hand[0].uid })
	assert.equal(asked.prompt?.kind, 'choose')
	assert.equal(pickOf(asked, opts(asked)[0].id).prompt?.kind, 'commit')
	assert.equal(pickOf(asked, 'skip').prompt?.kind, 'commit')
	c = settle(apply(c, { t: 'reveal' }))
	quiet(c)
	assert.ok(c.invs[0].discard.some((x) => x.uid === uid) && c.invs[0].hand.length === 1, 'the elder sign draws a card')
})

test('whole games with George', () => {
	for (const [k, scenario] of (['the_pit_of_despair', 'the_vanishing_of_elina_harper', 'river_of_blood'] as Game['scenario'][]).entries()) {
		const r = rand(k + 71)
		let g = start2('11017', '01501', scenario, 40 + k)
		for (let m = 0; m < 8000 && !g.over; m++) {
			const x = apply(g, botMove(g, r))
			g = x === g && g.prompt?.kind === 'turn' ? apply(g, { t: 'endTurn' }) : x
			assert.ok((g.invs[0].beneath?.length ?? 0) <= 5)
		}
		assert.ok(g.over, `stuck in ${scenario} on ${JSON.stringify(g.prompt)?.slice(0, 300)}`)
	}
})

// ---- 12f: Tony Morgan and his bounties
const CONTRACTS = '06010'
const COLT = '06011'
const BIG = Object.values(ENC).find((c) => c.type === 'enemy' && c.hp === 4 && !c.hpPer && !/<b>|\n/.test(c.text ?? '') && !c.victory)!.code
const contracts = (g: Game) => g.invs[0].play.find((c) => c.code === CONTRACTS)!
/** Tony with an enemy that just came into play, and the bounties put on it. */
const marked = (g: Game, n: string, code = BIG) => pickOf(step(bring(g, code, g.invs[0].loc!, { engaged: 0 })), n)
const abOf = (g: Game, code: string) => abilityOptions(g, g.invs[0], 'turn').find((a) => a.code === code)

test('Tony: bounties on an enemy as it enters play, up to its health, and never in setup', () => {
	const g = start('06003')
	assert.equal(contracts(g).uses, 6)
	assert.ok(g.enemies.every((e) => !e.bounties))
	const asked = step(foe(g))
	assert.deepEqual(opts(asked).map((o) => o.id), ['1', '2'], 'it has 2 health')
	const a = marked(g, '3')
	quiet(a)
	assert.ok(last(a).bounties === 3 && contracts(a).uses === 3)
	quiet(step(a))
	const no = marked(g, 'skip')
	assert.ok(!last(no).bounties && contracts(no).uses === 6)
	quiet(step(no))
	assert.equal(contracts(marked(a, '2')).uses, 1)
	assert.ok(!abOf(g, CONTRACTS), 'no button: it comes up by itself')
	// a game saved before: what is in play already is left alone
	const old = foe(g)
	delete old.met
	quiet(step(old))
})

test('Tony: the bounties of an enemy he defeats are his; anybody else gets nothing', () => {
	const g = marked(start('06003', ['01501']), '3')
	const uid = last(g).uid
	const mine = settle(step(g, { k: 'hitEnemy', inv: 0, enemy: uid, n: 20 }))
	assert.equal(mine.invs[0].resources, 12)
	assert.equal(contracts(mine).uses, 3)
	const theirs = settle(step(g, { k: 'hitEnemy', inv: 1, enemy: uid, n: 20 }))
	assert.ok(theirs.invs[0].resources === 9 && !theirs.enemies.some((e) => e.uid === uid))
})

test('Tony: an additional action to fight or engage an enemy with a bounty', () => {
	const g = marked(start('06003'), '1')
	const uid = last(g).uid
	assert.equal(heroExtra(g, g.invs[0]), 'bounty')
	const f = apply(g, { t: 'fight', enemy: uid })
	assert.ok(f.prompt?.kind === 'commit' && f.invs[0].actions === 3)
	assert.equal(heroExtra(f, f.invs[0]), null)
	assert.equal(apply(spent(g), { t: 'fight', enemy: uid }).prompt?.kind, 'commit')
	quiet(apply(spent(g), { t: 'evade', enemy: uid }))
	const free = edit(spent(g), (x) => (last(x).engaged = null))
	assert.equal(apply(free, { t: 'engage', enemy: uid }).enemies.find((e) => e.uid === uid)!.engaged, 0)
	const plain = marked(start('06003'), 'skip')
	quiet(apply(spent(plain), { t: 'fight', enemy: last(plain).uid }))
	assert.equal(apply(plain, { t: 'fight', enemy: last(plain).uid }).invs[0].actions, 2)
})

test("Tony's .38 Long Colt: +1 for each bounty, a bounty back, and only bountied enemies with the additional action", () => {
	const g = put(marked(start('06003'), '2'), COLT, 0, 3)
	const fire = (x: Game) => apply(x, { t: 'ability', uid: x.invs[0].play.find((c) => c.code === COLT)!.uid, ab: abOf(x, COLT)!.ab })
	const f = fire(g)
	assert.equal(f.prompt?.kind, 'commit')
	assert.ok(f.test!.bonus === 2 && f.test!.extraDamage === 1 && f.invs[0].actions === 3)
	const won = settle(edit(f, (x) => (last(x).damage = 2)))
	quiet(won)
	assert.ok(won.invs[0].resources === 11 && contracts(won).uses === 5)
	// two enemies, one with bounties: with actions left it is an ordinary fight at either; with none, only the bounty
	const both = marked(g, 'skip')
	const pick = fire(both)
	assert.equal(opts(pick).length, 2)
	assert.equal(pick.invs[0].actions, 2)
	assert.equal(fire(spent(both)).test!.target, last(g).uid)
})

test("Tony: a second Colt at no cost, his elder sign, and Tony's Quarry", () => {
	const g = edit(hand(start('06003'), COLT, COLT), (x) => (x.invs[0].resources = 3))
	const p = apply(g, { t: 'play', uid: handUid(g, COLT) })
	assert.deepEqual(opts(p).map((o) => o.code), [COLT])
	const both = pickOf(p, opts(p)[0].id)
	quiet(both)
	assert.ok(both.invs[0].play.filter((c) => c.code === COLT).length === 2 && both.invs[0].resources === 0 && both.invs[0].actions === 2)
	quiet(pickOf(p, 'skip'))
	assert.equal(contracts(settle(reveal(testing(g), ['elder_sign']))).uses, 7)
	// the Quarry: far away, not engaged, 1 doom and 1 bounty, and 2 more at most
	let q = edit(start('06003'), (x) => x.invs[0].deck.unshift({ uid: x.uid++, code: '06012' }))
	q = settle(step(q, { k: 'draw', inv: 0, n: 1 }))
	if (!q.enemies.some((e) => e.code === '06012')) q = settle(pickOf(q, opts(q)[0].id))
	const e = q.enemies.find((x) => x.code === '06012')!
	assert.ok(e.doom === 1 && e.bounties === 1 && e.engaged == null && e.loc !== q.invs[0].loc)
	assert.equal(opts(q).length, 2)
	assert.equal(pickOf(q, '2').enemies.find((x) => x.code === '06012')!.bounties, 3)
})

test('whole games with Tony', () => {
	for (const [k, scenario] of (['the_pit_of_despair', 'devil_reef', 'hemlock_house', 'river_of_blood'] as Game['scenario'][]).entries()) {
		const r = rand(k + 81)
		let g = start2('06003', '01501', scenario, 50 + k)
		for (let m = 0; m < 8000 && !g.over; m++) {
			const x = apply(g, botMove(g, r))
			g = x === g && g.prompt?.kind === 'turn' ? apply(g, { t: 'endTurn' }) : x
			assert.ok(contracts(g).uses >= 0)
		}
		assert.ok(g.over, `stuck in ${scenario} on ${JSON.stringify(g.prompt)?.slice(0, 300)}`)
	}
})

// ---- Bob Jenkins
const SHREWD = '08017'
const ITEM = cardOf((c) => c.type === 'asset' && /Item/.test(c.traits ?? '') && c.cost === 3 && !c.unique && !c.permanent && !c.subtype && c.slot === 'Hand' && !/Fast/.test(c.text ?? ''))
/** Bob beside Roland, who holds an Item and something else. */
const beside = (mine: number, theirs: number) =>
	edit(hand(start('08016', ['01501'])), (x) => {
		x.invs[1].hand = [ITEM, '01525'].map((code) => ({ uid: x.uid++, code }))
		x.invs[1].play = []
		x.invs[1].resources = theirs
		x.invs[0].resources = mine
	})

test("Bob: an Item from another hand, under their control, the cost shared, once a round", () => {
	const g = beside(2, 2)
	assert.equal(heroExtra(g, g.invs[0]), 'item')
	const p = use(spent(g))
	assert.deepEqual(opts(p).map((o) => o.code), [ITEM])
	const pay = pickOf(p, opts(p)[0].id)
	assert.deepEqual(opts(pay).map((o) => o.id), ['2', '1'])
	assert.ok(canCancel(pay))
	const back = apply(pay, { t: 'cancel' })
	assert.ok(heroExtra(back, back.invs[0]) === 'item' && back.invs[1].hand.length === 2)
	const done = pickOf(pay, '1')
	quiet(done)
	assert.ok(done.invs[1].play.some((c) => c.code === ITEM && c.owner === 1) && done.invs[1].hand.length === 1 && !done.invs[0].play.some((c) => c.code === ITEM))
	assert.ok(done.invs[0].resources === 1 && done.invs[1].resources === 0 && done.invs[0].actions === 0)
	assert.equal(heroExtra(done, done.invs[0]), null)
	// nothing to share: no question; too poor, elsewhere, or nobody there: nothing to use
	quiet(pickOf(use(beside(3, 0)), opts(use(beside(3, 0)))[0].id))
	const can = (x: Game) => abilityOptions(x, x.invs[0], 'turn').some((a) => a.uid === 'inv' && a.ok)
	assert.ok(can(g) && !can(beside(1, 1)) && !can(edit(g, (x) => (x.invs[1].loc = connected(x, x.invs[0].loc!)[0]))))
	assert.ok(!abilityOptions(start('08016'), start('08016').invs[0], 'turn').some((a) => a.uid === 'inv'))
})

test('Bob: his additional action provokes, and pays for an Item of his own first', () => {
	const g = foe(beside(3, 0))
	const hit = settle(pickOf(use(g), opts(use(g))[0].id))
	assert.ok(hit.invs[0].damage + hit.invs[0].horror > 0 && hit.invs[0].actions === 3)
	assert.ok(hit.invs[1].play.some((c) => c.code === ITEM))
	const own = hand(start('08016'), ITEM)
	const played = apply(own, { t: 'play', uid: handUid(own, ITEM) })
	quiet(played)
	assert.ok(played.invs[0].actions === 3 && heroExtra(played, played.invs[0]) === null)
})

test('Bob: Shrewd Dealings takes 1 off and gives the Item to anybody there; it is discarded to its owner', () => {
	const g = put(edit(beside(9, 0), (x) => x.invs[0].hand.push({ uid: x.uid++, code: ITEM })), SHREWD)
	assert.equal(costOf(g, g.invs[0], ITEM), 2)
	assert.equal(costOf(g, g.invs[1], ITEM), 3)
	const p = apply(g, { t: 'play', uid: handUid(g, ITEM) })
	assert.deepEqual(opts(p).map((o) => o.code), ['08016', '01501'])
	const given = pickOf(p, '1')
	quiet(given)
	const it = given.invs[1].play.find((c) => c.code === ITEM)!
	assert.ok(it.owner === 0 && given.invs[0].resources === 7)
	// Roland fills his hands: the Item goes back to Bob's discard pile
	const full = edit(given, (x) => {
		x.invs[1].play.push({ ...it, uid: x.uid++, code: '01520', owner: 1 })
		x.invs[1].resources = 9
	})
	const slot = step(full, { k: 'playCard', inv: 1, uid: full.invs[1].hand.find((c) => c.code === ITEM)!.uid, paid: true })
	const gone = pickOf(slot, String(it.uid))
	assert.ok(gone.invs[0].discard.some((c) => c.uid === it.uid) && !gone.invs[1].discard.some((c) => c.uid === it.uid))
	// from Roland's hand to Bob
	const mine = use(g)
	const taken = pickOf(pickOf(mine, opts(mine)[0].id), '0')
	quiet(taken)
	assert.ok(taken.invs[0].play.some((c) => c.code === ITEM && c.owner === 1) && taken.invs[0].resources === 7)
})

test('Bob: +1 for each Item asset he controls on his elder sign', () => {
	const g = start('08016')
	const v = (x: Game) => testTotal(reveal(testing(x), ['elder_sign']))
	const bare = edit(g, (x) => (x.invs[0].play = []))
	assert.equal(v(put(put(bare, ITEM), ITEM)) - v(bare), 2)
})

test('whole games with Bob', () => {
	let deals = 0
	for (const [k, scenario] of (['the_pit_of_despair', 'devil_reef', 'hemlock_house', 'river_of_blood'] as Game['scenario'][]).entries()) {
		const r = rand(k + 91)
		let g = start2('08016', '01501', scenario, 60 + k)
		for (let m = 0; m < 8000 && !g.over; m++) {
			const own = g.prompt?.kind === 'turn' ? abilityOptions(g, g.invs[g.prompt.inv], 'turn').find((a) => a.uid === 'inv' && a.ok) : undefined
			if (own) deals++
			const x = apply(g, own ? { t: 'ability', uid: 'inv', ab: own.ab } : botMove(g, r))
			g = x === g && g.prompt?.kind === 'turn' ? apply(g, { t: 'endTurn' }) : x
		}
		assert.ok(g.over, `stuck in ${scenario} on ${JSON.stringify(g.prompt)?.slice(0, 300)}`)
	}
	assert.ok(deals > 0)
})

// ---- Kate Winthrop
const FLASH = '01587'
const kate = (clue = 3) => edit(put(put(hand(start('10004')), FLASH), '12034'), (x) => {
	x.invs[0].clues = clue
	x.invs[0].discard = []
})
const inPlayOf = (g: Game, code: string) => g.invs[0].play.find((c) => c.code === code)!
const placeOn = (g: Game, code: string) => pickOf(use(g), String(inPlayOf(g, code).uid))
/** Flux Stabilizer active, with a clue on it and the Yuggoth or Yoth current in hand. */
const active = (code: string) => {
	const g = pickOf(placeOn(kate(), '10005'), code)
	return edit(g, (x) => {
		const i = x.invs[0]
		const c = i.deck.find((d) => d.code === code)!
		i.deck = i.deck.filter((d) => d !== c)
		i.hand.push(c)
	})
}

test('Kate: a clue on a Science or Tool asset, one each; Flux Stabilizer turns active and finds an Aetheric Current', () => {
	const g = kate()
	assert.ok(inPlayOf(g, '10005'), 'Flux Stabilizer starts in play')
	const p = use(g)
	assert.deepEqual(opts(p).map((o) => o.code).sort(), ['01587', '10005', '12034'])
	quiet(apply(p, { t: 'cancel' }))
	const find = placeOn(g, '10005')
	assert.deepEqual(opts(find).map((o) => o.code), ['10006', '10007'])
	const on = pickOf(find, '10007')
	quiet(on)
	assert.ok(inPlayOf(on, '10005b').clues === 1 && on.invs[0].clues === 2 && on.invs[0].actions === 3)
	assert.equal(on.invs[0].deck.filter((c) => c.code === '10007').length, 1)
	assert.deepEqual(opts(use(on)).map((o) => o.code).sort(), ['01587', '12034'])
	// no clues, or nowhere to put one
	const can = (x: Game) => abilityOptions(x, x.invs[0], 'turn').some((a) => a.uid === 'inv' && a.ok)
	assert.ok(can(on) && !can(kate(0)) && !can(edit(g, (x) => x.invs[0].play.forEach((c) => (c.clues = 1)))))
	// nothing is offered by hand on the active side
	assert.ok(!abilityOptions(on, on.invs[0], 'turn').some((a) => a.code === '10005b'))
})

test('Kate: active Flux Stabilizer gives +2 for the next test only, twice for two clues', () => {
	const on = pickOf(placeOn(kate(), '10005'), '10006')
	const bonus = (x: Game) => testing(x).test!.bonus
	assert.equal(bonus(on), 0)
	assert.equal(bonus(placeOn(on, FLASH)), 2)
	const two = testing(placeOn(placeOn(on, FLASH), '12034'))
	assert.equal(two.test!.bonus, 4)
	assert.equal(bonus(settle(two)), 0)
	// inactive: nothing
	assert.equal(bonus(placeOn(kate(), FLASH)), 0)
})

test('Kate: an asset leaving play drops its clue; her elder sign takes one back', () => {
	const g = placeOn(kate(), FLASH)
	const here = (x: Game) => x.locs.find((l) => l.id === x.invs[0].loc)!.clues
	const off = apply(g, { t: 'toolCard', uid: inPlayOf(g, FLASH).uid, what: 'discard' })
	assert.equal(here(off), here(g) + 1)
	const back = settle(reveal(testing(g), ['elder_sign'], 9))
	assert.deepEqual(opts(back).map((o) => o.code), [FLASH])
	const took = pickOf(back, opts(back)[0].id)
	assert.ok(took.invs[0].clues === 3 && inPlayOf(took, FLASH).clues === 0)
	const gone = settle(step(g, { k: 'damage', inv: 0, dmg: 6, hor: 0, direct: true, src: 'Test' }))
	assert.ok(gone.invs[0].defeated && here(gone) === here(g) + 3)
})

test('Kate: Aetheric Current (Yuggoth) takes the clues back, attacks with intellect, pushes the enemy off, turns Flux Stabilizer off', () => {
	const g = active('10006')
	const c = (x: Game) => x.invs[0].hand.find((h) => h.code === '10006')!
	assert.ok(!playable(g, g.invs[0], c(g)).ok, 'no enemy')
	const f = bring(g, '01170', g.invs[0].loc!, { engaged: 0, damage: -5 })
	assert.ok(playable(f, f.invs[0], c(f)).ok)
	const inactive = edit(f, (x) => (inPlayOf(x, '10005b').code = '10005'))
	assert.ok(!playable(inactive, inactive.invs[0], c(inactive)).ok)
	const t = apply(f, { t: 'play', uid: c(f).uid })
	assert.ok(t.test!.skill === 'i' && t.test!.kind === 'fight' && t.invs[0].clues === 3)
	const p = settle(t)
	assert.equal(p.prompt?.kind, 'choose')
	const to = opts(p)[0].id
	const done = settle(pickOf(p, to))
	quiet(done)
	const e = last(done)
	assert.ok(e.loc === to && e.exhausted && e.engaged == null)
	assert.ok(inPlayOf(done, '10005') && done.invs[0].hand.length === 1 && done.invs[0].discard.some((h) => h.code === '10006'))
	// failed: no push, but a card and the flip all the same
	const lost = settle(t, false)
	assert.ok(inPlayOf(lost, '10005') && lost.invs[0].hand.length === 1)
	// the copy in the discard pile can be found again
	const again = placeOn(done, '10005')
	const found = pickOf(again, '10006')
	assert.ok(!found.invs[0].discard.some((h) => h.code === '10006') && found.invs[0].deck.filter((h) => h.code === '10006').length === 1)
})

test('Kate: Aetheric Current (Yoth) shuffles the evaded enemy into the encounter deck', () => {
	const g = foe(active('10007'))
	const n = g.encDeck.length
	const t = apply(g, { t: 'play', uid: g.invs[0].hand.find((h) => h.code === '10007')!.uid })
	assert.ok(t.test!.skill === 'i' && t.test!.kind === 'evade')
	const done = settle(t)
	quiet(done)
	assert.ok(done.encDeck.length === n + 1 && !done.enemies.some((e) => e.uid === last(g).uid) && !done.encDiscard.includes('01170'))
	assert.ok(inPlayOf(done, '10005'))
})

test('Kate: Failed Experiment, 1 horror or 1 clue for each point', () => {
	const g = placeOn(kate(2), FLASH)
	const w = settle(step(g, { k: 'weakness', inv: 0, uid: 9999, code: '10008' }), false)
	assert.equal(w.prompt?.kind, 'choose')
	const paid = settle(pickOf(w, 'clue'))
	assert.ok(paid.invs[0].clues === 0 && paid.invs[0].horror === 1)
	quiet(paid)
})

test('whole games with Kate', () => {
	let used = 0
	for (const [k, scenario] of (['the_pit_of_despair', 'devil_reef', 'hemlock_house', 'river_of_blood', 'a_light_in_the_fog'] as Game['scenario'][]).entries()) {
		const r = rand(k + 31)
		// (both currents in hand from the start, so that they are played)
		let g = edit(start2('10004', '01501', scenario, 80 + k), (x) => x.invs[0].hand.push(...['10006', '10007'].map((code) => ({ uid: x.uid++, code }))))
		for (let m = 0; m < 8000 && !g.over; m++) {
			const own = g.prompt?.kind === 'turn' ? abilityOptions(g, g.invs[g.prompt.inv], 'turn').find((a) => a.uid === 'inv' && a.ok) : undefined
			const cur = g.prompt?.kind === 'turn' ? g.invs[g.prompt.inv].hand.find((c) => /^1000[67]$/.test(c.code) && playable(g, g.invs[(g.prompt as { inv: number }).inv], c).ok) : undefined
			if (cur) used++
			const x = apply(g, cur ? { t: 'play', uid: cur.uid } : own ? { t: 'ability', uid: 'inv', ab: own.ab } : botMove(g, r))
			g = x === g && g.prompt?.kind === 'turn' ? apply(g, { t: 'endTurn' }) : x
		}
		assert.ok(g.over, `stuck in ${scenario} on ${JSON.stringify(g.prompt)?.slice(0, 300)}`)
	}
	assert.ok(used > 0)
})

// ---- Elder signs that count, succeed by themselves, or only draw, gain and heal
const signed = (g: Game, base = 9) => draw(g, base, ['elder_sign'])
const value = (g: Game) => signed(g).test!.tokenValue

test('elder signs worth +1 for each: Roland, Agnes, Mark, Finn, Lucius, Bob, Jenny, Norman', () => {
	assert.equal(value(clues(start('01501'), 0)), 0)
	assert.equal(value(clues(start('01501'), 3)), 3)
	assert.match(signed(clues(start('01501'), 3)).test!.tokenNote!, /now \+3/)
	assert.equal(value(edit(start('01504'), (x) => void (x.invs[0].horror = 2))), 2)
	assert.equal(value(edit(start('03001'), (x) => void (x.invs[0].damage = 4))), 4)
	const two = foe(foe(start('04003'), { exhausted: true }))
	assert.equal(value(two), 1)
	assert.equal(value(foe(foe(start('11004')))), 2)
	assert.equal(value(start('11004')), 0)
	assert.equal(value(edit(start('98001'), (x) => void (x.invs[0].resources = 7))), 7)
	// (start() puts a 2-cost asset on top)
	assert.equal(value(start('08004')), 2)
	assert.equal(value(edit(start('08004'), (x) => void (x.invs[0].deck = []))), 0)
	// a +1 for each can still fail
	assert.equal(signed(clues(start('01501'), 1), 0).test!.success, false)
})

test('elder signs that succeed automatically: Wendy with her Amulet, Kymani, Daniela', () => {
	const won = (g: Game) => signed(g, 0).test!.success
	assert.ok(!won(start('01505')) && won(put(start('01505'), '01514')))
	assert.ok(!won(foe(start('09008'))) && won(foe(start('09008'), { exhausted: true })))
	const d = foe(start('08001'))
	assert.ok(!won(d))
	const hit = settle(step(d, { k: 'attack', enemy: last(d).uid, inv: 0 }))
	assert.ok(hit.invs[0].used.includes('attacked@round'))
	assert.ok(won(hit))
	// other tokens are only tokens
	assert.ok(!draw(put(start('01505'), '01514'), 0, ['0']).test!.success)
})

test('elder signs that draw, gain, heal or ready: after the test, and "if you succeed" only then', () => {
	const after = (g: Game, base = 9) => {
		const s = settle(signed(g, base))
		quiet(s)
		return { cards: s.invs[0].hand.length - g.invs[0].hand.length, res: s.invs[0].resources - g.invs[0].resources, dmg: s.invs[0].damage, hor: s.invs[0].horror, g: s }
	}
	const hurt = (code: string) => edit(start(code), (x) => void ((x.invs[0].damage = 2), (x.invs[0].horror = 2)))
	assert.equal(after(start('01503')).res, 2)
	assert.equal(after(start('01503'), 0).res, 0)
	assert.equal(after(start('60351'), 0).res, 1)
	assert.equal(after(start('09001'), 0).cards, 1)
	const joe = after(start('12004'))
	assert.ok(joe.cards >= 1 && joe.res === 1)
	const tomes = put(put(start('01502'), '01531'), '01531')
	assert.equal(after(tomes).cards, 2)
	assert.equal(after(tomes, 0).cards, 0)
	assert.deepEqual([after(hurt('12013')).hor, after(hurt('12013'), 0).hor], [1, 2])
	assert.deepEqual([after(hurt('60451')).dmg, after(hurt('60451'), 0).dmg], [1, 2])
	assert.equal(after(hurt('90017'), 0).dmg, 1)
	const duke = edit(put(start('02005'), '02014'), (x) => x.invs[0].play.forEach((c) => (c.exhausted = true)))
	assert.ok(after(duke).g.invs[0].play.filter((c) => c.code === '02014').every((c) => !c.exhausted))
})

test("Zoey's elder sign: +1 damage on a successful attack only", () => {
	const g = foe(start('02001'))
	const fight = (tok: string) => {
		const t = edit(apply(g, { t: 'fight', enemy: last(g).uid } as never), (x) => void ((x.test!.base = 9), (x.bag = [tok]), (x.enemies.at(-1)!.damage = -9)))
		const s = settle(apply(t, { t: 'reveal' }))
		return s.enemies.find((e) => e.uid === last(g).uid)!.damage + 9
	}
	assert.equal(fight('elder_sign') - fight('0'), 1)
})

// ---------------------------------------------------------------- Subject 5U-21
const suzi = (others: string[] = []) => edit(start('89001', others), (x) => void (x.invs[0].hand = [{ uid: x.uid++, code: ASSET2 }]))
const under = (g: Game) => (g.invs[0].beneath ?? []).map((c) => c.code)
const eaten = (g: Game) => (g.invs[0].eaten ?? []).map((c) => c.code)
const face = (g: Game) => g.invs[0].play.find((c) => c.code.startsWith('89002'))!.code
const fill = (g: Game, n: number, wild = false) => edit(g, (x) => {
	x.invs[0].beneath = Array.from({ length: n }, () => ({ uid: x.uid++, code: ASSET, owner: 0 }))
	if (wild) x.invs[0].play.find((c) => c.code === '89002')!.code = '89002b'
})

test('Subject 5U-21: devours a card in play once a round, +1 to each skill for each, and 5 flip Ravenous', () => {
	const g = put(suzi(['01501']), ASSET)
	assert.equal(face(g), '89002')
	const asked = use(g)
	// never Ravenous itself (permanent); Skip keeps the ability
	assert.ok(opts(asked).length >= 1 && opts(asked).every((o) => !o.code!.startsWith('89002')))
	quiet(pickOf(asked, 'skip'))
	const s = pickOf(asked, String(g.invs[0].play.find((c) => c.code === ASSET)!.uid))
	quiet(s)
	assert.deepEqual(under(s), [ASSET])
	assert.ok(!s.invs[0].play.some((c) => c.code === ASSET) && !s.invs[0].discard.some((c) => c.code === ASSET))
	for (const k of ['w', 'i', 'c', 'a'] as const) assert.equal(skillValue(s, s.invs[0], k), 2)
	assert.ok(!abilityOptions(s, s.invs[0], 'turn').find((a) => a.uid === 'inv')!.ok)
	const five = fill(g, 4)
	const flipped = pickOf(use(five), String(five.invs[0].play.find((c) => c.code === ASSET)!.uid))
	assert.equal(face(flipped), '89002b')
	assert.equal(skillValue(flipped, flipped.invs[0], 'w'), 6)
	assert.equal(skillValue(fill(g, 7), fill(g, 7).invs[0], 'w'), 6)
	// a story asset is safe; so is one somewhere else
	assert.ok(!opts(use(edit(g, (x) => void (x.invs[0].play.find((c) => c.code === ASSET)!.code = '10642')))).some((o) => o.code === '10642'))
})

test('Subject 5U-21: upkeep draws 1 more card and devours one from the hand, never a weakness', () => {
	const g = edit(suzi(), (x) => void x.invs[0].hand.push({ uid: x.uid++, code: '89004' }))
	const s = settle(step(g, { k: 'draw', inv: 0, n: 1 }, { k: 'draw', inv: 0, n: 1 }, { k: 'heroFeed', inv: 0 }))
	assert.deepEqual(opts(s).map((o) => o.code), [ASSET2, ASSET, ASSET])
	const t = pickOf(s, opts(s)[0].id)
	assert.deepEqual(under(t), [ASSET2])
	// the real upkeep asks it once
	let r = edit(g, (x) => void (x.invs[0].hand = []))
	r = apply(r, { t: 'endTurn' })
	for (let n = 0; n < 60 && !(r.prompt?.kind === 'choose' && r.prompt.then === 'heroFeed'); n++) r = apply(r, botMove(r, rand(n + 1)))
	assert.ok(opts(r).length >= 1)
})

test('Uncontrolled Hunger: at the end of her turn a card is devoured, set aside; it flips back when nothing is beneath', () => {
	const two = apply(fill(suzi(), 2, true), { t: 'endTurn' })
	assert.equal(opts(two).length, 2)
	const one = pickOf(two, opts(two)[0].id)
	assert.deepEqual([under(one).length, eaten(one).length, face(one)], [1, 1, '89002b'])
	const last1 = apply(fill(suzi(), 1, true), { t: 'endTurn' })
	const none = pickOf(last1, opts(last1)[0].id)
	assert.deepEqual([under(none).length, eaten(none).length, face(none)], [0, 1, '89002'])
	assert.equal(face(apply(fill(suzi(), 0, true), { t: 'endTurn' })), '89002')
})

test('Regurgitation: up to 3 devoured cards go home, 1 damage or horror healed for each', () => {
	const g = edit(fill(suzi(['01501']), 5, true), (x) => {
		x.invs[0].hand = [{ uid: 9001, code: '89003' }]
		x.invs[0].damage = 2
		x.invs[0].horror = 1
		x.invs[0].beneath![0].owner = 1
	})
	const had = g.invs[1].hand.length
	let s = settle(apply(g, { t: 'play', uid: 9001 }))
	assert.equal(face(s), '89002')
	for (let n = 0; n < 3; n++) {
		s = settle(pickOf(s, opts(s)[0].id))
		if (opts(s).some((o) => o.id === 'dmg')) s = settle(pickOf(s, 'dmg'))
	}
	quiet(s)
	assert.deepEqual([s.invs[0].damage, s.invs[0].horror, under(s).length, s.invs[1].hand.length - had, s.invs[0].hand.length, face(s)], [0, 0, 2, 1, 2, '89002'])
	// none returned: 5 are still beneath, so it flips again
	assert.equal(face(pickOf(settle(apply(g, { t: 'play', uid: 9001 })), 'skip')), '89002b')
})

test('Reality Acid: flips Ravenous and devours what the token says; other tokens are drawn again', () => {
	const acid = (tok: string, f: (x: Game) => void = () => {}) => settle(step(edit(suzi(['01501']), (x) => {
		x.bag = ['skull', 'auto_fail', tok]
		f(x)
	}), { k: 'weakness', inv: 0, uid: 9002, code: '89004' }))
	for (const [tok, n] of [['0', 2], ['-4', 4], ['-1', 1]] as const) {
		const s = acid(tok)
		quiet(s)
		assert.deepEqual([face(s), eaten(s).length, under(s).length, s.invs[0].discard.at(-1)!.code], ['89002b', n, 0, '89004'], tok)
	}
	const top = acid('+1', (x) => void x.invs[1].discard.push({ uid: x.uid++, code: ASSET }))
	assert.deepEqual(eaten(top), [ASSET])
	assert.equal(eaten(acid('-3')).length, 0)
	const two = acid('-5', (x) => void x.invs[0].hand.push({ uid: x.uid++, code: ASSET }))
	const done = pickOf(pickOf(two, opts(two)[0].id), opts(pickOf(two, opts(two)[0].id))[0].id)
	quiet(done)
	assert.equal(eaten(done).length, 2)
	const gone = acid('-2', (x) => void x.invs[0].play.push({ ...x.invs[0].play[0], uid: 9003, code: ASSET, owner: 0 }))
	assert.deepEqual(eaten(pickOf(gone, '9003')), [ASSET])
})

test("Subject 5U-21's elder sign: a devoured card back to its owner's hand, after the test", () => {
	const s = settle(signed(fill(suzi(), 2), 9))
	assert.equal(opts(s).length, 2)
	const t = pickOf(s, opts(s)[0].id)
	quiet(t)
	assert.deepEqual([under(t).length, t.invs[0].hand.length], [1, 2])
	quiet(settle(signed(suzi(), 9)))
})

test('Subject 5U-21: whole games, and an older saved game plays on', () => {
	let ate = 0
	for (let seed = 0; seed < 10; seed++) {
		const r = rand(seed + 1)
		let g = start('89001', seed % 2 ? ['01501'] : [], 40 + seed)
		for (const i of g.invs) delete i.beneath
		for (let k = 0; k < 6000 && !g.over; k++) {
			const own = g.prompt?.kind === 'turn' && g.active === 0 ? abilityOptions(g, g.invs[0], 'turn').find((a) => a.uid === 'inv' && a.ok) : undefined
			g = apply(g, own && r() < 0.3 ? { t: 'ability', uid: 'inv', ab: own.ab } : botMove(g, r))
			ate = Math.max(ate, under(g).length + eaten(g).length)
		}
		assert.ok(g.over, `seed ${seed} ends`)
	}
	assert.ok(ate > 2)
})

// ---------------------------------------------------------------- Roland Banks (The Fed) and his Directives
const [DILIGENCE, TAPE, EXPERTS, TRUTH, DOUBT] = ['90025', '90026', '90027', '90028', '90029']
/** Him with only these Directives in play. */
const fed = (...codes: string[]) => codes.reduce((g, c) => put(g, c), edit(start('90024'), (x) => void (x.invs[0].play = [])))
const did = (g: Game, what: string, n: number) => edit(g, (x) => void x.invs[0].used.push(...Array(n).fill(`${what}@round`)))
const card0 = (g: Game, code: string) => g.invs[0].play.find((c) => c.code === code)!
const abIn = (g: Game, code: string, during: 'turn' | 'test') => abilityOptions(g, g.invs[0], during).find((a) => a.code === code)
const TACTIC = cardOf((c) => c.type === 'event' && /Tactic|Insight/.test(c.traits ?? '') && !/Fast/.test(c.text ?? '') && c.cost === 1 && !c.subtype && !/Fight|Evade/.test(c.text ?? ''))

test('Roland (90024): 3 different Directives make a legal deck; more, or the same one twice, do not', () => {
	const inv = INVESTIGATORS.find((c) => c.code === '90024')!
	const deck = starterDeck(inv, weaknessPool()[0], 1)
	assert.deepEqual(check(inv, deck).errors, [])
	assert.equal(check(inv, deck).limits.find((l) => l.label === 'Directives')!.used, 3)
	// a deck saved before Directives counted stays legal
	assert.ok(check(inv, deck.filter((c) => PCARDS[c].name !== 'Directive')).ok)
	assert.ok(!check(inv, [...deck, DILIGENCE]).ok)
	assert.ok(!check(inv, [...deck.filter((c) => c !== TAPE), DOUBT]).ok)
	assert.equal(start('90024').invs[0].play.filter((c) => PCARDS[c.code].name === 'Directive').length, 3)
})

test('Roland (90024): ⚡ turns a Directive facedown, once per game', () => {
	const g = fed(DOUBT, TAPE)
	assert.equal(maxSan(g, g.invs[0]), g.invs[0].san + 3)
	let x = use(g)
	assert.deepEqual(opts(x).map((o) => o.code).filter(Boolean).sort(), [TAPE, DOUBT])
	assert.ok(abIn(pickOf(x, 'skip'), '90024', 'turn')!.ok)
	x = settle(pickOf(x, String(card0(x, DOUBT).uid)))
	assert.ok(card0(x, DOUBT).down)
	assert.equal(maxSan(x, x.invs[0]), x.invs[0].san)
	assert.ok(!moveBarred(did(x, 'walked', 2), did(x, 'walked', 2).invs[0]))
	assert.ok(!abIn(x, '90024', 'turn')!.ok)
	// the 3 sanity were all he had left
	const mad = edit(g, (y) => void (y.invs[0].horror = y.invs[0].san))
	assert.ok(settle(pickOf(use(mad), String(card0(mad, DOUBT).uid))).invs[0].defeated)
	// in a skill test it goes back to the test, and that one is not offered
	const t = use(testing(mad))
	assert.deepEqual(opts(t).map((o) => o.code).filter(Boolean), [TAPE])
	assert.equal(pickOf(t, String(card0(t, TAPE).uid)).prompt?.kind, 'commit')
})

test('Consult Experts: one more ally slot, no damage for Allies; facedown an Ally has to go', () => {
	const g = put(put(fed(EXPERTS), ALLY), ALLY)
	assert.ok(!maySoak(g, g.invs[0], ALLY) && maySoak(g, g.invs[0], ASSET))
	const x = pickOf(use(g), String(card0(g, EXPERTS).uid))
	assert.deepEqual(opts(x).map((o) => o.code), [ALLY, ALLY])
	const y = pickOf(x, opts(x)[0].id)
	assert.equal(y.invs[0].play.filter((c) => c.code === ALLY).length, 1)
	assert.ok(maySoak(y, y.invs[0], ALLY))
	quiet(y)
})

test('Leave No Doubt and Due Diligence: two moves, two fights a round', () => {
	const g = fed(DOUBT)
	const to = (x: Game) => connected(x, x.invs[0].loc!)[0]
	const one = settle(step(g, { k: 'moveTo', inv: 0, loc: to(g) } as never))
	assert.equal(one.invs[0].used.filter((u) => u === 'walked@round').length, 1)
	const two = did(g, 'walked', 2)
	assert.equal(apply(two, { t: 'move', loc: to(two) }).invs[0].loc, two.invs[0].loc)
	const h = foe(fed(DILIGENCE))
	const f = apply(h, { t: 'fight', enemy: last(h).uid })
	assert.equal(f.prompt?.kind, 'commit')
	assert.equal(f.invs[0].used.filter((u) => u === 'fought@round').length, 1)
	quiet(apply(did(h, 'fought', 2), { t: 'fight', enemy: last(h).uid }))
	// anybody else is not counted at all
	const r = foe(start('01501'))
	assert.ok(!apply(r, { t: 'fight', enemy: last(r).uid }).invs[0].used.includes('fought@round'))
})

test('Due Diligence: +2 for each enemy engaged with him, not in a fight', () => {
	const g = foe(foe(fed(DILIGENCE)))
	const t = apply(g, { t: 'evade', enemy: last(g).uid })
	const ab = abIn(t, DILIGENCE, 'test')!
	assert.ok(ab.ok)
	const x = apply(t, { t: 'ability', uid: ab.uid, ab: ab.ab })
	assert.equal(testTotal(x) - testTotal(t), 4)
	assert.ok(card0(x, DILIGENCE).exhausted && !abIn(x, DILIGENCE, 'test')!.ok)
	assert.ok(!abIn(apply(g, { t: 'fight', enemy: last(g).uid }), DILIGENCE, 'test')!.ok)
	assert.ok(!abIn(g, DILIGENCE, 'turn'))
})

test('Red Tape: an Insight or Tactic event fast, two cards a round', () => {
	const g = hand(fed(TAPE), TACTIC, '01535')
	const x = apply(g, { t: 'play', uid: g.invs[0].hand[0].uid })
	assert.deepEqual(opts(x).map((o) => o.code), [TAPE, TACTIC])
	const fast = pickOf(x, 'fast')
	assert.equal(fast.invs[0].actions, g.invs[0].actions)
	assert.ok(card0(fast, TAPE).exhausted)
	const slow = pickOf(x, 'act')
	assert.equal(slow.invs[0].actions, g.invs[0].actions - 1)
	assert.ok(!card0(slow, TAPE).exhausted)
	assert.equal(slow.invs[0].used.filter((u) => u === 'played@round').length, 1)
	// no actions left: still playable, and fast at once
	const none = edit(g, (y) => void (y.invs[0].actions = 0))
	assert.ok(playable(none, none.invs[0], none.invs[0].hand[0]).ok && !playable(none, none.invs[0], none.invs[0].hand[1]).ok)
	const full = did(g, 'played', 2)
	assert.ok(!playable(full, full.invs[0], full.invs[0].hand[1]).ok)
})

test('Seek the Truth: no commits until he discovers a clue; a card when an enemy is near', () => {
	const g = foe(hand(clues(fed(TRUTH), 3), ALLY))
	const uid = g.invs[0].hand[0].uid
	assert.equal(apply(testing(g), { t: 'commit', uid }).test!.committed.length, 0)
	assert.equal(apply(testing(clues(g, 0)), { t: 'commit', uid }).test!.committed.length, 1)
	const x = step(g, { k: 'eff', inv: 0, eff: { k: 'discover', n: 1 }, src: ASSET } as never)
	assert.deepEqual(opts(x).map((o) => o.code).filter(Boolean), [TRUTH])
	const y = settle(pickOf(x, 'yes'))
	assert.equal(y.invs[0].hand.length, 2)
	assert.ok(card0(y, TRUTH).exhausted)
	assert.equal(apply(testing(y), { t: 'commit', uid }).test!.committed.length, 1)
	const alone = edit(g, (z) => void (z.enemies = []))
	quiet(step(alone, { k: 'eff', inv: 0, eff: { k: 'discover', n: 1 }, src: ASSET } as never))
})

test("Roland (90024)'s elder sign: a regulation ignored until the round ends", () => {
	const g = did(fed(DOUBT, TAPE), 'walked', 2)
	assert.ok(moveBarred(g, g.invs[0]))
	let x = reveal(testing(g), ['elder_sign'], 9)
	for (let n = 0; n < 9 && x.prompt?.kind !== 'choose'; n++) x = apply(x, { t: 'continue' })
	assert.deepEqual(opts(x).map((o) => o.code).filter(Boolean).sort(), [TAPE, DOUBT])
	x = pickOf(x, String(card0(x, DOUBT).uid))
	assert.ok(!moveBarred(x, x.invs[0]))
	assert.equal(maxSan(x, x.invs[0]), x.invs[0].san + 3)
})

const PROPHECY = '11016'
const SENSITIVITY = '11015'
const RATS = '01159'
const UNDERTOW = Object.values(ENC).find((c) => c.name === 'Undertow')!.code
const gloria = (deck: string[], ...under: string[]) =>
	edit(start('11014'), (g) => {
		g.encDeck = deck
		if (under.length) g.invs[0].beneath = under.map((code) => ({ uid: g.uid++, code }))
	})
const below = (g: Game) => (g.invs[0].beneath ?? []).map((c) => c.code)
const look = (g: Game, n = 1, sort = false) => step(g, { k: 'heroLook', inv: 0, data: { n, sort } })

test('Gloria: her Prophecies start in the encounter deck, in every scenario that has one', () => {
	const all: NonNullable<Parameters<typeof newGame>[0]['scenario']>[] = ['the_pit_of_despair', 'written_in_rock', 'the_twisted_hollow', 'hemlock_house', 'the_longest_night', 'the_silent_heath', 'the_vanishing_of_elina_harper', 'in_too_deep', 'devil_reef', 'horror_in_high_gear', 'a_light_in_the_fog', 'the_lair_of_dagon', 'into_the_maelstrom', 'traces_to_nowhere', 'one_last_job', 'river_of_blood', 'new_horizons', 'blood_money', 'fhv_prologue']
	const inv = INVESTIGATORS.find((x) => x.code === '11014')!
	for (const scenario of all) {
		const g = newGame({ investigators: [{ code: '11014', deck: starterDeck(inv, weaknessPool()[0], 1) }], difficulty: 'standard', seed: 5, scenario })
		assert.equal(g.encDeck.filter((c) => c === PROPHECY).length, scenario === 'fhv_prologue' ? 0 : 3, scenario)
		assert.ok(![...g.invs[0].deck, ...g.invs[0].hand].some((c) => c.code === PROPHECY), scenario)
		assert.equal([...g.invs[0].deck, ...g.invs[0].hand].filter((c) => c.code === SENSITIVITY).length, 3, scenario)
	}
})

test("Gloria's elder sign: a look at the top card, 1 more, and one of them discarded, on top or beneath her", () => {
	let g = reveal(testing(gloria([RATS, UNDERTOW, RATS])), ['elder_sign'], 9)
	for (let n = 0; n < 9 && g.prompt?.kind !== 'choose'; n++) g = apply(g, { t: 'continue' })
	assert.deepEqual(opts(g).map((o) => o.code), [RATS, '11014'])
	assert.ok(!canCancel(g))
	assert.deepEqual(settle(pickOf(g, 'skip')).encDeck, [RATS, UNDERTOW, RATS])
	g = pickOf(g, 'yes')
	assert.deepEqual(opts(g).map((o) => o.code), [RATS, UNDERTOW])
	g = pickOf(g, '1')
	assert.deepEqual(pickOf(g, 'top').encDeck, [UNDERTOW, RATS, RATS])
	assert.equal(pickOf(g, 'discard').encDiscard.at(-1), UNDERTOW)
	const kept = pickOf(g, 'beneath')
	assert.deepEqual([kept.encDeck, below(kept)], [[RATS, RATS], [UNDERTOW]])
	// three beneath her: no room for a fourth; an Elite enemy cannot be chosen
	const full = pickOf(pickOf(look(gloria([RATS, UNDERTOW], RATS, RATS, RATS)), 'yes'), '0')
	assert.deepEqual(opts(full).map((o) => o.id), ['discard', 'top'])
	const elite = Object.values(ENC).find((c) => c.type === 'enemy' && /Elite/.test(c.traits ?? ''))!.code
	assert.deepEqual(opts(pickOf(look(gloria([elite, RATS])), 'yes')).map((o) => !!o.disabled), [true, false])
})

test('Prophecy of the End: surges when drawn; looked at, it goes beneath her, and the third defeats her', () => {
	const drawn = step(gloria([PROPHECY, RATS, RATS]), { k: 'mythosDraw', inv: 0 })
	assert.equal(settle(drawn).encDeck.length, 1)
	assert.ok(settle(drawn).encDiscard.includes(PROPHECY))
	const one = settle(pickOf(look(gloria([RATS, PROPHECY, UNDERTOW])), 'yes'))
	quiet(one)
	assert.deepEqual([one.encDeck, below(one)], [[RATS, UNDERTOW], [PROPHECY]])
	let g = pickOf(look(gloria([PROPHECY, RATS], PROPHECY, UNDERTOW, RATS)), 'yes')
	assert.deepEqual(opts(g).map((o) => o.code), [UNDERTOW, RATS])
	g = settle(pickOf(g, opts(g)[0].id))
	assert.deepEqual(below(g), [PROPHECY, RATS, PROPHECY])
	assert.ok(!g.invs[0].defeated)
	const end = settle(pickOf(look(gloria([RATS, PROPHECY], PROPHECY, PROPHECY)), 'yes'))
	assert.ok(end.invs[0].defeated)
	assert.deepEqual([end.invs[0].mental, end.invs[0].physical], [1, 0])
	// a game saved with one in her own deck: it moves over when she draws it
	const old = settle(step(gloria([RATS]), { k: 'weakness', inv: 0, uid: 9999, code: PROPHECY }))
	assert.deepEqual([...old.encDeck].sort(), [RATS, PROPHECY].sort())
})

test('Psychic Sensitivity: offered when a copy of a card beneath her is drawn', () => {
	const g = hand(gloria([UNDERTOW, RATS], UNDERTOW), SENSITIVITY)
	assert.ok(!playable(g, g.invs[0], g.invs[0].hand[0]).ok)
	const ask = step(g, { k: 'mythosDraw', inv: 0 })
	assert.deepEqual(opts(ask).map((o) => o.code), [UNDERTOW, SENSITIVITY])
	const x = settle(pickOf(ask, 'yes'))
	quiet(x)
	assert.deepEqual([below(x), x.encDiscard.slice(-2), x.invs[0].hand.map((c) => c.code)], [[], [UNDERTOW, UNDERTOW], [ASSET]])
	assert.equal(x.invs[0].threat.length, g.invs[0].threat.length)
	const no = pickOf(ask, 'skip')
	assert.equal(no.prompt?.kind, 'notice')
	assert.deepEqual(below(no), [UNDERTOW])
	// no copy beneath her: nothing asked
	assert.equal(step(edit(g, (y) => void (y.encDeck = [RATS])), { k: 'mythosDraw', inv: 0 }).prompt?.kind, 'notice')
})

test('Gloria chooses who draws first in the mythos phase; everyone draws once', () => {
	const g = edit(start('11014', ['01501', '01503']), (x) => void (x.encDeck = [PROPHECY, PROPHECY, PROPHECY, RATS, RATS, RATS]))
	let x = step(edit(g, (y) => void (y.steps = [])), { k: 'heroOrder', inv: 0, data: [0, 1, 2] })
	assert.deepEqual(opts(x).map((o) => o.code), ['11014', '01501', '01503'])
	x = settle(pickOf(x, '2'))
	assert.deepEqual(opts(x).map((o) => o.id), ['0', '1'])
	// defeated in between: the others still draw
	x = edit(x, (y) => void (y.invs[0].defeated = true))
	const y = pickOf(x, '1')
	assert.ok(y.log.some((l) => JSON.stringify(l).includes('Roland Banks draws')))
})

test('Scrying: three cards of any deck, back in any order; Gloria answers a look at the encounter deck', () => {
	const g = put(gloria([RATS, UNDERTOW, RATS, UNDERTOW]), '01561', 0, 3)
	const uid = g.invs[0].play.find((c) => c.code === '01561')!.uid
	const deck = apply(g, { t: 'ability', uid, ab: 0 })
	assert.deepEqual(opts(deck).map((o) => o.id), ['enc', '0'])
	let x = pickOf(deck, 'enc')
	assert.equal(opts(x).length, 4)
	x = pickOf(pickOf(x, 'yes'), '3')
	x = pickOf(x, 'beneath')
	x = pickOf(x, '1')
	x = pickOf(x, 'skip')
	quiet(x)
	assert.deepEqual([x.encDeck, below(x)], [[UNDERTOW, RATS, RATS], [UNDERTOW]])
	const mine = pickOf(deck, '0')
	const ids = g.invs[0].deck.slice(0, 3).map((c) => c.uid)
	assert.deepEqual(pickOf(pickOf(mine, '2'), '2').invs[0].deck.slice(0, 3).map((c) => c.uid), [ids[2], ids[1], ids[0]])
})

test('Alyssa Graham: the top card of a deck, and 1 doom on her to put it on the bottom', () => {
	const g = put(gloria([RATS, UNDERTOW, RATS]), '02232')
	const uid = g.invs[0].play.find((c) => c.code === '02232')!.uid
	const asked = apply(g, { t: 'ability', uid, ab: 0 })
	const doom = (x: Game) => x.invs[0].play.find((c) => c.uid === uid)!.doom
	// Gloria looks at 1 more, and leaves Undertow on top
	let x = pickOf(pickOf(pickOf(pickOf(asked, 'enc'), 'yes'), '1'), 'top')
	assert.deepEqual(opts(x).map((o) => o.code), [UNDERTOW, RATS])
	const kept = pickOf(x, 'skip')
	quiet(kept)
	assert.deepEqual([kept.encDeck, doom(kept)], [[UNDERTOW, RATS, RATS], 0])
	x = pickOf(x, '0')
	quiet(x)
	assert.deepEqual([x.encDeck, doom(x)], [[RATS, RATS, UNDERTOW], 1])
	assert.equal(totalDoom(x), totalDoom(g) + 1)
	const first = g.invs[0].deck[0].uid
	assert.equal(pickOf(pickOf(asked, '0'), '0').invs[0].deck.at(-1)!.uid, first)
	// the card is gone from the top: nothing left to ask when it was the only one
	const alone = pickOf(pickOf(pickOf(pickOf(apply(edit(g, (y) => void (y.encDeck = [RATS])), { t: 'ability', uid, ab: 0 }), 'enc'), 'yes'), '0'), 'beneath')
	quiet(alone)
	assert.equal(doom(alone), 0)
})

test('Parallel Fates: six cards back in order or shuffled in, and a card for the deck\'s owner', () => {
	const base = hand(edit(start('01501', ['01505']), (y) => void (y.encDeck = [RATS, UNDERTOW, RATS])), '08066')
	const g = apply(base, { t: 'play', uid: base.invs[0].hand[0].uid })
	assert.deepEqual(opts(g).map((o) => o.id), ['enc', '0', '1'])
	let x = pickOf(pickOf(g, 'enc'), 'sort')
	x = pickOf(pickOf(x, '1'), 'skip')
	quiet(x)
	assert.deepEqual(x.encDeck, [UNDERTOW, RATS, RATS])
	const ids = (y: Game) => y.invs[1].deck.map((c) => c.uid)
	x = pickOf(pickOf(g, '1'), 'shuffle')
	assert.equal(x.prompt && 'inv' in x.prompt && x.prompt.inv, 1)
	assert.deepEqual([...ids(x)].sort(), [...ids(g)].sort())
	// back on top as they were: an asset is drawn, not a weakness
	x = pickOf(pickOf(pickOf(g, '1'), 'sort'), 'skip')
	const n = x.invs[1].hand.length
	assert.equal(settle(pickOf(x, 'yes')).invs[1].hand.length, n + 1)
	assert.equal(pickOf(x, 'skip').invs[1].hand.length, n)
})

test('Parallel Fates (60415): a symbol shuffles the four cards in, any other token puts them back', () => {
	const play = (tok: string) => {
		const g = hand(edit(start('01501'), (y) => void ((y.encDeck = [RATS, UNDERTOW, RATS, UNDERTOW, RATS]), (y.bag = [tok]))), '60415')
		const x = apply(g, { t: 'play', uid: g.invs[0].hand[0].uid })
		assert.equal(opts(x).length, 5)
		return settle(pickOf(x, 'reveal'))
	}
	const plain = play('-1')
	assert.equal(opts(plain).length, 4)
	const back = pickOf(pickOf(plain, '1'), 'skip')
	quiet(back)
	assert.deepEqual(back.encDeck, [UNDERTOW, RATS, RATS, UNDERTOW, RATS])
	const hit = play('skull')
	quiet(hit)
	assert.equal(hit.encDeck.length, 5)
	assert.ok(play('bless').bag.length === 0)
})

const scroll = (code: string, ...enc: string[]) => {
	const g = put(gloria(enc), code, 0, 3)
	const asset = g.invs[0].play.find((c) => c.code === code)!
	return { g, asked: apply(g, { t: 'ability', uid: asset.uid, ab: 0 }) }
}

test('Scroll of Secrets: the bottom card of a deck, discarded, to a hand, or to either end; Gloria answers it', () => {
	const { g, asked } = scroll('05116', RATS, RATS, UNDERTOW)
	assert.deepEqual(opts(asked).map((o) => o.id), ['enc', '0'])
	const used = asked.invs[0].play.find((c) => c.code === '05116')!
	assert.deepEqual([used.uses, used.exhausted], [2, true])
	let x = pickOf(asked, 'enc')
	assert.deepEqual(opts(x).map((o) => o.code), [UNDERTOW, '11014'])
	// no hand for an encounter card
	const alone = pickOf(x, 'skip')
	assert.deepEqual(opts(alone).map((o) => o.id), ['discard', 'bottom', 'top'])
	assert.deepEqual(pickOf(alone, 'top').encDeck, [UNDERTOW, RATS, RATS])
	assert.deepEqual(pickOf(alone, 'bottom').encDeck, [RATS, RATS, UNDERTOW])
	assert.equal(pickOf(alone, 'discard').encDiscard.at(-1), UNDERTOW)
	// 1 more from the bottom, and Undertow beneath her: the other one is left for the Scroll
	x = pickOf(pickOf(pickOf(x, 'yes'), '2'), 'beneath')
	assert.deepEqual([x.encDeck, below(x), opts(x)[0].code], [[RATS, RATS], [UNDERTOW], RATS])
	x = pickOf(x, 'discard')
	quiet(x)
	assert.equal(x.encDeck.length, 1)
	// her own deck
	const mine = pickOf(asked, '0')
	const c = g.invs[0].deck.at(-1)!
	assert.deepEqual(opts(mine).map((o) => o.id), ['discard', 'hand', 'bottom', 'top'])
	assert.equal(pickOf(mine, 'top').invs[0].deck[0].uid, c.uid)
	assert.equal(pickOf(mine, 'discard').invs[0].discard.at(-1)!.uid, c.uid)
	const other = edit(g, (y) => void y.invs[0].deck.push({ uid: 9001, code: ASSET }))
	const got = pickOf(pickOf(apply(other, { t: 'ability', uid: used.uid, ab: 0 }), '0'), 'hand')
	quiet(got)
	assert.ok(got.invs[0].hand.some((y) => y.uid === 9001) && !got.invs[0].deck.some((y) => y.uid === 9001))
	// a weakness is resolved as if drawn, not kept
	const bad = Object.values(PCARDS).find((y) => y.name === 'Paranoia')!.code
	const weak = edit(g, (y) => void y.invs[0].deck.push({ uid: 9002, code: bad }))
	const hit = settle(pickOf(pickOf(apply(weak, { t: 'ability', uid: used.uid, ab: 0 }), '0'), 'hand'))
	assert.ok(!hit.invs[0].hand.some((y) => y.uid === 9002))
	assert.equal(hit.invs[0].resources, 0)
})

test('Scroll of Secrets (05189): the top or the bottom card', () => {
	const side = pickOf(scroll('05189', UNDERTOW, RATS, RATS).asked, 'enc')
	assert.deepEqual(opts(side).map((o) => o.id), ['top', 'bottom'])
	const x = pickOf(pickOf(side, 'top'), 'skip')
	assert.deepEqual(pickOf(x, 'bottom').encDeck, [RATS, RATS, UNDERTOW])
	quiet(pickOf(x, 'bottom'))
	assert.equal(opts(pickOf(pickOf(side, 'bottom'), 'skip'))[0].code, RATS)
	// Gloria puts one on top: it is still one of the cards looked at
	assert.equal(opts(pickOf(pickOf(pickOf(pickOf(side, 'top'), 'yes'), '1'), 'top')).length, 2)
})

test('Scroll of Secrets (05188): the bottom three, 1 discarded, 1 to hand, the rest to one end in any order', () => {
	const { g, asked } = scroll('05188', RATS, RATS, UNDERTOW, PROPHECY, RATS)
	const base = edit(asked, (y) => void (y.invs[0].deck = [1, 2, 3, 4, 5].map((n) => ({ uid: 9000 + n, code: ASSET }))))
	const ids = (y: Game) => y.invs[0].deck.map((c) => c.uid - 9000)
	const first = pickOf(base, '0')
	assert.deepEqual(opts(first).map((o) => o.id), ['2', '3', '4'])
	let x = pickOf(pickOf(first, '3'), '3')
	assert.deepEqual(opts(x).map((o) => o.id), ['2', 'top', 'bottom'])
	x = pickOf(x, 'top')
	quiet(x)
	assert.deepEqual(ids(x), [3, 1, 2])
	assert.ok(x.invs[0].hand.some((c) => c.uid === 9005) && x.invs[0].discard.some((c) => c.uid === 9004))
	x = pickOf(pickOf(pickOf(first, 'skip'), 'skip'), 'bottom')
	x = pickOf(pickOf(x, '2'), '2')
	quiet(x)
	assert.deepEqual(ids(x), [1, 2, 5, 4, 3])
	// the encounter deck: no hand is asked; Prophecy of the End goes beneath Gloria
	const e = pickOf(pickOf(asked, 'enc'), 'yes')
	const p = settle(e)
	assert.deepEqual([below(p), p.encDeck], [[PROPHECY], [RATS, RATS, UNDERTOW, RATS]])
	assert.equal(opts(p).length, 3)
	const q = pickOf(pickOf(pickOf(p, '2'), 'top'), 'skip')
	quiet(q)
	assert.deepEqual(q.encDeck, [RATS, RATS, RATS])
	assert.equal(g.encDeck.length, 5)
})

const WATCH = '06110'
/** The moment the encounter cards are about to be drawn. */
const drawing = (code: string, others: string[], enc: string[], cards = [WATCH]) => {
	const g = edit(hand(start(code, others), ...cards), (y) => void ((y.encDeck = enc), (y.steps = [])))
	return { g, asked: step(g, { k: 'heroDrawStep', inv: 0, data: { order: g.invs.map((i) => i.idx), no: [] } }) }
}
const drew = (g: Game, who: string, code: string) => g.log.some((l) => JSON.stringify(l).includes(`${who} draws ${ENC[code].name}.`))

test('First Watch: the cards are looked at and dealt, 1 at most to each of the others', () => {
	const enc = [UNDERTOW, RATS, RATS, RATS, RATS]
	const { g, asked } = drawing('01501', ['01505', '01503'], enc)
	assert.ok(!playable(g, g.invs[0], g.invs[0].hand[0]).ok)
	assert.deepEqual(opts(asked).map((o) => o.code), [WATCH])
	const no = pickOf(asked, 'skip')
	assert.deepEqual([no.prompt?.kind, no.encDeck.length, no.invs[0].hand.length], ['notice', 4, 1])
	let x = pickOf(asked, 'yes')
	assert.deepEqual([x.invs[0].resources, x.invs[0].hand.length, x.invs[0].discard.at(-1)!.code], [8, 0, WATCH])
	assert.deepEqual(opts(x).map((o) => o.id), ['see0', 'see1', 'see2', '0', '1', '2'])
	x = pickOf(x, '1')
	assert.deepEqual(opts(x).map((o) => o.id), ['see0', 'see1', '0', '2'])
	x = pickOf(pickOf(x, '0'), '0')
	// Roland's two come first, as he is the lead investigator; a defeated one's card is discarded
	assert.ok(drew(x, 'Roland Banks', RATS) && !drew(x, 'Wendy Adams', UNDERTOW))
	const all = settle(x)
	assert.ok(drew(all, 'Wendy Adams', UNDERTOW))
	assert.ok(!drew(all, '\\"Skids\\" O\'Toole', RATS))
	const gone = settle(edit(x, (y) => void (y.invs[1].defeated = true)))
	assert.ok(!drew(gone, 'Wendy Adams', UNDERTOW) && gone.encDiscard.includes(UNDERTOW))
	// nobody has it, or cannot pay: nothing is asked
	assert.equal(drawing('01501', [], enc, [ASSET]).asked.prompt?.kind, 'notice')
	const poor = step(edit(g, (y) => void (y.invs[0].resources = 0)), { k: 'heroDrawStep', inv: 0, data: { order: [0, 1, 2], no: [] } })
	assert.equal(poor.prompt?.kind, 'notice')
})

test('First Watch by Gloria: 1 more card, but only as many as investigators are dealt', () => {
	const { asked } = drawing('11014', [], [RATS, UNDERTOW, RATS])
	let x = pickOf(pickOf(asked, 'yes'), 'yes')
	x = pickOf(pickOf(x, '1'), 'top')
	assert.ok(drew(x, 'Gloria Goldberg', UNDERTOW))
	assert.deepEqual(x.encDeck, [RATS, RATS])
	// with others she chooses who draws first
	const two = drawing('11014', ['01501'], [RATS, UNDERTOW, RATS])
	x = pickOf(pickOf(pickOf(two.asked, 'yes'), 'skip'), '1')
	assert.deepEqual(opts(x).map((o) => o.code), ['11014', '01501'])
	assert.ok(drew(pickOf(x, '1'), 'Roland Banks', RATS))
})

const RUTH = '98020'
const LIBER = '98021'
const helper = (g: Game) => heroTests(g).filter((h) => h.code === RUTH)
const onCard = (g: Game, label: string, inv = 0) => step(g, { k: 'test', inv, skill: 'w', diff: 3, kind: 'treachery', label, onWin: [], onFail: [] } as never)
const fighting = (g: Game, kind: 'fight' | 'evade' = 'fight') => step(g, { k: 'test', inv: 0, skill: 'c', diff: 3, kind, target: last(g).uid, label: 'Fight', onWin: [], onFail: [] } as never)

test('Ruth Westmacott: a card beneath Gloria with a shared Trait makes the test 2 easier, once', () => {
	const g = put(gloria([RATS], RATS, UNDERTOW, RATS), RUTH)
	assert.ok(!abilityOptions(g, g.invs[0], 'turn').some((a) => a.code === RUTH))
	// a treachery: only the cards that share a Trait with it
	let x = onCard(g, 'Undertow')
	assert.equal(helper(x).length, 1)
	x = help(x)
	assert.deepEqual(opts(x).map((o) => o.code), [UNDERTOW])
	// changing your mind costs nothing
	const no = pickOf(x, 'skip')
	assert.equal(no.prompt?.kind, 'commit')
	assert.equal(no.test!.diff, 3)
	assert.equal(helper(no).length, 1)
	x = pickOf(x, opts(x)[0].id)
	assert.equal(x.prompt?.kind, 'commit')
	assert.equal(x.test!.diff, 1)
	assert.deepEqual(below(x), [RATS, RATS])
	assert.equal(x.encDiscard.at(-1), UNDERTOW)
	assert.equal(helper(x).length, 0)
	// a fight and an evasion
	const rats = bring(g, RATS, g.invs[0].loc!, { engaged: 0 })
	for (const kind of ['fight', 'evade'] as const) {
		const y = help(fighting(rats, kind))
		assert.deepEqual(opts(y).map((o) => o.code), [RATS, RATS])
		const z = pickOf(y, opts(y)[0].id)
		assert.equal(z.test!.diff, 1)
		// two that share a Trait: still only once for each test, and again on the next one
		assert.equal(helper(z).length, 0)
		assert.equal(helper(fighting(settle(z), kind)).length, 1)
	}
})

test('Ruth Westmacott: no help on investigations, weakness enemies, player cards, or with nothing that matches', () => {
	const g = put(gloria([RATS], RATS, UNDERTOW), RUTH)
	assert.equal(helper(testing(g)).length, 0)
	assert.equal(helper(onCard(put(gloria([RATS], RATS), RUTH), 'Undertow')).length, 0)
	assert.equal(helper(onCard(put(gloria([RATS]), RUTH), 'Undertow')).length, 0)
	assert.equal(helper(onCard(gloria([RATS], UNDERTOW), 'Undertow')).length, 0)
	const inv = step(g, { k: 'test', inv: 0, skill: 'i', diff: 3, kind: 'investigate', target: g.invs[0].loc, label: 'Undertow', onWin: [], onFail: [] } as never)
	assert.equal(helper(inv).length, 0)
	assert.equal(helper(fighting(bring(g, RATS, g.invs[0].loc!, { engaged: 0, owner: 0 }))).length, 0)
})

test("Ruth Westmacott helps another investigator's test, wherever they are", () => {
	const g = edit(put(start('11014', ['01501']), RUTH), (x) => {
		x.invs[0].beneath = [{ uid: x.uid++, code: UNDERTOW }]
		x.invs[1].loc = x.locs.find((l) => l.id !== x.invs[0].loc)!.id
	})
	const x = help(onCard(g, 'Undertow', 1))
	const y = pickOf(x, opts(x)[0].id)
	assert.equal(y.test!.diff, 1)
	assert.deepEqual(y.prompt, { kind: 'commit', inv: 1 })
})

test('Liber Omnium Finium: a random card from beneath Gloria, -2 to all skills, and an enemy attacks at once', () => {
	const draw = (g: Game) => step(g, { k: 'weakness', inv: 0, uid: 9999, code: LIBER })
	const lit = (g: Game) => g.invs[0].used.includes('liber@round')
	// an enemy
	const g = gloria([RATS], RATS)
	const hurt = (x: Game) => x.invs[0].damage + x.invs[0].horror
	const e = settle(draw(g))
	assert.equal(last(e).code, RATS)
	assert.equal(hurt(e), hurt(g) + 1)
	assert.deepEqual(below(e), [])
	assert.ok(e.invs[0].discard.some((c) => c.code === LIBER))
	assert.ok(!lit(e))
	quiet(e)
	// a treachery with a test: -2 until it is over; a copy in hand cannot cancel it
	const MEMENTO = Object.values(ENC).find((c) => c.name === 'Macabre Memento')!.code
	let t = draw(hand(gloria([RATS], MEMENTO, PROPHECY), SENSITIVITY))
	for (let n = 0; n < 9 && ['notice', 'manual'].includes(t.prompt?.kind ?? ''); n++) t = apply(t, { t: 'continue' })
	assert.ok(lit(t), JSON.stringify(t.prompt))
	assert.notEqual(t.prompt?.kind === 'choose' && t.prompt.then, 'heroSense')
	assert.equal(skillValue(t, t.invs[0], 'w'), skillValue(g, g.invs[0], 'w') - 2)
	assert.deepEqual(below(t), [PROPHECY])
	const done = settle(t)
	assert.ok(!lit(done))
	assert.ok(done.encDiscard.includes(MEMENTO))
	// another encounter card (surge) is not at -2
	assert.ok(!lit(step(edit(g, (x) => void x.invs[0].used.push('liber@round')), { k: 'revealEnc', inv: 0, code: RATS })))
	// nothing beneath her, or only a weakness: back into the deck
	for (const under of [[], [PROPHECY]]) {
		const x = settle(draw(gloria([RATS], ...under)))
		assert.ok(x.invs[0].deck.some((c) => c.code === LIBER))
		assert.ok(!x.invs[0].discard.some((c) => c.code === LIBER))
		assert.deepEqual(below(x), under)
		quiet(x)
	}
})

test('a deck with both of Gloria\'s replacements is legal, has no Prophecies, and a bot plays it to the end', () => {
	const inv = INVESTIGATORS.find((x) => x.code === '11014')!
	const deck = starterDeck(inv, weaknessPool()[0], 1).map((c) => (c === SENSITIVITY ? RUTH : c === PROPHECY ? LIBER : c))
	assert.deepEqual(check(inv, deck).errors, [])
	for (const scenario of ['the_pit_of_despair', 'devil_reef', 'the_twisted_hollow', 'river_of_blood'] as const) {
		const r = rand(7)
		let g = newGame({ investigators: [{ code: '11014', deck: [...deck, '01561', '02232'] }], difficulty: 'standard', seed: 7, scenario })
		assert.ok(!g.encDeck.includes(PROPHECY))
		let n = 0
		while (!g.over && n++ < 6000) g = apply(g, botMove(g, r))
		assert.ok(g.over, `${scenario}: ${JSON.stringify(g.prompt)?.slice(0, 200)}`)
	}
})

test('a bot plays Gloria to the end, alone and with others', () => {
	const inv = (c: string) => ({ code: c, deck: starterDeck(INVESTIGATORS.find((x) => x.code === c)!, weaknessPool()[0], 1) })
	for (const scenario of ['the_pit_of_despair', 'devil_reef', 'hemlock_house', 'river_of_blood'] as const)
		for (const team of [['11014'], ['01501', '11014', '01505']]) {
			const r = rand(7)
			let g = newGame({ investigators: team.map((c) => ({ ...inv(c), deck: c === '11014' ? [...inv(c).deck, '01561', '01690', '02232', '08066', '60415', '05116', '05188', '05189', '06110', '06110'] : inv(c).deck })), difficulty: 'standard', seed: 7, scenario })
			let n = 0
			while (!g.over && n++ < 6000) g = apply(g, botMove(g, r))
			assert.ok(g.over, `${scenario} ${team.length}: ${JSON.stringify(g.prompt)?.slice(0, 200)}`)
		}
})

// ---- Lily Chen and her Disciplines
/** Lily with these Disciplines (and nothing else) in play, 1 card in hand, no enemies, nothing done yet this round. */
const lily = (...codes: string[]) =>
	edit(codes.reduce((g, c) => put(g, c), edit(start('08010'), (x) => void (x.invs[0].play = []))), (x) => {
		x.invs[0].hand = [{ uid: x.uid++, code: ASSET }]
		x.invs[0].used = []
		x.enemies = []
	})
const sides = (g: Game) => g.invs[0].play.map((c) => c.code)
const discOk = (g: Game) => abilityOptions(g, g.invs[0], 'turn').find((a) => a.uid === g.invs[0].play[0].uid)?.ok
const useDisc = (g: Game) => apply(g, { t: 'ability', uid: g.invs[0].play[0].uid, ab: 0 })
/** The round is over (what upkeep does last), without the next one beginning. */
const roundOver = (g: Game) => step(g, { k: 'heroRoundOver', inv: 0 })

test('Lily starts with her Discipline Unbroken: +1 to its skill, and none once Broken', () => {
	const g = start('08010')
	assert.ok(sides(g).includes('08013a'))
	for (const [n, s] of [['1', 'w'], ['2', 'i'], ['3', 'c'], ['4', 'a']] as const) {
		const base = PCARDS['08010'].skills![s]
		assert.equal(skillValue(g, lily(`0801${n}a`).invs[0], s), base + 1)
		assert.equal(skillValue(g, lily(`0801${n}b`).invs[0], s), base)
		// the Broken side's reaction has no button
		assert.equal(discOk(lily(`0801${n}b`)), undefined)
	}
})

test('Alignment of Spirit: 1 direct damage heals 3 horror, or the other way round, then it flips', () => {
	assert.equal(discOk(lily('08011a')), false)
	const g = edit(lily('08011a'), (x) => ((x.invs[0].horror = 4), (x.invs[0].damage = 2)))
	const n = g.invs[0].actions
	const asked = useDisc(g)
	assert.deepEqual(opts(asked).map((o) => o.id), ['hor', 'dmg'])
	const h = settle(pickOf(asked, 'hor'))
	assert.deepEqual([h.invs[0].damage, h.invs[0].horror, h.invs[0].actions], [3, 1, n - 1])
	assert.deepEqual(sides(h), ['08011b'])
	const d = settle(pickOf(asked, 'dmg'))
	assert.deepEqual([d.invs[0].damage, d.invs[0].horror], [0, 5])
	quiet(d)
	// it provokes an attack of opportunity
	assert.notDeepEqual([useDisc(foe(g)).invs[0].damage, useDisc(foe(g)).prompt?.kind], [2, 'choose'])
})

test('Quiescence of Thought: draws up to 5 cards, then it flips', () => {
	const g = lily('08012a')
	const x = settle(useDisc(g))
	assert.equal(x.invs[0].hand.length, 5)
	assert.deepEqual(sides(x), ['08012b'])
	// a weakness drawn on the way does not count as a card in hand
	const w = settle(useDisc(edit(g, (y) => void y.invs[0].deck.unshift({ uid: y.uid++, code: '08015' }))))
	assert.equal(w.prompt?.kind, 'choose')
	const done = settle(pickOf(w, 'take'))
	assert.equal(done.invs[0].hand.length, 5)
	assert.deepEqual(sides(done), ['08012b'])
	// a full hand: no
	assert.equal(discOk(hand(g, ASSET, ASSET, ASSET, ASSET, ASSET)), false)
	// nothing left to draw but weaknesses: it still ends
	const few = settle(useDisc(edit(g, (y) => ((y.invs[0].deck = [{ uid: y.uid++, code: ASSET }]), (y.invs[0].discard = [])))))
	assert.equal(few.invs[0].hand.length, 2)
	quiet(few)
})

test('Prescience of Fate: +5 for the next test this turn, then it flips; no test, no flip', () => {
	const g = useDisc(foe(lily('08013a')))
	// no attack of opportunity
	assert.equal(g.invs[0].damage, 0)
	quiet(g)
	assert.equal(discOk(g), false)
	const t = testing(g)
	assert.equal(t.test!.bonus, 5)
	assert.deepEqual(sides(t), ['08013a'])
	const over = settle(t)
	assert.deepEqual(sides(over), ['08013b'])
	assert.equal(testing(over).test!.bonus, 0)
	const ended = step(useDisc(lily('08013a')), { k: 'endTurn', inv: 0 })
	assert.ok(!ended.invs[0].used.some((u) => u.startsWith('lily:use')))
	assert.ok(sides(ended).includes('08013a'))
})

test('Balance of Body: up to 3 different fight or evade actions, one at a time, then it flips', () => {
	assert.equal(discOk(lily('08014a')), false)
	const GUN = '01016' // .45 Automatic: 1 ammo, Fight
	const base = put(put(foe(lily('08014a'), { hp: 99 }), GUN), GUN)
	const had = edit(base, (x) => {
		for (const c of x.invs[0].play.filter((p) => p.code === GUN)) c.uses = 4
	})
	const ids = (g: Game) => opts(g).map((o) => o.id.replace(/[\d:]+$/, ''))
	/** The action's test, without defeating anybody: the token is the automatic failure. */
	const done = (g: Game) => {
		g = edit(g, (x) => void (x.bag = ['auto_fail']))
		while (g.prompt && g.prompt.kind !== 'choose' && g.prompt.kind !== 'turn') g = apply(g, botMove(g, rand(1)))
		return g
	}
	const g = useDisc(had)
	assert.equal(g.invs[0].actions, had.invs[0].actions - 1)
	assert.equal(g.invs[0].damage, 0)
	assert.deepEqual(ids(g), ['fight', 'evade', 'use', 'use'])
	// the basic fight, then not again; an ability on two copies of a card is one ability
	const one = done(pickOf(g, opts(g)[0].id))
	assert.deepEqual(ids(one), ['evade', 'use', 'use'])
	const two = done(pickOf(one, opts(one)[1].id))
	assert.deepEqual(ids(two), ['evade'])
	assert.deepEqual(two.invs[0].play.filter((p) => p.code === GUN).map((p) => p.uses).sort(), [3, 4])
	const three = done(pickOf(two, opts(two)[0].id))
	quiet(three)
	assert.ok(sides(three).includes('08014b'))
	// none of the three cost her more than the one action
	assert.equal(three.invs[0].actions, had.invs[0].actions - 1)
	// she may stop early
	const stop = pickOf(one, 'skip')
	quiet(stop)
	assert.ok(sides(stop).includes('08014b'))
	// saved in the middle of it, it goes on
	assert.deepEqual(ids(done(pickOf(JSON.parse(JSON.stringify(one)), opts(one)[1].id))), ['evade'])
})

test('Balance of Body: an ability of more actions takes the rest from her own, and events count too', () => {
	const HAMMER = cardOf((c) => c.name === 'Sledgehammer')
	const EVENT = '01566' // Blinding Light: Evade
	const at = (actions: number) => useDisc(edit(put(foe(lily('08014a')), HAMMER), (x) => ((x.invs[0].actions = actions), (x.invs[0].resources = 5), (x.invs[0].hand = [{ uid: x.uid++, code: EVENT }]))))
	const texts = (g: Game) => opts(g).filter((o) => o.code === HAMMER).length
	const all = abilities(HAMMER).filter((a) => a.timing === 'action').length
	assert.equal(all, 2)
	assert.equal(texts(at(1)), 1)
	assert.equal(texts(at(3)), 2)
	assert.ok(opts(at(1)).some((o) => o.code === EVENT))
})

test('a game saved with Balance of Body in use by hand: it still flips when her turn ends', () => {
	const x = edit(lily('08014a'), (y) => void y.invs[0].used.push(`lily:use${y.invs[0].play[0].uid}`, 'lily:foe'))
	assert.equal(discOk(x), false)
	assert.deepEqual(sides(step(x, { k: 'endTurn', inv: 0 })), ['08014b'])
})

test('Broken Disciplines flip back after the round ends, unless something this round stops them', () => {
	const g = lily('08011b', '08012b', '08013b', '08014b')
	const all = ['08011a', '08012a', '08013a', '08014a']
	const but = (n: number) => all.map((c, k) => (k === n ? c.replace('a', 'b') : c))
	assert.deepEqual(sides(roundOver(g)), all)
	const hurt = settle(step(g, { k: 'damage', inv: 0, dmg: 0, hor: 1, direct: true, src: 'x' }))
	assert.deepEqual(sides(roundOver(hurt)), but(0))
	// at any point: 2 cards in hand, then 1 again
	const full = edit(step(hand(g, ASSET, ASSET)), (x) => void x.invs[0].hand.pop())
	assert.deepEqual(sides(roundOver(full)), but(1))
	assert.deepEqual(sides(roundOver(settle(testing(g)))), but(2))
	const met = edit(step(foe(g, { engaged: null })), (x) => void (x.enemies = []))
	assert.deepEqual(sides(roundOver(met)), but(3))
	// a new round starts afresh
	assert.deepEqual(sides(roundOver(roundOver(hurt))), all)
	// what happened before upkeep still counts when upkeep clears its own marks
	const up = settle(step(hurt, { k: 'upkeep' }))
	assert.equal(sides(up)[0], '08011b')
	assert.equal(sides(up)[2], '08013a')
})

test('Burden of Destiny: flip a Discipline, which her elder sign cannot flip back this round, or take 1 and 1', () => {
	const burden = (g: Game) => settle(step(g, { k: 'weakness', inv: 0, uid: 9999, code: '08015' }))
	const sign = (g: Game) => settle(reveal(testing(g), ['elder_sign'], 9))
	const g = burden(lily('08011a', '08012b'))
	assert.deepEqual(opts(g).map((o) => o.code), ['08011a', '08015'])
	const took = settle(pickOf(g, 'take'))
	assert.deepEqual([took.invs[0].damage, took.invs[0].horror], [1, 1])
	const flipped = pickOf(g, opts(g)[0].id)
	assert.deepEqual(sides(flipped), ['08011b', '08012b'])
	assert.ok(flipped.invs[0].discard.some((c) => c.code === '08015'))
	assert.deepEqual(sides(sign(flipped)), ['08011b', '08012a'])
	// after the round it is free again; with two to choose from she is asked, with the cards
	const two = sign(lily('08011b', '08012b'))
	assert.deepEqual(opts(two).map((o) => o.code), ['08011b', '08012b'])
	assert.deepEqual(sides(pickOf(two, opts(two)[1].id)), ['08011b', '08012a'])
	// all Broken already: only the damage and horror are left
	const none = burden(lily('08011b'))
	assert.deepEqual([none.invs[0].damage, none.invs[0].horror], [1, 1])
	quiet(none)
	// used on Prescience of Fate's own test, the elder sign flips it straight back
	assert.deepEqual(sides(sign(useDisc(lily('08013a')))), ['08013a'])
})

test('a bot plays Lily with all four Disciplines to the end, alone and with others', () => {
	const deck = (c: string) => starterDeck(INVESTIGATORS.find((x) => x.code === c)!, weaknessPool()[0], 1)
	for (const scenario of ['the_pit_of_despair', 'devil_reef', 'hemlock_house', 'river_of_blood'] as const)
		for (const team of [['08010'], ['01501', '08010']]) {
			const r = rand(7)
			let g = newGame({ investigators: team.map((code) => ({ code, deck: code === '08010' ? [...deck(code), '08011a', '08012a', '08014a', '08015', '08015', '08015'] : deck(code) })), difficulty: 'standard', seed: 7, scenario })
			let n = 0
			while (!g.over && n++ < 6000) g = apply(g, botMove(g, r))
			assert.ok(g.over, `${scenario} ${team.length}: ${JSON.stringify(g.prompt)?.slice(0, 200)}`)
		}
})

// ---- searching your deck, and Mandy Thompson
const SKILL_W = '01089' // Guts
const [TOOLS, LIBRARIAN, INITIATE, TOME, WEAPON, EVIDENCE, SHOCK, REVEAL, FINDER] = ['12023', '01532', '60455', '01531', '01516', '06008', '06009', '06023', '06278']
/** A game with exactly this on top of the deck (nothing else in it fits any search), and these cards in hand */
const lib = (code: string, held: string[], top: string[], others: string[] = []) => edit(start(code, others), (x) => {
	x.invs[0].hand = held.map((c) => ({ uid: x.uid++, code: c }))
	x.invs[0].deck = [...top, ...Array(20).fill(SKILL)].map((c) => ({ uid: x.uid++, code: c }))
	x.invs[0].discard = []
	x.invs[0].play = []
	x.invs[0].actions = 3
})
const playIt = (g: Game, code: string) => settle(apply(g, { t: 'play', uid: handUid(g, code) }))
const handOf = (g: Game) => g.invs[0].hand.map((c) => c.code)
const canTake = (g: Game) => opts(g).filter((o) => !o.disabled).map((o) => o.code)
const pickCode = (g: Game, code: string) => settle(pickOf(g, opts(g).find((o) => o.code === code && !o.disabled)!.id))

test('searches run by themselves: the cards seen, the ones that fit, then the deck is shuffled', () => {
	const g = playIt(lib('01501', [TOOLS], [SKILL, WEAPON, TOME]), TOOLS)
	assert.equal(opts(g).length, 9)
	assert.deepEqual(canTake(g), [WEAPON])
	assert.equal(canCancel(g), false)
	const got = pickCode(g, WEAPON)
	quiet(got)
	assert.deepEqual(handOf(got), [WEAPON])
	assert.equal(got.invs[0].deck.length, 22)
	// nothing taken; nothing there
	assert.deepEqual(handOf(settle(pickOf(g, 'skip'))), [])
	const none = playIt(lib('01501', [TOOLS], []), TOOLS)
	assert.deepEqual(canTake(none), [])
	quiet(settle(pickOf(none, 'skip')))
	// after an asset enters play it is asked, and only then; the whole deck shows only what fits
	const asked = playIt(lib('01501', [LIBRARIAN], [SKILL, TOME]), LIBRARIAN)
	quiet(settle(pickOf(asked, 'skip')))
	const all = settle(pickOf(asked, 'yes'))
	assert.deepEqual(opts(all).map((o) => o.code), [TOME])
	const done = pickCode(all, TOME)
	assert.deepEqual(handOf(done), [TOME])
	assert.equal(abOf(done, LIBRARIAN), undefined)
	// Arcane Initiate: a ⚡ ability
	const init = put(lib('01501', [], ['01060', SKILL, SKILL, '01060']), INITIATE)
	const looking = settle(apply(init, { t: 'ability', uid: inPlayOf(init, INITIATE).uid, ab: 0 }))
	assert.equal(opts(looking).length, 3)
	assert.deepEqual(canTake(looking), ['01060'])
	assert.equal(inPlayOf(looking, INITIATE).exhausted, true)
})

test('Mandy: 3 more cards or 1 more target, once per round, for anybody at her location', () => {
	const top = [WEAPON, ...Array(9).fill(SKILL), WEAPON]
	const g = playIt(lib('06002', [TOOLS, TOOLS], top), TOOLS)
	assert.deepEqual(opts(g).map((o) => [o.id, o.code]), [['more', '06002'], ['take', TOOLS]])
	const more = settle(pickOf(g, 'more'))
	assert.equal(opts(more).length, 12)
	assert.equal(canTake(more).length, 2)
	const one = pickCode(more, WEAPON)
	quiet(one)
	// used up for this round, by hand too
	assert.equal(abOf(one, '06002')?.ok, false)
	assert.equal(opts(playIt(one, TOOLS)).some((o) => o.id === 'more'), false)
	// two targets
	const two = playIt(lib('06002', [TOOLS], [WEAPON, SKILL, WEAPON]), TOOLS)
	const first = pickCode(settle(pickOf(two, 'take')), WEAPON)
	assert.equal(canTake(first).length, 1)
	const both = pickCode(first, WEAPON)
	quiet(both)
	assert.deepEqual(handOf(both), [WEAPON, WEAPON])
	// Skip keeps it
	assert.equal(abOf(settle(pickOf(settle(pickOf(two, 'skip')), 'skip')), '06002')?.ok, true)
	// for another investigator, only at her location
	const near = lib('01501', [TOOLS], top, ['06002'])
	assert.equal(opts(playIt(near, TOOLS))[0].code, '06002')
	const far = playIt(edit(near, (x) => void (x.invs[1].loc = x.locs.find((l) => l.id !== x.invs[0].loc)!.id)), TOOLS)
	assert.equal(opts(far).length, 9)
	// the whole deck: only 1 more target
	const whole = settle(pickOf(playIt(lib('06002', [LIBRARIAN], [TOME]), LIBRARIAN), 'yes'))
	assert.deepEqual(opts(whole).map((o) => o.id), ['take'])
})

test('Research cards, Shocking Discovery and Dead Ends among the searched cards', () => {
	const found = (g: Game) => playIt(clues(g, 2), TOOLS)
	const g = found(lib('01501', [TOOLS], [WEAPON, EVIDENCE, REVEAL, FINDER]))
	assert.deepEqual(opts(g).map((o) => o.code), [EVIDENCE, REVEAL, FINDER])
	const ev = pickCode(g, EVIDENCE)
	assert.equal(ev.invs[0].clues, g.invs[0].clues + 1)
	assert.equal(opts(ev).length, 8)
	assert.deepEqual(handOf(pickCode(ev, WEAPON)), [EVIDENCE, WEAPON])
	const rev = pickCode(g, REVEAL)
	assert.deepEqual(opts(rev).map((o) => o.id), ['res'])
	const paid = settle(pickOf(rev, 'res'))
	assert.equal(paid.invs[0].resources, g.invs[0].resources + 2)
	assert.ok(paid.invs[0].discard.some((c) => c.code === REVEAL))
	assert.deepEqual(canTake(paid), [WEAPON])
	assert.deepEqual(handOf(pickCode(g, FINDER)), [FINDER])
	assert.deepEqual(canTake(settle(pickOf(g, 'skip'))), [WEAPON])
	// cancelled: nothing is taken, an encounter card is drawn
	const shock = lib('01501', [TOOLS], [WEAPON, SHOCK, EVIDENCE])
	const left = shock.encDeck.length
	const s = playIt(shock, TOOLS)
	assert.ok(s.invs[0].discard.some((c) => c.code === SHOCK))
	assert.ok(!handOf(s).includes(WEAPON) && !handOf(s).includes(EVIDENCE))
	assert.equal(s.encDeck.length, left - 1)
	const dead = playIt(lib('01501', [TOOLS], [WEAPON, '12006']), TOOLS)
	quiet(dead)
	assert.deepEqual(handOf(dead), ['12006'])
	// drawn, Shocking Discovery goes back into the deck
	const back = settle(step(lib('01501', [], []), { k: 'weakness', inv: 0, uid: 9998, code: SHOCK }))
	assert.ok(back.invs[0].deck.some((c) => c.uid === 9998))
})

test("Mandy's elder sign: 1 of the top 3 cards, drawn or committed, before the result", () => {
	const sign = (top: string[], base: number, bag = ['elder_sign']) => {
		const g = draw(lib('06002', [], top), base, bag)
		assert.deepEqual(ids(g), ['more', 'take'])
		return g
	}
	const GUTS = SKILL_W
	const g = pickOf(sign([ASSET, GUTS, WEAPON], 1), 'skip')
	assert.equal(opts(g).length, 3)
	assert.equal(canCancel(g), false)
	assert.equal(g.test!.open, true)
	// committed: +2 turns 1 against 3 into a success; it lands in the discard pile
	const asked = pickOf(g, opts(g).find((o) => o.code === GUTS)!.id)
	assert.deepEqual(opts(asked).map((o) => [o.id, o.code]), [['commit', GUTS], ['draw', GUTS]])
	const c = pickOf(asked, 'commit')
	assert.equal(c.prompt?.kind, 'result')
	assert.deepEqual([c.test!.total, c.test!.success, c.test!.open, c.test!.draws], [3, true, undefined, ['elder_sign']])
	const over = settle(c)
	quiet(over)
	assert.ok(over.invs[0].discard.some((x) => x.code === GUTS))
	// drawn, or a card with no icon for this test: in hand, and the result stands
	const d = pickOf(asked, 'draw')
	assert.deepEqual([d.prompt?.kind, d.test!.success, handOf(d)], ['result', false, [GUTS]])
	assert.deepEqual(handOf(pickOf(g, opts(g).find((o) => o.code === WEAPON)!.id)), [WEAPON])
	// Skip takes nothing; every card is still there
	const none = pickOf(g, 'skip')
	assert.deepEqual([none.prompt?.kind, handOf(none), none.invs[0].deck.length], ['result', [], 23])
	// her own reaction: 3 more cards, or a second card, one committed and one drawn
	assert.equal(opts(pickOf(sign([], 1), 'more')).length, 6)
	let two = pickOf(sign([GUTS, WEAPON], 1), 'take')
	two = pickOf(pickOf(two, opts(two)[0].id), 'commit')
	assert.equal(opts(two).length, 2)
	two = pickOf(two, opts(two).find((o) => o.code === WEAPON)!.id)
	assert.deepEqual([two.test!.success, handOf(two)], [true, [WEAPON]])
	// another token, another investigator's elder sign, an empty deck: nothing is asked
	assert.equal(draw(lib('06002', [], []), 1, ['0']).prompt?.kind, 'result')
	assert.equal(draw(lib('01501', [], [], ['06002']), 1, ['elder_sign']).prompt?.kind, 'result')
	assert.equal(draw(edit(lib('06002', [], []), (x) => void (x.invs[0].deck = [])), 1, ['elder_sign']).prompt?.kind, 'result')
})

test("Mandy's elder sign: an encounter card or a weakness waits until the test is over", () => {
	const g = lib('06002', [], [WEAPON, SHOCK])
	const s = pickOf(draw(g, 5, ['elder_sign']), 'skip')
	assert.equal(s.encDeck.length, g.encDeck.length)
	const told = apply(s, { t: 'continue' })
	assert.deepEqual([told.prompt?.kind, told.test!.success, told.encDeck.length], ['result', true, g.encDeck.length])
	assert.equal(settle(told).encDeck.length, g.encDeck.length - 1)
	const w = pickOf(draw(lib('06002', [], ['01097']), 5, ['elder_sign']), 'skip')
	const got = pickOf(w, opts(w).find((o) => o.code === '01097')!.id)
	assert.deepEqual([got.prompt?.kind, handOf(got)], ['result', []])
	assert.ok(settle(got).invs[0].resources < got.invs[0].resources)
	// Father Mateo's elder sign in place of an auto-fail counts too, once
	const m = pickOf(help(draw(lib('06002', [], [SKILL_W], ['04004']), 1, ['auto_fail']), 1), 'skip')
	const won = pickOf(pickOf(m, opts(m).find((o) => o.code === SKILL_W)!.id), 'commit')
	assert.deepEqual([won.prompt?.kind, won.test!.success], ['result', true])
	quiet(settle(won))
})

test('reactions that search: Rabbit\'s Foot, Lucky Cigarette Case (as many cards as the test was failed or passed by), Boxing Gloves', () => {
	const [FOOT, CASE, GLOVES, SPIRIT, GUTS] = ['50010', '60326', '60105', '10032', SKILL_W]
	const top = [WEAPON, TOME, SPIRIT, GUTS]
	const tested = (code: string, base: number, bag = ['0'], team: string[] = []) => settle(draw(put(lib('01501', [], top, team), code), base, bag))
	// failed by 2: the top 2 cards, any of them; it is exhausted only when used
	const g = tested(FOOT, 1)
	assert.deepEqual(opts(g).map((o) => [o.id, o.code]), [['yes', FOOT]])
	assert.equal(g.test, null)
	const no = settle(pickOf(g, 'skip'))
	quiet(no)
	assert.equal(!!inPlayOf(no, FOOT).exhausted, false)
	const seen = settle(pickOf(g, 'yes'))
	assert.deepEqual(canTake(seen), [WEAPON, TOME])
	assert.equal(canCancel(seen), false)
	const got = pickCode(seen, TOME)
	quiet(got)
	assert.deepEqual([handOf(got), inPlayOf(got, FOOT).exhausted, got.invs[0].deck.length], [[TOME], true, 23])
	// passed by 3, or by 0; the wrong result; already exhausted; no button for it
	assert.deepEqual(canTake(settle(pickOf(tested(CASE, 6), 'yes'))), [WEAPON, TOME, SPIRIT])
	quiet(tested(CASE, 3))
	quiet(tested(CASE, 1))
	quiet(tested(FOOT, 6))
	quiet(settle(draw(edit(put(lib('01501', [], top), FOOT), (x) => void (inPlayOf(x, FOOT).exhausted = true)), 1, ['0'])))
	assert.equal(abOf(got, FOOT), undefined)
	// Mandy at the location: 3 more cards
	assert.equal(opts(settle(pickOf(settle(pickOf(tested(FOOT, 1, ['0'], ['06002']), 'yes')), 'more'))).length, 5)
	// an enemy defeated: a Spirit event among the top 6
	const foes = foe(put(lib('01502', [], top), GLOVES))
	const won = kill(foes)
	assert.deepEqual(opts(won).map((o) => o.code), [GLOVES])
	const look = settle(pickOf(won, 'yes'))
	assert.equal(opts(look).length, 6)
	assert.deepEqual(canTake(look), [SPIRIT])
	assert.deepEqual(handOf(pickCode(look, SPIRIT)), [SPIRIT])
	quiet(settle(step(foes, { k: 'hitEnemy', inv: 0, enemy: last(foes).uid, n: 0 })))
	// defeated by an attack: the search waits until the test is over
	const ring = edit(foe(put(lib('01502', [], [SHOCK, SPIRIT]), GLOVES)), (x) => void (last(x).damage = enemyHp(x, last(x)) - 1))
	const swing = apply(ring, { t: 'fight', enemy: last(ring).uid })
	assert.equal(swing.prompt?.kind, 'commit')
	const hit = settle(apply(edit(swing, (x) => void ((x.test!.base = 9), (x.bag = ['0']))), { t: 'reveal' }))
	assert.deepEqual([opts(hit).map((o) => o.code), hit.test], [[GLOVES], null])
	assert.equal(settle(pickOf(hit, 'yes')).encDeck.length, hit.encDeck.length - 1)
})

test('skill cards of the newer sets: Guts draws for whoever takes the test, more when it is passed by 2', () => {
	const run = (code: string, base: number) => {
		const g = edit(at(lib('01501', [], []), base, ['0']), (x) => void x.test!.committed.push({ uid: x.uid++, code, owner: 0 }))
		return handOf(settle(apply(g, { t: 'reveal' }))).length
	}
	const icons = PCARDS['60424'].icons!.w!
	assert.deepEqual([run('12090', 9), run('12090', -5)], [1, 0])
	assert.deepEqual([run('60424', 3 - icons), run('60424', 5 - icons), run('60424', -5)], [1, 2, 0])
	const two = edit(at(lib('01501', [], [], ['01502']), 9, ['0']), (x) => void x.test!.committed.push({ uid: x.uid++, code: '12090', owner: 1 }))
	const over = settle(apply(two, { t: 'reveal' }))
	assert.deepEqual([handOf(over).length, over.invs[1].hand.length], [1, two.invs[1].hand.length])
	const b = skillBonus('60275')
	assert.deepEqual([skillBonus('60267').clues, b.clues, b.clues2, b.manual], [1, 1, 2, undefined])
})

test('searches for any card: Old Book of Lore and No Stone Unturned, for an investigator at your location', () => {
	const [STONE, STONE5, BOOK3] = ['03026', '03307', '01686']
	const use = (g: Game, code: string) => settle(apply(g, { t: 'ability', uid: inPlayOf(g, code).uid, ab: 0 }))
	const alone = use(put(lib('01501', [], [WEAPON, TOOLS]), TOME), TOME)
	assert.deepEqual(canTake(alone), [WEAPON, TOOLS, SKILL])
	const got = pickCode(alone, WEAPON)
	quiet(got)
	assert.deepEqual([handOf(got), inPlayOf(got, TOME).exhausted, got.invs[0].actions], [[WEAPON], true, 2])
	assert.equal(opts(playIt(lib('01501', [STONE], []), STONE)).length, 6)
	assert.equal(opts(playIt(lib('01501', [STONE5], []), STONE5)).length, 20)
	// two at the location: chosen by their cards, and the other one searches their own deck
	const who = playIt(lib('01501', [STONE], [], ['01502']), STONE)
	assert.deepEqual(opts(who).map((o) => o.code), ['01501', '01502'])
	const other = settle(pickOf(who, '1'))
	assert.equal(other.prompt?.kind === 'choose' && other.prompt.inv, 1)
	const took = settle(pickOf(other, opts(other)[0].id))
	quiet(took)
	assert.deepEqual([took.invs[1].hand.length, took.invs[1].deck.length, took.invs[0].deck.length], [who.invs[1].hand.length + 1, who.invs[1].deck.length - 1, 20])
	// elsewhere: not asked
	assert.equal(opts(playIt(edit(lib('01501', [STONE], [], ['01502']), (x) => void (x.invs[1].loc = null as never)), STONE)).length, 6)
	// Old Book of Lore (3): the card found is played for 1 secret and 2 less, or kept
	const rich = edit(put(lib('01501', [], [WEAPON, SKILL]), BOOK3), (x) => void ((x.invs[0].resources = 2), (inPlayOf(x, BOOK3).uses = 2)))
	const found = pickCode(use(rich, BOOK3), WEAPON)
	assert.deepEqual(opts(found).map((o) => o.code), [WEAPON])
	const cost = Math.max(0, PCARDS[WEAPON].cost! - 2)
	const played = settle(pickOf(found, opts(found)[0].id))
	quiet(played)
	assert.ok(inPlayOf(played, WEAPON))
	assert.deepEqual([played.invs[0].resources, inPlayOf(played, BOOK3).uses, played.invs[0].actions], [2 - cost, 1, 2])
	const kept = settle(pickOf(found, 'skip'))
	quiet(kept)
	assert.deepEqual([handOf(kept), inPlayOf(kept, BOOK3).uses], [[WEAPON], 2])
	// a skill cannot be played, and no secret means no offer
	quiet(pickCode(use(rich, BOOK3), SKILL))
	quiet(pickCode(use(edit(rich, (x) => void (inPlayOf(x, BOOK3).uses = 0)), BOOK3), WEAPON))
})

test('Mr. "Rook" and Mysterious Grimoire: how many cards, and the weaknesses among them are drawn as well', () => {
	const [ROOK, GRIM, PARANOIA, AMNESIA] = ['05153', '12040', '01097', '01096']
	const use = (code: string, top: string[], uses: number, team: string[] = []) => {
		const g = edit(put(lib('01501', [], top, team), code), (x) => void (inPlayOf(x, code).uses = uses))
		return settle(apply(g, { t: 'ability', uid: inPlayOf(g, code).uid, ab: 0 }))
	}
	const inDeck = (g: Game, code: string) => g.invs[0].deck.filter((c) => c.code === code).length
	const g = use(ROOK, [WEAPON, PARANOIA, TOME, AMNESIA], 3)
	assert.deepEqual(opts(g).map((o) => [o.id, o.code]), [['3', ROOK], ['6', ROOK], ['9', ROOK]])
	assert.equal(inPlayOf(g, ROOK).uses, 2)
	// one weakness: it comes along, and cannot be the card you choose
	const three = settle(pickOf(g, '3'))
	assert.equal(opts(three).length, 3)
	assert.deepEqual(canTake(three), [WEAPON, TOME])
	const one = pickCode(three, WEAPON)
	quiet(one)
	assert.deepEqual([handOf(one).includes(TOME), inDeck(one, PARANOIA), inDeck(one, AMNESIA), one.invs[0].resources], [false, 0, 1, 0])
	// two: Rook draws one of them, your choice; also when you take no card
	const six = settle(pickOf(settle(pickOf(g, '6')), 'skip'))
	assert.deepEqual(opts(six).map((o) => o.code), [PARANOIA, AMNESIA])
	const chose = pickCode(six, AMNESIA)
	quiet(chose)
	assert.deepEqual([inDeck(chose, PARANOIA), inDeck(chose, AMNESIA)], [1, 0])
	// the Grimoire: 1 or 2 secrets, every weakness
	const book = use(GRIM, [WEAPON, PARANOIA, TOME, AMNESIA], 4)
	assert.deepEqual(opts(book).map((o) => o.id), ['3', '6'])
	const small = settle(pickOf(book, '3'))
	assert.deepEqual([opts(small).length, inPlayOf(small, GRIM).uses], [3, 3])
	const big = settle(pickOf(book, '6'))
	assert.deepEqual([opts(big).length, inPlayOf(big, GRIM).uses], [6, 2])
	const all = pickCode(big, WEAPON)
	quiet(all)
	assert.deepEqual([inDeck(all, PARANOIA), inDeck(all, AMNESIA)], [0, 0])
	// the last secret: only the small search; none left: not offered
	assert.equal(opts(use(GRIM, [WEAPON], 1)).length, 3)
	const empty = edit(put(lib('01501', [], []), GRIM), (x) => void (inPlayOf(x, GRIM).uses = 0))
	assert.equal(abOf(empty, GRIM)?.ok, false)
	// Mandy adds to the size chosen; Shocking Discovery cancels everything, weaknesses too
	assert.equal(opts(settle(pickOf(settle(pickOf(use(ROOK, [], 3, ['06002']), '9')), 'more'))).length, 12)
	const shock = settle(pickOf(use(ROOK, [SHOCK, PARANOIA, WEAPON], 3), '3'))
	assert.deepEqual([inDeck(shock, PARANOIA), handOf(shock).includes(WEAPON)], [1, false])
})

test('Eureka! searches for whoever takes the test, once it is over', () => {
	const EUREKA = '03231'
	const tested = (base: number, top: string[], owner = 0, team: string[] = []) => apply(edit(at(lib('01501', [], top, team), base, ['0']), (x) => void x.test!.committed.push({ uid: x.uid++, code: EUREKA, owner })), { t: 'reveal' })
	const g = settle(tested(9, [WEAPON, TOME]))
	assert.equal(g.test, null)
	assert.deepEqual(canTake(g), [WEAPON, TOME, SKILL])
	assert.equal(g.invs[0].discard.some((c) => c.code === EUREKA), true)
	const got = pickCode(g, TOME)
	quiet(got)
	assert.deepEqual([handOf(got), got.invs[0].deck.length], [[TOME], 21])
	// failed: nothing
	quiet(settle(tested(-5, [WEAPON])))
	// committed by somebody else: the one taking the test searches, and Mandy helps
	const other = settle(tested(9, [WEAPON], 1, ['06002']))
	assert.equal(other.prompt?.kind === 'choose' && other.prompt.inv, 0)
	assert.equal(opts(settle(pickOf(other, 'more'))).length, 6)
})

test('Calling in Favors: an Ally back to hand, then another played for that much less', () => {
	const [FAVORS, MILAN, LEO, CAT, DOG] = ['03158', '01533', '01548', '01555', '01521']
	const set = (top: string[], res: number, allies = [MILAN], team: string[] = []) => edit(allies.reduce((x, c) => put(x, c), lib('01502', [FAVORS], top, team)), (x) => void (x.invs[0].resources = res))
	const favor = (g: Game) => ((g = playIt(g, FAVORS)), settle(pickOf(g, opts(g)[0].id)))
	// no Ally in play: it cannot be played
	const none = lib('01502', [FAVORS], [])
	assert.deepEqual([playable(none, none.invs[0], none.invs[0].hand[0]).ok, playable(none, none.invs[0], none.invs[0].hand[0]).why], [false, 'No Ally to return'])
	const ready = set([WEAPON, LEO, CAT], 2)
	const g = apply(ready, { t: 'play', uid: handUid(ready, FAVORS) })
	assert.deepEqual(opts(g).map((o) => o.code), [MILAN])
	// 1 resource left and 4 less: Leo De Luca (6) is too dear, Cat Burglar (4) is free
	const look = apply(g, { t: 'choose', id: opts(g)[0].id })
	assert.deepEqual([handOf(look), look.invs[0].play.length, opts(look).length], [[MILAN], 0, 9])
	assert.deepEqual(canTake(look), [CAT])
	assert.equal(canCancel(look), false)
	const cat = apply(look, { t: 'choose', id: opts(look).find((o) => o.code === CAT)!.id })
	quiet(cat)
	assert.ok(inPlayOf(cat, CAT))
	assert.deepEqual([handOf(cat), cat.invs[0].resources, cat.invs[0].actions, cat.invs[0].deck.length], [[MILAN], 1, 2, 22])
	// enough resources: the rest of the cost is paid
	const rich = favor(set([LEO], 4))
	assert.equal(pickCode(rich, LEO).invs[0].resources, 1)
	// nothing found: the cards are still shown, and the Ally stays in the hand
	const empty = favor(set([WEAPON], 4))
	assert.deepEqual([opts(empty).length, canTake(empty)], [9, []])
	const over = settle(pickOf(empty, 'skip'))
	quiet(over)
	assert.deepEqual(handOf(over), [MILAN])
	// an Ally that searches when it enters play goes on with its own search
	const lad = pickCode(favor(set([LIBRARIAN, WEAPON, TOME], 1)), LIBRARIAN)
	assert.deepEqual(canTake(settle(pickOf(lad, 'yes'))), [TOME])
	// Mandy: a second Ally, only one that can still be paid for; the slot is then chosen as usual
	const two = settle(pickOf(favor(set([CAT, DOG, LEO], 3, [MILAN], ['06002'])), 'take'))
	assert.deepEqual(canTake(two), [CAT, DOG, LEO])
	const first = pickCode(two, LEO)
	assert.deepEqual([first.invs[0].resources, canTake(first)], [0, [CAT, DOG]])
	const full = pickCode(first, DOG)
	assert.deepEqual(opts(full).map((o) => o.code), [LEO])
	const end = settle(pickOf(full, opts(full)[0].id))
	quiet(end)
	assert.deepEqual([end.invs[0].play.map((c) => c.code), end.invs[0].deck.length], [[DOG], 21])
})

test('Captivating Discovery: each clue placed here takes 2 of the cards seen', () => {
	const [CAPTIVATING, MILAN, LEO, CAT] = ['09047', '01533', '01548', '01555']
	const top = [WEAPON, TOME, MILAN, LEO, CAT, SKILL_W]
	const set = (n: number, team: string[] = [], cards = top) => edit(lib('01501', [CAPTIVATING], cards, team), (x) => {
		x.invs[0].clues = n
		x.locs.find((l) => l.id === x.invs[0].loc)!.clues = 0
	})
	const canSkip = (g: Game) => g.prompt?.kind === 'choose' && !!g.prompt.optional
	const here = (g: Game) => g.locs.find((l) => l.id === g.invs[0].loc)!.clues
	// no clue: the cards are only seen
	const none = playIt(set(0), CAPTIVATING)
	assert.deepEqual([opts(none).length, canTake(none)], [6, []])
	const seen = settle(pickOf(none, 'skip'))
	quiet(seen)
	assert.deepEqual([handOf(seen), seen.invs[0].deck.length], [[], 26])
	// with clues you may still place none
	const g = playIt(set(2), CAPTIVATING)
	assert.deepEqual([canTake(g), canSkip(g)], [top, true])
	const kept = settle(pickOf(g, 'skip'))
	quiet(kept)
	assert.deepEqual([kept.invs[0].clues, here(kept)], [2, 0])
	// the first card places the clue, the second must be taken too
	const one = pickCode(g, TOME)
	assert.deepEqual([one.invs[0].clues, here(one), canSkip(one)], [1, 1, false])
	const two = pickCode(one, LEO)
	assert.deepEqual([two.invs[0].clues, canSkip(two), canTake(two).length], [1, true, 4])
	// the last clue: the search ends by itself after its 2 cards
	const all = pickCode(pickCode(two, WEAPON), CAT)
	quiet(all)
	assert.deepEqual([handOf(all), all.invs[0].clues, here(all), all.invs[0].deck.length], [[TOME, LEO, WEAPON, CAT], 0, 2, 22])
	// never more than 3 clues, also when Mandy shows 3 more cards
	let more = settle(pickOf(playIt(set(5, ['06002']), CAPTIVATING), 'more'))
	assert.equal(opts(more).length, 9)
	for (const c of top) more = pickCode(more, c)
	quiet(more)
	assert.deepEqual([more.invs[0].clues, here(more), more.invs[0].hand.length], [2, 3, 6])
	// Mandy's 1 more card comes without a clue, but not before one is placed
	const extra = settle(pickOf(playIt(set(1, ['06002']), CAPTIVATING), 'take'))
	const pair = pickCode(pickCode(extra, WEAPON), TOME)
	assert.deepEqual([pair.invs[0].clues, canSkip(pair)], [0, true])
	const third = pickCode(pair, MILAN)
	quiet(third)
	assert.deepEqual([handOf(third), here(third)], [[WEAPON, TOME, MILAN], 1])
	// a short deck
	const short = pickCode(playIt(edit(set(1), (x) => void x.invs[0].deck.splice(1)), CAPTIVATING), WEAPON)
	quiet(short)
	assert.deepEqual([handOf(short), short.invs[0].deck.length], [[WEAPON], 0])
})

test('"For my next trick...": a Spell or Item asset from the whole deck, played for 2 less, without attacks of opportunity', () => {
	const [NEXT, MILAN, SHRIVELLING] = ['12011', '01533', '01060']
	const set = (res: number, top = [WEAPON, MILAN, SHRIVELLING, TOME]) => edit(lib('12010', [NEXT], top), (x) => void (x.invs[0].resources = res))
	// Shrivelling and the book (3) cost 1; the .45 (4) is too dear, and Dr. Milan is no Spell or Item
	const g = playIt(set(1), NEXT)
	assert.deepEqual(canTake(g).sort(), [SHRIVELLING, TOME].sort())
	const cast = pickCode(g, SHRIVELLING)
	quiet(cast)
	assert.ok(inPlayOf(cast, SHRIVELLING))
	assert.deepEqual([cast.invs[0].resources, cast.invs[0].actions, cast.invs[0].deck.length], [0, 2, 23])
	// an enemy engaged with you does not attack
	const foeHere = playIt(foe(set(1), { engaged: 0 }), NEXT)
	assert.deepEqual([foeHere.invs[0].damage, foeHere.invs[0].horror], [0, 0])
	assert.equal(foeHere.prompt?.kind === 'choose' && foeHere.prompt.then, 'heroFind')
	// nothing to play: the search is over
	quiet(playIt(set(5, [MILAN]), NEXT))
})

test('Word of Command and Lucid Dreaming: a card is named or chosen first, then a copy of it comes from the whole deck', () => {
	const [WORD, LUCID, SHRIVELLING, SHRIVELLING5, WARD] = ['06202', '06205', '01060', '02306', '01065']
	const top = [WEAPON, SHRIVELLING, TOME, SHRIVELLING5, WARD]
	// each Spell name once; then both levels of the one that was named, and nothing else
	const g = playIt(lib('01505', [WORD], top), WORD)
	assert.deepEqual(opts(g).map((o) => o.code), [SHRIVELLING, WARD])
	const look = settle(pickOf(g, opts(g)[0].id))
	assert.deepEqual(canTake(look), [SHRIVELLING, SHRIVELLING5])
	const got = pickCode(look, SHRIVELLING5)
	quiet(got)
	assert.deepEqual([handOf(got), got.invs[0].deck.length, got.invs[0].actions], [[SHRIVELLING5], 24, 2])
	// no Spell in the deck: nothing to name, nothing found
	const none = playIt(lib('01505', [WORD], [WEAPON]), WORD)
	quiet(none)
	assert.deepEqual([handOf(none), none.invs[0].deck.length], [[], 21])
	// Mandy: a second copy of the same card, no other Spell
	const m = playIt(lib('06002', [WORD], top), WORD)
	const two = settle(pickOf(settle(pickOf(m, opts(m)[0].id)), 'take'))
	const both = settle(pickCode(two, SHRIVELLING))
	assert.deepEqual(canTake(both), [SHRIVELLING5])
	const done = pickCode(both, SHRIVELLING5)
	quiet(done)
	assert.deepEqual(handOf(done), [SHRIVELLING, SHRIVELLING5])
	// Lucid Dreaming: a card in hand or in play; those with a copy in the deck come first
	const dream = playIt(put(lib('01505', [LUCID, WARD, '01088'], [WEAPON, WARD, TOME]), WEAPON), LUCID)
	assert.deepEqual(opts(dream).map((o) => [o.code, /no copy/.test(o.label)]), [[WARD, false], [WEAPON, false], ['01088', true]])
	const gun = settle(pickOf(dream, opts(dream)[1].id))
	assert.deepEqual(canTake(gun), [WEAPON])
	const armed = pickCode(gun, WEAPON)
	quiet(armed)
	assert.deepEqual([handOf(armed), inPlayOf(armed, WEAPON).exhausted ?? false], [[WARD, '01088', WEAPON], false])
	const miss = settle(pickOf(dream, opts(dream)[2].id))
	quiet(miss)
	assert.equal(miss.invs[0].deck.length, 23)
	// alone in your hand with nothing in play, it cannot be played
	const bare = lib('01505', [LUCID], [])
	assert.equal(playable(bare, bare.invs[0], bare.invs[0].hand[0]).why, 'No card to choose')
})

test('searches of locations, codex entries and Monterey (90062) count for Mandy and the Research cards too', () => {
	const vale = (g: Game, x: object = {}) => step(g, { k: 'valeSearch', inv: 0, traits: ['tome'], top: 3, then: 'hand', title: 'Chapel: draw a Tome card', ...x } as never)
	// all the cards seen are shown, only those that fit can be taken, and nobody is asked about Mandy when she is not there
	const g = vale(lib('01501', [], [WEAPON, TOME, SKILL_W, TOME]))
	assert.deepEqual([canTake(g), opts(g).length], [[TOME], 3])
	assert.match(g.prompt?.kind === 'choose' ? g.prompt.title : '', /^Chapel: take 1 Tome card/)
	const got = pickCode(g, TOME)
	quiet(got)
	assert.deepEqual([handOf(got), got.invs[0].deck.length], [[TOME], 23])
	const left = settle(pickOf(g, 'skip'))
	quiet(left)
	assert.deepEqual([handOf(left), left.invs[0].deck.length], [[], 24])
	// Mandy: 3 more cards, or a second one
	const m = vale(lib('06002', [], [WEAPON, SKILL_W, SKILL_W, TOME]))
	assert.deepEqual(opts(m).map((o) => o.id), ['more', 'take'])
	assert.deepEqual(canTake(settle(pickOf(m, 'more'))), [TOME])
	assert.deepEqual(canTake(settle(pickOf(m, 'take'))), [])
	const both = pickCode(settle(pickOf(vale(lib('06002', [], [TOME, TOME])), 'take')), TOME)
	assert.deepEqual(handOf(pickCode(both, TOME)), [TOME, TOME])
	// Research, Dead Ends
	const seen = vale(lib('01501', [], [EVIDENCE, TOME]))
	assert.deepEqual(opts(seen).map((o) => o.code), [EVIDENCE])
	const dead = settle(vale(lib('01501', [], [TOME, '12006'])))
	quiet(dead)
	assert.deepEqual(handOf(dead), ['12006'])
	// Tad's store: the card is played at no cost, whatever is left to pay with; no weakness
	const shop = vale(edit(lib('01501', [], [WEAPON, SKILL_W]), (x) => void (x.invs[0].resources = 0)), { traits: ['item'], top: 0, then: 'play' })
	assert.deepEqual(canTake(shop), [WEAPON])
	const armed = pickCode(shop, WEAPON)
	quiet(armed)
	assert.deepEqual([armed.invs[0].play.map((c) => c.code), armed.invs[0].resources, armed.invs[0].hand.length], [[WEAPON], 0, 0])
	// Monterey with Mandy beside him: she searches 3 more, the discount stays the printed shroud
	const two = clues(lib('90062', [], [...Array(6).fill(SKILL_W), '01559'], ['06002']), 1)
	const x = ENC[two.locs.find((l) => l.id === two.invs[0].loc)!.code].shroud!
	two.invs[0].deck = [...two.invs[0].deck.slice(7 - x - 1), ...two.invs[0].deck.slice(0, 7 - x - 1)]
	const search = pickOf(step(two, { k: 'eff', inv: 0, eff: { k: 'discover', n: 1 }, src: ASSET } as never), 'yes')
	assert.deepEqual(opts(search).map((o) => o.id), ['more', 'take'])
	const more = settle(pickOf(search, 'more'))
	assert.deepEqual([canTake(more), opts(more).length], [['01559'], x + 3])
	const cash = more.invs[0].resources
	const charm = pickCode(more, '01559')
	assert.ok(charm.invs[0].play.some((c) => c.code === '01559'))
	assert.equal(charm.invs[0].resources, cash - Math.max(0, 2 - x))
	// during a skill test the encounter card of Shocking Discovery waits until the test is over
	const won = step(lib('01501', [], [SHOCK, TOME]), { k: 'test', inv: 0, skill: 'w', diff: 1, kind: 'treachery', label: 'x', onFail: [], onWin: [{ k: 'valeSearch', inv: 0, traits: ['tome'], top: 3, then: 'hand', title: 'Chapel: draw' }] } as never)
	won.bag = ['0']
	const told = apply(apply(won, { t: 'reveal' }), { t: 'continue' })
	assert.ok(told.test)
	const [over, surge] = ['clearTest', 'surge'].map((k) => told.steps.findIndex((x) => x.k === k))
	assert.ok(over >= 0 && surge > over)
	assert.equal(told.encDeck.length, won.encDeck.length)
	// a game saved with the old choice open still ends it
	const old = lib('01501', [], [TOME, WEAPON])
	old.prompt = { kind: 'choose', inv: 0, title: 'Chapel', options: [{ id: String(old.invs[0].deck[0].uid), label: 'x', code: TOME }], then: 'valeSearchPick', data: 'hand', optional: true }
	const ended = settle(pickOf(old, String(old.invs[0].deck[0].uid)))
	quiet(ended)
	assert.deepEqual(handOf(ended), [TOME])
})

test('Whitton Greene: after you reveal a location she finds a Tome or Relic; her skills count with one in play', () => {
	const [WHITTON, WHITTON2, RELIC] = ['60213', '60223', cardOf((c) => c.type === 'asset' && /Relic/.test(c.traits ?? '') && !/Tome/.test(c.traits ?? '') && !c.subtype)]
	const enter = (g: Game, inv: number | undefined = 0) => {
		const l = g.locs.find((x) => !x.revealed)!
		return settle(step(g, { k: 'revealLoc', loc: l.id, inv }))
	}
	const six = [WEAPON, SKILL_W, RELIC, SKILL_W, SKILL_W, TOME, TOME]
	const g = enter(put(lib('01501', [], six), WHITTON))
	assert.deepEqual(opts(g).map((o) => o.code), [WHITTON])
	const seen = pickOf(g, 'yes')
	assert.equal(opts(seen).length, 6)
	assert.deepEqual(canTake(seen), [RELIC, TOME])
	const got = pickCode(seen, TOME)
	quiet(got)
	assert.deepEqual([handOf(got), got.invs[0].play[0].exhausted], [[TOME], true])
	// exhausted, or somebody else reveals it, or the scenario does: nothing. Skip: she stays ready
	quiet(settle(enter(got)))
	quiet(settle(enter(put(lib('01501', [], six, ['01502']), WHITTON), 1)))
	const l = g.locs.find((x) => !x.revealed)!
	quiet(settle(step(put(lib('01501', [], six), WHITTON), { k: 'revealLoc', loc: l.id })))
	assert.equal(settle(pickOf(g, 'skip')).invs[0].play[0].exhausted, false)
	// level 2 searches 9; Mandy counts
	assert.equal(opts(pickOf(enter(put(lib('01501', [], six), WHITTON2)), 'yes')).length, 9)
	assert.deepEqual(opts(pickOf(enter(put(lib('06002', [], six), WHITTON)), 'yes')).map((o) => o.id), ['more', 'take'])
	// by moving there
	const from = lib('01501', [], six)
	const at = from.locs.find((x) => !x.revealed)!
	const moved = step(put(from, WHITTON), { k: 'moveTo', inv: 0, loc: at.id } as never)
	assert.ok(moved.locs.find((x) => x.id === at.id)!.revealed)
	assert.deepEqual(opts(settle(moved)).map((o) => o.code), [WHITTON])
	// her button still works for a location the scenario puts into play
	const own = put(lib('01501', [], six), WHITTON)
	const ab = abilityOptions(own, own.invs[0], 'turn').find((a) => a.code === WHITTON)!
	const by = apply(own, { t: 'ability', uid: ab.uid, ab: ab.ab })
	assert.deepEqual([canTake(by), by.invs[0].play[0].exhausted], [[RELIC, TOME], true])
	// the skills
	const v = (x: Game) => (['w', 'i', 'c'] as const).map((s) => skillValue(x, x.invs[0], s))
	const base = v(lib('01501', [], []))
	const plus = (...n: number[]) => base.map((x, k) => x + n[k])
	assert.deepEqual(v(put(lib('01501', [], []), WHITTON2)), base)
	assert.deepEqual(v(put(put(lib('01501', [], []), WHITTON), TOME)), plus(0, 1, 0))
	assert.deepEqual(v(put(put(lib('01501', [], []), WHITTON2), TOME)), plus(1, 1, 0))
})

test('Backpack: up to 3 Items or Supplies go into it, to be played as if in hand; empty, it is discarded', () => {
	const [PACK, PACK2] = ['04037', '53011']
	const BODY = cardOf((c) => c.type === 'asset' && c.slot === 'Body' && (c.cost ?? 9) <= 3 && !c.unique && !c.permanent && !c.subtype && c.name !== 'Backpack' && !/enters play|Limit|only/.test(c.text ?? ''))
	const BADITEM = cardOf((c) => !!c.subtype && /Item/.test(c.traits ?? ''))
	const inside = (g: Game) => packed(g.invs[0]).map((c) => c.code)
	const inPlayOf = (g: Game) => g.invs[0].play.map((c) => c.code)
	const g = playIt(lib('01501', [PACK], [WEAPON, SKILL_W, BADITEM, TOME, WEAPON, SKILL_W, TOME]), PACK)
	assert.deepEqual(opts(g).map((o) => o.code), [PACK])
	const seen = pickOf(g, 'yes')
	assert.equal(opts(seen).length, 6)
	assert.deepEqual(canTake(seen), [WEAPON, TOME, WEAPON])
	let full = pickCode(pickCode(pickCode(seen, WEAPON), TOME), WEAPON)
	quiet(full)
	assert.deepEqual([inside(full), handOf(full), inPlayOf(full), full.invs[0].play[0].exhausted], [[WEAPON, TOME, WEAPON], [], [PACK], false])
	// a saved game keeps them
	full = JSON.parse(JSON.stringify(full))
	// played from it, with its cost and its action
	const play = (x: Game, code: string) => settle(apply(x, { t: 'play', uid: packed(x.invs[0]).find((c) => c.code === code)!.uid }))
	const one = play(full, WEAPON)
	assert.deepEqual([inside(one), handOf(one), inPlayOf(one)], [[TOME, WEAPON], [], [PACK, WEAPON]])
	assert.deepEqual([full.invs[0].resources - one.invs[0].resources, full.invs[0].actions - one.invs[0].actions], [PCARDS[WEAPON].cost, 1])
	const poor = structuredClone(full)
	poor.invs[0].resources = 0
	assert.throws(() => assert.equal(inside(play(poor, WEAPON)).length, 2))
	// the last one out: the Backpack is discarded
	const two = pickOf(pickCode(seen, WEAPON), 'skip')
	assert.deepEqual(inside(two), [WEAPON])
	const out = play(two, WEAPON)
	assert.deepEqual([inPlayOf(out), out.invs[0].discard.map((c) => c.code)], [[WEAPON], [PACK]])
	// nothing put into it, or no search at all: discarded too
	for (const x of [pickOf(seen, 'skip'), pickOf(g, 'skip')]) assert.deepEqual([settle(x).invs[0].play.length, settle(x).invs[0].discard.map((c) => c.code)], [0, [PACK]])
	// it leaves play (another Body asset): what is in it is discarded with it
	const change = structuredClone(full)
	change.invs[0].hand = [{ uid: change.uid++, code: BODY }]
	change.invs[0].resources = 9
	const changed = pickCode(playIt(change, BODY), PACK)
	assert.deepEqual([inPlayOf(changed), inside(changed), changed.invs[0].discard.map((c) => c.code).sort()], [[BODY], [], [PACK, WEAPON, TOME, WEAPON].sort()])
	// a Backpack from an older saved game, searched by hand, stays
	const old = put(lib('01501', [], []), PACK)
	assert.deepEqual(inPlayOf(settle(step(old, { k: 'heroGain', inv: 0, n: 1 }))), [PACK])
	// level 2 searches 12; Mandy: 3 more cards or a fourth card
	assert.equal(opts(pickOf(playIt(lib('01501', [PACK2], [WEAPON]), PACK2), 'yes')).length, 12)
	const mandy = pickOf(playIt(lib('06002', [PACK], [WEAPON, TOME, WEAPON, TOME, WEAPON]), PACK), 'yes')
	assert.deepEqual(opts(mandy).map((o) => o.id), ['more', 'take'])
	let four = pickOf(mandy, 'take')
	for (const c of [WEAPON, TOME, WEAPON, TOME]) four = pickCode(four, c)
	quiet(four)
	assert.equal(inside(four).length, 4)
})

test('a bot plays Mandy with searches to the end, alone and with others', () => {
	const deck = (c: string) => starterDeck(INVESTIGATORS.find((x) => x.code === c)!, weaknessPool()[0], 1)
	const extra = ['04037', '04037', '53011', '60213', '60223', TOOLS, TOOLS, LIBRARIAN, LIBRARIAN, INITIATE, INITIATE, REVEAL, REVEAL, REVEAL, FINDER, '12006', '60159', '60181', '02184', '50010', '60326', '60105', '12090', '60424', '10032', '01531', '01686', '03026', '03307', '05153', '12040', '03231', '03231', '03158', '03158', '01533', '01521', '09047', '09047', '12011', '06202', '06205', '06205']
	for (const scenario of ['the_pit_of_despair', 'hemlock_house', 'river_of_blood'] as const)
		for (const team of [['06002'], ['01501', '06002']]) {
			const r = rand(11)
			let g = newGame({ investigators: team.map((code) => ({ code, deck: [...deck(code), ...extra] })), difficulty: 'standard', seed: 11, scenario })
			let n = 0
			while (!g.over && n++ < 6000) g = apply(g, botMove(g, r))
			assert.ok(g.over, `${scenario} ${team.length}: ${JSON.stringify(g.prompt)?.slice(0, 200)}`)
		}
})

test('Flare: a fight at +3 and +2 damage without provoking, or an Ally from any deck put into play; then it is exiled', () => {
	const [FLARE, MILAN, LEO, CAT] = ['02115', '01533', '01548', '01555']
	const ids = (g: Game) => opts(g).map((o) => o.id)
	const mine = (g: Game) => edit(g, (x) => {
		x.invs[0].start = [FLARE, FLARE, SKILL]
		x.invs[0].resources = 2
		for (const i of x.invs.slice(1)) i.deck = [LEO, CAT, ...Array(20).fill(SKILL)].map((code) => ({ uid: x.uid++, code }))
	})
	const gone = (g: Game) => {
		assert.deepEqual(deckCodes(g.invs[0]), [FLARE, SKILL])
		assert.ok(![...g.invs[0].discard, ...g.invs[0].hand].some((c) => c.code === FLARE))
	}
	// the fight: the ready enemy does not attack, and the choice is the cards themselves
	const ready = foe(mine(lib('01502', [FLARE], [MILAN], ['01501'])))
	const uid = last(ready).uid
	const g = playIt(ready, FLARE)
	assert.deepEqual(ids(g), [`foe${uid}`, 'deck0', 'deck1'])
	assert.deepEqual(opts(g).map((o) => o.code), ['01170', '01502', '01501'])
	// nothing has been seen yet: the card can still be taken back
	assert.equal(canCancel(g), true)
	const test = apply(g, { t: 'choose', id: `foe${uid}` })
	assert.deepEqual([test.test!.bonus, test.test!.extraDamage, test.invs[0].actions, test.invs[0].resources], [3, 2, 2, 0])
	const hit = settle(test)
	assert.deepEqual([hit.invs[0].damage + hit.invs[0].horror, hit.enemies.some((e) => e.uid === uid)], [0, false])
	quiet(hit)
	gone(hit)
	// it is exiled when the fight fails too
	gone(settle(test, false))
	// your own deck: the enemy attacks first, the Ally costs nothing and does not come to the hand
	const own = settle(pickOf(g, 'deck0'))
	assert.ok(own.invs[0].damage + own.invs[0].horror > 0)
	assert.deepEqual([opts(own).length, canTake(own)], [9, [MILAN]])
	const milan = pickCode(own, MILAN)
	quiet(milan)
	assert.deepEqual([milan.invs[0].play.map((c) => c.code), handOf(milan), milan.invs[0].resources, milan.invs[0].actions], [[MILAN], [], 0, 2])
	gone(milan)
	// somebody else's deck, wherever they are: the player of Flare chooses and controls, the Ally stays its owner's
	const far = settle(pickOf(g, 'deck1'))
	assert.equal(far.prompt?.kind === 'choose' && far.prompt.inv, 0)
	assert.deepEqual(canTake(far), [LEO, CAT])
	const leo = pickCode(far, LEO)
	quiet(leo)
	assert.deepEqual([inPlayOf(leo, LEO).owner, leo.invs[0].deck.length, leo.invs[1].deck.length, leo.invs[1].play.length], [1, 21, 21, ready.invs[1].play.length])
	gone(leo)
	// defeated by the attack: no search, but the card is exiled
	const dead = settle(pickOf(edit(g, (x) => void (x.invs[0].damage = x.invs[0].hp - 1)), 'deck1'))
	assert.ok(dead.invs[0].defeated)
	gone(dead)
	// nothing taken: exiled all the same
	gone(settle(pickOf(far, 'skip')))
	// a unique Ally that is in play already cannot come
	const twice = settle(pickOf(playIt(put(mine(lib('01502', [FLARE], [], ['01501'])), LEO, 1), FLARE), 'deck1'))
	assert.deepEqual(canTake(twice), [CAT])
	// your own Research cards do not count in another deck; an Ally that searches when it enters play does so
	const lad = settle(pickOf(playIt(mine(lib('01502', [FLARE], [LIBRARIAN, TOME])), FLARE), 'deck0'))
	assert.deepEqual(canTake(settle(pickOf(pickCode(lad, LIBRARIAN), 'yes'))), [TOME])
	// Mandy: a second Ally; one slot, so one of them has to go
	const two = settle(pickOf(settle(pickOf(playIt(mine(lib('01502', [FLARE], [MILAN, CAT], ['06002'])), FLARE), 'deck0')), 'take'))
	const full = pickCode(pickCode(two, MILAN), CAT)
	assert.deepEqual(opts(full).map((o) => o.code), [MILAN])
	const end = settle(pickOf(full, opts(full)[0].id))
	quiet(end)
	assert.deepEqual(end.invs[0].play.map((c) => c.code), [CAT])
	// a game saved before the deck was kept: the card is simply no longer there
	const old = settle(pickOf(far, 'skip'))
	delete old.invs[0].start
	assert.ok(!deckCodes(old.invs[0]).includes(FLARE))
})

const STALK = '60567'
const PAINT = '12051'
const HORNET = '09068'
const PARTY = '11053'
const YOUNG = '01181'
const BULL = '07088'
const ACOLYTE = '01169'
const CLEANER = '73040'
const FEAR = Object.values(ENC).find((c) => c.type === 'treachery')!.code
/** The hand is one card; the encounter deck and its discard pile are these. */
const hunt = (own: string, enc: string[], pile: string[] = [], others: string[] = []) => edit(clues(lib('01501', [own], [], others), 3), (x) => {
	x.encDeck = [...enc]
	x.encDiscard = [...pile]
	x.invs[0].clues = 0
	x.invs[0].resources = 5
	x.enemies = []
})
const nine = [RATS, ...Array(8).fill(FEAR), YOUNG]

test('Stalk Prey and Paint the Town Red: an enemy among the top 9 of the encounter deck is drawn', () => {
	const g = playIt(hunt(STALK, nine), STALK)
	// the 9 cards are shown, the tenth is not; only the enemy can be taken, and nothing can be taken back
	assert.deepEqual([opts(g).length, canTake(g), canCancel(g)], [9, [RATS], false])
	const got = pickCode(g, RATS)
	quiet(got)
	assert.deepEqual([last(got).code, last(got).engaged, got.encDeck.length, got.invs[0].clues, got.invs[0].hand.length, got.invs[0].resources], [RATS, 0, 9, 1, 1, 4])
	// no enemy taken: nothing after "Then" happens
	const none = settle(pickOf(g, 'skip'))
	quiet(none)
	assert.deepEqual([none.enemies.length, none.invs[0].clues, none.invs[0].hand.length, none.encDeck.length], [0, 0, 0, 10])
	assert.deepEqual(canTake(playIt(hunt(STALK, Array(9).fill(FEAR)), STALK)), [])
	// resources for its printed health
	const paint = pickCode(playIt(hunt(PAINT, [YOUNG, FEAR]), PAINT), YOUNG)
	assert.deepEqual([last(paint).code, paint.invs[0].resources], [YOUNG, 8])
	// an empty deck: the discard pile is shuffled into it first; without either the card cannot be played
	assert.deepEqual(canTake(playIt(hunt(PAINT, [], [YOUNG]), PAINT)), [YOUNG])
	const bare = hunt(PAINT, [])
	assert.equal(playable(bare, bare.invs[0], bare.invs[0].hand[0]).ok, false)
})

test('Stalk Prey: an enemy that spawns somewhere else may be followed, once', () => {
	const g = hunt(STALK, [])
	const here = g.invs[0].loc!
	const next = connected(g, here)[0]
	const stalk = (x: Game) => settle(step(x, { k: 'heroStalk', inv: 0, data: { own: STALK, got: [RATS], from: g.uid } } as never))
	const away = stalk(bring(g, RATS, next))
	assert.deepEqual(ids(away), [next])
	const stay = settle(pickOf(away, 'skip'))
	quiet(stay)
	assert.equal(stay.invs[0].loc, here)
	assert.equal(settle(pickOf(away, next)).invs[0].loc, next)
	// it is here, or gone: nothing to follow
	quiet(stalk(bring(g, RATS, here)))
	quiet(stalk(g))
})

test("Kicking the Hornet's Nest and Where's the party?: the enemy comes engaged, not drawn", () => {
	const nest = pickCode(playIt(hunt(HORNET, nine), HORNET), RATS)
	quiet(nest)
	assert.deepEqual([last(nest).code, last(nest).engaged, last(nest).exhausted, nest.invs[0].clues, nest.invs[0].resources], [RATS, 0, false, 1, 6])
	// the whole deck and the discard pile, each enemy once; a parley does not provoke
	const g = playIt(foe(hunt(PARTY, [RATS, RATS, FEAR], [ACOLYTE])), PARTY)
	assert.deepEqual([canTake(g), g.invs[0].damage + g.invs[0].horror], [[RATS, ACOLYTE], 0])
	const party = pickCode(g, RATS)
	quiet(party)
	// Swarm of Rats: 1 damage, so 1 card
	assert.deepEqual([last(party).code, last(party).engaged, last(party).exhausted, party.encDeck.length, party.encDiscard, party.invs[0].hand.length], [RATS, 0, true, 2, [ACOLYTE], 1])
	// from the discard pile: it leaves it, and still places its doom
	const pile = pickCode(g, ACOLYTE)
	assert.deepEqual([last(pile).code, last(pile).doom, pile.encDeck.length, pile.encDiscard], [ACOLYTE, 1, 3, []])
	// Kicking the Hornet's Nest is no parley: the ready enemy attacks first
	const hurt = playIt(foe(hunt(HORNET, nine)), HORNET)
	assert.ok(hurt.invs[0].damage + hurt.invs[0].horror > 0)
	// Elite enemies: only Stalk Prey finds them
	assert.deepEqual(canTake(playIt(hunt(HORNET, [CLEANER, RATS]), HORNET)), [RATS])
	assert.deepEqual(canTake(playIt(hunt(STALK, [CLEANER, RATS]), STALK)), [CLEANER, RATS])
})

test('Mandy: 3 more cards of the encounter deck, or 1 more enemy', () => {
	const g = playIt(hunt(HORNET, nine, [], ['06002']), HORNET)
	assert.deepEqual([ids(g), canCancel(g)], [['more', 'take'], true])
	assert.deepEqual(canTake(settle(pickOf(g, 'more'))), [RATS, YOUNG])
	const two = settle(pickOf(playIt(hunt(HORNET, [RATS, YOUNG], [], ['06002']), HORNET), 'take'))
	const end = pickCode(pickCode(two, RATS), YOUNG)
	quiet(end)
	assert.deepEqual([end.enemies.map((e) => [e.code, e.engaged]).sort(), end.encDeck.length, end.invs[0].clues, end.invs[0].resources], [[[RATS, 0], [YOUNG, 0]], 0, 1, 9])
	// once a round
	assert.equal(settle(step(end, { k: 'heroHunt', inv: 0, data: { own: HORNET } } as never)).prompt?.kind, 'turn')
})

const HUNT0 = '03263'
const HUNT3 = '08028'
const maySkip = (g: Game) => g.prompt?.kind === 'choose' && !!g.prompt.optional
/** The first investigator is about to draw an encounter card in the mythos phase. */
const mythos = (cards: string[], enc: string[], others: string[] = []) => step(edit(hunt(cards[0], enc, [], others), (x) => {
	x.phase = 'mythos'
	x.steps = []
	x.invs[0].hand = cards.map((code) => ({ uid: x.uid++, code }))
}), { k: 'mythosDraw', inv: 0 })

test('On the Hunt: an enemy among the top 9 comes engaged, in place of the draw', () => {
	const g = mythos([HUNT0, HUNT0, HUNT3], [FEAR, CLEANER, ...Array(7).fill(FEAR), YOUNG])
	// one choice for each level, only at this moment and only in the mythos phase
	assert.deepEqual([opts(g).map((o) => o.code), maySkip(g)], [[HUNT0, HUNT3], true])
	assert.equal(playable(g, g.invs[0], g.invs[0].hand[0]).ok, false)
	assert.equal(step(edit(g, (x) => void ((x.prompt = null), (x.phase = 'investigation'))), { k: 'mythosDraw', inv: 0 }).prompt?.kind, 'notice')
	assert.equal(step(edit(g, (x) => void ((x.prompt = null), (x.invs[0].hand = x.invs[0].hand.slice(0, 1)), (x.invs[0].resources = 0))), { k: 'mythosDraw', inv: 0 }).prompt?.kind, 'notice')
	// not played: the card is drawn as always
	const no = pickOf(g, 'skip')
	assert.deepEqual([no.prompt?.kind, no.encDeck.length, no.invs[0].hand.length], ['notice', 9, 3])
	// played: 9 cards seen, an Elite enemy counts, and it has to be taken
	const seen = pickCode(g, HUNT0)
	assert.deepEqual([opts(seen).length, canTake(seen), maySkip(seen)], [9, [CLEANER], false])
	const got = pickCode(seen, CLEANER)
	assert.deepEqual([last(got).code, last(got).engaged, got.encDeck.length, got.invs[0].resources, got.invs[0].discard.at(-1)!.code, got.hunts], [CLEANER, 0, 9, 4, HUNT0, undefined])
	assert.ok(!drew(got, got.invs[0].name, CLEANER))
	// a card that surges is a draw too
	const surge = step(edit(g, (x) => void ((x.prompt = null), (x.steps = []))), { k: 'surge', inv: 0 })
	assert.deepEqual(opts(surge).map((o) => o.code), [HUNT0, HUNT3])
})

test('On the Hunt: no enemy found, so the top card is drawn', () => {
	const seen = pickCode(mythos([HUNT0], Array(9).fill(FEAR)), HUNT0)
	assert.deepEqual([canTake(seen), maySkip(seen)], [[], true])
	const x = pickOf(seen, 'skip')
	assert.deepEqual([x.prompt?.kind, x.encDeck.length], ['notice', 8])
	// level 3 has no such line
	const y = pickCode(mythos([HUNT3], Array(9).fill(FEAR)), HUNT3)
	assert.deepEqual([y.encDeck.length, y.enemies.length, y.invs[0].discard.at(-1)!.code], [9, 0, HUNT3])
})

test('On the Hunt (3): attached to the enemy, 3 resources for its owner who defeats it', () => {
	const seen = pickCode(mythos([HUNT3], [...Array(12).fill(FEAR), RATS], ['01503']), HUNT3)
	assert.deepEqual(canTake(seen), [RATS])
	const g = pickCode(seen, RATS)
	const held = (x: Game, n = 0) => x.invs[n].discard.filter((c) => c.code === HUNT3).length
	assert.deepEqual([last(g).code, last(g).engaged, g.hunts?.map((h) => [h.owner, h.enemy]), held(g)], [RATS, 0, [[0, last(g).uid]], 0])
	const mine = kill(g)
	assert.deepEqual([mine.enemies.length, mine.hunts, held(mine), mine.invs[0].resources - g.invs[0].resources], [0, [], 1, 3])
	// somebody else defeats it: the card is discarded, nothing gained
	const other = settle(step(g, { k: 'hitEnemy', inv: 1, enemy: last(g).uid, n: 20 }))
	assert.deepEqual([other.hunts, held(other), held(other, 1), other.invs[0].resources - g.invs[0].resources, other.invs[1].resources - g.invs[1].resources], [[], 1, 0, 0, 0])
})

test('On the Hunt: a card dealt by First Watch is not replaced; Mandy finds 1 more enemy', () => {
	const { asked } = drawing('01501', [], [RATS, RATS], [WATCH, HUNT0])
	const dealt = pickOf(pickOf(edit(asked, (x) => void (x.phase = 'mythos')), 'yes'), '0')
	assert.ok(!opts(dealt).some((o) => o.code === HUNT0))
	const two = pickOf(pickCode(mythos([HUNT3], [RATS, YOUNG, FEAR], ['06002']), HUNT3), 'take')
	const one = pickCode(two, RATS)
	assert.ok(maySkip(one))
	const end = pickCode(one, YOUNG)
	assert.deepEqual([end.enemies.map((e) => e.code).sort(), end.hunts?.map((h) => end.enemies.find((e) => e.uid === h.enemy)!.code)], [[RATS, YOUNG].sort(), [RATS]])
})
