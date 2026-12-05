// Scenario II: The Vanishing of Elina Harper. Find the kidnapper and the hideout through the Leads deck,
// then accuse. The map connections follow the printed connection icons as closely as the layout allows.
import { ENC, hasTrait, iconsOf } from '../../data/data'
import {
	active,
	addLoc,
	advanceAct,
	canParley,
	clueValue,
	connected,
	defineStep,
	discardFromHand,
	distances,
	drawEncounter,
	drawPlayer,
	enemy,
	giveAsset,
	hard,
	link,
	loc,
	locByCode,
	logEffect,
	logHas,
	nameOf,
	notice,
	now,
	players,
	record,
	resign,
	revealLocation,
	rng,
	say,
	spawnEnemy,
	spendGroupClues,
	groupClues,
	take,
	testStep,
	type Enemy,
	type Game,
	type Investigator,
	type Location,
	type Option,
} from '../engine'
import { pick, shuffle } from '../rng'
import type { ScAbility, Scenario } from '../scenario'

const C = {
	agendas: ['07057', '07058', '07059'],
	acts: ['07060', '07061'],
	finding: '07062a',
	mob: '07062b',
	refinery: '07063',
	gilman: '07064',
	square: '07065',
	harbour: '07066',
	grocery: '07067',
	bridge: '07068',
	bookshop: '07069',
	dawson: '07082',
	elina: '07083',
	winged: '07094',
	nightgaunt: '01172',
}
export const SUSPECTS: Record<string, { id: string; at: string }> = {
	'07076': { id: 'friendly', at: C.harbour },
	'07077': { id: 'allen', at: C.bridge },
	'07078': { id: 'burnham', at: C.grocery },
	'07079': { id: 'marsh', at: C.refinery },
	'07080': { id: 'little', at: C.bookshop },
	'07081': { id: 'gilman', at: C.gilman },
}
export const HIDEOUTS: Record<string, { id: string; x: number; y: number; near: string[] }> = {
	'07070': { id: 'order_of_dagon', x: 2, y: 0, near: [C.grocery, C.refinery] },
	'07071': { id: 'sawbone_alley', x: 0, y: 0, near: [C.bookshop, C.grocery] },
	'07072': { id: 'shoreward_slums', x: 4, y: 4, near: [C.harbour, C.bridge] },
	'07073': { id: 'house_on_water_street', x: 2, y: 4, near: [C.gilman, C.bridge] },
	'07074': { id: 'innsmouth_jail', x: 0, y: 4, near: [C.bookshop, C.gilman] },
	'07075': { id: 'new_church_green', x: 4, y: 0, near: [C.refinery, C.harbour] },
}
const isLead = (code: string) => !!SUSPECTS[code] || !!HIDEOUTS[code]

/** Leads that are ruled out: seen in the Leads deck, in play, or in the victory display. */
export function eliminated(g: Game): string[] {
	const out = new Set<string>(g.sd.seen ?? [])
	for (const e of g.enemies) if (SUSPECTS[e.code]) out.add(e.code)
	for (const l of g.locs) if (HIDEOUTS[l.code]) out.add(l.code)
	for (const v of g.victory) if (isLead(v)) out.add(v)
	if (g.sd.accused) {
		for (const c of Object.keys(SUSPECTS)) if (c !== g.sd.kidnapper) out.add(c)
		for (const c of Object.keys(HIDEOUTS)) if (c !== g.sd.hideout) out.add(c)
	}
	return [...out]
}
function see(g: Game, code: string) {
	if (!isLead(code)) return
	g.sd.seen = [...new Set([...(g.sd.seen ?? []), code])]
	const s = SUSPECTS[code]
	const h = HIDEOUTS[code]
	if (s) logEffect(g, { type: 'campaign_log', section: 'possible_suspects', id: s.id, cross_out: true })
	if (h) logEffect(g, { type: 'campaign_log', section: 'possible_hideouts', id: h.id, cross_out: true })
}

