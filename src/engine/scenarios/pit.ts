// Scenario I: The Pit of Despair.
import { ENC, hasTrait } from '../../data/data'
import {
	active,
	addLoc,
	attack,
	clueValue,
	defineStep,
	engage,
	guideNotice,
	hard,
	isOut,
	loc,
	locAt,
	locName,
	moveTo,
	nameOf,
	now,
	placeKeyFacedown,
	players,
	raiseFlood,
	resign,
	rng,
	say,
	setFlood,
	surge,
	take,
	testStep,
	type Enemy,
	type Game,
	type Investigator,
	type Key,
	type Option,
} from '../engine'
import { shuffle } from '../rng'
import type { Scenario } from '../scenario'

export const PIT = {
	scenario: '07041',
	agendas: ['07042', '07043', '07044'],
	acts: ['07045', '07046'],
	unfamiliar: '07047',
	bonePit: '07048',
	fishGraveyard: '07049',
	altar: '07050',
	idol: '07051',
	sealedExit: '07052',
	amalgam: '07053',
	blindsense: '07054',
	fromDepths: '07055',
	underwaterCavern: '07102',
	tidalPool: '07103',
	undergroundRiver: '07104',
}

/** Put Tidal Tunnels below, left and right of a location (where there is room). */
export function placeAround(g: Game, id: string, dirs: [number, number][] = [[0, 1], [-1, 0], [1, 0]]) {
	const l = loc(g, id)
	if (!l || !g.tidal) return
	for (const [dx, dy] of dirs) {
		if (!g.tidal.length) return
		if (locAt(g, l.x + dx, l.y + dy)) continue
		const code = g.tidal.shift()!
		addLoc(g, code, l.x + dx, l.y + dy)
		say(g, 'A Tidal Tunnel emerges.')
	}
}

// The Amalgam and the depths
function toDepths(g: Game, e: Enemy, by: Investigator | null) {
	g.enemies = g.enemies.filter((x) => x !== e)
	const keys = by ? [] : e.keys
	if (by && e.keys.length) {
		by.keys.push(...e.keys)
		say(g, `${by.name} takes ${e.keys.join(' and ')} key${e.keys.length > 1 ? 's' : ''} from The Amalgam.`)
	}
	g.depths = { keys }
	g.sd.amalgamDefeats = (g.sd.amalgamDefeats ?? 0) + (by ? 1 : 0)
	say(g, 'The Amalgam sinks into the depths.')
}
function amalgamOut(g: Game, i: Investigator, attackNow = false) {
	const keys = g.depths?.keys ?? []
	g.depths = null
	const e: Enemy = { uid: g.uid++, code: PIT.amalgam, damage: 0, doom: 0, exhausted: false, engaged: null, loc: i.loc, keys }
	g.enemies.push(e)
	say(g, 'The Amalgam rises from the depths!')
	if (attackNow) now(g, { k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false })
	engage(g, e, i)
}
function blindsense(g: Game, i: Investigator) {
	const e = g.enemies.find((x) => x.code === PIT.amalgam)
	if (e) {
		e.exhausted = false
		e.loc = i.loc
		e.engaged = i.idx
		say(g, 'The Amalgam senses you and lunges!')
		now(g, { k: 'afterEngage', enemy: e.uid, inv: i.idx }, { k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false })
	} else if (g.depths) amalgamOut(g, i, true)
}
defineStep('pit:blindsense', (g, _s, i) => i && blindsense(g, i))
defineStep('pit:elder', (g, _s, i) => {
	if (i && g.depths) amalgamOut(g, i)
})
defineStep('pit:amalgamKey', (g, s, i) => {
	const e = g.enemies.find((x) => x.uid === s.data)
	if (!e || !i) return
	if (s.choice === 'attack') attack(g, e.uid, i.idx, false)
	else {
		const n = i.keys.indexOf(s.choice as Key)
		if (n >= 0) i.keys.splice(n, 1)
		e.keys.push(s.choice as Key)
		say(g, `${i.name} places the ${s.choice} key on The Amalgam.`)
	}
})
defineStep('pit:evadeKey', (g, s, i) => {
	const e = g.enemies.find((x) => x.uid === s.data)
	const k = s.choice as Key
	if (e && i && e.keys.includes(k)) {
		take(e.keys, k)
		i.keys.push(k)
		say(g, `${i.name} takes the ${k} key from The Amalgam.`)
	}
})
defineStep('pit:cavernMove', (g, s, i) => i && moveTo(g, i, s.choice))

