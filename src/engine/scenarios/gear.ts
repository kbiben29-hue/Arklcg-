// Scenario V: Horror in High Gear. Drive the Old Innsmouth Road to Falcon Point. The road is a row of
// columns (rear on the left, front on the right); each location connects to every location in the
// columns just behind and just ahead of it.
import { ENC, hasTrait } from '../../data/data'
import {
	active,
	addLoc,
	agendaCard,
	discardRandom,
	discardUntil,
	drawEncounter,
	hard,
	hunterMove,
	loc,
	locName,
	nameOf,
	notice,
	now,
	players,
	removeLoc,
	revealLocation,
	rng,
	say,
	spawnEnemy,
	testStep,
	defineStep,
	groupCluesAt,
	spendGroupClues,
	type Game,
	type Location,
	type Option,
	type Vehicle,
} from '../engine'
import { pick, shuffle } from '../rng'
import { askDiscardAsset } from '../encounter'
import type { ScAbility, Scenario } from '../scenario'
import { enterVehicle, leaveVehicle, riders, vehicleOf } from './vehicles'

const C = {
	agenda1: ['07199', '07200'],
	agenda2: '07201',
	terror: '07199b',
	act: '07202',
	falcon: '07203',
	roads: ['07204a', '07204b', '07204c', '07205a', '07205b', '07206a', '07206b', '07207a', '07207b', '07208a', '07208b', '07208c', '07209a', '07209b'],
	longWay: '07210',
	dawsonCar: '07211a',
	elinaCar: '07212a',
	motorcar: '07213',
	van: '07214',
	assassin: '07215',
	bumpy: '07216',
	cantSee: '07217',
	eyes: '07218',
	catching: '07219',
}
const isVehicleEnemy = (code: string) => ENC[code]?.type === 'enemy' && hasTrait(code, 'vehicle')

/** "Road X" on a location */
const roadX = (code: string) => Number((ENC[code]?.text ?? '').match(/Road (\d)\./)?.[1] ?? 0)
export const rearmost = (g: Game) => {
	const x = Math.min(...g.locs.map((l) => l.x))
	return g.locs.filter((l) => l.x === x).sort((a, b) => a.y - b.y)[0]
}
/** What a road location takes from a vehicle that leaves it: [clues per rider, kind, amount per unpaid clue]. */
const TOLL: Record<string, [number, 'horror' | 'damage' | 'cliff' | 'spawn', number]> = {
	'07204a': [1, 'horror', 2],
	'07204b': [2, 'horror', 1],
	'07204c': [2, 'horror', 2],
	'07205a': [2, 'cliff', 0],
	'07205b': [2, 'cliff', 0],
	'07208a': [1, 'damage', 2],
	'07208b': [2, 'damage', 1],
	'07208c': [2, 'damage', 2],
	'07209a': [2, 'spawn', 0],
	'07209b': [1, 'spawn', 0],
}

/** Road X: put X new locations in a column ahead of a just-revealed location. */
function road(g: Game, l: Location) {
	const x = roadX(l.code)
	if (!x || g.locs.some((o) => o.x > l.x)) return
	const top = (g.sd.road as string[]).shift()
	if (!top) return
	const extra: string[] = []
	for (let k = 1; k < x && g.sd.longWay > 0; k++) {
		extra.push(C.longWay)
		g.sd.longWay--
	}
	const col = shuffle([top, ...extra], rng(g))
	const y0 = l.y - Math.floor((col.length - 1) / 2)
	col.forEach((code, k) => addLoc(g, code, l.x + 1, y0 + k))
	say(g, col.length > 1 ? `The road forks ahead (${col.length} ways).` : 'The road stretches on ahead.')
}

