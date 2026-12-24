// Children of Blood, Scenario II: New Horizons. By day and after dark: the plant, the caves, the bosses, every way out.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BLOOD_BLIGHT, ENC } from '../data/data'
import { cobApply, newCobLog } from '../store'
import { actCard, agendaCard, apply, bloodOn, bloodTotal, CHAMBER_AT, COBC, cobMoveCost, connected, enemyHp, inBag, isBeast, locAbilities, parleyOptions, PLANT, PLANT_AT, PLANT_LINKS, plantKey, shroud, newGame, type Difficulty, type Game, type Step } from './engine'
import { bring, fresh, last, pickOf, playOut, reveal, settle, step, titleOf } from './cobtest'

type O = { players?: number; seed?: number; difficulty?: Difficulty; blood?: number; time?: 'day' | 'night'; extra?: string[] }
function start(o: O = {}): Game {
	const r = fresh(o)
	return newGame({ investigators: r.invs.map((i) => ({ code: i.code, deck: i.start! })), difficulty: o.difficulty ?? 'standard', seed: o.seed ?? 5, scenario: 'new_horizons', cob: { flags: [], blood: o.blood, time: o.time ?? 'day' } })
}
/** Everyone begins at the West floor; up to the first turn. */
function mk(o: O = {}): Game {
	let g = start(o)
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && n++ < 60) {
		const p = g.prompt
		if (p.kind === 'choose') g = apply(g, { t: 'choose', id: p.options[0].id })
		else if (p.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else if (p.kind === 'pickInv') g = apply(g, { t: 'pickInv', inv: p.options[0] })
		else g = apply(g, { t: 'continue' })
	}
	return g
}
const at = (g: Game, k: string) => g.locs.find((l) => plantKey(l.code) === k)!
const go = (g: Game, k: string, clues = 0) => {
	g = structuredClone(g)
	for (const i of g.invs) (i.loc = at(g, k).id), (i.clues = clues)
	at(g, k).revealed = true
	g.enemies = g.enemies.filter((e) => e.engaged == null)
	return g
}
const use = (g: Game, what: string) => apply(g, { t: 'loc', loc: g.invs[0].loc!, what })
const can = (g: Game, what: string) => locAbilities(g, g.invs[0]).some((a) => a.what === what)
const steps = (g: Game, ...s: Step[]) => settle(step(g, ...s))
/** Act 2: the hatch is open. */
function below(o: O = {}): Game {
	let g = go(mk(o), 'storage', 3)
	g = steps(g, { k: 'horizonRoundEnds' })
	g = settle(pickOf(g, 'yes'))
	assert.equal(g.act.stage, 2)
	return g
}
test('setup: day and night each have their own rooms, sets, agendas and set-aside boss; a cultist joins the bag', () => {
	for (const time of ['day', 'night'] as const)
		for (const difficulty of ['easy', 'standard', 'hard'] as const) {
			const g = mk({ time, difficulty, players: 2 })
			const night = time === 'night'
			assert.equal(g.locs.length, 5)
			assert.ok(g.locs.every((l) => ENC[l.code].traits!.includes(night ? 'Night' : 'Day')))
			assert.equal(agendaCard(g).code, night ? '13033' : '13032')
			assert.equal(inBag(g, 'cultist'), 1)
			assert.equal(g.enemies.filter((e) => e.code === PLANT.worker).length, night ? 0 : 2)
			const deck = [...g.encDeck, ...g.encDiscard]
			assert.equal(deck.filter((c) => c === PLANT.worker).length, night ? 0 : 2)
			assert.equal(g.setAside.includes(PLANT.javier), !night)
			assert.equal(g.setAside.includes(PLANT.watchman), night)
			assert.equal(g.setAside.filter((c) => c === PLANT.blighted).length, 4)
			assert.equal(g.setAside.filter((c) => c === PLANT.echoing).length, 4)
			assert.equal(g.setAside.filter((c) => ENC[c].set === 'flying_terrors').length, 4)
			assert.equal(deck.includes(COBC.decay), night)
			assert.equal(deck.includes(COBC.bloodthirst), !night)
			assert.ok(!deck.some((c) => ENC[c].set === 'flying_terrors' || isBeast({ code: c })))
			assert.equal(g.horizon!.beast, { easy: '13058', standard: '13059', hard: '13060' }[difficulty])
		}
})
test('the map: the printed connections, the one-way hatch and way out; no line crosses another', () => {
	let g = mk()
	const names = (x: Game, k: string) => connected(x, at(x, k).id).map((id) => plantKey(x.locs.find((l) => l.id === id)!.code)).sort()
	assert.deepEqual(names(g, 'west'), ['dock', 'east', 'office'])
	assert.deepEqual(names(g, 'east'), ['dock', 'storage', 'west'])
	assert.deepEqual(names(g, 'office'), ['dock', 'west'])
	assert.deepEqual(names(g, 'dock'), ['east', 'office', 'storage', 'west'])
	assert.deepEqual(names(g, 'storage'), ['dock', 'east'])
	g = below()
	assert.deepEqual(names(g, 'storage'), ['dock', 'east', 'entrance'])
	assert.deepEqual(names(g, 'entrance'), ['dock'])
	assert.ok(!names(g, 'dock').includes('entrance'))
	const side = (p: number[], q: number[], r: number[]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))
	for (const order of [['lab', 'locked', 'secret'], ['secret', 'lab', 'locked'], ['lab', 'secret', 'locked']]) {
		const pos: Record<string, [number, number]> = { ...PLANT_AT } as never
		order.forEach((k, n) => (pos[k] = CHAMBER_AT[n]))
		pos.lair = [pos.secret[0] === CHAMBER_AT[0][0] ? CHAMBER_AT[0][0] : CHAMBER_AT[2][0], 3]
		assert.equal(new Set(Object.values(pos).map(String)).size, 10)
		const seg = PLANT_LINKS.map(([a, b]) => [pos[a], pos[b]])
		for (let a = 0; a < seg.length; a++)
			for (let b = a + 1; b < seg.length; b++) {
				const [[p, q], [r, s]] = [seg[a], seg[b]]
				if ([p, q].some((x) => x === r || x === s)) continue
				assert.ok(!(side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0), `${order} ${PLANT_LINKS[a]} × ${PLANT_LINKS[b]}`)
			}
	}
})
test('by day: workers (+1 shroud, parley, they keep away from Elites); the floors take a resource, a card', () => {
	let g = mk({ players: 2 })
	const w = at(g, 'west')
	assert.equal(shroud(g, w), 3)
	const o = parleyOptions(g, g.invs[0])[0]
	assert.match(o.label, /Intellect \(2\)/)
	g = settle(apply(g, { t: 'parley', code: o.code }))
	assert.equal(shroud(g, at(g, 'west')), 2)
	assert.ok(g.encDiscard.includes(PLANT.worker))
	const res = g.invs.map((i) => i.resources)
	g = steps(g, { k: 'discover', inv: 0, n: 1 })
	assert.deepEqual(g.invs.map((i) => i.resources), res.map((x) => x - 1))
	let h = go(g, 'east')
	at(h, 'east').clues = 2
	h = steps(h, { k: 'discover', inv: 0, n: 1 })
	assert.equal(h.prompt?.kind, 'pickHand')
	// patrol
	let p = bring(go(mk(), 'office'), PLANT.worker, at(mk(), 'storage').id)
	p.enemies = p.enemies.slice(-1)
	p = bring(p, PLANT.javier, last(p).loc!, { exhausted: true })
	p = steps(p, { k: 'enemyMoves' })
	assert.notEqual(p.enemies[0].loc, at(p, 'storage').id)
})
test('Javier Rivera: +2 to investigations and parleys where he is; his keys open the Manager’s Office', () => {
	let g = mk()
	g.enemies = []
	g = steps(g, { k: 'advanceAgenda' })
	assert.equal(g.agenda.stage, 2)
	assert.equal(agendaCard(g).code, '13034')
	const j = g.enemies.find((e) => e.code === PLANT.javier)!
	assert.equal(j.engaged, 0)
	assert.equal(shroud(g, at(g, 'west')), 4)
	const office = at(g, 'office').id
	assert.equal(cobMoveCost(g, g.invs[0], office) >= 9, true)
	assert.equal(apply(g, { t: 'move', loc: office }), g)
	const o = parleyOptions(g, g.invs[0]).find((x) => x.code === `e${j.uid}`)!
	assert.match(o.label, /Agility \(6\)/)
	let h = structuredClone(g)
	h.enemies.find((e) => e.code === PLANT.javier)!.exhausted = true
	h = apply(h, { t: 'parley', code: o.code })
	assert.ok(h.cob!.used.includes('keys'), 'exhausted: it succeeds by itself')
	h = settle(h)
	assert.equal(parleyOptions(h, h.invs[0]).length, 0)
	h = settle(apply(h, { t: 'move', loc: office }))
	assert.equal(h.invs[0].loc, office)
	// lock him in
	h.enemies.forEach((e) => (e.exhausted = true))
	at(h, 'office').clues = 0
	assert.ok(can(h, 'lockup'))
	h = settle(use(h, 'lockup'))
	assert.equal(at(h, 'office'), undefined)
	assert.ok(h.victory.includes(PLANT.javier) && h.victory.includes('13041'))
	assert.equal(h.invs[0].loc, at(h, 'west').id)
})
test('the Loading Dock and Storage: permits, resigning (R1), two cards instead of a clue; by night the door and the keys', () => {
	let g = go(mk({ players: 2 }), 'dock')
	at(g, 'dock').clues = 0
	assert.ok(can(g, 'learn:permits'))
	g = settle(use(g, 'learn:permits'))
	assert.equal(inBag(g, 'blood'), 1)
	assert.ok(!can(g, 'learn:permits'))
	g = settle(use(g, 'resign'))
	assert.ok(g.invs[0].resigned)
	assert.ok(!g.over)
	while (g.prompt && g.prompt.kind !== 'turn') g = apply(g, { t: 'continue' })
	g = apply(g, { t: 'loc', loc: g.invs[1].loc!, what: 'resign' })
	assert.equal(g.over!.resolution, 'R1')
	assert.ok(g.over!.log!.includes('#found_forged_permits') && g.over!.log!.includes('#left_zburamoarte_alive'))
	let s = go(mk(), 'storage')
	at(s, 'storage').clues = 2
	const n = s.invs[0].hand.length
	s = settle(apply(s, { t: 'investigate' }))
	assert.match(String(titleOf(s)), /draw 2 cards instead/)
	s = settle(pickOf(s, 'draw'))
	assert.equal(at(s, 'storage').clues, 2)
	assert.equal(s.invs[0].hand.length + s.invs[0].threat.length + s.enemies.filter((e) => e.owner === 0).length + s.invs[0].discard.length >= n + 2, true)
	s = settle(apply(s, { t: 'investigate' }))
	assert.equal(at(s, 'storage').clues, 1, 'once per phase')
	let d = go(mk({ time: 'night' }), 'dock')
	assert.ok(!can(d, 'resign'))
	const doom = d.agenda.doom
	d = settle(pickOf(use(d, 'door'), '1'))
	assert.equal(d.agenda.doom, doom + 1)
	assert.ok(can(d, 'resign'))
	d = go(d, 'storage')
	at(d, 'storage').clues = 0
	d = settle(use(d, 'learn:keys'))
	assert.ok(cobMoveCost(d, { ...d.invs[0], loc: at(d, 'west').id }, at(d, 'office').id) < 9)
	d = go(d, 'office')
	at(d, 'office').clues = 0
	assert.ok(can(d, 'learn:symbols'))
})
test('after dark: the floors make noise, and the Night Watchman follows it', () => {
	let g = mk({ time: 'night', players: 1 })
	g = steps(g, { k: 'discover', inv: 0, n: 1 })
	assert.match(String(titleOf(g)), /Factory Floor/)
	const doom = g.agenda.doom
	g = settle(pickOf(g, 'doom'))
	assert.equal(g.agenda.doom, doom + 1)
	g = steps(g, { k: 'advanceAgenda' })
	const w = () => g.enemies.find((e) => e.code === PLANT.watchman)!
	assert.equal(w().loc, at(g, 'west').id)
	assert.equal(w().engaged, 0)
	g = structuredClone(g)
	g.invs[0].loc = at(g, 'storage').id
	Object.assign(w(), { engaged: null, exhausted: true })
	at(g, 'storage').clues = 2
	g = steps(g, { k: 'discover', inv: 0, n: 1 })
	assert.equal(w().exhausted, false)
	g = steps(g, { k: 'discover', inv: 0, n: 1 })
	assert.notEqual(w().loc, at(g, 'west').id, 'he moves toward the noise')
})
test('act 1: 3 clues each at Storage, at the end of the round; the workers leave, the dark comes in', () => {
	let g = go(mk(), 'storage', 2)
	g = steps(g, { k: 'horizonRoundEnds' })
	assert.equal(g.act.stage, 1)
	g = below()
	assert.equal(actCard(g).code, '13037')
	assert.ok(![...g.encDeck, ...g.encDiscard, ...g.enemies.map((e) => e.code), ...g.victory].includes(PLANT.worker))
	assert.equal(g.encDeck.filter((c) => c === PLANT.echoing).length, 4)
	assert.equal(g.encDeck.filter((c) => c === COBC.bat).length, 2)
	assert.equal(g.invs[0].clues, 0)
})
test('the caves (Easy, Standard): three Side Chambers at once, 1 clue each to enter; evidence, then the tunnel', () => {
	let g = below()
	g = settle(apply(g, { t: 'move', loc: at(g, 'entrance').id }))
	assert.equal(g.locs.length, 9)
	const lab = at(g, 'lab')
	assert.ok(!lab.revealed)
	assert.equal(apply(g, { t: 'move', loc: lab.id }), g, 'no clues, no way in')
	g.invs[0].clues = 1
	g.invs[0].actions = 3
	g = settle(apply(g, { t: 'move', loc: lab.id }))
	assert.equal(g.invs[0].clues, 0)
	assert.equal(g.invs[0].loc, lab.id)
	g = settle(use(g, 'lab'), false)
	assert.equal(g.act.clues, 1)
	assert.equal(inBag(g, 'blood'), 1)
	g = go(g, 'locked', 1)
	g.invs[0].actions = 3
	g = settle(use(g, 'locked'))
	assert.equal(g.act.clues, 2)
	g = steps(g, { k: 'horizonRoundEnds' })
	assert.equal(g.act.stage, 3)
	const secret = at(g, 'secret')
	assert.ok(at(g, 'lair'))
	assert.ok(connected(g, at(g, 'lair').id).includes(secret.id))
	assert.ok(!connected(g, secret.id).includes(at(g, 'lair').id), 'an unseen chamber gives nothing away')
	g = steps(g, { k: 'revealLoc', loc: secret.id })
	assert.ok(connected(g, secret.id).includes(at(g, 'lair').id))
	assert.equal(g.enemies.filter((e) => e.code === PLANT.blighted && e.exhausted && e.loc === secret.id).length, 1)
	assert.equal(g.encDeck.filter((c) => c === PLANT.blighted).length, 3)
})
test('the caves (Hard, Expert): find each chamber for clues; four workers wait in the Secret one; dash out', () => {
	let g = below({ difficulty: 'hard', players: 2 })
	g = settle(apply(g, { t: 'move', loc: at(g, 'entrance').id }))
	assert.equal(g.locs.length, 6)
	g = go(g, 'entrance', 3)
	for (let k = 0; k < 3; k++) {
		g.invs[0].actions = 3
		assert.ok(can(g, 'tunnel'))
		g = settle(use(g, 'tunnel'))
	}
	assert.equal(g.locs.length, 9)
	assert.ok(!can(g, 'tunnel'))
	g.invs[0].actions = 3
	g = settle(apply(g, { t: 'move', loc: at(g, 'secret').id }))
	assert.equal(g.enemies.filter((e) => e.code === PLANT.blighted && e.engaged === 0).length, 4)
	g.invs[0].actions = 2
	g = use(g, 'dash')
	assert.equal(g.test!.diff, 4)
	g = settle(g)
	assert.equal(g.invs[0].loc, at(g, 'entrance').id)
	assert.ok(!g.enemies.some((e) => e.engaged === 0))
	assert.equal(g.invs[0].damage, 0)
})
test('Blighted Worker seals a blood token on whoever has none, or takes a card', () => {
	let g = bring(go(mk({ blood: 1 }), 'dock'), PLANT.blighted, at(mk(), 'dock').id, { engaged: 0 })
	g = steps(g, { k: 'attack', enemy: last(g).uid, inv: 0, exhaust: false, force: true })
	assert.equal(bloodOn(g, g.invs[0]), 1)
	let h = bring(go(mk({ blood: 0 }), 'dock'), PLANT.blighted, at(mk(), 'dock').id, { engaged: 0 })
	h = steps(h, { k: 'attack', enemy: last(h).uid, inv: 0, exhaust: false, force: true })
	assert.equal(h.prompt?.kind, 'pickHand')
})
test('Echoing in Darkness: after another treachery (a second copy is one), it is discarded and one more card comes', () => {
	let g = mk()
	g.enemies = []
	g = steps(g, { k: 'revealEnc', inv: 0, code: PLANT.echoing })
	assert.equal(g.invs[0].threat.length, 1)
	g.encDeck.unshift(COBC.moon)
	const h = steps(g, { k: 'revealEnc', inv: 0, code: COBC.ofNight })
	assert.match(String(titleOf(h)), /Blood Moon/)
	assert.equal(h.invs[0].threat.length, 0)
	g = steps(g, { k: 'revealEnc', inv: 0, code: PLANT.echoing })
	assert.match(String(titleOf(g)), /Blood Moon/)
	assert.equal(g.encDiscard.filter((c) => c === PLANT.echoing).length, 2)
})
test('Zburamoarte: 2 blood tokens, massive, retaliates, heals; a sure strike for clues; slain → R3', () => {
	for (const [difficulty, heal] of [['easy', 1], ['standard', 2], ['hard', 4]] as const) {
		let g = below({ difficulty, players: 2 })
		g.act.stage = 2
		g.act.clues = 2
		g = steps(g, { k: 'horizonRoundEnds' })
		const lair = at(g, 'lair')
		for (const i of g.invs) (i.loc = lair.id), (i.clues = 2)
		const blood = bloodTotal(g)
		g = steps(g, { k: 'revealLoc', loc: lair.id })
		assert.equal(bloodTotal(g), blood + 2)
		const z = () => g.enemies.find(isBeast)!
		assert.equal(z().code, PLANT.beast[difficulty])
		assert.equal(enemyHp(g, z()), 14)
		assert.equal(z().engaged, null)
		g.invs[0].actions = 3
		g = settle(use(g, 'slay'))
		assert.equal(z().damage, 2)
		assert.equal(g.invs[0].clues + g.invs[1].clues, 2)
		z().damage = 6
		g = steps(g, { k: 'enemyAttacks' }, { k: 'cobEnemyEnds' })
		assert.equal(z().damage, 6 - 2 * heal > 0 ? 6 - 2 * heal : 0, 'it hits both, and heals twice')
		assert.equal(z().exhausted, true)
		z().exhausted = false
		const hurt = g.invs[0].damage
		g = settle(apply(g, { t: 'fight', enemy: z().uid }), false)
		assert.equal(g.invs[0].damage, hurt + 2, 'retaliate')
		g = steps(g, { k: 'hitEnemy', inv: 0, enemy: z().uid, n: 30 })
		assert.equal(g.over!.resolution, 'R3')
		assert.deepEqual(g.over!.chain, ['R3', 'R5'])
		assert.ok(g.over!.log!.includes('#defeated_zburamoarte'))
		assert.equal(g.over!.blood, bloodTotal(g) - 1)
	}
})
test('the other ends: resigning in act 3 (R2), the second agenda (R4: the Blight for everyone), nobody left', () => {
	let g = go(mk({ blood: 3 }), 'dock')
	g.act.stage = 3
	g = use(g, 'resign')
	assert.equal(g.over!.resolution, 'R2')
	let a = mk({ players: 2, blood: 3 })
	a.agenda.stage = 2
	a = steps(a, { k: 'advanceAgenda' })
	assert.equal(a.over!.resolution, 'R4')
	assert.equal(a.over!.adds!.length, 2)
	assert.equal(a.over!.blood, 5)
	let n = mk({ blood: 3 })
	n = step(n, { k: 'cobSeal', inv: 0, n: 2 })
	n = steps(n, { k: 'damage', inv: 0, dmg: 30, hor: 0, direct: true })
	assert.equal(n.over!.resolution, 'no_resolution')
	assert.equal(n.over!.blood, 4)
	assert.deepEqual(n.over!.adds!.map((x) => x.code), [BLOOD_BLIGHT], 'two sealed tokens are enough here')
})
test('the tokens: act number, and the cultist, tablet and elder thing are worse with blood on you', () => {
	const value = (difficulty: Difficulty, tok: string, sealed: number, bag = ['0']) => {
		let g = mk({ difficulty, blood: 4 })
		g.enemies = []
		g = step(g, { k: 'cobSeal', inv: 0, n: sealed })
		g = apply(g, { t: 'investigate' })
		g = reveal(g, [tok, ...(tok === 'cultist' && sealed ? [] : []), ...bag.slice(0, 0)], 20)
		return g
	}
	assert.equal(value('standard', 'skull', 0).test!.tokenValue, -1)
	assert.equal(value('hard', 'skull', 0).test!.tokenValue, -2)
	assert.equal(value('standard', 'tablet', 0).test!.tokenValue, -3)
	const t = value('standard', 'tablet', 1)
	assert.equal(t.test!.tokenValue, -5)
	assert.equal(bloodOn(settle(t), t.invs[0]), 0)
	assert.equal(value('hard', 'tablet', 1).test!.success, false)
	const e = settle(value('hard', 'elder_thing', 2))
	assert.deepEqual([e.invs[0].damage, bloodOn(e, e.invs[0])], [1, 1])
	assert.equal(settle(value('standard', 'elder_thing', 2)).invs[0].damage, 0)
})
test('the campaign log: rewards, the Blight, blood, experience that waits for the interlude; twice changes nothing', () => {
	let g = go(mk({ players: 2, blood: 3 }), 'dock')
	g.cob!.used.push('permits', 'symbols')
	g.victory.push('13043')
	for (let k = 0; k < 2; k++) g = steps(g, { k: 'locAbility', inv: k, what: 'resign' })
	assert.equal(g.over!.resolution, 'R1')
	const log = { ...newCobLog(g.invs.map((i) => i.code), g.invs.map((i) => i.start!), 'standard', 1), step: 'new_horizons', spendable: [3, 0], blood: 3 }
	const a = cobApply(log, g, log.decks, { bearers: { '13066': 0, '13067': 1 }, pay: null }, 2)
	assert.equal(a.step, 'friends_in_low_places')
	assert.deepEqual([a.spendable, a.xp], [[3, 0], [g.over!.xp, g.over!.xp]])
	assert.deepEqual(a.story, [['13066'], ['13067']])
	assert.deepEqual(a.added, ['cultist'])
	const b = cobApply(log, g, log.decks, { bearers: {}, pay: [3, 1] }, 2)
	assert.equal(b.blood, 2)
	assert.deepEqual([b.spendable[0] + b.xp[0], b.spendable[1] + b.xp[1]], [g.over!.xp, g.over!.xp - 1])
	assert.equal(cobApply(a, g, log.decks, { bearers: {}, pay: null }, 3), a)
})
test('the bot goes all the way down: sturdier investigators, from the open hatch on', () => {
	const ends: Record<string, number> = {}
	const acts: Record<string, number> = {}
	for (let seed = 1; seed <= 40; seed++) {
		let g = below({ seed, players: 1 + (seed % 4), time: seed % 2 ? 'day' : 'night', difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[(seed >> 2) % 4], blood: seed % 7 })
		g = structuredClone(g)
		// a longer night than the cards give, so that the caves are seen to the end
		g.agenda.doom = -20
		for (const i of g.invs) {
			i.hp = i.san = 120
			i.skills = { w: 7, i: 7, c: 7, a: 7 }
		}
		const over = playOut(g, seed)
		ends[over.over!.resolution] = (ends[over.over!.resolution] ?? 0) + 1
		acts[over.act.stage] = (acts[over.act.stage] ?? 0) + 1
	}
	console.log('New Horizons, from the hatch', ends, 'acts reached', acts)
	assert.ok(acts[3] >= 30 && ends.R3 > 0)
})
test('the bot plays New Horizons to the end, by day and after dark, 1–4 investigators', () => {
	const ends: Record<string, number> = {}
	const acts: Record<string, number> = {}
	for (let seed = 1; seed <= 60; seed++) {
		const g = playOut(start({ seed, players: 1 + (seed % 4), time: seed % 2 ? 'day' : 'night', difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[(seed >> 2) % 4], extra: seed % 3 ? [] : [BLOOD_BLIGHT, COBC.reynolds, COBC.fang] }), seed)
		assert.ok(!g.log.some((l) => /undefined|NaN/.test(l)))
		ends[g.over!.resolution] = (ends[g.over!.resolution] ?? 0) + 1
		acts[g.act.stage] = (acts[g.act.stage] ?? 0) + 1
	}
	console.log('New Horizons', ends, 'acts reached', acts)
})
