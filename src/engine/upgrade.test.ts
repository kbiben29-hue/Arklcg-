// Spending experience: what it costs, what is allowed, and what it does to the campaign log.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS, PCARDS, PLAYER, requirements } from '../data/data'
import { BURDEN, check, disciplineLimit, DISCIPLINES, starterDeck } from '../data/decks'
import { changes, offers, swap, upgradeCost, upgradeErrors, upgradeOffers } from '../data/upgrade'
import { mendDeck, ticCanUpgrade, ticDecks, ticEarned, ticFresh, ticHasUpgrades, ticOpts, ticReinforce, ticUpgrade, type TicLog } from '../store'
import { weaknessPool } from './engine'

const by = (n: string) => INVESTIGATORS.find((c) => c.name === n)!
const roland = by('Roland Banks')
const wendy = by('Wendy Adams')
const weak = weaknessPool()[0]
const deckOf = (inv = roland) => starterDeck(inv, weak, 7)
/** a level 0 card of Roland's pool that isn't in the deck, and one of his own that may leave */
const own = (d: string[]) => d.filter((c) => !PCARDS[c].subtype && !PCARDS[c].restrict && !requirements(roland).cards.flat().includes(c))
const find = (name: string, xp: number) => PLAYER.find((c) => c.name === name && (c.xp ?? 0) === xp && !c.hidden)!.code

const log = (over: Partial<TicLog> = {}): TicLog => ({
	updated: 0, investigators: [roland.code, wendy.code], decks: [deckOf(), deckOf(wendy)], xp: [0, 0], spendable: [5, 3], story: [[], ['07083']],
	memories: [], removed: [], trauma: [{ physical: 0, mental: 0 }, { physical: 0, mental: 0 }], notes: [], flags: [], step: 'in_too_deep', ...over,
})

test('a new card costs its level, at least 1; an upgrade the difference, at least 1; Exceptional double', () => {
	const d = own(deckOf())
	const base = deckOf()
	const out = d[0]
	const zero = offers(roland, base, base, out).find((o) => !PCARDS[o.code].xp)!
	assert.equal(zero.cost, 1, 'level 0')
	const three = offers(roland, base, base, out).find((o) => PCARDS[o.code].xp === 3 && !PCARDS[o.code].exceptional && PCARDS[o.code].name !== PCARDS[out].name)!
	assert.equal(three.cost, 3)
	const exc = PLAYER.find((c) => c.exceptional && (c.xp ?? 0) > 0)!
	assert.equal(upgradeCost(roland, base, swap(base, out, exc.code)), exc.xp! * 2)
	// Machete-like: Beat Cop 0 → 2, Vicious Blow 0 → 2
	const cop = find('Beat Cop', 0)
	const cop2 = find('Beat Cop', 2)
	const from = swap(base, out, cop)
	const up = changes(roland, from, swap(from, cop, cop2))
	assert.deepEqual(up, [{ add: cop2, out: cop, cost: 2, upgrade: true }])
	// taking it from another place in the deck and dropping the old copy later is the same upgrade
	assert.equal(upgradeCost(roland, from, [...from.filter((c, i) => i !== from.indexOf(cop)), cop2]), 2)
})

test('two copies, chained swaps and taking a change back', () => {
	const base = deckOf()
	const [a, b] = own(base)
	const cop = find('Beat Cop', 0)
	const cop2 = find('Beat Cop', 2)
	const from = swap(swap(base, a, cop), b, cop)
	assert.equal(upgradeCost(roland, from, swap(swap(from, cop, cop2), cop, cop2)), 4)
	const once = swap(from, cop, cop2)
	assert.equal(upgradeCost(roland, from, swap(once, cop2, cop)), 0)
	assert.deepEqual(changes(roland, from, swap(once, cop2, cop)), [])
	assert.equal(upgradeCost(roland, from, from), 0)
})

