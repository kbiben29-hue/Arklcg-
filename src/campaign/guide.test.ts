import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import { apply, newGame, weaknessPool, type Game } from '../engine/engine'
import { botMove } from '../engine/bot'
import { advance, campaignCtx, finishScenario, newCampaign, respond, type Campaign, type Screen } from './guide'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}

/** Play a whole campaign with the bot answering every question. */
function playCampaign(seed: number, players: number) {
	const r = rand(seed)
	const invs = Array.from({ length: players }, (_, k) => INVESTIGATORS[(seed * 3 + k * 17) % INVESTIGATORS.length])
	const decks = Object.fromEntries(invs.map((c, k) => [c.code, starterDeck(c, weaknessPool()[k % 6], seed + k)]))
	const c: Campaign = newCampaign({ id: 'test', difficulty: 'standard', members: invs.map((i) => ({ code: i.code, deck: i.code })), lead: 0 })
	const seen: string[] = []
	let screen: Screen = advance(c)
	for (let guard = 0; guard < 2000 && screen.kind !== 'end'; guard++) {
		switch (screen.kind) {
			case 'story':
			case 'upgrade':
				screen = respond(c, null)
				break
			case 'choose':
				screen = respond(c, screen.multi ? [] : screen.choices[Math.floor(r() * screen.choices.length)].id)
				break
			case 'counter':
				screen = respond(c, 0)
				break
			case 'who':
				screen = respond(c, c.members[0].code)
				break
			case 'play': {
				seen.push(screen.scenario)
				const alive = c.members.filter((m) => !m.killed && !m.insane)
				assert.ok(alive.length, 'everyone is dead')
				let g: Game = newGame({
					scenario: screen.scenario,
					investigators: alive.map((m) => ({ code: m.code, deck: [...decks[m.code], ...m.cards], physical: m.physical, mental: m.mental })),
					difficulty: c.difficulty,
					seed: seed * 100 + seen.length,
					bag: c.bag,
					campaign: campaignCtx(c),
				})
				let moves = 0
				while (!g.over && moves < 6000) {
					assert.ok(g.prompt, `${screen.scenario}: stuck`)
					g = apply(g, botMove(g, r))
					moves++
				}
				assert.ok(g.over, `${screen.scenario} did not finish`)
				finishScenario(c, g)
				screen = advance(c)
				break
			}
		}
	}
	return { c, seen, screen }
}

test('a whole campaign runs from the prologue to the end', () => {
	for (const [seed, players] of [
		[1, 1],
		[2, 2],
		[3, 3],
		[4, 4],
	]) {
		const { c, seen, screen } = playCampaign(seed, players)
		assert.equal(screen.kind, 'end', `seed ${seed}: campaign stopped at ${JSON.stringify(screen).slice(0, 200)}`)
		assert.ok(seen[0] === 'the_pit_of_despair', 'starts with the Pit')
		assert.ok(seen.length >= 2 || c.data.result === 'lose', `seed ${seed}: only played ${seen.join(', ')}`)
		assert.ok(c.bag.length > 10)
	}
})

test('the campaign log feeds the next scenario', () => {
	const c = newCampaign({ id: 't', difficulty: 'easy', members: [{ code: INVESTIGATORS[0].code, deck: null }], lead: 0 })
	advance(c)
	assert.ok(c.log.possible_suspects?.burnham, 'suspects are listed at the start')
	const ctx = campaignCtx(c)
	assert.ok(ctx.has.includes('possible_hideouts.innsmouth_jail'))
})
