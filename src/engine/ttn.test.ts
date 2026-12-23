// Traces to Nowhere (side story): the Leads deck, the Witnesses and Suspects, codex A–J, the sealed tokens and acts,
// abductions and rescues, the Abductor, Interlude: The Culprit, the Otherworld and the Dimensional Shambler, the
// chaos tokens and the resolutions.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INVESTIGATORS, PCARDS } from '../data/data'
import { starterDeck } from '../data/decks'
import {
	abductedAll,
	actCard,
	agendaCard,
	apply,
	blackjackTotal,
	connected,
	CULPRITS,
	enemyStat,
	locAbilities,
	newGame,
	parleyOptions,
	playable,
	shroud,
	tokenValue,
	TRACES,
	TRACES_AT,
	TRACES_AT_OLD,
	TRACES_WITNESSES,
	tracesLocked,
	weaknessPool,
	type Game,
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
const deckOf = (k: number) => starterDeck(INVESTIGATORS.find((c) => c.name === NAMES[k])!, weaknessPool()[0], 1)
function fresh(o: { players?: number; seed?: number; difficulty?: 'easy' | 'standard' | 'hard' | 'expert' } = {}): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c, k) => ({ code: c.code, deck: deckOf(k) })),
		difficulty: o.difficulty ?? 'standard',
		seed: o.seed ?? 5,
		scenario: 'traces_to_nowhere',
	})
}
function toTurn(g: Game): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && n++ < 100) {
		if (g.prompt.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else if (g.prompt.kind === 'pickInv') g = apply(g, { t: 'pickInv', inv: g.prompt.options[0] })
		else if (g.prompt.kind === 'notice' || g.prompt.kind === 'manual' || g.prompt.kind === 'result') g = apply(g, { t: 'continue' })
		else break
	}
	return g
}
const mk = (o: Parameters<typeof fresh>[0] = {}) => toTurn(fresh(o))
const at = (g: Game, code: string) => g.locs.find((l) => l.code === code)!
/** Run a step directly (as the engine would), then play on to the next decision. */
function step(g: Game, s: Step): Game {
	const x = structuredClone(g)
	x.prompt = null
	x.steps.unshift(s)
	return apply(x, { t: 'tool', inv: 0, what: 'action', delta: 0 })
}
/** Answer prompts: tests pass (or fail), notices continue. */
function settle(g: Game, pass = true): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && g.prompt.kind !== 'choose' && g.prompt.kind !== 'assign' && !g.over && n++ < 80) {
		if (g.prompt.kind === 'commit') {
			const x = structuredClone(g)
			x.test!.bonus += pass ? 20 : -20
			g = apply(x, { t: 'reveal' })
		} else g = apply(g, { t: 'continue' })
	}
	return g
}
const edit = (g: Game, f: (x: Game) => void) => {
	const x = structuredClone(g)
	f(x)
	return x
}
/** Put a story asset at a location (as its revelation would). */
const place = (g: Game, code: string, locCode: string) =>
	edit(g, (x) => {
		x.setAside = x.setAside.filter((c) => c !== code)
		x.traces!.story.push({ code, loc: at(x, locCode).id, d: 0, h: 0 })
	})
const moveInv = (g: Game, k: number, locCode: string) => edit(g, (x) => (x.invs[k].loc = at(x, locCode).id))

test('setup: Steer’s Office, the Enforcer, Aziza abducted, the Leads deck and the encounter deck', () => {
	const g = mk({ players: 2 })
	assert.deepEqual(g.locs.map((l) => l.code).sort(), [TRACES.office, TRACES.merchant, TRACES.french, TRACES.church, TRACES.society].sort())
	const office = at(g, TRACES.office)
	assert.ok(office.revealed && office.clues === 2)
	assert.ok(g.invs.every((i) => i.loc === office.id))
	assert.ok(g.locs.filter((l) => l.code !== TRACES.office).every((l) => !l.revealed))
	assert.equal(g.enemies.find((e) => e.code === TRACES.enforcer)?.loc, at(g, TRACES.merchant).id)
	assert.deepEqual(g.traces!.abducted.map((a) => a.code), [TRACES.aziza])
	// 4 Witnesses + 2 encounter cards (3 with 3 or 4 investigators)
	assert.equal(g.traces!.leads.length, 6)
	assert.ok(TRACES_WITNESSES.every((w) => g.traces!.leads.includes(w)))
	assert.equal(mk({ players: 3 }).traces!.leads.length, 7)
	// 28 Traces to Nowhere encounter cards less the Crooked Cops, the culprits and an Enforcer: 23, 2 of them in the leads
	assert.equal(g.encDeck.length + g.encDiscard.length + 2, 23)
	assert.ok(!g.encDeck.includes(TRACES.cops) && !g.encDeck.includes(TRACES.abductor))
	assert.ok(g.setAside.includes(TRACES.abductor) && g.setAside.includes(TRACES.lina) && g.setAside.includes(TRACES.blight))
	assert.equal(agendaCard(g).code, TRACES.agendas[0])
	assert.equal(actCard(g).code, TRACES.acts[0])
	assert.equal(g.campaign, 'ttn')
	assert.equal(g.bag.length, 18)
	// the map: Steer's Office connects to the Merchant District and French Hill
	assert.deepEqual(connected(g, office.id).sort(), [at(g, TRACES.merchant).id, at(g, TRACES.french).id].sort())
})

/** Every connection, as printed on the cards. */
const { office: OFF, merchant: MER, french: FRE, church: CHU, society: SOC, advertiser: ADV, station: STA, club: CLU, funeral: FUN, estate: EST, portal: POR, perch: PER, pit: PIT } = TRACES
const PRINTED: Record<string, string[]> = {
	[OFF]: [MER, FRE],
	[MER]: [OFF, CHU, CLU, STA],
	[FRE]: [OFF, SOC, EST, ADV],
	[CHU]: [MER, SOC, FUN, CLU],
	[SOC]: [FRE, CHU, FUN, EST],
	[STA]: [MER],
	[ADV]: [FRE],
	[CLU]: [MER, CHU],
	[FUN]: [CHU, SOC],
	[EST]: [FRE, SOC],
	[PER]: [POR, PIT],
	[POR]: [PER],
	[PIT]: [PER],
}
/** The whole map in play, brought out by the cards that do it. `old`: a game saved on the layout before this one. */
function wholeMap(old = false): Game {
	let g = mk()
	if (old) g = edit(g, (x) => x.locs.forEach((l) => ([l.x, l.y] = TRACES_AT_OLD[l.code])))
	for (const c of [TRACES.gladys, TRACES.albrecht, TRACES.eugene, TRACES.matilde]) g = settle(step(g, { k: 'revealEnc', inv: 0, code: c }))
	g = place(g, TRACES.yang, OFF)
	g = settle(apply(edit(g, (x) => (x.invs[0].actions = 3)), { t: 'parley', code: TRACES.yang }), true)
	g = moveInv(g, 0, EST)
	g = edit(g, (x) => ((at(x, EST).clues = 0), (at(x, EST).revealed = true), (x.invs[0].actions = 3)))
	g = settle(apply(g, { t: 'loc', loc: at(g, EST).id, what: 'flip' }))
	g = settle(apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'doorHorror' }))
	while (g.prompt?.kind === 'assign') g = settle(apply(g, botMove(g, rand(1))))
	assert.equal(g.locs.length, 13)
	return g
}
const links = (g: Game, code: string) => connected(g, at(g, code).id).map((id) => g.locs.find((l) => l.id === id)!.code).sort()

