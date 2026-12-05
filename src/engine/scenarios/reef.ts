// Scenario IV: Devil Reef. Sail the Fishing Vessel between the islands of Devil Reef, explore the
// Tidal Tunnels beneath them, and claim the purple, white and black keys from the Unfathomable Depths.
import { ENC, hasTrait } from '../../data/data'
import {
	active,
	addLoc,
	connected,
	answer,
	defineStep,
	drawPlayer,
	gainRes,
	giveAsset,
	groupCluesAt,
	groupKeys,
	guideNotice,
	hard,
	link,
	loc,
	locAt,
	locByCode,
	locName,
	logHas,
	nameOf,
	notice,
	now,
	placeKey,
	players,
	raiseFlood,
	record,
	resign,
	rng,
	say,
	spawnEnemy,
	spendGroupClues,
	testStep,
	type Game,
	type Investigator,
	type Key,
	type Location,
	type Option,
} from '../engine'
import { pick, shuffle } from '../rng'
import type { ScAbility, Scenario } from '../scenario'
import { driveTo, enterVehicle, leaveVehicle, riders, vehicleOf } from './vehicles'

const C = {
	agenda1: ['07164', '07165'],
	agenda2: '07166',
	terror: ['07164b', '07165b'],
	act: '07167',
	churning: '07168',
	islands: ['07169', '07170', '07171', '07172', '07173'],
	lonely: '07169',
	cove: '07170',
	waveworn: '07171',
	marshes: '07172',
	blackReef: '07173',
	bootleggerA: '07174a',
	bootleggerB: '07174b',
	depths: [
		['07175a', '07175b'],
		['07176a', '07176b'],
		['07177a', '07177b'],
	],
	vessel: '07178',
	idol: '07179',
	mantle: '07180',
	headdress: '07181',
	predator: '07182',
	hunting: '07183',
	shapes: '07184',
	ambush: '07185',
	horrors: '07186',
	stowaway: '07187',
	dragged: '07188',
	dawson: '07082',
	elina: '07083',
}
// the Y'ha-nthlei locations: which key they hold, which keys and clues claim it, and the flashback
const DEPTHS: Record<string, { key: Key; need: [Key, Key]; per: number; fb: number; relic: string }> = {
	'07175a': { key: 'purple', need: ['red', 'blue'], per: 2, fb: 9, relic: C.idol },
	'07175b': { key: 'purple', need: ['green', 'yellow'], per: 3, fb: 9, relic: C.idol },
	'07176a': { key: 'white', need: ['red', 'yellow'], per: 2, fb: 10, relic: C.mantle },
	'07176b': { key: 'white', need: ['blue', 'green'], per: 3, fb: 10, relic: C.mantle },
	'07177a': { key: 'black', need: ['red', 'green'], per: 2, fb: 11, relic: C.headdress },
	'07177b': { key: 'black', need: ['blue', 'yellow'], per: 3, fb: 11, relic: C.headdress },
}
const MEMORY: Record<number, [string, string]> = {
	9: ['discovery_of_a_strange_idol', 'discovery of a strange idol'],
	10: ['discovery_of_an_unholy_mantle', 'discovery of an unholy mantle'],
	11: ['discovery_of_a_mystical_relic', 'discovery of a mystical relic'],
}
const ISLAND_POS: [number, number][] = [
	[3, -3],
	[-1, -1],
	[7, -1],
	[-1, 3],
	[7, 3],
]
const CHURN_POS: [number, number] = [3, 0]
const isOcean = (l: Location | undefined) => !!l && hasTrait(l.code, 'ocean')

