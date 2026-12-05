// Scenario III: In Too Deep. Cross flooded Innsmouth from the Desolate Coastline (east) to the
// Railroad Station (west) past barriers; locations next to each other are connected.
import { ENC, SKILL_NAME, hasTrait } from '../../data/data'
import {
	active,
	addLoc,
	addTokens,
	answer,
	barriersBetween,
	connected,
	defeatEnemy,
	defineStep,
	discardInPlay,
	discardRandom,
	discardUntil,
	drawEncounter,
	gainCard,
	giveAsset,
	guideNotice,
	groupClues,
	groupKeys,
	hard,
	linkKey,
	loc,
	locAt,
	locByCode,
	locName,
	logEffect,
	logHas,
	lowerFlood,
	lowestSkill,
	moveTo,
	nameOf,
	now,
	placeKey,
	placeKeyFacedown,
	players,
	raiseFlood,
	record,
	removeTokens,
	resign,
	rng,
	say,
	spawnEnemy,
	spendGroupClues,
	take,
	testStep,
	type Game,
	type Investigator,
	type Key,
	type Location,
	type Option,
} from '../engine'
import { shuffle } from '../rng'
import type { ScAbility, Scenario } from '../scenario'
import { SUSPECTS } from './elina'

const C = {
	agendas: ['07124', '07125', '07126', '07127'],
	act: '07128',
	eod: '07129',
	sawbone: '07130',
	slums: '07131',
	water: '07132',
	jail: '07133',
	ncg: '07134',
	bookshop: '07135',
	bridge: '07136',
	grocery: '07137',
	harbour: '07138',
	square: '07139',
	gilman: '07140',
	refinery: '07141',
	railroad: '07142',
	coast: '07143',
	shoggoth: '07144',
	ravager: '07145',
	emerging: '07146',
	invasion: '07147',
	pulled: '07148',
	inundated: '07149',
	joe: '07150',
	teachings: '07151',
	mob: '07062b',
	young: '01181',
}
const LAYOUT = [
	[C.railroad, C.eod, C.ncg, C.refinery, C.water],
	[C.bookshop, C.grocery, C.square, C.bridge, C.harbour],
	[C.sawbone, C.gilman, C.jail, C.slums, C.coast],
]
// barriers to the right of / below each cell (Campaign Guide diagram)
const RIGHT = [
	[4, 1, 3, 1],
	[2, 2, 2, 1],
	[1, 3, 1, 2],
]
const HIDEOUT_LOC: Record<string, string> = {
	order_of_dagon: C.eod,
	sawbone_alley: C.sawbone,
	shoreward_slums: C.slums,
	house_on_water_street: C.water,
	innsmouth_jail: C.jail,
	new_church_green: C.ncg,
}
// the suspects' locations in this scenario (same names as in Scenario II)
const SUSPECT_LOC: Record<string, string> = { '07076': C.harbour, '07077': C.bridge, '07078': C.grocery, '07079': C.refinery, '07080': C.bookshop, '07081': C.gilman }

const key = (a: string, b: string) => linkKey(a, b)
/** Locations east of yours on the same row. */
const eastOf = (g: Game, l: Location) => g.locs.filter((x) => x.y === l.y && x.x > l.x).length
const eastLoc = (g: Game, l: Location) => locAt(g, l.x + 1, l.y)
const westLoc = (g: Game, l: Location) => locAt(g, l.x - 1, l.y)
export const barriersAround = (g: Game, l: Location) => connected(g, l.id).reduce((n, id) => n + barriersBetween(g, l.id, id), 0)