test('the connections are the ones printed on the cards, both ways and for both versions of the Funeral Home and the Estate', () => {
	let g = wholeMap()
	const swap = (code: string) => (code === EST ? TRACES.door : code)
	assert.equal(Object.values(PRINTED).flat().length, 2 * (13 + 2))
	for (const [a, to] of Object.entries(PRINTED)) {
		assert.deepEqual(links(g, swap(a)), to.map(swap).sort(), a)
		for (const b of to) assert.ok(PRINTED[b].includes(a), `${a} ${b}`)
	}
	g = edit(g, (x) => ((at(x, FUN).code = TRACES.basement), (at(x, TRACES.door).code = EST)))
	const swap2 = (code: string) => (code === FUN ? TRACES.basement : code)
	for (const [a, to] of Object.entries(PRINTED)) assert.deepEqual(links(g, swap2(a)), to.map(swap2).sort(), a)
})

test('the map: every location on its own spot, no connection crosses another or runs through a third location', () => {
	const pts = Object.entries(TRACES_AT)
	assert.equal(new Set(pts.map(([, p]) => p.join())).size, 13)
	const edges = Object.entries(PRINTED).flatMap(([a, to]) => to.filter((b) => a < b).map((b) => [a, b]))
	assert.equal(edges.length, 15)
	const side = (p: number[], q: number[], r: number[]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))
	for (const [a, b] of edges) {
		const [A, B] = [TRACES_AT[a], TRACES_AT[b]]
		for (const [c, P] of pts) if (c !== a && c !== b) assert.ok(side(A, B, P) !== 0 || (P[0] - A[0]) * (P[0] - B[0]) + (P[1] - A[1]) * (P[1] - B[1]) > 0, `${c} on ${a}–${b}`)
		for (const [c, d] of edges) {
			if (new Set([a, b, c, d]).size < 4) continue
			const [C, D] = [TRACES_AT[c], TRACES_AT[d]]
			assert.ok(!(side(A, B, C) !== side(A, B, D) && side(C, D, A) !== side(C, D, B)), `${a}–${b} crosses ${c}–${d}`)
		}
	}
})

test('moving around the Otherworld: The Portal and Bone Pit only through Ethereal Perch', () => {
	let g = interlude('lina')
	g = edit(g, (x) => {
		x.enemies = []
		x.invs[0].actions = 3
	})
	const pit = at(g, PIT).id
	const stay = apply(g, { t: 'move', loc: at(g, POR).id })
	assert.equal(stay.invs[0].loc, pit)
	assert.equal(stay.invs[0].actions, 3)
	g = settle(apply(g, { t: 'move', loc: at(g, PER).id }))
	assert.equal(g.invs[0].loc, at(g, PER).id)
	g = settle(apply(g, { t: 'move', loc: at(g, POR).id }))
	assert.equal(g.invs[0].loc, at(g, POR).id)
	assert.equal(g.invs[0].actions, 1)
})

test('the Shambler patrols from The Portal to Bone Pit by way of Ethereal Perch, one location each enemy phase', () => {
	let g = interlude('albrecht')
	g = edit(g, (x) => {
		x.traces!.beneath = { [at(x, PIT).id]: [{ code: TRACES.josephine }, { code: TRACES.adele }], [at(x, POR).id]: [{ code: TRACES.gladys }] }
		x.enemies = x.enemies.filter((e) => e.code === TRACES.shambler)
		Object.assign(x.enemies[0], { loc: at(x, POR).id, engaged: null, exhausted: false })
		x.invs[0].loc = at(x, OFF).id
	})
	const where = () => g.locs.find((l) => l.id === g.enemies.find((e) => e.code === TRACES.shambler)!.loc)!.code
	for (const next of [PER, PIT, PIT]) {
		g = settle(step(g, { k: 'enemyMoves' }))
		assert.equal(where(), next)
	}
})

test('hunters and The Cleaner follow the printed connections', () => {
	let g = wholeMap()
	g = edit(g, (x) => {
		x.enemies = [
			{ uid: 970, code: TRACES.bruiser, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at(x, STA).id, keys: [] },
			{ uid: 971, code: TRACES.cleaner, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at(x, STA).id, keys: [] },
			// no way from Arkham to the Otherworld: this one stays where it is
			{ uid: 972, code: TRACES.grasp, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at(x, PIT).id, keys: [] },
		]
		x.invs[0].loc = at(x, ADV).id
		x.locs.forEach((l) => (l.clues = l.code === CLU ? 1 : 0))
	})
	const where = (uid: number) => g.locs.find((l) => l.id === g.enemies.find((e) => e.uid === uid)!.loc)!.code
	const seen: [string, string, string][] = []
	for (let k = 0; k < 4; k++) {
		g = settle(step(g, { k: 'enemyMoves' }))
		seen.push([where(970), where(971), where(972)])
	}
	assert.deepEqual(seen, [[MER, MER, PIT], [OFF, CLU, PIT], [FRE, CLU, PIT], [ADV, CLU, PIT]])
	assert.equal(g.enemies.find((e) => e.uid === 970)!.engaged, 0)
})

test('a game saved on the old map keeps its tiles, new locations don’t land on them, and it plays on', () => {
	const g = wholeMap(true)
	for (const l of g.locs) assert.deepEqual([l.x, l.y], TRACES_AT_OLD[l.code === TRACES.door ? EST : l.code], l.code)
	assert.equal(new Set(g.locs.map((l) => `${l.x},${l.y}`)).size, 13)
	assert.deepEqual(links(g, OFF), [...PRINTED[OFF]].sort())
	// a save that has been through JSON, played to the end by the bot — from the start and with the whole map out
	for (const start of [g, edit(mk({ players: 2 }), (x) => x.locs.forEach((l) => ([l.x, l.y] = TRACES_AT_OLD[l.code])))]) {
		let h: Game = JSON.parse(JSON.stringify(start))
		const r = rand(9)
		let n = 0
		while (!h.over && n++ < 12000) h = apply(h, botMove(h, r))
		assert.ok(h.over)
		assert.equal(new Set(h.locs.map((l) => `${l.x},${l.y}`)).size, h.locs.length)
	}
})

