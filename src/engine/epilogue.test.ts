// The Innsmouth Conspiracy's Epilogue: the fourteen memories, the two endings, closing the log, and the campaign summary.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { GUIDE } from '../data/data'
import { allRecovered, chapters, epilogueApply, epiloguePages, fateOf, MEMORIES, outcomeOf, recovered, type EndLog } from './epilogue'

const log = (o: Partial<EndLog> = {}): EndLog => ({ investigators: ['01001', '02002'], memories: [], flags: ['plot_of_the_deep_ones_was_thwarted'], notes: [], trauma: [{ physical: 0, mental: 0 }, { physical: 0, mental: 0 }], step: 'tic_epilogue', ...o })

test('the fourteen memories are the guide’s, and the very words the scenarios write in the log', () => {
	const plain = (s: string) => s.replace(/<\/?i>/g, '').trim().toLowerCase()
	const guide = GUIDE.tic_epilogue.setup.filter((s) => s.id.startsWith('check_') && s.id !== 'check_all_memories').map((s) => plain(s.text!))
	assert.deepEqual(MEMORIES.map((m) => m.toLowerCase()), guide)
	const engine = readFileSync(new URL('./engine.ts', import.meta.url), 'utf8')
	for (const m of MEMORIES) assert.ok(engine.includes(`'${m}'`), `the engine records "${m}"`)
})

test('Flashback XV only with all fourteen; one gap and the feeling is shaken away', () => {
	assert.ok(!allRecovered(log({ memories: MEMORIES.slice(1) })))
	assert.deepEqual(recovered(log({ memories: MEMORIES.slice(1) })).indexOf(false), 0)
	assert.equal(epiloguePages(log({ memories: MEMORIES.slice(1) })).at(-1), 'epilogue_2')
	assert.equal(epiloguePages(log({ memories: [...MEMORIES].reverse() })).at(-1), 'flashback_15')
	for (const id of ['epilogue_1', 'epilogue_2', 'flashback_15']) assert.ok(GUIDE.tic_epilogue.story[id]?.text)
})

test('the Epilogue closes the campaign once, and only when it is next', () => {
	const n = epilogueApply(log({ memories: MEMORIES }))
	assert.equal(n.step, 'campaign_ended')
	assert.ok(n.flags.includes('flashback_xv'))
	assert.equal(epilogueApply(n), n)
	const early = log({ step: 'into_the_maelstrom' })
	assert.equal(epilogueApply(early), early)
	assert.equal(outcomeOf(n), 'won')
})

test('how it ended: won, at what cost, the flood, drowned, or not over yet', () => {
	const end = (...flags: string[]) => outcomeOf({ flags, step: 'campaign_ended' })
	assert.equal(end('escaped_yhanthlei', 'flood_has_begun', 'riches_of_the_deep_are_destroyed_at_what_cost'), 'cost')
	assert.equal(end('escaped_yhanthlei', 'flood_has_begun'), 'flood')
	assert.equal(end('deep_ones_have_flooded_the_earth'), 'drowned')
	assert.equal(end('lost_the_campaign'), 'drowned')
	assert.equal(outcomeOf({ flags: [], step: 'devil_reef' }), null)
	assert.equal(fateOf(log({ flags: ['deep_ones_have_flooded_the_earth'] }), 1), 'killed')
	assert.deepEqual([0, 1].map((k) => fateOf(log({ flags: ['plot_of_the_deep_ones_was_thwarted', 'insane:02002'] }), k)), ['alive', 'insane'])
})

test('the summary tells only the scenarios that were played', () => {
	const early = chapters({ flags: ['the_pit_of_despair', 'pit:4', 'mission_failed', 'deep:9', 'devil_reef', 'terror_of_devil_reef_is_dead', 'white_key_kept', 'horror_in_high_gear', 'a_light_in_the_fog', 'lost_the_campaign'] })
	assert.deepEqual(early.map((c) => c.name), ['The Pit of Despair', 'The Vanishing of Elina Harper', 'In Too Deep', 'Devil Reef', 'Horror in High Gear', 'A Light in the Fog'])
	assert.equal(early.at(-1)!.good, false)
	assert.match(early[3].text, /dead; you kept 1 of the 3/)
	assert.match(chapters({ flags: ['into_the_maelstrom', 'plot_of_the_deep_ones_was_thwarted', 'agent_harpers_mission_is_complete'] })[0].text, /let go of each other.*Harper/)
})
