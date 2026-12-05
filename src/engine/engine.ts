// The rules. newGame() sets up a scenario; apply(game, intent) returns the next game state.
// Work waits in g.steps (plain data so games can be saved); anything the player must decide is g.prompt.
// Each scenario's special rules live in ./scenarios and are reached through the hooks in ./scenario.ts.
import { STEP, defineStep } from './registry'
import { BAGS, ENC, PCARDS, SKILL_NAME, SKILL_TAG, card, hasTrait, type Skill, SKILLS } from '../data/data'
import { abilities, boosts, eventEffects, isFast, skillBonus, slotsOf, SLOT_LIMIT, usesOf, elderSign, type Eff } from './cards'
import { pick, shuffle } from './rng'
import { scenarioOf } from './scenarios'
import { sharedAloof, sharedEncounter, sharedStat } from './encounter'
import type { ScAbility, Scenario, TokenInfo } from './scenario'
import type { CampaignCtx, Difficulty, Enemy, Game, InPlay, Investigator, Key, Location, Option, PlayerCard, Prompt, SkillTest, Step } from './types'

export * from './types'
export { defineStep } from './registry'
export type { ScAbility, Scenario } from './scenario'
export { PIT } from './scenarios/pit'

/** Basic weaknesses the game runs by itself (the random weakness is drawn from these). */
export const AUTO_WEAKNESSES = ['Amnesia', 'Paranoia', 'Haunted', 'Psychosis', 'Hypochondria', 'Mob Enforcer', 'Silver Twilight Acolyte', 'Stubborn Detective']
export const weaknessPool = (): string[] =>
	AUTO_WEAKNESSES.map((n) => Object.values(PCARDS).find((c) => c.name === n && c.subtype === 'basicweakness')?.code).filter(
		(c): c is string => !!c,
	)

export const SCENARIO_ORDER = [
	'the_pit_of_despair',
	'the_vanishing_of_elina_harper',
	'in_too_deep',
	'devil_reef',
	'horror_in_high_gear',
	'a_light_in_the_fog',
	'the_lair_of_dagon',
	'into_the_maelstrom',
]

export type Intent =
	| { t: 'continue' }
	| { t: 'mulligan'; uids: number[] }
	| { t: 'pickInv'; inv: number }
	| { t: 'investigate' }
	| { t: 'move'; loc: string }
	| { t: 'draw' }
	| { t: 'resource' }
	| { t: 'play'; uid: number }
	| { t: 'fight'; enemy: number }
	| { t: 'evade'; enemy: number }
	| { t: 'engage'; enemy: number }
	| { t: 'ability'; uid: number | 'inv'; ab: number }
	| { t: 'threat'; uid: number }
	| { t: 'loc'; loc: string; what: string }
	| { t: 'advanceAct' }
	| { t: 'endTurn' }
	| { t: 'commit'; uid: number }
	| { t: 'reveal' }
	| { t: 'choose'; id: string }
	| { t: 'pickHand'; uids: number[] }
	| { t: 'assign'; target: 'inv' | number; kind: 'damage' | 'horror' }
	| { t: 'tool'; inv: number; what: 'res' | 'clue' | 'dmg' | 'hor' | 'draw' | 'discover' | 'action' | 'doom'; delta: number }
	| { t: 'toolCard'; uid: number; what: 'discard' | 'exhaust' | 'uses' | 'hand'; delta?: number }
	| { t: 'toolEnemy'; uid: number; what: 'damage' | 'exhaust' | 'defeat'; delta?: number }
	| { t: 'toolMove'; inv: number; loc: string }
	| { t: 'toolStage'; what: 'act' | 'agenda' }
	| { t: 'toolFlood'; loc: string; delta: number }

export interface SetupInvestigator {
	code: string
	deck: string[]
	/** trauma from the campaign: starts the scenario with this much damage / horror */
	physical?: number
	mental?: number
}
export interface Setup {
	scenario?: string
	investigators: SetupInvestigator[]
	difficulty: Difficulty
	seed: number
	/** the campaign chaos bag (defaults to the difficulty's bag) */
	bag?: string[]
	/** old saves: tokens removed from the standard bag */
	removedTokens?: string[]
	campaign?: CampaignCtx
}

// ---------------------------------------------------------------- small helpers
export const S = (g: Game): Scenario => scenarioOf(g.scenario)
export const rng = (g: Game) => g as unknown as { seed: number }
export const say = (g: Game, s: string) => {
	g.log.push(s)
	if (g.log.length > 300) g.log.splice(0, g.log.length - 300)
}
export const now = (g: Game, ...s: Step[]) => g.steps.unshift(...s)
export const later = (g: Game, ...s: Step[]) => g.steps.push(...s)
export const inv = (g: Game, i: number) => g.invs[i]
export const loc = (g: Game, id: string | null | undefined) => (id ? g.locs.find((l) => l.id === id) : undefined)
export const locByCode = (g: Game, code: string) => g.locs.find((l) => l.code === code)
export const enemy = (g: Game, uid: number) => g.enemies.find((e) => e.uid === uid)
export const nameOf = (code: string) => card(code).name
export const active = (g: Game) => g.invs.filter((i) => !i.defeated && !i.resigned)
export const isOut = (i: Investigator) => i.defeated || i.resigned
export const players = (g: Game) => g.invs.length
export const hard = (g: Game) => g.difficulty === 'hard' || g.difficulty === 'expert'
export const take = <T,>(arr: T[], x: T) => {
	const i = arr.indexOf(x)
	if (i >= 0) arr.splice(i, 1)
	return i >= 0
}
export const logHas = (g: Game, key: string) => g.campaign.has.includes(key)
/** "Investigate" etc. reads better with a location's name, or "a Tidal Tunnel" if unrevealed. */
export const locName = (l: Location | undefined) => (!l ? 'nowhere' : l.revealed ? nameOf(l.code) : backName(l.code))
export const backName = (code: string) => ENC[code]?.backName || ENC[code]?.name || 'a location'
const pc = (code: string) => (PCARDS[code] ?? ENC[code]) as { name: string; type: string; hp?: number; san?: number; text?: string; cost?: number | null; permanent?: number; unique?: number; subtype?: string }

export function locAt(g: Game, x: number, y: number) {
	return g.locs.find((l) => l.x === x && l.y === y)
}
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
export const linkKey = pairKey
export function link(g: Game, a: Location | string, b: Location | string) {
	const k = pairKey(typeof a === 'string' ? a : a.id, typeof b === 'string' ? b : b.id)
	if (!g.links.includes(k)) g.links.push(k)
}
export function unlinkAll(g: Game, id: string) {
	g.links = g.links.filter((k) => !k.split('|').includes(id))
}
export function adjacent(g: Game, l: Location): string[] {
	return [
		[0, -1],
		[0, 1],
		[-1, 0],
		[1, 0],
	]
		.map(([dx, dy]) => locAt(g, l.x + dx, l.y + dy)?.id)
		.filter((x): x is string => !!x)
}
/** Connected locations: adjacency (in grid scenarios), printed connections, and the scenario's own rules. */
export function connected(g: Game, id: string): string[] {
	const l = loc(g, id)
	if (!l) return []
	let ids = g.grid ? adjacent(g, l) : []
	for (const k of g.links) {
		const [a, b] = k.split('|')
		if (a === id && !ids.includes(b)) ids.push(b)
		if (b === id && !ids.includes(a)) ids.push(a)
	}
	const hook = S(g).connect
	if (hook) ids = hook(g, l, ids)
	return ids.filter((x) => x !== id && loc(g, x))
}
export function barriersBetween(g: Game, a: string, b: string) {
	return g.barriers[pairKey(a, b)] ?? 0
}
export function distances(g: Game, from: string, edge: (a: string, b: string) => boolean = () => true): Record<string, number> {
	const d: Record<string, number> = { [from]: 0 }
	const q = [from]
	while (q.length) {
		const cur = q.shift()!
		for (const n of connected(g, cur)) if (d[n] == null && edge(cur, n)) (d[n] = d[cur] + 1), q.push(n)
	}
	return d
}

export function shroud(g: Game, l: Location): number {
	const c = ENC[l.code]
	let s = c?.shroud ?? 0
	for (const a of l.attached ?? []) {
		const m = (ENC[a.code]?.text ?? '').match(/Attached location gets \+(\d) shroud/)
		if (m) s += Number(m[1])
	}
	s += g.agendaSide.filter((x) => /Each location gets \+1 shroud/.test(ENC[x]?.text ?? '')).length
	const hook = S(g).shroud
	if (hook) s = hook(g, l, s)
	return Math.max(0, s)
}
export function enemyHp(g: Game, e: Enemy) {
	const c = card(e.code) as { hp?: number; hpPer?: boolean; text?: string }
	let hp = (c.hp ?? 1) * (c.hpPer ? players(g) : 1)
	const per = (c.text ?? '').match(/gets \+(\d) \[per_investigator\] health/)
	if (per) hp += Number(per[1]) * players(g)
	const plus = (c.text ?? '').match(/gets \+(\d) health per investigator/)
	if (plus) hp += Number(plus[1]) * players(g)
	const hook = S(g).enemyHp
	return hook ? hook(g, e, hp) : hp
}
export function enemyStat(g: Game, e: Enemy, s: 'fight' | 'evade') {
	let v = (card(e.code) as { fight?: number; evade?: number })[s] ?? 0
	const l = loc(g, e.loc)
	if (e.code === '07094' && s === 'evade' && l) v = shroud(g, l) // Winged One: X is the shroud of its location
	v = sharedStat(g, e, s, v)
	const hook = S(g).enemyStat
	if (hook) v = hook(g, e, s, v)
	// Deep One Nursemaid: other Deep Ones at its location or connecting locations get +1 fight and +1 evade while it is unengaged
	if (hasTrait(e.code, 'deep one') && e.loc)
		for (const n of g.enemies)
			if (n !== e && n.code === '07254' && n.engaged == null && n.loc && (n.loc === e.loc || connected(g, n.loc).includes(e.loc))) v += 1
	return Math.max(0, v)
}
export function maxSan(g: Game, i: Investigator) {
	return i.san - i.threat.filter((t) => /-1 sanity/.test(card(t.code).text ?? '')).length
}
export function skillValue(g: Game, i: Investigator, s: Skill, kind?: SkillTest['kind']): number {
	let v = i.skills[s]
	for (const c of i.play) for (const b of boosts(c.code)) if (b.skill === s && (!b.when || b.when === kind)) v += b.n
	for (const t of i.threat) {
		const txt = card(t.code).text ?? ''
		for (const m of txt.matchAll(/You get -(\d) \[(\w+)\]/g)) if (SKILL_TAG[m[2]] === s) v -= Number(m[1])
		if (card(t.code).name === 'Haunted') v -= 1
	}
	// Headdress of Y'ha-nthlei
	if (i.play.some((c) => c.code === '07181') && (loc(g, i.loc)?.flood ?? 0) > 0 && kind && ['investigate', 'fight', 'evade'].includes(kind)) v += 1
	return Math.max(0, v)
}
const keyName = (k: string) => k[0].toUpperCase() + k.slice(1)

