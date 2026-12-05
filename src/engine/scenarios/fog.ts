// Scenario VI: A Light in the Fog. The lighthouse at Falcon Point, its flooded depths, Oceiros Marsh,
// and the Holding Cells. Locations on the same row are connected; locations above and below each other too.
import { ENC, hasTrait } from '../../data/data'
import {
	active,
	addLoc,
	answer,
	clueValue,
	defineStep,
	distances,
	gainCard,
	groupCluesAt,
	guideNotice,
	hard,
	link,
	loc,
	locAt,
	locByCode,
	locName,
	logEffect,
	logHas,
	lowerFlood,
	maxFlood,
	moveTo,
	nameOf,
	notice,
	now,
	placeKey,
	players,
	raiseFlood,
	removeLoc,
	resign,
	revealExtra,
	revealLocation,
	rng,
	say,
	spawnEnemy,
	spendGroupClues,
	stepToward,
	take,
	testStep,
	type Enemy,
	type Game,
	type Investigator,
	type Key,
	type Location,
	type Option,
} from '../engine'
import { shuffle } from '../rng'
import { slotsOf } from '../cards'
import type { ScAbility, Scenario } from '../scenario'

const C = {
	agendas: ['07232', '07233', '07234', '07235'],
	acts: ['07236', '07237', '07238'],
	gatehouse: '07239',
	stairwell: '07240',
	lantern: '07241',
	cliffside: '07242',
	cottage: '07243',
	upper: '07244',
	lower: '07245',
	final: '07246',
	shrine: '07247',
	nursery: '07248',
	moon: '07249',
	archives: '07250',
	pump: '07251',
	cells: '07252b',
	oceiros: '07253',
	salt: '07259',
	captive: '07260',
	relics: ['07179', '07180', '07181'],
}
const GROTTOS = [C.upper, C.lower, C.final]
const TUNNELS = ['07102', '07102', '07103', '07103', C.shrine, C.nursery, C.moon, C.archives, C.pump]

function setAgendaDirect(g: Game, stage: number) {
	const doom = g.agenda.doom
	g.agenda.stage = stage
	g.agenda.doom = doom
}
function carryDoom(g: Game) {
	// "When this agenda advances: Move all doom on it to the next agenda."
	g.agenda.doom = g.sd.lastAgendaDoom ?? 0
}

function basement(g: Game) {
	const sw = locByCode(g, C.stairwell)
	if (locByCode(g, C.upper) || !sw) return
	addLoc(g, C.upper, sw.x, sw.y + 1)
	say(g, 'The Lighthouse Basement is put into play below the Lighthouse Stairwell.')
}
function depths(g: Game) {
	const up = locByCode(g, C.upper)!
	if (!up.revealed) revealLocation(g, up.id)
	if (!locByCode(g, C.lower)) addLoc(g, C.lower, up.x, up.y + 1)
	if (!locByCode(g, C.final)) addLoc(g, C.final, up.x, up.y + 2)
	const tunnels = g.sd.tunnels as string[]
	for (const y of [up.y, up.y + 1, up.y + 2])
		for (const x of [0, 1, 3]) if (!locAt(g, x, y) && tunnels.length) addLoc(g, tunnels.shift()!, x, y)
	const cells = loc(g, g.sd.cells)
	if (cells) for (const l of g.locs.filter((l) => GROTTOS.includes(l.code))) link(g, cells, l)
	say(g, 'The flooded depths beneath the lighthouse open up.')
}
function shuffleIn(g: Game, code: string) {
	const n = g.setAside.filter((c) => c === code).length
	g.setAside = g.setAside.filter((c) => c !== code)
	g.encDeck = shuffle([...g.encDeck, ...Array(n).fill(code)], rng(g))
}
function bottomFlood(g: Game, n: number): number {
	const cand = [...g.locs].filter((l) => l.flood < maxFlood(g, l)).sort((a, b) => b.y - a.y)
	let k = 0
	for (const l of cand.slice(0, n)) if (raiseFlood(g, l)) k++
	return k
}