test('Steer’s Office: spend 1 clue per investigator to draw a lead; Gladys Washington brings the Funeral Home', () => {
	let g = mk({ players: 2 })
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'lead'))
	g = edit(g, (x) => {
		x.invs[0].clues = 1
		x.invs[1].clues = 1
		x.traces!.leads = [TRACES.gladys, ...x.traces!.leads.filter((c) => c !== TRACES.gladys)]
	})
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'lead' && !a.action))
	g = settle(apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'lead' }))
	assert.equal(g.invs[0].clues + g.invs[1].clues, 0)
	const fh = at(g, TRACES.funeral)
	assert.ok(fh && fh.revealed)
	assert.equal(g.traces!.story.find((s) => s.code === TRACES.gladys)?.loc, fh.id)
	// Charles Tamm: investigators at his location cannot spend clues
	g = edit(g, (x) => {
		x.invs[0].clues = 2
		x.invs[1].clues = 2
	})
	g = place(g, TRACES.tamm, TRACES.office)
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'lead'))
})

test('Adele Husserl goes to the Arkham location farthest from each investigator', () => {
	let g = mk()
	g = edit(g, (x) => (x.traces!.leads = [TRACES.adele]))
	g = edit(g, (x) => (x.invs[0].clues = 1))
	g = settle(apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'lead' }))
	// South Church and the Historical Society are equally far: the lead investigator decides
	assert.ok(g.prompt?.kind === 'choose' && g.prompt.options.length === 2)
	g = settle(apply(g, { t: 'choose', id: at(g, TRACES.church).id }))
	const s = g.traces!.story.find((x) => x.code === TRACES.adele)!
	assert.equal(s.loc, at(g, TRACES.church).id)
})

test('codex A: Josephine’s Parley (spend 1 clue: difficulty 1) seals a cultist, advances act 1 and the Abductor spawns', () => {
	let g = mk()
	g = place(g, TRACES.josephine, TRACES.office)
	g = place(g, TRACES.adele, TRACES.french)
	g = edit(g, (x) => (x.invs[0].clues = 1))
	const opt = parleyOptions(g, g.invs[0]).find((o) => o.code === TRACES.josephine)
	assert.ok(opt?.ok)
	g = apply(g, { t: 'parley', code: TRACES.josephine })
	assert.equal(g.prompt?.kind, 'choose')
	g = settle(apply(g, { t: 'choose', id: '1' }))
	assert.equal(g.invs[0].clues, 0)
	assert.deepEqual(g.traces!.sealed, ['cultist'])
	assert.ok(!g.bag.includes('cultist') || g.bag.filter((t) => t === 'cultist').length === 1)
	assert.ok(g.victory.includes(TRACES.josephine))
	assert.equal(g.act.stage, 2)
	// 1b: the Abductor spawns with the Witness farthest from the investigators (Adele at French Hill); Cops join the leads
	assert.equal(g.enemies.find((e) => e.code === TRACES.abductor)?.loc, at(g, TRACES.french).id)
	assert.ok(g.traces!.leads.includes(TRACES.cops))
})

test('codex B and C: the second seal advances act 2; the sealed pair picks the Suspects', () => {
	const pairs: [string, string, string, string[]][] = [
		[TRACES.adele, TRACES.gladys, 'tablet+skull', [TRACES.elias]],
		[TRACES.josephine, TRACES.gladys, 'cultist+skull', [TRACES.lina, TRACES.yang]],
		[TRACES.josephine, TRACES.adele, 'cultist+tablet', [TRACES.albrecht, TRACES.matilde]],
	]
	for (const [a, b, , suspects] of pairs) {
		let g = mk()
		for (const w of [a, b]) {
			g = place(g, w, TRACES.office)
			g = settle(apply(g, { t: 'parley', code: w }), true)
			if (g.prompt?.kind === 'choose') g = settle(apply(g, { t: 'choose', id: '4' }))
			g = edit(g, (x) => (x.invs[0].actions = 3))
		}
		assert.equal(g.traces!.sealed.length, 2)
		assert.equal(g.act.stage, 3)
		assert.equal(actCard(g).code, TRACES.acts[2])
		assert.ok(suspects.every((c) => g.traces!.leads.includes(c)), `${a} ${b}`)
		assert.ok([TRACES.albrecht, TRACES.elias, TRACES.lina, TRACES.matilde, TRACES.yang].filter((c) => !suspects.includes(c)).every((c) => !g.traces!.leads.includes(c)))
	}
})

test('act 2b: “something strange in the basement” swaps in Duterte Funeral Home (Something in the Basement)', () => {
	let g = mk()
	g = step(g, { k: 'revealEnc', inv: 0, code: TRACES.gladys })
	g = settle(g)
	g = moveInv(g, 0, TRACES.funeral)
	g = edit(g, (x) => (at(x, TRACES.funeral).clues = 0))
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'flip'))
	g = settle(apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'flip' }))
	assert.ok(g.traces!.flags.includes('funeral_basement'))
	g = edit(g, (x) => (x.act.stage = 2, x.traces!.sealed = ['cultist', 'skull']))
	g = settle(step(g, { k: 'tracesSealed' }))
	assert.ok(g.locs.some((l) => l.code === TRACES.basement))
	// Pulled Below: everyone there drops into the Ethereal Perch
	g = edit(g, (x) => (at(x, TRACES.basement).clues = 0, x.invs[0].actions = 3))
	g = settle(apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'flip' }))
	const perch = at(g, TRACES.perch)
	assert.equal(g.invs[0].loc, perch.id)
	assert.ok(at(g, TRACES.portal) && at(g, TRACES.pit))
})

test('codex D: Charles Tamm takes 4 resources; without them he may be asked again', () => {
	let g = mk()
	g = place(g, TRACES.tamm, TRACES.office)
	g = edit(g, (x) => (x.invs[0].resources = 2))
	g = settle(apply(g, { t: 'parley', code: TRACES.tamm }))
	assert.ok(!g.traces!.codex.includes('d'))
	assert.ok(g.traces!.first.includes('d'))
	g = edit(g, (x) => (x.invs[0].resources = 5, x.invs[0].actions = 3))
	g = apply(g, { t: 'parley', code: TRACES.tamm })
	g = settle(g)
	assert.equal(g.prompt?.kind, 'choose')
	g = settle(apply(g, { t: 'choose', id: '0' }))
	assert.ok(g.traces!.codex.includes('d'))
	assert.equal(g.invs[0].resources, 1)
	assert.ok(g.victory.includes(TRACES.tamm))
})

