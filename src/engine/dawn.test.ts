// Dawn of the Second Day (The Feast of Hemlock Vale, Day 2 prelude): The Hemlock Curse / Gnawing Hunger, fatigue,
// residents crossed out, Judith at The Crossroads, the prelude's codex (1, 3–17), flipping the act, and the agenda.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HEMLOCK_CURSE, INVESTIGATORS, PCARDS } from '../data/data'
import { starterDeck } from '../data/decks'
import { apply, canFlipAct, DAWN, iconsFor, isVale, locAbilities, newGame, parleyOptions, tokenValue, VALE, weaknessPool, type Game, type Step } from './engine'
import { botMove } from './bot'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}
const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
interface Opts {
	players?: number
	flags?: string[]
	rel?: Record<string, number>
	seed?: number
	trauma?: { physical: number; mental: number }[]
	added?: string[]
}
function fresh(o: Opts = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[0], 1) })),
		difficulty: 'standard',
		seed: o.seed ?? 3,
		scenario: 'dawn_of_the_second_day',
		vale: { rel: o.rel ?? {}, added: o.added ?? ['tablet', 'auto_fail'], why: 'work', day: 2, flags: o.flags ?? [] },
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
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code)!
const owns = (g: Game, k: number, code: string) => [...g.invs[k].deck, ...g.invs[k].hand, ...g.invs[k].discard].filter((c) => c.code === code).length

test('Dawn: setup — Day 2 in the Vale, everyone at the Boarding House, doom per investigator, Dark Clouds and the Day Two marker', () => {
	const g = fresh({ players: 2 })
	assert.ok(isVale(g))
	assert.equal(g.vale!.day, 2)
	assert.equal(g.locs.length, 8)
	assert.ok(g.invs.every((i) => i.loc === at(g, VALE.boarding).id))
	assert.equal(g.agenda.doom, 2)
	assert.equal(g.encDeck.length, 0)
	const t = mk({ players: 2 })
	assert.equal(t.prompt?.kind, 'turn')
	// skull is -2 on Day 2
	assert.equal(tokenValue(t, 'skull', t.invs[0]).v, -2)
})

test('Dawn: who finished their meal gets The Hemlock Curse; the others suffer Gnawing Hunger (1 physical trauma)', () => {
	const roland = INVESTIGATORS.find((c) => c.name === 'Roland Banks')!
	let g = fresh({ players: 2, flags: [`ate:${roland.code}`], trauma: [{ physical: 0, mental: 1 }, { physical: 1, mental: 0 }] })
	assert.equal(owns(g, 0, HEMLOCK_CURSE), 1)
	assert.equal(owns(g, 1, HEMLOCK_CURSE), 0)
	assert.equal(g.invs[0].damage, 0)
	assert.equal(g.invs[0].horror, 1)
	assert.equal(g.invs[1].damage, 2, 'old trauma + Gnawing Hunger')
	assert.deepEqual(g.dawn!.ate, [0])
	assert.deepEqual(g.dawn!.hungry, [1])
	// it never sits in an opening hand
	assert.ok(!g.invs[0].hand.some((c) => c.code === HEMLOCK_CURSE))
	// the trauma lands in the campaign log at the end
	g = mk({ players: 2, flags: [`ate:${roland.code}`] })
	g = read(runSteps(g, { k: 'end', res: 'R2' }))
	assert.equal(g.over!.trauma[1].physical, 1)
	assert.equal(g.over!.trauma[0].physical, 0)
})

test('Dawn: fatigue swaps 2 number tokens for ones a value lower, for the rest of the campaign', () => {
	const g = fresh({ seed: 9 })
	const d = g.dawn!
	assert.equal(d.fatigue.length, 2)
	for (const [a, b] of d.fatigue) assert.equal(Number(b), Number(a) - 1)
	assert.ok(d.fatigue.every(([, b]) => g.vale!.added.includes(b)))
	// the bag keeps its size
	const base = newGame({ investigators: g.invs.map((i) => ({ code: i.code, deck: [] })), difficulty: 'standard', seed: 1, scenario: 'fhv_prologue' }).bag.length
	assert.equal(g.bag.length, base + 2)
	// a swapped token that was itself added comes out of "added" rather than going to "removed"
	const h = fresh({ seed: 9, added: ['-5', '-5', '-5', '-5', '-5', '-5', '-5', '-5', '-5', '-5', '-5', '-5', '-5', '-5', '-5', '-5', '-5', '-5', '-5', '-5'] })
	assert.equal(h.vale!.added.filter((t) => t === '-5').length + h.removedTokens.length, 20)
})