function addBarrier(g: Game, a: Location, b: Location, n = 1) {
	if (a.code === C.coast || b.code === C.coast) return false
	g.barriers[key(a.id, b.id)] = (g.barriers[key(a.id, b.id)] ?? 0) + n
	say(g, `A barrier is placed between ${locName(a)} and ${locName(b)}.`)
	return true
}
function removeBarrier(g: Game, a: string, b: string) {
	const k = key(a, b)
	if (!g.barriers[k]) return
	g.barriers[k]--
	if (!g.barriers[k]) delete g.barriers[k]
	g.sd.removed = (g.sd.removed ?? 0) + 1
	say(g, `A barrier is removed between ${locName(loc(g, a))} and ${locName(loc(g, b))}.`)
}
/** Ask which connecting barrier to remove at the investigator's location. */
function askRemove(g: Game, i: Investigator) {
	const l = loc(g, i.loc)!
	const opts = connected(g, l.id).filter((id) => barriersBetween(g, l.id, id) > 0)
	if (!opts.length) return say(g, 'There is no barrier here to remove.')
	if (opts.length === 1) return removeBarrier(g, l.id, opts[0])
	g.prompt = {
		kind: 'choose', inv: i.idx, title: 'Remove 1 barrier between your location and…',
		options: opts.map((id): Option => ({ id, label: `${locName(loc(g, id))} (${barriersBetween(g, l.id, id)} barrier${barriersBetween(g, l.id, id) > 1 ? 's' : ''})` })),
		then: 'deep:remove', data: l.id,
	}
}
defineStep('deep:remove', (g, s) => removeBarrier(g, s.data, s.choice))
defineStep('deep:removeHere', (g, _s, i) => i && askRemove(g, i))

const flashbackStep: Record<number, string[]> = { 5: ['flashback_5_story'], 6: ['flashback_6_story'], 7: ['flashback_7_story'], 8: ['flashback_8_story'] }
const MEM: Record<number, [string, string]> = {
	5: ['a_deal_with_joe_sargent', 'a deal with Joe Sargent'],
	6: ['a_followed_lead', 'a followed lead'],
	7: ['an_intervention', 'an intervention'],
	8: ['a_jailbreak', 'a jailbreak'],
}
function flashback(g: Game, i: Investigator, n: number) {
	g.flashbacks.push(n)
	g.memories.push(MEM[n][1])
	const roman = ['', '', '', '', '', 'V', 'VI', 'VII', 'VIII'][n]
	let extra = `Memory recovered: ${MEM[n][1]}.`
	if (n === 5) {
		const sq = locByCode(g, C.square)
		const here = active(g).filter((x) => x.loc === sq?.id)
		const who = here.find((x) => x === i) ?? here[0] ?? i
		take(g.setAside, C.joe)
		giveAsset(g, who, C.joe, true)
		extra += ` ${who.name} takes control of Joe Sargent.`
	}
	if (n === 6) {
		extra += ' One investigator may add Teachings of the Order to their deck.'
		now(g, { k: 'deep:teachingsWho', inv: i.idx })
	}
	if (n === 7) {
		g.bag.push('+1')
		extra += ' A +1 token is added to the chaos bag for the rest of the campaign.'
	}
	if (n === 8) now(g, { k: 'deep:jailbreak', inv: i.idx })
	guideNotice(g, `flashback_${n}`, `Flashback ${roman}`, flashbackStep[n], extra)
}
defineStep('deep:teachingsWho', (g, s, i) => {
	if (!i) return
	g.prompt = {
		kind: 'choose', inv: i.idx, title: 'Who adds Teachings of the Order to their deck?',
		options: [...active(g).map((x): Option => ({ id: String(x.idx), label: x.name, code: x.code })), { id: 'none', label: 'No one' }],
		then: 'deep:teachings',
	}
})
defineStep('deep:teachings', (g, s) => {
	if (s.choice === 'none') return
	const x = g.invs[Number(s.choice)]
	take(g.setAside, C.teachings)
	giveAsset(g, x, C.teachings, true)
	gainCard(g, x, C.teachings)
})
defineStep('deep:jailbreak', (g, _s, i) => {
	if (!i) return
	g.prompt = {
		kind: 'choose', inv: i.idx, title: 'Flashback VIII: remove one token from the chaos bag for the rest of the campaign',
		options: ['cultist', 'tablet', 'elder_thing'].map((t) => ({ id: t, label: `Remove ${t.replace('_', ' ')}`, disabled: !g.bag.includes(t) })),
		then: 'deep:jailbreakToken',
	}
})
defineStep('deep:jailbreakToken', (g, s) => {
	take(g.bag, s.choice)
	answer(g, 'flashback_8_choice', s.choice === 'elder_thing' ? 'cultist#2' : s.choice)
	logEffect(g, { type: 'remove_chaos_token', tokens: [s.choice] })
	say(g, `1 ${String(s.choice).replace('_', ' ')} token is removed from the chaos bag for the rest of the campaign.`)
})

