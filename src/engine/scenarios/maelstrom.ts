// Scenario VIII: Into the Maelstrom. Through the Gateway to Y'ha-nthlei, the city of the Deep Ones,
// where Dagon and Hydra slumber. Locations next to each other are connected.
import { ENC, PCARDS, hasTrait } from '../../data/data'
import {
	active,
	addLoc,
	answer,
	connected,
	defineStep,
	distances,
	evade,
	giveAsset,
	groupCluesAt,
	groupKeys,
	guideNotice,
	hard,
	hitEnemy,
	loc,
	locByCode,
	locName,
	logEffect,
	logHas,
	lowerFlood,
	maxFlood,
	nameOf,
	now,
	attack,
	players,
	raiseFlood,
	removeLoc,
	rng,
	say,
	setFlood,
	spawnEnemy,
	spendGroupClues,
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
import type { ScAbility, Scenario } from '../scenario'

const C = {
	agendas: ['07312', '07313', '07314'],
	acts: ['07315', '07316'],
	act2: '07317',
	act3: '07318',
	abyss: '07319',
	gateway: '07320',
	halls: '07321',
	vault: '07322',
	corridors: '07323',
	statues: '07324',
	temple: '07325',
	syzygy: '07326',
	onyx: '07327',
	lairDagon: '07328',
	lairHydra: '07329',
	dagon: '07330a',
	dagonAwake: '07330b',
	hydra: '07331a',
	hydraAwake: '07331b',
	abomination: '07332',
	dagonBrood: '07333',
	hydraBrood: '07334',
	treacherous: '07335',
	conspiracy: '07336',
	thalasso: '07337',
	suit: '07338',
	lloigor: '07086',
	elina: '07083',
}
const SANCTUM_KEY: Record<string, Key> = { [C.statues]: 'blue', [C.temple]: 'green', [C.syzygy]: 'red', [C.onyx]: 'yellow' }
const YHA = [C.halls, C.halls, C.vault, C.vault, C.corridors, C.corridors, C.corridors]
const SANCTUMS = [C.statues, C.temple, C.syzygy, C.onyx]
// act 2 layouts by player count: G gateway, Y Y'ha-nthlei, S sanctum, H Lair of Hydra, D Lair of Dagon
const LAYOUT: Record<number, string[]> = {
	1: ['..G..', 'SYYYS', 'SHYDS'],
	2: ['..G..', 'SYYYS', '.SYS.', '.HYD.'],
	3: ['...G...', 'SYYYYYS', '.SHYDS.'],
	4: ['...G...', 'SYYYYYS', '.S.Y.S.', '..HYD..'],
}

const isAncient = (e: Enemy) => hasTrait(e.code, 'ancient one')
const slumbering = (e: Enemy) => e.code === C.dagon || e.code === C.hydra
const sanctumsWithKey = (g: Game) => g.locs.filter((l) => SANCTUMS.includes(l.code) && l.keys.length).length
const yhaUnflooded = (g: Game) => g.locs.filter((l) => hasTrait(l.code, "y'ha-nthlei") && l.flood === 0).length
const findAncient = (g: Game, base: 'dagon' | 'hydra') => g.enemies.find((e) => (base === 'dagon' ? [C.dagon, C.dagonAwake] : [C.hydra, C.hydraAwake]).includes(e.code))
const has = (i: Investigator, k: Key) => i.keys.includes(k)

function placeKeyOn(g: Game, i: Investigator, k: Key, l: Location) {
	const n = i.keys.indexOf(k)
	if (n < 0) return false
	i.keys.splice(n, 1)
	l.keys.push(k)
	l.hiddenKeys.push(k)
	say(g, `${i.name} places the ${k} key on ${locName(l)}.`)
	return true
}
function wake(g: Game, e: Enemy) {
	if (e.code === C.dagon) e.code = C.dagonAwake
	else if (e.code === C.hydra) e.code = C.hydraAwake
	else return
	say(g, `${nameOf(e.code)} awakens!`)
}

/** Act 2 setup: the city of Y'ha-nthlei. */
function cityOfTheDeep(g: Game) {
	const gate = locByCode(g, C.gateway)!
	for (const l of g.locs.filter((l) => l !== gate)) removeLoc(g, l)
	const rows = LAYOUT[Math.min(4, Math.max(1, players(g)))]
	const gx = rows[0].indexOf('G')
	const yha = shuffle(YHA, rng(g))
	const san = shuffle(SANCTUMS, rng(g))
	rows.forEach((row, y) =>
		[...row].forEach((ch, x) => {
			const px = gate.x + (x - gx)
			const py = gate.y + y
			if (ch === 'Y') setFlood(g, addLoc(g, yha.shift()!, px, py), 1)
			if (ch === 'S') setFlood(g, addLoc(g, san.shift()!, px, py), 2)
			if (ch === 'H') addLoc(g, C.lairHydra, px, py)
			if (ch === 'D') addLoc(g, C.lairDagon, px, py)
		}),
	)
	const lh = locByCode(g, C.lairHydra)!
	const ld = locByCode(g, C.lairDagon)!
	spawnEnemy(g, C.hydra, lh.id, null)
	spawnEnemy(g, logHas(g, 'campaign_notes.dagon_has_awakened') ? C.dagonAwake : C.dagon, ld.id, null)
	g.branches.push('act_2_setup')
	say(g, "The city of Y'ha-nthlei spreads out beneath you.")
}

function finishAct(g: Game, code: string) {
	if (!g.victory.includes(code)) g.victory.push(code)
	g.sd.acts = (g.sd.acts as string[]).filter((c) => c !== code)
	const others = g.sd.acts as string[]
	if (!others.length) return void now(g, { k: 'end', res: 'R1' })
	const lead = active(g).find((x) => x.idx === g.lead) ?? active(g)[0]
	g.prompt = {
		kind: 'choose', inv: lead?.idx ?? 0, title: `${ENC[code]?.backName ?? 'The act is complete'}: keep playing for the other objective, or leave now?`,
		options: [
			{ id: 'stay', label: `Keep playing: ${nameOf(others[0])}`, code: others[0] },
			{ id: 'leave', label: 'Proceed to Resolution 1' },
		],
		then: 'mael:afterAct',
	}
}

export const maelstrom: Scenario = {
	id: 'into_the_maelstrom',
	art: { agenda: '07313', focus: C.hydra },
	rules: ['neighboring_locations_rule'],
	rulesExtra: [{ title: 'Struggle for air', text: 'If you begin your turn at a fully flooded location, you must enter an unflooded or partially flooded location before your turn ends, or take 5 direct damage. A Diving Suit lets you ignore this.' }],
	sets: ['into_the_maelstrom', 'agents_of_hydra', 'creatures_of_the_deep', 'flooded_caverns', 'shattered_memories', 'syzygy', 'ancient_evils'],
	notInDeck: [C.lloigor, C.abomination, C.dagon, C.hydra, C.suit],
	setup(g) {
		g.grid = true
		g.agendas = C.agendas
		g.acts = C.acts
		g.sd.acts = [C.acts[1]]
		// the keys
		const cond: [string, Key][] = [
			['possess_the_key_to_yhanthlei', 'blue'],
			['possess_a_map_of_yhanthlei', 'red'],
			['guardian_of_yhanthlei_is_dispatched', 'green'],
			['gateway_to_yhanthlei_recognizes_you_as_its_rightful_keeper', 'yellow'],
		]
		const given: Key[] = []
		const aside: Key[] = []
		for (const [id, k] of cond) (logHas(g, `campaign_notes.${id}`) ? given : aside).push(k)
		const pwb = shuffle<Key>(['purple', 'white', 'black'], rng(g)).slice(0, Math.min(3, given.length))
		g.keysAside = { up: [], down: shuffle([...aside, ...pwb], rng(g)) }
		given.forEach((k, n) => g.invs[n % g.invs.length].keys.push(k))
		// Gateway and eight Tidal Tunnels around it
		const tunnels = shuffle([C.abyss, C.abyss, '07102', '07102', '07103', '07103', '07104', '07104'], rng(g))
		for (let y = 0; y < 3; y++)
			for (let x = 0; x < 3; x++) {
				if (x === 1 && y === 1) continue
				addLoc(g, tunnels.shift()!, x, y)
			}
		const gate = addLoc(g, C.gateway, 1, 1)
		gate.revealed = true
		gate.flood = 1
		for (const i of g.invs) i.loc = gate.id
		// diving suits
		const suits = g.campaign.cards?.['campaign_notes.possesses_a_diving_suit'] ?? []
		for (const i of g.invs) if (suits.includes(i.code)) giveAsset(g, i, C.suit)
		g.setAside = [C.lloigor, C.abomination, C.dagon, C.hydra, C.act2, C.act3]
		g.sd.vaultUsed = false
		g.sd.hallsHit = []
	},
	air: () => true,
	breathes: (g, i) => i.play.some((c) => c.code === C.suit),
	token(g, tok) {
		const h = hard(g)
		switch (tok) {
			case 'skull': {
				const many = yhaUnflooded(g) >= 4
				return { v: many ? (h ? -4 : -3) : h ? -2 : -1, note: many ? "4 or more Y'ha-nthlei locations are unflooded." : '' }
			}
			case 'cultist':
				return { v: h ? -4 : -3, note: 'If you fail, place 1 doom on the current agenda.' }
			case 'tablet':
				return { v: h ? -5 : -4, note: 'If you fail, increase the flood level of your location or take 1 damage.' }
			default:
				return { v: h ? -6 : -5, note: 'If you fail and there is a key on your location, take 1 horror.' }
		}
	},
	tokenAfter(g, t, tok, i) {
		t.after.push({ k: 'mael:token', inv: i.idx, tok })
	},
	shroud(g, l, s) {
		if (l.code === C.lairDagon || l.code === C.lairHydra) s -= sanctumsWithKey(g)
		return s
	},
	enemyStat(g, e, stat, v) {
		if ((e.code === C.dagonAwake || e.code === C.hydraAwake) && stat === 'fight') v -= sanctumsWithKey(g)
		if (stat === 'fight' && hasTrait(e.code, 'deep one') && loc(g, e.loc)?.code === C.temple) v += 2
		return v
	},
	enemyHp(g, e, v) {
		if (isAncient(e)) return 999
		return v
	},
	maxFlood(g, l) {
		if (l.dry) return 0
		return 2
	},
	spawnAt(g, code, i) {
		if (code === C.dagonBrood || code === C.hydraBrood) {
			const lair = locByCode(g, code === C.dagonBrood ? C.lairDagon : C.lairHydra)
			const gate = locByCode(g, C.gateway)
			const from = i?.loc
			if (!lair) return gate?.id ?? from ?? null
			if (!gate || !from) return lair.id
			const d = distances(g, from)
			return (d[lair.id] ?? 99) >= (d[gate.id] ?? 99) ? lair.id : gate.id
		}
		return undefined
	},
	agendaAdvanced(g, stage) {
		if (stage === 1) {
			for (const c of [C.lloigor, C.abomination]) take(g.setAside, c)
			g.encDeck = shuffle([...g.encDeck, ...g.encDiscard, C.lloigor, C.abomination], rng(g))
			g.encDiscard = []
		}
		if (stage === 2) for (const e of g.enemies) if (slumbering(e)) wake(g, e)
	},
	actReady(g) {
		if (g.act.stage !== 1) return false
		const gate = locByCode(g, C.gateway)
		const keys = groupKeys(g)
		return active(g).every((i) => i.loc === gate?.id) && (['blue', 'red', 'yellow', 'green'] as Key[]).every((k) => keys.includes(k))
	},
	actAdvanced(g, stage) {
		if (stage === 1) {
			cityOfTheDeep(g)
			g.act.stage = 2
			return true
		}
		finishAct(g, C.acts[1])
		return true
	},
	check(g) {
		if (g.over || g.act.stage !== 2) return
		// Sunken Halls with the black key hurt enemies that come in
		for (const l of g.locs.filter((l) => l.code === C.halls && l.keys.includes('black')))
			for (const e of g.enemies.filter((e) => e.loc === l.id && !(g.sd.hallsHit as number[]).includes(e.uid))) {
				g.sd.hallsHit.push(e.uid)
				hitEnemy(g, null, e.uid, 2)
			}
		const acts = g.sd.acts as string[]
		if (acts.includes(C.acts[1]) && g.locs.every((l) => l.flood === 0) && !g.sd.done1) {
			g.sd.done1 = true
			return void now(g, { k: 'advanceAct' })
		}
		if (acts.includes(C.act2) && !g.sd.done2) {
			const ld = locByCode(g, C.lairDagon)
			const lh = locByCode(g, C.lairHydra)
			const vault = g.locs.find((l) => l.code === C.vault && l.keys.includes('purple'))
			if (ld && lh && vault && !ld.clues && !lh.clues && !vault.clues) {
				g.sd.done2 = true
				return finishAct(g, C.act2)
			}
		}
		if (acts.includes(C.act3) && !g.sd.done3) {
			const d = findAncient(g, 'dagon')
			const h = findAncient(g, 'hydra')
			if (d && h && d.damage >= 4 * players(g) && h.damage >= 4 * players(g)) {
				g.sd.done3 = true
				return finishAct(g, C.act3)
			}
		}
	},
	endInvestigation(g) {
		for (const e of g.enemies.filter((e) => slumbering(e) && !e.exhausted)) {
			const lair = locByCode(g, e.code === C.dagon ? C.lairDagon : C.lairHydra)
			if (lair && active(g).some((i) => i.loc === lair.id)) {
				e.doom++
				say(g, `${nameOf(e.code)} stirs in its sleep (1 doom).`)
			}
		}
		now(g, { k: 'checkDoom' })
	},
	finish(g, res) {
		answer(g, 'add_dagon_and_hydra_to_victory_display', g.victory.reduce((n, c) => n + (ENC[c]?.victory ?? 0), 0) + 2)
		answer(g, 'check_shattering_the_alignment', g.victory.includes(C.acts[1]) ? 'yes' : 'no')
		const other = g.victory.includes(C.act2) ? 'fulfilled' : g.victory.includes(C.act3) ? 'dismantled' : 'neither'
		answer(g, 'check_successful_conspiracy_4_5', other)
		answer(g, 'check_successful_conspiracy_6_7', other === 'neither' ? 'fulfilled' : other)
		void res
	},
	abilities(g, i) {
		const out: ScAbility[] = []
		const l = loc(g, i.loc)
		if (!l) return out
		if (g.act.stage === 2) {
			const anc = g.enemies.filter((e) => isAncient(e) && e.loc === l.id && e.damage >= players(g))
			const atLair = l.code === C.lairDagon || l.code === C.lairHydra
			if (anc.length || atLair)
				out.push({ what: 'drain', label: anc.length ? 'Drain the city: remove damage from an Ancient One to lower a flood level' : `Spend ${players(g)} clues: lower a flood level`, actions: 0, on: 'act', code: C.acts[1], disabled: !anc.length && groupCluesAt(g, l.id) < players(g) })
		}
		if (!l.revealed) return out
		const k = SANCTUM_KEY[l.code]
		if (k && has(i, k) && !l.dry) out.push({ what: 'sanctum', label: `Place the ${k} key and spend ${players(g)} clues: evade the Ancient Ones and drain this sanctum`, actions: 1, on: 'loc', disabled: groupCluesAt(g, l.id) < players(g) })
		if (l.code === C.halls && has(i, 'black')) out.push({ what: 'halls', label: 'Place the black key on Sunken Halls', actions: 1, on: 'loc' })
		if (l.code === C.vault && has(i, 'purple') && !g.sd.vaultUsed) out.push({ what: 'vault', label: 'Place the purple key: lure an enemy into the vault', actions: 1, on: 'loc' })
		if (l.code === C.corridors && has(i, 'white')) out.push({ what: 'corridors', label: 'Place the white key on Undersea Corridors', actions: 1, on: 'loc' })
		if (l.code === C.corridors && l.keys.includes('white') && !i.used.includes('corridors@round')) out.push({ what: 'swim', label: 'Swim to a connecting location', actions: 0, on: 'loc' })
		if (l.code === C.lairHydra && !g.sd.hydraLairUsed && i.keys.some((x) => ['black', 'purple', 'white'].includes(x)) && g.enemies.some((e) => isAncient(e) && !slumbering(e)))
			out.push({ what: 'strike', label: 'Place a black, purple or white key: deal 3 damage to an awakened Ancient One', actions: 1, on: 'loc' })
		if (l.code === C.lairDagon && !g.flashbacks.includes(14) && logHas(g, 'campaign_notes.orders_ritual_was_disrupted')) {
			const onLocs = g.locs.reduce((n, x) => n + x.keys.length, 0)
			if (onLocs >= 7) out.push({ what: 'fb14', label: 'Read Flashback XIV', actions: 0, on: 'loc' })
		}
		for (const e of g.enemies.filter((e) => slumbering(e) && e.loc === l.id))
			out.push({ what: `soothe:${e.uid}`, label: `Willpower (4): calm ${nameOf(e.code)}`, actions: 1, on: 'enemy', target: e.uid, code: e.code })
		return out
	},
	ability(g, i, what) {
		const l = loc(g, i.loc)!
		if (what.startsWith('soothe:')) {
			const uid = Number(what.split(':')[1])
			return void now(g, testStep(g, i, 'w', 4, 'other', 'Calm the Ancient One', { onWin: [{ k: 'mael:soothed', inv: i.idx, uid }], onFail: [{ k: 'mael:stirred', inv: i.idx, uid }] }))
		}
		switch (what) {
			case 'drain': {
				const anc = g.enemies.filter((e) => isAncient(e) && e.loc === l.id && e.damage >= players(g))
				if (anc.length) {
					anc[0].damage -= players(g)
					say(g, `${i.name} draws the strength out of ${nameOf(anc[0].code)}.`)
				} else spendGroupClues(g, players(g), i, l.id)
				const wet = g.locs.filter((x) => x.flood > 0 && !SANCTUMS.includes(x.code))
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Lower the flood level of…', options: wet.map((x): Option => ({ id: x.id, label: locName(x) })), then: 'mael:drain' }
				return
			}
			case 'sanctum': {
				placeKeyOn(g, i, SANCTUM_KEY[l.code], l)
				spendGroupClues(g, players(g), i, l.id)
				for (const e of g.enemies.filter(isAncient)) if (e.engaged != null) evade(g, e, g.invs[e.engaged], 0)
				for (const e of g.enemies.filter(isAncient)) e.exhausted = true
				l.flood = 0
				l.dry = true
				say(g, `${locName(l)} is drained and sealed: it can no longer flood.`)
				return
			}
			case 'halls':
				placeKeyOn(g, i, 'black', l)
				return
			case 'corridors':
				placeKeyOn(g, i, 'white', l)
				return
			case 'swim': {
				i.used.push('corridors@round')
				const opts = connected(g, l.id)
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Swim to…', options: opts.map((id): Option => ({ id, label: locName(loc(g, id)) })), then: 'pickMove' }
				return
			}
			case 'vault': {
				placeKeyOn(g, i, 'purple', l)
				g.sd.vaultUsed = true
				const opts = g.enemies.filter((e) => !hasTrait(e.code, 'elite'))
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Lure which enemy into the vault?', options: opts.map((e): Option => ({ id: String(e.uid), label: `${nameOf(e.code)} (${locName(loc(g, e.loc))})`, code: e.code })), then: 'mael:vault', data: l.id }
				return
			}
			case 'strike': {
				g.sd.hydraLairUsed = true
				const k = (['black', 'purple', 'white'] as Key[]).find((x) => has(i, x))!
				placeKeyOn(g, i, k, l)
				const targets = g.enemies.filter((e) => isAncient(e) && !slumbering(e))
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Deal 3 damage to…', options: targets.map((e): Option => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })), then: 'mael:strike' }
				return
			}
			case 'fb14':
				g.flashbacks.push(14)
				g.memories.push('a stinging betrayal')
				guideNotice(g, 'flashback_14', 'Flashback XIV', ['flashback_14_story'], 'Memory recovered: a stinging betrayal.')
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'Flashback XIV: what do you do?',
					options: [
						{ id: 'help', label: 'Help Agent Harper complete her mission.', code: C.act2 },
						{ id: 'defy', label: 'Defy Agent Harper.', code: C.act3 },
					],
					then: 'mael:fb14',
				}
				return
		}
	},
	encounter(g, i, code) {
		const l = loc(g, i.loc)
		switch (code) {
			case C.treacherous: {
				g.encDiscard.push(code)
				if (!l) return true
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'Treacherous Depths: choose one',
					options: [
						{ id: 'flood', label: 'Increase the flood level of your location', disabled: l.flood >= maxFlood(g, l) },
						{ id: 'assets', label: `Discard assets costing at least ${ENC[l.code]?.shroud ?? 0} in total` },
					],
					then: 'mael:treacherous',
				}
				return true
			}
			case C.conspiracy:
				g.encDiscard.push(code)
				now(g, testStep(g, i, 'w', 2 + sanctumsWithKey(g), 'treachery', 'Conspiracy of Deep Ones', { onFail: [{ k: 'mael:conspiracy', inv: i.idx }] }))
				return true
			case C.thalasso: {
				g.encDiscard.push(code)
				const wet = active(g).filter((x) => (loc(g, x.loc)?.flood ?? 0) > 0)
				if (!wet.length) return now(g, { k: 'surge', inv: i.idx }), true
				for (const x of wet) {
					const full = loc(g, x.loc)!.flood === 2
					now(g, { k: 'damage', inv: x.idx, dmg: 0, hor: 1, direct: full, src: 'Thalassophobia' })
				}
				return true
			}
		}
		return false
	},
	engaged(g, e, i) {
		if (e.code === C.dagonBrood || e.code === C.hydraBrood) {
			const parent = findAncient(g, e.code === C.dagonBrood ? 'dagon' : 'hydra')
			if (!parent) return
			g.prompt = {
				kind: 'choose', inv: i.idx, title: `${nameOf(e.code)}: place 1 doom on ${nameOf(parent.code)}, or it attacks you?`,
				options: [
					{ id: 'doom', label: `Place 1 doom on ${nameOf(parent.code)}` },
					{ id: 'attack', label: `${nameOf(parent.code)} attacks you`, disabled: slumbering(parent) },
				],
				then: 'mael:brood', data: parent.uid,
			}
		}
	},
	evaded(g, e, i) {
		const brood = e.code === C.dagonAwake ? C.dagonBrood : e.code === C.hydraAwake ? C.hydraBrood : null
		const b = brood && g.enemies.find((x) => x.code === brood)
		if (b) {
			b.exhausted = true
			b.engaged = null
			say(g, `${nameOf(b.code)} is swept away as well.`)
		}
		void i
	},
	testDone(g, t, i) {
		const l = loc(g, i.loc)
		if (!t.success && l?.code === C.statues && t.kind === 'investigate') now(g, { k: 'damage', inv: i.idx, dmg: 1, hor: 0, src: 'Statues in the Deep' })
		// Dagon/Hydra damage spreads to their brood
		if (t.success && t.kind === 'fight' && typeof t.target === 'number') {
			const e = g.enemies.find((x) => x.uid === t.target)
			const brood = e?.code === C.dagonAwake ? C.dagonBrood : e?.code === C.hydraAwake ? C.hydraBrood : null
			const b = brood && g.enemies.find((x) => x.code === brood)
			if (b) hitEnemy(g, i, b.uid, 1)
		}
	},
	lastClue(g, l) {
		if (l.code !== C.abyss) return
		setFlood(g, l, 2)
		for (const id of connected(g, l.id)) raiseFlood(g, loc(g, id)!)
	},
	aloof(g, e) {
		if (slumbering(e)) return true
		return undefined
	},
	status(g) {
		const acts = (g.sd.acts as string[]).map((c) => nameOf(c))
		return [`Objectives: ${acts.join(' · ')}`, `Sanctums sealed: ${sanctumsWithKey(g)}`]
	},
	allOut() {
		return 'no_resolution'
	},
}

