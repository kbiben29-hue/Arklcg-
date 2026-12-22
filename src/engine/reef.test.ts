// Devil Reef (The Innsmouth Conspiracy, Scenario IV): Churning Waters and the islands, the Fishing Vessel, caves that
// grow out of each island, the keys of Y'ha-nthlei and Flashbacks IX–XI, the Terror, the encounter cards, the chaos
// tokens and the campaign log.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import {
	aboard,
	agendaCard,
	apply,
	assetSlots,
	connected,
	enemyHp,
	floodFor,
	isAloof,
	locAbilities,
	newGame,
	PIT,
	REEF,
	REEF_AT,
	REEF_CHURNING,
	REEF_GROW,
	REEF_GROW_OLD,
	reefMoveCost,
	settleReef,
	skillValue,
	tokenValue,
	weaknessPool,
	type Game,
	type Key,
	type Step,
} from './engine'
import { botMove } from './bot'

function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}
const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
function fresh(o: { players?: number; seed?: number; flags?: string[]; memories?: string[]; difficulty?: 'easy' | 'standard' | 'hard' | 'expert' } = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[0], 1) })),
		difficulty: o.difficulty ?? 'standard',
		seed: o.seed ?? 5,
		scenario: 'devil_reef',
		tic: { memories: o.memories ?? [], flags: o.flags ?? [] },
	})
}
function toTurn(g: Game): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && n++ < 100) {
		if (g.prompt.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else if (g.prompt.kind === 'pickInv') g = apply(g, { t: 'pickInv', inv: g.prompt.options[0] })
		else if (g.prompt.kind === 'choose') g = apply(g, { t: 'choose', id: g.prompt.options[0].id })
		else if (g.prompt.kind === 'notice' || g.prompt.kind === 'manual' || g.prompt.kind === 'result') g = apply(g, { t: 'continue' })
		else break
	}
	return g
}
const mk = (o: Parameters<typeof fresh>[0] = {}) => toTurn(fresh(o))
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code)!
function step(g: Game, s: Step): Game {
	const x = structuredClone(g)
	x.prompt = null
	x.steps.unshift(s)
	return apply(x, { t: 'tool', inv: 0, what: 'action', delta: 0 })
}
function settle(g: Game, pass = true): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && g.prompt.kind !== 'choose' && !g.over && n++ < 60) {
		if (g.prompt.kind === 'commit') {
			const x = structuredClone(g)
			x.test!.bonus += pass ? 20 : -20
			g = apply(x, { t: 'reveal' })
		} else g = apply(g, { t: 'continue' })
	}
	return g
}
/** Reveal an island (its caves grow) and put investigator k there, out of the vessel. */
function land(g: Game, code: string, k = 0): Game {
	g = structuredClone(g)
	const l = at(g, code)
	g = step(g, { k: 'revealLoc', loc: l.id })
	g = settle(g)
	g = structuredClone(g)
	g.reef!.aboard = g.reef!.aboard.filter((x) => x !== k)
	g.invs[k].loc = at(g, code).id
	return g
}
function put(g: Game, id: string, k = 0): Game {
	g = structuredClone(g)
	g.reef!.aboard = g.reef!.aboard.filter((x) => x !== k)
	g.invs[k].loc = id
	return g
}
const neighbourCodes = (g: Game, code: string) => connected(g, at(g, code).id).map((id) => g.locs.find((l) => l.id === id)!.code)

