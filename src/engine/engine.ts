// The rules. newGame() sets up The Pit of Despair; apply(game, intent) returns the next game state.
// Work waits in g.steps (plain data so games can be saved); anything the player must decide is g.prompt.
import { BAGS, ENC, FHV, GUIDE, PCARDS, SKILL_NAME, card, hasTrait, type Skill, SKILLS } from '../data/data'
import { abilities, boosts, eventEffects, isFast, skillBonus, slotsOf, SLOT_LIMIT, usesOf, elderSign, type Eff } from './cards'
import { pick, shuffle } from './rng'
import type { Difficulty, Enemy, Game, InPlay, Investigator, Key, Location, Option, PlayerCard, Prompt, SkillTest, Step, ValeState } from './types'

export * from './types'

// ---------------------------------------------------------------- codes used by the scenario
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
const DEEP_ONE_BULL = '07088'
const LURKING = '07089'
const ASSAULT = '07090'
const UNDERTOW = '07091'
const RISING = '07092'
const RIPTIDE = '07093'
const MEMENTO = '07096'
const FRACTURED = '07097'
const OBLIVION = '07098'
const RATS = '01159'
const YOUNG_DEEP_ONE = '01181'
const DREAMS = '01182'

/** Basic weaknesses the game runs by itself (the random weakness is drawn from these). */
export const AUTO_WEAKNESSES = ['Amnesia', 'Paranoia', 'Haunted', 'Psychosis', 'Hypochondria', 'Mob Enforcer', 'Silver Twilight Acolyte', 'Stubborn Detective']
export const weaknessPool = (): string[] =>
	AUTO_WEAKNESSES.map((n) => Object.values(PCARDS).find((c) => c.name === n && c.subtype === 'basicweakness')?.code).filter(
		(c): c is string => !!c,
	)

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
	/** Hemlock Vale: parley with a resident at your location */
	| { t: 'parley'; code: string }
	| { t: 'advanceAct' }
	| { t: 'endTurn' }
	| { t: 'commit'; uid: number }
	/** call off the action being taken (see canCancel) */
	| { t: 'cancel' }
	| { t: 'reveal' }
	| { t: 'choose'; id: string }
	| { t: 'pickHand'; uids: number[] }
	| { t: 'assign'; target: 'inv' | number; kind: 'damage' | 'horror' }
	| { t: 'tool'; inv: number; what: 'res' | 'clue' | 'dmg' | 'hor' | 'draw' | 'discover' | 'action'; delta: number }
	| { t: 'toolCard'; uid: number; what: 'discard' | 'exhaust' | 'uses' | 'hand'; delta?: number }
	| { t: 'toolEnemy'; uid: number; what: 'damage' | 'exhaust' | 'defeat'; delta?: number }

export interface Setup {
	investigators: { code: string; deck: string[] }[]
	difficulty: Difficulty
	seed: number
	removedTokens?: string[]
	/** which scenario to set up (default The Pit of Despair) */
	scenario?: Game['scenario']
}

// ---------------------------------------------------------------- small helpers
const rng = (g: Game) => g as unknown as { seed: number }
const say = (g: Game, s: string) => {
	g.log.push(s)
	if (g.log.length > 300) g.log.splice(0, g.log.length - 300)
}
const now = (g: Game, ...s: Step[]) => g.steps.unshift(...s)
const later = (g: Game, ...s: Step[]) => g.steps.push(...s)
export const inv = (g: Game, i: number) => g.invs[i]
export const loc = (g: Game, id: string | null) => g.locs.find((l) => l.id === id)
export const enemy = (g: Game, uid: number) => g.enemies.find((e) => e.uid === uid)
export const nameOf = (code: string) => card(code).name
const active = (g: Game) => g.invs.filter((i) => !i.defeated && !i.resigned)
const isOut = (i: Investigator) => i.defeated || i.resigned
const players = (g: Game) => g.invs.length

export function locAt(g: Game, x: number, y: number) {
	return g.locs.find((l) => l.x === x && l.y === y)
}
/** Locations next to each other (up, down, left, right) are connected in the Pit. */
export function connected(g: Game, id: string): string[] {
	const l = loc(g, id)
	if (!l) return []
	if (isVale(g)) return valeConnected(g, l)
	return [
		[0, -1],
		[0, 1],
		[-1, 0],
		[1, 0],
	]
		.map(([dx, dy]) => locAt(g, l.x + dx, l.y + dy)?.id)
		.filter((x): x is string => !!x)
}
function distances(g: Game, from: string): Record<string, number> {
	const d: Record<string, number> = { [from]: 0 }
	const q = [from]
	while (q.length) {
		const cur = q.shift()!
		for (const n of connected(g, cur)) if (d[n] == null) (d[n] = d[cur] + 1), q.push(n)
	}
	return d
}

export function shroud(g: Game, l: Location): number {
	const c = ENC[l.code]
	let s = c?.shroud ?? 0
	if (l.code === PIT.tidalPool) s += l.flood
	if (l.code === PIT.bonePit) s -= g.invs.filter((i) => i.loc === l.id && !isOut(i)).reduce((n, i) => n + i.keys.length, 0)
	return Math.max(0, s)
}
export function enemyHp(g: Game, e: Enemy) {
	const c = card(e.code) as { hp?: number; hpPer?: boolean }
	return (c.hp ?? 1) * (c.hpPer ? players(g) : 1)
}
export function enemyStat(g: Game, e: Enemy, s: 'fight' | 'evade') {
	return (card(e.code) as { fight?: number; evade?: number })[s] ?? 0
}
export function maxSan(g: Game, i: Investigator) {
	return i.san - i.threat.filter((t) => t.code === DREAMS).length
}
export function skillValue(g: Game, i: Investigator, s: Skill, kind?: SkillTest['kind']): number {
	let v = i.skills[s]
	for (const c of i.play) for (const b of boosts(c.code)) if (b.skill === s && (!b.when || b.when === kind)) v += b.n
	for (const t of i.threat) {
		if (t.code === DREAMS && s === 'w') v -= 1
		if (card(t.code).name === 'Haunted') v -= 1
	}
	return Math.max(0, v)
}
const key = (k: string) => k[0].toUpperCase() + k.slice(1)

function drawPlayer(g: Game, i: Investigator, n = 1) {
	if (n < 1 || isOut(i)) return
	const steps: Step[] = []
	if (!i.deck.length) {
		if (!i.discard.length) return
		i.deck = shuffle(i.discard, rng(g))
		i.discard = []
		steps.push({ k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Empty deck' })
	}
	const c = i.deck.shift()!
	const pc = PCARDS[c.code]
	if (pc?.subtype && ['treachery', 'enemy'].includes(pc.type)) {
		say(g, `${i.name} draws ${pc.name}.`)
		steps.push({ k: 'weakness', inv: i.idx, uid: c.uid, code: c.code })
	} else i.hand.push(c)
	if (n > 1) steps.push({ k: 'draw', inv: i.idx, n: n - 1 })
	now(g, ...steps)
}

// ---------------------------------------------------------------- set up
export function newGame(s: Setup): Game {
	const g: Game = {
		v: 1,
		seed: s.seed,
		uid: 1,
		scenario: s.scenario ?? 'the_pit_of_despair',
		campaign: s.scenario === 'fhv_prologue' ? 'fhv' : 'tic',
		difficulty: s.difficulty,
		bag: [],
		round: 1,
		phase: 'investigation',
		lead: 0,
		active: null,
		invs: [],
		locs: [],
		enemies: [],
		act: { stage: 1, clues: 0 },
		agenda: { stage: 1, doom: 0 },
		encDeck: [],
		encDiscard: [],
		setAside: [],
		tidal: null,
		depths: null,
		keysAside: { up: ['blue', 'green'], down: [] },
		victory: [],
		floodMode: 0,
		steps: [],
		prompt: null,
		notices: [],
		test: null,
		log: [],
		flashbacks: [],
		memories: [],
		removedTokens: s.removedTokens ?? [],
		over: null,
		turnFlags: {},
	}
	const bag = [...(g.campaign === 'fhv' ? FHV.bags : BAGS)[s.difficulty]]
	for (const t of g.removedTokens) {
		const i = bag.indexOf(t)
		if (i >= 0) bag.splice(i, 1)
	}
	g.bag = bag
	g.keysAside.down = shuffle<Key>(['red', 'yellow', 'purple'], rng(g))

	s.investigators.forEach((p, idx) => {
		const c = PCARDS[p.code]
		const i: Investigator = {
			idx,
			code: p.code,
			name: c.name,
			skills: { ...c.skills! },
			hp: c.hp ?? 7,
			san: c.san ?? 7,
			damage: 0,
			horror: 0,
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
		}
		const deck = p.deck.map((code) => ({ uid: g.uid++, code }))
		// permanent cards start in play
		for (const pc of deck.filter((x) => PCARDS[x.code]?.permanent)) i.play.push(inPlay(g, pc, idx))
		i.deck = shuffle(
			deck.filter((x) => !PCARDS[x.code]?.permanent),
			rng(g),
		)
		g.invs.push(i)
	})
	if (g.scenario === 'fhv_prologue') {
		setupVale(g)
		run(g)
		return g
	}

	// Locations: Unfamiliar Chamber plus three random Tidal Tunnels below, left and right of it.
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

	// encounter deck
	const enc: string[] = []
	const sets = ['the_pit_of_despair', 'creatures_of_the_deep', 'flooded_caverns', 'rising_tide', 'shattered_memories', 'agents_of_cthulhu', 'rats']
	for (const c of Object.values(ENC)) {
		if (!sets.includes(c.set)) continue
		if (!['enemy', 'treachery'].includes(c.type)) continue
		if ([PIT.amalgam, PIT.blindsense, PIT.fromDepths].includes(c.code)) continue
		if (c.set === 'creatures_of_the_deep' && c.code > '07090') continue
		for (let k = 0; k < c.qty; k++) enc.push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))

	for (const i of g.invs) drawOpening(g, i)
	say(g, 'The Pit of Despair begins.')
	g.steps = []
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'phase', p: 'investigation' })
	run(g)
	return g
}

function drawOpening(g: Game, i: Investigator, aside: PlayerCard[] = []) {
	while (i.hand.length < 5 && i.deck.length) {
		const c = i.deck.shift()!
		if (PCARDS[c.code]?.subtype) aside.push(c)
		else i.hand.push(c)
	}
	i.deck = shuffle([...i.deck, ...aside], rng(g))
}