export function drawPlayer(g: Game, i: Investigator, n = 1) {
	if (n < 1 || isOut(i)) return
	if (i.threat.some((t) => t.code === '07257')) return say(g, `${i.name} cannot draw cards (Kiss of Brine).`)
	const steps: Step[] = []
	if (!i.deck.length) {
		if (!i.discard.length) return
		i.deck = shuffle(i.discard, rng(g))
		i.discard = []
		steps.push({ k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Empty deck' })
	}
	const c = i.deck.shift()!
	const p = PCARDS[c.code]
	if (!p && ENC[c.code]?.type === 'asset') {
		// a story asset shuffled into the deck (Thomas Dawson in Devil Reef) enters play when drawn
		i.play.push({ ...inPlay(g, c, i.idx), enc: true })
		say(g, `${i.name} draws ${nameOf(c.code)}, who joins them.`)
	} else if (p?.subtype && ['treachery', 'enemy'].includes(p.type)) {
		say(g, `${i.name} draws ${p.name}.`)
		steps.push({ k: 'weakness', inv: i.idx, uid: c.uid, code: c.code })
	} else i.hand.push(c)
	if (n > 1) steps.push({ k: 'draw', inv: i.idx, n: n - 1 })
	now(g, ...steps)
}
export function gainRes(g: Game, i: Investigator, n: number) {
	if (i.threat.some((t) => t.code === '07257')) return say(g, `${i.name} cannot gain resources (Kiss of Brine).`)
	if (g.enemies.some((e) => e.code === '07183' && e.engaged === i.idx)) return say(g, `${i.name} cannot gain resources while the Hunting Deep One is engaged.`)
	i.resources += n
}

// ---------------------------------------------------------------- set up
export function newGame(s: Setup): Game {
	const scenario = s.scenario ?? 'the_pit_of_despair'
	const g: Game = {
		v: 2,
		seed: s.seed,
		uid: 1,
		scenario,
		difficulty: s.difficulty,
		bag: [],
		round: 1,
		phase: 'investigation',
		lead: 0,
		active: null,
		invs: [],
		locs: [],
		enemies: [],
		acts: [],
		agendas: [],
		act: { stage: 1, clues: 0 },
		agenda: { stage: 1, doom: 0 },
		encDeck: [],
		encDiscard: [],
		setAside: [],
		tidal: null,
		depths: null,
		keysAside: { up: [], down: [] },
		actKeys: [],
		victory: [],
		floodMode: 0,
		grid: false,
		links: [],
		barriers: {},
		vehicles: [],
		agendaSide: [],
		steps: [],
		prompt: null,
		notices: [],
		test: null,
		log: [],
		flashbacks: [],
		memories: [],
		removedTokens: s.removedTokens ?? [],
		branches: [],
		campaign: s.campaign ?? { has: [], crossed: [], counts: {} },
		sd: {},
		over: null,
		turnFlags: {},
	}
	const bag = s.bag ? [...s.bag] : [...BAGS[s.difficulty]]
	for (const t of g.removedTokens) take(bag, t)
	g.bag = bag

	s.investigators.forEach((p, idx) => {
		const c = PCARDS[p.code]
		const i: Investigator = {
			idx,
			code: p.code,
			name: c.name,
			skills: { ...c.skills! },
			hp: c.hp ?? 7,
			san: c.san ?? 7,
			damage: p.physical ?? 0,
			horror: p.mental ?? 0,
			resources: 5,
			clues: 0,
			deck: [],
			hand: [],
			discard: [],
			play: [],
			threat: [],
			loc: null,
			actions: 3,
			turnDone: false,
			defeated: false,
			resigned: false,
			keys: [],
			gasping: false,
			breathed: false,
			used: [],
			physical: 0,
			mental: 0,
			mulligan: false,
			vehicle: null,
			startPhysical: p.physical ?? 0,
			startMental: p.mental ?? 0,
		}
		const deck = p.deck.map((code) => ({ uid: g.uid++, code }))
		// permanent cards start in play
		for (const x of deck.filter((x) => pc(x.code)?.permanent || /Permanent\./.test(pc(x.code)?.text ?? ''))) i.play.push(inPlay(g, x, idx))
		i.deck = shuffle(
			deck.filter((x) => !(pc(x.code)?.permanent || /Permanent\./.test(pc(x.code)?.text ?? ''))),
			rng(g),
		)
		g.invs.push(i)
	})

	const sc = S(g)
	g.encDeck = buildEncounterDeck(g, sc)
	sc.setup(g)
	g.encDeck = shuffle(g.encDeck, rng(g))

	for (const i of g.invs) drawOpening(g, i)
	say(g, `${nameOf(Object.values(ENC).find((c) => c.type === 'scenario' && c.set === sc.sets[0])?.code ?? '') || 'The scenario'} begins.`)
	const queued = g.steps
	g.steps = []
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, ...queued)
	later(g, { k: 'phase', p: 'investigation' })
	run(g)
	return g
}

/** Every enemy and treachery in the scenario's encounter sets, minus the scenario's set-aside cards. */
export function buildEncounterDeck(g: Game, sc: Scenario): string[] {
	const enc: string[] = []
	const out = new Set(sc.notInDeck ?? [])
	for (const c of Object.values(ENC)) {
		if (!sc.sets.includes(c.set)) continue
		if (!['enemy', 'treachery'].includes(c.type)) continue
		if (out.has(c.code)) continue
		if (/b$/.test(c.code)) continue // backs of double-sided cards
		for (let k = 0; k < c.qty; k++) enc.push(c.code)
	}
	return enc
}

function drawOpening(g: Game, i: Investigator, aside: PlayerCard[] = []) {
	while (i.hand.length < 5 && i.deck.length) {
		const c = i.deck.shift()!
		if (PCARDS[c.code]?.subtype) aside.push(c)
		else i.hand.push(c)
	}
	i.deck = shuffle([...i.deck, ...aside], rng(g))
}

export function addLoc(g: Game, code: string, x: number, y: number): Location {
	const l: Location = { id: 'L' + g.uid++, code, revealed: false, clues: 0, doom: 0, flood: 0, keys: [], hiddenKeys: [], x, y }
	g.locs.push(l)
	return l
}
export function removeLoc(g: Game, l: Location, toVictory = true) {
	if (toVictory && l.revealed && l.clues === 0 && ENC[l.code]?.victory) g.victory.push(l.code)
	g.locs = g.locs.filter((x) => x !== l)
	unlinkAll(g, l.id)
	for (const k of Object.keys(g.barriers)) if (k.split('|').includes(l.id)) delete g.barriers[k]
	for (const e of g.enemies.filter((e) => e.loc === l.id)) {
		g.enemies = g.enemies.filter((x) => x !== e)
		if (!ENC[e.code]?.victory) g.encDiscard.push(e.code)
	}
}
export function clueValue(g: Game, code: string) {
	const c = ENC[code]
	return (c?.clues ?? 0) * (c?.cluesFixed ? 1 : players(g))
}
export function placeKeyFacedown(g: Game, l: Location | Enemy) {
	const k = g.keysAside.down.splice(pick(Math.max(1, g.keysAside.down.length), rng(g)), 1)[0]
	if (!k) return
	if ('hiddenKeys' in l) {
		l.keys.push('?')
		l.hiddenKeys.push(k)
		say(g, `A facedown key is placed on ${locName(l)}.`)
	} else {
		l.keys.push(k)
		say(g, `A facedown key is placed on ${nameOf(l.code)}.`)
	}
}
/** Place a set-aside faceup key on a location or enemy. */
export function placeKey(g: Game, k: Key, on: Location | Enemy) {
	if (!take(g.keysAside.up, k) && !take(g.keysAside.down, k)) return
	on.keys.push(k)
	if ('hiddenKeys' in on) on.hiddenKeys.push(k)
	say(g, `The ${k} key is placed on ${'hiddenKeys' in on ? locName(on) : nameOf(on.code)}.`)
}
export function inPlay(g: Game, c: PlayerCard, owner: number): InPlay {
	const u = usesOf(c.code)
	return { ...c, owner, exhausted: false, damage: 0, horror: 0, uses: u?.n ?? 0, useKind: u?.kind ?? '', doom: 0, clues: 0, enc: !PCARDS[c.code] }
}
/** Put a story asset into play under an investigator's control. */
export function giveAsset(g: Game, i: Investigator, code: string, noSlot = false): InPlay {
	const a = inPlay(g, { uid: g.uid++, code }, i.idx)
	a.enc = true
	if (noSlot) a.noSlot = true
	i.play.push(a)
	say(g, `${i.name} takes control of ${nameOf(code)}.`)
	return a
}

// ---------------------------------------------------------------- the loop
export function apply(g0: Game, intent: Intent): Game {
	const g: Game = structuredClone(g0)
	if (g.over || handle(g, intent) === false) return g0
	run(g)
	return g
}

/** What can the active investigator do right now? (for the UI) */
export function canAct(g: Game): Investigator | null {
	return g.prompt?.kind === 'turn' ? g.invs[g.prompt.inv] : null
}

function run(g: Game) {
	let guard = 0
	while (!g.prompt && !g.over) {
		if (g.notices.length) {
			g.prompt = g.notices.shift()!
			break
		}
		const s = g.steps.shift()
		if (!s) {
			const hook = S(g).check
			if (hook && !g.test) {
				hook(g)
				if (g.steps.length || g.prompt || g.notices.length || g.over) continue
			}
			// nothing to do: give the active investigator their turn back
			if (g.phase === 'investigation' && g.active == null) {
				now(g, { k: 'nextTurn' })
				continue
			}
			if (g.phase === 'investigation' && g.active != null) {
				const i = g.invs[g.active]
				if (isOut(i) || i.turnDone) {
					g.active = null
					now(g, { k: 'nextTurn' })
					continue
				}
				g.prompt = { kind: 'turn', inv: i.idx }
				break
			}
			break
		}
		exec(g, s)
		// a choice with nothing left to choose resolves as "nothing happens"
		const p = g.prompt as Prompt | null
		if (p?.kind === 'choose' && !p.options.some((o) => !o.disabled)) g.prompt = null
		if (p?.kind === 'pickHand' && !g.invs[p.inv].hand.length) g.prompt = null
		if (++guard > 8000) throw new Error('engine loop')
	}
}

export function notice(g: Game, p: Prompt) {
	g.notices.push(p)
}
/** Read a part of the Campaign Guide during play (flashbacks). The branch's campaign log effects are applied after the scenario. */
export function guideNotice(g: Game, branch: string, title: string, steps: string[], text?: string) {
	if (!g.branches.includes(branch)) g.branches.push(branch)
	notice(g, { kind: 'notice', style: 'story', title, guide: steps, text })
}

// ---------------------------------------------------------------- intents
function handle(g: Game, it: Intent): boolean | void {
	const p = g.prompt
	// manual tools are always allowed
	if (it.t === 'tool') return tool(g, it)
	if (it.t === 'toolCard') return toolCard(g, it)
	if (it.t === 'toolEnemy') return toolEnemy(g, it)
	if (it.t === 'toolMove') return toolMove(g, it)
	if (it.t === 'toolStage') return toolStage(g, it)
	if (it.t === 'toolFlood') return toolFlood(g, it)
	if (!p) return false
	switch (p.kind) {
		case 'notice':
		case 'manual':
			if (it.t !== 'continue') return false
			g.prompt = null
			return
		case 'mulligan': {
			if (it.t !== 'mulligan') return false
			const i = g.invs[p.inv]
			const back = i.hand.filter((c) => it.uids.includes(c.uid))
			i.hand = i.hand.filter((c) => !it.uids.includes(c.uid))
			drawOpening(g, i, back)
			if (back.length) say(g, `${i.name} redraws ${back.length} card${back.length > 1 ? 's' : ''}.`)
			g.prompt = null
			return
		}
		case 'pickInv':
			if (it.t !== 'pickInv' || !p.options.includes(it.inv)) return false
			g.prompt = null
			now(g, { k: 'turnStart', inv: it.inv })
			return
		case 'turn':
			return turnIntent(g, g.invs[p.inv], it)
		case 'commit':
			return commitIntent(g, it)
		case 'result':
			if (it.t !== 'continue') return false
			g.prompt = null
			now(g, { k: 'testDone' })
			return
		case 'choose':
			if (it.t !== 'choose') return false
			if (!p.options.some((o) => o.id === it.id && !o.disabled) && !(p.optional && it.id === 'skip')) return false
			g.prompt = null
			now(g, { k: p.then, inv: p.inv, choice: it.id, data: p.data })
			return
		case 'pickHand': {
			if (it.t !== 'pickHand') return false
			const i = g.invs[p.inv]
			const need = Math.min(p.count, i.hand.length)
			const validCount = it.uids.length === need || (p.optional && it.uids.length === 0)
			if (!validCount || new Set(it.uids).size !== it.uids.length || !it.uids.every((uid) => i.hand.some((c) => c.uid === uid))) return false
			g.prompt = null
			now(g, { k: p.then, inv: p.inv, uids: it.uids, data: p.data })
			return
		}
		case 'assign':
			return assignIntent(g, p, it)
	}
	return false
}

// ---------------------------------------------------------------- step executor

function exec(g: Game, s: Step) {
	const i = s.inv != null ? g.invs[s.inv] : undefined
	if (STEP[s.k]) return STEP[s.k](g, s, i)
	switch (s.k) {
		case 'mulligan':
			if (g.invs[s.inv].hand.length) g.prompt = { kind: 'mulligan', inv: s.inv }
			return
		case 'phase':
			return phase(g, s.p)
		case 'nextTurn':
			return nextTurn(g)
		case 'turnStart':
			return turnStart(g, g.invs[s.inv])
		case 'endTurn':
			return endTurn(g, g.invs[s.inv])
		case 'mythosDraw':
			if (i && !isOut(i)) drawEncounter(g, i)
			return
		case 'checkDoom':
			return checkDoom(g)
		case 'enemyMoves':
			return hunters(g)
		case 'enemyAttacks':
			now(g, ...rotate(g).map((x) => ({ k: 'enemyAttacksFor', inv: x.idx })))
			return
		case 'enemyAttacksFor':
			return enemyAttacksFor(g, s.inv, s.attacks)
		case 'attack':
			return attack(g, s.enemy, s.inv, s.exhaust, s.aoo)
		case 'exhaustEnemy': {
			const e = enemy(g, s.enemy)
			if (e) e.exhausted = true
			return
		}
		case 'endEnemyPhase': {
			const h = S(g).endEnemyPhase
			if (h) h(g)
			// Lloigor: each investigator at its location or a connecting location discards 1 random card
			for (const e of g.enemies.filter((e) => e.code === '07086' && e.loc))
				for (const x of active(g).filter((x) => x.loc === e.loc || connected(g, e.loc!).includes(x.loc!))) discardRandom(g, x, 1, 'Lloigor')
			for (const x of g.invs) for (const t of x.threat.filter((t) => t.code === '07257')) now(g, { k: 'discardThreat', inv: x.idx, uid: t.uid })
			return
		}
		case 'endInvestigation': {
			const h = S(g).endInvestigation
			if (h) h(g)
			return
		}
		case 'endMythos': {
			for (const e of g.enemies) if (e.code === '01170') e.doom++ // Wizard of the Order
			const h = S(g).endMythos
			if (h) h(g)
			later(g, { k: 'checkDoom' })
			return
		}
		case 'endRound':
			return endRound(g)
		case 'upkeep':
			return upkeep(g)
		case 'handSize':
			if (i && !isOut(i) && i.hand.length > 8)
				g.prompt = { kind: 'pickHand', inv: i.idx, title: `Discard down to 8 cards (${i.hand.length - 8} to discard)`, count: i.hand.length - 8, then: 'discardPicked' }
			return
		case 'discardPicked':
			if (!i) return
			for (const uid of s.uids as number[]) {
				const c = i.hand.find((x) => x.uid === uid)
				if (c) discardFromHand(g, i, c)
			}
			return
		case 'damage':
			return damage(g, s)
		case 'checkDefeat':
			return checkDefeat(g)
		case 'draw':
			if (i && !isOut(i)) drawPlayer(g, i, s.n)
			return
		case 'gain':
			if (i && !isOut(i)) gainRes(g, i, s.n)
			return
		case 'loseRes':
			if (i) i.resources = Math.max(0, i.resources - s.n)
			return
		case 'discover':
			if (i) discover(g, i, s.n)
			return
		case 'test':
			return startTest(g, s as unknown as SkillTest & { k: string })
		case 'testDone':
			return testDone(g)
		case 'revealEnc':
			return revealEncounter(g, g.invs[s.inv], s.code, s.noSurge)
		case 'surge':
			if (i && !isOut(i)) drawEncounter(g, i)
			return
		case 'spawnEngaged':
			return void spawnEnemy(g, s.code, g.invs[s.inv].loc, g.invs[s.inv])
		case 'spawnAt':
			return void spawnEnemy(g, s.code, s.loc, null, { exhausted: s.exhausted })
		case 'afterEngage':
			return afterEngage(g, s.enemy, s.inv)
		case 'eff':
			return runEff(g, g.invs[s.inv], s.eff as Eff, s.src)
		case 'manual':
			g.prompt = { kind: 'manual', inv: s.inv, code: s.code, text: s.text }
			return
		case 'weakness':
			return weakness(g, g.invs[s.inv], s.uid, s.code)
		case 'revealLoc':
			return revealLocation(g, s.loc)
		case 'advanceAgenda':
			return advanceAgenda(g)
		case 'advanceAct':
			return advanceAct(g)
		case 'end':
			return endScenario(g, s.res)
		case 'say':
			if (s.text) say(g, s.text)
			return
		case 'clearTest':
			g.test = null
			return
		case 'notice':
			notice(g, s.prompt)
			return
		case 'doomAgenda':
			g.agenda.doom += s.n ?? 1
			say(g, `${s.n ?? 1} doom is placed on the agenda.`)
			now(g, { k: 'checkDoom' })
			return
		default:
			return choice(g, s)
	}
}

// ---------------------------------------------------------------- rounds and phases
function phase(g: Game, p: Game['phase']) {
	g.phase = p
	g.active = null
	for (const i of g.invs) i.used = i.used.filter((u) => !u.endsWith('@phase'))
	if (p === 'mythos') {
		g.round++
		say(g, `— Round ${g.round}: Mythos phase —`)
		g.agenda.doom++
		say(g, `1 doom is placed on the agenda (${g.agenda.doom}).`)
		later(g, { k: 'checkDoom' })
		for (const i of rotate(g)) later(g, { k: 'mythosDraw', inv: i.idx })
		later(g, { k: 'endMythos' }, { k: 'phase', p: 'investigation' })
	} else if (p === 'investigation') {
		say(g, `— Round ${g.round}: Investigation phase —`)
		for (const i of g.invs) (i.turnDone = false), (i.actions = 3)
		later(g, { k: 'nextTurn' })
	} else if (p === 'enemy') {
		say(g, '— Enemy phase —')
		for (const e of g.enemies) e.moved = false
		later(g, { k: 'enemyMoves' }, { k: 'enemyAttacks' }, { k: 'endEnemyPhase' }, { k: 'phase', p: 'upkeep' })
	} else if (p === 'upkeep') {
		say(g, '— Upkeep phase —')
		later(g, { k: 'upkeep' })
	}
}
export function rotate(g: Game) {
	return [...g.invs.slice(g.lead), ...g.invs.slice(0, g.lead)].filter((i) => !isOut(i))
}

function nextTurn(g: Game) {
	if (g.over) return
	const left = rotate(g).filter((i) => !i.turnDone)
	if (!left.length) return later(g, { k: 'endInvestigation' }, { k: 'phase', p: 'enemy' })
	if (left.length === 1) return now(g, { k: 'turnStart', inv: left[0].idx })
	g.prompt = { kind: 'pickInv', options: left.map((i) => i.idx) }
}

function airRule(g: Game) {
	const h = S(g).air
	return h ? h(g) : false
}
function breathes(g: Game, i: Investigator) {
	const h = S(g).breathes
	return h ? h(g, i) : false
}

function turnStart(g: Game, i: Investigator) {
	g.active = i.idx
	i.actions = 3
	const l = loc(g, i.loc)
	i.gasping = airRule(g) && !!l && l.flood === 2 && !breathes(g, i)
	i.breathed = false
	if (i.gasping) say(g, `${i.name} begins the turn at a fully flooded location and struggles for air!`)
}

function endTurn(g: Game, i: Investigator) {
	if (i.turnDone) return
	i.turnDone = true
	g.active = null
	g.turnFlags = {}
	say(g, `${i.name} ends their turn.`)
	if (!isOut(i)) {
		if (i.gasping && !i.breathed && !breathes(g, i)) {
			say(g, `${i.name} runs out of air: 5 direct damage.`)
			now(g, { k: 'damage', inv: i.idx, dmg: 5, hor: 0, direct: true, src: 'Struggle for air' })
		}
		const h = S(g).endTurn
		if (h) h(g, i)
		// Totality: discard at the end of your turn
		for (const t of i.threat.filter((t) => t.code === '07258')) later(g, { k: 'discardThreat', inv: i.idx, uid: t.uid })
		// Frozen in Fear: test at the end of your turn
		for (const t of i.threat.filter((t) => t.code === '01164'))
			later(g, testStep(g, i, 'w', 3, 'treachery', 'Frozen in Fear', { onWin: [{ k: 'discardThreat', inv: i.idx, uid: t.uid }] }))
		if (canAdvanceAct(g)) later(g, { k: 'askAct', inv: i.idx })
	}
	later(g, { k: 'nextTurn' })
}

function endRound(g: Game) {
	// "At the end of the round" encounter cards
	for (const code of ['07095', '07107', '07185']) {
		if (g.agendaSide.includes(code)) {
			take(g.agendaSide, code)
			g.encDiscard.push(code)
			say(g, `${nameOf(code)} is discarded.`)
		}
	}
	for (const i of g.invs) for (const t of i.threat.filter((t) => t.code === '01165')) now(g, { k: 'discardThreat', inv: i.idx, uid: t.uid })
	// Priest / Initiate of Dagon: ready with no doom → place 1 doom
	for (const e of g.enemies) if (['07084', '07085'].includes(e.code) && !e.exhausted && e.doom === 0) e.doom = 1
	const h = S(g).endRound
	if (h) h(g)
}

function upkeep(g: Game) {
	for (const i of g.invs) {
		i.used = i.used.filter((u) => !u.endsWith('@round'))
		for (const c of i.play) c.exhausted = false
	}
	for (const e of g.enemies) {
		if (e.noReady) e.noReady = false
		else e.exhausted = false
	}
	for (const l of g.locs) for (const a of l.attached ?? []) a.exhausted = false
	engageAll(g)
	const order = rotate(g)
	now(
		g,
		...order.map((i) => ({ k: 'draw', inv: i.idx, n: 1 })),
		...order.map((i) => ({ k: 'gain', inv: i.idx, n: 1 })),
		...order.map((i) => ({ k: 'handSize', inv: i.idx })),
		{ k: 'endRound' },
		{ k: 'phase', p: 'mythos' },
	)
}

// ---------------------------------------------------------------- doom, agenda, act
export function totalDoom(g: Game) {
	return (
		g.agenda.doom +
		g.enemies.reduce((n, e) => n + e.doom, 0) +
		g.locs.reduce((n, l) => n + l.doom, 0) +
		g.invs.reduce((n, i) => n + [...i.play, ...i.threat].reduce((m, c) => m + c.doom, 0), 0)
	)
}
export function agendaCard(g: Game) {
	return ENC[g.agendas[g.agenda.stage - 1] ?? g.agendas[g.agendas.length - 1]]
}
export function actCard(g: Game) {
	return ENC[g.acts[g.act.stage - 1] ?? g.acts[g.acts.length - 1]]
}
function checkDoom(g: Game) {
	if (g.over) return
	const a = agendaCard(g)
	if (a && totalDoom(g) >= (a.doom ?? 99)) now(g, { k: 'advanceAgenda' })
}
export function actClues(g: Game) {
	const a = actCard(g)
	return a?.clues ? a.clues * (a.cluesFixed ? 1 : players(g)) : 0
}
export function groupClues(g: Game) {
	return active(g).reduce((n, i) => n + i.clues, 0)
}
export function canAdvanceAct(g: Game) {
	if (g.over) return false
	const h = S(g).actReady
	if (h) return h(g)
	const need = actClues(g)
	return need > 0 && groupClues(g) >= need
}
/** Spend clues as a group, starting with the given investigator (or the active one). */
export function spendGroupClues(g: Game, n: number, first?: Investigator, where?: string) {
	let need = n
	const pool = active(g).filter((i) => !where || i.loc === where)
	const order = first ? [first, ...pool.filter((i) => i !== first)] : g.active != null ? [g.invs[g.active], ...pool.filter((i) => i.idx !== g.active)] : pool
	for (const i of order) {
		const k = Math.min(need, i.clues)
		i.clues -= k
		need -= k
	}
	return need === 0
}
export function groupCluesAt(g: Game, where: string) {
	return active(g)
		.filter((i) => i.loc === where)
		.reduce((n, i) => n + i.clues, 0)
}

/** "(→R1)" on the back of an act or agenda */
const backRes = (code: string) => (ENC[code]?.back ?? '').match(/\(→(R\d+)\)/)?.[1]

function clearDoom(g: Game) {
	g.agenda.doom = 0
	for (const e of g.enemies) e.doom = 0
	for (const l of g.locs) l.doom = 0
	for (const i of g.invs) for (const c of [...i.play, ...i.threat]) c.doom = 0
}
export function advanceAgenda(g: Game) {
	if (g.over) return
	const a = agendaCard(g)
	const stage = g.agenda.stage
	g.sd.lastAgendaDoom = g.agenda.doom
	clearDoom(g)
	say(g, `The agenda advances: ${a.backName ?? a.name}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	const handled = S(g).agendaAdvanced?.(g, stage)
	if (g.over) return
	if (!handled) {
		const res = backRes(a.code)
		if (res && stage >= g.agendas.length) later(g, { k: 'end', res })
		else if (stage < g.agendas.length) g.agenda.stage = stage + 1
	}
	later(g, { k: 'checkDoom' })
}

export function advanceAct(g: Game) {
	if (g.over) return
	const a = actCard(g)
	const stage = g.act.stage
	const need = actClues(g)
	if (need) spendGroupClues(g, need)
	say(g, `The act advances: ${a.backName ?? a.name}.`)
	notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	const handled = S(g).actAdvanced?.(g, stage)
	if (g.over) return
	if (!handled) {
		const res = backRes(a.code)
		if (res && stage >= g.acts.length) later(g, { k: 'end', res })
		else if (stage < g.acts.length) g.act.stage = stage + 1
	}
}

/** Set the agenda / act to a stage directly ("advance the act directly to act 2a"). */
export function setAgenda(g: Game, stage: number) {
	g.agenda.stage = stage
}
export function setAct(g: Game, stage: number) {
	g.act.stage = stage
	g.act.clues = 0
}

// ---------------------------------------------------------------- locations, floods and keys
export function maxFlood(g: Game, l: Location): number {
	if (l.dry) return 0
	const t = ENC[l.code]?.text ?? ''
	let m = /cannot be flooded/.test(t) ? 0 : /cannot be fully flooded/.test(t) ? 1 : 2
	const h = S(g).maxFlood
	if (h) m = h(g, l)
	return m
}
export function raiseFlood(g: Game, l: Location): boolean {
	if (l.flood >= maxFlood(g, l)) return false
	l.flood = (l.flood + 1) as 1 | 2
	say(g, `${locName(l)} is now ${l.flood === 2 ? 'fully' : 'partially'} flooded.`)
	floodChanged(g, l)
	return true
}
export function setFlood(g: Game, l: Location, lvl: 0 | 1 | 2) {
	const to = Math.min(lvl, maxFlood(g, l)) as 0 | 1 | 2
	if (l.flood >= to) return
	l.flood = to
	say(g, `${locName(l)} is now ${to === 2 ? 'fully' : 'partially'} flooded.`)
	floodChanged(g, l)
}
export function lowerFlood(g: Game, l: Location): boolean {
	if (l.flood === 0) return false
	l.flood = (l.flood - 1) as 0 | 1
	say(g, `${locName(l)} is now ${l.flood === 0 ? 'unflooded' : 'partially flooded'}.`)
	return true
}
function floodChanged(g: Game, l: Location) {
	// Syzygy Chamber: after any location's flood level is increased, each investigator there takes 1 horror
	for (const sc of g.locs.filter((x) => x.code === '07326' && x.revealed))
		for (const i of active(g).filter((i) => i.loc === sc.id)) later(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, src: 'Syzygy Chamber' })
	void l
}

export function revealLocation(g: Game, id: string) {
	const l = loc(g, id)
	if (!l || l.revealed) return
	l.revealed = true
	l.clues = clueValue(g, l.code)
	say(g, `${nameOf(l.code)} is revealed.`)
	notice(g, { kind: 'notice', style: 'location', title: nameOf(l.code), code: l.code })
	const t = ENC[l.code]?.text ?? ''
	if (/After (?:this location|.+) is revealed: Randomly choose 1 of the set-aside facedown keys/.test(t)) placeKeyFacedown(g, l)
	if (/After (?:.+) is revealed: (?:It|.+) becomes fully flooded/.test(t)) setFlood(g, l, 2)
	else if (/After (?:.+) is revealed: Increase its flood level/.test(t)) raiseFlood(g, l)
	const k = t.match(/After (?:.+) is revealed: [^\n]*?Place the set-aside (\w+) key on it/)
	if (k) placeKey(g, k[1] as Key, l)
	const h = S(g).revealed
	if (h) h(g, l)
}

export function takeableKeys(g: Game, i: Investigator): Location | null {
	const l = loc(g, i.loc)
	// Devil Reef: keys on Y'ha-nthlei locations can only be claimed with those locations' abilities
	if (g.scenario === 'devil_reef' && l && hasTrait(l.code, "y'ha-nthlei")) return null
	return l && l.revealed && l.keys.length && l.clues === 0 ? l : null
}
export function takeKeys(g: Game, i: Investigator, l: Location) {
	for (let k = 0; k < l.keys.length; k++) {
		const real = l.keys[k] === '?' ? l.hiddenKeys[k] : (l.keys[k] as Key)
		i.keys.push(real)
		say(g, `${i.name} takes the ${real} key.`)
	}
	l.keys = []
	l.hiddenKeys = []
}
export function dropKeys(g: Game, i: Investigator, l: Location | undefined) {
	if (!l) return
	for (const k of i.keys) (l.keys.push(k), l.hiddenKeys.push(k))
	if (i.keys.length) say(g, `${i.name}'s keys are left at ${locName(l)}.`)
	i.keys = []
}
export const groupKeys = (g: Game) => active(g).flatMap((i) => i.keys)
export function giveKey(g: Game, from: Investigator, k: Key, to: { keys: Key[] }) {
	const n = from.keys.indexOf(k)
	if (n < 0) return false
	from.keys.splice(n, 1)
	to.keys.push(k)
	return true
}

/** Location and scenario abilities the active investigator can use. */
export function locAbilities(g: Game, i: Investigator): ScAbility[] {
	const out: ScAbility[] = []
	const l = loc(g, i.loc)
	if (l && takeableKeys(g, i)) out.push({ what: 'keys', label: 'Take the key' + (l.keys.length > 1 ? 's' : ''), actions: 0, on: 'loc' })
	// attachments with an action test (Locked Door, Stone Barrier)
	for (const a of l?.attached ?? []) {
		if (a.code === '01174') out.push({ what: `att:${a.uid}`, label: 'Locked Door: break it down or pick the lock', actions: 1, code: a.code, on: 'loc' })
		if (a.code === '07299' && !a.exhausted) out.push({ what: `att:${a.uid}`, label: 'Stone Barrier: get past it', actions: 1, code: a.code, on: 'loc' })
	}
	// Underwater Cavern: move to any flooded Cave
	if (l?.revealed && l.code === '07102' && g.locs.some((x) => x.id !== l.id && x.flood > 0 && hasTrait(x.code, 'cave') && x.revealed))
		out.push({ what: 'cavern', label: 'Swim to a flooded cave', actions: 1, on: 'loc' })
	// Innsmouth Troublemaker parley (also from a connecting location)
	for (const e of g.enemies.filter((e) => e.code === '07105' && !e.exhausted && e.loc && (e.loc === i.loc || connected(g, i.loc!).includes(e.loc))))
		out.push({ what: `troublemaker:${e.uid}`, label: 'Parley: place 1 clue to exhaust the Troublemaker', actions: 1, code: e.code, on: 'enemy', target: e.uid, disabled: !i.clues || !canParley(g) })
	const h = S(g).abilities
	if (h) out.push(...h(g, i))
	return out
}
export const canParley = (g: Game) => !g.agendaSide.includes('07107')

// ---------------------------------------------------------------- the active turn
const ACTION_COST = 1
export function spendAction(g: Game, i: Investigator, n = ACTION_COST, provoke = true) {
	i.actions -= n
	if (provoke && !(i.play.some((c) => c.code === '07083') && !g.turnFlags['elina' + i.idx])) {
		const attacks = g.enemies.filter((e) => e.engaged === i.idx && !e.exhausted && !/cannot make attacks of opportunity/.test(card(e.code).text ?? '')).map((e) => e.uid)
		if (attacks.length) now(g, { k: 'enemyAttacksFor', inv: i.idx, attacks })
	}
	g.turnFlags['elina' + i.idx] = 1
}

export function playable(g: Game, i: Investigator, c: PlayerCard): { ok: boolean; why?: string; fast: boolean } {
	const p = PCARDS[c.code]
	const fast = isFast(c.code)
	if (!p || !['asset', 'event'].includes(p.type)) return { ok: false, why: 'Skills are committed to tests', fast }
	if (i.threat.some((t) => t.code === '01165')) return { ok: false, why: 'Dissonant Voices', fast }
	if ((p.cost ?? 0) > i.resources) return { ok: false, why: 'Not enough resources', fast }
	if (!fast && i.actions < 1) return { ok: false, why: 'No actions left', fast }
	if (p.type === 'asset') {
		const slots = slotsOf(c.code)
		const fixed = i.play.filter((x) => pc(x.code)?.permanent).flatMap((x) => slotsOf(x.code))
		if (slots.some((slot) => [...fixed, ...slots].filter((s) => s === slot).length > (SLOT_LIMIT[slot] ?? 1))) {
			return { ok: false, why: 'No available slot', fast }
		}
	}
	if (p.unique && active(g).some((other) => PCARDS[other.code]?.name === p.name || other.play.some((x) => pc(x.code)?.name === p.name))) return { ok: false, why: 'Already in play', fast }
	return { ok: true, fast }
}

export function isAloof(g: Game, e: Enemy) {
	const h = S(g).aloof?.(g, e)
	if (h != null) return h
	const sh = sharedAloof(g, e)
	if (sh != null) return sh
	return /\bAloof\b/.test(card(e.code).text ?? '')
}
export const isMassive = (e: Enemy) => /\bMassive\b/.test(card(e.code).text ?? '')
export function fightTargets(g: Game, i: Investigator) {
	if (i.captured) return []
	return g.enemies.filter((e) => e.loc === i.loc && !isSlumbering(e) && (e.engaged != null || !isAloof(g, e)))
}
export const isSlumbering = (e: Enemy) => /is slumbering/.test(card(e.code).text ?? '')

function turnIntent(g: Game, i: Investigator, it: Intent): boolean | void {
	const l = loc(g, i.loc)!
	const needAction = (n = 1) => i.actions >= n
	switch (it.t) {
		case 'investigate': {
			if (!needAction() || !canInvestigate(g, i, l)) return false
			g.prompt = null
			spendAction(g, i)
			later(g, testStep(g, i, 'i', shroud(g, l), 'investigate', 'Investigate', { target: l.id }))
			return
		}
		case 'move': {
			const to = loc(g, it.loc)
			const cost = to ? moveCost(g, i, l, to) : 1
			if (!to || !needAction(cost) || !canMoveTo(g, i, l, to)) return false
			g.prompt = null
			spendAction(g, i, cost)
			later(g, { k: 'moveTo', inv: i.idx, loc: it.loc })
			return
		}
		case 'draw':
			if (!needAction()) return false
			g.prompt = null
			spendAction(g, i)
			later(g, { k: 'draw', inv: i.idx, n: 1 })
			later(g, { k: 'say', text: `${i.name} draws 1 card.` })
			return
		case 'resource':
			if (!needAction()) return false
			g.prompt = null
			spendAction(g, i)
			later(g, { k: 'gain', inv: i.idx, n: 1 })
			later(g, { k: 'say', text: `${i.name} gains 1 resource.` })
			return
		case 'fight': {
			const e = enemy(g, it.enemy)
			const cost = frozen(g, i)
			if (!needAction(cost) || !e || !fightTargets(g, i).includes(e)) return false
			g.prompt = null
			spendAction(g, i, cost, false)
			later(g, fightStep(g, i, e, 0, 0, 'c', 'Fight'))
			return
		}
		case 'evade': {
			const e = enemy(g, it.enemy)
			const cost = frozen(g, i)
			if (!needAction(cost) || !e || !(e.engaged === i.idx || (isMassive(e) && e.loc === i.loc && e.engaged != null))) return false
			g.prompt = null
			spendAction(g, i, cost, false)
			later(g, evadeStep(g, i, e, 0, 'a'))
			return
		}
		case 'engage': {
			const e = enemy(g, it.enemy)
			if (!needAction() || !e || e.loc !== i.loc || e.engaged === i.idx || isSlumbering(e)) return false
			g.prompt = null
			spendAction(g, i)
			later(g, { k: 'engageNow', enemy: e.uid, inv: i.idx })
			return
		}
		case 'play': {
			const c = i.hand.find((x) => x.uid === it.uid)
			if (!c) return false
			const pl = playable(g, i, c)
			if (!pl.ok) return false
			g.prompt = null
			i.resources -= PCARDS[c.code].cost ?? 0
			const combat = PCARDS[c.code].type === 'event' && eventEffects(c.code).effects.some((e) => e.k === 'fight' || e.k === 'evade')
			if (!pl.fast) spendAction(g, i, 1, !combat)
			later(g, { k: 'playCard', inv: i.idx, uid: c.uid, paid: true })
			return
		}
		case 'ability':
			return useAbility(g, i, it.uid, it.ab, false)
		case 'threat': {
			const t = i.threat.find((x) => x.uid === it.uid)
			if (!t) return false
			if (t.code === '07091') {
				if (!i.hand.length) return false
				g.prompt = { kind: 'pickHand', inv: i.idx, title: 'Undertow: discard 1 card from your hand to fight the pull of the tides', count: 1, then: 'undertowFight', data: t.uid, optional: true }
				return
			}
			const test = threatTest(t.code)
			if (test) {
				if (!needAction()) return false
				g.prompt = null
				spendAction(g, i)
				if (test.skills.length === 1)
					later(g, testStep(g, i, test.skills[0], test.diff, 'treachery', nameOf(t.code), { onWin: [{ k: 'discardThreat', inv: i.idx, uid: t.uid }] }))
				else
					g.prompt = {
						kind: 'choose', inv: i.idx, title: `${nameOf(t.code)}: which skill?`,
						options: test.skills.map((s) => ({ id: s, label: `${SKILL_NAME[s]} (${skillValue(g, i, s)}) vs ${test.diff}` })),
						then: 'threatTest', data: { uid: t.uid, diff: test.diff },
					}
				return
			}
			const name = card(t.code).name
			if (['Haunted', 'Psychosis', 'Hypochondria'].includes(name)) {
				if (!needAction(2)) return false
				g.prompt = null
				spendAction(g, i, 2)
				later(g, { k: 'discardThreat', inv: i.idx, uid: t.uid })
				return
			}
			return false
		}
		case 'loc': {
			const ab = locAbilities(g, i).find((x) => x.what === it.what)
			if (!ab || ab.disabled || (ab.actions && !needAction(ab.actions))) return false
			g.prompt = null
			if (ab.actions) spendAction(g, i, ab.actions, ab.provoke ?? true)
			later(g, { k: 'locAbility', inv: i.idx, what: it.what })
			return
		}
		case 'advanceAct':
			if (!canAdvanceAct(g)) return false
			g.prompt = null
			later(g, { k: 'advanceAct' })
			return
		case 'endTurn':
			g.prompt = null
			later(g, { k: 'endTurn', inv: i.idx })
			return
	}
	return false
}

/** Frozen in Fear: the first move, fight or evade each round costs 1 more action. */
function frozen(g: Game, i: Investigator) {
	return i.threat.some((t) => t.code === '01164') && !i.used.includes('frozen@round') ? 2 : 1
}
export function canInvestigate(g: Game, i: Investigator, l: Location) {
	if (i.captured && l.code !== '07252b') return true
	if ((l.attached ?? []).some((a) => a.code === '01174')) return false
	const h = S(g).canInvestigate
	return h ? h(g, i, l) : true
}
export function canMoveTo(g: Game, i: Investigator, from: Location, to: Location) {
	if (i.captured) return false
	if (i.vehicle) return false
	if (!connected(g, from.id).includes(to.id)) return false
	if ((from.attached ?? []).some((a) => a.code === '07299' && !a.exhausted)) return false
	const h = S(g).canMove
	return h ? h(g, i, from, to) : true
}
export function moveCost(g: Game, i: Investigator, from: Location, to: Location) {
	let n = frozen(g, i)
	const h = S(g).moveCost
	if (h) n += h(g, i, from, to)
	return n
}

/** Tests printed on threat-area cards: "[action]: Test [willpower] (3). If you succeed, discard X." */
export function threatTest(code: string): { skills: Skill[]; diff: number } | null {
	const t = card(code).text ?? ''
	const m = t.match(/\[action\]: Test ((?:\[\w+\](?: \(\d\))?(?: or )?)+)\((\d)\)?.*?If you succeed, discard/) ?? t.match(/\[action\]: Test (\[\w+\]) \((\d)\) or (\[\w+\]) \((\d)\)/)
	if (!m) {
		const m2 = t.match(/\[action\]: Test \[(\w+)\] \((\d)\) or \[(\w+)\] \((\d)\)/)
		if (m2) return { skills: [SKILL_TAG[m2[1]], SKILL_TAG[m2[3]]], diff: Number(m2[2]) }
		const m3 = t.match(/\[action\]: Test \[(\w+)\] \((\d)\)/)
		return m3 ? { skills: [SKILL_TAG[m3[1]]], diff: Number(m3[2]) } : null
	}
	const skills = [...m[1].matchAll(/\[(\w+)\]/g)].map((x) => SKILL_TAG[x[1]]).filter(Boolean)
	return { skills, diff: Number(m[2]) }
}

function useAbility(g: Game, i: Investigator, uid: number | 'inv', idx: number, duringTest: boolean): boolean | void {
	const c = uid === 'inv' ? { code: i.code, uid: -1, exhausted: false } : i.play.find((x) => x.uid === uid)
	if (!c) return false
	const ab = abilities(c.code)[idx]
	if (!ab) return false
	if (duringTest && ab.timing === 'action') return false
	if (ab.timing === 'action' && i.actions < Math.max(1, ab.actions)) return false
	if (ab.exhaust && c.exhausted) return false
	const ip = c as InPlay
	if (ab.spend && (ip.uses ?? 0) < ab.spend.n) return false
	if (ab.resources && i.resources < ab.resources) return false
	const limitKey = `${c.code}#${idx}@${ab.limit === 'phase' ? 'phase' : ab.limit === 'game' ? 'game' : 'round'}`
	if (ab.limit && i.used.includes(limitKey)) return false
	// pay
	if (ab.limit) i.used.push(limitKey)
	if (ab.exhaust && uid !== 'inv') ip.exhausted = true
	if (ab.spend && uid !== 'inv') ip.uses -= ab.spend.n
	if (ab.resources) i.resources -= ab.resources
	const name = card(c.code).name
	say(g, `${i.name} uses ${name}.`)
	if (duringTest && g.test) {
		for (const e of ab.effects)
			if (e.k === 'boost' && (e.skill === g.test.skill || e.skill === 'any')) {
				g.test.bonus += e.n
				g.test.bonusNotes.push(`${name} +${e.n}`)
			} else if (e.k !== 'boost') later(g, { k: 'eff', inv: i.idx, eff: e, src: c.code })
		return
	}
	g.prompt = null
	if (ab.timing === 'action') {
		const fightLike = ab.effects.some((e) => e.k === 'fight' || e.k === 'evade')
		spendAction(g, i, Math.max(1, ab.actions), !fightLike)
	}
	if (ab.discardSelf && uid !== 'inv') discardInPlay(g, i, ip)
	for (const e of ab.effects) later(g, { k: 'eff', inv: i.idx, eff: e, src: c.code })
	if (!ab.effects.length || !ab.auto) later(g, { k: 'manual', inv: i.idx, code: c.code, text: ab.text })
	if (ip.useKind && ip.uses === 0 && /supply|supplies|charge|secret|ammo/.test(ip.useKind) && /discard .* if it has no/i.test(PCARDS[c.code]?.text ?? '')) discardInPlay(g, i, ip)
	if (c.code === '07150' && ip.uses === 0) {
		discardInPlay(g, i, ip)
		say(g, 'Joe Sargent leaves play and is removed from the game.')
	}
}

// ---------------------------------------------------------------- choices / continuations
function choice(g: Game, s: Step) {
	const i = s.inv != null ? g.invs[s.inv] : undefined
	switch (s.k) {
		case 'moveTo':
			if (i && !isOut(i)) return moveTo(g, i, s.loc)
			return
		case 'enemyAttackChosen': {
			const chosen = Number(s.choice)
			const remaining = (s.data as number[] | undefined)?.filter((uid) => uid !== chosen)
			now(g, { k: 'attack', enemy: chosen, inv: s.inv, exhaust: !remaining, aoo: !!remaining }, { k: 'enemyAttacksFor', inv: s.inv, attacks: remaining })
			return
		}
		case 'engageNow': {
			const e = enemy(g, s.enemy)
			if (e) engage(g, e, i!)
			return
		}
		case 'askAct':
			if (!canAdvanceAct(g)) return
			g.prompt = {
				kind: 'choose',
				inv: s.inv,
				title: actClues(g) ? `Advance the act? (spend ${actClues(g)} clues as a group)` : 'Advance the act?',
				text: strip(actCard(g)?.text),
				options: [
					{ id: 'yes', label: 'Advance', code: actCard(g).code },
					{ id: 'no', label: 'Not yet' },
				],
				then: 'actAnswer',
			}
			return
		case 'actAnswer':
			if (s.choice === 'yes') now(g, { k: 'advanceAct' })
			return
		case 'playCard':
			return playCard(g, i!, s.uid, s.paid === true)
		case 'slotDiscard': {
			const c = i!.play.find((x) => x.uid === Number(s.choice))
			if (c) discardInPlay(g, i!, c)
			const played = i!.play.find((x) => x.uid === s.data)
			if (played) ensureAssetSlots(g, i!, played)
			return
		}
		case 'discardThreat': {
			const t = i!.threat.find((x) => x.uid === s.uid)
			if (!t) return
			i!.threat = i!.threat.filter((x) => x !== t)
			if (t.enc) g.encDiscard.push(t.code)
			else i!.discard.push({ uid: t.uid, code: t.code })
			say(g, `${card(t.code).name} is discarded.`)
			return
		}
		case 'threatTest':
			now(g, testStep(g, i!, s.choice as Skill, s.data.diff, 'treachery', nameOf(i!.threat.find((t) => t.uid === s.data.uid)?.code ?? ''), { onWin: [{ k: 'discardThreat', inv: i!.idx, uid: s.data.uid }] }))
			return
		case 'undertowFight': {
			const uids = s.uids as number[]
			if (!uids.length) return
			const c = i!.hand.find((x) => x.uid === uids[0])
			if (c) discardFromHand(g, i!, c)
			g.prompt = {
				kind: 'choose',
				inv: i!.idx,
				title: 'Undertow: which skill?',
				options: [
					{ id: 'c', label: `Combat (${skillValue(g, i!, 'c')}) vs 3` },
					{ id: 'a', label: `Agility (${skillValue(g, i!, 'a')}) vs 3` },
				],
				then: 'undertowTest',
				data: s.data,
			}
			return
		}
		case 'undertowTest':
			now(g, testStep(g, i!, s.choice as Skill, 3, 'treachery', 'Undertow', { onWin: [{ k: 'discardThreat', inv: i!.idx, uid: s.data }] }))
			return
		case 'locAbility':
			return locAbility(g, i!, s.what)
		case 'pickTarget': {
			const d = s.data as { eff: Eff; src: string }
			const e = enemy(g, Number(s.choice))
			if (!e) return
			if (d.eff.k === 'fight') now(g, fightStep(g, i!, e, d.eff.bonus, d.eff.dmg, d.eff.skill ?? 'c', nameOf(d.src)))
			if (d.eff.k === 'evade') now(g, evadeStep(g, i!, e, d.eff.bonus, d.eff.skill ?? 'a'))
			return
		}
		case 'pickMove':
			return moveTo(g, i!, s.choice)
		case 'hitEnemy':
			return hitEnemy(g, i!, s.enemy, s.n)
		case 'evaded': {
			const e = enemy(g, s.enemy)
			if (!e) return
			return evade(g, e, i!, g.test?.by ?? 0)
		}
		case 'discoverHere': {
			const l = loc(g, i!.loc)
			if (l) discover(g, i!, s.n)
			return
		}
		case 'tokenDamage':
			now(g, { k: 'damage', inv: s.inv, dmg: s.dmg ?? 0, hor: s.hor ?? 0, direct: false, src: 'Chaos token' })
			return
		case 'investigated': {
			const l = loc(g, s.loc)
			if (!l) return
			discover(g, i!, 1 + (s.extra ?? 0), true)
			for (const a of (l.attached ?? []).filter((a) => a.code === '01168')) {
				l.attached = l.attached!.filter((x) => x !== a)
				g.encDiscard.push(a.code)
				say(g, 'Obscuring Fog lifts.')
			}
			return
		}
		case 'manualEff':
			g.prompt = { kind: 'manual', inv: s.inv, code: s.code, text: s.text }
			return
		case 'attachTest': {
			const l = loc(g, i!.loc)
			const a = l?.attached?.find((x) => x.uid === s.data)
			if (!a || !l) return
			const opts: Record<string, [Skill, number][]> = { '01174': [['c', 4], ['a', 4]], '07299': [['a', 1], ['c', 2], ['i', 3]] }
			const [sk, diff] = opts[a.code].find(([x]) => x === s.choice)!
			now(g, testStep(g, i!, sk, diff, 'treachery', nameOf(a.code), { onWin: [{ k: 'attachDone', inv: i!.idx, loc: l.id, uid: a.uid }] }))
			return
		}
		case 'attachDone': {
			const l = loc(g, s.loc)
			const a = l?.attached?.find((x) => x.uid === s.uid)
			if (!a || !l) return
			if (a.code === '07299') {
				a.exhausted = true
				say(g, 'The Stone Barrier is pushed aside (exhausted).')
			} else {
				l.attached = l.attached!.filter((x) => x !== a)
				g.encDiscard.push(a.code)
				say(g, `${nameOf(a.code)} is discarded.`)
			}
			return
		}
		case 'discardAsset': {
			const c = i!.play.find((x) => x.uid === Number(s.choice))
			if (c) discardInPlay(g, i!, c)
			return
		}
	}
	// shared encounter cards and scenario steps answer their own choices
	if (s.k.startsWith('enc:')) return sharedEncounter.step(g, s, i)
	const h = S(g).ability
	if (s.k === 'sc' && h && i) return h(g, i, s.what)
}

function locAbility(g: Game, i: Investigator, what: string) {
	const l = loc(g, i.loc)!
	if (what === 'keys') return takeKeys(g, i, l)
	if (what.startsWith('att:')) {
		const a = l.attached?.find((x) => x.uid === Number(what.slice(4)))
		if (!a) return
		const opts: Record<string, [Skill, number][]> = { '01174': [['c', 4], ['a', 4]], '07299': [['a', 1], ['c', 2], ['i', 3]] }
		g.prompt = {
			kind: 'choose', inv: i.idx, title: `${nameOf(a.code)}: which skill?`,
			options: opts[a.code].map(([s, d]) => ({ id: s, label: `${SKILL_NAME[s]} (${skillValue(g, i, s)}) vs ${d}` })),
			then: 'attachTest', data: a.uid,
		}
		return
	}
	if (what === 'cavern') {
		const opts = g.locs.filter((x) => x.id !== l.id && x.flood > 0 && x.revealed && hasTrait(x.code, 'cave'))
		g.prompt = { kind: 'choose', inv: i.idx, title: 'Underwater Cavern: move to a flooded cave', options: opts.map((x) => ({ id: x.id, label: locName(x), code: x.code })), then: 'pickMove' }
		return
	}
	if (what.startsWith('troublemaker:')) {
		const e = enemy(g, Number(what.split(':')[1]))
		if (!e || !i.clues) return
		i.clues--
		l.clues++
		e.exhausted = true
		e.noReady = true
		if (e.engaged != null) e.engaged = null
		say(g, `${i.name} parleys with the Innsmouth Troublemaker; it backs off.`)
		return
	}
	const h = S(g).ability
	if (h) h(g, i, what)
}

// ---------------------------------------------------------------- movement and engagement
export function moveTo(g: Game, i: Investigator, id: string, opts: { noEngage?: boolean } = {}) {
	const to = loc(g, id)
	if (!to) return
	const from = i.loc
	i.loc = id
	// the struggle for air counts the level when you enter (an unrevealed location has no flood token)
	if (to.flood < 2) i.breathed = true
	if (!i.used.includes('frozen@round') && i.threat.some((t) => t.code === '01164')) i.used.push('frozen@round')
	for (const e of g.enemies) if (e.engaged === i.idx && !isMassive(e)) e.loc = id
	for (const e of g.enemies) if (e.engaged === i.idx && isMassive(e)) e.engaged = null
	say(g, `${i.name} moves to ${locName(to)}.`)
	if (!to.revealed) now(g, { k: 'revealLoc', loc: id })
	// Undertow: after you move
	const u = i.threat.find((t) => t.code === '07091')
	if (u && from !== id) {
		later(g, { k: 'damage', inv: i.idx, dmg: 2, hor: 2, direct: false, src: 'Undertow' })
		later(g, { k: 'discardThreat', inv: i.idx, uid: u.uid })
		say(g, 'The undertow drags at you as you move!')
	}
	// Totality: after you enter a flooded location, take 1 horror
	if (to.flood > 0 && i.threat.some((t) => t.code === '07258')) later(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, src: 'Totality' })
	const h = S(g).entered
	if (h) later(g, { k: 'entered', inv: i.idx, loc: id, from })
	if (!opts.noEngage) engageAll(g)
}
defineStep('entered', (g, s, i) => {
	const l = loc(g, s.loc)
	if (i && l && i.loc === l.id && !isOut(i)) S(g).entered?.(g, i, l, s.from)
})

export function engageAll(g: Game) {
	for (const e of g.enemies) {
		if (e.engaged != null || e.exhausted || !e.loc || isAloof(g, e) || isSlumbering(e)) continue
		const here = active(g).filter((i) => i.loc === e.loc && !i.captured)
		if (!here.length) continue
		engage(g, e, prey(g, e, here))
	}
}
export function prey(g: Game, e: Enemy, opts: Investigator[]): Investigator {
	if (opts.length === 1) return opts[0]
	const t = card(e.code).text ?? ''
	const m = t.match(/Prey<\/b> - Lowest \[(\w+)\]/) ?? t.match(/Prey - Lowest \[(\w+)\]/)
	if (m) {
		const s = SKILL_TAG[m[1]]
		return [...opts].sort((a, b) => skillValue(g, a, s) - skillValue(g, b, s))[0]
	}
	if (/Prey - Fewest cards in hand/.test(t)) return [...opts].sort((a, b) => a.hand.length - b.hand.length)[0]
	if (/Prey - Most clues/.test(t)) return [...opts].sort((a, b) => b.clues - a.clues)[0]
	return opts.find((i) => i.idx === g.active) ?? opts[0]
}
export function engage(g: Game, e: Enemy, i: Investigator) {
	if (i.captured) return
	e.engaged = i.idx
	e.loc = i.loc
	say(g, `${nameOf(e.code)} engages ${i.name}.`)
	now(g, { k: 'afterEngage', enemy: e.uid, inv: i.idx })
}
function afterEngage(g: Game, uid: number, idx: number) {
	const e = enemy(g, uid)
	const i = g.invs[idx]
	if (!e || isOut(i)) return
	sharedEncounter.engaged(g, e, i)
	const h = S(g).engaged
	if (h) h(g, e, i)
}

/** Move an enemy one step toward a location (following hunter rules for the scenario). */
export function stepToward(g: Game, e: Enemy, goal: string, hunter = true): boolean {
	if (!e.loc || e.loc === goal) return false
	const canEnter = (to: string) => {
		const l = loc(g, to)
		if (!l) return false
		if (l.code === '07252b') return false // Holding Cells
		const h = S(g).enemyCanEnter
		return h ? h(g, e, l) : true
	}
	const blocked = (a: string, b: string) => hunter && g.scenario === 'in_too_deep' && e.code !== '07144' && barriersBetween(g, a, b) > 0
	let back = distances(g, goal, (a, b) => !blocked(a, b) && canEnter(a))
	if (back[e.loc] == null) back = distances(g, goal, (_a, b) => canEnter(b) || b === goal)
	const options = connected(g, e.loc).filter((n) => back[n] != null && canEnter(n) && !(back[e.loc!] != null && back[n] >= back[e.loc!]))
	const step = options.sort((a, b) => back[a] - back[b])[0]
	if (!step) return false
	if (e.code === '07144') delete g.barriers[pairKey(e.loc, step)] // Innsmouth Shoggoth removes barriers it moves through
	e.loc = step
	return true
}

export function hunterMove(g: Game, e: Enemy): boolean {
	if (e.engaged != null || e.exhausted || !e.loc || isSlumbering(e)) return false
	const d = distances(g, e.loc)
	const targets = active(g)
		.filter((i) => i.loc && d[i.loc] != null && !i.captured)
		.sort((a, b) => d[a.loc!] - d[b.loc!])
	if (!targets.length || d[targets[0].loc!] === 0) return false
	const nearest = targets.filter((t) => d[t.loc!] === d[targets[0].loc!])
	const goal = prey(g, e, nearest).loc!
	if (stepToward(g, e, goal)) {
		e.moved = true
		say(g, `${nameOf(e.code)} hunts toward ${nearest.length === 1 ? nearest[0].name : 'the investigators'}.`)
		return true
	}
	return false
}
export function isHunter(g: Game, e: Enemy) {
	return /Hunter\./.test(card(e.code).text ?? '') || (g.scenario === 'horror_in_high_gear' && g.act.stage === 1)
}
function hunters(g: Game) {
	for (const e of [...g.enemies]) {
		if (!isHunter(g, e)) continue
		if (hunterMove(g, e)) {
			// Hybrid Assassin / Worth His Salt: move again if still unengaged
			if (e.code === '07215' && !engagedHere(g, e)) hunterMove(g, e)
			if (e.code === '07253' && g.sd.worthHisSalt && !engagedHere(g, e) && !g.sd.salted) {
				g.sd.salted = g.round
				hunterMove(g, e)
			}
		}
	}
	engageAll(g)
}
const engagedHere = (g: Game, e: Enemy) => active(g).some((i) => i.loc === e.loc)

// ---------------------------------------------------------------- encounter cards
export function drawEncounter(g: Game, i: Investigator, noSurge = false) {
	if (!g.encDeck.length) {
		g.encDeck = shuffle(g.encDiscard, rng(g))
		g.encDiscard = []
	}
	const code = g.encDeck.shift()
	if (!code) return
	now(g, { k: 'revealEnc', inv: i.idx, code, noSurge })
}
/** Discard from the top of the encounter deck until a card matching f is found (or null). */
export function discardUntil(g: Game, f: (code: string) => boolean): string | null {
	let reshuffled = false
	for (;;) {
		if (!g.encDeck.length) {
			if (reshuffled || !g.encDiscard.length) return null
			g.encDeck = shuffle(g.encDiscard, rng(g))
			g.encDiscard = []
			reshuffled = true
		}
		const c = g.encDeck.shift()!
		if (f(c)) return c
		g.encDiscard.push(c)
	}
}
export function surge(g: Game, i: Investigator, code: string) {
	say(g, `${nameOf(code)} gains surge.`)
	now(g, { k: 'surge', inv: i.idx })
}

function revealEncounter(g: Game, i: Investigator, code: string, noSurge = false) {
	const c = ENC[code]
	if (!c) return
	say(g, `${i.name} draws ${c.name}.`)
	notice(g, { kind: 'notice', style: 'card', title: c.name, code, text: c.text })
	const sc = S(g)
	if (c.type === 'location') {
		// hideouts and other locations that put themselves into play
		if (sc.encounter?.(g, i, code)) return
		return
	}
	if (c.type === 'enemy') {
		if (sc.encounter?.(g, i, code)) return
		const at = spawnLocation(g, code, i)
		const e = spawnEnemy(g, code, at, at === i.loc ? i : null)
		if (e && /^Surge\./m.test(c.text ?? '') && !noSurge) surge(g, i, code)
		return
	}
	if (sc.encounter?.(g, i, code)) return
	if (sharedEncounter.reveal(g, i, code)) return
	if (genericTreachery(g, i, code)) return
	g.encDiscard.push(code)
	now(g, { k: 'manual', inv: i.idx, code, text: c.text ?? '' })
}

/** Simple treacheries the engine can read: "Test [skill] (N). If you fail, take X damage/horror" and similar. */
function genericTreachery(g: Game, i: Investigator, code: string): boolean {
	const t = (ENC[code]?.text ?? '').replace(/<[^>]+>/g, '')
	let m: RegExpMatchArray | null
	if ((m = t.match(/^Revelation - Test \[(\w+)\] \((\d)\)\. If you fail, take (\d) (damage|horror)(?: and (\d) (horror))?\.$/))) {
		g.encDiscard.push(code)
		const dmg = m[4] === 'damage' ? Number(m[3]) : 0
		const hor = m[4] === 'horror' ? Number(m[3]) : Number(m[5] ?? 0)
		now(g, testStep(g, i, SKILL_TAG[m[1]], Number(m[2]), 'treachery', nameOf(code), { onFail: [{ k: 'damage', inv: i.idx, dmg, hor, src: nameOf(code) }] }))
		return true
	}
	if ((m = t.match(/^Revelation - Test \[(\w+)\] \((\d)\)\. For each point you fail by, take 1 (damage|horror)\.$/))) {
		g.encDiscard.push(code)
		now(g, testStep(g, i, SKILL_TAG[m[1]], Number(m[2]), 'treachery', nameOf(code), { onFail: [{ k: 'failByDamage', inv: i.idx, kind: m[3], src: nameOf(code) }] }))
		return true
	}
	if (/^Revelation - Put .+ into play in your threat area\./.test(t)) {
		i.threat.push(threatCard(g, code, i.idx))
		now(g, { k: 'checkDefeat' })
		return true
	}
	return false
}
defineStep('failByDamage', (g, s, i) => {
	const by = g.test?.by ?? 1
	if (i) now(g, { k: 'damage', inv: i.idx, dmg: s.kind === 'damage' ? by : 0, hor: s.kind === 'horror' ? by : 0, src: s.src })
})

export function threatCard(g: Game, code: string, owner: number): InPlay {
	return { uid: g.uid++, code, owner, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0, enc: !!ENC[code] }
}

/** Where an enemy drawn by i spawns (null = engaged with i at i's location). */
export function spawnLocation(g: Game, code: string, i: Investigator | null): string | null {
	const h = S(g).spawnAt?.(g, code, i)
	if (h !== undefined) return h
	const t = (card(code).text ?? '').replace(/<[^>]+>/g, '')
	const m = t.match(/Spawn - ([^.]+)\./)
	if (!m) return i?.loc ?? null
	const where = m[1].trim()
	if (/^Any empty location$/i.test(where)) {
		const empty = g.locs.filter((l) => l.revealed !== undefined && !active(g).some((x) => x.loc === l.id) && l.code !== '07252b')
		if (!empty.length) return i?.loc ?? null
		// the nearest empty location to the drawing investigator
		const d = i?.loc ? distances(g, i.loc) : {}
		return empty.sort((a, b) => (d[a.id] ?? 99) - (d[b.id] ?? 99))[0].id
	}
	if (/^Location with the most clues$/i.test(where)) return [...g.locs].sort((a, b) => b.clues - a.clues)[0]?.id ?? i?.loc ?? null
	if (/^Engaged with Prey$/i.test(where)) {
		const p = prey(g, { code } as Enemy, active(g))
		return p?.loc ?? null
	}
	const named = g.locs.find((l) => l.revealed && nameOf(l.code).toLowerCase() === where.replace(/^the /i, '').toLowerCase()) ?? g.locs.find((l) => nameOf(l.code).toLowerCase() === where.toLowerCase())
	if (named) return named.id
	return i?.loc ?? null
}

/** Put an enemy into play. If an investigator is given and is at that location, it engages them. */
export function spawnEnemy(g: Game, code: string, at: string | null | undefined, i: Investigator | null, o: { exhausted?: boolean; keys?: Key[] } = {}): Enemy | null {
	const where = at ?? i?.loc ?? null
	if (!where) {
		g.encDiscard.push(code)
		return null
	}
	const e: Enemy = { uid: g.uid++, code, damage: 0, doom: 0, exhausted: !!o.exhausted, engaged: null, loc: where, keys: o.keys ?? [] }
	g.enemies.push(e)
	say(g, `${nameOf(code)} spawns at ${locName(loc(g, where))}.`)
	if (/After .+ enters play: Place 1 doom on it/.test(card(code).text ?? '')) e.doom++
	if (e.exhausted || isAloof(g, e) || isSlumbering(e)) return e
	const here = active(g).filter((x) => x.loc === where && !x.captured)
	const target = i && i.loc === where && !i.captured ? i : here.length ? prey(g, e, here) : null
	if (target) engage(g, e, target)
	return e
}

function weakness(g: Game, i: Investigator, uid: number, code: string) {
	const c = PCARDS[code] as unknown as { name: string; type: string; text?: string }
	notice(g, { kind: 'notice', style: 'card', title: c.name, code, text: c.text })
	if (c.type === 'enemy') {
		const e: Enemy = { uid, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: i.loc, keys: [] }
		g.enemies.push(e)
		engage(g, e, i)
		return
	}
	switch (c.name) {
		case 'Amnesia':
			i.discard.push({ uid, code })
			now(g, { k: 'amnesia', inv: i.idx })
			return
		case 'Paranoia':
			say(g, `${i.name} discards all ${i.resources} resources.`)
			i.resources = 0
			i.discard.push({ uid, code })
			return
		case 'Haunted':
		case 'Psychosis':
		case 'Hypochondria':
			i.threat.push({ ...threatCard(g, code, i.idx), uid, enc: false })
			return
	}
	if (/threat area/.test(c.text ?? '')) i.threat.push({ ...threatCard(g, code, i.idx), uid, enc: false })
	else i.discard.push({ uid, code })
	now(g, { k: 'manual', inv: i.idx, code, text: c.text ?? '' })
}
defineStep('amnesia', (g, _s, i) => {
	if (i && i.hand.length > 1) g.prompt = { kind: 'pickHand', inv: i.idx, title: 'Amnesia: choose the 1 card to keep', count: 1, then: 'amnesiaKeep' }
})
defineStep('amnesiaKeep', (g, s, i) => {
	if (i) for (const c of [...i.hand]) if (!(s.uids as number[]).includes(c.uid)) discardFromHand(g, i, c)
})

// ---------------------------------------------------------------- enemies attack
function enemyAttacksFor(g: Game, idx: number, attacks?: number[]) {
	const i = g.invs[idx]
	if (isOut(i) || i.captured) return
	const massive = !attacks ? g.enemies.filter((e) => isMassive(e) && e.loc === i.loc && e.engaged != null && e.engaged !== idx && !e.exhausted) : []
	const fresh = (e: Enemy) => attacks || e.attackedRound !== g.round
	const enemies = [...g.enemies.filter((e) => e.engaged === idx && !e.exhausted && fresh(e) && (!attacks || attacks.includes(e.uid))), ...massive.filter(fresh)]
	// Onyx Guardians: ready Ancient Ones attack investigators there as if engaged
	if (!attacks && loc(g, i.loc)?.code === '07327')
		for (const e of g.enemies.filter((e) => hasTrait(e.code, 'ancient one') && !e.exhausted && !isSlumbering(e) && !enemies.includes(e))) enemies.push(e)
	if (!enemies.length) return
	if (enemies.length === 1) return now(g, { k: 'attack', enemy: enemies[0].uid, inv: idx, exhaust: !attacks && enemies[0].engaged === idx, aoo: !!attacks })
	if (!attacks && massive.length) {
		// attack in order without asking (massive enemies attack everyone)
		now(g, ...enemies.map((e) => ({ k: 'attack', enemy: e.uid, inv: idx, exhaust: e.engaged === idx, aoo: false, any: true })))
		return
	}
	g.prompt = {
		kind: 'choose', inv: idx, title: attacks ? 'Choose the next attack of opportunity' : 'Choose which enemy attacks next',
		options: enemies.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })),
		then: 'enemyAttackChosen', data: attacks,
	}
}