test('Dawn: residents crossed out are removed; Judith starts at The Crossroads only if her log section exists', () => {
	let g = mk({ flags: ['simeon_disappeared'] })
	assert.deepEqual(g.dawn!.gone, ['simeon'])
	assert.ok(!g.vale!.residents.some((r) => r.code === VALE.judith))
	// Ms. Olmstead can't bring Simeon out
	g = codex(g, 9)
	assert.equal(g.prompt?.kind, 'choose')
	const p = g.prompt as Extract<Game['prompt'], { kind: 'choose' }>
	assert.ok(p.options.find((o) => o.id === 'simeon')!.disabled)
	const j = mk({ rel: { judith: 1 } })
	assert.ok(j.vale!.residents.some((r) => r.code === VALE.judith && r.loc === at(j, VALE.crossroads).id))
	const j2 = mk({ flags: ['judith_saved_your_ass'] })
	assert.ok(j2.vale!.residents.some((r) => r.code === VALE.judith))
	const j3 = mk({ rel: { judith: 2 }, flags: ['judith_crossed_out'] })
	assert.ok(!j3.vale!.residents.some((r) => r.code === VALE.judith))
})

test('Dawn: codex 9 (Boarding House) can be read again; extra options cost actions at the Boarding House', () => {
	let g = mk({ players: 2 })
	const loc9 = locAbilities(g, g.invs[0]).find((x) => x.what === 'codex')
	assert.ok(loc9 && /codex 9/.test(loc9.label))
	g = codex(g, 9)
	g = apply(g, { t: 'choose', id: 'simeon' })
	g = read(g)
	assert.ok(g.vale!.residents.some((r) => r.code === VALE.simeon && r.loc === at(g, VALE.mill).id))
	// spend an action for another option
	assert.equal(g.prompt?.kind, 'choose')
	const before = g.invs[1].actions
	g = apply(g, { t: 'choose', id: '1' })
	g = apply(g, { t: 'choose', id: 'gideon' })
	g = read(g)
	assert.equal(g.invs[1].actions, before - 1)
	assert.ok(g.vale!.residents.some((r) => r.code === VALE.gideon && r.loc === at(g, VALE.commons).id))
	// and once more: someone hurries to The Crossroads
	g = apply(g, { t: 'choose', id: '0' })
	g = apply(g, { t: 'choose', id: 'move:1' })
	g = read(g)
	assert.equal(g.invs[1].loc, at(g, VALE.crossroads).id)
	// still open
	assert.ok(locAbilities(g, g.invs[0]).some((x) => x.what === 'codex'))
})

test('Dawn: codex 1 (Mother Rachel) — Corn Husk Doll if she intervened, otherwise draw and a free Charm or Spell', () => {
	let g = mk({ flags: ['mother_rachel_intervened'], rel: { rachel: 1 } })
	g = codex(g, 11)
	assert.ok(g.vale!.residents.some((r) => r.code === VALE.rachel && r.loc === at(g, VALE.chapel).id))
	g = codex(g, 1)
	assert.equal(g.vale!.rel.rachel, 2)
	assert.deepEqual(g.dawn!.xp, [1])
	assert.equal(owns(g, 0, DAWN.doll), 1)
	assert.ok(PCARDS[DAWN.doll])
	let h = mk()
	const hand = h.invs[0].hand.length
	h = codex(h, 1)
	assert.equal(h.vale!.rel.rachel, 1)
	assert.equal(owns(h, 0, DAWN.doll), 0)
	while (h.prompt?.kind === 'choose') h = apply(h, { t: 'choose', id: 'skip' })
	assert.equal(h.invs[0].hand.length, hand + 1)
	// read once
	assert.ok(h.vale!.codex.includes('1'))
})

test('Dawn: codex 4 and 5 move William and River in opposite directions (never below 0)', () => {
	let g = mk({ rel: { william: 1 } })
	g = codex(g, 5)
	assert.equal(g.vale!.rel.river, 2)
	assert.equal(g.vale!.rel.william, 0)
	assert.deepEqual(g.dawn!.xp, [2])
	assert.ok(g.dawn!.flags.includes('scheme_is_in_motion'))
	g = codex(g, 4)
	while (g.prompt?.kind === 'choose') g = apply(g, { t: 'choose', id: 'skip' })
	assert.equal(g.vale!.rel.william, 1)
	assert.equal(g.vale!.rel.river, 1)
	assert.deepEqual(g.dawn!.xp, [3])
	assert.ok(g.dawn!.flags.includes('william_took_heart'))
})