test('permanent cards join without replacing anything and do not count toward the size', () => {
	const base = deckOf()
	const perm = offers(roland, base, base, null).find((o) => PCARDS[o.code].xp === 3)!
	assert.ok(PCARDS[perm.code].permanent)
	const next = swap(base, null, perm.code)
	assert.equal(perm.cost, 3)
	assert.equal(check(roland, next, {}, 3).ok, true)
	assert.equal(check(roland, next, {}, 3).count, 30)
	assert.deepEqual(upgradeErrors(roland, base, next), [])
	assert.ok(offers(roland, base, base, null).every((o) => PCARDS[o.code].permanent), 'a whole deck takes nothing else')
})

test('what is offered is legal, for every investigator of the starter decks', () => {
	for (const n of ['Roland Banks', 'Daisy Walker', 'Agnes Baker', 'Wendy Adams', 'Rex Murphy']) {
		const inv = by(n)
		const d = starterDeck(inv, weak, 7)
		const locked = requirements(inv).cards.flat()
		const out = d.find((c) => !PCARDS[c].subtype && !locked.includes(c))!
		const list = [...offers(inv, d, d, out), ...upgradeOffers(inv, d, d), ...offers(inv, d, d, null)]
		assert.ok(list.length > 100, n)
		for (const o of list) {
			const next = swap(d, o.out, o.code)
			assert.deepEqual(upgradeErrors(inv, d, next), [], `${n}: ${PCARDS[o.code].name}`)
			assert.ok(o.cost >= 1)
		}
	}
})

test('copies are counted by title, whatever the level; the weakness and signature cards stay', () => {
	const base = deckOf()
	const [a, b, c] = own(base)
	const cop = find('Beat Cop', 0)
	const two = swap(swap(base, a, cop), b, cop)
	assert.ok(upgradeErrors(roland, two, swap(two, c, find('Beat Cop', 2))).some((e) => /Too many copies of Beat Cop/.test(e)))
	assert.ok(upgradeErrors(roland, base, swap(base, weak, cop)).length)
	assert.ok(upgradeErrors(roland, base, swap(base, a, null)).some((e) => /needs 30 cards/.test(e)))
})

test('Researched cards only come as an upgrade', () => {
	const daisy = by('Daisy Walker')
	const d = starterDeck(daisy, weak, 7)
	const glyphs = PLAYER.filter((c) => c.name === 'Archaic Glyphs')
	const hi = glyphs.find((c) => c.xp === 3)!
	const lo = glyphs.find((c) => !c.xp)!
	const out = d.find((c) => !PCARDS[c].subtype && !requirements(daisy).cards.flat().includes(c) && PCARDS[c].name !== hi.name)!
	const without = d.map((c) => (PCARDS[c].name === hi.name ? out : c))
	assert.ok(!offers(daisy, without, without, out).some((o) => o.code === hi.code))
	const have = swap(without, out, lo.code)
	assert.ok(upgradeOffers(daisy, have, have).some((o) => PCARDS[o.code].name === hi.name && o.cost === 3))
})

test('a short deck is filled with level 0 cards for free', () => {
	const base = deckOf()
	const short = swap(base, own(base)[0], null)
	const free = offers(roland, short, short, null)
	const zero = free.find((o) => !PCARDS[o.code].xp && !PCARDS[o.code].permanent)!
	assert.equal(zero.cost, 0)
	assert.equal(free.find((o) => PCARDS[o.code].xp === 2 && !PCARDS[o.code].permanent && !PCARDS[o.code].exceptional)!.cost, 2)
})