/** Spend clues for a vehicle leaving a location; returns the number of clues that could not be paid. */
function toll(g: Game, v: Vehicle, l: Location): number {
	const t = TOLL[l.code]
	if (!t || !l.revealed) return 0
	const tag = `${l.id}`
	if ((v.paid ?? []).includes(tag)) return 0
	v.paid = [...(v.paid ?? []), tag]
	const need = t[0] * riders(g, v).length
	const have = groupCluesAt(g, l.id)
	const paid = Math.min(need, have)
	if (paid) spendGroupClues(g, paid, undefined, l.id)
	const unpaid = need - paid
	say(g, `${nameOf(l.code)}: the investigators spend ${paid} clue${paid === 1 ? '' : 's'}${unpaid ? ` (${unpaid} short)` : ''}.`)
	return unpaid
}

/** A vehicle drives on: pay the toll of the location it leaves, then arrive. */
function drive(g: Game, v: Vehicle, to: string) {
	const from = loc(g, v.loc)
	const crew = riders(g, v)
	if (from) {
		const unpaid = toll(g, v, from)
		const t = TOLL[from.code]
		if (unpaid && t) {
			if (t[1] === 'horror' || t[1] === 'damage')
				for (let k = 0; k < unpaid && crew.length; k++) {
					const x = crew[k % crew.length]
					now(g, { k: 'damage', inv: x.idx, dmg: t[1] === 'damage' ? t[2] : 0, hor: t[1] === 'horror' ? t[2] : 0, src: nameOf(from.code) })
				}
			if (t[1] === 'spawn') {
				const e = discardUntil(g, isVehicleEnemy)
				if (e) spawnEnemy(g, e, from.id, null)
			}
			if (t[1] === 'cliff') {
				const d = g.invs[v.driver ?? crew[0]?.idx ?? 0]
				g.prompt = {
					kind: 'choose', inv: d.idx, title: `Cliffside Road: the driver must test against ${unpaid}`,
					options: [
						{ id: 'w', label: `Willpower (${d.skills.w}) vs ${unpaid}` },
						{ id: 'a', label: `Agility (${d.skills.a}) vs ${unpaid}` },
					],
					then: 'gear:cliff', data: { v: v.id, to, x: unpaid },
				}
				return
			}
		}
	}
	now(g, { k: 'gear:arrive', v: v.id, to })
}
defineStep('gear:cliff', (g, s, i) => {
	if (!i) return
	now(g, testStep(g, i, s.choice, s.data.x, 'treachery', 'Cliffside Road', {
		onWin: [{ k: 'gear:arrive', v: s.data.v, to: s.data.to }],
		onFail: [{ k: 'gear:crash', v: s.data.v }],
	}))
})
defineStep('gear:crash', (g, s) => {
	const v = g.vehicles.find((x) => x.id === s.v)
	if (!v) return
	const crew = riders(g, v)
	g.vehicles = g.vehicles.filter((x) => x !== v)
	say(g, `${nameOf(v.code)} goes over the cliff!`)
	for (const x of crew) {
		x.vehicle = null
		now(g, { k: 'damage', inv: x.idx, dmg: 10, hor: 0, src: 'Cliffside Road' })
	}
})
defineStep('gear:arrive', (g, s) => {
	const v = g.vehicles.find((x) => x.id === s.v)
	const to = loc(g, s.to)
	if (!v || !to) return
	v.loc = to.id
	say(g, `${nameOf(v.code)} drives to ${locName(to)}.`)
	for (const x of riders(g, v)) {
		x.loc = to.id
		for (const e of g.enemies) if (e.engaged === x.idx) e.loc = to.id
	}
	if (!to.revealed) revealLocation(g, to.id)
	if (to.code === C.longWay) {
		v.stuckUntil = g.round + 1
		now(g, { k: 'doomAgenda', n: 1 })
		say(g, `${nameOf(v.code)} is stuck on the Long Way Around until the end of next round.`)
	}
})