export function attack(g: Game, uid: number, idx: number, exhaust: boolean, aoo = false, any = false) {
	const e = enemy(g, uid)
	const i = g.invs[idx]
	if (!e || isOut(i) || i.captured) return
	if (!any && e.engaged !== idx && !(isMassive(e) && e.loc === i.loc)) return
	if ((exhaust || aoo) && e.exhausted) return
	if (exhaust) e.attackedRound = g.round
	if (isSlumbering(e)) return
	if (e.code === '07214' && e.moved && g.phase === 'enemy') return say(g, 'The Hit Van cannot attack after moving this phase.')
	const c = card(e.code) as { dmg?: number; hor?: number }
	let dmg = c.dmg ?? 0
	let hor = c.hor ?? 0
	if (e.code === '07213' && !i.vehicle) dmg += 2 // Pursuing Motorcar
	if (e.code === '07253' && g.sd.worthHisSalt) {
		dmg++
		hor++
		g.sd.worthHisSalt--
		g.encDiscard.push('07259')
	}
	say(g, `${nameOf(e.code)} attacks ${i.name}: ${dmg} damage, ${hor} horror.`)
	if (exhaust) now(g, { k: 'exhaustEnemy', enemy: uid })
	if (card(e.code).name === 'Silver Twilight Acolyte') {
		g.agenda.doom++
		later(g, { k: 'checkDoom' })
	}
	now(g, { k: 'damage', inv: idx, dmg, hor, direct: false, src: nameOf(e.code) }, { k: 'afterAttack', enemy: uid, inv: idx })
	// Pursuing Motorcar attacks each other investigator in that vehicle too
	if (e.code === '07213' && i.vehicle)
		for (const x of active(g).filter((x) => x !== i && x.vehicle === i.vehicle)) later(g, { k: 'damage', inv: x.idx, dmg, hor, src: nameOf(e.code) })
	// Thomas Dawson: after an enemy attacks an investigator at your location, exhaust him: that investigator draws 1 card
	for (const x of active(g)) {
		const d = x.play.find((c) => c.code === '07082' && !c.exhausted)
		if (d && x.loc === i.loc) {
			d.exhausted = true
			later(g, { k: 'draw', inv: i.idx, n: 1 }, { k: 'say', text: `Thomas Dawson helps ${i.name} recover (draw 1).` })
			break
		}
	}
}
defineStep('afterAttack', (g, s, i) => {
	const e = enemy(g, s.enemy)
	if (e && i) sharedEncounter.attacked(g, e, i)
	if (e && i) S(g).attacked?.(g, e, i)
})
defineStep('attack', (g, s) => attack(g, s.enemy, s.inv, s.exhaust, s.aoo, s.any))

