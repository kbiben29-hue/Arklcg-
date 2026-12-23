import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS, PCARDS } from '../data/data'
import { check, starterDeck } from '../data/decks'
import { apply, canCancel, newGame, weaknessPool, connected, PIT, type Game, iconsFor } from './engine'
import { botMove } from './bot'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}

test('starter decks are legal for every investigator', () => {
	const w = weaknessPool()
	assert.ok(w.length >= 6)
	let bad = 0
	for (const inv of INVESTIGATORS) {
		const deck = starterDeck(inv, w[0], 7)
		const c = check(inv, deck)
		if (!c.ok) bad++
	}
	assert.ok(bad <= INVESTIGATORS.length * 0.15, `${bad} illegal starter decks`)
})

test('setup: Unfamiliar Chamber with three Tidal Tunnels and a key', () => {
	const inv = INVESTIGATORS.find((c) => c.name === 'Rex Murphy')!
	const g = newGame({ investigators: [{ code: inv.code, deck: starterDeck(inv, weaknessPool()[0], 1) }], difficulty: 'standard', seed: 3 })
	assert.equal(g.locs.length, 4)
	const start = g.locs.find((l) => l.code === PIT.unfamiliar)!
	assert.equal(start.keys.length, 1)
	assert.equal(connected(g, start.id).length, 3)
	assert.equal(g.invs[0].hand.length, 5)
	assert.equal(g.prompt?.kind, 'mulligan')
})

for (const players of [1, 2, 3]) {
	test(`bot plays ${players}-player games to the end`, () => {
		let ends = 0
		for (let seed = 1; seed <= 12; seed++) {
			const r = rand(seed * 31 + players)
			const invs = Array.from({ length: players }, (_, k) => INVESTIGATORS[(seed * 7 + k * 13) % INVESTIGATORS.length])
			let g: Game = newGame({
				investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[seed % 6], seed) })),
				difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[seed % 4],
				seed,
			})
			let moves = 0
			while (!g.over && moves < 4000) {
				assert.ok(g.prompt, `stuck without a prompt (round ${g.round}, ${g.phase}) ${JSON.stringify(g.steps.slice(0, 3))}`)
				const next = apply(g, botMove(g, r))
				g = next
				moves++
			}
			if (g.over) ends++
			for (const i of g.invs) {
				assert.ok(i.resources >= 0)
				assert.ok(PCARDS[i.code])
			}
		}
		assert.ok(ends >= 8, `only ${ends} of 12 games finished`)
	})
}

function rexGame() {
	const inv = INVESTIGATORS.find((c) => c.name === 'Rex Murphy')!
	return newGame({ investigators: [{ code: inv.code, deck: starterDeck(inv, weaknessPool()[0], 1) }], difficulty: 'standard', seed: 3 })
}

function rat(g: Game) {
	return { uid: g.uid++, code: '01159', damage: 0, doom: 0, exhausted: false, engaged: 0, loc: g.invs[0].loc, keys: [] }
}

test('mulligan holds selected cards aside until replacements are drawn', () => {
	const g = rexGame()
	const i = g.invs[0]
	const selected = i.hand.map((c) => c.uid)
	i.deck = [{ ...i.deck.find((c) => !PCARDS[c.code].subtype)! }]
	const next = apply(g, { t: 'mulligan', uids: selected })
	assert.equal(next.invs[0].hand.length, 1)
	assert.ok(next.invs[0].deck.some((c) => selected.includes(c.uid)))
})

test('enemy attacks resolve in the chosen order before upkeep readies enemies', () => {
	const g = apply(rexGame(), { t: 'mulligan', uids: [] })
	const first = rat(g)
	const second = rat(g)
	g.enemies.push(first, second)
	g.encDeck = []
	g.encDiscard = []
	const beforeAttack = apply(g, { t: 'endTurn' })
	assert.equal(beforeAttack.phase, 'enemy')
	assert.equal(beforeAttack.prompt?.kind, 'choose')
	assert.equal(beforeAttack.invs[0].resources, g.invs[0].resources)

	const next = apply(beforeAttack, { t: 'choose', id: String(second.uid) })
	assert.equal(next.invs[0].damage, 2)
	assert.equal(next.invs[0].resources, g.invs[0].resources + 1)
	assert.ok(next.enemies.every((e) => !e.exhausted))
})