function driveChoice(g: Game, v: Vehicle, forced = false) {
	const d = g.invs[v.driver ?? riders(g, v)[0]?.idx ?? 0]
	const here = loc(g, v.loc)!
	const opts = g.locs.filter((l) => Math.abs(l.x - here.x) === 1 && hasTrait(l.code, 'road') !== false)
	if (!opts.length) return
	if (opts.length === 1 && forced) return drive(g, v, opts[0].id)
	g.prompt = {
		kind: 'choose', inv: d.idx, title: forced ? `${nameOf(v.code)} is running: where does it go?` : `Drive ${nameOf(v.code)} to…`,
		options: opts.sort((a, b) => b.x - a.x || a.y - b.y).map((l): Option => ({ id: l.id, label: `${l.x > here.x ? 'Ahead' : 'Back'}: ${locName(l)}${(g.sd.known ?? {})[l.id] ? ` (${nameOf(l.code)})` : ''}`, code: l.revealed ? l.code : undefined })),
		then: 'gear:drive', data: v.id,
	}
}
defineStep('gear:drive', (g, s) => {
	const v = g.vehicles.find((x) => x.id === s.data)
	if (v) drive(g, v, s.choice)
})
defineStep('gear:forced', (g, s) => {
	const v = g.vehicles.find((x) => x.id === s.v)
	if (v && v.running && riders(g, v).length && !(v.stuckUntil && v.stuckUntil >= g.round)) driveChoice(g, v, true)
})