test('an exiled card leaves a place in the deck: Upgrade decks opens for it without any experience', () => {
	const l = { ...log(), spendable: [0, 0] }
	assert.equal(ticHasUpgrades(l), false)
	const less = { ...l, decks: [swap(l.decks[0], own(l.decks[0])[0], null), l.decks[1]] }
	assert.equal(ticHasUpgrades(less), true)
	const zero = offers(roland, less.decks[0], less.decks[0], null, ticOpts(less, 0)).find((o) => o.cost === 0)!
	const full = ticUpgrade(less, [swap(less.decks[0], null, zero.code), less.decks[1]])
	assert.equal(full.decks[0].length, l.decks[0].length)
	assert.equal(ticHasUpgrades(full), false)
})

test('the campaign log: decks saved, experience taken off, all or nothing', () => {
	const l = log()
	const out = own(l.decks[0])[0]
	const buy = offers(roland, l.decks[0], l.decks[0], out).find((o) => o.cost === 4)!
	const next = ticUpgrade(l, [swap(l.decks[0], out, buy.code), l.decks[1]])
	assert.deepEqual(next.spendable, [1, 3])
	assert.ok(next.decks[0].includes(buy.code))
	assert.deepEqual(next.decks[1], l.decks[1])
	// too expensive: nothing changes, for anyone
	assert.equal(ticUpgrade({ ...l, spendable: [3, 3] }, next.decks).decks[0], l.decks[0])
	// saving the same decks again costs nothing
	assert.deepEqual(ticUpgrade(next, next.decks).spendable, [1, 3])
	// story assets are added on top when the scenario starts, once
	assert.equal(ticDecks(next)[1].filter((c) => c === '07083').length, 1)
	assert.equal(ticDecks(next)[0].length, l.decks[0].length)
})

test('no upgrades while the next scenario is on the table, or once the campaign is over', () => {
	assert.ok(ticCanUpgrade(log()))
	assert.ok(ticCanUpgrade(log(), 'the_vanishing_of_elina_harper'))
	assert.ok(!ticCanUpgrade(log(), 'in_too_deep'))
	assert.ok(!ticCanUpgrade(log({ step: 'campaign_ended' })))
	assert.ok(!ticCanUpgrade(log({ flags: [`killed:${roland.code}`] })))
	assert.ok(!ticCanUpgrade(null))
})

test('a replacement’s deck may be changed for free until its first scenario', () => {
	const l = ticReinforce(log({ step: 'the_syzygy', flags: [`killed:${wendy.code}`], investigators: [wendy.code, by('Agnes Baker').code], decks: [deckOf(wendy), deckOf(by('Agnes Baker'))] }), 0, roland.code, deckOf())
	assert.ok(ticFresh(l, 0) && !ticFresh(l, 1))
	const out = own(l.decks[0])[0]
	const zero = offers(roland, l.decks[0], l.decks[0], out, { fresh: true }).find((o) => !PCARDS[o.code].xp)!
	assert.equal(zero.cost, 0)
	const next = ticUpgrade(l, [swap(l.decks[0], out, zero.code), l.decks[1]])
	assert.ok(next.decks[0].includes(zero.code))
	// still new after the interlude, not after the scenario
	assert.ok(ticFresh({ ...l, step: 'in_too_deep' }, 0))
	assert.ok(!ticFresh({ ...l, step: 'devil_reef' }, 0))
	const five = offers(roland, l.decks[0], l.decks[0], out, { fresh: true }).find((o) => PCARDS[o.code].xp === 2)!
	assert.equal(ticUpgrade(l, [swap(l.decks[0], out, five.code), l.decks[1]]), l, 'no experience, no level 2 card')
})

test('an older log’s deck gets its missing weaknesses back, and a whole deck is left alone', () => {
	const d = deckOf()
	assert.deepEqual(mendDeck(roland.code, d, d), d)
	assert.deepEqual(mendDeck(roland.code, d), d)
	const sig = requirements(roland).cards.flat().find((c) => PCARDS[c]?.subtype && d.includes(c))!
	const lost = d.filter((c) => c !== weak && c !== sig)
	assert.deepEqual(mendDeck(roland.code, lost, d).sort(), [...d].sort())
	const theirs = requirements(wendy).cards.flat().find((c) => PCARDS[c]?.subtype)!
	assert.deepEqual(mendDeck(roland.code, [...d, theirs], d), d)
})