function putHideout(g: Game, code: string, extraPer = 0): Location {
	const h = HIDEOUTS[code]
	const l = addLoc(g, code, h.x, h.y)
	for (const n of h.near) {
		const x = locByCode(g, n)
		if (x) link(g, l, x)
	}
	revealLocation(g, l.id)
	l.clues += extraPer * players(g)
	return l
}
function putSuspect(g: Game, code: string, clues: boolean): Enemy | null {
	const at = locByCode(g, SUSPECTS[code].at)
	const e = spawnEnemy(g, code, at?.id ?? locByCode(g, C.square)!.id, null)
	if (e && clues) e.clues = players(g)
	return e
}

/** Draw a card from the Leads deck (or one revealed from it): it resolves its Revelation. */
function drawLead(g: Game, i: Investigator, code: string) {
	if (SUSPECTS[code]) {
		see(g, code)
		notice(g, { kind: 'notice', style: 'card', title: nameOf(code), code, text: ENC[code].text })
		say(g, `${i.name} follows a lead: ${nameOf(code)}.`)
		putSuspect(g, code, true)
		return
	}
	if (HIDEOUTS[code]) {
		see(g, code)
		say(g, `${i.name} follows a lead: ${nameOf(code)}.`)
		putHideout(g, code)
		return
	}
	now(g, { k: 'revealEnc', inv: i.idx, code })
}

const PARLEY: Record<string, { label: string; test?: [string, number][]; fail?: { dmg?: number; hor?: number }; resources?: number; icons?: number }> = {
	'07076': { label: 'Parley: Agility (2)', test: [['a', 2]], fail: { dmg: 1 } },
	'07077': { label: 'Parley: Agility (3)', test: [['a', 3]] },
	'07078': { label: 'Parley: discard cards with 3+ skill icons', icons: 3 },
	'07079': { label: 'Parley: Willpower (2)', test: [['w', 2]], fail: { hor: 1 } },
	'07080': { label: 'Parley: Willpower (3)', test: [['w', 3]] },
	'07081': { label: 'Parley: spend 3 resources', resources: 3 },
}
function takeSuspectClue(g: Game, i: Investigator, uid: number) {
	const e = enemy(g, uid)
	if (!e || !e.clues) return
	e.clues--
	i.clues++
	say(g, `${i.name} gets a clue out of ${nameOf(e.code)}.`)
	if (!e.clues) {
		g.enemies = g.enemies.filter((x) => x !== e)
		g.victory.push(e.code)
		say(g, `${nameOf(e.code)} has nothing more to say (victory display).`)
	}
}
defineStep('elina:parleyWin', (g, s, i) => i && takeSuspectClue(g, i, s.enemy))
defineStep('elina:burnham', (g, s, i) => {
	if (!i) return
	for (const uid of s.uids as number[]) {
		const c = i.hand.find((x) => x.uid === uid)
		if (c) discardFromHand(g, i, c)
	}
	takeSuspectClue(g, i, s.data)
})

/** Parley with the Leads deck (act 1): reveal X, draw 1, shuffle the rest back with the top encounter card. */
defineStep('elina:leadsX', (g, s, i) => {
	if (!i) return
	const x = Number(s.choice)
	spendGroupClues(g, x * players(g), i)
	g.sd.leadsRound = g.round
	const shown = g.sd.leads.splice(0, x) as string[]
	for (const c of shown) see(g, c)
	say(g, `${i.name} reveals ${shown.length} card${shown.length > 1 ? 's' : ''} from the Leads deck.`)
	if (!shown.length) return
	g.prompt = {
		kind: 'choose', inv: i.idx, title: 'Draw 1 of these leads (the rest are shuffled back)',
		options: shown.map((c, n): Option => ({ id: String(n), label: nameOf(c), code: c })),
		then: 'elina:leadPick', data: shown,
	}
})
defineStep('elina:leadPick', (g, s, i) => {
	if (!i) return
	const shown = s.data as string[]
	const picked = shown[Number(s.choice)]
	const rest = shown.filter((_, n) => n !== Number(s.choice))
	if (!g.encDeck.length && g.encDiscard.length) (g.encDeck = shuffle(g.encDiscard, rng(g))), (g.encDiscard = [])
	const top = g.encDeck.shift()
	g.sd.leads = shuffle([...g.sd.leads, ...rest, ...(top ? [top] : [])], rng(g))
	drawLead(g, i, picked)
})

