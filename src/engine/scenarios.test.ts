// Targeted checks of each scenario's main mechanics.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import { apply, connected, locByCode, newGame, weaknessPool, barriersBetween, canMoveTo, type Game, type Intent } from './engine'
import { SUSPECTS, HIDEOUTS } from './scenarios/elina'

const rex = INVESTIGATORS.find((c) => c.name === 'Rex Murphy')!
const agnes = INVESTIGATORS.find((c) => c.name === 'Agnes Baker')!
function game(scenario: string, n = 1, campaign?: Game['campaign']): Game {
	const invs = [rex, agnes].slice(0, n)
	let g = newGame({ scenario, investigators: invs.map((c, k) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[k], 3) })), difficulty: 'standard', seed: 5, campaign })
	for (let k = 0; k < n; k++) g = apply(g, { t: 'mulligan', uids: [] })
	return g
}
/** Answer prompts until it's someone's turn again (notices, results...). */
function settle(g: Game, pick: (g: Game) => Intent | null = () => null): Game {
	for (let n = 0; n < 200 && g.prompt && g.prompt.kind !== 'turn' && !g.over; n++) {
		const p = g.prompt
		const mine = pick(g)
		let it: Intent
		if (mine) it = mine
		else if (p.kind === 'notice' || p.kind === 'manual' || p.kind === 'result') it = { t: 'continue' }
		else if (p.kind === 'commit') it = { t: 'reveal' }
		else if (p.kind === 'choose') it = { t: 'choose', id: p.options.find((o) => !o.disabled)?.id ?? 'skip' }
		else if (p.kind === 'pickInv') it = { t: 'pickInv', inv: p.options[0] }
		else if (p.kind === 'assign') it = { t: 'assign', target: 'inv', kind: p.damage > 0 ? 'damage' : 'horror' }
		else if (p.kind === 'pickHand') it = { t: 'pickHand', uids: g.invs[p.inv].hand.slice(0, p.count).map((c) => c.uid) }
		else break
		const next = apply(g, it)
		if (next === g) break
		g = next
	}
	return g
}

test('Elina Harper: a correct accusation opens the rescue', () => {
	let g = game('the_vanishing_of_elina_harper')
	assert.equal(g.sd.leads.length, 10)
	assert.ok(SUSPECTS[g.sd.kidnapper] && HIDEOUTS[g.sd.hideout])
	// make the accusation right away
	g = apply(g, { t: 'tool', inv: 0, what: 'doom', delta: 0 })
	g = structuredClone(g)
	g.steps.unshift({ k: 'advanceAct' })
	g.prompt = null
	g = apply({ ...g, prompt: { kind: 'notice', title: '', style: 'phase' } }, { t: 'continue' })
	g = settle(g, (x) => {
		const p = x.prompt!
		if (p.kind === 'choose' && p.then === 'elina:accuseSuspect') return { t: 'choose', id: x.sd.kidnapper }
		if (p.kind === 'choose' && p.then === 'elina:accuseHideout') return { t: 'choose', id: x.sd.hideout }
		return null
	})
	assert.equal(g.act.stage, 2)
	assert.equal(g.agenda.stage, 3)
	const hide = locByCode(g, g.sd.hideout)!
	assert.ok(hide, 'the hideout is in play')
	assert.ok(g.enemies.some((e) => e.code === g.sd.kidnapper && e.loc === hide.id), 'the kidnapper waits there')
	assert.ok(!g.enemies.some((e) => e.code === '07062b'), 'no Angry Mob for a correct accusation')
})

test('In Too Deep: barriers block movement and the act removes them', () => {
	let g = game('in_too_deep')
	const coast = locByCode(g, '07143')!
	const slums = locByCode(g, '07131')!
	assert.ok(connected(g, coast.id).includes(slums.id))
	assert.equal(barriersBetween(g, coast.id, slums.id), 2)
	assert.ok(!canMoveTo(g, g.invs[0], coast, slums))
	g.invs[0].clues = 2
	g = apply(g, { t: 'loc', loc: coast.id, what: 'act' })
	g = settle(g, (x) => (x.prompt?.kind === 'choose' && x.prompt.then === 'deep:remove' ? { t: 'choose', id: slums.id } : null))
	assert.equal(barriersBetween(g, coast.id, slums.id), 1)
	assert.equal(g.invs[0].clues, 0)
})

