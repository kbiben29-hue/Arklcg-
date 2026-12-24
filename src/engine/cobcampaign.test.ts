// Children of Blood from the Prologue to the Epilogue: every scenario starts from the log the last one left.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { INVESTIGATORS, PCARDS } from '../data/data'
import { starterDeck } from '../data/decks'
import { cobApply, cobInterludeDone, cobMayPay, cobMeeting, cobPrologueDone, cobRewards, cobSettle, deckCodes, needsReinforcements, newCobLog, ticDecks, type CobLog } from '../store'
import { cobChapters, cobEpilogueDone, cobEpiloguePages, cobOutcome } from './cobepilogue'
import { playOut, settle, step } from './cobtest'
import { bloodTotal, newGame, weaknessPool, type Difficulty, type Game } from './engine'

const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
function begin(l: CobLog, scenario: Game['scenario'], seed: number, time?: 'day' | 'night') {
	const decks = ticDecks(l)
	const g = newGame({ investigators: l.investigators.map((code, k) => ({ code, deck: decks[k] })), difficulty: l.difficulty!, seed, scenario, trauma: l.trauma, removedTokens: l.removed, cob: { flags: l.flags, added: l.added, blood: l.blood, time } })
	assert.equal(bloodTotal(g), l.blood, 'the blood of the log is in the bag')
	l.investigators.forEach((_, k) => l.story[k].forEach((c) => assert.ok([...g.invs[k].play, ...g.invs[k].hand, ...g.invs[k].deck].some((x) => x.code === c), `${scenario}: ${PCARDS[c].name} is in the deck`)))
	return g
}
const record = (l: CobLog, g: Game) => {
	const next = cobApply(l, g, g.invs.map(deckCodes), { bearers: Object.fromEntries(cobRewards(g).map((c, k) => [c, k % l.investigators.length])), pay: cobMayPay(g) ? l.investigators.map(() => 2) : null }, 2)
	next.investigators.forEach((_, k) => assert.deepEqual([...next.decks[k]].sort(), [...l.decks[k]].sort(), 'the deck comes home whole'))
	// a reload in between changes nothing
	assert.deepEqual(cobSettle(JSON.parse(JSON.stringify(next))), next)
	return next
}
/** One campaign. `win`: the resolutions are given; otherwise the bot plays every scenario to its own end. */
function campaign(seed: number, players: number, difficulty: Difficulty, time: 'day' | 'night', win: boolean) {
	const invs = NAMES.slice(0, players).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	let l = cobPrologueDone(newCobLog(invs.map((c) => c.code), invs.map((c) => starterDeck(c, weaknessPool()[0], seed)), difficulty, 1), 1)
	const play = (scenario: Game['scenario'], res: string, notes: string[] = []) => {
		assert.equal(l.step, scenario)
		let g = begin(l, scenario, seed, time)
		if (win) {
			g.cob!.used.push(...notes)
			g = settle(step(g, { k: 'end', res }))
			assert.equal(g.over?.resolution, res, scenario)
		} else {
			// the bot would lose the first scenario's investigators for good
			for (const i of g.invs) (i.hp = 60), (i.san = 60)
			g = playOut(g, seed)
			for (const t of Object.values(g.over!.trauma)) (t.physical = Math.min(1, t.physical)), (t.mental = Math.min(1, t.mental))
		}
		l = record(l, g)
	}
	play('river_of_blood', 'R1', ['dagger'])
	play('new_horizons', 'R3', ['symbols', 'permits'])
	assert.equal(l.step, 'friends_in_low_places')
	l = cobInterludeDone(l, cobMeeting(l, 'join'), 0, 3)
	play('blood_money', 'R1')
	assert.equal(l.step, 'cob_epilogue')
	assert.ok(cobEpiloguePages(l).length > 0)
	assert.ok(cobChapters(l).length >= 3)
	assert.ok(cobEpilogueDone(l).flags.includes('cob_epilogue'))
	return l
}
test('won from start to finish: by day and after dark, every difficulty, 1–4 investigators', () => {
	;(['easy', 'standard', 'hard', 'expert'] as const).forEach((d, k) => {
		for (const time of ['day', 'night'] as const) {
			const l = campaign(11 + k, 1 + k, d, time, true)
			assert.equal(cobOutcome(l), 'healed', `${d}, ${time}`)
			assert.ok(l.flags.includes('defeated_zburamoarte') && l.flags.includes('won_the_campaign'))
			assert.equal(l.added.filter((t) => t === 'cultist').length, 2)
		}
	})
})
test('played by the bot from start to finish: whatever happens, the next scenario starts and the Epilogue has its pages', () => {
	const seen: Record<string, number> = {}
	for (let k = 0; k < 12; k++) {
		const l = campaign(30 + k, 1 + (k % 4), (['easy', 'standard', 'hard', 'expert'] as const)[(k >> 1) % 4], k % 2 ? 'day' : 'night', false)
		void needsReinforcements(l)
		seen[cobOutcome(l)] = (seen[cobOutcome(l)] ?? 0) + 1
	}
	console.log('Children of Blood, whole campaigns:', seen)
})