function addLoc(g: Game, code: string, x: number, y: number): Location {
	const l: Location = { id: 'L' + g.uid++, code, revealed: false, clues: 0, doom: 0, flood: 0, keys: [], hiddenKeys: [], x, y }
	g.locs.push(l)
	return l
}
function clueValue(g: Game, code: string) {
	const c = ENC[code]
	return (c?.clues ?? 0) * (c?.cluesFixed ? 1 : players(g))
}
function placeKeyFacedown(g: Game, l: Location) {
	const k = g.keysAside.down.splice(pick(Math.max(1, g.keysAside.down.length), rng(g)), 1)[0]
	if (!k) return
	l.keys.push('?')
	l.hiddenKeys.push(k)
	say(g, `A facedown key is placed on ${nameOf(l.code)}.`)
}
function inPlay(g: Game, c: PlayerCard, owner: number): InPlay {
	const u = usesOf(c.code)
	return { ...c, owner, exhausted: false, damage: 0, horror: 0, uses: u?.n ?? 0, useKind: u?.kind ?? '', doom: 0, clues: 0 }
}

// ---------------------------------------------------------------- the loop
export function apply(g0: Game, intent: Intent): Game {
	if (intent.t === 'cancel') return cancelAction(g0)
	const g: Game = structuredClone(g0)
	if (g.over || handle(g, intent) === false) return g0
	// an action taken from the turn can be called off until something new is learned
	const fromTurn = g0.prompt?.kind === 'turn' && intent.t !== 'endTurn' && !intent.t.startsWith('tool')
	const provoked = g.steps.some((s) => s.k === 'enemyAttacksFor')
	if (fromTurn) g.undoAction = provoked ? null : { ...g0, undoAction: null }
	run(g)
	if (!CANCELLABLE.includes(g.prompt?.kind as string) || g.test?.token != null || g.over) g.undoAction = null
	return g
}

const CANCELLABLE = ['commit', 'choose', 'pickHand']
/** Can the action being taken still be called off (before its token is revealed)? */
export function canCancel(g: Game): boolean {
	return !!g.undoAction && CANCELLABLE.includes(g.prompt?.kind as string) && g.test?.token == null && !g.over
}
function cancelAction(g0: Game): Game {
	if (!canCancel(g0)) return g0
	const g: Game = structuredClone(g0.undoAction!)
	const who = g.prompt && 'inv' in g.prompt ? g.invs[g.prompt.inv]?.name : undefined
	say(g, `${who ?? 'The investigator'} changes their mind.`)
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
		if (++guard > 5000) throw new Error('engine loop')
	}
}

function notice(g: Game, p: Prompt) {
	g.notices.push(p)
}

// ---------------------------------------------------------------- intents
function handle(g: Game, it: Intent): boolean | void {
	const p = g.prompt
	// manual tools are always allowed
	if (it.t === 'tool') return tool(g, it)
	if (it.t === 'toolCard') return toolCard(g, it)
	if (it.t === 'toolEnemy') return toolEnemy(g, it)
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
			if (i && !isOut(i)) i.resources += s.n
			return
		case 'discover':
			if (i) discover(g, i, s.n)
			return
		case 'test':
			return startTest(g, s as unknown as SkillTest & { k: string })
		case 'testDone':
			return testDone(g)
		case 'revealEnc':
			return revealEncounter(g, g.invs[s.inv], s.code)
		case 'surge':
			if (i && !isOut(i)) drawEncounter(g, i)
			return
		case 'spawnEngaged':
			return spawnEngaged(g, s.code, g.invs[s.inv])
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
		case 'placeAround':
			return placeAround(g, s.loc)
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
		default:
			if (s.k.startsWith('vale')) return valeStep(g, s)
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
		later(g, { k: 'phase', p: 'investigation' })
	} else if (p === 'investigation') {
		say(g, `— Round ${g.round}: Investigation phase —`)
		for (const i of g.invs) (i.turnDone = false), (i.actions = 3)
		later(g, { k: 'nextTurn' })
	} else if (p === 'enemy') {
		say(g, '— Enemy phase —')
		later(g, { k: 'enemyMoves' }, { k: 'enemyAttacks' }, { k: 'phase', p: 'upkeep' })
	} else if (p === 'upkeep') {
		say(g, '— Upkeep phase —')
		later(g, { k: 'upkeep' })
	}
}
function rotate(g: Game) {
	return [...g.invs.slice(g.lead), ...g.invs.slice(0, g.lead)].filter((i) => !isOut(i))
}

function nextTurn(g: Game) {
	if (g.over) return
	const left = rotate(g).filter((i) => !i.turnDone)
	if (!left.length) return later(g, { k: 'phase', p: 'enemy' })
	if (left.length === 1) return now(g, { k: 'turnStart', inv: left[0].idx })
	g.prompt = { kind: 'pickInv', options: left.map((i) => i.idx) }
}

function turnStart(g: Game, i: Investigator) {
	g.active = i.idx
	i.actions = 3
	const l = loc(g, i.loc)
	i.gasping = !!l && l.flood === 2
	i.breathed = false
	if (i.gasping) say(g, `${i.name} begins the turn at a fully flooded location and struggles for air!`)
}