// ---------------------------------------------------------------- the accusation
defineStep('elina:askAccuse', (g) => {
	if (g.act.stage !== 1 || g.over) return
	const lead = active(g).find((x) => x.idx === g.lead) ?? active(g)[0]
	if (!lead) return
	g.prompt = {
		kind: 'choose', inv: lead.idx, title: 'End of the round: make the accusation now?',
		text: 'Advance the act when you believe you know who kidnapped Agent Harper and where she is held. The agenda will run out if you wait too long.',
		options: [
			{ id: 'yes', label: 'Make the accusation', code: C.acts[0] },
			{ id: 'no', label: 'Keep investigating' },
		],
		then: 'elina:accuseAnswer',
	}
})
defineStep('elina:accuseAnswer', (g, s) => {
	if (s.choice === 'yes') now(g, { k: 'advanceAct' })
})
function accuse(g: Game) {
	const lead = active(g).find((x) => x.idx === g.lead) ?? active(g)[0] ?? g.invs[0]
	const out = eliminated(g)
	g.prompt = {
		kind: 'choose', inv: lead.idx, title: 'The Accusation: who kidnapped Agent Harper?',
		text: 'Suspects you have ruled out are greyed.',
		options: Object.keys(SUSPECTS).map((c) => ({ id: c, label: nameOf(c), code: c, disabled: out.includes(c) })),
		then: 'elina:accuseSuspect',
	}
}
defineStep('elina:accuseSuspect', (g, s, i) => {
	const out = eliminated(g)
	g.sd.accSuspect = s.choice
	g.prompt = {
		kind: 'choose', inv: i?.idx ?? 0, title: 'The Accusation: where is she held?',
		options: Object.keys(HIDEOUTS).map((c) => ({ id: c, label: nameOf(c), code: c, disabled: out.includes(c) })),
		then: 'elina:accuseHideout',
	}
})
defineStep('elina:accuseHideout', (g, s) => {
	g.sd.accHideout = s.choice
	g.sd.accused = true
	const right = Number(g.sd.accSuspect === g.sd.kidnapper) + Number(g.sd.accHideout === g.sd.hideout)
	logEffect(g, { type: 'campaign_log', section: 'possible_suspects', id: SUSPECTS[g.sd.kidnapper].id, decorate: 'circle' })
	logEffect(g, { type: 'campaign_log', section: 'possible_hideouts', id: HIDEOUTS[g.sd.hideout].id, decorate: 'circle' })
	const truth = `The kidnapper was ${nameOf(g.sd.kidnapper)}, and Agent Harper was held at ${nameOf(g.sd.hideout)}.`
	say(g, truth)
	if (right === 0) {
		notice(g, { kind: 'notice', style: 'story', title: 'The Accusation', text: `${truth} Neither the suspect nor the hideout matches your accusation: you are on the wrong track and must resign immediately.` })
		for (const x of active(g)) x.resigned = true
		now(g, { k: 'end', res: 'no_resolution' })
		return
	}
	if (right === 2) g.sd.elementary = true
	notice(g, {
		kind: 'notice', style: 'story', title: 'The Accusation',
		text: right === 2 ? `${truth} Your accusation is correct. The investigators may proceed.` : `${truth} Your accusation is partially correct. The investigators may proceed, but they have angered the citizens of Innsmouth: an Angry Mob spawns at Innsmouth Square.`,
	})
	if (right === 1) spawnEnemy(g, C.mob, locByCode(g, C.square)!.id, null)
	// final act and agenda
	g.act.stage = 2
	g.agendas = C.agendas
	g.agenda.stage = 3
	g.agenda.doom = 0
	const l = locByCode(g, g.sd.hideout) ?? putHideout(g, g.sd.hideout)
	l.clues += players(g)
	g.sd.elinaAt = l.id
	const e = spawnEnemy(g, g.sd.kidnapper, l.id, null)
	if (e) g.sd.kidnapperUid = e.uid
	g.sd.leads = []
	say(g, 'Elina Harper is held here. Rescue her!')
})

