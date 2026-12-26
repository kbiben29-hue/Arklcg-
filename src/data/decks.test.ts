import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS, PCARDS, PLAYER, requirements } from './data'
import { allowedBy, check, COPIES, pool, starterDeck } from './decks'
import { weaknessPool } from '../engine/engine'

test('another investigator\'s own cards stay out of the pool and out of starter decks', () => {
	const by = (n: string) => INVESTIGATORS.find((c) => c.name === n)!
	const heirloom = PLAYER.filter((c) => c.name === 'Heirloom of Hyperborea')
	assert.ok(heirloom.length > 1)
	for (const c of heirloom) assert.equal(allowedBy(by('Roland Banks'), c), -1, c.code)
	assert.ok(!pool(by('Roland Banks')).some((c) => c.name === "Jenny's Twin .45s"))
	// by trait: a Miskatonic or Scholar investigator may take the Library Pass, a Drifter may not
	assert.ok(allowedBy(by('Daisy Walker'), PCARDS['11099']) >= 0)
	assert.equal(allowedBy(by('Wendy Adams'), PCARDS['11099']), -1)
	for (const inv of INVESTIGATORS)
		for (const code of starterDeck(inv, weaknessPool()[0], 7)) {
			const m = PCARDS[code]?.text?.match(/deck only/)
			if (m) assert.ok(PCARDS[code].text!.includes(`${inv.name} deck only`) || PCARDS[code].text!.includes(']] deck only') || (inv.name === PCARDS[code].name), `${inv.name}: ${PCARDS[code].name}`)
		}
})
test('the starter decks of the investigators the deck builder can fill are legal', () => {
	for (const n of ['Roland Banks', 'Daisy Walker', 'Agnes Baker', 'Wendy Adams', 'Rex Murphy']) {
		const inv = INVESTIGATORS.find((c) => c.name === n)!
		assert.deepEqual(check(inv, starterDeck(inv, weaknessPool()[0], 7)).errors, [], n)
	}
})
test('starter decks hold every copy of the signature cards, as the investigator\'s back says', () => {
	const words: Record<string, number> = { two: 2, three: 3, four: 4 }
	const plain = (t: string) => t.replace(/["“”,.]/g, '').replace(/’/g, "'").toLowerCase()
	const seen = new Set<string>()
	for (const inv of INVESTIGATORS) {
		const back = plain(inv.back ?? '')
		const deck = starterDeck(inv, weaknessPool()[0], 7)
		const n = (code: string) => deck.filter((c) => c === code).length
		for (const alts of requirements(inv).cards) {
			const code = alts.find((a) => PCARDS[a])!
			const said = back.match(new RegExp(`(\\d|two|three|four) copies of ${plain(PCARDS[code].name)}`))
			const want = said ? (words[said[1]] ?? Number(said[1])) : 1
			assert.equal(n(code), want, `${inv.code} ${inv.name}: ${PCARDS[code].name}`)
			if (want > 1) seen.add(code)
		}
	}
	assert.deepEqual([...seen].sort(), Object.keys(COPIES).sort())
	// Lily begins with one Discipline, and one Burden of Destiny for it
	const lily = INVESTIGATORS.find((c) => c.code === '08010')!
	const deck = starterDeck(lily, weaknessPool()[0], 7)
	assert.deepEqual([deck.filter((c) => PCARDS[c].name === 'Discipline').length, deck.filter((c) => c === '08015').length], [1, 1])
	assert.deepEqual(check(lily, deck).errors, [])
})
test('a deck with one copy of each signature card, as starter decks had before, is still legal', () => {
	for (const code of ['03003', '06003', '09001', '10009', '11001', '11014', '11017', '60501']) {
		const inv = INVESTIGATORS.find((c) => c.code === code)!
		const deck = starterDeck(inv, weaknessPool()[0], 7)
		assert.deepEqual(check(inv, deck).errors, [], inv.name)
		assert.deepEqual(check(inv, deck.filter((c, k) => !COPIES[c] || deck.indexOf(c) === k)).errors, [], inv.name)
	}
	// extra copies of a signature weakness do not hide a missing basic one
	const gloria = INVESTIGATORS.find((c) => c.code === '11014')!
	const deck = starterDeck(gloria, weaknessPool()[0], 7)
	assert.ok(check(gloria, deck.filter((c) => PCARDS[c].subtype !== 'basicweakness')).errors.includes('Missing a weakness.'))
})
