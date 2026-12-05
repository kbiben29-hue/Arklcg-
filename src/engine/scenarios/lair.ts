// Scenario VII: The Lair of Dagon. The Esoteric Order of Dagon's hall, the caves beneath, and the
// ritual at the Lair of Dagon. Curse tokens pile up; keys are spent onto the scenario reference card.
import { ENC, hasTrait } from '../../data/data'
import {
	active,
	addLoc,
	addTokens,
	advanceAct,
	answer,
	attack,
	chooseTest,
	curses,
	defineStep,
	drawPlayer,
	gainRes,
	giveAsset,
	groupCluesAt,
	hard,
	hitEnemy,
	loc,
	locByCode,
	locName,
	logHas,
	lowestSkill,
	nameOf,
	now,
	placeKey,
	players,
	raiseFlood,
	record,
	removeLoc,
	removeTokens,
	resign,
	revealExtra,
	rng,
	say,
	setFlood,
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
import { askDiscardAsset, nearestLoc } from '../encounter'
import type { ScAbility, Scenario } from '../scenario'
import { SUSPECTS } from './elina'

const C = {
	agenda1: ['07275', '07276'],
	agenda2: ['07277', '07278'],
	agenda3: '07279',
	acts: ['07280', '07281', '07282'],
	entry: '07283',
	blood: '07284',
	deep: '07285',
	foul: '07286',
	loyalty: '07287',
	rebirth: '07288',
	silence: '07289',
	doorway: '07290',
	lair: '07291',
	dagon: '07292a',
	dagonAwake: '07292b',
	apostle: '07293',
	cerenerian: '07294',
	oaths: '07295',
	gathering: '07296',
	ritual: '07297',
	heralds: '07298',
	stone: '07299',
	statue: '07300',
	statueB: '07300b',
	syzygy: '07101',
	alignment: '07100',
	dawson: '07082',
	elina: '07083',
}
const SPENDABLE: Key[] = ['blue', 'red', 'white', 'yellow']
const TUNNELS = ['07102', '07102', '07103', '07103', '07104', '07104', C.doorway]

function spendKey(g: Game, i: Investigator, k: Key) {
	const n = i.keys.indexOf(k)
	if (n < 0) return false
	i.keys.splice(n, 1)
	g.actKeys.push(k)
	say(g, `${i.name} spends the ${k} key.`)
	return true
}
function keyChoice(g: Game, i: Investigator, then: string, title: string, keys: Key[] = SPENDABLE) {
	const mine = [...new Set(i.keys.filter((k) => keys.includes(k)))]
	if (mine.length === 1) return now(g, { k: then, inv: i.idx, choice: mine[0] })
	g.prompt = { kind: 'choose', inv: i.idx, title, options: mine.map((k): Option => ({ id: k, label: `Spend the ${k} key` })), then }
}
const dagon = (g: Game) => g.enemies.find((e) => e.code === C.dagon || e.code === C.dagonAwake)

export const lair: Scenario = {
	id: 'the_lair_of_dagon',
	art: { agenda: '07279', focus: C.dagon },
	rules: ['spending_keys_rule'],
	rulesExtra: [{ title: 'Struggle for air', text: 'If you begin your turn at a fully flooded location, you must enter an unflooded or partially flooded location before your turn ends, or take 5 direct damage.' }],
	sets: ['the_lair_of_dagon', 'agents_of_dagon', 'flooded_caverns', 'syzygy', 'pentagram', 'locked_doors'],
	notInDeck: [C.apostle, C.syzygy, C.alignment, C.dagon],
	setup(g) {
		g.grid = true
		const cult = logHas(g, 'memories_recovered.encounter_with_a_secret_cult')
		const together = logHas(g, 'memories_recovered.decision_to_stick_together')
		g.sd.v1 = cult ? 0 : 1
		g.sd.v2 = together ? 0 : 1
		g.agendas = [C.agenda1[g.sd.v1], C.agenda2[g.sd.v2], C.agenda3]
		g.acts = C.acts
		g.keysAside = { up: ['black', 'blue', 'green', 'purple', 'red'], down: shuffle<Key>(['white', 'yellow'], rng(g)) }
		const first = shuffle([C.blood, C.deep], rng(g))
		const second = shuffle([C.loyalty, C.rebirth], rng(g))
		addLoc(g, C.silence, 1, 0)
		addLoc(g, second[0], 0, 1)
		addLoc(g, C.foul, 1, 1)
		addLoc(g, second[1], 2, 1)
		addLoc(g, first[0], 0, 2)
		const entry = addLoc(g, C.entry, 1, 2)
		addLoc(g, first[1], 2, 2)
		entry.revealed = true
		for (const i of g.invs) {
			i.loc = entry.id
			i.deck = i.deck.filter((c) => c.code !== C.elina)
		}
		g.setAside = [C.syzygy, C.syzygy, C.alignment, C.alignment, C.apostle, C.dagon, C.statue, ...TUNNELS, C.lair]
		// chaos bag by memories recovered
		const memories = g.campaign.has.filter((k) => k.startsWith('memories_recovered.')).length
		if (memories <= 4) addTokens(g, 'bless', 5)
		else if (memories <= 7) addTokens(g, 'curse', 2)
		else addTokens(g, 'curse', 5)
		// a jailbreak: the circled suspect waits upstairs
		const circled = Object.entries(SUSPECTS).find(([, s]) => g.campaign.decorated?.includes(`possible_suspects.${s.id}`))
		if (logHas(g, 'memories_recovered.a_jailbreak') && circled) g.sd.suspect = circled[0]
		// Thomas Dawson
		if (together) giveAsset(g, g.invs[0], C.dawson, true)
		g.sd.unlocked = {}
	},
	air: () => true,
	token(g, tok) {
		const h = hard(g)
		switch (tok) {
			case 'skull':
				return { v: -(h ? 2 : 1) * g.actKeys.length, note: `-${h ? 2 : 1} for each key on the scenario reference card (${g.actKeys.length}).` }
			case 'cultist':
				return { v: h ? -2 : 0, note: 'Reveal an additional chaos token. If you reveal a curse token during this test, you automatically fail.' }
			case 'tablet':
				return { v: -3, note: h ? 'Place each key you control on your location and take 1 damage.' : 'If you fail, place each key you control on your location.' }
			default:
				return { v: -4, note: h ? 'Add 2 curse tokens to the chaos bag.' : 'If you fail, add 1 curse token to the chaos bag.' }
		}
	},
	tokenAfter(g, t, tok, i) {
		if (tok === 'cultist') {
			const x = revealExtra(g)
			if (x === 'cultist') revealExtra(g)
		}
		if ([t.token, ...(t.extra ?? [])].includes('curse') && (t.token === 'cultist' || t.extra?.includes('cultist'))) t.autoFail = true
		t.after.push({ k: 'lair:token', inv: i.idx, tok })
	},
	connect(g, l, ids) {
		const out = new Set(ids)
		const cave = (x: Location) => hasTrait(x.code, 'cave')
		if (l.code === C.entry) for (const o of g.locs) if (cave(o)) out.add(o.id)
		if (cave(l)) {
			const e = locByCode(g, C.entry)
			if (e) out.add(e.id)
		}
		return [...out]
	},
	canMove(g, i, from, to) {
		if (to.code === C.silence && !g.sd.unlocked.third) return false
		return true
	},
	enemyHp(g, e, v) {
		if (SUSPECTS[e.code]) v += players(g)
		if (e.code === C.dagonAwake) v += 6 * players(g)
		return v
	},
	aloof(g, e) {
		if (SUSPECTS[e.code]) return false
		return undefined
	},
	revealed(g, l) {
		if (l.code === C.rebirth) {
			take(g.setAside, C.apostle)
			const here = active(g).find((x) => x.loc === l.id)
			const e = spawnEnemy(g, C.apostle, l.id, here ?? null)
			if (e) placeKey(g, 'black', e)
		}
		if (l.code === C.doorway) {
			const most = [...g.locs].sort((a, b) => b.clues - a.clues)[0]
			if (most) placeKey(g, 'green', most)
		}
	},
	entered(g, i, l) {
		if (l.code === C.lair) {
			const s = lowestSkill(g, i)
			now(g, testStep(g, i, s, 3, 'treachery', 'Lair of Dagon', { onFail: [{ k: 'damage', inv: i.idx, dmg: 0, hor: 1, src: 'Lair of Dagon' }] }))
		}
	},
	agendaAdvanced(g, stage) {
		if (stage === 1) {
			if (g.sd.v1 === 0) addTokens(g, 'curse', 2)
			else removeTokens(g, 'curse', 2)
			if (g.sd.suspect) {
				const third = g.locs.find((l) => hasTrait(l.code, 'third floor')) ?? locByCode(g, C.entry)!
				const e = spawnEnemy(g, g.sd.suspect, third.id, null, { exhausted: g.sd.v1 === 1 })
				if (e && g.sd.v1 === 0) placeKey(g, 'blue', e)
			} else if (g.sd.v1 === 0) {
				const lead = active(g).find((x) => x.idx === g.lead) ?? active(g)[0]
				const found = g.encDeck.find((c) => ENC[c]?.type === 'enemy' && hasTrait(c, 'cultist'))
				if (found && lead) {
					take(g.encDeck, found)
					g.encDeck = shuffle(g.encDeck, rng(g))
					const near = lead.loc ? nearestLoc(g, lead.loc, (x) => x.id !== lead.loc) : []
					spawnEnemy(g, found, near[0]?.id ?? lead.loc, null)
				}
			}
		}
		if (stage === 2) {
			if (g.sd.v2 === 0) addTokens(g, 'curse', 4)
			else {
				removeTokens(g, 'curse', 4)
				const lead = active(g).find((x) => x.idx === g.lead) ?? active(g)[0]
				if (lead) {
					giveAsset(g, lead, C.dawson, true)
					const k = g.actKeys.shift()
					if (k) {
						lead.keys.push(k)
						say(g, `Thomas Dawson brings back the ${k} key.`)
					}
				}
			}
		}
		if (stage === 3) {
			for (const x of active(g)) {
				x.defeated = true
				x.mental++
				say(g, `${x.name} is overwhelmed by Dagon's awakening (defeated, 1 mental trauma).`)
			}
			record(g, 'campaign_notes', 'dagon_has_awakened', 'Dagon has awakened.')
			answer(g, 'ask_act_or_agenda', 'agenda')
			now(g, { k: 'end', res: 'R1' })
			return true
		}
	},
	actAdvanced(g, stage) {
		if (stage === 1) {
			const s = g.enemies.find((e) => SUSPECTS[e.code])
			if (s) g.enemies = g.enemies.filter((e) => e !== s)
			const entry = locByCode(g, C.entry)!
			for (const l of g.locs.filter((l) => l !== entry)) removeLoc(g, l)
			const tunnels = shuffle(TUNNELS, rng(g))
			for (const c of TUNNELS) take(g.setAside, c)
			tunnels.forEach((code, n) => addLoc(g, code, n - 3, 3))
			for (const l of g.locs) raiseFlood(g, l)
			const extra = [C.syzygy, C.syzygy, C.alignment, C.alignment]
			for (const c of extra) take(g.setAside, c)
			g.encDeck = shuffle([...g.encDeck, ...g.encDiscard, ...extra], rng(g))
			g.encDiscard = []
			g.act.stage = 2
			return true
		}
		if (stage === 2) {
			take(g.setAside, C.lair)
			const doorway = locByCode(g, C.doorway)
			const l = addLoc(g, C.lair, doorway ? doorway.x : 0, 4)
			l.revealed = true
			l.clues = 3 * players(g)
			setFlood(g, l, 2)
			take(g.setAside, C.dagon)
			spawnEnemy(g, C.dagon, l.id, null)
			if (g.agenda.stage === 1) addTokens(g, 'curse', 10)
			if (g.agenda.stage === 2) addTokens(g, 'curse', 5)
			g.act.stage = 3
			return true
		}
		record(g, 'campaign_notes', 'orders_ritual_was_disrupted', "the Order's ritual was disrupted.")
		const d = dagon(g)
		const awake = !!g.victory.includes(C.dagonAwake) || d?.code === C.dagonAwake
		if (awake) record(g, 'campaign_notes', 'dagon_has_awakened', 'Dagon has awakened.')
		else record(g, 'campaign_notes', 'dagon_still_slumbers', 'Dagon still slumbers.')
		answer(g, 'ask_act_or_agenda', 'act')
		answer(g, 'ask_dagon_asleep', awake ? 'awake' : 'sleep')
		now(g, { k: 'end', res: 'R1' })
		return true
	},
	actReady: () => false,
	check(g) {
		if (g.over) return
		if (g.act.stage === 1 && g.sd.unlocked.caves && !g.sd.adv1) {
			const entry = locByCode(g, C.entry)
			if (active(g).length && active(g).every((x) => x.loc === entry?.id)) {
				g.sd.adv1 = true
				advanceAct(g)
			}
		}
		if (g.act.stage === 2 && g.sd.unlocked.depths && !g.sd.adv2) {
			g.sd.adv2 = true
			advanceAct(g)
		}
		if (g.act.stage === 3 && g.act.clues >= 3 * players(g) && !g.sd.adv3) {
			g.sd.adv3 = true
			advanceAct(g)
		}
	},
	finish(g) {
		answer(g, 'ask_suspect_defeated', g.victory.some((c) => SUSPECTS[c]) ? 'suspect_defeated' : null)
		if (!g.sd.answers?.ask_act_or_agenda) answer(g, 'ask_act_or_agenda', 'agenda')
	},
	abilities(g, i) {
		const out: ScAbility[] = []
		const l = loc(g, i.loc)
		if (!l) return out
		const has = (k: Key) => i.keys.includes(k)
		const spendable = i.keys.some((k) => SPENDABLE.includes(k))
		if (spendable && (l.attached ?? []).some((a) => hasTrait(a.code, 'obstacle'))) out.push({ what: 'obstacle', label: 'Spend a key: discard each Obstacle here', actions: 0, on: 'act' })
		switch (l.code) {
			case C.entry:
				out.push({ what: 'resign', label: "Resign: you've had enough of this place", actions: 1, on: 'loc', provoke: false })
				if (!g.sd.unlocked.caves && g.act.stage === 1)
					out.push({ what: 'caves', label: `Spend the purple key and ${3 * players(g)} clues: unlock the entrance to the caves`, actions: 1, on: 'loc', disabled: !active(g).some((x) => x.loc === l.id && x.keys.includes('purple')) || groupCluesAt(g, l.id) < 3 * players(g) })
				break
			case C.deep:
				if (l.revealed && has('red') && g.setAside.includes(C.statue)) out.push({ what: 'statue', label: "Spend the red key: claim the Y'ha-nthlei Statue", actions: 1, on: 'loc' })
				break
			case C.foul:
				if (has('black') && !g.sd.unlocked.third) out.push({ what: 'third', label: 'Spend the black key: unlock the third floor', actions: 1, on: 'loc' })
				break
			case C.loyalty:
				if (l.revealed && spendable) out.push({ what: 'loyalty', label: 'Spend a key: choose 3 boons', actions: 0, on: 'loc' })
				break
			case C.doorway:
				if (l.revealed && !g.sd.unlocked.depths)
					out.push({ what: 'depths', label: `Spend the green key and ${3 * players(g)} clues: unlock the final depths`, actions: 1, on: 'loc', disabled: !active(g).some((x) => x.loc === l.id && x.keys.includes('green')) || groupCluesAt(g, l.id) < 3 * players(g) })
				break
			case C.lair:
				out.push({ what: 'ritual', label: 'Willpower or Agility (3): place a clue on the act', actions: 1, on: 'loc', disabled: !i.clues })
				break
		}
		const d = dagon(g)
		if (d && d.code === C.dagon && d.loc === l.id && i.keys.length && (d.res ?? 0) > 0) out.push({ what: 'soothe', label: 'Spend a key: remove 1 resource from Dagon', actions: 1, on: 'enemy', target: d.uid, code: d.code })
		const st = i.play.find((c) => c.code === C.statue || c.code === C.statueB)
		if (st) {
			const humanoids = g.enemies.filter((e) => e.loc === l.id && hasTrait(e.code, 'humanoid'))
			if (!st.exhausted && humanoids.length) out.push({ what: 'statueHit', label: `Statue: deal 1 damage to a Humanoid${st.code === C.statue ? ' (add 2 curse)' : ''}`, actions: 0, code: st.code, on: 'loc' })
			if (st.code === C.statue && spendable) out.push({ what: 'statueFlip', label: 'Statue: spend a key to bless it', actions: 1, code: st.code, on: 'loc' })
			if (st.code === C.statueB && !st.exhausted && curses(g)) out.push({ what: 'statueBless', label: 'Statue: turn 2 curse tokens into bless', actions: 0, code: st.code, on: 'loc' })
		}
		return out
	},
	ability(g, i, what) {
		const l = loc(g, i.loc)!
		switch (what) {
			case 'obstacle':
				return keyChoice(g, i, 'lair:obstacle', 'Spend which key?')
			case 'resign':
				return resign(g, i, `${i.name} leaves the Order's hall behind (resigned).`)
			case 'caves': {
				const holder = active(g).find((x) => x.loc === l.id && x.keys.includes('purple'))!
				spendKey(g, holder, 'purple')
				spendGroupClues(g, 3 * players(g), i, l.id)
				g.sd.unlocked.caves = true
				return say(g, 'The entrance to the caves is unlocked.')
			}
			case 'statue':
				spendKey(g, i, 'red')
				take(g.setAside, C.statue)
				giveAsset(g, i, C.statue)
				return
			case 'third':
				spendKey(g, i, 'black')
				g.sd.unlocked.third = true
				return say(g, 'The third floor is unlocked.')
			case 'loyalty':
				return keyChoice(g, i, 'lair:loyalty', 'Spend which key?')
			case 'depths': {
				const holder = active(g).find((x) => x.loc === l.id && x.keys.includes('green'))!
				spendKey(g, holder, 'green')
				spendGroupClues(g, 3 * players(g), i, l.id)
				g.sd.unlocked.depths = true
				return say(g, 'The final depths are unlocked.')
			}
			case 'ritual':
				return chooseTest(g, i, [['w', 3], ['a', 3]], 'Disrupt the ritual', { onWin: [{ k: 'lair:ritual', inv: i.idx }] })
			case 'soothe':
				return keyChoice(g, i, 'lair:soothe', 'Spend which key?', ['red', 'blue', 'green', 'yellow', 'purple', 'black', 'white'])
			case 'statueHit': {
				const st = i.play.find((c) => c.code === C.statue || c.code === C.statueB)!
				st.exhausted = true
				if (st.code === C.statue) addTokens(g, 'curse', 2)
				const hs = g.enemies.filter((e) => e.loc === l.id && hasTrait(e.code, 'humanoid'))
				if (hs.length === 1) return hitEnemy(g, i, hs[0].uid, 1)
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Deal 1 damage to…', options: hs.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })), then: 'lair:statueHit' }
				return
			}
			case 'statueFlip':
				return keyChoice(g, i, 'lair:statueFlip', 'Spend which key?')
			case 'statueBless': {
				const st = i.play.find((c) => c.code === C.statueB)!
				st.exhausted = true
				const n = removeTokens(g, 'curse', 2)
				addTokens(g, 'bless', n)
				return
			}
		}
	},
	encounter(g, i, code) {
		const l = loc(g, i.loc)
		switch (code) {
			case C.oaths: {
				g.encDiscard.push(code)
				const tests: [string, number][] = [['a', 3], ['c', 2], ['i', 2]].slice(0, g.act.stage) as [string, number][]
				for (const [s, d] of tests.reverse()) now(g, testStep(g, i, s as never, d, 'treachery', 'Fulfill the Oaths', { onFail: [{ k: 'damage', inv: i.idx, dmg: 1, hor: 0, src: 'Fulfill the Oaths' }] }))
				return true
			}
			case C.gathering:
				g.encDiscard.push(code)
				addTokens(g, 'curse', 1)
				now(g, testStep(g, i, 'w', 4, 'treachery', 'Secret Gathering', { onFail: [{ k: 'lair:gathering', inv: i.idx }] }))
				return true
			case C.ritual:
				g.encDiscard.push(code)
				now(g, testStep(g, i, 'w', 4, 'treachery', 'Esoteric Ritual', { onFail: [{ k: 'lair:ritualFail', inv: i.idx }] }))
				return true
			case C.heralds:
				g.encDiscard.push(code)
				now(g, testStep(g, i, 'w', (l?.flood ?? 0) > 0 ? 5 : 3, 'treachery', 'Heralds of the Deep', { onFail: [{ k: 'lair:heralds', inv: i.idx }] }))
				return true
			case C.stone: {
				const cand = i.loc ? nearestLoc(g, i.loc, (x) => !(x.attached ?? []).some((a) => a.code === code)) : []
				const t = cand[0]
				if (!t) {
					g.encDiscard.push(code)
					return true
				}
				t.attached = [...(t.attached ?? []), { uid: g.uid++, code }]
				say(g, `A Stone Barrier blocks the way out of ${locName(t)}.`)
				if (t.flood > 0) now(g, { k: 'surge', inv: i.idx })
				return true
			}
		}
		return false
	},
	engaged(g, e, i) {
		if (e.code === C.cerenerian) addTokens(g, 'curse', 2)
		void i
	},
	testDone(g, t, i) {
		if (t.success) return
		const l = loc(g, i.loc)
		if (!l) return
		if (l.code === C.blood && t.kind === 'investigate') now(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, src: 'Hall of Blood' })
		if (l.code === C.silence) addTokens(g, 'curse', 1)
		const d = dagon(g)
		if (d && d.loc === l.id) {
			if (d.code === C.dagon) {
				d.res = (d.res ?? 0) + 1
				say(g, `Dagon stirs (${d.res}).`)
				if (d.res >= players(g) + 2) {
					d.code = C.dagonAwake
					d.res = 0
					say(g, 'Dagon awakens!')
				}
			} else {
				d.exhausted = false
				d.engaged = i.idx
				attack(g, d.uid, i.idx, false, false, true)
			}
		}
	},
	status(g) {
		const d = dagon(g)
		return [`Spent keys: ${g.actKeys.join(', ') || 'none'}`, ...(d?.code === C.dagon ? [`Dagon stirs: ${d.res ?? 0} / ${players(g) + 2}`] : [])]
	},
	allOut(g) {
		if (!g.sd.answers?.ask_act_or_agenda) {
			record(g, 'campaign_notes', 'dagon_has_awakened', 'Dagon has awakened.')
		}
		return 'no_resolution'
	},
}