export const deep: Scenario = {
	id: 'in_too_deep',
	art: { agenda: '07124', focus: C.shoggoth },
	rules: ['barriers_rule', 'location_adjacency'],
	sets: ['in_too_deep', 'creatures_of_the_deep', 'rising_tide', 'syzygy', 'the_locals', 'agents_of_cthulhu'],
	notInDeck: [C.shoggoth, C.ravager, C.young],
	setup(g) {
		g.grid = true
		g.agendas = C.agendas
		g.acts = [C.act]
		LAYOUT.forEach((row, y) => row.forEach((code, x) => addLoc(g, code, x, y)))
		RIGHT.forEach((row, y) =>
			row.forEach((n, x) => {
				const a = locAt(g, x, y)!
				const b = locAt(g, x + 1, y)!
				g.barriers[key(a.id, b.id)] = n
			}),
		)
		g.barriers[key(locAt(g, 0, 0)!.id, locAt(g, 0, 1)!.id)] = 1
		const coast = locByCode(g, C.coast)!
		coast.revealed = true
		coast.clues = 1
		for (const i of g.invs) i.loc = coast.id
		// keys: black on the hideout circled in the Campaign Log, the rest facedown
		const keys: Key[] = ['red', 'blue', 'green', 'yellow', 'purple', 'white', 'black']
		const circled = Object.entries(HIDEOUT_LOC).find(([id]) => g.campaign.decorated?.includes(`possible_hideouts.${id}`))
		g.keysAside = { up: circled ? ['black'] : [], down: shuffle(circled ? keys.filter((k) => k !== 'black') : keys, rng(g)) }
		if (circled) placeKey(g, 'black', locByCode(g, circled[1])!)
		g.setAside = [C.ravager, C.ravager, C.young, C.young, C.joe, C.teachings, C.shoggoth, C.mob]
		for (const c of [C.water, C.harbour, C.coast]) raiseFlood(g, locByCode(g, c)!)
		// suspects who are out for blood
		for (const [code, s] of Object.entries(SUSPECTS))
			if (logHas(g, `campaign_notes.${s.id}_out_for_blood`)) {
				const l = locByCode(g, SUSPECT_LOC[code])
				if (l) {
					const e = { uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: l.id, keys: [] }
					g.enemies.push(e)
					say(g, `${nameOf(code)} is out for blood and lurks at ${nameOf(l.code)}.`)
				}
			}
	},
	token(g, tok, i) {
		const h = hard(g)
		const l = loc(g, i.loc)
		switch (tok) {
			case 'skull': {
				const n = l ? eastOf(g, l) : 0
				return { v: -(h ? 2 : 1) * n, note: `-${h ? 2 : 1} for each location east of yours on the same row (${n}).` }
			}
			case 'cultist':
				return { v: h ? -4 : -2, note: 'If you fail, move to the connecting location to the east, ignoring all barriers.' }
			case 'tablet':
				return { v: h ? -5 : -3, note: 'If you fail, place 1 barrier between your location and a connecting location with no barriers.' }
			default: {
				const n = l ? barriersAround(g, l) : 0
				return { v: -(h ? 2 : 1) * n, note: `-X: X is ${h ? 'twice ' : ''}the number of barriers around your location (${n}).` }
			}
		}
	},
	tokenAfter(g, t, tok, i) {
		if (tok === 'cultist' || tok === 'tablet') t.after.push({ k: 'deep:token', inv: i.idx, tok })
	},
	shroud(g, l, s) {
		if (l.code === C.bridge) s += barriersAround(g, l)
		return s
	},
	enemyStat(g, e, stat, v) {
		if (e.code === C.ravager) v += loc(g, e.loc)?.flood ?? 0
		return v
	},
	aloof(g, e) {
		if (SUSPECTS[e.code]) return false
		return undefined
	},
	canMove(g, i, from, to) {
		return barriersBetween(g, from.id, to.id) === 0
	},
	air: () => false,
	endTurn(g, i) {
		const l = loc(g, i.loc)
		if (!l || l.flood !== 2) return
		const s = g.agenda.stage
		now(g, { k: 'damage', inv: i.idx, dmg: 1, hor: s >= 2 ? 1 : 0, src: 'The rising water' })
		if (s >= 3) discardRandom(g, i, s === 3 ? 1 : 2, 'the rising water')
	},
	agendaAdvanced(g, stage) {
		if (stage === 1) {
			for (const l of g.locs.filter((l) => hasTrait(l.code, 'coastal'))) raiseFlood(g, l)
			const extra = [C.ravager, C.ravager, C.young, C.young]
			for (const c of extra) take(g.setAside, c)
			g.encDeck = shuffle([...g.encDeck, ...g.encDiscard, ...extra], rng(g))
			g.encDiscard = []
		}
		if (stage === 2) {
			for (const l of g.locs.filter((l) => hasTrait(l.code, 'midtown'))) raiseFlood(g, l)
			take(g.setAside, C.mob)
			const e = spawnEnemy(g, C.mob, locByCode(g, C.square)!.id, null)
			if (e) placeKeyFacedown(g, e)
		}
		if (stage === 3) {
			for (const l of g.locs) raiseFlood(g, l)
			for (const x of active(g)) now(g, { k: 'deep:drawEnc', inv: x.idx })
		}
		if (stage === 4) {
			record(g, 'campaign_notes', 'innsmouth_was_consumed_by_the_rising_tide', 'Innsmouth was consumed by the rising tide.')
			answer(g, 'ask_consumed_by_rising_tide', 'yes')
			for (const x of active(g)) {
				x.defeated = true
				x.physical++
				say(g, `${x.name} is swallowed by the sea (defeated, 1 physical trauma).`)
			}
			now(g, { k: 'end', res: g.invs.some((x) => x.resigned) ? 'R1' : 'no_resolution_defeated' })
			return true
		}
	},
	actAdvanced(g) {
		record(g, 'campaign_notes', 'made_it_safely_to_their_vehicles', 'the investigators made it safely to their vehicles.')
		now(g, { k: 'end', res: 'R1' })
		return true
	},
	actReady: () => false,
	allOut(g) {
		if (g.invs.some((x) => x.resigned)) {
			record(g, 'campaign_notes', 'made_it_safely_to_their_vehicles', 'the investigators made it safely to their vehicles.')
			return 'R1'
		}
		return 'no_resolution_defeated'
	},
	finish(g) {
		if (!g.sd.answers || !('ask_consumed_by_rising_tide' in g.sd.answers)) answer(g, 'ask_consumed_by_rising_tide', null)
	},
	revealed(g, l) {
		if (l.code === C.square) spawnEnemy(g, C.shoggoth, l.id, null, { exhausted: true })
	},
	entered(g, i, l, from) {
		if (l.code === C.grocery && from && connected(g, l.id).includes(from)) addBarrier(g, l, loc(g, from)!)
		if (l.code === C.railroad && l.flood > 0) now(g, testStep(g, i, 'a', 2, 'treachery', 'Railroad Station', { onFail: [{ k: 'damage', inv: i.idx, dmg: 1, hor: 0, src: 'Railroad Station' }] }))
		if (l.code === C.harbour) {
			const w = locByCode(g, C.water)
			if (w && connected(g, l.id).includes(w.id))
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Innsmouth Harbour: move on to The House on Water Street?', options: [{ id: w.id, label: 'Move to The House on Water Street', code: w.code }], then: 'pickMove', optional: true }
		}
	},
	abilities(g, i) {
		const out: ScAbility[] = []
		const l = loc(g, i.loc)
		if (!l) return out
		const around = barriersAround(g, l)
		const parley = g.agendaSide.includes('07107') ? false : true
		const need = players(g) + 1
		if (around) out.push({ what: 'act', label: `Spend ${need} clues as a group: remove a barrier here`, actions: 0, on: 'act', code: C.act, disabled: groupClues(g) < need })
		const rem = (what: string, label: string, actions: number, ok = true) => around && out.push({ what, label: `Parley: ${label}`, actions, on: 'loc', disabled: !ok || !parley })
		if (!l.revealed) return out
		switch (l.code) {
			case C.eod:
				rem('eod', 'Intellect (3) to remove a barrier', 2)
				break
			case C.sawbone:
				rem('sawbone', `Willpower (${players(g)}) to remove a barrier`, 1)
				if (groupKeys(g).length >= 7 && !g.flashbacks.includes(7)) out.push({ what: 'fb7', label: 'Read Flashback VII', actions: 0, on: 'loc', disabled: !parley })
				break
			case C.slums:
				rem('slums', 'take 1 damage to remove a barrier', 0)
				break
			case C.water:
				rem('water', 'discard a card to remove a barrier', 0, i.hand.length > 0)
				break
			case C.jail:
				rem('jail', 'spend 3 resources to remove a barrier', 1, i.resources >= 3)
				if (i.keys.includes('black') && !g.flashbacks.includes(8)) out.push({ what: 'fb8', label: 'Read Flashback VIII', actions: 0, on: 'loc', disabled: !parley })
				break
			case C.ncg:
				rem('ncg', 'remove a barrier (no clues here)', 1, l.clues === 0)
				break
			case C.bookshop:
				rem('bookshop', 'draw an encounter card to remove a barrier', 2)
				if (groupKeys(g).length >= 5 && !g.flashbacks.includes(6)) out.push({ what: 'fb6', label: 'Read Flashback VI', actions: 0, on: 'loc', disabled: !parley })
				break
			case C.bridge:
				rem('bridge', 'add 2 curse tokens to remove a barrier', 1)
				break
			case C.grocery:
				rem('grocery', `your lowest skill (2) to remove a barrier`, 1)
				break
			case C.harbour:
				rem('harbour', 'remove a barrier', 2)
				break
			case C.square:
				if (around && connected(g, l.id).length > 1) out.push({ what: 'square', label: 'Parley: move a barrier to another path', actions: 1, on: 'loc', disabled: !parley })
				if (groupKeys(g).length >= 2 && !g.flashbacks.includes(5)) out.push({ what: 'fb5', label: 'Read Flashback V', actions: 0, on: 'loc', disabled: !parley })
				break
			case C.gilman:
				rem('gilman', 'Combat or Agility (2) to remove a barrier', 1)
				break
			case C.refinery:
				rem('refinery', 'discard an asset to remove a barrier', 1, i.play.some((c) => !c.enc))
				if (i.keys.length) out.push({ what: 'refineryMove', label: 'Move to a connecting location', actions: 0, on: 'loc' })
				break
			case C.railroad:
				out.push({ what: 'resign', label: 'Resign: escape the submerged town', actions: 1, on: 'loc', provoke: false })
				break
		}
		const joe = i.play.find((c) => c.code === C.joe)
		if (joe && joe.uses > 0) out.push({ what: 'joe', label: 'Joe Sargent: spend 1 ticket to move', actions: 0, code: C.joe, on: 'loc' })
		const t = i.play.find((c) => c.code === C.teachings && !c.exhausted)
		if (t) out.push({ what: 'teachings', label: 'Teachings of the Order', actions: 0, code: C.teachings, on: 'loc' })
		return out
	},
	ability(g, i, what) {
		const l = loc(g, i.loc)!
		const win = [{ k: 'deep:removeHere', inv: i.idx }]
		switch (what) {
			case 'act':
				spendGroupClues(g, players(g) + 1, i)
				return askRemove(g, i)
			case 'eod':
				return void now(g, testStep(g, i, 'i', 3, 'other', 'Parley: Esoteric Order of Dagon', { onWin: win }))
			case 'sawbone':
				return void now(g, testStep(g, i, 'w', players(g), 'other', 'Parley: Sawbone Alley', { onWin: win }))
			case 'slums':
				now(g, { k: 'damage', inv: i.idx, dmg: 1, hor: 0, direct: true, src: 'Shoreward Slums' })
				return askRemove(g, i)
			case 'water':
				g.prompt = { kind: 'pickHand', inv: i.idx, title: 'Discard 1 card to remove a barrier', count: 1, then: 'deep:waterDiscard' }
				return
			case 'jail':
				i.resources -= 3
				return askRemove(g, i)
			case 'ncg':
			case 'harbour':
				return askRemove(g, i)
			case 'bookshop':
				drawEncounter(g, i)
				return void g.steps.splice(1, 0, { k: 'deep:removeHere', inv: i.idx })
			case 'bridge':
				addTokens(g, 'curse', 2)
				return askRemove(g, i)
			case 'grocery': {
				const s = lowestSkill(g, i)
				return void now(g, testStep(g, i, s, 2, 'other', `Parley: First National Grocery (${SKILL_NAME[s]})`, { onWin: win }))
			}
			case 'gilman':
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'Gilman House: which skill?',
					options: [
						{ id: 'c', label: `Combat (${i.skills.c}) vs 2` },
						{ id: 'a', label: `Agility (${i.skills.a}) vs 2` },
					],
					then: 'deep:gilman',
				}
				return
			case 'refinery':
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Discard an asset', options: i.play.filter((c) => !c.enc).map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'deep:refineryAsset' }
				return
			case 'refineryMove':
			case 'joe': {
				if (what === 'joe') {
					const j = i.play.find((c) => c.code === C.joe)!
					j.uses--
					if (!j.uses) {
						discardInPlay(g, i, j)
						say(g, 'Joe Sargent is out of tickets and leaves for good.')
					}
				}
				const opts = connected(g, l.id).filter((id) => barriersBetween(g, l.id, id) === 0 && (what !== 'joe' || loc(g, id)!.flood < 2))
				if (!opts.length) return say(g, 'There is nowhere to go.')
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Move to a connecting location', options: opts.map((id) => ({ id, label: locName(loc(g, id)) })), then: 'pickMove' }
				return
			}
			case 'square': {
				const from = connected(g, l.id).filter((id) => barriersBetween(g, l.id, id) > 0)
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Move a barrier from…', options: from.map((id) => ({ id, label: locName(loc(g, id)) })), then: 'deep:squareFrom' }
				return
			}
			case 'resign':
				return resign(g, i, `${i.name} escapes the submerged town (resigned).`)
			case 'fb5':
				return flashback(g, i, 5)
			case 'fb6':
				return flashback(g, i, 6)
			case 'fb7':
				return flashback(g, i, 7)
			case 'fb8':
				return flashback(g, i, 8)
			case 'teachings': {
				const done: string[] = g.sd.teachingsUsed ?? []
				const was = (k: string) => done.includes(k) || g.campaign.has.includes(`hidden.teachings_${k}`)
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'Teachings of the Order: choose an effect you have not chosen this campaign',
					options: [
						{ id: 'curse', label: 'Remove all curse tokens from the chaos bag', disabled: was('curse') },
						{ id: 'flood', label: 'Remove a flood token from a location', disabled: was('flood') },
						{ id: 'defeat', label: 'Defeat a non-Elite enemy at your location', disabled: was('defeat') || !g.enemies.some((e) => e.loc === l.id && !hasTrait(e.code, 'elite')) },
					],
					then: 'deep:teachingsUse', optional: true,
				}
				return
			}
		}
	},
	encounter(g, i, code) {
		const l = loc(g, i.loc)
		switch (code) {
			case C.emerging: {
				const full = l?.flood === 2
				spawnEnemy(g, code, i.loc, full ? i : null, { exhausted: !full })
				return true
			}
			case C.invasion: {
				g.encDeck = shuffle([...g.encDeck, ...g.encDiscard], rng(g))
				g.encDiscard = []
				g.encDiscard.push(code)
				if (!l) return true
				for (const x of g.locs.filter((x) => x.y === l.y && x.x > l.x)) {
					const found = discardUntil(g, (c) => ENC[c]?.type === 'enemy' && hasTrait(c, 'deep one') && /Hunter\./.test(ENC[c].text ?? ''))
					if (!found) break
					spawnEnemy(g, found, x.id, null)
				}
				return true
			}
			case C.pulled:
				g.encDiscard.push(code)
				now(g, testStep(g, i, 'w', 3, 'treachery', 'Pulled Back', { onFail: [{ k: 'deep:pulled', inv: i.idx }] }))
				return true
			case C.inundated: {
				g.encDiscard.push(code)
				if (!l) return true
				let n = 0
				for (const id of connected(g, l.id)) if (barriersBetween(g, l.id, id) === 0 && addBarrier(g, l, loc(g, id)!)) n++
				if (!n) now(g, { k: 'surge', inv: i.idx })
				return true
			}
		}
		return false
	},
	engaged(g, e, i) {
		if (e.code === C.ravager) now(g, testStep(g, i, 'c', 2, 'treachery', 'Ravager from the Deep', { onFail: [{ k: 'deep:ravager', inv: i.idx }] }))
		if (e.code === C.emerging && (loc(g, i.loc)?.flood ?? 0) > 0) now(g, { k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false })
	},
	status(g) {
		const n = Object.values(g.barriers).reduce((a, b) => a + b, 0)
		return [`Barriers left: ${n}`]
	},
}