/** Captured: off to the Holding Cells. */
export function capture(g: Game, i: Investigator, keysTo: 'cells' | Enemy) {
	if (i.captured) return
	let cells = loc(g, g.sd.cells)
	if (!cells) {
		cells = addLoc(g, C.cells, 5, 3)
		cells.revealed = true
		cells.clues = clueValue(g, C.cells)
		g.sd.cells = cells.id
		for (const l of g.locs.filter((l) => GROTTOS.includes(l.code))) link(g, cells, l)
		notice(g, { kind: 'notice', style: 'card', title: 'Captured!', code: '07252', text: ENC['07252']?.text })
	}
	// keys
	if (keysTo === 'cells') for (const k of i.keys) (cells.keys.push(k), cells.hiddenKeys.push(k))
	else keysTo.keys.push(...i.keys)
	i.keys = []
	// hand-slot assets go back to hand
	for (const c of i.play.filter((c) => !c.enc && slotsOf(c.code).includes('hand'))) {
		i.play = i.play.filter((x) => x !== c)
		i.hand.push({ uid: c.uid, code: c.code })
	}
	for (const e of g.enemies) if (e.engaged === i.idx) e.engaged = null
	i.loc = cells.id
	i.vehicle = null
	i.captured = true
	g.sd.anyCaptured = true
	say(g, `${i.name} is captured and thrown into the Holding Cells!`)
	if (g.agenda.stage === 2 && !g.sd.advancingOnCapture) {
		g.sd.advancingOnCapture = true
		now(g, { k: 'advanceAgenda' })
	}
}

function flashback(g: Game, i: Investigator, n: 12 | 13) {
	g.flashbacks.push(n)
	const mem = n === 12 ? 'a conversation with Mr. Moore' : 'the lifecycle of a "Deep One"'
	g.memories.push(mem)
	if (n === 12) {
		const lead = active(g).find((x) => x.idx === g.lead) ?? i
		lead.clues += players(g)
		say(g, `${lead.name} gains ${players(g)} clues.`)
	}
	guideNotice(g, `flashback_${n}`, `Flashback ${n === 12 ? 'XII' : 'XIII'}`, [`flashback_${n}_story`], `Memory recovered: ${mem}.${n === 12 ? ` The lead investigator gains ${players(g)} clues.` : ''}`)
	now(g, { k: 'fog:token', inv: i.idx, n })
}
defineStep('fog:token', (g, s, i) => {
	if (!i) return
	g.prompt = {
		kind: 'choose', inv: i.idx, title: 'Remove one token from the chaos bag for the rest of the campaign',
		options: ['cultist', 'tablet', 'elder_thing'].map((t) => ({ id: t, label: `Remove ${t.replace('_', ' ')}`, disabled: !g.bag.includes(t) })),
		then: 'fog:tokenPicked', data: s.n,
	}
})
defineStep('fog:tokenPicked', (g, s) => {
	take(g.bag, s.choice)
	logEffect(g, { type: 'remove_chaos_token', tokens: [s.choice] })
	say(g, `1 ${String(s.choice).replace('_', ' ')} token is removed from the chaos bag for the rest of the campaign.`)
})