test('setup: Churning Waters fully flooded with the Fishing Vessel, five unrevealed islands, 33 encounter cards', () => {
	const g = mk({ players: 2 })
	const cw = at(g, REEF.churning)
	assert.ok(cw.revealed && cw.flood === 2)
	assert.deepEqual([cw.x, cw.y], REEF_CHURNING)
	assert.equal(g.locs.length, 6)
	for (const c of [REEF.lonely, REEF.cove, REEF.waveworn, REEF.salt, REEF.black]) assert.ok(!at(g, c).revealed)
	assert.equal(g.reef!.vessel, cw.id)
	assert.ok(g.invs.every((i) => i.loc === cw.id && aboard(g, i)))
	assert.equal(g.tidal!.length, 8)
	assert.equal(g.reef!.depthsAside.length, 3)
	assert.deepEqual(new Set(g.reef!.depthsAside.map((c) => c.slice(0, 5))), new Set(['07175', '07176', '07177']))
	assert.deepEqual(g.keysAside.up, ['purple', 'white', 'black'])
	assert.equal(g.keysAside.down.length, 4)
	assert.equal(g.encDeck.length + g.encDiscard.length, 33)
	assert.ok(![...g.encDeck, ...g.encDiscard].some((c) => c === REEF.terrorV1 || c === REEF.terrorV2))
	assert.equal(agendaCard(g).code, REEF.agendaV2, 'v. II without the memory')
	assert.equal(agendaCard(mk({ memories: ['a battle with a horrifying devil'] })).code, REEF.agendaV1)
})

test('Thomas Dawson: in an opening hand when the mission succeeded, else shuffled into a deck; Elina Harper sits out', () => {
	const ok = mk({ flags: ['mission_succeeded'] })
	assert.ok(ok.invs[0].hand.some((c) => c.code === '07082'))
	const no = mk()
	assert.ok(!no.invs[0].hand.some((c) => c.code === '07082') || no.invs[0].deck.some((c) => c.code === '07082'))
	assert.ok([...no.invs[0].deck, ...no.invs[0].hand].some((c) => c.code === '07082'))
	const inv = INVESTIGATORS.find((c) => c.name === 'Roland Banks')!
	const g = newGame({ investigators: [{ code: inv.code, deck: [...starterDeck(inv, weaknessPool()[0], 1), '07083'] }], difficulty: 'standard', seed: 3, scenario: 'devil_reef', tic: { memories: [], flags: [] } })
	assert.ok(![...g.invs[0].deck, ...g.invs[0].hand].some((c) => c.code === '07083'))
})

test('islands connect by their icons (Churning Waters, then a ring once revealed); caves grow out of each one', () => {
	let g = mk()
	assert.equal(neighbourCodes(g, REEF.churning).length, 5)
	assert.deepEqual(neighbourCodes(g, REEF.lonely), [REEF.churning], 'unrevealed: only Churning Waters')
	g = land(g, REEF.lonely)
	assert.ok(!neighbourCodes(g, REEF.lonely).includes(REEF.black), 'Black Reef still unrevealed')
	g = land(g, REEF.black)
	assert.ok(neighbourCodes(g, REEF.lonely).includes(REEF.black) && neighbourCodes(g, REEF.black).includes(REEF.lonely))
	assert.equal(reefMoveCost(g, g.invs[0], at(g, REEF.lonely).id), 3, 'swimming island to island')
	g = land(g, REEF.lonely)
	assert.equal(g.locs.length, 11, 'Lonely Isle: 2 Tidal Tunnels; Black Reef: 2 tunnels + 1 depths')
	const caves = neighbourCodes(g, REEF.lonely).filter((c) => c !== REEF.churning && c !== REEF.black)
	assert.equal(caves.length, 2)
	assert.equal(at(g, REEF.black).flood, 1)
	const depths = g.locs.find((l) => l.code.startsWith('0717') && ['5', '6', '7'].includes(l.code[4]))!
	assert.equal(connected(g, depths.id).length, 2, 'the depths touch both tunnels')
	assert.ok(!connected(g, depths.id).includes(at(g, REEF.black).id))
	// clusters never touch: no cave connects to another island's caves or to Churning Waters
	g = land(g, REEF.waveworn)
	g = land(g, REEF.cove)
	g = land(g, REEF.salt)
	assert.equal(g.locs.length, 6 + 8 + 3)
	assert.equal(g.tidal!.length, 0)
	assert.equal(g.reef!.depthsAside.length, 0)
	assert.equal(at(g, REEF.ruinsA)?.flood ?? at(g, REEF.ruinsB)?.flood ?? 2, 0, 'unrevealed depths are not flooded yet')
	const islands = g.locs.filter((x) => ['07169', '07170', '07171', '07172', '07173'].includes(x.code))
	const size = islands.map((isl) => {
		const cluster = new Set([isl.id])
		for (const id of cluster) for (const n of connected(g, id)) if (n !== at(g, REEF.churning).id && !islands.some((x) => x.id === n)) cluster.add(n)
		return [isl.code, cluster.size]
	})
	assert.deepEqual(Object.fromEntries(size), { '07169': 3, '07170': 3, '07171': 4, '07172': 2, '07173': 4 })
})