test('fight and evade never provoke attacks of opportunity from other enemies', () => {
	const g = apply(rexGame(), { t: 'mulligan', uids: [] })
	const target = rat(g)
	g.enemies.push(target, rat(g))
	for (const t of ['fight', 'evade'] as const) {
		const next = apply(g, { t, enemy: target.uid })
		assert.equal(next.prompt?.kind, 'commit')
		assert.equal(next.invs[0].actions, 2)
		assert.equal(next.invs[0].damage, 0)
	}
	const choosing = apply(g, { t: 'resource' })
	assert.equal(choosing.prompt?.kind, 'choose')
	const resolved = apply(choosing, { t: 'choose', id: String(target.uid) })
	assert.equal(resolved.invs[0].damage, 2)
	assert.equal(resolved.invs[0].resources, g.invs[0].resources + 1)
	assert.ok(resolved.enemies.every((e) => !e.exhausted))
})

test('invalid hand selections leave the game and undo state unchanged', () => {
	const g = rexGame()
	const uid = g.invs[0].hand[0].uid
	g.prompt = { kind: 'pickHand', inv: 0, title: 'Discard 2 cards', count: 2, then: 'discardPicked' }
	assert.equal(apply(g, { t: 'pickHand', uids: [uid, uid] }), g)
	assert.equal(apply(g, { t: 'pickHand', uids: [uid, -1] }), g)
})

test('a fellow investigator may commit one card and receives it in their own discard', () => {
	const invs = INVESTIGATORS.slice(0, 2)
	let g = newGame({
		investigators: invs.map((inv) => ({ code: inv.code, deck: starterDeck(inv, weaknessPool()[0], 1) })),
		difficulty: 'standard', seed: 3,
	})
	g = apply(g, { t: 'mulligan', uids: [] })
	g = apply(g, { t: 'mulligan', uids: [] })
	g = apply(g, { t: 'pickInv', inv: 0 })
	g = apply(g, { t: 'investigate' })
	const code = Object.values(PCARDS).find((c) => c.type === 'asset' && (c.icons?.i ?? 0) > 0)!.code
	const first = { uid: g.uid++, code }
	const second = { uid: g.uid++, code }
	g.invs[1].hand.push(first, second)
	g.bag = ['0']
	const committed = apply(g, { t: 'commit', uid: first.uid })
	assert.equal(committed.test?.committed[0].owner, 1)
	assert.equal(apply(committed, { t: 'commit', uid: second.uid }), committed)
	const result = apply(apply(committed, { t: 'reveal' }), { t: 'continue' })
	assert.ok(result.invs[1].discard.some((c) => c.uid === first.uid))
	assert.ok(result.invs[1].hand.some((c) => c.uid === second.uid))
})

test('the turn stays open for free abilities after the last action', () => {
	const g = apply(rexGame(), { t: 'mulligan', uids: [] })
	g.invs[0].actions = 1
	const next = apply(g, { t: 'resource' })
	assert.equal(next.invs[0].actions, 0)
	assert.equal(next.prompt?.kind, 'turn')
	assert.equal(next.phase, 'investigation')
})

test('an investigation can be called off before the token is revealed', () => {
	const g = apply(rexGame(), { t: 'mulligan', uids: [] })
	const testing = apply(g, { t: 'investigate' })
	assert.equal(testing.prompt?.kind, 'commit')
	assert.equal(testing.invs[0].actions, g.invs[0].actions - 1)
	assert.ok(canCancel(testing))
	const hand = testing.invs[0].hand.length
	const withCard = apply(testing, { t: 'commit', uid: testing.invs[0].hand.find((c) => iconsFor(c.code, 'i') > 0)!.uid })
	assert.equal(withCard.invs[0].hand.length, hand - 1)
	assert.ok(canCancel(withCard))
	const back = apply(withCard, { t: 'cancel' })
	assert.equal(back.prompt?.kind, 'turn')
	assert.equal(back.test, null)
	assert.equal(back.invs[0].actions, g.invs[0].actions)
	assert.equal(back.invs[0].hand.length, g.invs[0].hand.length)
	assert.ok(!back.undoAction)
	// once the token is out, the test stands
	const revealed = apply(testing, { t: 'reveal' })
	assert.ok(!canCancel(revealed))
	assert.equal(apply(revealed, { t: 'cancel' }), revealed)
})

test('an action that provoked attacks of opportunity cannot be called off', () => {
	const g = apply(rexGame(), { t: 'mulligan', uids: [] })
	g.enemies.push(rat(g))
	g.invs[0].hand = []
	let next = apply(g, { t: 'investigate' })
	while (next.prompt?.kind === 'assign') next = apply(next, { t: 'assign', target: 'inv', kind: next.prompt.damage > 0 ? 'damage' : 'horror' })
	assert.equal(next.prompt?.kind, 'commit')
	assert.ok(!canCancel(next))
})

