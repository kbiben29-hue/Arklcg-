// The First Evening (The Feast of Hemlock Vale, prelude after Day 1): the feast, where to sit, the codex branches.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GUIDE, PCARDS } from '../data/data'
import { eveAnswer, eveApply, eveStart, EVE_CARDS, type Eve, type EveLog } from './evening'

const log = (n = 2, flags: string[] = []): EveLog => ({
	investigators: ['01001', '01002', '01003', '01004'].slice(0, n),
	names: ['Roland Banks', 'Daisy Walker', 'Skids', 'Agnes Baker'].slice(0, n),
	rel: { simeon: 1 },
	flags,
	areas: ['north_point_mine'],
	added: ['tablet', 'auto_fail'],
})
/** Continue through story pages until a choice (or the end). */
function toChoice(e: Eve): Eve {
	let n = 0
	while (!e.done && e.page?.kind === 'story' && n++ < 50) e = eveAnswer(e, 'continue')
	return e
}
/** Play through answering with these choices in order (stories are continued). */
function play(l: EveLog, answers: string[]): Eve {
	let e = toChoice(eveStart(l))
	for (const a of answers) {
		assert.equal(e.page?.kind, 'choose', `expected a choice before "${a}"`)
		const next = eveAnswer(e, a)
		assert.notEqual(next, e, `"${a}" was not a legal answer to "${e.page?.title}"`)
		e = toChoice(next)
	}
	return e
}

test('First Evening: every story window has its campaign guide text', () => {
	let e = eveStart(log(1))
	const seen = new Set<string>()
	const story = GUIDE.the_first_evening.story
	let n = 0
	while (!e.done && n++ < 200) {
		if (e.page?.story) {
			assert.ok(story[e.page.story]?.text, `missing story ${e.page.story}`)
			seen.add(e.page.story)
		}
		e = eveAnswer(e, e.page!.kind === 'story' ? 'continue' : e.page!.options!.find((o) => !o.disabled)!.id)
	}
	assert.ok(e.done)
	assert.ok(seen.has('intro') && seen.has('conversation_explanation'))
	assert.equal(GUIDE.the_first_evening.resolutions[0].id, 'R1')
})

test('First Evening: each investigator decides to keep eating; finished meals are recorded', () => {
	const e = play(log(2), ['eat', 'stop'])
	assert.deepEqual(e.out.flags, ['ate:01001'])
	assert.ok(e.out.notes.includes('Roland Banks finished their meal.'))
	assert.ok(!e.out.notes.some((n) => n.startsWith('Daisy')))
	assert.match(e.page!.title, /Roland Banks: choose where to sit/)
})

test('First Evening: each investigator sits somewhere different', () => {
	const e = play(log(2), ['stop', 'stop', 'delta', 'good'])
	assert.match(e.page!.title, /Daisy Walker: choose where to sit/)
	const delta = e.page!.options!.find((o) => o.id === 'delta')!
	assert.ok(delta.disabled)
	assert.equal(eveAnswer(e, 'delta'), e, 'a seat already taken cannot be chosen')
})

test('First Evening: codex Θ — asking about the Hemlocks raises William and records his legacy', () => {
	const e = play(log(2), ['stop', 'stop', 'theta', 'hemlock', 'sigma', 'gideon'])
	assert.deepEqual(e.out.rel, { william: 1, gideon: 1 })
	assert.equal(e.out.bonus, 2)
	assert.ok(e.out.flags.includes('william_shared_his_legacy'))
	assert.ok(e.out.flags.includes('gideon_told_the_story_of_captain_hemlock'))
})

test('First Evening: codex Θ — the Atwoods or the Children of the Stars raise Mother Rachel', () => {
	const e = play(log(2), ['stop', 'stop', 'theta', 'stars', 'delta', 'bad'])
	assert.deepEqual(e.out.rel, { rachel: 1, judith: 1 })
	assert.ok(!e.out.flags.includes('river_shared_their_ambitions'))
})

test('First Evening: codex Σ — Leah shares her frustrations only if she searched the Pearl Ruins', () => {
	const a = play(log(2), ['stop', 'stop', 'sigma', 'leah', 'pi'])
	assert.equal(a.out.rel.leah, 1)
	assert.ok(!a.out.flags.includes('leah_shared_her_frustrations'))
	let b = toChoice(eveStart(log(2, ['leah_searched_the_pearl_ruins'])))
	for (const x of ['stop', 'stop', 'sigma']) b = toChoice(eveAnswer(b, x))
	b = eveAnswer(b, 'leah')
	const stories: string[] = []
	while (b.page?.kind === 'story') {
		stories.push(b.page.story!)
		b = eveAnswer(b, 'continue')
	}
	assert.deepEqual(stories.slice(0, 2), ['old_blood_3', 'old_blood_4'])
	assert.ok(b.out.flags.includes('leah_shared_her_frustrations'))
})