/** What each revealed island prints at its bottom edge besides Churning Waters, card by card (not derived from ISLAND_LINKS). */
const PRINTED: Record<string, string[]> = {
	[REEF.lonely]: [REEF.black, REEF.salt],
	[REEF.cove]: [REEF.salt, REEF.waveworn],
	[REEF.waveworn]: [REEF.black, REEF.cove],
	[REEF.salt]: [REEF.cove, REEF.lonely],
	[REEF.black]: [REEF.lonely, REEF.waveworn],
}
const ISLES = Object.keys(PRINTED)
const permutations = (a: string[]): string[][] => (a.length < 2 ? [a] : a.flatMap((x, k) => permutations([...a.slice(0, k), ...a.slice(k + 1)]).map((r) => [x, ...r])))
/** No two tiles share room, no connection crosses another or runs over a third tile (a tile fills about 0.8 × 0.9 of its space). */
function clean(g: Game, what: string) {
	const ls = g.locs
	const edges = ls.flatMap((a) => connected(g, a.id).filter((id) => id > a.id).map((id) => [a, ls.find((l) => l.id === id)!] as const))
	type P = { x: number; y: number }
	const side = (a: P, b: P, c: P) => Math.sign(Math.round(((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) * 1e6))
	for (const a of ls) for (const b of ls) if (a !== b) assert.ok(Math.abs(a.x - b.x) > 0.95 || Math.abs(a.y - b.y) > 0.95, `${what}: ${a.code} on ${b.code}`)
	for (const [a, b] of edges) {
		for (const c of ls) {
			if (c === a || c === b) continue
			for (let t = 0; t <= 1; t += 0.01) assert.ok(Math.abs(a.x + (b.x - a.x) * t - c.x) > 0.4 || Math.abs(a.y + (b.y - a.y) * t - c.y) > 0.45, `${what}: ${a.code}–${b.code} runs over ${c.code}`)
		}
		for (const [c, d] of edges) {
			if (new Set([a, b, c, d]).size < 4) continue
			assert.ok(!(side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)), `${what}: ${a.code}–${b.code} crosses ${c.code}–${d.code}`)
		}
	}
}

test('the islands link by the symbols printed on the cards, the same from both sides', () => {
	let g = mk()
	for (const c of ISLES) g = land(g, c)
	for (const [c, to] of Object.entries(PRINTED)) {
		assert.deepEqual(neighbourCodes(g, c).filter((x) => ISLES.includes(x)).sort(), [...to].sort(), c)
		assert.ok(neighbourCodes(g, c).includes(REEF.churning))
		for (const o of to) assert.ok(PRINTED[o].includes(c))
	}
})

test('the map stays clean after every reveal, in any order: no line crosses another or runs over a location', () => {
	permutations(ISLES).forEach((order, k) => {
		let g = mk({ seed: 1 + k })
		clean(g, 'setup')
		for (const c of order) {
			g = land(g, c)
			assert.deepEqual([at(g, c).x, at(g, c).y], REEF_AT[c])
			clean(g, order.join())
		}
		assert.equal(g.locs.length, 17)
	})
})

test('the facedown islands are dealt into the places at random: a place doesn’t tell which island it is', () => {
	const seen = new Set<string>()
	for (let seed = 1; seed <= 40; seed++) {
		const g = mk({ seed })
		const l = at(g, REEF.lonely)
		seen.add(`${l.x},${l.y}`)
	}
	assert.equal(seen.size, 5)
})