test('Lily Chen: a new Discipline for every 15 experience earned, free, with its Burden of Destiny', () => {
	const lily = by('Lily Chen')
	const base = deckOf(lily)
	const burdens = (d: string[]) => d.filter((c) => c === BURDEN).length
	const disc = (l: TicLog, d = l.decks[0]) => offers(lily, l.decks[0], d, null, ticOpts(l, 0)).filter((o) => DISCIPLINES.includes(o.code))
	const at = (spendable: number, over: Partial<TicLog> = {}) => log({ investigators: [lily.code], decks: [base], xp: [0], spendable: [spendable], story: [[]], trauma: [{ physical: 0, mental: 0 }], ...over })
	assert.deepEqual([0, 14, 15, 29, 30, 45, 99].map(disciplineLimit), [1, 1, 2, 2, 3, 4, 4])
	assert.equal(disc(at(14)).length, 0)
	// experience recorded for later counts as earned
	const l = at(3, { xp: [12] })
	assert.deepEqual(disc(l).map((o) => `${o.code} ${o.cost}`).sort(), ['08011a 0', '08012a 0', '08014a 0'])
	const two = swap(base, null, '08011a')
	assert.equal(burdens(two), 2)
	assert.equal(disc(l, two).length, 0, 'only one more')
	assert.deepEqual(changes(lily, base, two), [{ add: '08011a', out: null, cost: 0, upgrade: false }])
	assert.deepEqual(swap(two, '08011a', null).sort(), [...base].sort(), 'taken back, burden and all')
	const next = ticUpgrade(l, [two])
	assert.deepEqual([next.decks[0], next.spendable, next.spent], [two, [3], [0]])
	assert.equal(check(lily, two, {}, Infinity, 15).errors.length, 0)
	// not too many, not the same twice, not without its Burden, and one that is in the deck stays there
	const no = (d: string[], x = l) => assert.equal(ticUpgrade(x, [d]), x)
	no(two, at(14))
	no(swap(two, null, '08012a'))
	no([...base, '08013a', BURDEN])
	no([...base, '08011a'])
	no([...base.filter((c) => c !== '08013a'), '08011a'])
	// what was spent still counts as earned; nothing left to spend, and a Discipline still to be had
	const spent = { ...next, spendable: [0], xp: [0], spent: [30] }
	assert.equal(ticEarned(spent, 0), 30)
	assert.ok(ticHasUpgrades(spent))
	assert.equal(disc(spent).length, 2)
	assert.ok(!ticHasUpgrades({ ...spent, spent: [29] }))
	// nobody else gets one, and her replacement starts counting from nothing
	assert.ok(!offers(roland, deckOf(), deckOf(), null, { earned: 60 }).some((o) => DISCIPLINES.includes(o.code)))
	assert.equal(ticEarned(ticReinforce(spent, 0, roland.code, deckOf()), 0), 0)
})

test('a log from before spent experience was written down: at least what the deck is worth, then counted on', () => {
	const l = log()
	const out = own(l.decks[0])[0]
	const buy = offers(roland, l.decks[0], l.decks[0], out).find((o) => PCARDS[o.code].xp === 4 && o.cost === 4)!
	const old = { ...l, decks: [swap(l.decks[0], out, buy.code), l.decks[1]] }
	assert.equal(ticEarned(old, 0), 9)
	const zero = offers(roland, old.decks[0], old.decks[0], own(old.decks[0]).find((c) => c !== buy.code)!).find((o) => o.cost === 1)!
	const next = ticUpgrade(old, [swap(old.decks[0], zero.out, zero.code), old.decks[1]])
	assert.deepEqual([next.spent, ticEarned(next, 0)], [[5, 0], 9])
})