// ---------------------------------------------------------------- damage and horror
export function soakers(i: Investigator) {
	return i.play.filter((c) => {
		const p = pc(c.code)
		return p && ((p.hp ?? 0) > c.damage || (p.san ?? 0) > c.horror)
	})
}
function damage(g: Game, s: Step) {
	const i = g.invs[s.inv]
	if (!i || isOut(i)) return
	const dmg = s.dmg as number
	const hor = s.hor as number
	if (!dmg && !hor) return
	const canSoakD = dmg > 0 && i.play.some((c) => (pc(c.code)?.hp ?? 0) > c.damage)
	const canSoakH = hor > 0 && i.play.some((c) => (pc(c.code)?.san ?? 0) > c.horror)
	if (s.direct || (!canSoakD && !canSoakH)) {
		i.damage += dmg
		i.horror += hor
		weaknessDamage(g, i, dmg, hor)
		if (dmg || hor) say(g, `${i.name} takes ${[dmg && `${dmg} damage`, hor && `${hor} horror`].filter(Boolean).join(' and ')}${s.src ? ` (${s.src})` : ''}.`)
		now(g, { k: 'checkDefeat' })
		return
	}
	g.prompt = { kind: 'assign', inv: i.idx, damage: dmg, horror: hor, direct: false, source: s.src ?? '' }
}
function weaknessDamage(g: Game, i: Investigator, dmg: number, hor: number) {
	if (dmg && i.threat.some((t) => card(t.code).name === 'Hypochondria')) {
		now(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: true, src: 'Hypochondria' })
	}
	if (hor && i.threat.some((t) => card(t.code).name === 'Psychosis')) {
		now(g, { k: 'damage', inv: i.idx, dmg: 1, hor: 0, direct: true, src: 'Psychosis' })
	}
}