test('a game saved on the old Devil Reef map: the tiles move, nothing else changes, and it plays on', () => {
	const SPOTS: [number, number][] = [[1, 0], [4.4, 0], [7.8, 0], [1, 2.6], [7.8, 2.6]]
	const r1 = (v: number) => Math.round(v * 10) / 10
	const bare = (g: Game) => ({ ...g, locs: g.locs.map((l) => ({ ...l, x: 0, y: 0 })) })
	for (let shown = 0; shown <= 5; shown++) {
		for (const order of permutations(ISLES).filter((_, k) => k % 11 === 0)) {
			// the same game on the new map, then put back as the old one drew it
			let now = mk({ players: 2, seed: 7 })
			for (const c of order.slice(0, shown)) now = land(now, c)
			const old = structuredClone(now)
			const place: Record<string, [number, number]> = Object.fromEntries(order.map((c, k) => [c, SPOTS[(k * 2 + shown) % 5]]))
			const links = (g: Game) => g.locs.map((l) => [...connected(g, l.id)].sort())
			for (const l of old.locs) if (l.code === REEF.churning) [l.x, l.y] = [4.4, 2.3]
			for (const c of ISLES) {
				const isl = at(old, c)
				const [x, y] = place[c]
				if (isl.revealed) {
					const caves = now.locs.filter((l) => l !== at(now, c) && !ISLES.includes(l.code) && l.code !== REEF.churning)
					const nt = [...REEF_GROW[c].t, ...REEF_GROW[c].d]
					;[...REEF_GROW_OLD[c].t, ...REEF_GROW_OLD[c].d].forEach(([dx, dy], k) => {
						const cave = caves.find((l) => r1(l.x) === r1(REEF_AT[c][0] + nt[k][0]) && r1(l.y) === r1(REEF_AT[c][1] + nt[k][1]))!
						const o = old.locs.find((l) => l.id === cave.id)!
						;[o.x, o.y] = [r1(x + dx), r1(y + dy)]
					})
				}
				;[isl.x, isl.y] = [x, y]
			}
			assert.deepEqual(links(old), links(now), 'the same places touched on the old map')
			const g = settleReef(structuredClone(old))
			assert.deepEqual(bare(g), bare(old))
			assert.deepEqual(links(g), links(old))
			clean(g, `old map, ${shown} revealed`)
			assert.deepEqual(settleReef(structuredClone(g)), g, 'loading it again changes nothing')
			const r = rand(5)
			let h = g
			let n = 0
			while (!h.over && n++ < 8000) h = apply(h, botMove(h, r))
			assert.ok(h.over)
		}
	}
})

test('the Fishing Vessel: sail with everyone aboard; enter and leave once per round; aboard counts as unflooded', () => {
	let g = mk({ players: 2 })
	const cw = at(g, REEF.churning)
	assert.equal(floodFor(g, g.invs[0]), 0)
	assert.equal(reefMoveCost(g, g.invs[0], at(g, REEF.salt).id), null, 'no moving on your own in the vessel')
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'sail'))
	g = apply(g, { t: 'loc', loc: cw.id, what: 'sail' })
	assert.equal(g.prompt?.kind, 'choose')
	g = settle(apply(g, { t: 'choose', id: at(g, REEF.salt).id }))
	assert.equal(g.reef!.vessel, at(g, REEF.salt).id)
	assert.ok(g.invs.every((i) => i.loc === at(g, REEF.salt).id), 'everyone aboard sails along')
	assert.ok(at(g, REEF.salt).revealed && at(g, REEF.salt).flood === 1)
	g = toTurn(g)
	g = apply(g, { t: 'loc', loc: g.invs[g.active ?? 0].loc!, what: 'leave' })
	const k = g.invs.findIndex((i) => !aboard(g, i))
	assert.ok(k >= 0)
	assert.ok(!locAbilities(g, g.invs[k]).some((a) => a.what === 'board'), 'once per round')
	assert.equal(floodFor(g, g.invs[k]), 1)
})

test('swimming between Ocean locations costs 2 more actions; caves cost 1', () => {
	let g = mk()
	g = land(g, REEF.lonely)
	const cave = neighbourCodes(g, REEF.lonely).find((c) => c !== REEF.churning)!
	assert.equal(reefMoveCost(g, g.invs[0], at(g, REEF.churning).id), 3)
	assert.equal(reefMoveCost(g, g.invs[0], at(g, cave).id), 1)
	g = apply(g, { t: 'move', loc: at(g, REEF.churning).id })
	assert.equal(g.invs[0].actions, 0)
	assert.equal(g.invs[0].loc, at(g, REEF.churning).id)
})