export const gear: Scenario = {
	id: 'horror_in_high_gear',
	art: { agenda: '07201', focus: C.dawsonCar },
	rules: ['vehicles_rule_1', 'running_stopped_rule', 'road_x_rule', 'road_x_rule_1', 'road_x_rule_2'],
	sets: ['horror_in_high_gear', 'fog_over_innsmouth', 'malfunction', 'shattered_memories', 'ancient_evils'],
	setup(g) {
		const dead = g.campaign.has.includes('campaign_notes.terror_of_devil_reef_is_dead')
		g.sd.version = dead ? 1 : 0
		g.agendas = [C.agenda1[g.sd.version], C.agenda2]
		g.acts = [C.act]
		// the Road deck: Falcon Point Approach and two random roads at the bottom
		const roads = shuffle(C.roads, rng(g))
		const bottom = shuffle([C.falcon, roads[0], roads[1]], rng(g))
		g.sd.road = [...roads.slice(2), ...bottom]
		g.sd.longWay = 6
		g.sd.known = {}
		const cols = (g.sd.road as string[]).splice(0, 3)
		cols.forEach((code, x) => addLoc(g, code, x, 0))
		const start = g.locs[2]
		// vehicles: up to 2 investigators each
		const cars = players(g) > 2 ? [C.dawsonCar, C.elinaCar] : [C.dawsonCar]
		g.vehicles = cars.map((code, n) => ({ id: 'V' + (n + 1), code, loc: start.id, running: true, driver: n * 2, movedRound: 0, paid: [] }))
		g.invs.forEach((i, n) => {
			i.loc = start.id
			i.vehicle = g.vehicles[Math.min(Math.floor(n / 2), g.vehicles.length - 1)].id
		})
		now(g, { k: 'revealLoc', loc: start.id })
		// vehicle enemies by player count
		const spawn = players(g) === 4 ? 2 : players(g) >= 2 ? 1 : 0
		for (let k = 0; k < spawn; k++) {
			const pool = g.encDeck.filter(isVehicleEnemy)
			const code = pool[pick(pool.length, rng(g))]
			g.encDeck.splice(g.encDeck.indexOf(code), 1)
			now(g, { k: 'spawnAt', code, loc: g.locs[0].id })
		}
	},
	token(g, tok) {
		const h = hard(g)
		const late = (g.sd.road as string[]).length <= 6
		switch (tok) {
			case 'skull':
				return { v: late ? (h ? -4 : -3) : h ? -2 : -1, note: late ? 'Six or fewer locations remain in the Road deck.' : '' }
			case 'cultist':
				return { v: h ? -2 : -1, note: 'For each point you fail by, place 1 of your clues on your location.' }
			case 'tablet':
				return { v: h ? -3 : -2, note: 'For each point you fail by, lose 1 resource.' }
			default:
				return { v: -4, note: h ? 'Resolve the hunter keyword on each enemy in play.' : 'If you fail, resolve the hunter keyword on each enemy in play.' }
		}
	},
	tokenAfter(g, t, tok, i) {
		t.after.push({ k: 'gear:token', inv: i.idx, tok })
	},
	connect(g, l) {
		return g.locs.filter((o) => Math.abs(o.x - l.x) === 1).map((o) => o.id)
	},
	moveCost(g, i) {
		return i.vehicle ? 0 : 1
	},
	spawnAt(g, code) {
		if (/Spawn - Rearmost location/.test(ENC[code]?.text ?? '')) return rearmost(g)?.id ?? null
		return undefined
	},
	revealed(g, l) {
		road(g, l)
	},
	endInvestigation(g) {
		for (const v of g.vehicles) now(g, { k: 'gear:forced', v: v.id })
	},
	endRound(g) {
		// the road behind falls away
		const active_ = active(g)
		if (!active_.length) return
		const rearInv = Math.min(...active_.map((i) => loc(g, i.loc)?.x ?? 0))
		const xs = [...new Set(g.locs.map((l) => l.x))].sort((a, b) => a - b)
		for (const x of xs) {
			if (x >= rearInv - 1) break
			const col = g.locs.filter((l) => l.x === x)
			const busy = col.some((l) => g.vehicles.some((v) => v.loc === l.id) || g.enemies.some((e) => e.loc === l.id) || g.invs.some((i) => !i.defeated && !i.resigned && i.loc === l.id))
			if (busy) break
			for (const l of col) removeLoc(g, l)
			say(g, 'The road behind you disappears into the fog.')
		}
	},
	agendaAdvanced(g, stage) {
		if (stage === 1) {
			if (g.sd.version === 0) {
				spawnEnemy(g, C.terror, rearmost(g).id, null)
			} else {
				for (const v of g.vehicles) v.running = false
				g.encDeck = shuffle([...g.encDeck, ...g.encDiscard], rng(g))
				g.encDiscard = []
				if (players(g) >= 3) {
					const c = discardUntil(g, (x) => isVehicleEnemy(x) || x === '07099')
					const lead = active(g).find((x) => x.idx === g.lead) ?? active(g)[0]
					if (c && lead) now(g, { k: 'revealEnc', inv: lead.idx, code: c })
				}
			}
		}
		if (stage === 2) {
			for (const i of active(g)) {
				i.defeated = true
				i.physical++
				say(g, `${i.name} runs out of gas (defeated, 1 physical trauma).`)
			}
			now(g, { k: 'end', res: 'no_resolution' })
			return true
		}
	},
	actReady: () => false,
	check(g) {
		if (g.over || g.sd.arrived) return
		const fp = g.locs.find((l) => l.code === C.falcon && l.revealed)
		const alive = active(g)
		if (fp && alive.length && alive.every((i) => i.loc === fp.id)) {
			g.sd.arrived = true
			now(g, { k: 'advanceAct' })
		}
	},
	abilities(g, i) {
		const out: ScAbility[] = []
		const l = loc(g, i.loc)
		if (!l) return out
		const v = vehicleOf(g, i)
		if (v) {
			const driver = v.driver === i.idx || (v.driver == null && riders(g, v)[0] === i)
			const broken = (v.malfunction ?? 0) > 0
			if (driver && v.running) {
				out.push({ what: 'drive', label: 'Drive: draw an encounter card, then move the car', actions: 1, on: 'vehicle', target: v.id, code: v.code, disabled: broken || v.movedRound === g.round || !!(v.stuckUntil && v.stuckUntil >= g.round) })
				out.push({ what: 'stop', label: 'Stop the car', actions: 1, on: 'vehicle', target: v.id, disabled: broken })
			}
			if (driver && !v.running) out.push({ what: 'start', label: 'Start the car', actions: 1, on: 'vehicle', target: v.id, code: v.code, disabled: broken })
			if (broken) out.push({ what: 'fix', label: 'Malfunction: Intellect (3) to fix the car', actions: 1, on: 'vehicle', target: v.id, code: '07099' })
			if (!v.running && !i.used.includes('vehicle@round')) out.push({ what: 'leave', label: `Get out of ${nameOf(v.code)}`, actions: 0, on: 'vehicle', target: v.id })
		} else {
			for (const car of g.vehicles.filter((x) => x.loc === l.id && !x.running))
				if (!i.used.includes('vehicle@round') && riders(g, car).length < 2)
					out.push({ what: `board:${car.id}`, label: `Get into ${nameOf(car.code)}`, actions: 0, on: 'vehicle', target: car.id, code: car.code })
		}
		if (l.revealed && /Look at the revealed side of any location ahead/.test(ENC[l.code]?.text ?? '') && g.locs.some((o) => o.x > l.x && !o.revealed && !(g.sd.known ?? {})[o.id]))
			out.push({ what: 'peek', label: `Spend ${players(g)} clues: look at a location ahead`, actions: 0, on: 'loc', disabled: groupCluesAt(g, l.id) < players(g) })
		return out
	},
	ability(g, i, what) {
		const l = loc(g, i.loc)!
		const v = vehicleOf(g, i)
		if (what.startsWith('board:')) {
			const car = g.vehicles.find((x) => x.id === what.slice(6))
			if (car) {
				enterVehicle(g, i, car)
				if (car.driver == null || !riders(g, car).some((x) => x.idx === car.driver)) car.driver = i.idx
			}
			return
		}
		switch (what) {
			case 'drive':
				if (!v) return
				v.movedRound = g.round
				drawEncounter(g, i)
				g.steps.splice(1, 0, { k: 'gear:driveAsk', v: v.id })
				return
			case 'stop':
				if (v) v.running = false
				return say(g, `${i.name} stops the car.`)
			case 'start':
				if (v) v.running = true
				return say(g, `${i.name} starts the car.`)
			case 'fix':
				return void now(g, testStep(g, i, 'i', 3, 'other', 'Fix the Malfunction', { onWin: [{ k: 'gear:fixed', v: v?.id }] }))
			case 'leave':
				return leaveVehicle(g, i)
			case 'peek': {
				spendGroupClues(g, players(g), i, l.id)
				const ahead = g.locs.filter((o) => o.x > l.x && !o.revealed)
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Look at which location ahead?', options: ahead.map((o) => ({ id: o.id, label: `${locName(o)} (column ${o.x - l.x} ahead)` })), then: 'gear:peek' }
				return
			}
		}
	},
	encounter(g, i, code) {
		const v = vehicleOf(g, i)
		switch (code) {
			case C.bumpy:
			case C.cantSee: {
				g.encDiscard.push(code)
				const sk = code === C.bumpy ? 'a' : 'w'
				const kind = code === C.bumpy ? 'dmg' : 'hor'
				const label = nameOf(code)
				if (!v) {
					now(g, testStep(g, i, sk, 5, 'treachery', label, { onFail: [{ k: 'damage', inv: i.idx, dmg: kind === 'dmg' ? 3 : 0, hor: kind === 'hor' ? 3 : 0, src: label }] }))
				} else {
					const d = g.invs[v.driver ?? i.idx]
					now(g, testStep(g, d, sk, 3, 'treachery', `${label} (the driver)`, { onFail: riders(g, v).map((x) => ({ k: 'damage', inv: x.idx, dmg: kind === 'dmg' ? 2 : 0, hor: kind === 'hor' ? 2 : 0, src: label })) }))
				}
				return true
			}
			case C.eyes:
				g.encDiscard.push(code)
				now(g, testStep(g, i, 'w', 4, 'treachery', 'Eyes in the Trees', { onFail: [{ k: 'gear:eyes', inv: i.idx, others: v ? riders(g, v).filter((x) => x !== i).map((x) => x.idx) : [] }] }))
				return true
			case C.catching: {
				g.encDiscard.push(code)
				let moved = 0
				for (const e of [...g.enemies]) if (hunterMove(g, e)) moved++
				if (!moved) {
					const e = discardUntil(g, isVehicleEnemy)
					if (e) spawnEnemy(g, e, rearmost(g).id, null)
				}
				return true
			}
		}
		return false
	},
	defeat(g, e) {
		if (e.code === C.terror) {
			e.damage = 0
			e.exhausted = true
			e.noReady = true
			e.engaged = null
			say(g, 'The Terror of Devil Reef is knocked back — but it will be back.')
			return true
		}
		return false
	},
	status(g) {
		return [`Road deck: ${(g.sd.road as string[]).length} location${(g.sd.road as string[]).length === 1 ? '' : 's'} left`, `Agenda: ${agendaCard(g)?.name ?? ''}`]
	},
	allOut() {
		return 'no_resolution'
	},
}