test('codex G: Vicar Yang — fail and ask again; succeed and the Meiger Estate comes into play', () => {
	let g = mk()
	g = place(g, TRACES.yang, TRACES.office)
	g = settle(apply(g, { t: 'parley', code: TRACES.yang }), false)
	assert.ok(!g.traces!.codex.includes('g'))
	assert.ok(!g.locs.some((l) => l.code === TRACES.estate))
	g = edit(g, (x) => (x.invs[0].actions = 3))
	g = settle(apply(g, { t: 'parley', code: TRACES.yang }), true)
	assert.ok(g.traces!.codex.includes('g'))
	assert.ok(g.locs.some((l) => l.code === TRACES.estate))
	assert.ok(g.victory.includes(TRACES.yang))
})

test('codex E and H wait for their flags; F needs the bribe and no clues', () => {
	let g = mk()
	g = place(g, TRACES.albrecht, TRACES.office)
	g = settle(apply(g, { t: 'parley', code: TRACES.albrecht }))
	assert.ok(!g.traces!.codex.includes('e') && !g.traces!.culprit)
	// Matilde: no bribe found yet
	g = place(g, TRACES.matilde, TRACES.office)
	g = edit(g, (x) => (x.invs[0].actions = 3, at(x, TRACES.office).clues = 0))
	assert.ok(!parleyOptions(g, g.invs[0]).find((o) => o.code === TRACES.matilde)?.ok)
	g = edit(g, (x) => x.traces!.flags.push('found_bribe'))
	assert.ok(parleyOptions(g, g.invs[0]).find((o) => o.code === TRACES.matilde)?.ok)
	g = settle(apply(g, { t: 'parley', code: TRACES.matilde }))
	assert.ok(g.traces!.codex.includes('f') && g.victory.includes(TRACES.matilde))
	// Lina: nothing until the investigators glimpsed another world
	g = place(g, TRACES.lina, TRACES.office)
	g = edit(g, (x) => (x.invs[0].actions = 3))
	g = settle(apply(g, { t: 'parley', code: TRACES.lina }))
	assert.ok(!g.traces!.codex.includes('h'))
})

test('the Advertiser: draw an encounter card, then Yesterday’s News remembers Matilde’s bribe', () => {
	let g = mk()
	g = step(g, { k: 'revealEnc', inv: 0, code: TRACES.matilde })
	g = settle(g)
	g = moveInv(g, 0, TRACES.advertiser)
	g = edit(g, (x) => (x.encDeck = [TRACES.square, ...x.encDeck]))
	g = settle(apply(g, { t: 'loc', loc: g.invs[0].loc!, what: 'flip' }))
	while (g.prompt?.kind === 'choose') g = settle(apply(g, { t: 'choose', id: g.prompt.options.find((o) => !o.disabled)!.id }))
	assert.ok(g.traces!.flags.includes('found_bribe'))
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'flip'))
})

test('acts 1–2: no Witness in play and an empty Leads deck — each investigator is defeated', () => {
	let g = mk({ players: 2 })
	g = edit(g, (x) => (x.traces!.leads = []))
	g = step(g, { k: 'tracesRoundEnds' })
	g = settle(g)
	assert.equal(g.over?.resolution, 'no_resolution')
	assert.ok(g.over?.log?.includes('#failed_to_solve_the_case'))
	assert.equal(g.over?.xp, 0)
})

test('agendas 2–3: a symbol revealed by the investigator with most clues brings the Abductor (or its attack)', () => {
	let g = mk({ players: 2 })
	g = edit(g, (x) => {
		x.agenda.stage = 2
		x.invs[1].clues = 3
		x.bag = ['skull']
	})
	g = step(g, { k: 'tracesDoom' })
	g = settle(g)
	const ab = g.enemies.find((e) => e.code === TRACES.abductor)
	assert.equal(ab?.engaged, 1)
	// a number: nothing happens
	let h = mk({ players: 2 })
	h = edit(h, (x) => ((x.agenda.stage = 3), (x.bag = ['0'])))
	h = settle(step(h, { k: 'tracesDoom' }))
	assert.ok(!h.enemies.some((e) => e.code === TRACES.abductor))
})

test('the Abductor: no parley at its location; fought or evaded it is set aside; it abducts a Witness', () => {
	let g = mk()
	g = place(g, TRACES.josephine, TRACES.office)
	g = edit(g, (x) => x.enemies.push({ uid: 900, code: TRACES.abductor, damage: 0, doom: 0, exhausted: true, engaged: null, loc: x.invs[0].loc, keys: [] }))
	assert.ok(parleyOptions(g, g.invs[0]).every((o) => !o.ok))
	g = settle(step(g, { k: 'tracesEnemyEnds' }))
	assert.ok(!g.enemies.some((e) => e.code === TRACES.abductor))
	assert.ok(g.setAside.includes(TRACES.abductor))
	assert.ok(g.traces!.abducted.some((a) => a.code === TRACES.josephine))
	assert.ok(!g.traces!.story.some((s) => s.code === TRACES.josephine))
})

test('abducted from play and from the top of each deck (agenda 2b); a unique card is locked until rescued', () => {
	let g = mk({ players: 2 })
	const ally = Object.values(PCARDS).find((c) => c.unique && c.type === 'asset' && /Ally/.test(c.traits ?? '') && !c.hidden && c.cost != null && c.cost <= 3)!
	g = edit(g, (x) => {
		x.invs[0].play.push({ uid: 777, code: ally.code, exhausted: false, damage: 0, horror: 0, doom: 0, clues: 0, uses: 0 } as never)
		x.invs[0].hand.push({ uid: 778, code: ally.code })
		x.invs[0].resources = 10
	})
	g = settle(step(g, { k: 'tracesAbductPick', choice: 'p:777' }))
	assert.ok(!g.invs[0].play.some((c) => c.uid === 777))
	assert.ok(g.traces!.abducted.some((a) => a.code === ally.code && a.owner === 0))
	assert.ok(tracesLocked(g, ally.name))
	const pl = playable(g, g.invs[0], { uid: 778, code: ally.code })
	assert.ok(!pl.ok && /Abducted/.test(pl.why ?? ''))
	// agenda 1 → 2 shuffles in the Dimensional Madness set; 2 → 3 abducts the top of each deck
	g = edit(g, (x) => (x.agenda.stage = 2))
	const tops = g.invs.map((i) => i.deck[0].code)
	g = settle(step(g, { k: 'advanceAgenda' }))
	assert.equal(g.agenda.stage, 3)
	for (const c of tops) assert.ok(g.traces!.abducted.some((a) => a.code === c))
	assert.ok(![...g.encDeck, ...g.encDiscard].includes(TRACES.mystery) && ![...g.encDeck, ...g.encDiscard].includes(TRACES.square))
	assert.equal(abductedAll(g).length, g.traces!.abducted.length)
})