test('the struggle for air: beginning a turn in fully flooded water outside the vessel', () => {
	let g = mk()
	g = put(g, at(g, REEF.churning).id)
	g = step(g, { k: 'turnStart', inv: 0 })
	assert.ok(g.invs[0].gasping)
	const saved = settle(apply(structuredClone(g), { t: 'loc', loc: at(g, REEF.churning).id, what: 'board' }))
	assert.ok(saved.invs[0].breathed, 'getting into the vessel counts')
	g = settle(apply(g, { t: 'endTurn' }))
	assert.ok(g.log.some((l) => /runs out of air/.test(l)))
})

test('keys: Tidal Pools and Bootlegger’s Hideaways hold the facedown keys; the depths hold purple, white and black', () => {
	let g = mk()
	g = structuredClone(g)
	g.tidal = [PIT.tidalPool, REEF.bootA, PIT.underwaterCavern, PIT.undergroundRiver, PIT.tidalPool, REEF.bootB, PIT.underwaterCavern, PIT.undergroundRiver]
	g = land(g, REEF.lonely)
	const pool = at(g, PIT.tidalPool)
	g = step(g, { k: 'revealLoc', loc: pool.id })
	g = settle(g)
	assert.deepEqual(at(g, PIT.tidalPool).keys, ['?'])
	const depthCode = g.reef!.depthsAside[0]
	g = land(g, REEF.cove)
	const dl = at(g, depthCode)
	g = settle(step(g, { k: 'revealLoc', loc: dl.id }))
	const want = depthCode.startsWith('07175') ? 'purple' : depthCode.startsWith('07176') ? 'white' : 'black'
	assert.deepEqual(at(g, depthCode).keys, [want])
	// keys at Y'ha-nthlei cannot be simply taken
	g = put(g, at(g, depthCode).id)
	at(g, depthCode).clues = 0
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'keys'))
})

test('claiming a key of Y’ha-nthlei: both keys, clues per investigator as a group → Flashback and its relic', () => {
	let g = mk()
	g = structuredClone(g)
	g.reef!.depthsAside = [REEF.grottoA, REEF.ruinsB, REEF.templeA]
	g = land(g, REEF.cove)
	const grotto = at(g, REEF.grottoA)
	g = settle(step(g, { k: 'revealLoc', loc: grotto.id }))
	g = put(g, at(g, REEF.grottoA).id)
	assert.equal(at(g, REEF.grottoA).flood, 1)
	g.invs[0].keys = ['red'] as Key[]
	g.invs[0].clues = 5
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'claim'), 'needs blue too')
	g.invs[0].keys = ['red', 'blue'] as Key[]
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'claim'))
	g = apply(g, { t: 'loc', loc: at(g, REEF.grottoA).id, what: 'claim' })
	g = settle(g)
	assert.ok(g.invs[0].keys.includes('purple'))
	assert.equal(g.invs[0].clues, 3)
	assert.ok(g.reef!.relics.includes('purple'))
	assert.ok(g.reef!.memories.includes('discovery of a strange idol'))
})

test('the act: controlling the purple, white and black keys ends the scenario (→R1), keys kept', () => {
	let g = mk()
	g = structuredClone(g)
	g.invs[0].keys = ['purple', 'white'] as Key[]
	g.locs[0].keys = []
	const cw = at(g, REEF.churning)
	cw.keys = ['black']
	cw.hiddenKeys = ['black']
	g = put(g, cw.id)
	g = settle(apply(g, { t: 'loc', loc: cw.id, what: 'keys' }))
	assert.ok(g.over)
	assert.deepEqual(g.over!.chain, ['R1'])
	for (const k of ['purple', 'white', 'black']) assert.ok(g.over!.log!.includes(`#${k}_key_kept`))
	assert.ok(g.over!.log!.includes('#terror_of_devil_reef_is_still_alive'))
})