function assignIntent(g: Game, p: Extract<Prompt, { kind: 'assign' }>, it: Intent): boolean | void {
	if (it.t !== 'assign') return false
	const i = g.invs[p.inv]
	if (it.kind === 'damage' && p.damage <= 0) return false
	if (it.kind === 'horror' && p.horror <= 0) return false
	if (it.target === 'inv') {
		if (it.kind === 'damage') i.damage++
		else i.horror++
		if (it.kind === 'damage') p.assignedDamage = true
		else p.assignedHorror = true
	} else {
		const c = i.play.find((x) => x.uid === it.target)
		const p2 = c && pc(c.code)
		if (!c || !p2) return false
		if (it.kind === 'damage') {
			if ((p2.hp ?? 0) <= c.damage) return false
			c.damage++
		} else {
			if ((p2.san ?? 0) <= c.horror) return false
			c.horror++
		}
	}
	if (it.kind === 'damage') p.damage--
	else p.horror--
	if (p.damage <= 0 && p.horror <= 0) {
		g.prompt = null
		for (const c of i.play) {
			const p2 = pc(c.code)
			if ((p2.hp && c.damage >= p2.hp) || (p2.san && c.horror >= p2.san)) {
				say(g, `${p2.name} is defeated.`)
				discardInPlay(g, i, c)
			}
		}
		weaknessDamage(g, i, Number(!!p.assignedDamage), Number(!!p.assignedHorror))
		say(g, `${i.name} assigns the ${p.source ? p.source + ' ' : ''}damage and horror.`)
		now(g, { k: 'checkDefeat' })
	}
}