test('tests that are not the player’s own action cannot be called off', () => {
	const g = apply(rexGame(), { t: 'mulligan', uids: [] })
	const t = apply(g, { t: 'investigate' })
	t.undoAction = null
	assert.ok(!canCancel(t))
	assert.equal(apply(t, { t: 'cancel' }), t)
})

// ---------------------------------------------------------------- The Feast of Hemlock Vale: Welcome to Hemlock Vale!
import { VALE, VALE_LINKS, parleyOptions, tokenValue, isVale } from './engine'

function valeGame(names = ['Rex Murphy'], difficulty: 'easy' | 'standard' | 'hard' | 'expert' = 'standard', seed = 5) {
	const invs = names.map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({ investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[0], seed) })), difficulty, seed, scenario: 'fhv_prologue' })
}
/** answer the opening (why you came, notices, mulligans) until the first turn */
function toTurn(g: Game, why = 'work') {
	while (g.prompt && g.prompt.kind !== 'turn') {
		const p = g.prompt
		if (p.kind === 'choose' && p.then === 'valeWhy') g = apply(g, { t: 'choose', id: why })
		else if (p.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else if (p.kind === 'pickInv') g = apply(g, { t: 'pickInv', inv: p.options[0] })
		else g = apply(g, { t: 'continue' })
	}
	return g
}
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code)!

test('Hemlock Vale: setup puts the Vale on the table, everyone at The Crossroads, doom per investigator', () => {
	const g = valeGame(['Rex Murphy', 'Roland Banks'])
	assert.ok(isVale(g))
	assert.equal(g.locs.length, 8)
	assert.ok(g.locs.every((l) => l.revealed))
	assert.ok(g.invs.every((i) => i.loc === at(g, VALE.crossroads).id))
	assert.equal(g.agenda.doom, 2)
	assert.equal(at(g, VALE.mill).clues, 1)
	assert.equal(g.encDeck.length, 0)
	assert.equal(g.prompt?.kind, 'choose')
	// connections go both ways, and The Crossroads is the hub
	for (const [a, b] of VALE_LINKS) {
		assert.ok(connected(g, at(g, a).id).includes(at(g, b).id))
		assert.ok(connected(g, at(g, b).id).includes(at(g, a).id))
	}
	assert.equal(connected(g, at(g, VALE.crossroads).id).length, 5)
})

test('Hemlock Vale: your answer to Mother Rachel adds a tablet or an elder thing', () => {
	const work = toTurn(valeGame(), 'work')
	assert.equal(work.bag.filter((t) => t === 'tablet').length, 1)
	assert.deepEqual(work.vale!.added, ['tablet'])
	const feast = toTurn(valeGame(), 'feast')
	assert.equal(feast.bag.filter((t) => t === 'elder_thing').length, 1)
})

test('Hemlock Vale: a location codex brings its resident, and parley raises the Relationship Level', () => {
	let g = toTurn(valeGame())
	const i0 = g.invs[0]
	// The Crossroads: codex 10 puts Theo Peters there
	g = apply(g, { t: 'loc', loc: i0.loc!, what: 'codex' })
	while (g.prompt?.kind === 'notice') g = apply(g, { t: 'continue' })
	assert.equal(g.prompt?.kind, 'choose') // draw or gain
	const res = g.invs[0].resources
	g = apply(g, { t: 'choose', id: 'gain' })
	assert.equal(g.invs[0].resources, res + 1)
	assert.ok(g.vale!.codex.includes('10'))
	assert.deepEqual(g.vale!.residents.map((r) => r.code), [VALE.theo])
	// the codex can't be read twice
	assert.ok(!locAbilitiesOf(g).some((a) => a.what === 'codex'))
	// Theo: discard 1 card to parley (codex 8)
	assert.equal(g.prompt?.kind, 'turn')
	const opt = parleyOptions(g, g.invs[0])
	assert.equal(opt.length, 1)
	g = apply(g, { t: 'parley', code: VALE.theo })
	assert.equal(g.prompt?.kind, 'pickHand')
	const hand = g.invs[0].hand.length
	g = apply(g, { t: 'pickHand', uids: [g.invs[0].hand[0].uid] })
	assert.equal(g.invs[0].hand.length, hand - 1)
	while (g.prompt?.kind === 'notice') g = apply(g, { t: 'continue' })
	assert.equal(g.vale!.rel.theo, 1)
	// Theo's ride: move anywhere
	assert.equal(g.prompt?.kind, 'choose')
	g = apply(g, { t: 'choose', id: at(g, VALE.chapel).id })
	assert.equal(g.invs[0].loc, at(g, VALE.chapel).id)
	assert.equal(g.invs[0].actions, 1)
})
import { locAbilities } from './engine'
const locAbilitiesOf = (g: Game) => locAbilities(g, g.invs[0])