test('resigning at Churning Waters: everyone aboard goes, their keys go on the act; the rest fend for themselves', () => {
	let g = mk({ players: 2 })
	g = structuredClone(g)
	g.invs[0].keys = ['white', 'red'] as Key[]
	g.reef!.aboard = [0]
	const cw = at(g, REEF.churning)
	g = settle(apply(g, { t: 'loc', loc: cw.id, what: 'resign' }))
	assert.ok(g.invs[0].resigned && !g.invs[1].resigned)
	assert.deepEqual(g.reef!.actKeys, ['white'])
	assert.equal(g.reef!.vessel, null)
	assert.ok(!g.over)
	g = structuredClone(g)
	g.invs[1].damage = 99
	g = settle(step(g, { k: 'checkDefeat' }))
	assert.ok(g.over)
	assert.deepEqual(g.over!.chain, ['no_resolution', 'R1'])
	assert.ok(g.over!.log!.includes('#white_key_kept'))
	assert.ok(!g.over!.log!.includes('#purple_key_kept'))
})

test('agenda 1 flips into The Terror of Devil Reef at the vessel; agenda 2 → R1, the tide has grown stronger', () => {
	let g = mk({ players: 2, memories: ['a battle with a horrifying devil'] })
	g = structuredClone(g)
	g.agenda.doom = 9
	g = settle(step(g, { k: 'checkDoom' }))
	const t = g.enemies.find((e) => e.code === REEF.terrorV1)!
	assert.ok(t && t.loc === g.reef!.vessel)
	assert.equal(enemyHp(g, t), 12)
	assert.equal(g.agenda.stage, 2)
	g = structuredClone(g)
	g.agenda.doom = 9
	g = settle(step(g, { k: 'checkDoom' }))
	assert.ok(g.over)
	assert.ok(g.over!.log!.includes('#tide_has_grown_stronger'))
})

test('The Terror cannot enter caves; v. II cannot be defeated (heals and stays down for the round)', () => {
	let g = mk({ players: 1 })
	g = land(g, REEF.lonely)
	const cave = at(g, neighbourCodes(g, REEF.lonely).find((c) => c !== REEF.churning)!)
	g = put(g, cave.id)
	g = structuredClone(g)
	g.enemies.push({ uid: 900, code: REEF.terrorV2, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at(g, REEF.lonely).id, keys: [] })
	g = step(g, { k: 'enemyMoves' })
	assert.equal(g.enemies.find((e) => e.uid === 900)!.loc, at(g, REEF.lonely).id)
	g = put(g, at(g, REEF.lonely).id)
	g = step(g, { k: 'hitEnemy', inv: 0, enemy: 900, n: 10 })
	const e = g.enemies.find((x) => x.uid === 900)!
	assert.ok(e && e.damage === 0 && e.exhausted)
	assert.ok(g.reef!.stalled.includes(900))
})

test('Deep One Predator takes a key when it engages you, and gives everything back when evaded', () => {
	let g = mk()
	g = put(g, at(g, REEF.churning).id)
	g = structuredClone(g)
	g.invs[0].keys = ['red'] as Key[]
	g.invs[0].clues = 0
	g = step(g, { k: 'spawnEngaged', code: REEF.predator, inv: 0 })
	g = settle(g)
	const e = g.enemies.find((x) => x.code === REEF.predator)!
	assert.deepEqual(e.keys, ['red'])
	assert.equal(g.invs[0].keys.length, 0)
	g = step(g, { k: 'evaded', inv: 0, enemy: e.uid })
	assert.deepEqual(g.invs[0].keys, ['red'])
})

test('Hunting Deep One drags you out of the vessel and stops you getting back in', () => {
	let g = mk()
	g = step(g, { k: 'spawnEngaged', code: REEF.hunting, inv: 0 })
	g = settle(g)
	assert.ok(!aboard(g, g.invs[0]))
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'board'))
})