test('agenda 1b shuffles the Dimensional Madness set (not the Abductor) into the encounter deck', () => {
	let g = mk()
	g = settle(step(g, { k: 'advanceAgenda' }))
	assert.equal(g.agenda.stage, 2)
	assert.ok(g.encDeck.includes(TRACES.blight) && g.encDeck.includes(TRACES.grasp))
	assert.ok(!g.encDeck.includes(TRACES.abductor) && g.setAside.includes(TRACES.abductor))
})

test('a story asset that would be defeated is abducted instead (agendas 1–3)', () => {
	let g = mk()
	g = place(g, TRACES.josephine, TRACES.office)
	g = edit(g, (x) => (x.bag = ['elder_thing']))
	g = place(g, TRACES.adele, TRACES.office)
	g = edit(g, (x) => (x.traces!.story = x.traces!.story.filter((s) => s.code !== TRACES.adele), (x.traces!.story[0].h = 1)))
	g = settle(step(g, { k: 'tracesElder', inv: 0, hard: false }))
	assert.ok(g.traces!.abducted.some((a) => a.code === TRACES.josephine))
})

/** Set up the interlude for a culprit and run it. */
function interlude(key: 'albrecht' | 'lina' | 'eugene', players = 1) {
	let g = mk({ players })
	g = edit(g, (x) => {
		x.act.stage = 3
		x.agenda.stage = 2
		x.traces!.flags.push(CULPRITS[key].flag)
		x.setAside = x.setAside.filter((c) => c !== TRACES.yang)
		x.traces!.story.push({ code: TRACES.yang, loc: at(x, TRACES.church).id, d: 0, h: 0 })
		x.traces!.abducted.push({ code: TRACES.josephine })
	})
	return settle(step(g, { k: 'tracesInterlude' }))
}

test('Interlude: The Culprit (each culprit): the Otherworld, the Shambler, the culprit at Bone Pit, act 4 and agenda 4', () => {
	for (const key of ['albrecht', 'lina', 'eugene'] as const) {
		const g = interlude(key, 2)
		const pit = at(g, TRACES.pit)
		assert.equal(g.traces!.culprit, key)
		assert.ok(at(g, TRACES.portal) && at(g, TRACES.perch))
		assert.ok(g.invs.every((i) => i.loc === pit.id))
		assert.equal(g.enemies.find((e) => e.code === TRACES.shambler)?.loc, pit.id)
		assert.ok(g.enemies.some((e) => e.code === CULPRITS[key].enemy && e.loc === pit.id))
		assert.ok(!g.enemies.some((e) => e.code === TRACES.abductor))
		assert.equal(g.agenda.stage, 4)
		assert.equal(agendaCard(g).code, TRACES.agendas[3])
		assert.equal(g.act.stage, 4)
		assert.equal(actCard(g).code, CULPRITS[key].act)
		// Aziza, Josephine, Vicar Yang (a Suspect in Arkham) and the Leads deck: 1 per investigator on the Shambler, the rest beneath Bone Pit
		assert.equal(g.traces!.attached.length, 2)
		assert.equal(g.traces!.attached.length + g.traces!.beneath[pit.id].length, 3 + 6)
		assert.equal(g.traces!.leads.length, 0)
		assert.ok(!g.traces!.story.some((s) => s.code === TRACES.yang))
	}
})

test('the culprit order follows the guide: Albrecht, then Lina, then Eugene', () => {
	let g = mk()
	g = edit(g, (x) => x.traces!.flags.push(CULPRITS.eugene.flag, CULPRITS.lina.flag))
	g = settle(step(g, { k: 'tracesInterlude' }))
	assert.equal(g.traces!.culprit, 'lina')
})

test('the Dimensional Shambler: +1 fight per attached card (max +4); damage sheds a card and heals 2', () => {
	let g = interlude('lina')
	const sh = () => g.enemies.find((e) => e.code === TRACES.shambler)!
	g = edit(g, (x) => (x.traces!.attached = Array.from({ length: 6 }, () => ({ code: TRACES.josephine }))))
	assert.equal(enemyStat(g, sh(), 'fight'), 2 + 4)
	g = edit(g, (x) => (x.traces!.attached = [{ code: TRACES.josephine }, { code: TRACES.adele }]))
	assert.equal(enemyStat(g, sh(), 'fight'), 4)
	g = edit(g, (x) => (sh.call(null), (x.enemies.find((e) => e.code === TRACES.shambler)!.damage = 3)))
	g = settle(step(g, { k: 'hitEnemy', inv: 0, enemy: sh().uid, n: 1 }))
	assert.equal(sh().damage, 2)
	assert.equal(g.traces!.attached.length, 1)
	assert.equal(g.traces!.lost.length, 1)
	// with nothing attached, damage sticks
	g = edit(g, (x) => (x.traces!.attached = []))
	g = settle(step(g, { k: 'hitEnemy', inv: 0, enemy: sh().uid, n: 8 }))
	assert.ok(!g.enemies.some((e) => e.code === TRACES.shambler))
	assert.ok(g.victory.includes(TRACES.shambler))
})

test('Into the Pit: doom drags a card from beneath the Shambler’s location onto it', () => {
	let g = interlude('albrecht')
	const before = g.traces!.attached.length
	const pit = at(g, TRACES.pit)
	const under = g.traces!.beneath[pit.id].length
	g = settle(step(g, { k: 'tracesDoom' }))
	assert.equal(g.traces!.attached.length, before + 1)
	assert.equal(g.traces!.beneath[pit.id].length, under - 1)
})