defineStep('mael:token', (g, s, i) => {
	if (!i || g.test?.success) return
	if (s.tok === 'cultist') now(g, { k: 'doomAgenda', n: 1 })
	if (s.tok === 'tablet') {
		const l = loc(g, i.loc)
		if (!l || l.flood >= maxFlood(g, l)) return void now(g, { k: 'tokenDamage', inv: i.idx, dmg: 1 })
		g.prompt = {
			kind: 'choose', inv: i.idx, title: 'Raise the flood level here, or take 1 damage?',
			options: [
				{ id: 'flood', label: 'Increase the flood level of your location' },
				{ id: 'dmg', label: 'Take 1 damage' },
			],
			then: 'mael:tablet',
		}
	}
	if (s.tok === 'elder_thing' && (loc(g, i.loc)?.keys.length ?? 0) > 0) now(g, { k: 'tokenDamage', inv: i.idx, hor: 1 })
})
defineStep('mael:tablet', (g, s, i) => {
	if (!i) return
	if (s.choice === 'flood') raiseFlood(g, loc(g, i.loc)!)
	else now(g, { k: 'tokenDamage', inv: i.idx, dmg: 1 })
})
defineStep('mael:drain', (g, s) => {
	const l = loc(g, s.choice)
	if (l) lowerFlood(g, l)
})
defineStep('mael:soothed', (g, s, i) => {
	const e = g.enemies.find((x) => x.uid === s.uid)
	if (!e || !i) return
	g.prompt = {
		kind: 'choose', inv: i.idx, title: `${nameOf(e.code)}: exhaust it, or remove 1 doom?`,
		options: [
			{ id: 'exhaust', label: 'Exhaust it' },
			{ id: 'doom', label: 'Remove 1 doom', disabled: !e.doom },
		],
		then: 'mael:sootheChoice', data: e.uid,
	}
})
defineStep('mael:sootheChoice', (g, s) => {
	const e = g.enemies.find((x) => x.uid === s.data)
	if (!e) return
	if (s.choice === 'exhaust') e.exhausted = true
	else e.doom = Math.max(0, e.doom - 1)
})
defineStep('mael:stirred', (g, s) => {
	const e = g.enemies.find((x) => x.uid === s.uid)
	if (e && (g.test?.by ?? 0) >= 3) {
		e.doom++
		say(g, `${nameOf(e.code)} stirs (1 doom).`)
		now(g, { k: 'checkDoom' })
	}
})
defineStep('mael:vault', (g, s) => {
	const e = g.enemies.find((x) => x.uid === Number(s.choice))
	if (!e) return
	e.engaged = null
	e.exhausted = true
	e.noReady = true
	e.loc = s.data
	say(g, `${nameOf(e.code)} is lured into the Vault of Riches.`)
})
defineStep('mael:strike', (g, s, i) => i && hitEnemy(g, i, Number(s.choice), 3))
defineStep('mael:fb14', (g, s) => {
	const code = s.choice === 'help' ? C.act2 : C.act3
	take(g.setAside, code)
	g.sd.acts.push(code)
	logEffect(g, { type: 'campaign_log', section: 'memories_recovered', id: 'stinging_betrayal', text: 'a stinging betrayal' })
	answer(g, 'flashback_14_choice', s.choice === 'help' ? 'help_agent_harper' : 'defy_agent_harper')
	if (s.choice === 'defy') {
		for (const i of g.invs) {
			i.deck = i.deck.filter((c) => c.code !== C.elina)
			i.hand = i.hand.filter((c) => c.code !== C.elina)
			i.discard = i.discard.filter((c) => c.code !== C.elina)
			i.play = i.play.filter((c) => c.code !== C.elina)
		}
		g.sd.lost = Object.fromEntries(g.invs.map((i) => [i.idx, [...(g.sd.lost?.[i.idx] ?? []), C.elina]]))
		say(g, 'Agent Harper is gone.')
	}
	say(g, `${nameOf(code)} offers a new objective.`)
})
defineStep('mael:afterAct', (g, s) => {
	if (s.choice === 'leave') now(g, { k: 'end', res: 'R1' })
})
defineStep('mael:brood', (g, s, i) => {
	const p = g.enemies.find((x) => x.uid === s.data)
	if (!p || !i) return
	if (s.choice === 'doom') {
		p.doom++
		say(g, `1 doom is placed on ${nameOf(p.code)}.`)
		now(g, { k: 'checkDoom' })
	} else attack(g, p.uid, i.idx, false, false, true)
})
defineStep('mael:conspiracy', (g, _s, i) => {
	if (!i) return
	const d = distances(g, i.loc!)
	const anc = g.enemies.filter((e) => isAncient(e) && !slumbering(e) && e.loc).sort((a, b) => (d[a.loc!] ?? 99) - (d[b.loc!] ?? 99))[0]
	if (!anc) return void now(g, { k: 'doomAgenda', n: 1 })
	g.prompt = {
		kind: 'choose', inv: i.idx, title: 'Conspiracy of Deep Ones: choose one',
		options: [
			{ id: 'doom', label: 'Place 1 doom on the current agenda' },
			{ id: 'attack', label: `${nameOf(anc.code)} attacks you` },
		],
		then: 'mael:conspiracyChoice', data: anc.uid,
	}
})
defineStep('mael:conspiracyChoice', (g, s, i) => {
	if (!i) return
	if (s.choice === 'doom') now(g, { k: 'doomAgenda', n: 1 })
	else attack(g, s.data, i.idx, false, false, true)
})
defineStep('mael:treacherous', (g, s, i) => {
	if (!i) return
	const l = loc(g, i.loc)!
	if (s.choice === 'flood') return void raiseFlood(g, l)
	now(g, { k: 'mael:treacherousPick', inv: i.idx, data: ENC[l.code]?.shroud ?? 0 })
})
/** Discard assets one at a time until their total cost reaches the location's shroud. */
defineStep('mael:treacherousPick', (g, s, i) => {
	if (!i) return
	if (s.choice) {
		const c = i.play.find((x) => x.uid === Number(s.choice))
		if (!c) return
		i.play = i.play.filter((x) => x !== c)
		i.discard.push({ uid: c.uid, code: c.code })
		say(g, `${i.name} discards ${nameOf(c.code)}.`)
		s = { ...s, data: s.data - (PCARDS[c.code]?.cost ?? 0) }
	}
	const assets = i.play.filter((x) => !x.enc)
	if (s.data <= 0 || !assets.length) return
	g.prompt = { kind: 'choose', inv: i.idx, title: `Treacherous Depths: discard assets worth ${s.data} more`, options: assets.map((x): Option => ({ id: String(x.uid), label: `${nameOf(x.code)} (${PCARDS[x.code]?.cost ?? 0})`, code: x.code })), then: 'mael:treacherousPick', data: s.data }
})