function checkDefeat(g: Game) {
	for (const i of g.invs) {
		if (isOut(i)) continue
		const dead = i.damage >= i.hp
		const mad = i.horror >= maxSan(g, i)
		if (!dead && !mad) continue
		defeatInv(g, i, dead, mad)
	}
	if (!active(g).length && !g.over) {
		g.steps = []
		g.notices = g.notices.filter((n) => n.kind === 'notice')
		later(g, { k: 'end', res: allOutRes(g) })
	}
}
export function allOutRes(g: Game) {
	const h = S(g).allOut
	if (h) return h(g)
	const ids = resolutionIds(g)
	if (g.invs.some((i) => i.resigned) && ids.includes('R1')) return 'R1'
	return ids.find((r) => r.startsWith('no_resolution')) ?? 'R1'
}
export function resolutionIds(g: Game): string[] {
	return RES_IDS[g.scenario] ?? ['no_resolution', 'R1']
}
const RES_IDS: Record<string, string[]> = {}
export function registerResolutions(id: string, ids: string[]) {
	RES_IDS[id] = ids
}
export function defeatInv(g: Game, i: Investigator, dead = false, mad = false, quiet = false) {
	i.defeated = true
	if (dead) i.physical++
	if (mad) i.mental++
	if (!quiet) say(g, `${i.name} is defeated${dead ? ' (physical trauma)' : ''}${mad ? ' (mental trauma)' : ''}.`)
	const l = loc(g, i.loc)
	if (l) {
		l.clues += i.clues
		dropKeys(g, i, l)
	}
	i.clues = 0
	i.keys = []
	i.vehicle = null
	for (const e of g.enemies) if (e.engaged === i.idx) e.engaged = null
	if (g.active === i.idx) g.active = null
	if (i.idx === g.lead && active(g).length) g.lead = active(g)[0].idx
}
export function resign(g: Game, i: Investigator, text?: string) {
	i.resigned = true
	i.clues = 0
	i.vehicle = null
	for (const e of g.enemies) if (e.engaged === i.idx) e.engaged = null
	say(g, text ?? `${i.name} resigns.`)
	if (i.idx === g.lead && active(g).length) g.lead = active(g)[0].idx
	if (!active(g).length) {
		g.steps = []
		later(g, { k: 'end', res: allOutRes(g) })
	} else if (g.active === i.idx) now(g, { k: 'endTurn', inv: i.idx })
}