test('the Bone Pit and The Portal: save cards from the pit, rescue them (story assets to the victory display, player cards to hand)', () => {
	let g = interlude('eugene')
	const pit = at(g, TRACES.pit)
	g = edit(g, (x) => {
		x.traces!.beneath[pit.id] = [{ code: TRACES.josephine }]
		x.invs[0].clues = 2
		x.invs[0].actions = 3
		x.enemies = x.enemies.filter((e) => e.code !== TRACES.shambler && e.code !== CULPRITS.eugene.enemy)
	})
	g = settle(apply(g, { t: 'loc', loc: pit.id, what: 'pit' }))
	g = settle(apply(g, { t: 'choose', id: '1' }))
	const portal = at(g, TRACES.portal)
	assert.equal(g.traces!.beneath[portal.id].length, 1)
	g = moveInv(g, 0, TRACES.portal)
	g = edit(g, (x) => (at(x, TRACES.portal).revealed = true))
	g = edit(g, (x) => (x.traces!.beneath[portal.id].push({ code: x.invs[0].deck[0].code, owner: 0, uid: 4242 }), (x.invs[0].actions = 3)))
	const hand = g.invs[0].hand.length
	for (let k = 0; k < 2; k++) {
		g = settle(apply(g, { t: 'loc', loc: portal.id, what: 'rescue' }))
		if (g.prompt?.kind === 'choose') g = settle(apply(g, { t: 'choose', id: 'skip' }))
	}
	assert.ok(g.victory.includes(TRACES.josephine))
	assert.equal(g.invs[0].hand.length, hand + 1)
	// Aziza rescued: she comes into play under the control of an investigator in the Otherworld
	g = edit(g, (x) => (x.traces!.beneath[portal.id] = [{ code: TRACES.aziza }], (x.invs[0].actions = 3)))
	g = settle(apply(g, { t: 'loc', loc: portal.id, what: 'rescue' }))
	assert.ok(g.invs[0].play.some((c) => c.code === TRACES.aziza))
})

test('the culprit’s Parley: success moves them to The Portal, then to Arkham; failure attacks and sends them to the Shambler', () => {
	let g = interlude('lina')
	const lina = () => g.enemies.find((e) => e.code === CULPRITS.lina.enemy)!
	g = edit(g, (x) => {
		const e = x.enemies.find((e) => e.code === CULPRITS.lina.enemy)!
		e.engaged = 0
		x.enemies = x.enemies.filter((e) => e.code !== TRACES.shambler)
		x.enemies.push({ uid: 950, code: TRACES.shambler, damage: 0, doom: 0, exhausted: true, engaged: null, loc: at(x, TRACES.perch).id, keys: [] })
		x.invs[0].actions = 3
	})
	assert.ok(parleyOptions(g, g.invs[0]).find((o) => o.code === `e${lina().uid}`)?.ok)
	g = settle(apply(g, { t: 'parley', code: `e${lina().uid}` }), false)
	while (g.prompt?.kind === 'choose') g = settle(apply(g, { t: 'choose', id: g.prompt.options[0].id }), false)
	g = settle(g, false)
	assert.equal(lina().loc, at(g, TRACES.perch).id)
	// now succeed: to The Portal
	g = moveInv(g, 0, TRACES.perch)
	g = edit(g, (x) => ((x.enemies.find((e) => e.code === CULPRITS.lina.enemy)!.engaged = 0), (x.invs[0].actions = 3)))
	g = settle(apply(g, { t: 'parley', code: `e${lina().uid}` }))
	while (g.prompt?.kind === 'choose' && g.test == null && g.prompt.then !== 'tracesCulpritTo') g = settle(apply(g, { t: 'choose', id: g.prompt.options[0].id }))
	g = settle(g)
	assert.equal(lina().loc, at(g, TRACES.portal).id)
})

const finish = (key: 'albrecht' | 'lina' | 'eugene', aziza = false) => {
	let g = interlude(key, 2)
	g = edit(g, (x) => {
		x.enemies = x.enemies.filter((e) => e.code !== TRACES.shambler)
		x.victory.push(TRACES.shambler, TRACES.josephine, TRACES.adele, TRACES.gladys)
		x.enemies.find((e) => e.code === CULPRITS[key].enemy)!.loc = at(x, TRACES.office).id
		if (aziza) x.invs[1].play.push({ uid: 999, code: TRACES.aziza, exhausted: false, damage: 0, horror: 0, doom: 0, clues: 0, uses: 0 } as never)
	})
	return settle(step(g, { k: 'tracesRoundEnds' }))
}
test('resolutions R1–R3: the Shambler defeated and the culprit back in Arkham; then R5, bonus XP and the Aziza reward', () => {
	for (const [key, res, flag] of [['lina', 'R1', '#saved_lina_husserl'], ['eugene', 'R2', '#stopped_eugene_peel'], ['albrecht', 'R3', '#stopped_albrecht_husserl']] as const) {
		const g = finish(key, key === 'lina')
		assert.equal(g.over?.resolution, res)
		assert.deepEqual(g.over?.chain, [res, 'R5'])
		assert.ok(g.over?.log?.includes(flag))
		assert.equal(g.over?.bonusPool, 3)
		// the Shambler's Victory 2
		assert.equal(g.over?.xp, 2)
		assert.equal(g.over?.log?.includes('#aziza_reward'), key === 'lina')
	}
})

test('R4: the culprit is defeated; no resolution when everyone is defeated', () => {
	let g = interlude('albrecht')
	const e = g.enemies.find((x) => x.code === CULPRITS.albrecht.enemy)!
	g = settle(step(g, { k: 'hitEnemy', inv: 0, enemy: e.uid, n: 10 }))
	assert.equal(g.over?.resolution, 'R4')
	assert.ok(g.over?.log?.includes('#the_culprit_is_still_at_large'))
	assert.deepEqual(g.over?.chain, ['R4', 'R5'])
	let h = mk()
	h = edit(h, (x) => (x.invs[0].damage = 99))
	h = settle(step(h, { k: 'checkDefeat' }))
	assert.equal(h.over?.resolution, 'no_resolution')
	assert.deepEqual(h.over?.chain, ['no_resolution'])
})

test('agenda 3b: each surviving investigator is killed', () => {
	let g = mk()
	g = edit(g, (x) => (x.agenda.stage = 3))
	g = settle(step(g, { k: 'advanceAgenda' }))
	assert.equal(g.over?.resolution, 'no_resolution')
	assert.ok(g.over?.log?.some((l) => l.startsWith('#killed:')))
})

test('chaos tokens: Easy/Standard and Hard/Expert', () => {
	const g = mk()
	const i = g.invs[0]
	assert.equal(tokenValue(g, 'skull', i).v, -2)
	assert.equal(tokenValue(g, 'cultist', i).v, -1)
	assert.equal(tokenValue(g, 'tablet', i).v, -2)
	assert.equal(tokenValue(g, 'elder_thing', i).v, -4)
	assert.ok(!tokenValue(g, 'cultist', i).again)
	const h = mk({ difficulty: 'hard' })
	assert.equal(tokenValue(h, 'skull', h.invs[0]).v, -3)
	assert.equal(tokenValue(h, 'cultist', h.invs[0]).v, -2)
	assert.equal(tokenValue(h, 'tablet', h.invs[0]).v, -3)
	assert.equal(tokenValue(h, 'elder_thing', h.invs[0]).v, -5)
	// a Syndicate enemy here: the cultist reveals another token; the tablet in the Otherworld
	const s = edit(g, (x) => x.enemies.push({ uid: 901, code: TRACES.bruiser, damage: 0, doom: 0, exhausted: false, engaged: null, loc: x.invs[0].loc, keys: [] }))
	assert.ok(tokenValue(s, 'cultist', s.invs[0]).again)
	const o = interlude('lina')
	assert.equal(tokenValue(o, 'tablet', o.invs[0]).v, -4)
	assert.equal(mk({ difficulty: 'expert' }).bag.length, mk({ difficulty: 'easy' }).bag.length)
})