test('Stowaway surges with no one aboard; Dragged Under pulls you out; Malfunction stops the engine', () => {
	let g = mk()
	g = step(g, { k: 'revealEnc', inv: 0, code: REEF.dragged })
	g = settle(g)
	assert.ok(!aboard(g, g.invs[0]))
	assert.ok(g.invs[0].threat.some((t) => t.code === REEF.dragged))
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'board'))
	let h = mk()
	h = put(h, at(h, REEF.churning).id)
	const n = h.encDeck.length
	h = settle(step(h, { k: 'revealEnc', inv: 0, code: REEF.stowaway }))
	assert.ok(h.log.some((l) => /gains surge/.test(l)) || h.encDeck.length < n)
	let m = mk()
	m = settle(step(m, { k: 'revealEnc', inv: 0, code: REEF.malfunction }))
	assert.equal(m.reef!.malfunction, 1)
	assert.ok(!locAbilities(m, m.invs[0]).some((a) => a.what === 'sail'))
	assert.ok(locAbilities(m, m.invs[0]).some((a) => a.what === 'fix'))
})

test('Shapes in the Water gets harder in deeper water (but not in the boat); Lloigor stays aloof while you hold cards', () => {
	let g = mk()
	g = settle(step(g, { k: 'revealEnc', inv: 0, code: REEF.shapes }), true)
	assert.ok(g.log.some((l) => /vs 2/.test(l)), 'in the vessel: 2')
	let h = put(mk(), at(mk(), REEF.churning).id)
	h = settle(step(h, { k: 'revealEnc', inv: 0, code: REEF.shapes }), true)
	assert.ok(h.log.some((l) => /vs 4/.test(l)), 'fully flooded: 4')
	let k = mk()
	k = settle(step(k, { k: 'revealEnc', inv: 0, code: REEF.lloigor }))
	const ll = k.enemies.find((e) => e.code === REEF.lloigor)!
	assert.ok(ll.engaged == null && isAloof(k, ll))
	k = structuredClone(k)
	k.invs[0].hand = []
	assert.ok(!isAloof(k, k.enemies.find((e) => e.code === REEF.lloigor)!))
})

test('chaos tokens: skull counts keys held; tablet hurts out of the vessel; the Headdress helps in flooded places', () => {
	let g = mk()
	g = structuredClone(g)
	g.invs[0].keys = ['red', 'blue'] as Key[]
	assert.equal(tokenValue(g, 'skull', g.invs[0]).v, -2)
	assert.equal(tokenValue(g, 'cultist', g.invs[0]).v, -2)
	assert.equal(tokenValue(g, 'tablet', g.invs[0]).v, -3)
	assert.equal(tokenValue(g, 'elder_thing', g.invs[0]).v, -4)
	g.difficulty = 'hard'
	assert.equal(tokenValue(g, 'skull', g.invs[0]).v, -3)
	g.difficulty = 'standard'
	g = put(g, at(g, REEF.churning).id)
	const base = skillValue(g, g.invs[0], 'i', 'investigate')
	g.invs[0].keys = ['black'] as Key[]
	g.reef!.relics = ['black']
	assert.equal(skillValue(g, g.invs[0], 'i', 'investigate'), base + 1)
})

test('the bot plays whole games to the end (1–4 players)', () => {
	for (let seed = 1; seed <= 5; seed++)
		for (const players of [1, 2, 3, 4]) {
			let g = fresh({ players, seed: seed * 13 + players, flags: seed % 2 ? ['mission_succeeded'] : [], memories: seed % 3 ? ['a battle with a horrifying devil'] : [], difficulty: (['easy', 'standard', 'hard', 'expert'] as const)[seed % 4] })
			const r = rand(seed * 37 + players)
			let n = 0
			while (!g.over && n++ < 12000) g = apply(g, botMove(g, r))
			assert.ok(g.over, `${players} players, seed ${seed}: the game ends (${n} moves, round ${g.round})`)
			assert.equal(g.over!.resolution, 'R1')
		}
})