export function endScenario(g: Game, res: string) {
	if (g.over) return
	S(g).finish?.(g, res)
	// locations with Victory X and no clues go to the victory display
	for (const l of g.locs) if (l.revealed && l.clues === 0 && ENC[l.code]?.victory && !g.victory.includes(l.code)) g.victory.push(l.code)
	const xp = g.victory.reduce((n, c) => n + (ENC[c]?.victory ?? 0), 0)
	const trauma: Record<number, { physical: number; mental: number }> = {}
	for (const i of g.invs) trauma[i.idx] = { physical: i.physical, mental: i.mental }
	g.over = { resolution: res, xp, trauma, answers: { ...(g.sd.answers ?? {}), earn_xp: xp }, effects: g.sd.effects ?? [], gained: g.sd.gained ?? {}, lost: g.sd.lost ?? {} }
	g.prompt = null
	g.steps = []
	g.notices = []
	say(g, res.startsWith('no_resolution') ? 'No resolution was reached.' : `Resolution ${res.slice(1)}.`)
}
/** A campaign guide effect to apply when the scenario ends (campaign_log entries, crossing out, circling...). */
export function logEffect(g: Game, eff: Record<string, any>) {
	g.sd.effects = [...(g.sd.effects ?? []), eff]
}
export const record = (g: Game, section: string, id: string, text: string) => logEffect(g, { type: 'campaign_log', section, id, text })
/** Remember an answer to a campaign guide question (used when the scenario ends). */
export function answer(g: Game, step: string, value: any) {
	g.sd.answers = { ...(g.sd.answers ?? {}), [step]: value }
}
export function gainCard(g: Game, i: Investigator, code: string) {
	g.sd.gained = { ...(g.sd.gained ?? {}) }
	g.sd.gained[i.idx] = [...(g.sd.gained[i.idx] ?? []), code]
}

// ---------------------------------------------------------------- clues
export function discover(g: Game, i: Investigator, n: number, investigating = false) {
	const l = loc(g, i.loc)
	if (!l) return
	if (g.enemies.some((e) => e.code === '01121b' && e.engaged === i.idx)) return say(g, 'The Masked Hunter keeps you from discovering clues.')
	const h = S(g).canDiscover
	if (h && !h(g, i, l, investigating)) return say(g, `No clues can be discovered at ${locName(l)} right now.`)
	const k = Math.min(n, l.clues)
	if (!k) return
	l.clues -= k
	i.clues += k
	say(g, `${i.name} discovers ${k} clue${k > 1 ? 's' : ''} at ${locName(l)}.`)
	if (l.clues === 0) later(g, { k: 'lastClue', loc: l.id, inv: i.idx })
}
defineStep('lastClue', (g, s, i) => {
	const l = loc(g, s.loc)
	if (l && i) sharedEncounter.lastClue(g, l, i)
	if (l && i) S(g).lastClue?.(g, l, i)
})

// ---------------------------------------------------------------- playing cards
export function discardFromHand(g: Game, i: Investigator, c: PlayerCard) {
	i.hand = i.hand.filter((x) => x.uid !== c.uid)
	i.discard.push({ uid: c.uid, code: c.code })
}
export function discardRandom(g: Game, i: Investigator, n: number, src: string) {
	for (let k = 0; k < n && i.hand.length; k++) {
		const c = i.hand[pick(i.hand.length, rng(g))]
		discardFromHand(g, i, c)
		say(g, `${i.name} discards ${nameOf(c.code)} at random (${src}).`)
	}
}
export function discardInPlay(g: Game, i: Investigator, c: InPlay) {
	i.play = i.play.filter((x) => x.uid !== c.uid)
	if (c.enc) {
		// story assets leave play to the side (they can come back)
		if (c.keys?.length) i.keys.push(...c.keys)
		if (c.code === '07150') g.sd.lost = { ...(g.sd.lost ?? {}), [i.idx]: [...(g.sd.lost?.[i.idx] ?? []), '07150'] }
		return
	}
	i.discard.push({ uid: c.uid, code: c.code })
}

function ensureAssetSlots(g: Game, i: Investigator, played: InPlay) {
	for (const slot of new Set(slotsOf(played.code))) {
		const used = i.play.filter((x) => !x.noSlot).flatMap((x) => slotsOf(x.code)).filter((s) => s === slot).length
		if (used <= (SLOT_LIMIT[slot] ?? 1)) continue
		const opts = i.play.filter((x) => x.uid !== played.uid && !x.noSlot && slotsOf(x.code).includes(slot) && !pc(x.code)?.permanent)
		if (!opts.length) {
			discardInPlay(g, i, played)
			return
		}
		g.prompt = {
			kind: 'choose', inv: i.idx, title: `Too many ${slot} slots: discard an asset`,
			options: opts.map((x) => ({ id: String(x.uid), label: nameOf(x.code), code: x.code })),
			then: 'slotDiscard', data: played.uid,
		}
		return
	}
}

function playCard(g: Game, i: Investigator, uid: number, paid: boolean) {
	if (isOut(i)) return
	const c = i.hand.find((x) => x.uid === uid)
	if (!c) return
	const p = PCARDS[c.code]
	if (!paid) i.resources -= p.cost ?? 0
	i.hand = i.hand.filter((x) => x !== c)
	say(g, `${i.name} plays ${p.name}.`)
	if (p.type === 'asset') {
		const ip = inPlay(g, c, i.idx)
		i.play.push(ip)
		ensureAssetSlots(g, i, ip)
		// "When you play X" etc. and passive text the engine can't read is left to the player
		const t = (p.text ?? '').replace(/<[^>]+>/g, '')
		if (/^(Fast\. )?(When|After) .* (play|enters play)/m.test(t)) later(g, { k: 'manual', inv: i.idx, code: c.code, text: p.text ?? '' })
		return
	}
	// events
	i.discard.push({ uid: c.uid, code: c.code })
	const ev = eventEffects(c.code)
	for (const e of ev.effects) later(g, { k: 'eff', inv: i.idx, eff: e, src: c.code })
	if (!ev.effects.length) later(g, { k: 'manual', inv: i.idx, code: c.code, text: p.text ?? '' })
}

function runEff(g: Game, i: Investigator, e: Eff, src: string) {
	if (!i || isOut(i)) return
	const l = loc(g, i.loc)!
	switch (e.k) {
		case 'gain':
			gainRes(g, i, e.n)
			say(g, `${i.name} gains ${e.n} resource${e.n > 1 ? 's' : ''}.`)
			return
		case 'draw':
			drawPlayer(g, i, e.n)
			say(g, `${i.name} draws ${e.n} card${e.n > 1 ? 's' : ''}.`)
			return
		case 'discover':
			return discover(g, i, e.n)
		case 'heal': {
			const d = Math.min(e.dmg, i.damage)
			const h = Math.min(e.hor, i.horror)
			i.damage -= d
			i.horror -= h
			say(g, `${i.name} heals ${[d && `${d} damage`, h && `${h} horror`].filter(Boolean).join(' and ') || 'nothing'}.`)
			return
		}
		case 'investigate':
			if (!canInvestigate(g, i, l)) return say(g, `${locName(l)} cannot be investigated right now.`)
			now(g, testStep(g, i, e.skill ?? 'i', shroud(g, l), 'investigate', `${nameOf(src)}: investigate`, { target: l.id, bonus: e.bonus, extraClues: e.clues, bonusNote: e.bonus ? `${nameOf(src)} +${e.bonus}` : '' }))
			return
		case 'fight':
		case 'evade': {
			const opts = e.k === 'fight' ? fightTargets(g, i) : g.enemies.filter((x) => x.engaged === i.idx)
			if (!opts.length) return say(g, 'There is no enemy to target.')
			if (opts.length === 1) {
				if (e.k === 'fight') now(g, fightStep(g, i, opts[0], e.bonus, e.dmg, e.skill ?? 'c', nameOf(src)))
				else now(g, evadeStep(g, i, opts[0], e.bonus, e.skill ?? 'a'))
				return
			}
			g.prompt = {
				kind: 'choose',
				inv: i.idx,
				title: `${nameOf(src)}: choose an enemy`,
				options: opts.map((x) => ({ id: String(x.uid), label: nameOf(x.code), code: x.code })),
				then: 'pickTarget',
				data: { eff: e, src },
			}
			return
		}
		case 'move': {
			const opts = connected(g, l.id).filter((id) => canMoveTo(g, i, l, loc(g, id)!))
			if (!opts.length) return
			g.prompt = {
				kind: 'choose',
				inv: i.idx,
				title: `${nameOf(src)}: move to a connecting location`,
				options: opts.map((id) => {
					const x = loc(g, id)!
					return { id, label: locName(x), code: x.revealed ? x.code : undefined }
				}),
				then: 'pickMove',
			}
			return
		}
		case 'boost':
			say(g, `(${nameOf(src)}: +${e.n} — use it during a skill test.)`)
			return
		case 'manual':
			now(g, { k: 'manualEff', inv: i.idx, code: src, text: e.text })
			return
	}
}

// ---------------------------------------------------------------- skill tests
export interface TestOpts {
	target?: string | number
	bonus?: number
	bonusNote?: string
	extraDamage?: number
	extraClues?: number
	autoFailOn?: string
	onWin?: Step[]
	onFail?: Step[]
	tag?: string
}
export function testStep(g: Game, i: Investigator, skill: Skill, diff: number, kind: SkillTest['kind'], label: string, o: TestOpts = {}): Step {
	return {
		k: 'test',
		inv: i.idx,
		skill,
		diff,
		kind,
		label,
		target: o.target,
		bonus: o.bonus ?? 0,
		bonusNotes: o.bonusNote ? [o.bonusNote] : [],
		extraDamage: o.extraDamage ?? 0,
		extraClues: o.extraClues ?? 0,
		autoFailOn: o.autoFailOn,
		tag: o.tag,
		onWin: o.onWin ?? (kind === 'investigate' ? [{ k: 'investigated', inv: i.idx, loc: o.target, extra: o.extraClues ?? 0 }] : []),
		onFail: o.onFail ?? [],
	}
}
/** Let the investigator pick which skill to test ("Test [combat] (3) or [agility] (3)"). */
export function chooseTest(g: Game, i: Investigator, opts: [Skill, number][], label: string, o: TestOpts = {}) {
	if (opts.length === 1) return now(g, testStep(g, i, opts[0][0], opts[0][1], 'treachery', label, o))
	g.prompt = {
		kind: 'choose', inv: i.idx, title: `${label}: which skill?`,
		options: opts.map(([s, d]) => ({ id: `${s}${d}`, label: `${SKILL_NAME[s]} (${skillValue(g, i, s)}) vs ${d}` })),
		then: 'chosenTest', data: { label, o },
	}
}
defineStep('chosenTest', (g, s, i) => {
	if (!i) return
	const sk = String(s.choice)[0] as Skill
	const diff = Number(String(s.choice).slice(1))
	now(g, testStep(g, i, sk, diff, 'treachery', s.data.label, s.data.o))
})
export function lowestSkill(g: Game, i: Investigator): Skill {
	return [...SKILLS].sort((a, b) => skillValue(g, i, a) - skillValue(g, i, b))[0]
}
export function fightStep(g: Game, i: Investigator, e: Enemy, bonus: number, dmg: number, skill: Skill, src: string): Step {
	return testStep(g, i, skill, enemyStat(g, e, 'fight'), 'fight', `${src === 'Fight' ? 'Fight' : src + ': fight'} ${nameOf(e.code)}`, {
		target: e.uid,
		bonus,
		bonusNote: bonus ? `${src} +${bonus}` : '',
		extraDamage: dmg,
		onWin: [{ k: 'hitEnemy', inv: i.idx, enemy: e.uid, n: 1 }],
		onFail: retaliates(e) ? [{ k: 'retaliate', inv: i.idx, enemy: e.uid }] : [],
	})
}
export function evadeStep(g: Game, i: Investigator, e: Enemy, bonus: number, skill: Skill): Step {
	return testStep(g, i, skill, enemyStat(g, e, 'evade'), 'evade', `Evade ${nameOf(e.code)}`, {
		target: e.uid,
		bonus,
		bonusNote: bonus ? `+${bonus}` : '',
		onWin: [{ k: 'evaded', inv: i.idx, enemy: e.uid }],
		onFail: /\bAlert\b/.test(card(e.code).text ?? '') ? [{ k: 'retaliate', inv: i.idx, enemy: e.uid }] : [],
	})
}
const retaliates = (e: Enemy) => /\bRetaliate\b/.test(card(e.code).text ?? '')
defineStep('retaliate', (g, s, i) => {
	const e = enemy(g, s.enemy)
	if (!e || !i || e.exhausted) return
	say(g, `${nameOf(e.code)} strikes back!`)
	now(g, { k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false, any: true })
})

function startTest(g: Game, s: Step) {
	const i = g.invs[s.inv]
	if (isOut(i)) return
	g.test = {
		inv: s.inv,
		skill: s.skill,
		base: skillValue(g, i, s.skill, s.kind),
		diff: s.diff,
		kind: s.kind,
		source: s.label,
		target: s.target,
		label: s.label,
		committed: [],
		bonus: s.bonus ?? 0,
		bonusNotes: s.bonusNotes ?? [],
		extraDamage: s.extraDamage ?? 0,
		extraClues: s.extraClues ?? 0,
		autoFailOn: s.autoFailOn,
		onWin: s.onWin ?? [],
		onFail: s.onFail ?? [],
		after: [],
		tag: s.tag,
	}
	// Hunting Nightgaunt: double the negative modifier while evading it
	if (s.kind === 'evade' && enemy(g, s.target)?.code === '01172') g.test.doubleNeg = true
	g.prompt = { kind: 'commit', inv: s.inv }
}

export function iconsFor(code: string, s: Skill) {
	const ic = PCARDS[code]?.icons
	return (ic?.[s] ?? 0) + (ic?.x ?? 0)
}
export function testTotal(g: Game): number {
	const t = g.test!
	const icons = t.committed.reduce((n, c) => n + iconsFor(c.code, t.skill), 0)
	return Math.max(0, t.base + icons + t.bonus + (t.tokenValue ?? 0))
}

export function canCommit(g: Game, i: Investigator, c: PlayerCard): boolean {
	const t = g.test
	if (!t || isOut(i) || !iconsFor(c.code, t.skill)) return false
	if (i.idx === t.inv) return true
	if (t.tag && /Peril\./.test(ENC[t.tag]?.text ?? '')) return false
	return i.loc === g.invs[t.inv].loc && !t.committed.some((x) => x.owner === i.idx)
}