test('Heavy Rain: +1 shroud and one clue at a time; gone when the round ends', () => {
	let g = mk()
	g = settle(step(g, { k: 'revealEnc', inv: 0, code: TRACES.rain }))
	const office = at(g, TRACES.office)
	assert.ok(g.traces!.rain.includes(office.id))
	assert.equal(shroud(g, office), 3)
	g = settle(step(g, { k: 'tracesRoundEnds' }))
	assert.equal(g.traces!.rain.length, 0)
})

test('blackjack: symbols 5, the auto-fail 10, the elder sign 1 or 11', () => {
	assert.equal(blackjackTotal(['skull', 'elder_sign']), 16)
	assert.equal(blackjackTotal(['skull', 'tablet', 'cultist', 'elder_sign']), 16)
	assert.equal(blackjackTotal(['auto_fail', 'elder_sign']), 21)
	assert.equal(blackjackTotal(['-4', '+1', 'auto_fail', 'cultist', 'skull']), 25)
})

// ---------------------------------------------------------------- checked against the card pictures, the guide and the rules (step 10)
const opts = (g: Game) => (g.prompt?.kind === 'choose' ? g.prompt.options.map((o) => o.id).sort() : [])
const pickOpt = (g: Game, id: string) => settle(apply(g, { t: 'choose', id }))
const foe = (g: Game, code: string, locCode: string, uid: number, over: object = {}) =>
	edit(g, (x) => x.enemies.push({ uid, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at(x, locCode).id, keys: [], ...over }))

test('ties go to the lead: Adele’s farthest location, the Witness the Abductor comes for, most clues, Heavy Rain', () => {
	let g = settle(step(mk(), { k: 'revealEnc', inv: 0, code: TRACES.adele }))
	assert.deepEqual(opts(g), [at(g, CHU).id, at(g, SOC).id].sort())
	g = pickOpt(g, at(g, SOC).id)
	assert.equal(g.traces!.story.find((s) => s.code === TRACES.adele)!.loc, at(g, SOC).id)

	g = place(place(mk(), TRACES.josephine, SOC), TRACES.adele, CHU)
	g = settle(step(edit(g, (x) => x.traces!.sealed.push('skull')), { k: 'tracesSealed' }))
	assert.deepEqual(opts(g), [at(g, CHU).id, at(g, SOC).id].sort())
	g = pickOpt(g, at(g, CHU).id)
	assert.equal(g.enemies.find((e) => e.code === TRACES.abductor)!.loc, at(g, CHU).id)
	assert.ok(g.traces!.leads.includes(TRACES.cops))

	g = edit(mk({ players: 2 }), (x) => ((x.agenda.stage = 2), (x.bag = ['skull'])))
	g = settle(step(g, { k: 'tracesDoom' }))
	assert.deepEqual(opts(g), ['0', '1'])
	g = pickOpt(g, '1')
	assert.equal(g.enemies.find((e) => e.code === TRACES.abductor)!.engaged, 1)

	g = edit(mk(), (x) => ((at(x, OFF).clues = 0), (at(x, MER).clues = 1), (at(x, FRE).clues = 1)))
	g = settle(step(g, { k: 'revealEnc', inv: 0, code: TRACES.rain }))
	assert.deepEqual(opts(g), [at(g, MER).id, at(g, FRE).id].sort())
	g = pickOpt(g, at(g, FRE).id)
	assert.deepEqual(g.traces!.rain, [at(g, FRE).id])
})

test('Heavy Rain: every way of discovering clues is capped at 1 at a time, not only investigating', () => {
	let g = edit(mk(), (x) => ((at(x, OFF).clues = 3), x.traces!.rain.push(at(x, OFF).id)))
	g = settle(step(g, { k: 'discoverHere', inv: 0, n: 2 }))
	assert.equal(g.invs[0].clues, 1)
	g = settle(step(g, { k: 'discoverHere', inv: 0, n: 0 }))
	assert.equal(g.invs[0].clues, 1)
})

test('the Abductor has no health: damage does nothing, a successful fight sends it away', () => {
	let g = foe(mk(), TRACES.abductor, OFF, 900, { engaged: 0 })
	g = settle(step(g, { k: 'hitEnemy', inv: 0, enemy: 900, n: 3 }))
	assert.ok(g.enemies.some((e) => e.uid === 900))
	g = settle(apply(edit(g, (x) => (x.invs[0].actions = 3)), { t: 'fight', enemy: 900 }), true)
	assert.ok(!g.enemies.some((e) => e.uid === 900))
	assert.ok(g.setAside.includes(TRACES.abductor))
})

test('The Cleaner: you pick his location; his doom counts in the mythos phase only', () => {
	let g = edit(mk(), (x) => ((at(x, MER).clues = 1), (at(x, SOC).clues = 1)))
	g = settle(step(g, { k: 'revealEnc', inv: 0, code: TRACES.cleaner }))
	assert.deepEqual(opts(g), [at(g, MER).id, at(g, SOC).id].sort())
	g = pickOpt(g, at(g, SOC).id)
	g = edit(g, (x) => (x.agenda.doom = 3))
	g = settle(step(g, { k: 'tracesEnemyEnds' }))
	assert.equal(g.enemies.find((e) => e.code === TRACES.cleaner)!.doom, 1)
	assert.equal(g.agenda.stage, 1)
	g = settle(step(g, { k: 'checkDoom' }))
	assert.equal(g.agenda.stage, 2)
})

test('the interlude takes all doom in play with the old agenda', () => {
	let g = foe(mk(), TRACES.cleaner, SOC, 901, { doom: 2 })
	g = settle(step(edit(g, (x) => x.traces!.flags.push(CULPRITS.lina.flag)), { k: 'tracesInterlude' }))
	assert.equal(g.agenda.stage, 4)
	assert.equal(g.enemies.find((e) => e.uid === 901)!.doom, 0)
})