const FLASHBACK: Record<number, [string, string | null]> = {
	1: ['a meeting with Thomas Dawson', null],
	2: ['a battle with a horrifying devil', 'cultist'],
	3: ['a decision to stick together', 'tablet'],
	4: ['an encounter with a secret cult', 'elder_thing'],
}
function flashback(g: Game, n: number) {
	g.flashbacks.push(n)
	const [mem, token] = FLASHBACK[n]
	g.memories.push(mem)
	let extra = `Memory recovered: ${mem}.`
	if (token) {
		take(g.bag, token)
		g.removedTokens.push(token)
		extra += ` 1 ${token.replace('_', ' ')} token is removed from the chaos bag for the rest of the campaign.`
	}
	say(g, `Flashback ${n}: ${extra}`)
	guideNotice(g, `flashback_${n}`, `Flashback ${['', 'I', 'II', 'III', 'IV'][n]}`, [`flashback_${n}_story`], extra)
}

export const pit: Scenario = {
	id: 'the_pit_of_despair',
	art: { agenda: '07042', focus: PIT.amalgam },
	rules: ['the_depths_rule', 'location_connectivity_rule', 'keys_rule', 'flashbacks_rule'],
	rulesExtra: [{ title: 'Struggle for air', text: 'If you begin your turn at a fully flooded location, you must enter an unflooded or partially flooded location before your turn ends, or take 5 direct damage.' }],
	sets: ['the_pit_of_despair', 'creatures_of_the_deep', 'flooded_caverns', 'rising_tide', 'shattered_memories', 'agents_of_cthulhu', 'rats'],
	notInDeck: [PIT.amalgam, PIT.blindsense, PIT.fromDepths],
	setup(g) {
		g.grid = true
		g.agendas = PIT.agendas
		g.acts = PIT.acts
		g.keysAside = { up: ['blue', 'green'], down: shuffle<Key>(['red', 'yellow', 'purple'], rng(g)) }
		// Unfamiliar Chamber plus three random Tidal Tunnels below, left and right of it.
		const tunnels = shuffle(
			[PIT.bonePit, PIT.fishGraveyard, PIT.underwaterCavern, PIT.underwaterCavern, PIT.tidalPool, PIT.tidalPool, PIT.undergroundRiver, PIT.undergroundRiver],
			rng(g),
		)
		const start = addLoc(g, PIT.unfamiliar, 0, 0)
		start.revealed = true
		start.clues = clueValue(g, start.code)
		addLoc(g, tunnels[0], -1, 0)
		addLoc(g, tunnels[1], 1, 0)
		addLoc(g, tunnels[2], 0, 1)
		g.setAside = [...tunnels.slice(3), PIT.altar, PIT.idol, PIT.sealedExit, PIT.amalgam, PIT.blindsense, PIT.blindsense, PIT.fromDepths, PIT.fromDepths, PIT.fromDepths]
		placeKeyFacedown(g, start)
		for (const i of g.invs) i.loc = start.id
	},
	air: () => true,
	token(g, tok, i) {
		const l = loc(g, i.loc)
		const h = hard(g)
		switch (tok) {
			case 'skull': {
				const f = l?.flood ?? 0
				return { v: (h ? -2 : -1) - f, note: f ? `-1 more for each flood level (${f === 2 ? 'fully' : 'partially'} flooded)` : '' }
			}
			case 'cultist':
				return { v: -2, note: h ? 'If your location is flooded, take 1 damage.' : 'If you fail and your location is flooded, take 1 damage.' }
			case 'tablet':
				return { v: -2, note: h ? 'If you control a key, take 1 horror.' : 'If you fail and you control a key, take 1 horror.' }
			default:
				return { v: -3, note: h ? 'If The Amalgam is in the depths, it rises, engaged with you.' : 'If you fail and The Amalgam is in the depths, it rises, engaged with you.' }
		}
	},
	tokenAfter(g, t, tok, i) {
		const h = hard(g)
		const l = loc(g, i.loc)
		// success is decided after all tokens; check "would fail" on the current total
		const fails = () => !t.success
		void fails
		t.after.push({ k: 'pit:token', inv: i.idx, tok, h, flooded: !!l && l.flood > 0, keys: i.keys.length > 0 })
	},
	testDone() {},
	shroud(g, l, s) {
		if (l.code === PIT.tidalPool) s += l.flood
		if (l.code === PIT.bonePit) s -= g.invs.filter((i) => i.loc === l.id && !isOut(i)).reduce((n, i) => n + i.keys.length, 0)
		return s
	},
	revealed(g, l) {
		if (g.floodMode === 1) raiseFlood(g, l)
		if (g.floodMode === 2) setFlood(g, l, 2)
		if (g.act.stage === 2) placeAround(g, l.id)
	},
	endTurn(g, i) {
		const l = loc(g, i.loc)
		if (l?.code === PIT.fishGraveyard && l.revealed && !i.keys.length) {
			say(g, `Fish Graveyard: ${i.name} controls no key and takes 1 horror.`)
			now(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Fish Graveyard' })
		}
	},
	agendaAdvanced(g, stage) {
		if (stage === 1) {
			for (const l of g.locs) if (l.revealed) raiseFlood(g, l)
			g.floodMode = 1
		} else if (stage === 2) {
			for (const l of g.locs) if (l.revealed) setFlood(g, l, 2)
			g.floodMode = 2
		} else {
			for (const i of active(g)) {
				i.defeated = true
				i.physical++
				say(g, `${i.name} is defeated and suffers 1 physical trauma.`)
			}
			now(g, { k: 'end', res: 'no_resolution_defeated' })
			return true
		}
	},
	actAdvanced(g, stage) {
		if (stage !== 1) return
		take(g.setAside, PIT.amalgam)
		const lead = active(g).find((i) => i.idx === g.lead) ?? active(g)[0]
		const extra = [PIT.blindsense, PIT.blindsense, PIT.fromDepths, PIT.fromDepths, PIT.fromDepths]
		for (const c of extra) take(g.setAside, c)
		g.encDeck = shuffle([...g.encDeck, ...g.encDiscard, ...extra], rng(g))
		g.encDiscard = []
		const tunnels = g.setAside.filter((c) => ENC[c]?.type === 'location')
		g.setAside = g.setAside.filter((c) => ENC[c]?.type !== 'location')
		g.tidal = shuffle(tunnels, rng(g))
		g.act.stage = 2
		for (const l of g.locs.filter((l) => l.revealed)) placeAround(g, l.id)
		flashback(g, 1)
		if (lead) now(g, { k: 'spawnEngaged', code: PIT.amalgam, inv: lead.idx })
		return true
	},
	abilities(g, i) {
		const l = loc(g, i.loc)
		if (!l || !l.revealed) return []
		const out: ReturnType<NonNullable<Scenario['abilities']>> = []
		const fb: Record<string, [number, Key]> = { [PIT.bonePit]: [2, 'yellow'], [PIT.fishGraveyard]: [3, 'red'], [PIT.idol]: [4, 'purple'] }
		const f = fb[l.code]
		if (f && l.clues === 0 && i.keys.includes(f[1]) && !g.flashbacks.includes(f[0]))
			out.push({ what: 'flashback', label: `Read Flashback ${'I'.repeat(f[0]).replace('IIII', 'IV')}`, actions: 0, on: 'loc' })
		if (l.code === PIT.altar && g.keysAside.up.includes('green')) {
			const here = active(g).filter((x) => x.loc === l.id)
			const keys = here.flatMap((x) => x.keys)
			const okKeys = keys.includes('blue') || keys.filter((k) => k !== 'blue').length >= 3
			const clues = here.reduce((n, x) => n + x.clues, 0)
			if (okKeys && clues >= 2 * players(g)) out.push({ what: 'altar', label: `Spend ${2 * players(g)} clues: take the green key`, actions: 1, on: 'loc' })
		}
		if (l.code === PIT.sealedExit && i.keys.includes('green')) out.push({ what: 'exit', label: 'Resign: swim to freedom', actions: 1, on: 'loc', provoke: false })
		return out
	},
	ability(g, i, what) {
		const l = loc(g, i.loc)!
		if (what === 'flashback') return flashback(g, l.code === PIT.bonePit ? 2 : l.code === PIT.fishGraveyard ? 3 : 4)
		if (what === 'altar') {
			let need = 2 * players(g)
			for (const x of [i, ...active(g).filter((x) => x.loc === l.id && x !== i)]) {
				const k = Math.min(need, x.clues)
				x.clues -= k
				need -= k
			}
			g.keysAside.up = g.keysAside.up.filter((k) => k !== 'green')
			i.keys.push('green')
			say(g, `${i.name} takes the green key from the Altar to Dagon.`)
			return
		}
		if (what === 'exit') {
			for (const k of i.keys) (l.keys.push(k), l.hiddenKeys.push(k))
			i.keys = []
			return resign(g, i, `${i.name} unlocks the grate and swims through the tunnel to freedom (resigned).`)
		}
	},
	encounter(g, i, code) {
		if (code === PIT.blindsense) {
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'a', 3, 'treachery', 'Blindsense', { onFail: [{ k: 'pit:blindsense', inv: i.idx }] }))
			return true
		}
		if (code === PIT.fromDepths) {
			g.encDiscard.push(code)
			if (g.depths) amalgamOut(g, i)
			else {
				const e = g.enemies.find((e) => e.code === PIT.amalgam)
				if (e) toDepths(g, e, null)
				else g.depths = { keys: [] }
				surge(g, i, code)
			}
			return true
		}
		return false
	},
	engaged(g, e, i) {
		if (e.code === PIT.amalgam && i.keys.length) {
			g.prompt = {
				kind: 'choose',
				inv: i.idx,
				title: 'The Amalgam engages you: give it 1 of your keys, or it attacks you.',
				options: [...new Set(i.keys)].map((k): Option => ({ id: k, label: `Place the ${k} key on it` })).concat([{ id: 'attack', label: 'Let it attack' }]),
				then: 'pit:amalgamKey',
				data: e.uid,
			}
		}
	},
	defeat(g, e, i) {
		if (e.code !== PIT.amalgam) return false
		say(g, 'The Amalgam is defeated!')
		toDepths(g, e, i)
		return true
	},
	evaded(g, e, i, by) {
		if (e.code === PIT.amalgam && by >= 2 && e.keys.length)
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Take a key from The Amalgam?', options: [...new Set(e.keys)].map((k) => ({ id: k, label: `Take the ${k} key` })), then: 'pit:evadeKey', data: e.uid, optional: true }
	},
	allOut(g) {
		return g.invs.some((i) => i.resigned) ? 'R1' : 'no_resolution_defeated'
	},
}

defineStep('pit:token', (g, s, i) => {
	if (!i) return
	const t = g.test
	const failed = t ? !t.success : true
	if (s.tok === 'cultist' && (s.h || failed) && s.flooded) now(g, { k: 'tokenDamage', inv: i.idx, dmg: 1 })
	if (s.tok === 'tablet' && (s.h || failed) && s.keys) now(g, { k: 'tokenDamage', inv: i.idx, hor: 1 })
	if (s.tok === 'elder_thing' && (s.h || failed) && g.depths) now(g, { k: 'pit:elder', inv: i.idx })
})