test('Dawn: codex 13 — side with William or River only at Relationship Level 2+, or let them fight', () => {
	let g = codex(mk({ rel: { william: 2, river: 1 } }), 13)
	const p = g.prompt as Extract<Game['prompt'], { kind: 'choose' }>
	assert.ok(!p.options.find((o) => o.id === 'william')!.disabled)
	assert.ok(p.options.find((o) => o.id === 'river')!.disabled)
	g = read(apply(g, { t: 'choose', id: 'william' }))
	assert.ok(g.vale!.residents.some((r) => r.code === VALE.william && r.loc === at(g, VALE.atwood).id))
	// William's parley (codex 4) is now open there
	g.invs[0].loc = at(g, VALE.atwood).id
	assert.ok(parleyOptions(g, g.invs[0]).some((o) => o.code === VALE.william))
	let f = codex(mk({ rel: { william: 2, river: 1 } }), 13)
	f = read(apply(f, { t: 'choose', id: 'fight' }))
	assert.equal(f.vale!.rel.william, 1)
	assert.equal(f.vale!.rel.river, 0)
})

test('Dawn: codex 14 — no errand: spend 3 resources for an Item; after Leah’s errand (codex 10), Leah +1', () => {
	let g = mk()
	g.invs[0].resources = 5
	g = codex(g, 14)
	assert.equal(g.dawn!.store, 'errand')
	assert.equal(g.prompt?.kind, 'choose')
	g = apply(g, { t: 'choose', id: 'yes' })
	assert.equal(g.invs[0].resources, 2)
	while (g.prompt?.kind === 'choose') g = apply(g, { t: 'choose', id: 'skip' })
	// closed until running an errand
	g.invs[0].loc = at(g, VALE.store).id
	assert.ok(!locAbilities(g, g.invs[0]).some((x) => x.what === 'codex'))
	g = codex(g, 10)
	assert.ok(g.dawn!.errand)
	assert.ok(locAbilities(g, g.invs[0]).some((x) => x.what === 'codex'))
	g = codex(g, 14)
	assert.equal(g.vale!.rel.leah, 1)
	assert.deepEqual(g.dawn!.xp, [1])
	assert.equal(g.dawn!.store, 'done')
	assert.ok(!locAbilities(g, g.invs[0]).some((x) => x.what === 'codex'))
})

test('Dawn: codex 6, 7, 8 read the Notes saved by earlier scenarios', () => {
	let g = codex(mk({ flags: ['gideon_told_the_story_of_captain_hemlock'] }), 6)
	assert.ok(g.dawn!.flags.includes('gideon_told_the_tale_of_the_annabelle_lee'))
	assert.equal(g.vale!.rel.gideon, 1)
	let j = codex(mk({ flags: ['judith_saved_your_ass'], rel: { judith: 2 } }), 7)
	assert.equal(j.prompt?.kind === 'choose' && j.prompt.then, 'dawnJudith')
	j = read(apply(j, { t: 'choose', id: 'thanks' }))
	assert.equal(j.vale!.rel.judith, 1)
	assert.deepEqual(j.dawn!.xp, [1])
	let t = codex(mk({ flags: ['theo_distracted_the_bear'] }), 8)
	assert.equal(t.vale!.rel.theo, 1)
	assert.equal(t.prompt?.kind === 'choose' && t.prompt.title.includes('any location'), true)
	t = apply(t, { t: 'choose', id: at(t, VALE.school).id })
	assert.equal(t.invs[0].loc, at(t, VALE.school).id)
	const n = codex(mk(), 8)
	assert.equal(n.vale!.rel.theo ?? 0, 0)
	// Simeon's plan
	const s = codex(mk({ flags: ['simeon_hatched_a_plan'] }), 3)
	assert.ok(s.dawn!.flags.includes('plan_is_underway'))
})

test('Dawn: codex 16 — give an Item story asset as a gift to a resident at level 2 or lower', () => {
	let g = mk()
	g.invs[0].deck.push({ uid: 9999, code: '10713' })
	g = codex(g, 16)
	g = apply(g, { t: 'choose', id: '0:9999' })
	assert.equal(owns(g, 0, '10713'), 0)
	const p = g.prompt as Extract<Game['prompt'], { kind: 'choose' }>
	assert.ok(p.options.some((o) => o.id === 'leah'))
	g = apply(g, { t: 'choose', id: 'leah' })
	assert.equal(g.vale!.rel.leah, 1)
	assert.deepEqual(g.dawn!.xp, [1])
})

test('Dawn: flipping the act reads codex 17 — 2 bonus XP for the reader and The Hemlock Curse', () => {
	let g = mk({ players: 2 })
	assert.ok(canFlipAct(g))
	g = apply(g, { t: 'advanceAct' })
	g = read(apply(g, { t: 'choose', id: 'yes' }))
	assert.ok(g.dawn!.flipped)
	assert.deepEqual(g.dawn!.xp, [2, 0])
	assert.equal(owns(g, 0, HEMLOCK_CURSE), 1)
	assert.ok(!canFlipAct(g))
	// one who already has it starts the next scenario with it in hand instead
	const roland = INVESTIGATORS.find((c) => c.name === 'Roland Banks')!
	let h = mk({ flags: [`ate:${roland.code}`] })
	h = apply(h, { t: 'advanceAct' })
	h = read(apply(h, { t: 'choose', id: 'yes' }))
	assert.equal(owns(h, 0, HEMLOCK_CURSE), 1)
	assert.ok(h.dawn!.flags.includes(`curse_opening:${roland.code}`))
})