test('In Too Deep: resigning at the Railroad Station reaches Resolution 1', () => {
	let g = game('in_too_deep')
	const rr = locByCode(g, '07142')!
	g = apply(g, { t: 'toolMove', inv: 0, loc: rr.id })
	g = settle(g)
	g = apply(g, { t: 'loc', loc: rr.id, what: 'resign' })
	g = settle(g)
	assert.equal(g.over?.resolution, 'R1')
	assert.ok(g.over?.effects?.some((e) => e.id === 'made_it_safely_to_their_vehicles'))
})

test('Devil Reef: the Fishing Vessel sails to an island and reveals it', () => {
	let g = game('devil_reef')
	assert.equal(g.invs[0].vehicle, 'V1')
	const churn = locByCode(g, '07168')!
	const islands = connected(g, churn.id)
	assert.equal(islands.length, 5)
	g = apply(g, { t: 'loc', loc: churn.id, what: 'sail' })
	g = settle(g, (x) => (x.prompt?.kind === 'choose' && x.prompt.then === 'reef:sail' ? { t: 'choose', id: islands[0] } : null))
	const island = g.locs.find((l) => l.id === islands[0])!
	assert.equal(g.invs[0].loc, island.id)
	assert.ok(island.revealed)
	assert.ok(g.locs.length > 6, 'Tidal Tunnels emerged around the island')
})

test('Horror in High Gear: the road grows ahead of the cars', () => {
	const g = game('horror_in_high_gear', 2)
	assert.equal(g.vehicles.length, 1)
	assert.ok(g.invs.every((i) => i.vehicle === 'V1'))
	const front = Math.max(...g.locs.map((l) => l.x))
	assert.ok(front >= 3, 'the revealed front location spawned the road ahead')
})

test('A Light in the Fog: Taken Captive sends you to the Holding Cells', () => {
	let g = game('a_light_in_the_fog')
	g = structuredClone(g)
	g.steps.unshift({ k: 'fog:captive', inv: 0 })
	g = apply({ ...g, prompt: { kind: 'notice', title: '', style: 'phase' } }, { t: 'continue' })
	g = settle(g)
	assert.ok(g.invs[0].captured)
	assert.equal(locByCode(g, '07252b')?.id, g.invs[0].loc)
})

test('The Lair of Dagon: memories decide the blessings in the chaos bag', () => {
	const g = game('the_lair_of_dagon')
	assert.equal(g.bag.filter((t) => t === 'bless').length, 5)
	const third = locByCode(g, '07289')!
	const foul = locByCode(g, '07286')!
	assert.ok(!canMoveTo(g, g.invs[0], foul, third), 'the third floor starts locked')
})

test('Into the Maelstrom: the four keys and the Gateway open the city', () => {
	let g = game('into_the_maelstrom', 1, {
		has: ['campaign_notes.possess_the_key_to_yhanthlei', 'campaign_notes.possess_a_map_of_yhanthlei', 'campaign_notes.guardian_of_yhanthlei_is_dispatched', 'campaign_notes.gateway_to_yhanthlei_recognizes_you_as_its_rightful_keeper', 'campaign_notes.dagon_has_awakened'],
		crossed: [],
		counts: {},
	})
	assert.deepEqual([...g.invs[0].keys].sort(), ['blue', 'green', 'red', 'yellow'])
	g = apply(g, { t: 'advanceAct' })
	g = settle(g)
	assert.equal(g.act.stage, 2)
	assert.ok(g.enemies.some((e) => e.code === '07331a'), 'Hydra slumbers')
	assert.ok(g.enemies.some((e) => e.code === '07330b'), 'Dagon is awake')
	assert.ok(locByCode(g, '07328') && locByCode(g, '07329'))
})