function nextTunnel(g: Game): string | null {
	return (g.sd.tunnels as string[]).shift() ?? null
}
function nextDepths(g: Game): string | null {
	return (g.sd.depthsAside as string[]).shift() ?? null
}
/** Put a location next to (x,y) at the first free spot among the given directions. */
function placeNext(g: Game, code: string | null, at: Location, dirs: [number, number][], avoid: Location[] = []): Location | null {
	if (!code) return null
	for (const [dx, dy] of dirs) {
		const x = at.x + dx
		const y = at.y + dy
		if (locAt(g, x, y)) continue
		if (avoid.some((a) => Math.abs(a.x - x) + Math.abs(a.y - y) === 1)) continue
		const l = addLoc(g, code, x, y)
		// tunnels belong to the island they emerged from (they never connect to another island's tunnels)
		g.sd.cluster = { ...(g.sd.cluster ?? {}), [l.id]: g.sd.cluster?.[at.id] ?? at.id }
		say(g, `${ENC[code]?.backName || 'A location'} emerges next to ${locName(at)}.`)
		return l
	}
	return null
}
const DOWN: [number, number] = [0, 1]
const LEFT: [number, number] = [-1, 0]
const RIGHT: [number, number] = [1, 0]
const UP: [number, number] = [0, -1]

function flashback(g: Game, i: Investigator, code: string) {
	const d = DEPTHS[code]
	const l = locByCode(g, code)!
	// claim the key and its relic
	const n = l.keys.indexOf(d.key)
	if (n >= 0) (l.keys.splice(n, 1), l.hiddenKeys.splice(n, 1))
	i.keys.push(d.key)
	const relic = giveAsset(g, i, d.relic)
	relic.keys = []
	g.flashbacks.push(d.fb)
	g.memories.push(MEMORY[d.fb][1])
	say(g, `${i.name} claims the ${d.key} key and ${nameOf(d.relic)}.`)
	guideNotice(g, `flashback_${d.fb}`, `Flashback ${['IX', 'X', 'XI'][d.fb - 9]}`, [`flashback_${d.fb}_story`], `Memory recovered: ${MEMORY[d.fb][1]}. ${i.name} takes control of the ${d.key} key and ${nameOf(d.relic)}.`)
}