test('The Hemlock Curse: its icons subtract, a failed test discards your hand, and it eats a card at the end of your turn', () => {
	assert.equal(iconsFor(HEMLOCK_CURSE, 'i'), -1)
	assert.equal(PCARDS[HEMLOCK_CURSE].subtype, 'weakness')
	// in a scenario (The Pit of Despair)
	const roland = INVESTIGATORS.find((c) => c.name === 'Roland Banks')!
	let g = newGame({ investigators: [{ code: roland.code, deck: starterDeck(roland, weaknessPool()[0], 1) }], difficulty: 'standard', seed: 2 })
	while (g.prompt?.kind !== 'turn') g = g.prompt?.kind === 'mulligan' ? apply(g, { t: 'mulligan', uids: [] }) : apply(g, { t: 'continue' })
	g.invs[0].hand.push({ uid: 7777, code: HEMLOCK_CURSE })
	const n = g.invs[0].hand.length
	g = apply(g, { t: 'endTurn' })
	let k = 0
	while (g.prompt?.kind !== 'turn' && k++ < 50 && !g.over) g = apply(g, botMove(g, rand(1)))
	assert.ok(g.log.some((l) => l.startsWith('The Hemlock Curse:')))
	assert.ok(g.invs[0].discard.length >= 1)
	assert.ok(g.invs[0].hand.length <= n + 1)
	// committed to a test that fails: the hand goes
	let t = structuredClone(g)
	t.invs[0].hand = [{ uid: 7777, code: HEMLOCK_CURSE }, { uid: 7778, code: t.invs[0].deck[0].code }]
	t = runSteps(t, { k: 'test', inv: 0, skill: 'w', diff: 99, kind: 'other', label: 'test' })
	assert.equal(t.prompt?.kind, 'commit')
	t = apply(t, { t: 'commit', uid: 7777 })
	t = apply(t, { t: 'reveal' })
	t = apply(t, { t: 'continue' })
	assert.equal(t.invs[0].hand.length, 0)
	assert.ok(t.invs[0].discard.some((c) => c.uid === 7778))
	// drawn during the prelude, Dark Clouds cancels it
	let d = mk()
	d.invs[0].deck.unshift({ uid: 8888, code: HEMLOCK_CURSE })
	d = read(runSteps(d, { k: 'draw', inv: 0, n: 1 }))
	assert.ok(d.invs[0].discard.some((c) => c.uid === 8888))
})

test('Dawn: the agenda ends the prelude — R1 if Bertie was rescued, R2 otherwise', () => {
	let g = mk({ flags: ['bertie_was_rescued'] })
	g = read(runSteps(g, { k: 'advanceAgenda' }))
	assert.equal(g.over?.resolution, 'R1')
	let h = mk()
	h = read(runSteps(h, { k: 'advanceAgenda' }))
	assert.equal(h.over?.resolution, 'R2')
	// no damage or horror during the prelude
	let x = mk()
	const dmg = x.invs[0].damage
	x = read(runSteps(x, { k: 'damage', inv: 0, dmg: 2, hor: 1 }))
	assert.equal(x.invs[0].damage, dmg)
})

for (const players of [1, 2, 3, 4]) {
	test(`Dawn: the bot plays the whole prelude with ${players} investigator${players > 1 ? 's' : ''}`, () => {
		for (const seed of [1, 2, 3]) {
			const r = rand(seed * 7 + players)
			let g = fresh({ players, seed, flags: seed === 2 ? ['mother_rachel_intervened', 'judith_saved_your_ass', 'bertie_was_rescued'] : [], rel: seed === 3 ? { william: 2, river: 2, judith: 1 } : {} })
			let moves = 0
			while (!g.over && moves < 5000) {
				assert.ok(g.prompt, `stuck without a prompt (round ${g.round}, ${g.phase}) ${JSON.stringify(g.steps.slice(0, 3))}`)
				g = apply(g, botMove(g, r))
				moves++
			}
			assert.ok(g.over, `seed ${seed} did not finish`)
			assert.ok(['R1', 'R2'].includes(g.over!.resolution))
			assert.equal(g.over!.resolution, seed === 2 ? 'R1' : 'R2')
		}
	})
}