export const elina: Scenario = {
	id: 'the_vanishing_of_elina_harper',
	art: { agenda: '07057', focus: C.finding },
	rules: ['find_agent_harper_rule'],
	sets: ['the_vanishing_of_elina_harper', 'agents_of_dagon', 'fog_over_innsmouth', 'the_locals', 'chilling_cold', 'locked_doors', 'nightgaunts', 'arkham'],
	notInDeck: [...Object.keys(SUSPECTS), C.winged, C.nightgaunt, '01121b'],
	setup(g) {
		g.agendas = C.agendas.slice(0, 2)
		g.acts = C.acts
		const pos: [string, number, number][] = [
			[C.grocery, 1, 1],
			[C.refinery, 3, 1],
			[C.bookshop, 0, 2],
			[C.square, 2, 2],
			[C.harbour, 4, 2],
			[C.gilman, 1, 3],
			[C.bridge, 3, 3],
		]
		const ls = Object.fromEntries(pos.map(([c, x, y]) => [c, addLoc(g, c, x, y)]))
		for (const l of Object.values(ls)) {
			l.revealed = true
			l.clues = clueValue(g, l.code)
		}
		for (const c of [C.grocery, C.refinery, C.bookshop, C.harbour, C.gilman, C.bridge]) link(g, ls[C.square], ls[c])
		const ring = [C.bookshop, C.grocery, C.refinery, C.harbour, C.bridge, C.gilman]
		ring.forEach((c, n) => link(g, ls[c], ls[ring[(n + 1) % ring.length]]))
		for (const i of g.invs) i.loc = ls[C.square].id
		// only False Lead and Hunting Shadow from The Midnight Masks
		g.encDeck = g.encDeck.filter((c) => ENC[c].set !== 'arkham' || ['01135', '01136'].includes(c))
		g.setAside = [C.winged, C.nightgaunt, C.nightgaunt, C.dawson, C.elina]
		// the Leads deck
		const sus = Object.keys(SUSPECTS)
		const hid = Object.keys(HIDEOUTS)
		g.sd.kidnapper = sus[pick(sus.length, rng(g))]
		g.sd.hideout = hid[pick(hid.length, rng(g))]
		g.sd.leads = shuffle([...sus.filter((c) => c !== g.sd.kidnapper), ...hid.filter((c) => c !== g.sd.hideout)], rng(g))
		g.sd.seen = []
	},
	token(g, tok) {
		const h = hard(g)
		switch (tok) {
			case 'skull':
				return { v: -(g.agenda.stage + (h ? 1 : 0)), note: `-X: X is ${h ? '1 more than ' : ''}the current agenda number.` }
			case 'cultist':
				return { v: -2, note: h ? 'Place 1 doom on the nearest enemy (2 if you fail).' : 'If you fail, place 1 doom on the nearest enemy.' }
			case 'tablet':
				return { v: -3, note: h ? 'Take 1 horror (and 1 damage if you fail).' : 'If you fail, take 1 horror.' }
			default:
				return { v: -4, note: h ? 'Place 1 of your clues on your location (2 if you fail).' : 'If you fail, place 1 of your clues on your location.' }
		}
	},
	tokenAfter(g, t, tok, i) {
		t.after.push({ k: 'elina:token', inv: i.idx, tok })
	},
	shroud(g, l, s) {
		if (l.code === '07072') s -= 2 * l.doom
		return s
	},
	enemyStat(g, e, stat, v) {
		const l = loc(g, e.loc)
		if (l?.code === '07071' && hasTrait(e.code, 'humanoid')) v += stat === 'fight' ? 2 : -2
		return v
	},
	enemyHp(g, e, v) {
		if (g.act.stage === 2 && e.uid === g.sd.kidnapperUid) v += players(g)
		return v
	},
	aloof(g, e) {
		if (g.act.stage === 2 && e.uid === g.sd.kidnapperUid) return false
		return undefined
	},
	endRound(g) {
		if (g.act.stage === 1) now(g, { k: 'elina:askAccuse' })
	},
	agendaAdvanced(g, stage) {
		if (stage === 1) {
			const extra = [C.winged, C.nightgaunt, C.nightgaunt]
			for (const c of extra) take(g.setAside, c)
			g.encDeck = shuffle([...g.encDeck, ...g.encDiscard, ...extra], rng(g))
			g.encDiscard = []
			if (logHas(g, 'memories_recovered.decision_to_stick_together')) {
				take(g.setAside, C.dawson)
				const lead = active(g).find((x) => x.idx === g.lead) ?? active(g)[0]
				if (active(g).length > 1)
					g.prompt = { kind: 'choose', inv: lead.idx, title: 'Who takes Thomas Dawson?', options: active(g).map((x) => ({ id: String(x.idx), label: x.name, code: x.code })), then: 'elina:dawson' }
				else if (lead) giveAsset(g, lead, C.dawson, true)
			}
		}
	},
	actAdvanced(g, stage) {
		if (stage === 1) {
			accuse(g)
			return true
		}
		// The Rescue: R2..R7 by kidnapper
		const res: Record<string, string> = { '07078': 'R2', '07081': 'R3', '07080': 'R4', '07079': 'R5', '07077': 'R6', '07076': 'R7' }
		now(g, { k: 'end', res: res[g.sd.kidnapper] ?? 'R2' })
		return true
	},
	actReady: () => false,
	check(g) {
		if (g.act.stage !== 2 || g.over || g.sd.rescued) return
		const kidnapped = g.victory.includes(g.sd.kidnapper)
		const freed = (loc(g, g.sd.elinaAt)?.clues ?? 1) === 0
		if (players(g) >= 2 ? kidnapped && freed : kidnapped || freed) {
			g.sd.rescued = true
			advanceAct(g)
		}
	},
	abilities(g, i) {
		const out: ScAbility[] = []
		const l = loc(g, i.loc)
		if (!l) return out
		if (g.act.stage === 1 && g.sd.leadsRound !== g.round && g.sd.leads.length)
			out.push({ what: 'leads', label: `Parley: follow a lead (spend ${players(g)}+ clues)`, actions: 0, on: 'act', code: C.acts[0], disabled: groupClues(g) < players(g) || !canParley(g) })
		for (const e of g.enemies.filter((e) => SUSPECTS[e.code] && e.loc === l.id && e.clues)) {
			if (g.act.stage === 2 && e.uid === g.sd.kidnapperUid) continue
			const p = PARLEY[e.code]
			const ok = canParley(g) && (!p.resources || i.resources >= p.resources) && (!p.icons || i.hand.reduce((n, c) => n + iconsOf(c.code), 0) >= p.icons)
			out.push({ what: `parley:${e.uid}`, label: p.label, actions: 1, on: 'enemy', target: e.uid, code: e.code, disabled: !ok })
		}
		const once = (k: string) => !g.sd['used_' + k]
		switch (l.code) {
			case C.refinery:
				if (once('refinery')) out.push({ what: 'refinery', label: 'Draw 4 cards (once per game)', actions: 2, on: 'loc' })
				break
			case C.gilman:
				if (once('gilman')) out.push({ what: 'gilman', label: 'Heal 2 damage or horror (once per game)', actions: 1, on: 'loc' })
				break
			case C.square:
				out.push({ what: 'resign', label: 'Resign: lay low for a while', actions: 1, on: 'loc', provoke: false })
				out.push({ what: 'bus', label: 'Spend 2 resources: move to a connecting location', actions: 0, on: 'loc', disabled: i.resources < 2 })
				break
			case C.grocery:
				if (once('grocery')) out.push({ what: 'grocery', label: 'Search the top 6 cards of your deck for an Item (once per game)', actions: 1, on: 'loc' })
				break
			case C.bridge:
				if (once('bridge')) out.push({ what: 'bridge', label: 'Gain 4 resources (once per game)', actions: 2, on: 'loc' })
				break
			case '07075':
				if (!l.clues && once('ncg') && g.sd.leads.length) out.push({ what: 'ncg', label: 'Look at the top lead; discard it if it has no Victory', actions: 2, on: 'loc' })
				break
		}
		return out
	},
	ability(g, i, what) {
		const l = loc(g, i.loc)!
		if (what === 'leads') {
			const max = Math.min(3, Math.floor(groupClues(g) / players(g)), g.sd.leads.length)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Follow a lead: reveal how many cards?',
				options: Array.from({ length: max }, (_, n) => ({ id: String(n + 1), label: `Reveal ${n + 1} (spend ${(n + 1) * players(g)} clues)` })),
				then: 'elina:leadsX', optional: true,
			}
			return
		}
		if (what.startsWith('parley:')) {
			const e = enemy(g, Number(what.split(':')[1]))
			if (!e) return
			const p = PARLEY[e.code]
			if (p.resources) {
				i.resources -= p.resources
				return takeSuspectClue(g, i, e.uid)
			}
			if (p.icons) {
				// discard the fewest cards that add up to 3 skill icons
				const hand = [...i.hand].sort((a, b) => iconsOf(b.code) - iconsOf(a.code))
				const pickd: number[] = []
				let n = 0
				for (const c of hand) {
					if (n >= p.icons) break
					if (!iconsOf(c.code)) continue
					pickd.push(c.uid)
					n += iconsOf(c.code)
				}
				return void now(g, { k: 'elina:burnham', inv: i.idx, uids: pickd, data: e.uid })
			}
			const [sk, d] = p.test![0]
			now(g, testStep(g, i, sk as never, d, 'other', `Parley with ${nameOf(e.code)}`, {
				onWin: [{ k: 'elina:parleyWin', inv: i.idx, enemy: e.uid }],
				onFail: p.fail ? [{ k: 'damage', inv: i.idx, dmg: p.fail.dmg ?? 0, hor: p.fail.hor ?? 0, src: nameOf(e.code) }] : [],
			}))
			return
		}
		switch (what) {
			case 'refinery':
				g.sd.used_refinery = 1
				drawPlayer(g, i, 4)
				return
			case 'gilman':
				g.sd.used_gilman = 1
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'Gilman House: heal',
					options: [
						{ id: '2-0', label: 'Heal 2 damage', disabled: !i.damage },
						{ id: '1-1', label: 'Heal 1 damage and 1 horror', disabled: !i.damage || !i.horror },
						{ id: '0-2', label: 'Heal 2 horror', disabled: !i.horror },
					],
					then: 'elina:heal', optional: true,
				}
				return
			case 'resign':
				return resign(g, i, `${i.name} lays low for a while (resigned).`)
			case 'bus': {
				i.resources -= 2
				const opts = connected(g, l.id).filter((id) => hasTrait(loc(g, id)!.code, 'innsmouth'))
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Move to a connecting location', options: opts.map((id) => ({ id, label: nameOf(loc(g, id)!.code), code: loc(g, id)!.code })), then: 'pickMove' }
				return
			}
			case 'grocery': {
				g.sd.used_grocery = 1
				const top = i.deck.slice(0, 6)
				const items = top.filter((c) => hasTrait(c.code, 'item'))
				if (!items.length) {
					i.deck = shuffle(i.deck, rng(g))
					return say(g, 'No Item among the top 6 cards.')
				}
				g.prompt = { kind: 'choose', inv: i.idx, title: 'First National Grocery: take an Item', options: items.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'elina:grocery' }
				return
			}
			case 'bridge':
				g.sd.used_bridge = 1
				i.resources += 4
				say(g, `${i.name} gains 4 resources.`)
				return
			case 'ncg': {
				g.sd.used_ncg = 1
				const top = g.sd.leads[0] as string
				see(g, top)
				const hasVictory = ENC[top]?.victory != null
				if (!hasVictory) g.sd.leads.shift()
				notice(g, { kind: 'notice', style: 'card', title: nameOf(top), code: top, text: hasVictory ? 'It stays on top of the Leads deck.' : 'It has no Victory X: it is discarded.' })
				return
			}
		}
	},
	encounter(g, i, code) {
		if (SUSPECTS[code]) {
			drawLead(g, i, code)
			return true
		}
		if (HIDEOUTS[code]) {
			drawLead(g, i, code)
			return true
		}
		return false
	},
	defeat(g, e, i) {
		if (!SUSPECTS[e.code] || e.uid === g.sd.kidnapperUid) {
			// Innsmouth Jail: defeated enemies are shuffled into the Leads deck instead
			if (loc(g, e.loc)?.code === '07074' && g.act.stage === 1) {
				g.enemies = g.enemies.filter((x) => x !== e)
				g.sd.leads = shuffle([...g.sd.leads, e.code], rng(g))
				say(g, `${nameOf(e.code)} is locked up — shuffled into the Leads deck.`)
				return true
			}
			return false
		}
		// a suspect other than the kidnapper: take its clues, it is out for blood
		if (i) i.clues += e.clues ?? 0
		e.clues = 0
		const s = SUSPECTS[e.code]
		record(g, 'campaign_notes', `${s.id}_out_for_blood`, `${nameOf(e.code)} is out for blood.`)
		logEffect(g, { type: 'campaign_log_count', section: 'hidden', id: 'defeated_suspects', operation: 'add', value: 1 })
		logEffect(g, { type: 'campaign_log', section: 'possible_suspects', id: s.id, cross_out: true })
		return false
	},
	testDone(g, t, i) {
		const l = loc(g, i.loc)
		if (!l || t.kind !== 'investigate') return
		if (!t.success && l.code === C.bookshop && g.act.stage === 1) {
			if (!g.encDeck.length && g.encDiscard.length) (g.encDeck = shuffle(g.encDiscard, rng(g))), (g.encDiscard = [])
			const top = g.encDeck.shift()
			if (top) g.sd.leads = shuffle([...g.sd.leads, top], rng(g))
			say(g, 'The Little Bookshop: a misleading tip joins the Leads deck.')
		}
		if (!t.success && l.code === '07072') {
			l.doom++
			say(g, '1 doom is placed on Shoreward Slums.')
			now(g, { k: 'checkDoom' })
		}
		if (t.success && (t.by ?? 0) >= 3 && l.code === C.harbour && g.act.stage === 1 && g.sd.harbourRound !== g.round && g.sd.leads.length) {
			g.sd.harbourRound = g.round
			const top = g.sd.leads[0] as string
			see(g, top)
			g.sd.leads = shuffle(g.sd.leads, rng(g))
			notice(g, { kind: 'notice', style: 'card', title: `Innsmouth Harbour: ${nameOf(top)}`, code: top, text: 'You glimpse the top card of the Leads deck. Then the Leads deck is shuffled.' })
		}
		if (t.success && (t.by ?? 0) >= 3 && l.code === '07073') {
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'The House on Water Street',
				options: [
					{ id: 'draw', label: 'Draw the top card of the encounter deck' },
					{ id: 'lead', label: 'Shuffle it into the Leads deck', disabled: g.act.stage !== 1 },
				],
				then: 'elina:water',
			}
		}
	},
	status(g) {
		if (g.act.stage !== 1) return [`Elina Harper is held at ${nameOf(g.sd.hideout)}.`]
		const out = eliminated(g)
		return [
			`Leads deck: ${g.sd.leads.length} card${g.sd.leads.length === 1 ? '' : 's'}`,
			'Suspects: ' + Object.keys(SUSPECTS).map((c) => (out.includes(c) ? `~~${nameOf(c)}~~` : nameOf(c))).join(', '),
			'Hideouts: ' + Object.keys(HIDEOUTS).map((c) => (out.includes(c) ? `~~${nameOf(c)}~~` : nameOf(c))).join(', '),
		]
	},
	lastClue(g, l) {
		if (l.code === '07070' && g.sd.leads?.length) {
			g.sd.leads.shift()
			say(g, 'The Esoteric Order of Dagon: the top card of the Leads deck is removed from the game.')
		}
	},
	allOut(g) {
		return g.act.stage === 2 && g.sd.rescued ? 'R2' : 'no_resolution'
	},
}

