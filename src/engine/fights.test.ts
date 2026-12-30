// Fight, investigate and evade abilities of player cards that run whole (`TestMods` in cards.ts, `cardTest` in engine.ts).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { abilities } from './cards'
import { bring, fresh, last, pickOf, put, reveal, settle, titleOf, toTurn } from './cobtest'
import { apply, type Game } from './engine'

const FOE = '01170'
/** Roland on his turn with the card in play, and `foes` enemies with plenty of health engaged with him. */
function ready(code: string, foes = 1, uses = 4): Game {
	let g = structuredClone(toTurn(fresh({}, 'the_pit_of_despair')))
	assert.equal(g.prompt?.kind, 'turn')
	g.enemies = []
	g.invs[0].hand = []
	g.invs[0].play = []
	for (let n = 0; n < foes; n++) g = bring(g, FOE, g.invs[0].loc!, { engaged: 0, damage: -20 })
	return put(g, code, 0, uses)
}
const card = (g: Game, code: string) => g.invs[0].play.find((c) => c.code === code)
/** Use the card, against the last enemy when there is a choice. */
function use(g: Game, code: string, ab = 0): Game {
	g = apply(g, { t: 'ability', uid: card(g, code)!.uid, ab })
	if (g.prompt?.kind === 'choose') g = pickOf(g, String(last(g).uid))
	assert.equal(g.prompt?.kind, 'commit', titleOf(g))
	return g
}
const hurt = (g: Game) => last(g).damage + 20
const quiet = (g: Game) => assert.equal(g.prompt?.kind, 'turn', titleOf(g))

test('Shrivelling: willpower, +1 damage, and horror for a symbol, hit or miss', () => {
	let g = use(ready('01560'), '01560')
	assert.equal(g.test!.skill, 'w')
	assert.equal(card(g, '01560')!.uses, 3)
	const hit = settle(reveal(g, ['0'], 20))
	quiet(hit)
	assert.equal(hurt(hit), 2)
	assert.equal(hit.invs[0].horror, 0)
	const skull = settle(reveal(g, ['skull'], 20))
	quiet(skull)
	assert.deepEqual([hurt(skull), skull.invs[0].horror], [2, 1])
	const miss = settle(reveal(g, ['auto_fail'], 20))
	quiet(miss)
	assert.deepEqual([hurt(miss), miss.invs[0].horror], [0, 1])
	// level 5: +3 willpower, +2 damage, 2 horror
	g = use(ready('02306'), '02306')
	assert.equal(g.test!.bonus, 3)
	const five = settle(reveal(g, ['skull'], 20))
	assert.deepEqual([hurt(five), five.invs[0].horror], [3, 2])
	// the horror drives Roland insane before the attack lands
	const last5 = structuredClone(g)
	last5.invs[0].horror = 4
	assert.equal(hurt(settle(reveal(last5, ['skull'], 20))), 0)
})

test('Flashlight: 2 less shroud, never under 0', () => {
	const g = ready('01587', 0)
	const plain = apply(g, { t: 'investigate' }).test!.diff
	const t = use(g, '01587').test!
	assert.equal(t.diff, Math.max(0, plain - 2))
	assert.equal(t.kind, 'investigate')
	// Cryptographic Cipher: ⚡ with 1 more shroud, ➤ with 2 less
	const c = ready('07021', 0)
	assert.equal(use(c, '07021', 0).test!.diff, plain + 1)
	assert.equal(use(c, '07021', 1).test!.diff, Math.max(0, plain - 2))
})

test("Roland's .38 Special: +3 with a clue on the location, +1 without", () => {
	for (const [code, none, some] of [['01506', 1, 3], ['90030', 2, 4]] as const) {
		const g = ready(code)
		const here = (n: number) => { const x = structuredClone(g); x.locs.find((l) => l.id === x.invs[0].loc)!.clues = n; return use(x, code) }
		assert.equal(here(0).test!.bonus, none)
		assert.equal(here(1).test!.bonus, some)
		assert.equal(here(1).test!.extraDamage, 1)
	}
})

test('Machete: exhaust it for +1 damage, only against the one enemy engaged with you', () => {
	const g = settle(reveal(use(ready('12020'), '12020'), ['0'], 20))
	assert.equal(g.prompt?.kind, 'choose')
	assert.deepEqual(g.prompt?.kind === 'choose' && g.prompt.options.map((o) => o.code), ['12020'])
	const yes = settle(pickOf(g, 'yes'))
	assert.deepEqual([hurt(yes), card(yes, '12020')!.exhausted], [2, true])
	const no = settle(pickOf(g, 'skip'))
	assert.deepEqual([hurt(no), card(no, '12020')!.exhausted], [1, false])
	// exhausted already: it still fights, without the question
	const again = settle(reveal(use(yes, '12020'), ['0'], 20))
	quiet(again)
	assert.equal(hurt(again), 3)
	const two = settle(reveal(use(ready('12020', 2), '12020'), ['0'], 20))
	quiet(two)
	assert.equal(hurt(two), 1)
	quiet(settle(reveal(use(ready('12020'), '12020'), ['auto_fail'], 20)))
})

test('Broken Bottle: discard it for +1 damage', () => {
	const g = settle(pickOf(settle(reveal(use(ready('12086', 2), '12086'), ['0'], 20)), 'yes'))
	quiet(g)
	assert.equal(hurt(g), 2)
	assert.ok(!card(g, '12086'))
	assert.ok(g.invs[0].discard.some((c) => c.code === '12086'))
})

test('+1 damage when you succeed by 2 or more (Switchblade)', () => {
	const g = use(ready('01544'), '01544')
	assert.equal(hurt(settle(reveal(g, ['0'], g.test!.diff + 1 - g.test!.bonus))), 1)
	assert.equal(hurt(settle(reveal(g, ['0'], g.test!.diff + 2 - g.test!.bonus))), 2)
})

test('Blinding Light: willpower to evade, and 1 damage to the enemy evaded', () => {
	let g = ready('01560')
	g = structuredClone(g)
	g.invs[0].resources = 9
	g.invs[0].hand = [{ uid: g.uid++, code: '01566' }]
	g = apply(g, { t: 'play', uid: g.invs[0].hand[0].uid })
	assert.equal(g.prompt?.kind, 'commit', titleOf(g))
	assert.equal(g.test!.skill, 'w')
	const e = last(settle(reveal(g, ['0'], 20)))
	assert.deepEqual([e.damage, e.exhausted, e.engaged], [-19, true, null])
})

test('the wordings are read whole; a choice of skills is still by hand', () => {
	for (const code of ['01560', '02154', '02306', '01587', '01506', '12020', '12086', '01544', '02028', '12031', '60407', '60408']) {
		const ab = abilities(code).find((a) => a.timing === 'action')!
		if (code !== '02028') assert.ok(ab.auto, `${code}: ${JSON.stringify(ab.effects)}`)
	}
	assert.deepEqual(abilities('60407').find((a) => a.effects[0]?.k === 'fight')!.effects[0].k === 'fight' && (abilities('60407').find((a) => a.effects[0]?.k === 'fight')!.effects[0] as { mods?: { sym?: { toks: string[] } } }).mods?.sym?.toks, ['elder_sign', '+1', '0'])
	assert.ok(!abilities('60559').some((a) => a.auto && a.effects.some((e) => e.k === 'fight')))
})