test('Historical Society: no treachery in the discard pile, no clues', () => {
	let g = moveInv(mk(), 0, SOC)
	g = edit(g, (x) => ((at(x, SOC).revealed = true), (x.encDiscard = [TRACES.bruiser])))
	assert.ok(!locAbilities(g, g.invs[0]).some((a) => a.what === 'society'))
	g = edit(g, (x) => x.encDiscard.push(TRACES.square))
	assert.ok(locAbilities(g, g.invs[0]).some((a) => a.what === 'society'))
})

test('a search for a Syndicate enemy lets you choose which', () => {
	let g = edit(mk(), (x) => (x.encDeck = [TRACES.bruiser, TRACES.cleaner, TRACES.square]))
	g = edit(g, (x) => (x.encDiscard = []))
	g = settle(step(g, { k: 'tracesSyndicate', inv: 0, at: at(g, MER).id, n: 1 }))
	assert.deepEqual(opts(g), [TRACES.bruiser, TRACES.cleaner].sort())
	g = pickOpt(g, TRACES.cleaner)
	assert.equal(g.enemies.find((e) => e.code === TRACES.cleaner)!.loc, at(g, MER).id)
	assert.deepEqual([...g.encDeck].sort(), [TRACES.bruiser, TRACES.square].sort())
})

test('The Mystery Deepens: each clue may go to a different Crime Scene', () => {
	let g = edit(mk(), (x) => ((at(x, OFF).clues = 2), (at(x, CHU).revealed = true), (at(x, SOC).revealed = true), (at(x, CHU).clues = 0), (at(x, SOC).clues = 0)))
	g = settle(step(g, { k: 'tracesMysteryNext', inv: 0, n: 2 }))
	g = pickOpt(g, at(g, CHU).id)
	g = pickOpt(g, at(g, SOC).id)
	assert.deepEqual([at(g, OFF).clues, at(g, CHU).clues, at(g, SOC).clues], [0, 1, 1])
})

test('blackjack: a token drawn stays out of the bag until you stop', () => {
	let g = edit(mk(), (x) => (x.bag = ['0', '-1']))
	g = settle(step(g, { k: 'tracesHit21', inv: 0, tokens: ['0'] }))
	assert.ok(g.prompt?.kind === 'choose' && JSON.stringify(g.prompt.data) === '["0","-1"]')
	assert.equal(g.bag.length, 2)
})

test('Aziza Steer: soaks for whoever controls her, exhausts to heal after an enemy attack, and never enters a deck', () => {
	let g = edit(mk(), (x) => ((x.agenda.stage = 4), (x.invs[0].horror = 1)))
	g = settle(step(g, { k: 'tracesAziza', choice: '0' }))
	const uid = g.invs[0].play.find((c) => c.code === TRACES.aziza)!.uid
	g = foe(g, TRACES.enforcer, OFF, 902, { engaged: 0 })
	g = settle(step(g, { k: 'attack', enemy: 902, inv: 0, exhaust: false, force: true }))
	assert.equal(g.prompt?.kind, 'assign')
	g = settle(apply(g, { t: 'assign', kind: 'damage', target: uid }))
	assert.deepEqual(opts(g), ['ad', 'h'])
	g = pickOpt(g, 'h')
	const a = g.invs[0].play.find((c) => c.uid === uid)!
	assert.ok(a.exhausted && a.damage === 1 && g.invs[0].horror === 0)
	// a Bruiser's damage has to go on her; defeated at agenda 4, she leaves play for good
	g = edit(g, (x) => (x.invs[0].play.find((c) => c.uid === uid)!.damage = 3))
	const hurt = g.invs[0].damage
	g = settle(step(g, { k: 'tracesBruiser', inv: 0, dmg: 1, hor: 0 }))
	assert.ok(!g.invs[0].play.some((c) => c.uid === uid) && g.invs[0].damage === hurt)
	assert.ok(!g.invs[0].discard.some((c) => c.code === TRACES.aziza))
})

test('Witnesses and Suspects nobody controls take no damage for you; the reward Aziza is an ordinary player card', () => {
	let g = place(mk(), TRACES.tamm, OFF)
	const before = g.invs[0].damage
	g = settle(step(g, { k: 'tracesBruiser', inv: 0, dmg: 1, hor: 0 }))
	assert.equal(g.traces!.story[0].d, 0)
	assert.ok(g.prompt?.kind === 'assign' || g.invs[0].damage === before + 1)
	// abducted and rescued, Aziza Steer (Hardboiled) goes back to her owner's hand
	g = interlude('lina', 1)
	g = edit(g, (x) => {
		x.invs[0].loc = at(x, POR).id
		at(x, POR).revealed = true
		x.enemies = []
		x.traces!.beneath[at(x, POR).id] = [{ code: TRACES.hardboiled, owner: 0, uid: 4343 }]
		x.invs[0].actions = 3
	})
	g = settle(apply(edit(g, (x) => ((x.prompt = { kind: 'turn', inv: 0 }), (x.active = 0), (x.phase = 'investigation'))), { t: 'loc', loc: at(g, POR).id, what: 'rescue' }))
	assert.ok(g.invs[0].hand.some((c) => c.uid === 4343))
	assert.ok(!g.victory.includes(TRACES.hardboiled))
})

test('act 4 comes before Ethereal Perch fills up again: an empty Perch is still worth its victory point', () => {
	let g = interlude('lina', 1)
	g = edit(g, (x) => {
		x.enemies = x.enemies.filter((e) => e.code !== TRACES.shambler)
		x.victory.push(TRACES.shambler)
		x.enemies.find((e) => e.code === CULPRITS.lina.enemy)!.loc = at(x, OFF).id
		at(x, PER).revealed = true
		at(x, PER).clues = 0
	})
	g = settle(step(g, { k: 'tracesRoundEnds' }))
	assert.equal(g.over?.resolution, 'R1')
	assert.ok(g.victory.includes(TRACES.perch))
})

test('the bot plays whole games to an end (1–4 players, every difficulty)', () => {
	for (const difficulty of ['easy', 'standard', 'hard', 'expert'] as const)
		for (let players = 1; players <= 4; players++) {
			let g = fresh({ players, difficulty, seed: players * 11 + difficulty.length })
			const r = rand(players * 3 + difficulty.length)
			let n = 0
			while (!g.over && n++ < 12000) g = apply(g, botMove(g, r))
			assert.ok(g.over, `${difficulty} ${players}: ${g.prompt?.kind}`)
			assert.ok(g.over!.chain?.length)
		}
	// and from the interlude on
	for (const key of ['albrecht', 'lina', 'eugene'] as const) {
		let g = interlude(key, 2)
		const r = rand(key.length)
		let n = 0
		while (!g.over && n++ < 12000) g = apply(g, botMove(g, r))
		assert.ok(g.over)
	}
})