/** Give investigator k the purple key and the Waveworn Idol on it. */
function withIdol(g: Game, k = 0): Game {
	g = structuredClone(g)
	g.invs[k].keys.push('purple')
	g.reef!.relics.push('purple')
	return g
}
test('the Waveworn Idol outside your turn: 1 action now, then the game goes on where it was', () => {
	let g = withIdol(land(mk({ players: 2 }), REEF.salt))
	g.phase = 'mythos'
	g.active = null
	g.invs[0].actions = 3
	const cards = g.invs[0].hand.length
	const res = g.invs[1].resources
	g.prompt = null
	g.steps = [{ k: 'idolAsk', inv: 0 } as Step, { k: 'gain', inv: 1, n: 1 } as Step]
	g = apply(g, { t: 'tool', inv: 0, what: 'action', delta: 0 })
	assert.equal(g.prompt?.kind, 'choose')
	g = apply(g, { t: 'choose', id: 'act' })
	assert.equal(g.prompt?.kind, 'turn')
	assert.equal(g.invs[0].actions, 1)
	assert.equal(g.invs[1].resources, res, 'the rest waits')
	assert.equal(JSON.stringify(apply(JSON.parse(JSON.stringify(g)), { t: 'draw' })), JSON.stringify(apply(g, { t: 'draw' })), 'can be saved in between')
	g = apply(g, { t: 'draw' })
	assert.equal(g.invs[0].hand.length, cards + 1)
	assert.equal(g.outOfTurn, undefined)
	assert.equal(g.invs[0].actions, 3, 'it does not count toward your actions')
	assert.equal(g.invs[1].resources, res + 1)
	assert.equal(g.phase, 'mythos')
	assert.ok(g.reef!.used.includes('idol@round'))
})
test('the Waveworn Idol can be left alone, or its action skipped', () => {
	const g0 = withIdol(land(mk(), REEF.salt))
	g0.phase = 'enemy'
	g0.active = null
	const ask = step(g0, { k: 'idolAsk', inv: 0 } as Step)
	assert.equal(ask.prompt?.kind, 'choose')
	const no = apply(ask, { t: 'choose', id: 'skip' })
	assert.ok(!no.reef!.used.includes('idol@round'))
	const yes = apply(apply(ask, { t: 'choose', id: 'act' }), { t: 'endTurn' })
	assert.equal(yes.outOfTurn, undefined)
	assert.equal(yes.invs[0].turnDone, g0.invs[0].turnDone, 'no turn was ended')
})
test('a card that moves you between Ocean locations also costs the 2 actions', () => {
	const g = structuredClone(put(land(mk(), REEF.salt), ''))
	const salt = at(g, REEF.salt)
	const churn = at(g, REEF.churning)
	g.invs[0].loc = salt.id
	g.invs[0].actions = 1
	const move = { k: 'eff', inv: 0, eff: { k: 'move' }, src: '01088' } as never as Step
	const poor = step(g, move)
	const p1 = poor.prompt
	assert.ok(p1?.kind !== 'choose' || !p1.options.some((o) => o.id === churn.id), 'not with 1 action')
	g.invs[0].actions = 2
	let rich = step(g, move)
	assert.ok(rich.prompt?.kind === 'choose' && rich.prompt.options.some((o) => o.id === churn.id))
	rich = settle(apply(rich, { t: 'choose', id: churn.id }))
	assert.equal(rich.invs[0].loc, churn.id)
	assert.equal(rich.invs[0].actions, 0)
	const boat = structuredClone(g)
	boat.reef!.aboard = [0]
	assert.notEqual(step(boat, move).prompt?.kind, 'choose', 'not on your own in the vessel')
})
test('Thomas Dawson takes the ally slot here; keys (and the relic on them) can be handed over', () => {
	let g = withIdol(land(mk({ players: 2 }), REEF.salt))
	assert.deepEqual(assetSlots(g, '07082'), ['ally'])
	g = put(g, at(g, REEF.salt).id, 1)
	g.active = 0
	g.phase = 'investigation'
	g.invs[0].actions = 2
	g.prompt = { kind: 'turn', inv: 0 }
	g = settle(apply(g, { t: 'loc', loc: at(g, REEF.salt).id, what: 'give' }))
	assert.equal(g.prompt?.kind, 'choose')
	g = settle(apply(g, { t: 'choose', id: '1:purple' }))
	assert.deepEqual([g.invs[0].keys, g.invs[1].keys], [[], ['purple']])
	assert.equal(g.invs[0].actions, 1)
})