export const reef: Scenario = {
	id: 'devil_reef',
	art: { agenda: '07166', focus: C.vessel },
	rules: ['location_adjacency_rule', 'vehicles_rule', 'vehicles_rule_1', 'vehicles_rule_2', 'vehicles_rule_3'],
	rulesExtra: [{ title: 'Struggle for air', text: 'If you begin your turn at a fully flooded location, you must enter an unflooded or partially flooded location or a vehicle before your turn ends, or take 5 direct damage. While you are in the Fishing Vessel your location counts as unflooded.' }],
	sets: ['devil_reef', 'agents_of_hydra', 'creatures_of_the_deep', 'flooded_caverns', 'malfunction', 'rising_tide'],
	setup(g) {
		g.grid = true
		const devil = logHas(g, 'memories_recovered.battle_with_a_horrifying_devil')
		g.sd.version = devil ? 0 : 1
		g.agendas = [C.agenda1[g.sd.version], C.agenda2]
		g.acts = [C.act]
		g.keysAside = { up: ['purple', 'white', 'black'], down: shuffle<Key>(['yellow', 'green', 'red', 'blue'], rng(g)) }
		const churn = addLoc(g, C.churning, ...CHURN_POS)
		churn.revealed = true
		churn.flood = 2
		const islands = shuffle(C.islands, rng(g))
		islands.forEach((code, n) => link(g, churn, addLoc(g, code, ...ISLAND_POS[n])))
		g.vehicles = [{ id: 'V1', code: C.vessel, loc: churn.id, running: true, driver: null, movedRound: 0 }]
		for (const i of g.invs) {
			i.loc = churn.id
			i.vehicle = 'V1'
			// Elina Harper sits this one out
			i.deck = i.deck.filter((c) => c.code !== C.elina)
		}
		// Unfathomable Depths: one version of each
		g.sd.depthsAside = shuffle(C.depths.map((p) => p[pick(2, rng(g))]), rng(g))
		g.sd.tunnels = shuffle([C.bootleggerA, C.bootleggerB, '07102', '07102', '07103', '07103', '07104', '07104'], rng(g))
		g.setAside = [C.idol, C.mantle, C.headdress]
		// Thomas Dawson joins the lead investigator
		const lead = g.invs[0]
		if (logHas(g, 'campaign_notes.mission_succeeded')) giveAsset(g, lead, C.dawson)
		else lead.deck = shuffle([...lead.deck, { uid: g.uid++, code: C.dawson }], rng(g))
	},
	air: () => true,
	breathes: (g, i) => !!i.vehicle,
	token(g, tok) {
		const h = hard(g)
		switch (tok) {
			case 'skull': {
				const n = groupKeys(g).length
				return { v: -(n + (h ? 1 : 0)), note: `-X: X is ${h ? '1 more than ' : ''}the number of keys the investigators control (${n}).` }
			}
			case 'cultist':
				return { v: h ? -3 : -2, note: 'If you fail and this is an attack or evasion attempt against a Deep One, it engages you.' }
			case 'tablet':
				return { v: h ? -4 : -3, note: 'If you fail and you are not in a vehicle, take 1 damage.' }
			default:
				return { v: h ? -5 : -4, note: 'If you fail and your location has a key on it, take 1 horror.' }
		}
	},
	tokenAfter(g, t, tok, i) {
		t.after.push({ k: 'reef:token', inv: i.idx, tok, kind: t.kind, target: t.target })
	},
	connect(g, l, ids) {
		// Churning Waters and the islands connect only through their connection icons
		const churn = (x: Location | undefined) => x?.code === C.churning
		const island = (x: Location | undefined) => !!x && C.islands.includes(x.code)
		const cl = (x: Location | undefined) => (x ? g.sd.cluster?.[x.id] ?? x.id : '')
		return ids.filter((id) => {
			const o = loc(g, id)
			if (churn(l)) return island(o)
			if (churn(o)) return island(l)
			return cl(l) === cl(o)
		})
	},
	moveCost(g, i, from, to) {
		return isOcean(from) && isOcean(to) && !i.vehicle ? 1 : 0
	},
	enemyCanEnter(g, e, to) {
		if (C.terror.includes(e.code) && hasTrait(to.code, 'cave')) return false
		return true
	},
	spawnAt(g, code) {
		if (C.terror.includes(code)) return g.vehicles[0]?.loc ?? locByCode(g, C.churning)!.id
		return undefined
	},
	revealed(g, l) {
		switch (l.code) {
			case C.lonely: {
				const a = placeNext(g, nextTunnel(g), l, [LEFT, RIGHT, DOWN])
				placeNext(g, nextTunnel(g), l, [RIGHT, DOWN, LEFT], a ? [a] : [])
				break
			}
			case C.cove: {
				const t = placeNext(g, nextTunnel(g), l, [DOWN, LEFT, RIGHT])
				if (t) placeNext(g, nextDepths(g), t, [DOWN, LEFT, RIGHT])
				break
			}
			case C.waveworn: {
				raiseFlood(g, l)
				const a = placeNext(g, nextDepths(g), l, [DOWN, LEFT, RIGHT])
				const b = placeNext(g, nextTunnel(g), l, [LEFT, RIGHT, DOWN], a ? [a] : [])
				placeNext(g, nextTunnel(g), l, [RIGHT, LEFT, DOWN], [a, b].filter((x): x is Location => !!x))
				break
			}
			case C.marshes:
				raiseFlood(g, l)
				placeNext(g, nextTunnel(g), l, [DOWN, LEFT, RIGHT])
				break
			case C.blackReef: {
				raiseFlood(g, l)
				const a = placeNext(g, nextTunnel(g), l, [LEFT, RIGHT])
				const b = placeNext(g, nextTunnel(g), l, [DOWN, UP], a ? [a] : [])
				if (a && b) placeNext(g, nextDepths(g), a, [[b.x - a.x, 0], [0, b.y - a.y]])
				break
			}
		}
		const d = DEPTHS[l.code]
		if (d) placeKey(g, d.key, l)
	},
	agendaAdvanced(g, stage) {
		if (stage === 1) {
			const code = C.terror[g.sd.version]
			spawnEnemy(g, code, g.vehicles[0]?.loc ?? locByCode(g, C.churning)!.id, null)
			g.sd.terrorOut = true
		}
		if (stage === 2) {
			record(g, 'campaign_notes', 'tide_has_grown_stronger', 'the tide has grown stronger.')
			answer(g, 'ask_tide_has_grown_stronger', 'cheat')
		}
	},
	actReady: () => false,
	check(g) {
		if (g.over || g.sd.won) return
		const have = [...groupKeys(g), ...g.actKeys]
		if (['purple', 'white', 'black'].every((k) => have.includes(k as Key))) {
			g.sd.won = true
			now(g, { k: 'advanceAct' })
		}
	},
	finish(g) {
		if (!g.sd.answers || !('ask_tide_has_grown_stronger' in g.sd.answers)) answer(g, 'ask_tide_has_grown_stronger', null)
		const terror = C.terror[g.sd.version]
		answer(g, 'ask_terror_of_devil_reef', !g.sd.terrorOut ? 'agenda_1' : g.victory.includes(terror) ? 'victory_display' : 'in_play')
		// Interlude III asks where the purple, white and black keys ended up
		const kept = [...g.actKeys, ...g.invs.filter((i) => !i.defeated).flatMap((i) => i.keys)]
		for (const k of ['purple', 'white', 'black'] as Key[]) answer(g, `ask_${k}_key`, kept.includes(k) ? `${k}_key` : null)
	},
	abilities(g, i) {
		const out: ScAbility[] = []
		const l = loc(g, i.loc)
		if (!l) return out
		const v = vehicleOf(g, i)
		const vessel = g.vehicles[0]
		if (v) {
			const broken = (v.malfunction ?? 0) > 0
			out.push({ what: 'sail', label: 'Fishing Vessel: sail to a connecting Ocean location', actions: 1, on: 'vehicle', target: v.id, code: C.vessel, disabled: broken })
			if (broken) out.push({ what: 'fix', label: 'Malfunction: Intellect (3) to fix the vessel', actions: 1, on: 'vehicle', target: v.id, code: '07099' })
			if (!i.used.includes('vehicle@round')) out.push({ what: 'leave', label: 'Leave the Fishing Vessel', actions: 0, on: 'vehicle', target: v.id })
			if (l.code === C.churning) out.push({ what: 'escape', label: 'Resign: sail away from Devil Reef', actions: 1, on: 'loc', provoke: false })
		} else if (vessel && vessel.loc === l.id && !i.used.includes('vehicle@round')) {
			const blocked = i.threat.some((t) => t.code === C.dragged) || g.enemies.some((e) => e.code === C.hunting && e.engaged === i.idx) || (g.sd.noBoard ?? []).includes(`${i.idx}@${g.round}`)
			out.push({ what: 'enter', label: 'Climb into the Fishing Vessel', actions: 0, on: 'vehicle', target: vessel.id, code: C.vessel, disabled: blocked })
		}
		const d = DEPTHS[l.code]
		if (d && l.revealed && l.keys.includes(d.key)) {
			const here = active(g).filter((x) => x.loc === l.id).flatMap((x) => x.keys)
			const need = d.per * players(g)
			out.push({
				what: 'claim', label: `Spend ${need} clues with the ${d.need[0]} and ${d.need[1]} keys: claim the ${d.key} key`, actions: 0, on: 'loc',
				disabled: !(here.includes(d.need[0]) && here.includes(d.need[1]) && groupCluesAt(g, l.id) >= need),
			})
		}
		if (l.revealed && l.code === C.marshes && i.keys.includes('purple') && !g.sd.usedMarshes)
			out.push({ what: 'marshes', label: 'Look at the revealed side of a Tidal Tunnel', actions: 1, on: 'loc' })
		if (l.revealed && l.code === C.bootleggerA && i.keys.includes('white') && !g.sd.usedBootA) out.push({ what: 'bootA', label: 'Draw 3 cards (once per game)', actions: 1, on: 'loc' })
		if (l.revealed && l.code === C.bootleggerB && i.keys.includes('black') && !g.sd.usedBootB) out.push({ what: 'bootB', label: 'Gain 5 resources (once per game)', actions: 1, on: 'loc' })
		const mantle = i.play.find((c) => c.code === C.mantle && !c.exhausted)
		if (mantle && l.flood > 0) out.push({ what: 'mantle', label: 'Awakened Mantle: move to a connecting flooded location', actions: 0, code: C.mantle, on: 'loc' })
		return out
	},
	ability(g, i, what) {
		const l = loc(g, i.loc)!
		const v = vehicleOf(g, i)
		switch (what) {
			case 'sail': {
				if (!v) return
				const opts = (g.links.filter((k) => k.split('|').includes(v.loc)).map((k) => k.split('|').find((x) => x !== v.loc)!) as string[]).filter((id) => isOcean(loc(g, id)))
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Sail to…', options: opts.map((id): Option => ({ id, label: locName(loc(g, id)), code: loc(g, id)!.revealed ? loc(g, id)!.code : undefined })), then: 'reef:sail' }
				return
			}
			case 'fix':
				return void now(g, testStep(g, i, 'i', 3, 'other', 'Fix the Malfunction', { onWin: [{ k: 'reef:fixed' }] }))
			case 'leave':
				return leaveVehicle(g, i)
			case 'enter':
				return enterVehicle(g, i, g.vehicles[0])
			case 'escape': {
				const crew = riders(g, v!)
				for (const x of crew) {
					for (const k of ['purple', 'black', 'white'] as Key[]) {
						const n = x.keys.indexOf(k)
						if (n >= 0) (x.keys.splice(n, 1), g.actKeys.push(k))
					}
				}
				g.vehicles = []
				for (const x of crew) resign(g, x, `${x.name} sails away from Devil Reef (resigned).`)
				return
			}
			case 'claim': {
				const d = DEPTHS[l.code]
				spendGroupClues(g, d.per * players(g), i, l.id)
				return flashback(g, i, l.code)
			}
			case 'marshes': {
				g.sd.usedMarshes = 1
				const hidden = g.locs.filter((x) => !x.revealed && !C.islands.includes(x.code))
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Look at which location?', options: hidden.map((x) => ({ id: x.id, label: `${locName(x)} (${x.x},${x.y})` })), then: 'reef:peek' }
				return
			}
			case 'bootA':
				g.sd.usedBootA = 1
				return drawPlayer(g, i, 3)
			case 'bootB':
				g.sd.usedBootB = 1
				gainRes(g, i, 5)
				return say(g, `${i.name} gains 5 resources.`)
			case 'mantle': {
				const m = i.play.find((c) => c.code === C.mantle)
				if (m) m.exhausted = true
				const opts = connected(g, l.id).map((id) => loc(g, id)!).filter((x) => x.flood > 0)
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Move to a connecting flooded location', options: opts.map((x) => ({ id: x.id, label: locName(x) })), then: 'pickMove' }
				return
			}
		}
	},
	encounter(g, i, code) {
		const l = loc(g, i.loc)
		const flood = l?.flood ?? 0
		switch (code) {
			case C.shapes:
				g.encDiscard.push(code)
				now(g, testStep(g, i, 'w', 2 + flood, 'treachery', 'Shapes in the Water', { onFail: [{ k: 'damage', inv: i.idx, dmg: 0, hor: 2, src: 'Shapes in the Water' }] }))
				return true
			case C.horrors:
				g.encDiscard.push(code)
				now(g, testStep(g, i, 'a', 2 + flood, 'treachery', 'Horrors from the Deep', { onFail: [{ k: 'damage', inv: i.idx, dmg: 2, hor: 0, src: 'Horrors from the Deep' }] }))
				return true
			case C.ambush:
				g.agendaSide.push(code)
				say(g, 'Aquatic Ambush is put into play next to the agenda.')
				return true
			case C.stowaway: {
				g.encDiscard.push(code)
				const crew = active(g).filter((x) => x.vehicle)
				if (!crew.length) return now(g, { k: 'surge', inv: i.idx }), true
				for (const x of crew) now(g, { k: 'reef:stowaway', inv: x.idx })
				return true
			}
			case C.dragged:
				if (i.vehicle) leaveVehicle(g, i, false)
				i.threat.push({ uid: g.uid++, code, owner: i.idx, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0, enc: true })
				return true
		}
		return false
	},
	engaged(g, e, i) {
		if (e.code === C.predator && (i.clues || i.keys.length)) {
			const opts: Option[] = [...(i.clues ? [{ id: 'clue', label: 'Move 1 clue to it' }] : []), ...[...new Set(i.keys)].map((k) => ({ id: k, label: `Move the ${k} key to it` }))]
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Deep One Predator: it takes 1 of your clues or keys', options: opts, then: 'reef:predator', data: e.uid }
		}
		if (e.code === C.hunting) {
			if (i.vehicle) leaveVehicle(g, i, false)
			else {
				i.resources = Math.max(0, i.resources - 2)
				say(g, `${i.name} loses 2 resources.`)
			}
		}
	},
	evaded(g, e, i) {
		if (e.code === C.predator) {
			i.clues += e.clues ?? 0
			i.keys.push(...e.keys)
			e.clues = 0
			e.keys = []
		}
	},
	defeat(g, e) {
		if (e.code === C.terror[1]) {
			e.damage = 0
			e.exhausted = true
			e.noReady = true
			e.engaged = null
			say(g, 'The Terror of Devil Reef sinks beneath the waves — but it will be back.')
			return true
		}
		return false
	},
	status(g) {
		const have = [...groupKeys(g), ...g.actKeys]
		return [`Keys to claim: ${(['purple', 'white', 'black'] as Key[]).map((k) => (have.includes(k) ? `~~${k}~~` : k)).join(', ')}`]
	},
	allOut(g) {
		return g.invs.some((x) => x.resigned) ? 'R1' : 'no_resolution'
	},
}

