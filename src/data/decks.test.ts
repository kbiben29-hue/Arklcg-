import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS, PCARDS, PLAYER } from './data'
import { allowedBy, check, pool, starterDeck } from './decks'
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