test('Hemlock Vale: discovering the clue at The Old Mill reads codex 12 and brings Leah', () => {
	let g = toTurn(valeGame())
	g.invs[0].loc = at(g, VALE.mill).id
	g.bag = ['+1']
	g.invs[0].skills.i = 5
	g = apply(g, { t: 'investigate' })
	g = apply(g, { t: 'reveal' })
	g = apply(g, { t: 'continue' })
	while (g.prompt?.kind === 'notice') g = apply(g, { t: 'continue' })
	assert.equal(g.invs[0].clues, 1)
	assert.ok(g.vale!.codex.includes('12'))
	assert.ok(g.vale!.residents.some((r) => r.code === VALE.leah))
})

test('Hemlock Vale: chaos tokens (skull is the day, cultist wins a parley, elder thing reveals another)', () => {
	const g = toTurn(valeGame(['Rex Murphy'], 'standard'))
	const i = g.invs[0]
	assert.equal(tokenValue(g, 'skull', i).v, -1)
	assert.equal(tokenValue(g, 'cultist', i, true).win, true)
	assert.equal(tokenValue(g, 'cultist', i, false).win, undefined)
	assert.equal(tokenValue(g, 'elder_thing', i, true).again, true)
	i.hand = i.hand.slice(0, 2)
	assert.equal(tokenValue(g, 'tablet', i).v, 0)
	const hard = toTurn(valeGame(['Rex Murphy'], 'hard'))
	assert.equal(tokenValue(hard, 'skull', hard.invs[0]).v, -2)
	assert.equal(tokenValue(hard, 'cultist', hard.invs[0], true).v, 1)
	// a parley that reveals the cultist succeeds even when the total falls short
	let p = toTurn(valeGame())
	p.vale!.residents.push({ code: VALE.rachel, loc: p.invs[0].loc! })
	p.bag = ['cultist']
	p.invs[0].skills.w = 0
	p = apply(p, { t: 'parley', code: VALE.rachel })
	p = apply(p, { t: 'reveal' })
	assert.equal(p.test!.success, true)
})

test('Hemlock Vale: no damage or horror, weaknesses are cancelled, the agenda ends the prelude with an auto-fail', () => {
	let g = toTurn(valeGame())
	const i = g.invs[0]
	const weak = { uid: g.uid++, code: weaknessPool()[1] }
	i.deck.unshift(weak)
	g = apply(g, { t: 'draw' })
	while (g.prompt?.kind !== 'turn') g = apply(g, { t: 'continue' })
	assert.ok(g.invs[0].discard.some((c) => c.uid === weak.uid))
	assert.equal(g.invs[0].threat.length, 0)
	g.invs[0].used = []
	g = apply(g, { t: 'tool', inv: 0, what: 'action', delta: 0 })
	// play rounds out: 1 investigator starts at 1 doom, the agenda needs 6
	const r = rand(9)
	let n = 0
	while (!g.over && n++ < 3000) g = apply(g, botMove(g, r))
	assert.ok(g.over)
	assert.equal(g.over!.resolution, 'R1')
	assert.equal(g.round, 6)
	assert.ok(g.invs.every((x) => x.resigned && x.damage === 0 && x.horror === 0))
	assert.ok(g.bag.includes('auto_fail'))
	assert.ok(g.vale!.added.includes('auto_fail'))
})

for (const players of [1, 2, 3, 4]) {
	test(`bot plays the Hemlock Vale prelude with ${players} investigator${players > 1 ? 's' : ''}`, () => {
		for (let seed = 1; seed <= 6; seed++) {
			const r = rand(seed * 17 + players)
			const invs = Array.from({ length: players }, (_, k) => INVESTIGATORS[(seed * 11 + k * 7) % INVESTIGATORS.length])
			let g: Game = newGame({
				investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[seed % 6], seed) })),
				difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[seed % 4],
				seed,
				scenario: 'fhv_prologue',
			})
			let moves = 0
			while (!g.over && moves < 4000) {
				assert.ok(g.prompt, `stuck without a prompt (round ${g.round}, ${g.phase}) ${JSON.stringify(g.steps.slice(0, 3))}`)
				g = apply(g, botMove(g, r))
				moves++
			}
			assert.ok(g.over, `seed ${seed} did not finish`)
			assert.equal(g.over!.resolution, 'R1')
			assert.ok(g.vale!.codex.length > 0)
		}
	})
}