defineStep('reef:token', (g, s, i) => {
	if (!i) return
	const failed = !g.test?.success
	const h = hard(g)
	if (!(failed || h)) return
	if (s.tok === 'cultist' && (s.kind === 'fight' || s.kind === 'evade')) {
		const e = g.enemies.find((x) => x.uid === s.target)
		if (e && hasTrait(e.code, 'deep one')) {
			e.engaged = i.idx
			e.loc = i.loc
			say(g, `${nameOf(e.code)} lunges at ${i.name}.`)
			now(g, { k: 'afterEngage', enemy: e.uid, inv: i.idx })
		}
	}
	if (s.tok === 'tablet' && !i.vehicle) now(g, { k: 'tokenDamage', inv: i.idx, dmg: 1 })
	if (s.tok === 'elder_thing' && (loc(g, i.loc)?.keys.length ?? 0) > 0) now(g, { k: 'tokenDamage', inv: i.idx, hor: 1 })
})
defineStep('reef:sail', (g, s) => {
	const v = g.vehicles[0]
	if (v) driveTo(g, v, s.choice)
})
defineStep('reef:fixed', (g) => {
	const v = g.vehicles[0]
	if (v && v.malfunction) v.malfunction--
	say(g, 'The Fishing Vessel is working again.')
})
defineStep('reef:peek', (g, s) => {
	const l = loc(g, s.choice)
	if (l) notice(g, { kind: 'notice', style: 'location', title: nameOf(l.code), code: l.code, text: `${locName(l)} is ${nameOf(l.code)}.` })
})
defineStep('reef:stowaway', (g, _s, i) => {
	if (!i) return
	g.prompt = {
		kind: 'choose', inv: i.idx, title: 'Stowaway: take 1 damage and 1 horror, or leave the vessel',
		options: [
			{ id: 'hurt', label: 'Take 1 damage and 1 horror' },
			{ id: 'leave', label: 'Leave the vessel (no re-entering this round)' },
		],
		then: 'reef:stowawayChoice',
	}
})
defineStep('reef:stowawayChoice', (g, s, i) => {
	if (!i) return
	if (s.choice === 'hurt') now(g, { k: 'damage', inv: i.idx, dmg: 1, hor: 1, src: 'Stowaway' })
	else {
		leaveVehicle(g, i, false)
		g.sd.noBoard = [...(g.sd.noBoard ?? []), `${i.idx}@${g.round}`]
	}
})
defineStep('reef:predator', (g, s, i) => {
	const e = g.enemies.find((x) => x.uid === s.data)
	if (!e || !i) return
	if (s.choice === 'clue') {
		i.clues--
		e.clues = (e.clues ?? 0) + 1
	} else {
		const n = i.keys.indexOf(s.choice)
		if (n >= 0) i.keys.splice(n, 1)
		e.keys.push(s.choice)
	}
	say(g, `The Deep One Predator snatches something from ${i.name}.`)
})