export const fog: Scenario = {
	id: 'a_light_in_the_fog',
	art: { agenda: '07232', focus: C.oceiros },
	rules: [],
	rulesExtra: [
		{ title: 'Rows', text: 'Locations on the same row are connected to one another. The Lantern Room sits above the Lighthouse Stairwell, and the depths open up below it.' },
		{ title: 'Captured!', text: 'A captured investigator is taken to the Holding Cells (connected only to the Sunken Grotto locations). Captured investigators cannot move, fight, or be engaged; they can try to break out from the Holding Cells.' },
	],
	sets: ['a_light_in_the_fog', 'creatures_of_the_deep', 'flooded_caverns', 'rising_tide', 'syzygy', 'striking_fear'],
	notInDeck: [C.oceiros, C.salt, C.captive],
	setup(g) {
		g.grid = true
		g.agendas = C.agendas
		g.acts = C.acts
		g.keysAside = { up: ['white', 'black', 'blue', 'yellow', 'red'], down: shuffle<Key>(['purple', 'green'], rng(g)) }
		const row = [C.gatehouse, C.cliffside, C.stairwell, C.cottage]
		row.forEach((code, x) => addLoc(g, code, x, 1))
		addLoc(g, C.lantern, 2, 0)
		const gate = locByCode(g, C.gatehouse)!
		revealLocation(g, gate.id)
		g.notices = []
		for (const i of g.invs) i.loc = gate.id
		g.sd.tunnels = shuffle(TUNNELS, rng(g))
		g.setAside = [C.oceiros, C.salt, C.salt, C.captive, C.captive]
		g.sd.relics = C.relics.filter((c, n) => logHas(g, `campaign_notes.${['idol', 'mantle', 'headdress'][n]}_brought_to_the_lighthouse`))
		if (logHas(g, 'campaign_notes.reached_falcon_point_after_sunrise')) g.agenda.doom++
		if (logHas(g, 'campaign_notes.tide_has_grown_stronger')) g.agenda.doom++
		g.sd.resignedAt = {}
	},
	token(g, tok) {
		const h = hard(g)
		switch (tok) {
			case 'skull':
				return { v: h ? -2 : -1, note: 'If your location is flooded, reveal an additional chaos token.' }
			case 'cultist':
				return { v: -2, note: 'If you fail, increase the flood level of your location.' }
			case 'tablet':
				return { v: -3, note: `If you fail and your location is flooded, take ${h ? 2 : 1} damage.` }
			default:
				return { v: -4, note: 'If you fail, the nearest ready unengaged enemy moves once toward you.' }
		}
	},
	tokenAfter(g, t, tok, i) {
		const l = loc(g, i.loc)
		if (tok === 'skull' && l && l.flood > 0 && !(t.extra ?? []).length) revealExtra(g)
		t.after.push({ k: 'fog:tokenAfter', inv: i.idx, tok })
	},
	connect(g, l, ids) {
		const out = new Set(ids)
		if (l.code !== C.cells) for (const o of g.locs) if (o.y === l.y && o.id !== l.id && o.code !== C.cells) out.add(o.id)
		return [...out]
	},
	canMove(g, i, from, to) {
		if (to.code === C.upper && !to.revealed && !i.keys.includes('blue')) return false
		return true
	},
	enemyCanEnter(g, e, to) {
		return to.code !== C.cells
	},
	shroud(g, l, s) {
		if (l.code === C.shrine && active(g).some((i) => i.loc === l.id && i.keys.includes('green'))) s -= 3
		return s
	},
	enemyStat(g, e, stat, v) {
		if (e.code === C.oceiros && stat === 'evade' && (loc(g, e.loc)?.flood ?? 0) > 0) v += 2
		return v
	},
	enemyHp(g, e, v) {
		if (e.code === C.oceiros && g.agenda.stage === 4) v += 2 * players(g)
		return v
	},
	canDiscover(g, i, l, investigating) {
		if (l.code === C.shrine && !investigating) return false
		if (l.code === C.archives && l.flood > 0) return false
		return true
	},
	agendaAdvanced(g, stage) {
		if (stage === 1) {
			take(g.setAside, C.oceiros)
			const lead = active(g).find((x) => x.idx === g.lead) ?? active(g)[0]
			const e = spawnEnemy(g, C.oceiros, lead?.loc, lead ?? null)
			if (e) placeKey(g, 'blue', e)
			shuffleIn(g, C.salt)
			for (const x of active(g)) x.clues = 0
			basement(g)
			g.act.stage = 2
			setAgendaDirect(g, 2)
			carryDoom(g)
			return true
		}
		if (stage === 2) {
			for (const x of active(g)) capture(g, x, 'cells')
			const o = g.enemies.find((e) => e.code === C.oceiros)
			if (o) {
				g.enemies = g.enemies.filter((e) => e !== o)
				g.setAside.push(C.oceiros)
				g.sd.oceirosKeys = o.keys
			}
			shuffleIn(g, C.captive)
			basement(g)
			depths(g)
			g.act.stage = 3
			setAgendaDirect(g, 3)
			carryDoom(g)
			return true
		}
		if (stage === 3) {
			take(g.setAside, C.oceiros)
			take(g.victory, C.oceiros)
			const up = locByCode(g, C.upper)!
			const e = spawnEnemy(g, C.oceiros, up.id, null)
			if (e && g.sd.oceirosKeys) e.keys.push(...g.sd.oceirosKeys)
			for (const l of g.locs.filter((l) => hasTrait(l.code, 'falcon point'))) {
				for (const x of active(g).filter((x) => x.loc === l.id)) moveTo(g, x, up.id)
				for (const en of g.enemies.filter((en) => en.loc === l.id)) en.loc = up.id
				removeLoc(g, l)
			}
			bottomFlood(g, 4)
			g.agenda.stage = 4
			return true
		}
		if (stage === 4) {
			if (!bottomFlood(g, 4)) {
				now(g, { k: 'end', res: 'R3' })
				return true
			}
			say(g, 'The tide keeps rising…')
			return true
		}
	},
	actAdvanced(g, stage) {
		if (stage === 1) {
			take(g.setAside, C.oceiros)
			const e = spawnEnemy(g, C.oceiros, locByCode(g, C.cottage)!.id, null, { exhausted: true })
			if (e) placeKey(g, 'blue', e)
			shuffleIn(g, C.salt)
			basement(g)
			g.act.stage = 2
			setAgendaDirect(g, 2)
			return true
		}
		if (stage === 2) {
			const o = g.enemies.find((e) => e.code === C.oceiros)
			if (o) {
				g.enemies = g.enemies.filter((e) => e !== o)
				g.victory.push(C.oceiros)
				const l = loc(g, o.loc)
				if (l) for (const k of o.keys) (l.keys.push(k), l.hiddenKeys.push(k))
			}
			depths(g)
			shuffleIn(g, C.captive)
			g.act.stage = 3
			setAgendaDirect(g, 3)
			return true
		}
		// act 3: where did they resign?
		const at = Object.values(g.sd.resignedAt as Record<number, string>)
		now(g, { k: 'end', res: at.includes(C.moon) ? 'R1' : 'R2' })
		return true
	},
	actReady: () => false,
	entered(g, i, l) {
		if (l.code === C.upper && g.act.stage === 2 && !g.sd.basementEntered) {
			g.sd.basementEntered = true
			now(g, { k: 'advanceAct' })
		}
		// Totality handled by the engine
	},
	endInvestigation(g) {
		if (g.act.stage !== 3) return
		for (const i of active(g).filter((i) => !i.captured && loc(g, i.loc)?.flood === 2)) now(g, { k: 'fog:drown', inv: i.idx })
	},
	abilities(g, i) {
		const out: ScAbility[] = []
		const l = loc(g, i.loc)
		if (!l) return out
		if (l.code === C.cells) {
			const caught = active(g).filter((x) => x.captured && x.loc === l.id)
			if (caught.length) out.push({ what: 'breakout', label: i.keys.includes('yellow') ? 'Free a captured investigator (yellow key)' : 'Combat or Agility (3): free a captured investigator', actions: 1, on: 'loc' })
			return out
		}
		if (i.captured) return out
		if (l.code === C.gatehouse) out.push({ what: 'resign', label: 'Resign: head back into the woods', actions: 1, on: 'loc', provoke: false })
		if (l.code === C.moon && l.flood === 0 && l.revealed) out.push({ what: 'resign', label: 'Resign: dive into the reflecting pool', actions: 1, on: 'loc', provoke: false })
		if (l.code === C.stairwell && (g.sd.relics as string[]).length) out.push({ what: 'relic', label: 'Take a set-aside Relic into your hand', actions: 0, on: 'loc' })
		if (l.code === C.cliffside && i.keys.includes('white') && !g.flashbacks.includes(12)) out.push({ what: 'fb12', label: 'Read Flashback XII', actions: 0, on: 'loc' })
		if (l.code === C.nursery && l.revealed && i.keys.includes('purple') && !g.flashbacks.includes(13)) out.push({ what: 'fb13', label: 'Read Flashback XIII', actions: 0, on: 'loc' })
		if (GROTTOS.includes(l.code) && l.revealed && g.locs.some((o) => o.y === l.y && !o.revealed))
			out.push({ what: 'peek', label: `Spend ${players(g)} clues: look at a Tidal Tunnel on this row`, actions: 0, on: 'loc', disabled: groupCluesAt(g, l.id) < players(g) })
		if (l.code === C.pump && l.revealed) out.push({ what: 'pump', label: 'Intellect or Agility (2): work the pumps', actions: 1, on: 'loc' })
		return out
	},
	ability(g, i, what) {
		const l = loc(g, i.loc)!
		switch (what) {
			case 'resign':
				for (const k of ['black', 'red'] as Key[]) {
					const n = i.keys.indexOf(k)
					if (n >= 0) (i.keys.splice(n, 1), g.actKeys.push(k))
				}
				g.sd.resignedAt[i.idx] = l.code
				return resign(g, i, l.code === C.moon ? `${i.name} dons a diving suit and dives into the reflecting pool (resigned).` : `${i.name} heads back into the woods (resigned).`)
			case 'breakout': {
				const caught = active(g).filter((x) => x.captured && x.loc === l.id)
				if (i.keys.includes('yellow')) return void now(g, { k: 'fog:free', inv: i.idx })
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'Break the bars or pick the locks?',
					options: [
						{ id: 'c', label: `Combat (${i.skills.c}) vs 3` },
						{ id: 'a', label: `Agility (${i.skills.a}) vs 3` },
					],
					then: 'fog:breakTest',
				}
				void caught
				return
			}
			case 'relic': {
				const relics = g.sd.relics as string[]
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Take which Relic?', options: relics.map((c) => ({ id: c, label: nameOf(c), code: c })), then: 'fog:relic' }
				return
			}
			case 'fb12':
				return flashback(g, i, 12)
			case 'fb13':
				return flashback(g, i, 13)
			case 'peek': {
				spendGroupClues(g, players(g), i, l.id)
				const opts = g.locs.filter((o) => o.y === l.y && !o.revealed)
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Look at which Tidal Tunnel?', options: opts.map((o) => ({ id: o.id, label: `Tidal Tunnel (column ${o.x + 1})` })), then: 'fog:peek' }
				return
			}
			case 'pump':
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'Pump Room: which skill?',
					options: [
						{ id: 'i', label: `Intellect (${i.skills.i}) vs 2` },
						{ id: 'a', label: `Agility (${i.skills.a}) vs 2` },
					],
					then: 'fog:pumpTest',
				}
				return
		}
	},
	encounter(g, i, code) {
		if (code === C.salt) {
			const o = g.enemies.find((e) => e.code === C.oceiros)
			g.sd.worthHisSalt = (g.sd.worthHisSalt ?? 0) + 1
			say(g, `Worth His Salt is attached to Oceiros Marsh${o ? '' : ' (wherever he is)'}.`)
			return true
		}
		if (code === C.captive) {
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'a', 4, 'treachery', 'Taken Captive', { onFail: [{ k: 'fog:captive', inv: i.idx }] }))
			return true
		}
		return false
	},
	evaded(g, e, i, by) {
		if (e.code !== C.oceiros || !e.keys.length) return
		const n = Math.min(by, e.keys.length)
		const got = e.keys.splice(0, n)
		i.keys.push(...got)
		if (got.length) say(g, `${i.name} snatches the ${got.join(' and ')} key${got.length > 1 ? 's' : ''} from Oceiros Marsh.`)
	},
	attacked(g, e, i) {
		if (e.code === C.oceiros && g.phase === 'enemy') capture(g, i, e)
	},
	finish(g, res) {
		answer(g, 'ask_final_agenda', `agenda_${g.agenda.stage}`)
		const at = g.sd.resignedAt as Record<number, string>
		answer(g, 'ask_moon_room_resigned', Object.fromEntries(Object.entries(at).map(([idx, code]) => [g.invs[Number(idx)].code, code === C.moon ? 'moon_room' : 'falcon_point'])))
		answer(g, 'ask_black_key_on_act', g.actKeys.includes('black') ? 'red' : null)
		answer(g, 'ask_red_key_on_act', g.actKeys.includes('red') ? 'red' : null)
		const got = (g.sd.relicTaken ?? {}) as Record<string, number>
		for (const [n, code] of C.relics.entries()) {
			const name = ['idol', 'mantle', 'headdress'][n]
			answer(g, `ask_${name}`, got[code] != null ? { choice: `earn_${name}`, investigator: g.invs[got[code]].code } : null)
		}
		if (!g.sd.anyCaptured && res !== 'R3') g.sd.lockedIn = true
	},
	allOut(g) {
		const at = Object.values(g.sd.resignedAt as Record<number, string>)
		if (at.length) return at.includes(C.moon) ? 'R1' : 'R2'
		return 'no_resolution_defeated'
	},
	status(g) {
		const caught = g.invs.filter((i) => i.captured && !i.defeated)
		return caught.length ? [`In the Holding Cells: ${caught.map((i) => i.name).join(', ')}`] : []
	},
}