defineStep('lair:token', (g, s, i) => {
	if (!i) return
	const failed = !g.test?.success
	const h = hard(g)
	if (s.tok === 'tablet' && (failed || h)) {
		const l = loc(g, i.loc)
		if (l && i.keys.length) {
			for (const k of i.keys) (l.keys.push(k), l.hiddenKeys.push(k))
			say(g, `${i.name} drops their keys.`)
			i.keys = []
		}
		if (h) now(g, { k: 'tokenDamage', inv: i.idx, dmg: 1 })
	}
	if (s.tok === 'elder_thing' && (failed || h)) addTokens(g, 'curse', h ? 2 : 1)
})
defineStep('lair:obstacle', (g, s, i) => {
	if (!i) return
	spendKey(g, i, s.choice)
	const l = loc(g, i.loc)!
	for (const a of (l.attached ?? []).filter((a) => hasTrait(a.code, 'obstacle'))) g.encDiscard.push(a.code)
	l.attached = (l.attached ?? []).filter((a) => !hasTrait(a.code, 'obstacle'))
	say(g, 'The way is clear.')
})
defineStep('lair:loyalty', (g, s, i) => {
	if (!i) return
	spendKey(g, i, s.choice)
	g.prompt = {
		kind: 'choose', inv: i.idx, title: 'Hall of Loyalty: choose 3 — which one do you skip?',
		options: [
			{ id: 'heal', label: 'Skip: heal 1 damage' },
			{ id: 'draw', label: 'Skip: draw 2 cards' },
			{ id: 'res', label: 'Skip: gain 3 resources' },
			{ id: 'bless', label: 'Skip: add 4 bless tokens' },
		],
		then: 'lair:loyaltyPick',
	}
})
defineStep('lair:loyaltyPick', (g, s, i) => {
	if (!i) return
	if (s.choice !== 'heal') i.damage = Math.max(0, i.damage - 1)
	if (s.choice !== 'draw') drawPlayer(g, i, 2)
	if (s.choice !== 'res') gainRes(g, i, 3)
	if (s.choice !== 'bless') addTokens(g, 'bless', 4)
	say(g, `${i.name} is rewarded for their loyalty.`)
})
defineStep('lair:ritual', (g, _s, i) => {
	if (!i || !i.clues) return
	i.clues--
	g.act.clues++
	say(g, `${i.name} places 1 clue on the act (${g.act.clues}/${3 * players(g)}).`)
	if (i.keys.length && i.clues)
		g.prompt = {
			kind: 'choose', inv: i.idx, title: 'Spend a key to place 1 more clue?',
			options: [...new Set(i.keys)].map((k): Option => ({ id: k, label: `Spend the ${k} key` })),
			then: 'lair:ritualKey', optional: true,
		}
})
defineStep('lair:ritualKey', (g, s, i) => {
	if (!i || s.choice === 'skip' || !i.clues) return
	spendKey(g, i, s.choice)
	i.clues--
	g.act.clues++
	say(g, `${i.name} places 1 more clue on the act (${g.act.clues}/${3 * players(g)}).`)
})
defineStep('lair:soothe', (g, s, i) => {
	if (!i) return
	spendKey(g, i, s.choice)
	const d = dagon(g)
	if (d && d.res) d.res--
	say(g, 'Dagon settles back into slumber.')
})
defineStep('lair:statueHit', (g, s, i) => i && hitEnemy(g, i, Number(s.choice), 1))
defineStep('lair:statueFlip', (g, s, i) => {
	if (!i) return
	spendKey(g, i, s.choice)
	const st = i.play.find((c) => c.code === C.statue)
	if (st) {
		st.code = C.statueB
		st.exhausted = false
	}
	say(g, "The Y'ha-nthlei Statue is blessed.")
})
defineStep('lair:gathering', (g, _s, i) => {
	if (!i) return
	const cursed = [g.test?.token, ...(g.test?.extra ?? [])].includes('curse')
	for (const e of g.enemies.filter((e) => hasTrait(e.code, 'cultist'))) e.doom++
	now(g, { k: 'damage', inv: i.idx, dmg: 0, hor: cursed ? 2 : 1, src: 'Secret Gathering' }, { k: 'checkDoom' })
})
defineStep('lair:ritualFail', (g, _s, i) => {
	if (!i) return
	const cursed = [g.test?.token, ...(g.test?.extra ?? [])].includes('curse')
	if (cursed) {
		askDiscardAsset(g, i, 'Esoteric Ritual: discard an asset')
		g.steps.unshift({ k: 'lair:ritualCards', inv: i.idx })
		return
	}
	g.prompt = {
		kind: 'choose', inv: i.idx, title: 'Esoteric Ritual: discard 2 cards from your hand, or an asset?',
		options: [
			{ id: 'cards', label: 'Discard 2 cards from your hand', disabled: !i.hand.length },
			{ id: 'asset', label: 'Discard an asset', disabled: !i.play.some((c) => !c.enc) },
		],
		then: 'lair:ritualChoice',
	}
})
defineStep('lair:ritualChoice', (g, s, i) => {
	if (!i) return
	if (s.choice === 'asset') askDiscardAsset(g, i, 'Esoteric Ritual: discard an asset')
	else g.prompt = { kind: 'pickHand', inv: i.idx, title: 'Esoteric Ritual: discard 2 cards', count: Math.min(2, i.hand.length), then: 'discardPicked' }
})
defineStep('lair:ritualCards', (g, _s, i) => {
	if (i && i.hand.length) g.prompt = { kind: 'pickHand', inv: i.idx, title: 'Esoteric Ritual: discard 2 cards', count: Math.min(2, i.hand.length), then: 'discardPicked' }
})
defineStep('lair:heralds', (g, _s, i) => {
	if (!i) return
	const n = addTokens(g, 'curse', g.test?.by ?? 1)
	if (!n) now(g, { k: 'surge', inv: i.idx })
})