defineStep('gear:driveAsk', (g, s) => {
	const v = g.vehicles.find((x) => x.id === s.v)
	if (v && riders(g, v).length) driveChoice(g, v)
})
defineStep('gear:fixed', (g, s) => {
	const v = g.vehicles.find((x) => x.id === s.v)
	if (v && v.malfunction) v.malfunction--
	say(g, 'The car is working again.')
})
defineStep('gear:peek', (g, s) => {
	const l = loc(g, s.choice)
	if (!l) return
	g.sd.known = { ...(g.sd.known ?? {}), [l.id]: l.code }
	notice(g, { kind: 'notice', style: 'location', title: nameOf(l.code), code: l.code, text: `That stretch of road is ${nameOf(l.code)}.` })
})
defineStep('gear:token', (g, s, i) => {
	if (!i) return
	const t = g.test
	const failed = !t?.success
	const by = t?.by ?? 1
	if (s.tok === 'cultist' && failed) {
		const l = loc(g, i.loc)
		const n = Math.min(by, i.clues)
		if (l && n) {
			i.clues -= n
			l.clues += n
			say(g, `${i.name} drops ${n} clue${n > 1 ? 's' : ''} on the road.`)
		}
	}
	if (s.tok === 'tablet' && failed) {
		i.resources = Math.max(0, i.resources - by)
		say(g, `${i.name} loses ${by} resource${by > 1 ? 's' : ''}.`)
	}
	if (s.tok === 'elder_thing' && (failed || hard(g))) for (const e of [...g.enemies]) hunterMove(g, e)
})
defineStep('gear:eyes', (g, s, i) => {
	if (!i) return
	const by = g.test?.by ?? 1
	for (const idx of [i.idx, ...(s.others as number[])]) now(g, { k: 'gear:eyesOne', inv: idx, by })
})
defineStep('gear:eyesOne', (g, s, i) => {
	if (!i) return
	const assets = i.play.filter((c) => !c.enc)
	if (!assets.length || !i.hand.length) {
		if (assets.length) askDiscardAsset(g, i, 'Eyes in the Trees: discard an asset')
		else discardRandom(g, i, 0, '')
		if (!assets.length && i.hand.length) g.prompt = { kind: 'pickHand', inv: i.idx, title: `Eyes in the Trees: discard ${Math.min(s.by, i.hand.length)} card(s)`, count: Math.min(s.by, i.hand.length), then: 'discardPicked' }
		return
	}
	g.prompt = {
		kind: 'choose', inv: i.idx, title: 'Eyes in the Trees: discard an asset, or cards from your hand?',
		options: [
			{ id: 'asset', label: 'Discard an asset' },
			{ id: 'hand', label: `Discard ${Math.min(s.by, i.hand.length)} card(s) from your hand` },
		],
		then: 'gear:eyesChoice', data: s.by,
	}
})
defineStep('gear:eyesChoice', (g, s, i) => {
	if (!i) return
	if (s.choice === 'asset') askDiscardAsset(g, i, 'Eyes in the Trees: discard an asset')
	else g.prompt = { kind: 'pickHand', inv: i.idx, title: `Eyes in the Trees: discard ${Math.min(s.data, i.hand.length)} card(s)`, count: Math.min(s.data, i.hand.length), then: 'discardPicked' }
})