defineStep('fog:tokenAfter', (g, s, i) => {
	if (!i) return
	const failed = !g.test?.success
	const l = loc(g, i.loc)
	if (!l) return
	if (s.tok === 'cultist' && failed) {
		if (!raiseFlood(g, l) && hard(g)) now(g, { k: 'tokenDamage', inv: i.idx, hor: 1 })
	}
	if (s.tok === 'tablet' && failed && l.flood > 0) now(g, { k: 'tokenDamage', inv: i.idx, dmg: hard(g) ? 2 : 1 })
	if (s.tok === 'elder_thing' && (failed || hard(g)) && i.loc) {
		const d = distances(g, i.loc)
		const e = g.enemies.filter((e) => e.engaged == null && !e.exhausted && e.loc && d[e.loc] != null && d[e.loc] > 0).sort((a, b) => d[a.loc!] - d[b.loc!])[0]
		if (e) {
			stepToward(g, e, i.loc, false)
			say(g, `${nameOf(e.code)} is drawn toward ${i.name}.`)
		}
	}
})
defineStep('fog:drown', (g, _s, i) => {
	if (!i) return
	const l = loc(g, i.loc)!
	const below = locAt(g, l.x, l.y + 1)
	if (!below) return void now(g, { k: 'damage', inv: i.idx, dmg: 3, hor: 0, src: 'The rising tide' })
	g.prompt = {
		kind: 'choose', inv: i.idx, title: 'The water is over your head: take 3 damage, or go down?',
		options: [
			{ id: 'dmg', label: 'Take 3 damage' },
			{ id: below.id, label: `Move down to ${locName(below)}` },
		],
		then: 'fog:drownChoice',
	}
})
defineStep('fog:drownChoice', (g, s, i) => {
	if (!i) return
	if (s.choice === 'dmg') now(g, { k: 'damage', inv: i.idx, dmg: 3, hor: 0, src: 'The rising tide' })
	else moveTo(g, i, s.choice)
})
defineStep('fog:captive', (g, _s, i) => i && capture(g, i, 'cells'))
defineStep('fog:breakTest', (g, s, i) => i && now(g, testStep(g, i, s.choice, 3, 'other', 'Holding Cells', { onWin: [{ k: 'fog:free', inv: i.idx }] })))
defineStep('fog:free', (g, _s, i) => {
	if (!i) return
	const l = loc(g, i.loc)
	const caught = active(g).filter((x) => x.captured && x.loc === l?.id)
	if (caught.length === 1) return void now(g, { k: 'fog:freeOne', choice: String(caught[0].idx) })
	g.prompt = { kind: 'choose', inv: i.idx, title: 'Free whom?', options: caught.map((x): Option => ({ id: String(x.idx), label: x.name, code: x.code })), then: 'fog:freeOne' }
})
defineStep('fog:freeOne', (g, s) => {
	const x = g.invs[Number(s.choice)]
	if (!x) return
	x.captured = false
	say(g, `${x.name} breaks out of the Holding Cells!`)
})
defineStep('fog:relic', (g, s, i) => {
	if (!i) return
	take(g.sd.relics, s.choice)
	i.hand.push({ uid: g.uid++, code: s.choice })
	g.sd.relicTaken = { ...(g.sd.relicTaken ?? {}), [s.choice]: i.idx }
	gainCard(g, i, s.choice)
	say(g, `${i.name} recovers ${nameOf(s.choice)}.`)
})
defineStep('fog:peek', (g, s) => {
	const l = loc(g, s.choice)
	if (!l) return
	g.sd.known = { ...(g.sd.known ?? {}), [l.id]: l.code }
	notice(g, { kind: 'notice', style: 'location', title: nameOf(l.code), code: l.code, text: `That Tidal Tunnel is ${nameOf(l.code)}.` })
})
defineStep('fog:pumpTest', (g, s, i) => i && now(g, testStep(g, i, s.choice, 2, 'other', 'Pump Room', { onWin: [{ k: 'fog:pump', inv: i.idx }] })))
defineStep('fog:pump', (g, _s, i) => {
	if (!i) return
	const by = g.test?.by ?? 0
	const wet = g.locs.filter((l) => l.flood > 0)
	if (!wet.length) return say(g, 'There is no water to pump out.')
	g.prompt = { kind: 'choose', inv: i.idx, title: 'Pump Room: lower the flood level of…', options: wet.map((l) => ({ id: l.id, label: locName(l) })), then: 'fog:pumpDown', data: by }
})
defineStep('fog:pumpDown', (g, s, i) => {
	const l = loc(g, s.choice)
	if (!l || !i) return
	lowerFlood(g, l)
	const dry = g.locs.filter((x) => x.id !== l.id && x.flood < maxFlood(g, x))
	if (!dry.length) return
	g.prompt = { kind: 'choose', inv: i.idx, title: '…and raise the flood level of', options: dry.map((x) => ({ id: x.id, label: locName(x) })), then: 'fog:pumpUp', optional: s.data >= 2 }
})
defineStep('fog:pumpUp', (g, s) => {
	if (s.choice === 'skip') return
	const l = loc(g, s.choice)
	if (l) raiseFlood(g, l)
})