test('First Evening: codex Γ — Simeon hatches a plan if he survived; if he disappeared, only bonus experience', () => {
	const alive = play(log(2, ['simeon_survived']), ['stop', 'stop', 'gamma', 'omega'])
	assert.equal(alive.out.rel.simeon, 1)
	assert.ok(alive.out.flags.includes('simeon_hatched_a_plan'))
	assert.equal(alive.out.rel.theo, 1, 'codex Ω: Theo, the Peters family not reunited')
	assert.equal(alive.out.bonus, 2)
	const gone = play(log(2, ['simeon_disappeared']), ['stop', 'stop', 'gamma', 'omega'])
	assert.equal(gone.out.rel.simeon, undefined)
	assert.ok(!gone.out.flags.includes('simeon_hatched_a_plan'))
	assert.equal(gone.out.bonus, 2)
})

test('First Evening: codex Ω — if the Peters family was reunited, Helen joins the survey and goes into a deck', () => {
	const e = play(log(2, ['the_peters_family_was_reunited']), ['stop', 'stop', 'omega', '1', 'theta', 'atwood'])
	assert.ok(e.out.flags.includes('helen_peters_joined_the_survey'))
	assert.deepEqual(e.out.adds, [{ inv: 1, code: EVE_CARDS.helen }])
})

test('First Evening: a lone investigator chooses two codex entries and cannot sit alone first', () => {
	let e = play(log(1), ['stop'])
	assert.ok(e.page!.options!.find((o) => o.id === 'pi')!.disabled)
	e = play(log(1), ['stop', 'theta', 'atwood', 'pi'])
	assert.deepEqual(e.out.adds, [{ inv: 0, code: EVE_CARDS.worryRock }])
	assert.match(e.page!.title, /must decide/)
})

test('First Evening: the investigators choose to search for Bertie (The Twisted Hollow)', () => {
	const e = play(log(2), ['stop', 'stop', 'theta', 'atwood', 'delta', 'good', 'search'])
	assert.ok(e.done)
	assert.equal(e.out.next, 'the_twisted_hollow')
	assert.deepEqual(e.out.added, [])
})

test('First Evening: or survey at night — a tablet and an elder thing, and an area not yet surveyed', () => {
	let e = play(log(2), ['stop', 'stop', 'theta', 'atwood', 'delta', 'good', 'survey'])
	assert.ok(!e.page!.options!.some((o) => o.id === 'written_in_rock'), 'North Point Mine was surveyed')
	e = toChoice(eveAnswer(e, 'hemlock_house'))
	assert.ok(e.done)
	assert.equal(e.out.next, 'hemlock_house')
	assert.deepEqual(e.out.added, ['tablet', 'elder_thing'])
})

test('First Evening: the campaign log — relationships add up, bonus XP is locked until the next scenario, decks grow', () => {
	const e = play(log(2, ['simeon_survived']), ['eat', 'stop', 'gamma', 'pi', 'search'])
	const before = { investigators: ['01001', '01002'], rel: { simeon: 3 }, added: ['tablet'], notes: ['Simeon survived.'], flags: ['simeon_survived'], decks: [['a'], ['b']], xp: [3, 3], xpLocked: [0, 0], step: 'the_first_evening' as string | undefined }
	const after = eveApply(before, e.out)
	assert.equal(after.rel.simeon, 4)
	assert.deepEqual(after.xpLocked, [1, 1])
	assert.deepEqual(after.xp, [3, 3], 'unspent experience is untouched')
	assert.deepEqual(after.decks, [['a'], ['b', EVE_CARDS.worryRock]])
	assert.equal(after.step, 'the_twisted_hollow')
	assert.ok(after.flags.includes('first_evening') && after.flags.includes('simeon_hatched_a_plan'))
	assert.ok(after.notes.length > 1)
	assert.deepEqual(before.decks, [['a'], ['b']], 'the old log is not changed')
})

test('First Evening: the Worry Rock and Helen Peters are playable cards (not in the deckbuilding pool)', () => {
	for (const code of [EVE_CARDS.worryRock, EVE_CARDS.helen]) {
		const c = PCARDS[code]
		assert.ok(c, code)
		assert.equal(c.type, 'asset')
		assert.equal(c.story, 'deck')
		assert.ok(c.hidden)
	}
})

test('First Evening: every play-through with 1–4 investigators ends with a next step', () => {
	for (let n = 1; n <= 4; n++)
		for (let seed = 0; seed < 30; seed++) {
			let e = eveStart(log(n, seed % 2 ? ['simeon_disappeared'] : []))
			let k = 0
			let s = seed + 1
			while (!e.done && k++ < 300) {
				const opts = e.page!.kind === 'story' ? ['continue'] : e.page!.options!.filter((o) => !o.disabled).map((o) => o.id)
				s = (s * 1103515245 + 12345) & 0x7fffffff
				e = eveAnswer(e, opts[s % opts.length])
			}
			assert.ok(e.done, `${n} investigators, seed ${seed}`)
			assert.ok(e.out.next)
			assert.equal(e.seats.length, n === 1 ? 2 : n)
			assert.equal(new Set(e.seats).size, e.seats.length)
		}
})