defineStep('elina:token', (g, s, i) => {
	if (!i) return
	const t = g.test
	const failed = t ? !t.success : true
	const h = hard(g)
	if (s.tok === 'cultist' && (h || failed)) {
		const d = i.loc ? distances(g, i.loc) : {}
		const e = g.enemies.filter((e) => e.loc && d[e.loc] != null).sort((a, b) => d[a.loc!] - d[b.loc!])[0]
		if (e) {
			e.doom += h && failed ? 2 : 1
			say(g, `Doom is placed on ${nameOf(e.code)}.`)
			now(g, { k: 'checkDoom' })
		}
	}
	if (s.tok === 'tablet' && (h || failed)) now(g, { k: 'tokenDamage', inv: i.idx, hor: 1, dmg: h && failed ? 1 : 0 })
	if (s.tok === 'elder_thing' && (h || failed)) {
		const l = loc(g, i.loc)
		const n = Math.min(i.clues, h && failed ? 2 : 1)
		if (l && n) {
			i.clues -= n
			l.clues += n
			say(g, `${i.name} places ${n} clue${n > 1 ? 's' : ''} on their location.`)
		}
	}
})
defineStep('elina:dawson', (g, s) => {
	const i = g.invs[Number(s.choice)]
	if (i) giveAsset(g, i, C.dawson, true)
})
defineStep('elina:heal', (g, s, i) => {
	if (!i || s.choice === 'skip') return
	const [d, h] = String(s.choice).split('-').map(Number)
	i.damage = Math.max(0, i.damage - d)
	i.horror = Math.max(0, i.horror - h)
	say(g, `${i.name} rests at the Gilman House.`)
})
defineStep('elina:grocery', (g, s, i) => {
	if (!i) return
	const c = i.deck.find((x) => x.uid === Number(s.choice))
	if (c) {
		i.deck = i.deck.filter((x) => x !== c)
		i.hand.push(c)
	}
	i.deck = shuffle(i.deck, rng(g))
})
defineStep('elina:water', (g, s, i) => {
	if (!i) return
	if (s.choice === 'draw') return drawEncounter(g, i)
	if (!g.encDeck.length && g.encDiscard.length) (g.encDeck = shuffle(g.encDiscard, rng(g))), (g.encDiscard = [])
	const top = g.encDeck.shift()
	if (top) g.sd.leads = shuffle([...g.sd.leads, top], rng(g))
})
