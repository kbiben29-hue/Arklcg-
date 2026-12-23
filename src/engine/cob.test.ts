import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CAMPAIGNS, COB, COB_CHAPTERS, ENC, GUIDE } from '../data/data'

// Children of Blood: the data (ARKHAM-TODO.md, Part 3).
test('Children of Blood: the guide has every chapter, in order', () => {
	assert.deepEqual(COB_CHAPTERS, ['cob_prologue', 'river_of_blood', 'new_horizons', 'friends_in_low_places', 'blood_money', 'cob_epilogue'])
	for (const id of ['cob_prologue', 'river_of_blood', 'new_horizons', 'friends_in_low_places', 'blood_money']) assert.ok(GUIDE[id].story.intro?.text, id)
	assert.deepEqual(GUIDE.river_of_blood.resolutions.map((r) => r.id), ['no_resolution', 'R1', 'R2', 'R3', 'R4'])
	assert.equal(CAMPAIGNS.cob.first, COB_CHAPTERS[0])
})

test('Children of Blood: every encounter card is loaded', () => {
	for (const id of COB_CHAPTERS) {
		const s = GUIDE[id]
		for (const set of s.sets) assert.ok(Object.values(ENC).some((c) => c.set === set), `${id}: ${set}`)
		if (s.chaos) assert.ok(ENC[s.chaos], `${id}: chaos card ${s.chaos}`)
	}
	for (let n = 13001; n <= 13118; n++) assert.ok(ENC[String(n)] ?? ENC[`${n}a`], String(n))
	// all 178 scenario cards of the box, but the blood token reference card
	assert.equal(Object.values(ENC).filter((c) => /^13[01]\d\d(a|$)/.test(c.code)).reduce((n, c) => n + (c.qty ?? 1), 0), 177)
})

test('Children of Blood: blood tokens are in the bag from Hard up', () => {
	const blood = Object.fromEntries(Object.entries(COB.bags).map(([d, bag]) => [d, bag.filter((t) => t === 'blood').length]))
	assert.deepEqual(blood, { easy: 0, standard: 0, hard: 1, expert: 2 })
	assert.ok(COB.rules['$blood_tokens_rule'].bullets?.length)
	assert.ok(COB.rules['$predator_rule'].text)
})