function endTurn(g: Game, i: Investigator) {
	if (i.turnDone) return
	i.turnDone = true
	g.active = null
	g.turnFlags = {}
	say(g, `${i.name} ends their turn.`)
	const l = loc(g, i.loc)
	if (!isOut(i)) {
		if (i.gasping && !i.breathed) {
			say(g, `${i.name} runs out of air: 5 direct damage.`)
			now(g, { k: 'damage', inv: i.idx, dmg: 5, hor: 0, direct: true, src: 'Struggle for air' })
		}
		if (l?.code === PIT.fishGraveyard && l.revealed && !i.keys.length) {
			say(g, `Fish Graveyard: ${i.name} controls no key and takes 1 horror.`)
			later(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Fish Graveyard' })
		}
		if (canAdvanceAct(g)) later(g, { k: 'askAct', inv: i.idx })
	}
	later(g, { k: 'nextTurn' })
}

function upkeep(g: Game) {
	if (g.vale) g.vale.round = []
	for (const i of g.invs) {
		i.used = i.used.filter((u) => !u.endsWith('@round'))
		for (const c of i.play) c.exhausted = false
	}
	for (const e of g.enemies) e.exhausted = false
	engageAll(g)
	const order = rotate(g)
	now(g,
		...order.map((i) => ({ k: 'draw', inv: i.idx, n: 1 })),
		...order.map((i) => ({ k: 'gain', inv: i.idx, n: 1 })),
		...order.map((i) => ({ k: 'handSize', inv: i.idx })),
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
	return ENC[(isVale(g) ? [VALE.agenda] : PIT.agendas)[g.agenda.stage - 1]]
}
export function actCard(g: Game) {
	return ENC[(isVale(g) ? [VALE.act] : PIT.acts)[g.act.stage - 1]]
}
function checkDoom(g: Game) {
	if (totalDoom(g) >= (agendaCard(g).doom ?? 99)) now(g, { k: 'advanceAgenda' })
}
export function actClues(g: Game) {
	const a = actCard(g)
	return a.clues ? a.clues * (a.cluesFixed ? 1 : players(g)) : 0
}
export function canAdvanceAct(g: Game) {
	if (g.act.stage !== 1 || isVale(g)) return false
	const have = active(g).reduce((n, i) => n + i.clues, 0)
	return have >= actClues(g)
}

function advanceAgenda(g: Game) {
	if (isVale(g)) return valeAgendaEnds(g)
	const a = agendaCard(g)
	g.agenda.doom = 0
	for (const e of g.enemies) e.doom = 0
	for (const l of g.locs) l.doom = 0
	for (const i of g.invs) for (const c of [...i.play, ...i.threat]) c.doom = 0
	say(g, `The agenda advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	if (g.agenda.stage === 1) {
		for (const l of g.locs) if (l.revealed) raiseFlood(g, l)
		g.floodMode = 1
		g.agenda.stage = 2
	} else if (g.agenda.stage === 2) {
		for (const l of g.locs) if (l.revealed) setFlood(g, l, 2)
		g.floodMode = 2
		g.agenda.stage = 3
	} else {
		for (const i of active(g)) {
			i.defeated = true
			i.physical++
			say(g, `${i.name} is defeated and suffers 1 physical trauma.`)
		}
		later(g, { k: 'end', res: 'no_resolution_defeated' })
	}
}

function advanceAct(g: Game) {
	if (g.act.stage === 1) {
		// spend the clues as a group, starting with the active investigator
		let need = actClues(g)
		const order = g.active != null ? [g.invs[g.active], ...active(g).filter((i) => i.idx !== g.active)] : active(g)
		for (const i of order) {
			const k = Math.min(need, i.clues)
			i.clues -= k
			need -= k
		}
		const a = actCard(g)
		say(g, `The act advances: ${a.backName}.`)
		notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
		g.act.stage = 2
		// The Amalgam
		take(g.setAside, PIT.amalgam)
		const lead = active(g).find((i) => i.idx === g.lead) ?? active(g)[0]
		// encounter deck
		const extra = [PIT.blindsense, PIT.blindsense, PIT.fromDepths, PIT.fromDepths, PIT.fromDepths]
		for (const c of extra) take(g.setAside, c)
		g.encDeck = shuffle([...g.encDeck, ...g.encDiscard, ...extra], rng(g))
		g.encDiscard = []
		// Tidal Tunnel deck
		const tunnels = g.setAside.filter((c) => ENC[c]?.type === 'location')
		g.setAside = g.setAside.filter((c) => ENC[c]?.type !== 'location')
		g.tidal = shuffle(tunnels, rng(g))
		for (const l of g.locs.filter((l) => l.revealed)) placeAround(g, l.id)
		notice(g, flashbackNotice(g, 1))
		if (lead) now(g, { k: 'spawnEngaged', code: PIT.amalgam, inv: lead.idx })
	} else {
		say(g, 'Each surviving investigator has escaped the pit.')
		later(g, { k: 'end', res: 'R1' })
	}
}
const take = (arr: string[], code: string) => {
	const i = arr.indexOf(code)
	if (i >= 0) arr.splice(i, 1)
}

// ---------------------------------------------------------------- locations, floods and keys
function raiseFlood(g: Game, l: Location): boolean {
	const max = l.code === PIT.undergroundRiver ? 1 : 2
	if (l.flood >= max) return false
	l.flood = (l.flood + 1) as 1 | 2
	say(g, `${nameOf(l.code)} is now ${l.flood === 2 ? 'fully' : 'partially'} flooded.`)
	return true
}
function setFlood(g: Game, l: Location, lvl: 1 | 2) {
	const max = l.code === PIT.undergroundRiver ? 1 : 2
	const to = Math.min(lvl, max) as 1 | 2
	if (l.flood >= to) return
	l.flood = to
	say(g, `${nameOf(l.code)} is now ${to === 2 ? 'fully' : 'partially'} flooded.`)
}

function revealLocation(g: Game, id: string) {
	const l = loc(g, id)
	if (!l || l.revealed) return
	l.revealed = true
	l.clues = clueValue(g, l.code)
	say(g, `${nameOf(l.code)} is revealed.`)
	notice(g, { kind: 'notice', style: 'location', title: nameOf(l.code), code: l.code })
	if (g.floodMode === 1) raiseFlood(g, l)
	if (g.floodMode === 2) setFlood(g, l, 2)
	switch (l.code) {
		case PIT.tidalPool:
		case PIT.unfamiliar:
			placeKeyFacedown(g, l)
			break
		case PIT.idol:
			if (g.keysAside.up.includes('blue')) {
				g.keysAside.up = g.keysAside.up.filter((k) => k !== 'blue')
				l.keys.push('blue')
				l.hiddenKeys.push('blue')
				say(g, 'The blue key is placed on Idol Chamber.')
			}
			break
		case PIT.sealedExit:
		case PIT.underwaterCavern:
			setFlood(g, l, 2)
			break
		case PIT.undergroundRiver:
			raiseFlood(g, l)
			break
	}
	if (g.act.stage === 2) placeAround(g, l.id)
}

function placeAround(g: Game, id: string) {
	const l = loc(g, id)
	if (!l || !g.tidal) return
	for (const [dx, dy] of [
		[0, 1],
		[-1, 0],
		[1, 0],
	]) {
		if (!g.tidal.length) return
		if (locAt(g, l.x + dx, l.y + dy)) continue
		const code = g.tidal.shift()!
		addLoc(g, code, l.x + dx, l.y + dy)
		say(g, 'A Tidal Tunnel emerges.')
	}
}

export function takeableKeys(g: Game, i: Investigator): Location | null {
	const l = loc(g, i.loc)
	return l && l.revealed && l.keys.length && l.clues === 0 ? l : null
}
function takeKeys(g: Game, i: Investigator, l: Location) {
	for (let k = 0; k < l.keys.length; k++) {
		const real = l.keys[k] === '?' ? l.hiddenKeys[k] : (l.keys[k] as Key)
		i.keys.push(real)
		say(g, `${i.name} takes the ${real} key.`)
	}
	l.keys = []
	l.hiddenKeys = []
}

/** Flashback abilities on locations, the Altar, the Sealed Exit and Underwater Cavern. */
export function locAbilities(g: Game, i: Investigator): { what: string; label: string; action: boolean; code?: string }[] {
	const l = loc(g, i.loc)
	if (!l || !l.revealed) return []
	if (isVale(g)) return valeLocAbilities(g, i, l)
	const out: ReturnType<typeof locAbilities> = []
	if (takeableKeys(g, i)) out.push({ what: 'keys', label: 'Take the key' + (l.keys.length > 1 ? 's' : ''), action: false })
	const fb: Record<string, [number, Key]> = { [PIT.bonePit]: [2, 'yellow'], [PIT.fishGraveyard]: [3, 'red'], [PIT.idol]: [4, 'purple'] }
	const f = fb[l.code]
	if (f && l.clues === 0 && i.keys.includes(f[1]) && !g.flashbacks.includes(f[0])) out.push({ what: 'flashback', label: `Read Flashback ${'I'.repeat(f[0]).replace('IIII', 'IV')}`, action: false })
	if (l.code === PIT.altar && g.keysAside.up.includes('green')) {
		const here = active(g).filter((x) => x.loc === l.id)
		const keys = here.flatMap((x) => x.keys)
		const okKeys = keys.includes('blue') || keys.filter((k) => k !== 'blue').length >= 3
		const clues = here.reduce((n, x) => n + x.clues, 0)
		if (okKeys && clues >= 2 * players(g)) out.push({ what: 'altar', label: `Spend ${2 * players(g)} clues: take the green key`, action: true })
	}
	if (l.code === PIT.sealedExit && i.keys.includes('green')) out.push({ what: 'exit', label: 'Resign: swim to freedom', action: true })
	if (l.code === PIT.underwaterCavern && g.locs.some((x) => x.id !== l.id && x.flood > 0 && hasTrait(x.code, 'cave') && x.revealed))
		out.push({ what: 'cavern', label: 'Swim to a flooded cave', action: true })
	return out
}

function flashbackNotice(g: Game, n: number): Prompt {
	g.flashbacks.push(n)
	const memory: Record<number, [string, string | null]> = {
		1: ['a meeting with Thomas Dawson', null],
		2: ['a battle with a horrifying devil', 'cultist'],
		3: ['a decision to stick together', 'tablet'],
		4: ['an encounter with a secret cult', 'elder_thing'],
	}
	const [mem, token] = memory[n]
	g.memories.push(mem)
	let extra = `Memory recovered: ${mem}.`
	if (token) {
		take(g.bag, token)
		g.removedTokens.push(token)
		extra += ` 1 ${token.replace('_', ' ')} token is removed from the chaos bag for the rest of the campaign.`
	}
	say(g, `Flashback ${n}: ${extra}`)
	return { kind: 'notice', style: 'story', title: `Flashback ${['', 'I', 'II', 'III', 'IV'][n]}`, story: `flashback_${n}_story`, text: extra }
}

// ---------------------------------------------------------------- the active turn
const ACTION_COST = 1
function spendAction(g: Game, i: Investigator, n = ACTION_COST, provoke = true) {
	i.actions -= n
	if (provoke) {
		const attacks = g.enemies.filter((e) => e.engaged === i.idx && !e.exhausted).map((e) => e.uid)
		if (attacks.length) now(g, { k: 'enemyAttacksFor', inv: i.idx, attacks })
	}
}

export function playable(g: Game, i: Investigator, c: PlayerCard): { ok: boolean; why?: string; fast: boolean } {
	const pc = PCARDS[c.code]
	const fast = isFast(c.code)
	if (!pc || !['asset', 'event'].includes(pc.type)) return { ok: false, why: 'Skills are committed to tests', fast }
	if ((pc.cost ?? 0) > i.resources) return { ok: false, why: 'Not enough resources', fast }
	if (!fast && i.actions < 1) return { ok: false, why: 'No actions left', fast }
	if (pc.type === 'asset') {
		const slots = slotsOf(c.code)
		const fixed = i.play.filter((x) => PCARDS[x.code]?.permanent).flatMap((x) => slotsOf(x.code))
		if (slots.some((slot) => [...fixed, ...slots].filter((s) => s === slot).length > (SLOT_LIMIT[slot] ?? 1))) {
			return { ok: false, why: 'No available slot', fast }
		}
	}
	if (pc.unique && active(g).some((other) => PCARDS[other.code]?.name === pc.name || other.play.some((x) => PCARDS[x.code]?.name === pc.name))) return { ok: false, why: 'Already in play', fast }
	return { ok: true, fast }
}

export function fightTargets(g: Game, i: Investigator) {
	return g.enemies.filter((e) => e.loc === i.loc && (e.engaged != null || !/\bAloof\b/.test(card(e.code).text ?? '')))
}

function turnIntent(g: Game, i: Investigator, it: Intent): boolean | void {
	const l = loc(g, i.loc)!
	const needAction = (n = 1) => i.actions >= n
	switch (it.t) {
		case 'investigate': {
			if (!needAction()) return false
			g.prompt = null
			spendAction(g, i)
			later(g, testStep(g, i, 'i', shroud(g, l), 'investigate', 'Investigate', { target: l.id }))
			return
		}
		case 'move': {
			if (!needAction() || !connected(g, l.id).includes(it.loc)) return false
			g.prompt = null
			spendAction(g, i)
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
			if (!needAction() || !e || !fightTargets(g, i).includes(e)) return false
			g.prompt = null
			spendAction(g, i, 1, false)
			later(g, fightStep(g, i, e, 0, 0, 'c', 'Fight'))
			return
		}
		case 'evade': {
			const e = enemy(g, it.enemy)
			if (!needAction() || !e || e.engaged !== i.idx) return false
			g.prompt = null
			spendAction(g, i, 1, false)
			later(g, evadeStep(g, i, e, 0, 'a'))
			return
		}
		case 'engage': {
			const e = enemy(g, it.enemy)
			if (!needAction() || !e || e.loc !== i.loc || e.engaged === i.idx) return false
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
			if (t.code === DREAMS) {
				if (!needAction()) return false
				g.prompt = null
				spendAction(g, i)
				later(g, testStep(g, i, 'w', 3, 'treachery', "Dreams of R'lyeh", { onWin: [{ k: 'discardThreat', inv: i.idx, uid: t.uid }] }))
				return
			}
			if (t.code === UNDERTOW) {
				if (!i.hand.length) return false
				g.prompt = { kind: 'pickHand', inv: i.idx, title: 'Undertow: discard 1 card from your hand to fight the pull of the tides', count: 1, then: 'undertowFight', data: t.uid, optional: true }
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
			if (!ab || (ab.action && !needAction())) return false
			g.prompt = null
			if (ab.action) spendAction(g, i, 1, it.what !== 'exit')
			later(g, { k: 'locAbility', inv: i.idx, what: it.what })
			return
		}
		case 'parley':
			return parley(g, i, it.code)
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
				title: `Advance the act? (spend ${actClues(g)} clues as a group)`,
				text: 'Advancing brings The Amalgam into play engaged with the lead investigator and opens the Tidal Tunnel deck.',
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
		case 'cavernMove':
			return moveTo(g, i!, s.choice)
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
			e.exhausted = true
			e.engaged = null
			say(g, `${i!.name} evades ${nameOf(e.code)}.`)
			if (e.code === PIT.amalgam && (g.test?.by ?? 0) >= 2 && e.keys.length) {
				g.prompt = { kind: 'choose', inv: i!.idx, title: 'Take a key from The Amalgam?',
					options: [...new Set(e.keys)].map((k) => ({ id: k, label: `Take the ${k} key` })),
					then: 'amalgamEvadeKey', data: e.uid, optional: true }
			}
			return
		}
		case 'amalgamEvadeKey': {
			const e = enemy(g, s.data)
			const k = s.choice as Key
			if (e?.keys.includes(k)) {
				take(e.keys, k)
				i!.keys.push(k)
				say(g, `${i!.name} takes the ${k} key from The Amalgam.`)
			}
			return
		}
		case 'discoverHere': {
			const l = loc(g, i!.loc)
			if (l) discover(g, i!, s.n)
			return
		}
		case 'amalgamKey': {
			const e = enemy(g, s.data)
			if (!e) return
			if (s.choice === 'attack') now(g, { k: 'attack', enemy: e.uid, inv: i!.idx, exhaust: false })
			else {
				i!.keys = i!.keys.filter((k, n) => !(k === s.choice && i!.keys.indexOf(k) === n))
				e.keys.push(s.choice as Key)
				say(g, `${i!.name} places the ${s.choice} key on The Amalgam.`)
			}
			return
		}
		case 'risingTides': {
			const l = loc(g, s.choice)
			if (l) raiseFlood(g, l)
			return
		}
		case 'riptide': {
			const c = i!.play.find((x) => x.uid === Number(s.choice))
			if (c) discardInPlay(g, i!, c)
			return
		}
		case 'riptideFail': {
			const by = g.test?.by ?? 1
			const assets = i!.play.filter((c) => !PCARDS[c.code]?.permanent)
			if (assets.length)
				g.prompt = {
					kind: 'choose',
					inv: i!.idx,
					title: 'Riptide: choose an asset to discard',
					options: assets.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })),
					then: 'riptide',
				}
			else {
				i!.resources = Math.max(0, i!.resources - by)
				say(g, `${i!.name} loses ${by} resource${by > 1 ? 's' : ''}.`)
			}
			return
		}
		case 'oblivionPick':
			now(g, testStep(g, i!, s.choice as Skill, 4, 'treachery', 'Memory of Oblivion', { autoFailOn: 'elder_thing', onFail: [{ k: 'oblivionFail', inv: i!.idx }] }))
			return
		case 'oblivionFail': {
			const by = Math.min(g.test?.by ?? 0, i!.hand.length)
			if (by > 0) g.prompt = { kind: 'pickHand', inv: i!.idx, title: `Memory of Oblivion: discard ${by} card${by > 1 ? 's' : ''}`, count: by, then: 'discardPicked' }
			return
		}
		case 'bullDiscard':
			if (i!.hand.length) g.prompt = { kind: 'pickHand', inv: i!.idx, title: 'Deep One Bull: choose and discard 1 card from your hand', count: 1, then: 'discardPicked' }
			return
		case 'amnesia':
			if (i!.hand.length > 1) g.prompt = { kind: 'pickHand', inv: i!.idx, title: 'Amnesia: choose the 1 card to keep', count: 1, then: 'amnesiaKeep' }
			return
		case 'amnesiaKeep':
			for (const c of [...i!.hand]) if (!(s.uids as number[]).includes(c.uid)) discardFromHand(g, i!, c)
			return
		case 'blindsenseFail':
			return blindsense(g, i!)
		case 'elderFail':
			if (g.depths) amalgamOut(g, i!)
			return
		case 'tokenDamage':
			now(g, { k: 'damage', inv: s.inv, dmg: s.dmg ?? 0, hor: s.hor ?? 0, direct: false, src: 'Chaos token' })
			return
		case 'investigated': {
			const l = loc(g, s.loc)
			if (!l) return
			discover(g, i!, 1 + (s.extra ?? 0))
			return
		}
		case 'manualEff':
			g.prompt = { kind: 'manual', inv: s.inv, code: s.code, text: s.text }
			return
	}
}

function locAbility(g: Game, i: Investigator, what: string) {
	const l = loc(g, i.loc)!
	if (isVale(g)) return valeLocAbility(g, i, l, what)
	if (what === 'keys') return takeKeys(g, i, l)
	if (what === 'flashback') {
		const n = l.code === PIT.bonePit ? 2 : l.code === PIT.fishGraveyard ? 3 : 4
		return notice(g, flashbackNotice(g, n))
	}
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
		i.resigned = true
		i.clues = 0
		for (const k of i.keys) (l.keys.push(k), l.hiddenKeys.push(k))
		i.keys = []
		for (const e of g.enemies) if (e.engaged === i.idx) e.engaged = null
		say(g, `${i.name} unlocks the grate and swims through the tunnel to freedom (resigned).`)
		if (!active(g).length) now(g, { k: 'advanceAct' })
		else now(g, { k: 'endTurn', inv: i.idx })
		return
	}
	if (what === 'cavern') {
		const opts = g.locs.filter((x) => x.id !== l.id && x.flood > 0 && x.revealed && hasTrait(x.code, 'cave'))
		g.prompt = { kind: 'choose', inv: i.idx, title: 'Underwater Cavern: move to a flooded cave', options: opts.map((x) => ({ id: x.id, label: nameOf(x.code), code: x.code })), then: 'cavernMove' }
	}
}

// ---------------------------------------------------------------- movement and engagement
function moveTo(g: Game, i: Investigator, id: string) {
	const to = loc(g, id)
	if (!to) return
	const from = i.loc
	i.loc = id
	// the struggle for air counts the level when you enter (an unrevealed tunnel has no flood token)
	if (to.flood < 2) i.breathed = true
	for (const e of g.enemies) if (e.engaged === i.idx) e.loc = id
	say(g, `${i.name} moves to ${to.revealed ? nameOf(to.code) : 'a Tidal Tunnel'}.`)
	if (!to.revealed) now(g, { k: 'revealLoc', loc: id })
	// Undertow: after you move
	const u = i.threat.find((t) => t.code === UNDERTOW)
	if (u && from !== id) {
		later(g, { k: 'damage', inv: i.idx, dmg: 2, hor: 2, direct: false, src: 'Undertow' })
		later(g, { k: 'discardThreat', inv: i.idx, uid: u.uid })
		say(g, 'The undertow drags at you as you move!')
	}
	engageAll(g)
}

function engageAll(g: Game) {
	for (const e of g.enemies) {
		if (e.engaged != null || e.exhausted || !e.loc || /\bAloof\b/.test(card(e.code).text ?? '')) continue
		const here = active(g).filter((i) => i.loc === e.loc)
		if (!here.length) continue
		engage(g, e, prey(g, e, here))
	}
}
function prey(g: Game, e: Enemy, opts: Investigator[]): Investigator {
	if (opts.length === 1) return opts[0]
	const t = card(e.code).text ?? ''
	const m = t.match(/Prey<\/b> - Lowest \[(\w+)\]/)
	if (m) {
		const s = ({ willpower: 'w', intellect: 'i', combat: 'c', agility: 'a' } as Record<string, Skill>)[m[1]]
		return [...opts].sort((a, b) => skillValue(g, a, s) - skillValue(g, b, s))[0]
	}
	return opts.find((i) => i.idx === g.active) ?? opts[0]
}
function engage(g: Game, e: Enemy, i: Investigator) {
	e.engaged = i.idx
	e.loc = i.loc
	say(g, `${nameOf(e.code)} engages ${i.name}.`)
	now(g, { k: 'afterEngage', enemy: e.uid, inv: i.idx })
}
function afterEngage(g: Game, uid: number, idx: number) {
	const e = enemy(g, uid)
	const i = g.invs[idx]
	if (!e || isOut(i)) return
	if (e.code === LURKING) now(g, { k: 'damage', inv: idx, dmg: 1, hor: 0, direct: false, src: 'Lurking Deep One' })
	if (e.code === YOUNG_DEEP_ONE) now(g, { k: 'damage', inv: idx, dmg: 0, hor: 1, direct: false, src: 'Young Deep One' })
	if (e.code === DEEP_ONE_BULL) now(g, { k: 'bullDiscard', inv: idx })
	if (e.code === PIT.amalgam && i.keys.length) {
		g.prompt = {
			kind: 'choose',
			inv: idx,
			title: 'The Amalgam engages you: give it 1 of your keys, or it attacks you.',
			options: [...new Set(i.keys)].map((k): Option => ({ id: k, label: `Place the ${k} key on it` })).concat([{ id: 'attack', label: 'Let it attack' }]),
			then: 'amalgamKey',
			data: uid,
		}
	}
}

function hunters(g: Game) {
	for (const e of g.enemies) {
		if (e.engaged != null || e.exhausted || !e.loc) continue
		if (!/Hunter\./.test(card(e.code).text ?? '')) continue
		const d = distances(g, e.loc)
		const targets = active(g)
			.filter((i) => i.loc && d[i.loc] != null)
			.sort((a, b) => d[a.loc!] - d[b.loc!])
		if (!targets.length || d[targets[0].loc!] === 0) continue
		const goal = targets[0].loc!
		const back = distances(g, goal)
		const step = connected(g, e.loc).sort((a, b) => (back[a] ?? 99) - (back[b] ?? 99))[0]
		if (step) {
			e.loc = step
			say(g, `${nameOf(e.code)} hunts toward ${targets[0].name}.`)
		}
	}
	engageAll(g)
}

// ---------------------------------------------------------------- encounter cards
function drawEncounter(g: Game, i: Investigator) {
	if (!g.encDeck.length) {
		g.encDeck = shuffle(g.encDiscard, rng(g))
		g.encDiscard = []
	}
	const code = g.encDeck.shift()
	if (!code) return
	now(g, { k: 'revealEnc', inv: i.idx, code })
}

function revealEncounter(g: Game, i: Investigator, code: string) {
	const c = ENC[code]
	say(g, `${i.name} draws ${c.name}.`)
	notice(g, { kind: 'notice', style: 'card', title: c.name, code, text: c.text })
	const l = loc(g, i.loc)
	const surge = () => {
		say(g, `${c.name} gains surge.`)
		now(g, { k: 'surge', inv: i.idx })
	}
	if (c.type === 'enemy') return spawnEngaged(g, code, i)
	switch (code) {
		case UNDERTOW:
			if (!l || l.flood === 0) {
				g.encDiscard.push(code)
				return surge()
			}
			i.threat.push(threatCard(g, code, i.idx))
			return
		case RISING: {
			const d = distances(g, i.loc!)
			const cand = g.locs.filter((x) => d[x.id] != null && x.flood < (x.code === PIT.undergroundRiver ? 1 : 2))
			g.encDiscard.push(code)
			if (!cand.length) return surge()
			const distance = Math.min(...cand.map((x) => d[x.id]))
			const nearest = cand.filter((x) => d[x.id] === distance)
			if (nearest.length === 1) raiseFlood(g, nearest[0])
			else g.prompt = {
				kind: 'choose', inv: g.lead, title: 'Rising Tides: choose the nearest location to flood',
				options: nearest.map((x) => ({ id: x.id, label: x.revealed ? nameOf(x.code) : `Tidal Tunnel (${x.x}, ${x.y})` })),
				then: 'risingTides',
			}
			return
		}
		case RIPTIDE:
			g.encDiscard.push(code)
			if (!l || l.flood === 0) return surge()
			now(g, testStep(g, i, 'a', l.flood === 2 ? 4 : 3, 'treachery', 'Riptide', { onFail: [{ k: 'riptideFail', inv: i.idx }] }))
			return
		case MEMENTO:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 3, 'treachery', 'Macabre Memento', { autoFailOn: 'cultist', onFail: [{ k: 'damage', inv: i.idx, dmg: 0, hor: 2, direct: false, src: 'Macabre Memento' }] }))
			return
		case FRACTURED:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'i', 3, 'treachery', 'Fractured Consciousness', { autoFailOn: 'tablet', onFail: [{ k: 'damage', inv: i.idx, dmg: 2, hor: 0, direct: false, src: 'Fractured Consciousness' }] }))
			return
		case OBLIVION:
			g.encDiscard.push(code)
			g.prompt = {
				kind: 'choose',
				inv: i.idx,
				title: 'Memory of Oblivion: test which skill against 4?',
				options: [
					{ id: 'w', label: `Willpower (${skillValue(g, i, 'w')})` },
					{ id: 'i', label: `Intellect (${skillValue(g, i, 'i')})` },
				],
				then: 'oblivionPick',
			}
			return
		case ASSAULT: {
			g.encDiscard.push(code)
			const near = [i.loc!, ...connected(g, i.loc!)]
			let n = 0
			for (const e of g.enemies.filter((e) => hasTrait(e.code, 'deep one') && e.loc && near.includes(e.loc))) {
				if (e.engaged === i.idx && e.loc === i.loc) {
					e.engaged = null
				}
				e.loc = i.loc
				e.engaged = i.idx
				n++
				say(g, `${nameOf(e.code)} surges in and engages ${i.name}.`)
				now(g, { k: 'afterEngage', enemy: e.uid, inv: i.idx })
			}
			if (!n) {
				const pool = [...g.encDeck, ...g.encDiscard]
				const found = pool.find((x) => ENC[x]?.type === 'enemy' && hasTrait(x, 'deep one'))
				if (found) {
					if (g.encDeck.includes(found)) take(g.encDeck, found)
					else take(g.encDiscard, found)
					g.encDeck = shuffle(g.encDeck, rng(g))
					spawnEngaged(g, found, i)
				}
			}
			return
		}
		case DREAMS:
			i.threat.push(threatCard(g, code, i.idx))
			now(g, { k: 'checkDefeat' })
			return
		case PIT.blindsense:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'a', 3, 'treachery', 'Blindsense', { onFail: [{ k: 'blindsenseFail', inv: i.idx }] }))
			return
		case PIT.fromDepths:
			g.encDiscard.push(code)
			if (g.depths) amalgamOut(g, i)
			else {
				const e = g.enemies.find((e) => e.code === PIT.amalgam)
				if (e) toDepths(g, e, null)
				else g.depths = { keys: [] }
				surge()
			}
			return
	}
	g.encDiscard.push(code)
	now(g, { k: 'manual', inv: i.idx, code, text: c.text ?? '' })
}

function threatCard(g: Game, code: string, owner: number): InPlay {
	return { uid: g.uid++, code, owner, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0, enc: !!ENC[code] }
}

function spawnEngaged(g: Game, code: string, i: Investigator) {
	const e: Enemy = { uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: i.loc, keys: [] }
	g.enemies.push(e)
	say(g, `${nameOf(code)} spawns.`)
	engage(g, e, i)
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

function weakness(g: Game, i: Investigator, uid: number, code: string) {
	const c = PCARDS[code] as unknown as { name: string; type: string; text?: string }
	if (isVale(g)) {
		// Welcome to Hemlock Vale!: when you draw a weakness, cancel its revelation effect and discard it
		i.discard.push({ uid, code })
		say(g, `Welcome to Hemlock Vale!: ${c.name} is cancelled and discarded.`)
		return
	}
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

// ---------------------------------------------------------------- enemies attack
function enemyAttacksFor(g: Game, idx: number, attacks?: number[]) {
	const i = g.invs[idx]
	if (isOut(i)) return
	const enemies = g.enemies.filter((e) => e.engaged === idx && !e.exhausted && (!attacks || attacks.includes(e.uid)))
	if (!enemies.length) return
	if (enemies.length === 1) return now(g, { k: 'attack', enemy: enemies[0].uid, inv: idx, exhaust: !attacks, aoo: !!attacks })
	g.prompt = {
		kind: 'choose', inv: idx, title: attacks ? 'Choose the next attack of opportunity' : 'Choose which enemy attacks next',
		options: enemies.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })),
		then: 'enemyAttackChosen', data: attacks,
	}
}

function attack(g: Game, uid: number, idx: number, exhaust: boolean, aoo = false) {
	const e = enemy(g, uid)
	const i = g.invs[idx]
	if (!e || isOut(i) || e.engaged !== idx || ((exhaust || aoo) && e.exhausted)) return
	const c = card(e.code) as { dmg?: number; hor?: number }
	say(g, `${nameOf(e.code)} attacks ${i.name}: ${c.dmg ?? 0} damage, ${c.hor ?? 0} horror.`)
	if (exhaust) now(g, { k: 'exhaustEnemy', enemy: uid })
	if (card(e.code).name === 'Silver Twilight Acolyte') {
		g.agenda.doom++
		later(g, { k: 'checkDoom' })
	}
	now(g, { k: 'damage', inv: idx, dmg: c.dmg ?? 0, hor: c.hor ?? 0, direct: false, src: nameOf(e.code) })
}

// ---------------------------------------------------------------- damage and horror
export function soakers(i: Investigator) {
	return i.play.filter((c) => {
		const p = PCARDS[c.code]
		return p && ((p.hp ?? 0) > c.damage || (p.san ?? 0) > c.horror)
	})
}
function damage(g: Game, s: Step) {
	const i = g.invs[s.inv]
	if (!i || isOut(i)) return
	const dmg = s.dmg as number
	const hor = s.hor as number
	if (!dmg && !hor) return
	if (isVale(g)) return say(g, `(Dawn of the First Day: investigators cannot take damage or horror — ${i.name} takes none.)`)
	const canSoakD = dmg > 0 && i.play.some((c) => (PCARDS[c.code]?.hp ?? 0) > c.damage)
	const canSoakH = hor > 0 && i.play.some((c) => (PCARDS[c.code]?.san ?? 0) > c.horror)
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
		const pc = c && PCARDS[c.code]
		if (!c || !pc) return false
		if (it.kind === 'damage') {
			if ((pc.hp ?? 0) <= c.damage) return false
			c.damage++
		} else {
			if ((pc.san ?? 0) <= c.horror) return false
			c.horror++
		}
	}
	if (it.kind === 'damage') p.damage--
	else p.horror--
	if (p.damage <= 0 && p.horror <= 0) {
		g.prompt = null
		for (const c of i.play) {
			const pc = PCARDS[c.code]
			if ((pc.hp && c.damage >= pc.hp) || (pc.san && c.horror >= pc.san)) {
				say(g, `${pc.name} is defeated.`)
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
		i.defeated = true
		if (dead) i.physical++
		if (mad) i.mental++
		say(g, `${i.name} is defeated${dead ? ' (physical trauma)' : ''}${mad ? ' (mental trauma)' : ''}.`)
		const l = loc(g, i.loc)
		if (l) {
			l.clues += i.clues
			for (const k of i.keys) (l.keys.push(k), l.hiddenKeys.push(k))
		}
		i.clues = 0
		i.keys = []
		for (const e of g.enemies) if (e.engaged === i.idx) e.engaged = null
		if (g.active === i.idx) g.active = null
		if (i.idx === g.lead && active(g).length) g.lead = active(g)[0].idx
	}
	if (!active(g).length && !g.over) {
		g.steps = []
		g.notices = g.notices.filter((n) => n.kind === 'notice')
		later(g, { k: 'end', res: g.invs.some((i) => i.resigned) ? 'R1' : 'no_resolution_defeated' })
	}
}

function endScenario(g: Game, res: string) {
	// locations with Victory X and no clues go to the victory display
	for (const l of g.locs) if (l.revealed && l.clues === 0 && ENC[l.code]?.victory) g.victory.push(l.code)
	const xp = g.victory.reduce((n, c) => n + (ENC[c]?.victory ?? 0), 0)
	const trauma: Record<number, { physical: number; mental: number }> = {}
	for (const i of g.invs) trauma[i.idx] = { physical: i.physical, mental: i.mental }
	g.over = { resolution: res, xp, trauma }
	g.prompt = null
	say(g, res === 'R1' ? 'Resolution 1.' : 'No resolution was reached: each investigator was defeated.')
}

// ---------------------------------------------------------------- clues
function discover(g: Game, i: Investigator, n: number) {
	const l = loc(g, i.loc)
	if (!l) return
	const k = Math.min(n, l.clues)
	if (!k) return
	l.clues -= k
	i.clues += k
	say(g, `${i.name} discovers ${k} clue${k > 1 ? 's' : ''} at ${nameOf(l.code)}.`)
	// The Old Mill: after you discover a clue here, (codex 12)
	if (isVale(g) && l.code === VALE.mill && !g.vale!.codex.includes('12')) later(g, { k: 'valeCodex', inv: i.idx, n: 12 })
}

// ---------------------------------------------------------------- playing cards
function discardFromHand(g: Game, i: Investigator, c: PlayerCard) {
	i.hand = i.hand.filter((x) => x.uid !== c.uid)
	i.discard.push({ uid: c.uid, code: c.code })
}
function discardInPlay(g: Game, i: Investigator, c: InPlay) {
	i.play = i.play.filter((x) => x.uid !== c.uid)
	i.discard.push({ uid: c.uid, code: c.code })
}

function ensureAssetSlots(g: Game, i: Investigator, played: InPlay) {
	for (const slot of new Set(slotsOf(played.code))) {
		const used = i.play.flatMap((x) => slotsOf(x.code)).filter((s) => s === slot).length
		if (used <= (SLOT_LIMIT[slot] ?? 1)) continue
		const opts = i.play.filter((x) => x.uid !== played.uid && slotsOf(x.code).includes(slot) && !PCARDS[x.code]?.permanent)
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
	const pc = PCARDS[c.code]
	if (!paid) i.resources -= pc.cost ?? 0
	i.hand = i.hand.filter((x) => x !== c)
	say(g, `${i.name} plays ${pc.name}.`)
	if (pc.type === 'asset') {
		const ip = inPlay(g, c, i.idx)
		i.play.push(ip)
		ensureAssetSlots(g, i, ip)
		// "When you play X" etc. and passive text the engine can't read is left to the player
		const t = (pc.text ?? '').replace(/<[^>]+>/g, '')
		if (/^(Fast\. )?(When|After) .* (play|enters play)/m.test(t)) later(g, { k: 'manual', inv: i.idx, code: c.code, text: pc.text ?? '' })
		return
	}
	// events
	i.discard.push({ uid: c.uid, code: c.code })
	const ev = eventEffects(c.code)
	for (const e of ev.effects) later(g, { k: 'eff', inv: i.idx, eff: e, src: c.code })
	if (!ev.effects.length) later(g, { k: 'manual', inv: i.idx, code: c.code, text: pc.text ?? '' })
}

function runEff(g: Game, i: Investigator, e: Eff, src: string) {
	if (!i || isOut(i)) return
	const l = loc(g, i.loc)!
	switch (e.k) {
		case 'gain':
			i.resources += e.n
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
			now(g, testStep(g, i, e.skill ?? 'i', shroud(g, l) , 'investigate', `${nameOf(src)}: investigate`, { target: l.id, bonus: e.bonus, extraClues: e.clues, bonusNote: e.bonus ? `${nameOf(src)} +${e.bonus}` : '' }))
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
			const opts = connected(g, l.id)
			if (!opts.length) return
			g.prompt = {
				kind: 'choose',
				inv: i.idx,
				title: `${nameOf(src)}: move to a connecting location`,
				options: opts.map((id) => {
					const x = loc(g, id)!
					return { id, label: x.revealed ? nameOf(x.code) : 'Tidal Tunnel', code: x.revealed ? x.code : undefined }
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
interface TestOpts {
	target?: string | number
	bonus?: number
	bonusNote?: string
	extraDamage?: number
	extraClues?: number
	autoFailOn?: string
	onWin?: Step[]
	onFail?: Step[]
	parley?: boolean
}
function testStep(g: Game, i: Investigator, skill: Skill, diff: number, kind: SkillTest['kind'], label: string, o: TestOpts = {}): Step {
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
		onWin: o.onWin ?? (kind === 'investigate' ? [{ k: 'investigated', inv: i.idx, loc: o.target, extra: o.extraClues ?? 0 }] : []),
		onFail: o.onFail ?? [],
		parley: o.parley,
	}
}
function fightStep(g: Game, i: Investigator, e: Enemy, bonus: number, dmg: number, skill: Skill, src: string): Step {
	return testStep(g, i, skill, enemyStat(g, e, 'fight'), 'fight', `${src === 'Fight' ? 'Fight' : src + ': fight'} ${nameOf(e.code)}`, {
		target: e.uid,
		bonus,
		bonusNote: bonus ? `${src} +${bonus}` : '',
		extraDamage: dmg,
		onWin: [{ k: 'hitEnemy', inv: i.idx, enemy: e.uid, n: 1 }],
	})
}
function evadeStep(g: Game, i: Investigator, e: Enemy, bonus: number, skill: Skill): Step {
	return testStep(g, i, skill, enemyStat(g, e, 'evade'), 'evade', `Evade ${nameOf(e.code)}`, {
		target: e.uid,
		bonus,
		bonusNote: bonus ? `+${bonus}` : '',
		onWin: [{ k: 'evaded', inv: i.idx, enemy: e.uid }],
	})
}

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
		parley: !!s.parley,
	}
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

export function tokenValue(g: Game, tok: string, i: Investigator, parley = false): { v: number; note: string; auto?: boolean; win?: boolean; again?: boolean } {
	const hard = g.difficulty === 'hard' || g.difficulty === 'expert'
	if (isVale(g)) return valeToken(g, tok, i, parley, hard)
	const l = loc(g, i.loc)
	switch (tok) {
		case 'skull': {
			const f = l?.flood ?? 0
			const v = (hard ? -2 : -1) - f
			return { v, note: f ? `-1 more for each flood level (${f === 2 ? 'fully' : 'partially'} flooded)` : '' }
		}
		case 'cultist':
			return { v: -2, note: hard ? 'If your location is flooded, take 1 damage.' : 'If you fail and your location is flooded, take 1 damage.' }
		case 'tablet':
			return { v: -2, note: hard ? 'If you control a key, take 1 horror.' : 'If you fail and you control a key, take 1 horror.' }
		case 'elder_thing':
			return { v: -3, note: hard ? 'If The Amalgam is in the depths, it rises, engaged with you.' : 'If you fail and The Amalgam is in the depths, it rises, engaged with you.' }
		case 'auto_fail':
			return { v: 0, note: 'Auto-fail token: skill counts as 0.', auto: true }
		case 'elder_sign': {
			const es = elderSign(i.code)
			return { v: es.n, note: `Elder sign: ${es.text}` }
		}
	}
	return { v: Number(tok), note: '' }
}

function revealToken(g: Game) {
	const t = g.test!
	const i = g.invs[t.inv]
	const tok = g.bag[pick(g.bag.length, rng(g))]
	const tv = tokenValue(g, tok, i, t.parley)
	t.token = tok
	t.tokenValue = tv.v
	t.tokenNote = tv.note
	let autoWin = !!tv.win
	// Hemlock Vale: the elder thing during a parley reveals another token (its value is added)
	if (tv.again) {
		const tok2 = g.bag[pick(g.bag.length, rng(g))]
		const tv2 = tokenValue(g, tok2, i, false)
		t.token2 = tok2
		t.tokenValue += tv2.v
		t.tokenNote = `${tv.note} Second token: ${tok2.replace('_', ' ')} (${tv2.v >= 0 ? '+' : ''}${tv2.v}).${tv2.note ? ' ' + tv2.note : ''}`
		if (tv2.auto) tv.auto = true
	}
	t.autoFail = !!tv.auto || (t.autoFailOn != null && tok === t.autoFailOn)
	if (t.autoFailOn && tok === t.autoFailOn) t.tokenNote = `${tv.note ? tv.note + ' ' : ''}Revealing this token makes you fail automatically.`
	let total = testTotal(g)
	if (tv.auto) total = 0
	t.total = total
	t.success = !t.autoFail && (total >= t.diff || autoWin)
	t.by = t.success ? Math.max(0, total - t.diff) : Math.max(1, t.diff - total)
	if (t.autoFail && !tv.auto) t.by = Math.max(t.by, 1)
	say(g, `${i.name} tests ${SKILL_NAME[t.skill]} (${t.label}): ${tok.replace('_', ' ')} → ${total} vs ${t.diff}: ${t.success ? 'success' : 'failure'}.`)
	// scenario token effects
	const hard = g.difficulty === 'hard' || g.difficulty === 'expert'
	const l = loc(g, i.loc)
	if (tok === 'cultist' && (hard || !t.success) && l && l.flood > 0) t.after.push({ k: 'tokenDamage', inv: i.idx, dmg: 1 })
	if (tok === 'tablet' && (hard || !t.success) && i.keys.length) t.after.push({ k: 'tokenDamage', inv: i.idx, hor: 1 })
	if (tok === 'elder_thing' && (hard || !t.success) && g.depths) t.after.push({ k: 'elderFail', inv: i.idx })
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
	steps.push({ k: 'clearTest' })
	now(g, ...steps)
}

function hitEnemy(g: Game, i: Investigator, uid: number, n: number) {
	const e = enemy(g, uid)
	if (!e) return
	e.damage += n
	say(g, `${i.name} deals ${n} damage to ${nameOf(e.code)}.`)
	if (e.damage < enemyHp(g, e)) return
	say(g, `${nameOf(e.code)} is defeated!`)
	if (e.code === PIT.amalgam) return toDepths(g, e, i)
	g.enemies = g.enemies.filter((x) => x !== e)
	if (e.keys.length) i.keys.push(...e.keys)
	const pc = PCARDS[e.code]
	if (pc) {
		const owner = g.invs.find((x) => x.idx === i.idx)!
		owner.discard.push({ uid: e.uid, code: e.code })
	} else if (ENC[e.code]?.victory) g.victory.push(e.code)
	else g.encDiscard.push(e.code)
	if (hasTrait(e.code, 'deep one'))
		for (const b of g.enemies.filter((b) => b.code === DEEP_ONE_BULL)) {
			b.exhausted = false
			if (b.engaged == null && b.loc && i.loc && b.loc !== i.loc) {
				const back = distances(g, i.loc)
				const step = connected(g, b.loc).sort((a, c) => (back[a] ?? 99) - (back[c] ?? 99))[0]
				if (step) b.loc = step
			}
			say(g, 'The Deep One Bull bellows and charges.')
			engageAll(g)
		}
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

// ---------------------------------------------------------------- for the UI
export function abilityOptions(g: Game, i: Investigator, during: 'turn' | 'test') {
	const out: { uid: number | 'inv'; ab: number; code: string; label: string; ok: boolean }[] = []
	const list: { uid: number | 'inv'; code: string; exhausted: boolean; uses: number }[] = [{ uid: 'inv', code: i.code, exhausted: false, uses: 0 }, ...i.play]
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

// ================================================================ The Feast of Hemlock Vale
// Prelude: Welcome to Hemlock Vale! — no encounter deck; the investigators meet the residents, read codex entries
// and raise Relationship Levels until the agenda's doom runs out (then each investigator resigns, R1).
export const VALE = {
	scenario: '10704',
	agenda: '10681',
	act: '10682',
	dayOne: '10675',
	boarding: '10705a',
	crossroads: '10706a',
	chapel: '10707a',
	mill: '10708a',
	atwood: '10709a',
	store: '10710a',
	school: '10711a',
	commons: '10712a',
	rachel: '10693',
	leah: '10694',
	simeon: '10695',
	william: '10696',
	river: '10697',
	gideon: '10698',
	judith: '10699',
	theo: '10700',
}
/** The Vale on the table (the campaign guide's layout, drawn more compactly). */
const VALE_LAYOUT: [string, number, number][] = [
	[VALE.atwood, 0, 0.35],
	[VALE.chapel, 1, 0],
	[VALE.store, 2, 0],
	[VALE.mill, 0, 1.35],
	[VALE.crossroads, 1, 1],
	[VALE.commons, 2, 1],
	[VALE.boarding, 1, 2],
	[VALE.school, 2, 2],
]
/** During the prelude, Vale locations are connected only by their connection icons. */
export const VALE_LINKS: [string, string][] = [
	[VALE.atwood, VALE.chapel],
	[VALE.atwood, VALE.mill],
	[VALE.atwood, VALE.crossroads],
	[VALE.chapel, VALE.crossroads],
	[VALE.chapel, VALE.store],
	[VALE.store, VALE.commons],
	[VALE.mill, VALE.crossroads],
	[VALE.crossroads, VALE.commons],
	[VALE.crossroads, VALE.boarding],
	[VALE.commons, VALE.school],
	[VALE.boarding, VALE.school],
]
export const RESIDENT_KEY: Record<string, string> = {
	[VALE.rachel]: 'rachel',
	[VALE.leah]: 'leah',
	[VALE.simeon]: 'simeon',
	[VALE.william]: 'william',
	[VALE.river]: 'river',
	[VALE.gideon]: 'gideon',
	[VALE.judith]: 'judith',
	[VALE.theo]: 'theo',
}
/** Each codex entry: whose picture it shows, whose Relationship Level rises, which resident it brings into play. */
const CODEX: Record<number, { pic: string; rel?: string; place?: [string, string] }> = {
	1: { pic: VALE.rachel },
	2: { pic: VALE.leah, rel: VALE.leah },
	3: { pic: VALE.simeon, rel: VALE.simeon },
	4: { pic: VALE.william, rel: VALE.william },
	5: { pic: VALE.river, rel: VALE.river },
	6: { pic: VALE.gideon, rel: VALE.gideon },
	7: { pic: VALE.judith, rel: VALE.judith },
	8: { pic: VALE.theo, rel: VALE.theo },
	9: { pic: VALE.boarding, place: [VALE.river, VALE.boarding] },
	10: { pic: VALE.crossroads, place: [VALE.theo, VALE.crossroads] },
	11: { pic: VALE.chapel, place: [VALE.rachel, VALE.chapel] },
	12: { pic: VALE.mill, place: [VALE.leah, VALE.mill] },
	13: { pic: VALE.atwood, place: [VALE.simeon, VALE.atwood] },
	14: { pic: VALE.store, place: [VALE.judith, VALE.store] },
	15: { pic: VALE.school, place: [VALE.william, VALE.school] },
	16: { pic: VALE.commons, place: [VALE.gideon, VALE.commons] },
}
/** Location codex actions (The Old Mill's codex is a reaction to discovering its clue). */
const LOC_CODEX: Record<string, [number, string]> = {
	[VALE.boarding]: [9, 'Ask around about the Vale'],
	[VALE.crossroads]: [10, 'Ask the locals about the Vale'],
	[VALE.chapel]: [11, 'Approach the overgrown chapel'],
	[VALE.atwood]: [13, 'Approach the old homestead'],
	[VALE.store]: [14, 'Parley: haggle for goods and chat'],
	[VALE.school]: [15, 'Peruse the school library'],
	[VALE.commons]: [16, 'Inspect the communal hall'],
}
/** Parley on each resident's asset side. */
const PARLEY: Record<string, { n: number; skill?: Skill | 'wi'; diff?: number; actions: number; pay?: 'resources' | 'discard' }> = {
	[VALE.rachel]: { n: 1, skill: 'w', diff: 2, actions: 1 },
	[VALE.leah]: { n: 2, skill: 'c', diff: 2, actions: 1 },
	[VALE.simeon]: { n: 3, skill: 'a', diff: 2, actions: 1 },
	[VALE.william]: { n: 4, skill: 'i', diff: 2, actions: 1 },
	[VALE.river]: { n: 5, skill: 'wi', diff: 3, actions: 1 },
	[VALE.gideon]: { n: 6, actions: 2 },
	[VALE.judith]: { n: 7, actions: 1, pay: 'resources' },
	[VALE.theo]: { n: 8, actions: 1, pay: 'discard' },
}

export const isVale = (g: Game) => g.scenario === 'fhv_prologue'

function valeConnected(g: Game, l: Location): string[] {
	return VALE_LINKS.flatMap(([a, b]) => (a === l.code ? [b] : b === l.code ? [a] : []))
		.map((code) => g.locs.find((x) => x.code === code)?.id)
		.filter((x): x is string => !!x)
}

function setupVale(g: Game) {
	const v: ValeState = { day: 1, time: 'day', codex: [], store: [], residents: [], rel: {}, added: [], round: [] }
	g.vale = v
	for (const [code, x, y] of VALE_LAYOUT) {
		const l = addLoc(g, code, x, y)
		l.revealed = true
		l.clues = clueValue(g, code)
	}
	const start = g.locs.find((l) => l.code === VALE.crossroads)!
	for (const i of g.invs) i.loc = start.id
	g.agenda.doom = players(g)
	for (const i of g.invs) drawOpening(g, i)
	say(g, 'Day One. Welcome to Hemlock Vale!')
	g.steps = [{ k: 'valeIntro' }]
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'phase', p: 'investigation' })
}

const residentAt = (g: Game, id: string | null) => (g.vale?.residents ?? []).filter((r) => r.loc === id)
export const residentsAt = residentAt

/** Parley abilities of the residents at your location (for the UI and the bot). */
export function parleyOptions(g: Game, i: Investigator): { code: string; label: string; ok: boolean; why?: string }[] {
	if (!g.vale) return []
	const day = g.vale.day
	return residentAt(g, i.loc).flatMap((r) => {
		const p = PARLEY[r.code]
		if (!p || g.vale!.codex.includes(String(p.n))) return []
		const cost = '➤'.repeat(p.actions) + (p.pay === 'resources' ? ` spend ${day} resource${day > 1 ? 's' : ''}` : p.pay === 'discard' ? ` discard ${day} card${day > 1 ? 's' : ''}` : '')
		const test = p.skill ? ` · test ${p.skill === 'wi' ? 'Willpower or Intellect' : SKILL_NAME[p.skill]} (${p.diff})` : ''
		let why = ''
		if (i.actions < p.actions) why = 'Not enough actions'
		else if (p.pay === 'resources' && i.resources < day) why = 'Not enough resources'
		else if (p.pay === 'discard' && i.hand.length < day) why = 'Not enough cards in hand'
		return [{ code: r.code, label: `${cost} Parley${test} (codex ${p.n})`, ok: !why, why }]
	})
}

function parley(g: Game, i: Investigator, code: string): boolean | void {
	const opt = parleyOptions(g, i).find((o) => o.code === code)
	if (!opt?.ok) return false
	const p = PARLEY[code]
	g.prompt = null
	spendAction(g, i, p.actions)
	const name = nameOf(code)
	say(g, `${i.name} parleys with ${name}.`)
	if (p.skill === 'wi') {
		g.prompt = {
			kind: 'choose', inv: i.idx, title: `Parley with ${name}: test which skill against ${p.diff}?`,
			options: (['w', 'i'] as Skill[]).map((s) => ({ id: s, label: `${SKILL_NAME[s]} (${skillValue(g, i, s)})` })),
			then: 'valeParleyTest', data: code,
		}
		return
	}
	if (p.skill) return void later(g, parleyTest(g, i, code, p.skill))
	if (p.pay === 'resources') {
		i.resources -= g.vale!.day
		say(g, `${i.name} spends ${g.vale!.day} resource${g.vale!.day > 1 ? 's' : ''}.`)
	}
	if (p.pay === 'discard') {
		g.prompt = { kind: 'pickHand', inv: i.idx, title: `Parley with ${name}: choose and discard ${g.vale!.day} card${g.vale!.day > 1 ? 's' : ''}`, count: g.vale!.day, then: 'valeDiscardPaid', data: p.n }
		return
	}
	later(g, { k: 'valeCodex', inv: i.idx, n: p.n })
}
function parleyTest(g: Game, i: Investigator, code: string, skill: Skill): Step {
	const p = PARLEY[code]
	return testStep(g, i, skill, p.diff!, 'other', `Parley with ${nameOf(code)}`, { parley: true, onWin: [{ k: 'valeCodex', inv: i.idx, n: p.n }] })
}

function valeLocAbilities(g: Game, i: Investigator, l: Location) {
	const v = g.vale!
	const out: { what: string; label: string; action: boolean; code?: string }[] = []
	const cx = LOC_CODEX[l.code]
	if (cx) {
		const [n, label] = cx
		const open = n === 14 ? !v.store.includes(i.idx) : !v.codex.includes(String(n))
		if (open) out.push({ what: 'codex', label: `${label} (codex ${n})`, action: true })
	}
	if (l.code === VALE.boarding && (i.damage || i.horror) && !i.used.includes('boarding@game')) out.push({ what: 'heal', label: 'Heal 1 damage or 1 horror', action: true })
	if (l.code === VALE.chapel && !i.used.includes('chapel@game')) out.push({ what: 'spell', label: 'Search the top 9 cards of your deck for a Spell', action: true })
	if (l.code === VALE.school && !i.used.includes('school@game')) out.push({ what: 'tome', label: 'Search your deck for a Tome asset', action: true })
	if (l.code === VALE.crossroads && players(g) <= 2 && !v.round.includes('crossroads')) out.push({ what: 'fastMove', label: 'Move to a connecting location (free)', action: false })
	return out
}

function valeLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	switch (what) {
		case 'codex':
			return now(g, { k: 'valeCodex', inv: i.idx, n: LOC_CODEX[l.code][0] })
		case 'heal':
			i.used.push('boarding@game')
			if (i.damage) i.damage--
			else if (i.horror) i.horror--
			return say(g, `${i.name} rests at the Boarding House.`)
		case 'spell':
			i.used.push('chapel@game')
			return now(g, { k: 'valeSearch', inv: i.idx, traits: ['spell'], top: 9, then: 'hand', title: 'Hemlock Chapel: draw a Spell card' })
		case 'tome':
			i.used.push('school@game')
			return now(g, { k: 'valeSearch', inv: i.idx, traits: ['tome'], type: 'asset', top: 0, then: 'hand', title: 'Vale Schoolhouse: draw a Tome asset' })
		case 'fastMove':
			g.vale!.round.push('crossroads')
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'The Crossroads: move to a connecting location',
				options: connected(g, l.id).map((id) => ({ id, label: nameOf(loc(g, id)!.code), code: loc(g, id)!.code })),
				then: 'pickMove', optional: true,
			}
			return
	}
}

function valeStep(g: Game, s: Step) {
	const i = s.inv != null ? g.invs[s.inv] : undefined
	const v = g.vale!
	switch (s.k) {
		case 'valeIntro':
			g.prompt = {
				kind: 'choose', inv: g.lead, title: 'Mother Rachel: “Welcome to Hemlock Vale. What brings you here?”',
				text: 'Your answer adds a token to the chaos bag for the rest of the campaign.',
				options: [
					{ id: 'work', label: '“We’re here on a survey from Miskatonic University.”' },
					{ id: 'feast', label: '“We’re here for the Feast.”' },
				],
				then: 'valeWhy',
			}
			return
		case 'valeWhy': {
			const why = s.choice === 'feast' ? 'feast' : 'work'
			const tok = why === 'work' ? 'tablet' : 'elder_thing'
			v.why = why
			v.added.push(tok)
			g.bag.push(tok)
			say(g, `1 ${tok.replace('_', ' ')} token is added to the chaos bag for the rest of the campaign.`)
			notice(g, { kind: 'notice', style: 'story', title: 'Welcome to Hemlock Vale!', story: why === 'work' ? 'intro_2' : 'intro_3', text: `Add 1 ${tok.replace('_', ' ')} token to the chaos bag for the remainder of the campaign.` })
			notice(g, { kind: 'notice', style: 'story', title: 'Mind your place', story: 'intro_4' })
			notice(g, { kind: 'notice', style: 'card', title: 'Day One', code: VALE.dayOne })
			return
		}
		case 'valeParleyTest':
			return now(g, parleyTest(g, i!, s.data, s.choice as Skill))
		case 'valeDiscardPaid':
			for (const uid of s.uids as number[]) {
				const c = i!.hand.find((x) => x.uid === uid)
				if (c) discardFromHand(g, i!, c)
			}
			return now(g, { k: 'valeCodex', inv: i!.idx, n: s.data })
		case 'valeCodex':
			return readCodex(g, i!, s.n)
		case 'valeFreePlay': {
			const opts = i!.hand.filter((c) => {
				const pc = PCARDS[c.code]
				return pc && (s.traits as string[]).some((t) => hasTrait(c.code, t)) && (!s.asset || pc.type === 'asset') && ['asset', 'event'].includes(pc.type)
			})
			if (!opts.length) return say(g, `${i!.name} has no ${(s.traits as string[]).join(' or ')} ${s.asset ? 'asset' : 'card'} in hand to play.`)
			g.prompt = { kind: 'choose', inv: i!.idx, title: s.title, options: opts.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'valeFreePlayPick', optional: true }
			return
		}
		case 'valeFreePlayPick':
			if (s.choice !== 'skip') now(g, { k: 'playCard', inv: i!.idx, uid: Number(s.choice), paid: true })
			return
		case 'valeSearch': {
			const pool = s.top ? i!.deck.slice(0, s.top) : i!.deck
			const opts = pool.filter((c) => {
				const pc = PCARDS[c.code]
				return pc && !pc.subtype && (s.traits as string[]).some((t) => hasTrait(c.code, t)) && (!s.type || pc.type === s.type)
			})
			if (!opts.length) {
				i!.deck = shuffle(i!.deck, rng(g))
				return say(g, `${i!.name} searches but finds no ${(s.traits as string[]).join(' or ')} card. The deck is shuffled.`)
			}
			g.prompt = { kind: 'choose', inv: i!.idx, title: s.title, options: opts.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'valeSearchPick', data: s.then, optional: true }
			return
		}
		case 'valeSearchPick': {
			const c = s.choice === 'skip' ? undefined : i!.deck.find((x) => x.uid === Number(s.choice))
			if (c) {
				i!.deck = i!.deck.filter((x) => x !== c)
				i!.hand.push(c)
				say(g, `${i!.name} takes ${nameOf(c.code)}.`)
			}
			i!.deck = shuffle(i!.deck, rng(g))
			if (c && s.data === 'play') now(g, { k: 'playCard', inv: i!.idx, uid: c.uid, paid: true })
			return
		}
		case 'valeDrawOrGain':
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: 'Draw 1 card or gain 1 resource?',
				options: [
					{ id: 'draw', label: 'Draw 1 card' },
					{ id: 'gain', label: 'Gain 1 resource' },
				],
				then: 'valeDrawOrGainPick',
			}
			return
		case 'valeDrawOrGainPick':
			if (s.choice === 'draw') {
				drawPlayer(g, i!, 1)
				say(g, `${i!.name} draws 1 card.`)
			} else {
				i!.resources++
				say(g, `${i!.name} gains 1 resource.`)
			}
			return
		case 'valeAnywhere': {
			const opts = g.locs.filter((l) => l.id !== i!.loc)
			g.prompt = { kind: 'choose', inv: i!.idx, title: 'Theo offers a ride: you may move to any location', options: opts.map((l) => ({ id: l.id, label: nameOf(l.code), code: l.code })), then: 'pickMove', optional: true }
			return
		}
		case 'valeStoreAsk':
			if (i!.resources < 1) return say(g, `${i!.name} has no resource to spend at Tad's.`)
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: "Tad's General Store: spend 1 resource to search your deck for an Item and play it, ignoring its cost?",
				options: [{ id: 'yes', label: 'Spend 1 resource and search' }], then: 'valeStorePay', optional: true,
			}
			return
		case 'valeStorePay':
			if (s.choice !== 'yes') return
			i!.resources--
			return now(g, { k: 'valeSearch', inv: i!.idx, traits: ['item'], top: 0, then: 'play', title: "Tad's General Store: play an Item, ignoring its cost" })
	}
}

function readCodex(g: Game, i: Investigator, n: number) {
	const v = g.vale!
	const id = String(n)
	if (n === 14) {
		if (v.store.includes(i.idx)) return
		v.store.push(i.idx)
	} else if (v.codex.includes(id)) return
	if (!v.codex.includes(id)) v.codex.push(id)
	const cx = CODEX[n]
	const guide = GUIDE.fhv_prologue?.story ?? {}
	const what = n <= 8 ? nameOf(cx.pic) : nameOf(cx.pic)
	say(g, `Codex ${n}: ${what}.`)
	notice(g, { kind: 'notice', style: 'story', title: `Codex ${n}: ${what}`, story: `codex_${n}`, code: cx.pic, text: guide[`codex_${n}_effects`]?.text })
	const free = (traits: string[], asset: boolean, title: string) => later(g, { k: 'valeFreePlay', inv: i.idx, traits, asset, title })
	const top9 = (traits: string[], title: string) => later(g, { k: 'valeSearch', inv: i.idx, traits, top: 9, then: 'hand', title })
	switch (n) {
		case 1: free(['charm', 'spell'], true, 'You may play a Charm or Spell asset from your hand, ignoring its cost'); break
		case 2: free(['tool'], false, 'You may play a Tool card from your hand, ignoring its cost'); break
		case 3: top9(['tactic', 'trick'], 'Take a Tactic or Trick card from the top 9 of your deck'); break
		case 4: top9(['tome', 'talent'], 'Take a Tome or Talent card from the top 9 of your deck'); break
		case 5: later(g, { k: 'gain', inv: i.idx, n: 3 }, { k: 'say', text: `${i.name} gains 3 resources.` }); break
		case 6: later(g, { k: 'draw', inv: i.idx, n: 3 }, { k: 'say', text: `${i.name} draws 3 cards.` }); break
		case 7: free(['weapon'], false, 'You may play a Weapon card from your hand, ignoring its cost'); break
		case 8: later(g, { k: 'valeAnywhere', inv: i.idx }); break
		case 14: later(g, { k: 'valeStoreAsk', inv: i.idx }); break
		case 16: top9(['ally'], 'Take an Ally card from the top 9 of your deck'); break
		default: later(g, { k: 'valeDrawOrGain', inv: i.idx })
	}
	if (cx.rel) {
		const key = RESIDENT_KEY[cx.rel]
		v.rel[key] = (v.rel[key] ?? 0) + 1
		say(g, `${nameOf(cx.rel)}'s Relationship Level increases.`)
	}
	if (cx.place && !v.residents.some((r) => r.code === cx.place![0])) {
		const at = g.locs.find((l) => l.code === cx.place![1])!
		v.residents.push({ code: cx.place[0], loc: at.id })
		say(g, `${nameOf(cx.place[0])} is now at ${nameOf(cx.place[1])}.`)
	}
}

function valeAgendaEnds(g: Game) {
	const a = agendaCard(g)
	say(g, `The agenda advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	for (const i of active(g)) {
		i.resigned = true
		say(g, `${i.name} resigns.`)
	}
	// Resolution 1: exploring the Isle is allegedly dangerous
	g.vale!.added.push('auto_fail')
	g.bag.push('auto_fail')
	g.steps = []
	later(g, { k: 'end', res: 'R1' })
}

function valeToken(g: Game, tok: string, i: Investigator, parley: boolean, hard: boolean): { v: number; note: string; auto?: boolean; win?: boolean; again?: boolean } {
	const day = g.vale?.day ?? 1
	switch (tok) {
		case 'skull':
			return { v: -(day + (hard ? 1 : 0)), note: hard ? `-X: X is 1 more than the current day number (${day}).` : `-X: X is the current day number (${day}).` }
		case 'cultist':
			if (hard) return parley ? { v: 1, note: 'Parley attempt: this token counts as +1.' } : { v: -1, note: 'If this is a parley attempt, it counts as +1 instead.' }
			return parley ? { v: 1, note: 'Parley attempt: you automatically succeed.', win: true } : { v: 1, note: 'If this is a parley attempt, you automatically succeed.' }
		case 'tablet': {
			const few = i.hand.length < (hard ? 2 : 3)
			return hard
				? { v: few ? -2 : -4, note: `-4, or -2 if you have fewer than 2 cards in hand (you have ${i.hand.length}).` }
				: { v: few ? 0 : -2, note: `-2, or 0 if you have fewer than 3 cards in hand (you have ${i.hand.length}).` }
		}
		case 'elder_thing':
			return parley ? { v: hard ? -3 : -1, note: 'Parley attempt: reveal another token.', again: true } : { v: hard ? -3 : -1, note: 'If this is a parley attempt, reveal another token.' }
		case 'auto_fail':
			return { v: 0, note: 'Auto-fail token: skill counts as 0.', auto: true }
		case 'elder_sign': {
			const es = elderSign(i.code)
			return { v: es.n, note: `Elder sign: ${es.text}` }
		}
	}
	return { v: Number(tok), note: '' }
}

export { SKILLS }
