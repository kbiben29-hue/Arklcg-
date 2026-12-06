// The Second Evening (The Feast of Hemlock Vale, prelude after the Day 2 survey): the dance, the codex branches,
// Dr. Marquez's resolutions and the night ahead.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GUIDE, PCARDS } from '../data/data'
import { DANCES, SEC_CARDS, secAnswer, secApply, secStart, type Sec, type SecLog } from './secondevening'

const log = (n = 2, flags: string[] = ['simeon_survived'], rel: Record<string, number> = { simeon: 1, leah: 1, rachel: 1 }): SecLog => ({
	investigators: ['01001', '01002', '01003', '01004'].slice(0, n),
	names: ['Roland Banks', 'Daisy Walker', 'Skids', 'Agnes Baker'].slice(0, n),
	rel,
	flags,
	areas: ['north_point_mine', 'hemlock_house'],
})
const stories = (e: Sec) => {
	const seen: string[] = []
	let n = 0
	while (!e.done && e.page?.kind === 'story' && n++ < 60) {
		seen.push(e.page.story ?? e.page.res!)
		e = secAnswer(e, 'continue')
	}
	return { e, seen }
}
const toChoice = (e: Sec) => stories(e).e
function play(l: SecLog, answers: string[]): { e: Sec; seen: string[] } {
	let r = stories(secStart(l))
	const seen = [...r.seen]
	for (const a of answers) {
		assert.equal(r.e.page?.kind, 'choose', `expected a choice before "${a}"`)
		const next = secAnswer(r.e, a)
		assert.notEqual(next, r.e, `"${a}" was not a legal answer to "${r.e.page?.title}"`)
		r = stories(next)
		seen.push(...r.seen)
	}
	return { e: r.e, seen }
}
const opt = (e: Sec, id: string) => e.page!.options!.find((o) => o.id === id)!

test('Second Evening: every story window has its campaign guide text, every card choice a picture', () => {
	const g = GUIDE.the_second_evening
	for (const l of [log(1), log(4, ['simeon_disappeared', 'bertie_was_rescued', 'madame_pearls_diary_was_recovered', 'the_peters_family_was_reunited'], { rachel: 1, leah: 1, simeon: 3, william: 3, river: 0, gideon: 4, judith: 3, theo: 3 })]) {
		let e = secStart(l)
		let n = 0
		while (!e.done && n++ < 200) {
			const p = e.page!
			if (p.story) assert.ok(g.story[p.story]?.text, `missing story ${p.story}`)
			if (p.res) assert.ok(g.resolutions.find((r) => r.id === p.res)?.text, `missing ${p.res}`)
			if (p.code) assert.ok(PCARDS[p.code] || p.code.length >= 5, `no card ${p.code}`)
			for (const o of p.options ?? []) if (o.code) assert.ok(/^\d{5}b?$/.test(o.code), `option ${o.id} has no picture`)
			e = secAnswer(e, p.kind === 'story' ? 'continue' : p.options!.find((o) => !o.disabled)!.id)
		}
		assert.ok(e.done)
	}
	for (const d of DANCES) assert.ok(d.code)
})

test('Second Evening: Simeon survived → intro 2; otherwise Leah searches for him and his name is crossed out', () => {
	const a = stories(secStart(log(2)))
	assert.deepEqual(a.seen, ['intro_1', 'intro_2', 'intro_4', 'dance_explanation'])
	assert.deepEqual(a.e.out.flags, [])
	const b = stories(secStart(log(2, ['simeon_disappeared'])))
	assert.deepEqual(b.seen, ['intro_1', 'intro_3', 'leah_is_searching_for_simeon', 'intro_4', 'dance_explanation'])
	assert.ok(b.e.out.flags.includes('leah_is_searching_for_simeon'))
	assert.ok(b.e.out.flags.includes('simeon_crossed_out'))
	// Simeon can't be picked, Leah is busy
	assert.ok(opt(b.e, '3').disabled)
	const c = play(log(2, ['simeon_disappeared']), ['2'])
	assert.ok(c.seen.includes('leah_busy'))
	assert.ok(!c.e.out.flags.includes('leah_shared_a_dance'))
	assert.equal(c.e.out.dances, 0)
})

test('Second Evening: each investigator picks a different partner; residents not in the log cannot be picked', () => {
	const e = toChoice(secStart(log(2)))
	assert.match(e.page!.title, /Roland Banks/)
	assert.ok(opt(e, '4').disabled, 'William has no section in the log')
	assert.ok(!opt(e, '1').disabled)
	const e2 = play(log(2), ['1']).e
	assert.match(e2.page!.title, /Daisy Walker/)
	assert.ok(opt(e2, '1').disabled)
	assert.equal(secAnswer(e2, '1'), e2)
})

test('Second Evening: Rachel shares her doubts; Leah dances when not searching', () => {
	const { e, seen } = play(log(2), ['1', '2'])
	assert.ok(seen.includes('codex_1_story') && seen.includes('leah_dance'))
	assert.ok(e.out.flags.includes('mother_rachel_shared_her_doubts'))
	assert.ok(e.out.flags.includes('leah_shared_a_dance'))
	assert.equal(e.out.dances, 1)
})

test('Second Evening: residents dance only at Relationship Level 3 or higher', () => {
	const rel = { simeon: 3, william: 2, river: 5, gideon: 1, judith: 3, theo: 2 }
	const { e, seen } = play(log(4, ['simeon_survived'], rel), ['3', '4', '5', '6'])
	assert.ok(seen.includes('simeon_dance') && seen.includes('william_refused') && seen.includes('river_dance') && seen.includes('gideon_refused'))
	assert.deepEqual(e.out.flags.filter((f) => f.endsWith('_a_dance')).sort(), ['river_shared_a_dance', 'simeon_shared_a_dance'])
	assert.equal(e.out.dances, 2)
	const t = play(log(2, ['simeon_survived'], rel), ['7', '8'])
	assert.ok(t.seen.includes('judith_dance') && t.seen.includes('theo_refused'))
})