defineStep('deep:drawEnc', (g, _s, i) => i && drawEncounter(g, i))
defineStep('deep:token', (g, s, i) => {
	if (!i || g.test?.success) return
	const l = loc(g, i.loc)
	if (!l) return
	if (s.tok === 'cultist') {
		const e = eastLoc(g, l)
		if (e) moveTo(g, i, e.id)
	}
	if (s.tok === 'tablet') {
		const opts = connected(g, l.id).filter((id) => barriersBetween(g, l.id, id) === 0 && loc(g, id)!.code !== C.coast && l.code !== C.coast)
		if (!opts.length) return
		if (opts.length === 1) return void addBarrier(g, l, loc(g, opts[0])!)
		g.prompt = { kind: 'choose', inv: i.idx, title: 'Place 1 barrier between your location and…', options: opts.map((id) => ({ id, label: locName(loc(g, id)) })), then: 'deep:place', data: l.id }
	}
})
defineStep('deep:place', (g, s) => {
	const a = loc(g, s.data)
	const b = loc(g, s.choice)
	if (a && b) addBarrier(g, a, b)
})
defineStep('deep:pulled', (g, _s, i) => {
	if (!i) return
	const l = loc(g, i.loc)
	const e = l && eastLoc(g, l)
	if (e) moveTo(g, i, e.id)
	const here = loc(g, i.loc)
	if (here && i.keys.length) {
		for (const k of i.keys) (here.keys.push(k), here.hiddenKeys.push(k))
		say(g, `${i.name} loses hold of their keys.`)
		i.keys = []
	}
})
defineStep('deep:ravager', (g, _s, i) => {
	const l = i && loc(g, i.loc)
	const w = l && westLoc(g, l)
	if (l && w) addBarrier(g, l, w)
})
defineStep('deep:waterDiscard', (g, s, i) => {
	if (!i) return
	const c = i.hand.find((x) => x.uid === s.uids[0])
	if (c) {
		i.hand = i.hand.filter((x) => x !== c)
		i.discard.push(c)
	}
	askRemove(g, i)
})
defineStep('deep:gilman', (g, s, i) => i && now(g, testStep(g, i, s.choice, 2, 'other', 'Parley: Gilman House', { onWin: [{ k: 'deep:removeHere', inv: i.idx }] })))
defineStep('deep:refineryAsset', (g, s, i) => {
	if (!i) return
	const c = i.play.find((x) => x.uid === Number(s.choice))
	if (c) discardInPlay(g, i, c)
	askRemove(g, i)
})
defineStep('deep:squareFrom', (g, s, i) => {
	const l = i && loc(g, i.loc)
	if (!l || !i) return
	const to = connected(g, l.id).filter((id) => id !== s.choice && loc(g, id)!.code !== C.coast)
	g.prompt = { kind: 'choose', inv: i.idx, title: '…to the path toward', options: to.map((id) => ({ id, label: locName(loc(g, id)) })), then: 'deep:squareTo', data: s.choice }
})
defineStep('deep:squareTo', (g, s, i) => {
	const l = i && loc(g, i.loc)
	if (!l) return
	const k = linkKey(l.id, s.data)
	if (!g.barriers[k]) return
	g.barriers[k]--
	if (!g.barriers[k]) delete g.barriers[k]
	g.barriers[linkKey(l.id, s.choice)] = (g.barriers[linkKey(l.id, s.choice)] ?? 0) + 1
	say(g, 'A barrier is moved to another path.')
})
defineStep('deep:teachingsUse', (g, s, i) => {
	if (!i || s.choice === 'skip') return
	const t = i.play.find((c) => c.code === C.teachings)
	if (t) t.exhausted = true
	g.sd.teachingsUsed = [...(g.sd.teachingsUsed ?? []), s.choice]
	logEffect(g, { type: 'campaign_log', section: 'hidden', id: `teachings_${s.choice}`, text: 'used' })
	const l = loc(g, i.loc)!
	if (s.choice === 'curse') removeTokens(g, 'curse', 99)
	if (s.choice === 'flood') {
		const opts = g.locs.filter((x) => x.flood > 0 && !hasTrait(x.code, 'sanctum'))
		if (opts.length === 1) lowerFlood(g, opts[0])
		else if (opts.length) g.prompt = { kind: 'choose', inv: i.idx, title: 'Remove a flood token from…', options: opts.map((x) => ({ id: x.id, label: locName(x) })), then: 'deep:unflood' }
	}
	if (s.choice === 'defeat') {
		const opts = g.enemies.filter((e) => e.loc === l.id && !hasTrait(e.code, 'elite'))
		if (opts.length === 1) defeatEnemy(g, opts[0], i)
		else if (opts.length) g.prompt = { kind: 'choose', inv: i.idx, title: 'Defeat which enemy?', options: opts.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })), then: 'deep:teachDefeat' }
	}
})
defineStep('deep:unflood', (g, s) => {
	const l = loc(g, s.choice)
	if (l) lowerFlood(g, l)
})
defineStep('deep:teachDefeat', (g, s, i) => {
	const e = g.enemies.find((x) => x.uid === Number(s.choice))
	if (e && i) defeatEnemy(g, e, i)
})