function commitIntent(g: Game, it: Intent): boolean | void {
	const t = g.test!
	const i = g.invs[t.inv]
	if (it.t === 'commit') {
		const already = t.committed.find((c) => c.uid === it.uid)
		if (already) {
			t.committed = t.committed.filter((c) => c !== already)
			g.invs[already.owner ?? t.inv].hand.push({ uid: already.uid, code: already.code })
			return
		}
		const owner = g.invs.find((x) => x.hand.some((c) => c.uid === it.uid))
		const inHand = owner?.hand.find((c) => c.uid === it.uid)
		if (!owner || !inHand || !canCommit(g, owner, inHand)) return false
		owner.hand = owner.hand.filter((c) => c !== inHand)
		t.committed.push({ ...inHand, owner: owner.idx })
		return
	}
	if (it.t === 'ability') return useAbility(g, i, it.uid, it.ab, true)
	if (it.t !== 'reveal') return false
	revealToken(g)
}

export function tokenValue(g: Game, tok: string, i: Investigator): TokenInfo {
	switch (tok) {
		case 'auto_fail':
			return { v: 0, note: 'Auto-fail token: skill counts as 0.', auto: true }
		case 'elder_sign': {
			const es = elderSign(i.code)
			return { v: es.n, note: `Elder sign: ${es.text}` }
		}
		case 'bless':
			return { v: 2, note: 'Bless: +2 (it returns to the token pool).' }
		case 'curse':
			return { v: -2, note: 'Curse: -2 (it returns to the token pool).' }
		case 'skull':
		case 'cultist':
		case 'tablet':
		case 'elder_thing':
			return S(g).token(g, tok, i)
	}
	return { v: Number(tok), note: '' }
}

/** Draw one token from the bag (bless and curse tokens go back to the pool). */
export function drawToken(g: Game): string {
	const tok = g.bag[pick(g.bag.length, rng(g))]
	if (tok === 'bless' || tok === 'curse') take(g.bag, tok)
	return tok
}
export const curses = (g: Game) => g.bag.filter((t) => t === 'curse').length
export function addTokens(g: Game, tok: 'curse' | 'bless', n: number) {
	const max = 10 - g.bag.filter((t) => t === tok).length
	const k = Math.max(0, Math.min(n, max))
	for (let x = 0; x < k; x++) g.bag.push(tok)
	if (k) say(g, `${k} ${tok} token${k > 1 ? 's are' : ' is'} added to the chaos bag.`)
	return k
}
export function removeTokens(g: Game, tok: 'curse' | 'bless', n: number) {
	let k = 0
	while (k < n && take(g.bag, tok)) k++
	if (k) say(g, `${k} ${tok} token${k > 1 ? 's are' : ' is'} removed from the chaos bag.`)
	return k
}

function revealToken(g: Game) {
	const t = g.test!
	const i = g.invs[t.inv]
	const tok = drawToken(g)
	const tv = tokenValue(g, tok, i)
	t.token = tok
	t.tokenValue = t.doubleNeg && tv.v < 0 ? tv.v * 2 : tv.v
	t.tokenNote = tv.note
	t.extra = []
	t.autoFail = !!tv.auto || (t.autoFailOn != null && tok === t.autoFailOn)
	if (t.autoFailOn && tok === t.autoFailOn) t.tokenNote = `${tv.note ? tv.note + ' ' : ''}Revealing this token makes you fail automatically.`
	// Aquatic Ambush: reveal an additional token while attacking an enemy at a flooded location
	if (g.agendaSide.includes('07185') && t.kind === 'fight' && (loc(g, enemy(g, t.target as number)?.loc)?.flood ?? 0) > 0) revealExtra(g)
	const h = S(g).tokenAfter
	if (h) h(g, t, tok, i)
	finishReveal(g)
}
/** Reveal another token and add its modifier ("reveal an additional chaos token"). */
export function revealExtra(g: Game): string {
	const t = g.test!
	const i = g.invs[t.inv]
	const tok = drawToken(g)
	const tv = tokenValue(g, tok, i)
	t.extra = [...(t.extra ?? []), tok]
	t.tokenValue = (t.tokenValue ?? 0) + (t.doubleNeg && tv.v < 0 ? tv.v * 2 : tv.v)
	if (tv.auto) t.autoFail = true
	t.tokenNote = [t.tokenNote, `Also revealed ${tok.replace('_', ' ')}${tv.note ? ': ' + tv.note : ''}`].filter(Boolean).join(' ')
	return tok
}
function finishReveal(g: Game) {
	const t = g.test!
	const i = g.invs[t.inv]
	let total = testTotal(g)
	if (t.token === 'auto_fail' || t.extra?.includes('auto_fail')) total = 0
	t.total = total
	t.success = !t.autoFail && total >= t.diff
	t.by = t.success ? total - t.diff : Math.max(1, t.diff - total)
	const toks = [t.token!, ...(t.extra ?? [])].map((x) => x.replace('_', ' ')).join(' + ')
	say(g, `${i.name} tests ${SKILL_NAME[t.skill]} (${t.label}): ${toks} → ${total} vs ${t.diff}: ${t.success ? 'success' : 'failure'}.`)
	g.prompt = { kind: 'result', inv: i.idx }
}

function testDone(g: Game) {
	const t = g.test
	if (!t) return
	const i = g.invs[t.inv]
	const steps: Step[] = []
	if (t.success) {
		const draws: Step[] = []
		for (const c of t.committed) {
			const b = skillBonus(c.code)
			const owner = c.owner ?? t.inv
			if (b.draw) draws.push({ k: 'draw', inv: owner, n: b.draw })
			if (t.kind === 'investigate') t.extraClues += b.clues
			if (t.kind === 'fight') t.extraDamage += b.dmg
			if (b.manual && PCARDS[c.code]?.type === 'skill') steps.push({ k: 'manualEff', inv: owner, code: c.code, text: PCARDS[c.code].text ?? '' })
		}
		for (const s of t.onWin) {
			if (s.k === 'investigated') steps.push({ ...s, extra: t.extraClues })
			else if (s.k === 'hitEnemy') steps.push({ ...s, n: 1 + t.extraDamage })
			else steps.push(s)
		}
		steps.push(...draws)
	} else {
		if (t.kind === 'fight' && typeof t.target === 'number') {
			const engaged = enemy(g, t.target)?.engaged
			if (engaged != null && engaged !== i.idx) steps.push({ k: 'damage', inv: engaged, dmg: 1 + t.extraDamage, hor: 0, src: t.label })
		}
		steps.push(...t.onFail)
	}
	for (const c of t.committed) g.invs[c.owner ?? t.inv].discard.push({ uid: c.uid, code: c.code })
	steps.push(...t.after)
	steps.push({ k: 'afterTest', t: { kind: t.kind, success: t.success, by: t.by, target: t.target, tag: t.tag, token: t.token, extra: t.extra, inv: t.inv } })
	steps.push({ k: 'clearTest' })
	now(g, ...steps)
}
defineStep('afterTest', (g, s) => {
	const i = g.invs[s.t.inv]
	if (!i) return
	sharedEncounter.testDone(g, s.t, i)
	const h = S(g).testDone
	if (h) h(g, s.t, i)
})

export function hitEnemy(g: Game, i: Investigator | null, uid: number, n: number) {
	const e = enemy(g, uid)
	if (!e) return
	// Winged One takes 1 fewer damage (min 1) except from Ranged, Firearm or Spell cards — the engine can't tell, so it applies always
	if (e.code === '07094' && n > 1) n -= 1
	e.damage += n
	say(g, `${i ? i.name : 'An effect'} deals ${n} damage to ${nameOf(e.code)}.`)
	if (e.code === '07293') addTokens(g, 'curse', 1) // Apostle of Dagon
	sharedEncounter.damaged(g, e, n)
	if (e.damage < enemyHp(g, e)) return
	defeatEnemy(g, e, i)
}
export function defeatEnemy(g: Game, e: Enemy, i: Investigator | null) {
	if (sharedEncounter.defeat(g, e, i)) return
	if (S(g).defeat?.(g, e, i)) return
	say(g, `${nameOf(e.code)} is defeated!`)
	g.enemies = g.enemies.filter((x) => x !== e)
	if (e.keys.length) {
		if (i) i.keys.push(...e.keys)
		else {
			const l = loc(g, e.loc)
			if (l) for (const k of e.keys) (l.keys.push(k), l.hiddenKeys.push(k))
		}
	}
	if (e.clues && i) i.clues += e.clues
	if (PCARDS[e.code]) {
		const owner = i ?? g.invs[0]
		owner.discard.push({ uid: e.uid, code: e.code })
	} else if (ENC[e.code]?.victory != null) g.victory.push(e.code)
	else g.encDiscard.push(e.code)
	if (hasTrait(e.code, 'deep one')) g.sd.deepOnes = (g.sd.deepOnes ?? 0) + 1
	sharedEncounter.defeated(g, e, i)
	S(g).defeated?.(g, e, i)
}
export function evade(g: Game, e: Enemy, i: Investigator, by: number) {
	e.exhausted = true
	e.engaged = null
	say(g, `${i.name} evades ${nameOf(e.code)}.`)
	sharedEncounter.evaded(g, e, i, by)
	S(g).evaded?.(g, e, i, by)
}

// ---------------------------------------------------------------- manual tools
function tool(g: Game, it: Extract<Intent, { t: 'tool' }>) {
	const i = g.invs[it.inv]
	if (!i) return false
	switch (it.what) {
		case 'res':
			i.resources = Math.max(0, i.resources + it.delta)
			break
		case 'clue':
			i.clues = Math.max(0, i.clues + it.delta)
			break
		case 'dmg':
			i.damage = Math.max(0, i.damage + it.delta)
			if (it.delta > 0) now(g, { k: 'checkDefeat' })
			break
		case 'hor':
			i.horror = Math.max(0, i.horror + it.delta)
			if (it.delta > 0) now(g, { k: 'checkDefeat' })
			break
		case 'draw':
			drawPlayer(g, i, 1)
			break
		case 'discover':
			discover(g, i, 1)
			break
		case 'action':
			i.actions = Math.max(0, i.actions + it.delta)
			break
		case 'doom':
			g.agenda.doom = Math.max(0, g.agenda.doom + it.delta)
			if (it.delta > 0) now(g, { k: 'checkDoom' })
			break
	}
	say(g, `(${i.name}: ${it.what} ${it.delta > 0 ? '+' : ''}${it.delta} by hand)`)
	if (g.prompt?.kind === 'turn') g.prompt = null
}
function toolCard(g: Game, it: Extract<Intent, { t: 'toolCard' }>) {
	for (const i of g.invs) {
		const c = i.play.find((x) => x.uid === it.uid)
		const h = i.hand.find((x) => x.uid === it.uid)
		if (c) {
			if (it.what === 'discard') discardInPlay(g, i, c)
			if (it.what === 'exhaust') c.exhausted = !c.exhausted
			if (it.what === 'uses') c.uses = Math.max(0, c.uses + (it.delta ?? -1))
			if (it.what === 'hand') (i.play = i.play.filter((x) => x !== c)), i.hand.push({ uid: c.uid, code: c.code })
			if (g.prompt?.kind === 'turn') g.prompt = null
			return
		}
		if (h && it.what === 'discard') {
			discardFromHand(g, i, h)
			if (g.prompt?.kind === 'turn') g.prompt = null
			return
		}
	}
	return false
}
function toolEnemy(g: Game, it: Extract<Intent, { t: 'toolEnemy' }>) {
	const e = enemy(g, it.uid)
	if (!e) return false
	if (it.what === 'damage') e.damage = Math.max(0, e.damage + (it.delta ?? 1))
	if (it.what === 'exhaust') e.exhausted = !e.exhausted
	if (it.what === 'defeat' || e.damage >= enemyHp(g, e)) {
		const by = g.active != null ? g.invs[g.active] : active(g)[0]
		if (by) hitEnemy(g, by, e.uid, Math.max(0, enemyHp(g, e) - e.damage))
	}
	if (g.prompt?.kind === 'turn') g.prompt = null
}
function toolMove(g: Game, it: Extract<Intent, { t: 'toolMove' }>) {
	const i = g.invs[it.inv]
	const l = loc(g, it.loc)
	if (!i || !l || isOut(i)) return false
	i.vehicle = null
	i.captured = false
	moveTo(g, i, l.id)
	say(g, `(${i.name} moved by hand)`)
	if (g.prompt?.kind === 'turn') g.prompt = null
}
function toolStage(g: Game, it: Extract<Intent, { t: 'toolStage' }>) {
	if (it.what === 'act') later(g, { k: 'advanceAct' })
	else later(g, { k: 'advanceAgenda' })
	say(g, `(the ${it.what} is advanced by hand)`)
	if (g.prompt?.kind === 'turn') g.prompt = null
}
function toolFlood(g: Game, it: Extract<Intent, { t: 'toolFlood' }>) {
	const l = loc(g, it.loc)
	if (!l) return false
	if (it.delta > 0) raiseFlood(g, l)
	else lowerFlood(g, l)
	if (g.prompt?.kind === 'turn') g.prompt = null
}

// ---------------------------------------------------------------- for the UI
export function abilityOptions(g: Game, i: Investigator, during: 'turn' | 'test') {
	const out: { uid: number | 'inv'; ab: number; code: string; label: string; ok: boolean }[] = []
	const list: { uid: number | 'inv'; code: string; exhausted: boolean; uses: number }[] = [{ uid: 'inv', code: i.code, exhausted: false, uses: 0 }, ...i.play.filter((c) => !SCRIPTED_ASSETS.includes(c.code))]
	for (const c of list)
		abilities(c.code).forEach((ab, idx) => {
			if (during === 'test' && (ab.timing === 'action' || !ab.effects.some((e) => e.k === 'boost'))) return
			if (during === 'turn' && ab.effects.every((e) => e.k === 'boost') && ab.effects.length) return
			const limitKey = `${c.code}#${idx}@${ab.limit === 'phase' ? 'phase' : ab.limit === 'game' ? 'game' : 'round'}`
			const ok =
				!(ab.exhaust && c.exhausted) &&
				!(ab.spend && c.uses < ab.spend.n) &&
				!(ab.resources && i.resources < ab.resources) &&
				!(ab.limit && i.used.includes(limitKey)) &&
				!(ab.timing === 'action' && i.actions < Math.max(1, ab.actions))
			out.push({ uid: c.uid, ab: idx, code: c.code, label: ab.text, ok })
		})
	return out
}
/** Story assets whose abilities are run by the scenario (shown as scenario actions instead). */
export const SCRIPTED_ASSETS = ['07082', '07083', '07150', '07151', '07178', '07179', '07180', '07181', '07211a', '07211b', '07212a', '07212b', '07300', '07300b']

export const strip = (t?: string) => (t ?? '').replace(/<[^>]+>/g, '').replace(/\[\[([^\]]+)\]\]/g, '$1')

export { SKILLS }