test('Second Evening: a lone investigator resolves two entries; dancing alone earns 1 bonus XP', () => {
	const e = toChoice(secStart(log(1)))
	assert.match(e.page!.text!, /two/)
	const r = play(log(1), ['9'])
	assert.match(r.e.page!.title, /Roland Banks/)
	assert.ok(opt(r.e, '9').disabled)
	assert.equal(r.e.out.bonus, 1)
	const r2 = play(log(1), ['9', 'theta'])
	assert.ok(r2.seen.includes('codex_theta_story'))
	assert.equal(r2.e.out.resources, 2)
})

test('Second Evening: codex Ω — Helen dances, joins the survey, or Theo rejects his family', () => {
	const a = play(log(2, ['simeon_survived', 'helen_peters_joined_the_survey']), ['omega'])
	assert.ok(a.seen.includes('helen_joined_story'))
	assert.ok(a.e.out.flags.includes('helen_shared_a_dance'))
	assert.equal(a.e.out.dances, 1)

	const b = play(log(2, ['simeon_survived', 'the_peters_family_was_reunited']), ['omega'])
	assert.ok(b.seen.includes('helen_peters_joined_the_survey_story'))
	assert.ok(b.e.out.flags.includes('helen_peters_joined_the_survey'))
	assert.equal(b.e.page!.code, SEC_CARDS.helen)
	const b2 = secAnswer(b.e, '1')
	assert.deepEqual(b2.out.adds, [{ inv: 1, code: '10703' }])

	const c = play(log(2), ['omega'])
	assert.ok(c.seen.includes('theo_rejected_story'))
	assert.ok(c.e.out.flags.includes('theo_rejected_his_family'))
})

test('Second Evening: resolutions — the diary, Bertie, and the next scenario', () => {
	// no diary, Bertie lost: R1 → R3 → R5 (epiphany) → R6
	const a = play(log(2), ['1', '9'])
	assert.deepEqual(a.seen.filter((s) => /^R\d$/.test(s)), ['R1', 'R3', 'R5', 'R6'])
	assert.ok(a.seen.includes('earn_xp'))
	assert.ok(a.e.out.flags.includes('bertie_had_an_epiphany'))
	assert.equal(a.e.page!.options!.length, 2)

	// diary recovered and Bertie rescued: R1 → R2 (diary to someone) → R3 → R4 → R6
	const b = play(log(2, ['simeon_survived', 'madame_pearls_diary_was_recovered', 'bertie_was_rescued']), ['1', '9'])
	assert.deepEqual(b.seen.filter((s) => /^R\d$/.test(s)), ['R1', 'R2'])
	assert.equal(b.e.page!.code, SEC_CARDS.diary)
	const b2 = stories(secAnswer(b.e, '0'))
	assert.deepEqual(b2.seen.filter((s) => /^R\d$/.test(s)), ['R3', 'R4', 'R6'])
	assert.ok(!b2.e.out.flags.includes('bertie_had_an_epiphany'))
	assert.deepEqual(b2.e.out.adds, [{ inv: 0, code: '10715' }])

	// follow Marquez → The Longest Night
	const done = secAnswer(b2.e, 'search')
	assert.ok(done.done)
	assert.equal(done.out.next, 'the_longest_night')

	// or a night survey: tablet, skull, elder thing; only areas not yet surveyed
	const s = secAnswer(b2.e, 'survey')
	assert.deepEqual(s.out.added, ['tablet', 'skull', 'elder_thing'])
	assert.ok(!s.page!.options!.some((o) => o.id === 'hemlock_house' || o.id === 'written_in_rock'))
	const s2 = secAnswer(s, 'the_silent_heath')
	assert.ok(s2.done)
	assert.equal(s2.out.next, 'the_silent_heath')
	assert.equal(s2.out.survey, 'the_silent_heath')
})

test('Second Evening: the campaign log — flags, decks, locked XP, dance count, resources, next step', () => {
	let e = play(log(2, ['simeon_survived', 'madame_pearls_diary_was_recovered']), ['9', 'theta']).e
	e = stories(secAnswer(e, '1')).e
	e = secAnswer(e, 'search')
	const before: Parameters<typeof secApply>[0] = {
		investigators: ['01001', '01002'],
		added: ['tablet'],
		notes: ['old'],
		flags: ['simeon_survived'],
		decks: [['01006'], ['01007']],
		xpLocked: [0, 0],
		counts: { dance_count: 1 },
		step: 'the_second_evening',
	}
	const l = secApply(before, e.out)
	assert.equal(l.step, 'the_longest_night')
	assert.deepEqual(l.xpLocked, [1, 1])
	assert.deepEqual(l.decks, [['01006'], ['01007', '10715']])
	assert.equal(l.startResources, 2)
	assert.equal(l.counts!.dance_count, 1)
	assert.ok(l.flags!.includes('the_second_evening') && l.flags!.includes('bertie_had_an_epiphany'))
	assert.ok(l.notes!.length > 1)
	assert.deepEqual(before.decks, [['01006'], ['01007']], 'the input log is unchanged')
})

test('Second Evening: every page and answer is pure (no input is changed)', () => {
	const e = toChoice(secStart(log(2)))
	const copy = structuredClone(e)
	secAnswer(e, '1')
	assert.deepEqual(e, copy)
})
