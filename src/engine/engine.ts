// The rules. newGame() sets up The Pit of Despair; apply(game, intent) returns the next game state.
// Work waits in g.steps (plain data so games can be saved); anything the player must decide is g.prompt.
import { BAGS, ENC, FHV, GUIDE, HEMLOCK_CURSE, PCARDS, SKILL_NAME, TDC, TTN_GUIDE, TTN_STORY, card, hasTrait, type Skill, SKILLS } from '../data/data'
import { abilities, boosts, eventEffects, isFast, skillBonus, slotsOf, SLOT_LIMIT, usesOf, elderSign, type Eff } from './cards'
import { pick, shuffle } from './rng'
import type { Abducted, Car, GearState, JobState, LairState, LightState, MaelState, TracesState, DawnState, DeepState, ReefState, Difficulty, Dir, ElinaState, Enemy, Game, HeathState, HouseState, InPlay, Investigator, Key, Location, NightState, Option, PlayerCard, Prompt, SkillTest, Step, ValeState } from './types'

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
	/** Hemlock Vale surveys: what each investigator kept from the prelude (their hand is their opening hand) */
	carry?: { hand: string[]; asset?: string; resources: number; clues: number }[]
	/** Hemlock Vale surveys: the campaign log so far */
	vale?: { rel: Record<string, number>; added: string[]; why?: 'work' | 'feast'; day?: number; flags?: string[] }
	/** Hemlock Vale: each investigator's trauma so far (they start with that much damage and horror) */
	trauma?: { physical: number; mental: number }[]
	/** extra resources each investigator starts with (The Second Evening, codex Θ) */
	startResources?: number
	/** hidden campaign log counts (dance_count) */
	counts?: Record<string, number>
	/** The Innsmouth Conspiracy: the campaign log so far (Memories Recovered…) */
	tic?: { memories: string[]; flags?: string[]; added?: string[] }
	/** The Drowned City: the campaign log so far (flags, tokens added to the bag) */
	tdc?: { flags: string[]; added?: string[] }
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
	if (isRock(g) && g.act.stage === 2) return railConnected(g, l)
	if (g.house) return houseConnected(g, l)
	if (g.heath) return heathConnected(g, l)
	if (g.elina) return elinaConnected(g, l)
	if (g.traces) return tracesConnected(g, l)
	if (g.reef) return reefConnected(g, l)
	if (g.gear) return gearConnected(g, l)
	if (g.light) return lightConnected(g, l)
	if (g.lair) return lairConnected(g, l)
	if (g.job) return jobConnected(g, l)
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
	if (isRock(g)) s = rockShroud(g, l, s)
	if (g.hollow) s = hollowShroud(g, l, s)
	if (g.house) s = houseShroud(g, l, s)
	if (g.night) s = nightShroud(g, l, s)
	if (g.heath) s = heathShroud(g, l, s)
	if (g.elina) s = elinaShroud(g, l, s)
	if (g.traces) s = tracesShroud(g, l, s)
	if (g.job) s = jobShroud(g, l, s)
	if (g.mael) s = maelShroud(g, l, s)
	// Shrine to Hydra: -3 shroud while an investigator there controls the green key
	if (g.light && l.code === LIGHT.shrine && active(g).some((i) => i.loc === l.id && i.keys.includes('green'))) s -= 3
	// Fog over Innsmouth: each location gets +1 shroud (each copy)
	if (g.gear) s += g.gear.fog
	// Fish Street Bridge: +1 shroud for each barrier between it and any connecting location
	if (g.deep && l.code === DEEP.bridge) s += barriersAround(g, l.id)
	return Math.max(0, s)
}
/** Stands in for a health of “–” (Dagon and Hydra in Y'ha-nthlei): out of reach. */
export const NO_HEALTH = 9999
export function enemyHp(g: Game, e: Enemy) {
	if (g.hollow && e.code === HOLLOW.stalking) return Math.max(1, g.hollow.dark)
	if (g.hollow && e.code === HOLLOW.ursine) return 5 + 2 * players(g)
	if (g.house) return houseHp(g, e)
	if (g.heath) return heathHp(g, e)
	if (g.elina) return elinaHp(g, e)
	if (g.deep) return deepHp(g, e)
	if (g.reef) return reefHp(g, e)
	if (g.light) return lightHp(g, e)
	if (g.lair) return lairHp(g, e)
	// Dagon and Hydra have no health: they can be hurt, never defeated
	if (g.mael && isAncient(e)) return NO_HEALTH
	if (g.job) return jobHp(g, e)
	if (g.night && e.code === NIGHT.ursine) return 6 + 3 * players(g)
	// Mother Rachel gets +2 health per investigator
	if (g.eve && e.code === EVE.rachel) return 2 + 2 * players(g)
	const c = card(e.code) as { hp?: number; hpPer?: boolean }
	return (c.hp ?? 1) * (c.hpPer ? players(g) : 1)
}
export function enemyStat(g: Game, e: Enemy, s: 'fight' | 'evade') {
	// Frenzied Miner: X is its column number
	if (e.code === ROCK.miner) return loc(g, e.loc)?.x ?? 0
	const v = (card(e.code) as { fight?: number; evade?: number })[s] ?? 0
	if (g.elina) return elinaStat(g, e, s, v)
	if (g.deep) return deepStat(g, e, v)
	if (g.traces) return tracesStat(g, e, s, v)
	if (g.job) return jobStat(g, e, s, v)
	if (g.light) return lightStat(g, e, s, v)
	if (g.mael) return maelStat(g, e, s, v)
	// Initiate of Dagon: +2 fight and +2 evade while it has no doom on it
	if (g.lair && e.code === ELINA.initiate && !e.doom) return v + 2
	// Winged One: its evade is the shroud value of its location
	if (g.gear && e.code === GEAR.winged && s === 'evade') return loc(g, e.loc) ? shroud(g, loc(g, e.loc)!) : 0
	// Brood Queen: +1 fight for each other Insect enemy in play
	if (g.heath && e.code === HEATH.queen && s === 'fight') return v + Math.max(0, insectsInPlay(g) - 1)
	// Poisonblossom (Night): +1 fight for each overgrowth on it
	if (g.hollow && e.code === HOLLOW.poison && s === 'fight' && g.vale?.time === 'night') return v + (g.hollow.growth[e.uid] ?? 0)
	// Coop: each enemy at Coop gets +1 fight and +1 evade
	if (g.night && loc(g, e.loc)?.code === NIGHT.coop && loc(g, e.loc)?.revealed) return v + 1
	return v
}
/** An enemy's damage value (Poisonblossom grows). */
export function enemyDmg(g: Game, e: Enemy) {
	const d = (card(e.code) as { dmg?: number }).dmg ?? 0
	if (g.hollow && e.code === HOLLOW.poison) return d + (g.hollow.growth[e.uid] ?? 0)
	// Barn: enemies at Barn get +1 damage value
	if (g.night && loc(g, e.loc)?.code === NIGHT.barn && loc(g, e.loc)?.revealed) return d + 1
	return d
}
export function maxSan(g: Game, i: Investigator) {
	// Innsmouth Look: -1 sanity
	return i.san - i.threat.filter((t) => t.code === DREAMS || t.code === ELINA.look).length + (controls(g, i, HOLLOW.bertie) ? 1 : 0)
}
export function maxHp(g: Game, i: Investigator) {
	return i.hp + (controls(g, i, HOLLOW.bertie) ? 1 : 0)
}
export function skillValue(g: Game, i: Investigator, s: Skill, kind?: SkillTest['kind']): number {
	let v = i.skills[s]
	for (const c of i.play) if (!blanked(g, c.uid)) for (const b of boosts(c.code)) if (b.skill === s && (!b.when || b.when === kind)) v += b.n
	for (const t of i.threat) {
		if (t.code === DREAMS && s === 'w') v -= 1
		if (card(t.code).name === 'Haunted') v -= 1
		// Innsmouth Look: -1 intellect
		if (t.code === ELINA.look && s === 'i') v -= 1
	}
	for (const a of [...(g.rock?.allies ?? []), ...(g.house?.allies ?? []), ...(g.night?.allies ?? []), ...(g.eve?.allies ?? [])]) if (a.owner === i.idx && RESIDENT_BOOST[a.code] === s) v += 1
	// The Final Evening: Dr. Marquez under your control (no ally slot) gives +1 intellect and +1 agility
	if (g.eve?.allies.some((a) => a.code === EVE.marquez && a.owner === i.idx) && (s === 'i' || s === 'a')) v += 1
	if (g.hollow) v += hollowSkill(g, i, s)
	if (g.night) v += nightSkill(g, i, s)
	// Headdress of Y'ha-nthlei: +1 while investigating a flooded location or attacking/evading an enemy at one
	if (g.reef && (kind === 'investigate' || kind === 'fight' || kind === 'evade') && holdsRelic(g, i, 'black') && floodFor(g, i) > 0) v += 1
	if ((g.light || g.lair || g.mael) && (kind === 'investigate' || kind === 'fight' || kind === 'evade') && i.play.some((c) => c.code === REEF.headdress) && (loc(g, i.loc)?.flood ?? 0) > 0) v += 1
	return Math.max(0, v)
}
const key = (k: string) => k[0].toUpperCase() + k.slice(1)

function drawPlayer(g: Game, i: Investigator, n = 1, cont = false) {
	if (n < 1 || isOut(i) || brined(g, i, 'draw cards')) return
	const steps: Step[] = []
	if (!cont && (g.rock || g.heath)) chromaBlight(g, i)
	if (!cont && g.hollow) spores(g, i)
	if (!i.deck.length) {
		if (!i.discard.length) return
		i.deck = shuffle(i.discard, rng(g))
		i.discard = []
		steps.push({ k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Empty deck' })
	}
	const c = i.deck.shift()!
	const pc = PCARDS[c.code]
	if (pc?.subtype && (['treachery', 'enemy'].includes(pc.type) || (isVale(g) && !isEve(g)))) {
		say(g, `${i.name} draws ${pc.name}.`)
		steps.push({ k: 'weakness', inv: i.idx, uid: c.uid, code: c.code })
	} else i.hand.push(c)
	if (n > 1) steps.push({ k: 'draw', inv: i.idx, n: n - 1, cont: true })
	now(g, ...steps)
}

// ---------------------------------------------------------------- set up
export function newGame(s: Setup): Game {
	const g: Game = {
		v: 1,
		seed: s.seed,
		uid: 1,
		scenario: s.scenario ?? 'the_pit_of_despair',
		campaign: s.scenario === 'fhv_prologue' || s.scenario === 'written_in_rock' || s.scenario === 'the_twisted_hollow' || s.scenario === 'dawn_of_the_second_day' || s.scenario === 'hemlock_house' || s.scenario === 'the_longest_night' || s.scenario === 'dawn_of_the_final_day' || s.scenario === 'the_silent_heath' || s.scenario === 'the_final_evening' ? 'fhv' : s.scenario === 'traces_to_nowhere' ? 'ttn' : s.scenario === 'one_last_job' ? 'tdc' : 'tic',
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
			start: [...p.deck],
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
	if (g.scenario === 'written_in_rock') {
		setupRock(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'the_twisted_hollow') {
		setupHollow(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'dawn_of_the_second_day') {
		setupDawn(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'dawn_of_the_final_day') {
		setupFinal(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'the_final_evening') {
		setupEve(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'hemlock_house') {
		setupHouse(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'the_longest_night') {
		setupNight(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'the_silent_heath') {
		setupHeath(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'the_vanishing_of_elina_harper') {
		setupElina(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'in_too_deep') {
		setupDeep(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'devil_reef') {
		setupReef(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'horror_in_high_gear') {
		setupGear(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'a_light_in_the_fog') {
		setupLight(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'into_the_maelstrom') {
		setupMael(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'the_lair_of_dagon') {
		setupLair(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'traces_to_nowhere') {
		setupTraces(g, s)
		run(g)
		return g
	}
	if (g.scenario === 'one_last_job') {
		setupJob(g, s)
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
	// a choice with nothing to choose (whoever gave their keys away fell to an attack first) would hold the game for good
	const waiting = () => {
		if (g.prompt?.kind === 'choose' && !g.prompt.options.length && !g.prompt.optional) g.prompt = null
		return !!g.prompt
	}
	while (!waiting() && !g.over) {
		if (g.notices.length) {
			g.prompt = g.notices.shift()!
			break
		}
		if ((g.rock || g.heath) && gleamCheck(g)) continue
		if (g.mael && maelWatch(g)) continue
		const s = g.steps.shift()
		if (!s) {
			// the Waveworn Idol's action outside your turn: back to where the game was once it is spent
			if (g.outOfTurn) {
				const i = g.invs[g.outOfTurn.inv]
				if (isOut(i) || i.actions < 1) backToTurn(g)
				else g.prompt = { kind: 'turn', inv: i.idx }
				continue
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
			return enemyAttacksFor(g, s.inv, s.attacks, s.done)
		case 'attack':
			return attack(g, s.enemy, s.inv, s.exhaust, s.aoo, s.force)
		case 'exhaustEnemy': {
			const e = enemy(g, s.enemy)
			if (e) e.exhausted = true
			return
		}
		case 'upkeep':
			return upkeep(g)
		case 'handSize':
			if (i && !isOut(i) && i.hand.length > maxHand(i))
				g.prompt = { kind: 'pickHand', inv: i.idx, title: `Discard down to ${maxHand(i)} card${maxHand(i) === 1 ? '' : 's'} (${i.hand.length - maxHand(i)} to discard)`, count: i.hand.length - maxHand(i), then: 'discardPicked' }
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
			if (i && !isOut(i)) drawPlayer(g, i, s.n, !!s.cont)
			return
		case 'gain':
			// Hunting Deep One: while it is engaged with you, you cannot gain resources
			if (i && g.reef && g.enemies.some((e) => e.code === REEF.hunting && e.engaged === i.idx)) return say(g, `The Hunting Deep One keeps ${i.name} from gaining resources.`)
			if (i && !isOut(i) && !brined(g, i, 'gain resources')) i.resources += s.n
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
			return revealLocation(g, s.loc, s)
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
		case 'curseFailed':
			if (!i) return
			say(g, `The Hemlock Curse: ${i.name} discards each card in their hand.`)
			for (const c of [...i.hand]) discardFromHand(g, i, c)
			return
		case 'curseTurnEnd': {
			// The Hemlock Curse, Forced: at the end of your turn, if it is in your hand, discard 1 card at random from it
			if (!i || isOut(i) || !i.hand.some((c) => c.code === HEMLOCK_CURSE)) return
			const c = i.hand[pick(i.hand.length, rng(g))]
			say(g, `The Hemlock Curse: ${i.name} discards ${nameOf(c.code)} at random.`)
			discardFromHand(g, i, c)
			return
		}
		case 'clearTest':
			g.test = null
			return
		case 'notice':
			notice(g, s.prompt)
			return
		default:
			if (s.k.startsWith('vale')) return valeStep(g, s)
			if (s.k.startsWith('dawn')) return dawnStep(g, s)
			if (s.k.startsWith('final')) return finalStep(g, s)
			if (/^eve[A-Z]/.test(s.k)) return eveStep(g, s)
			if (s.k.startsWith('rock')) return rockStep(g, s)
			if (s.k.startsWith('hollow')) return hollowStep(g, s)
			if (s.k.startsWith('house')) return houseStep(g, s)
			if (s.k.startsWith('night')) return nightStep(g, s)
			if (s.k.startsWith('heath')) return heathStep(g, s)
			if (s.k.startsWith('elina')) return elinaStep(g, s)
			if (s.k.startsWith('deep')) return deepStep(g, s)
			if (s.k.startsWith('reef')) return reefStep(g, s)
			if (s.k.startsWith('gear')) return gearStep(g, s)
			if (s.k.startsWith('light')) return lightStep(g, s)
			if (s.k.startsWith('lair')) return lairStep(g, s)
			if (s.k.startsWith('mael')) return maelStep(g, s)
			if (s.k.startsWith('traces')) return tracesStep(g, s)
			if (s.k.startsWith('job')) return jobStep(g, s)
			return choice(g, s)
	}
}

// ---------------------------------------------------------------- rounds and phases
function phase(g: Game, p: Game['phase']) {
	g.phase = p
	g.active = null
	for (const i of g.invs) i.used = i.used.filter((u) => !u.endsWith('@phase'))
	if (g.rock) g.rock.switchUses = 0
	if (g.gear) g.gear.chased = []
	if (g.light) g.light.held = []
	if (g.mael) g.mael.held = []
	if (p === 'mythos') {
		g.round++
		say(g, `— Round ${g.round}: Mythos phase —`)
		g.agenda.doom++
		say(g, `1 doom is placed on the agenda (${g.agenda.doom}).`)
		// The Onslaught: after doom is placed on it, each investigator draws the top card of the Enemy deck
		if (g.night) for (const i of rotate(g)) later(g, { k: 'nightEnemyDraw', inv: i.idx })
		// The Silent Heath: when doom is placed on the agenda, while the Brood Queen is set aside
		if (g.heath) later(g, { k: 'heathSilence' })
		// Traces to Nowhere: after doom is placed on agendas 2–4
		if (g.traces) later(g, { k: 'tracesDoom' })
		later(g, { k: 'checkDoom' })
		for (const i of rotate(g)) later(g, { k: 'mythosDraw', inv: i.idx })
		// Hemlock House, agendas 2 and 3: when the mythos phase ends, make a predation test
		if (g.house) later(g, { k: 'houseMythosEnds' })
		// Wizard of the Order: 1 doom at the end of the mythos phase
		if (g.lair) later(g, { k: 'lairMythosEnds' })
		later(g, { k: 'phase', p: 'investigation' })
	} else if (p === 'investigation') {
		say(g, `— Round ${g.round}: Investigation phase —`)
		for (const i of g.invs) (i.turnDone = false), (i.actions = 3)
		later(g, { k: 'nextTurn' })
	} else if (p === 'enemy') {
		say(g, '— Enemy phase —')
		later(
			g,
			...(g.hollow ? [{ k: 'hollowInvEnds' }] : []),
			...(g.traces ? [{ k: 'tracesInvEnds' }] : []),
			...(g.gear ? [{ k: 'gearInvEnds' }] : []),
			...(g.light ? [{ k: 'lightInvEnds' }] : []),
			...(g.mael ? [{ k: 'maelInvEnds' }] : []),
			{ k: 'enemyMoves' },
			{ k: 'enemyAttacks' },
			...(g.night ? [{ k: 'nightCaptives' }, { k: 'nightEnemyEnds' }] : []),
			...(g.rock ? [{ k: 'rockEnemyPhaseEnds' }] : []),
			...(g.hollow ? [{ k: 'hollowEnemyEnds' }] : []),
			...(g.house ? [{ k: 'houseEnemyEnds' }] : []),
			...(g.heath ? [{ k: 'heathEnemyEnds' }] : []),
			...(g.elina ? [{ k: 'elinaEnemyEnds' }] : []),
			...(g.deep ? [{ k: 'deepEnemyEnds' }] : []),
			...(g.reef ? [{ k: 'reefEnemyEnds' }] : []),
			...(g.gear ? [{ k: 'gearEnemyEnds' }] : []),
			...(g.light ? [{ k: 'lightEnemyEnds' }] : []),
			...(g.lair ? [{ k: 'lairEnemyEnds' }] : []),
			...(g.mael ? [{ k: 'maelEnemyEnds' }] : []),
			...(g.traces ? [{ k: 'tracesEnemyEnds' }] : []),
			{ k: 'phase', p: 'upkeep' },
		)
	} else if (p === 'upkeep') {
		say(g, '— Upkeep phase —')
		later(g, { k: 'upkeep' })
	}
}
function rotate(g: Game) {
	return [...g.invs.slice(g.lead), ...g.invs.slice(0, g.lead)].filter((i) => !isOut(i))
}

function nextTurn(g: Game) {
	if (g.over || g.outOfTurn) return
	const left = rotate(g).filter((i) => !i.turnDone)
	if (!left.length) return later(g, { k: 'phase', p: 'enemy' })
	if (left.length === 1) return now(g, { k: 'turnStart', inv: left[0].idx })
	g.prompt = { kind: 'pickInv', options: left.map((i) => i.idx) }
}

function turnStart(g: Game, i: Investigator) {
	g.active = i.idx
	i.actions = 3
	if (g.hollow) g.hollow.extra[i.idx] = []
	if (g.final) g.final.extra[i.idx] = []
	if (g.eve) g.eve.extra[i.idx] = []
	if (g.house) houseTurnStart(g, i)
	if (g.night) nightTurnStart(g, i)
	if (g.heath) heathTurnStart(g, i)
	if (g.traces) tracesTurnStart(g, i)
	const l = loc(g, i.loc)
	// the struggle for air is The Pit of Despair's rule (and Devil Reef's and The Lair of Dagon's agendas')
	i.gasping = ((g.scenario === 'the_pit_of_despair' || !!g.lair || (!!g.mael && !suitOf(i))) && !!l && l.flood === 2) || (!!g.reef && floodFor(g, i) === 2)
	// Psychic Pull: lose 1 action
	if (g.reef?.lose.includes(i.idx)) {
		i.actions -= g.reef.lose.filter((x) => x === i.idx).length
		g.reef.lose = g.reef.lose.filter((x) => x !== i.idx)
		i.actions = Math.max(0, i.actions)
	}
	if (g.light?.lose.includes(i.idx)) {
		i.actions = Math.max(0, i.actions - g.light.lose.filter((x) => x === i.idx).length)
		g.light.lose = g.light.lose.filter((x) => x !== i.idx)
	}
	if (g.mael?.lose.includes(i.idx)) {
		i.actions = Math.max(0, i.actions - g.mael.lose.filter((x) => x === i.idx).length)
		g.mael.lose = g.mael.lose.filter((x) => x !== i.idx)
	}
	i.breathed = false
	if (i.gasping) say(g, `${i.name} begins the turn at a fully flooded location and struggles for air!`)
}

/** "Immediately take an action as if it were your turn", outside your turn: the rest of the game waits until it is spent. */
function actOutOfTurn(g: Game, i: Investigator) {
	g.outOfTurn = { inv: i.idx, active: g.active, actions: i.actions, steps: g.steps, test: g.test }
	g.steps = []
	g.test = null
	g.active = i.idx
	i.actions = 1
}
function backToTurn(g: Game) {
	const o = g.outOfTurn!
	g.outOfTurn = undefined
	g.invs[o.inv].actions = o.actions
	g.active = o.active != null && !isOut(g.invs[o.active]) ? o.active : null
	g.steps = o.steps
	g.test = o.test
}
/** Lose 1 action. Outside your turn it comes off the turn still ahead of you this round; once that turn is over the round's
 * actions are gone already, and new ones only come in the next upkeep, so there is nothing left to lose. */
export const turnOver = (g: Game, i: Investigator) => g.active !== i.idx && (g.phase === 'enemy' || (g.phase === 'investigation' && i.turnDone))
function loseAction(g: Game, i: Investigator, ahead: number[]) {
	if (turnOver(g, i)) return say(g, `${i.name}'s turn is over: there is no action left to lose.`)
	if (g.active === i.idx) i.actions = Math.max(0, i.actions - 1)
	else ahead.push(i.idx)
	say(g, `${i.name} loses 1 action.`)
}

function endTurn(g: Game, i: Investigator) {
	if (g.outOfTurn) return void (i.actions = 0)
	if (i.turnDone) return
	i.turnDone = true
	g.active = null
	g.turnFlags = {}
	if (g.house) g.house.used = g.house.used.filter((u) => !u.endsWith('@turn'))
	if (g.night) g.night.used = g.night.used.filter((u) => !u.endsWith('@turn'))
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
		if (g.deep) deepTurnEnds(g, i)
		if (g.light) shed(g, LIGHT.totality, [i])
		if (i.hand.some((c) => c.code === HEMLOCK_CURSE)) later(g, { k: 'curseTurnEnd', inv: i.idx })
		// Frozen in Fear: at the end of your turn, test Willpower (3); if you succeed, discard it
		const fz = i.threat.find((t) => t.code === NIGHT.frozen)
		if (fz) later(g, testStep(g, i, 'w', 3, 'treachery', 'Frozen in Fear', { onWin: [{ k: 'discardThreat', inv: i.idx, uid: fz.uid }] }))
		// Drawn to Darkness: when your turn ends, if you have no cards in hand, discard it
		if (!i.hand.length) for (const t of i.threat.filter((t) => t.code === JOB.drawn)) later(g, { k: 'discardThreat', inv: i.idx, uid: t.uid })
		// Crystal Nursery: after you end your turn in it, you may take 1 direct horror to draw the card beneath it
		if (g.heath && l?.code === HEATH.nursery) later(g, { k: 'heathNurseryAsk', inv: i.idx })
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
	// The Longest Night: an enemy a decoy stopped cannot ready for the remainder of the round
	if (g.night) {
		for (const e of g.enemies) if (g.night.stalled.includes(e.uid)) e.exhausted = true
		g.night.stalled = []
	}
	// Innsmouth Troublemaker (parleyed): it does not ready during the next upkeep phase
	if (g.elina) {
		for (const e of g.enemies) if (g.elina.stalled.includes(e.uid)) e.exhausted = true
		g.elina.stalled = []
	}
	if (g.deep) {
		for (const e of g.enemies) if (g.deep.stalled.includes(e.uid)) e.exhausted = true
		g.deep.stalled = []
	}
	// The Terror of Devil Reef (v. II): it cannot ready for the remainder of the round
	if (g.reef) {
		for (const e of g.enemies) if (g.reef.stalled.includes(e.uid)) e.exhausted = true
		g.reef.stalled = []
	}
	if (g.gear) {
		for (const e of g.enemies) if (g.gear.stalled.includes(e.uid)) e.exhausted = true
		g.gear.stalled = []
	}
	if (g.lair) for (const a of g.lair.attached) a.exhausted = false
	// Vault of Riches: the enemy locked in it does not ready during the next upkeep phase
	if (g.mael) {
		for (const e of g.enemies) if (g.mael.stalled.includes(e.uid)) e.exhausted = true
		g.mael.stalled = []
	}
	engageAll(g)
	const order = rotate(g)
	now(g,
		...order.map((i) => ({ k: 'draw', inv: i.idx, n: 1 })),
		...order.map((i) => ({ k: 'gain', inv: i.idx, n: 1 })),
		...order.map((i) => ({ k: 'handSize', inv: i.idx })),
		...(g.rock ? [{ k: 'rockRoundEnds' }] : []),
		...(g.hollow ? [{ k: 'hollowRoundEnds' }] : []),
		...(g.house ? [{ k: 'houseRoundEnds' }] : []),
		...(g.night ? [{ k: 'nightRoundEnds' }] : []),
		...(g.heath ? [{ k: 'heathRoundEnds' }] : []),
		...(g.elina ? [{ k: 'elinaRoundEnds' }] : []),
		...(g.deep ? [{ k: 'deepRoundEnds' }] : []),
		...(g.reef ? [{ k: 'reefRoundEnds' }] : []),
		...(g.gear ? [{ k: 'gearRoundEnds' }] : []),
		...(g.light ? [{ k: 'lightRoundEnds' }] : []),
		...(g.lair ? [{ k: 'lairRoundEnds' }] : []),
		...(g.traces ? [{ k: 'tracesRoundEnds' }] : []),
		...(g.job ? [{ k: 'jobRoundEnds' }] : []),
		{ k: 'phase', p: 'mythos' },
	)
}

// ---------------------------------------------------------------- doom, agenda, act
export function totalDoom(g: Game) {
	// The Onslaught: doom on cards other than this agenda subtracts from the total instead of adding to it
	if (g.night) return g.agenda.doom - (doomInPlay(g) - g.agenda.doom)
	return (
		g.agenda.doom +
		g.enemies.reduce((n, e) => n + e.doom, 0) +
		g.locs.reduce((n, l) => n + l.doom, 0) +
		g.invs.reduce((n, i) => n + (i.doom ?? 0) + [...i.play, ...i.threat].reduce((m, c) => m + c.doom, 0), 0)
	)
}
export function agendaCard(g: Game) {
	if (isNight(g)) return ENC[NIGHT.agenda]
	if (isFinal(g)) return ENC[FINAL.agenda]
	if (isEve(g)) return ENC[g.eve?.lambs ? EVE.lambs : EVE.agenda]
	if (isHeath(g)) return ENC[HEATH.agendas[g.agenda.stage - 1]]
	if (isElina(g)) return ENC[ELINA.agendas[g.agenda.stage - 1]]
	if (isDeep(g)) return ENC[DEEP.agendas[g.agenda.stage - 1]]
	if (isReef(g)) return ENC[g.agenda.stage === 1 ? (g.reef?.terror === 'v1' ? REEF.agendaV1 : REEF.agendaV2) : REEF.agenda2]
	if (isTraces(g)) return ENC[TRACES.agendas[g.agenda.stage - 1]]
	if (isJob(g)) return ENC[JOB.agendas[Math.min(2, g.agenda.stage) - 1]]
	if (isLight(g)) return ENC[LIGHT.agendas[g.agenda.stage - 1]]
	if (isLair(g)) return ENC[lairAgendaCode(g)]
	if (isMael(g)) return ENC[MAEL.agendas[g.agenda.stage - 1]]
	if (isGear(g)) return ENC[g.agenda.stage === 1 ? (g.gear?.agenda1 === 'v1' ? GEAR.agendaV1 : GEAR.agendaV2) : GEAR.agenda2]
	return ENC[(isDawn(g) ? [DAWN.agenda] : isVale(g) ? [VALE.agenda] : isRock(g) ? ROCK.agendas : isHollow(g) ? HOLLOW.agendas : isHouse(g) ? HOUSE.agendas : PIT.agendas)[g.agenda.stage - 1]]
}
export function actCard(g: Game) {
	if (isHouse(g)) return ENC[g.act.stage === 1 ? HOUSE.acts[0] : g.house?.act2 === 'against' ? HOUSE.against : HOUSE.heart]
	if (isNight(g)) return ENC[NIGHT.act]
	if (isFinal(g)) return ENC[FINAL.act]
	// The Final Evening: the agenda is both the current act and agenda
	if (isEve(g)) return ENC[g.eve?.lambs ? EVE.lambs : EVE.agenda]
	if (isHeath(g)) return ENC[HEATH.acts[g.act.stage - 1]]
	if (isElina(g)) return ENC[ELINA.acts[g.act.stage - 1]]
	if (isDeep(g)) return ENC[DEEP.acts[0]]
	if (isReef(g)) return ENC[REEF.act]
	if (isGear(g)) return ENC[GEAR.act]
	if (isLight(g)) return ENC[LIGHT.acts[g.act.stage - 1]]
	if (isLair(g)) return ENC[LAIR.acts[g.act.stage - 1]]
	if (isMael(g)) return ENC[g.act.stage === 1 ? MAEL.act : MAEL.city[g.mael?.acts[0] ?? 'v1']]
	if (isJob(g) && g.job) return ENC[g.act.stage === 1 ? JOB.act1[g.job.gang] : g.act.stage === 2 ? JOB.act2[g.job.gang] : JOB.music]
	if (isTraces(g)) return ENC[g.act.stage === 4 && g.traces?.culprit ? CULPRITS[g.traces.culprit].act : TRACES.acts[Math.min(3, g.act.stage) - 1]]
	return ENC[(isDawn(g) ? [DAWN.act] : isVale(g) ? [VALE.act] : isRock(g) ? ROCK.acts : isHollow(g) ? HOLLOW.acts : PIT.acts)[g.act.stage - 1]]
}
function checkDoom(g: Game) {
	if (totalDoom(g) >= (agendaCard(g).doom ?? 99)) now(g, { k: 'advanceAgenda' })
}
export function actClues(g: Game) {
	if (isJob(g)) return g.act.stage === 1 ? jobThreshold(g) : 0
	const a = actCard(g)
	return a.clues ? a.clues * (a.cluesFixed ? 1 : players(g)) : 0
}
export function canAdvanceAct(g: Game) {
	if (g.act.stage !== 1 || isVale(g) || isRock(g) || isHollow(g) || isHouse(g) || isNight(g) || isHeath(g) || isElina(g) || isDeep(g) || isReef(g) || isTraces(g) || isGear(g) || isJob(g) || isLair(g) || isMael(g)) return false
	const have = active(g).reduce((n, i) => n + i.clues, 0)
	return have >= actClues(g)
}

function advanceAgenda(g: Game) {
	if (isVale(g)) return valeAgendaEnds(g)
	if (isRock(g)) return rockAgenda(g)
	if (isHollow(g)) return hollowAgenda(g)
	if (isHouse(g)) return houseAgenda(g)
	if (isNight(g)) return nightAgenda(g)
	if (isHeath(g)) return heathAgenda(g)
	if (isElina(g)) return elinaAgenda(g)
	if (isDeep(g)) return deepAgenda(g)
	if (isReef(g)) return reefAgenda(g)
	if (isGear(g)) return gearAgenda(g)
	if (isLight(g)) return lightAgenda(g)
	if (isLair(g)) return lairAgenda(g)
	if (isMael(g)) return maelAgenda(g)
	if (isTraces(g)) return tracesAgenda(g)
	if (isJob(g)) return jobAgenda(g)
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
	if (isRock(g)) return rockAct(g)
	if (isHollow(g)) return hollowAct(g)
	if (isHouse(g)) return houseAct(g)
	if (isNight(g)) return nightAct(g)
	if (isHeath(g)) return heathAct(g)
	if (isElina(g)) return elinaCheckAct(g)
	if (isJob(g)) return jobAct(g)
	if (isLight(g)) return lightAct(g)
	if (isLair(g)) return lairAct(g)
	if (isMael(g)) return maelAct(g)
	if (isDeep(g) || isReef(g) || isTraces(g) || isGear(g)) return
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
	const max = floodMax(l)
	if (l.flood >= max) return false
	l.flood = (l.flood + 1) as 1 | 2
	say(g, `${g.light || g.lair || g.mael ? lightName(l) : nameOf(l.code)} is now ${l.flood === 2 ? 'fully' : 'partially'} flooded.`)
	if (g.reef) idolWakes(g, l)
	if (g.light || g.lair || g.mael) lightIdol(g, l.id)
	return true
}
function setFlood(g: Game, l: Location, lvl: 1 | 2) {
	const max = floodMax(l)
	const to = Math.min(lvl, max) as 1 | 2
	if (l.flood >= to) return
	l.flood = to
	say(g, `${g.lair || g.mael ? lightName(l) : nameOf(l.code)} is now ${to === 2 ? 'fully' : 'partially'} flooded.`)
	if (g.reef) idolWakes(g, l)
	if (g.light || g.lair || g.mael) lightIdol(g, l.id)
}

function revealLocation(g: Game, id: string, s: Step = { k: 'revealLoc' }) {
	const l = loc(g, id)
	if (!l || l.revealed) return
	l.revealed = true
	l.clues = clueValue(g, l.code)
	say(g, `${nameOf(l.code)} is revealed.`)
	notice(g, { kind: 'notice', style: 'location', title: nameOf(l.code), code: l.code })
	if (isRock(g)) return rockRevealed(g, l)
	if (isHollow(g)) return hollowRevealed(g, l, !!s.ignore, s.inv, s.from)
	if (isNight(g)) return nightRevealed(g, l, s.inv)
	if (isHeath(g)) return heathRevealed(g, l, s.inv)
	if (isDeep(g)) return deepRevealed(g, l)
	if (isReef(g)) return reefRevealed(g, l)
	if (isGear(g)) return gearRevealed(g, l)
	if (isLight(g)) return lightRevealed(g, l)
	if (isLair(g)) return lairRevealed(g, l, s.inv)
	if (isMael(g)) return maelRevealed(g, l)
	if (isTraces(g)) return tracesRevealed(g, l)
	if (isJob(g)) return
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
/** The campaign guide's rule for keys: as an action, give any number of your keys to another investigator at your location. */
const giveKeys = (g: Game, i: Investigator, l: Location) => (i.keys.length && active(g).some((x) => x !== i && x.loc === l.id) ? [{ what: 'give', label: 'Give keys to another investigator here', action: true }] : [])
export function locAbilities(g: Game, i: Investigator): { what: string; label: string; action: boolean; code?: string; cost?: number }[] {
	const l = loc(g, i.loc)
	if (!l || !l.revealed) return []
	if (isEve(g)) return eveLocAbilities(g, i, l)
	if (isVale(g)) return valeLocAbilities(g, i, l)
	if (isRock(g)) return rockLocAbilities(g, i, l)
	if (isHollow(g)) return hollowLocAbilities(g, i, l)
	if (isHouse(g)) return houseLocAbilities(g, i, l)
	if (isNight(g)) return nightLocAbilities(g, i, l)
	if (isHeath(g)) return heathLocAbilities(g, i, l)
	if (isElina(g)) return elinaLocAbilities(g, i, l)
	if (isDeep(g)) return [...deepLocAbilities(g, i, l), ...giveKeys(g, i, l)]
	if (isReef(g)) return [...reefLocAbilities(g, i, l), ...giveKeys(g, i, l)]
	if (isGear(g)) return gearLocAbilities(g, i, l)
	if (isLight(g)) return [...lightLocAbilities(g, i, l), ...giveKeys(g, i, l)]
	if (isLair(g)) return lairLocAbilities(g, i, l)
	if (isMael(g)) return maelLocAbilities(g, i, l)
	if (isTraces(g)) return tracesLocAbilities(g, i, l)
	if (isJob(g)) return jobLocAbilities(g, i, l)
	const out: ReturnType<typeof locAbilities> = []
	if (takeableKeys(g, i)) out.push({ what: 'keys', label: 'Take the key' + (l.keys.length > 1 ? 's' : ''), action: false })
	out.push(...giveKeys(g, i, l))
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
	// Ajax: your first action each round does not provoke attacks of opportunity
	if (g.night && controls(g, i, NIGHT.ajax) && !i.used.includes('ajax-first@round')) {
		i.used.push('ajax-first@round')
		provoke = false
	}
	if (provoke) {
		const attacks = g.enemies.filter((e) => engagedWith(g, e, i) && !e.exhausted && !/cannot make attacks of opportunity/i.test(card(e.code).text ?? '')).map((e) => e.uid)
		if (attacks.length) now(g, { k: 'enemyAttacksFor', inv: i.idx, attacks })
	}
}

export function playable(g: Game, i: Investigator, c: PlayerCard): { ok: boolean; why?: string; fast: boolean } {
	const pc = PCARDS[c.code]
	const fast = isFast(c.code)
	if (!pc || !['asset', 'event'].includes(pc.type)) return { ok: false, why: 'Skills are committed to tests', fast }
	// Dissonant Voices: you cannot play assets or events
	if (i.threat.some((t) => t.code === NIGHT.voices)) return { ok: false, why: 'Dissonant Voices', fast }
	if (costOf(g, i, c.code) > i.resources) return { ok: false, why: 'Not enough resources', fast }
	if (!fast && i.actions < 1) return { ok: false, why: 'No actions left', fast }
	if (pc.type === 'asset') {
		const slots = slotsOf(c.code)
		const fixed = i.play.filter((x) => PCARDS[x.code]?.permanent).flatMap((x) => slotsOf(x.code))
		// The Twisted Hollow: the Vale Lantern takes up a hand slot (unless you play alone)
		if (g.hollow?.lantern.owner === i.idx && players(g) > 1) fixed.push('hand')
		if (slots.some((slot) => [...fixed, ...slots].filter((s) => s === slot).length > (SLOT_LIMIT[slot] ?? 1))) {
			return { ok: false, why: 'No available slot', fast }
		}
	}
	// Traces to Nowhere: no copy of an abducted unique card can be played until each copy is rescued
	if (pc.unique && g.traces && tracesLocked(g, pc.name)) return { ok: false, why: 'Abducted: rescue it first', fast }
	if (pc.unique && active(g).some((other) => PCARDS[other.code]?.name === pc.name || other.play.some((x) => PCARDS[x.code]?.name === pc.name))) return { ok: false, why: 'Already in play', fast }
	return { ok: true, fast }
}

export function fightTargets(g: Game, i: Investigator) {
	return g.enemies.filter((e) => e.loc === i.loc && (e.engaged != null || !isAloof(g, e)))
}
/** Card text with the other time of day's keywords left out ((Day) Aloof. (Night) Massive.). */
export function keyText(g: Game, code: string) {
	const t = card(code).text ?? ''
	if (!g.vale) return t
	return g.vale.time === 'night' ? t.replace(/<b>\(Day \[day\]\)<\/b>[^<\n]*/g, '') : t.replace(/<b>\(Night \[night\]\)<\/b>[^<\n]*/g, '')
}
/** Massive (Night): engaged with each investigator at its location. */
export function massive(g: Game, e: Enemy) {
	return (!!g.hollow || !!g.house || !!g.night || !!g.heath || !!g.elina || !!g.deep || !!g.reef || !!g.gear || !!g.lair || !!g.mael) && /\bMassive\b/.test(keyText(g, e.code))
}
/** Is this enemy engaged with the investigator (Massive enemies: with everyone at their location)? */
export function engagedWith(g: Game, e: Enemy, i: Investigator) {
	return e.engaged === i.idx || (massive(g, e) && !!e.loc && e.loc === i.loc)
}

function turnIntent(g: Game, i: Investigator, it: Intent): boolean | void {
	const l = loc(g, i.loc)!
	// The Twisted Hollow: Judith's extra action can only fight, Theo's can only move
	const sh = g.hollow ?? g.house ?? g.night ?? g.final ?? g.eve
	if (sh && i.actions < 1 && (it.t === 'fight' || it.t === 'move') && bonusAction(g, i, it.t)) {
		i.actions += 1
		sh.extra[i.idx] = [...(sh.extra[i.idx] ?? []), it.t]
	}
	const needAction = (n = 1) => i.actions >= n
	switch (it.t) {
		case 'investigate': {
			if (!needAction() || !canInvestigate(g, l)) return false
			g.prompt = null
			spendAction(g, i)
			later(g, testStep(g, i, 'i', shroud(g, l), 'investigate', 'Investigate', { target: l.id }))
			return
		}
		case 'move': {
			if (!needAction(1 + frozen(g, i)) || !connected(g, l.id).includes(it.loc)) return false
			// In Too Deep: barriers block the way
			if (g.deep && !deepOpen(g, l.id, it.loc)) return false
			// A Light in the Fog: captives can't move; the locked basement asks for the blue key
			if (!lightOpen(g, i, it.loc)) return false
			// Devil Reef: no moving on your own in the vessel; swimming between Ocean locations costs 2 more actions
			// Horror in High Gear: no moving on your own in a car; on foot the agenda asks for 2 more actions
			if (g.reef || g.gear) {
				const c = g.gear ? gearMoveCost(g, i, it.loc) : reefMoveCost(g, i, it.loc)
				if (c == null || !needAction(c + frozen(g, i))) return false
				g.prompt = null
				spendAction(g, i, c + frozenPay(g, i))
				later(g, { k: 'moveTo', inv: i.idx, loc: it.loc })
				return
			}
			if (isRock(g)) {
				const why = rockCantMove(g, i, it.loc)
				if (why) return false
				const extra = rockMoveCost(g, i)
				if (!needAction(1 + extra)) return false
				g.prompt = null
				rockPayToEnter(g, i, it.loc)
				spendAction(g, i, 1 + extra)
				later(g, { k: 'moveTo', inv: i.idx, loc: it.loc })
				return
			}
			// The Silent Heath: Overgrown Tunnel costs 1 more action to leave while it has clues
			const og = g.heath ? rockMoveCost(g, i) : 0
			if (og && !needAction(1 + og + frozen(g, i))) return false
			g.prompt = null
			spendAction(g, i, 1 + og + frozenPay(g, i))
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
			if (!needAction(1 + frozen(g, i)) || !e || !fightTargets(g, i).includes(e)) return false
			g.prompt = null
			spendAction(g, i, 1 + frozenPay(g, i), false)
			later(g, fightStep(g, i, e, 0, 0, 'c', 'Fight'))
			return
		}
		case 'evade': {
			const e = enemy(g, it.enemy)
			if (!needAction(1 + frozen(g, i)) || !e || !engagedWith(g, e, i)) return false
			g.prompt = null
			spendAction(g, i, 1 + frozenPay(g, i), false)
			later(g, evadeStep(g, i, e, 0, 'a'))
			return
		}
		case 'engage': {
			const e = enemy(g, it.enemy)
			if (!needAction() || !e || e.loc !== i.loc || e.engaged === i.idx || e.site || slumbering(e)) return false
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
			i.resources -= costOf(g, i, c.code)
			// Desiccation: as an additional cost to play a card, take 1 damage (each copy)
			const desic = (g.house ?? g.night ?? g.heath)?.desiccation ?? 0
			if (desic) later(g, { k: 'damage', inv: i.idx, dmg: desic, hor: 0, direct: false, src: 'Desiccation' })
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
			if (t.code === ROCK.calcification) {
				if (!needAction()) return false
				g.prompt = null
				spendAction(g, i)
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'Calcification: test Agility (3) to discard it',
					options: [
						{ id: 'test', label: `Test Agility (${skillValue(g, i, 'a')}) vs 3` },
						{ id: 'auto', label: 'Take 1 direct damage: succeed automatically' },
					],
					then: 'rockCalcTest', data: t.uid,
				}
				return
			}
			if (t.code === HOLLOW.spores) {
				if (!needAction()) return false
				g.prompt = null
				spendAction(g, i)
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'Psychotropic Spores: test Intellect (3) to discard it',
					options: [
						{ id: 'test', label: `Test Intellect (${skillValue(g, i, 'i')}) vs 3` },
						{ id: 'auto', label: 'Take 1 direct horror: succeed automatically' },
					],
					then: 'hollowSporesTest', data: t.uid,
				}
				return
			}
			if (t.code === HOUSE.rot) {
				if (!needAction()) return false
				g.prompt = null
				spendAction(g, i)
				later(g, testStep(g, i, 'c', 3, 'treachery', 'Fungal Rot', { onWin: [{ k: 'houseRotGone', inv: i.idx, uid: t.uid }], onFail: [{ k: 'damage', inv: i.idx, dmg: 1, hor: 0, direct: false, src: 'Fungal Rot' }] }))
				return
			}
			if (t.code === ELINA.look || t.code === DEEP.look) {
				if (!needAction()) return false
				g.prompt = null
				spendAction(g, i)
				later(g, testStep(g, i, 'w', 3, 'treachery', 'Innsmouth Look', { onWin: [{ k: 'discardThreat', inv: i.idx, uid: t.uid }] }))
				return
			}
			if (t.code === TRACES.heat || t.code === TRACES.shadow) {
				if (!needAction()) return false
				g.prompt = null
				spendAction(g, i)
				if (t.code === TRACES.shadow) later(g, testStep(g, i, 'w', 3, 'treachery', 'Approaching Shadow', { onWin: [{ k: 'discardThreat', inv: i.idx, uid: t.uid }] }))
				else g.prompt = { kind: 'choose', inv: i.idx, title: 'Drawing Heat: test Willpower or Agility (4)', options: (['w', 'a'] as Skill[]).map((x) => ({ id: x, label: `${SKILL_NAME[x]} (${skillValue(g, i, x)})` })), then: 'tracesThreatTest', data: t.uid }
				return
			}
			if (t.code === DREAMS) {
				if (!needAction()) return false
				g.prompt = null
				spendAction(g, i)
				later(g, testStep(g, i, 'w', 3, 'treachery', "Dreams of R'lyeh", { onWin: [{ k: 'discardThreat', inv: i.idx, uid: t.uid }] }))
				return
			}
			if (g.reef && t.code === REEF.dragged) return reefThreat(g, i, t)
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
			if (!ab || (ab.action && !needAction(ab.cost ?? 1))) return false
			g.prompt = null
			if (ab.action) spendAction(g, i, ab.cost ?? 1, it.what !== 'exit' && it.what !== 'resign')
			later(g, { k: 'locAbility', inv: i.idx, what: it.what })
			return
		}
		case 'parley':
			return parley(g, i, it.code)
		case 'advanceAct':
			if (canFlipAct(g) && isFinal(g)) {
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'Flip the act? (The Bliss)',
					text: 'There is no objective to meet. Flipping Dawn of the Final Day: you (and only you) earn 2 bonus experience, and you must either suffer 1 mental trauma or add a random basic Madness weakness to your deck.',
					options: [{ id: 'yes', label: 'Flip the act', code: FINAL.act }],
					then: 'finalFlip', optional: true,
				}
				return
			}
			if (canFlipAct(g)) {
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'Flip the act? (A Mistake)',
					text: 'There is no objective to meet: flipping Dawn of the Second Day reads codex 17. You (and only you) earn 2 bonus experience, and The Hemlock Curse follows you.',
					options: [{ id: 'yes', label: 'Flip the act and read codex 17', code: DAWN.act }],
					then: 'dawnFlip', optional: true,
				}
				return
			}
			// Traces to Nowhere: act 3 has no objective; flipping it anyway (Why are you here?)
			if (isTraces(g)) {
				if (g.act.stage !== 3) return false
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'Flip The Culprit?',
					text: 'There is no objective to meet: you must explore Arkham and hunt down leads. Flip it anyway?',
					options: [{ id: 'yes', label: 'Flip the act', code: TRACES.acts[2] }],
					then: 'tracesWhy', optional: true,
				}
				return
			}
			// The Vanishing of Elina Harper: tapping the act searches for leads (its Parley ability)
			if (isElina(g)) {
				if (!canSearchLeads(g)) return false
				g.prompt = null
				later(g, { k: 'locAbility', inv: i.idx, what: 'leads' })
				return
			}
			if (!canAdvanceAct(g)) return false
			g.prompt = null
			later(g, { k: 'advanceAct' })
			return
		case 'endTurn':
			g.prompt = null
			// an action outside your turn, not taken after all
			if (g.outOfTurn) i.actions = 0
			else later(g, { k: 'endTurn', inv: i.idx })
			return
	}
	return false
}

function useAbility(g: Game, i: Investigator, uid: number | 'inv', idx: number, duringTest: boolean): boolean | void {
	const c = uid === 'inv' ? { code: i.code, uid: -1, exhausted: false } : i.play.find((x) => x.uid === uid)
	if (!c) return false
	const ab = abilities(c.code)[idx]
	if (!ab || (uid !== 'inv' && blanked(g, uid))) return false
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
			const remaining = Array.isArray(s.data) ? (s.data as number[]).filter((uid) => uid !== chosen) : undefined
			now(g, { k: 'attack', enemy: chosen, inv: s.inv, exhaust: !remaining, aoo: !!remaining }, { k: 'enemyAttacksFor', inv: s.inv, attacks: remaining, done: [...((s.data as { done?: number[] } | undefined)?.done ?? []), chosen] })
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
				text: g.light ? 'Advancing brings Oceiros Marsh into play, exhausted, at the Keeper’s Cottage with the blue key, and opens the way to the Lighthouse Basement.' : 'Advancing brings The Amalgam into play engaged with the lead investigator and opens the Tidal Tunnel deck.',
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
			if (d.eff.k === 'fight') now(g, fightStep(g, i!, e, d.eff.bonus, d.eff.dmg, d.eff.skill ?? 'c', nameOf(d.src), d.src))
			if (d.eff.k === 'evade') now(g, evadeStep(g, i!, e, d.eff.bonus, d.eff.skill ?? 'a'))
			return
		}
		case 'idolAsk':
			if (!i || !idolOf(g, i) || g.outOfTurn) return
			g.prompt = { kind: 'choose', inv: i.idx, title: `The Waveworn Idol stirs: ${i.name} may take 1 action now, as if it were their turn`, options: [{ id: 'act', label: 'Exhaust it: take 1 action now', code: REEF.idol }], then: 'idolAct', optional: true }
			return
		case 'idolAct':
			if (s.choice !== 'act' || !i || !idolOf(g, i)) return
			idolSpent(g, i)
			say(g, `The Waveworn Idol stirs in ${i.name}'s hands: they act out of turn.`)
			return actOutOfTurn(g, i)
		case 'pickMove':
			// Devil Reef: swimming from one Ocean location to another costs 2 more actions, by card or not
			if (g.reef && reefMoveCost(g, i!, s.choice) === 3) i!.actions = Math.max(0, i!.actions - 2)
			if (g.gear) i!.actions = Math.max(0, i!.actions - 2)
			return moveTo(g, i!, s.choice)
		case 'hitEnemy':
			return hitEnemy(g, i!, s.enemy, s.n, s.src)
		case 'evaded': {
			const e = enemy(g, s.enemy)
			if (!e) return
			// Priest of Dagon: when it would be evaded with no doom on it, it heals, readies and takes 1 doom instead
			if ((g.elina || g.lair) && priestRises(g, e)) return
			e.exhausted = true
			e.engaged = null
			say(g, `${i!.name} evades ${nameOf(e.code)}.`)
			if (e.code === PIT.amalgam && (g.test?.by ?? 0) >= 2 && e.keys.length) {
				g.prompt = { kind: 'choose', inv: i!.idx, title: 'Take a key from The Amalgam?',
					options: [...new Set(e.keys)].map((k) => ({ id: k, label: `Take the ${k} key` })),
					then: 'amalgamEvadeKey', data: e.uid, optional: true }
			}
			if (g.reef) predatorLoot(g, i!, e)
			if (g.mael && isAncient(e)) now(g, { k: 'maelEcho', enemy: e.uid, inv: i!.idx })
			// Oceiros Marsh: for each point you succeeded by, take control of 1 key on him
			if (g.light && e.code === LIGHT.oceiros) now(g, { k: 'lightKeysAsk', inv: i!.idx, enemy: e.uid, n: g.test?.by ?? 0 })
			// Naomi O'Bannion, Forced: the first time she is evaded each round
			if (g.job && e.code === JOB.naomi && !g.job.used.includes('naomi@round')) {
				g.job.used.push('naomi@round')
				now(g, { k: 'jobNaomi', inv: i!.idx, enemy: e.uid })
			}
			// Larval Tunnel: after you successfully evade an enemy here, you may draw the card beneath it
			if (g.heath && loc(g, i!.loc)?.code === HEATH.larval) now(g, { k: 'heathLarvalAsk', inv: i!.idx })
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
			if (g.traces && tracesInvestigated(g, i!, l, s.extra ?? 0)) return
			discover(g, i!, 1 + (s.extra ?? 0), true)
			if (g.rock) fogLifts(g, l)
			if (g.night) nightFogLifts(g, l)
			return
		}
		case 'manualEff':
			g.prompt = { kind: 'manual', inv: s.inv, code: s.code, text: s.text }
			return
	}
}

function locAbility(g: Game, i: Investigator, what: string) {
	const l = loc(g, i.loc)!
	if (what === 'give') return delveAbility(g, i, l, 'give')
	if (isEve(g)) return eveLocAbility(g, i, l, what)
	if (isVale(g)) return valeLocAbility(g, i, l, what)
	if (isRock(g)) return rockLocAbility(g, i, l, what)
	if (isHollow(g)) return hollowLocAbility(g, i, l, what)
	if (isHouse(g)) return houseLocAbility(g, i, l, what)
	if (isNight(g)) return nightLocAbility(g, i, l, what)
	if (isHeath(g)) return heathLocAbility(g, i, l, what)
	if (isElina(g)) return elinaLocAbility(g, i, l, what)
	if (isDeep(g)) return deepLocAbility(g, i, l, what)
	if (isReef(g)) return reefLocAbility(g, i, l, what)
	if (isGear(g)) return gearLocAbility(g, i, l, what)
	if (isLight(g)) return lightLocAbility(g, i, l, what)
	if (isLair(g)) return lairLocAbility(g, i, l, what)
	if (isMael(g)) return maelLocAbility(g, i, l, what)
	if (isTraces(g)) return tracesLocAbility(g, i, l, what)
	if (isJob(g)) return jobLocAbility(g, i, l, what)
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
function moveTo(g: Game, i: Investigator, id: string, ignore = false) {
	const to = loc(g, id)
	if (!to) return
	const from = i.loc
	if ((g.light || g.lair) && from !== id && !lightOpen(g, i, id)) return say(g, `${i.name} cannot go there.`)
	if (g.hollow && from !== id) thorns(g, i, from, id)
	i.loc = id
	// the struggle for air counts the level when you enter (an unrevealed tunnel has no flood token)
	if (to.flood < 2) i.breathed = true
	for (const e of g.enemies) if (e.engaged === i.idx && !e.site && !(g.job && jobFixed(e)) && !(g.light && to.code === LIGHT.cells)) e.loc = id
	// One Last Job: Sadie Sheldon and Naomi O'Bannion cannot move — they stay behind
	// A Light in the Fog: enemies cannot follow you into the Holding Cells
	if (g.job || g.light) for (const e of g.enemies) if (e.engaged === i.idx && e.loc !== id) e.engaged = null
	say(g, `${i.name} moves to ${to.revealed ? nameOf(to.code) : g.elina || g.deep || g.reef || g.traces || g.gear || g.job || g.light || g.lair || g.mael ? ((card(to.code) as { backName?: string }).backName ?? nameOf(to.code)) : isRock(g) ? 'an unexplored cavern' : isHollow(g) ? 'the Western Woods' : 'a Tidal Tunnel'}.`)
	if (g.rock) rockMoved(g, i)
	if (g.heath && from !== id) heathMoved(g, i)
	if (g.deep && from !== id) deepEntered(g, i, from, to)
	if (g.traces) tracesMoved(g, i, from, id)
	if (g.gear) now(g, { k: 'gearCheckAct' })
	if (g.light && from !== id) lightEntered(g, i, to)
	if (g.lair && from !== id) lairEntered(g, i, to)
	if (!to.revealed) now(g, { k: 'revealLoc', loc: id, ignore, inv: i.idx, from })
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
		if (e.engaged != null || e.exhausted || !e.loc || isAloof(g, e)) continue
		if (massive(g, e)) continue
		let here = active(g).filter((i) => i.loc === e.loc)
		// Stalking Hybrid — Prey: the investigator with the Vale Lantern only
		if (g.hollow && e.code === HOLLOW.stalking) here = here.filter((i) => g.hollow!.lantern.owner === i.idx)
		if (!here.length) continue
		engage(g, e, prey(g, e, here))
	}
}
function prey(g: Game, e: Enemy, opts: Investigator[]): Investigator {
	if (opts.length === 1) return opts[0]
	const t = card(e.code).text ?? ''
	if (/Prey<\/b> - Fewest cards in hand/.test(t)) return [...opts].sort((a, b) => a.hand.length - b.hand.length)[0]
	if (/Prey<\/b> - Most clues/.test(t)) return [...opts].sort((a, b) => b.clues - a.clues)[0]
	if (/Prey<\/b> - Lowest remaining health/.test(t)) return [...opts].sort((a, b) => a.hp - a.damage - (b.hp - b.damage))[0]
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
	if (g.deep) deepAfterEngage(g, e, i)
	if (g.reef) reefAfterEngage(g, e, i)
	if (g.light) lightAfterEngage(g, e, i)
	if (g.mael) maelAfterEngage(g, e, i)
	if (e.code === LAIR.cerenerian) addTokens(g, 'curse', 2)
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
	if (isRock(g)) return rockHunters(g)
	if (isHollow(g)) return hollowHunters(g)
	if (isNight(g)) return nightMoves(g)
	if (isHeath(g)) return heathMoves(g)
	if (isDeep(g)) return deepHunters(g)
	if (isReef(g)) return reefHunters(g)
	if (isLight(g)) return lightHunters(g)
	if (isMael(g)) return maelHunters(g)
	if (g.gear) {
		g.gear.chased = []
		gearHunt(g)
		return
	}
	if (isTraces(g)) return tracesHunters(g)
	if (isJob(g)) return jobHunters(g)
	if (isEve(g)) eveBertie(g)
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
	if (g.light) g.light.noSurge = null
	if (!code) return
	now(g, { k: 'revealEnc', inv: i.idx, code })
}

function revealEncounter(g: Game, i: Investigator, code: string) {
	const c = ENC[code]
	say(g, `${i.name} draws ${c.name}.`)
	notice(g, { kind: 'notice', style: 'card', title: c.name, code, text: c.text })
	const l = loc(g, i.loc)
	const surge = () => {
		if (g.light) return lightSurge(g, i, code)
		say(g, `${c.name} gains surge.`)
		now(g, { k: 'surge', inv: i.idx })
	}
	if (c.type === 'enemy' && isHollow(g)) return hollowEnemyDrawn(g, i, code)
	if (c.type === 'enemy' && isHouse(g)) return houseEnemyDrawn(g, i, code)
	if (isHouse(g) && houseTreachery(g, i, code, surge)) return
	if (isNight(g) && c.type === 'enemy') return nightSpawn(g, i, code)
	if (isNight(g) && nightTreachery(g, i, code, surge)) return
	if (isHeath(g) && c.type === 'enemy') return heathEnemyDrawn(g, i, code)
	if (isHeath(g) && heathTreachery(g, i, code, surge)) return
	if (isElina(g) && c.type === 'enemy') return elinaEnemyDrawn(g, i, code)
	if (isElina(g) && elinaTreachery(g, i, code, surge)) return
	if (isDeep(g) && c.type === 'enemy') return deepEnemyDrawn(g, i, code)
	if (isDeep(g) && deepTreachery(g, i, code, surge)) return
	if (isReef(g) && c.type === 'enemy') return reefEnemyDrawn(g, i, code)
	if (isReef(g) && reefTreachery(g, i, code, surge)) return
	if (isGear(g) && c.type === 'enemy') return gearEnemyDrawn(g, i, code)
	if (isGear(g) && gearTreachery(g, i, code)) return
	if (isLight(g) && c.type === 'enemy') return lightEnemyDrawn(g, i, code)
	if (isLight(g) && lightTreachery(g, i, code, surge)) return
	if (isLair(g) && c.type === 'enemy') return lairEnemyDrawn(g, i, code)
	if (isLair(g) && lairTreachery(g, i, code, surge)) return
	if (isMael(g) && c.type === 'enemy') return maelEnemyDrawn(g, i, code)
	if (isMael(g) && maelTreachery(g, i, code, surge)) return
	if (isTraces(g) && (TRACES_WITNESSES.includes(code) || TRACES_SUSPECTS.includes(code))) return void storyOut(g, i, code)
	if (isTraces(g) && c.type === 'enemy') return tracesEnemyDrawn(g, i, code)
	if (isTraces(g) && tracesTreachery(g, i, code, surge)) return
	if (isJob(g) && c.type === 'enemy') return jobEnemyDrawn(g, i, code)
	if (isJob(g) && jobTreachery(g, i, code, surge)) return
	if (c.type === 'enemy') return spawnEngaged(g, code, i)
	if (isRock(g) && rockTreachery(g, i, code, surge)) return
	if (isHollow(g) && hollowTreachery(g, i, code, surge)) return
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
			const cand = g.locs.filter((x) => d[x.id] != null && x.flood < floodMax(x))
			g.encDiscard.push(code)
			if (!cand.length) return surge()
			const distance = Math.min(...cand.map((x) => d[x.id]))
			const nearest = cand.filter((x) => d[x.id] === distance)
			if (nearest.length === 1) raiseFlood(g, nearest[0])
			else g.prompt = {
				kind: 'choose', inv: g.lead, title: 'Rising Tides: choose the nearest location to flood',
				options: nearest.map((x) => ({ id: x.id, label: g.light ? spot(x) : x.revealed ? nameOf(x.code) : `Tidal Tunnel (${x.x}, ${x.y})` })),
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
	if (code === ROCK.hybrid && isRock(g)) later(g, { k: 'rockHybrid', inv: i.idx })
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
	if (isVale(g) && !isEve(g)) {
		// Welcome to Hemlock Vale! / Dark Clouds: when you draw a weakness, cancel its revelation effect and discard it
		i.discard.push({ uid, code })
		say(g, `${agendaCard(g).name}: ${c.name} is cancelled and discarded.`)
		return
	}
	notice(g, { kind: 'notice', style: 'card', title: c.name, code, text: c.text })
	if (c.type === 'enemy') {
		if (g.light && loc(g, i.loc)?.code === LIGHT.cells) return spawnByCells(g, i, code, uid)
		const e: Enemy = { uid, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: i.loc, keys: [], owner: i.idx }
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
/** done: the enemies that already attacked this investigator this phase (a Massive enemy stays ready until the phase ends). */
function enemyAttacksFor(g: Game, idx: number, attacks?: number[], done: number[] = []) {
	const i = g.invs[idx]
	if (isOut(i)) return
	const enemies = g.enemies.filter((e) => (engagedWith(g, e, i) || onyxReach(g, e, i)) && !e.exhausted && (!attacks || attacks.includes(e.uid)) && !done.includes(e.uid) && !vanHeld(g, e))
	if (!enemies.length) return
	if (enemies.length === 1) return now(g, { k: 'attack', enemy: enemies[0].uid, inv: idx, exhaust: !attacks, aoo: !!attacks })
	g.prompt = {
		kind: 'choose', inv: idx, title: attacks ? 'Choose the next attack of opportunity' : 'Choose which enemy attacks next',
		options: enemies.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })),
		then: 'enemyAttackChosen', data: attacks ?? { done },
	}
}

function attack(g: Game, uid: number, idx: number, exhaust: boolean, aoo = false, force = false, also = false) {
	const e = enemy(g, uid)
	const i = g.invs[idx]
	if (!e || isOut(i) || (!force && !engagedWith(g, e, i) && !onyxReach(g, e, i)) || ((exhaust || aoo) && e.exhausted)) return
	if (vanHeld(g, e)) return say(g, `${nameOf(e.code)} is still bearing down on ${i.name} and cannot attack this phase.`)
	const salt = g.light && e.code === LIGHT.oceiros ? g.light.salt.length : 0
	const c = { hor: ((card(e.code) as { hor?: number }).hor ?? 0) + salt }
	const ride = g.gear && e.code === GEAR.motorcar ? carOf(g, i) : undefined
	// Pursuing Motorcar: +2 damage if you are not in a vehicle
	const dmg = enemyDmg(g, e) + (g.gear && e.code === GEAR.motorcar && !ride ? 2 : 0) + salt
	say(g, `${nameOf(e.code)} attacks ${i.name}: ${dmg} damage, ${c.hor ?? 0} horror.`)
	if (salt) saltOff(g)
	if (g.light && e.code === LIGHT.oceiros && g.phase === 'enemy') now(g, { k: 'lightSeized', enemy: uid, inv: idx })
	if (g.hollow) now(g, { k: 'hollowAfterAttack', enemy: uid, inv: idx })
	// a Massive enemy attacks everyone it is engaged with, then exhausts at the end of the enemy phase
	if (g.house && e.site) now(g, { k: 'houseAfterAttack', enemy: uid, inv: idx })
	if (g.night) now(g, { k: 'nightAfterAttack', enemy: uid })
	if (g.heath) heathAfterAttack(g, e)
	if (ride && !also) now(g, ...ride.crew.filter((x) => x !== i.idx).map((x) => ({ k: 'gearMotorcar', enemy: uid, inv: x })))
	if (g.elina || g.reef || g.gear || g.lair) dawsonReacts(g, i)
	if (g.traces) tracesAfterAttack(g, e, i)
	// The Final Evening: an Elusive resident slips away after it attacks (if it was ready)
	if (g.eve && !e.exhausted && /\bElusive\b/.test(keyText(g, e.code))) now(g, { k: 'eveElusive', enemy: uid })
	if (exhaust && massive(g, e)) (g.hollow ?? g.house ?? g.night ?? g.heath ?? g.elina ?? g.deep ?? g.reef ?? g.gear ?? g.lair ?? g.mael)!.massive.push(uid)
	else if (exhaust) now(g, { k: 'exhaustEnemy', enemy: uid })
	if (card(e.code).name === 'Silver Twilight Acolyte' && g.night) {
		// The Onslaught: doom a card effect would place on the agenda goes on The Captives instead
		g.night.captiveDoom++
		say(g, 'The doom is placed on The Captives instead.')
	} else if (card(e.code).name === 'Silver Twilight Acolyte') {
		g.agenda.doom++
		later(g, { k: 'checkDoom' })
	}
	// Bruiser: its damage must be assigned to Ally assets, if able
	if (g.traces && e.code === TRACES.bruiser) now(g, { k: 'tracesBruiser', inv: idx, dmg, hor: c.hor ?? 0 })
	else now(g, { k: 'damage', inv: idx, dmg, hor: c.hor ?? 0, direct: false, src: nameOf(e.code), ...(g.traces ? { atk: true } : {}) })
	if (isRock(g)) rockAfterAttack(g, e, i)
}

// ---------------------------------------------------------------- damage and horror
export function soakers(i: Investigator) {
	return i.play.filter((c) => {
		const p = soakOf(c.code)
		return (p.hp ?? 0) > c.damage || (p.san ?? 0) > c.horror
	})
}
function damage(g: Game, s: Step) {
	const i = g.invs[s.inv]
	if (!i || isOut(i)) return
	const dmg = s.dmg as number
	const hor = s.hor as number
	if (!dmg && !hor) return
	if (isVale(g) && !isFinal(g) && !isEve(g)) return say(g, `(${actCard(g).name}: investigators cannot take damage or horror — ${i.name} takes none.)`)
	const canSoakD = dmg > 0 && i.play.some((c) => (soakOf(c.code).hp ?? 0) > c.damage)
	const canSoakH = hor > 0 && i.play.some((c) => (soakOf(c.code).san ?? 0) > c.horror)
	if (s.direct || (!canSoakD && !canSoakH)) {
		// (direct damage cannot be re-assigned, not even to a Diving Suit)
		i.damage += dmg
		i.horror += hor
		weaknessDamage(g, i, dmg, hor)
		if (dmg || hor) say(g, `${i.name} takes ${[dmg && `${dmg} damage`, hor && `${hor} horror`].filter(Boolean).join(' and ')}${s.src ? ` (${s.src})` : ''}.`)
		now(g, { k: 'checkDefeat' })
		return
	}
	g.prompt = { kind: 'assign', inv: i.idx, damage: dmg, horror: hor, direct: false, source: s.src ?? '', ...(s.atk ? { atk: true } : {}) }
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
		if (it.kind === 'damage' && !p.suited && suitOf(i)) (p.suited = true), suitOf(i)!.damage++
		else if (it.kind === 'damage') i.damage++
		else i.horror++
		if (it.kind === 'damage') p.assignedDamage = true
		else p.assignedHorror = true
	} else {
		const c = i.play.find((x) => x.uid === it.target)
		const pc = c && soakOf(c.code)
		if (!c || !pc) return false
		if (it.kind === 'damage') {
			if ((pc.hp ?? 0) <= c.damage) return false
			c.damage++
		} else {
			if ((pc.san ?? 0) <= c.horror) return false
			c.horror++
		}
		if (g.traces && p.atk && c.code === TRACES.aziza) p.aziza = true
	}
	if (it.kind === 'damage') p.damage--
	else p.horror--
	if (p.damage <= 0 && p.horror <= 0) {
		g.prompt = null
		for (const c of i.play) {
			const pc = soakOf(c.code)
			if ((pc.hp && c.damage >= pc.hp) || (pc.san && c.horror >= pc.san)) {
				say(g, `${pc.name} is defeated.`)
				// The Silent Heath: a defeated Crystal Remains goes beneath the nearest Lair
				if (g.heath && isRemains(c.code)) remainsLost(g, i, c)
				// Traces to Nowhere, agendas 1–3: a story asset that would be defeated is abducted instead
				else if (g.traces && isStoryAsset(c.code) && g.agenda.stage <= 3) abductInPlay(g, i, c.uid)
				else discardInPlay(g, i, c)
			}
		}
		weaknessDamage(g, i, Number(!!p.assignedDamage), Number(!!p.assignedHorror))
		say(g, `${i.name} assigns the ${p.source ? p.source + ' ' : ''}damage and horror.`)
		if (p.aziza) now(g, { k: 'tracesAzizaAsk', inv: i.idx })
		now(g, { k: 'checkDefeat' })
	}
}

function checkDefeat(g: Game) {
	for (const i of g.invs) {
		if (isOut(i)) continue
		const dead = i.damage >= maxHp(g, i)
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
		if (g.hollow) hollowGone(g, i)
		if (g.house) houseGone(g, i)
		if (g.night) nightGone(g, i)
		if (g.heath) heathGone(g, i)
		if (g.reef) g.reef.aboard = g.reef.aboard.filter((x) => x !== i.idx)
		if (g.gear) gearOut(g, i)
		if (g.light) g.light.captured = g.light.captured.filter((x) => x !== i.idx)
	}
	if (g.gear && active(g).length) now(g, { k: 'gearCheckAct' })
	if (g.lair && active(g).length) now(g, { k: 'lairCheck' })
	if (!active(g).length && !g.over) {
		g.steps = []
		g.notices = g.notices.filter((n) => n.kind === 'notice')
		later(g, { k: 'end', res: isHeath(g) ? heathOutcome(g) : isRock(g) || isHouse(g) || isNight(g) || isFinal(g) || isEve(g) || isElina(g) || isReef(g) || isTraces(g) || isGear(g) || isJob(g) || isLair(g) || isMael(g) ? 'no_resolution' : isLight(g) ? lightOutcome(g) : isDeep(g) ? 'deep' : isHollow(g) ? hollowOutcome(g) : g.invs.some((i) => i.resigned) ? 'R1' : 'no_resolution_defeated' })
	}
}

function endScenario(g: Game, res: string) {
	if (isRock(g)) res = rockEnding(g, res)
	if (isHollow(g)) res = hollowEnding(g, res)
	if (isDawn(g)) res = dawnEnding(g, res)
	if (isFinal(g)) res = finalEnding(g, res)
	if (isEve(g)) res = eveEnding(g, res)
	if (isHouse(g)) res = houseEnding(g, res)
	if (isNight(g)) res = nightEnding(g, res)
	if (isHeath(g)) res = heathEnding(g, res)
	if (isElina(g)) res = elinaEnding(g, res)
	if (isDeep(g)) res = deepEnding(g, res)
	if (isReef(g)) res = reefEnding(g, res)
	if (isGear(g)) res = gearEnding(g, res)
	if (isLight(g)) res = lightEnding(g, res)
	if (isLair(g)) res = lairEnding(g, res)
	if (isMael(g)) res = maelEnding(g, res)
	if (isTraces(g)) res = tracesEnding(g, res)
	if (isJob(g)) res = jobEnding(g, res)
	// locations with Victory X and no clues go to the victory display
	for (const l of g.locs) if (l.revealed && l.clues === 0 && ENC[l.code]?.victory) g.victory.push(l.code)
	const xp = g.victory.reduce((n, c) => n + (ENC[c]?.victory ?? 0), 0)
	const trauma: Record<number, { physical: number; mental: number }> = {}
	for (const i of g.invs) trauma[i.idx] = { physical: i.physical, mental: i.mental }
	g.over = { ...g.over, resolution: res, xp: isTraces(g) && res === 'no_resolution' ? 0 : xp + (g.over?.bonusXp ?? 0), trauma }
	g.prompt = null
	if (isRock(g) || isHollow(g) || isDawn(g) || isFinal(g) || isEve(g) || isHouse(g) || isNight(g) || isHeath(g) || isElina(g) || isDeep(g) || isReef(g) || isTraces(g) || isGear(g) || isLight(g) || isLair(g) || isMael(g) || isJob(g)) return say(g, `${GUIDE[g.scenario].resolutions.find((r) => r.id === res)?.title ?? 'The end'}.`)
	say(g, res === 'R1' ? 'Resolution 1.' : 'No resolution was reached: each investigator was defeated.')
}

// ---------------------------------------------------------------- clues
function discover(g: Game, i: Investigator, n: number, investigating = false) {
	const l = loc(g, i.loc)
	if (!l) return
	if (g.light && l.code === LIGHT.archives && l.flood > 0) return say(g, 'Sunken Archives is flooded: no clues can be discovered here.')
	if (g.light && l.code === LIGHT.shrine && !investigating) return say(g, 'Clues at the Shrine to Hydra can only be discovered by investigating.')
	// Heavy Rain: no more than 1 clue at a time may be discovered from the attached location
	const k = Math.min(g.traces?.rain.includes(l.id) ? 1 : n, n, l.clues)
	if (!k) return
	l.clues -= k
	i.clues += k
	say(g, `${i.name} discovers ${k} clue${k > 1 ? 's' : ''} at ${nameOf(l.code)}.`)
	// The Old Mill: after you discover a clue here, (codex 12)
	if (isVale(g) && l.code === VALE.mill && !g.vale!.codex.includes('12')) later(g, { k: 'valeCodex', inv: i.idx, n: 12 })
	if (g.hollow) hollowDiscovered(g, i, l)
	if (g.house) houseDiscovered(g, i, l)
	if (g.night) nightDiscovered(g, i, l)
	if (g.heath) heathDiscovered(g, i, l)
	if (g.elina) elinaDiscovered(g, i, l)
	if (g.job) jobDiscovered(g, i, l)
	if (g.mael) maelDiscovered(g, l)
	// Dr. Rosa Marquez: after you discover the last clue at your location (codex Θ)
	if (g.eve && l.clues === 0 && hasMarquez(g, i) && !eveCodexClosed(g, 'theta')) later(g, { k: 'valeCodex', inv: i.idx, n: 'theta' })
}

// ---------------------------------------------------------------- playing cards
function discardFromHand(g: Game, i: Investigator, c: PlayerCard) {
	i.hand = i.hand.filter((x) => x.uid !== c.uid)
	i.discard.push({ uid: c.uid, code: c.code })
	if (g.house || g.final || g.heath) shadowWakes(g, i)
}
function discardInPlay(g: Game, i: Investigator, c: InPlay) {
	i.play = i.play.filter((x) => x.uid !== c.uid)
	// Diving Suit: when it leaves play, it is out of the game
	if (c.code === MAEL.suit) return
	// Joe Sargent: the same
	if (c.code === DEEP.joe) return say(g, 'Joe Sargent drives off without you: he is removed from the game.')
	// Aziza Steer (Has a Bone to Pick) is a scenario card: never into a player's discard pile (or deck)
	if (g.traces && c.code === TRACES.aziza) return say(g, 'Aziza Steer leaves play for good.')
	i.discard.push({ uid: c.uid, code: c.code })
	if (g.house || g.night || g.heath) rotFalls(g, i, c.uid)
}

/** The slots an asset takes. Thomas Dawson takes up the ally slot, as his card says, unless the agenda that brings him in says
 * otherwise: in The Vanishing of Elina Harper, and in The Lair of Dagon when he returns. */
export function assetSlots(g: Game, code: string): string[] {
	if (code === ELINA.dawson) return g.elina || (g.lair && !g.lair.dawsonAlly) ? [] : ['ally']
	return slotsOf(code)
}
function ensureAssetSlots(g: Game, i: Investigator, played: InPlay) {
	const slots = (code: string) => assetSlots(g, code)
	for (const slot of new Set(slots(played.code))) {
		const used = i.play.flatMap((x) => slots(x.code)).filter((s) => s === slot).length
		if (used <= (SLOT_LIMIT[slot] ?? 1)) continue
		const opts = i.play.filter((x) => x.uid !== played.uid && slots(x.code).includes(slot) && !PCARDS[x.code]?.permanent)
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
			if (brined(g, i, 'gain resources')) return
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
			const opts = e.k === 'fight' ? fightTargets(g, i) : g.enemies.filter((x) => engagedWith(g, x, i))
			if (!opts.length) return say(g, 'There is no enemy to target.')
			if (opts.length === 1) {
				if (e.k === 'fight') now(g, fightStep(g, i, opts[0], e.bonus, e.dmg, e.skill ?? 'c', nameOf(src), src))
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
			if (g.reef && aboard(g, i)) return say(g, `${i.name} is in the Fishing Vessel and cannot move on their own.`)
			const opts = connected(g, l.id).filter((id) => deepOpen(g, l.id, id) && lightOpen(g, i, id) && swims(g, i, id))
			if (!opts.length) return g.reef ? say(g, `${i.name} needs 2 actions to swim from here.`) : undefined
			// Horror in High Gear: no moving on your own in a car; on foot the agenda's 2 actions are part of the cost
			if (g.gear) {
				if (carOf(g, i)) return say(g, `${i.name} is in a car and cannot move on their own.`)
				if (i.actions < 2) return say(g, `${i.name} needs 2 actions to move on foot.`)
			}
			g.prompt = {
				kind: 'choose',
				inv: i.idx,
				title: `${nameOf(src)}: move to a connecting location`,
				options: opts.map((id) => {
					const x = loc(g, id)!
					return { id, label: g.light ? spot(x) : g.lair ? lightName(x) : x.revealed ? nameOf(x.code) : g.gear ? gearName(x) : 'Tidal Tunnel', code: x.revealed ? x.code : undefined }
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
function fightStep(g: Game, i: Investigator, e: Enemy, bonus: number, dmg: number, skill: Skill, src: string, srcCode?: string): Step {
	return testStep(g, i, skill, enemyStat(g, e, 'fight'), 'fight', `${src === 'Fight' ? 'Fight' : src + ': fight'} ${nameOf(e.code)}`, {
		target: e.uid,
		bonus,
		bonusNote: bonus ? `${src} +${bonus}` : '',
		extraDamage: dmg,
		onWin: [{ k: 'hitEnemy', inv: i.idx, enemy: e.uid, n: 1, src: srcCode }],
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
	const n = (ic?.[s] ?? 0) + (ic?.x ?? 0)
	// The Hemlock Curse: this skill's icons subtract from your skill value instead of adding to it
	return code === HEMLOCK_CURSE ? -n : n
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
	if (isRock(g)) return rockToken(g, tok, i, parley, hard)
	if (isHollow(g)) return hollowToken(g, tok, i, hard)
	if (isHouse(g)) return houseToken(g, tok, i, hard)
	if (isNight(g)) return nightToken(g, tok, i, hard)
	if (isHeath(g)) return heathToken(g, tok, i, hard)
	if (isElina(g) && ['skull', 'cultist', 'tablet', 'elder_thing'].includes(tok)) return elinaToken(g, tok, hard)
	if (isDeep(g)) {
		const v = deepToken(g, tok, i, hard)
		if (v) return v
	}
	if (isReef(g)) {
		const v = reefToken(g, tok, i, hard)
		if (v) return v
	}
	if (isGear(g)) {
		const v = gearToken(g, tok, hard)
		if (v) return v
	}
	if (isLight(g)) {
		const v = lightToken(g, tok, i, hard)
		if (v) return v
	}
	if (isMael(g)) {
		const v = maelToken(g, tok, i, hard)
		if (v) return v
	}
	if (isLair(g)) {
		const v = lairToken(g, tok, i, hard)
		if (v) return v
	}
	if (isTraces(g)) {
		const v = tracesToken(g, tok, i, hard)
		if (v) return v
	}
	if (isJob(g)) {
		const v = jobToken(g, tok, i, hard)
		if (v) return v
	}
	// curse and bless tokens: -2 / +2, reveal another token (they leave the bag once revealed)
	if (tok === 'curse') return { v: -2, note: 'Curse: -2, and reveal another token. It leaves the bag.', again: true }
	if (tok === 'bless') return { v: 2, note: 'Bless: +2, and reveal another token. It leaves the bag.', again: true }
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
	// Hunting Nightgaunt: while attempting to evade it, double the negative modifier of each revealed chaos token
	if (g.elina && t.kind === 'evade' && typeof t.target === 'number' && enemy(g, t.target)?.code === ELINA.nightgaunt && tv.v < 0) {
		tv.v *= 2
		tv.note = `${tv.note ? tv.note + ' ' : ''}Hunting Nightgaunt doubles the negative modifier.`
	}
	// Aquatic Ambush: attacking an enemy at a flooded location reveals an additional token (max once per test)
	if (g.reef && ambushes(g, i)) {
		tv.again = true
		tv.note = `${tv.note ? tv.note + ' ' : ''}Aquatic Ambush reveals another token.`
	}
	t.token = tok
	t.tokenValue = tv.v
	t.tokenNote = tv.note
	let autoWin = !!tv.win
	let chained: string[] = []
	// with curse and bless tokens about, revealed tokens wait outside the bag until the test ends: none comes up twice
	const strict = !!g.lair || !!g.deep
	const left = [...g.bag]
	take(left, tok)
	const drawToken = () => (strict ? left.splice(pick(left.length, rng(g)), 1)[0] : g.bag[pick(g.bag.length, rng(g))])
	// Hemlock Vale: the elder thing during a parley reveals another token (its value is added)
	if (tv.again && (!strict || left.length)) {
		const tok2 = drawToken()
		const tv2 = tokenValue(g, tok2, i, false)
		t.token2 = tok2
		t.tokenValue += tv2.v
		t.tokenNote = `${tv.note} Second token: ${tok2.replace('_', ' ')} (${tv2.v >= 0 ? '+' : ''}${tv2.v}).${tv2.note ? ' ' + tv2.note : ''}`
		if (tv2.auto) tv.auto = true
		// A Light in the Fog: each skull at a flooded location reveals yet another token
		let more = (!!g.light || strict) && !!tv2.again
		const seen = [tok2]
		while (more && (strict ? left.length > 0 : seen.length < 12)) {
			const x = drawToken()
			const xv = tokenValue(g, x, i, false)
			seen.push(x)
			t.tokenValue += xv.v
			t.tokenNote += ` Then: ${x.replace('_', ' ')} (${xv.v >= 0 ? '+' : ''}${xv.v}).${xv.note ? ' ' + xv.note : ''}`
			if (xv.auto) tv.auto = true
			more = !!xv.again
		}
		if (g.light || strict) chained = seen
	}
	t.seen = [tok, ...chained]
	// The Lair of Dagon, cultist: a curse token revealed during the same test means automatic failure
	if (g.lair && t.seen.includes('cultist') && t.seen.includes('curse')) {
		tv.auto = true
		t.tokenNote += ' Cultist and curse: you fail automatically.'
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
	if (isRock(g)) t.after.push(...rockTokenAfter(g, tok, t.success!, hard, i))
	else if (isHollow(g)) t.after.push(...hollowTokenAfter(g, tok, t.success!, hard, i))
	else if (isHouse(g)) t.after.push(...houseTokenAfter(g, tok, t.success!, hard, i))
	else if (isNight(g)) t.after.push(...nightTokenAfter(g, tok, t.success!, hard, i))
	else if (isHeath(g)) t.after.push(...heathTokenAfter(g, tok, t.success!, hard, i))
	else if (isElina(g)) t.after.push(...elinaTokenAfter(g, tok, t.success!, hard, i))
	else if (isDeep(g)) t.after.push(...t.seen.flatMap((x) => deepTokenAfter(g, x, t.success!, i)))
	else if (isReef(g)) t.after.push(...reefTokenAfter(g, tok, t.success!, hard, i))
	else if (isGear(g)) t.after.push(...gearTokenAfter(g, tok, t.success!, hard, i))
	else if (isLight(g)) t.after.push(...[tok, ...chained].flatMap((x) => lightTokenAfter(g, x, t.success!, hard, i)))
	else if (isLair(g)) t.after.push(...t.seen.flatMap((x) => lairTokenAfter(x, t.success!, hard, i)))
	else if (isMael(g)) t.after.push(...t.seen.flatMap((x) => maelTokenAfter(g, x, t.success!, i)))
	else if (isTraces(g)) t.after.push(...tracesTokenAfter(g, tok, t.success!, hard, i))
	else if (isJob(g)) t.after.push(...jobTokenAfter(g, tok, t.success!, hard, i))
	else {
		if (tok === 'cultist' && (hard || !t.success) && l && l.flood > 0) t.after.push({ k: 'tokenDamage', inv: i.idx, dmg: 1 })
		if (tok === 'tablet' && (hard || !t.success) && i.keys.length) t.after.push({ k: 'tokenDamage', inv: i.idx, hor: 1 })
		if (tok === 'elder_thing' && (hard || !t.success) && g.depths) t.after.push({ k: 'elderFail', inv: i.idx })
	}
	for (const x of t.seen) if (x === 'curse' || x === 'bless') take(g.bag, x)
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
		if (isRock(g)) steps.push(...rockFailed(g, t))
		if (isHouse(g)) steps.push(...houseFailed(g, t))
		if (isHeath(g)) steps.push(...heathFailed(g, t))
		if (isReef(g) || isGear(g) || isLight(g) || isLair(g) || isMael(g)) steps.push(...reefFailed(g, t))
		if (isMael(g)) steps.push(...maelFailed(g, t))
		if (isLair(g)) steps.push(...lairFailed(g, t))
		// The Hemlock Curse: if this skill test fails, discard each card in your hand
		for (const c of t.committed.filter((x) => x.code === HEMLOCK_CURSE)) steps.push({ k: 'curseFailed', inv: c.owner ?? t.inv })
	}
	if (g.hollow) steps.push(...hollowTestDone(g, t))
	if (g.night) steps.push(...nightTestDone(g, t))
	if (g.elina) steps.push(...elinaTestDone(g, t))
	if (g.traces) steps.push(...tracesTestDone(g, t))
	if (g.job) steps.push(...jobTestDone(g, t))
	if (g.eve) steps.push(...eveTestDone(g, t))
	for (const c of t.committed) g.invs[c.owner ?? t.inv].discard.push({ uid: c.uid, code: c.code })
	steps.push(...t.after)
	steps.push({ k: 'clearTest' })
	now(g, ...steps)
}

function hitEnemy(g: Game, i: Investigator, uid: number, n: number, src?: string) {
	let e = enemy(g, uid)
	if (!e) return
	// The Final Evening: Bertie takes the damage meant for a Resident enemy at his location
	if (g.eve) e = eveRedirect(g, e)
	// Miasmatic Shadow: cannot be damaged except by Spell, Relic, Science or encounter cards
	if ((g.house || g.final || g.heath) && e.code === HOUSE.shadow && src !== 'enc' && !(src && ['spell', 'relic', 'science'].some((t) => hasTrait(src, t)))) {
		return say(g, `${nameOf(e.code)} cannot be damaged except by Spell, Relic, Science or encounter cards.`)
	}
	// Molting / Equine Hybrid: when it would take any amount of damage, reduce that amount to 1
	if (g.night && NIGHT.reduced.includes(e.code)) n = Math.min(n, 1)
	if (g.elina || g.gear) n = wingedSoak(g, e, n, src)
	if (g.traces && tracesHit(g, i, e, n)) return
	// Caught in the Crossfire: the damage waits for its test
	if (g.job && src !== 'xf' && jobCrossfire(g, i, e, n, src)) return
	if (slumbering(e)) return say(g, `${nameOf(e.code)} slumbers: nothing you do can harm ${/Hydra/.test(nameOf(e.code)) ? 'her' : 'him'}.`)
	e.damage += n
	say(g, `${i.name} deals ${n} damage to ${nameOf(e.code)}.`)
	if (g.job) jobDamaged(g, e)
	if (g.mael && isAncient(e)) return n > 0 ? now(g, { k: 'maelEcho', enemy: e.uid, inv: i.idx, n }) : undefined
	// Apostle of Dagon: when an investigator damages it, 1 curse token
	if (n > 0 && e.code === LAIR.apostle) addTokens(g, 'curse', 1)
	// Mother Rachel, Forced: after you deal damage to her, a different Resident enemy at her location attacks you
	if (g.eve && e.code === EVE.rachel && src !== 'move' && e.damage < enemyHp(g, e)) now(g, { k: 'eveRachelHits', inv: i.idx })
	if (e.damage < enemyHp(g, e)) return
	if (g.hollow && hollowDefeat(g, e)) return
	if (g.house && e.site) return houseLocDefeated(g, e)
	if ((g.elina || g.lair) && priestRises(g, e)) return
	if (g.reef && terrorSurvives(g, e)) return
	if (g.gear && gearTerror(g, e)) return
	say(g, `${nameOf(e.code)} is defeated!`)
	if (g.reef) predatorLoot(g, i, e)
	if (g.light) lightDefeated(g, i, e)
	if (g.elina && elinaDefeated(g, i, e)) return
	if (g.traces && tracesDefeated(g, i, e)) return
	if (g.job && jobDefeated(g, e)) return
	if (g.eve && eveDefeated(g, i, e)) return
	if (e.code === PIT.amalgam) return toDepths(g, e, i)
	g.enemies = g.enemies.filter((x) => x !== e)
	if (e.keys.length) i.keys.push(...e.keys)
	const pc = PCARDS[e.code]
	if (pc) {
		const owner = g.invs[e.owner ?? i.idx]
		owner.discard.push({ uid: e.uid, code: e.code })
	} else if (ENC[e.code]?.victory || ((g.heath || g.lair) && ENC[e.code]?.victory === 0)) g.victory.push(e.code)
	// The Longest Night: enemies go to the Enemy deck's own discard pile
	else if (g.night && NIGHT.deck.includes(e.code)) g.night.enemyDiscard.push(e.code)
	else g.encDiscard.push(e.code)
	if (hasTrait(e.code, 'deep one') && src !== MAEL.halls)
		for (const b of g.enemies.filter((b) => b.code === DEEP_ONE_BULL)) {
			b.exhausted = false
			if (b.engaged == null && b.loc && i.loc && b.loc !== i.loc) {
				const back = distances(g, i.loc)
				const step = connected(g, b.loc).filter((x) => loc(g, x)!.code !== LIGHT.cells).sort((a, c) => (back[a] ?? 99) - (back[c] ?? 99))[0]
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
		if (c.uid === 'inv' || !blanked(g, c.uid))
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

/** The Vale preludes played on the table: Welcome to Hemlock Vale! (Day 1) and Dawn of the Second Day (Day 2). */
export const isVale = (g: Game) => g.scenario === 'fhv_prologue' || g.scenario === 'dawn_of_the_second_day' || g.scenario === 'dawn_of_the_final_day' || g.scenario === 'the_final_evening'

function valeConnected(g: Game, l: Location): string[] {
	const me = valeCode(l.code)
	return VALE_LINKS.flatMap(([a, b]) => (a === me ? [b] : b === me ? [a] : []))
		.map((code) => valeLoc(g, code)?.id)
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
	if (g.elina) return elinaParleyOptions(g, i)
	if (g.traces) return tracesParleyOptions(g, i)
	if (g.job) return jobParleyOptions(g, i)
	if (g.eve) return eveParleyOptions(g, i)
	if (!g.vale) return []
	const day = g.vale.day
	const mine = (g.rock?.allies ?? g.house?.allies ?? g.night?.allies ?? g.final?.allies ?? []).filter((a) => a.owner === i.idx).map((a) => ({ code: a.code, loc: i.loc }))
	return [...residentAt(g, i.loc), ...mine].flatMap((r) => {
		const p = PARLEY[r.code]
		if (!p || (g.rock ? rockCodexClosed(g, p.n) : g.heath ? g.heath.codex.includes('c' + p.n) : g.house ? !houseParleyOpen(g, r.code) : g.night ? g.night.codex.includes('c' + p.n) : g.vale!.codex.includes(String(p.n)))) return []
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
	if (g.elina) return elinaParley(g, i, code)
	if (g.traces) return tracesParley(g, i, code)
	if (g.job) return jobParley(g, i, code)
	if (g.eve) return eveParley(g, i, code)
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
	const out: { what: string; label: string; action: boolean; code?: string; cost?: number }[] = []
	const cx = LOC_CODEX[valeCode(l.code)]
	if (isFinal(g) && l.code === FINAL.mill) {
		// The Old Mill (Morning): ➤➤ discover 1 clue here
		if (l.clues > 0) out.push({ what: 'millClue', label: 'Discover 1 clue at The Old Mill', action: true, cost: 2 })
	} else if (isFinal(g) && cx) {
		if (finalCodexOpen(g, i, cx[0])) out.push({ what: 'codex', label: `${cx[1]} (codex ${cx[0]})`, action: true })
	} else if (cx) {
		const [n, label] = cx
		const open = isDawn(g) ? (n === 14 ? dawnStoreOpen(g) : n === 9 || !v.codex.includes(String(n))) : n === 14 ? !v.store.includes(i.idx) : !v.codex.includes(String(n))
		if (open) out.push({ what: 'codex', label: `${label} (codex ${n})`, action: true })
	}
	if (l.code === VALE.boarding && (i.damage || i.horror) && !i.used.includes('boarding@game')) out.push({ what: 'heal', label: 'Heal 1 damage or 1 horror', action: true })
	if (l.code === VALE.chapel && !i.used.includes('chapel@game')) out.push({ what: 'spell', label: 'Search the top 9 cards of your deck for a Spell', action: true })
	if (l.code === VALE.school && !i.used.includes('school@game')) out.push({ what: 'tome', label: 'Search your deck for a Tome asset', action: true })
	if (valeCode(l.code) === VALE.crossroads && players(g) <= 2 && !v.round.includes('crossroads')) out.push({ what: 'fastMove', label: 'Move to a connecting location (free)', action: false })
	return out
}

function valeLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	switch (what) {
		case 'codex':
			return now(g, { k: 'valeCodex', inv: i.idx, n: LOC_CODEX[valeCode(l.code)][0] })
		case 'millClue':
			return discover(g, i, 1)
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
	if (isRock(g)) return rockCodex(g, i, n)
	if (isHouse(g)) return houseCodex(g, i, n)
	if (isNight(g)) return nightCodex(g, i, n)
	if (isHeath(g)) return heathCodex(g, i, n)
	if (isDawn(g)) return dawnCodex(g, i, n)
	if (isFinal(g)) return finalCodex(g, i, n)
	if (isEve(g)) return eveCodex(g, i, n)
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
	if (isDawn(g)) return dawnAgendaEnds(g)
	if (isFinal(g)) return finalAgendaEnds(g)
	if (isEve(g)) return eveAgendaEnds(g)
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


// ================================================================ Written in Rock (The Feast of Hemlock Vale, Day 1)
// Act 1: four caves and the Control Station in a row; gather scraps before the mine caves in.
// Act 2: a maze of Rail locations. The investigators ride the Mine Cart, which moves along aligned rail icons at the
// end of each enemy phase; slide and swap locations to build a line to the Rail Exit, and spend switches to steer.
export const ROCK = {
	scenario: '10501',
	scenarioHard: '10502',
	agendas: ['10503', '10504'],
	acts: ['10505', '10506'],
	cart: '10507',
	station: '10508',
	exit: '10509',
	leftA: '10510a',
	leftB: '10510b',
	rightA: '10511a',
	rightB: '10511b',
	alkalineRail: '10512',
	warped: '10513',
	sunken: '10514',
	forked: '10515',
	bridge: '10516',
	beast: '10517',
	hybrid: '10518',
	miner: '10519',
	caveIn: '10520',
	wildRide: '10521',
	shard: '10522',
	dryBurrow: '10716',
	alkalineForest: '10717',
	iridescent: '10718',
	overgrown: '10719',
	mineral: '10720',
	parasite: '10721',
	chroma: '10722',
	calcification: '10723',
	empyrean: '10730',
	gleam: '10731',
	ghoulMinion: '01160',
	ravenous: '01161',
	grasping: '01162',
	cryptChill: '01167',
	fog: '01168',
}
/** "While you control X, you get +1 [skill]." */
export const RESIDENT_BOOST: Record<string, Skill> = { '10694': 'c', '10695': 'a', '10696': 'i', '10697': 'w' }
const CAVES = [ROCK.dryBurrow, ROCK.dryBurrow, ROCK.alkalineForest, ROCK.iridescent, ROCK.overgrown, ROCK.mineral]
/** The Rail locations of act 2 (the campaign guide's Location Placement): fixed ones with the rail icons shown there. */
const RAIL_FIXED: [number, number, string, string][] = [
	[5, 0, ROCK.exit, 'S'],
	[2, 1, ROCK.sunken, 'ESW'],
	[4, 1, ROCK.rightB, 'ES'],
	[3, 2, ROCK.forked, 'NESW'],
	[5, 2, ROCK.alkalineRail, 'NS'],
	[2, 3, ROCK.forked, 'NESW'],
	[4, 3, ROCK.bridge, 'EW'],
	[5, 4, ROCK.leftB, 'NW'],
]
/** …and the ones shuffled into the "?" spaces, with the rail icons printed on them. */
const RAIL_RANDOM: [string, string][] = [
	[ROCK.forked, 'NESW'],
	[ROCK.sunken, 'ESW'],
	[ROCK.alkalineRail, 'NS'],
	[ROCK.warped, 'NES'],
	[ROCK.warped, 'NES'],
	[ROCK.leftA, 'NSW'],
	[ROCK.rightA, 'NES'],
]
const RAIL_RANDOM_AT: [number, number][] = [[1, 1], [3, 1], [1, 2], [1, 3], [5, 3], [2, 4], [4, 4]]
const EMPTY_AT: [number, number][] = [[5, 1], [2, 2], [4, 2], [3, 3], [3, 4]]
const STATION_AT: [number, number] = [1, 4]

export const isRock = (g: Game) => g.scenario === 'written_in_rock'
const DIRS: Record<Dir, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }
const OPP: Record<Dir, Dir> = { N: 'S', E: 'W', S: 'N', W: 'E' }
const TURNS: Record<Dir, [Dir, Dir]> = { N: ['W', 'E'], E: ['N', 'S'], S: ['E', 'W'], W: ['S', 'N'] }
export const DIR_NAME: Record<Dir, string> = { N: 'north ↑', E: 'east →', S: 'south ↓', W: 'west ←' }
const perInv = (g: Game, n: number) => n * players(g)
const hardMode = (g: Game) => g.difficulty === 'hard' || g.difficulty === 'expert'

/** The rail icons on a location (act 2). */
export const railsOf = (g: Game, l: Location) => g.rock?.rails[l.id] ?? ''
/** Two neighbouring locations are connected when their rail icons face each other (aligned). */
function aligned(g: Game, a: Location, d: Dir): Location | undefined {
	const [dx, dy] = DIRS[d]
	const b = locAt(g, a.x + dx, a.y + dy)
	if (!b) return undefined
	return railsOf(g, a).includes(d) && railsOf(g, b).includes(OPP[d]) ? b : undefined
}
function railConnected(g: Game, l: Location): string[] {
	return (['N', 'E', 'S', 'W'] as Dir[]).map((d) => aligned(g, l, d)?.id).filter((x): x is string => !!x)
}
function gridNeighbours(g: Game, l: Location): Location[] {
	return (['N', 'E', 'S', 'W'] as Dir[]).map((d) => locAt(g, l.x + DIRS[d][0], l.y + DIRS[d][1])).filter((x): x is Location => !!x)
}
/** Act 2 spaces without a location. */
export function emptySpaces(g: Game): [number, number][] {
	if (!g.rock || g.act.stage !== 2) return []
	return g.rock.spaces.filter(([x, y]) => !locAt(g, x, y))
}
const spaceId = (x: number, y: number) => `E:${x},${y}`
/** The location the Mine Cart is facing (whether or not the rails line up). */
export function facing(g: Game): { x: number; y: number; l?: Location } | null {
	const c = g.rock?.cart
	const at = c && loc(g, c.loc)
	if (!c || !at) return null
	const [dx, dy] = DIRS[c.dir]
	return { x: at.x + dx, y: at.y + dy, l: locAt(g, at.x + dx, at.y + dy) }
}
/** Story assets (the Mine Cart, residents, the Prismatic Shard) pin their location: it cannot be slid or swapped. */
export function canShift(g: Game, l: Location, railOnly = false): boolean {
	const r = g.rock
	if (!r || g.act.stage !== 2) return false
	if (l.code === ROCK.exit) return false
	if (railOnly && !hasTrait(l.code, 'rail')) return false
	if (r.cart?.loc === l.id) return false
	if (r.shard.loc === l.id) return false
	if (residentAt(g, l.id).length) return false
	return true
}
const slideTargets = (g: Game, l: Location) => emptySpaces(g).filter(([x, y]) => Math.abs(x - l.x) + Math.abs(y - l.y) === 1)
const swapTargets = (g: Game, l: Location, railOnly = false) => gridNeighbours(g, l).filter((b) => canShift(g, b, railOnly))

function setupRock(g: Game, s: Setup) {
	const sv = s.vale
	g.vale = { day: sv?.day ?? 1, time: 'day', codex: [], store: [], residents: [], rel: { ...(sv?.rel ?? {}) }, why: sv?.why, added: [...(sv?.added ?? [])], round: [] }
	for (const t of g.vale.added) g.bag.push(t)
	g.rock = {
		ref: 0,
		rails: {},
		cart: null,
		spaces: [],
		switchUses: 0,
		allies: [],
		hurt: {},
		shard: { loc: null, owner: null, uses: 4, exhausted: false },
		attached: [],
		used: [],
		moved: [],
		brilliance: {},
		notes: [],
	}
	// act 1: four random caves in columns 1-4, the Control Station in column 5
	const caves = shuffle(CAVES, rng(g)).slice(0, 4)
	caves.forEach((c, k) => addLoc(g, c, k + 1, 0))
	addLoc(g, ROCK.station, 5, 0)
	for (const l of g.locs) l.scrap = 1
	const first = locAt(g, 1, 0)!
	for (const i of g.invs) i.loc = first.id
	// residents (Day 1): River Hawthorne in column 3, Simeon Atwood set aside
	g.vale.residents.push({ code: VALE.river, loc: locAt(g, 3, 0)!.id })
	g.setAside = [VALE.simeon, ROCK.parasite, ROCK.parasite, ROCK.cart, ROCK.shard]
	// encounter deck; the Written in Rock cards wait for act 2 (the Subterranean Beast stays home by day)
	const enc: string[] = []
	for (const c of Object.values(ENC)) {
		if (!['horrors_in_the_rock', 'refractions', 'chilling_cold', 'ghouls', 'written_in_rock'].includes(c.set)) continue
		if (!['enemy', 'treachery'].includes(c.type) || c.code === ROCK.parasite || c.code === ROCK.beast) continue
		for (let k = 0; k < c.qty; k++) (c.set === 'written_in_rock' ? g.setAside : enc).push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	// what each investigator kept from the prelude: hand, one asset, resources and clues
	g.invs.forEach((i, k) => {
		const c = s.carry?.[k]
		if (!c) return drawOpening(g, i)
		for (const code of c.hand) {
			const at = i.deck.findIndex((x) => x.code === code)
			if (at >= 0) i.hand.push(...i.deck.splice(at, 1))
		}
		if (c.asset) {
			const at = i.deck.findIndex((x) => x.code === c.asset)
			if (at >= 0) i.play.push(inPlay(g, i.deck.splice(at, 1)[0], i.idx))
		}
		i.resources = Math.min(5, c.resources)
		i.clues = c.clues
	})
	say(g, 'Day One. Written in Rock: the survey of North Point Mine begins.')
	g.steps = [{ k: 'revealLoc', loc: first.id }]
	g.invs.forEach((i, k) => {
		// a Day scenario after a prelude: your kept hand is your opening hand (no mulligan)
		if (!s.carry?.[k]) later(g, { k: 'mulligan', inv: i.idx })
	})
	later(g, { k: 'phase', p: 'investigation' })
}

function rockShroud(g: Game, l: Location, s: number) {
	if (l.code === ROCK.bridge) s = l.x
	if (l.code === ROCK.mineral) {
		const i = g.test?.kind === 'investigate' ? g.invs[g.test.inv] : g.active != null ? g.invs[g.active] : null
		if (i && i.loc === l.id) s += hardMode(g) ? i.hand.length : Math.min(6, i.hand.length)
	}
	if (g.rock!.attached.some((a) => a.code === ROCK.fog && a.loc === l.id)) s += 2
	return s
}

function rockToken(g: Game, tok: string, i: Investigator, _parley: boolean, hard: boolean): { v: number; note: string; auto?: boolean; win?: boolean } {
	const col = loc(g, i.loc)?.x ?? 1
	const act2 = g.act.stage === 2
	const what = act2 ? 'switch' : 'scrap'
	switch (tok) {
		case 'skull':
			return { v: -(hard ? 2 * col : col), note: `-X: X is ${hard ? 'twice ' : ''}your location's column number (${col}).` }
		case 'cultist':
			return act2
				? { v: hard ? -3 : -2, note: hard ? 'If you succeed, place 1 switch on the scenario reference card.' : 'Place 1 switch on the scenario reference card.' }
				: { v: hard ? -3 : -1, note: hard ? 'If you succeed, place 1 scrap on the scenario reference card.' : 'Place 1 scrap on the scenario reference card.' }
		case 'tablet':
			return act2
				? { v: hard ? -4 : -3, note: hard ? 'Move the Mine Cart once.' : 'If you fail, move the Mine Cart once.' }
				: { v: hard ? -4 : -2, note: hard ? 'Remove 1 scrap from the scenario reference card.' : 'If you fail, remove 1 scrap from the scenario reference card.' }
		case 'elder_thing':
			return act2
				? { v: hard ? -5 : -4, note: hard ? `Remove 1 ${what} from the scenario reference card.` : `If you fail, remove 1 ${what} from the scenario reference card.` }
				: { v: hard ? -5 : -3, note: hard ? 'Take 1 damage.' : 'If you fail, take 1 damage.' }
		case 'auto_fail':
			return { v: 0, note: 'Auto-fail token: skill counts as 0.', auto: true }
		case 'elder_sign': {
			const es = elderSign(i.code)
			return { v: es.n, note: `Elder sign: ${es.text}` }
		}
	}
	return { v: Number(tok), note: '' }
}
function rockTokenAfter(g: Game, tok: string, success: boolean, hard: boolean, i: Investigator): Step[] {
	const act2 = g.act.stage === 2
	if (tok === 'cultist' && (!hard || success)) return [{ k: 'rockRef', n: 1 }]
	if (tok === 'tablet' && (hard || !success)) return act2 ? [{ k: 'rockCart', n: 1, why: 'The tablet token' }] : [{ k: 'rockRef', n: -1 }]
	if (tok === 'elder_thing' && (hard || !success)) return act2 ? [{ k: 'rockRef', n: -1 }] : [{ k: 'tokenDamage', inv: i.idx, dmg: 1 }]
	return []
}
const refName = (g: Game) => (g.act.stage === 2 ? 'switch' : 'scrap')
function addRef(g: Game, n: number) {
	const r = g.rock!
	const before = r.ref
	r.ref = Math.max(0, r.ref + n)
	const d = r.ref - before
	if (d > 0) say(g, `${d} ${refName(g)}${d > 1 ? (g.act.stage === 2 ? 'es' : 's') : ''} placed on the scenario reference card (${r.ref}).`)
	if (d < 0) say(g, `${-d} ${refName(g)} removed from the scenario reference card (${r.ref}).`)
}

// ---------------------------------------------------------------- moving in act 1
/** Why can't you move there (act 2: only with the Mine Cart; the Control Station's cost in act 1)? */
export function rockCantMove(g: Game, i: Investigator, to: string): string | null {
	if (g.act.stage === 2) return 'You can only move with the Mine Cart'
	const l = loc(g, to)
	if (l?.code === ROCK.station && !l.revealed) {
		const here = active(g).filter((x) => x.loc === i.loc)
		if (here.reduce((n, x) => n + x.clues, 0) < perInv(g, 2)) return `Entering the Control Station costs ${perInv(g, 2)} clues from the investigators here`
	}
	return null
}
/** Overgrown Tunnel: one more action to move out while it has clues. */
export function rockMoveCost(g: Game, i: Investigator) {
	const l = loc(g, i.loc)
	return l?.code === ROCK.overgrown && l.revealed && l.clues > 0 ? 1 : 0
}
function rockPayToEnter(g: Game, i: Investigator, to: string) {
	const l = loc(g, to)
	if (l?.code !== ROCK.station || l.revealed) return
	let need = perInv(g, 2)
	for (const x of [i, ...active(g).filter((x) => x.loc === i.loc && x !== i)]) {
		const k = Math.min(need, x.clues)
		x.clues -= k
		need -= k
	}
	say(g, `The investigators spend ${perInv(g, 2)} clues to reach the Control Station.`)
}
function rockMoved(g: Game, i: Investigator) {
	const r = g.rock!
	if (r.moved.includes(i.idx)) return
	r.moved.push(i.idx)
	if (i.threat.some((t) => t.code === ROCK.calcification)) {
		say(g, `Calcification: ${i.name}'s joints crack as they move.`)
		later(g, { k: 'damage', inv: i.idx, dmg: 1, hor: 0, direct: true, src: 'Calcification' })
	}
}

// ---------------------------------------------------------------- locations
function rockRevealed(g: Game, l: Location) {
	if (l.code === ROCK.alkalineForest) {
		const i = g.invs.find((x) => x.loc === l.id && !isOut(x)) ?? g.invs[g.lead]
		later(g, { k: 'rockForest', inv: i.idx })
	}
	if (l.code === ROCK.sunken) later(g, { k: 'rockSunken' })
}

export function rockLocAbilities(g: Game, i: Investigator, l: Location) {
	const r = g.rock!
	const out: { what: string; label: string; action: boolean; code?: string }[] = []
	if (g.act.stage === 1) {
		if (g.agenda.stage === 1 && (l.scrap ?? 0) > 0) out.push({ what: 'survey', label: 'Draw an encounter card: move this scrap to the scenario reference card', action: true, code: ROCK.agendas[0] })
		if (l.code === ROCK.dryBurrow && !r.used.includes('burrow@round') && connected(g, l.id).length) out.push({ what: 'burrow', label: 'Move to a connecting location (Dry Burrow, once per round)', action: false })
	} else {
		const pi = players(g)
		const clues = active(g).reduce((n, x) => n + x.clues, 0)
		const anyShift = g.locs.some((x) => canShift(g, x) && (slideTargets(g, x).length || swapTargets(g, x).length))
		if (clues >= pi && anyShift) out.push({ what: 'mazeClues', label: `Spend ${pi} clue${pi > 1 ? 's' : ''} as a group: slide or swap a location`, action: false, code: ROCK.acts[1] })
		if (!r.used.includes('maze@round') && i.resources >= pi && g.locs.some((x) => x.revealed && canShift(g, x) && slideTargets(g, x).length))
			out.push({ what: 'mazeRes', label: `Spend ${pi} resource${pi > 1 ? 's' : ''}: slide a revealed location (once per round)`, action: true, code: ROCK.acts[1] })
		if (r.shard.loc === l.id) out.push({ what: 'shard', label: 'Take control of the Prismatic Shard', action: true, code: ROCK.shard })
		const swapRail = g.locs.some((x) => canShift(g, x, true) && swapTargets(g, x, true).length)
		if (l.code === ROCK.station && l.revealed && !r.used.includes('station@game') && swapRail) out.push({ what: 'station', label: 'Swap 2 adjacent Rail locations (once per game)', action: false })
		if ((l.code === ROCK.leftA || l.code === ROCK.rightA) && l.revealed && !r.used.includes(`turn${l.id}@game`) && swapRail && i.actions >= 2)
			out.push({ what: 'turnSwap', label: '➤➤ Swap 2 adjacent Rail locations (once per game)', action: true })
		if ((l.code === ROCK.leftB || l.code === ROCK.rightB) && l.revealed && !r.used.includes(`turn${l.id}@game`) && i.resources >= 2 && g.locs.some((x) => canShift(g, x) && slideTargets(g, x).length))
			out.push({ what: 'turnSlide', label: 'Spend 2 resources: slide a location into an empty space (once per game)', action: true })
		if (l.code === ROCK.bridge && l.revealed && !r.used.includes('bridge@round') && i.resources >= pi) out.push({ what: 'bridge', label: `Spend ${pi} resource${pi > 1 ? 's' : ''}: place 1 switch (once per round)`, action: true })
	}
	// Cave-In on your location or the one next to it
	for (const a of r.attached.filter((a) => a.code === ROCK.caveIn)) {
		const at = loc(g, a.loc)
		if (at && (at.id === l.id || Math.abs(at.x - l.x) + Math.abs(at.y - l.y) === 1)) out.push({ what: `cavein:${a.uid}`, label: 'Clear the Cave-In: test Combat or Agility (2)', action: true, code: ROCK.caveIn })
	}
	return out
}

function rockLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const r = g.rock!
	const pi = players(g)
	if (what.startsWith('cavein:')) {
		const uid = Number(what.slice(7))
		g.prompt = {
			kind: 'choose', inv: i.idx, title: 'Cave-In: test which skill against 2?',
			options: (['c', 'a'] as Skill[]).map((s) => ({ id: s, label: `${SKILL_NAME[s]} (${skillValue(g, i, s)})` })),
			then: 'rockCaveInTest', data: uid,
		}
		return
	}
	switch (what) {
		case 'survey': {
			if (!g.encDeck.length) {
				g.encDeck = shuffle(g.encDiscard, rng(g))
				g.encDiscard = []
			}
			const code = g.encDeck[0]
			say(g, `${i.name} searches the old equipment for scrap.`)
			now(g, { k: 'mythosDraw', inv: i.idx }, { k: 'rockSurveyed', inv: i.idx, loc: l.id, power: !!code && hasTrait(code, 'power') })
			return
		}
		case 'burrow':
			r.used.push('burrow@round')
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Dry Burrow: move to a connecting location',
				options: connected(g, l.id).filter((id) => !rockCantMove(g, i, id)).map((id) => ({ id, label: loc(g, id)!.revealed ? nameOf(loc(g, id)!.code) : 'Cavern' })),
				then: 'pickMove', optional: true,
			}
			return
		case 'mazeClues': {
			let need = pi
			for (const x of [i, ...active(g).filter((x) => x !== i)]) {
				const k = Math.min(need, x.clues)
				x.clues -= k
				need -= k
			}
			say(g, `The investigators spend ${pi} clue${pi > 1 ? 's' : ''} to shift the tunnels.`)
			return now(g, { k: 'rockShift', inv: i.idx, mode: 'either', title: 'The Underground Maze: slide or swap a location' })
		}
		case 'mazeRes':
			r.used.push('maze@round')
			i.resources -= pi
			return now(g, { k: 'rockShift', inv: i.idx, mode: 'slide', revealed: true, title: 'The Underground Maze: slide a revealed location into an empty space' })
		case 'shard':
			r.shard = { loc: null, owner: i.idx, uses: r.shard.uses, exhausted: false }
			return say(g, `${i.name} takes the Prismatic Shard.`)
		case 'station':
			r.used.push('station@game')
			return now(g, { k: 'rockShift', inv: i.idx, mode: 'swap', rail: true, title: 'Control Station: swap 2 adjacent Rail locations' })
		case 'turnSwap':
			r.used.push(`turn${l.id}@game`)
			i.actions -= 1 // the second action of ➤➤
			return now(g, { k: 'rockShift', inv: i.idx, mode: 'swap', rail: true, title: `${nameOf(l.code)}: swap 2 adjacent Rail locations` })
		case 'turnSlide':
			r.used.push(`turn${l.id}@game`)
			i.resources -= 2
			return now(g, { k: 'rockShift', inv: i.idx, mode: 'slide', title: `${nameOf(l.code)}: slide a location into an empty space` })
		case 'bridge':
			r.used.push('bridge@round')
			i.resources -= pi
			return addRef(g, 1)
	}
}

// ---------------------------------------------------------------- the scenario's steps
function rockStep(g: Game, s: Step) {
	const r = g.rock!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	switch (s.k) {
		case 'rockRef':
			return addRef(g, s.n)
		case 'rockSurveyed': {
			const l = loc(g, s.loc)
			if (l && (l.scrap ?? 0) > 0) {
				l.scrap!--
				addRef(g, 1)
			}
			if (s.power && i && !isOut(i)) {
				i.resources += 5
				say(g, `It was a Power treachery: ${i.name} gains 5 resources.`)
			}
			return
		}
		case 'rockRoundEnds':
			return roundEnds(g)
		case 'rockEnemyPhaseEnds':
			if (g.act.stage === 2 && r.cart) {
				say(g, 'The Mine Cart rolls on.')
				now(g, { k: 'rockCart', n: 1, why: 'Mine Cart' })
			}
			return
		case 'rockCart':
			return cartMoves(g, s.n, s.asked)
		case 'rockCartAnswer': {
			const n = s.data as number
			if (s.choice === 'cancel') {
				r.ref--
				r.switchUses++
				say(g, `A switch is thrown: the Mine Cart stays put (${r.ref} switch${r.ref === 1 ? '' : 'es'} left).`)
				return now(g, { k: 'rockCart', n: n - 1 })
			}
			if (s.choice === 'extra') {
				r.ref--
				r.switchUses++
				say(g, `A switch is thrown: the Mine Cart will roll an extra space (${r.ref} switch${r.ref === 1 ? '' : 'es'} left).`)
				return cartStep(g, n + 1)
			}
			return cartStep(g, n)
		}
		case 'rockWildRide': {
			const owner = g.invs[s.inv]
			const t = owner.threat.find((x) => x.uid === s.data.uid)
			if (t) {
				owner.threat = owner.threat.filter((x) => x !== t)
				g.encDiscard.push(t.code)
			}
			if (s.choice === 'more') {
				say(g, 'Wild Ride: the cart lurches on — 2 more spaces!')
				return now(g, { k: 'rockCart', n: s.data.n + 2, asked: s.data.asked })
			}
			say(g, 'Wild Ride: the investigators are thrown about the cart.')
			const steps: Step[] = []
			for (const x of active(g)) {
				steps.push({ k: 'damage', inv: x.idx, dmg: 1, hor: 1, direct: true, src: 'Wild Ride' })
				for (const c of x.play.filter((c) => hasTrait(c.code, 'ally'))) (c.damage++, c.horror++)
				for (const a of r.allies.filter((a) => a.owner === x.idx)) steps.push({ k: 'rockHurtResident', code: a.code, d: 1, h: 1 })
			}
			allyCheck(g)
			return now(g, ...steps, { k: 'rockCart', n: s.data.n, asked: s.data.asked })
		}
		case 'rockFace':
			return faceCart(g, s.dirs as Dir[], s.title)
		case 'rockFaced':
			r.cart!.dir = s.choice as Dir
			return say(g, `The Mine Cart faces ${DIR_NAME[s.choice as Dir]}.`)
		case 'rockCrash':
			return crash(g)
		case 'rockShift':
			return shiftPick(g, s)
		case 'rockShiftFrom':
			return shiftTarget(g, s)
		case 'rockShiftTo':
			return shiftDo(g, s)
		case 'rockHurtResident':
			return hurtResident(g, s.code, s.d, s.h)
		case 'rockCaveInTest':
			return now(g, testStep(g, i!, s.choice as Skill, 2, 'other', 'Cave-In', { onWin: [{ k: 'rockCaveInClear', uid: s.data }] }))
		case 'rockCaveInClear': {
			const a = r.attached.find((x) => x.uid === s.uid)
			if (a) {
				r.attached = r.attached.filter((x) => x !== a)
				g.encDiscard.push(a.code)
				say(g, 'The Cave-In is cleared.')
			}
			return
		}
		case 'rockCalcTest':
			if (s.choice === 'auto') {
				now(g, { k: 'damage', inv: i!.idx, dmg: 1, hor: 0, direct: true, src: 'Calcification' }, { k: 'discardThreat', inv: i!.idx, uid: s.data })
				return
			}
			return now(g, testStep(g, i!, 'a', 3, 'treachery', 'Calcification', { onWin: [{ k: 'discardThreat', inv: i!.idx, uid: s.data }] }))
		case 'rockByDamage':
			return now(g, { k: 'damage', inv: i!.idx, dmg: g.test?.by ?? 1, hor: 0, direct: false, src: s.src })
		case 'rockCryptChill': {
			const assets = i!.play.filter((c) => !PCARDS[c.code]?.permanent)
			if (!assets.length) return now(g, { k: 'damage', inv: i!.idx, dmg: 2, hor: 0, direct: false, src: 'Crypt Chill' })
			g.prompt = { kind: 'choose', inv: i!.idx, title: 'Crypt Chill: choose an asset to discard', options: assets.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'riptide' }
			return
		}
		case 'rockEmpyreanFail':
			return handDiscard(g, i!, 2, false, 'Empyrean Brilliance')
		case 'rockForest':
			if (!i || isOut(i)) return
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Alkaline Forest: the red gas burns your lungs',
				options: [
					{ id: 'horror', label: 'Take 1 direct horror' },
					{ id: 'discard', label: 'Discard 2 cards at random from your hand', disabled: !i.hand.length },
				],
				then: 'rockForestPick',
			}
			return
		case 'rockForestPick':
			if (s.choice === 'horror') return now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: 1, direct: true, src: 'Alkaline Forest' })
			return handDiscard(g, i!, 2, true, 'Alkaline Forest')
		case 'rockDiscard':
			return discardNow(g, i!, s.n, s.random, s.src)
		case 'rockShardAnswer':
			if (s.choice === 'shard') {
				r.shard.exhausted = true
				r.shard.uses--
				say(g, `The Prismatic Shard flares: ${i!.name} draws ${s.data.n} card${s.data.n > 1 ? 's' : ''} instead of discarding.`)
				return now(g, { k: 'draw', inv: i!.idx, n: s.data.n })
			}
			return discardNow(g, i!, s.data.n, s.data.random, s.data.src)
		case 'rockSunken': {
			// discard from the top of the encounter deck until an enemy is discarded; the lead investigator draws it
			for (let k = 0; k < 60; k++) {
				if (!g.encDeck.length) {
					if (!g.encDiscard.length) return
					g.encDeck = shuffle(g.encDiscard, rng(g))
					g.encDiscard = []
				}
				const code = g.encDeck.shift()!
				if (ENC[code]?.type === 'enemy') {
					const lead = g.invs[g.lead]
					say(g, `Sunken Rail: something stirs in the water — ${nameOf(code)}!`)
					if (lead && !isOut(lead)) now(g, { k: 'revealEnc', inv: lead.idx, code })
					return
				}
				g.encDiscard.push(code)
			}
			return
		}
		case 'rockHybrid':
			return hybrid(g, i!)
		case 'rockTrauma': {
			const x = g.invs[s.inv]
			if (s.choice === 'mental') x.mental++
			else x.physical++
			say(g, `${x.name} suffers 1 ${s.choice === 'mental' ? 'mental' : 'physical'} trauma.`)
			return
		}
		case 'rockActTwo':
			return actTwo(g)
		case 'rockAllToStation': {
			const st = g.locs.find((l) => l.code === ROCK.station)!
			for (const x of active(g)) {
				x.loc = st.id
				x.clues = 0
			}
			for (const e of g.enemies) if (e.engaged != null) e.loc = st.id
			say(g, 'The investigators scramble to the Control Station, losing their clues in the rubble.')
			return engageAll(g)
		}
		case 'rockTraumaAsk':
			g.prompt = {
				kind: 'choose', inv: s.inv, title: `Utter Collapse: ${g.invs[s.inv].name} suffers 1 physical or 1 mental trauma`,
				options: [
					{ id: 'physical', label: '1 physical trauma' },
					{ id: 'mental', label: '1 mental trauma' },
				],
				then: 'rockTrauma',
			}
			return
		case 'rockShardAsk': {
			const owners = g.invs
			if (owners.length === 1) return now(g, { k: 'rockShardOwner', choice: '0' })
			g.prompt = { kind: 'choose', inv: g.lead, title: 'Prismatic Shard: choose an investigator to add it to their deck', options: owners.map((x) => ({ id: String(x.idx), label: x.name, code: x.code })), then: 'rockShardOwner' }
			return
		}
		case 'rockToDiscard':
			g.encDiscard.push(s.code)
			return
		case 'rockWildRideIn':
			i!.threat.push(threatCard(g, ROCK.wildRide, i!.idx))
			return say(g, `Wild Ride: ${i!.name} braces for a rough ride.`)
		case 'rockResolve':
			return resolveAct2(g)
		case 'rockShardOwner':
			r.notes.push(`${g.invs[Number(s.choice)].name} adds Prismatic Shard to their deck (it does not count toward deck size).`)
			return
	}
}

// ---------------------------------------------------------------- end of round / agenda / act
function roundEnds(g: Game) {
	const r = g.rock!
	r.used = r.used.filter((u) => !u.endsWith('@round'))
	r.moved = []
	if (r.shard.owner != null) r.shard.exhausted = false
	const steps: Step[] = []
	for (const l of g.locs.filter((l) => l.code === ROCK.alkalineRail && l.revealed)) {
		for (const i of active(g).filter((i) => i.loc === l.id)) {
			steps.push({ k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Alkaline Rail' })
			for (const a of r.allies.filter((a) => a.owner === i.idx)) steps.push({ k: 'rockHurtResident', code: a.code, d: 0, h: 1 })
		}
		for (const res of residentAt(g, l.id)) steps.push({ k: 'rockHurtResident', code: res.code, d: 0, h: 1 })
	}
	const at = r.cart && loc(g, r.cart.loc)
	if (at?.code === ROCK.forked && at.revealed && r.ref > 0) {
		say(g, 'Forked Rail: a switch jams and breaks.')
		addRef(g, -1)
	}
	// act 1 objective: everyone at the Control Station at the end of the round
	if (g.act.stage === 1) {
		const st = g.locs.find((l) => l.code === ROCK.station)
		if (st && active(g).length && active(g).every((i) => i.loc === st.id)) steps.push({ k: 'advanceAct' })
	}
	now(g, ...steps)
}

function rockAgenda(g: Game) {
	const a = agendaCard(g)
	say(g, `The agenda advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	if (g.agenda.stage === 1) {
		// Caved-In: 2 damage each, 1 direct damage to each Ally, everyone to the Control Station, lose all clues; doom carries over
		const st = g.locs.find((l) => l.code === ROCK.station)!
		const steps: Step[] = []
		for (const i of active(g)) {
			steps.push({ k: 'damage', inv: i.idx, dmg: 2, hor: 0, direct: false, src: 'Caved-In' })
			for (const c of i.play.filter((c) => hasTrait(c.code, 'ally'))) c.damage++
		}
		allyCheck(g)
		g.agenda.stage = 2
		now(g, ...steps, { k: 'revealLoc', loc: st.id }, { k: 'rockAllToStation' }, { k: 'advanceAct' })
		return
	}
	// Utter Collapse: each surviving investigator is defeated and suffers 1 physical or 1 mental trauma
	const steps: Step[] = []
	for (const i of active(g)) {
		i.defeated = true
		steps.push({ k: 'rockTraumaAsk', inv: i.idx })
	}
	g.steps = []
	now(g, ...steps, { k: 'end', res: 'no_resolution' })
}

function rockAct(g: Game) {
	const r = g.rock!
	if (g.act.stage === 2) {
		const a = actCard(g)
		say(g, `The act advances: ${a.backName}.`)
		notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
		g.steps = []
		return later(g, { k: 'rockResolve' })
	}
	const a = actCard(g)
	say(g, `The act advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	// remove the caves (and everything at them)
	const caves = g.locs.filter((l) => hasTrait(l.code, 'cave'))
	const ids = caves.map((l) => l.id)
	for (const e of g.enemies.filter((e) => e.loc && ids.includes(e.loc) && e.engaged == null)) g.encDiscard.push(e.code)
	g.enemies = g.enemies.filter((e) => !(e.loc && ids.includes(e.loc) && e.engaged == null))
	for (const at of r.attached.filter((x) => ids.includes(x.loc))) g.encDiscard.push(at.code)
	r.attached = r.attached.filter((x) => !ids.includes(x.loc))
	g.locs = g.locs.filter((l) => !ids.includes(l.id))
	const river = g.vale!.residents.find((x) => x.code === VALE.river)
	if (river) {
		g.vale!.residents = g.vale!.residents.filter((x) => x !== river)
		say(g, 'River Hawthorne is left behind in the caves.')
	}
	for (const i of g.invs) if (i.clues > 2) i.clues = 2
	if (g.agenda.stage === 1) g.agenda.stage = 2
	say(g, `The scraps you gathered become switches (${r.ref}).`)
	g.act.stage = 2
	later(g, { k: 'rockActTwo' })
}

/** Scenario Interlude: The Cave-In — the rail maze, the Mine Cart, Simeon and the Prismatic Shard. */
function actTwo(g: Game) {
	const r = g.rock!
	const story = (id: string, title: string) => notice(g, { kind: 'notice', style: 'story', title, story: id })
	story('cave_in_1', 'Scenario Interlude: The Cave-In')
	story(g.vale!.time === 'day' ? 'cave_in_2' : 'cave_in_3', 'The Cave-In')
	story('cave_in_4', 'The Cave-In')
	const st = g.locs.find((l) => l.code === ROCK.station)!
	;[st.x, st.y] = STATION_AT
	st.scrap = 0
	r.rails[st.id] = 'NE'
	for (const [x, y, code, icons] of RAIL_FIXED) {
		const l = addLoc(g, code, x, y)
		r.rails[l.id] = icons
		take(g.setAside, code)
	}
	const pool = shuffle(RAIL_RANDOM, rng(g))
	RAIL_RANDOM_AT.forEach(([x, y], k) => {
		const l = addLoc(g, pool[k][0], x, y)
		r.rails[l.id] = pool[k][1]
	})
	r.spaces = []
	for (let y = 1; y <= 4; y++) for (let x = 1; x <= 5; x++) r.spaces.push([x, y])
	r.spaces.push([5, 0])
	void EMPTY_AT
	r.ref += 1
	say(g, `1 switch is placed on the scenario reference card (${r.ref}).`)
	take(g.setAside, ROCK.cart)
	r.cart = { loc: st.id, dir: 'E' }
	for (const i of active(g)) i.loc = st.id
	for (const e of g.enemies) if (e.engaged != null) e.loc = st.id
	if (g.setAside.includes(VALE.simeon)) {
		take(g.setAside, VALE.simeon)
		g.vale!.residents.push({ code: VALE.simeon, loc: locAt(g, 2, 1)!.id })
		say(g, 'Somewhere up the line, a voice cries for help.')
	}
	take(g.setAside, ROCK.shard)
	r.shard.loc = locAt(g, 5, 4)!.id
	const wir = g.setAside.filter((c) => ENC[c]?.set === 'written_in_rock' && ['enemy', 'treachery'].includes(ENC[c].type) && c !== ROCK.beast)
	g.setAside = g.setAside.filter((c) => !wir.includes(c))
	g.encDeck = shuffle([...g.encDeck, ...g.encDiscard, ...wir], rng(g))
	g.encDiscard = []
	notice(g, { kind: 'notice', style: 'card', title: 'Mine Cart', code: ROCK.cart, text: card(ROCK.cart).text })
	now(g, { k: 'rockFace', dirs: ['N', 'E'], title: 'Place the Mine Cart at the Control Station: which way does it face?' })
}

function resolveAct2(g: Game) {
	const r = g.rock!
	const simeon = r.allies.some((a) => a.code === VALE.simeon)
	const res = simeon ? 'R1' : 'R3'
	finishSteps(g, res)
}
/** R6 and the campaign log, then the end. */
function finishSteps(g: Game, res: string) {
	const r = g.rock!
	const steps: Step[] = []
	if (r.shard.owner != null) {
		steps.push({ k: 'rockShardAsk' })
	}
	g.steps = []
	later(g, ...steps, { k: 'end', res })
	void r
}

function rockEnding(g: Game, res: string) {
	const r = g.rock!
	const v = g.vale!
	const log: string[] = []
	let bonus = 0
	const rel = (key: string, n: number, why: string) => {
		v.rel[key] = Math.max(0, (v.rel[key] ?? 0) + n)
		log.push(`${why}: ${n > 0 ? 'increase' : 'decrease'} ${key === 'simeon' ? 'Simeon Atwood' : 'River Hawthorne'}'s Relationship Level${Math.abs(n) > 1 ? ` by ${Math.abs(n)}` : ''}.`)
	}
	if (res === 'no_resolution') {
		log.push('No resolution was reached: it is Day 1 (→R3).')
		res = 'R3'
	}
	if (res === 'R1') {
		log.push('In Simeon Atwood’s Notes: Simeon survived.')
		rel('simeon', 2, 'Simeon survived')
		bonus += 2
		log.push('Each investigator earns 2 bonus experience.')
	}
	if (res === 'R3') {
		log.push('In Simeon Atwood’s Notes: Simeon disappeared. Cross out Simeon Atwood’s name.')
		r.notes.push('simeon_disappeared')
	}
	// River Hawthorne
	if (r.used.includes('codex5')) {
		const hasRiver = r.allies.some((a) => a.code === VALE.river)
		const clues = g.invs.reduce((n, i) => n + i.clues, 0)
		if (hasRiver && clues >= perInv(g, 2)) {
			log.push('You helped River.')
			rel('river', 1, 'You helped River')
			bonus += 1
			log.push('Each investigator earns 1 bonus experience.')
		} else rel('river', -1, 'River went home without your help')
	}
	log.push('Areas surveyed: North Point Mine.')
	g.over = { resolution: res, xp: 0, trauma: {}, bonusXp: bonus, log }
	g.prompt = null
	g.steps = []
	return res
}

// ---------------------------------------------------------------- the Mine Cart
function cartMoves(g: Game, n: number, asked?: boolean) {
	const r = g.rock!
	if (!r.cart || g.over || n <= 0) return
	if (!active(g).length) return
	const at = loc(g, r.cart.loc)!
	// Subterranean Beast: ready at the cart's location, the cart cannot move
	if (g.enemies.some((e) => e.code === ROCK.beast && !e.exhausted && e.loc === at.id)) return say(g, 'The Subterranean Beast blocks the Mine Cart!')
	// Wild Ride: when the cart moves
	for (const i of active(g)) {
		const t = i.threat.find((x) => x.code === ROCK.wildRide)
		if (t) {
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Wild Ride! The Mine Cart moves…',
				options: [
					{ id: 'more', label: 'It moves 2 additional times' },
					{ id: 'hurt', label: 'Each investigator takes 1 direct damage and 1 direct horror' },
				],
				then: 'rockWildRide', data: { uid: t.uid, n, asked },
			}
			return
		}
	}
	// a switch may cancel the move or add one (group limit twice per phase)
	if (!asked && r.ref > 0 && r.switchUses < 2) {
		const ahead = facing(g)
		const safe = ahead?.l && aligned(g, at, r.cart.dir)
		const blocked = ahead?.l && r.attached.some((a) => a.code === ROCK.caveIn && a.loc === ahead.l!.id)
		const where = blocked ? 'into the Cave-In!' : safe ? `into ${ahead!.l!.revealed ? nameOf(ahead!.l!.code) : 'the Rail Tunnel ahead'}` : 'OFF THE RAILS — everyone is defeated!'
		g.prompt = {
			kind: 'choose', inv: g.lead,
			title: `The Mine Cart is about to move ${DIR_NAME[r.cart.dir]} ${where}`,
			text: `${n > 1 ? `${n} moves to go. ` : ''}Spend a switch? ${r.ref} on the scenario reference card · ${2 - r.switchUses} use${2 - r.switchUses === 1 ? '' : 's'} left this phase.`,
			options: [
				{ id: 'go', label: safe && !blocked ? 'Let it roll' : '⚠ Let it roll' },
				{ id: 'cancel', label: 'Spend a switch: cancel this move' },
				{ id: 'extra', label: 'Spend a switch: move an additional time' },
			],
			then: 'rockCartAnswer', data: n,
		}
		return
	}
	cartStep(g, n)
}
/** One move of the Mine Cart (n moves still to come, this one included). */
function cartStep(g: Game, n: number) {
	const r = g.rock!
	const at = loc(g, r.cart!.loc)!
	const d = r.cart!.dir
	const [dx, dy] = DIRS[d]
	const to = locAt(g, at.x + dx, at.y + dy)
	const cave = to && r.attached.find((a) => a.code === ROCK.caveIn && a.loc === to.id)
	if (cave) {
		say(g, 'The Mine Cart slams into the Cave-In!')
		const steps: Step[] = []
		for (const i of active(g)) {
			steps.push({ k: 'damage', inv: i.idx, dmg: 2, hor: 0, direct: false, src: 'Cave-In' })
			for (const a of r.allies.filter((a) => a.owner === i.idx)) steps.push({ k: 'rockHurtResident', code: a.code, d: 2, h: 0 })
		}
		return now(g, ...steps, { k: 'rockCart', n: n - 1 })
	}
	if (!to || !aligned(g, at, d)) {
		say(g, `The Mine Cart rolls ${DIR_NAME[d]} — and off the rails!`)
		return now(g, { k: 'rockCrash' })
	}
	r.cart!.loc = to.id
	for (const i of active(g)) {
		i.loc = to.id
		rockMoved(g, i)
	}
	for (const e of g.enemies) if (e.engaged != null) e.loc = to.id
	say(g, `The Mine Cart rattles ${DIR_NAME[d]} into ${to.revealed ? nameOf(to.code) : 'a Rail Tunnel'}.`)
	const steps: Step[] = []
	if (!to.revealed) steps.push({ k: 'revealLoc', loc: to.id })
	if (to.code === ROCK.exit) {
		g.steps = []
		return now(g, ...steps, { k: 'advanceAct' })
	}
	// it may turn 90 degrees to face a rail icon on its new location
	const icons = railsOf(g, to)
	let dirs = [d, ...TURNS[d]].filter((x) => icons.includes(x))
	if (!dirs.length) dirs = [OPP[d]]
	steps.push({ k: 'rockFace', dirs, title: `The Mine Cart enters ${to.revealed ? nameOf(to.code) : 'the tunnel'}: which way will it face?` })
	if (to.code === ROCK.warped) steps.push({ k: 'say', text: 'Warped Rail: the track spirals and the cart keeps going!' })
	steps.push({ k: 'rockCart', n: n - 1 + (to.code === ROCK.warped ? 1 : 0) })
	now(g, ...steps)
	engageAll(g)
}
function faceCart(g: Game, dirs: Dir[], title: string) {
	const r = g.rock!
	if (!r.cart || g.over) return
	if (dirs.length === 1) {
		r.cart.dir = dirs[0]
		return
	}
	const at = loc(g, r.cart.loc)!
	g.prompt = {
		kind: 'choose', inv: g.lead, title,
		text: 'The cart rolls the way it faces at the end of each enemy phase. Only rails that line up with the next tunnel are safe.',
		options: dirs.map((d) => {
			const next = aligned(g, at, d)
			const there = locAt(g, at.x + DIRS[d][0], at.y + DIRS[d][1])
			return { id: d, label: `Face ${DIR_NAME[d]}${next ? '' : there ? ' (rails don’t line up yet)' : ' (no tunnel there yet)'}` }
		}),
		then: 'rockFaced', data: { map: 'face' },
	}
}
function crash(g: Game) {
	const r = g.rock!
	r.cart = null
	for (const i of active(g)) {
		i.defeated = true
		i.physical++
		say(g, `${i.name} is thrown from the cart: defeated, 1 physical trauma.`)
	}
	g.steps = []
	later(g, { k: 'end', res: 'no_resolution' })
}

// ---------------------------------------------------------------- sliding and swapping
function shiftPick(g: Game, s: Step) {
	const i = g.invs[s.inv]
	const rail = !!s.rail
	const from = g.locs.filter((l) => {
		if (!canShift(g, l, rail)) return false
		if (s.only && !s.only.includes(l.id)) return false
		const slide = (s.mode === 'slide' || s.mode === 'either') && (!s.revealed || l.revealed) && slideTargets(g, l).length > 0
		const swap = (s.mode === 'swap' || s.mode === 'either') && swapTargets(g, l, rail).length > 0
		return slide || swap
	})
	if (!from.length) return say(g, 'There is nothing that can be moved.')
	g.prompt = {
		kind: 'choose', inv: i.idx, title: s.title, text: 'Tap a location on the map.',
		options: from.map((l) => ({ id: l.id, label: l.revealed ? nameOf(l.code) : `Rail Tunnel (column ${l.x})` })),
		then: 'rockShiftFrom', data: { map: 'shift', mode: s.mode, rail, revealed: !!s.revealed, title: s.title },
	}
}
function shiftTarget(g: Game, s: Step) {
	const d = s.data as { mode: string; rail: boolean; revealed: boolean; title: string }
	const l = loc(g, s.choice)
	if (!l) return
	const opts: Option[] = []
	if (d.mode === 'slide' || d.mode === 'either') for (const [x, y] of slideTargets(g, l)) opts.push({ id: spaceId(x, y), label: `Slide into the empty space (${x}, ${y})` })
	if (d.mode === 'swap' || d.mode === 'either') for (const b of swapTargets(g, l, d.rail)) opts.push({ id: b.id, label: `Swap with ${b.revealed ? nameOf(b.code) : 'the Rail Tunnel'}` })
	g.prompt = {
		kind: 'choose', inv: s.inv, title: `${nameOf(l.revealed ? l.code : ROCK.exit) && (l.revealed ? nameOf(l.code) : 'Rail Tunnel')}: ${d.mode === 'slide' ? 'slide it where?' : d.mode === 'swap' ? 'swap it with?' : 'slide it into an empty space, or swap it with a neighbour?'}`,
		text: 'Tap a highlighted space or location on the map.',
		options: opts, then: 'rockShiftTo', data: { map: 'shift', from: l.id, title: d.title },
	}
}
function shiftDo(g: Game, s: Step) {
	const a = loc(g, s.data.from)
	if (!a) return
	const id = s.choice as string
	if (id.startsWith('E:')) {
		const [x, y] = id.slice(2).split(',').map(Number)
		say(g, `${a.revealed ? nameOf(a.code) : 'A Rail Tunnel'} slides from (${a.x}, ${a.y}) to (${x}, ${y}).`)
		a.x = x
		a.y = y
		return
	}
	const b = loc(g, id)
	if (!b) return
	;[a.x, b.x] = [b.x, a.x]
	;[a.y, b.y] = [b.y, a.y]
	say(g, `${a.revealed ? nameOf(a.code) : 'A Rail Tunnel'} and ${b.revealed ? nameOf(b.code) : 'a Rail Tunnel'} swap places.`)
}

/** Burrowing Hybrid: the location the cart faces slides into an empty space, or else swaps with a neighbour. */
function hybrid(g: Game, i: Investigator) {
	const r = g.rock!
	if (!r.cart || g.act.stage !== 2) return
	const at = loc(g, r.cart.loc)!
	const t = aligned(g, at, r.cart.dir)
	if (!t || !canShift(g, t)) return
	say(g, 'The Burrowing Hybrid tunnels through the rock — the track ahead shifts!')
	const mode = slideTargets(g, t).length ? 'slide' : swapTargets(g, t).length ? 'swap' : null
	if (!mode) return
	now(g, { k: 'rockShiftFrom', inv: g.invs[g.lead] && !isOut(g.invs[g.lead]) ? g.lead : i.idx, choice: t.id, data: { mode, rail: false, revealed: false, title: 'Burrowing Hybrid' } })
}

// ---------------------------------------------------------------- residents
function hurtResident(g: Game, code: string, d: number, h: number) {
	const r = g.rock!
	const c = ENC[code] as ECardLike
	const cur = (r.hurt[code] ??= { d: 0, h: 0 })
	cur.d += d
	cur.h += h
	if ((c.hp != null && cur.d >= c.hp) || (c.san != null && cur.h >= c.san)) {
		r.allies = r.allies.filter((a) => a.code !== code)
		g.vale!.residents = g.vale!.residents.filter((x) => x.code !== code)
		g.setAside.push(code)
		delete r.hurt[code]
		const key = RESIDENT_KEY[code]
		if (key) g.vale!.rel[key] = Math.max(0, (g.vale!.rel[key] ?? 0) - 1)
		say(g, `${nameOf(code)} is defeated and set aside. Their Relationship Level decreases.`)
	}
}
type ECardLike = { hp?: number; san?: number }
function allyCheck(g: Game) {
	if (g.heath) remainsCheck(g)
	for (const i of g.invs)
		for (const c of [...i.play]) {
			const pc = PCARDS[c.code]
			if (pc && ((pc.hp && c.damage >= pc.hp) || (pc.san && c.horror >= pc.san))) {
				say(g, `${pc.name} is defeated.`)
				discardInPlay(g, i, c)
			}
		}
}

export function rockCodexClosed(g: Game, n: number) {
	const r = g.rock!
	if (n === 3) return r.used.includes('codex3b')
	if (n === 5) return r.used.includes('codex5')
	if (n === 2) return r.used.includes('codex2b')
	return true
}
function rockCodex(g: Game, i: Investigator, n: number) {
	const r = g.rock!
	const story = (id: string, title: string, code: string, text?: string) =>
		notice(g, { kind: 'notice', style: 'story', title, story: id, code, text: text ?? GUIDE.written_in_rock.story[id.replace('_story', '_effects')]?.text })
	if (n === 3) {
		if (!r.used.includes('codex3')) {
			r.used.push('codex3')
			story('take_simeon_story', 'Codex 3: Simeon Atwood', VALE.simeon, 'You take control of Simeon Atwood. You may trigger this codex again (his Parley).')
			g.vale!.residents = g.vale!.residents.filter((x) => x.code !== VALE.simeon)
			r.allies.push({ code: VALE.simeon, owner: i.idx })
			return say(g, `${i.name} pulls Simeon Atwood into the cart and takes control of him.`)
		}
		r.used.push('codex3b')
		story('simeon_switch_story', 'Codex 3: Simeon Atwood', VALE.simeon)
		return addRef(g, 2)
	}
	if (n === 5) {
		r.used.push('codex5')
		story('codex_5_story', 'Codex 5: River Hawthorne', VALE.river)
		g.vale!.residents = g.vale!.residents.filter((x) => x.code !== VALE.river)
		r.allies.push({ code: VALE.river, owner: i.idx })
		return say(g, `${i.name} takes control of River Hawthorne.`)
	}
}

// ---------------------------------------------------------------- encounter cards
function rockTreachery(g: Game, i: Investigator, code: string, surge: () => void): boolean {
	const r = g.rock!
	const l = loc(g, i.loc)
	const limitOne = () => {
		if (i.threat.some((t) => t.code === code)) {
			g.encDiscard.push(code)
			say(g, `${nameOf(code)}: limit 1 per investigator — it is discarded.`)
			return true
		}
		i.threat.push(threatCard(g, code, i.idx))
		return false
	}
	switch (code) {
		case ROCK.grasping:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'a', 3, 'treachery', 'Grasping Hands', { onFail: [{ k: 'rockByDamage', inv: i.idx, src: 'Grasping Hands' }] }))
			return true
		case ROCK.cryptChill:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 4, 'treachery', 'Crypt Chill', { onFail: [{ k: 'rockCryptChill', inv: i.idx }] }))
			return true
		case ROCK.fog:
			if (!l || r.attached.some((a) => a.code === ROCK.fog && a.loc === l.id)) {
				g.encDiscard.push(code)
				return true
			}
			r.attached.push({ uid: g.uid++, code, loc: l.id })
			say(g, `Obscuring Fog settles over ${nameOf(l.code)} (+2 shroud).`)
			return true
		case ROCK.chroma: {
			if (limitOne()) return true
			const t = i.threat[i.threat.length - 1]
			r.brilliance[t.uid] = 0
			return true
		}
		case ROCK.calcification:
			limitOne()
			return true
		case ROCK.empyrean: {
			g.encDiscard.push(code)
			const diff = 2 + (i.hand.length >= 5 ? 2 : 0)
			now(g, testStep(g, i, 'w', diff, 'treachery', 'Empyrean Brilliance', { onFail: [{ k: 'rockEmpyreanFail', inv: i.idx }] }))
			return true
		}
		case ROCK.gleam:
			limitOne()
			surge()
			return true
		case ROCK.caveIn: {
			const f = facing(g)
			if (!f?.l || r.attached.some((a) => a.code === ROCK.caveIn && a.loc === f.l!.id)) {
				g.encDiscard.push(code)
				surge()
				return true
			}
			r.attached.push({ uid: g.uid++, code, loc: f.l.id })
			say(g, `Cave-In! Rocks bury the track ahead at ${f.l.revealed ? nameOf(f.l.code) : 'the Rail Tunnel'}.`)
			return true
		}
		case ROCK.wildRide:
			now(g, testStep(g, i, 'a', 5, 'treachery', 'Wild Ride', { onWin: [{ k: 'rockToDiscard', code }], onFail: [{ k: 'rockWildRideIn', inv: i.idx }] }))
			return true
	}
	return false
}

/** Chroma Blight: each time you draw from your deck, 1 brilliance; at 6 a Crystal Parasite hatches. */
function chromaBlight(g: Game, i: Investigator) {
	const r = (g.rock ?? g.heath)!
	const t = i.threat.find((x) => x.code === ROCK.chroma)
	if (!t) return
	r.brilliance[t.uid] = (r.brilliance[t.uid] ?? 0) + 1
	say(g, `Chroma Blight glows brighter (${r.brilliance[t.uid]}/6).`)
	if (r.brilliance[t.uid] < 6) return
	i.threat = i.threat.filter((x) => x !== t)
	delete r.brilliance[t.uid]
	if (g.setAside.includes(ROCK.parasite)) {
		take(g.setAside, ROCK.parasite)
		say(g, 'The Chroma Blight hatches: a Crystal Parasite crawls out!')
		later(g, { k: 'spawnEngaged', code: ROCK.parasite, inv: i.idx })
	}
}
/** Captivating Gleam: with no cards in hand, take 5 horror and discard it. */
function gleamCheck(g: Game): boolean {
	if (g.test) return false
	for (const i of active(g)) {
		const t = i.threat.find((x) => x.code === ROCK.gleam)
		if (t && !i.hand.length) {
			i.threat = i.threat.filter((x) => x !== t)
			g.encDiscard.push(t.code)
			say(g, `Captivating Gleam: ${i.name} has nothing left to hold on to.`)
			now(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 5, direct: false, src: 'Captivating Gleam' })
			return true
		}
	}
	return false
}

function fogLifts(g: Game, l: Location) {
	const r = g.rock!
	const f = r.attached.find((a) => a.code === ROCK.fog && a.loc === l.id)
	if (!f) return
	r.attached = r.attached.filter((a) => a !== f)
	g.encDiscard.push(f.code)
	say(g, 'The Obscuring Fog lifts.')
}

function rockAfterAttack(g: Game, e: Enemy, i: Investigator) {
	const r = g.rock!
	if (e.code === ROCK.miner) {
		const steps: Step[] = []
		for (const x of active(g).filter((x) => x !== i && x.loc === i.loc)) steps.push({ k: 'damage', inv: x.idx, dmg: 1, hor: 0, direct: false, src: 'Frenzied Miner' })
		for (const a of r.allies.filter((a) => g.invs[a.owner].loc === i.loc)) steps.push({ k: 'rockHurtResident', code: a.code, d: 1, h: 0 })
		for (const res of residentAt(g, i.loc)) steps.push({ k: 'rockHurtResident', code: res.code, d: 1, h: 0 })
		later(g, ...steps)
	}
	if (e.code === ROCK.parasite && g.vale?.time !== 'night' && e.damage > 0) {
		e.damage = Math.max(0, e.damage - 2)
		say(g, 'The Crystal Parasite feeds and heals.')
	}
}

/** After a failed test: Retaliate enemies strike back; Iridescent Passage makes you discard. */
function rockFailed(g: Game, t: SkillTest): Step[] {
	const out: Step[] = []
	if (t.kind === 'fight' && typeof t.target === 'number') {
		const e = enemy(g, t.target)
		if (e && !e.exhausted && /\bRetaliate\b/.test(card(e.code).text ?? '')) {
			say(g, `${nameOf(e.code)} retaliates!`)
			if (e.engaged !== t.inv) out.push({ k: 'engageNow', enemy: e.uid, inv: t.inv })
			out.push({ k: 'attack', enemy: e.uid, inv: t.inv, exhaust: false })
		}
	}
	const l = loc(g, g.invs[t.inv].loc)
	if (t.kind === 'investigate' && l?.code === ROCK.iridescent) out.push({ k: 'rockDiscard', inv: t.inv, n: 1, random: false, src: 'Iridescent Passage', ask: true })
	return out
}

/** Scenario effects that make you discard from hand (the Prismatic Shard can turn them into draws). */
function handDiscard(g: Game, i: Investigator, n: number, random: boolean, src: string) {
	const r = g.rock!
	if (!i.hand.length) return
	if (r.shard.owner === i.idx && !r.shard.exhausted && r.shard.uses > 0) {
		g.prompt = {
			kind: 'choose', inv: i.idx, title: `${src}: discard ${n} card${n > 1 ? 's' : ''}${random ? ' at random' : ''}?`,
			options: [
				{ id: 'shard', label: `Prismatic Shard: draw ${n} instead (${r.shard.uses} brilliance)`, code: ROCK.shard },
				{ id: 'discard', label: 'Discard' },
			],
			then: 'rockShardAnswer', data: { n, random, src },
		}
		return
	}
	discardNow(g, i, n, random, src)
}
function discardNow(g: Game, i: Investigator, n: number, random: boolean, src: string) {
	const k = Math.min(n, i.hand.length)
	if (!k) return
	if (random) {
		for (let x = 0; x < k; x++) {
			const c = i.hand[pick(i.hand.length, rng(g))]
			discardFromHand(g, i, c)
			say(g, `${src}: ${i.name} discards ${nameOf(c.code)}.`)
		}
		return
	}
	g.prompt = { kind: 'pickHand', inv: i.idx, title: `${src}: choose and discard ${k} card${k > 1 ? 's' : ''}`, count: k, then: 'discardPicked' }
}

// ---------------------------------------------------------------- enemies hunt (Dangerous Ride: twice, through the rock)
function rockHunters(g: Game) {
	const act2 = g.act.stage === 2
	const near = (id: string) => (act2 ? gridNeighbours(g, loc(g, id)!).map((l) => l.id) : connected(g, id))
	const dist = (from: string) => {
		const d: Record<string, number> = { [from]: 0 }
		const q = [from]
		while (q.length) {
			const cur = q.shift()!
			for (const n of near(cur)) if (d[n] == null) (d[n] = d[cur] + 1), q.push(n)
		}
		return d
	}
	for (let pass = 0; pass < (act2 ? 2 : 1); pass++) {
		for (const e of g.enemies) {
			if (e.engaged != null || e.exhausted || !e.loc) continue
			if (!act2 && !/Hunter\./.test(card(e.code).text ?? '')) continue
			const d = dist(e.loc)
			const targets = active(g).filter((i) => i.loc && d[i.loc] != null).sort((a, b) => d[a.loc!] - d[b.loc!])
			if (!targets.length || d[targets[0].loc!] === 0) continue
			const back = dist(targets[0].loc!)
			const step = near(e.loc).sort((a, b) => (back[a] ?? 99) - (back[b] ?? 99))[0]
			if (step) {
				e.loc = step
				say(g, `${nameOf(e.code)} hunts toward ${targets[0].name}.`)
			}
		}
		engageAll(g)
	}
}

// ================================================================ The Twisted Hollow (The Feast of Hemlock Vale, Night 1)
// Searching the Western Woods for Bertie by night. The forest grows out of the Woods deck around every location that
// is revealed; enemies wait in the pursuit area; the Vale Lantern pushes back the Dark. Act 1: gather at a Lair with
// 3 clues each (the bear: codex Σ). Act 2: find the Twisted Hollow. Then Back to the Vale!: find Glimmering Meadow and
// resign there (R1) before the darkness reaches 6 (R2).
export const HOLLOW = {
	scenario: '10605',
	agendas: ['10606', '10609'],
	acts: ['10607a', '10608', '10609'],
	ursine: '10607b',
	lanternBoon: '10610a',
	lanternBoonOut: '10610b',
	lantern: '10611a',
	lanternOut: '10611b',
	meadow: '10612',
	glade: '10613',
	marsh: '10614',
	thicket: '10615',
	grove: '10616',
	clearing: '10617',
	path: '10618',
	corpse: '10619',
	den: '10620',
	hollow: '10621',
	shadows: '10622',
	fear: '10623',
	stolen: '10624',
	stalking: '10625',
	nightOne: '10675',
	swarm: '10676',
	poison: '10732',
	watcher: '10733',
	stag: '10734',
	bloom: '10735',
	thorns: '10736',
	wild: '10737',
	amanita: '10738',
	lichen: '10739',
	spores: '10740',
	rachel: '10693',
	judith: '10699',
	theo: '10700',
	bertie: '10701',
	rosa: '10702',
}
/** The Western Woods (Twisted Hollow and Glimmering Meadow are set aside at setup). */
const WOODS = [HOLLOW.glade, HOLLOW.glade, HOLLOW.marsh, HOLLOW.marsh, HOLLOW.thicket, HOLLOW.grove, HOLLOW.grove, HOLLOW.clearing, HOLLOW.path, HOLLOW.path, HOLLOW.path, HOLLOW.corpse, HOLLOW.den]
/** Locations with a "Forced – After you reveal" effect. */
const REVEAL_FORCED = [HOLLOW.glade, HOLLOW.marsh, HOLLOW.thicket, HOLLOW.grove, HOLLOW.clearing, HOLLOW.corpse, HOLLOW.den]
/** Act 2b's diagram, relative to the Twisted Hollow: 12 Western Woods for 1–2 investigators, 13 for 3–4. */
export const HOLLOW_DIAGRAM: Record<'small' | 'big', [number, number][]> = {
	small: [[-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [-1, 0], [1, 0], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 1]],
	big: [[0, -2], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [-1, 0], [1, 0], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 1]],
}
const AROUND: [number, number][] = [[0, -1], [0, 1], [-1, 0], [1, 0]]

export const isHollow = (g: Game) => g.scenario === 'the_twisted_hollow'
/** Ask once the windows already queued (stories, cards) have been read. */
const askStep = (p: Prompt): Step => ({ k: 'hollowAsk', p })
const ask = (g: Game, p: Prompt) => now(g, askStep(p))
/** Does this investigator control a resident (Rosa, Bertie, Judith, Theo)? */
export function controls(g: Game, i: Investigator, code: string) {
	return !!(g.hollow ?? g.house ?? g.night ?? g.final ?? g.eve)?.allies.some((a) => a.code === code && a.owner === i.idx)
}
/** Judith's extra action (fight only) / Theo's (move only), if not used yet this turn. */
export function bonusAction(g: Game, i: Investigator, kind: 'fight' | 'move') {
	const h = g.hollow ?? g.house ?? g.night ?? g.final ?? g.eve
	if (!h || (h.extra[i.idx] ?? []).includes(kind)) return false
	return controls(g, i, kind === 'fight' ? HOLLOW.judith : HOLLOW.theo)
}
/** Where the Vale Lantern is (its controller's location, or where it lies). */
export function lanternLoc(g: Game): string | null {
	const L = g.hollow?.lantern
	if (!L) return null
	return L.owner != null ? g.invs[L.owner].loc : L.loc
}
/** The lantern card as it lies now (side and version). */
export function lanternCode(g: Game) {
	const L = g.hollow!.lantern
	return L.boon ? (L.lit ? HOLLOW.lanternBoon : HOLLOW.lanternBoonOut) : L.lit ? HOLLOW.lantern : HOLLOW.lanternOut
}
/** Is this location Dark? (Every Western Woods location is; unrevealed ones count as Dark; the lit lantern lights its
 * location — and, with the Boon, each connecting location.) */
export function isDark(g: Game, l: Location) {
	if (!g.hollow) return false
	if (l.revealed && !hasTrait(l.code, 'dark')) return false
	const L = g.hollow.lantern
	const at = lanternLoc(g)
	if (!L.lit || !at) return true
	if (at === l.id) return false
	if (L.boon && connected(g, at).includes(l.id)) return false
	return true
}
const empty = (g: Game, l: Location) => !active(g).some((i) => i.loc === l.id) && !g.enemies.some((e) => e.loc === l.id)

function setupHollow(g: Game, s: Setup) {
	const sv = s.vale
	g.vale = { day: sv?.day ?? 1, time: 'night', codex: [], store: [], residents: [], rel: { ...(sv?.rel ?? {}) }, why: sv?.why, added: [...(sv?.added ?? [])], round: [] }
	for (const t of g.vale.added) g.bag.push(t)
	g.hollow = {
		dark: 1,
		woods: [],
		pursuit: [],
		lantern: { boon: true, lit: true, owner: null, loc: null, exhausted: false },
		allies: [],
		hurt: {},
		aside: [],
		attached: [],
		growth: {},
		used: [],
		notes: [],
		peeked: [],
		drew: [],
		extra: {},
		massive: [],
	}
	// residents: Theo and Judith wait in the woods if you're good friends; Bertie is lost; Dr. Marquez comes along
	if ((g.vale.rel.theo ?? 0) >= 2) g.hollow.aside.push(HOLLOW.theo)
	if ((g.vale.rel.judith ?? 0) >= 2) g.hollow.aside.push(HOLLOW.judith)
	g.hollow.aside.push(HOLLOW.bertie)
	g.setAside = [HOLLOW.hollow]
	// encounter deck: The First Day, The Twisted Hollow, The Forest, Myconids
	const enc: string[] = []
	for (const c of Object.values(ENC)) {
		if (!['the_first_day', 'the_twisted_hollow', 'the_forest', 'myconids'].includes(c.set)) continue
		if (!['enemy', 'treachery'].includes(c.type) || c.code === HOLLOW.ursine) continue
		for (let k = 0; k < c.qty; k++) enc.push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	// trauma: each investigator starts with damage and horror equal to their physical and mental trauma
	g.invs.forEach((i, k) => {
		const t = s.trauma?.[k]
		if (t) {
			i.damage = t.physical ?? 0
			i.horror = t.mental ?? 0
		}
		drawOpening(g, i)
	})
	say(g, 'Night One. The Twisted Hollow: the search for Bertie begins.')
	notice(g, { kind: 'notice', style: 'story', title: 'Intro', story: 'intro', code: HOLLOW.rachel })
	g.steps = [{ k: 'hollowAskIntro' }]
}

/** "Put locations from the top of the Woods deck into play above, below, to the left, and to the right." */
function woodsAround(g: Game, l: Location) {
	const h = g.hollow!
	let n = 0
	for (const [dx, dy] of AROUND) {
		if (!h.woods.length) break
		if (locAt(g, l.x + dx, l.y + dy)) continue
		addLoc(g, h.woods.shift()!, l.x + dx, l.y + dy)
		n++
	}
	if (n) say(g, `${n === 1 ? 'Another stretch' : `${n} more stretches`} of the Western Woods loom${n === 1 ? 's' : ''} out of the dark.`)
}
/** A location with no shared edges slides (straight up, down, left or right) until it is next to another. */
function compact(g: Game) {
	for (let pass = 0; pass < 40 && g.locs.length > 1; pass++) {
		const lonely = g.locs.find((l) => !gridNeighbours(g, l).length)
		if (!lonely) return
		let best: [number, number, number] | null = null
		for (const [dx, dy] of AROUND)
			for (let k = 1; k < 30; k++) {
				const x = lonely.x + dx * k
				const y = lonely.y + dy * k
				if (locAt(g, x, y)) break
				if (AROUND.some(([ax, ay]) => { const o = locAt(g, x + ax, y + ay); return !!o && o !== lonely })) {
					if (!best || k < best[2]) best = [x, y, k]
					break
				}
			}
		if (!best) return
		;[lonely.x, lonely.y] = [best[0], best[1]]
	}
}

function hollowShroud(g: Game, l: Location, s: number) {
	const dark = g.hollow!.dark
	if (l.code === HOLLOW.thicket) return s - dark
	if (l.code === HOLLOW.path) return dark
	if (l.code === HOLLOW.grove && !isDark(g, l)) return s + 2
	return s
}
function hollowSkill(g: Game, i: Investigator, s: Skill) {
	let v = 0
	if (controls(g, i, HOLLOW.rosa) && (s === 'i' || s === 'a')) v += 1
	// Cochleal Stag: -2 to all skills during the mythos phase at its location and each connecting location
	if (g.phase === 'mythos' && i.loc)
		for (const e of g.enemies.filter((e) => e.code === HOLLOW.stag && e.loc))
			if (e.loc === i.loc || connected(g, e.loc!).includes(i.loc)) v -= 2
	return v
}
/** Psychotropic Spores: the first time you draw from your deck each round, 1 direct horror. */
function spores(g: Game, i: Investigator) {
	const h = g.hollow!
	if (h.drew.includes(i.idx)) return
	h.drew.push(i.idx)
	if (i.threat.some((t) => t.code === HOLLOW.spores)) {
		say(g, `Psychotropic Spores: ${i.name}'s vision swims.`)
		later(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: true, src: 'Psychotropic Spores' })
	}
}
function thorns(g: Game, i: Investigator, from: string | null, to: string) {
	if (g.vale?.time !== 'night') return
	const n = g.hollow!.attached.filter((a) => a.code === HOLLOW.thorns && (a.loc === from || a.loc === to)).length
	if (!n) return
	say(g, `Wall of Thorns tears at ${i.name}.`)
	later(g, { k: 'damage', inv: i.idx, dmg: n, hor: 0, direct: false, src: 'Wall of Thorns' })
}

// ---------------------------------------------------------------- the pursuit area
function enterPlay(g: Game, e: Enemy) {
	g.enemies.push(e)
	if (e.code === HOLLOW.watcher) {
		e.doom += 1
		say(g, 'Forest Watcher: 1 doom is placed on it.')
	}
}
function toPursuit(g: Game, e: Enemy) {
	g.enemies = g.enemies.filter((x) => x !== e)
	e.engaged = null
	e.loc = null
	e.exhausted = false
	g.hollow!.pursuit.push(e)
}
const printedHp = (g: Game, e: Enemy) => (e.code === HOLLOW.stalking ? g.hollow!.dark : (card(e.code) as { hp?: number }).hp ?? 0)
/** The enemy in pursuit with the highest evade / fight / printed health (or the lowest fight). */
export function pursuitBest(g: Game, by: 'evade' | 'fight' | 'hp' | 'lowfight'): Enemy | undefined {
	const p = g.hollow?.pursuit ?? []
	const val = (e: Enemy) => (by === 'hp' ? printedHp(g, e) : enemyStat(g, e, by === 'evade' ? 'evade' : 'fight'))
	return [...p].sort((a, b) => (by === 'lowfight' ? val(a) - val(b) : val(b) - val(a)))[0]
}
function fromPursuit(g: Game, e: Enemy, at: string, engaged?: Investigator) {
	const h = g.hollow!
	h.pursuit = h.pursuit.filter((x) => x !== e)
	e.loc = at
	e.engaged = null
	e.exhausted = false
	enterPlay(g, e)
	say(g, `${nameOf(e.code)} emerges from the dark${engaged ? ` and engages ${engaged.name}` : ''}.`)
	notice(g, { kind: 'notice', style: 'card', title: nameOf(e.code), code: e.code, text: card(e.code).text })
	if (engaged && !isOut(engaged)) engage(g, e, engaged)
	else engageAll(g)
}
/** Nearest Dark location to an investigator (for The Hungering Forest). */
function nearestDark(g: Game, i: Investigator): string {
	const d = distances(g, i.loc!)
	const dark = g.locs.filter((l) => d[l.id] != null && isDark(g, l)).sort((a, b) => d[a.id] - d[b.id])
	return dark[0]?.id ?? i.loc!
}
/** Moonlit Clearing: while an enemy is moving, its location is connected to Moonlit Clearing. */
function hollowHunters(g: Game) {
	const h = g.hollow!
	const clearings = g.locs.filter((l) => l.revealed && l.code === HOLLOW.clearing).map((l) => l.id)
	const near = (id: string) => [...new Set([...connected(g, id), ...clearings.filter((c) => c !== id)])]
	const dist = (from: string) => {
		const d: Record<string, number> = { [from]: 0 }
		const q = [from]
		while (q.length) {
			const cur = q.shift()!
			for (const n of near(cur)) if (d[n] == null) (d[n] = d[cur] + 1), q.push(n)
		}
		return d
	}
	for (const e of g.enemies) {
		if (e.engaged != null || e.exhausted || !e.loc || massive(g, e)) continue
		if (!/\bHunter\b/.test(keyText(g, e.code))) continue
		let targets = active(g)
		// Prey — the investigator with the Vale Lantern only
		if (e.code === HOLLOW.stalking) targets = targets.filter((i) => h.lantern.owner === i.idx)
		const d = dist(e.loc)
		targets = targets.filter((i) => i.loc && d[i.loc] != null).sort((a, b) => d[a.loc!] - d[b.loc!])
		if (!targets.length || d[targets[0].loc!] === 0) continue
		const back = dist(targets[0].loc!)
		const step = near(e.loc).sort((a, b) => (back[a] ?? 99) - (back[b] ?? 99))[0]
		if (step) {
			e.loc = step
			say(g, `${nameOf(e.code)} stalks toward ${targets[0].name}.`)
		}
	}
	engageAll(g)
}
/** Elusive: after it attacks or is attacked, it disengages, slips to a connecting location (an empty one if able) and exhausts. */
function elusive(g: Game, e: Enemy, how = 'melts back into the trees') {
	if (!e.loc) return
	const opts = connected(g, e.loc).map((id) => loc(g, id)!).filter(Boolean)
	const quiet = opts.filter((l) => !active(g).some((i) => i.loc === l.id))
	const pool = quiet.length ? quiet : opts
	e.engaged = null
	e.exhausted = true
	if (pool.length) e.loc = pool[pick(pool.length, rng(g))].id
	say(g, `${nameOf(e.code)} ${how}.`)
}
function douse(g: Game, at: string | null, why: string) {
	const L = g.hollow!.lantern
	L.lit = false
	L.owner = null
	L.loc = at
	L.exhausted = false
	say(g, `${why}: the Vale Lantern goes out and falls${at ? ` at ${loc(g, at)?.revealed ? nameOf(loc(g, at)!.code) : 'the Western Woods'}` : ''}.`)
}
/** Taking the lantern in a group game takes a hand slot: discard a hand asset if both are full. */
function lanternHand(g: Game, i: Investigator) {
	if (players(g) < 2) return
	const hands = i.play.filter((c) => slotsOf(c.code).includes('hand'))
	const used = hands.reduce((n, c) => n + slotsOf(c.code).filter((s) => s === 'hand').length, 0)
	if (used + 1 <= (SLOT_LIMIT.hand ?? 2)) return
	g.prompt = {
		kind: 'choose', inv: i.idx, title: 'The Vale Lantern takes a hand slot: discard a hand asset',
		options: hands.filter((c) => !PCARDS[c.code]?.permanent).map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })),
		then: 'riptide',
	}
}
/** An investigator leaves the game (defeated or resigned): the lantern falls; residents with them leave play. */
function hollowGone(g: Game, i: Investigator) {
	const h = g.hollow!
	if (h.lantern.owner === i.idx) douse(g, i.loc, `${i.name} is gone`)
	if (controls(g, i, HOLLOW.bertie) && i.resigned) h.bertieOut = true
	for (const a of h.allies.filter((a) => a.owner === i.idx)) h.aside.push(a.code)
	h.allies = h.allies.filter((a) => a.owner !== i.idx)
}
function hollowHurt(g: Game, code: string, d: number, hh: number) {
	const h = g.hollow!
	const c = ENC[code] as ECardLike
	const cur = (h.hurt[code] ??= { d: 0, h: 0 })
	cur.d += d
	cur.h += hh
	if ((c.hp != null && cur.d >= c.hp) || (c.san != null && cur.h >= c.san)) {
		h.allies = h.allies.filter((a) => a.code !== code)
		h.aside.push(code)
		delete h.hurt[code]
		const key = RESIDENT_KEY[code]
		if (key) g.vale!.rel[key] = Math.max(0, (g.vale!.rel[key] ?? 0) - 1)
		say(g, `${nameOf(code)} is defeated and set aside${key ? '. Their Relationship Level decreases' : ''}.`)
	}
}

// ---------------------------------------------------------------- locations
function hollowRevealed(g: Game, l: Location, ignore: boolean, invIdx?: number, from?: string | null) {
	const h = g.hollow!
	h.peeked = h.peeked.filter((x) => x !== l.id)
	const i = invIdx != null ? g.invs[invIdx] : active(g).find((x) => x.loc === l.id)
	// agenda 1a, Deepening Dark: after a location is revealed, the woods grow around it
	const tail: Step[] = g.act.stage < 3 && g.agenda.stage === 1 ? [{ k: 'hollowAround', loc: l.id }] : []
	if (ignore || !i || isOut(i) || !REVEAL_FORCED.includes(l.code)) return now(g, ...tail)
	const L = h.lantern
	const owner = L.owner != null ? g.invs[L.owner] : null
	if (L.boon && L.lit && !L.exhausted && owner && !isOut(owner) && (owner === i || owner.loc === from)) {
		return now(
			g,
			askStep({
				kind: 'choose', inv: owner.idx, title: `Vale Lantern: exhaust it so ${i.name} ignores ${nameOf(l.code)}'s forced effect?`,
				text: strip(card(l.code).text),
				options: [
					{ id: 'ignore', label: 'Exhaust the lantern: ignore it', code: HOLLOW.lanternBoon },
					{ id: 'let', label: 'Let it happen', code: l.code },
				],
				then: 'hollowLanternIgnore', data: { loc: l.id, who: i.idx },
			}),
			...tail,
		)
	}
	now(g, { k: 'hollowForced', loc: l.id, inv: i.idx }, ...tail)
}
const strip = (t?: string) => (t ?? '').replace(/<[^>]+>/g, '').replace(/\[\[([^\]]+)\]\]/g, '$1')

function hollowForced(g: Game, l: Location, i: Investigator) {
	const x = g.hollow!.dark
	switch (l.code) {
		case HOLLOW.glade: {
			const e = pursuitBest(g, 'lowfight')
			if (e) fromPursuit(g, e, l.id)
			return
		}
		case HOLLOW.marsh: {
			const allies = [...i.play.filter((c) => hasTrait(c.code, 'ally')).map((c) => nameOf(c.code)), ...g.hollow!.allies.filter((a) => a.owner === i.idx && hasTrait(a.code, 'ally')).map((a) => nameOf(a.code))]
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Poisoned Marsh: the fumes burn…',
				options: [
					{ id: 'direct', label: 'Take 1 direct damage' },
					{ id: 'allies', label: `Deal 1 damage to each Ally you control${allies.length ? ` (${allies.join(', ')})` : ''}`, disabled: !allies.length },
				],
				then: 'hollowMarsh',
			}
			return
		}
		case HOLLOW.thicket:
			return now(g, testStep(g, i, 'a', x, 'treachery', 'Fecund Thicket', { onFail: [{ k: 'hollowSpawnBest', by: 'hp', loc: l.id, inv: i.idx }] }))
		case HOLLOW.grove:
			return now(g, testStep(g, i, 'i', x, 'treachery', 'Mushroom Grove', { onFail: [{ k: 'hollowPursuitAttack', by: 'evade', inv: i.idx }] }))
		case HOLLOW.clearing:
			return now(g, testStep(g, i, 'w', x, 'treachery', 'Moonlit Clearing', { onFail: [{ k: 'hollowSpawnBest', by: 'fight', loc: l.id, inv: i.idx }] }))
		case HOLLOW.corpse:
			return now(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Corpse Grove' })
		case HOLLOW.den: {
			const e = pursuitBest(g, 'fight')
			if (e) return fromPursuit(g, e, l.id, i)
			say(g, 'Bear Den: nothing is in pursuit — something else stirs.')
			return drawEncounter(g, i)
		}
	}
}

export function hollowLocAbilities(g: Game, i: Investigator, l: Location) {
	const h = g.hollow!
	const L = h.lantern
	const out: { what: string; label: string; action: boolean; code?: string }[] = []
	const adj = connected(g, l.id).map((id) => loc(g, id)!)
	if (l.code === HOLLOW.meadow) {
		out.push({ what: 'resign', label: 'Resign. “I’m sure Bertie’s fine!”', action: true, code: HOLLOW.meadow })
		if (!h.used.includes('meadow@round') && i.horror > 0) out.push({ what: 'meadowHeal', label: 'Heal 1 horror (once per round)', action: true, code: HOLLOW.meadow })
	}
	if (!L.lit && lanternLoc(g) === l.id)
		out.push({ what: 'lanternTake', label: 'Take the Vale Lantern and light it', action: L.boon, code: lanternCode(g) })
	if (!L.boon && L.lit && L.owner === i.idx && !L.exhausted && adj.length)
		out.push({ what: 'lanternLook', label: 'Exhaust the Vale Lantern: look at a connecting location; you may move there, ignoring its forced effects', action: true, code: HOLLOW.lantern })
	if (g.act.stage === 2 && i.clues >= 1 && adj.some((x) => !x.revealed && !h.peeked.includes(x.id)))
		out.push({ what: 'actPeek', label: 'Spend 1 clue: look at the revealed side of an adjacent location', action: false, code: HOLLOW.acts[1] })
	if (g.act.stage === 3 && adj.length) {
		if (L.owner === i.idx && L.lit && !L.exhausted) out.push({ what: 'vtvLantern', label: 'Exhaust the Vale Lantern: look at an adjacent location; you may move there', action: false, code: HOLLOW.acts[2] })
		const pi = players(g)
		if (active(g).reduce((n, x) => n + x.clues, 0) >= pi) out.push({ what: 'vtvClues', label: `Spend ${pi} clue${pi > 1 ? 's' : ''} as a group: look at an adjacent location; you may move there`, action: false, code: HOLLOW.acts[2] })
	}
	if (controls(g, i, HOLLOW.bertie) && !h.used.includes('bertie@round'))
		out.push({ what: 'bertie', label: 'Bertie: take 1 damage or 1 horror and exhaust him — Parley: draw 1 card (codex Ω)', action: false, code: HOLLOW.bertie })
	return out
}

function hollowLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const h = g.hollow!
	const L = h.lantern
	switch (what) {
		case 'resign': {
			i.resigned = true
			for (const e of g.enemies) if (e.engaged === i.idx) e.engaged = null
			say(g, `${i.name} resigns at Glimmering Meadow.${controls(g, i, HOLLOW.bertie) ? ' Bertie comes with them.' : ''}`)
			hollowGone(g, i)
			if (i.idx === g.lead && active(g).length) g.lead = active(g)[0].idx
			if (!active(g).length) {
				g.steps = []
				return later(g, { k: 'end', res: hollowOutcome(g) })
			}
			return now(g, { k: 'endTurn', inv: i.idx })
		}
		case 'meadowHeal':
			h.used.push('meadow@round')
			i.horror = Math.max(0, i.horror - 1)
			return say(g, `${i.name} rests among the glowing flowers and heals 1 horror.`)
		case 'lanternTake':
			L.owner = i.idx
			L.loc = null
			L.lit = true
			say(g, `${i.name} takes the Vale Lantern and lights it.`)
			return lanternHand(g, i)
		case 'lanternLook':
			L.exhausted = true
			return now(g, { k: 'hollowPeek', inv: i.idx, mode: 'ignore', title: 'Vale Lantern: look at a connecting location' })
		case 'actPeek':
			i.clues -= 1
			return now(g, { k: 'hollowPeek', inv: i.idx, mode: 'look', title: 'Where’s Bertie?: look at an adjacent location' })
		case 'vtvLantern':
			L.exhausted = true
			return now(g, { k: 'hollowPeek', inv: i.idx, mode: 'move', title: 'Back to the Vale!: look at an adjacent location' })
		case 'vtvClues': {
			let need = players(g)
			for (const x of [i, ...active(g).filter((x) => x !== i)]) {
				const k = Math.min(need, x.clues)
				x.clues -= k
				need -= k
			}
			return now(g, { k: 'hollowPeek', inv: i.idx, mode: 'move', title: 'Back to the Vale!: look at an adjacent location' })
		}
		case 'bertie':
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Bertie Musgrave: take 1 damage or 1 horror to parley',
				options: [
					{ id: 'damage', label: 'Take 1 damage' },
					{ id: 'horror', label: 'Take 1 horror' },
				],
				then: 'hollowBertie',
			}
			return
	}
}

function hollowDiscovered(g: Game, i: Investigator, l: Location) {
	const h = g.hollow!
	// Black Amanita: after you discover a clue at its location or a connecting one, if it is ready
	for (const e of g.enemies.filter((e) => e.code === HOLLOW.amanita && !e.exhausted && e.loc))
		if (e.loc === l.id || connected(g, e.loc!).includes(l.id)) {
			say(g, 'Black Amanita releases a cloud of spores.')
			now(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: true, src: 'Black Amanita' })
		}
	if (l.code === HOLLOW.path && connected(g, l.id).length) later(g, { k: 'hollowPeek', inv: i.idx, mode: 'move', optional: true, title: 'Crooked Path: look at a connecting location (you may move there)' })
	if (l.clues === 0 && controls(g, i, HOLLOW.rosa) && !h.used.includes('theta')) later(g, { k: 'hollowThetaAsk', inv: i.idx })
}

// ---------------------------------------------------------------- chaos tokens
function hollowToken(g: Game, tok: string, i: Investigator, hard: boolean): { v: number; note: string; auto?: boolean } {
	const x = g.hollow!.dark
	switch (tok) {
		case 'skull':
			return { v: -(hard ? 2 * x : x), note: `-X: X is ${hard ? 'twice ' : ''}the current darkness level (${x}).` }
		case 'cultist':
			return hard ? { v: -3, note: 'If you succeed, heal 1 damage from your investigator.' } : { v: -1, note: 'Heal 1 damage from your investigator.' }
		case 'tablet':
			return hard ? { v: -4, note: 'The enemy in pursuit with the highest evade spawns at your location.' } : { v: -3, note: 'If you fail, the enemy in pursuit with the highest evade spawns at your location.' }
		case 'elder_thing':
			return hard ? { v: -5, note: 'Take 1 horror.' } : { v: -4, note: 'If you fail, take 1 horror.' }
		case 'auto_fail':
			return { v: 0, note: 'Auto-fail token: skill counts as 0.', auto: true }
		case 'elder_sign': {
			const es = elderSign(i.code)
			return { v: es.n, note: `Elder sign: ${es.text}` }
		}
	}
	return { v: Number(tok), note: '' }
}
function hollowTokenAfter(g: Game, tok: string, success: boolean, hard: boolean, i: Investigator): Step[] {
	if (tok === 'cultist' && (!hard || success)) return [{ k: 'hollowHeal', inv: i.idx, dmg: 1 }]
	if (tok === 'tablet' && (hard || !success)) return [{ k: 'hollowSpawnBest', by: 'evade', inv: i.idx }]
	if (tok === 'elder_thing' && (hard || !success)) return [{ k: 'tokenDamage', inv: i.idx, hor: 1 }]
	return []
}

/** After a test: Retaliate, Alert, Elusive, Corpse Grove. */
function hollowTestDone(g: Game, t: SkillTest): Step[] {
	const out: Step[] = []
	if ((t.kind === 'fight' || t.kind === 'evade') && typeof t.target === 'number') {
		const e = enemy(g, t.target)
		if (e) {
			const txt = keyText(g, e.code)
			if (t.kind === 'fight' && !t.success && !e.exhausted && /\bRetaliate\b/.test(txt)) {
				say(g, `${nameOf(e.code)} retaliates!`)
				out.push({ k: 'attack', enemy: e.uid, inv: t.inv, exhaust: false, force: true })
			}
			if (t.kind === 'evade' && !t.success && /\bAlert\b/.test(txt)) {
				say(g, `${nameOf(e.code)} is alert — it lashes out!`)
				out.push({ k: 'attack', enemy: e.uid, inv: t.inv, exhaust: false, force: true })
			}
			if (t.kind === 'fight' && !e.exhausted && /\bElusive\b/.test(txt)) out.push({ k: 'hollowElusive', enemy: e.uid })
		}
	}
	if (t.kind === 'investigate' && t.success && loc(g, g.invs[t.inv].loc)?.code === HOLLOW.corpse)
		out.push({ k: 'damage', inv: t.inv, dmg: 0, hor: 1, direct: false, src: 'Corpse Grove' })
	return out
}

/** Ursine Hybrid: when it would be defeated during act 2, it heals and retreats into pursuit. */
function hollowDefeat(g: Game, e: Enemy): boolean {
	if (e.code === HOLLOW.ursine && g.act.stage === 2) {
		e.damage = 0
		toPursuit(g, e)
		say(g, 'The Ursine Hybrid crashes away into the dark, wounded but alive — it is in pursuit.')
		return true
	}
	delete g.hollow!.growth[e.uid]
	return false
}

// ---------------------------------------------------------------- encounter cards
function hollowEnemyDrawn(g: Game, i: Investigator, code: string) {
	if (code === HOLLOW.watcher) {
		const free = g.locs.filter((l) => empty(g, l))
		const opts = free.length ? free : g.locs
		if (opts.length === 1) return now(g, { k: 'hollowWatcherAt', inv: i.idx, choice: opts[0].id })
		return ask(g, {
			kind: 'choose', inv: i.idx, title: 'Forest Watcher: choose where it spawns (an empty location)',
			options: opts.map((l) => ({ id: l.id, label: l.revealed ? nameOf(l.code) : 'Western Woods', code: l.code, back: !l.revealed })),
			then: 'hollowWatcherAt',
		})
	}
	// act 1, Desperate Search: enemies without spawn instructions go to the pursuit area
	if (g.act.stage === 1) {
		g.hollow!.pursuit.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: null, keys: [] })
		return say(g, `${nameOf(code)} slinks into the trees: it is in pursuit.`)
	}
	spawnEngaged(g, code, i)
}
function nearestFrom(g: Game, from: string, ids: string[]) {
	const d = distances(g, from)
	return ids.filter((x) => d[x] != null).sort((a, b) => d[a] - d[b])[0]
}

function hollowTreachery(g: Game, i: Investigator, code: string, surge: () => void): boolean {
	const h = g.hollow!
	const l = loc(g, i.loc)
	const dark = !!l && isDark(g, l)
	void surge
	switch (code) {
		case HOLLOW.swarm:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'a', 3, 'treachery', 'Swarm', { onFail: [{ k: 'hollowSwarm', inv: i.idx }] }))
			return true
		case HOLLOW.shadows:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 3 + (dark ? 2 : 0), 'treachery', `Deep Shadows${dark ? ' (Dark: +2)' : ''}`, { onFail: [{ k: 'hollowShadows', inv: i.idx }] }))
			return true
		case HOLLOW.fear:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'a', 3 + (dark ? 2 : 0), 'treachery', `Lurking Fear${dark ? ' (Dark: +2)' : ''}`, { onFail: [{ k: 'hollowFear', inv: i.idx }] }))
			return true
		case HOLLOW.stolen:
			g.encDiscard.push(code)
			ask(g, {
				kind: 'choose', inv: i.idx, title: 'Stolen Light: you must either…',
				options: [
					{ id: 'doom', label: 'Place 1 doom on the current agenda (it can advance)' },
					{ id: 'lantern', label: 'The Vale Lantern goes out, at the empty location farthest from everyone', code: lanternCode(g), disabled: !h.lantern.lit },
				],
				then: 'hollowStolen',
			})
			return true
		case HOLLOW.bloom: {
			g.encDiscard.push(code)
			const flora = g.enemies.filter((e) => hasTrait(e.code, 'flora') && e.loc)
			const near = nearestFrom(g, i.loc!, [...new Set(flora.map((e) => e.loc!))])
			const e = flora.find((x) => x.loc === near)
			if (e && e.damage > 0) {
				say(g, `Bloom: ${nameOf(e.code)} heals ${e.damage} damage.`)
				e.damage = 0
				return true
			}
			for (let k = 0; k < 60; k++) {
				if (!g.encDeck.length) {
					if (!g.encDiscard.length) return true
					g.encDeck = shuffle(g.encDiscard, rng(g))
					g.encDiscard = []
				}
				const c = g.encDeck.shift()!
				if (hasTrait(c, 'flora')) {
					say(g, `Bloom: the forest sprouts ${nameOf(c)}.`)
					now(g, { k: 'revealEnc', inv: i.idx, code: c })
					return true
				}
				g.encDiscard.push(c)
			}
			return true
		}
		case HOLLOW.thorns: {
			const free = g.locs.filter((x) => !h.attached.some((a) => a.code === HOLLOW.thorns && a.loc === x.id)).map((x) => x.id)
			const at = nearestFrom(g, i.loc!, free)
			if (!at) {
				g.encDiscard.push(code)
				return true
			}
			h.attached.push({ uid: g.uid++, code, loc: at })
			say(g, `A Wall of Thorns grows across ${loc(g, at)!.revealed ? nameOf(loc(g, at)!.code) : 'the Western Woods'}.`)
			return true
		}
		case HOLLOW.wild:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'a', 3, 'treachery', 'Call of the Wild', { onFail: [{ k: 'hollowWild', inv: i.idx }] }))
			return true
		case HOLLOW.spores:
			if (i.threat.some((t) => t.code === code)) {
				g.encDiscard.push(code)
				say(g, 'Psychotropic Spores: limit 1 per investigator — it is discarded.')
				return true
			}
			i.threat.push(threatCard(g, code, i.idx))
			return true
	}
	return false
}

// ---------------------------------------------------------------- agenda and act
function hollowAgenda(g: Game) {
	const h = g.hollow!
	const a = agendaCard(g)
	say(g, `The agenda advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	h.dark++
	say(g, `The darkness deepens (darkness level ${h.dark}).`)
	g.agenda.doom = 0
	for (const e of g.enemies) e.doom = 0
	for (const l of g.locs) l.doom = 0
	for (const i of g.invs) for (const c of [...i.play, ...i.threat]) c.doom = 0
	if (h.dark >= 6) {
		g.steps = []
		for (const i of active(g)) {
			i.defeated = true
			i.physical++
			say(g, `${i.name} is lost in the night and suffers 1 physical trauma.`)
			hollowGone(g, i)
		}
		return later(g, { k: 'end', res: g.agenda.stage === 2 ? 'R2' : 'no_resolution' })
	}
	if (g.agenda.stage === 1) return now(g, { k: 'hollowGather' })
	// The Hungering Forest: each player spawns an enemy from pursuit at the nearest Dark location
	now(g, ...rotate(g).map((i) => ({ k: 'hollowHunger', inv: i.idx })))
}

/** Gathering Darkness: the forest shifts around the investigators. */
function gather(g: Game) {
	const h = g.hollow!
	for (const e of [...g.enemies]) {
		const l = loc(g, e.loc)
		if (!l || !isDark(g, l) || e.engaged != null) continue
		if (massive(g, e) && active(g).some((i) => i.loc === l.id)) continue
		toPursuit(g, e)
		say(g, `${nameOf(e.code)} withdraws into the dark (in pursuit).`)
	}
	const gone = g.locs.filter((l) => !l.revealed && isDark(g, l) && empty(g, l))
	const stay = g.locs.filter((l) => !gone.includes(l))
	if (h.lantern.loc && gone.some((l) => l.id === h.lantern.loc) && stay.length) {
		const from = loc(g, h.lantern.loc)!
		h.lantern.loc = [...stay].sort((a, b) => Math.abs(a.x - from.x) + Math.abs(a.y - from.y) - (Math.abs(b.x - from.x) + Math.abs(b.y - from.y)))[0].id
	}
	const ids = gone.map((l) => l.id)
	for (const a of h.attached.filter((a) => ids.includes(a.loc))) g.encDiscard.push(a.code)
	h.attached = h.attached.filter((a) => !ids.includes(a.loc))
	h.peeked = h.peeked.filter((x) => !ids.includes(x))
	g.locs = stay
	const top2 = h.woods.splice(0, 2)
	h.woods = [...shuffle([...gone.map((l) => l.code), ...top2], rng(g)), ...h.woods]
	let flipped = 0
	for (const l of g.locs)
		if (l.revealed && isDark(g, l) && empty(g, l)) {
			l.revealed = false
			l.clues = 0
			l.doom = 0
			flipped++
		}
	say(g, `The forest shifts: ${gone.length} unexplored stretch${gone.length === 1 ? '' : 'es'} sink back into the Woods deck, ${flipped} empty clearing${flipped === 1 ? '' : 's'} go${flipped === 1 ? 'es' : ''} dark again.`)
	compact(g)
	for (const l of [...g.locs]) if (active(g).some((i) => i.loc === l.id)) woodsAround(g, l)
	const owner = h.lantern.owner != null ? g.invs[h.lantern.owner] : null
	if (owner && !isOut(owner))
		now(g, testStep(g, owner, 'w', h.dark, 'treachery', 'Gathering Darkness: the lantern flickers', { onFail: [{ k: 'hollowLanternFail', inv: owner.idx }] }))
}

function hollowAct(g: Game) {
	const h = g.hollow!
	const spend = (n: number) => {
		for (const x of active(g)) {
			const k = Math.min(n, x.clues)
			x.clues -= k
			n -= k
		}
	}
	if (g.act.stage === 1) {
		spend(actClues(g))
		const a = actCard(g)
		say(g, `The act advances: ${a.name} — something enormous is coming.`)
		notice(g, { kind: 'notice', style: 'card', title: nameOf(HOLLOW.ursine), code: HOLLOW.ursine, text: card(HOLLOW.ursine).text })
		h.used.push('sigma')
		const opts = active(g)
		if (opts.length === 1) return now(g, { k: 'hollowBear', choice: String(opts[0].idx) })
		return ask(g, {
			kind: 'choose', inv: g.lead, title: 'Codex Σ: choose the bravest investigator to read on',
			options: opts.map((x) => ({ id: String(x.idx), label: x.name, code: x.code })),
			then: 'hollowBear',
		})
	}
	if (g.act.stage === 2) {
		spend(2 * players(g))
		const a = actCard(g)
		say(g, `The act advances: ${a.backName}.`)
		notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: (a as { backFlavor?: string }).backFlavor })
		h.aside = h.aside.filter((c) => c !== HOLLOW.bertie)
		const opts = active(g)
		if (opts.length === 1) return now(g, { k: 'hollowBertieTo', choice: String(opts[0].idx) })
		ask(g, {
			kind: 'choose', inv: g.lead, title: 'Out of the Frying Pan…: who takes Bertie Musgrave under their control?',
			options: opts.map((x) => ({ id: String(x.idx), label: x.name, code: x.code })),
			then: 'hollowBertieTo',
		})
	}
}

/** Act 2b: the woods are laid out again around the Twisted Hollow (the campaign guide's diagram). */
function relayout(g: Game) {
	const h = g.hollow!
	const th = g.locs.find((l) => l.code === HOLLOW.hollow)!
	for (const e of [...g.enemies]) if (e.engaged == null && !(massive(g, e) && active(g).some((i) => i.loc === e.loc))) toPursuit(g, e)
	const gone = g.locs.filter((l) => l !== th)
	const ids = gone.map((l) => l.id)
	for (const a of h.attached.filter((a) => ids.includes(a.loc))) g.encDiscard.push(a.code)
	h.attached = h.attached.filter((a) => !ids.includes(a.loc))
	if (h.lantern.loc && ids.includes(h.lantern.loc)) h.lantern.loc = th.id
	h.peeked = []
	g.locs = [th]
	h.woods = shuffle([...gone.map((l) => l.code), ...h.woods], rng(g))
	for (const [dx, dy] of HOLLOW_DIAGRAM[players(g) <= 2 ? 'small' : 'big']) {
		if (!h.woods.length) break
		addLoc(g, h.woods.shift()!, th.x + dx, th.y + dy)
	}
	for (const i of active(g)) i.loc = th.id
	for (const e of g.enemies) if (e.loc && !g.locs.some((l) => l.id === e.loc)) e.loc = th.id
	say(g, 'The woods close in around the Twisted Hollow.')
	// the bear: wherever it is, it heals and comes for you
	let bear = g.enemies.find((e) => e.code === HOLLOW.ursine) ?? h.pursuit.find((e) => e.code === HOLLOW.ursine)
	if (bear) {
		g.enemies = g.enemies.filter((e) => e !== bear)
		h.pursuit = h.pursuit.filter((e) => e !== bear)
	} else if (!g.victory.includes(HOLLOW.ursine)) bear = { uid: g.uid++, code: HOLLOW.ursine, damage: 0, doom: 0, exhausted: false, engaged: null, loc: null, keys: [] }
	if (bear) {
		bear.damage = 0
		bear.engaged = null
		bear.exhausted = false
		bear.loc = th.id
		enterPlay(g, bear)
		say(g, 'The Ursine Hybrid, healed and furious, bursts into the Twisted Hollow!')
		engageAll(g)
	}
	g.act.stage = 3
	g.agenda.stage = 2
	const v = ENC[HOLLOW.agendas[1]]
	notice(g, { kind: 'notice', style: 'card', title: v.name, code: v.code, text: v.text })
}

/** Resolution when nobody is left: R1 if, during Back to the Vale!, the undefeated investigators resigned. */
function hollowOutcome(g: Game) {
	return g.act.stage === 3 && g.invs.some((i) => i.resigned) ? 'R1' : 'no_resolution'
}

function hollowEnding(g: Game, res: string) {
	const h = g.hollow!
	const log: string[] = []
	const flags: string[] = []
	let bonus = 0
	for (const n of h.notes) {
		const text: Record<string, string> = {
			mother_rachel_showed_the_way: 'Mother Rachel showed the way.',
			lost_the_path: 'The investigators lost the path.',
			judith_saved_your_ass: 'In Judith Park’s Notes: Judith saved your ass.',
			theo_distracted_the_bear: 'In Theo Peters’ Notes: Theo distracted the bear.',
			mother_rachel_intervened: 'In Mother Rachel’s Notes: Mother Rachel intervened.',
		}
		if (text[n]) log.push(text[n])
		flags.push(n)
	}
	if (res === 'R1') {
		log.push('Bertie was rescued.')
		flags.push('bertie_was_rescued')
	} else {
		log.push('Bertie was lost in the woods.')
		flags.push('bertie_was_lost_in_the_woods')
	}
	bonus += 1
	log.push('Each investigator earns 1 bonus experience as they gain insight into Hemlock Isle’s unique ecosystem.')
	if (h.bertieOut) {
		bonus += 1
		log.push('An investigator resigned with Bertie Musgrave: each investigator earns 1 additional experience.')
	}
	if (g.victory.includes(HOLLOW.ursine)) {
		log.push('The bear was wounded.')
		flags.push('the_bear_was_wounded')
	}
	log.push('Areas surveyed: Western Woods.')
	g.over = { resolution: res, xp: 0, trauma: {}, bonusXp: bonus, log: [...log, ...flags.map((f) => '#' + f)] }
	g.prompt = null
	g.steps = []
	return res
}

// ---------------------------------------------------------------- the scenario's steps
function hollowStep(g: Game, s: Step) {
	const h = g.hollow!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	const story = (id: string, title: string, code?: string, text?: string) => notice(g, { kind: 'notice', style: 'story', title, story: id, code, text })
	switch (s.k) {
		case 'hollowAsk':
			g.prompt = s.p
			return
		case 'hollowAskIntro':
			g.prompt = {
				kind: 'choose', inv: g.lead, title: 'Mother Rachel: “Is there something I can help you find?”',
				text: 'Your answer decides which Vale Lantern lights your way, and adds a token to the chaos bag for the rest of the campaign.',
				options: [
					{ id: 'truth', label: 'Tell the truth.', code: HOLLOW.rachel },
					{ id: 'lie', label: 'Lie to her.', code: HOLLOW.rosa },
				],
				then: 'hollowIntro',
			}
			return
		case 'hollowIntro': {
			const truth = s.choice === 'truth'
			const tok = truth ? 'cultist' : 'elder_thing'
			h.notes.push(truth ? 'mother_rachel_showed_the_way' : 'lost_the_path')
			h.lantern.boon = truth
			g.vale!.added.push(tok)
			g.bag.push(tok)
			say(g, `${truth ? 'Mother Rachel showed the way' : 'The investigators lost the path'}. 1 ${tok.replace('_', ' ')} token is added to the chaos bag for the rest of the campaign.`)
			story(truth ? 'intro_2' : 'intro_3', truth ? 'The truth' : 'A paper-thin story', truth ? HOLLOW.lanternBoon : HOLLOW.lantern, `Add 1 ${tok.replace('_', ' ')} token to the chaos bag for the remainder of the campaign.`)
			notice(g, { kind: 'notice', style: 'card', title: 'Night One', code: HOLLOW.nightOne, back: true, text: ENC[HOLLOW.nightOne]?.back })
			// the woods: 2 (1–2 investigators) or 1 (3–4) Western Woods are removed from the game
			const woods = shuffle(WOODS, rng(g)).slice(players(g) <= 2 ? 2 : 1)
			let start: Location
			if (truth) {
				start = addLoc(g, HOLLOW.meadow, 0, 0)
				h.woods = woods
			} else {
				start = addLoc(g, woods[0], 0, 0)
				h.woods = shuffle([...woods.slice(1), HOLLOW.meadow], rng(g))
			}
			start.revealed = true
			start.clues = clueValue(g, start.code)
			for (const x of g.invs) x.loc = start.id
			woodsAround(g, start)
			later(g, { k: 'hollowGive', what: 'lantern' }, { k: 'hollowGive', what: 'rosa' })
			g.invs.forEach((x) => later(g, { k: 'mulligan', inv: x.idx }))
			later(g, { k: 'phase', p: 'investigation' })
			return
		}
		case 'hollowGive': {
			const name = s.what === 'lantern' ? 'the Vale Lantern' : 'Dr. Rosa Marquez'
			if (players(g) === 1) return now(g, { k: 'hollowGiven', what: s.what, choice: '0' })
			g.prompt = {
				kind: 'choose', inv: g.lead, title: `Who takes ${name}?`,
				text: s.what === 'lantern' ? 'The lantern lights its location (with the Boon, each connecting location too) and takes a hand slot.' : 'Dr. Marquez gives +1 intellect and +1 agility, and does not take up an ally slot.',
				options: g.invs.map((x) => ({ id: String(x.idx), label: x.name, code: x.code })),
				then: 'hollowGiven', data: s.what,
			}
			return
		}
		case 'hollowGiven': {
			const what = s.what ?? s.data
			const x = g.invs[Number(s.choice)]
			if (what === 'lantern') {
				h.lantern.owner = x.idx
				h.lantern.lit = true
				say(g, `${x.name} carries the Vale Lantern${h.lantern.boon ? ' (Beacon of Hope)' : ' (A Faint Hope)'}.`)
				return lanternHand(g, x)
			}
			h.allies.push({ code: HOLLOW.rosa, owner: x.idx })
			return say(g, `Dr. Rosa Marquez goes with ${x.name}.`)
		}
		case 'hollowAround': {
			const l = loc(g, s.loc)
			if (l) woodsAround(g, l)
			return
		}
		case 'hollowLanternIgnore': {
			const d = s.data as { loc: string; who: number }
			if (s.choice === 'ignore') {
				h.lantern.exhausted = true
				return say(g, `The Vale Lantern blazes: ${g.invs[d.who].name} ignores ${nameOf(loc(g, d.loc)!.code)}'s forced effect.`)
			}
			return now(g, { k: 'hollowForced', loc: d.loc, inv: d.who })
		}
		case 'hollowForced': {
			const l = loc(g, s.loc)
			if (l && i && !isOut(i)) hollowForced(g, l, i)
			return
		}
		case 'hollowMarsh':
			if (s.choice === 'direct') return now(g, { k: 'damage', inv: i!.idx, dmg: 1, hor: 0, direct: true, src: 'Poisoned Marsh' })
			for (const c of i!.play.filter((c) => hasTrait(c.code, 'ally'))) c.damage++
			allyCheck(g)
			for (const a of h.allies.filter((a) => a.owner === i!.idx && hasTrait(a.code, 'ally'))) hollowHurt(g, a.code, 1, 0)
			return say(g, `Poisoned Marsh: ${i!.name}'s allies choke on the fumes.`)
		case 'hollowSpawnBest': {
			const e = pursuitBest(g, s.by)
			if (!e) return say(g, 'Nothing is in pursuit.')
			const at = s.loc ?? i?.loc
			if (!at) return
			return fromPursuit(g, e, at, s.engaged && i ? i : undefined)
		}
		case 'hollowPursuitAttack': {
			const e = pursuitBest(g, s.by)
			if (!e || !i) return
			say(g, `${nameOf(e.code)} lunges out of the dark at ${i.name}!`)
			return now(g, { k: 'damage', inv: i.idx, dmg: enemyDmg(g, e), hor: (card(e.code) as { hor?: number }).hor ?? 0, direct: false, src: nameOf(e.code) })
		}
		case 'hollowHeal':
			if (i && i.damage > 0) {
				i.damage--
				say(g, `${i.name} heals 1 damage.`)
			}
			return
		case 'hollowAfterAttack': {
			const e = enemy(g, s.enemy)
			if (!e) return
			const x = g.invs[s.inv]
			if (e.code === HOLLOW.stalking && h.lantern.owner === x.idx) douse(g, x.loc, 'The Stalking Hybrid knocks it from your hand')
			if (e.code === HOLLOW.lichen && e.damage > 0) {
				e.damage--
				say(g, 'The Corpse Lichen feeds and heals 1 damage.')
			}
			if (s.ready && /\bElusive\b/.test(keyText(g, e.code))) elusive(g, e)
			return
		}
		case 'hollowElusive': {
			const e = enemy(g, s.enemy)
			if (e && !e.exhausted) elusive(g, e)
			return
		}
		case 'hollowInvEnds': {
			// Deepening Dark: each investigator at a Dark location draws an enemy in pursuit or takes 1 horror
			if (g.act.stage === 3 || g.agenda.stage !== 1) return
			const steps: Step[] = []
			for (const x of rotate(g)) {
				const l = loc(g, x.loc)
				if (l && isDark(g, l)) steps.push({ k: 'hollowDarkAsk', inv: x.idx })
			}
			return now(g, ...steps)
		}
		case 'hollowDarkAsk': {
			if (!i || isOut(i)) return
			const e = pursuitBest(g, 'evade')
			if (!e) return now(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Deepening Dark' })
			g.prompt = {
				kind: 'choose', inv: i.idx, title: `Deepening Dark: ${i.name} is in the dark…`,
				options: [
					{ id: 'draw', label: `${nameOf(e.code)} finds you (it spawns engaged with you)`, code: e.code },
					{ id: 'horror', label: 'Take 1 horror' },
				],
				then: 'hollowDarkPick',
			}
			return
		}
		case 'hollowDarkPick':
			if (s.choice === 'draw') return now(g, { k: 'hollowSpawnBest', by: 'evade', inv: i!.idx, engaged: true })
			return now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: 1, direct: false, src: 'Deepening Dark' })
		case 'hollowEnemyEnds':
			for (const uid of h.massive) {
				const e = enemy(g, uid)
				if (e) e.exhausted = true
			}
			h.massive = []
			return
		case 'hollowRoundEnds': {
			h.used = h.used.filter((u) => !u.endsWith('@round'))
			h.drew = []
			h.lantern.exhausted = false
			for (const e of g.enemies.filter((e) => e.code === HOLLOW.poison)) {
				h.growth[e.uid] = (h.growth[e.uid] ?? 0) + 1
				say(g, `Poisonblossom grows (${h.growth[e.uid]} overgrowth).`)
			}
			const all = active(g)
			if (!all.length) return
			const at = loc(g, all[0].loc)
			const together = !!at && all.every((x) => x.loc === at.id) && at.revealed
			const clues = all.reduce((n, x) => n + x.clues, 0)
			if (g.act.stage === 1 && together && hasTrait(at!.code, 'lair') && clues >= actClues(g)) return now(g, { k: 'hollowAskAct' })
			if (g.act.stage === 2 && together && at!.code === HOLLOW.hollow && clues >= 2 * players(g)) return now(g, { k: 'hollowAskAct' })
			return
		}
		case 'hollowAskAct': {
			const n = g.act.stage === 1 ? actClues(g) : 2 * players(g)
			g.prompt = {
				kind: 'choose', inv: g.lead,
				title: g.act.stage === 1 ? `Everyone is at the ${nameOf(loc(g, active(g)[0].loc)!.code)}: spend ${n} clues to advance?` : `Everyone is at the Twisted Hollow: spend ${n} clues to advance to act 2b?`,
				options: [
					{ id: 'yes', label: 'Advance', code: g.act.stage === 1 ? HOLLOW.acts[0] : HOLLOW.hollow },
					{ id: 'no', label: 'Not yet' },
				],
				then: 'hollowActAnswer',
			}
			return
		}
		case 'hollowActAnswer':
			if (s.choice === 'yes') now(g, { k: 'advanceAct' })
			return
		case 'hollowBear': {
			const b = g.invs[Number(s.choice)]
			h.bravest = b.idx
			story('bear_1', 'Codex Σ: The Bear', HOLLOW.ursine)
			const help = h.aside.filter((c) => c === HOLLOW.judith || c === HOLLOW.theo)
			if (help.length)
				return ask(g, {
					kind: 'choose', inv: b.idx, title: 'Someone is out here with you. Who comes to your aid?',
					options: help.map((c) => ({ id: c, label: nameOf(c), code: c })),
					then: 'hollowRescue',
				})
			story('bear_2', 'Codex Σ: The Bear', HOLLOW.ursine)
			return ask(g, {
				kind: 'choose', inv: b.idx, title: `${b.name}, you must either…`,
				options: [
					{ id: 'physical', label: 'Suffer 1 physical trauma and take 1 direct damage' },
					{ id: 'mental', label: 'Suffer 1 mental trauma and take 1 direct horror' },
				],
				then: 'hollowBearTrauma',
			})
		}
		case 'hollowRescue': {
			const code = s.choice as string
			h.aside = h.aside.filter((c) => c !== code)
			h.allies.push({ code, owner: i!.idx })
			if (code === HOLLOW.judith) {
				story('codex_7_story', 'Codex 7: Judith Park', code, 'Deal 2 damage to Judith Park. In Judith Park’s Notes, record Judith saved your ass.')
				h.notes.push('judith_saved_your_ass')
				hollowHurt(g, code, 2, 0)
			} else {
				story('codex_8_story', 'Codex 8: Theo Peters', code, 'Deal 2 horror to Theo Peters. In Theo Peters’ Notes, record Theo distracted the Bear.')
				h.notes.push('theo_distracted_the_bear')
				hollowHurt(g, code, 0, 2)
			}
			say(g, `${nameOf(code)} joins ${i!.name}.`)
			return now(g, { k: 'hollowBearEnd' })
		}
		case 'hollowBearTrauma': {
			const physical = s.choice === 'physical'
			if (physical) i!.physical++
			else i!.mental++
			say(g, `${i!.name} suffers 1 ${physical ? 'physical' : 'mental'} trauma.`)
			story('bear_2_cont', 'Codex Σ: The Bear', HOLLOW.rachel, 'In Mother Rachel’s Notes, record Mother Rachel intervened.')
			h.notes.push('mother_rachel_intervened')
			return now(g, { k: 'damage', inv: i!.idx, dmg: physical ? 1 : 0, hor: physical ? 0 : 1, direct: true, src: 'The Bear' }, { k: 'hollowBearEnd' })
		}
		case 'hollowBearEnd': {
			story('bear_3', 'Codex Σ: The Bear')
			for (const e of [...g.enemies]) if (e.engaged == null && !(massive(g, e) && active(g).some((x) => x.loc === e.loc))) toPursuit(g, e)
			const b = g.invs[h.bravest ?? g.lead]
			const at = (b && !isOut(b) ? b : active(g)[0])?.loc
			if (at) {
				const bear: Enemy = { uid: g.uid++, code: HOLLOW.ursine, damage: 1, doom: 0, exhausted: true, engaged: null, loc: at, keys: [] }
				enterPlay(g, bear)
				say(g, 'The Ursine Hybrid crashes out of the trees — wounded, it staggers (exhausted, 1 damage).')
			}
			if (h.lantern.owner == null && active(g).length) {
				if (active(g).length === 1) return now(g, { k: 'hollowLanternTo', choice: String(active(g)[0].idx) })
				return ask(g, {
					kind: 'choose', inv: g.lead, title: 'Who takes control of the Vale Lantern?',
					options: active(g).map((x) => ({ id: String(x.idx), label: x.name, code: x.code })),
					then: 'hollowLanternTo',
				})
			}
			return now(g, { k: 'hollowRemake' })
		}
		case 'hollowLanternTo': {
			const x = g.invs[Number(s.choice)]
			h.lantern.owner = x.idx
			h.lantern.loc = null
			say(g, `${x.name} takes control of the Vale Lantern${h.lantern.lit ? '' : ' (still unlit)'}.`)
			now(g, { k: 'hollowRemake' })
			return lanternHand(g, x)
		}
		case 'hollowRemake': {
			// set aside each empty Dark location: the Twisted Hollow and 3 random Western Woods go to the bottom of the Woods deck
			const gone = g.locs.filter((l) => isDark(g, l) && empty(g, l))
			const ids = gone.map((l) => l.id)
			for (const a of h.attached.filter((a) => ids.includes(a.loc))) g.encDiscard.push(a.code)
			h.attached = h.attached.filter((a) => !ids.includes(a.loc))
			h.peeked = h.peeked.filter((x) => !ids.includes(x))
			g.locs = g.locs.filter((l) => !ids.includes(l.id))
			const pool = shuffle([...gone.map((l) => l.code), ...h.woods], rng(g))
			take(g.setAside, HOLLOW.hollow)
			const bottom = shuffle([HOLLOW.hollow, ...pool.slice(0, 3)], rng(g))
			h.woods = [...pool.slice(3), ...bottom]
			compact(g)
			const here = loc(g, active(g)[0]?.loc ?? null)
			if (here) woodsAround(g, here)
			g.act.stage = 2
			const a = actCard(g)
			notice(g, { kind: 'notice', style: 'card', title: a.name, code: a.code, text: a.text })
			return say(g, 'Act 2: Where’s Bertie? The Twisted Hollow waits at the bottom of the Woods deck.')
		}
		case 'hollowBertieTo': {
			const x = g.invs[Number(s.choice)]
			h.allies.push({ code: HOLLOW.bertie, owner: x.idx })
			say(g, `Bertie Musgrave sticks close to ${x.name}.`)
			return relayout(g)
		}
		case 'hollowGather':
			return gather(g)
		case 'hollowLanternFail': {
			const opts = h.pursuit
			if (!opts.length || !i || isOut(i)) return
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'The lantern gutters: choose an enemy in pursuit to spawn engaged with you',
				options: opts.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })),
				then: 'hollowPursuitPick', data: 'engaged',
			}
			return
		}
		case 'hollowPursuitPick': {
			const e = h.pursuit.find((x) => x.uid === Number(s.choice))
			if (!e || !i) return
			if (s.data === 'engaged') return fromPursuit(g, e, i.loc!, i)
			return fromPursuit(g, e, nearestDark(g, i))
		}
		case 'hollowHunger': {
			if (!i || isOut(i)) return
			if (h.pursuit.length) {
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'The Hungering Forest: choose an enemy in pursuit to spawn at the nearest Dark location',
					options: h.pursuit.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })),
					then: 'hollowPursuitPick', data: 'dark',
				}
				return
			}
			for (let k = 0; k < 60; k++) {
				if (!g.encDeck.length) {
					if (!g.encDiscard.length) return
					g.encDeck = shuffle(g.encDiscard, rng(g))
					g.encDiscard = []
				}
				const c = g.encDeck.shift()!
				if (ENC[c]?.type === 'enemy') {
					const e: Enemy = { uid: g.uid++, code: c, damage: 0, doom: 0, exhausted: false, engaged: null, loc: nearestDark(g, i), keys: [] }
					enterPlay(g, e)
					say(g, `The Hungering Forest: ${nameOf(c)} comes out of the dark.`)
					notice(g, { kind: 'notice', style: 'card', title: nameOf(c), code: c, text: card(c).text })
					return engageAll(g)
				}
				g.encDiscard.push(c)
			}
			return
		}
		case 'hollowWatcherAt': {
			const e: Enemy = { uid: g.uid++, code: HOLLOW.watcher, damage: 0, doom: 0, exhausted: false, engaged: null, loc: s.choice, keys: [] }
			enterPlay(g, e)
			return say(g, `A Forest Watcher takes root at ${loc(g, s.choice)?.revealed ? nameOf(loc(g, s.choice)!.code) : 'the Western Woods'}.`)
		}
		case 'hollowSwarm': {
			const n = s.n ?? g.test?.by ?? 1
			if (!i || isOut(i) || n <= 0) return
			if (i.resources <= 0) return now(g, { k: 'damage', inv: i.idx, dmg: n, hor: 0, direct: false, src: 'Swarm' })
			g.prompt = {
				kind: 'choose', inv: i.idx, title: `Swarm: ${n} more — lose 1 resource or take 1 damage?`,
				options: [
					{ id: 'res', label: 'Lose 1 resource' },
					{ id: 'dmg', label: 'Take 1 damage' },
				],
				then: 'hollowSwarmPick', data: n,
			}
			return
		}
		case 'hollowSwarmPick': {
			const n = s.data as number
			const rest: Step[] = n > 1 ? [{ k: 'hollowSwarm', inv: i!.idx, n: n - 1 }] : []
			if (s.choice === 'res') {
				i!.resources--
				say(g, `${i!.name} loses 1 resource to the swarm.`)
				return now(g, ...rest)
			}
			return now(g, { k: 'damage', inv: i!.idx, dmg: 1, hor: 0, direct: false, src: 'Swarm' }, ...rest)
		}
		case 'hollowShadows': {
			const L = h.lantern
			const owner = L.owner != null ? g.invs[L.owner] : null
			const can = !!owner && L.lit && connected(g, owner.loc!).length > 0
			if (!can) return now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: 2, direct: false, src: 'Deep Shadows' })
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: 'Deep Shadows: you must either…',
				options: [
					{ id: 'horror', label: 'Take 2 horror' },
					{ id: 'lantern', label: `${owner!.name} drops the Vale Lantern (unlit) at a connecting location`, code: lanternCode(g) },
				],
				then: 'hollowShadowsPick',
			}
			return
		}
		case 'hollowShadowsPick': {
			if (s.choice === 'horror') return now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: 2, direct: false, src: 'Deep Shadows' })
			const owner = g.invs[h.lantern.owner!]
			const opts = connected(g, owner.loc!).map((id) => loc(g, id)!)
			if (opts.length === 1) return douse(g, opts[0].id, 'Deep Shadows')
			g.prompt = {
				kind: 'choose', inv: owner.idx, title: 'Deep Shadows: where does the lantern fall?',
				options: opts.map((l) => ({ id: l.id, label: l.revealed ? nameOf(l.code) : 'Western Woods', code: l.code, back: !l.revealed })),
				then: 'hollowDouseAt',
			}
			return
		}
		case 'hollowDouseAt':
			return douse(g, s.choice, 'Deep Shadows')
		case 'hollowFear': {
			const e = pursuitBest(g, 'fight')
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: 'Lurking Fear: you must either…',
				options: [
					{ id: 'damage', label: 'Take 2 damage' },
					{ id: 'spawn', label: e ? `${nameOf(e.code)} (highest fight in pursuit) spawns engaged with you` : 'Spawn an enemy from pursuit (none in pursuit)', code: e?.code, disabled: !e },
				],
				then: 'hollowFearPick',
			}
			return
		}
		case 'hollowFearPick':
			if (s.choice === 'spawn') return now(g, { k: 'hollowSpawnBest', by: 'fight', inv: i!.idx, engaged: true })
			return now(g, { k: 'damage', inv: i!.idx, dmg: 2, hor: 0, direct: false, src: 'Lurking Fear' })
		case 'hollowStolen': {
			if (s.choice === 'doom') {
				g.agenda.doom++
				say(g, 'Stolen Light: 1 doom is placed on the agenda.')
				return now(g, { k: 'checkDoom' })
			}
			// the empty location farthest from all investigators
			const invLocs = active(g).map((x) => x.loc!).filter(Boolean)
			const ds = invLocs.map((id) => distances(g, id))
			const far = (l: Location) => Math.min(...ds.map((d) => d[l.id] ?? 99))
			const opts = g.locs.filter((l) => empty(g, l))
			const pool = opts.length ? opts : g.locs
			const best = [...pool].sort((a, b) => far(b) - far(a))[0]
			return douse(g, best?.id ?? null, 'Stolen Light')
		}
		case 'hollowWild': {
			const ids = g.enemies.filter((e) => e.loc).map((e) => e.loc!)
			const near = nearestFrom(g, i!.loc!, [...new Set(ids)])
			const e = g.enemies.find((x) => x.loc === near)
			if (!e) return now(g, { k: 'damage', inv: i!.idx, dmg: 2, hor: 0, direct: false, src: 'Call of the Wild' })
			say(g, `Call of the Wild: ${nameOf(e.code)} answers.`)
			return now(g, { k: 'attack', enemy: e.uid, inv: i!.idx, exhaust: false, force: true })
		}
		case 'hollowSporesTest':
			if (s.choice === 'auto') return now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: 1, direct: true, src: 'Psychotropic Spores' }, { k: 'discardThreat', inv: i!.idx, uid: s.data })
			return now(g, testStep(g, i!, 'i', 3, 'treachery', 'Psychotropic Spores', { onWin: [{ k: 'discardThreat', inv: i!.idx, uid: s.data }] }))
		case 'hollowPeek': {
			if (!i || isOut(i) || !i.loc) return
			const mode = s.mode as 'look' | 'move' | 'ignore'
			const opts = connected(g, i.loc).map((id) => loc(g, id)!).filter((l) => mode !== 'look' || (!l.revealed && !h.peeked.includes(l.id)))
			if (!opts.length) return say(g, 'There is nothing to look at.')
			g.prompt = {
				kind: 'choose', inv: i.idx, title: s.title ?? 'Look at the revealed side of an adjacent location',
				options: opts.map((l) => ({ id: l.id, label: l.revealed ? nameOf(l.code) : h.peeked.includes(l.id) ? `Western Woods (${nameOf(l.code)})` : 'Western Woods', code: l.code, back: !l.revealed })),
				then: 'hollowPeeked', data: mode, optional: !!s.optional,
			}
			return
		}
		case 'hollowPeeked': {
			if (s.choice === 'skip') return
			const l = loc(g, s.choice)
			if (!l || !i) return
			if (!l.revealed && !h.peeked.includes(l.id)) h.peeked.push(l.id)
			if (!l.revealed) {
				say(g, `${i.name} peers into the trees: it is ${nameOf(l.code)}.`)
				notice(g, { kind: 'notice', style: 'location', title: nameOf(l.code), code: l.code })
			}
			if (s.data === 'look') return
			return ask(g, {
				kind: 'choose', inv: i.idx, title: `Move to ${nameOf(l.code)}${s.data === 'ignore' ? ', ignoring its forced effects' : ''}?`,
				options: [
					{ id: 'go', label: 'Move there', code: l.code },
					{ id: 'stay', label: 'Stay here' },
				],
				then: 'hollowPeekMove', data: { loc: l.id, ignore: s.data === 'ignore' },
			})
		}
		case 'hollowPeekMove':
			if (s.choice === 'go' && i && !isOut(i)) moveTo(g, i, s.data.loc, s.data.ignore)
			return
		case 'hollowThetaAsk':
			if (h.used.includes('theta') || !i || isOut(i)) return
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Dr. Rosa Marquez: read codex Θ?',
				options: [{ id: 'yes', label: 'Read codex Θ', code: HOLLOW.rosa }],
				then: 'hollowTheta', optional: true,
			}
			return
		case 'hollowTheta': {
			if (s.choice !== 'yes') return
			h.used.push('theta')
			story('codex_theta_story', 'Codex Θ: Dr. Rosa Marquez', HOLLOW.rosa)
			const opts = g.locs.filter((l) => !l.revealed)
			if (!opts.length) return
			return ask(g, {
				kind: 'choose', inv: i!.idx, title: 'Codex Θ: you may reveal a location, ignoring its forced effect',
				options: opts.map((l) => ({ id: l.id, label: h.peeked.includes(l.id) ? nameOf(l.code) : 'Western Woods', code: l.code, back: true })),
				then: 'hollowThetaReveal', optional: true,
			})
		}
		case 'hollowThetaReveal':
			if (s.choice === 'skip') return
			return revealLocation(g, s.choice, { k: 'revealLoc', ignore: true })
		case 'hollowBertie': {
			h.used.push('bertie@round')
			const omega = !h.used.includes('omega')
			return now(
				g,
				{ k: 'damage', inv: i!.idx, dmg: s.choice === 'damage' ? 1 : 0, hor: s.choice === 'damage' ? 0 : 1, direct: false, src: 'Bertie Musgrave' },
				{ k: 'draw', inv: i!.idx, n: 1 },
				...(omega ? [{ k: 'hollowOmega', inv: i!.idx }] : []),
			)
		}
		case 'hollowOmega':
			if (!i || isOut(i) || h.used.includes('omega')) return
			h.used.push('omega')
			story('codex_omega_story', 'Codex Ω: Bertie Musgrave', HOLLOW.bertie)
			return ask(g, {
				kind: 'choose', inv: i.idx, title: 'Codex Ω: either…',
				options: [
					{ id: 'clues', label: 'Each investigator gains 1 clue' },
					{ id: 'lantern', label: 'Ready the Vale Lantern', code: lanternCode(g) },
				],
				then: 'hollowOmegaPick',
			})
		case 'hollowOmegaPick':
			if (s.choice === 'clues') {
				for (const x of active(g)) x.clues++
				return say(g, 'Bertie’s map: each investigator gains 1 clue.')
			}
			h.lantern.exhausted = false
			return say(g, 'Bertie’s map: the Vale Lantern is readied.')
	}
}

export { SKILLS }

// ================================================================ Dawn of the Second Day (The Feast of Hemlock Vale, Day 2 prelude)
// Played like Welcome to Hemlock Vale! on Day 2: the Vale on its Day side, no encounter deck, the Day Two Time Marker,
// Dark Clouds / Dawn of the Second Day, and the prelude's own codex (1, 3–17). Residents come out through the codex;
// Judith waits at The Crossroads if she's in the campaign log. Flipping the act (A Mistake) reads codex 17.
export const DAWN = {
	scenario: '10704',
	agenda: '10683',
	act: '10684',
	dayTwo: '10677',
	curse: '10685',
	doll: '10714',
}
/** Item story assets that can be given as a gift at The Commons (codex 16). */
const GIFTS = ['10713', '10714', '10715']
const RESIDENTS = ['rachel', 'leah', 'simeon', 'william', 'river', 'gideon', 'judith', 'theo']
const KEY_CODE: Record<string, string> = Object.fromEntries(Object.entries(RESIDENT_KEY).map(([c, k]) => [k, c]))
export const isDawn = (g: Game) => g.scenario === 'dawn_of_the_second_day'

/** A resident's name is crossed out in the campaign log (Simeon disappeared, …). */
export function crossedOut(flags: string[], key: string) {
	return flags.includes(`${key}_crossed_out`) || (key === 'simeon' && flags.includes('simeon_disappeared'))
}
/** A resident's section exists in the campaign log: a Relationship Level or Notes recorded for them. */
export function inLog(rel: Record<string, number>, flags: string[], key: string) {
	return key in rel || flags.some((f) => f.includes(key) && !f.startsWith('ate:'))
}
/** Fatigue: swap a non-symbol token for one a value lower (never below -8). Returns the new token or null. */
export function fatigued(tok: string): string | null {
	if (!/^[+-]?\d+$/.test(tok)) return null
	const v = Number(tok) - 1
	return v < -8 ? null : String(v)
}

function setupDawn(g: Game, s: Setup) {
	const sv = s.vale
	const flags = sv?.flags ?? []
	const v: ValeState = { day: 2, time: 'day', codex: [], store: [], residents: [], rel: { ...(sv?.rel ?? {}) }, why: sv?.why, added: [...(sv?.added ?? [])], round: [] }
	g.vale = v
	for (const t of v.added) g.bag.push(t)
	const d: DawnState = { xp: g.invs.map(() => 0), notes: [], flags: [], log: [...flags], gone: RESIDENTS.filter((k) => crossedOut(flags, k)), errand: false, store: 'open', flipped: false, ate: [], hungry: [], fatigue: [] }
	g.dawn = d
	for (const [code, x, y] of VALE_LAYOUT) {
		const l = addLoc(g, code, x, y)
		l.revealed = true
		l.clues = clueValue(g, code)
	}
	const boarding = g.locs.find((l) => l.code === VALE.boarding)!
	for (const i of g.invs) i.loc = boarding.id
	// Judith Park is at The Crossroads, if her section of the campaign log exists
	if (!d.gone.includes('judith') && inLog(v.rel, flags, 'judith')) v.residents.push({ code: VALE.judith, loc: g.locs.find((l) => l.code === VALE.crossroads)!.id })
	g.agenda.doom = players(g)
	g.invs.forEach((i, k) => {
		const t = s.trauma?.[k]
		if (t) {
			i.damage = t.physical ?? 0
			i.horror = t.mental ?? 0
		}
		// The Hemlock Curse / Gnawing Hunger: who finished their meal at The First Evening
		if (flags.includes(`ate:${i.code}`)) {
			d.ate.push(i.idx)
			i.deck.push({ uid: g.uid++, code: DAWN.curse })
			i.deck = shuffle(i.deck, rng(g))
		} else {
			d.hungry.push(i.idx)
			i.physical++
			i.damage++
		}
		drawOpening(g, i)
	})
	say(g, 'Day Two. Dawn of the Second Day: a light rain falls on the Vale.')
	g.steps = [{ k: 'dawnFatigue', n: 2 }, { k: 'dawnMeal' }, { k: 'dawnSetup' }]
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'phase', p: 'investigation' })
}

const relName = (key: string) => nameOf(KEY_CODE[key])
function relChange(g: Game, key: string, n: number) {
	const v = g.vale!
	const before = v.rel[key] ?? 0
	v.rel[key] = Math.max(0, before + n)
	say(g, `${relName(key)}'s Relationship Level ${n > 0 ? 'increases' : 'decreases'}${Math.abs(n) > 1 ? ` by ${Math.abs(n)}` : ''} (${v.rel[key]}).`)
}
function xpAll(g: Game, n: number) {
	g.dawn!.xp = g.dawn!.xp.map((x) => x + n)
	say(g, `Each investigator earns ${n} bonus experience.`)
}
function dawnNote(g: Game, flag: string, line: string) {
	const d = g.dawn!
	if (!d.flags.includes(flag)) d.flags.push(flag)
	if (!d.notes.includes(line)) d.notes.push(line)
	say(g, line)
}
const dawnAsk = (p: Prompt): Step => ({ k: 'dawnAsk', p })
/** A story window from this prelude's guide (title, picture, the effects in bold below). */
function dawnStory(g: Game, id: string, title: string, code?: string, text?: string) {
	notice(g, { kind: 'notice', style: 'story', title, story: id, code, text: text?.trim() || undefined })
}
/** Is this resident in play at a location, or crossed out? */
const residentOut = (g: Game, key: string) => g.dawn!.gone.includes(key)
function placeResident(g: Game, key: string, at: string) {
	const v = g.vale!
	const code = KEY_CODE[key]
	if (residentOut(g, key)) return say(g, `${relName(key)}'s name is crossed out: they cannot enter play.`)
	if (v.residents.some((r) => r.code === code) || g.final?.allies.some((a) => a.code === code)) return
	const l = valeLoc(g, at)!
	v.residents.push({ code, loc: l.id })
	say(g, `${relName(key)} is now at ${nameOf(at)}.`)
}

/** Codex 14 (Tad's General Store) is open for this investigator? */
export function dawnStoreOpen(g: Game) {
	const d = g.dawn!
	return d.store === 'open' || (d.store === 'errand' && d.errand)
}
/** The act can be flipped (A Mistake, codex 17) during an investigator's turn, once. */
export function canFlipAct(g: Game) {
	return (isDawn(g) || isFinal(g)) && !!g.dawn && !g.dawn.flipped && g.prompt?.kind === 'turn'
}

function dawnCodex(g: Game, i: Investigator, n: number) {
	const v = g.vale!
	const d = g.dawn!
	const id = String(n)
	if (n === 14) {
		if (!dawnStoreOpen(g)) return
	} else if (n !== 9 && v.codex.includes(id)) return
	if (!v.codex.includes(id)) v.codex.push(id)
	const S = GUIDE.dawn_of_the_second_day?.story ?? {}
	const fx = (k: string) => S[k]?.text
	const P = VALE
	const draw = (k: number): Step[] => [{ k: 'draw', inv: i.idx, n: k }, { k: 'say', text: `${i.name} draws ${k} card${k > 1 ? 's' : ''}.` }]
	const free = (traits: string[], asset: boolean, title: string): Step => ({ k: 'valeFreePlay', inv: i.idx, traits, asset, title })
	const top9 = (traits: string[], title: string): Step => ({ k: 'valeSearch', inv: i.idx, traits, top: 9, then: 'hand', title })
	const steps: Step[] = []
	say(g, `Codex ${n}.`)
	switch (n) {
		case 1: {
			dawnStory(g, 'codex_1', 'Codex 1: Mother Rachel', P.rachel, '')
			relChange(g, 'rachel', 1)
			xpAll(g, 1)
			if (hasFlag(g, 'mother_rachel_intervened')) {
				dawnStory(g, 'mother_rachel_2_story', 'Mother Rachel', DAWN.doll, `${fx('rachel_relationship')} ${fx('corn_husk_doll_explain')}`)
				i.deck = shuffle([...i.deck, { uid: g.uid++, code: DAWN.doll }], rng(g))
				dawnNote(g, `doll:${i.code}`, `${i.name} adds the Corn Husk Doll to their deck.`)
			} else {
				dawnStory(g, 'mother_rachel_3_story', 'Mother Rachel', P.rachel, `${fx('rachel_relationship')} ${fx('charm_or_spell')}`)
				steps.push(...draw(1), free(['charm', 'spell'], true, 'You may play a Charm or Spell asset from your hand, ignoring its cost'))
			}
			break
		}
		case 3:
			if (hasFlag(g, 'simeon_hatched_a_plan')) {
				dawnStory(g, 'simeon_plan_story', 'Codex 3: Simeon Atwood', P.simeon, `${fx('plan_is_underway')} (Tomorrow, you need to hide ${players(g)} firework${players(g) > 1 ? 's' : ''} around Hemlock Vale.)`)
				dawnNote(g, 'plan_is_underway', 'In Simeon Atwood’s Notes: The plan is underway.')
			} else {
				dawnStory(g, 'simeon_no_plan_story', 'Codex 3: Simeon Atwood', P.simeon, fx('tactic_or_trick'))
				steps.push(...draw(1), top9(['tactic', 'trick'], 'Take a Tactic or Trick card from the top 9 of your deck'))
			}
			break
		case 4:
			dawnStory(g, 'codex_4', 'Codex 4: William Hemlock', P.william, `${fx('codex_4_effects')} ${fx('codex_4_relationship')} ${fx('tome_or_talent')}`)
			dawnNote(g, 'william_took_heart', 'In William Hemlock’s Notes: William took heart.')
			relChange(g, 'william', 1)
			relChange(g, 'river', -1)
			xpAll(g, 1)
			steps.push(top9(['tome', 'talent'], 'Take a Tome or Talent card from the top 9 of your deck'))
			break
		case 5:
			dawnStory(g, 'codex_5', 'Codex 5: River Hawthorne', P.river, `${fx('codex_5_effects')} ${fx('codex_5_relationship')} ${fx('gain_4_resources')}`)
			dawnNote(g, 'scheme_is_in_motion', 'In River Hawthorne’s Notes: The scheme is in motion.')
			relChange(g, 'river', 2)
			relChange(g, 'william', -1)
			xpAll(g, 2)
			steps.push({ k: 'gain', inv: i.idx, n: 4 }, { k: 'say', text: `${i.name} gains 4 resources.` })
			break
		case 6:
			dawnStory(g, 'codex_6', 'Codex 6: Gideon Mizrah', P.gideon, '')
			if (hasFlag(g, 'gideon_told_the_story_of_captain_hemlock')) {
				dawnStory(g, 'captain_hemlock_story', 'Gideon Mizrah', P.gideon, `${fx('gideon_told_the_tale_of_the_annabelle_lee')} ${fx('gideon_relationship')}`)
				dawnNote(g, 'gideon_told_the_tale_of_the_annabelle_lee', 'In Gideon Mizrah’s Notes: Gideon told the tale of the Annabelle Lee.')
			} else dawnStory(g, 'no_hemlock_story', 'Gideon Mizrah', P.gideon, fx('gideon_relationship'))
			relChange(g, 'gideon', 1)
			xpAll(g, 1)
			steps.push(...draw(3))
			break
		case 7:
			if (hasFlag(g, 'judith_saved_your_ass')) {
				dawnStory(g, 'codex_7', 'Codex 7: Judith Park', P.judith, '')
				dawnStory(g, 'judith_saved_story', 'Judith Park', P.judith, fx('judith_saved_choice'))
				steps.push(dawnAsk({
					kind: 'choose', inv: i.idx, title: 'Judith Park: you must decide (choose one)',
					options: [
						{ id: 'alone', label: '“I can handle myself.”', code: P.judith },
						{ id: 'thanks', label: '“Thanks for saving us.”', code: P.judith },
					],
					then: 'dawnJudith',
				}))
			} else {
				dawnStory(g, 'codex_7', 'Codex 7: Judith Park', P.judith, fx('play_weapon'))
				steps.push(...draw(1), free(['weapon'], false, 'You may play a Weapon card from your hand, ignoring its cost'))
			}
			break
		case 8:
			if (hasFlag(g, 'theo_distracted_the_bear')) {
				dawnStory(g, 'theo_distracted_story', 'Codex 8: Theo Peters', P.theo, `${fx('move_to_any_location')} ${fx('theo_relationship')}`)
				relChange(g, 'theo', 1)
				xpAll(g, 1)
			} else dawnStory(g, 'theo_other_story', 'Codex 8: Theo Peters', P.theo, fx('move_to_any_location'))
			steps.push({ k: 'valeAnywhere', inv: i.idx })
			break
		case 9:
			dawnStory(g, 'codex_9', 'Codex 9: Boarding House', P.boarding, '')
			steps.push({ k: 'dawnBoarding', inv: i.idx, done: [] })
			break
		case 10:
			dawnStory(g, 'codex_10', 'Codex 10: The Crossroads', P.crossroads, fx('codex_10_effects'))
			d.errand = true
			say(g, `${i.name} is running an errand for Leah.`)
			steps.push(...draw(1))
			break
		case 11:
			dawnStory(g, 'codex_11', 'Codex 11: Hemlock Chapel', P.chapel, fx('codex_11_effects'))
			placeResident(g, 'rachel', P.chapel)
			break
		case 12:
			dawnStory(g, 'codex_12', 'Codex 12: The Old Mill', P.mill, fx('codex_12_effects'))
			steps.push(...draw(3))
			break
		case 13: {
			dawnStory(g, 'codex_13', 'Codex 13: The Atwood House', P.atwood, fx('codex_13_choice'))
			const can = (key: string) => (v.rel[key] ?? 0) >= 2 && !residentOut(g, key)
			steps.push(dawnAsk({
				kind: 'choose', inv: i.idx, title: 'William and River are arguing: you must decide (choose one)',
				options: [
					{ id: 'william', label: '“William has a point.”', sub: can('william') ? 'William Hemlock comes to The Atwood House' : 'Needs William’s Relationship Level 2+', code: P.william, disabled: !can('william') },
					{ id: 'river', label: '“River has a point.”', sub: can('river') ? 'River Hawthorne comes to The Atwood House' : 'Needs River’s Relationship Level 2+', code: P.river, disabled: !can('river') },
					{ id: 'fight', label: 'Let them fight it out.', sub: 'Both Relationship Levels decrease' },
				],
				then: 'dawnAtwood',
			}))
			break
		}
		case 14:
			if (d.store === 'errand' || d.errand) {
				dawnStory(g, 'running_errand_story', "Codex 14: Tad's General Store", P.store, fx('leah_relationship'))
				relChange(g, 'leah', 1)
				xpAll(g, 1)
				d.store = 'done'
			} else {
				dawnStory(g, 'no_errand_story', "Codex 14: Tad's General Store", P.store, fx('no_errand_effects'))
				d.store = 'errand'
				steps.push({ k: 'dawnStoreAsk', inv: i.idx })
			}
			break
		case 15:
			dawnStory(g, 'codex_15', 'Codex 15: Vale Schoolhouse', P.school, fx('codex_15_effects'))
			placeResident(g, 'theo', P.school)
			break
		case 16:
			dawnStory(g, 'codex_16', 'Codex 16: The Commons', P.commons, `${FHV.rules['$ask_give_gift']?.text ?? ''}`)
			steps.push({ k: 'dawnGift', inv: i.idx })
			break
		case 17: {
			dawnStory(g, 'codex_17', 'Codex 17: The Curse', DAWN.act, fx('you_bonus_xp'))
			d.xp[i.idx] += 2
			say(g, `${i.name} (and only ${i.name}) earns 2 bonus experience.`)
			const has = d.ate.includes(i.idx) || [...i.deck, ...i.hand, ...i.discard].some((c) => c.code === DAWN.curse)
			if (has) {
				dawnStory(g, 'start_with_hemlock_curse', 'The Hemlock Curse', DAWN.curse, '')
				dawnNote(g, `curse_opening:${i.code}`, `${i.name} starts the next scenario with The Hemlock Curse in their opening hand.`)
			} else {
				dawnStory(g, 'explain_reader_gets_hemlock_curse', 'The Hemlock Curse', DAWN.curse, '')
				i.deck = shuffle([...i.deck, { uid: g.uid++, code: DAWN.curse }], rng(g))
				dawnNote(g, `curse:${i.code}`, `${i.name} adds The Hemlock Curse to their deck.`)
			}
			break
		}
		default:
			return
	}
	now(g, ...steps)
}
/** A note in the campaign log so far (from earlier scenarios) or recorded this prelude. */
function hasFlag(g: Game, f: string) {
	return !!g.dawn && (g.dawn.flags.includes(f) || g.dawn.log.includes(f))
}

function dawnStep(g: Game, s: Step) {
	const i = s.inv != null ? g.invs[s.inv] : undefined
	const v = g.vale!
	const d = g.dawn!
	switch (s.k) {
		case 'dawnAsk':
			g.prompt = s.p
			return
		case 'dawnFatigue': {
			// The fatigue from the long night: 2 non-symbol tokens become a value lower for the rest of the campaign
			let left = s.n as number
			for (let tries = 0; left > 0 && tries < 60; tries++) {
				const nums = g.bag.filter((t) => /^[+-]?\d+$/.test(t))
				if (!nums.length) break
				const tok = nums[pick(nums.length, rng(g))]
				const to = fatigued(tok)
				if (!to) continue
				g.bag.splice(g.bag.indexOf(tok), 1)
				g.bag.push(to)
				const ai = v.added.indexOf(tok)
				if (ai >= 0) v.added.splice(ai, 1)
				else g.removedTokens.push(tok)
				v.added.push(to)
				d.fatigue.push([tok, to])
				say(g, `Fatigue: a ${tok} token becomes a ${to} for the rest of the campaign.`)
				left--
			}
			if (d.fatigue.length)
				notice(g, { kind: 'notice', style: 'story', title: 'Fatigue', text: `${FHV.rules['$fatigue_tokens']?.text ?? ''} Drawn: ${d.fatigue.map(([a, b]) => `${a} → ${b}`).join(', ')}.` })
			return
		}
		case 'dawnMeal':
			notice(g, { kind: 'notice', style: 'story', title: 'Check your Campaign Log', story: 'explain_hemlock_curse' })
			for (const k of d.ate) {
				const x = g.invs[k]
				notice(g, { kind: 'notice', style: 'story', title: `The Hemlock Curse — ${x.name}`, story: 'hemlock_curse_story', code: DAWN.curse, text: GUIDE.dawn_of_the_second_day?.story.hemlock_curse_effects?.text })
				say(g, `${x.name} finished their meal: The Hemlock Curse is shuffled into their deck.`)
			}
			for (const k of d.hungry) {
				const x = g.invs[k]
				notice(g, { kind: 'notice', style: 'story', title: `Gnawing Hunger — ${x.name}`, story: 'gnawing_hunger_story', code: VALE.boarding, text: GUIDE.dawn_of_the_second_day?.story.gnawing_hunger_effects?.text })
				say(g, `${x.name} didn't finish their meal: 1 physical trauma.`)
			}
			return
		case 'dawnSetup': {
			notice(g, { kind: 'notice', style: 'card', title: 'Day Two', code: DAWN.dayTwo })
			const S = GUIDE.dawn_of_the_second_day?.story ?? {}
			const gone = d.gone.map((k) => S[`remove_${k}`]?.text).filter(Boolean)
			const judith = v.residents.some((r) => r.code === VALE.judith)
			notice(g, {
				kind: 'notice', style: 'story', title: 'Residents', story: 'gather_residents',
				text: [...gone, judith ? S.setup_judith?.text : S.remove_judith?.text, S.set_aside_residents?.text, S.place_doom?.text].filter(Boolean).join(' '),
			})
			for (const k of d.gone) say(g, `${relName(k)} is removed from the game.`)
			if (judith) say(g, 'Judith Park is at The Crossroads.')
			return
		}
		case 'dawnJudith':
			if (s.choice === 'alone') {
				notice(g, { kind: 'notice', style: 'story', title: 'Judith Park', story: 'judith_3', code: VALE.judith, text: GUIDE.dawn_of_the_second_day?.story.judith_relationship?.text })
				relChange(g, 'judith', 1)
			} else {
				notice(g, { kind: 'notice', style: 'story', title: 'Judith Park', story: 'judith_4', code: VALE.judith, text: GUIDE.dawn_of_the_second_day?.story.decrease_judith?.text })
				relChange(g, 'judith', -1)
			}
			xpAll(g, 1)
			return
		case 'dawnAtwood':
			if (s.choice === 'william') placeResident(g, 'william', VALE.atwood)
			else if (s.choice === 'river') placeResident(g, 'river', VALE.atwood)
			else {
				notice(g, { kind: 'notice', style: 'story', title: 'Codex 13: The Atwood House', story: 'fight_story', code: VALE.atwood, text: GUIDE.dawn_of_the_second_day?.story.fight_effects?.text })
				relChange(g, 'william', -1)
				relChange(g, 'river', -1)
			}
			return
		case 'dawnBoarding': {
			// choose one option; investigators at the Boarding House may spend actions, as a group, for more
			const done = s.done as string[]
			const boarding = g.locs.find((l) => l.code === VALE.boarding)!
			const here = active(g).filter((x) => x.loc === boarding.id)
			const inPlay = (code: string) => v.residents.some((r) => r.code === code) || !!g.final?.allies.some((a) => a.code === code)
			const lead = (key: string, at: string, label: string): Option => {
				const code = KEY_CODE[key]
				return { id: key, label, code, disabled: done.includes(key) || inPlay(code) || residentOut(g, key), sub: residentOut(g, key) ? 'Their name is crossed out' : inPlay(code) ? 'Already in play' : `${relName(key)} comes to ${nameOf(at)}` }
			}
			const opts: Option[] = isFinal(g) ? [
				lead('william', FINAL.mill, '“I think William had something to do at the Old Mill.”'),
				lead('theo', VALE.store, '“Theo was supposed to manage Tad’s Store today.”'),
				lead('river', VALE.boarding, '“I think I saw River vamping with some of their friends here in the study.”'),
			] : [
				...here.map((x) => ({ id: `move:${x.idx}`, label: `“Leah would appreciate your help.” ${x.name} moves to The Crossroads`, code: VALE.crossroads, disabled: done.includes('move') })),
				{ id: 'simeon', label: '“Simeon’s probably hiding in the field.” Simeon Atwood comes to The Old Mill', code: VALE.simeon, disabled: done.includes('simeon') || inPlay(VALE.simeon) || residentOut(g, 'simeon'), sub: residentOut(g, 'simeon') ? 'His name is crossed out' : inPlay(VALE.simeon) ? 'Already in play' : undefined },
				{ id: 'gideon', label: '“Gideon is probably at The Commons like always.” Gideon Mizrah comes to The Commons', code: VALE.gideon, disabled: done.includes('gideon') || inPlay(VALE.gideon) || residentOut(g, 'gideon'), sub: residentOut(g, 'gideon') ? 'His name is crossed out' : inPlay(VALE.gideon) ? 'Already in play' : undefined },
			]
			if (!done.length || s.again) {
				if (!opts.some((o) => !o.disabled)) return say(g, 'Ms. Olmstead has nothing more to tell you.')
				g.prompt = { kind: 'choose', inv: i!.idx, title: done.length ? 'Ms. Olmstead: choose another option' : 'Ms. Olmstead: choose one option to resolve', options: opts, then: 'dawnBoardingPick', data: done }
				return
			}
			// more options: an investigator at the Boarding House spends 1 action for each
			const payers = here.filter((x) => x.actions > 0)
			const left = opts.filter((o) => !o.disabled)
			if (!payers.length || !left.length) return
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: 'Spend 1 action to choose another option?',
				text: 'Investigators at the Boarding House may spend any number of actions, as a group, to choose that many additional options.',
				options: payers.map((x) => ({ id: String(x.idx), label: `${x.name} spends 1 action (${x.actions} left)`, code: x.code })),
				then: 'dawnBoardingPay', data: done, optional: true,
			}
			return
		}
		case 'dawnBoardingPay': {
			if (s.choice === 'skip') return
			const x = g.invs[Number(s.choice)]
			if (!x || x.actions < 1) return
			x.actions--
			say(g, `${x.name} spends 1 action for another of Ms. Olmstead's leads.`)
			now(g, { k: 'dawnBoarding', inv: i!.idx, done: s.data, again: true })
			return
		}
		case 'dawnBoardingPick': {
			const done = [...(s.data as string[])]
			const c = String(s.choice)
			if (c.startsWith('move:')) {
				const x = g.invs[Number(c.slice(5))]
				done.push('move')
				const cross = g.locs.find((l) => l.code === VALE.crossroads)!
				moveTo(g, x, cross.id, true)
				say(g, `${x.name} hurries to The Crossroads.`)
			} else {
				done.push(c)
				placeResident(g, c, ({ simeon: VALE.mill, gideon: VALE.commons, william: VALE.mill, theo: VALE.store, river: VALE.boarding } as Record<string, string>)[c])
			}
			now(g, { k: 'dawnBoarding', inv: i!.idx, done })
			return
		}
		case 'dawnStoreAsk':
			if (i!.resources < 3) return say(g, `${i!.name} doesn't have 3 resources to spend at Tad's.`)
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: "Tad's General Store: spend 3 resources to search your deck for an Item asset and play it, ignoring its cost?",
				options: [{ id: 'yes', label: 'Spend 3 resources and search' }], then: 'dawnStorePay', optional: true,
			}
			return
		case 'dawnStorePay':
			if (s.choice !== 'yes') return
			i!.resources -= 3
			return now(g, { k: 'valeSearch', inv: i!.idx, traits: ['item'], type: 'asset', top: 0, then: 'play', title: "Tad's General Store: play an Item asset, ignoring its cost" })
		case 'dawnGift': {
			// an investigator may give an Item story asset from their deck, discard pile or hand as a gift
			const opts: Option[] = []
			for (const x of g.invs)
				for (const c of [...x.hand, ...x.deck, ...x.discard])
					if (GIFTS.includes(c.code)) opts.push({ id: `${x.idx}:${c.uid}`, label: `${x.name}: give ${nameOf(c.code)}`, code: c.code })
			if (!opts.length) return say(g, 'Nobody has an Item story asset to send as a gift.')
			g.prompt = { kind: 'choose', inv: i!.idx, title: 'Send a gift? (the story asset is permanently removed from the deck)', options: opts, then: 'dawnGiftPick', optional: true }
			return
		}
		case 'dawnGiftPick': {
			if (s.choice === 'skip') return
			const [xi, uid] = String(s.choice).split(':').map(Number)
			const x = g.invs[xi]
			const c = [...x.hand, ...x.deck, ...x.discard].find((y) => y.uid === uid)
			if (!c) return
			x.hand = x.hand.filter((y) => y !== c)
			x.deck = x.deck.filter((y) => y !== c)
			x.discard = x.discard.filter((y) => y !== c)
			dawnNote(g, `gift:${c.code}`, `${x.name} sent ${nameOf(c.code)} as a gift (removed from their deck).`)
			const who = RESIDENTS.filter((k) => !residentOut(g, k) && (v.rel[k] ?? 0) <= 2)
			if (!who.length) return
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: 'Who is the gift for? (a resident with a Relationship Level of 2 or lower)',
				options: who.map((k) => ({ id: k, label: `${relName(k)} (♥${v.rel[k] ?? 0})`, code: KEY_CODE[k] })),
				then: 'dawnGiftTo',
			}
			return
		}
		case 'dawnGiftTo':
			relChange(g, String(s.choice), 1)
			xpAll(g, 1)
			return
		case 'dawnFlip':
			if (s.choice !== 'yes' || d.flipped) return
			d.flipped = true
			say(g, `${i!.name} flips the act: A Mistake.`)
			notice(g, { kind: 'notice', style: 'act', title: 'A Mistake', code: DAWN.act, text: ENC[DAWN.act]?.back })
			v.codex.push('17')
			now(g, { k: 'dawnCodex17', inv: i!.idx })
			return
		case 'dawnCodex17':
			v.codex = v.codex.filter((c) => c !== '17')
			return dawnCodex(g, i!, 17)
	}
}

function dawnAgendaEnds(g: Game) {
	const a = agendaCard(g)
	say(g, `The agenda advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	const rescued = hasFlag(g, 'bertie_was_rescued')
	g.steps = []
	later(g, { k: 'end', res: rescued ? 'R1' : 'R2' })
}

/** Dawn of the Second Day ends: the campaign log (bonus XP stays locked until after the next scenario; Gnawing
 * Hunger's physical trauma comes through the investigators' trauma). */
function dawnEnding(g: Game, res: string) {
	g.over = { resolution: res, xp: 0, trauma: {}, bonusXp: 0, log: [...g.dawn!.notes] }
	g.steps = []
	return res
}

// ================================================================ Dawn of the Final Day (The Feast of Hemlock Vale, Day 3 prelude)
// The Vale on its last morning: the Day Three Time Marker, All is Full of Love / Dawn of the Final Day, and The
// Crossroads and The Old Mill on their Morning sides. Mother Rachel and Judith wait at The Crossroads. The codex reads
// the campaign log (who stood by you last night, Simeon's plan, Theo's package…); codex 10, 11, 14 and 15 hide Simeon's
// fireworks while his plan is underway. Codex 7 lets a Miasmatic Shadow loose at The Crossroads. Bonus experience,
// notes and flags are kept in `g.dawn` like Dawn of the Second Day; the rest in `g.final`.
export const FINAL = {
	agenda: '10686',
	act: '10687',
	dayThree: '10679',
	crossroads: '10690a',
	mill: '10691a',
	shadow: '10724',
}
export const isFinal = (g: Game) => g.scenario === 'dawn_of_the_final_day'
/** The Morning Crossroads and Old Mill stand where the Day ones do (same connections, same residents). */
const FINAL_BASE: Record<string, string> = { [FINAL.crossroads]: VALE.crossroads, [FINAL.mill]: VALE.mill }
export const valeCode = (code: string) => FINAL_BASE[code] ?? code
/** The location in play that stands for this Vale location code (Day or Morning side). */
const valeLoc = (g: Game, code: string) => g.locs.find((l) => l.code === code || valeCode(l.code) === code)
/** Codex entries that a resident's removal closes before the prelude starts. */
const FINAL_CLOSED: Record<string, string> = { leah: '2', william: '4', river: '5', gideon: '6', judith: '7', theo: '8' }
/** Codex entries that hide Simeon's fireworks while his plan is underway: which skills, and the difficulty. */
const FIREWORKS: Record<number, { skills: Skill[]; diff: number; story: string; test: string }> = {
	10: { skills: ['w', 'c'], diff: 3, story: 'crossroads_plan_story', test: 'crossroads_plan_test' },
	11: { skills: ['a'], diff: 2, story: 'chapel_plan_story', test: 'chapel_plan_test' },
	14: { skills: ['i', 'a'], diff: 3, story: 'store_plan_story', test: 'store_plan_test' },
	15: { skills: ['c', 'a'], diff: 3, story: 'school_plan_story', test: 'school_plan_test' },
}
/** Investigators killed in The Longest Night (the campaign log's `killed:<code>` flags). */
export const killedIn = (flags: string[]) => flags.filter((f) => f.startsWith('killed:')).map((f) => f.slice(7))

function setupFinal(g: Game, s: Setup) {
	const sv = s.vale
	const flags = sv?.flags ?? []
	const v: ValeState = { day: 3, time: 'day', codex: [], store: [], residents: [], rel: { ...(sv?.rel ?? {}) }, why: sv?.why, added: [...(sv?.added ?? [])], round: [] }
	g.vale = v
	for (const t of v.added) g.bag.push(t)
	// residents whose names are crossed out (or were never recorded) are removed; Mother Rachel always stays
	const gone = RESIDENTS.filter((k) => k !== 'rachel' && (crossedOut(flags, k) || !inLog(v.rel, flags, k)))
	g.dawn = { xp: g.invs.map(() => 0), notes: [], flags: [], log: [...flags], gone, errand: false, store: 'done', flipped: false, ate: [], hungry: [], fatigue: [] }
	g.final = {
		plan: flags.includes('simeon_plan_is_underway') || flags.includes('plan_is_underway'),
		fireworks: 0, store: [], package: false, allies: [], extra: {}, bliss: null, gone,
	}
	for (const k of gone) if (FINAL_CLOSED[k]) v.codex.push(FINAL_CLOSED[k])
	for (const [code, x, y] of VALE_LAYOUT) {
		const real = code === VALE.crossroads ? FINAL.crossroads : code === VALE.mill ? FINAL.mill : code
		const l = addLoc(g, real, x, y)
		l.revealed = true
		l.clues = clueValue(g, real)
	}
	const boarding = valeLoc(g, VALE.boarding)!
	for (const i of g.invs) i.loc = boarding.id
	// Mother Rachel and Judith Park at The Crossroads
	const cross = valeLoc(g, VALE.crossroads)!
	v.residents.push({ code: VALE.rachel, loc: cross.id })
	if (!gone.includes('judith')) v.residents.push({ code: VALE.judith, loc: cross.id })
	g.agenda.doom = players(g)
	g.invs.forEach((i, k) => {
		const t = s.trauma?.[k]
		if (t) {
			i.damage = t.physical ?? 0
			i.horror = t.mental ?? 0
		}
		drawOpening(g, i)
	})
	say(g, 'Day Three. Dawn of the Final Day: thin sunlight after the rain, and the Feast is being set up.')
	g.steps = [{ k: 'finalReinforce' }, { k: 'dawnFatigue', n: 2 }, { k: 'finalSetup' }]
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'phase', p: 'investigation' })
}

/** A codex entry of this prelude can be read by this investigator now (location actions; parleys go by `v.codex`). */
export function finalCodexOpen(g: Game, i: Investigator, n: number) {
	const v = g.vale!
	const f = g.final!
	if (n === 9) return true
	if (n === 12) return false
	if (n === 14 && !f.plan) return !f.store.includes(i.idx)
	return !v.codex.includes(String(n))
}

function finalCodex(g: Game, i: Investigator, n: number) {
	const v = g.vale!
	const f = g.final!
	const d = g.dawn!
	const id = String(n)
	if (!finalCodexOpen(g, i, n)) return
	const S = GUIDE.dawn_of_the_final_day?.story ?? {}
	const fx = (k: string) => S[k]?.text
	const P = VALE
	const story = (sid: string, title: string, code?: string, text?: string) => dawnStory(g, sid, title, code, text)
	const close = () => {
		if (!v.codex.includes(id)) v.codex.push(id)
	}
	const steps: Step[] = []
	say(g, `Codex ${n}.`)
	switch (n) {
		case 1: {
			close()
			story('codex_1', 'Codex 1: Mother Rachel', P.rachel)
			if (hasFlag(g, 'area:southern_fields') || hasFlag(g, 'the_longest_night')) {
				story('rachel_2', 'Mother Rachel', P.rachel, fx('rachel_2_choice'))
				steps.push(dawnAsk({
					kind: 'choose', inv: i.idx, title: 'Mother Rachel takes your hand: you must decide (choose one)',
					options: [
						{ id: 'thanks', label: '“Thank you for your concern.”', sub: 'Her Relationship Level increases', code: P.rachel },
						{ id: 'accuse', label: '“I see you for what you are.”', sub: 'Her Relationship Level decreases', code: P.rachel },
					],
					then: 'finalRachel',
				}))
			} else story('cannot_reach_matron', 'Mother Rachel', P.rachel, fx('cannot_reach_matron'))
			break
		}
		case 2:
			close()
			if (d.gone.includes('simeon') || crossedOut(d.log, 'simeon')) {
				story('codex_2_simeon_dead_story', 'Codex 2: Leah Atwood', P.leah, fx('leah_relationship'))
				relChange(g, 'leah', 1)
				xpAll(g, 1)
			} else {
				story('codex_2_simeon_alive_story', 'Codex 2: Leah Atwood', P.leah, fx('leah_relationship_by_2'))
				relChange(g, 'leah', 2)
				xpAll(g, 2)
			}
			break
		case 4:
			close()
			story('codex_4', 'Codex 4: William Hemlock', P.william)
			if (hasFlag(g, 'william_stood_by_you')) {
				story('william_2', 'William Hemlock', P.william, fx('william_relationship'))
				if (hasFlag(g, 'william_took_heart')) dawnNote(g, 'william_is_resolved', 'In William Hemlock’s Notes: William is resolved.')
			} else story('william_3', 'William Hemlock', P.william, fx('william_relationship'))
			relChange(g, 'william', 1)
			xpAll(g, 1)
			break
		case 5:
			close()
			if (hasFlag(g, 'river_stood_by_you') && hasFlag(g, 'scheme_is_in_motion')) {
				story('river_reclaim_story', 'Codex 5: River Hawthorne', P.river, fx('river_relationship'))
				dawnNote(g, 'river_is_reclaiming_their_legacy', 'In River Hawthorne’s Notes: River is reclaiming their legacy.')
				relChange(g, 'river', 1)
				xpAll(g, 1)
			} else {
				story('river_mad_story', 'Codex 5: River Hawthorne', P.river, fx('3_resources'))
				steps.push({ k: 'gain', inv: i.idx, n: 3 }, { k: 'say', text: `${i.name} gains 3 resources.` })
			}
			break
		case 6:
			close()
			if (hasFlag(g, 'gideon_stood_by_you')) {
				story('gideon_help_story', 'Codex 6: Gideon Mizrah', P.gideon, fx('gideon_relationship'))
				relChange(g, 'gideon', 1)
				xpAll(g, 1)
			} else {
				story('gideon_mad_story', 'Codex 6: Gideon Mizrah', P.gideon, fx('3_cards'))
				steps.push({ k: 'draw', inv: i.idx, n: 3 }, { k: 'say', text: `${i.name} draws 3 cards.` })
			}
			break
		case 7: {
			close()
			story('codex_7', 'Codex 7: Judith Park', P.judith)
			// the Miasmatic Shadow comes down at The Crossroads
			const cross = valeLoc(g, VALE.crossroads)!
			notice(g, { kind: 'notice', style: 'card', title: 'Miasmatic Shadow', code: FINAL.shadow, text: fx('spawn_miasmatic_shadow') })
			g.enemies.push({ uid: g.uid++, code: FINAL.shadow, damage: 0, doom: 0, exhausted: false, engaged: null, loc: cross.id, keys: [] })
			say(g, 'A Miasmatic Shadow descends on The Crossroads, scattering the tourists.')
			if (hasFlag(g, 'judith_stood_by_you') || hasFlag(g, 'thing_in_the_depths_was_defeated') || (v.rel.judith ?? 0) >= 4) {
				story('judith_2', 'Judith Park', P.judith, [fx('take_judith'), fx('judith_relationship')].join(' '))
				v.residents = v.residents.filter((r) => r.code !== P.judith)
				if (!f.allies.some((a) => a.code === P.judith)) f.allies.push({ code: P.judith, owner: i.idx })
				say(g, `${i.name} takes control of Judith Park.`)
				dawnNote(g, 'you_backed_judith_up', 'In Judith Park’s Notes: You backed Judith up.')
			} else {
				story('judith_3', 'Judith Park', P.judith, [fx('discard_card_at_random'), fx('judith_relationship')].join(' '))
				steps.push({ k: 'finalRandomDiscard', inv: i.idx })
			}
			relChange(g, 'judith', 1)
			xpAll(g, 1)
			break
		}
		case 8:
			close()
			if (hasFlag(g, 'theo_stood_by_you')) {
				story('theo_help_story', 'Codex 8: Theo Peters', P.theo, fx('theo_relationship'))
				dawnNote(g, 'theo_is_having_second_thoughts', 'In Theo Peters’ Notes: Theo is having second thoughts.')
				relChange(g, 'theo', 1)
				xpAll(g, 1)
			} else {
				story('theo_mad_story', 'Codex 8: Theo Peters', P.theo, fx('delivering_a_package'))
				f.package = true
				say(g, 'You are delivering a package to The Commons.')
			}
			break
		case 9:
			story('codex_9', 'Codex 9: Boarding House', P.boarding)
			steps.push({ k: 'dawnBoarding', inv: i.idx, done: [] })
			break
		case 10:
		case 11:
		case 14:
		case 15: {
			const pic = n === 10 ? FINAL.crossroads : n === 11 ? P.chapel : n === 14 ? P.store : P.school
			const title = `Codex ${n}: ${nameOf(pic)}`
			if (f.plan) {
				const fw = FIREWORKS[n]
				story(fw.story, title, pic, fx(fw.test))
				if (n === 11) placeResident(g, 'gideon', P.chapel)
				steps.push(fw.skills.length > 1
					? dawnAsk({
						kind: 'choose', inv: i.idx, title: `Hide the fireworks: test which skill against ${fw.diff}?`,
						options: fw.skills.map((s) => ({ id: s, label: `${SKILL_NAME[s]} (${skillValue(g, i, s)})` })),
						then: 'finalFireworkTest', data: n,
					})
					: { k: 'finalFireworkTest', inv: i.idx, data: n, choice: fw.skills[0] })
				break
			}
			if (n === 14) {
				f.store.push(i.idx)
				story('store_no_plan', title, pic, fx('search_item'))
				steps.push({ k: 'finalStoreAsk', inv: i.idx })
				break
			}
			close()
			if (n === 11) {
				story('chapel_no_plan', title, pic, fx('spawn_gideon'))
				placeResident(g, 'gideon', P.chapel)
				break
			}
			story(n === 10 ? 'crossroads_no_plan' : 'school_no_plan', title, pic, fx('draw_1_card_or_resource'))
			steps.push({ k: 'valeDrawOrGain', inv: i.idx })
			break
		}
		case 13:
			close()
			story('codex_13', 'Codex 13: The Atwood House', P.atwood, fx('codex_13_effects'))
			placeResident(g, 'leah', P.atwood)
			break
		case 16:
			close()
			if (f.package) {
				story('package_story', 'Codex 16: The Commons', P.commons, fx('theo_relationship'))
				f.package = false
				dawnNote(g, 'package_delivered', 'You delivered Theo’s package to Martha Jean.')
				relChange(g, 'theo', 1)
				xpAll(g, 1)
			}
			story('codex_16', 'Codex 16: The Commons', P.commons, FHV.rules['$ask_give_gift']?.text)
			steps.push({ k: 'dawnGift', inv: i.idx })
			break
		default:
			return
	}
	now(g, ...steps)
}

function finalStep(g: Game, s: Step) {
	const i = s.inv != null ? g.invs[s.inv] : undefined
	const f = g.final!
	const v = g.vale!
	const S = GUIDE.dawn_of_the_final_day?.story ?? {}
	switch (s.k) {
		case 'finalReinforce': {
			// a player whose investigator was killed in The Longest Night chose a new one before the prelude began
			const fresh = g.dawn!.log.filter((x) => x.startsWith('reinforced:')).map((x) => x.slice(11))
			if (!killedIn(g.dawn!.log).length) return
			const who = g.invs.filter((x) => fresh.includes(x.code))
			notice(g, { kind: 'notice', style: 'story', title: 'Reinforcements', story: 'reinforcements', code: who[0]?.code, text: who.length ? `Joining the survey: ${who.map((x) => x.name).join(', ')}.` : undefined })
			for (const x of who) say(g, `${x.name} joins the survey.`)
			return
		}
		case 'finalSetup': {
			notice(g, { kind: 'notice', style: 'card', title: 'Day Three', code: FINAL.dayThree, text: S.setup_day_three?.text })
			const gone = f.gone.map((k) => S[`remove_${k}`]?.text).filter(Boolean)
			notice(g, {
				kind: 'notice', style: 'story', title: 'Residents', story: 'gather_residents',
				text: [...gone, S.rachel_and_judith_at_crossroads?.text, S.set_aside_residents?.text, S.place_doom?.text].filter(Boolean).join(' '),
			})
			for (const k of f.gone) say(g, `${relName(k)} is removed from the game.`)
			say(g, f.gone.includes('judith') ? 'Mother Rachel is at The Crossroads.' : 'Mother Rachel and Judith Park are at The Crossroads.')
			if (f.plan) say(g, `Simeon’s plan is underway: hide ${players(g)} firework${players(g) > 1 ? 's' : ''} around the Vale (codex 10, 11, 14, 15).`)
			return
		}
		case 'finalRachel':
			if (s.choice === 'thanks') {
				notice(g, { kind: 'notice', style: 'story', title: 'Mother Rachel', story: 'rachel_3', code: VALE.rachel, text: S.increase_rachel_relationship?.text })
				dawnNote(g, 'learned_their_place', 'You learned your place.')
				relChange(g, 'rachel', 1)
			} else {
				notice(g, { kind: 'notice', style: 'story', title: 'Mother Rachel', story: 'rachel_4', code: VALE.rachel, text: S.decrease_rachel?.text })
				relChange(g, 'rachel', -1)
			}
			xpAll(g, 1)
			return
		case 'finalRandomDiscard': {
			if (!i!.hand.length) return say(g, `${i!.name} has no cards in hand to discard.`)
			const c = i!.hand[pick(i!.hand.length, rng(g))]
			say(g, `${i!.name} drops ${nameOf(c.code)} in the confusion (discarded at random).`)
			discardFromHand(g, i!, c)
			return
		}
		case 'finalFireworkTest': {
			const n = s.data as number
			const fw = FIREWORKS[n]
			const skill = s.choice as Skill
			return now(g, testStep(g, i!, skill, fw.diff, 'other', 'Hide the fireworks', { onWin: [{ k: 'finalFirework', inv: i!.idx, n }], onFail: [{ k: 'say', text: `${i!.name} fails to hide the fireworks. They may try this codex again.` }] }))
		}
		case 'finalFirework': {
			const id = String(s.n)
			if (v.codex.includes(id)) return
			v.codex.push(id)
			f.fireworks++
			notice(g, { kind: 'notice', style: 'story', title: 'The fireworks are hidden', story: 'firework_hid_success', code: VALE.simeon, text: `Hidden so far: ${f.fireworks} of ${players(g)}.` })
			say(g, `${i!.name} hides the fireworks (${f.fireworks} of ${players(g)}).`)
			return
		}
		case 'finalStoreAsk':
			if (i!.resources < 5) return say(g, `${i!.name} doesn't have 5 resources to spend at Tad's.`)
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: "Tad's General Store: spend 5 resources to search your deck for an Item card and play it, ignoring its cost?",
				options: [{ id: 'yes', label: 'Spend 5 resources and search' }], then: 'finalStorePay', optional: true,
			}
			return
		case 'finalStorePay':
			if (s.choice !== 'yes') return
			i!.resources -= 5
			say(g, `${i!.name} spends 5 resources at Tad's.`)
			return now(g, { k: 'valeSearch', inv: i!.idx, traits: ['item'], top: 0, then: 'play', title: "Tad's General Store: play an Item card, ignoring its cost" })
		case 'finalFlip': {
			const d = g.dawn!
			if (s.choice !== 'yes' || d.flipped) return
			d.flipped = true
			say(g, `${i!.name} flips the act: The Bliss.`)
			notice(g, { kind: 'notice', style: 'act', title: 'The Bliss', code: FINAL.act, text: ENC[FINAL.act]?.back })
			d.xp[i!.idx] += 2
			f.bliss = { inv: i!.idx }
			say(g, `${i!.name} (and only ${i!.name}) earns 2 bonus experience.`)
			now(g, dawnAsk({
				kind: 'choose', inv: i!.idx, title: 'The Bliss: you must either…',
				options: [
					{ id: 'trauma', label: 'Suffer 1 mental trauma', code: i!.code },
					{ id: 'madness', label: 'Add a random basic Madness weakness to your deck', sub: 'It does not count toward your deck size' },
				],
				then: 'finalBliss',
			}))
			return
		}
		case 'finalBliss': {
			const b = f.bliss!
			if (s.choice === 'trauma') {
				i!.mental++
				b.trauma = true
				dawnNote(g, `bliss:${i!.code}`, `${i!.name} looked too long into the brilliance: 1 mental trauma.`)
				return
			}
			const pool = Object.values(PCARDS).filter((c) => c.subtype === 'basicweakness' && hasTrait(c.code, 'madness')).map((c) => c.code)
			if (!pool.length) {
				i!.mental++
				b.trauma = true
				return say(g, 'No basic Madness weakness to add: 1 mental trauma instead.')
			}
			const code = pool[pick(pool.length, rng(g))]
			b.madness = code
			i!.deck = shuffle([...i!.deck, { uid: g.uid++, code }], rng(g))
			notice(g, { kind: 'notice', style: 'card', title: nameOf(code), code, text: 'Added to your deck (it does not count toward your deck size).' })
			dawnNote(g, `madness:${i!.code}:${code}`, `${i!.name} adds ${nameOf(code)} (a basic Madness weakness) to their deck.`)
			return
		}
	}
}

function finalAgendaEnds(g: Game) {
	const a = agendaCard(g)
	say(g, `The agenda advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	g.steps = []
	later(g, { k: 'end', res: hasFlag(g, 'bertie_had_an_epiphany') ? 'R2' : 'R1' })
}

/** Dawn of the Final Day ends: R1 → Dr. Marquez has a hunch, then Resolution 2 (Simeon's fireworks, bonus experience
 * locked until the next scenario is over). No resolution: 1 doom on the lead investigator next scenario, then R2. */
function finalEnding(g: Game, res: string) {
	const d = g.dawn!
	const f = g.final!
	const note = (flag: string, line: string) => dawnNote(g, flag, line)
	if (res === 'no_resolution') note('doom_on_lead', 'Place 1 doom on the lead investigator’s investigator card at the start of the next scenario.')
	if (res === 'R1') {
		note('dr_marquez_has_a_hunch', 'Dr. Marquez has a hunch.')
		if (hasFlag(g, 'dr_marquez_has_a_plan') && !d.flags.includes('dr_marquez_ready_for_fate_of_vale')) d.flags.push('dr_marquez_ready_for_fate_of_vale')
	}
	if (f.plan) {
		d.flags.push(`plan_is_underway_count:${f.fireworks}`)
		if (f.fireworks >= players(g)) note('the_vale_is_full_of_fireworks', `${f.fireworks} fireworks hidden: the Vale is full of fireworks.`)
		else say(g, `Only ${f.fireworks} of ${players(g)} fireworks were hidden.`)
	}
	g.over = { resolution: res, xp: 0, trauma: {}, bonusXp: 0, log: [...d.notes] }
	g.steps = []
	return res
}

// ================================================================ Hemlock House (The Feast of Hemlock Vale, Day 2 survey)
// The old Hemlock manor, four floors of rooms in three columns, each connected to the rooms next to it. Something lives
// in its walls: rooms flip over to their enemy-location side (Living Bedroom, Living Parlor…), which fight, attack the
// investigators in them and, when defeated, fall into the victory display while the rooms above slide down a floor.
// Act 1: seal rooms (clues) or tear them down until 7 are sealed and/or in the victory display. Then either The Heart
// of the House (the Shapeless Cellar) or Against the House (bring every room down). The Predatory House's bag decides
// when the house strikes.
export const HOUSE = {
	scenario: '10523',
	story: '10524',
	storyB: '10524b',
	agendas: ['10525', '10527', '10528'],
	agendaV1: '10526',
	acts: ['10529'],
	against: '10530',
	heart: '10531',
	bedrooms: ['10532', '10533', '10534', '10535'],
	washrooms: ['10536', '10537', '10538'],
	libraries: ['10539', '10540'],
	parlor: '10541',
	dining: '10542',
	foyer: '10543',
	spawn: '10544',
	walls: '10545',
	pulled: '10546',
	cellar: '10547',
	sylvie: '10548',
	shadow: '10724',
	whispers: '10725',
	mutations: '10726',
	rot: '10727',
	enervation: '10728',
	desiccation: '10729',
	fire: '10743',
	rats: '01159',
	locked: '01174',
	downpour: '10678',
	dayTwo: '10677',
	rosa: '10702',
}
/** "Living X gets +N [per_investigator] health." */
const LIVING_HP: Record<string, number> = { '10532b': 2, '10533b': 2, '10534b': 2, '10535b': 2, '10539b': 1, '10540b': 1, '10541b': 2, '10542b': 2 }
/** The six rooms of the 2nd and 3rd floors (the campaign guide's Location Placement: x = column, y = 4 − floor). */
const HOUSE_RANDOM_AT: [number, number][] = [[0, 2], [1, 2], [2, 2], [0, 1], [1, 1], [2, 1]]
export const isHouse = (g: Game) => g.scenario === 'hemlock_house'
/** Floor number (the Cellar is 0). */
export const floorOf = (l: Location) => 4 - l.y
/** An enemy-location (the Living side, or the Shapeless Cellar). */
export const isLiving = (l: Location) => l.code.endsWith('b') || l.code === HOUSE.cellar
const baseCode = (code: string) => code.replace(/b$/, '')
/** The enemy that is this location (enemy-locations only). */
export const siteEnemy = (g: Game, l: Location) => g.enemies.find((e) => e.site === l.id)
/** Seals in play. */
export const houseSeals = (g: Game) => g.locs.reduce((n, l) => n + (l.seal ?? 0), 0)
/** Can this location be investigated (a Locked Door)? */
export function canInvestigate(g: Game, l: Location) {
	return l.revealed && !g.lair?.attached.some((a) => a.code === LAIR.locked && a.loc === l.id) && !g.house?.attached.some((a) => a.code === HOUSE.locked && a.loc === l.id) && !g.elina?.attached.some((a) => a.code === ELINA.locked && a.loc === l.id) && !g.job?.attached.some((a) => a.code === JOB.locked && a.loc === l.id)
}
/** Is Fungal Rot blanking this asset's text box? */
export function blanked(g: Game, uid: number) {
	return !!(g.house ?? g.night ?? g.heath)?.rot.some((r) => r.asset === uid)
}

function houseConnected(g: Game, l: Location): string[] {
	const h = g.house!
	const out = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => locAt(g, l.x + dx, l.y + dy)?.id).filter((x): x is string => !!x)
	// a secret passage: each copy of Library is connected to it, and vice versa
	if (h.passages.length) {
		const libs = g.locs.filter((x) => HOUSE.libraries.includes(baseCode(x.code))).map((x) => x.id)
		if (HOUSE.libraries.includes(baseCode(l.code))) out.push(...h.passages)
		if (h.passages.includes(l.id)) out.push(...libs)
	}
	return [...new Set(out)].filter((id) => id !== l.id && g.locs.some((x) => x.id === id))
}
function houseShroud(g: Game, l: Location, s: number) {
	// Bedroom: X is 1 more than this location's floor number
	if (HOUSE.bedrooms.includes(l.code)) return floorOf(l) + 1
	return s
}
function houseHp(g: Game, e: Enemy) {
	const c = card(e.code) as { hp?: number; hpPer?: boolean }
	let hp = (c.hp ?? 1) * (c.hpPer ? players(g) : 1) + (LIVING_HP[e.code] ?? 0) * players(g)
	// Grappling Spawn: +X health, X is its current floor (to a minimum of +1)
	if (e.code === HOUSE.spawn) hp += Math.max(1, floorOf(loc(g, e.loc) ?? ({ y: 3 } as Location)))
	return hp
}

function setupHouse(g: Game, s: Setup) {
	const sv = s.vale
	const flags = sv?.flags ?? []
	g.vale = { day: 2, time: 'day', codex: [], store: [], residents: [], rel: { ...(sv?.rel ?? {}) }, why: sv?.why, added: [...(sv?.added ?? [])], round: [] }
	for (const t of g.vale.added) g.bag.push(t)
	const h: HouseState = {
		pred: [], predAside: [], bagMade: false, allies: [], hurt: {}, aside: [], extra: {}, massive: [],
		// Day 2: Gideon (codex 6) and Theo (codex 8) aren't here
		codex: ['c6', 'c8'],
		attached: [], rot: [], desiccation: 0, passages: [], libraries: [], defeated: 0, used: [], lose: {}, notes: [], xp: 0,
	}
	g.house = h
	// the 1st floor in a row; six random rooms on the 2nd and 3rd floors; a random Bedroom on the 4th floor, middle column
	const beds = shuffle(HOUSE.bedrooms, rng(g))
	const pool = shuffle([...beds.slice(1), ...HOUSE.washrooms, ...HOUSE.libraries], rng(g))
	addLoc(g, HOUSE.parlor, 0, 3)
	addLoc(g, HOUSE.foyer, 1, 3)
	addLoc(g, HOUSE.dining, 2, 3)
	HOUSE_RANDOM_AT.forEach(([x, y], k) => addLoc(g, pool[k], x, y))
	const top = addLoc(g, beds[0], 1, 0)
	for (const l of g.locs) {
		l.revealed = true
		l.clues = clueValue(g, l.code)
	}
	const foyer = g.locs.find((l) => l.code === HOUSE.foyer)!
	for (const i of g.invs) i.loc = foyer.id
	// residents (Day 2): William at the Bedroom on the 4th floor; Judith in the Parlor if she isn't crossed out
	const v = g.vale
	if (!crossedOut(flags, 'william')) v.residents.push({ code: VALE.william, loc: top.id })
	else h.codex.push('c4', 'sigma')
	if (!crossedOut(flags, 'judith') && inLog(v.rel, flags, 'judith')) v.residents.push({ code: VALE.judith, loc: g.locs.find((l) => l.code === HOUSE.parlor)!.id })
	else h.codex.push('c7', 'sigma')
	// encounter deck (Out of the Walls, Pulled In and the Fire! wait until the house wakes)
	const enc: string[] = []
	g.setAside = [HOUSE.cellar, HOUSE.story, HOUSE.heart, HOUSE.against]
	for (const c of Object.values(ENC)) {
		if (!['hemlock_house', 'agents_of_the_colour', 'blight', 'fire', 'transfiguration', 'locked_doors', 'rats', 'the_second_day'].includes(c.set)) continue
		if (!['enemy', 'treachery'].includes(c.type)) continue
		for (let k = 0; k < c.qty; k++) ([HOUSE.walls, HOUSE.pulled, HOUSE.fire].includes(c.code) ? g.setAside : enc).push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	// what each investigator kept from the prelude (their opening hand), trauma, and The Hemlock Curse
	g.invs.forEach((i, k) => {
		const t = s.trauma?.[k]
		if (t) {
			i.damage = t.physical ?? 0
			i.horror = t.mental ?? 0
		}
		const c = s.carry?.[k]
		if (c) {
			for (const code of c.hand) {
				const at = i.deck.findIndex((x) => x.code === code)
				if (at >= 0) i.hand.push(...i.deck.splice(at, 1))
			}
			if (c.asset) {
				const at = i.deck.findIndex((x) => x.code === c.asset)
				if (at >= 0) i.play.push(inPlay(g, i.deck.splice(at, 1)[0], i.idx))
			}
			i.resources = Math.min(5, c.resources)
			i.clues = c.clues
		}
		if (flags.includes(`curse_opening:${i.code}`) && !i.hand.some((x) => x.code === HEMLOCK_CURSE)) {
			const from = i.deck.some((x) => x.code === HEMLOCK_CURSE) ? i.deck : i.discard
			const at = from.findIndex((x) => x.code === HEMLOCK_CURSE)
			if (at >= 0) {
				i.hand.push(...from.splice(at, 1))
				say(g, `${i.name} begins with The Hemlock Curse in their opening hand.`)
			}
		}
		if (!c) drawOpening(g, i)
	})
	say(g, 'Day Two. Hemlock House: the survey of the old manor begins.')
	notice(g, { kind: 'notice', style: 'card', title: 'Day Two', code: HOUSE.dayTwo })
	const S = GUIDE.hemlock_house?.story ?? {}
	const who = [v.residents.some((r) => r.code === VALE.william) && S.setup_william?.text, v.residents.some((r) => r.code === VALE.judith) && S.setup_judith?.text].filter(Boolean)
	if (who.length) notice(g, { kind: 'notice', style: 'story', title: 'Residents', code: VALE.william, text: who.join(' ') })
	g.steps = []
	g.invs.forEach((i, k) => {
		if (!s.carry?.[k]) later(g, { k: 'mulligan', inv: i.idx })
	})
	later(g, { k: 'phase', p: 'investigation' })
}

function houseTurnStart(g: Game, i: Investigator) {
	const h = g.house!
	h.extra[i.idx] = []
	// Downpour in the mythos phase: the actions are lost from this turn
	const n = h.lose[i.idx] ?? 0
	if (n) {
		i.actions = Math.max(0, i.actions - n)
		delete h.lose[i.idx]
		say(g, `${i.name} loses ${n} action${n > 1 ? 's' : ''} to the downpour.`)
	}
}

// ---------------------------------------------------------------- distances and paths
function pathTo(g: Game, from: string, to: string): string[] {
	const prev: Record<string, string | null> = { [from]: null }
	const q = [from]
	while (q.length) {
		const cur = q.shift()!
		if (cur === to) break
		for (const n of connected(g, cur)) if (!(n in prev)) (prev[n] = cur), q.push(n)
	}
	if (!(to in prev)) return []
	const path: string[] = []
	for (let c: string | null = to; c && c !== from; c = prev[c]) path.unshift(c)
	return path
}
/** Move one location at a time. */
function walk(g: Game, i: Investigator, to: string) {
	for (const id of pathTo(g, i.loc!, to)) moveTo(g, i, id, true)
}
/** The nearest of these locations to a starting point (all those tied). */
function nearest(g: Game, from: string | null, ids: string[]): string[] {
	if (!from || !ids.length) return ids
	const d = distances(g, from)
	const reach = ids.filter((id) => d[id] != null)
	if (!reach.length) return ids
	const m = Math.min(...reach.map((id) => d[id]))
	return reach.filter((id) => d[id] === m)
}
const unsealedDormant = (g: Game) => g.locs.filter((l) => !isLiving(l) && !l.seal).map((l) => l.id)
/** "The unsealed Dormant location nearest to the most investigators." */
function nearestToMost(g: Game): string[] {
	const cand = unsealedDormant(g)
	const count: Record<string, number> = {}
	for (const i of active(g)) if (i.loc) count[i.loc] = (count[i.loc] ?? 0) + 1
	const most = Math.max(0, ...Object.values(count))
	const crowds = Object.keys(count).filter((id) => count[id] === most)
	if (!crowds.length) return cand.slice(0, 1)
	let best: string[] = []
	let bd = 99
	for (const c of crowds) {
		const d = distances(g, c)
		for (const id of cand) {
			const x = d[id] ?? 50
			if (x < bd) (bd = x), (best = [id])
			else if (x === bd && !best.includes(id)) best.push(id)
		}
	}
	return best
}
/** Flip one of these rooms (the lead investigator picks if there's a tie). */
function flipOne(g: Game, ids: string[], why: string) {
	if (!ids.length) return say(g, `${why}: there is no unsealed Dormant room left to wake.`)
	if (ids.length === 1) return flipToEnemy(g, loc(g, ids[0])!)
	g.prompt = {
		kind: 'choose', inv: g.lead, title: `${why}: which room wakes? (they are equally near)`,
		options: ids.map((id) => ({ id, label: nameOf(loc(g, id)!.code), code: loc(g, id)!.code })),
		then: 'houseFlipPick',
	}
}

// ---------------------------------------------------------------- the house wakes
/** Flip a Dormant room to its enemy-location side (tokens and everything in it stay). */
function flipToEnemy(g: Game, l: Location) {
	if (isLiving(l) || !ENC[l.code + 'b']) return
	const was = nameOf(l.code)
	l.code = l.code + 'b'
	const e: Enemy = { uid: g.uid++, code: l.code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: l.id, keys: [], site: l.id }
	g.enemies.push(e)
	say(g, `The ${was} comes alive: ${nameOf(l.code)}!`)
	notice(g, { kind: 'notice', style: 'card', title: nameOf(l.code), code: l.code, text: card(l.code).text })
	const here = active(g).filter((i) => i.loc === l.id)
	const near = active(g).filter((i) => i.loc && (i.loc === l.id || connected(g, l.id).includes(i.loc)))
	const attackAll = () => here.map((i): Step => ({ k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false, force: true }))
	const steps: Step[] = []
	switch (l.code) {
		case '10532b':
			l.doom += 1
			say(g, 'A doom token appears on the Living Bedroom.')
			steps.push({ k: 'checkDoom' })
			break
		case '10533b':
		case '10535b':
		case '10541b':
		case '10543b':
			steps.push(...attackAll())
			break
		case '10536b':
		case '10537b':
			if (l.clues > 0) steps.push(...attackAll())
			break
		case '10534b':
		case '10542b':
			steps.push({ k: 'housePredation' })
			break
		case '10538b':
			for (const i of here) steps.push({ k: 'houseDiscardRandom', inv: i.idx, n: l.clues, src: nameOf(l.code) })
			break
		case '10539b':
			for (const i of near) {
				i.resources = Math.max(0, i.resources - 2)
				say(g, `${nameOf(l.code)}: ${i.name} loses 2 resources.`)
			}
			break
		case '10540b':
			for (const i of near) steps.push({ k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: nameOf(l.code) })
			break
	}
	now(g, ...steps)
}
/** Back to the location side (The Heart of the House is laid to rest). */
function flipToDormant(g: Game, l: Location) {
	if (!l.code.endsWith('b')) return
	g.enemies = g.enemies.filter((e) => e.site !== l.id)
	l.code = baseCode(l.code)
}

/** An enemy-location is defeated: to the victory display; the rooms above slide down a floor. */
function houseLocDefeated(g: Game, e: Enemy) {
	const l = loc(g, e.site!)
	g.enemies = g.enemies.filter((x) => x !== e)
	if (l) houseRemoveLoc(g, l)
}
function houseRemoveLoc(g: Game, l: Location) {
	const h = g.house!
	const v = g.vale!
	g.enemies = g.enemies.filter((x) => x.site !== l.id)
	g.victory.push(l.code)
	h.defeated++
	say(g, `${nameOf(l.code)} collapses into ruin and is added to the victory display.`)
	notice(g, { kind: 'notice', style: 'story', title: `${nameOf(l.code)} collapses`, code: l.code, text: 'Defeated enemy-locations go to the victory display, leaving an empty space. Each room above it slides down one floor, and everything that was in this room moves to the room that takes its place.' })
	const invs = g.invs.filter((x) => x.loc === l.id).map((x) => x.idx)
	const enemies = g.enemies.filter((x) => x.loc === l.id).map((x) => x.uid)
	const residents = v.residents.filter((r) => r.loc === l.id).map((r) => r.code)
	for (const a of h.attached.filter((a) => a.loc === l.id)) g.encDiscard.push(a.code)
	h.attached = h.attached.filter((a) => a.loc !== l.id)
	h.passages = h.passages.filter((id) => id !== l.id)
	const { x, y } = l
	g.locs = g.locs.filter((o) => o !== l)
	// each room above it slides down one floor
	for (const o of g.locs.filter((o) => o.x === x && o.y < y)) o.y += 1
	const into = locAt(g, x, y)
	let cands = into ? [into.id] : g.locs.filter((o) => Math.abs(o.x - x) + Math.abs(o.y - y) === 1).map((o) => o.id)
	if (!cands.length && g.locs.length) {
		const m = Math.min(...g.locs.map((o) => Math.abs(o.x - x) + Math.abs(o.y - y)))
		cands = g.locs.filter((o) => Math.abs(o.x - x) + Math.abs(o.y - y) === m).map((o) => o.id)
	}
	// the whole middle column is gone: the left column slides next to the right one
	if (!g.locs.some((o) => o.x === 1) && g.locs.some((o) => o.x === 0)) for (const o of g.locs.filter((o) => o.x === 0)) o.x = 1
	const after: Step[] = []
	if (l.code === HOUSE.cellar && h.act2 === 'heart') after.push({ k: 'advanceAct' })
	if (!g.locs.length) {
		// Against the House: no locations in play — advance before anyone is lost with the house
		if (h.act2 === 'against') return now(g, { k: 'advanceAct' })
		for (const i of active(g)) (i.defeated = true), say(g, `${i.name} is buried in the rubble.`)
		g.steps = []
		return later(g, { k: 'end', res: 'no_resolution' })
	}
	const what = { invs, enemies, residents }
	if (cands.length === 1 || (!invs.length && !enemies.length && !residents.length)) {
		housePlace(g, cands[0], what)
		return now(g, ...after)
	}
	g.prompt = {
		kind: 'choose', inv: g.lead, title: `Where does everything in the ${nameOf(l.code)} go? (an adjacent room)`,
		options: cands.map((id) => ({ id, label: nameOf(loc(g, id)!.code), code: loc(g, id)!.code })),
		then: 'housePlacePick', data: what,
	}
	now(g, ...after)
}
function housePlace(g: Game, at: string, what: { invs: number[]; enemies: number[]; residents: string[] }) {
	const to = loc(g, at)
	if (!to) return
	for (const k of what.invs) g.invs[k].loc = at
	for (const uid of what.enemies) {
		const e = enemy(g, uid)
		if (e) e.loc = at
	}
	for (const r of g.vale!.residents) if (what.residents.includes(r.code)) r.loc = at
	if (what.invs.length) say(g, `The investigators tumble into the ${nameOf(to.code)}.`)
	engageAll(g)
}

// ---------------------------------------------------------------- the predation bag
const TOK_NAME: Record<string, string> = { cultist: 'cultist ⛧', tablet: 'tablet ▤', elder_thing: 'elder thing ✺' }
function predation(g: Game) {
	const h = g.house!
	if (!h.bagMade) return
	if (h.cancelPred) {
		h.cancelPred = false
		return say(g, 'Gideon’s tale distracts the house: the predation is cancelled.')
	}
	if (!h.pred.length) {
		h.pred = h.predAside
		h.predAside = []
	}
	if (!h.pred.length) return
	const tok = h.pred.splice(pick(h.pred.length, rng(g)), 1)[0]
	const fx: Record<string, string> = {
		cultist: 'Set this token aside. The house only shifts in its sleep.',
		tablet: 'Each enemy-location attacks each investigator at it. If no attack was made, the lead investigator draws the top card of the encounter deck. The token and each set-aside token go back into the predation bag.',
		elder_thing: 'Set this token aside. The unsealed Dormant room nearest to the lead investigator comes alive.',
	}
	say(g, `Predation test: ${TOK_NAME[tok] ?? tok}.`)
	notice(g, { kind: 'notice', style: 'story', title: `Predation test: ${TOK_NAME[tok] ?? tok}`, code: HOUSE.storyB, text: fx[tok] ?? '' })
	if (tok === 'tablet') {
		const steps: Step[] = []
		for (const e of g.enemies.filter((e) => e.site)) for (const i of active(g).filter((i) => i.loc === e.loc)) steps.push({ k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false, force: true })
		h.pred.push(tok, ...h.predAside)
		h.predAside = []
		if (!steps.length) {
			const lead = g.invs[g.lead]
			if (lead && !isOut(lead)) steps.push({ k: 'mythosDraw', inv: lead.idx })
		}
		return now(g, ...steps)
	}
	h.predAside.push(tok)
	if (tok === 'elder_thing') {
		const lead = g.invs[g.lead]
		return flipOne(g, nearest(g, lead?.loc ?? null, unsealedDormant(g)), 'Predation')
	}
}

// ---------------------------------------------------------------- agenda and act
function houseAgenda(g: Game) {
	const h = g.house!
	const a = agendaCard(g)
	say(g, `The agenda advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	g.agenda.doom = 0
	for (const e of g.enemies) e.doom = 0
	for (const l of g.locs) l.doom = 0
	if (g.agenda.stage === 1) {
		// The Living House: Out of the Walls and Pulled In join the encounter deck; a room wakes; The Predatory House
		const extra = g.setAside.filter((c) => c === HOUSE.walls || c === HOUSE.pulled)
		g.setAside = g.setAside.filter((c) => c !== HOUSE.walls && c !== HOUSE.pulled)
		g.encDeck = shuffle([...g.encDeck, ...g.encDiscard, ...extra], rng(g))
		g.encDiscard = []
		g.agenda.stage = 2
		take(g.setAside, HOUSE.story)
		h.pred = ['cultist', 'tablet', 'elder_thing', 'cultist']
		h.bagMade = true
		notice(g, { kind: 'notice', style: 'card', title: 'The Predatory House', code: HOUSE.story, text: card(HOUSE.story).text })
		notice(g, { kind: 'notice', style: 'card', title: 'Predation Test', code: HOUSE.storyB, text: card(HOUSE.storyB).text })
		say(g, 'The predation bag: cultist, cultist, tablet, elder thing (Day 2).')
		return flipOne(g, nearestToMost(g), 'The Living House')
	}
	if (g.agenda.stage === 2) {
		// Dark and Stormy: a room wakes; lightning sets the top floor on fire
		g.agenda.stage = 3
		const fires = g.setAside.filter((c) => c === HOUSE.fire)
		g.setAside = g.setAside.filter((c) => c !== HOUSE.fire)
		const highest = Math.min(...g.locs.map((l) => l.y))
		const target = g.locs.filter((l) => l.y === highest).sort((a, b) => a.x - b.x)[0]
		if (target && fires.length) {
			fires.pop()
			h.attached.push({ uid: g.uid++, code: HOUSE.fire, loc: target.id })
			say(g, `Lightning strikes! The ${nameOf(target.code)} is on fire.`)
		}
		g.encDeck = shuffle([...g.encDeck, ...g.encDiscard, ...fires], rng(g))
		g.encDiscard = []
		return flipOne(g, nearestToMost(g), 'Dark and Stormy')
	}
	// The Walls Close In…: each surviving investigator who has not resigned is defeated and suffers 1 mental trauma
	for (const i of active(g)) {
		i.defeated = true
		i.mental++
		say(g, `${i.name} is defeated and suffers 1 mental trauma.`)
	}
	g.steps = []
	later(g, { k: 'end', res: 'no_resolution' })
}

function houseAct(g: Game) {
	const h = g.house!
	const a = actCard(g)
	if (g.act.stage === 2) {
		say(g, `The act advances: ${a.backName}.`)
		notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
		if (h.act2 === 'heart') {
			// Laid to Rest: flip each enemy-location to its location side; seal each unsealed Dormant room
			for (const l of g.locs) flipToDormant(g, l)
			for (const l of g.locs) if (!isLiving(l) && !l.seal) l.seal = 1
		}
		g.steps = []
		return later(g, { k: 'end', res: 'R1' })
	}
	say(g, `The act advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	const seals = houseSeals(g)
	if (seals > h.defeated) return houseActTwo(g, 'heart')
	if (h.defeated > seals) return houseActTwo(g, 'against')
	g.prompt = {
		kind: 'choose', inv: g.lead, title: `As many seals (${seals}) as enemy-locations in the victory display (${h.defeated}): which way now?`,
		options: [
			{ id: 'heart', label: 'Seal the house: The Heart of the House (the Shapeless Cellar)', code: HOUSE.heart },
			{ id: 'against', label: 'Bring the house down: Against the House', code: HOUSE.against },
		],
		then: 'houseActPick',
	}
}
function houseActTwo(g: Game, which: 'heart' | 'against') {
	const h = g.house!
	h.act2 = which
	g.act.stage = 2
	take(g.setAside, which === 'heart' ? HOUSE.heart : HOUSE.against)
	take(g.setAside, which === 'heart' ? HOUSE.against : HOUSE.heart)
	if (which === 'against') return say(g, 'Against the House: bring this house down!')
	// the Shapeless Cellar, on the Cellar floor, as close to the middle column as possible
	take(g.setAside, HOUSE.cellar)
	const cols = [...new Set(g.locs.map((l) => l.x))]
	const x = cols.length ? cols.sort((a, b) => Math.abs(a - 1) - Math.abs(b - 1) || a - b)[0] : 1
	const l = addLoc(g, HOUSE.cellar, x, 4)
	l.revealed = true
	l.clues = clueValue(g, HOUSE.cellar)
	g.enemies.push({ uid: g.uid++, code: HOUSE.cellar, damage: 0, doom: 0, exhausted: false, engaged: null, loc: l.id, keys: [], site: l.id })
	say(g, 'A noisome screech shakes the foundations: the Shapeless Cellar opens below.')
	notice(g, { kind: 'notice', style: 'card', title: 'Shapeless Cellar', code: HOUSE.cellar, text: card(HOUSE.cellar).text })
}

// ---------------------------------------------------------------- abilities on the rooms
export function houseLocAbilities(g: Game, i: Investigator, l: Location) {
	const h = g.house!
	const pi = players(g)
	const out: { what: string; label: string; action: boolean; code?: string }[] = []
	const dormant = !isLiving(l)
	const here = active(g).filter((x) => x.loc === l.id)
	const clues = here.reduce((n, x) => n + x.clues, 0)
	if ((g.act.stage === 1 || h.act2 === 'heart') && dormant && !l.seal && clues >= pi)
		out.push({ what: 'seal', label: `Spend ${pi} clue${pi > 1 ? 's' : ''} as a group: place a seal on the ${nameOf(l.code)}`, action: true, code: actCard(g).code })
	if (g.agenda.stage >= 2 && dormant) {
		if (!l.seal && i.clues >= pi) out.push({ what: 'stirClues', label: `Place ${pi} of your clues on it: wake the ${nameOf(l.code)} (flip it to its enemy-location side)`, action: false, code: agendaCard(g).code })
		if (l.seal) out.push({ what: 'stirSeal', label: `Remove its seal: wake the ${nameOf(l.code)} (flip it to its enemy-location side)`, action: false, code: agendaCard(g).code })
	}
	const below = locAt(g, l.x, l.y + 1)
	if (HOUSE.washrooms.includes(l.code) && l.clues > 0 && below && !h.used.includes(`wash${l.id}@turn`))
		out.push({ what: 'wash', label: `Move 1 clue down to the ${nameOf(below.code)} (once per turn)`, action: false })
	if (l.code === HOUSE.parlor && i.clues >= 1 && !h.used.includes('parlor@round') && g.enemies.some((e) => e.loc && connected(g, l.id).includes(e.loc)))
		out.push({ what: 'parlor', label: 'Spend 1 clue: deal 2 damage to an enemy at a connecting location (once per round)', action: true })
	if (l.code === HOUSE.foyer && !h.used.includes('foyer@turn') && connected(g, l.id).length) out.push({ what: 'foyerMove', label: 'Move to a connecting location (once per turn)', action: false })
	if (l.code === HOUSE.foyer || l.code === HOUSE.foyer + 'b') out.push({ what: 'resign', label: 'Resign: you flee the house', action: true })
	for (const a of h.attached.filter((a) => a.loc === l.id)) {
		if (a.code === HOUSE.fire) out.push({ what: `fire:${a.uid}`, label: 'Put out the Fire!: test Agility (4)', action: true, code: HOUSE.fire })
		if (a.code === HOUSE.locked) out.push({ what: `locked:${a.uid}`, label: 'Locked Door: test Combat or Agility (4)', action: true, code: HOUSE.locked })
	}
	return out
}

function houseLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const h = g.house!
	const pi = players(g)
	if (what.startsWith('fire:')) return now(g, testStep(g, i, 'a', 4, 'other', 'Fire!', { onWin: [{ k: 'houseUnattach', uid: Number(what.slice(5)) }] }))
	if (what.startsWith('locked:')) {
		g.prompt = {
			kind: 'choose', inv: i.idx, title: 'Locked Door: break it down (Combat) or pick the locks (Agility)? (4)',
			options: (['c', 'a'] as Skill[]).map((s) => ({ id: s, label: `${SKILL_NAME[s]} (${skillValue(g, i, s)})` })),
			then: 'houseLockedTest', data: Number(what.slice(7)),
		}
		return
	}
	switch (what) {
		case 'seal': {
			let need = pi
			for (const x of [i, ...active(g).filter((x) => x.loc === l.id && x !== i)]) {
				const k = Math.min(need, x.clues)
				x.clues -= k
				need -= k
			}
			l.seal = (l.seal ?? 0) + 1
			say(g, `The investigators nail planks over the cracks and paint the walls with the foul mixture: the ${nameOf(l.code)} is sealed (${houseSeals(g)} seal${houseSeals(g) === 1 ? '' : 's'}).`)
			// Bedroom: after you place a seal on this location, draw 1 card or gain 2 resources
			if (HOUSE.bedrooms.includes(l.code))
				g.prompt = {
					kind: 'choose', inv: i.idx, title: 'Bedroom: draw 1 card or gain 2 resources?',
					options: [
						{ id: 'draw', label: 'Draw 1 card' },
						{ id: 'gain', label: 'Gain 2 resources' },
					],
					then: 'houseBedroom', optional: true,
				}
			return
		}
		case 'stirClues':
			i.clues -= pi
			l.clues += pi
			say(g, `${i.name} places ${pi} clue${pi > 1 ? 's' : ''} on the ${nameOf(l.code)}…`)
			return flipToEnemy(g, l)
		case 'stirSeal':
			l.seal = Math.max(0, (l.seal ?? 0) - 1)
			say(g, `${i.name} tears the seal off the ${nameOf(l.code)}…`)
			return flipToEnemy(g, l)
		case 'wash': {
			const below = locAt(g, l.x, l.y + 1)
			if (!below || l.clues < 1) return
			h.used.push(`wash${l.id}@turn`)
			l.clues--
			below.clues++
			return say(g, `A clue washes down the drain from the ${nameOf(l.code)} to the ${nameOf(below.code)}.`)
		}
		case 'parlor': {
			h.used.push('parlor@round')
			i.clues--
			const opts = g.enemies.filter((e) => e.loc && connected(g, l.id).includes(e.loc))
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Parlor: deal 2 damage to which enemy?',
				options: opts.map((e) => ({ id: String(e.uid), label: `${nameOf(e.code)}${e.site ? '' : ` (at the ${nameOf(loc(g, e.loc)!.code)})`}`, code: e.code })),
				then: 'houseParlorPick',
			}
			return
		}
		case 'foyerMove':
			h.used.push('foyer@turn')
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Foyer: move to a connecting location',
				options: connected(g, l.id).map((id) => ({ id, label: nameOf(loc(g, id)!.code), code: loc(g, id)!.code })),
				then: 'pickMove', optional: true,
			}
			return
		case 'resign':
			i.resigned = true
			for (const e of g.enemies) if (e.engaged === i.idx) e.engaged = null
			say(g, `${i.name} bursts through the front door and flees the house (resigned).`)
			houseGone(g, i)
			if (i.idx === g.lead && active(g).length) g.lead = active(g)[0].idx
			if (!active(g).length) {
				g.steps = []
				return later(g, { k: 'end', res: 'no_resolution' })
			}
			return now(g, { k: 'endTurn', inv: i.idx })
	}
}

function houseDiscovered(g: Game, i: Investigator, l: Location) {
	const h = g.house!
	if (l.clues > 0) return
	// Library: after you discover the last clue, you find a secret passage (once per game)
	if (HOUSE.libraries.includes(l.code) && !h.libraries.includes(l.id) && g.locs.length > 1) {
		h.libraries.push(l.id)
		later(g, {
			k: 'houseAsk',
			p: {
				kind: 'choose', inv: i.idx, title: 'Library: you find a secret passage! Where does it lead? (it connects to each Library)',
				options: g.locs.filter((x) => x.id !== l.id && !h.passages.includes(x.id)).map((x) => ({ id: x.id, label: nameOf(x.code), code: x.code })),
				then: 'housePassage', optional: true,
			},
		})
	}
	// Dining Room: after you discover the last clue here, discard 1 card at random from your hand
	if (l.code === HOUSE.dining) later(g, { k: 'houseDiscardRandom', inv: i.idx, n: 1, src: 'Dining Room' })
	// Shapeless Cellar: with no clues on it, it goes to the victory display
	if (l.code === HOUSE.cellar) later(g, { k: 'houseCellarGone', loc: l.id })
	// Dr. Rosa Marquez: after you discover the last clue at your location, (codex Θ)
	if (i.play.some((c) => c.code === HOUSE.rosa) && !h.codex.includes('theta')) later(g, { k: 'houseTheta', inv: i.idx })
}

/** An investigator leaves the house: the residents with them are set aside. */
function houseGone(g: Game, i: Investigator) {
	const h = g.house!
	for (const a of h.allies.filter((a) => a.owner === i.idx)) h.aside.push(a.code)
	h.allies = h.allies.filter((a) => a.owner !== i.idx)
}
function houseHurt(g: Game, code: string, d: number, hh: number) {
	const h = g.house!
	const c = ENC[code] as ECardLike
	const cur = (h.hurt[code] ??= { d: 0, h: 0 })
	cur.d += d
	cur.h += hh
	if ((c.hp != null && cur.d >= c.hp) || (c.san != null && cur.h >= c.san)) {
		h.allies = h.allies.filter((a) => a.code !== code)
		g.vale!.residents = g.vale!.residents.filter((r) => r.code !== code)
		h.aside.push(code)
		delete h.hurt[code]
		const key = RESIDENT_KEY[code]
		if (key) g.vale!.rel[key] = Math.max(0, (g.vale!.rel[key] ?? 0) - 1)
		say(g, `${nameOf(code)} is defeated and set aside. Their Relationship Level decreases.`)
		if (key) h.notes.push(`${nameOf(code)} was defeated: decrease their Relationship Level.`)
	}
}

// ---------------------------------------------------------------- residents and the codex
/** Where a resident is: at a location, or with the investigator who controls them. */
function residentLoc(g: Game, code: string): string | null {
	const r = g.vale!.residents.find((x) => x.code === code)
	if (r) return r.loc
	const a = g.house?.allies.find((x) => x.code === code)
	return a ? g.invs[a.owner].loc : null
}
/** Are William Hemlock and Judith Park at the same location? */
export function reunited(g: Game) {
	const w = residentLoc(g, VALE.william)
	return !!w && w === residentLoc(g, VALE.judith)
}
export function houseParleyOpen(g: Game, code: string) {
	const h = g.house!
	const k = code === VALE.william ? '4' : code === VALE.judith ? '7' : ''
	if (!k || h.codex.includes('c' + k)) return false
	// after the first reading, "you may trigger this codex again if both … are at the same location"
	return !h.codex.includes(`c${k}asked`) || reunited(g)
}
function houseCodex(g: Game, i: Investigator, n: number) {
	const h = g.house!
	if (n !== 4 && n !== 7) return
	const S = GUIDE.hemlock_house?.story ?? {}
	const k = String(n)
	if (!houseParleyOpen(g, n === 4 ? VALE.william : VALE.judith)) return
	const who = n === 4 ? VALE.william : VALE.judith
	const title = `Codex ${n}: ${nameOf(who)}`
	const first = !h.codex.includes(`c${k}asked`)
	if (first) h.codex.push(`c${k}asked`)
	say(g, `${title}.`)
	if (reunited(g)) {
		h.codex.push('c' + k)
		notice(g, { kind: 'notice', style: 'story', title, story: `codex_${k}_day_2_william_judith_reunited_story`, code: who, text: S[`codex_${k}_day_2_william_judith_reunited_effects`]?.text })
		return now(g, { k: 'houseSigma', inv: i.idx })
	}
	notice(g, { kind: 'notice', style: 'story', title, story: `codex_${k}_day_2_william_not_reunited_story`, code: who, text: S[`codex_${k}_day_2_william_not_reunited_effects`]?.text })
	g.vale!.residents = g.vale!.residents.filter((r) => r.code !== who)
	if (!h.allies.some((a) => a.code === who)) h.allies.push({ code: who, owner: i.idx })
	say(g, `${i.name} takes control of ${nameOf(who)}.`)
}
function removeResident(g: Game, code: string) {
	const h = g.house!
	g.vale!.residents = g.vale!.residents.filter((r) => r.code !== code)
	h.allies = h.allies.filter((a) => a.code !== code)
	if (!h.aside.includes(code)) h.aside.push(code)
}

// ---------------------------------------------------------------- chaos tokens
function houseToken(g: Game, tok: string, i: Investigator, hard: boolean): { v: number; note: string; auto?: boolean } {
	const l = loc(g, i.loc)
	const fl = l ? floorOf(l) : 1
	switch (tok) {
		case 'skull': {
			const x = hard ? Math.max(2, 2 * fl) : Math.max(1, fl)
			return { v: -x, note: `-X: X is ${hard ? 'twice ' : ''}your current floor number (${fl}${hard ? ', minimum 2' : ', minimum 1'}).` }
		}
		case 'cultist':
			return { v: hard ? -2 : -1, note: hard ? 'If you succeed and your location is an enemy, exhaust it.' : 'If your location is an enemy, exhaust it.' }
		case 'tablet':
			return { v: hard ? -4 : -3, note: `If you fail, heal ${hard ? '1 per investigator' : '1'} damage from the nearest enemy-location.` }
		case 'elder_thing':
			return { v: hard ? -5 : -4, note: `${hard ? 'If' : 'If you fail, and'} it is agenda 2a or 3a, this token goes from the chaos bag into the predation bag.` }
		case 'auto_fail':
			return { v: 0, note: 'Auto-fail token: skill counts as 0.', auto: true }
		case 'elder_sign': {
			const es = elderSign(i.code)
			return { v: es.n, note: `Elder sign: ${es.text}` }
		}
	}
	return { v: Number(tok), note: '' }
}
function houseTokenAfter(g: Game, tok: string, success: boolean, hard: boolean, i: Investigator): Step[] {
	if (tok === 'cultist' && (!hard || success)) return [{ k: 'houseExhaustSite', inv: i.idx }]
	if (tok === 'tablet' && !success) return [{ k: 'houseHealSite', inv: i.idx, n: hard ? players(g) : 1 }]
	if (tok === 'elder_thing' && (hard || !success) && g.agenda.stage >= 2 && g.house!.bagMade) return [{ k: 'houseElderToPred' }]
	return []
}
/** After a failed test: Retaliate (Living Parlor, Shapeless Cellar); failing to investigate the Shapeless Cellar. */
function houseFailed(g: Game, t: SkillTest): Step[] {
	const out: Step[] = []
	if (t.kind === 'fight' && typeof t.target === 'number') {
		const e = enemy(g, t.target)
		if (e && !e.exhausted && /\bRetaliate\b/.test(keyText(g, e.code))) {
			say(g, `${nameOf(e.code)} retaliates!`)
			out.push({ k: 'attack', enemy: e.uid, inv: t.inv, exhaust: false, force: true })
		}
	}
	const l = loc(g, g.invs[t.inv].loc)
	if (t.kind === 'investigate' && l?.code === HOUSE.cellar) {
		const e = siteEnemy(g, l)
		if (e) out.push({ k: 'attack', enemy: e.uid, inv: t.inv, exhaust: false, force: true })
	}
	return out
}

// ---------------------------------------------------------------- encounter cards
function houseEnemyDrawn(g: Game, i: Investigator, code: string) {
	// Aloof enemies (Miasmatic Shadow) spawn at your location without engaging
	if (/\bAloof\b/.test(keyText(g, code))) {
		g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: i.loc, keys: [] })
		return say(g, `${nameOf(code)} seeps out of the walls.`)
	}
	spawnEngaged(g, code, i)
}
/** Miasmatic Shadow: when you discard cards from hand at its location, if it is ready, it engages you and attacks. */
function shadowWakes(g: Game, i: Investigator) {
	const e = g.enemies.find((e) => e.code === HOUSE.shadow && !e.exhausted && e.loc === i.loc)
	if (!e || g.steps.some((s) => s.k === 'houseShadow' && s.inv === i.idx)) return
	now(g, { k: 'houseShadow', inv: i.idx, enemy: e.uid })
}
function rotFalls(g: Game, i: Investigator, asset: number) {
	const h = (g.house ?? g.night ?? g.heath)!
	for (const r of h.rot.filter((r) => r.asset === asset)) {
		const t = g.invs.flatMap((x) => x.threat).find((x) => x.uid === r.uid)
		for (const x of g.invs) x.threat = x.threat.filter((y) => y.uid !== r.uid)
		if (t) g.encDiscard.push(t.code)
	}
	h.rot = h.rot.filter((r) => r.asset !== asset)
	void i
}

function houseTreachery(g: Game, i: Investigator, code: string, surge: () => void): boolean {
	const h = g.house!
	const l = loc(g, i.loc)
	const name = nameOf(code)
	switch (code) {
		case HOUSE.walls:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'a', 3, 'treachery', name, { onFail: [{ k: 'houseWallsFail', inv: i.idx }] }))
			return true
		case HOUSE.pulled:
			g.encDiscard.push(code)
			if (!g.enemies.some((e) => e.site)) {
				surge()
				return true
			}
			now(g, testStep(g, i, 'c', 4, 'treachery', name, { onFail: [{ k: 'housePulledFail', inv: i.idx }] }))
			return true
		case HOUSE.whispers:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 3, 'treachery', name, { onFail: [{ k: 'houseWhispers', inv: i.idx }] }))
			return true
		case HOUSE.mutations:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', Math.max(0, 5 - i.horror), 'treachery', name, { onFail: [{ k: 'houseMutations', inv: i.idx }] }))
			return true
		case HOUSE.enervation:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'c', Math.max(0, 5 - i.damage), 'treachery', name, { onFail: [{ k: 'houseEnervation', inv: i.idx }] }))
			return true
		case HOUSE.downpour:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'i', 3, 'treachery', name, { onFail: [{ k: 'houseDownpour', inv: i.idx }] }))
			return true
		case HOUSE.desiccation:
			h.desiccation++
			say(g, `Desiccation: as an additional cost to play a card, an investigator must take ${h.desiccation} damage.`)
			return true
		case HOUSE.rot: {
			const items = i.play.filter((c) => hasTrait(c.code, 'item') && PCARDS[c.code]?.type === 'asset' && !blanked(g, c.uid))
			if (!items.length) {
				g.encDiscard.push(code)
				surge()
				return true
			}
			if (items.length === 1) {
				now(g, { k: 'houseRotPick', inv: i.idx, choice: String(items[0].uid) })
				return true
			}
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Fungal Rot: attach it to an Item asset you control', options: items.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'houseRotPick' }
			return true
		}
		case HOUSE.fire: {
			const free = g.locs.filter((x) => !h.attached.some((a) => a.code === HOUSE.fire && a.loc === x.id))
			if (!free.length) {
				g.encDiscard.push(code)
				return true
			}
			const burning = h.attached.filter((a) => a.code === HOUSE.fire).map((a) => a.loc)
			const spread = free.filter((x) => burning.some((b) => connected(g, b).includes(x.id)))
			const at = nearest(g, i.loc, (spread.length ? spread : free).map((x) => x.id))[0]
			h.attached.push({ uid: g.uid++, code, loc: at })
			say(g, `Fire! Flames spread to the ${nameOf(loc(g, at)!.code)}.`)
			return true
		}
		case HOUSE.locked: {
			const free = g.locs.filter((x) => !h.attached.some((a) => a.code === HOUSE.locked && a.loc === x.id))
			if (!free.length) {
				g.encDiscard.push(code)
				return true
			}
			const most = Math.max(...free.map((x) => x.clues))
			const at = nearest(g, i.loc, free.filter((x) => x.clues === most).map((x) => x.id))[0]
			h.attached.push({ uid: g.uid++, code, loc: at })
			say(g, `A door slams shut and locks: the ${nameOf(loc(g, at)!.code)} cannot be investigated.`)
			return true
		}
	}
	void l
	return false
}

function discardRandom(g: Game, i: Investigator, n: number, src: string) {
	for (let k = 0; k < n && i.hand.length; k++) {
		const c = i.hand[pick(i.hand.length, rng(g))]
		discardFromHand(g, i, c)
		say(g, `${src}: ${i.name} discards ${nameOf(c.code)} at random.`)
	}
}

// ---------------------------------------------------------------- end of round, the end
function houseRoundEnds(g: Game) {
	const h = g.house!
	h.used = h.used.filter((u) => !u.endsWith('@round'))
	const steps: Step[] = []
	// Fire!: each card with health at this location takes 1 direct damage
	for (const f of h.attached.filter((a) => a.code === HOUSE.fire)) {
		const l = loc(g, f.loc)
		if (!l) continue
		say(g, `The fire in the ${nameOf(l.code)} burns on.`)
		for (const x of active(g).filter((x) => x.loc === l.id)) {
			steps.push({ k: 'damage', inv: x.idx, dmg: 1, hor: 0, direct: true, src: 'Fire!' })
			for (const c of x.play.filter((c) => (PCARDS[c.code]?.hp ?? 0) > 0)) c.damage++
			for (const a of h.allies.filter((a) => a.owner === x.idx)) steps.push({ k: 'houseHurtResident', code: a.code, d: 1, h: 0 })
		}
		for (const r of g.vale!.residents.filter((r) => r.loc === l.id)) steps.push({ k: 'houseHurtResident', code: r.code, d: 1, h: 0 })
		for (const e of g.enemies.filter((e) => e.loc === l.id)) steps.push({ k: 'houseBurn', enemy: e.uid })
	}
	allyCheck(g)
	// Desiccation: discard 1 copy at the end of the round
	if (h.desiccation > 0) {
		h.desiccation--
		g.encDiscard.push(HOUSE.desiccation)
		say(g, 'One Desiccation dries up and is discarded.')
	}
	steps.push({ k: 'houseObjective' })
	now(g, ...steps)
}

function houseEnding(g: Game, res: string) {
	const h = g.house!
	const log: string[] = [...h.notes]
	let bonus = h.xp
	if (h.xp) log.push(`The codex earned each investigator ${h.xp} bonus experience.`)
	const seals = houseSeals(g)
	log.push(`Seals in play: ${seals}.`)
	if (seals >= 8) (bonus += 1), log.push('8 or more seals: each investigator earns 1 bonus experience.')
	if (seals >= 10) (bonus += 1), log.push('10 or more seals: each investigator earns 1 additional experience.')
	log.push(`Enemy-locations in the victory display: ${h.defeated}.`)
	if (h.defeated >= 8) (bonus += 1), log.push('8 or more enemy-locations in the victory display: each investigator earns 1 bonus experience.')
	if (h.defeated >= 10) (bonus += 1), log.push('10 or more: each investigator earns 1 additional experience.')
	log.push('Areas surveyed: Hemlock House.')
	g.over = { resolution: res, xp: 0, trauma: {}, bonusXp: bonus, log }
	g.prompt = null
	g.steps = []
	return res
}

// ---------------------------------------------------------------- the scenario's steps
function houseStep(g: Game, s: Step) {
	const h = g.house!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	switch (s.k) {
		case 'houseAsk':
			if (s.p.kind === 'choose' && !s.p.options.length) return
			g.prompt = s.p
			return
		case 'houseMythosEnds':
			if (g.agenda.stage >= 2) return predation(g)
			return
		case 'housePredation':
			return predation(g)
		case 'houseEnemyEnds':
			for (const uid of h.massive) {
				const e = enemy(g, uid)
				if (e) e.exhausted = true
			}
			h.massive = []
			return
		case 'houseRoundEnds':
			return houseRoundEnds(g)
		case 'houseObjective':
			// Strange Infestation: at the end of the round, 7 locations sealed and/or in the victory display
			if (g.act.stage === 1 && !g.over && g.locs.filter((l) => l.seal).length + h.defeated >= 7) now(g, { k: 'advanceAct' })
			return
		case 'houseFlipPick': {
			const l = loc(g, s.choice)
			if (l) flipToEnemy(g, l)
			return
		}
		case 'houseActPick':
			return houseActTwo(g, s.choice === 'against' ? 'against' : 'heart')
		case 'housePlacePick':
			return housePlace(g, s.choice, s.data)
		case 'houseAfterAttack': {
			// The Heart of the House: after an enemy-location attacks you, move (one location at a time) to Shapeless Cellar
			const x = g.invs[s.inv]
			const cellar = g.locs.find((l) => l.code === HOUSE.cellar)
			if (!cellar || isOut(x) || h.act2 !== 'heart' || g.act.stage !== 2 || x.loc === cellar.id) return
			say(g, `The house swallows ${x.name}, dragging them down toward the Shapeless Cellar!`)
			return walk(g, x, cellar.id)
		}
		case 'houseBurn': {
			const e = enemy(g, s.enemy)
			const by = g.invs[g.lead] && !isOut(g.invs[g.lead]) ? g.invs[g.lead] : active(g)[0] ?? g.invs[0]
			if (e) hitEnemy(g, by, e.uid, 1, 'enc')
			return
		}
		case 'houseHurtResident':
			return houseHurt(g, s.code, s.d, s.h)
		case 'houseBedroom':
			if (s.choice === 'draw') {
				drawPlayer(g, i!, 1)
				return say(g, `${i!.name} draws 1 card.`)
			}
			if (s.choice === 'gain') {
				i!.resources += 2
				return say(g, `${i!.name} gains 2 resources.`)
			}
			return
		case 'houseParlorPick': {
			const e = enemy(g, Number(s.choice))
			if (!e) return
			hitEnemy(g, i!, e.uid, 2, 'enc')
			if (!enemy(g, e.uid)) return
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: `Parlor: test Intellect (4) to deal 1 more damage to ${nameOf(e.code)}?`,
				options: [{ id: 'yes', label: `Test Intellect (${skillValue(g, i!, 'i')}) vs 4` }], then: 'houseParlorTest', data: e.uid, optional: true,
			}
			return
		}
		case 'houseParlorTest':
			if (s.choice !== 'yes') return
			return now(g, testStep(g, i!, 'i', 4, 'other', 'Parlor', { onWin: [{ k: 'houseHit', inv: i!.idx, enemy: s.data, n: 1 }] }))
		case 'houseHit':
			return hitEnemy(g, i!, s.enemy, s.n, 'enc')
		case 'houseUnattach': {
			const sa = (g.house ?? g.night ?? g.heath)!
			const a = sa.attached.find((x) => x.uid === s.uid)
			if (!a) return
			sa.attached = sa.attached.filter((x) => x !== a)
			g.encDiscard.push(a.code)
			return say(g, a.code === HOUSE.fire ? 'The fire is put out.' : 'The Locked Door gives way.')
		}
		case 'houseLockedTest':
			return now(g, testStep(g, i!, s.choice as Skill, 4, 'other', 'Locked Door', { onWin: [{ k: 'houseUnattach', uid: s.data }] }))
		case 'housePassage':
			if (s.choice === 'skip') return
			h.passages.push(s.choice)
			return say(g, `A secret passage behind the bookshelves leads to the ${nameOf(loc(g, s.choice)!.code)} (a horror token marks it).`)
		case 'houseDiscardRandom':
			if (i && !isOut(i) && s.n > 0) discardRandom(g, i, s.n, s.src)
			return
		case 'houseCellarGone': {
			const l = loc(g, s.loc)
			if (l && l.clues === 0) houseRemoveLoc(g, l)
			return
		}
		case 'houseExhaustSite': {
			const e = g.enemies.find((e) => e.site && e.site === i!.loc)
			if (e && !e.exhausted) {
				e.exhausted = true
				say(g, `The cultist token: the ${nameOf(e.code)} exhausts.`)
			}
			return
		}
		case 'houseHealSite': {
			const sites = g.enemies.filter((e) => e.site && e.damage > 0)
			const at = nearest(g, i!.loc, sites.map((e) => e.site!))[0]
			const e = sites.find((x) => x.site === at)
			if (e) {
				e.damage = Math.max(0, e.damage - s.n)
				say(g, `The tablet token: the ${nameOf(e.code)} heals ${s.n} damage.`)
			}
			return
		}
		case 'houseElderToPred': {
			const at = g.bag.indexOf('elder_thing')
			if (at < 0) return
			g.bag.splice(at, 1)
			h.pred.push('elder_thing')
			return say(g, 'The elder thing token goes into the predation bag.')
		}
		case 'houseWallsFail': {
			const l = loc(g, i!.loc)
			if (!l) return
			if (isLiving(l)) return now(g, { k: 'damage', inv: i!.idx, dmg: 1, hor: 1, direct: false, src: 'Out of the Walls' })
			if (!l.seal) return flipToEnemy(g, l)
			return discardRandom(g, i!, 1, 'Out of the Walls')
		}
		case 'housePulledFail': {
			const sites = g.enemies.filter((e) => e.site).map((e) => e.site!)
			const near = nearest(g, i!.loc, sites)
			const by = g.test?.by ?? 1
			if (!near.length) return
			if (near.length === 1) return now(g, { k: 'housePulledTo', inv: i!.idx, choice: near[0], data: by })
			g.prompt = { kind: 'choose', inv: i!.idx, title: 'Pulled In: which enemy-location drags you in?', options: near.map((id) => ({ id, label: nameOf(loc(g, id)!.code), code: loc(g, id)!.code })), then: 'housePulledTo', data: by }
			return
		}
		case 'housePulledTo': {
			const l = loc(g, s.choice)
			if (!l || isOut(i!)) return
			say(g, `Tentacles drag ${i!.name} toward the ${nameOf(l.code)}!`)
			walk(g, i!, l.id)
			const e = siteEnemy(g, l)
			if (e && (s.data ?? 0) >= 4) now(g, { k: 'attack', enemy: e.uid, inv: i!.idx, exhaust: false, force: true })
			return
		}
		case 'houseWhispers':
			return now(g, { k: 'houseWhispersAsk', inv: i!.idx, n: g.test?.by ?? 1 })
		case 'houseWhispersAsk': {
			if (!i || isOut(i) || s.n < 1) return
			const opts: Option[] = []
			for (const c of i.play) {
				const pc = soakOf(c.code)
				if ((pc?.hp ?? 0) > c.damage) opts.push({ id: `d:${c.uid}`, label: `1 damage on ${pc.name}`, code: c.code })
				if ((pc?.san ?? 0) > c.horror) opts.push({ id: `h:${c.uid}`, label: `1 horror on ${pc.name}`, code: c.code })
			}
			if (i.hand.length) opts.push({ id: 'discard', label: 'Discard 1 card at random from your hand' })
			if (!opts.length) return say(g, `Alien Whispers: ${i.name} has nothing left to give.`)
			g.prompt = { kind: 'choose', inv: i.idx, title: `Alien Whispers: ${s.n} to go — choose one`, options: opts, then: 'houseWhispersPick', data: s.n }
			return
		}
		case 'houseWhispersPick': {
			const c = String(s.choice)
			if (c === 'discard') discardRandom(g, i!, 1, 'Alien Whispers')
			else {
				const a = i!.play.find((x) => x.uid === Number(c.slice(2)))
				if (a) {
					if (c.startsWith('d:')) a.damage++
					else a.horror++
					say(g, `Alien Whispers: ${nameOf(a.code)} takes 1 ${c.startsWith('d:') ? 'damage' : 'horror'}.`)
					allyCheck(g)
				}
			}
			return now(g, { k: 'houseWhispersAsk', inv: i!.idx, n: s.data - 1 })
		}
		case 'houseMutations':
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: 'Strange Mutations: you must choose',
				options: [
					{ id: 'horror', label: 'Take 2 horror' },
					{ id: 'discard', label: 'Discard 2 cards at random from your hand', disabled: !i!.hand.length },
				],
				then: 'houseMutationsPick',
			}
			return
		case 'houseMutationsPick':
			if (s.choice === 'discard') return discardRandom(g, i!, 2, 'Strange Mutations')
			return now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: 2, direct: false, src: 'Strange Mutations' })
		case 'houseEnervation': {
			const costs = i!.hand.map((c) => PCARDS[c.code]?.cost ?? -1)
			const top = Math.max(-1, ...costs)
			const tied = top >= 0 ? i!.hand.filter((c) => (PCARDS[c.code]?.cost ?? -1) === top) : []
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: 'Enervation: take 2 damage, or discard the card with the highest printed cost in your hand',
				options: [{ id: 'damage', label: 'Take 2 damage' }, ...tied.map((c) => ({ id: String(c.uid), label: `Discard ${nameOf(c.code)} (cost ${top})`, code: c.code }))],
				then: 'houseEnervationPick',
			}
			return
		}
		case 'houseEnervationPick': {
			if (s.choice === 'damage') return now(g, { k: 'damage', inv: i!.idx, dmg: 2, hor: 0, direct: false, src: 'Enervation' })
			const c = i!.hand.find((x) => x.uid === Number(s.choice))
			if (c) {
				discardFromHand(g, i!, c)
				say(g, `Enervation: ${i!.name} discards ${nameOf(c.code)}.`)
			}
			return
		}
		case 'houseDownpour':
			return now(g, { k: 'houseDownpourAsk', inv: i!.idx, n: g.test?.by ?? 1 })
		case 'houseDownpourAsk':
			if (!i || isOut(i) || s.n < 1) return
			g.prompt = {
				kind: 'choose', inv: i.idx, title: `Downpour: ${s.n} to go — choose one`,
				options: [
					{ id: 'action', label: g.active === i.idx ? 'Lose 1 action' : 'Lose 1 action (from your next turn)' },
					{ id: 'clue', label: 'Place 1 of your clues on your location', disabled: i.clues < 1 },
				],
				then: 'houseDownpourPick', data: s.n,
			}
			return
		case 'houseDownpourPick': {
			const l = loc(g, i!.loc)
			if (s.choice === 'clue' && i!.clues > 0 && l) {
				i!.clues--
				l.clues++
				say(g, `Downpour: ${i!.name} places 1 clue on their location.`)
			} else if (g.active === i!.idx && g.phase === 'investigation') {
				i!.actions = Math.max(0, i!.actions - 1)
				say(g, `Downpour: ${i!.name} loses 1 action.`)
			} else {
				const sl = (g.house ?? g.night)!.lose
				sl[i!.idx] = (sl[i!.idx] ?? 0) + 1
				say(g, `Downpour: ${i!.name} will lose 1 action on their next turn.`)
			}
			return now(g, { k: 'houseDownpourAsk', inv: i!.idx, n: s.data - 1 })
		}
		case 'houseRotPick': {
			const a = i!.play.find((x) => x.uid === Number(s.choice))
			if (!a) return
			const t = threatCard(g, HOUSE.rot, i!.idx)
			i!.threat.push(t)
			;(g.house ?? g.night ?? g.heath)!.rot.push({ uid: t.uid, asset: a.uid })
			return say(g, `Fungal Rot spreads over ${nameOf(a.code)}: its text box is blank.`)
		}
		case 'houseRotGone': {
			const t = i!.threat.find((x) => x.uid === s.uid)
			if (!t) return
			i!.threat = i!.threat.filter((x) => x !== t)
			const sr = (g.house ?? g.night ?? g.heath)!
			sr.rot = sr.rot.filter((r) => r.uid !== s.uid)
			g.encDiscard.push(t.code)
			return say(g, 'The Fungal Rot is scraped away.')
		}
		case 'houseShadow': {
			const e = enemy(g, s.enemy)
			if (!e || e.exhausted || isOut(i!) || e.loc !== i!.loc) return
			e.engaged = i!.idx
			say(g, `${nameOf(e.code)} lunges at ${i!.name} as the cards fall!`)
			return now(g, { k: 'attack', enemy: e.uid, inv: i!.idx, exhaust: false, force: true })
		}
		case 'houseSigma': {
			h.codex.push('sigma')
			const S = GUIDE.hemlock_house?.story ?? {}
			notice(g, { kind: 'notice', style: 'story', title: 'Codex Σ: The Argument', story: 'codex_sigma_story', code: VALE.judith })
			now(g, {
				k: 'houseAsk',
				p: {
					kind: 'choose', inv: i!.idx, title: strip(S.codex_sigma_decision?.text) || 'You must decide (choose one)',
					options: [
						{ id: 'judith', label: '“Judith is right. There’s nothing here to salvage.”', code: VALE.judith },
						{ id: 'william', label: '“It is William’s home. We should respect his wishes.”', code: VALE.william },
					],
					then: 'houseSigmaPick',
				},
			})
			return
		}
		case 'houseSigmaPick': {
			const S = GUIDE.hemlock_house?.story ?? {}
			const judith = s.choice === 'judith'
			const loser = judith ? VALE.william : VALE.judith
			const winner = judith ? 'judith' : 'william'
			notice(g, { kind: 'notice', style: 'story', title: 'Codex Σ: The Argument', story: judith ? 'argument_2' : 'argument_3', code: loser, text: S[judith ? 'judith_wins_effects' : 'william_wins_effects']?.text })
			removeResident(g, loser)
			say(g, `${nameOf(loser)} leaves the house (removed from the game).`)
			h.codex.push(judith ? 'c4' : 'c7')
			if (h.codex.includes(judith ? 'c7asked' : 'c4asked')) h.codex.push(judith ? 'c7' : 'c4')
			relChange(g, winner, 1)
			h.notes.push(judith ? 'Codex Σ: you sided with Judith — increase Judith Park’s Relationship Level.' : 'Codex Σ: you sided with William — increase William Hemlock’s Relationship Level.')
			h.xp += 1
			say(g, 'Each investigator earns 1 bonus experience.')
			now(g, ...rotate(g).map((x): Step => ({ k: 'houseMayDraw', inv: x.idx })))
			return
		}
		case 'houseMayDraw':
			if (!i || isOut(i)) return
			g.prompt = { kind: 'choose', inv: i.idx, title: `${i.name} may draw 1 card`, options: [{ id: 'draw', label: 'Draw 1 card' }], then: 'houseBedroom', optional: true }
			return
		case 'houseTheta': {
			if (h.codex.includes('theta')) return
			h.codex.push('theta')
			const S = GUIDE.hemlock_house?.story ?? {}
			notice(g, { kind: 'notice', style: 'story', title: 'Codex Θ: Dr. Rosa Marquez', story: 'codex_theta_story', code: HOUSE.rosa, text: S.codex_theta_effects?.text })
			drawPlayer(g, i!, 3)
			const sites = g.enemies.filter((e) => e.site)
			if (!sites.length) return
			later(g, { k: 'houseAsk', p: { kind: 'choose', inv: i!.idx, title: `Codex Θ: deal ${players(g)} damage to an enemy-location`, options: sites.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })), then: 'houseThetaPick' } })
			return
		}
		case 'houseThetaPick':
			return hitEnemy(g, i!, Number(s.choice), players(g), 'enc')
	}
}

// ================================================================ The Longest Night (The Feast of Hemlock Vale, Night 2)
// Atwood Farm under siege. The Farmhouse sits in the middle of a cross of Atwood Farm locations, with an Outer Fields
// location at the end of each arm. Every mythos phase the agenda (The Onslaught) makes each investigator draw from a
// separate Enemy deck; the beasts spawn in the Outer Fields and patrol to The Farmhouse, where they maul The Captives
// (10 health). Barriers (between locations) stop a keyword move, decoys stall an enemy, traps hurt it. When the
// agenda runs out the dawn comes: A Final Sacrifice, then the act decides R1 (4 or less damage on The Captives) or R2.
export const NIGHT = {
	scenario: '10626',
	ref: '10627',
	agenda: '10628',
	act: '10629',
	farmhouse: '10630',
	milkhouse: '10631',
	vineyard: '10632',
	coop: '10633',
	barn: '10634',
	pasture: '10635',
	outer: ['10636', '10637', '10638', '10639', '10640'],
	bloodied: '10636',
	hills: '10637',
	corn: '10638',
	knoll: '10639',
	crops: '10640',
	captives: '10641',
	ajax: '10642',
	ursine: '10643',
	capra: '10646',
	slither: '10648',
	molting: ['10644a', '10644b', '10644c'],
	lupine: ['10645a', '10645b', '10645c'],
	equine: ['10647a', '10647b', '10647c'],
	/** the 14 other red-backed enemy cards (the Enemy deck) */
	deck: ['10646', '10646', '10646', '10648', '10648', '10644a', '10644b', '10644c', '10645a', '10645b', '10645c', '10647a', '10647b', '10647c'],
	/** "When it would take any amount of damage: reduce that amount to 1." */
	reduced: ['10644a', '10644b', '10644c', '10647a', '10647b', '10647c'],
	endless: '10649',
	incursion: '10650',
	nightTwo: '10677',
	downpour: '10678',
	mutations: '10726',
	rot: '10727',
	enervation: '10728',
	desiccation: '10729',
	fire: '10743',
	hunting: '01135',
	falseLead: '01136',
	rotting: '01163',
	frozen: '01164',
	voices: '01165',
	cryptChill: '01167',
	fog: '01168',
	rosa: '10702',
	helen: '10703',
}
const FARM = [NIGHT.milkhouse, NIGHT.vineyard, NIGHT.coop, NIGHT.barn, NIGHT.pasture]
/** The campaign guide's Location Placement (a cross around The Farmhouse): x, y and where it sits. */
const NIGHT_OUTER_AT: [number, number, string][] = [[3, 0, 'north'], [5, 2, 'east'], [3, 4, 'south'], [0, 2, 'west']]
const NIGHT_FARM_AT: [number, number, string][] = [[3, 1, 'north'], [4, 2, 'east'], [3, 3, 'south'], [2, 2, 'west'], [1, 2, 'far west']]
/** The residents who may have shared a dance (codex 2–8), with their Campaign Log key. */
const DANCERS: [string, string][] = [
	[VALE.leah, 'leah'],
	[VALE.simeon, 'simeon'],
	[VALE.william, 'william'],
	[VALE.river, 'river'],
	[VALE.gideon, 'gideon'],
	[VALE.judith, 'judith'],
	[VALE.theo, 'theo'],
]
export const isNight = (g: Game) => g.scenario === 'the_longest_night'
const nask = (g: Game, p: Prompt) => now(g, { k: 'nightAsk', p })
const isOuter = (l: Location) => NIGHT.outer.includes(l.code)
const isField = (l: Location) => isOuter(l)
const ARROW: Record<string, string> = { north: '↑', east: '→', south: '↓', west: '←', 'far west': '⇇' }
/** Where a location is around the farmhouse, in words ("Atwood Farm (north)", "Pasture", "Outer Fields (west)");
 * short: for a map tile ("Atwood Farm ↑", "Bloodied Paths ←"). */
export function spotName(g: Game, l: Location, short = false) {
	const at = g.night?.spots[l.id]
	if (l.code === NIGHT.farmhouse) return 'The Farmhouse'
	if (short) return `${!l.revealed ? (isOuter(l) ? 'Outer Fields' : 'Atwood Farm') : isOuter(l) ? (card(l.code) as { sub?: string }).sub ?? nameOf(l.code) : nameOf(l.code)}${at && (isOuter(l) || !l.revealed) ? ' ' + ARROW[at] : ''}`
	if (!l.revealed) return `${isOuter(l) ? 'Outer Fields' : 'Atwood Farm'}${at ? ` (${at})` : ''}`
	return isOuter(l) ? `${nameOf(l.code)}${at ? ` (${at})` : ''}` : nameOf(l.code)
}
export const farmhouse = (g: Game) => g.locs.find((l) => l.code === NIGHT.farmhouse)
/** The key of the barrier "slot" between two connected locations. */
export const edgeKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
/** Barriers "at" a location: those between it and each connecting location. */
export function barriersAt(g: Game, id: string) {
	return Object.entries(g.night?.barriers ?? {}).reduce((n, [k, v]) => n + (k.split('|').includes(id) ? v : 0), 0)
}
/** Every pair of connected locations (for "place a barrier anywhere"). */
function allEdges(g: Game): [string, string][] {
	const out: [string, string][] = []
	for (const l of g.locs) for (const o of connected(g, l.id)) if (l.id < o) out.push([l.id, o])
	return out
}
const edgeLabel = (g: Game, [a, b]: [string, string]) => `${spotName(g, loc(g, a)!)} ↔ ${spotName(g, loc(g, b)!)}`
/** All doom tokens in play (the agenda, The Captives, enemies, locations, cards). */
export function doomInPlay(g: Game) {
	return (
		g.agenda.doom +
		(g.night?.captiveDoom ?? 0) +
		g.enemies.reduce((n, e) => n + e.doom, 0) +
		g.locs.reduce((n, l) => n + l.doom, 0) +
		g.invs.reduce((n, i) => n + [...i.play, ...i.threat].reduce((m, c) => m + c.doom, 0), 0)
	)
}
/** What an enemy ignores: barriers, decoys, traps, Fire! damage. */
function ignores(code: string) {
	return {
		barriers: code === NIGHT.ursine || code === NIGHT.slither || NIGHT.molting.includes(code),
		decoys: code === NIGHT.ursine || code === NIGHT.capra || code === NIGHT.slither,
		traps: code === NIGHT.slither || NIGHT.equine.includes(code),
		fire: code === NIGHT.slither,
	}
}
/** Frozen in Fear: the first move, fight or evade action each round costs 1 additional action. */
function frozen(g: Game, i: Investigator) {
	return i.threat.some((t) => t.code === NIGHT.frozen) && !i.used.includes('frozen@round') ? 1 : 0
}
function frozenPay(g: Game, i: Investigator) {
	const n = frozen(g, i)
	if (n) {
		i.used.push('frozen@round')
		say(g, `Frozen in Fear: ${i.name} spends 1 additional action.`)
	}
	return n
}
function nightShroud(g: Game, l: Location, s: number) {
	const n = g.night!
	// Coop: while there is a decoy on it, -2 shroud
	if (l.code === NIGHT.coop && n.decoys.includes(l.id)) s -= 2
	if (n.attached.some((a) => a.code === NIGHT.fog && a.loc === l.id)) s += 2
	return s
}
function nightSkill(g: Game, i: Investigator, s: Skill) {
	let v = 0
	// Dr. Rosa Marquez: +1 intellect and +1 agility; Helen Peters (Night): +1 agility
	if (controls(g, i, NIGHT.rosa) && (s === 'i' || s === 'a')) v += 1
	if (s === 'a' && i.play.some((c) => c.code === NIGHT.helen)) v += 1
	return v
}

// ---------------------------------------------------------------- set up
function setupNight(g: Game, s: Setup) {
	const sv = s.vale
	const flags = sv?.flags ?? []
	g.vale = { day: sv?.day ?? 2, time: 'night', codex: [], store: [], residents: [], rel: { ...(sv?.rel ?? {}) }, why: sv?.why, added: [...(sv?.added ?? [])], round: [] }
	for (const t of g.vale.added) g.bag.push(t)
	const n: NightState = {
		captives: 0, captiveDoom: 0, barriers: {}, decoys: [], traps: [], enemyDeck: [], enemyDiscard: [], allies: [], hurt: {}, aside: [], extra: {}, massive: [],
		codex: [], attached: [], rot: [], desiccation: 0, lose: {}, used: [], stalled: [], spots: {}, notes: [], flags: [],
	}
	g.night = n
	// locations: randomly remove 1 Outer Fields; the rest go to the ends of the cross, the Atwood Farm around The Farmhouse
	const outer = shuffle(NIGHT.outer, rng(g)).slice(0, 4)
	const farm = shuffle(FARM, rng(g))
	const fh = addLoc(g, NIGHT.farmhouse, 3, 2)
	NIGHT_FARM_AT.forEach(([x, y, at], k) => (n.spots[addLoc(g, farm[k], x, y).id] = at))
	NIGHT_OUTER_AT.forEach(([x, y, at], k) => (n.spots[addLoc(g, outer[k], x, y).id] = at))
	void fh
	// the Enemy deck: the Ursine Hybrid waits in the west Outer Fields (wounded, if the bear was wounded)
	n.enemyDeck = shuffle(NIGHT.deck, rng(g))
	const west = g.locs.find((l) => isOuter(l) && n.spots[l.id] === 'west')!
	const bear: Enemy = { uid: g.uid++, code: NIGHT.ursine, damage: 0, doom: 0, exhausted: false, engaged: null, loc: west.id, keys: [] }
	if (flags.includes('the_bear_was_wounded')) {
		bear.damage = 2 * players(g)
		bear.exhausted = true
	}
	g.enemies.push(bear)
	// the encounter deck (the Fire! treacheries and Ajax wait, set aside); The Midnight Masks: treacheries only
	const enc: string[] = []
	g.setAside = [NIGHT.ajax]
	for (const c of Object.values(ENC)) {
		if (!['the_second_day', 'the_longest_night', 'blight', 'transfiguration', 'fire', 'chilling_cold', 'arkham', 'striking_fear'].includes(c.set)) continue
		if (c.type !== 'treachery') continue
		for (let k = 0; k < c.qty; k++) (c.code === NIGHT.fire ? g.setAside : enc).push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	// each investigator: trauma, resources (The Second Evening's codex Θ), Helen if she shared a dance, an opening hand
	const helen = flags.includes('helen_shared_a_dance')
	g.invs.forEach((i, k) => {
		const t = s.trauma?.[k]
		if (t) {
			i.damage = t.physical ?? 0
			i.horror = t.mental ?? 0
		}
		i.resources += s.startResources ?? 0
		if (helen) {
			const at = i.deck.findIndex((c) => c.code === NIGHT.helen)
			if (at >= 0) i.play.push(inPlay(g, i.deck.splice(at, 1)[0], i.idx))
		}
		drawOpening(g, i)
	})
	if (s.startResources) say(g, `Each investigator begins with ${s.startResources} additional resources.`)
	const dances = s.counts?.dance_count ?? flags.filter((f) => f.endsWith('_shared_a_dance')).length
	// (the Intro screen reads intro_1 before the table opens)
	say(g, 'Night Two. The Longest Night: Atwood Farm.')
	g.steps = [{ k: 'nightAskConfront', dances, flags }]
}

/** Residents come along: Dr. Marquez always, each resident who shared a dance (divided as evenly as possible). */
function nightResidents(g: Game, flags: string[]) {
	const n = g.night!
	const order = rotate(g)
	const give = (code: string) => {
		const owner = [...order].sort((a, b) => n.allies.filter((x) => x.owner === a.idx).length - n.allies.filter((x) => x.owner === b.idx).length)[0]
		n.allies.push({ code, owner: owner.idx })
		return owner
	}
	const rosa = give(NIGHT.rosa)
	say(g, `Dr. Rosa Marquez joins ${rosa.name} (she takes up no ally slot).`)
	const came: string[] = []
	for (const [code, key] of DANCERS) {
		if (!flags.includes(`${key}_shared_a_dance`) || crossedOut(flags, key)) continue
		const owner = give(code)
		came.push(code)
		say(g, `${nameOf(code)} stands by ${owner.name}.`)
	}
	// residents who did not share a dance are removed (their codex entries can't be read)
	for (const [code, key] of DANCERS) if (!came.includes(code)) n.codex.push(`c${PARLEY[code].n}`), void key
	const helen = g.invs.find((i) => i.play.some((c) => c.code === NIGHT.helen))
	const S = GUIDE.the_longest_night?.story ?? {}
	const who = [`Dr. Rosa Marquez (with ${rosa.name})`, ...came.map((c) => `${nameOf(c)} (with ${g.invs[n.allies.find((a) => a.code === c)!.owner].name})`), ...(helen ? [`Helen Peters (with ${helen.name})`] : [])]
	notice(g, { kind: 'notice', style: 'story', title: 'Residents', code: NIGHT.rosa, text: `${strip(S.take_marquez?.text)} ${came.length ? strip(S.gather_dancers?.text) : ''}\n\nStanding with you tonight: ${who.join(', ')}.` })
}

// ---------------------------------------------------------------- placing barriers, decoys and traps
type Defense = 'barrier' | 'decoy' | 'trap'
const DEF_NAME: Record<Defense, string> = { barrier: 'barrier', decoy: 'decoy', trap: 'trap' }
/** Can a decoy / trap go on this location? (The Farmhouse can't have them; limit 1 each.) */
function canHold(g: Game, l: Location, kind: 'decoy' | 'trap') {
	const n = g.night!
	return l.code !== NIGHT.farmhouse && !(kind === 'decoy' ? n.decoys : n.traps).includes(l.id)
}
/** Ask where a barrier, decoy or trap goes: at a location (a barrier "at" it: between it and a connecting location) or anywhere. */
function placePrompt(g: Game, inv: number, kind: Defense, at: string | null, why: string): Prompt | null {
	if (kind === 'barrier') {
		const edges = at ? connected(g, at).map((o) => [at, o] as [string, string]) : allEdges(g)
		if (!edges.length) return null
		return {
			kind: 'choose', inv, title: `${why}: place a barrier ${at ? `at ${spotName(g, loc(g, at)!)} — between it and…` : 'between two connected locations'}`,
			options: edges.map((e) => {
				const other = loc(g, e[0] === at ? e[1] : e[1])!
				return { id: edgeKey(e[0], e[1]), label: at ? spotName(g, other) : edgeLabel(g, e), code: other.code, back: !other.revealed }
			}),
			then: 'nightPlaced', data: { kind, why },
		}
	}
	let locs = at ? [loc(g, at)!] : g.locs
	// Milkhouse: when you would place a decoy or a trap at it, you may place it at an adjacent location instead
	if (at && locs[0].code === NIGHT.milkhouse && locs[0].revealed) locs = [locs[0], ...connected(g, at).map((id) => loc(g, id)!)]
	const ok = locs.filter((l) => canHold(g, l, kind))
	if (!ok.length) return null
	return {
		kind: 'choose', inv, title: `${why}: place a ${DEF_NAME[kind]}${at && locs.length > 1 ? ' (Milkhouse: or at an adjacent location instead)' : ''}`,
		options: ok.map((l) => ({ id: l.id, label: spotName(g, l), code: l.code, back: !l.revealed })),
		then: 'nightPlaced', data: { kind, why },
	}
}
function place(g: Game, inv: number, kind: Defense, at: string | null, why: string) {
	const p = placePrompt(g, inv, kind, at, why)
	if (!p) return say(g, `${why}: there is nowhere to place a ${DEF_NAME[kind]}.`)
	nask(g, p)
}
function placeIt(g: Game, kind: Defense, id: string, why: string) {
	const n = g.night!
	if (kind === 'barrier') {
		n.barriers[id] = (n.barriers[id] ?? 0) + 1
		const [a, b] = id.split('|')
		return say(g, `${why}: a barrier goes up between ${spotName(g, loc(g, a)!)} and ${spotName(g, loc(g, b)!)}.`)
	}
	const l = loc(g, id)
	if (!l || !canHold(g, l, kind)) return
	;(kind === 'decoy' ? n.decoys : n.traps).push(id)
	say(g, `${why}: a ${DEF_NAME[kind]} is set at ${spotName(g, l)}.`)
}

// ---------------------------------------------------------------- the beasts move
/** Locations an enemy can move to (the Ursine Hybrid: each Field location is connected to one another while it moves). */
function enemyNext(g: Game, e: Enemy, from: string) {
	const out = connected(g, from)
	if (e.code === NIGHT.ursine && isField(loc(g, from)!)) for (const l of g.locs) if (isField(l) && l.id !== from && !out.includes(l.id)) out.push(l.id)
	return out
}
function enemyDist(g: Game, e: Enemy, from: string) {
	const d: Record<string, number> = { [from]: 0 }
	const q = [from]
	while (q.length) {
		const cur = q.shift()!
		for (const nx of enemyNext(g, e, cur)) if (d[nx] == null) (d[nx] = d[cur] + 1), q.push(nx)
	}
	return d
}
/** Where a hunter / patrol enemy would move next (null: it stays). */
export function keywordStep(g: Game, e: Enemy): string | null {
	if (!e.loc) return null
	const t = keyText(g, e.code)
	let goal: string | null = null
	if (/\bHunter\b/.test(t)) {
		const d = enemyDist(g, e, e.loc)
		const targets = active(g).filter((i) => i.loc && d[i.loc] != null)
		if (!targets.length || targets.some((i) => i.loc === e.loc)) return null
		const m = Math.min(...targets.map((i) => d[i.loc!]))
		const near = targets.filter((i) => d[i.loc!] === m)
		// Prey — lead investigator
		goal = (near.find((i) => i.idx === g.lead) ?? near[0]).loc
	} else if (/\bPatrol\b/.test(t)) {
		goal = farmhouse(g)?.id ?? null
		if (goal === e.loc) return null
	}
	if (!goal) return null
	const back = enemyDist(g, e, goal)
	return enemyNext(g, e, e.loc).sort((a, b) => (back[a] ?? 99) - (back[b] ?? 99))[0] ?? null
}
/** Move by its keyword (hunter or patrol): barriers stop it; it may spring a trap or take a decoy; Pasture sends it on. */
function keywordMove(g: Game, e: Enemy, again = false) {
	const n = g.night!
	const to = keywordStep(g, e)
	if (!to || !e.loc) return
	const key = edgeKey(e.loc, to)
	if (!ignores(e.code).barriers && (n.barriers[key] ?? 0) > 0) {
		n.barriers[key]--
		if (!n.barriers[key]) delete n.barriers[key]
		return say(g, `${nameOf(e.code)} smashes into a barrier between ${spotName(g, loc(g, e.loc)!)} and ${spotName(g, loc(g, to)!)}: the barrier is removed and the move is cancelled.`)
	}
	e.loc = to
	say(g, `${nameOf(e.code)} ${/\bHunter\b/.test(keyText(g, e.code)) ? 'hunts' : 'prowls'} into ${spotName(g, loc(g, to)!)}.`)
	enters(g, e, to)
	// Pasture: after a ready, unengaged enemy moves into it via a keyword, if no barriers are at Pasture, resolve it again
	const x = enemy(g, e.uid)
	const l = loc(g, to)!
	if (!again && x && l.code === NIGHT.pasture && l.revealed && !x.exhausted && x.engaged == null && !barriersAt(g, to)) {
		say(g, `Pasture: ${nameOf(x.code)} keeps running.`)
		keywordMove(g, x, true)
	}
}
/** An enemy enters a location: traps, decoys, the Vineyard. */
function enters(g: Game, e: Enemy, to: string) {
	const n = g.night!
	const l = loc(g, to)
	if (!l) return
	const ig = ignores(e.code)
	if (n.traps.includes(to) && !ig.traps) {
		n.traps = n.traps.filter((x) => x !== to)
		say(g, `SNAP! ${nameOf(e.code)} springs the trap at ${spotName(g, l)}.`)
		nightHit(g, e, 2)
		if (!enemy(g, e.uid)) return
	}
	if (n.decoys.includes(to) && !ig.decoys) {
		n.decoys = n.decoys.filter((x) => x !== to)
		say(g, `${nameOf(e.code)} falls on the decoy at ${spotName(g, l)}: it is stalled for the rest of the round.`)
		nightHit(g, e, 1)
		const x = enemy(g, e.uid)
		if (!x) return
		x.engaged = null
		x.exhausted = true
		if (!n.stalled.includes(x.uid)) n.stalled.push(x.uid)
	}
	// Vineyard: when an enemy enters, heal 1 damage from it
	if (l.code === NIGHT.vineyard && l.revealed && e.damage > 0) {
		e.damage--
		say(g, `Vineyard: ${nameOf(e.code)} heals 1 damage.`)
	}
}
/** Damage an enemy outside an attack (traps, decoys, Fire!, codex). */
function nightHit(g: Game, e: Enemy, dmg: number, by?: Investigator) {
	const who = by ?? (g.invs[g.lead] && !isOut(g.invs[g.lead]) ? g.invs[g.lead] : active(g)[0] ?? g.invs[0])
	hitEnemy(g, who, e.uid, dmg, 'enc')
}
/** Move an enemy by a card effect (codex 5, Bloodied Paths): it disengages and enters the new location. */
function moveEnemy(g: Game, e: Enemy, to: string) {
	e.engaged = null
	e.loc = to
	say(g, `${nameOf(e.code)} is drawn away to ${spotName(g, loc(g, to)!)}.`)
	enters(g, e, to)
	engageAll(g)
}
/** The enemy phase's movement: hunters hunt, the patrols head for The Farmhouse. */
function nightMoves(g: Game) {
	for (const e of [...g.enemies]) {
		if (!enemy(g, e.uid) || e.engaged != null || e.exhausted || !e.loc) continue
		if (massive(g, e) && active(g).some((i) => i.loc === e.loc)) continue
		if (!/\b(Hunter|Patrol)\b/.test(keyText(g, e.code))) continue
		keywordMove(g, e)
	}
	engageAll(g)
}
/** "Readies, moves, engages and attacks as if it were the enemy phase" (Incursion, the tablet token). */
function rush(g: Game, uid: number) {
	const n = g.night!
	const e = enemy(g, uid)
	if (!e || !e.loc) return
	if (!n.stalled.includes(e.uid)) e.exhausted = false
	if (e.exhausted) return say(g, `${nameOf(e.code)} is stalled and cannot ready.`)
	const here = () => active(g).filter((i) => i.loc === e.loc)
	if (e.engaged == null && !(massive(g, e) && here().length)) keywordMove(g, e)
	const x = enemy(g, uid)
	if (!x || x.exhausted) return
	if (x.engaged == null && !massive(g, x) && !/\bAloof\b/.test(keyText(g, x.code)) && here().length) engage(g, x, prey(g, x, here()))
	const steps: Step[] = []
	if (massive(g, x)) for (const i of here()) steps.push({ k: 'attack', enemy: x.uid, inv: i.idx, exhaust: false, force: true })
	else if (x.engaged != null) steps.push({ k: 'attack', enemy: x.uid, inv: x.engaged, exhaust: false, force: true })
	if (steps.length) return later(g, ...steps, { k: 'exhaustEnemy', enemy: x.uid })
	if (x.loc === farmhouse(g)?.id) later(g, { k: 'nightMaul', enemy: x.uid })
}
/** An enemy attacks The Captives (horror is dealt as damage). */
function maul(g: Game, e: Enemy) {
	const n = g.night!
	const c = card(e.code) as { hor?: number }
	const hurt = enemyDmg(g, e) + (c.hor ?? 0)
	e.exhausted = true
	if (!hurt) return say(g, `${nameOf(e.code)} rages at The Captives but does no harm.`)
	n.captives = Math.min(10, n.captives + hurt)
	say(g, `${nameOf(e.code)} attacks The Captives: ${hurt} damage (${n.captives}/10).`)
	if (e.code.startsWith('10645')) lupineHeals(g, e)
	captivesCheck(g)
}
function lupineHeals(g: Game, e: Enemy) {
	if (e.damage > 0) {
		e.damage--
		say(g, `${nameOf(e.code)} licks its wounds: it heals 1 damage.`)
	}
}
function captivesCheck(g: Game) {
	const n = g.night!
	if (n.captives < 10 || g.over) return
	say(g, 'The Captives are defeated.')
	notice(g, { kind: 'notice', style: 'card', title: 'The Captives', code: NIGHT.captives, text: 'The Captives are overrun. (→R3)' })
	g.steps = []
	later(g, { k: 'end', res: 'R3' })
}
/** Damage to The Captives from a card effect (Endless Night, Fire!) — or healing (Bloodied Paths). */
function hurtCaptives(g: Game, d: number, why: string) {
	const n = g.night!
	n.captives = Math.max(0, Math.min(10, n.captives + d))
	say(g, `${why}: The Captives ${d > 0 ? `take ${d} damage` : `heal ${-d} damage`} (${n.captives}/10).`)
	captivesCheck(g)
}

// ---------------------------------------------------------------- the Enemy deck
function nightEnemyDraw(g: Game, i: Investigator) {
	const n = g.night!
	if (!n.enemyDeck.length) {
		n.enemyDeck = shuffle(n.enemyDiscard, rng(g))
		n.enemyDiscard = []
		if (n.enemyDeck.length) say(g, 'The Enemy deck is empty: its discard pile is shuffled back in.')
	}
	const code = n.enemyDeck.shift()
	if (!code) return say(g, 'The Enemy deck is spent: nothing comes out of the dark.')
	if (n.cancelDraw) {
		n.cancelDraw = false
		n.enemyDiscard.push(code)
		say(g, `Gideon's trap holds: ${nameOf(code)} is discarded instead.`)
		return notice(g, { kind: 'notice', style: 'card', title: `${nameOf(code)} — trapped`, code, text: 'Codex 6: the next card drawn from the Enemy deck is discarded instead.' })
	}
	say(g, `${i.name} draws ${nameOf(code)} from the Enemy deck.`)
	notice(g, { kind: 'notice', style: 'card', title: nameOf(code), code, text: card(code).text })
	nightSpawn(g, i, code)
}
/** Outer Fields locations by direction, or with the fewest / most enemies. */
function spawnSpots(g: Game, code: string): string[] {
	const n = g.night!
	const fields = g.locs.filter(isOuter)
	const t = card(code).text ?? ''
	const dir = t.match(/Outer Fields \((\w+)\)/)?.[1]
	if (dir) return fields.filter((l) => n.spots[l.id] === dir).map((l) => l.id)
	const count = (l: Location) => g.enemies.filter((e) => e.loc === l.id).length
	if (/fewest enemies/.test(t)) {
		const m = Math.min(...fields.map(count))
		return fields.filter((l) => count(l) === m).map((l) => l.id)
	}
	if (/most enemies/.test(t)) {
		const m = Math.max(...fields.map(count))
		return fields.filter((l) => count(l) === m).map((l) => l.id)
	}
	return []
}
function nightSpawn(g: Game, i: Investigator, code: string) {
	const at = spawnSpots(g, code)
	if (!at.length) return spawnEngaged(g, code, i)
	if (at.length === 1) return spawnAt(g, code, at[0])
	nask(g, {
		kind: 'choose', inv: i.idx, title: `${nameOf(code)} spawns: which Outer Fields? (they are tied)`,
		options: at.map((id) => ({ id, label: spotName(g, loc(g, id)!), code: loc(g, id)!.code, back: !loc(g, id)!.revealed })),
		then: 'nightSpawnAt', data: code,
	})
}
function spawnAt(g: Game, code: string, id: string) {
	g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: id, keys: [] })
	say(g, `${nameOf(code)} emerges from ${spotName(g, loc(g, id)!)}.`)
	engageAll(g)
}

// ---------------------------------------------------------------- locations
function nightRevealed(g: Game, l: Location, invIdx?: number) {
	const n = g.night!
	// Barn: place the set-aside Ajax story asset at this location (codex Ω)
	if (l.code === NIGHT.barn && !n.codex.includes('omega')) {
		const i = invIdx != null ? g.invs[invIdx] : active(g).find((x) => x.loc === l.id)
		if (i) later(g, { k: 'nightOmega', inv: i.idx })
	}
}
export function nightLocAbilities(g: Game, i: Investigator, l: Location) {
	const n = g.night!
	const out: { what: string; label: string; action: boolean; code?: string }[] = []
	const mine = g.active === i.idx
	// the act: spend 1 clue — place a barrier, decoy or trap at your location; resign
	if (mine && i.clues >= 1) out.push({ what: 'defend', label: 'Spend 1 clue: place a barrier, decoy or trap at your location', action: false, code: NIGHT.act })
	if (l.code === NIGHT.farmhouse) {
		const cost = players(g)
		if (mine && i.resources >= cost) out.push({ what: 'farmMove', label: `Spend ${cost} resource${cost > 1 ? 's' : ''}: move to a connecting location`, action: false })
		if (!n.used.includes('farm@round')) out.push({ what: 'farmClue', label: 'Gain 1 clue (group limit once per round)', action: true })
	}
	if ((l.code === NIGHT.milkhouse || l.code === NIGHT.coop) && !n.used.includes(`fire${l.id}@round`) && g.setAside.includes(NIGHT.fire))
		out.push({ what: 'fireDraw', label: 'Draw 1 set-aside Fire! and shuffle 1 more into the encounter deck (once per round)', action: true, code: NIGHT.fire })
	if (l.code === NIGHT.vineyard && mine && !n.used.includes(`vine${i.idx}@turn`) && g.enemies.some((e) => e.loc === l.id && e.engaged !== i.idx && !massive(g, e)))
		out.push({ what: 'vineEngage', label: 'Engage an enemy at Vineyard (once per turn)', action: false })
	if (l.code === NIGHT.pasture && mine && n.traps.includes(l.id)) out.push({ what: 'pastureMove', label: 'Pasture has a trap: move to a connecting location', action: false })
	if (l.code === NIGHT.bloodied && !n.used.includes('bloodied@game') && g.enemies.some((e) => e.loc === l.id))
		out.push({ what: 'bloodied', label: 'Move an enemy here to a connecting location (group limit once per game)', action: true })
	if (l.code === NIGHT.hills && mine && !n.used.includes('hills@game') && (n.enemyDeck.length || n.enemyDiscard.length))
		out.push({ what: 'hills', label: `Look at the top ${players(g)} card${players(g) > 1 ? 's' : ''} of the Enemy deck, discard any (group limit once per game)`, action: false })
	if (l.code === NIGHT.corn && mine && !n.used.includes(`corn${i.idx}@turn`) && Object.keys(n.barriers).length)
		out.push({ what: 'corn', label: 'Move a barrier to anywhere else (once per turn)', action: false })
	if (l.code === NIGHT.knoll && mine && !n.used.includes(`knoll${i.idx}@turn`) && n.traps.length)
		out.push({ what: 'knoll', label: 'Move a trap to anywhere else (once per turn)', action: false })
	if (l.code === NIGHT.crops && mine && !n.used.includes(`crops${i.idx}@turn`) && n.decoys.length)
		out.push({ what: 'crops', label: 'Move a decoy to anywhere else (once per turn)', action: false })
	for (const a of n.attached.filter((a) => a.loc === l.id && a.code === NIGHT.fire)) out.push({ what: `fire:${a.uid}`, label: 'Put out the Fire!: test Agility (4)', action: true, code: NIGHT.fire })
	if (controls(g, i, NIGHT.ajax) && !n.used.includes('ajax@round')) out.push({ what: 'ajax', label: 'Exhaust Ajax: move twice, or ride to any Field location', action: true, code: NIGHT.ajax })
	out.push({ what: 'resign', label: 'Resign (the act): flee the farm', action: true, code: NIGHT.act })
	return out
}
const locOpts = (g: Game, ids: string[]): Option[] => ids.map((id) => ({ id, label: spotName(g, loc(g, id)!), code: loc(g, id)!.code, back: !loc(g, id)!.revealed }))
function nightLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const n = g.night!
	if (what.startsWith('fire:')) return now(g, testStep(g, i, 'a', 4, 'other', 'Fire!', { onWin: [{ k: 'houseUnattach', uid: Number(what.slice(5)) }] }))
	switch (what) {
		case 'defend':
			i.clues--
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'The Longest Night: you spend 1 clue — place what at your location?',
				options: [
					{ id: 'barrier', label: 'A barrier (between here and a connecting location)', code: NIGHT.ref },
					{ id: 'decoy', label: 'A decoy', code: NIGHT.ref, disabled: !placePrompt(g, i.idx, 'decoy', l.id, '') },
					{ id: 'trap', label: 'A trap', code: NIGHT.ref, disabled: !placePrompt(g, i.idx, 'trap', l.id, '') },
				],
				then: 'nightDefend',
			}
			return
		case 'farmMove':
			i.resources -= players(g)
			g.prompt = { kind: 'choose', inv: i.idx, title: 'The Farmhouse: move to a connecting location', options: locOpts(g, connected(g, l.id)), then: 'pickMove' }
			return
		case 'farmClue':
			n.used.push('farm@round')
			i.clues++
			return say(g, `${i.name} gains 1 clue at The Farmhouse.`)
		case 'fireDraw': {
			n.used.push(`fire${l.id}@round`)
			take(g.setAside, NIGHT.fire)
			const more = g.setAside.includes(NIGHT.fire)
			if (more) {
				take(g.setAside, NIGHT.fire)
				g.encDeck = shuffle([...g.encDeck, NIGHT.fire], rng(g))
			}
			say(g, `${i.name} sets the ${nameOf(l.code)} alight${more ? ', and another Fire! is shuffled into the encounter deck' : ''}.`)
			return now(g, { k: 'revealEnc', inv: i.idx, code: NIGHT.fire })
		}
		case 'vineEngage': {
			n.used.push(`vine${i.idx}@turn`)
			const opts = g.enemies.filter((e) => e.loc === l.id && e.engaged !== i.idx && !massive(g, e))
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Vineyard: engage which enemy?', options: opts.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })), then: 'nightEngage' }
			return
		}
		case 'pastureMove':
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Pasture: move to a connecting location', options: locOpts(g, connected(g, l.id)), then: 'pickMove', optional: true }
			return
		case 'bloodied': {
			n.used.push('bloodied@game')
			const opts = g.enemies.filter((e) => e.loc === l.id)
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Bloodied Paths: move which enemy?', options: opts.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })), then: 'nightBloodied' }
			return
		}
		case 'hills': {
			n.used.push('hills@game')
			if (!n.enemyDeck.length) {
				n.enemyDeck = shuffle(n.enemyDiscard, rng(g))
				n.enemyDiscard = []
			}
			const top = n.enemyDeck.slice(0, players(g))
			say(g, `${i.name} looks out from the Desolate Hills at what is coming (${top.length} card${top.length === 1 ? '' : 's'}).`)
			return now(g, { k: 'nightHills', inv: i.idx, left: top.length, at: 0, seen: 0, of: top.length })
		}
		case 'corn':
			n.used.push(`corn${i.idx}@turn`)
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Blighted Cornfields: move which barrier?', options: Object.keys(n.barriers).map((k) => ({ id: k, label: `${edgeLabel(g, k.split('|') as [string, string])} (${n.barriers[k]})`, code: NIGHT.ref })), then: 'nightCornFrom' }
			return
		case 'knoll':
		case 'crops': {
			n.used.push(`${what}${i.idx}@turn`)
			const kind = what === 'knoll' ? 'trap' : 'decoy'
			const from = kind === 'trap' ? n.traps : n.decoys
			g.prompt = { kind: 'choose', inv: i.idx, title: `${nameOf(l.code === NIGHT.knoll ? NIGHT.knoll : NIGHT.crops)}: move which ${kind}?`, options: locOpts(g, from), then: 'nightTokenFrom', data: kind }
			return
		}
		case 'ajax': {
			n.used.push('ajax@round')
			const fields = g.locs.filter((x) => isField(x) && x.id !== i.loc).map((x) => x.id)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Ajax: ride to a Field location, or move twice (pick the first step)',
				options: [
					...fields.map((id) => ({ ...locOpts(g, [id])[0], label: `Ride to ${spotName(g, loc(g, id)!)}` })),
					...connected(g, l.id).filter((id) => !fields.includes(id)).map((id) => ({ ...locOpts(g, [id])[0], id: 'two:' + id, label: `Move to ${spotName(g, loc(g, id)!)}, then once more` })),
				],
				then: 'nightAjax',
			}
			return
		}
		case 'resign':
			i.resigned = true
			for (const e of g.enemies) if (e.engaged === i.idx) e.engaged = null
			say(g, `${i.name} slips away into the cornfields (resigned).`)
			nightGone(g, i)
			if (i.idx === g.lead && active(g).length) g.lead = active(g)[0].idx
			// if each undefeated investigator has resigned: (→R3)
			if (!active(g).length) {
				g.steps = []
				return later(g, { k: 'end', res: 'R3' })
			}
			return now(g, { k: 'endTurn', inv: i.idx })
	}
}
function nightDiscovered(g: Game, i: Investigator, l: Location) {
	const n = g.night!
	if (l.clues > 0) return
	// Outer Fields: after you discover the last clue from this location…
	if (l.code === NIGHT.bloodied && !n.used.includes('bloodiedHeal@game') && n.captives > 0) {
		n.used.push('bloodiedHeal@game')
		later(g, { k: 'nightHurtCaptives', n: -2, why: 'Bloodied Paths' })
	}
	if (l.code === NIGHT.corn) later(g, { k: 'nightPlace', inv: i.idx, kind: 'barrier', at: l.id, why: 'Blighted Cornfields' })
	if (l.code === NIGHT.knoll) later(g, { k: 'nightPlace', inv: i.idx, kind: 'trap', at: l.id, why: 'Scorched Knoll' })
	if (l.code === NIGHT.crops) later(g, { k: 'nightPlace', inv: i.idx, kind: 'decoy', at: l.id, why: 'Rancid Crops' })
	// Dr. Rosa Marquez: after you discover the last clue at your location (codex Θ)
	if (controls(g, i, NIGHT.rosa) && !n.codex.includes('theta')) later(g, { k: 'nightTheta', inv: i.idx })
}
function nightFogLifts(g: Game, l: Location) {
	const n = g.night!
	const f = n.attached.find((a) => a.code === NIGHT.fog && a.loc === l.id)
	if (!f) return
	n.attached = n.attached.filter((a) => a !== f)
	g.encDiscard.push(f.code)
	say(g, 'The Obscuring Fog lifts.')
}

// ---------------------------------------------------------------- residents and the codex
/** An investigator leaves the farm: the residents and Ajax with them leave play. */
function nightGone(g: Game, i: Investigator) {
	const n = g.night!
	for (const a of n.allies.filter((a) => a.owner === i.idx)) if (a.code !== NIGHT.ajax) n.aside.push(a.code)
	n.allies = n.allies.filter((a) => a.owner !== i.idx)
}
function nightHurt(g: Game, code: string, d: number, hh: number) {
	const n = g.night!
	const c = card(code) as ECardLike
	const cur = (n.hurt[code] ??= { d: 0, h: 0 })
	cur.d += d
	cur.h += hh
	if ((c.hp != null && cur.d >= c.hp) || (c.san != null && cur.h >= c.san)) {
		n.allies = n.allies.filter((a) => a.code !== code)
		delete n.hurt[code]
		if (code === NIGHT.ajax) return say(g, 'Ajax is defeated.')
		n.aside.push(code)
		const key = RESIDENT_KEY[code]
		if (key) {
			g.vale!.rel[key] = Math.max(0, (g.vale!.rel[key] ?? 0) - 1)
			n.notes.push(`${nameOf(code)} was defeated: their Relationship Level decreases.`)
		}
		say(g, `${nameOf(code)} is defeated and set aside${key ? '. Their Relationship Level decreases' : ''}.`)
	}
}
const STOOD: Record<number, [string, string]> = { 2: ['leah', VALE.leah], 3: ['simeon', VALE.simeon], 4: ['william', VALE.william], 5: ['river', VALE.river], 6: ['gideon', VALE.gideon], 7: ['judith', VALE.judith], 8: ['theo', VALE.theo] }
function nightCodex(g: Game, i: Investigator, num: number) {
	const n = g.night!
	const st = STOOD[num]
	if (!st || n.codex.includes('c' + num)) return
	n.codex.push('c' + num)
	const [key, code] = st
	const S = GUIDE.the_longest_night?.story ?? {}
	const title = `Codex ${num}: ${nameOf(code)}`
	say(g, `${title}.`)
	n.flags.push(`${key}_stood_by_you`)
	n.notes.push(`In ${nameOf(code)}’s Notes: ${strip(S[`${key}_stood_by_you`]?.text).replace(/^.*record /i, '')}`)
	notice(g, { kind: 'notice', style: 'story', title, story: `codex_${num}_story`, code, text: strip(S[`codex_${num}_effects`]?.text) })
	switch (num) {
		case 2: {
			// deal 3 damage to the nearest enemy
			const d = distances(g, i.loc!)
			const es = g.enemies.filter((e) => e.loc && d[e.loc] != null)
			const m = Math.min(...es.map((e) => d[e.loc!]))
			const near = es.filter((e) => d[e.loc!] === m)
			if (!near.length) return say(g, 'There is no enemy near enough.')
			if (near.length === 1) return later(g, { k: 'nightHitPick', inv: i.idx, choice: String(near[0].uid), data: 3 })
			return later(g, { k: 'nightAsk', p: { kind: 'choose', inv: i.idx, title: 'Codex 2: Leah deals 3 damage to the nearest enemy — which one?', options: near.map((e) => ({ id: String(e.uid), label: `${nameOf(e.code)} (${spotName(g, loc(g, e.loc)!)})`, code: e.code })), then: 'nightHitPick', data: 3 } })
		}
		case 3:
			return later(g, { k: 'nightPlace', inv: i.idx, kind: 'decoy', at: null, why: 'Codex 3' })
		case 4:
			for (const x of active(g)) x.clues++
			return say(g, 'Each investigator gains 1 clue.')
		case 5: {
			const opts = g.enemies.filter((e) => e.loc && !hasTrait(e.code, 'elite'))
			if (!opts.length) return say(g, 'There is no non-Elite enemy to draw away.')
			return later(g, { k: 'nightAsk', p: { kind: 'choose', inv: i.idx, title: 'Codex 5: River draws a non-Elite enemy away — which one?', options: opts.map((e) => ({ id: String(e.uid), label: `${nameOf(e.code)} (${spotName(g, loc(g, e.loc)!)})`, code: e.code })), then: 'nightRiverPick' } })
		}
		case 6:
			n.cancelDraw = true
			return say(g, 'Gideon sets his trap: the next card drawn from the Enemy deck will be discarded.')
		case 7:
			return later(g, { k: 'nightPlace', inv: i.idx, kind: 'trap', at: null, why: 'Codex 7' })
		case 8: {
			const here = i.loc!
			const opts: Option[] = [
				...Object.keys(n.barriers).filter((k) => k.split('|').includes(here)).map((k) => ({ id: 'b:' + k, label: `The barrier between ${edgeLabel(g, k.split('|') as [string, string])}`, code: NIGHT.ref })),
				...(n.decoys.includes(here) ? [{ id: 'd:' + here, label: 'The decoy here', code: NIGHT.ref }] : []),
				...(n.traps.includes(here) ? [{ id: 't:' + here, label: 'The trap here', code: NIGHT.ref }] : []),
				{ id: 'none', label: 'Move nothing — just ride', code: VALE.theo },
			]
			return later(g, { k: 'nightAsk', p: { kind: 'choose', inv: i.idx, title: 'Codex 8: Theo’s truck — you may take 1 barrier, decoy or trap from here along', options: opts, then: 'nightTheoWhat' } })
		}
	}
}

// ---------------------------------------------------------------- chaos tokens
function nightToken(g: Game, tok: string, i: Investigator, hard: boolean): { v: number; note: string; auto?: boolean; again?: boolean } {
	const d = doomInPlay(g)
	switch (tok) {
		case 'skull': {
			const x = hard ? d : Math.ceil(d / 2)
			return { v: -x, note: `-X: X is ${hard ? 'the number of doom in play' : 'half the doom in play, rounded up'} (${d} doom).` }
		}
		case 'cultist':
			return { v: hard ? -3 : -2, note: hard ? 'If you succeed, place 1 barrier at your location.' : 'Place 1 barrier at your location.' }
		case 'tablet':
			return hard
				? { v: -4, note: 'The nearest enemy readies, moves and attacks as if it were the enemy phase.' }
				: { v: -1, note: 'Reveal another token. If you fail, the nearest enemy readies, moves and attacks as if it were the enemy phase.', again: true }
		case 'elder_thing':
			return { v: hard ? -5 : -4, note: hard ? 'Remove a barrier, decoy or trap at your location.' : 'If you fail, remove 1 barrier, decoy or trap at your location.' }
		case 'auto_fail':
			return { v: 0, note: 'Auto-fail token: skill counts as 0.', auto: true }
		case 'elder_sign': {
			const es = elderSign(i.code)
			return { v: es.n, note: `Elder sign: ${es.text}` }
		}
	}
	return { v: Number(tok), note: '' }
}
function nightTokenAfter(g: Game, tok: string, success: boolean, hard: boolean, i: Investigator): Step[] {
	if (tok === 'cultist' && (!hard || success)) return [{ k: 'nightPlace', inv: i.idx, kind: 'barrier', at: i.loc, why: 'The cultist token' }]
	if (tok === 'tablet' && (hard || !success)) return [{ k: 'nightNearestRush', inv: i.idx }]
	if (tok === 'elder_thing' && (hard || !success)) return [{ k: 'nightRemoveHere', inv: i.idx }]
	return []
}
/** After a test: Retaliate and Alert. */
function nightTestDone(g: Game, t: SkillTest): Step[] {
	const out: Step[] = []
	if ((t.kind === 'fight' || t.kind === 'evade') && typeof t.target === 'number') {
		const e = enemy(g, t.target)
		if (e) {
			const txt = keyText(g, e.code)
			if (t.kind === 'fight' && !t.success && !e.exhausted && /\bRetaliate\b/.test(txt)) {
				say(g, `${nameOf(e.code)} retaliates!`)
				out.push({ k: 'attack', enemy: e.uid, inv: t.inv, exhaust: false, force: true })
			}
			if (t.kind === 'evade' && !t.success && /\bAlert\b/.test(txt)) {
				say(g, `${nameOf(e.code)} is alert — it lashes out!`)
				out.push({ k: 'attack', enemy: e.uid, inv: t.inv, exhaust: false, force: true })
			}
		}
	}
	return out
}

// ---------------------------------------------------------------- encounter cards
function nightTreachery(g: Game, i: Investigator, code: string, surge: () => void): boolean {
	const n = g.night!
	const name = nameOf(code)
	const l = loc(g, i.loc)
	switch (code) {
		case NIGHT.endless:
			g.encDiscard.push(code)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Endless Night: you must decide (Peril)',
				options: [
					{ id: 'doom', label: 'Remove 1 doom from the agenda', disabled: g.agenda.doom < 1 },
					{ id: 'captives', label: 'Deal 2 damage to The Captives', code: NIGHT.captives },
					{ id: 'self', label: 'Take 3 direct damage and 3 direct horror' },
				],
				then: 'nightEndless',
			}
			return true
		case NIGHT.incursion: {
			g.encDiscard.push(code)
			const x = Math.ceil(doomInPlay(g) / 2)
			now(g, testStep(g, i, 'a', x, 'treachery', name, { onFail: [{ k: 'nightIncursion', inv: i.idx }] }))
			return true
		}
		case NIGHT.downpour:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'i', 3, 'treachery', name, { onFail: [{ k: 'houseDownpour', inv: i.idx }] }))
			return true
		case NIGHT.mutations:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', Math.max(0, 5 - i.horror), 'treachery', name, { onFail: [{ k: 'houseMutations', inv: i.idx }] }))
			return true
		case NIGHT.enervation:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'c', Math.max(0, 5 - i.damage), 'treachery', name, { onFail: [{ k: 'houseEnervation', inv: i.idx }] }))
			return true
		case NIGHT.desiccation:
			n.desiccation++
			say(g, `Desiccation: as an additional cost to play a card, an investigator must take ${n.desiccation} damage.`)
			return true
		case NIGHT.rot: {
			const items = i.play.filter((c) => hasTrait(c.code, 'item') && PCARDS[c.code]?.type === 'asset' && !blanked(g, c.uid))
			if (!items.length) {
				g.encDiscard.push(code)
				surge()
				return true
			}
			if (items.length === 1) {
				now(g, { k: 'houseRotPick', inv: i.idx, choice: String(items[0].uid) })
				return true
			}
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Fungal Rot: attach it to an Item asset you control', options: items.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'houseRotPick' }
			return true
		}
		case NIGHT.fire: {
			const free = g.locs.filter((x) => !n.attached.some((a) => a.code === NIGHT.fire && a.loc === x.id))
			if (!free.length) {
				g.encDiscard.push(code)
				return true
			}
			const burning = n.attached.filter((a) => a.code === NIGHT.fire).map((a) => a.loc)
			const spread = free.filter((x) => burning.some((b) => connected(g, b).includes(x.id)))
			const at = nearest(g, i.loc, (spread.length ? spread : free).map((x) => x.id))[0]
			n.attached.push({ uid: g.uid++, code, loc: at })
			say(g, `Fire! Flames take hold at ${spotName(g, loc(g, at)!)}.`)
			return true
		}
		case NIGHT.cryptChill:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 4, 'treachery', name, { onFail: [{ k: 'rockCryptChill', inv: i.idx }] }))
			return true
		case NIGHT.fog:
			if (!l || n.attached.some((a) => a.code === NIGHT.fog && a.loc === l.id)) {
				g.encDiscard.push(code)
				return true
			}
			n.attached.push({ uid: g.uid++, code, loc: l.id })
			say(g, `Obscuring Fog rolls over ${spotName(g, l)} (+2 shroud).`)
			return true
		case NIGHT.hunting:
			g.encDiscard.push(code)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Hunting Shadow (Peril): you must either',
				options: [
					{ id: 'clue', label: 'Spend 1 clue', disabled: i.clues < 1 },
					{ id: 'damage', label: 'Take 2 damage' },
				],
				then: 'nightHunting',
			}
			return true
		case NIGHT.falseLead:
			g.encDiscard.push(code)
			if (!i.clues) {
				surge()
				return true
			}
			now(g, testStep(g, i, 'i', 4, 'treachery', name, { onFail: [{ k: 'nightFalseLead', inv: i.idx }] }))
			return true
		case NIGHT.rotting:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 3, 'treachery', name, { onFail: [{ k: 'nightByHorror', inv: i.idx, src: name }] }))
			return true
		case NIGHT.frozen:
		case NIGHT.voices:
			i.threat.push(threatCard(g, code, i.idx))
			say(g, `${name} takes hold of ${i.name}.`)
			return true
	}
	return false
}

// ---------------------------------------------------------------- the agenda, the act, the end of the round
function nightTurnStart(g: Game, i: Investigator) {
	const n = g.night!
	n.extra[i.idx] = []
	const lose = n.lose[i.idx] ?? 0
	if (lose) {
		i.actions = Math.max(0, i.actions - lose)
		delete n.lose[i.idx]
		say(g, `${i.name} loses ${lose} action${lose > 1 ? 's' : ''} to the downpour.`)
	}
}
function nightAgenda(g: Game) {
	const n = g.night!
	const a = agendaCard(g)
	say(g, `The agenda advances: ${a.backName}. Dawn breaks over Atwood Farm.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	const dancers = n.allies.filter((x) => DANCERS.some(([c]) => c === x.code))
	g.steps = []
	nask(g, {
		kind: 'choose', inv: g.lead, title: 'A Final Sacrifice: the lead investigator must decide',
		options: [
			{ id: 'trauma', label: 'Each undefeated investigator suffers 1 mental trauma.' },
			...dancers.map((x) => ({ id: x.code, label: `${nameOf(x.code)} steps between you and the monstrosity, sacrificing themselves.`, code: x.code })),
		],
		then: 'nightSacrifice',
	})
}
function nightAct(g: Game) {
	const n = g.night!
	const a = actCard(g)
	say(g, `The act advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	g.steps = []
	later(g, { k: 'end', res: n.captives <= 4 ? 'R1' : 'R2' })
}
function nightRoundEnds(g: Game) {
	const n = g.night!
	n.used = n.used.filter((u) => !u.endsWith('@round'))
	const steps: Step[] = []
	// Fire!: each card with health at this location takes 1 direct damage (Slithering Hybrids ignore it)
	for (const f of n.attached.filter((a) => a.code === NIGHT.fire)) {
		const l = loc(g, f.loc)
		if (!l) continue
		say(g, `The fire at ${spotName(g, l)} burns on.`)
		for (const x of active(g).filter((x) => x.loc === l.id)) {
			steps.push({ k: 'damage', inv: x.idx, dmg: 1, hor: 0, direct: true, src: 'Fire!' })
			for (const c of x.play.filter((c) => (PCARDS[c.code]?.hp ?? 0) > 0)) c.damage++
			for (const a of n.allies.filter((a) => a.owner === x.idx)) steps.push({ k: 'nightHurtResident', code: a.code, d: 1, h: 0 })
		}
		if (l.code === NIGHT.farmhouse) steps.push({ k: 'nightHurtCaptives', n: 1, why: 'Fire!' })
		for (const e of g.enemies.filter((e) => e.loc === l.id && !ignores(e.code).fire)) steps.push({ k: 'nightBurn', enemy: e.uid })
	}
	allyCheck(g)
	// Dissonant Voices: discard at the end of the round
	for (const i of g.invs)
		for (const t of i.threat.filter((t) => t.code === NIGHT.voices)) {
			i.threat = i.threat.filter((x) => x !== t)
			g.encDiscard.push(t.code)
			say(g, `The dissonant voices fade from ${i.name}'s mind.`)
		}
	if (n.desiccation > 0) {
		n.desiccation--
		g.encDiscard.push(NIGHT.desiccation)
		say(g, 'One Desiccation dries up and is discarded.')
	}
	now(g, ...steps)
}

const CAPTIVE_XP = [5, 4, 4, 3, 3, 3, 3, 2, 2, 1]
function nightEnding(g: Game, res: string) {
	const n = g.night!
	const log: string[] = [...n.notes]
	const flags = [...n.flags]
	const adds: { inv: number; code: string }[] = []
	const real = res === 'no_resolution' ? 'R3' : res
	let bonus = 0
	// each defeated investigator is devoured (killed)
	for (const i of g.invs.filter((x) => x.defeated)) {
		log.push(`${i.name} was devoured (killed).`)
		flags.push(`killed:${i.code}`)
	}
	if (!g.invs.some((x) => !x.defeated)) {
		log.push('There are no surviving investigators to continue the campaign: the investigators lose the campaign.')
		flags.push('lost_the_campaign')
	}
	if (real === 'R1' || real === 'R2') {
		const dmg = n.captives
		bonus = CAPTIVE_XP[Math.min(9, dmg)] ?? 1
		log.push(`${dmg} damage on The Captives: each investigator earns ${bonus} bonus experience.`)
		log.push(real === 'R1' ? 'The captives were saved.' : 'Many captives were lost.')
		flags.push(real === 'R1' ? 'captives_were_saved' : 'many_captives_were_lost')
	} else {
		log.push('All the captives were lost.')
		flags.push('all_the_captives_were_lost')
		// the guilt haunts you forever: a random basic Madness weakness
		const pool = Object.values(PCARDS).filter((c) => c.subtype === 'basicweakness' && hasTrait(c.code, 'madness')).map((c) => c.code)
		for (const i of g.invs) {
			if (!pool.length) break
			const code = pool[pick(pool.length, rng(g))]
			adds.push({ inv: i.idx, code })
			log.push(`${i.name} adds ${nameOf(code)} (a basic Madness weakness) to their deck.`)
		}
	}
	// Ajax, if under an investigator's control; Dr. Rosa Marquez always
	const ajax = n.allies.find((a) => a.code === NIGHT.ajax)
	if (ajax) {
		adds.push({ inv: ajax.owner, code: NIGHT.ajax })
		log.push(`${g.invs[ajax.owner].name} adds Ajax to their deck (it does not count toward deck size).`)
	}
	const rosa = n.allies.find((a) => a.code === NIGHT.rosa)?.owner ?? (g.invs[g.lead] && !g.invs[g.lead].defeated ? g.lead : (g.invs.find((x) => !x.defeated) ?? g.invs[0]).idx)
	adds.push({ inv: rosa, code: NIGHT.rosa })
	log.push(`${g.invs[rosa].name} adds Dr. Rosa Marquez to their deck (it does not count toward deck size).`)
	log.push('Dr. Marquez has a plan.')
	log.push('Areas surveyed: Southern Fields.')
	flags.push('dr_marquez_has_a_plan', 'the_longest_night')
	g.over = { resolution: real, xp: 0, trauma: {}, bonusXp: bonus, log: [...log, ...flags.map((f) => '#' + f)], adds }
	g.prompt = null
	g.steps = []
	return real
}

// ---------------------------------------------------------------- the scenario's steps
function nightStep(g: Game, s: Step) {
	const n = g.night!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	const S = GUIDE.the_longest_night?.story ?? {}
	const story = (id: string, title: string, code?: string, text?: string) => notice(g, { kind: 'notice', style: 'story', title, story: id, code, text })
	switch (s.k) {
		case 'nightAsk':
			if (s.p.kind === 'choose' && !s.p.options.some((o: Option) => !o.disabled)) return
			g.prompt = s.p
			return
		case 'nightAskConfront':
			g.prompt = {
				kind: 'choose', inv: g.lead, title: 'Mother Rachel enters with her procession. Do you…',
				text: 'Your choice adds a token to the chaos bag for the rest of the campaign.',
				options: [
					{ id: 'confront', label: 'Confront Mother Rachel. (+1 tablet token)', code: VALE.rachel },
					{ id: 'hide', label: 'Keep hidden. (+1 skull token)', code: NIGHT.farmhouse },
				],
				then: 'nightConfront', data: { dances: s.dances, flags: s.flags },
			}
			return
		case 'nightConfront': {
			const confront = s.choice === 'confront'
			const add = (toks: string[]) => {
				for (const t of toks) (g.vale!.added.push(t), g.bag.push(t))
				say(g, `${toks.map((t) => `1 ${t.replace('_', ' ')}`).join(' and ')} token${toks.length > 1 ? 's are' : ' is'} added to the chaos bag for the rest of the campaign.`)
			}
			add([confront ? 'tablet' : 'skull'])
			story(confront ? 'intro_2' : 'intro_3', confront ? 'You confront her' : 'You keep hidden', VALE.rachel, strip(S[confront ? 'add_tablet' : 'add_skull']?.text))
			story('intro_4', 'Mother Rachel', VALE.rachel)
			const d = s.data.dances as number
			if (d >= 2) {
				add(['cultist'])
				story('intro_5', 'Your friends', VALE.rachel, strip(S.add_cultist?.text))
			} else if (d === 1) {
				add(['cultist', 'elder_thing'])
				story('intro_6', 'A friend', VALE.rachel, strip(S.add_cultist_and_elder_thing?.text))
			} else {
				add(['elder_thing'])
				n.flags.push('faced_the_night_alone')
				n.notes.push('The investigators faced the longest night alone.')
				story('intro_7', 'Alone', VALE.rachel, strip(S.add_elder_thing?.text))
			}
			story('intro_8', 'The longest night', NIGHT.ursine)
			notice(g, { kind: 'notice', style: 'card', title: 'Night Two', code: NIGHT.nightTwo, back: true, text: ENC[NIGHT.nightTwo]?.back })
			const bear = g.enemies.find((e) => e.code === NIGHT.ursine)
			if (bear?.damage) story('wound_bear', 'The bear was wounded', NIGHT.ursine, strip(S.wound_bear?.text))
			for (const x of rotate(g)) later(g, { k: 'nightStartAt', inv: x.idx })
			later(g, { k: 'nightDefenses', flags: s.data.flags })
			return
		}
		case 'nightStartAt':
			g.prompt = {
				kind: 'choose', inv: s.inv, title: `${i!.name}: where do you begin? (any location)`,
				options: locOpts(g, g.locs.map((l) => l.id)),
				then: 'nightStartPick',
			}
			return
		case 'nightStartPick':
			i!.loc = s.choice
			say(g, `${i!.name} begins at ${spotName(g, loc(g, s.choice)!)}.`)
			return revealLocation(g, s.choice, { k: 'revealLoc', inv: i!.idx })
		case 'nightDefenses': {
			// prepare your defenses: 1 decoy, 1 trap and 1 barrier per investigator, anywhere; then the clues and residents
			const alone = n.flags.includes('faced_the_night_alone')
			notice(g, { kind: 'notice', style: 'card', title: 'Prepare your defenses!', code: NIGHT.ref, text: `${strip(S.prepare_defenses?.text)}\n\n${strip(alone ? S.alone_clues?.text : S.friend_clues?.text)}` })
			later(g, { k: 'nightPlace', inv: g.lead, kind: 'decoy', at: null, why: 'Prepare your defenses' }, { k: 'nightPlace', inv: g.lead, kind: 'trap', at: null, why: 'Prepare your defenses' })
			for (let k = 0; k < players(g); k++) later(g, { k: 'nightPlace', inv: g.lead, kind: 'barrier', at: null, why: 'Prepare your defenses' })
			for (const x of g.invs) x.clues += alone ? 3 : 2
			later(g, { k: 'nightResidents', flags: s.flags })
			return
		}
		case 'nightResidents':
			nightResidents(g, s.flags ?? [])
			g.invs.forEach((x) => later(g, { k: 'mulligan', inv: x.idx }))
			later(g, { k: 'phase', p: 'investigation' })
			return
		case 'nightPlace': {
			const p = placePrompt(g, s.inv ?? g.lead, s.kind, s.at ?? null, s.why)
			if (!p) return say(g, `${s.why}: there is nowhere to place a ${s.kind}.`)
			g.prompt = p
			return
		}
		case 'nightPlaced':
			return placeIt(g, s.data.kind, s.choice, s.data.why)
		case 'nightDefend':
			return now(g, { k: 'nightPlace', inv: i!.idx, kind: s.choice, at: i!.loc, why: 'The Longest Night' })
		case 'nightEnemyDraw':
			if (i && !isOut(i)) nightEnemyDraw(g, i)
			return
		case 'nightSpawnAt':
			return spawnAt(g, s.data, s.choice)
		case 'nightCaptives': {
			// The Captives: each ready, unengaged enemy at The Farmhouse attacks as though engaged with them
			const fh = farmhouse(g)
			if (!fh) return
			const steps: Step[] = []
			for (const e of g.enemies.filter((e) => e.loc === fh.id && !e.exhausted && e.engaged == null)) {
				if (massive(g, e) && active(g).some((x) => x.loc === fh.id)) continue
				steps.push({ k: 'nightMaul', enemy: e.uid })
			}
			return now(g, ...steps)
		}
		case 'nightMaul': {
			const e = enemy(g, s.enemy)
			if (e && !e.exhausted && !g.over) maul(g, e)
			return
		}
		case 'nightEnemyEnds':
			for (const uid of n.massive) {
				const e = enemy(g, uid)
				if (e) e.exhausted = true
			}
			n.massive = []
			return
		case 'nightAfterAttack': {
			// Lupine Hybrid: after it attacks, heal 1 damage from it
			const e = enemy(g, s.enemy)
			if (e && e.code.startsWith('10645')) lupineHeals(g, e)
			return
		}
		case 'nightRoundEnds':
			return nightRoundEnds(g)
		case 'nightBurn': {
			const e = enemy(g, s.enemy)
			if (e) nightHit(g, e, 1)
			return
		}
		case 'nightHurtResident':
			return nightHurt(g, s.code, s.d, s.h)
		case 'nightHurtCaptives':
			return hurtCaptives(g, s.n, s.why)
		case 'nightOmega': {
			if (n.codex.includes('omega')) return
			n.codex.push('omega')
			take(g.setAside, NIGHT.ajax)
			story('codex_omega_story', 'Codex Ω: Ajax', NIGHT.ajax, strip(S.codex_omega_effects?.text))
			n.allies.push({ code: NIGHT.ajax, owner: i!.idx })
			return say(g, `${i!.name} takes control of Ajax (he takes up no ally slot).`)
		}
		case 'nightTheta': {
			if (n.codex.includes('theta')) return
			n.codex.push('theta')
			story('codex_sigma_story', 'Codex Θ: Dr. Rosa Marquez', NIGHT.rosa, strip(S.codex_sigma_effects?.text))
			later(g, { k: 'nightPlace', inv: i!.idx, kind: 'barrier', at: i!.loc, why: 'Codex Θ' }, { k: 'nightPlace', inv: i!.idx, kind: 'barrier', at: i!.loc, why: 'Codex Θ' })
			return
		}
		case 'nightHitPick': {
			const e = enemy(g, Number(s.choice))
			if (e) nightHit(g, e, s.data, i)
			return
		}
		case 'nightRiverPick': {
			const e = enemy(g, Number(s.choice))
			if (!e) return
			g.prompt = { kind: 'choose', inv: i!.idx, title: `Codex 5: move ${nameOf(e.code)} to which location?`, options: locOpts(g, g.locs.filter((l) => l.id !== e.loc).map((l) => l.id)), then: 'nightMoveEnemyTo', data: e.uid }
			return
		}
		case 'nightBloodied': {
			const e = enemy(g, Number(s.choice))
			if (!e || !e.loc) return
			g.prompt = { kind: 'choose', inv: i!.idx, title: `Bloodied Paths: move ${nameOf(e.code)} to which connecting location?`, options: locOpts(g, connected(g, e.loc)), then: 'nightMoveEnemyTo', data: e.uid }
			return
		}
		case 'nightMoveEnemyTo': {
			const e = enemy(g, s.data)
			if (e) moveEnemy(g, e, s.choice)
			return
		}
		case 'nightEngage': {
			const e = enemy(g, Number(s.choice))
			if (e && i) engage(g, e, i)
			return
		}
		case 'nightHills': {
			// look at the next card (left: how many still to look at; at: its index in the Enemy deck)
			if (!i || s.left < 1 || !n.enemyDeck[s.at]) return
			const code = n.enemyDeck[s.at]
			g.prompt = {
				kind: 'choose', inv: i.idx, title: `Desolate Hills: card ${s.seen + 1} of ${s.of} from the top of the Enemy deck — discard it?`,
				options: [
					{ id: 'discard', label: `Discard ${nameOf(code)}`, code },
					{ id: 'keep', label: 'Put it back on top', code },
				],
				then: 'nightHillsPick', data: { left: s.left, at: s.at, seen: s.seen, of: s.of },
			}
			return
		}
		case 'nightHillsPick': {
			const d = s.data as { left: number; at: number; seen: number; of: number }
			let at = d.at
			if (s.choice === 'discard') {
				const [code] = n.enemyDeck.splice(at, 1)
				n.enemyDiscard.push(code)
				say(g, `${nameOf(code)} is discarded from the Enemy deck.`)
			} else at++
			if (d.left > 1) now(g, { k: 'nightHills', inv: i!.idx, left: d.left - 1, at, seen: d.seen + 1, of: d.of })
			return
		}
		case 'nightCornFrom':
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: 'Blighted Cornfields: move the barrier to where?',
				options: allEdges(g).filter((e) => edgeKey(e[0], e[1]) !== s.choice).map((e) => ({ id: edgeKey(e[0], e[1]), label: edgeLabel(g, e), code: NIGHT.ref })),
				then: 'nightCornTo', data: s.choice,
			}
			return
		case 'nightCornTo':
			if (!n.barriers[s.data]) return
			n.barriers[s.data]--
			if (!n.barriers[s.data]) delete n.barriers[s.data]
			return placeIt(g, 'barrier', s.choice, 'Blighted Cornfields')
		case 'nightTokenFrom': {
			const kind = s.data as 'decoy' | 'trap'
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: `Move the ${kind} to where?`,
				options: locOpts(g, g.locs.filter((l) => l.id !== s.choice && canHold(g, l, kind)).map((l) => l.id)),
				then: 'nightTokenTo', data: { kind, from: s.choice },
			}
			return
		}
		case 'nightTokenTo': {
			const { kind, from } = s.data as { kind: 'decoy' | 'trap'; from: string }
			if (kind === 'decoy') n.decoys = n.decoys.filter((x) => x !== from)
			else n.traps = n.traps.filter((x) => x !== from)
			return placeIt(g, kind, s.choice, kind === 'trap' ? 'Scorched Knoll' : 'Rancid Crops')
		}
		case 'nightTheoWhat': {
			const c = String(s.choice)
			const opts = g.locs.filter((l) => l.id !== i!.loc && (c.startsWith('d:') ? canHold(g, l, 'decoy') : c.startsWith('t:') ? canHold(g, l, 'trap') : true))
			g.prompt = { kind: 'choose', inv: i!.idx, title: 'Codex 8: Theo drives you — to which location?', options: locOpts(g, opts.map((l) => l.id)), then: 'nightTheoTo', data: c }
			return
		}
		case 'nightTheoTo': {
			const c = String(s.data)
			if (c.startsWith('d:')) (n.decoys = n.decoys.filter((x) => x !== c.slice(2))), placeIt(g, 'decoy', s.choice, 'Codex 8')
			if (c.startsWith('t:')) (n.traps = n.traps.filter((x) => x !== c.slice(2))), placeIt(g, 'trap', s.choice, 'Codex 8')
			if (c.startsWith('b:')) {
				const k = c.slice(2)
				if (n.barriers[k]) {
					n.barriers[k]--
					if (!n.barriers[k]) delete n.barriers[k]
					later(g, { k: 'nightPlace', inv: i!.idx, kind: 'barrier', at: s.choice, why: 'Codex 8' })
				}
			}
			for (const e of g.enemies) if (e.engaged === i!.idx) e.engaged = null
			say(g, `${i!.name} hops into the truckbed: Theo guns the engine.`)
			return moveTo(g, i!, s.choice)
		}
		case 'nightAjax': {
			const c = String(s.choice)
			if (!c.startsWith('two:')) return moveTo(g, i!, c)
			moveTo(g, i!, c.slice(4))
			later(g, { k: 'nightAsk', p: { kind: 'choose', inv: i!.idx, title: 'Ajax: move once more', options: locOpts(g, connected(g, c.slice(4))), then: 'pickMove', optional: true } })
			return
		}
		case 'nightEndless':
			if (s.choice === 'doom') {
				g.agenda.doom = Math.max(0, g.agenda.doom - 1)
				return say(g, `Endless Night: 1 doom is removed from the agenda (${g.agenda.doom}).`)
			}
			if (s.choice === 'captives') return hurtCaptives(g, 2, 'Endless Night')
			return now(g, { k: 'damage', inv: i!.idx, dmg: 3, hor: 3, direct: true, src: 'Endless Night' })
		case 'nightIncursion': {
			// for each point you fail by: a different Mutated enemy nearest to The Farmhouse readies, moves, engages and attacks
			const fh = farmhouse(g)
			const by = g.test?.by ?? 1
			if (!fh) return
			const d = distances(g, fh.id)
			const es = g.enemies.filter((e) => e.loc && hasTrait(e.code, 'mutated')).sort((a, b) => (d[a.loc!] ?? 99) - (d[b.loc!] ?? 99) || a.uid - b.uid).slice(0, by)
			if (!es.length) return say(g, 'Incursion: no beast answers the call.')
			say(g, `Incursion: ${es.map((e) => nameOf(e.code)).join(', ')} surge${es.length === 1 ? 's' : ''} toward The Farmhouse!`)
			return now(g, ...es.map((e): Step => ({ k: 'nightRush', enemy: e.uid })))
		}
		case 'nightRush':
			return rush(g, s.enemy)
		case 'nightNearestRush': {
			const d = distances(g, i!.loc!)
			const es = g.enemies.filter((e) => e.loc && d[e.loc] != null).sort((a, b) => d[a.loc!] - d[b.loc!] || a.uid - b.uid)
			if (!es.length) return
			say(g, `The tablet token: ${nameOf(es[0].code)} comes for you!`)
			return rush(g, es[0].uid)
		}
		case 'nightRemoveHere': {
			const here = i!.loc!
			const opts: Option[] = [
				...Object.keys(n.barriers).filter((k) => k.split('|').includes(here)).map((k) => ({ id: 'b:' + k, label: `A barrier between ${edgeLabel(g, k.split('|') as [string, string])}`, code: NIGHT.ref })),
				...(n.decoys.includes(here) ? [{ id: 'd:' + here, label: 'The decoy here', code: NIGHT.ref }] : []),
				...(n.traps.includes(here) ? [{ id: 't:' + here, label: 'The trap here', code: NIGHT.ref }] : []),
			]
			if (!opts.length) return
			if (opts.length === 1) return now(g, { k: 'nightRemovePick', inv: i!.idx, choice: opts[0].id })
			g.prompt = { kind: 'choose', inv: i!.idx, title: 'The elder thing token: remove a barrier, decoy or trap at your location', options: opts, then: 'nightRemovePick' }
			return
		}
		case 'nightRemovePick': {
			const c = String(s.choice)
			if (c.startsWith('b:')) {
				const k = c.slice(2)
				n.barriers[k] = (n.barriers[k] ?? 1) - 1
				if (!n.barriers[k]) delete n.barriers[k]
			}
			if (c.startsWith('d:')) n.decoys = n.decoys.filter((x) => x !== c.slice(2))
			if (c.startsWith('t:')) n.traps = n.traps.filter((x) => x !== c.slice(2))
			return say(g, `The elder thing token: ${c.startsWith('b:') ? 'a barrier' : c.startsWith('d:') ? 'the decoy' : 'the trap'} at ${i!.name}'s location is torn away.`)
		}
		case 'nightHunting':
			if (s.choice === 'clue' && i!.clues > 0) {
				i!.clues--
				return say(g, `Hunting Shadow: ${i!.name} spends 1 clue.`)
			}
			return now(g, { k: 'damage', inv: i!.idx, dmg: 2, hor: 0, direct: false, src: 'Hunting Shadow' })
		case 'nightFalseLead': {
			const l = loc(g, i!.loc)
			const k = Math.min(i!.clues, g.test?.by ?? 1)
			if (!l || !k) return
			i!.clues -= k
			l.clues += k
			return say(g, `False Lead: ${i!.name} places ${k} clue${k > 1 ? 's' : ''} on their location.`)
		}
		case 'nightByHorror':
			return now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: g.test?.by ?? 1, direct: false, src: s.src })
		case 'nightSacrifice': {
			if (s.choice === 'trauma') {
				n.sacrifice = 'trauma'
				for (const x of g.invs.filter((x) => !x.defeated)) {
					x.mental++
					say(g, `${x.name} suffers 1 mental trauma.`)
				}
				n.notes.push('A Final Sacrifice: each undefeated investigator suffered 1 mental trauma.')
			} else {
				const key = RESIDENT_KEY[s.choice]
				n.sacrifice = key
				n.allies = n.allies.filter((a) => a.code !== s.choice)
				n.aside.push(s.choice)
				n.flags.push(`${key}_crossed_out`, `${key}_sacrificed_himself`)
				n.notes.push(`${nameOf(s.choice)}’s name is crossed out: ${nameOf(s.choice)} sacrificed themselves for the investigators.`)
				say(g, `${nameOf(s.choice)} steps between you and the monstrosity…`)
				const story0 = S[`${key}_sacrificed`]
				notice(g, { kind: 'notice', style: 'story', title: 'A Final Sacrifice', code: s.choice, text: strip(story0?.text) })
			}
			return later(g, { k: 'advanceAct' })
		}
	}
}

// ================================================================ The Silent Heath (The Feast of Hemlock Vale, Day 3 survey)
// Pearl Ridge: the ash-white heath, the ruined Pearl Estate and the crystal orchard; under them, the Warrens. Act 1: find
// Susan Pearl's diary (spend clues at the Ruins at the end of a round). Act 2: the Horrors in the Rock caves open next to
// the starting locations, a card lies facedown beneath each location; draw them to find the Lairs (Salt Chamber, Larval
// Tunnel, Crystal Nursery), whose stacks hide the three Crystal Remains. Bring them out (Crystal Grove or resigning at the
// Ruins puts them in the victory display). Insects are aloof until the agenda turns, or while the Brood Queen is near.
export const HEATH = {
	scenario: '10549',
	agendas: ['10550', '10551'],
	agendaV2: '10552',
	acts: ['10553', '10554'],
	grove: '10555',
	ruins: '10556',
	slope: '10557',
	salt: '10558',
	larval: '10559',
	nursery: '10560',
	resonance: '10561',
	defend: '10562',
	larva: '10563',
	soldier: '10564',
	queen: '10565',
	/** Crystal Remains: The Child, The Father, The Mother */
	remains: ['10566', '10567', '10568'],
	dayThree: '10679',
	visions: '10680',
	rosa: '10702',
	parasite: '10721',
	shadow: '10724',
	whispers: '10725',
	mutations: '10726',
	rot: '10727',
	enervation: '10728',
	desiccation: '10729',
	rotting: '01163',
	frozen: '01164',
	voices: '01165',
}
const LAIRS = [HEATH.salt, HEATH.larval, HEATH.nursery]
/** The campaign guide's Location Placement: the Pearl Estate Ruins top left, Ashen Slope top right, Crystal Grove below
 * between them. Their connection icons (▲ ∥ ○) link all three; every other location connects to its grid neighbours. */
const HEATH_AT: [string, number, number][] = [
	[HEATH.ruins, 2, 0],
	[HEATH.grove, 3, 1],
	[HEATH.slope, 4, 0],
]
/** Act 1b: one Horrors in the Rock cave next to each starting location. */
const HEATH_CAVES_AT: Record<string, [number, number]> = { [HEATH.ruins]: [1, 0], [HEATH.grove]: [3, 2], [HEATH.slope]: [5, 0] }
const HEATH_CODEX: Record<string, string> = { [HEATH.larval]: 'psi', [HEATH.salt]: 'omega', [HEATH.nursery]: 'phi' }
const HEATH_CODEX_NAME: Record<string, string> = { psi: 'Ψ', omega: 'Ω', phi: 'Φ', sigma: 'Σ', theta: 'Θ' }
export const isHeath = (g: Game) => g.scenario === 'the_silent_heath'
const isInsect = (code: string) => hasTrait(code, 'insect')
export const isRemains = (code: string) => HEATH.remains.includes(code)
/** Insect enemies in play, and in the victory display. */
export const insectsInPlay = (g: Game) => g.enemies.filter((e) => isInsect(e.code)).length
export const insectsInVictory = (g: Game) => g.victory.filter((c) => ENC[c]?.type === 'enemy' && isInsect(c)).length
/** Crystal Remains in the victory display. */
export const remainsInVictory = (g: Game) => g.victory.filter(isRemains).length
/** Health and sanity of a card that can take damage (player assets, and story assets such as the Crystal Remains). */
export function soakOf(code: string): { hp?: number; san?: number; name: string } {
	const c = PCARDS[code] ?? ENC[code]
	return { hp: c?.hp, san: (c as { san?: number } | undefined)?.san, name: c?.name ?? code }
}
/** Aloof — except Insects once the agenda has turned (Desolation), or while the Brood Queen is at their location. */
export function isAloof(g: Game, e: Enemy) {
	// One Last Job: each enemy with clues on it is aloof (it is on your side)
	if (g.job && (e.clues ?? 0) > 0) return true
	// Dagon (Deep in Slumber) cannot attack, engage or be attacked
	if (slumbering(e)) return true
	if (!/\bAloof\b/.test(keyText(g, e.code))) return false
	// The Lair of Dagon's acts: Suspects lose aloof
	if (g.lair) return false
	// The Rescue: the kidnapper loses aloof
	if (g.elina && g.act.stage === 2 && e.code === g.elina.kidnapper) return false
	// Lloigor loses aloof while an investigator at its location has no cards in hand
	if ((g.reef || g.mael) && e.code === REEF.lloigor && active(g).some((i) => i.loc === e.loc && !i.hand.length)) return false
	if (g.heath && isInsect(e.code) && (g.agenda.stage >= 2 || g.enemies.some((q) => q.code === HEATH.queen && q.uid !== e.uid && !!q.loc && q.loc === e.loc))) return false
	return true
}
/** How many cards lie facedown beneath a location. */
export const beneathCount = (g: Game, id: string) => g.heath?.beneath[id]?.length ?? 0

function heathConnected(g: Game, l: Location): string[] {
	const out = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => locAt(g, l.x + dx, l.y + dy)?.id).filter((x): x is string => !!x)
	const start = [HEATH.ruins, HEATH.grove, HEATH.slope]
	if (start.includes(l.code)) for (const o of g.locs) if (o.id !== l.id && start.includes(o.code)) out.push(o.id)
	return [...new Set(out)]
}
function heathShroud(g: Game, l: Location, s: number) {
	// Mineral Tunnel: +1 shroud for each card in your hand (max +6 on Easy/Standard)
	if (l.code === ROCK.mineral) {
		const i = g.test?.kind === 'investigate' ? g.invs[g.test.inv] : g.active != null ? g.invs[g.active] : null
		if (i && i.loc === l.id) s += hardMode(g) ? i.hand.length : Math.min(6, i.hand.length)
	}
	// Brood Soldier: while it is ready, its location gets +2 shroud
	s += 2 * g.enemies.filter((e) => e.code === HEATH.soldier && !e.exhausted && e.loc === l.id).length
	return s
}
function heathHp(g: Game, e: Enemy) {
	// Brood Queen: +X [per_investigator] health, X is the current day number
	if (e.code === HEATH.queen) return 5 + (g.vale?.day ?? 3) * players(g)
	const c = card(e.code) as { hp?: number; hpPer?: boolean }
	return (c.hp ?? 1) * (c.hpPer ? players(g) : 1)
}

function setupHeath(g: Game, s: Setup) {
	const sv = s.vale
	const flags = sv?.flags ?? []
	g.vale = { day: 3, time: 'day', codex: [], store: [], residents: [], rel: { ...(sv?.rel ?? {}) }, why: sv?.why, added: [...(sv?.added ?? [])], round: [] }
	for (const t of g.vale.added) g.bag.push(t)
	const marquez = s.investigators.some((p) => p.deck.includes(HEATH.rosa))
	const h: HeathState = {
		beneath: {}, seen: {}, remainsAside: shuffle(HEATH.remains, rng(g)), horrors: shuffle(CAVES, rng(g)).slice(0, 3),
		// Day 3: Leah isn't here (codex 2 closed); codex Θ only if someone has Dr. Marquez in their deck
		codex: ['c2', ...(marquez ? [] : ['theta1', 'theta2'])],
		used: [], moved: [], brilliance: {}, rot: [], desiccation: 0, attached: [], lose: {}, massive: [], extra: {}, allies: [], hurt: {}, aside: [], notes: [], xp: 0,
	}
	g.heath = h
	for (const [code, x, y] of HEATH_AT) addLoc(g, code, x, y)
	const ruins = g.locs.find((l) => l.code === HEATH.ruins)!
	for (const i of g.invs) i.loc = ruins.id
	// Mother Rachel waits on the Ashen Slope (codex 1)
	g.vale.residents.push({ code: VALE.rachel, loc: g.locs.find((l) => l.code === HEATH.slope)!.id })
	g.setAside = [HEATH.queen, HEATH.parasite, HEATH.parasite, ...LAIRS]
	const enc: string[] = []
	for (const c of Object.values(ENC)) {
		if (!['the_silent_heath', 'agents_of_the_colour', 'blight', 'horrors_in_the_rock', 'refractions', 'transfiguration', 'striking_fear', 'the_final_day'].includes(c.set)) continue
		if (!['enemy', 'treachery'].includes(c.type) || c.code === HEATH.queen || c.code === HEATH.parasite) continue
		for (let k = 0; k < c.qty; k++) enc.push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	// what each investigator kept from the prelude (their opening hand), and trauma
	g.invs.forEach((i, k) => {
		const t = s.trauma?.[k]
		if (t) {
			i.damage = t.physical ?? 0
			i.horror = t.mental ?? 0
		}
		const c = s.carry?.[k]
		if (!c) return drawOpening(g, i)
		for (const code of c.hand) {
			const at = i.deck.findIndex((x) => x.code === code)
			if (at >= 0) i.hand.push(...i.deck.splice(at, 1))
		}
		if (c.asset) {
			const at = i.deck.findIndex((x) => x.code === c.asset)
			if (at >= 0) i.play.push(inPlay(g, i.deck.splice(at, 1)[0], i.idx))
		}
		i.resources = Math.min(5, c.resources)
		i.clues = c.clues
	})
	// Dawn of the Final Day ended without a resolution: 1 doom on the lead investigator's card
	if (flags.includes('doom_on_lead')) {
		g.invs[g.lead].doom = 1
		say(g, `1 doom is placed on ${g.invs[g.lead].name}'s investigator card (Dawn of the Final Day).`)
	}
	say(g, 'Day Three. The Silent Heath: the survey of Pearl Ridge begins.')
	notice(g, { kind: 'notice', style: 'card', title: 'Day Three', code: HEATH.dayThree })
	notice(g, { kind: 'notice', style: 'story', title: 'Residents', code: VALE.rachel, text: strip(GUIDE.the_silent_heath?.story.setup_rachel?.text) })
	g.steps = [{ k: 'revealLoc', loc: ruins.id }]
	g.invs.forEach((i, k) => {
		if (!s.carry?.[k]) later(g, { k: 'mulligan', inv: i.idx })
	})
	later(g, { k: 'phase', p: 'investigation' })
}

function heathTurnStart(g: Game, i: Investigator) {
	const h = g.heath!
	h.extra[i.idx] = []
	// Crystal Remains — Forced: when your turn begins, take 1 damage or horror (the Child), 1 horror (the Father),
	// 1 damage (the Mother)
	const steps: Step[] = []
	for (const c of i.play.filter((c) => isRemains(c.code))) {
		if (c.code === HEATH.remains[0]) steps.push({ k: 'heathChildAsk', inv: i.idx })
		else steps.push({ k: 'damage', inv: i.idx, dmg: c.code === HEATH.remains[2] ? 1 : 0, hor: c.code === HEATH.remains[1] ? 1 : 0, direct: false, src: `Crystal Remains (${card(c.code).sub})` })
	}
	if (steps.length) now(g, ...steps)
}

// ---------------------------------------------------------------- locations, the cards beneath them
/** The nearest of these locations to a starting point. */
function heathNearest(g: Game, from: string | null, ids: string[]) {
	if (!from) return ids[0]
	const d = distances(g, from)
	return [...ids].sort((a, b) => (d[a] ?? 99) - (d[b] ?? 99))[0]
}
/** An empty grid space next to a location (below, left, right, above), else the nearest empty one. */
function emptyNextTo(g: Game, l: Location): [number, number] {
	for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) if (!locAt(g, l.x + dx, l.y + dy) && l.y + dy >= 0) return [l.x + dx, l.y + dy]
	for (let r = 2; r < 8; r++)
		for (let dy = -r; dy <= r; dy++)
			for (let dx = -r; dx <= r; dx++) if (Math.abs(dx) + Math.abs(dy) === r && l.y + dy >= 0 && !locAt(g, l.x + dx, l.y + dy)) return [l.x + dx, l.y + dy]
	return [l.x, l.y + 8]
}
function topEncounter(g: Game, n: number): string[] {
	const out: string[] = []
	for (let k = 0; k < n; k++) {
		if (!g.encDeck.length) {
			g.encDeck = shuffle(g.encDiscard, rng(g))
			g.encDiscard = []
		}
		const c = g.encDeck.shift()
		if (c) out.push(c)
	}
	return out
}
/** Place cards facedown on top of the stack beneath a location (shuffled together, so you don't know which is which). */
function putBeneath(g: Game, id: string, cards: string[]) {
	const h = g.heath!
	h.beneath[id] = [...shuffle(cards, rng(g)), ...(h.beneath[id] ?? [])]
	delete h.seen[id]
}
/** Draw the top card beneath a location: a Lair comes out, a Crystal Remains joins you, an encounter card resolves. */
function drawBeneath(g: Game, i: Investigator, id: string) {
	const h = g.heath!
	const stack = h.beneath[id] ?? []
	const code = stack.shift()
	delete h.seen[id]
	if (!code) return
	const from = loc(g, id)
	say(g, `${i.name} draws the card beneath ${from ? nameOf(from.code) : 'the location'}…`)
	if (isRemains(code)) {
		i.play.push({ uid: g.uid++, code, owner: i.idx, exhausted: false, damage: 0, horror: 0, uses: 0, useKind: '', doom: 0, clues: 0 })
		say(g, `${i.name} recovers a Crystal Remains (${card(code).sub}).`)
		return notice(g, { kind: 'notice', style: 'card', title: `Crystal Remains: ${card(code).sub}`, code, text: card(code).text })
	}
	if (LAIRS.includes(code)) return lairOut(g, code, id, i)
	now(g, { k: 'revealEnc', inv: i.idx, code })
}
/** A Lair's Revelation: into play next to the location it was drawn from, then its codex entry. */
function lairOut(g: Game, code: string, fromId: string, i: Investigator) {
	const h = g.heath!
	const from = loc(g, fromId) ?? loc(g, i.loc)!
	const [x, y] = emptyNextTo(g, from)
	const l = addLoc(g, code, x, y)
	l.revealed = true
	l.clues = clueValue(g, code)
	take(g.setAside, code)
	say(g, `${nameOf(code)} opens up next to ${nameOf(from.code)}.`)
	notice(g, { kind: 'notice', style: 'location', title: nameOf(code), code })
	const cx = HEATH_CODEX[code]
	h.codex.push(cx)
	const S = GUIDE.the_silent_heath?.story ?? {}
	notice(g, { kind: 'notice', style: 'story', title: `Codex ${HEATH_CODEX_NAME[cx]}: ${nameOf(code)}`, story: `codex_${cx}_story`, code, text: strip(S[`codex_${cx}_effects`]?.text) })
	// gather 1 set-aside Crystal Remains and the top 2 encounter cards: shuffled, a stack of 3 beneath this Lair
	const rem = h.remainsAside.shift()
	putBeneath(g, l.id, [...(rem ? [rem] : []), ...topEncounter(g, 2)])
	// Larval Tunnel: a Colorless Larva spawns here
	if (code === HEATH.larval) {
		const inDeck = g.encDeck.indexOf(HEATH.larva)
		const inDiscard = g.encDiscard.indexOf(HEATH.larva)
		if (inDeck >= 0 || inDiscard >= 0) {
			if (inDeck >= 0) g.encDeck.splice(inDeck, 1)
			else g.encDiscard.splice(inDiscard, 1)
			g.encDeck = shuffle(g.encDeck, rng(g))
			heathSpawn(g, HEATH.larva, l.id)
		}
	}
}
/** An enemy spawns at a location (aloof ones stay unengaged). */
function heathSpawn(g: Game, code: string, at: string | null) {
	const e: Enemy = { uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at, keys: [] }
	g.enemies.push(e)
	say(g, `${nameOf(code)} ${isAloof(g, e) ? 'skitters out of the dark' : 'spawns'}${at && loc(g, at) ? ` at ${nameOf(loc(g, at)!.code)}` : ''}.`)
	engageAll(g)
	return e
}
function heathEnemyDrawn(g: Game, i: Investigator, code: string) {
	const probe: Enemy = { uid: -1, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: i.loc, keys: [] }
	if (isAloof(g, probe)) return void heathSpawn(g, code, i.loc)
	spawnEngaged(g, code, i)
}
function heathRevealed(g: Game, l: Location, inv?: number) {
	const i = inv != null ? g.invs[inv] : g.invs.find((x) => x.loc === l.id && !isOut(x))
	if (!i || isOut(i)) return
	// Ashen Slope — Forced: when you reveal it, test Agility (4); if you fail, take 2 damage
	if (l.code === HEATH.slope) now(g, testStep(g, i, 'a', 4, 'treachery', 'Ashen Slope', { onFail: [{ k: 'damage', inv: i.idx, dmg: 2, hor: 0, direct: false, src: 'Ashen Slope' }] }))
	// Alkaline Forest — Forced: after you reveal it, take 1 direct horror or discard 2 cards at random
	if (l.code === ROCK.alkalineForest) later(g, { k: 'heathForest', inv: i.idx })
}
export function heathLocAbilities(g: Game, i: Investigator, l: Location) {
	const h = g.heath!
	const pi = players(g)
	const out: { what: string; label: string; action: boolean; code?: string }[] = []
	const here = active(g).filter((x) => x.loc === l.id)
	const clues = here.reduce((n, x) => n + x.clues, 0)
	const stack = h.beneath[l.id]?.length ?? 0
	const mine = i.play.filter((c) => isRemains(c.code))
	if (g.act.stage === 2) {
		if (l.clues === 0 && stack) out.push({ what: 'search', label: `Draw the top card beneath ${nameOf(l.code)} (${stack} there)`, action: true, code: HEATH.acts[1] })
		if (stack && clues >= pi) out.push({ what: 'peek', label: `Spend ${pi} clue${pi > 1 ? 's' : ''} as a group: look at the top card beneath ${nameOf(l.code)}`, action: false, code: HEATH.acts[1] })
	}
	if (l.code === HEATH.grove && mine.length && clues >= pi) out.push({ what: 'grove', label: `Spend ${pi} clue${pi > 1 ? 's' : ''} as a group: add a Crystal Remains you control to the victory display`, action: true })
	if (l.code === HEATH.ruins) out.push({ what: 'resign', label: `Resign: leave the heath behind${mine.length ? ` (your ${mine.length} Crystal Remains go to the victory display)` : ''}`, action: true })
	if (l.code === HEATH.salt && stack && clues >= pi && !h.used.includes('salt@round')) out.push({ what: 'salt', label: `Spend ${pi} clue${pi > 1 ? 's' : ''} as a group: draw the top card beneath Salt Chamber (once per round)`, action: true })
	if (l.code === ROCK.dryBurrow && !h.used.includes('burrow@round') && connected(g, l.id).length) out.push({ what: 'burrow', label: 'Move to a connecting location (Dry Burrow, once per round)', action: false })
	return out
}
/** Spend clues as a group at a location, starting with you. */
function groupClues(g: Game, i: Investigator, n: number) {
	let need = n
	for (const x of [i, ...active(g).filter((x) => x.loc === i.loc && x !== i)]) {
		const k = Math.min(need, x.clues)
		x.clues -= k
		need -= k
	}
}
function heathLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const h = g.heath!
	const pi = players(g)
	switch (what) {
		case 'search':
			return drawBeneath(g, i, l.id)
		case 'peek': {
			groupClues(g, i, pi)
			const top = h.beneath[l.id]?.[0]
			if (!top) return
			h.seen[l.id] = top
			say(g, `${i.name} carefully lifts the top card beneath ${nameOf(l.code)}.`)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: `The top card beneath ${nameOf(l.code)} is ${isRemains(top) ? `a Crystal Remains (${card(top).sub})` : nameOf(top)}. Leave it there, or put it at the bottom of the stack?`,
				options: [
					{ id: 'top', label: 'Leave it on top', code: top },
					{ id: 'bottom', label: `Put it at the bottom (${h.beneath[l.id].length} card${h.beneath[l.id].length > 1 ? 's' : ''} there)`, disabled: h.beneath[l.id].length < 2 },
				],
				then: 'heathPeek', data: l.id,
			}
			return
		}
		case 'grove': {
			const mine = i.play.filter((c) => isRemains(c.code))
			groupClues(g, i, pi)
			if (mine.length === 1) return toVictory(g, i, mine[0].uid)
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Crystal Grove: which Crystal Remains goes to the victory display?', options: mine.map((c) => ({ id: String(c.uid), label: `Crystal Remains: ${card(c.code).sub}`, code: c.code })), then: 'heathGrove' }
			return
		}
		case 'salt':
			h.used.push('salt@round')
			groupClues(g, i, pi)
			return drawBeneath(g, i, l.id)
		case 'burrow':
			h.used.push('burrow@round')
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Dry Burrow: move to a connecting location',
				options: connected(g, l.id).map((id) => ({ id, label: loc(g, id)!.revealed ? nameOf(loc(g, id)!.code) : 'Cavern', code: loc(g, id)!.revealed ? loc(g, id)!.code : undefined })),
				then: 'pickMove', optional: true,
			}
			return
		case 'resign': {
			const mine = i.play.filter((c) => isRemains(c.code))
			for (const c of mine) toVictory(g, i, c.uid)
			i.resigned = true
			for (const e of g.enemies) if (e.engaged === i.idx) e.engaged = null
			say(g, `${i.name} leaves the heath behind (resigned).`)
			if (i.idx === g.lead && active(g).length) g.lead = active(g)[0].idx
			if (!active(g).length) {
				g.steps = []
				return later(g, { k: 'end', res: heathOutcome(g) })
			}
			return now(g, { k: 'endTurn', inv: i.idx })
		}
	}
}
function toVictory(g: Game, i: Investigator, uid: number) {
	const c = i.play.find((x) => x.uid === uid)
	if (!c) return
	i.play = i.play.filter((x) => x !== c)
	g.victory.push(c.code)
	say(g, `Crystal Remains (${card(c.code).sub}) is laid in the victory display (${remainsInVictory(g)} of 3).`)
}
/** A Crystal Remains is defeated (or its investigator leaves the heath unwillingly): shuffled with the top 2 encounter
 * cards and placed beneath the nearest Lair. */
function remainsLost(g: Game, i: Investigator, c: InPlay) {
	i.play = i.play.filter((x) => x.uid !== c.uid)
	const lairs = g.locs.filter((l) => LAIRS.includes(l.code)).map((l) => l.id)
	if (!lairs.length) {
		g.heath!.remainsAside.push(c.code)
		return say(g, `Crystal Remains (${card(c.code).sub}) is lost in the ash.`)
	}
	const at = heathNearest(g, i.loc, lairs)
	putBeneath(g, at, [c.code, ...topEncounter(g, 2)])
	say(g, `Crystal Remains (${card(c.code).sub}) crumbles away and is lost beneath ${nameOf(loc(g, at)!.code)}.`)
}
function heathGone(g: Game, i: Investigator) {
	for (const c of i.play.filter((c) => isRemains(c.code))) remainsLost(g, i, c)
}
/** Crystal Remains with as much damage or horror on them as their health or sanity. */
function remainsCheck(g: Game) {
	for (const i of g.invs)
		for (const c of i.play.filter((c) => isRemains(c.code))) {
			const s = soakOf(c.code)
			if ((s.hp && c.damage >= s.hp) || (s.san && c.horror >= s.san)) remainsLost(g, i, c)
		}
}
function heathDiscovered(g: Game, i: Investigator, l: Location) {
	// Dr. Rosa Marquez: after you discover the last clue at your location, (codex Θ)
	if (l.clues === 0 && i.play.some((c) => c.code === HEATH.rosa) && thetaOpen(g)) later(g, { k: 'heathTheta', inv: i.idx })
}
const thetaOpen = (g: Game) => !g.heath!.codex.includes('theta2') && !(g.act.stage === 1 && g.heath!.codex.includes('theta1'))
function heathMoved(g: Game, i: Investigator) {
	const h = g.heath!
	if (h.moved.includes(i.idx)) return
	h.moved.push(i.idx)
	if (i.threat.some((t) => t.code === ROCK.calcification)) {
		say(g, `Calcification: ${i.name}'s joints crack as they move.`)
		later(g, { k: 'damage', inv: i.idx, dmg: 1, hor: 0, direct: true, src: 'Calcification' })
	}
}

// ---------------------------------------------------------------- the Brood Queen and the codex
/** Codex Σ: the Brood Queen spawns at the location nearest to the most investigators (a Cave, if able); each Insect in the
 * victory display comes back to her. */
function broodQueen(g: Game) {
	const h = g.heath!
	if (!g.setAside.includes(HEATH.queen)) return
	take(g.setAside, HEATH.queen)
	h.codex.push('sigma')
	const caves = g.locs.filter((l) => hasTrait(l.code, 'cave')).map((l) => l.id)
	const cand = caves.length ? caves : g.locs.map((l) => l.id)
	const count: Record<string, number> = {}
	for (const i of active(g)) if (i.loc) count[i.loc] = (count[i.loc] ?? 0) + 1
	const most = Math.max(0, ...Object.values(count))
	const crowd = Object.keys(count).filter((id) => count[id] === most)
	let best = cand[0]
	let bd = 99
	for (const c of crowd) {
		const d = distances(g, c)
		for (const id of cand) if ((d[id] ?? 50) < bd) (bd = d[id] ?? 50), (best = id)
	}
	const S = GUIDE.the_silent_heath?.story ?? {}
	notice(g, { kind: 'notice', style: 'story', title: 'Codex Σ: Brood Queen', story: 'codex_sigma_story', code: HEATH.queen, text: strip(S.codex_sigma_effects?.text) })
	heathSpawn(g, HEATH.queen, best)
	const back = g.victory.filter((c) => ENC[c]?.type === 'enemy' && isInsect(c))
	g.victory = g.victory.filter((c) => !back.includes(c))
	for (const c of back) heathSpawn(g, c, best)
	if (back.length) say(g, `The brood returns to their queen: ${back.length} Insect${back.length > 1 ? 's' : ''} from the victory display.`)
	engageAll(g)
}
/** Unsettling Silence / Desolation — Forced: when doom is placed on the agenda, while the Brood Queen is set aside, reveal
 * a token for each Insect in the victory display; a skull or auto-fail (Desolation: any symbol) brings her out. */
function silence(g: Game) {
	if (!g.setAside.includes(HEATH.queen)) return
	const n = insectsInVictory(g)
	if (!n) return
	const toks = Array.from({ length: n }, () => g.bag[pick(g.bag.length, rng(g))])
	const hit = toks.some((t) => (g.agenda.stage === 1 ? t === 'skull' || t === 'auto_fail' : isNaN(Number(t))))
	say(g, `${agendaCard(g).name}: ${n} token${n > 1 ? 's' : ''} for the Insects in the victory display — ${toks.map((t) => t.replace('_', ' ')).join(', ')}.`)
	notice(g, {
		kind: 'notice', style: 'card', title: `${agendaCard(g).name}: the silence breaks?`, code: agendaCard(g).code,
		text: `Revealed: ${toks.map((t) => t.replace('_', ' ')).join(', ')}. ${hit ? 'The ground trembles — the Brood Queen comes!' : 'Nothing stirs… yet.'}`,
	})
	if (hit) broodQueen(g)
}
function heathCodex(g: Game, i: Investigator, n: number) {
	const h = g.heath!
	const S = GUIDE.the_silent_heath?.story ?? {}
	if (n !== 1 || h.codex.includes('c1')) return
	h.codex.push('c1')
	notice(g, { kind: 'notice', style: 'story', title: 'Codex 1: Mother Rachel', story: 'codex_1_story', code: VALE.rachel, text: strip(S.codex_1_effects?.text) })
	relChange(g, 'rachel', 1)
	h.notes.push('Codex 1: increase Mother Rachel’s Relationship Level.')
	h.xp += 1
	say(g, `Each investigator earns 1 bonus experience (${i.name} spoke with Mother Rachel).`)
}

// ---------------------------------------------------------------- chaos tokens
function heathToken(g: Game, tok: string, i: Investigator, hard: boolean): { v: number; note: string; auto?: boolean; again?: boolean } {
	const lair = LAIRS.includes(loc(g, i.loc)?.code ?? '')
	switch (tok) {
		case 'skull': {
			const n = insectsInPlay(g) + insectsInVictory(g)
			const x = hard ? n : Math.ceil(n / 2)
			return { v: -x, note: `-X: X is ${hard ? 'the number of' : 'half the'} Insect enemies in play and in the victory display${hard ? '' : ', rounded up'} (${n}).` }
		}
		case 'cultist':
			return { v: hard ? -3 : -1, note: `${hard ? 'If you succeed, you' : 'You'} may shuffle a non-Elite enemy in the victory display into the encounter deck.` }
		case 'tablet':
			return { v: hard ? -5 : -3, note: hard ? 'Ready the nearest Insect enemy: it moves and attacks as if it were the enemy phase.' : 'If you fail, an Insect enemy at your location engages you and makes an immediate attack.' }
		case 'elder_thing':
			if (hard) return { v: -4, note: lair ? 'You are at a Lair: you automatically fail.' : 'If you are at a Lair location, you automatically fail.', auto: lair }
			return { v: -2, note: lair ? 'You are at a Lair: reveal another token.' : 'If you are at a Lair location, reveal another token.', again: lair }
		case 'auto_fail':
			return { v: 0, note: 'Auto-fail token: skill counts as 0.', auto: true }
		case 'elder_sign': {
			const es = elderSign(i.code)
			return { v: es.n, note: `Elder sign: ${es.text}` }
		}
	}
	return { v: Number(tok), note: '' }
}
function heathTokenAfter(g: Game, tok: string, success: boolean, hard: boolean, i: Investigator): Step[] {
	if (tok === 'cultist' && (!hard || success) && g.victory.some((c) => ENC[c]?.type === 'enemy' && !hasTrait(c, 'elite'))) return [{ k: 'heathCultist', inv: i.idx }]
	if (tok === 'tablet' && hard) return [{ k: 'heathTabletHard', inv: i.idx }]
	if (tok === 'tablet' && !success) return [{ k: 'heathTablet', inv: i.idx }]
	return []
}
/** After a failed test: Retaliate, Alert (the Brood Queen), Iridescent Passage. */
function heathFailed(g: Game, t: SkillTest): Step[] {
	const out: Step[] = []
	const e = typeof t.target === 'number' ? enemy(g, t.target) : undefined
	if (e && t.kind === 'fight' && !e.exhausted && /\bRetaliate\b/.test(keyText(g, e.code))) {
		say(g, `${nameOf(e.code)} retaliates!`)
		out.push({ k: 'attack', enemy: e.uid, inv: t.inv, exhaust: false, force: true })
	}
	if (e && t.kind === 'evade' && /\bAlert\b/.test(keyText(g, e.code))) {
		say(g, `${nameOf(e.code)} is alert to the attempt!`)
		out.push({ k: 'attack', enemy: e.uid, inv: t.inv, exhaust: false, force: true })
	}
	const l = loc(g, g.invs[t.inv].loc)
	if (t.kind === 'investigate' && l?.code === ROCK.iridescent) out.push({ k: 'rockDiscard', inv: t.inv, n: 1, random: false, src: 'Iridescent Passage' })
	return out
}
function heathAfterAttack(g: Game, e: Enemy) {
	// Colorless Larva — Forced: after it attacks, defeat it
	if (e.code === HEATH.larva) later(g, { k: 'heathLarvaDies', enemy: e.uid })
	// Crystal Parasite (Day) — Forced: after it attacks, heal 2 damage from it
	if (e.code === HEATH.parasite && e.damage > 0) {
		e.damage = Math.max(0, e.damage - 2)
		say(g, 'The Crystal Parasite feeds and heals.')
	}
}
/** An enemy defeated by a card effect (not by damage). */
function heathDefeat(g: Game, e: Enemy) {
	g.enemies = g.enemies.filter((x) => x !== e)
	if (ENC[e.code]?.victory != null) g.victory.push(e.code)
	else g.encDiscard.push(e.code)
	say(g, `${nameOf(e.code)} is defeated.`)
}

// ---------------------------------------------------------------- the enemy phase
/** Hunters move toward the nearest investigator; the Brood Soldiers patrol toward the nearest Cave with clues. */
function heathMoves(g: Game) {
	for (const e of g.enemies) {
		if (e.engaged != null || e.exhausted || !e.loc || massive(g, e)) continue
		const kt = keyText(g, e.code)
		let goals: string[] = []
		if (/\bHunter\b/.test(kt)) goals = active(g).map((i) => i.loc!).filter(Boolean)
		else if (/\bPatrol\b/.test(kt)) goals = g.locs.filter((l) => hasTrait(l.code, 'cave') && l.revealed && l.clues > 0).map((l) => l.id)
		if (!goals.length || goals.includes(e.loc)) continue
		const d = distances(g, e.loc)
		const reach = goals.filter((id) => d[id] != null).sort((a, b) => d[a] - d[b])
		if (!reach.length) continue
		const back = distances(g, reach[0])
		const step = connected(g, e.loc).sort((a, b) => (back[a] ?? 99) - (back[b] ?? 99))[0]
		if (!step) continue
		e.loc = step
		say(g, `${nameOf(e.code)} ${/\bHunter\b/.test(kt) ? 'hunts' : 'patrols'} to ${loc(g, step)!.revealed ? nameOf(loc(g, step)!.code) : 'a dark cavern'}.`)
	}
	engageAll(g)
}
/** Move an enemy (one location at a time) until it reaches this investigator, then engage and attack. */
function rushTo(g: Game, e: Enemy, i: Investigator) {
	e.exhausted = false
	if (e.loc !== i.loc && e.loc) {
		const path = pathTo(g, e.loc, i.loc!)
		if (path.length) e.loc = path[path.length - 1]
	}
	if (e.loc !== i.loc) return say(g, `${nameOf(e.code)} cannot reach ${i.name}.`)
	e.engaged = i.idx
	say(g, `${nameOf(e.code)} rushes at ${i.name}!`)
	now(g, { k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false, force: true })
}
const nearestInsect = (g: Game, i: Investigator) => {
	const ins = g.enemies.filter((e) => isInsect(e.code) && e.loc)
	if (!ins.length) return undefined
	const d = distances(g, i.loc!)
	return [...ins].sort((a, b) => (d[a.loc!] ?? 99) - (d[b.loc!] ?? 99))[0]
}

// ---------------------------------------------------------------- encounter cards
function heathTreachery(g: Game, i: Investigator, code: string, surge: () => void): boolean {
	const h = g.heath!
	const name = nameOf(code)
	const limitOne = () => {
		if (i.threat.some((t) => t.code === code)) {
			g.encDiscard.push(code)
			say(g, `${name}: limit 1 per investigator — it is discarded.`)
			return true
		}
		i.threat.push(threatCard(g, code, i.idx))
		return false
	}
	switch (code) {
		case HEATH.resonance:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 3, 'treachery', name, { onFail: [{ k: 'heathResonance', inv: i.idx }] }))
			return true
		case HEATH.defend: {
			g.encDiscard.push(code)
			const lairs = g.locs.filter((l) => hasTrait(l.code, 'lair')).length
			now(g, testStep(g, i, 'i', 2 + lairs, 'treachery', name, { onFail: [{ k: 'heathDefend', inv: i.idx }] }))
			return true
		}
		case HEATH.visions: {
			g.encDiscard.push(code)
			const colour = g.enemies.some((e) => e.loc === i.loc && hasTrait(e.code, 'colour'))
			now(g, testStep(g, i, 'w', 3 + (colour ? 2 : 0), 'treachery', name, { onFail: [{ k: 'heathVisions', inv: i.idx }] }))
			return true
		}
		case HEATH.whispers:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 3, 'treachery', name, { onFail: [{ k: 'houseWhispers', inv: i.idx }] }))
			return true
		case HEATH.mutations:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', Math.max(0, 5 - i.horror), 'treachery', name, { onFail: [{ k: 'houseMutations', inv: i.idx }] }))
			return true
		case HEATH.enervation:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'c', Math.max(0, 5 - i.damage), 'treachery', name, { onFail: [{ k: 'houseEnervation', inv: i.idx }] }))
			return true
		case HEATH.desiccation:
			h.desiccation++
			say(g, `Desiccation: as an additional cost to play a card, an investigator must take ${h.desiccation} damage.`)
			return true
		case HEATH.rot: {
			const items = i.play.filter((c) => hasTrait(c.code, 'item') && PCARDS[c.code]?.type === 'asset' && !blanked(g, c.uid))
			if (!items.length) {
				g.encDiscard.push(code)
				surge()
				return true
			}
			if (items.length === 1) {
				now(g, { k: 'houseRotPick', inv: i.idx, choice: String(items[0].uid) })
				return true
			}
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Fungal Rot: attach it to an Item asset you control', options: items.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'houseRotPick' }
			return true
		}
		case ROCK.chroma: {
			if (limitOne()) return true
			h.brilliance[i.threat[i.threat.length - 1].uid] = 0
			return true
		}
		case ROCK.calcification:
			limitOne()
			return true
		case ROCK.gleam:
			limitOne()
			surge()
			return true
		case ROCK.empyrean:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 2 + (i.hand.length >= 5 ? 2 : 0), 'treachery', name, { onFail: [{ k: 'rockDiscard', inv: i.idx, n: 2, random: false, src: name }] }))
			return true
		case HEATH.rotting:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 3, 'treachery', name, { onFail: [{ k: 'heathByHorror', inv: i.idx, src: name }] }))
			return true
		case HEATH.frozen:
		case HEATH.voices:
			i.threat.push(threatCard(g, code, i.idx))
			say(g, `${name} takes hold of ${i.name}.`)
			return true
	}
	return false
}

// ---------------------------------------------------------------- agenda, act, the end of the round
function heathAgenda(g: Game) {
	const a = agendaCard(g)
	say(g, `The agenda advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	g.agenda.doom = 0
	for (const e of g.enemies) e.doom = 0
	for (const l of g.locs) l.doom = 0
	for (const i of g.invs) i.doom = 0
	if (g.agenda.stage === 1) {
		// Strange Creatures: discard from the top until an Insect enemy; the lead investigator draws it; reshuffle
		g.agenda.stage = 2
		let found: string | undefined
		for (let k = 0; k < 80 && !found; k++) {
			if (!g.encDeck.length) {
				if (!g.encDiscard.length) break
				g.encDeck = shuffle(g.encDiscard, rng(g))
				g.encDiscard = []
			}
			const c = g.encDeck.shift()!
			if (ENC[c]?.type === 'enemy' && isInsect(c)) found = c
			else g.encDiscard.push(c)
		}
		g.encDeck = shuffle([...g.encDeck, ...g.encDiscard], rng(g))
		g.encDiscard = []
		say(g, 'Desolation: the Insects lose aloof.')
		engageAll(g)
		const lead = g.invs[g.lead]
		if (found && lead && !isOut(lead)) now(g, { k: 'revealEnc', inv: lead.idx, code: found })
		return
	}
	// Swarmed!: each investigator who has not been eliminated is defeated and suffers 1 physical trauma
	for (const i of active(g)) {
		i.defeated = true
		i.physical++
		heathGone(g, i)
		say(g, `${i.name} is swarmed, defeated, and suffers 1 physical trauma.`)
	}
	g.steps = []
	later(g, { k: 'end', res: heathOutcome(g) })
}
function heathAct(g: Game) {
	const h = g.heath!
	const a = actCard(g)
	say(g, `The act advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	if (g.act.stage === 2) {
		g.steps = []
		return later(g, { k: 'end', res: heathOutcome(g) })
	}
	// "The Warrens": the three Horrors in the Rock caves next to the starting locations, unrevealed; the Lairs and the top
	// 3 encounter cards shuffled, one facedown beneath each location
	g.act.stage = 2
	for (const l of [...g.locs]) {
		const spot = HEATH_CAVES_AT[l.code]
		const code = spot && h.horrors.shift()
		if (spot && code && !locAt(g, spot[0], spot[1])) addLoc(g, code, spot[0], spot[1])
	}
	const deal = shuffle([...LAIRS, ...topEncounter(g, 3)], rng(g))
	for (const code of LAIRS) take(g.setAside, code)
	g.locs.forEach((l, k) => {
		if (deal[k]) h.beneath[l.id] = [deal[k]]
	})
	say(g, 'Susan Pearl’s diary tells of the Warrens: caves open beneath the heath, and something lies beneath each location.')
}
/** How it ends: Crystal Remains in the victory display (act 2) → Laid to Rest; otherwise no resolution. */
export function heathOutcome(g: Game) {
	const n = remainsInVictory(g)
	return g.act.stage === 2 && n >= 1 ? (n >= 3 ? 'R1' : 'R2') : 'no_resolution'
}
function heathRoundEnds(g: Game) {
	const h = g.heath!
	h.used = h.used.filter((u) => !u.endsWith('@round'))
	h.moved = []
	for (const i of g.invs)
		for (const t of i.threat.filter((t) => t.code === HEATH.voices)) {
			i.threat = i.threat.filter((x) => x !== t)
			g.encDiscard.push(t.code)
			say(g, `The dissonant voices fade from ${i.name}'s mind.`)
		}
	if (h.desiccation > 0) {
		h.desiccation--
		g.encDiscard.push(HEATH.desiccation)
		say(g, 'One Desiccation dries up and is discarded.')
	}
	// A Lost Legacy — Objective: when the round ends, investigators at the Ruins may spend the clues to advance
	if (g.act.stage === 1 && !g.over) {
		const ruins = g.locs.find((l) => l.code === HEATH.ruins)
		const here = active(g).filter((i) => i.loc === ruins?.id)
		const need = actClues(g)
		if (here.length && here.reduce((n, i) => n + i.clues, 0) >= need)
			now(g, {
				k: 'heathAsk',
				p: {
					kind: 'choose', inv: here.find((i) => i.idx === g.lead)?.idx ?? here[0].idx, title: `A Lost Legacy: spend ${need} clues at the Pearl Estate Ruins to advance?`,
					text: 'Advancing opens the Warrens: three caves join the heath and a card lies facedown beneath each location.',
					options: [{ id: 'yes', label: 'Advance', code: HEATH.acts[0] }, { id: 'no', label: 'Not yet' }],
					then: 'heathActAnswer',
				},
			})
	}
}
/** The Silent Heath is over: Resolutions (R1/R2 → R3 → R4), the campaign log, Pearl Ridge surveyed. */
function heathEnding(g: Game, res: string) {
	const h = g.heath!
	const n = remainsInVictory(g)
	const log: string[] = [...h.notes]
	const chain: string[] = []
	if (res === 'no_resolution') {
		chain.push('no_resolution')
		res = n >= 3 ? 'R1' : n >= 1 ? 'R2' : 'R4'
	}
	log.push(`Crystal Remains in the victory display: ${n}.`)
	if (res === 'R1') chain.push('R1'), log.push('#laid_the_pearl_family_to_rest', 'The investigators laid the Pearl Family to rest.')
	if (res === 'R2') chain.push('R2'), log.push('#remains_were_partially_recovered', 'The remains were partially recovered.')
	if (res === 'R1' || res === 'R2') chain.push('R3'), log.push('#madame_pearls_diary_was_recovered', 'Madame Pearl’s diary was recovered.')
	chain.push('R4')
	if (h.xp) log.push(`The codex earned each investigator ${h.xp} bonus experience.`)
	log.push('Areas surveyed: Pearl Ridge.')
	g.over = { resolution: chain[0] === 'no_resolution' ? chain[1] : res, xp: 0, trauma: {}, bonusXp: h.xp, log, chain }
	g.prompt = null
	g.steps = []
	return g.over.resolution
}

// ---------------------------------------------------------------- the scenario's steps
function heathStep(g: Game, s: Step) {
	const h = g.heath!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	switch (s.k) {
		case 'heathAsk':
			if (s.p.kind === 'choose' && !s.p.options.length) return
			g.prompt = s.p
			return
		case 'heathSilence':
			return silence(g)
		case 'heathRoundEnds':
			return heathRoundEnds(g)
		case 'heathEnemyEnds':
			for (const uid of h.massive) {
				const e = enemy(g, uid)
				if (e) e.exhausted = true
			}
			h.massive = []
			return
		case 'heathActAnswer':
			if (s.choice !== 'yes') return say(g, 'The investigators keep searching the ruins.')
			groupClues(g, i!, actClues(g))
			return now(g, { k: 'advanceAct' })
		case 'heathPeek': {
			const stack = h.beneath[s.data] ?? []
			if (s.choice === 'bottom' && stack.length > 1) {
				stack.push(stack.shift()!)
				delete h.seen[s.data]
				return say(g, 'The card is slid to the bottom of the stack.')
			}
			return
		}
		case 'heathGrove':
			return toVictory(g, i!, Number(s.choice))
		case 'heathChildAsk':
			if (!i || isOut(i) || !i.play.some((c) => c.code === HEATH.remains[0])) return
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Crystal Remains (The Child): take 1 damage or 1 horror',
				options: [{ id: 'dmg', label: 'Take 1 damage', code: HEATH.remains[0] }, { id: 'hor', label: 'Take 1 horror', code: HEATH.remains[0] }],
				then: 'heathChild',
			}
			return
		case 'heathChild':
			return now(g, { k: 'damage', inv: i!.idx, dmg: s.choice === 'dmg' ? 1 : 0, hor: s.choice === 'hor' ? 1 : 0, direct: false, src: 'Crystal Remains (The Child)' })
		case 'heathTheta': {
			if (!thetaOpen(g) || !i) return
			const S = GUIDE.the_silent_heath?.story ?? {}
			if (g.act.stage === 1) {
				h.codex.push('theta1')
				notice(g, { kind: 'notice', style: 'story', title: 'Codex Θ: Dr. Rosa Marquez', story: 'codex_theta_act_1_story', code: HEATH.rosa, text: strip(S.codex_theta_act_1_effects?.text) })
				drawPlayer(g, i, 3)
				return say(g, `${i.name} draws 3 cards.`)
			}
			h.codex.push('theta2')
			notice(g, { kind: 'notice', style: 'story', title: 'Codex Θ: Dr. Rosa Marquez', story: 'codex_theta_act_2_story', code: HEATH.rosa, text: strip(S.codex_theta_act_2_effects?.text) })
			const opts = g.locs.filter((l) => h.beneath[l.id]?.length)
			if (!opts.length) return
			later(g, { k: 'heathAsk', p: { kind: 'choose', inv: i.idx, title: 'Codex Θ: reveal all the cards beneath which location?', options: opts.map((l) => ({ id: l.id, label: `${l.revealed ? nameOf(l.code) : 'Cavern'} (${h.beneath[l.id].length})`, code: l.revealed ? l.code : undefined })), then: 'heathThetaPick' } })
			return
		}
		case 'heathThetaPick': {
			const stack = h.beneath[s.choice] ?? []
			const gone = stack.filter((c) => ENC[c]?.type === 'treachery')
			h.beneath[s.choice] = stack.filter((c) => ENC[c]?.type !== 'treachery')
			g.encDiscard.push(...gone)
			const names = stack.map((c) => (isRemains(c) ? `Crystal Remains (${card(c).sub})` : nameOf(c)))
			h.seen[s.choice] = h.beneath[s.choice][0]
			if (!h.beneath[s.choice][0]) delete h.seen[s.choice]
			say(g, `Codex Θ: beneath ${nameOf(loc(g, s.choice)!.code)} — ${names.join(', ')}. ${gone.length ? `${gone.length} treacher${gone.length > 1 ? 'ies are' : 'y is'} discarded.` : ''}`)
			notice(g, { kind: 'notice', style: 'card', title: `Beneath ${nameOf(loc(g, s.choice)!.code)}`, code: h.beneath[s.choice][0] ?? stack[0], text: `${names.join(' · ')}${gone.length ? ` — the treacher${gone.length > 1 ? 'ies are' : 'y is'} discarded; the rest go back.` : ' — they go back in the same order.'}` })
			return
		}
		case 'heathForest':
			if (!i || isOut(i)) return
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Alkaline Forest: the red gas burns your lungs',
				options: [
					{ id: 'horror', label: 'Take 1 direct horror' },
					{ id: 'discard', label: 'Discard 2 cards at random from your hand', disabled: !i.hand.length },
				],
				then: 'heathForestPick',
			}
			return
		case 'heathForestPick':
			if (s.choice === 'horror') return now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: 1, direct: true, src: 'Alkaline Forest' })
			return discardNow(g, i!, 2, true, 'Alkaline Forest')
		case 'heathByHorror':
			return now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: g.test?.by ?? 1, direct: false, src: s.src })
		case 'heathLarvaDies': {
			const e = enemy(g, s.enemy)
			if (e) heathDefeat(g, e)
			return
		}
		case 'heathCultist': {
			const opts = [...new Set(g.victory.filter((c) => ENC[c]?.type === 'enemy' && !hasTrait(c, 'elite')))]
			if (!opts.length || !i) return
			g.prompt = { kind: 'choose', inv: i.idx, title: 'The cultist token: shuffle a non-Elite enemy from the victory display into the encounter deck?', options: opts.map((c) => ({ id: c, label: nameOf(c), code: c })), then: 'heathCultistPick', optional: true }
			return
		}
		case 'heathCultistPick':
			if (s.choice === 'skip') return
			take(g.victory, s.choice)
			g.encDeck = shuffle([...g.encDeck, s.choice], rng(g))
			return say(g, `${nameOf(s.choice)} is shuffled back into the encounter deck.`)
		case 'heathTablet': {
			if (!i || isOut(i)) return
			const ins = g.enemies.filter((e) => isInsect(e.code) && e.loc === i.loc)
			if (!ins.length) return
			if (ins.length === 1) return now(g, { k: 'heathTabletPick', inv: i.idx, choice: String(ins[0].uid) })
			g.prompt = { kind: 'choose', inv: i.idx, title: 'The tablet token: which Insect engages you and attacks?', options: ins.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })), then: 'heathTabletPick' }
			return
		}
		case 'heathTabletPick': {
			const e = enemy(g, Number(s.choice))
			if (e && i) rushTo(g, e, i)
			return
		}
		case 'heathTabletHard': {
			if (!i || isOut(i)) return
			const e = nearestInsect(g, i)
			if (!e) return
			e.exhausted = false
			say(g, `The tablet token: ${nameOf(e.code)} stirs.`)
			if (e.engaged == null && e.loc !== i.loc && e.loc) {
				const path = pathTo(g, e.loc, i.loc!)
				if (path.length) e.loc = path[0]
			}
			engageAll(g)
			const target = e.engaged != null ? g.invs[e.engaged] : massive(g, e) && e.loc === i.loc ? i : undefined
			if (target) now(g, { k: 'attack', enemy: e.uid, inv: target.idx, exhaust: false, force: true })
			return
		}
		case 'heathResonance':
			return now(g, { k: 'heathResonanceAsk', inv: i!.idx, n: g.test?.by ?? 1, data: [] })
		case 'heathResonanceAsk': {
			if (!i || isOut(i) || s.n < 1) return
			const done = s.data as string[]
			const opts: Option[] = [
				{ id: 'damage', label: 'Take 1 damage' },
				{ id: 'discard', label: 'Discard 1 card at random from your hand', disabled: !i.hand.length },
				{ id: 'insect', label: 'The nearest Insect readies, comes to you, engages you and attacks', code: nearestInsect(g, i)?.code, disabled: !nearestInsect(g, i) },
			].filter((o) => !done.includes(o.id))
			if (!opts.some((o) => !o.disabled)) return
			g.prompt = { kind: 'choose', inv: i.idx, title: `Commanding Resonance: ${s.n} to go — choose a different option each time`, options: opts, then: 'heathResonancePick', data: { n: s.n, done } }
			return
		}
		case 'heathResonancePick': {
			const d = s.data as { n: number; done: string[] }
			const next: Step = { k: 'heathResonanceAsk', inv: i!.idx, n: d.n - 1, data: [...d.done, s.choice] }
			if (s.choice === 'damage') return now(g, { k: 'damage', inv: i!.idx, dmg: 1, hor: 0, direct: false, src: 'Commanding Resonance' }, next)
			if (s.choice === 'discard') {
				discardNow(g, i!, 1, true, 'Commanding Resonance')
				return now(g, next)
			}
			const e = nearestInsect(g, i!)
			now(g, next)
			if (e) rushTo(g, e, i!)
			return
		}
		case 'heathDefend': {
			const e = i && nearestInsect(g, i)
			if (!e) return now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: 2, direct: false, src: 'Defend the Nest' })
			e.doom++
			say(g, `Defend the Nest: 1 doom is placed on ${nameOf(e.code)}.`)
			return now(g, { k: 'checkDoom' })
		}
		case 'heathVisions':
			return now(g, { k: 'heathVisionsAsk', inv: i!.idx, n: g.test?.by ?? 1 })
		case 'heathVisionsAsk':
			if (!i || isOut(i) || s.n < 1) return
			g.prompt = {
				kind: 'choose', inv: i.idx, title: `Otherworldly Visions: ${s.n} to go — choose one`,
				options: [{ id: 'horror', label: 'Take 1 horror' }, { id: 'discard', label: 'Discard 1 card at random from your hand', disabled: !i.hand.length }],
				then: 'heathVisionsPick', data: s.n,
			}
			return
		case 'heathVisionsPick': {
			const next: Step = { k: 'heathVisionsAsk', inv: i!.idx, n: s.data - 1 }
			if (s.choice === 'discard') {
				discardNow(g, i!, 1, true, 'Otherworldly Visions')
				return now(g, next)
			}
			return now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: 1, direct: false, src: 'Otherworldly Visions' }, next)
		}
		case 'heathLarvalAsk':
			if (!i || isOut(i) || h.used.includes('larval@round') || !h.beneath[i.loc!]?.length) return
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Larval Tunnel: you slipped past — draw the top card of the stack beneath it?', options: [{ id: 'yes', label: 'Draw it', code: HEATH.larval }], then: 'heathLarvalDraw', optional: true }
			return
		case 'heathLarvalDraw':
			if (s.choice !== 'yes') return
			h.used.push('larval@round')
			return drawBeneath(g, i!, i!.loc!)
		case 'heathNurseryAsk':
			if (!i || isOut(i) || h.used.includes('nursery@round') || !h.beneath[i.loc!]?.length) return
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Crystal Nursery: take 1 direct horror to draw the top card of the stack beneath it?', options: [{ id: 'yes', label: 'Take 1 direct horror and draw', code: HEATH.nursery }], then: 'heathNurseryDraw', optional: true }
			return
		case 'heathNurseryDraw':
			if (s.choice !== 'yes') return
			h.used.push('nursery@round')
			now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: 1, direct: true, src: 'Crystal Nursery' }, { k: 'heathNurseryPull', inv: i!.idx })
			return
		case 'heathNurseryPull':
			if (i && !isOut(i)) drawBeneath(g, i, i.loc!)
			return
	}
}

// ================================================================ The Vanishing of Elina Harper (The Innsmouth Conspiracy, Scenario II)
// Five weeks earlier: Innsmouth with Agent Dawson. Seven town locations; six Suspects and six Hideouts — one of each is
// hidden beneath Finding Agent Harper, the other ten form the Leads deck. Spend clues on the act (Parley) to draw leads:
// a Suspect comes into play aloof, with clues to parley out of them; a Hideout comes into play; anything else is an
// encounter card. Whatever you see can't be the answer. Advance at the end of any round to make the accusation.
export const ELINA = {
	scenario: '07056',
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
	order: '07070',
	sawbone: '07071',
	slums: '07072',
	water: '07073',
	jail: '07074',
	green: '07075',
	friendly: '07076',
	zadok: '07077',
	brian: '07078',
	barnabas: '07079',
	joyce: '07080',
	othera: '07081',
	dawson: '07082',
	harper: '07083',
	priest: '07084',
	initiate: '07085',
	winged: '07094',
	fog: '07095',
	troublemaker: '07105',
	look: '07106',
	furtive: '07107',
	cryptChill: '01167',
	obscuring: '01168',
	locked: '01174',
	nightgaunt: '01172',
	wings: '01173',
	hunting: '01135',
	falseLead: '01136',
}
/** The Suspects, in the order Finding Agent Harper lists them, and where each comes into play. */
export const SUSPECTS = [ELINA.brian, ELINA.othera, ELINA.joyce, ELINA.barnabas, ELINA.zadok, ELINA.friendly]
export const HIDEOUTS = [ELINA.jail, ELINA.slums, ELINA.sawbone, ELINA.water, ELINA.order, ELINA.green]
const SUSPECT_HOME: Record<string, string> = {
	[ELINA.brian]: ELINA.grocery,
	[ELINA.othera]: ELINA.gilman,
	[ELINA.joyce]: ELINA.bookshop,
	[ELINA.barnabas]: ELINA.refinery,
	[ELINA.zadok]: ELINA.bridge,
	[ELINA.friendly]: ELINA.harbour,
}
/** The campaign log's keys for each Suspect and Hideout (the guide's ids). */
export const LEAD_KEY: Record<string, string> = {
	[ELINA.brian]: 'burnham',
	[ELINA.othera]: 'gilman',
	[ELINA.joyce]: 'little',
	[ELINA.barnabas]: 'marsh',
	[ELINA.zadok]: 'allen',
	[ELINA.friendly]: 'friendly',
	[ELINA.jail]: 'innsmouth_jail',
	[ELINA.slums]: 'shoreward_slums',
	[ELINA.sawbone]: 'sawbone_alley',
	[ELINA.water]: 'house_on_water_street',
	[ELINA.order]: 'order_of_dagon',
	[ELINA.green]: 'new_church_green',
}
/** Act 2 (Found Her!): the resolution for each kidnapper. */
const KIDNAPPER_RES: Record<string, string> = { [ELINA.brian]: 'R2', [ELINA.othera]: 'R3', [ELINA.joyce]: 'R4', [ELINA.barnabas]: 'R5', [ELINA.zadok]: 'R6', [ELINA.friendly]: 'R7' }
/** The guide's Location Placement: a diamond (rows are half a card apart). The Hideouts go in the six dotted spaces
 * above and below; the guide leaves open which Hideout takes which space, so each has a fixed one, chosen so that no two
 * connections cross. */
export const ELINA_AT: [string, number, number][] = [
	[ELINA.grocery, 1, 1],
	[ELINA.refinery, 3, 1],
	[ELINA.bookshop, 0, 2],
	[ELINA.square, 2, 2],
	[ELINA.harbour, 4, 2],
	[ELINA.gilman, 1, 3],
	[ELINA.bridge, 3, 3],
]
export const HIDEOUT_AT: Record<string, [number, number]> = {
	[ELINA.order]: [0, 0],
	[ELINA.green]: [2, 0],
	[ELINA.water]: [4, 0],
	[ELINA.sawbone]: [0, 4],
	[ELINA.jail]: [2, 4],
	[ELINA.slums]: [4, 4],
}
/** Connections, read off the symbols on the cards (07063–07075; the town's unrevealed sides show the same ones). */
export const ELINA_LINKS: [string, string][] = [
	[ELINA.square, ELINA.refinery], [ELINA.square, ELINA.gilman], [ELINA.square, ELINA.grocery], [ELINA.square, ELINA.bridge],
	[ELINA.refinery, ELINA.bridge], [ELINA.refinery, ELINA.harbour], [ELINA.harbour, ELINA.bridge],
	[ELINA.gilman, ELINA.bookshop], [ELINA.gilman, ELINA.grocery], [ELINA.grocery, ELINA.bookshop],
	[ELINA.order, ELINA.bookshop], [ELINA.order, ELINA.grocery],
	[ELINA.sawbone, ELINA.bookshop], [ELINA.sawbone, ELINA.gilman],
	[ELINA.slums, ELINA.bridge], [ELINA.slums, ELINA.harbour],
	[ELINA.water, ELINA.refinery], [ELINA.water, ELINA.harbour],
	[ELINA.jail, ELINA.gilman], [ELINA.jail, ELINA.square], [ELINA.jail, ELINA.bridge],
	[ELINA.green, ELINA.refinery], [ELINA.green, ELINA.square], [ELINA.green, ELINA.grocery],
]
export const isElina = (g: Game) => g.scenario === 'the_vanishing_of_elina_harper'
export const isSuspect = (code: string) => SUSPECTS.includes(code)
export const isHideout = (code: string) => HIDEOUTS.includes(code)
/** Has this Suspect or Hideout been ruled out (seen, in play, or in the victory display)? */
export function ruledOut(g: Game, code: string) {
	const e = g.elina
	if (!e) return false
	return e.seen.includes(code) || g.victory.includes(code) || g.enemies.some((x) => x.code === code) || g.locs.some((l) => l.code === code)
}

function elinaConnected(g: Game, l: Location): string[] {
	return g.locs.filter((o) => ELINA_LINKS.some(([a, b]) => (a === l.code && b === o.code) || (b === l.code && a === o.code))).map((o) => o.id)
}
/** A game saved before the connections were read off the cards has its Hideouts in other dotted spaces: move them to
 * their places (only the picture changes: ids, clues and whoever stands there stay), so later ones don't land on them.
 * Called when a saved game is loaded, and before a Hideout comes into play. */
export function settleHideouts<T extends Game>(g: T): T {
	if (g.elina) for (const l of g.locs) if (HIDEOUT_AT[l.code]) [l.x, l.y] = HIDEOUT_AT[l.code]
	return g
}
function elinaShroud(g: Game, l: Location, s: number) {
	const e = g.elina!
	// Fog over Innsmouth: each location gets +1 shroud (each copy)
	s += e.fog
	// Obscuring Fog: +2 shroud
	s += 2 * e.attached.filter((a) => a.code === ELINA.obscuring && a.loc === l.id).length
	// Shoreward Slums: -2 shroud for each doom on it
	if (l.code === ELINA.slums) s -= 2 * l.doom
	return s
}
function elinaHp(g: Game, e: Enemy) {
	const c = card(e.code) as { hp?: number; hpPer?: boolean }
	let hp = (c.hp ?? 1) * (c.hpPer ? players(g) : 1)
	// Angry Mob: +4 health per investigator
	if (e.code === ELINA.mob) hp += 4 * players(g)
	// The Rescue: the kidnapper gets +1 health per investigator
	if (g.act.stage === 2 && e.code === g.elina!.kidnapper) hp += players(g)
	return hp
}
function elinaStat(g: Game, e: Enemy, s: 'fight' | 'evade', v: number) {
	// Winged One: its evade is the shroud value of its location
	if (e.code === ELINA.winged && s === 'evade') {
		const l = loc(g, e.loc)
		return l ? shroud(g, l) : 0
	}
	// Initiate of Dagon: +2 fight and +2 evade while it has no doom on it
	if (e.code === ELINA.initiate && !e.doom) v += 2
	// Sawbone Alley: each Humanoid enemy there gets +2 fight and -2 evade
	if (loc(g, e.loc)?.code === ELINA.sawbone && hasTrait(e.code, 'humanoid')) v += s === 'fight' ? 2 : -2
	return Math.max(0, v)
}

function setupElina(g: Game, s: Setup) {
	const kidnapper = SUSPECTS[pick(SUSPECTS.length, rng(g))]
	const hideout = HIDEOUTS[pick(HIDEOUTS.length, rng(g))]
	const e: ElinaState = {
		kidnapper,
		hideout,
		leads: shuffle([...SUSPECTS.filter((c) => c !== kidnapper), ...HIDEOUTS.filter((c) => c !== hideout)], rng(g)),
		leadsGone: false,
		seen: [],
		fog: 0,
		furtive: 0,
		attached: [],
		used: [],
		stalled: [],
		massive: [],
		notes: [],
		memories: [...(s.tic?.memories ?? [])],
	}
	g.elina = e
	for (const [code, x, y] of ELINA_AT) addLoc(g, code, x, y)
	const square = g.locs.find((l) => l.code === ELINA.square)!
	for (const i of g.invs) i.loc = square.id
	g.setAside = [ELINA.winged, ELINA.nightgaunt, ELINA.nightgaunt, ELINA.mob, ELINA.dawson, ELINA.harper]
	// the encounter deck (The Midnight Masks: only the 2 False Lead and 3 Hunting Shadow)
	const enc: string[] = []
	for (const c of Object.values(ENC)) {
		if (!['agents_of_dagon', 'fog_over_innsmouth', 'the_locals', 'chilling_cold', 'locked_doors', 'nightgaunts', 'arkham'].includes(c.set)) continue
		if (!['enemy', 'treachery'].includes(c.type) || [ELINA.winged, ELINA.nightgaunt].includes(c.code)) continue
		if (c.set === 'arkham' && ![ELINA.hunting, ELINA.falseLead].includes(c.code)) continue
		for (let k = 0; k < c.qty; k++) enc.push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	g.invs.forEach((i, k) => {
		const t = s.trauma?.[k]
		if (t) {
			i.damage = t.physical ?? 0
			i.horror = t.mental ?? 0
		}
		drawOpening(g, i)
	})
	say(g, 'Wednesday, August 17, 1927. Five weeks earlier: Agent Dawson drives you into Innsmouth to find Agent Harper.')
	notice(g, { kind: 'notice', style: 'story', title: 'Find Agent Harper', code: ELINA.finding, text: strip(GUIDE.the_vanishing_of_elina_harper?.story.find_agent_harper_rule?.text) })
	g.steps = [{ k: 'revealLoc', loc: square.id }]
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'phase', p: 'investigation' })
}

// ---------------------------------------------------------------- the Leads deck
function ensureEnc(g: Game) {
	if (!g.encDeck.length) {
		g.encDeck = shuffle(g.encDiscard, rng(g))
		g.encDiscard = []
	}
}
/** Mark Suspects/Hideouts as seen (eliminated). */
function seeLeads(g: Game, codes: string[]) {
	const e = g.elina!
	for (const c of codes) if ((isSuspect(c) || isHideout(c)) && !e.seen.includes(c)) e.seen.push(c)
}
/** Shuffle a card into the Leads deck (encounter cards, enemies defeated at the Jail…). */
function intoLeads(g: Game, code: string) {
	const e = g.elina!
	if (e.leadsGone) return false
	e.leads = shuffle([...e.leads, code], rng(g))
	return true
}
/** How many clues the group could spend on the act's Parley (X per investigator, X ≤ 3). */
export function leadsMax(g: Game) {
	const have = active(g).reduce((n, i) => n + i.clues, 0)
	return Math.min(3, Math.floor(have / players(g)), g.elina?.leads.length ?? 0)
}
export function canSearchLeads(g: Game) {
	const e = g.elina
	return !!e && g.act.stage === 1 && !e.leadsGone && !e.used.includes('leads@round') && !e.furtive && leadsMax(g) >= 1
}
/** Spend X clues per investigator as a group, starting with the active investigator. */
function groupSpend(g: Game, i: Investigator, n: number) {
	let need = n
	for (const x of [i, ...active(g).filter((x) => x !== i)]) {
		const k = Math.min(need, x.clues)
		x.clues -= k
		need -= k
	}
}
/** Draw a card from the Leads deck: a Suspect or a Hideout comes into play; anything else is an encounter card. */
function drawLead(g: Game, i: Investigator, code: string) {
	const e = g.elina!
	take(e.leads, code)
	seeLeads(g, [code])
	if (isSuspect(code)) return suspectOut(g, code)
	if (isHideout(code)) return hideoutOut(g, code)
	now(g, { k: 'revealEnc', inv: i.idx, code })
}
/** A Suspect's Revelation: into play at its location with 1 clue per investigator on it (aloof). */
function suspectOut(g: Game, code: string) {
	const home = g.locs.find((l) => l.code === SUSPECT_HOME[code])
	const en: Enemy = { uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: home?.id ?? null, keys: [], clues: players(g) }
	g.enemies.push(en)
	say(g, `${nameOf(code)} is found at ${home ? nameOf(home.code) : 'the edge of town'} (${en.clues} clue${en.clues === 1 ? '' : 's'} to parley out of them).`)
	notice(g, { kind: 'notice', style: 'card', title: nameOf(code), code, text: card(code).text })
	engageAll(g)
}
/** A Hideout's Revelation: put it into play (revealed) in its space. */
function hideoutOut(g: Game, code: string, extraClues = 0) {
	settleHideouts(g)
	const [x, y] = HIDEOUT_AT[code]
	const l = addLoc(g, code, x, y)
	l.revealed = true
	l.clues = clueValue(g, code) + extraClues
	say(g, `${nameOf(code)} is found.`)
	notice(g, { kind: 'notice', style: 'location', title: nameOf(code), code })
	return l
}

// ---------------------------------------------------------------- parley
/** Parley abilities: the Suspects at your location, an Innsmouth Troublemaker here or at a connecting location. */
export function elinaParleyOptions(g: Game, i: Investigator): { code: string; label: string; ok: boolean; why?: string }[] {
	const e = g.elina!
	const out: { code: string; label: string; ok: boolean; why?: string }[] = []
	const here = connected(g, i.loc!)
	for (const en of g.enemies) {
		let label = ''
		let why = ''
		if (isSuspect(en.code) && en.loc === i.loc && (en.clues ?? 0) > 0 && !(g.act.stage === 2 && en.code === e.kidnapper)) {
			label = {
				[ELINA.friendly]: '➤ Parley: test Agility (2) — fail: 1 damage; succeed: take 1 of his clues',
				[ELINA.zadok]: '➤ Parley: test Agility (3) — succeed: take 1 of his clues',
				[ELINA.brian]: '➤ Parley: discard cards with 3+ skill icons — take 1 of his clues',
				[ELINA.barnabas]: '➤ Parley: test Willpower (2) — fail: 1 horror; succeed: take 1 of his clues',
				[ELINA.joyce]: '➤ Parley: test Willpower (3) — succeed: take 1 of her clues',
				[ELINA.othera]: '➤ Parley: spend 3 resources — take 1 of her clues',
			}[en.code]!
			if (en.code === ELINA.othera && i.resources < 3) why = 'Not enough resources'
			if (en.code === ELINA.brian && i.hand.reduce((n, c) => n + skillIconCount(c.code), 0) < 3) why = 'Not enough skill icons in your hand'
		} else if (en.code === ELINA.troublemaker && en.loc && (en.loc === i.loc || here.includes(en.loc)) && !en.exhausted) {
			label = '➤ Parley: place 1 of your clues on your location — exhaust it (it does not ready next upkeep)'
			if (i.clues < 1) why = 'You have no clues'
		} else continue
		if (i.actions < 1) why = 'No actions left'
		if (e.furtive) why = 'Furtive Locals: investigators cannot parley'
		out.push({ code: `e${en.uid}`, label, ok: !why, why })
	}
	return out
}
const skillIconCount = (code: string) => Object.values(PCARDS[code]?.icons ?? {}).reduce((n, v) => n + (v ?? 0), 0)

function elinaParley(g: Game, i: Investigator, code: string): boolean | void {
	const opt = elinaParleyOptions(g, i).find((o) => o.code === code)
	if (!opt?.ok) return false
	const en = enemy(g, Number(code.slice(1)))
	if (!en) return false
	g.prompt = null
	spendAction(g, i)
	say(g, `${i.name} parleys with ${nameOf(en.code)}.`)
	const win: Step[] = [{ k: 'elinaParleyClue', inv: i.idx, enemy: en.uid }]
	switch (en.code) {
		case ELINA.friendly:
			return void later(g, testStep(g, i, 'a', 2, 'other', 'Parley with Robert Friendly', { parley: true, onWin: win, onFail: [{ k: 'damage', inv: i.idx, dmg: 1, hor: 0, direct: false, src: 'Robert Friendly' }] }))
		case ELINA.zadok:
			return void later(g, testStep(g, i, 'a', 3, 'other', 'Parley with Zadok Allen', { parley: true, onWin: win }))
		case ELINA.barnabas:
			return void later(g, testStep(g, i, 'w', 2, 'other', 'Parley with Barnabas Marsh', { parley: true, onWin: win, onFail: [{ k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Barnabas Marsh' }] }))
		case ELINA.joyce:
			return void later(g, testStep(g, i, 'w', 3, 'other', 'Parley with Joyce Little', { parley: true, onWin: win }))
		case ELINA.othera:
			i.resources -= 3
			say(g, `${i.name} spends 3 resources.`)
			return void later(g, ...win)
		case ELINA.brian:
			return void later(g, { k: 'elinaBrianPick', inv: i.idx, enemy: en.uid, data: [] })
		case ELINA.troublemaker: {
			const l = loc(g, i.loc)
			i.clues--
			if (l) l.clues++
			en.exhausted = true
			if (en.engaged != null) en.engaged = null
			g.elina!.stalled.push(en.uid)
			return void say(g, `${i.name} slips a clue to the troublemaker's friends: the Innsmouth Troublemaker backs off (exhausted until after the next upkeep).`)
		}
	}
}
/** Take 1 clue from a Suspect; with none left, they go to the victory display. */
function parleyClue(g: Game, i: Investigator, uid: number) {
	const en = enemy(g, uid)
	if (!en || !en.clues) return
	en.clues--
	i.clues++
	say(g, `${i.name} takes 1 clue from ${nameOf(en.code)}.`)
	if (en.clues > 0) return
	g.enemies = g.enemies.filter((x) => x !== en)
	g.victory.push(en.code)
	say(g, `${nameOf(en.code)} has told you all they know (victory display).`)
}

// ---------------------------------------------------------------- locations
export function elinaLocAbilities(g: Game, i: Investigator, l: Location) {
	const e = g.elina!
	const out: { what: string; label: string; action: boolean; code?: string; cost?: number }[] = []
	if (canSearchLeads(g)) out.push({ what: 'leads', label: `Search for leads: spend clues as a group (Parley, once per round) to reveal up to ${leadsMax(g)} card${leadsMax(g) > 1 ? 's' : ''} of the Leads deck and draw 1`, action: false, code: ELINA.acts[0] })
	const once = (k: string) => !i.used.includes(`${k}@game`)
	if (l.code === ELINA.square) {
		out.push({ what: 'resign', label: 'Resign: you decide to lay low for a while', action: true })
		if (i.resources >= 2) out.push({ what: 'squareMove', label: 'Spend 2 resources: move to a connecting location', action: false })
	}
	if (l.code === ELINA.refinery && once('refinery')) out.push({ what: 'refinery', label: 'Draw 4 cards (once per game)', action: true, cost: 2 })
	if (l.code === ELINA.gilman && once('gilman') && (i.damage || i.horror)) out.push({ what: 'gilman', label: 'Heal 2 damage or horror (once per game)', action: true })
	if (l.code === ELINA.grocery && once('grocery') && i.deck.length) out.push({ what: 'grocery', label: 'Search the top 6 cards of your deck for an Item (once per game)', action: true })
	if (l.code === ELINA.bridge && once('bridge')) out.push({ what: 'bridge', label: 'Gain 4 resources (once per game)', action: true, cost: 2 })
	if (l.code === ELINA.green && l.clues === 0 && !e.used.includes('green@game') && e.leads.length && !e.leadsGone) out.push({ what: 'green', label: 'Look at the top card of the Leads deck; discard it unless it has Victory X (group limit once per game)', action: true, cost: 2 })
	for (const a of e.attached.filter((a) => a.loc === l.id && a.code === ELINA.locked)) out.push({ what: `locked:${a.uid}`, label: 'Locked Door: test Combat or Agility (4)', action: true, code: ELINA.locked })
	return out
}
function elinaLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const e = g.elina!
	if (what.startsWith('locked:')) {
		g.prompt = {
			kind: 'choose', inv: i.idx, title: 'Locked Door: break it down (Combat) or pick the locks (Agility)? (4)',
			options: (['c', 'a'] as Skill[]).map((s) => ({ id: s, label: `${SKILL_NAME[s]} (${skillValue(g, i, s)})` })),
			then: 'elinaLockedTest', data: Number(what.slice(7)),
		}
		return
	}
	switch (what) {
		case 'leads': {
			const max = leadsMax(g)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'The Search for Agent Harper: how many leads? (spend that many clues per investigator, as a group)',
				text: `Reveal that many cards from the top of the Leads deck and draw 1 of them. The rest go back with the top card of the encounter deck, shuffled. ${e.leads.length} card${e.leads.length === 1 ? '' : 's'} in the Leads deck.`,
				options: [1, 2, 3].map((x) => ({ id: String(x), label: `${x} lead${x > 1 ? 's' : ''} · ${x * players(g)} clue${x * players(g) > 1 ? 's' : ''}`, disabled: x > max })),
				then: 'elinaLeads', optional: true,
			}
			return
		}
		case 'resign':
			return elinaResign(g, i)
		case 'squareMove':
			i.resources -= 2
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Innsmouth Square: move to a connecting location',
				options: connected(g, l.id).map((id) => ({ id, label: loc(g, id)!.revealed ? nameOf(loc(g, id)!.code) : ((card(loc(g, id)!.code) as { backName?: string }).backName ?? nameOf(loc(g, id)!.code)), code: loc(g, id)!.code, back: !loc(g, id)!.revealed })),
				then: 'pickMove',
			}
			return
		case 'refinery':
			i.used.push('refinery@game')
			drawPlayer(g, i, 4)
			return say(g, `${i.name} goes through the refinery's ledgers and draws 4 cards.`)
		case 'gilman': {
			i.used.push('gilman@game')
			const opts = [
				{ id: '2-0', label: 'Heal 2 damage', disabled: i.damage < 1 },
				{ id: '1-1', label: 'Heal 1 damage and 1 horror', disabled: i.damage < 1 || i.horror < 1 },
				{ id: '0-2', label: 'Heal 2 horror', disabled: i.horror < 1 },
			]
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Gilman House: a night’s rest', options: opts, then: 'elinaGilman' }
			return
		}
		case 'grocery': {
			i.used.push('grocery@game')
			const top = i.deck.slice(0, 6)
			const items = top.filter((c) => hasTrait(c.code, 'item'))
			if (!items.length) {
				i.deck = shuffle(i.deck, rng(g))
				return say(g, `${i.name} finds nothing useful on the grocery's shelves.`)
			}
			g.prompt = { kind: 'choose', inv: i.idx, title: 'First National Grocery: take an Item into your hand', options: items.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'elinaGrocery', optional: true }
			return
		}
		case 'bridge':
			i.used.push('bridge@game')
			i.resources += 4
			return say(g, `${i.name} gains 4 resources under the Fish Street Bridge.`)
		case 'green': {
			e.used.push('green@game')
			const top = e.leads[0]
			if (!top) return
			seeLeads(g, [top])
			const keep = isSuspect(top) || isHideout(top) || (ENC[top]?.victory ?? 0) > 0
			if (!keep) {
				e.leads.shift()
				g.encDiscard.push(top)
			}
			say(g, `New Church Green: the top lead is ${nameOf(top)}${keep ? ' — it stays.' : ' — discarded.'}`)
			notice(g, { kind: 'notice', style: 'card', title: `The top of the Leads deck: ${nameOf(top)}`, code: top, back: false, text: keep ? 'It stays on top of the Leads deck.' : 'It has no Victory X: it is discarded.' })
			return
		}
	}
}
/** Resign at Innsmouth Square. */
function elinaResign(g: Game, i: Investigator) {
	i.resigned = true
	for (const en of g.enemies) if (en.engaged === i.idx) en.engaged = null
	say(g, `${i.name} lays low for a while (resigned).`)
	if (!active(g).length) now(g, { k: 'end', res: 'no_resolution' })
	else now(g, { k: 'endTurn', inv: i.idx })
}
/** After a successful or failed investigation at a town location or a Hideout. */
function elinaTestDone(g: Game, t: SkillTest): Step[] {
	const e = g.elina!
	const i = g.invs[t.inv]
	const out: Step[] = []
	const l = typeof t.target === 'string' ? loc(g, t.target) : undefined
	if (t.kind === 'investigate' && l) {
		if (t.success) {
			// Obscuring Fog: after the attached location is successfully investigated, discard it
			for (const a of e.attached.filter((a) => a.code === ELINA.obscuring && a.loc === l.id)) {
				e.attached = e.attached.filter((x) => x !== a)
				g.encDiscard.push(a.code)
				say(g, `The fog over ${nameOf(l.code)} lifts.`)
			}
			if ((t.by ?? 0) >= 3 && l.code === ELINA.harbour && !e.used.includes('harbour@round') && e.leads.length && !e.leadsGone) out.push({ k: 'elinaHarbour', inv: i.idx })
			if ((t.by ?? 0) >= 3 && l.code === ELINA.water) out.push({ k: 'elinaWater', inv: i.idx })
		} else {
			// The Little Bookshop: shuffle the top card of the encounter deck into the Leads deck
			if (l.code === ELINA.bookshop && !e.leadsGone) out.push({ k: 'elinaBookshop' })
			// Shoreward Slums: place 1 doom on it
			if (l.code === ELINA.slums) out.push({ k: 'elinaSlums', loc: l.id })
		}
	}
	// Retaliate (the Angry Mob): a failed attack against it
	const en = typeof t.target === 'number' ? enemy(g, t.target) : undefined
	if (en && t.kind === 'fight' && !t.success && !en.exhausted && /\bRetaliate\b/.test(card(en.code).text ?? '')) {
		say(g, `${nameOf(en.code)} retaliates!`)
		out.push({ k: 'attack', enemy: en.uid, inv: t.inv, exhaust: false, force: true })
	}
	return out
}
function elinaDiscovered(g: Game, i: Investigator, l: Location) {
	const e = g.elina!
	// Esoteric Order of Dagon: after its last clue is discovered, remove the top card of the Leads deck from the game
	if (l.code === ELINA.order && l.clues === 0 && e.leads.length && !e.leadsGone) {
		e.leads.shift()
		say(g, 'In the Order’s hall, a lead is burned before you can read it: the top card of the Leads deck is removed from the game.')
	}
	if (g.act.stage === 2) later(g, { k: 'elinaCheckAct' })
	void i
}

// ---------------------------------------------------------------- enemies
/** Priest of Dagon: when it would be defeated or evaded with no doom on it, it heals, readies and takes 1 doom instead. */
function priestRises(g: Game, en: Enemy): boolean {
	if (en.code !== ELINA.priest || en.doom) return false
	en.damage = 0
	en.exhausted = false
	en.doom = 1
	say(g, 'The Priest of Dagon rises again, chanting (1 doom on it).')
	// doom is only counted in the mythos phase (Elina Harper's table counts it at once)
	if (!g.lair) later(g, { k: 'checkDoom' })
	return true
}
/** An enemy defeated in Innsmouth: Suspects, the Jail, Winged One. Returns true if it was dealt with here. */
function elinaDefeated(g: Game, i: Investigator, en: Enemy): boolean {
	const e = g.elina!
	if (isSuspect(en.code)) {
		g.enemies = g.enemies.filter((x) => x !== en)
		g.victory.push(en.code)
		seeLeads(g, [en.code])
		if (en.code === e.kidnapper) {
			say(g, `${nameOf(en.code)}, the kidnapper, is subdued (victory display).`)
			later(g, { k: 'elinaCheckAct' })
			return true
		}
		// the agenda — Forced: if you defeat a Suspect other than the kidnapper, take control of each clue on it
		const n = en.clues ?? 0
		i.clues += n
		const line = `${nameOf(en.code)} is out for blood.`
		if (!e.notes.includes(line)) e.notes.push(line, `#${LEAD_KEY[en.code]}_out_for_blood`)
		say(g, `${nameOf(en.code)} is defeated${n ? `; ${i.name} takes the ${n} clue${n > 1 ? 's' : ''} on them` : ''}. ${line}`)
		return true
	}
	// Innsmouth Jail: when you defeat an enemy there, shuffle it into the Leads deck instead of discarding it
	if (loc(g, en.loc)?.code === ELINA.jail && !ENC[en.code]?.victory && !PCARDS[en.code] && intoLeads(g, en.code)) {
		g.enemies = g.enemies.filter((x) => x !== en)
		say(g, `${nameOf(en.code)} is locked up — and shuffled into the Leads deck.`)
		return true
	}
	return false
}
/** Winged One takes 1 fewer damage except from Ranged, Firearm or Spell cards (to a minimum of 1). */
function wingedSoak(g: Game, en: Enemy, n: number, src?: string) {
	if (en.code !== ELINA.winged || n <= 1) return n
	if (src && ['ranged', 'firearm', 'spell'].some((t) => hasTrait(src, t))) return n
	return n - 1
}
function elinaEnemyDrawn(g: Game, i: Investigator, code: string) {
	// Priest / Initiate of Dagon — Spawn: any empty location
	if (code === ELINA.priest || code === ELINA.initiate) {
		const empty = emptyLocs(g)
		if (!empty.length) {
			g.encDiscard.push(code)
			return say(g, `${nameOf(code)} finds nowhere to lurk and is discarded.`)
		}
		if (empty.length === 1) return void elinaSpawn(g, code, empty[0].id)
		g.prompt = {
			kind: 'choose', inv: i.idx, title: `${nameOf(code)} spawns at any empty location: choose one`,
			options: empty.map((l) => ({ id: l.id, label: l.revealed ? nameOf(l.code) : ((card(l.code) as { backName?: string }).backName ?? nameOf(l.code)), code: l.code, back: !l.revealed })),
			then: 'elinaSpawnAt', data: code,
		}
		return
	}
	// Innsmouth Troublemaker — Spawn: the location with the most clues
	if (code === ELINA.troublemaker) {
		const most = Math.max(...g.locs.map((l) => l.clues))
		const at = heathNearest(g, i.loc, g.locs.filter((l) => l.clues === most).map((l) => l.id))
		return void elinaSpawn(g, code, at)
	}
	spawnEngaged(g, code, i)
}
function elinaSpawn(g: Game, code: string, at: string) {
	const en: Enemy = { uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at, keys: [] }
	g.enemies.push(en)
	say(g, `${nameOf(code)} spawns at ${nameOf(loc(g, at)!.code)}.`)
	engageAll(g)
	return en
}
/** Thomas Dawson: after an enemy attacks an investigator at his location, exhaust him: that investigator draws 1. */
function dawsonReacts(g: Game, i: Investigator) {
	for (const x of active(g)) {
		const d = x.play.find((c) => c.code === ELINA.dawson && !c.exhausted)
		if (!d || x.loc !== i.loc) continue
		d.exhausted = true
		say(g, `Thomas Dawson: “Watch it!” — ${i.name} draws 1 card.`)
		later(g, { k: 'draw', inv: i.idx, n: 1 })
		return
	}
}
/** Place doom on the enemy nearest to an investigator (the cultist token). */
function doomNearest(g: Game, i: Investigator, n: number) {
	const ens = g.enemies.filter((x) => x.loc)
	if (!ens.length) return say(g, 'There is no enemy to place doom on.')
	const d = i.loc ? distances(g, i.loc) : {}
	const en = [...ens].sort((a, b) => (d[a.loc!] ?? 99) - (d[b.loc!] ?? 99))[0]
	en.doom += n
	say(g, `${n} doom is placed on ${nameOf(en.code)}.`)
	later(g, { k: 'checkDoom' })
}

// ---------------------------------------------------------------- chaos tokens
function elinaToken(g: Game, tok: string, hard: boolean): { v: number; note: string; auto?: boolean } {
	switch (tok) {
		case 'skull':
			return { v: -(g.agenda.stage + (hard ? 1 : 0)), note: `-X: X is ${hard ? '1 more than ' : ''}the current agenda number.` }
		case 'cultist':
			return { v: -2, note: hard ? 'Place 1 doom on the nearest enemy (2 doom if you fail).' : 'If you fail, place 1 doom on the nearest enemy.' }
		case 'tablet':
			return { v: -3, note: hard ? 'Take 1 horror (and 1 damage too if you fail).' : 'If you fail, take 1 horror.' }
		case 'elder_thing':
			return { v: -4, note: hard ? 'Place 1 of your clues on your location (2 if you fail).' : 'If you fail, place 1 of your clues on your location.' }
	}
	return { v: 0, note: '' }
}
function elinaTokenAfter(g: Game, tok: string, success: boolean, hard: boolean, i: Investigator): Step[] {
	if (tok === 'cultist' && (hard || !success)) return [{ k: 'elinaDoomNearest', inv: i.idx, n: hard && !success ? 2 : 1 }]
	if (tok === 'tablet' && (hard || !success)) return [{ k: 'tokenDamage', inv: i.idx, hor: 1, dmg: hard && !success ? 1 : 0 }]
	if (tok === 'elder_thing' && (hard || !success)) return [{ k: 'elinaDropClues', inv: i.idx, n: hard && !success ? 2 : 1 }]
	return []
}

// ---------------------------------------------------------------- encounter cards
function elinaTreachery(g: Game, i: Investigator, code: string, surge: () => void): boolean {
	const e = g.elina!
	const l = loc(g, i.loc)
	const name = nameOf(code)
	switch (code) {
		case ELINA.fog:
			now(g, testStep(g, i, 'w', 3, 'treachery', name, { onWin: [{ k: 'elinaEither', inv: i.idx, code, both: false }], onFail: [{ k: 'elinaEither', inv: i.idx, code, both: true }] }))
			return true
		case ELINA.furtive:
			now(g, testStep(g, i, 'i', 3, 'treachery', name, { onWin: [{ k: 'elinaEither', inv: i.idx, code, both: false }], onFail: [{ k: 'elinaEither', inv: i.idx, code, both: true }] }))
			return true
		case ELINA.look:
			i.threat.push(threatCard(g, code, i.idx))
			say(g, `${i.name} catches their reflection: the Innsmouth Look.`)
			now(g, { k: 'checkDefeat' })
			return true
		case ELINA.cryptChill:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 4, 'treachery', name, { onFail: [{ k: 'rockCryptChill', inv: i.idx }] }))
			return true
		case ELINA.obscuring:
			if (!l || e.attached.some((a) => a.code === code && a.loc === l.id)) {
				g.encDiscard.push(code)
				return true
			}
			e.attached.push({ uid: g.uid++, code, loc: l.id })
			say(g, `Obscuring Fog settles over ${nameOf(l.code)} (+2 shroud).`)
			return true
		case ELINA.locked: {
			const free = g.locs.filter((x) => !e.attached.some((a) => a.code === code && a.loc === x.id))
			if (!free.length) {
				g.encDiscard.push(code)
				return true
			}
			const most = Math.max(...free.map((x) => x.clues))
			const at = heathNearest(g, i.loc, free.filter((x) => x.clues === most).map((x) => x.id))
			e.attached.push({ uid: g.uid++, code, loc: at })
			say(g, `A door slams shut and locks: ${nameOf(loc(g, at)!.code)} cannot be investigated.`)
			return true
		}
		case ELINA.wings:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'a', 4, 'treachery', name, { onFail: [{ k: 'damage', inv: i.idx, dmg: 1, hor: 1, direct: false, src: name }, { k: 'elinaWings', inv: i.idx }] }))
			return true
		case ELINA.hunting:
			g.encDiscard.push(code)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Hunting Shadow (Peril): you must either',
				options: [
					{ id: 'clue', label: 'Spend 1 clue', disabled: i.clues < 1 },
					{ id: 'damage', label: 'Take 2 damage' },
				],
				then: 'nightHunting',
			}
			return true
		case ELINA.falseLead:
			g.encDiscard.push(code)
			if (!i.clues) {
				surge()
				return true
			}
			now(g, testStep(g, i, 'i', 4, 'treachery', name, { onFail: [{ k: 'elinaFalseLead', inv: i.idx }] }))
			return true
	}
	return false
}

// ---------------------------------------------------------------- agenda, act, the accusation
function elinaAgenda(g: Game) {
	const e = g.elina!
	const a = agendaCard(g)
	g.agenda.doom = 0
	for (const en of g.enemies) en.doom = 0
	for (const l of g.locs) l.doom = 0
	for (const i of g.invs) for (const c of [...i.play, ...i.threat]) c.doom = 0
	say(g, `The agenda advances: ${a.backName}.`)
	if (g.agenda.stage === 1) {
		notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: 'The townsfolk have caught on to you. The Winged One and both Hunting Nightgaunts are shuffled into the encounter deck, with the discard pile.' })
		for (const c of [ELINA.winged, ELINA.nightgaunt, ELINA.nightgaunt]) take(g.setAside, c)
		g.encDeck = shuffle([...g.encDeck, ...g.encDiscard, ELINA.winged, ELINA.nightgaunt, ELINA.nightgaunt], rng(g))
		g.encDiscard = []
		g.agenda.stage = 2
		if (e.memories.includes('a decision to stick together')) {
			notice(g, { kind: 'notice', style: 'story', title: 'A decision to stick together', code: ELINA.dawson, text: 'After several days of investigation, you meet up with Agent Dawson. He shows you a figurine of emerald stone depicting some sort of aquatic monstrosity, a piece of heart-shaped amber embedded in its center. “I’m glad I roped you in on this case,” Dawson says. “It’s looking less and less like mob work with each passing hour. Let’s stick together from here on out.”' })
			const opts = active(g)
			if (opts.length === 1) later(g, { k: 'elinaDawson', inv: opts[0].idx, choice: String(opts[0].idx) })
			else if (opts.length) later(g, { k: 'elinaAsk', p: { kind: 'choose', inv: g.lead, title: 'Thomas Dawson joins you: who takes control of him? (He does not take up an ally slot.)', options: opts.map((x) => ({ id: String(x.idx), label: x.name, code: x.code })), then: 'elinaDawson' } })
		}
		return
	}
	// Growing Suspicion / Frantic Pursuit: Driven Out (→R1)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: strip(a.backFlavor) })
	later(g, { k: 'end', res: 'R1' })
}
/** The Search for Agent Harper — Objective: you may advance at the end of any round (the accusation). */
function elinaAccuse(g: Game, inv: number) {
	const e = g.elina!
	const a = actCard(g)
	say(g, 'The act advances: The Accusation.')
	notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: strip(a.backFlavor) })
	notice(g, { kind: 'notice', style: 'story', title: 'The Accusation', code: ELINA.finding, text: strip(GUIDE.the_vanishing_of_elina_harper?.story.accusation_story?.text) })
	const sus = SUSPECTS.filter((c) => !g.victory.includes(c) && !g.enemies.some((x) => x.code === c))
	later(g, {
		k: 'elinaAsk',
		p: {
			kind: 'choose', inv, title: 'The Accusation: who kidnapped Agent Harper?',
			text: 'Not a Suspect in play or in the victory display. Those marked “ruled out” have turned up in the Leads deck.',
			options: sus.map((c) => ({ id: c, label: `${nameOf(c)}${e.seen.includes(c) ? ' (ruled out)' : ''}`, code: c })),
			then: 'elinaAccuseSuspect',
		},
	})
}
function elinaReveal(g: Game, inv: number, suspect: string, hideout: string) {
	const e = g.elina!
	const correct = Number(suspect === e.kidnapper) + Number(hideout === e.hideout)
	e.accused = { suspect, hideout, correct }
	e.notes.push(`You accused ${nameOf(suspect)}, at ${nameOf(hideout)}.`, `The kidnapper was ${nameOf(e.kidnapper)}, at ${nameOf(e.hideout)}.`, `#kidnapper:${LEAD_KEY[e.kidnapper]}`, `#hideout:${LEAD_KEY[e.hideout]}`)
	say(g, `The accusation: ${nameOf(suspect)} at ${nameOf(hideout)}. The truth: ${nameOf(e.kidnapper)} at ${nameOf(e.hideout)}.`)
	notice(g, { kind: 'notice', style: 'card', title: `The kidnapper: ${nameOf(e.kidnapper)}`, code: e.kidnapper, text: suspect === e.kidnapper ? 'You were right about who.' : `Not ${nameOf(suspect)}.` })
	notice(g, { kind: 'notice', style: 'location', title: `The hideout: ${nameOf(e.hideout)}`, code: e.hideout, text: hideout === e.hideout ? 'You were right about where.' : `Not ${nameOf(hideout)}.` })
	if (!correct) {
		notice(g, { kind: 'notice', style: 'story', title: 'The wrong track', code: ELINA.finding, text: 'Neither the Suspect nor the Hideout match your accusation. The investigators are on the wrong track and must resign immediately.' })
		for (const i of active(g)) i.resigned = true
		g.steps = []
		return later(g, { k: 'end', res: 'no_resolution' })
	}
	if (correct === 1) {
		notice(g, { kind: 'notice', style: 'card', title: 'An Angry Mob', code: ELINA.mob, text: 'Your accusation is partially correct. You may proceed, but your careless investigation has angered the citizens of Innsmouth: an Angry Mob gathers in Innsmouth Square.' })
		take(g.setAside, ELINA.mob)
		const sq = g.locs.find((l) => l.code === ELINA.square)
		if (sq) elinaSpawn(g, ELINA.mob, sq.id)
	} else notice(g, { kind: 'notice', style: 'story', title: 'You were right', code: ELINA.finding, text: 'Your accusation is correct. The investigators may proceed.' })
	// the final act and agenda
	g.act.stage = 2
	g.agenda.stage = 3
	g.agenda.doom = 0
	const l = hideoutOut(g, e.hideout, players(g))
	e.elinaAt = l.id
	take(g.setAside, ELINA.harper)
	e.leads = []
	e.leadsGone = true
	const k = elinaSpawn(g, e.kidnapper, l.id)
	k.clues = 0
	const ac = actCard(g)
	notice(g, { kind: 'notice', style: 'act', title: ac.name, code: ac.code, text: strip(ac.text) })
	say(g, `Agent Harper is held at ${nameOf(e.hideout)}, guarded by ${nameOf(e.kidnapper)}. The Leads deck is removed from the game.`)
	void inv
}
/** The Rescue — Objective: the kidnapper in the victory display, or no clues on Elina Harper's location (both, with 2+ investigators). */
export function rescueProgress(g: Game) {
	const e = g.elina
	const l = loc(g, e?.elinaAt ?? null)
	return { caught: !!e && g.victory.includes(e.kidnapper), freed: !!l && l.clues === 0, both: players(g) >= 2 }
}
function elinaCheckAct(g: Game) {
	if (g.act.stage !== 2 || g.over) return
	const p = rescueProgress(g)
	const done = p.both ? p.caught && p.freed : p.caught || p.freed
	if (!done) return
	const a = actCard(g)
	say(g, 'The act advances: Found Her!')
	notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: strip(a.backFlavor) })
	g.steps = []
	later(g, { k: 'end', res: KIDNAPPER_RES[g.elina!.kidnapper] })
}
function elinaRoundEnds(g: Game) {
	const e = g.elina!
	e.used = e.used.filter((u) => !u.endsWith('@round'))
	// Priest / Initiate of Dagon — Forced: at the end of the round, if it is ready and has no doom, place 1 doom on it
	let doom = false
	for (const en of g.enemies)
		if ((en.code === ELINA.priest || en.code === ELINA.initiate) && !en.exhausted && !en.doom && en.loc) {
			en.doom = 1
			doom = true
			say(g, `${nameOf(en.code)} chants: 1 doom on it.`)
		}
	// Fog over Innsmouth / Furtive Locals — Forced: at the end of the round, discard 1 copy from play
	if (e.fog) {
		e.fog--
		g.encDiscard.push(ELINA.fog)
		say(g, 'One Fog over Innsmouth lifts.')
	}
	if (e.furtive) {
		e.furtive--
		g.encDiscard.push(ELINA.furtive)
		say(g, 'One Furtive Locals is discarded: the locals talk a little more freely.')
	}
	if (doom) now(g, { k: 'checkDoom' })
	// The Search for Agent Harper — Objective: you may advance at the end of any round
	if (g.act.stage === 1 && !g.over && active(g).length)
		later(g, {
			k: 'elinaAsk',
			p: {
				kind: 'choose', inv: active(g).find((i) => i.idx === g.lead)?.idx ?? active(g)[0].idx, title: 'The round ends. Make the accusation now?',
				text: `${SUSPECTS.filter((c) => !ruledOut(g, c)).length} Suspect${SUSPECTS.filter((c) => !ruledOut(g, c)).length === 1 ? '' : 's'} and ${HIDEOUTS.filter((c) => !ruledOut(g, c)).length} Hideout${HIDEOUTS.filter((c) => !ruledOut(g, c)).length === 1 ? '' : 's'} not yet ruled out. You get one chance: advance when you believe you know who took Agent Harper and where. Growing Suspicion (agenda 2) ends the search.`,
				options: [{ id: 'yes', label: 'Make the accusation', code: ELINA.acts[0] }],
				then: 'elinaAccuseNow', optional: true,
			},
		})
}
function elinaEnding(g: Game, res: string) {
	const e = g.elina!
	const log: string[] = [...e.notes]
	const chain: string[] = []
	if (res === 'no_resolution') {
		chain.push('no_resolution')
		res = 'R1'
	}
	chain.push(res)
	if (res === 'R1') log.push('The mission failed.', '#mission_failed')
	else log.push('The mission was successful.', '#mission_succeeded')
	g.over = { resolution: res, xp: 0, trauma: {}, bonusXp: 0, log, chain }
	g.prompt = null
	g.steps = []
	return res
}

// ---------------------------------------------------------------- the scenario's steps
function elinaStep(g: Game, s: Step) {
	const e = g.elina!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	switch (s.k) {
		case 'elinaAsk':
			if (s.p.kind === 'choose' && !s.p.options.length) return
			g.prompt = s.p
			return
		case 'elinaRoundEnds':
			return elinaRoundEnds(g)
		case 'elinaEnemyEnds':
			for (const uid of e.massive) {
				const en = enemy(g, uid)
				if (en) en.exhausted = true
			}
			e.massive = []
			return
		case 'elinaCheckAct':
			return elinaCheckAct(g)
		case 'elinaLeads': {
			if (s.choice === 'skip' || !i) return
			const x = Math.min(Number(s.choice), leadsMax(g))
			if (x < 1 || !canSearchLeads(g)) return
			e.used.push('leads@round')
			groupSpend(g, i, x * players(g))
			const shown = e.leads.slice(0, x)
			seeLeads(g, shown)
			say(g, `The investigators spend ${x * players(g)} clue${x * players(g) > 1 ? 's' : ''} and follow up ${x} lead${x > 1 ? 's' : ''}: ${shown.map(nameOf).join(', ')}.`)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'The Search for Agent Harper: draw 1 of these leads',
				text: 'A Suspect comes into play aloof at their location, with 1 clue per investigator to parley out of them. A Hideout comes into play. Anything else is resolved as an encounter card. The others go back into the Leads deck with the top card of the encounter deck. Every Suspect and Hideout you see here is ruled out.',
				options: shown.map((c) => ({ id: c, label: nameOf(c), code: c })),
				then: 'elinaLeadDrawn',
			}
			return
		}
		case 'elinaLeadDrawn': {
			const code = s.choice as string
			take(e.leads, code)
			ensureEnc(g)
			const top = g.encDeck.shift()
			if (top) e.leads.push(top)
			e.leads = shuffle(e.leads, rng(g))
			return drawLead(g, i!, code)
		}
		case 'elinaParleyClue':
			if (i) parleyClue(g, i, s.enemy)
			return
		case 'elinaBrianPick': {
			if (!i) return
			const chosen = s.data as number[]
			const total = chosen.reduce((n, uid) => n + skillIconCount(i.hand.find((c) => c.uid === uid)?.code ?? ''), 0)
			if (total >= 3) {
				for (const uid of chosen) {
					const c = i.hand.find((x) => x.uid === uid)
					if (c) discardFromHand(g, i, c)
				}
				return parleyClue(g, i, s.enemy)
			}
			const left = i.hand.filter((c) => !chosen.includes(c.uid) && skillIconCount(c.code) > 0)
			if (!left.length) return say(g, 'Brian Burnham isn’t impressed.')
			g.prompt = {
				kind: 'choose', inv: i.idx, title: `Brian Burnham wants out: discard cards with 3 skill icons in total (${total} so far)`,
				options: left.map((c) => ({ id: String(c.uid), label: `${nameOf(c.code)} (${skillIconCount(c.code)} icon${skillIconCount(c.code) === 1 ? '' : 's'})`, code: c.code })),
				then: 'elinaBrianAdd', data: { enemy: s.enemy, chosen },
			}
			return
		}
		case 'elinaBrianAdd':
			return now(g, { k: 'elinaBrianPick', inv: s.inv, enemy: s.data.enemy, data: [...s.data.chosen, Number(s.choice)] })
		case 'elinaGilman': {
			const [d, h] = (s.choice as string).split('-').map(Number)
			const dd = Math.min(d, i!.damage)
			const hh = Math.min(h, i!.horror)
			i!.damage -= dd
			i!.horror -= hh
			return say(g, `${i!.name} rests at the Gilman House: heals ${[dd && `${dd} damage`, hh && `${hh} horror`].filter(Boolean).join(' and ') || 'nothing'}.`)
		}
		case 'elinaGrocery': {
			if (s.choice !== 'skip') {
				const at = i!.deck.findIndex((c) => c.uid === Number(s.choice))
				if (at >= 0) {
					const [c] = i!.deck.splice(at, 1)
					i!.hand.push(c)
					say(g, `${i!.name} buys ${nameOf(c.code)} at the First National Grocery.`)
				}
			}
			i!.deck = shuffle(i!.deck, rng(g))
			return
		}
		case 'elinaLockedTest':
			return now(g, testStep(g, i!, s.choice as Skill, 4, 'other', 'Locked Door', { onWin: [{ k: 'elinaUnlock', uid: s.data }] }))
		case 'elinaUnlock': {
			const a = e.attached.find((x) => x.uid === s.uid)
			if (!a) return
			e.attached = e.attached.filter((x) => x !== a)
			g.encDiscard.push(a.code)
			return say(g, 'The Locked Door gives way.')
		}
		case 'elinaSpawnAt':
			return void elinaSpawn(g, s.data, s.choice)
		case 'elinaHarbour': {
			if (e.used.includes('harbour@round') || !e.leads.length || e.leadsGone) return
			e.used.push('harbour@round')
			const top = e.leads[0]
			seeLeads(g, [top])
			e.leads = shuffle(e.leads, rng(g))
			say(g, `At the harbour, a dockworker lets something slip: the top lead was ${nameOf(top)}. The Leads deck is shuffled.`)
			notice(g, { kind: 'notice', style: 'card', title: `Innsmouth Harbour: ${nameOf(top)}`, code: top, text: isSuspect(top) || isHideout(top) ? 'Ruled out — it is in the Leads deck, so it can’t be the answer.' : 'An encounter card, waiting in the Leads deck.' })
			return
		}
		case 'elinaWater': {
			if (!i) return
			if (e.leadsGone) return drawEncounter(g, i)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'The House on Water Street: the top card of the encounter deck…',
				options: [
					{ id: 'draw', label: 'Draw it' },
					{ id: 'leads', label: 'Shuffle it into the Leads deck' },
				],
				then: 'elinaWaterPick',
			}
			return
		}
		case 'elinaWaterPick':
			if (s.choice === 'draw') return drawEncounter(g, i!)
			ensureEnc(g)
			{
				const top = g.encDeck.shift()
				if (top) intoLeads(g, top)
			}
			return say(g, 'The top card of the encounter deck is shuffled into the Leads deck.')
		case 'elinaBookshop': {
			ensureEnc(g)
			const top = g.encDeck.shift()
			if (top && intoLeads(g, top)) say(g, 'The Little Bookshop: the top card of the encounter deck is shuffled into the Leads deck.')
			return
		}
		case 'elinaSlums': {
			const l = loc(g, s.loc)
			if (!l) return
			l.doom++
			say(g, 'Shoreward Slums: 1 doom is placed on it.')
			return now(g, { k: 'checkDoom' })
		}
		case 'elinaDoomNearest':
			return doomNearest(g, i!, s.n)
		case 'elinaDropClues': {
			const l = loc(g, i!.loc)
			const k = Math.min(s.n, i!.clues)
			if (!l || !k) return
			i!.clues -= k
			l.clues += k
			return say(g, `${i!.name} places ${k} clue${k > 1 ? 's' : ''} on their location.`)
		}
		case 'elinaFalseLead': {
			const l = loc(g, i!.loc)
			const k = Math.min(i!.clues, g.test?.by ?? 1)
			if (!l || !k) return
			i!.clues -= k
			l.clues += k
			return say(g, `False Lead: ${i!.name} places ${k} clue${k > 1 ? 's' : ''} on their location.`)
		}
		case 'elinaEither': {
			// Fog over Innsmouth (1 horror) / Furtive Locals (1 damage): either that, or into play next to the agenda; fail: both
			const fog = s.code === ELINA.fog
			if (s.both) {
				elinaIntoPlay(g, s.code)
				return now(g, { k: 'damage', inv: i!.idx, dmg: fog ? 0 : 1, hor: fog ? 1 : 0, direct: false, src: nameOf(s.code) })
			}
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: `${nameOf(s.code)}: either`,
				options: [
					{ id: 'hurt', label: fog ? 'Take 1 horror' : 'Take 1 damage' },
					{ id: 'play', label: fog ? 'Put it into play next to the agenda (+1 shroud everywhere)' : 'Put it into play next to the agenda (no one can parley)', code: s.code },
				],
				then: 'elinaEitherPick', data: s.code,
			}
			return
		}
		case 'elinaEitherPick': {
			const fog = s.data === ELINA.fog
			if (s.choice === 'play') return elinaIntoPlay(g, s.data)
			g.encDiscard.push(s.data)
			return now(g, { k: 'damage', inv: i!.idx, dmg: fog ? 0 : 1, hor: fog ? 1 : 0, direct: false, src: nameOf(s.data) })
		}
		case 'elinaWings': {
			// On Wings of Darkness: disengage from each non-Nightgaunt enemy and move to a Central location
			if (!i || isOut(i)) return
			for (const en of g.enemies) if (en.engaged === i.idx && !hasTrait(en.code, 'nightgaunt')) en.engaged = null
			const sq = g.locs.find((l) => l.code === ELINA.square)
			if (sq && i.loc !== sq.id) {
				say(g, `Something on black wings carries ${i.name} off and drops them in Innsmouth Square.`)
				moveTo(g, i, sq.id)
			}
			return
		}
		case 'elinaDawson': {
			const x = g.invs[Number(s.choice)]
			if (!x) return
			take(g.setAside, ELINA.dawson)
			x.play.push(inPlay(g, { uid: g.uid++, code: ELINA.dawson }, x.idx))
			return say(g, `Thomas Dawson sticks with ${x.name} (+1 willpower, +1 combat; no ally slot).`)
		}
		case 'elinaAccuseNow':
			if (s.choice !== 'yes') return say(g, 'The investigators keep digging.')
			return elinaAccuse(g, s.inv)
		case 'elinaAccuseSuspect': {
			const hid = HIDEOUTS.filter((c) => !g.locs.some((l) => l.code === c))
			g.prompt = {
				kind: 'choose', inv: s.inv, title: `The Accusation: ${nameOf(s.choice)} — and where is Agent Harper held?`,
				text: 'Not a Hideout in play. Those marked “ruled out” have turned up in the Leads deck.',
				options: hid.map((c) => ({ id: c, label: `${nameOf(c)}${e.seen.includes(c) ? ' (ruled out)' : ''}`, code: c })),
				then: 'elinaAccuseHideout', data: s.choice,
			}
			return
		}
		case 'elinaAccuseHideout':
			return elinaReveal(g, s.inv, s.data, s.choice)
	}
}
function elinaIntoPlay(g: Game, code: string) {
	const e = g.elina!
	if (code === ELINA.fog) {
		e.fog++
		say(g, 'Fog over Innsmouth rolls in next to the agenda: each location gets +1 shroud.')
	} else {
		e.furtive++
		say(g, 'Furtive Locals: the town clams up — investigators cannot parley.')
	}
}

// ================================================================ In Too Deep (The Innsmouth Conspiracy, Scenario III)
// The tide is rising over Innsmouth. Fifteen streets in a 5×3 grid (adjacent = connected), 24 barriers between them
// (the guide's diagram), the Railroad Station far to the west. Parley at the locations to clear barriers, gather keys
// to read Flashbacks V–VIII, and resign at the station before the sea takes the town.
export const DEEP = {
	scenario: '07123',
	agendas: ['07124', '07125', '07126', '07127'],
	acts: ['07128'],
	order: '07129',
	sawbone: '07130',
	slums: '07131',
	water: '07132',
	jail: '07133',
	green: '07134',
	bookshop: '07135',
	bridge: '07136',
	grocery: '07137',
	harbour: '07138',
	square: '07139',
	gilman: '07140',
	refinery: '07141',
	station: '07142',
	coastline: '07143',
	shoggoth: '07144',
	ravager: '07145',
	emerging: '07146',
	invasion: '07147',
	pulled: '07148',
	inundated: '07149',
	joe: '07150',
	teachings: '07151',
	tidal: '07100',
	syzygy: '07101',
	mob: '07062b',
	troublemaker: '07105',
	look: '07106',
	furtive: '07107',
}
/** The guide's Location Placement (x = west → east, y = north → south). */
export const DEEP_AT: [string, number, number][] = [
	[DEEP.station, 0, 0], [DEEP.order, 1, 0], [DEEP.green, 2, 0], [DEEP.refinery, 3, 0], [DEEP.water, 4, 0],
	[DEEP.bookshop, 0, 1], [DEEP.grocery, 1, 1], [DEEP.square, 2, 1], [DEEP.bridge, 3, 1], [DEEP.harbour, 4, 1],
	[DEEP.sawbone, 0, 2], [DEEP.gilman, 1, 2], [DEEP.jail, 2, 2], [DEEP.slums, 3, 2], [DEEP.coastline, 4, 2],
]
/** The guide's 24 barriers: [x, y, x2, y2, count]. */
const DEEP_BARRIERS: [number, number, number, number, number][] = [
	[0, 0, 1, 0, 4], [0, 0, 0, 1, 1], [1, 0, 2, 0, 1], [2, 0, 3, 0, 3], [3, 0, 4, 0, 1],
	[0, 1, 1, 1, 2], [1, 1, 2, 1, 2], [2, 1, 3, 1, 2], [3, 1, 4, 1, 1],
	[0, 2, 1, 2, 1], [1, 2, 2, 2, 3], [2, 2, 3, 2, 1], [3, 2, 4, 2, 2],
]
/** The Suspects come into play at these locations when they are out for blood. */
const DEEP_SUSPECT_HOME: Record<string, string> = {
	'07078': DEEP.grocery,
	'07081': DEEP.gilman,
	'07080': DEEP.bookshop,
	'07079': DEEP.refinery,
	'07077': DEEP.bridge,
	'07076': DEEP.harbour,
}
const SUSPECT_BY_KEY: Record<string, string> = { burnham: '07078', gilman: '07081', little: '07080', marsh: '07079', allen: '07077', friendly: '07076' }
const HIDEOUT_BY_KEY: Record<string, string> = { innsmouth_jail: DEEP.jail, shoreward_slums: DEEP.slums, sawbone_alley: DEEP.sawbone, house_on_water_street: DEEP.water, order_of_dagon: DEEP.order, new_church_green: DEEP.green }
const COASTAL = [DEEP.slums, DEEP.water, DEEP.bridge, DEEP.harbour, DEEP.refinery, DEEP.coastline]
const MIDTOWN = [DEEP.order, DEEP.slums, DEEP.jail, DEEP.green, DEEP.bridge, DEEP.grocery, DEEP.square, DEEP.gilman, DEEP.refinery]
const KEYED = [DEEP.order, DEEP.slums, DEEP.water, DEEP.green, DEEP.gilman]
export const TEACHINGS = [
	{ id: 'curse', label: 'Remove all curse tokens from the chaos bag' },
	{ id: 'flood', label: 'Remove a flood token from a location (lower its flood level)' },
	{ id: 'defeat', label: 'Defeat a non-Elite enemy at your location' },
]
export const isDeep = (g: Game) => g.scenario === 'in_too_deep'

/** Barriers between two locations. */
export const barriersBetween = (g: Game, a: string, b: string) => g.deep?.barriers[edgeKey(a, b)] ?? 0
/** Can an investigator move from a to b (no barrier between them)? */
export const deepOpen = (g: Game, a: string, b: string) => !g.deep || barriersBetween(g, a, b) === 0
const atLoc = (g: Game, code: string) => g.locs.find((l) => l.code === code)
function addBarrier(g: Game, a: string, b: string): boolean {
	const d = g.deep!
	// Desolate Coastline: card effects cannot place barriers between it and connecting locations
	if ([a, b].some((id) => loc(g, id)?.code === DEEP.coastline)) return false
	const k = edgeKey(a, b)
	d.barriers[k] = (d.barriers[k] ?? 0) + 1
	say(g, `A barrier goes up between ${deepName(g, a)} and ${deepName(g, b)}.`)
	return true
}
function removeBarrier(g: Game, k: string) {
	const d = g.deep!
	if (!d.barriers[k]) return
	d.barriers[k]--
	if (!d.barriers[k]) delete d.barriers[k]
	const [a, b] = k.split('|')
	say(g, `A barrier between ${deepName(g, a)} and ${deepName(g, b)} is cleared.`)
}
const deepName = (g: Game, id: string) => {
	const l = loc(g, id)
	if (!l) return '?'
	return l.revealed ? nameOf(l.code) : ((card(l.code) as { backName?: string }).backName ?? nameOf(l.code))
}
/** The edges around a location that have barriers. */
const barrierEdges = (g: Game, id: string) => connected(g, id).filter((n) => barriersBetween(g, id, n) > 0).map((n) => edgeKey(id, n))
export const barriersAround = (g: Game, id: string) => connected(g, id).reduce((n, x) => n + barriersBetween(g, id, x), 0)
/** The connecting location to the east (the same row). */
const eastOf = (g: Game, id: string) => {
	const l = loc(g, id)
	return l ? locAt(g, l.x + 1, l.y) : undefined
}
const westOf = (g: Game, id: string) => {
	const l = loc(g, id)
	return l ? locAt(g, l.x - 1, l.y) : undefined
}
/** Shortest paths with barriers blocking (or not). */
function deepDistances(g: Game, from: string, open: boolean): Record<string, number> {
	const d: Record<string, number> = { [from]: 0 }
	const q = [from]
	while (q.length) {
		const cur = q.shift()!
		for (const n of connected(g, cur)) if (d[n] == null && (!open || barriersBetween(g, cur, n) === 0)) (d[n] = d[cur] + 1), q.push(n)
	}
	return d
}
const keysHeld = (g: Game) => g.invs.reduce((n, i) => n + i.keys.length, 0)

function setupDeep(g: Game, s: Setup) {
	const flags = s.tic?.flags ?? []
	const d: DeepState = {
		barriers: {},
		used: [],
		flashbacks: [],
		furtive: 0,
		stalled: [],
		massive: [],
		memories: [...(s.tic?.memories ?? [])],
		notes: [],
		added: [],
		removed: [],
		teachings: flags.filter((f) => f.startsWith('teachings:')).map((f) => f.slice(10)),
		adds: [],
		keysRead: [],
	}
	g.deep = d
	// tokens added to the bag earlier in the campaign (Flashback VII's +1)
	for (const t of s.tic?.added ?? []) g.bag.push(t)
	for (const [code, x, y] of DEEP_AT) addLoc(g, code, x, y)
	for (const [x, y, x2, y2, n] of DEEP_BARRIERS) d.barriers[edgeKey(locAt(g, x, y)!.id, locAt(g, x2, y2)!.id)] = n
	const coast = atLoc(g, DEEP.coastline)!
	for (const i of g.invs) i.loc = coast.id
	// keys: the black key on the circled hideout (if any), the other six facedown
	const hid = flags.find((f) => f.startsWith('hideout:'))
	const black = hid ? atLoc(g, HIDEOUT_BY_KEY[hid.slice(8)]) : undefined
	g.keysAside = { up: [], down: shuffle<Key>(['red', 'blue', 'green', 'yellow', 'purple', 'white', ...(black ? [] : (['black'] as Key[]))], rng(g)) }
	if (black) {
		black.keys.push('black')
		black.hiddenKeys.push('black')
	}
	// floods
	for (const c of [DEEP.water, DEEP.harbour, DEEP.coastline]) atLoc(g, c)!.flood = 1
	g.setAside = [DEEP.ravager, DEEP.ravager, '01181', '01181', DEEP.joe, DEEP.teachings, DEEP.shoggoth, DEEP.mob]
	const enc: string[] = []
	for (const c of Object.values(ENC)) {
		if (!['in_too_deep', 'creatures_of_the_deep', 'rising_tide', 'syzygy', 'the_locals', 'agents_of_cthulhu'].includes(c.set)) continue
		if (!['enemy', 'treachery'].includes(c.type) || [DEEP.ravager, DEEP.shoggoth, '01181'].includes(c.code)) continue
		for (let k = 0; k < c.qty; k++) enc.push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	g.invs.forEach((i, k) => {
		const t = s.trauma?.[k]
		if (t) {
			i.damage = t.physical ?? 0
			i.horror = t.mental ?? 0
		}
		drawOpening(g, i)
	})
	coast.revealed = true
	coast.clues = clueValue(g, coast.code)
	say(g, 'The sea rises steadily as you make your way along the coast toward Innsmouth.')
	notice(g, { kind: 'notice', style: 'story', title: 'Barriers', code: DEEP.scenario, text: strip(GUIDE.in_too_deep?.story.barriers_rule?.text) + '\n\n' + (GUIDE.in_too_deep?.setup.find((x) => x.id === 'barriers_rule')?.bullets ?? []).map((b) => '• ' + strip(b)).join('\n') })
	if (black) notice(g, { kind: 'notice', style: 'location', title: 'The black key', code: black.code, text: `The black key waits at ${nameOf(black.code)}, where Agent Harper was held: information regarding the suspect who kidnapped her.` })
	// Suspects out for blood come into play (no clues on them)
	for (const f of flags.filter((f) => f.endsWith('_out_for_blood'))) {
		const code = SUSPECT_BY_KEY[f.replace('_out_for_blood', '')]
		const at = code && atLoc(g, DEEP_SUSPECT_HOME[code])
		if (!at) continue
		g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at.id, keys: [] })
		say(g, `${nameOf(code)} is out for blood, waiting at ${nameOf(at.code)}.`)
		notice(g, { kind: 'notice', style: 'card', title: `${nameOf(code)} is out for blood`, code, text: card(code).text })
	}
	g.steps = []
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'phase', p: 'investigation' })
}

// ---------------------------------------------------------------- location abilities
type LocAb = { what: string; label: string; action: boolean; code?: string; cost?: number }
export function deepLocAbilities(g: Game, i: Investigator, l: Location): LocAb[] {
	const d = g.deep!
	const out: LocAb[] = []
	const edges = barrierEdges(g, l.id)
	const parley = !d.furtive
	if (takeableKeys(g, i)) out.push({ what: 'keys', label: 'Take the key' + (l.keys.length > 1 ? 's' : ''), action: false })
	// the act: spend 1 per investigator + 1 clues, as a group: remove 1 barrier
	const need = players(g) + 1
	if (edges.length && active(g).reduce((n, x) => n + x.clues, 0) >= need) out.push({ what: 'actClear', label: `Through the Labyrinth: spend ${need} clues as a group to remove 1 barrier here`, action: false, code: DEEP.acts[0] })
	const clear = (what: string, label: string, action: boolean, ok = true, cost?: number) => {
		if (edges.length && parley && ok) out.push({ what, label: `Parley: ${label}`, action, cost })
	}
	switch (l.code) {
		case DEEP.order:
			clear('order', 'test Intellect (3) to remove 1 barrier', true, true, 2)
			break
		case DEEP.sawbone:
			clear('sawbone', `test Willpower (${players(g)}) to remove 1 barrier`, true)
			if (keysHeld(g) >= 7 && !d.flashbacks.includes('vii') && parley) out.push({ what: 'fb7', label: 'Parley: read Flashback VII (the investigators control 7 keys)', action: false })
			break
		case DEEP.slums:
			clear('slums', 'take 1 damage to remove 1 barrier', false)
			break
		case DEEP.water:
			clear('water', 'discard 1 card from your hand to remove 1 barrier', false, i.hand.length > 0)
			break
		case DEEP.jail:
			clear('jail', 'spend 3 resources to remove 1 barrier', true, i.resources >= 3)
			if (i.keys.includes('black') && !d.flashbacks.includes('viii') && parley) out.push({ what: 'fb8', label: 'Parley: read Flashback VIII (you control the black key)', action: false })
			break
		case DEEP.green:
			clear('green', 'remove 1 barrier (no clues here)', true, l.clues === 0)
			break
		case DEEP.bookshop:
			clear('bookshop', 'draw the top card of the encounter deck to remove 1 barrier', true, true, 2)
			if (keysHeld(g) >= 5 && !d.flashbacks.includes('vi') && parley) out.push({ what: 'fb6', label: 'Parley: read Flashback VI (the investigators control 5 or more keys)', action: false })
			break
		case DEEP.bridge:
			clear('bridge', 'add 2 curse tokens to the chaos bag to remove 1 barrier', true)
			break
		case DEEP.grocery:
			clear('grocery', 'test your lowest skill (2) to remove 1 barrier', true)
			break
		case DEEP.harbour:
			clear('harbour', 'remove 1 barrier', true, true, 2)
			break
		case DEEP.square:
			if (edges.length && parley && connected(g, l.id).length > 1) out.push({ what: 'square', label: 'Parley: move 1 barrier here to a different connecting location', action: true })
			if (keysHeld(g) >= 2 && !d.flashbacks.includes('v') && parley) out.push({ what: 'fb5', label: 'Parley: read Flashback V (the investigators control 2 or more keys)', action: false })
			break
		case DEEP.gilman:
			clear('gilman', 'test Combat or Agility (2) to remove 1 barrier', true)
			break
		case DEEP.refinery:
			if (i.keys.length) {
				const open = connected(g, l.id).filter((n) => deepOpen(g, l.id, n))
				if (open.length) out.push({ what: 'refineryMove', label: 'You control a key: move to a connecting location', action: false })
			}
			clear('refinery', 'discard an asset you control to remove 1 barrier', true, i.play.length > 0)
			break
		case DEEP.station:
			out.push({ what: 'resign', label: 'Resign: you escape the submerged town', action: true })
			break
	}
	// Joe Sargent: spend 1 ticket to move to a connecting location that is not fully flooded
	const joe = i.play.find((c) => c.code === DEEP.joe && c.uses > 0)
	if (joe && connected(g, l.id).some((n) => deepOpen(g, l.id, n) && loc(g, n)!.flood < 2)) out.push({ what: 'joe', label: `Joe Sargent: spend 1 ticket (${joe.uses} left) to move to a connecting location that is not fully flooded`, action: false, code: DEEP.joe })
	// Teachings of the Order: exhaust, choose an effect not chosen yet this campaign
	const tea = i.play.find((c) => c.code === DEEP.teachings && !c.exhausted)
	if (tea && TEACHINGS.some((t) => !d.teachings.includes(t.id))) out.push({ what: 'teachings', label: 'Teachings of the Order: exhaust it for an effect not yet chosen this campaign', action: false, code: DEEP.teachings })
	return out
}
/** Pick which barrier at a location to remove (on the map / as a choice). */
function pickBarrier(g: Game, i: Investigator, l: Location, title: string, then = 'deepClear') {
	const edges = barrierEdges(g, l.id)
	if (!edges.length) return
	if (edges.length === 1) return now(g, { k: then, inv: i.idx, choice: edges[0] })
	g.prompt = {
		kind: 'choose', inv: i.idx, title,
		options: edges.map((k) => {
			const other = k.split('|').find((x) => x !== l.id)!
			return { id: k, label: `${deepName(g, other)} (${barriersBetween(g, l.id, other)} barrier${barriersBetween(g, l.id, other) > 1 ? 's' : ''})`, code: loc(g, other)!.code, back: !loc(g, other)!.revealed }
		}),
		then,
	}
}
function deepLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const d = g.deep!
	const win: Step[] = [{ k: 'deepPick', inv: i.idx }]
	switch (what) {
		case 'keys':
			return deepTakeKeys(g, i, l)
		case 'actClear':
			groupSpendClues(g, i, players(g) + 1)
			say(g, `The investigators spend ${players(g) + 1} clues to clear a path.`)
			return pickBarrier(g, i, l, 'Through the Labyrinth: remove 1 barrier between your location and…')
		case 'order':
			return now(g, testStep(g, i, 'i', 3, 'other', 'Esoteric Order of Dagon (Parley)', { parley: true, onWin: win }))
		case 'sawbone':
			return now(g, testStep(g, i, 'w', players(g), 'other', 'Sawbone Alley (Parley)', { parley: true, onWin: win }))
		case 'slums':
			now(g, { k: 'damage', inv: i.idx, dmg: 1, hor: 0, direct: false, src: 'Shoreward Slums' })
			return later(g, ...win)
		case 'water':
			if (!i.hand.length) return
			g.prompt = { kind: 'choose', inv: i.idx, title: 'The House on Water Street: discard 1 card from your hand', options: i.hand.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'deepDiscardClear' }
			return
		case 'jail':
			i.resources -= 3
			say(g, `${i.name} slips the warden 3 resources.`)
			return now(g, ...win)
		case 'green':
		case 'harbour':
			return now(g, ...win)
		case 'bookshop':
			now(g, ...win)
			return drawEncounter(g, i)
		case 'bridge':
			g.bag.push('curse', 'curse')
			say(g, '2 curse tokens are added to the chaos bag.')
			return now(g, ...win)
		case 'grocery': {
			const low = (['w', 'i', 'c', 'a'] as Skill[]).sort((a, b) => skillValue(g, i, a) - skillValue(g, i, b))[0]
			return now(g, testStep(g, i, low, 2, 'other', 'First National Grocery (Parley)', { parley: true, onWin: win }))
		}
		case 'gilman':
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Gilman House: test Combat or Agility (2)?',
				options: (['c', 'a'] as Skill[]).map((s) => ({ id: s, label: `${SKILL_NAME[s]} (${skillValue(g, i, s)})` })),
				then: 'deepGilman',
			}
			return
		case 'refinery':
			if (!i.play.length) return say(g, `${i.name} has no asset left to give up.`)
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Marsh Refinery: discard an asset you control', options: i.play.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'deepAssetClear' }
			return
		case 'refineryMove':
		case 'joe': {
			if (what === 'joe') {
				const joe = i.play.find((c) => c.code === DEEP.joe && c.uses > 0)
				if (!joe) return
				joe.uses--
				say(g, `Joe Sargent drives ${i.name} through the flood (${joe.uses} ticket${joe.uses === 1 ? '' : 's'} left).`)
			}
			const opts = connected(g, l.id).filter((n) => deepOpen(g, l.id, n) && (what !== 'joe' || loc(g, n)!.flood < 2))
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Move to a connecting location', options: opts.map((id) => ({ id, label: deepName(g, id), code: loc(g, id)!.code, back: !loc(g, id)!.revealed })), then: 'pickMove' }
			return
		}
		case 'square': {
			const edges = barrierEdges(g, l.id)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Innsmouth Square: move which barrier?',
				options: edges.map((k) => {
					const other = k.split('|').find((x) => x !== l.id)!
					return { id: k, label: `From ${deepName(g, other)}`, code: loc(g, other)!.code, back: !loc(g, other)!.revealed }
				}),
				then: 'deepSquareFrom',
			}
			return
		}
		case 'resign':
			i.resigned = true
			for (const e of g.enemies) if (e.engaged === i.idx) e.engaged = null
			say(g, `${i.name} reaches the Railroad Station and escapes the submerged town (resigned).`)
			if (!active(g).length) now(g, { k: 'deepAllOut' })
			else now(g, { k: 'endTurn', inv: i.idx })
			return
		case 'fb5':
		case 'fb6':
		case 'fb7':
		case 'fb8':
			return deepFlashback(g, i, ({ fb5: 'v', fb6: 'vi', fb7: 'vii', fb8: 'viii' } as Record<string, string>)[what])
		case 'teachings':
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Teachings of the Order: choose an effect you have not yet chosen this campaign',
				options: TEACHINGS.map((t) => ({ id: t.id, label: t.label, disabled: d.teachings.includes(t.id), code: DEEP.teachings })),
				then: 'deepTeachings', optional: true,
			}
			return
	}
}
function groupSpendClues(g: Game, i: Investigator, n: number) {
	let need = n
	for (const x of [i, ...active(g).filter((x) => x !== i)]) {
		const k = Math.min(need, x.clues)
		x.clues -= k
		need -= k
	}
}
/** Take the keys at your location: the first time, read what the black / the other keys stand for. */
function deepTakeKeys(g: Game, i: Investigator, l: Location) {
	const d = g.deep!
	const real = l.keys.map((k, n) => (k === '?' ? l.hiddenKeys[n] : (k as Key)))
	takeKeys(g, i, l)
	for (const k of real) {
		const kind = k === 'black' ? 'black' : 'other'
		if (d.keysRead.includes(kind)) continue
		d.keysRead.push(kind)
		notice(g, { kind: 'notice', style: 'story', title: `The ${k} key`, code: DEEP.scenario, text: kind === 'black' ? 'Black: information regarding the suspect who kidnapped Agent Harper.' : 'Red / Blue / Green / Yellow / Purple / White: information from the still-human citizens of Innsmouth regarding the state of the town.' })
	}
}

// ---------------------------------------------------------------- flashbacks
const FLASHBACK: Record<string, { story: string; memory: string; title: string }> = {
	v: { story: 'flashback_5_story', memory: 'a deal with Joe Sargent', title: 'Flashback V' },
	vi: { story: 'flashback_6_story', memory: 'a followed lead', title: 'Flashback VI' },
	vii: { story: 'flashback_7_story', memory: 'an intervention', title: 'Flashback VII' },
	viii: { story: 'flashback_8_story', memory: 'a jailbreak', title: 'Flashback VIII' },
}
function deepFlashback(g: Game, i: Investigator, id: string) {
	const d = g.deep!
	const f = FLASHBACK[id]
	if (d.flashbacks.includes(id)) return
	d.flashbacks.push(id)
	if (!d.memories.includes(f.memory)) d.memories.push(f.memory)
	say(g, `${f.title}: ${f.memory}.`)
	notice(g, { kind: 'notice', style: 'story', title: f.title, code: DEEP.scenario, text: strip(GUIDE.in_too_deep?.story[f.story]?.text) + `\n\nMemories Recovered: ${f.memory}.` })
	switch (id) {
		case 'v': {
			// Joe Sargent into play under the control of an investigator at Innsmouth Square
			take(g.setAside, DEEP.joe)
			const sq = atLoc(g, DEEP.square)
			const here = active(g).filter((x) => x.loc === sq?.id)
			if (here.length > 1) return later(g, { k: 'deepAsk', p: { kind: 'choose', inv: i.idx, title: 'Joe Sargent: who takes control of him?', options: here.map((x) => ({ id: String(x.idx), label: x.name, code: x.code })), then: 'deepJoe' } })
			return later(g, { k: 'deepJoe', inv: i.idx, choice: String((here[0] ?? i).idx) })
		}
		case 'vi': {
			const opts = active(g)
			return later(g, { k: 'deepAsk', p: { kind: 'choose', inv: i.idx, title: 'Teachings of the Order: any one investigator may add it to their deck and put it into play', options: opts.map((x) => ({ id: String(x.idx), label: x.name, code: x.code })), then: 'deepTeach', optional: true } })
		}
		case 'vii':
			g.bag.push('+1')
			d.added.push('+1')
			return say(g, 'A +1 token is added to the chaos bag for the rest of the campaign.')
		case 'viii':
			return later(g, {
				k: 'deepAsk',
				p: {
					kind: 'choose', inv: i.idx, title: 'A jailbreak: remove one of these tokens from the chaos bag for the rest of the campaign',
					options: (['cultist', 'tablet', 'elder_thing'] as const).map((t) => ({ id: t, label: `Remove ${t.replace('_', ' ')}`, disabled: !g.bag.includes(t) })),
					then: 'deepRemoveToken',
				},
			})
	}
}

// ---------------------------------------------------------------- movement, enemies
/** Forced / reaction effects after you enter a location. */
function deepEntered(g: Game, i: Investigator, from: string | null, l: Location) {
	// First National Grocery: after you enter it from a connecting location, place 1 barrier between both locations
	if (l.code === DEEP.grocery && from && connected(g, l.id).includes(from)) addBarrier(g, from, l.id)
	// Railroad Station: after you enter it, if it is flooded, test Agility (2); if you fail, take 1 damage
	if (l.code === DEEP.station && l.flood > 0) later(g, testStep(g, i, 'a', 2, 'other', 'Railroad Station', { onFail: [{ k: 'damage', inv: i.idx, dmg: 1, hor: 0, direct: false, src: 'Railroad Station' }] }))
	// Innsmouth Harbour: after you enter it, you may move to The House on Water Street
	const water = atLoc(g, DEEP.water)
	if (l.code === DEEP.harbour && water && deepOpen(g, l.id, water.id)) later(g, { k: 'deepAsk', p: { kind: 'choose', inv: i.idx, title: 'Innsmouth Harbour: move on to The House on Water Street?', options: [{ id: water.id, label: deepName(g, water.id), code: water.code, back: !water.revealed }], then: 'pickMove', optional: true } })
}
function deepRevealed(g: Game, l: Location) {
	if (KEYED.includes(l.code)) placeKeyFacedown(g, l)
	// Innsmouth Square: spawn the set-aside Innsmouth Shoggoth here, exhausted
	if (l.code === DEEP.square && g.setAside.includes(DEEP.shoggoth)) {
		take(g.setAside, DEEP.shoggoth)
		g.enemies.push({ uid: g.uid++, code: DEEP.shoggoth, damage: 0, doom: 0, exhausted: true, engaged: null, loc: l.id, keys: [] })
		say(g, 'Something vast heaves itself up out of the flooded square: the Innsmouth Shoggoth.')
		notice(g, { kind: 'notice', style: 'card', title: 'Innsmouth Shoggoth', code: DEEP.shoggoth, text: card(DEEP.shoggoth).text })
	}
}
function deepHp(g: Game, e: Enemy) {
	const c = card(e.code) as { hp?: number; hpPer?: boolean }
	let hp = (c.hp ?? 1) * (c.hpPer ? players(g) : 1)
	if (e.code === DEEP.shoggoth) hp += 2 * players(g)
	if (e.code === DEEP.mob) hp += 4 * players(g)
	return hp
}
function deepStat(g: Game, e: Enemy, v: number) {
	// Ravager from the Deep: +1 fight/evade while flooded (+2 if fully flooded)
	if (e.code === DEEP.ravager) v += loc(g, e.loc)?.flood ?? 0
	return v
}
/** Hunters follow the shortest path not blocked by barriers (or ignore them if there is none); the Shoggoth ignores
 * them and tears through each barrier it moves through. */
function deepHunters(g: Game) {
	for (const e of g.enemies) {
		if (e.engaged != null || e.exhausted || !e.loc) continue
		if (!/Hunter\./.test(card(e.code).text ?? '')) continue
		const shog = e.code === DEEP.shoggoth
		let open = !shog
		let dist = deepDistances(g, e.loc, open)
		let targets = active(g).filter((i) => i.loc && dist[i.loc] != null)
		if (!targets.length && open) {
			open = false
			dist = deepDistances(g, e.loc, false)
			targets = active(g).filter((i) => i.loc && dist[i.loc] != null)
		}
		targets.sort((a, b) => dist[a.loc!] - dist[b.loc!] || (a.idx === g.lead ? -1 : b.idx === g.lead ? 1 : 0))
		if (!targets.length || dist[targets[0].loc!] === 0) continue
		const goal = targets[0].loc!
		const back = deepDistances(g, goal, open)
		const step = connected(g, e.loc)
			.filter((n) => !open || barriersBetween(g, e.loc!, n) === 0)
			.sort((a, b) => (back[a] ?? 99) - (back[b] ?? 99))[0]
		if (!step) continue
		const from = e.loc
		e.loc = step
		say(g, `${nameOf(e.code)} hunts toward ${targets[0].name}.`)
		if (shog) while (barriersBetween(g, from, step) > 0) removeBarrier(g, edgeKey(from, step))
	}
	engageAll(g)
}
function deepEnemyDrawn(g: Game, i: Investigator, code: string) {
	const l = loc(g, i.loc)
	// Emerging Deep One: enters play exhausted and unengaged unless its location is fully flooded
	if (code === DEEP.emerging && l && l.flood < 2) {
		g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: true, engaged: null, loc: l.id, keys: [] })
		return say(g, 'An Emerging Deep One drags itself out of the water, not yet ready.')
	}
	// Innsmouth Troublemaker: spawn at the location with the most clues
	if (code === DEEP.troublemaker) {
		const most = Math.max(...g.locs.map((x) => x.clues))
		const at = heathNearest(g, i.loc, g.locs.filter((x) => x.clues === most).map((x) => x.id))
		g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at, keys: [] })
		say(g, `${nameOf(code)} spawns at ${deepName(g, at)}.`)
		return engageAll(g)
	}
	spawnEngaged(g, code, i)
}
function deepAfterEngage(g: Game, e: Enemy, i: Investigator) {
	const l = loc(g, i.loc)
	// Emerging Deep One: after it engages you, if your location is flooded, it attacks you
	if (e.code === DEEP.emerging && l && l.flood > 0) now(g, { k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false, force: true })
	// Ravager from the Deep: test Combat (2); if you fail, place 1 barrier to the west
	if (e.code === DEEP.ravager) now(g, testStep(g, i, 'c', 2, 'treachery', 'Ravager from the Deep', { onFail: [{ k: 'deepWestBarrier', inv: i.idx }] }))
}

// ---------------------------------------------------------------- chaos tokens
function deepToken(g: Game, tok: string, i: Investigator, hard: boolean): { v: number; note: string } | null {
	const l = loc(g, i.loc)
	switch (tok) {
		case 'skull': {
			const east = l ? 4 - l.x : 0
			return { v: -(hard ? 2 : 1) * east, note: `-${hard ? 2 : 1} for each location to the east of yours (${east}).` }
		}
		case 'cultist':
			return { v: hard ? -4 : -2, note: 'If you fail, move to the connecting location to the east, ignoring barriers.' }
		case 'tablet':
			return { v: hard ? -5 : -3, note: 'If you fail, place 1 barrier between your location and a connecting location with none.' }
		case 'elder_thing': {
			const x = l ? barriersAround(g, l.id) : 0
			return { v: -(hard ? 2 : 1) * x, note: `-X: X is ${hard ? 'twice ' : ''}the barriers around your location (${x}).` }
		}
	}
	return null
}
function deepTokenAfter(g: Game, tok: string, success: boolean, i: Investigator): Step[] {
	if (success) return []
	if (tok === 'cultist') return [{ k: 'deepPushEast', inv: i.idx, keys: false }]
	if (tok === 'tablet') return [{ k: 'deepTabletBarrier', inv: i.idx }]
	return []
}

// ---------------------------------------------------------------- encounter cards
function deepTreachery(g: Game, i: Investigator, code: string, surge: () => void): boolean {
	const d = g.deep!
	const l = loc(g, i.loc)
	const name = nameOf(code)
	switch (code) {
		case DEEP.invasion: {
			g.encDiscard.push(code)
			g.encDeck = shuffle([...g.encDeck, ...g.encDiscard.filter((c) => c !== code)], rng(g))
			g.encDiscard = [code]
			const east = l ? g.locs.filter((x) => x.y === l.y && x.x > l.x).sort((a, b) => a.x - b.x) : []
			for (const at of east) {
				while (g.encDeck.length) {
					const c = g.encDeck.shift()!
					if (ENC[c]?.type === 'enemy' && hasTrait(c, 'deep one') && /Hunter\./.test(ENC[c].text ?? '')) {
						g.enemies.push({ uid: g.uid++, code: c, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at.id, keys: [] })
						say(g, `Deep One Invasion: ${nameOf(c)} spawns at ${deepName(g, at.id)}.`)
						break
					}
					g.encDiscard.push(c)
				}
			}
			engageAll(g)
			return true
		}
		case DEEP.pulled:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 3, 'treachery', name, { onFail: [{ k: 'deepPushEast', inv: i.idx, keys: true }] }))
			return true
		case DEEP.inundated: {
			g.encDiscard.push(code)
			let n = 0
			if (l) for (const x of connected(g, l.id)) if (!barriersBetween(g, l.id, x) && addBarrier(g, l.id, x)) n++
			if (!n) surge()
			return true
		}
		case DEEP.tidal: {
			g.encDiscard.push(code)
			const at = [...new Set(active(g).map((x) => x.loc!).filter(Boolean))]
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Tidal Alignment (Peril): choose a location with an investigator — its flood level rises and each investigator there takes 1 damage',
				options: at.map((id) => ({ id, label: `${deepName(g, id)}${loc(g, id)!.flood === 2 ? ' (fully flooded)' : ''}`, code: loc(g, id)!.code })),
				then: 'deepTidal',
			}
			return true
		}
		case DEEP.syzygy:
			g.encDiscard.push(code)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Syzygy (Peril): you must decide',
				options: [
					{ id: 'res', label: 'Each investigator loses 3 resources' },
					{ id: 'hor', label: 'Each investigator takes 2 horror' },
					{ id: 'doom', label: 'Place 1 doom on the current agenda (it may advance)' },
				],
				then: 'deepSyzygy',
			}
			return true
		case DEEP.look:
			i.threat.push(threatCard(g, code, i.idx))
			say(g, `${i.name} catches their reflection: the Innsmouth Look.`)
			now(g, { k: 'checkDefeat' })
			return true
		case DEEP.furtive:
			now(g, testStep(g, i, 'i', 3, 'treachery', name, { onWin: [{ k: 'deepFurtive', inv: i.idx, both: false }], onFail: [{ k: 'deepFurtive', inv: i.idx, both: true }] }))
			return true
	}
	void d
	return false
}

// ---------------------------------------------------------------- agenda, act, ending
function deepAgenda(g: Game) {
	const d = g.deep!
	const a = agendaCard(g)
	g.agenda.doom = 0
	for (const e of g.enemies) e.doom = 0
	for (const l of g.locs) l.doom = 0
	say(g, `The agenda advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: strip(a.backFlavor) })
	const flood = (codes: string[] | null) => {
		for (const l of g.locs) if ((!codes || codes.includes(l.code)) && l.flood < 2) raiseFlood(g, l)
	}
	switch (g.agenda.stage) {
		case 1:
			flood(COASTAL)
			for (const c of [DEEP.ravager, DEEP.ravager, '01181', '01181']) take(g.setAside, c)
			g.encDeck = shuffle([...g.encDeck, ...g.encDiscard, DEEP.ravager, DEEP.ravager, '01181', '01181'], rng(g))
			g.encDiscard = []
			say(g, 'Ravagers from the Deep and Young Deep Ones join the encounter deck.')
			break
		case 2: {
			flood(MIDTOWN)
			const sq = atLoc(g, DEEP.square)
			if (sq && g.setAside.includes(DEEP.mob)) {
				take(g.setAside, DEEP.mob)
				const mob: Enemy = { uid: g.uid++, code: DEEP.mob, damage: 0, doom: 0, exhausted: false, engaged: null, loc: sq.id, keys: [] }
				const k = g.keysAside.down.splice(pick(Math.max(1, g.keysAside.down.length), rng(g)), 1)[0]
				if (k) mob.keys.push(k)
				g.enemies.push(mob)
				say(g, `An Angry Mob gathers in Innsmouth Square${k ? ', carrying a key' : ''}.`)
			}
			break
		}
		case 3:
			flood(null)
			for (const x of active(g)) later(g, { k: 'mythosDraw', inv: x.idx })
			break
		case 4:
			// Swallowed by the Sea: Innsmouth was consumed by the rising tide; everyone still here is defeated (1 physical trauma)
			d.notes.push('Innsmouth was consumed by the rising tide.', '#innsmouth_was_consumed_by_the_rising_tide')
			for (const x of active(g)) {
				x.defeated = true
				x.physical = (x.physical ?? 0) + 1
				say(g, `${x.name} is swallowed by the sea (defeated, 1 physical trauma).`)
			}
			g.steps = []
			return later(g, { k: 'deepAllOut' })
	}
	g.agenda.stage++
}
/** Everyone is out: if any surviving investigator resigned, the act advances (→R1, they made it to their vehicles). */
function deepAllOut(g: Game) {
	if (g.over) return
	later(g, { k: 'end', res: 'deep' })
}
function deepEnding(g: Game, res: string) {
	const d = g.deep!
	// Through the Labyrinth — Objective: if each surviving investigator has resigned, advance (→R1)
	if (res !== 'R1') res = g.invs.some((i) => i.resigned && !i.defeated) ? 'R1' : 'no_resolution'
	if (res === 'R1' && !d.notes.includes('#made_it_safely_to_their_vehicles')) {
		const a = actCard(g)
		notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: strip(a.backFlavor) })
		d.notes.push('The investigators made it safely to their vehicles.', '#made_it_safely_to_their_vehicles')
	}
	const chain = res === 'no_resolution' ? ['no_resolution_defeated', 'R1'] : ['R1']
	const vehicles = d.notes.includes('#made_it_safely_to_their_vehicles')
	g.over = { resolution: 'R1', xp: 0, trauma: {}, bonusXp: vehicles ? 2 : 0, log: [...d.notes], chain }
	g.prompt = null
	g.steps = []
	return 'R1'
}
/** Forced (the agenda): when your turn ends at a fully flooded location. */
function deepTurnEnds(g: Game, i: Investigator) {
	const l = loc(g, i.loc)
	if (!l || l.flood < 2 || isOut(i)) return
	const st = g.agenda.stage
	say(g, `${i.name} ends the turn in deep water.`)
	later(g, { k: 'damage', inv: i.idx, dmg: 1, hor: st >= 2 ? 1 : 0, direct: false, src: agendaCard(g).name })
	if (st >= 3) later(g, { k: 'deepRandomDiscard', inv: i.idx, n: st - 2 })
}

// ---------------------------------------------------------------- steps
function deepStep(g: Game, s: Step) {
	const d = g.deep!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	const l = i ? loc(g, i.loc) : undefined
	switch (s.k) {
		case 'deepAsk':
			if (s.p.kind === 'choose' && !s.p.options.length) return
			g.prompt = s.p
			return
		case 'deepAllOut':
			return deepAllOut(g)
		case 'deepEnemyEnds':
			for (const uid of d.massive) {
				const e = enemy(g, uid)
				if (e) e.exhausted = true
			}
			d.massive = []
			return
		case 'deepRoundEnds':
			if (d.furtive) {
				d.furtive--
				g.encDiscard.push(DEEP.furtive)
				say(g, 'One Furtive Locals is discarded.')
			}
			return
		case 'deepPick':
			if (!i || !l) return
			return pickBarrier(g, i, l, 'Remove 1 barrier between your location and…')
		case 'deepClear':
			return removeBarrier(g, s.choice)
		case 'deepDiscardClear': {
			const c = i!.hand.find((x) => x.uid === Number(s.choice))
			if (c) discardFromHand(g, i!, c)
			return now(g, { k: 'deepPick', inv: s.inv })
		}
		case 'deepAssetClear': {
			const c = i!.play.find((x) => x.uid === Number(s.choice))
			if (c) {
				discardInPlay(g, i!, c)
				say(g, `${i!.name} gives up ${nameOf(c.code)}.`)
			}
			return now(g, { k: 'deepPick', inv: s.inv })
		}
		case 'deepGilman':
			return now(g, testStep(g, i!, s.choice as Skill, 2, 'other', 'Gilman House (Parley)', { parley: true, onWin: [{ k: 'deepPick', inv: s.inv }] }))
		case 'deepSquareFrom': {
			const sq = l!
			const other = (s.choice as string).split('|').find((x) => x !== sq.id)!
			const to = connected(g, sq.id).filter((x) => x !== other && loc(g, x)!.code !== DEEP.coastline)
			g.prompt = {
				kind: 'choose', inv: s.inv, title: 'Innsmouth Square: …and put it between the square and',
				options: to.map((id) => ({ id, label: deepName(g, id), code: loc(g, id)!.code, back: !loc(g, id)!.revealed })),
				then: 'deepSquareTo', data: s.choice,
			}
			return
		}
		case 'deepSquareTo':
			removeBarrier(g, s.data)
			addBarrier(g, l!.id, s.choice)
			return
		case 'deepWestBarrier': {
			const w = l && westOf(g, l.id)
			if (w) addBarrier(g, l!.id, w.id)
			return
		}
		case 'deepPushEast': {
			// the cultist / Pulled Back: move to the connecting location to the east, ignoring barriers
			if (!i || isOut(i) || !l) return
			const e = eastOf(g, l.id)
			if (e) {
				for (const en of g.enemies) if (en.engaged === i.idx) en.engaged = null
				say(g, `The current drags ${i.name} east.`)
				moveTo(g, i, e.id)
			}
			if (s.keys && i.keys.length) {
				const here = loc(g, i.loc)!
				for (const k of i.keys) (here.keys.push(k), here.hiddenKeys.push(k))
				say(g, `${i.name} loses hold of ${i.keys.length} key${i.keys.length > 1 ? 's' : ''}: they are on ${deepName(g, here.id)}.`)
				i.keys = []
			}
			return
		}
		case 'deepTabletBarrier': {
			if (!l) return
			const opts = connected(g, l.id).filter((x) => !barriersBetween(g, l.id, x) && loc(g, x)!.code !== DEEP.coastline && l.code !== DEEP.coastline)
			if (!opts.length) return
			if (opts.length === 1) return void addBarrier(g, l.id, opts[0])
			g.prompt = { kind: 'choose', inv: s.inv, title: 'Place 1 barrier between your location and…', options: opts.map((id) => ({ id, label: deepName(g, id), code: loc(g, id)!.code, back: !loc(g, id)!.revealed })), then: 'deepPlaceBarrier' }
			return
		}
		case 'deepPlaceBarrier':
			addBarrier(g, l!.id, s.choice)
			return
		case 'deepTidal': {
			const at = loc(g, s.choice)
			if (!at) return
			const raised = raiseFlood(g, at)
			for (const x of active(g).filter((x) => x.loc === at.id)) later(g, { k: 'damage', inv: x.idx, dmg: 1, hor: 0, direct: false, src: 'Tidal Alignment' })
			if (!raised) later(g, { k: 'surge', inv: s.inv })
			return
		}
		case 'deepSyzygy':
			if (s.choice === 'res') for (const x of active(g)) x.resources = Math.max(0, x.resources - 3)
			else if (s.choice === 'hor') for (const x of active(g)) later(g, { k: 'damage', inv: x.idx, dmg: 0, hor: 2, direct: false, src: 'Syzygy' })
			else {
				g.agenda.doom++
				later(g, { k: 'checkDoom' })
			}
			return say(g, `Syzygy: ${({ res: 'each investigator loses 3 resources', hor: 'each investigator takes 2 horror', doom: '1 doom on the agenda' } as Record<string, string>)[s.choice]}.`)
		case 'deepFurtive':
			if (s.both) {
				d.furtive++
				return now(g, { k: 'damage', inv: s.inv, dmg: 1, hor: 0, direct: false, src: 'Furtive Locals' })
			}
			g.prompt = {
				kind: 'choose', inv: s.inv, title: 'Furtive Locals: either',
				options: [
					{ id: 'hurt', label: 'Take 1 damage' },
					{ id: 'play', label: 'Put it into play next to the agenda (no one can parley)', code: DEEP.furtive },
				],
				then: 'deepFurtivePick',
			}
			return
		case 'deepFurtivePick':
			if (s.choice === 'play') {
				d.furtive++
				return say(g, 'Furtive Locals: the town clams up — no one can parley.')
			}
			g.encDiscard.push(DEEP.furtive)
			return now(g, { k: 'damage', inv: s.inv, dmg: 1, hor: 0, direct: false, src: 'Furtive Locals' })
		case 'deepRandomDiscard':
			for (let n = 0; n < s.n && i!.hand.length; n++) {
				const c = i!.hand[pick(i!.hand.length, rng(g))]
				discardFromHand(g, i!, c)
				say(g, `The flood tears ${nameOf(c.code)} from ${i!.name}'s hands.`)
			}
			return
		case 'deepJoe': {
			const x = g.invs[Number(s.choice)]
			if (!x) return
			const c = inPlay(g, { uid: g.uid++, code: DEEP.joe }, x.idx)
			c.uses = 3
			c.useKind = 'tickets'
			x.play.push(c)
			return say(g, `Joe Sargent pulls up in his bus: he will drive ${x.name} (3 tickets).`)
		}
		case 'deepTeach': {
			if (s.choice === 'skip') return
			const x = g.invs[Number(s.choice)]
			if (!x) return
			take(g.setAside, DEEP.teachings)
			x.play.push(inPlay(g, { uid: g.uid++, code: DEEP.teachings }, x.idx))
			d.adds.push({ inv: x.idx, code: DEEP.teachings })
			return say(g, `${x.name} adds Teachings of the Order to their deck and puts it into play.`)
		}
		case 'deepRemoveToken':
			take(g.bag, s.choice)
			d.removed.push(s.choice)
			return say(g, `The ${String(s.choice).replace('_', ' ')} token is removed from the chaos bag for the rest of the campaign.`)
		case 'deepTeachings': {
			if (s.choice === 'skip' || !i) return
			const tea = i.play.find((c) => c.code === DEEP.teachings && !c.exhausted)
			if (!tea || d.teachings.includes(s.choice)) return
			tea.exhausted = true
			d.teachings.push(s.choice)
			d.notes.push(`#teachings:${s.choice}`)
			if (s.choice === 'curse') {
				g.bag = g.bag.filter((t) => t !== 'curse')
				return say(g, 'Teachings of the Order: every curse token leaves the chaos bag.')
			}
			if (s.choice === 'flood') {
				const fl = g.locs.filter((x) => x.flood > 0)
				if (!fl.length) return
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Teachings of the Order: lower which location’s flood level?', options: fl.map((x) => ({ id: x.id, label: `${deepName(g, x.id)} (${x.flood === 2 ? 'fully' : 'partially'} flooded)`, code: x.code, back: !x.revealed })), then: 'deepDrain' }
				return
			}
			const ens = g.enemies.filter((e) => e.loc === i.loc && !hasTrait(e.code, 'elite'))
			if (!ens.length) return say(g, 'There is no non-Elite enemy here.')
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Teachings of the Order: defeat which enemy?', options: ens.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })), then: 'deepSmite' }
			return
		}
		case 'deepDrain': {
			const x = loc(g, s.choice)
			if (!x || !x.flood) return
			x.flood--
			return say(g, `The water drains from ${deepName(g, x.id)} (${x.flood ? 'partially flooded' : 'unflooded'}).`)
		}
		case 'deepSmite':
			return now(g, { k: 'hitEnemy', inv: s.inv, enemy: Number(s.choice), n: 99, src: 'enc' })
	}
}

// ================================================================ Traces to Nowhere (side story)
// The investigators take over Aziza Steer's search for Elias Husserl Sr. Draw from the Leads deck at Steer's Office to
// turn up Witnesses; their Parleys read codex A–C, each sealing a chaos token on the scenario reference card (the first
// seal advances act 1, the second act 2, whose back picks the Suspects by the two tokens). The Suspects' codex entries
// lead to the culprit and Interlude: The Culprit, which drops everyone into an Otherworld with the Dimensional Shambler.
// Something abducts cards along the way: they wait facedown beneath the scenario reference card until rescued.
export const TRACES = {
	scenario: '73001',
	agendas: ['73002', '73003', '73004', '73023'],
	acts: ['73005', '73006', '73007'],
	act4: { lina: '73024', eugene: '73025', albrecht: '73026' } as Record<string, string>,
	office: '73008',
	merchant: '73009',
	french: '73010',
	church: '73011',
	society: '73012',
	albrecht: '73013',
	elias: '73014',
	eugene: '73015',
	lina: '73016',
	matilde: '73017',
	yang: '73018',
	albrechtE: '73019',
	eugeneE: '73020',
	linaE: '73021',
	cops: '73022',
	advertiser: '73027',
	station: '73028',
	club: '73029',
	funeral: '73030',
	basement: '73031',
	estate: '73032',
	door: '73033',
	josephine: '73034',
	adele: '73035',
	gladys: '73036',
	tamm: '73037',
	bruiser: '73038',
	enforcer: '73039',
	cleaner: '73040',
	mystery: '73041',
	square: '73042',
	rain: '73043',
	heat: '73044',
	shadow: '73045',
	shoulder: '73046',
	evidence: '73047',
	lockedOut: '73048',
	aziza: '73049',
	portal: '73050',
	perch: '73051',
	pit: '73052',
	abductor: '73053a',
	shambler: '73053b',
	ambushing: '73054',
	grasp: '73055',
	blight: '73056',
	lost: '73057',
	void: '73058',
	hardboiled: '73059',
}
const T_ = TRACES
export const TRACES_WITNESSES = [T_.josephine, T_.adele, T_.gladys, T_.tamm]
export const TRACES_SUSPECTS = [T_.albrecht, T_.elias, T_.eugene, T_.lina, T_.matilde, T_.yang]
/** Each Witness's and Suspect's codex letter. */
export const TRACES_CODEX: Record<string, string> = {
	[T_.josephine]: 'a', [T_.adele]: 'b', [T_.gladys]: 'c', [T_.tamm]: 'd', [T_.albrecht]: 'e',
	[T_.matilde]: 'f', [T_.yang]: 'g', [T_.lina]: 'h', [T_.elias]: 'i', [T_.eugene]: 'j',
}
/** Codex A, B and C seal these tokens on the scenario reference card. */
const SEAL_OF: Record<string, string> = { a: 'cultist', b: 'tablet', c: 'skull' }
/** The Witnesses' Parley tests (codex A–C). */
const WITNESS_TEST: Record<string, Skill> = { [T_.josephine]: 'w', [T_.adele]: 'i', [T_.gladys]: 'a' }
/** The three culprits: their Suspect asset, Culprit enemy, act 4a, the Parley's skill and the flag that names them. */
export const CULPRITS = {
	albrecht: { asset: T_.albrecht, enemy: T_.albrechtE, act: T_.act4.albrecht, skill: 'a' as Skill, flag: 'albrecht_is_the_culprit', story: 'culprit_2', res: 'R3' },
	lina: { asset: T_.lina, enemy: T_.linaE, act: T_.act4.lina, skill: 'w' as Skill, flag: 'lina_opened_the_door', story: 'culprit_3', res: 'R1' },
	eugene: { asset: T_.eugene, enemy: T_.eugeneE, act: T_.act4.eugene, skill: 'c' as Skill, flag: 'eugene_not_what_he_seems', story: 'culprit_4', res: 'R2' },
}
/** Where each location sits (x, y; row 0 north): laid out so that no two connections cross. The Otherworld has its own
 * row below Arkham. */
export const TRACES_AT: Record<string, [number, number]> = {
	[T_.station]: [0, 0], [T_.merchant]: [1, 0], [T_.office]: [2, 0], [T_.french]: [3, 0], [T_.advertiser]: [4, 0],
	[T_.club]: [0, 1], [T_.church]: [1, 1], [T_.society]: [3, 1], [T_.estate]: [4, 1],
	[T_.funeral]: [2, 2],
	[T_.portal]: [1, 3.25], [T_.perch]: [2, 3.25], [T_.pit]: [3, 3.25],
}
/** The layout before the connections were read off the cards: a game saved then keeps its tiles, so locations that come
 * into play later must take their old places too (the new ones may be occupied). */
export const TRACES_AT_OLD: Record<string, [number, number]> = {
	[T_.station]: [0, 0], [T_.merchant]: [1, 0], [T_.advertiser]: [2, 0], [T_.french]: [3, 0], [T_.estate]: [4, 0],
	[T_.club]: [0, 1], [T_.office]: [2, 1], [T_.funeral]: [4, 1],
	[T_.church]: [1, 2], [T_.society]: [3, 2],
	[T_.perch]: [2, 2.75], [T_.portal]: [1.35, 3.75], [T_.pit]: [2.65, 3.75],
}
function tracesSpot(g: Game, code: string): [number, number] {
	const old = tracesAt(g, T_.office)?.y === TRACES_AT_OLD[T_.office][1]
	return (old ? TRACES_AT_OLD : TRACES_AT)[tBase(code)] ?? [5, 1]
}
/** Connections, read off the symbols on the cards (by base code: both versions of the Funeral Home and of the Meiger
 * Estate connect alike). The Portal and Bone Pit connect only through Ethereal Perch. */
export const TRACES_LINKS: [string, string][] = [
	[T_.office, T_.merchant], [T_.office, T_.french],
	[T_.merchant, T_.church], [T_.merchant, T_.club], [T_.merchant, T_.station],
	[T_.french, T_.society], [T_.french, T_.estate], [T_.french, T_.advertiser],
	[T_.church, T_.society], [T_.church, T_.funeral], [T_.church, T_.club],
	[T_.society, T_.funeral], [T_.society, T_.estate],
	[T_.perch, T_.portal], [T_.perch, T_.pit],
]
const OTHERWORLD = [T_.portal, T_.perch, T_.pit]
export const isTraces = (g: Game) => g.scenario === 'traces_to_nowhere'
/** The scenario's story assets. Aziza Steer (Hardboiled) is a reward: a player card like any other in your deck. */
const isStoryAsset = (code: string) => TTN_STORY.includes(code) && code !== T_.hardboiled
const tBase = (code: string) => (code === T_.basement ? T_.funeral : code === T_.door ? T_.estate : code)
export const isArkham = (code: string) => hasTrait(code, 'arkham')
export const isOtherworld = (code: string) => hasTrait(code, 'otherworld')
const tracesAt = (g: Game, code: string) => g.locs.find((l) => tBase(l.code) === tBase(code))
const T_STORY = GUIDE.traces_to_nowhere?.story ?? {}
const storyText = (id: string) => strip(GUIDE.traces_to_nowhere?.story[id]?.text)
const storyTitle = (id: string) => strip(GUIDE.traces_to_nowhere?.story[id]?.title).replace(/^\[codex\]\s*/, '')
function tracesStory(g: Game, id: string, code: string = T_.scenario, title?: string) {
	notice(g, { kind: 'notice', style: 'story', title: title ?? (storyTitle(id) || 'Traces to Nowhere'), code, text: storyText(id) })
}

function tracesConnected(g: Game, l: Location): string[] {
	const a = tBase(l.code)
	return g.locs
		.filter((o) => o.id !== l.id && TRACES_LINKS.some(([x, y]) => (x === a && y === tBase(o.code)) || (y === a && x === tBase(o.code))))
		.map((o) => o.id)
}
function tracesShroud(g: Game, l: Location, s: number) {
	// Heavy Rain: +1 shroud
	if (g.traces!.rain.includes(l.id)) s += 1
	return s
}
function tracesStat(g: Game, e: Enemy, s: 'fight' | 'evade', v: number) {
	// Dimensional Shambler: +1 fight for each card attached to it (to a maximum of +4)
	if (e.code === T_.shambler && s === 'fight') return v + Math.min(4, g.traces!.attached.length)
	return v
}
/** The story assets standing at a location. */
export const storyAt = (g: Game, id: string | null) => (g.traces?.story ?? []).filter((s) => s.loc === id)
/** Investigators at Charles Tamm's location cannot spend clues. */
export const tammHere = (g: Game, id: string | null) => storyAt(g, id).some((s) => s.code === T_.tamm)
export const abductorHere = (g: Game, id: string | null) => g.enemies.some((e) => e.code === T_.abductor && e.loc === id)
/** Cards beneath the Otherworld locations still count as abducted (those attached to the Shambler don't). */
export function abductedAll(g: Game) {
	const t = g.traces
	if (!t) return []
	return [...t.abducted, ...Object.values(t.beneath).flat()]
}
/** A unique player card that is abducted: no other copy may be played until each copy is rescued. */
export function tracesLocked(g: Game, name: string) {
	return abductedAll(g).some((a) => a.owner != null && PCARDS[a.code]?.unique && PCARDS[a.code]?.name === name)
}
const shamblerOf = (g: Game) => g.enemies.find((e) => e.code === T_.shambler)
const culpritOf = (g: Game) => {
	const c = g.traces?.culprit
	return c ? g.enemies.find((e) => e.code === CULPRITS[c].enemy) : undefined
}
const witnessesInPlay = (g: Game) => (g.traces?.story ?? []).filter((s) => TRACES_WITNESSES.includes(s.code))

/** Put a set-aside location into play (it keeps its place on the map). Locations with a story back come in revealed. */
function tracesPutLoc(g: Game, code: string): Location {
	const have = tracesAt(g, code)
	if (have) return have
	take(g.setAside, code)
	const [x, y] = tracesSpot(g, code)
	const l = addLoc(g, code, x, y)
	if (ENC[code + 'b']?.type === 'story') {
		l.revealed = true
		l.clues = clueValue(g, code)
	}
	say(g, `${nameOf(code)} is put into play.`)
	return l
}

function setupTraces(g: Game, s: Setup) {
	g.bag = [...(TTN_GUIDE.bags[s.difficulty] ?? TTN_GUIDE.bags.standard)]
	for (const tok of g.removedTokens) take(g.bag, tok)
	const t: TracesState = { leads: [], abducted: [], beneath: {}, attached: [], sealed: [], codex: [], first: [], flags: [], story: [], flipped: [], rain: [], lose: {}, used: [], lost: [], notes: [] }
	g.traces = t
	for (const code of [T_.office, T_.merchant, T_.french, T_.church, T_.society]) {
		const [x, y] = TRACES_AT[code]
		addLoc(g, code, x, y)
	}
	const office = tracesAt(g, T_.office)!
	office.revealed = true
	office.clues = clueValue(g, office.code)
	for (const i of g.invs) i.loc = office.id
	// Spawn 1 Hired Enforcer at Merchant District
	g.enemies.push({ uid: g.uid++, code: T_.enforcer, damage: 0, doom: 0, exhausted: false, engaged: null, loc: tracesAt(g, T_.merchant)!.id, keys: [] })
	// Aziza Steer (Has a Bone to Pick) has been abducted
	t.abducted.push({ code: T_.aziza })
	g.setAside = [
		...TRACES_SUSPECTS, T_.cops, T_.albrechtE, T_.eugeneE, T_.linaE,
		T_.advertiser, T_.station, T_.club, T_.funeral, T_.basement, T_.estate, T_.door,
		T_.portal, T_.perch, T_.pit, T_.abductor,
		...Object.values(ENC).filter((c) => c.set === 'dimensional_madness' && ['enemy', 'treachery'].includes(c.type) && c.code !== T_.abductor && c.code !== T_.shambler).flatMap((c) => Array(c.qty).fill(c.code) as string[]),
	]
	// the encounter deck: the rest of the Traces to Nowhere set
	const enc: string[] = []
	for (const c of Object.values(ENC)) {
		if (c.set !== 'traces_to_nowhere' || !['enemy', 'treachery'].includes(c.type)) continue
		if ([T_.cops, T_.albrechtE, T_.eugeneE, T_.linaE].includes(c.code)) continue
		for (let k = 0; k < c.qty - (c.code === T_.enforcer ? 1 : 0); k++) enc.push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	// the Leads deck: the 4 Witnesses + the top 2 encounter cards (3 with 3 or 4 investigators)
	const top = g.encDeck.splice(0, players(g) >= 3 ? 3 : 2)
	t.leads = shuffle([...TRACES_WITNESSES, ...top], rng(g))
	g.invs.forEach((i) => drawOpening(g, i))
	say(g, 'Alone in Aziza Steer’s office, you take over the search for the missing Husserls.')
	notice(g, { kind: 'notice', style: 'story', title: 'Aziza Steer has been abducted!', code: T_.aziza, text: `${storyText('abducted_rule')}\n\n${storyText('create_leads_deck')}` })
	g.steps = []
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'phase', p: 'investigation' })
}

// ---------------------------------------------------------------- abducted and rescued
/** Something abducts a card: it goes facedown beneath the scenario reference card. A unique player card in play with
 * the same name is discarded. */
function abduct(g: Game, a: Abducted, from: string) {
	const t = g.traces!
	t.abducted.push(a)
	say(g, `Something abducts ${nameOf(a.code)}${from ? ` (${from})` : ''}.`)
	const pc = a.owner != null ? PCARDS[a.code] : undefined
	if (pc?.unique)
		for (const x of g.invs)
			for (const c of x.play.filter((c) => PCARDS[c.code]?.name === pc.name)) {
				say(g, `${pc.name} is abducted: the copy in play is discarded.`)
				discardInPlay(g, x, c)
			}
}
function abductStory(g: Game, code: string) {
	const t = g.traces!
	const s = t.story.find((x) => x.code === code)
	if (!s) return
	t.story = t.story.filter((x) => x !== s)
	abduct(g, { code }, 'a story asset')
}
function abductInPlay(g: Game, i: Investigator, uid: number) {
	const c = i.play.find((x) => x.uid === uid)
	if (!c) return
	i.play = i.play.filter((x) => x !== c)
	if (g.house || g.night || g.heath) rotFalls(g, i, c.uid)
	abduct(g, { code: c.code, owner: i.idx, uid: c.uid }, `${i.name}'s`)
}
/** Ally assets (by trait) controlled by investigators at a location, and Witness story assets there (loc null: anywhere). */
function allyOrWitness(g: Game, at: string | null, witnesses = true): Option[] {
	const out: Option[] = []
	for (const x of active(g)) {
		if (at && x.loc !== at) continue
		for (const c of x.play) if (hasTrait(c.code, 'ally')) out.push({ id: `p:${c.uid}`, label: `${nameOf(c.code)} (${x.name})`, code: c.code })
	}
	if (witnesses) for (const s of g.traces!.story) if (TRACES_WITNESSES.includes(s.code) && (!at || s.loc === at)) out.push({ id: `s:${s.code}`, label: nameOf(s.code), code: s.code })
	return out
}
function abductPicked(g: Game, id: string) {
	if (id.startsWith('s:')) return abductStory(g, id.slice(2))
	const uid = Number(id.slice(2))
	const x = g.invs.find((x) => x.play.some((c) => c.uid === uid))
	if (x) abductInPlay(g, x, uid)
}
/** Rescue 1 card from a pile, at random: a story asset goes to the victory display (Aziza Steer into play under the
 * control of an investigator at an Otherworld location), a player card to its owner's hand, an enemy or treachery is
 * resolved as if drawn from the encounter deck. */
function rescue(g: Game, i: Investigator, pile: Abducted[]) {
	if (!pile.length) return say(g, 'There is nothing left to rescue here.')
	const [a] = pile.splice(pick(pile.length, rng(g)), 1)
	say(g, `${i.name} rescues ${nameOf(a.code)}!`)
	notice(g, { kind: 'notice', style: 'card', title: `Rescued: ${nameOf(a.code)}`, code: a.code, text: card(a.code).text })
	if (a.code === T_.aziza) {
		const here = active(g).filter((x) => isOtherworld(loc(g, x.loc)?.code ?? ''))
		const opts = here.length ? here : active(g)
		if (opts.length === 1) return void now(g, { k: 'tracesAziza', choice: String(opts[0].idx) })
		g.prompt = { kind: 'choose', inv: i.idx, title: 'Aziza Steer is rescued: who takes control of her?', options: opts.map((x) => ({ id: String(x.idx), label: x.name, code: x.code })), then: 'tracesAziza' }
		return
	}
	if (isStoryAsset(a.code)) {
		g.victory.push(a.code)
		return say(g, `${nameOf(a.code)} is safe (victory display).`)
	}
	if (a.owner != null && g.invs[a.owner]) {
		g.invs[a.owner].hand.push({ uid: a.uid ?? g.uid++, code: a.code })
		return say(g, `${nameOf(a.code)} returns to ${g.invs[a.owner].name}'s hand.`)
	}
	now(g, { k: 'revealEnc', inv: i.idx, code: a.code })
}

/** A story asset takes damage or horror; defeated, it is abducted instead (agendas 1–3). */
function storyHurt(g: Game, code: string, d: number, h: number) {
	const t = g.traces!
	const s = t.story.find((x) => x.code === code)
	if (!s) return
	s.d += d
	s.h += h
	say(g, `${nameOf(code)} takes ${[d && `${d} damage`, h && `${h} horror`].filter(Boolean).join(' and ')}.`)
	const c = PCARDS[code]
	if (s.d < (c?.hp ?? 2) && s.h < (c?.san ?? 2)) return
	if (g.agenda.stage <= 3) return abductStory(g, code)
	t.story = t.story.filter((x) => x !== s)
	say(g, `${nameOf(code)} is defeated.`)
}

// ---------------------------------------------------------------- the Leads deck and the story assets
/** Steer's Office ⚡: the investigators there spend 1 clue per investigator, as a group: draw the top card of the Leads deck. */
export function canDrawLead(g: Game, i: Investigator) {
	const t = g.traces
	const l = loc(g, i.loc)
	if (!t || !l || l.code !== T_.office || !t.leads.length || tammHere(g, l.id)) return false
	return active(g).filter((x) => x.loc === l.id).reduce((n, x) => n + x.clues, 0) >= players(g)
}
/** A card drawn from the Leads deck resolves as if drawn from the encounter deck. */
function tracesLeadOut(g: Game, i: Investigator, code: string) {
	if (TRACES_WITNESSES.includes(code) || TRACES_SUSPECTS.includes(code)) return void storyOut(g, i, code)
	if (code === T_.cops) return copsOut(g, i)
	now(g, { k: 'revealEnc', inv: i.idx, code })
}
/** A Witness's or Suspect's Revelation: into play at its location (putting a set-aside location into play). */
function storyOut(g: Game, i: Investigator | null, code: string, at?: string): Location | undefined {
	const t = g.traces!
	take(g.setAside, code)
	let l: Location | undefined
	if (code === T_.adele && !at) {
		// several locations are equally far: the lead investigator decides (`data`: the Abductor follows her there)
		const far = farthestArkham(g)
		if (far.length > 1) {
			now(g, { k: 'tracesAsk', p: { kind: 'choose', inv: g.lead, title: 'Adele Husserl: which of the farthest locations is she at?', options: tLocOpts(g, far), then: 'tracesAdeleAt', data: !i } })
			return
		}
	}
	switch (code) {
		case T_.josephine: l = tracesAt(g, T_.society); break
		case T_.adele: l = at ? loc(g, at) : farthestArkham(g)[0]; break
		case T_.gladys: l = tracesPutLoc(g, T_.funeral); break
		case T_.tamm: l = tracesAt(g, T_.office); break
		case T_.albrecht: l = tracesPutLoc(g, T_.club); break
		case T_.elias:
		case T_.eugene: l = tracesPutLoc(g, T_.station); break
		case T_.lina: l = tracesAt(g, T_.merchant); break
		case T_.matilde: l = tracesPutLoc(g, T_.advertiser); break
		case T_.yang: l = tracesAt(g, T_.church); break
	}
	l ??= loc(g, i?.loc ?? null)
	if (!l) return
	t.story = t.story.filter((x) => x.code !== code)
	t.story.push({ code, loc: l.id, d: 0, h: 0 })
	say(g, `${nameOf(code)} is at ${nameOf(l.code)}.`)
	notice(g, { kind: 'notice', style: 'card', title: `${nameOf(code)} (codex ${TRACES_CODEX[code]?.toUpperCase()})`, code, text: card(code).text })
	return l
}
/** How far a location is from the nearest investigator ("farthest from each investigator" is where this is highest). */
function fromEveryone(g: Game, id: string) {
	return Math.min(...active(g).map((x) => (x.loc ? (distances(g, x.loc)[id] ?? 99) : 99)))
}
/** The Arkham locations farthest from each investigator (more than one in a tie). */
function farthestArkham(g: Game): Location[] {
	const ls = g.locs.filter((l) => isArkham(l.code)).map((l) => ({ l, d: fromEveryone(g, l.id) }))
	const max = Math.max(...ls.map((x) => x.d))
	return ls.filter((x) => x.d === max).map((x) => x.l)
}
/** Crooked Cops — Revelation: put it into play at a connecting location. */
function copsOut(g: Game, i: Investigator) {
	take(g.setAside, T_.cops)
	const opts = connected(g, i.loc!)
	notice(g, { kind: 'notice', style: 'card', title: nameOf(T_.cops), code: T_.cops, text: card(T_.cops).text })
	if (opts.length <= 1) return void tracesSpawn(g, T_.cops, opts[0] ?? i.loc!)
	g.prompt = { kind: 'choose', inv: i.idx, title: 'Crooked Cops: put them into play at a connecting location', options: opts.map((id) => ({ id, label: tracesName(g, id), code: loc(g, id)!.code, back: !loc(g, id)!.revealed })), then: 'tracesSpawnAt', data: T_.cops }
}
const tracesName = (g: Game, id: string) => nameOf(loc(g, id)?.code ?? '')
/** An enemy comes into play at a location (Into the Pit: a Syndicate enemy at an Otherworld location goes onto the Shambler). */
function tracesSpawn(g: Game, code: string, at: string): Enemy | undefined {
	const l = loc(g, at)
	const sh = shamblerOf(g)
	if (g.agenda.stage === 4 && sh && l && isOtherworld(l.code) && hasTrait(code, 'syndicate')) {
		g.traces!.attached.push({ code })
		say(g, `${nameOf(code)} is dragged below: it is attached facedown to the Dimensional Shambler.`)
		return
	}
	const en: Enemy = { uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at, keys: [] }
	g.enemies.push(en)
	say(g, `${nameOf(code)} spawns at ${l ? nameOf(l.code) : 'a location'}.`)
	engageAll(g)
	return en
}
/** The Abductor in play, or set aside. */
function abductorAside(g: Game, e: Enemy) {
	g.enemies = g.enemies.filter((x) => x !== e)
	if (!g.setAside.includes(T_.abductor)) g.setAside.push(T_.abductor)
	say(g, 'The Abductor slips away into the shadows (set aside).')
}
function abductorTo(g: Game, at: string) {
	const e = g.enemies.find((x) => x.code === T_.abductor)
	if (e) {
		e.loc = at
		e.engaged = null
		say(g, `The Abductor moves to ${tracesName(g, at)}.`)
		return engageAll(g)
	}
	take(g.setAside, T_.abductor)
	notice(g, { kind: 'notice', style: 'card', title: 'Abductor', code: T_.abductor, text: card(T_.abductor).text })
	tracesSpawn(g, T_.abductor, at)
}

// ---------------------------------------------------------------- parley and the codex
export function tracesParleyOptions(g: Game, i: Investigator): { code: string; label: string; ok: boolean; why?: string }[] {
	const t = g.traces!
	const out: { code: string; label: string; ok: boolean; why?: string }[] = []
	const blocked = abductorHere(g, i.loc) ? 'The Abductor is here: no one can parley' : ''
	const push = (code: string, label: string, why = '') => out.push({ code, label, ok: !(blocked || why || i.actions < 1), why: blocked || why || (i.actions < 1 ? 'No actions left' : '') })
	for (const s of storyAt(g, i.loc)) {
		const x = TRACES_CODEX[s.code]
		if (!x || t.codex.includes(x)) continue
		const X = x.toUpperCase()
		if (WITNESS_TEST[s.code]) push(s.code, `➤ Parley: test ${SKILL_NAME[WITNESS_TEST[s.code]]} (4) — you may spend 1 clue to make it (1) · codex ${X}`)
		else if (s.code === T_.matilde) {
			const l = loc(g, i.loc)
			push(s.code, `➤ Parley (codex ${X})`, !t.flags.includes('found_bribe') ? 'You haven’t found record of Matilde’s bribe' : l && l.clues > 0 ? 'There are still clues here' : '')
		} else if (s.code !== T_.eugene) push(s.code, `➤ Parley (codex ${X})`)
	}
	for (const e of g.enemies.filter((e) => e.loc === i.loc)) {
		if (e.code === T_.cops) push(`e${e.uid}`, '➤ Parley: spend 2 resources — automatically evade Crooked Cops', i.resources < 2 ? 'Not enough resources' : '')
		if (e.code === T_.enforcer) push(`e${e.uid}`, '➤ Parley: spend 3 resources — discard Hired Enforcer', i.resources < 3 ? 'Not enough resources' : '')
		if (e.code === T_.albrechtE) push(`e${e.uid}`, '➤ Parley: Luck Running Out (he must be hurt)', e.damage < 1 ? 'He has no damage on him yet' : '')
		if (e.code === T_.eugeneE) push(`e${e.uid}`, '➤ Parley: You’re Coming with Me! (he must be exhausted)', !e.exhausted ? 'He must be exhausted' : '')
		if (e.code === T_.linaE) push(`e${e.uid}`, '➤ Parley: Snap Out of It! (you must be engaged with her)', e.engaged !== i.idx ? 'You must be engaged with her' : '')
	}
	return out
}
function tracesParley(g: Game, i: Investigator, code: string): boolean | void {
	const opt = tracesParleyOptions(g, i).find((o) => o.code === code)
	if (!opt?.ok) return false
	g.prompt = null
	spendAction(g, i)
	if (code.startsWith('e')) {
		const e = enemy(g, Number(code.slice(1)))
		if (!e) return false
		say(g, `${i.name} parleys with ${nameOf(e.code)}.`)
		if (e.code === T_.cops) {
			i.resources -= 2
			e.exhausted = true
			e.engaged = null
			say(g, `${i.name} slips the Crooked Cops 2 resources: they look the other way (evaded).`)
		} else if (e.code === T_.enforcer) {
			i.resources -= 3
			g.enemies = g.enemies.filter((x) => x !== e)
			g.encDiscard.push(e.code)
			say(g, `${i.name} pays off the Hired Enforcer (3 resources): discarded.`)
		} else later(g, { k: 'tracesCulpritParley', inv: i.idx, enemy: e.uid })
	} else {
		say(g, `${i.name} parleys with ${nameOf(code)}.`)
		const sk = WITNESS_TEST[code]
		if (sk) {
			if (i.clues >= 1 && !tammHere(g, i.loc))
				g.prompt = {
					kind: 'choose', inv: i.idx, title: `Parley with ${nameOf(code)}: test ${SKILL_NAME[sk]} (4)`,
					options: [
						{ id: '4', label: `Test ${SKILL_NAME[sk]} (${skillValue(g, i, sk)}) against 4` },
						{ id: '1', label: `Spend 1 clue: test against 1` },
					],
					then: 'tracesWitnessTest', data: code,
				}
			else later(g, tracesWitnessTest(g, i, code, 4))
		} else later(g, { k: 'tracesCodex', inv: i.idx, x: TRACES_CODEX[code] })
	}
	later(g, { k: 'tracesAfterParley', inv: i.idx })
}
function tracesWitnessTest(g: Game, i: Investigator, code: string, diff: number): Step {
	return testStep(g, i, WITNESS_TEST[code], diff, 'other', `Parley with ${nameOf(code)}`, { parley: true, onWin: [{ k: 'tracesCodex', inv: i.idx, x: TRACES_CODEX[code] }] })
}
/** Put a story asset in the victory display. */
function storyToVictory(g: Game, code: string) {
	const t = g.traces!
	t.story = t.story.filter((x) => x.code !== code)
	if (!g.victory.includes(code)) g.victory.push(code)
	say(g, `${nameOf(code)} goes to the victory display.`)
}
function seal(g: Game, tok: string) {
	const t = g.traces!
	if (!g.bag.includes(tok)) return say(g, `There is no ${tok.replace('_', ' ')} token in the chaos bag to seal.`)
	take(g.bag, tok)
	t.sealed.push(tok)
	say(g, `A ${tok.replace('_', ' ')} token is sealed on the scenario reference card.`)
	later(g, { k: 'tracesSealed' })
}
/** Read a codex entry (the guide's steps) and apply its effects; the flags answer the guide's questions. */
function tracesCodex(g: Game, i: Investigator, x: string) {
	const t = g.traces!
	const S = (id: string, code: string) => tracesStory(g, id, code)
	const who = Object.keys(TRACES_CODEX).find((c) => TRACES_CODEX[c] === x)!
	if (t.codex.includes(x)) return
	switch (x) {
		case 'a':
		case 'b':
		case 'c':
			S(`codex_${x}_story`, who)
			t.codex.push(x)
			seal(g, SEAL_OF[x])
			return storyToVictory(g, who)
		case 'd': {
			const first = !t.first.includes('d')
			if (first) t.first.push('d'), S('codex_d_story_1', who)
			tracesStory(g, 'codex_d_story_2', who, storyTitle('check_codex_d_first_time'))
			return later(g, { k: 'tracesTammAsk', inv: i.idx })
		}
		case 'e':
			if (!t.flags.includes('found_bribe')) {
				tracesStory(g, 'codex_e_try_again_story', who, storyTitle('ask_found_bribe'))
				return say(g, 'Albrecht refuses to give a straight answer (codex E may be triggered again).')
			}
			tracesStory(g, 'codex_e_story', who, storyTitle('ask_found_bribe'))
			t.codex.push('e')
			t.flags.push('albrecht_is_the_culprit')
			return later(g, { k: 'tracesInterlude' })
		case 'f':
			S('codex_f_story', who)
			t.codex.push('f')
			return storyToVictory(g, who)
		case 'g': {
			if (!t.first.includes('g')) t.first.push('g'), S('codex_g_story_1', who)
			tracesStory(g, 'codex_g_story_2', who, storyTitle('check_codex_g_first_time'))
			const s = t.story.find((y) => y.code === who)
			const here = active(g).filter((y) => y.loc === s?.loc)
			if (here.length <= 1) return later(g, { k: 'tracesYangTest', choice: String((here[0] ?? i).idx) })
			return later(g, { k: 'tracesAsk', p: { kind: 'choose', inv: i.idx, title: 'Vicar Yang: choose an investigator here to test Intellect (3)', options: here.map((y) => ({ id: String(y.idx), label: `${y.name} (Intellect ${skillValue(g, y, 'i')})`, code: y.code })), then: 'tracesYangTest' } })
		}
		case 'h':
			if (!t.flags.includes('glimpsed_another_world')) {
				tracesStory(g, 'codex_h_try_again_story', who, storyTitle('ask_glimpsed_another_world'))
				return say(g, 'Lina refuses to give a straight answer (codex H may be triggered again).')
			}
			tracesStory(g, 'codex_h_story', who, storyTitle('ask_glimpsed_another_world'))
			t.codex.push('h')
			t.flags.push('lina_opened_the_door')
			return later(g, { k: 'tracesInterlude' })
		case 'i': {
			S('codex_i_story', who)
			t.codex.push('i')
			const s = t.story.find((y) => y.code === who)
			const at = s?.loc ?? i.loc!
			take(g.setAside, T_.eugene)
			t.story.push({ code: T_.eugene, loc: at, d: 0, h: 0 })
			notice(g, { kind: 'notice', style: 'card', title: nameOf(T_.eugene), code: T_.eugene, text: card(T_.eugene).text })
			say(g, `Eugene Peel steps onto the platform at ${tracesName(g, at)}.`)
			// search the encounter deck and discard pile for 1 Syndicate enemy per investigator
			now(g, { k: 'tracesSyndicate', inv: i.idx, at, n: players(g) })
			return storyToVictory(g, who)
		}
		case 'j':
			S('codex_j_story', who)
			t.codex.push('j')
			t.flags.push('eugene_not_what_he_seems')
			return later(g, { k: 'tracesInterlude' })
	}
}

// ---------------------------------------------------------------- acts and agendas
function tracesActBack(g: Game) {
	const a = actCard(g)
	say(g, `The act advances: ${a.backName ?? a.name}.`)
	notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: strip(a.back) })
}
/** Act 1 advances after the first sealed token, act 2 after the second. */
function tracesSealed(g: Game) {
	const t = g.traces!
	if (g.act.stage === 1 && t.sealed.length >= 1) tracesAct1(g)
	if (g.act.stage === 2 && t.sealed.length >= 2) tracesAct2(g)
}
/** 1b: the Abductor comes for the Witness farthest from each investigator; Crooked Cops join the Leads deck. */
function tracesAct1(g: Game) {
	const t = g.traces!
	tracesActBack(g)
	g.act.stage = 2
	const ws = witnessesInPlay(g)
	if (ws.length) {
		const max = Math.max(...ws.map((w) => fromEveryone(g, w.loc)))
		const far = ws.filter((w) => fromEveryone(g, w.loc) === max)
		if (new Set(far.map((w) => w.loc)).size === 1) abductorTo(g, far[0].loc)
		else now(g, { k: 'tracesAsk', p: { kind: 'choose', inv: g.lead, title: 'In Shambles: these Witnesses are equally far away. Which one does the Abductor come for?', options: far.map((w) => ({ id: w.loc, label: `${nameOf(w.code)} (${tracesName(g, w.loc)})`, code: w.code })), then: 'tracesAbductorAt' } })
	} else {
		const shown: string[] = []
		while (t.leads.length) {
			const c = t.leads.shift()!
			if (!TRACES_WITNESSES.includes(c)) {
				shown.push(c)
				continue
			}
			const l = storyOut(g, null, c)
			if (l) abductorTo(g, l.id)
			break
		}
		t.leads = shuffle([...t.leads, ...shown], rng(g))
	}
	take(g.setAside, T_.cops)
	t.leads = shuffle([...t.leads, T_.cops], rng(g))
	say(g, 'Crooked Cops are shuffled into the Leads deck.')
	if (g.act.stage === 2 && t.sealed.length >= 2) tracesAct2(g)
}
/** 2b: the Suspects by the two sealed tokens; the funeral home's basement. */
function tracesAct2(g: Game) {
	const t = g.traces!
	tracesActBack(g)
	g.act.stage = 3
	const two = t.sealed.slice(0, 2)
	const has = (x: string) => two.includes(x)
	const add = has('skull') && has('cultist') ? [T_.lina, T_.yang] : has('tablet') && has('cultist') ? [T_.albrecht, T_.matilde] : has('skull') && has('tablet') ? [T_.elias] : []
	for (const c of add) take(g.setAside, c)
	t.leads = shuffle([...t.leads, ...add], rng(g))
	if (add.length) say(g, `${add.map(nameOf).join(' and ')} ${add.length > 1 ? 'are' : 'is'} shuffled into the Leads deck.`)
	if (t.flags.includes('funeral_basement')) {
		const l = g.locs.find((x) => x.code === T_.funeral)
		if (l) {
			take(g.setAside, T_.basement)
			l.code = T_.basement
			say(g, 'Duterte Funeral Home: Something in the Basement.')
			notice(g, { kind: 'notice', style: 'location', title: `${nameOf(T_.basement)} (Something in the Basement)`, code: T_.basement })
		}
	}
}
function tracesAgenda(g: Game) {
	const t = g.traces!
	const a = agendaCard(g)
	g.agenda.doom = 0
	for (const e of g.enemies) e.doom = 0
	for (const l of g.locs) l.doom = 0
	for (const i of g.invs) for (const c of [...i.play, ...i.threat]) c.doom = 0
	say(g, `The agenda advances: ${a.backName ?? a.name}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: strip(a.back) })
	if (g.agenda.stage === 1) {
		// shuffle the Dimensional Madness enemies and treacheries (not the Abductor) into the encounter deck
		const dm = g.setAside.filter((c) => ENC[c]?.set === 'dimensional_madness' && ['enemy', 'treachery'].includes(ENC[c].type) && c !== T_.abductor)
		g.setAside = g.setAside.filter((c) => !dm.includes(c))
		g.encDeck = shuffle([...g.encDeck, ...dm], rng(g))
		g.agenda.stage = 2
		return
	}
	if (g.agenda.stage === 2) {
		for (const i of active(g)) {
			const c = i.deck.shift()
			if (c) abduct(g, { code: c.code, owner: i.idx, uid: c.uid }, `the top of ${i.name}'s deck`)
		}
		const gone = (c: string) => c === T_.mystery || c === T_.square
		g.encDeck = g.encDeck.filter((c) => !gone(c))
		g.encDiscard = g.encDiscard.filter((c) => !gone(c))
		g.encDeck = shuffle([...g.encDeck, ...g.encDiscard], rng(g))
		g.encDiscard = []
		const top = g.encDeck.splice(0, players(g))
		t.leads = shuffle([...t.leads, ...top], rng(g))
		say(g, `The Mystery Deepens and Back to Square One are removed from the game; ${top.length} encounter card${top.length === 1 ? '' : 's'} join the Leads deck.`)
		g.agenda.stage = 3
		return
	}
	// 3b Time's Up / 4b End of the Line: each surviving investigator is killed
	for (const i of active(g)) {
		i.defeated = true
		t.notes.push(`${i.name} was killed.`, `#killed:${i.code}`)
		say(g, `${i.name} is killed.`)
	}
	g.steps = []
	later(g, { k: 'end', res: 'no_resolution' })
}
/** After doom is placed on agendas 2 and 3 (the Abductor hunts the one with most clues) or 4 (the Shambler takes one). */
function tracesDoom(g: Game) {
	const t = g.traces!
	if (g.over) return
	if (g.agenda.stage === 2 || g.agenda.stage === 3) {
		const most = Math.max(...rotate(g).map((x) => x.clues))
		const tied = rotate(g).filter((x) => x.clues === most)
		if (tied.length === 1) return tracesHunted(g, tied[0])
		if (tied.length) g.prompt = { kind: 'choose', inv: g.lead, title: `${agendaCard(g).name}: tied for the most clues. Who reveals a chaos token?`, options: tied.map((x) => ({ id: String(x.idx), label: `${x.name} (${x.clues} clue${x.clues === 1 ? '' : 's'})`, code: x.code })), then: 'tracesMost' }
		return
	}
	if (g.agenda.stage === 4) {
		const sh = shamblerOf(g)
		const pile = sh?.loc ? t.beneath[sh.loc] : undefined
		if (!sh || !pile?.length) return
		const [a] = pile.splice(pick(pile.length, rng(g)), 1)
		t.attached.push(a)
		say(g, 'Into the Pit: the Dimensional Shambler drags another victim from beneath its location.')
	}
}
/** Agendas 2 and 3: the investigator with the most clues reveals a token; a symbol brings the Abductor (or its attack). */
function tracesHunted(g: Game, inv: Investigator) {
	const tok = g.bag[pick(g.bag.length, rng(g))]
	const hit = ['skull', 'cultist', 'tablet', 'elder_thing', 'auto_fail'].includes(tok)
	say(g, `${agendaCard(g).name}: ${inv.name} (most clues) reveals ${tok.replace('_', ' ')}${hit ? ' — the Abductor comes for them!' : '.'}`)
	if (!hit) return
	const e = g.enemies.find((x) => x.code === T_.abductor)
	if (e) return void now(g, { k: 'attack', enemy: e.uid, inv: inv.idx, exhaust: false, force: true })
	take(g.setAside, T_.abductor)
	notice(g, { kind: 'notice', style: 'card', title: 'Abductor', code: T_.abductor, text: card(T_.abductor).text })
	return void now(g, { k: 'spawnEngaged', code: T_.abductor, inv: inv.idx })
}
/** The Culprit (act 3) has no objective: flipping it anyway costs everyone 1 horror (Why are you here?). */
function tracesWhy(g: Game) {
	const a = actCard(g)
	notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: strip(a.back) })
	for (const x of rotate(g)) later(g, { k: 'damage', inv: x.idx, dmg: 0, hor: 1, direct: false, src: 'Why are you here?' })
}

// ---------------------------------------------------------------- Interlude: The Culprit
function tracesInterlude(g: Game) {
	const t = g.traces!
	if (t.culprit) return
	const key = t.flags.includes(CULPRITS.albrecht.flag) ? 'albrecht' : t.flags.includes(CULPRITS.lina.flag) ? 'lina' : t.flags.includes(CULPRITS.eugene.flag) ? 'eugene' : null
	if (!key) return
	const c = CULPRITS[key]
	t.culprit = key
	tracesStory(g, 'culprit_1', T_.pit)
	// the Otherworld locations come into play; everyone moves to Bone Pit
	for (const code of OTHERWORLD) tracesPutLoc(g, code)
	const pit = tracesAt(g, T_.pit)!
	for (const x of active(g)) moveTo(g, x, pit.id)
	// the Abductor becomes the Dimensional Shambler
	const ab = g.enemies.find((e) => e.code === T_.abductor)
	if (ab) g.enemies = g.enemies.filter((e) => e !== ab)
	take(g.setAside, T_.abductor)
	const sh: Enemy = { uid: g.uid++, code: T_.shambler, damage: 0, doom: 0, exhausted: ab?.exhausted ?? false, engaged: null, loc: pit.id, keys: [] }
	g.enemies.push(sh)
	notice(g, { kind: 'notice', style: 'card', title: 'Dimensional Shambler', code: T_.shambler, text: card(T_.shambler).text })
	say(g, 'The Abductor turns: the Dimensional Shambler rises from the Bone Pit.')
	// agenda 4a, Into the Pit (an agenda that advances takes all the doom in play with it, The Cleaner's too)
	g.agenda.stage = 4
	g.agenda.doom = 0
	clearDoom(g)
	const ag = agendaCard(g)
	notice(g, { kind: 'notice', style: 'agenda', title: ag.name, code: ag.code, text: strip(ag.text) })
	// the culprit
	tracesStory(g, c.story, c.enemy, 'Interlude: The Culprit')
	t.story = t.story.filter((s) => s.code !== c.asset)
	t.leads = t.leads.filter((x) => x !== c.asset)
	t.abducted = t.abducted.filter((a) => a.code !== c.asset)
	take(g.setAside, c.asset)
	take(g.setAside, c.enemy)
	say(g, `${nameOf(c.asset)} — the culprit — climbs out of the pit.`)
	tracesSpawn(g, c.enemy, pit.id)
	// something abducts each Suspect at an Arkham location and each card in the Leads deck
	for (const s of [...t.story]) if (TRACES_SUSPECTS.includes(s.code) && isArkham(loc(g, s.loc)?.code ?? '')) abductStory(g, s.code)
	for (const code of t.leads) t.abducted.push({ code })
	if (t.leads.length) say(g, `Something abducts the ${t.leads.length} card${t.leads.length === 1 ? '' : 's'} of the Leads deck.`)
	t.leads = []
	// all abducted cards, shuffled: 1 per investigator onto the Shambler, the rest beneath Bone Pit
	const all = shuffle(t.abducted, rng(g))
	t.abducted = []
	t.attached = all.slice(0, players(g))
	t.beneath[pit.id] = all.slice(players(g))
	say(g, `${t.attached.length} abducted card${t.attached.length === 1 ? ' is' : 's are'} attached to the Shambler; ${t.beneath[pit.id].length} lie beneath Bone Pit.`)
	// act 4a for the culprit
	g.act.stage = 4
	const a = actCard(g)
	notice(g, { kind: 'notice', style: 'act', title: a.name, code: a.code, text: strip(a.text) })
	engageAll(g)
}

// ---------------------------------------------------------------- the culprits
/** The Culprit's Parley: an investigator there tests the skill (4), less 1 per clue spent by the group there (1–4). */
function tracesCulpritParley(g: Game, i: Investigator, uid: number) {
	const e = enemy(g, uid)
	if (!e) return
	const key = (Object.keys(CULPRITS) as (keyof typeof CULPRITS)[]).find((k) => CULPRITS[k].enemy === e.code)!
	notice(g, { kind: 'notice', style: 'story', title: nameOf(e.code + 'b'), code: e.code + 'b', text: strip(card(e.code + 'b').text) })
	const here = active(g).filter((x) => x.loc === e.loc)
	if (here.length <= 1) return void now(g, { k: 'tracesCulpritWho', choice: String((here[0] ?? i).idx), data: uid })
	g.prompt = { kind: 'choose', inv: i.idx, title: `${nameOf(e.code)}: who makes the test (${SKILL_NAME[CULPRITS[key].skill]} 4)?`, options: here.map((x) => ({ id: String(x.idx), label: `${x.name} (${SKILL_NAME[CULPRITS[key].skill]} ${skillValue(g, x, CULPRITS[key].skill)})`, code: x.code })), then: 'tracesCulpritWho', data: uid }
}
function culpritAway(g: Game, e: Enemy, to: string) {
	e.loc = to
	e.engaged = null
	say(g, `${nameOf(e.code)} moves to ${tracesName(g, to)}.`)
	engageAll(g)
}

// ---------------------------------------------------------------- locations
type TLocAb = { what: string; label: string; action: boolean; code?: string; cost?: number }
export function tracesLocAbilities(g: Game, i: Investigator, l: Location): TLocAb[] {
	const t = g.traces!
	const out: TLocAb[] = []
	const clean = active(g).filter((x) => x.loc === l.id)
	const groupClues = clean.reduce((n, x) => n + x.clues, 0)
	const noTamm = !tammHere(g, l.id)
	const cab = [T_.merchant, T_.station, T_.club, T_.funeral, T_.basement, T_.estate].includes(l.code)
	switch (l.code) {
		case T_.office:
			if (canDrawLead(g, i)) out.push({ what: 'lead', label: `Spend ${players(g)} clue${players(g) > 1 ? 's' : ''} as a group: draw the top card of the Leads deck (${t.leads.length} left)`, action: false })
			if (officeTargets(g).length) out.push({ what: 'notes', label: 'Study Aziza’s notes: place clues on a revealed Arkham location with no investigators', action: true })
			break
		case T_.church:
			if (!t.used.includes('church@round')) out.push({ what: 'church', label: 'Rest in the sanctuary: heal 2 horror and draw 2 cards (group limit once per round)', action: true, cost: 2 })
			break
		case T_.society:
			if (!t.used.includes('society@game') && g.encDiscard.some((c) => ENC[c]?.type === 'treachery')) out.push({ what: 'society', label: 'Disturbing stories: draw the topmost treachery in the encounter discard (it gains surge), then discover 2 clues (once per game)', action: true })
			break
		case T_.advertiser:
			if (!t.used.includes('advertiser@game') && l.clues > 0) out.push({ what: 'headlines', label: 'Take 1 direct horror: browse tomorrow’s headlines — discover 2 clues (once per game)', action: true })
			if (!t.flipped.includes(T_.advertiser)) out.push({ what: 'flip', label: 'Draw the top encounter card, then flip: Yesterday’s News', action: true, code: T_.advertiser + 'b' })
			break
		case T_.club:
			out.push({ what: 'flip', label: 'Sit down at a table: Gambling Your Time Away (blackjack)', action: true, code: T_.club + 'b' })
			break
		case T_.funeral:
		case T_.basement:
		case T_.estate:
			if (!t.flipped.includes(l.code) && l.clues === 0) out.push({ what: 'flip', label: `Flip: ${card(l.code + 'b').name}`, action: true, code: l.code + 'b' })
			break
		case T_.door:
			if (!t.flipped.includes(l.code)) {
				if (i.clues >= 2 && noTamm) out.push({ what: 'doorClues', label: 'Spend 2 clues: flip — Across the Threshold', action: true, code: l.code + 'b' })
				out.push({ what: 'doorHorror', label: 'Take 1 horror: flip — Across the Threshold', action: true, code: l.code + 'b' })
			}
			if (t.flags.includes('glimpsed_another_world') && tracesAt(g, T_.perch)) out.push({ what: 'blackDoor', label: 'Pass through the Black Door: move directly to Ethereal Perch', action: true })
			break
		case T_.portal:
			if (g.locs.some((x) => x.revealed && isArkham(x.code))) out.push({ what: 'portalMove', label: 'Take 1 direct horror or damage: move to any revealed Arkham location', action: true })
			if (t.beneath[l.id]?.length) out.push({ what: 'rescue', label: `Rescue a card beneath The Portal at random (${t.beneath[l.id].length}); you may spend 2 clues to rescue another`, action: true })
			break
		case T_.pit:
			if (t.beneath[l.id]?.length && groupClues >= 1 && noTamm) out.push({ what: 'pit', label: `Save those in the pit: spend 1–3 clues as a group — a card beneath Bone Pit goes beneath The Portal for each`, action: true })
			break
	}
	if (cab && !g.test && g.active === i.idx) {
		const ok = g.locs.some((x) => x.id !== l.id && isArkham(x.code) && !g.enemies.some((e) => e.loc === x.id))
		if (ok && i.resources >= 4) out.push({ what: 'cab', label: 'Hire a cab: spend 4 resources — move to an Arkham location with no enemies', action: false })
		if (ok && i.resources >= 2 && i.actions >= 1) out.push({ what: 'cab2', label: 'Hire a cab: spend 1 action and 2 resources — move to an Arkham location with no enemies', action: true })
	}
	return out
}
/** Steer's Office ➤: revealed Arkham locations with no investigators that can take more clues. */
function officeTargets(g: Game) {
	return g.locs.filter((x) => x.revealed && isArkham(x.code) && !active(g).some((i) => i.loc === x.id) && x.clues < clueValue(g, x.code))
}
const tLocOpts = (g: Game, ls: Location[]): Option[] => ls.map((x) => ({ id: x.id, label: nameOf(x.code), code: x.code, back: !x.revealed }))
function tracesLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const t = g.traces!
	switch (what) {
		case 'lead': {
			let need = players(g)
			for (const x of [i, ...active(g).filter((x) => x.loc === l.id && x !== i)]) {
				const k = Math.min(need, x.clues)
				x.clues -= k
				need -= k
			}
			const code = t.leads.shift()
			if (!code) return
			say(g, `${i.name} follows up a lead from Aziza’s files: ${nameOf(code)}.`)
			return tracesLeadOut(g, i, code)
		}
		case 'notes': {
			const opts = officeTargets(g)
			if (opts.length === 1) return void now(g, { k: 'tracesNotes', inv: i.idx, choice: opts[0].id })
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Aziza’s notes: place clues on which location?', options: tLocOpts(g, opts), then: 'tracesNotes' }
			return
		}
		case 'church':
			t.used.push('church@round')
			i.horror = Math.max(0, i.horror - 2)
			drawPlayer(g, i, 2)
			return say(g, `${i.name} rests in South Church: heals 2 horror and draws 2 cards.`)
		case 'society': {
			t.used.push('society@game')
			const k = [...g.encDiscard].reverse().findIndex((c) => ENC[c]?.type === 'treachery')
			// "Then": the clues only come if a treachery was drawn
			if (k >= 0) {
				now(g, { k: 'discoverHere', inv: i.idx, n: 2 })
				const idx = g.encDiscard.length - 1 - k
				const [c] = g.encDiscard.splice(idx, 1)
				say(g, `${i.name} hears disturbing stories of Arkham's past: ${nameOf(c)} (it gains surge).`)
				now(g, { k: 'revealEnc', inv: i.idx, code: c }, { k: 'surge', inv: i.idx })
			}
			return
		}
		case 'headlines':
			t.used.push('advertiser@game')
			now(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: true, src: 'Arkham Advertiser' }, { k: 'discoverHere', inv: i.idx, n: 2 })
			return
		case 'flip':
			return tracesFlip(g, i, l)
		case 'doorClues':
			i.clues -= 2
			return tracesFlip(g, i, l)
		case 'doorHorror':
			now(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Beyond the Black Door' })
			return tracesFlip(g, i, l)
		case 'blackDoor': {
			const perch = tracesAt(g, T_.perch)
			if (perch) {
				say(g, `${i.name} passes through the Black Door.`)
				moveTo(g, i, perch.id)
			}
			return
		}
		case 'portalMove': {
			const opts = g.locs.filter((x) => x.revealed && isArkham(x.code))
			g.prompt = { kind: 'choose', inv: i.idx, title: 'The Portal: step back into Arkham — where?', options: tLocOpts(g, opts), then: 'tracesPortalTo' }
			return
		}
		case 'rescue':
			rescue(g, i, t.beneath[l.id] ?? [])
			if ((t.beneath[l.id]?.length ?? 0) > 0 && i.clues >= 2 && !tammHere(g, l.id)) later(g, { k: 'tracesAsk', p: { kind: 'choose', inv: i.idx, title: 'The Portal: spend 2 clues to rescue another card?', options: [{ id: 'yes', label: `Spend 2 clues: rescue another (${t.beneath[l.id].length} left)` }], then: 'tracesRescueMore', optional: true } })
			return
		case 'pit': {
			const max = Math.min(3, t.beneath[l.id]?.length ?? 0, active(g).filter((x) => x.loc === l.id).reduce((n, x) => n + x.clues, 0))
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Bone Pit: spend how many clues (as a group)?', text: 'For each clue spent, a card beneath Bone Pit (at random) is placed beneath The Portal, where it can be rescued.', options: [1, 2, 3].map((n) => ({ id: String(n), label: `${n} clue${n > 1 ? 's' : ''}`, disabled: n > max })), then: 'tracesPit' }
			return
		}
		case 'cab':
		case 'cab2': {
			i.resources -= what === 'cab' ? 4 : 2
			const opts = g.locs.filter((x) => x.id !== l.id && isArkham(x.code) && !g.enemies.some((e) => e.loc === x.id))
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Hire a cab: where to?', options: tLocOpts(g, opts), then: 'pickMove' }
			return
		}
	}
}
/** A location's story side: flip it and resolve its text. */
function tracesFlip(g: Game, i: Investigator, l: Location) {
	const t = g.traces!
	const b = l.code + 'b'
	const show = () => notice(g, { kind: 'notice', style: 'story', title: nameOf(b), code: b, text: strip(card(b).text) })
	switch (l.code) {
		case T_.advertiser:
			// draw the top card of the encounter deck; after resolving it, Yesterday's News
			drawEncounter(g, i)
			later(g, { k: 'tracesNews', inv: i.idx })
			return
		case T_.club:
			show()
			return later(g, { k: 'tracesBlackjack', inv: i.idx, left: active(g).filter((x) => x.loc === l.id).map((x) => x.idx) })
		case T_.funeral:
			show()
			t.flipped.push(l.code)
			if (!t.flags.includes('funeral_basement')) t.flags.push('funeral_basement')
			t.notes.push('The investigators found something strange in the funeral home basement.')
			return say(g, 'A Glimpse Beyond: you found something strange in the funeral home basement.')
		case T_.basement:
		case T_.door: {
			show()
			t.flipped.push(l.code)
			const perch = tracesPutLoc(g, T_.perch)
			for (const x of active(g).filter((x) => x.loc === l.id)) moveTo(g, x, perch.id)
			// shuffle any remaining set-aside copies of Lost to the Darkness into the encounter deck
			const lost = g.setAside.filter((c) => c === T_.lost)
			g.setAside = g.setAside.filter((c) => c !== T_.lost)
			if (lost.length) g.encDeck = shuffle([...g.encDeck, ...lost], rng(g))
			if (l.code === T_.door && !t.flags.includes('glimpsed_another_world')) {
				t.flags.push('glimpsed_another_world')
				t.notes.push('The investigators glimpsed another world.')
			}
			return say(g, `${nameOf(b)}: the world tears open beneath your feet.`)
		}
		case T_.estate: {
			show()
			// Unlocking the Truth: swap with Meiger Estate (Beyond the Black Door), keeping all tokens
			take(g.setAside, T_.door)
			l.code = T_.door
			notice(g, { kind: 'notice', style: 'location', title: `${nameOf(T_.door)} (Beyond the Black Door)`, code: T_.door })
			return say(g, 'Meiger Estate: Beyond the Black Door.')
		}
	}
}

// ---------------------------------------------------------------- chaos tokens
function tracesToken(g: Game, tok: string, i: Investigator, hard: boolean): { v: number; note: string; again?: boolean } | null {
	const l = loc(g, i.loc)
	const other = !!l && isOtherworld(l.code)
	switch (tok) {
		case 'skull':
			return { v: hard ? -3 : -2, note: hard ? 'After this test resolves, a Monster enemy at your location attacks you.' : 'If you fail, a Monster enemy at your location attacks you.' }
		case 'cultist': {
			const syn = g.enemies.some((e) => e.loc === i.loc && hasTrait(e.code, 'syndicate'))
			return { v: hard ? -2 : -1, note: syn ? 'A Syndicate enemy is here: reveal another token.' : 'If there is a Syndicate enemy at your location, reveal another token.', again: syn }
		}
		case 'tablet':
			return { v: other ? (hard ? -5 : -4) : hard ? -3 : -2, note: other ? 'You are at an Otherworld location.' : '' }
		case 'elder_thing':
			return { v: hard ? -5 : -4, note: hard ? 'If you fail, choose an Ally or Witness asset: something abducts it.' : 'If you fail, deal 1 horror to a Witness asset in play.' }
	}
	return null
}
function tracesTokenAfter(g: Game, tok: string, success: boolean, hard: boolean, i: Investigator): Step[] {
	if (tok === 'skull' && (hard || !success)) {
		const ms = g.enemies.filter((e) => e.loc === i.loc && hasTrait(e.code, 'monster'))
		if (ms.length === 1) return [{ k: 'attack', enemy: ms[0].uid, inv: i.idx, exhaust: false, force: true }]
		if (ms.length) return [{ k: 'tracesAsk', p: { kind: 'choose', inv: i.idx, title: 'Skull: which Monster at your location attacks you?', options: ms.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })), then: 'tracesSkull' } }]
	}
	if (tok === 'elder_thing' && !success) return [{ k: 'tracesElder', inv: i.idx, hard }]
	return []
}

// ---------------------------------------------------------------- tests, enemies
function tracesTestDone(g: Game, t: SkillTest): Step[] {
	const out: Step[] = []
	if ((t.kind === 'fight' || t.kind === 'evade') && typeof t.target === 'number') {
		const e = enemy(g, t.target)
		if (e) {
			const txt = card(e.code).text ?? ''
			// Abductor: when you successfully fight or evade it, set it aside (an automatic evasion is no successful test)
			if (t.success && e.code === T_.abductor) out.push({ k: 'tracesAbductorAside', enemy: e.uid })
			if (t.kind === 'fight' && !t.success && !e.exhausted && /\bRetaliate\b/.test(txt)) {
				say(g, `${nameOf(e.code)} retaliates!`)
				out.push({ k: 'attack', enemy: e.uid, inv: t.inv, exhaust: false, force: true })
			}
			if (t.kind === 'evade' && !t.success && !e.exhausted && /\bAlert\b/.test(txt)) {
				say(g, `${nameOf(e.code)} is alert — it lashes out!`)
				out.push({ k: 'attack', enemy: e.uid, inv: t.inv, exhaust: false, force: true })
			}
		}
	}
	return out
}
/** Damage dealt to an enemy: the Abductor slips away, the Shambler sheds a victim and heals. True if handled. */
function tracesHit(g: Game, i: Investigator, e: Enemy, n: number): boolean {
	const t = g.traces!
	// it has no health ("–"): damage does nothing to it, only a successful fight or evade sends it away (tracesTestDone)
	if (e.code === T_.abductor) {
		say(g, 'Nothing you do can hurt the Abductor.')
		return true
	}
	if (e.code !== T_.shambler || n < 1) return false
	// Forced - when you deal damage to it: remove 1 attached card from the game, then heal 2 damage
	if (t.attached.length) {
		const [a] = t.attached.splice(pick(t.attached.length, rng(g)), 1)
		t.lost.push(a.code)
		e.damage = Math.max(0, e.damage - 2)
		say(g, `The Shambler sheds ${nameOf(a.code)} — lost to the void (removed from the game) — and heals 2 damage.`)
	}
	e.damage += n
	say(g, `${i.name} deals ${n} damage to the Dimensional Shambler.`)
	if (e.damage < enemyHp(g, e)) return true
	say(g, 'The Dimensional Shambler is defeated!')
	g.enemies = g.enemies.filter((x) => x !== e)
	g.victory.push(e.code)
	return true
}
/** After an enemy is defeated: the culprit (→R4), a Syndicate enemy at Eugene Peel's location (codex J). */
function tracesDefeated(g: Game, i: Investigator, e: Enemy): boolean {
	const t = g.traces!
	if (t.culprit && e.code === CULPRITS[t.culprit].enemy) {
		g.enemies = g.enemies.filter((x) => x !== e)
		say(g, `${nameOf(e.code)} is dead. The culprit can't be brought back to face justice.`)
		g.steps = []
		later(g, { k: 'end', res: 'R4' })
		return true
	}
	if (hasTrait(e.code, 'syndicate') && !t.codex.includes('j') && storyAt(g, e.loc).some((s) => s.code === T_.eugene) && !abductorHere(g, e.loc)) {
		// the reaction belongs to an investigator at Eugene Peel's location
		const who = active(g).find((x) => x.idx === i.idx && x.loc === e.loc) ?? active(g).find((x) => x.loc === e.loc)
		if (who) later(g, { k: 'tracesAsk', p: { kind: 'choose', inv: who.idx, title: 'Eugene Peel: his cultists are down. Parley with him (codex J)?', options: [{ id: 'yes', label: 'Parley with Eugene Peel (codex J)', code: T_.eugene }], then: 'tracesJ', optional: true } })
	}
	return false
}
/** Train Station: after you successfully investigate it, instead of discovering clues, you may bring out a Syndicate. */
function tracesInvestigated(g: Game, i: Investigator, l: Location, extra: number): boolean {
	if (l.code !== T_.station || !hasSyndicate(g)) return false
	g.prompt = {
		kind: 'choose', inv: i.idx, title: 'Train Station: instead of discovering clues…',
		options: [
			{ id: 'clues', label: 'Discover clues as usual' },
			{ id: 'syndicate', label: 'Search the encounter deck and discard pile for a Syndicate enemy and spawn it here' },
		],
		then: 'tracesStation', data: 1 + extra,
	}
	return true
}
const hasSyndicate = (g: Game) => [...g.encDeck, ...g.encDiscard].some((c) => ENC[c]?.type === 'enemy' && hasTrait(c, 'syndicate'))
function tracesAfterAttack(g: Game, e: Enemy, i: Investigator) {
	// Abductor: after it attacks you, something abducts an Ally or Witness asset here; set it aside
	if (e.code === T_.abductor) return void later(g, { k: 'tracesAbductorTakes', enemy: e.uid })
	// Ambushing Shadow: lose 1 clue or discard 1 card at random
	if (e.code === T_.ambushing && !isOut(i)) {
		const opts: Option[] = [{ id: 'clue', label: 'Lose 1 clue', disabled: i.clues < 1 }, { id: 'card', label: 'Discard 1 card at random from your hand', disabled: !i.hand.length }]
		if (opts.some((o) => !o.disabled)) later(g, { k: 'tracesAsk', p: { kind: 'choose', inv: i.idx, title: 'Ambushing Shadow: you must either', options: opts, then: 'tracesAmbush' } })
	}
	// Those Which Grasp: choose an asset you control; something abducts it
	if (e.code === T_.grasp && !isOut(i)) {
		const as = i.play.filter((c) => !PCARDS[c.code]?.permanent)
		if (as.length) later(g, { k: 'tracesAsk', p: { kind: 'choose', inv: i.idx, title: 'Those Which Grasp: choose an asset you control — something abducts it', options: as.map((c) => ({ id: `p:${c.uid}`, label: nameOf(c.code), code: c.code })), then: 'tracesAbductPick' } })
	}
}
/** Patrol and Hunter in the enemy phase. */
function tracesHunters(g: Game) {
	for (const e of g.enemies) {
		if (e.engaged != null || e.exhausted || !e.loc) continue
		const txt = card(e.code).text ?? ''
		let goals: string[] = []
		if (e.code === T_.shambler) {
			const t = g.traces!
			const most = Math.max(0, ...Object.values(t.beneath).map((p) => p.length))
			if (most > 0) goals = Object.keys(t.beneath).filter((id) => t.beneath[id].length === most && loc(g, id))
		} else if (e.code === T_.cleaner) goals = g.locs.filter((l) => l.clues > 0).map((l) => l.id)
		else if (/Hunter\./.test(txt)) goals = active(g).map((x) => x.loc!).filter(Boolean)
		if (!goals.length || goals.includes(e.loc)) continue
		const d = distances(g, e.loc)
		const goal = [...goals].filter((x) => d[x] != null).sort((a, b) => d[a] - d[b])[0]
		if (!goal) continue
		const back = distances(g, goal)
		const step = connected(g, e.loc).sort((a, b) => (back[a] ?? 99) - (back[b] ?? 99))[0]
		if (step) {
			e.loc = step
			say(g, `${nameOf(e.code)} moves to ${tracesName(g, step)}.`)
		}
	}
	engageAll(g)
}
/** Enemies drawn from the encounter deck (or the Leads deck): The Cleaner's spawn, Approaching Shadow, Crooked Cops. */
function tracesEnemyDrawn(g: Game, i: Investigator, code: string) {
	if (code === T_.cops) return copsOut(g, i)
	if (code === T_.cleaner) {
		const withClues = g.locs.filter((l) => isArkham(l.code) && l.clues > 0)
		const empty = withClues.filter((l) => !active(g).some((x) => x.loc === l.id))
		const at = empty.length ? empty : withClues
		if (!at.length) {
			g.encDiscard.push(code)
			return say(g, 'The Cleaner finds nothing to clean up (discarded).')
		}
		if (at.length === 1) return void tracesSpawn(g, code, at[0].id)
		g.prompt = { kind: 'choose', inv: i.idx, title: 'The Cleaner: spawn him at which Arkham location with clues?', options: tLocOpts(g, at), then: 'tracesSpawnAt', data: code }
		return
	}
	// Approaching Shadow: a non-aloof enemy drawn spawns engaged with you and attacks
	const aloof = /\bAloof\b/.test(card(code).text ?? '')
	const shadowed = !aloof && [i, ...active(g).filter((x) => x !== i)].find((x) => x.threat.some((c) => c.code === T_.shadow))
	if (shadowed) {
		const sc = shadowed.threat.find((c) => c.code === T_.shadow)!
		shadowed.threat = shadowed.threat.filter((c) => c !== sc)
		g.encDiscard.push(T_.shadow)
		say(g, `Approaching Shadow: ${nameOf(code)} falls on ${shadowed.name}!`)
		const l = loc(g, shadowed.loc)
		if (g.agenda.stage === 4 && l && isOtherworld(l.code) && hasTrait(code, 'syndicate') && shamblerOf(g)) return void tracesSpawn(g, code, l.id)
		const e: Enemy = { uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: shadowed.loc, keys: [] }
		g.enemies.push(e)
		now(g, { k: 'attack', enemy: e.uid, inv: shadowed.idx, exhaust: false, force: true })
		engage(g, e, shadowed)
		return
	}
	const l = loc(g, i.loc)
	if (g.agenda.stage === 4 && l && isOtherworld(l.code) && hasTrait(code, 'syndicate') && shamblerOf(g)) return void tracesSpawn(g, code, l.id)
	spawnEngaged(g, code, i)
}
function rainAt(g: Game, at: string) {
	g.traces!.rain.push(at)
	say(g, `Heavy Rain falls on ${tracesName(g, at)} (+1 shroud; only 1 clue at a time).`)
}
function tracesTreachery(g: Game, i: Investigator, code: string, surge: () => void): boolean {
	const t = g.traces!
	const name = nameOf(code)
	const l = loc(g, i.loc)
	switch (code) {
		case T_.mystery:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'i', 4, 'treachery', name, { onFail: [{ k: 'tracesMystery', inv: i.idx }] }))
			return true
		case T_.square:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 1 + Math.min(3, i.clues), 'treachery', name, { onFail: [{ k: 'tracesLose', inv: i.idx, n: 3 }] }))
			return true
		case T_.rain: {
			const free = g.locs.filter((x) => x.clues > 0 && !t.rain.includes(x.id))
			if (!free.length) {
				g.encDiscard.push(code)
				surge()
				return true
			}
			const d = i.loc ? distances(g, i.loc) : {}
			const near = Math.min(...free.map((x) => d[x.id] ?? 99))
			const at = free.filter((x) => (d[x.id] ?? 99) === near)
			if (at.length === 1) rainAt(g, at[0].id)
			else g.prompt = { kind: 'choose', inv: g.lead, title: 'Heavy Rain: which of the nearest locations with clues?', options: tLocOpts(g, at), then: 'tracesRainAt' }
			return true
		}
		case T_.heat:
		case T_.shadow:
			if (i.threat.some((c) => c.code === code)) {
				g.encDiscard.push(code)
				say(g, `${name}: limit 1 per investigator (discarded).`)
				return true
			}
			i.threat.push(threatCard(g, code, i.idx))
			say(g, `${name} goes into ${i.name}'s threat area.`)
			return true
		case T_.shoulder: {
			g.encDiscard.push(code)
			const allies = allyOrWitness(g, i.loc, false)
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Over Your Shoulder (Peril): you must decide', options: [...allies.map((o) => ({ ...o, label: `Something abducts ${o.label}` })), { id: 'horror', label: 'Take 1 direct horror' }], then: 'tracesShoulder' }
			return true
		}
		case T_.evidence:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 3, 'treachery', name, { onFail: [{ k: 'tracesEither', inv: i.idx, code }] }))
			return true
		case T_.lockedOut:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'a', 3, 'treachery', name, { onFail: [{ k: 'tracesEither', inv: i.idx, code }] }))
			return true
		case T_.blight:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 4, 'treachery', name, { onFail: [{ k: 'tracesBlight', inv: i.idx }] }))
			return true
		case T_.lost:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'c', abductedAll(g).length, 'treachery', name, { onFail: [{ k: 'damage', inv: i.idx, dmg: 2, hor: 0, direct: false, src: name }] }))
			return true
		case T_.void:
			g.encDiscard.push(code)
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Hungry Void (Peril): you must decide', options: [{ id: 'hurt', label: 'Take 1 damage and 1 horror' }, { id: 'doom', label: 'Place 1 doom on the current agenda (it can advance)' }], then: 'tracesVoid' }
			return true
	}
	void l
	return false
}
/** Drawing Heat: after you leave a location with unengaged non-Elite enemies, they ready and follow you. */
function tracesMoved(g: Game, i: Investigator, from: string | null, to: string) {
	if (!from || from === to || !i.threat.some((c) => c.code === T_.heat)) return
	for (const e of g.enemies.filter((e) => e.loc === from && e.engaged == null && !hasTrait(e.code, 'elite'))) {
		e.exhausted = false
		e.loc = to
		say(g, `Drawing Heat: ${nameOf(e.code)} follows ${i.name}.`)
	}
}
function tracesTurnStart(g: Game, i: Investigator) {
	const t = g.traces!
	const n = t.lose[i.idx] ?? 0
	if (n) {
		i.actions = Math.max(0, i.actions - n)
		delete t.lose[i.idx]
		say(g, `Locked Out: ${i.name} loses ${n} action${n > 1 ? 's' : ''}.`)
	}
}
/** A location revealed: Ethereal Perch brings the other Otherworld locations. */
function tracesRevealed(g: Game, l: Location) {
	if (l.code === T_.perch) for (const c of OTHERWORLD) if (g.setAside.includes(c)) tracesPutLoc(g, c)
}

// ---------------------------------------------------------------- the end of phases and rounds
function tracesInvEnds(g: Game) {
	const steps: Step[] = []
	for (const x of rotate(g)) {
		const l = loc(g, x.loc)
		if (!l?.revealed) continue
		// French Hill: test Willpower (1 + its clues); fail: discard 1 card at random
		if (l.code === T_.french) steps.push(testStep(g, x, 'w', 1 + l.clues, 'treachery', 'French Hill', { onFail: [{ k: 'tracesRandomDiscard', inv: x.idx }] }))
		// Bone Pit: take 1 damage or 1 horror
		if (l.code === T_.pit) steps.push({ k: 'tracesAsk', p: { kind: 'choose', inv: x.idx, title: 'Bone Pit: the ooze drags at you — take 1 damage or 1 horror', options: [{ id: 'd', label: 'Take 1 damage' }, { id: 'h', label: 'Take 1 horror' }], then: 'tracesPitHurt' } })
	}
	now(g, ...steps)
}
function tracesEnemyEnds(g: Game) {
	const sh = shamblerOf(g)
	const steps: Step[] = []
	for (const e of [...g.enemies]) {
		// the culprit: if the Shambler is at their location, 1 damage
		if (g.traces!.culprit && e.code === CULPRITS[g.traces!.culprit].enemy && sh && sh.loc === e.loc) {
			say(g, `The Shambler mauls ${nameOf(e.code)}.`)
			steps.push({ k: 'tracesCulpritHurt', enemy: e.uid })
		}
		// The Cleaner: flip 1 clue at his location to its doom side, onto him
		if (e.code === T_.cleaner && !e.exhausted) {
			const l = loc(g, e.loc)
			if (l && l.clues > 0) {
				l.clues--
				e.doom++
				say(g, `The Cleaner tidies up ${nameOf(l.code)}: a clue becomes doom on him.`)
				// (the agenda only advances when doom is counted, in the mythos phase)
			}
		}
		// the Abductor: something abducts an Ally or Witness asset here; set it aside
		if (e.code === T_.abductor) steps.push({ k: 'tracesAbductorTakes', enemy: e.uid })
	}
	now(g, ...steps)
}
function tracesRoundEnds(g: Game) {
	const t = g.traces!
	t.used = t.used.filter((u) => !u.endsWith('@round'))
	// Heavy Rain: discard at the end of the round
	if (t.rain.length) {
		for (const _ of t.rain) g.encDiscard.push(T_.rain)
		t.rain = []
		say(g, 'The rain lets up.')
	}
	// acts 1 and 2: no Witness in play and an empty Leads deck — everyone is defeated
	if ((g.act.stage === 1 || g.act.stage === 2) && !witnessesInPlay(g).length && !t.leads.length) {
		const a = actCard(g)
		notice(g, { kind: 'notice', style: 'act', title: a.name, code: a.code, text: 'There are no Witnesses in play and the Leads deck is empty: the trail has gone cold. Each surviving investigator is defeated.' })
		for (const x of active(g)) {
			x.defeated = true
			say(g, `${x.name} is defeated: the trail has gone cold.`)
		}
		g.steps = []
		return later(g, { k: 'end', res: 'no_resolution' })
	}
	// act 4a: the Shambler in the victory display and the culprit at an Arkham location
	const c = culpritOf(g)
	if (g.act.stage === 4 && t.culprit && g.victory.includes(T_.shambler) && c && isArkham(loc(g, c.loc)?.code ?? '')) {
		const a = actCard(g)
		notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: strip(a.back) })
		g.steps = []
		return later(g, { k: 'end', res: CULPRITS[t.culprit].res })
	}
	// Ethereal Perch: place clues up to its clue value. (Both happen when the round ends, so the order is the lead's: the
	// act first, and a Perch without clues still counts for Victory 1.)
	const perch = tracesAt(g, T_.perch)
	if (perch?.revealed) perch.clues = Math.max(perch.clues, clueValue(g, perch.code))
}
function tracesEnding(g: Game, res: string) {
	const t = g.traces!
	const log = [...t.notes]
	const chain: string[] = []
	let pool = 0
	if (res === 'no_resolution' || !['R1', 'R2', 'R3', 'R4'].includes(res)) {
		res = 'no_resolution'
		chain.push(res)
		log.push('The investigators failed to solve the case.', '#failed_to_solve_the_case', 'The investigators lose.')
	} else {
		chain.push(res, 'R5')
		log.push(
			{ R1: 'The investigators saved Lina Husserl.', R2: 'The investigators stopped Eugene Peel.', R3: 'The investigators stopped Albrecht Husserl.', R4: 'The culprit is still at large.' }[res]!,
			`#${{ R1: 'saved_lina_husserl', R2: 'stopped_eugene_peel', R3: 'stopped_albrecht_husserl', R4: 'the_culprit_is_still_at_large' }[res]}`,
		)
		pool = g.victory.filter(isStoryAsset).length
		const aziza = g.invs.find((x) => !x.defeated && x.play.some((c) => c.code === T_.aziza))
		if (aziza) log.push(`Aziza Steer was under ${aziza.name}’s control: the investigators earn Aziza Steer (Hardboiled).`, '#aziza_reward')
	}
	for (const c of t.lost) log.push(`${nameOf(c)} was left behind in the Otherworld.`)
	g.over = { resolution: res, xp: 0, trauma: {}, bonusXp: 0, bonusPool: pool, log, chain }
	g.prompt = null
	g.steps = []
	return res
}

// ---------------------------------------------------------------- the scenario's steps
function tracesStep(g: Game, s: Step) {
	const t = g.traces!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	switch (s.k) {
		case 'tracesAsk':
			if (s.p.kind === 'choose' && !s.p.options.length) return
			if (s.p.kind === 'choose' && 'inv' in s.p && isOut(g.invs[s.p.inv]) && !s.p.optional) return
			g.prompt = s.p
			return
		case 'tracesDoom':
			return tracesDoom(g)
		case 'tracesInvEnds':
			return tracesInvEnds(g)
		case 'tracesEnemyEnds':
			return tracesEnemyEnds(g)
		case 'tracesRoundEnds':
			return tracesRoundEnds(g)
		case 'tracesSealed':
			return tracesSealed(g)
		case 'tracesInterlude':
			return tracesInterlude(g)
		case 'tracesCodex':
			if (i) tracesCodex(g, i, s.x)
			return
		case 'tracesWitnessTest':
			if (!i) return
			if (s.choice === '1') {
				i.clues--
				say(g, `${i.name} spends 1 clue.`)
			}
			return now(g, tracesWitnessTest(g, i, s.data, Number(s.choice)))
		case 'tracesAfterParley': {
			// Crooked Cops: after an investigator parleys, they move directly to that investigator's location
			if (!i || isOut(i)) return
			for (const e of g.enemies.filter((e) => e.code === T_.cops && e.loc !== i.loc)) {
				e.loc = i.loc
				e.engaged = null
				say(g, 'The Crooked Cops turn up — they’ve been following you.')
			}
			return engageAll(g)
		}
		case 'tracesTammAsk': {
			const tamm = t.story.find((x) => x.code === T_.tamm)
			const rich = active(g).filter((x) => x.loc === tamm?.loc && x.resources >= 4)
			if (!rich.length) return say(g, 'No one here can pay Charles Tamm (codex D may be triggered again).')
			g.prompt = { kind: 'choose', inv: s.inv, title: 'Charles Tamm: “Well? Do we have a deal?” — who spends 4 resources?', options: rich.map((x) => ({ id: String(x.idx), label: `${x.name} (${x.resources} resources)`, code: x.code })), then: 'tracesTammPay', optional: true }
			return
		}
		case 'tracesTammPay': {
			if (s.choice === 'skip') return say(g, 'Charles Tamm shrugs (codex D may be triggered again).')
			const x = g.invs[Number(s.choice)]
			if (!x || x.resources < 4) return
			x.resources -= 4
			say(g, `${x.name} pays Charles Tamm 4 resources: he turns in early tonight.`)
			t.codex.push('d')
			return storyToVictory(g, T_.tamm)
		}
		case 'tracesYangTest': {
			const x = g.invs[Number(s.choice)]
			if (!x) return
			return now(g, testStep(g, x, 'i', 3, 'other', 'Convince Vicar Yang', { parley: true, onWin: [{ k: 'tracesYangWin', inv: x.idx }], onFail: [{ k: 'say', text: 'The vicar will need more convincing (codex G may be triggered again).' }] }))
		}
		case 'tracesYangWin':
			if (t.codex.includes('g')) return
			tracesStory(g, 'codex_g_success', T_.yang, storyTitle('check_codex_g_first_time'))
			t.codex.push('g')
			tracesPutLoc(g, T_.estate)
			return storyToVictory(g, T_.yang)
		case 'tracesJ':
			if (s.choice !== 'yes' || !i || t.codex.includes('j')) return
			say(g, `${i.name} parleys with Eugene Peel.`)
			tracesCodex(g, i, 'j')
			return later(g, { k: 'tracesAfterParley', inv: i.idx })
		case 'tracesSpawnAt':
			return void tracesSpawn(g, s.data, s.choice)
		case 'tracesNotes': {
			const l = loc(g, s.choice)
			if (!l) return
			const k = Math.min(players(g), clueValue(g, l.code) - l.clues)
			l.clues += Math.max(0, k)
			return say(g, `${i?.name ?? 'You'} study Aziza’s notes: ${k} clue${k === 1 ? '' : 's'} on ${nameOf(l.code)}.`)
		}
		case 'tracesNews': {
			const l = tracesAt(g, T_.advertiser)
			if (!l || t.flipped.includes(T_.advertiser)) return
			notice(g, { kind: 'notice', style: 'story', title: nameOf(T_.advertiser + 'b'), code: T_.advertiser + 'b', text: strip(card(T_.advertiser + 'b').text) })
			t.flipped.push(T_.advertiser)
			if (!t.flags.includes('found_bribe')) {
				t.flags.push('found_bribe')
				t.notes.push('The investigators found record of Matilde’s bribe.')
			}
			return say(g, 'Yesterday’s News: you found record of Matilde’s bribe.')
		}
		case 'tracesBlackjack': {
			const left = (s.left as number[]).filter((n) => g.invs[n] && !isOut(g.invs[n]) && g.invs[n].resources >= 2)
			if (!left.length) return say(g, 'The tables at the Tick-Tock Club go quiet.')
			const x = g.invs[left[0]]
			g.prompt = { kind: 'choose', inv: x.idx, title: `Tick-Tock Club: ${x.name}, spend 2 resources to play blackjack?`, text: 'Reveal chaos tokens one at a time until you stop: each symbol counts 5, the auto-fail 10, the elder sign 1 or 11, numbers by their value without the sign. 18 or less: +3 resources · 19: +4 · 20: +5 · 21: +8 · 22 or more: bust.', options: [{ id: 'play', label: 'Play (2 resources)' }], then: 'tracesDeal', optional: true, data: left.slice(1) }
			return
		}
		case 'tracesDeal': {
			if (i && s.choice === 'play') {
				i.resources -= 2
				now(g, { k: 'tracesHit21', inv: i.idx, tokens: [] })
			}
			return later(g, { k: 'tracesBlackjack', left: s.data })
		}
		case 'tracesHit21': {
			if (!i) return
			// the tokens revealed stay out of the bag until this investigator stops
			const bag = [...g.bag]
			for (const x of s.tokens as string[]) take(bag, x)
			if (!bag.length) return now(g, { k: 'tracesStand', inv: i.idx, tokens: s.tokens })
			const toks = [...(s.tokens as string[]), bag[pick(bag.length, rng(g))]]
			const total = blackjackTotal(toks)
			say(g, `${i.name} draws ${toks[toks.length - 1].replace('_', ' ')}: ${total}.`)
			if (total > 21 || total === 21) return now(g, { k: 'tracesStand', inv: i.idx, tokens: toks })
			g.prompt = { kind: 'choose', inv: i.idx, title: `Blackjack: ${total} (${toks.map((x) => x.replace('_', ' ')).join(', ')})`, options: [{ id: 'hit', label: 'Draw another token' }, { id: 'stand', label: `Stop at ${total}` }], then: 'tracesHitOrStand', data: toks }
			return
		}
		case 'tracesHitOrStand':
			return now(g, { k: s.choice === 'hit' ? 'tracesHit21' : 'tracesStand', inv: s.inv, tokens: s.data })
		case 'tracesStand': {
			if (!i) return
			const total = blackjackTotal(s.tokens)
			const win = total > 21 ? 0 : total === 21 ? 8 : total === 20 ? 5 : total === 19 ? 4 : 3
			i.resources += win
			return say(g, total > 21 ? `${i.name} busts with ${total}.` : `${i.name} stops at ${total} and wins ${win} resources.`)
		}
		case 'tracesPortalTo': {
			if (!i) return
			g.prompt = { kind: 'choose', inv: i.idx, title: 'The Portal: the way back costs you…', options: [{ id: 'h', label: 'Take 1 direct horror' }, { id: 'd', label: 'Take 1 direct damage' }], then: 'tracesPortalPay', data: s.choice }
			return
		}
		case 'tracesPortalPay':
			if (!i) return
			now(g, { k: 'damage', inv: i.idx, dmg: s.choice === 'd' ? 1 : 0, hor: s.choice === 'h' ? 1 : 0, direct: true, src: 'The Portal' })
			return moveTo(g, i, s.data)
		case 'tracesRescueMore': {
			const l = loc(g, i?.loc ?? null)
			if (s.choice !== 'yes' || !i || !l || i.clues < 2) return
			i.clues -= 2
			return rescue(g, i, t.beneath[l.id] ?? [])
		}
		case 'tracesPit': {
			const l = loc(g, i?.loc ?? null)
			if (!i || !l) return
			let n = Number(s.choice)
			let need = n
			for (const x of [i, ...active(g).filter((x) => x.loc === l.id && x !== i)]) {
				const k = Math.min(need, x.clues)
				x.clues -= k
				need -= k
			}
			n -= need
			const portal = tracesAt(g, T_.portal)
			const pile = t.beneath[l.id] ?? []
			if (!portal) return
			t.beneath[portal.id] ??= []
			for (let k = 0; k < n && pile.length; k++) t.beneath[portal.id].push(...pile.splice(pick(pile.length, rng(g)), 1))
			return say(g, `The investigators pull ${n} from the pit: beneath The Portal now ${t.beneath[portal.id].length}.`)
		}
		case 'tracesAziza': {
			const x = g.invs[Number(s.choice)]
			if (!x) return
			const ip = inPlay(g, { uid: g.uid++, code: T_.aziza }, x.idx)
			x.play.push(ip)
			say(g, `Aziza Steer is back — under ${x.name}'s control.`)
			return ensureAssetSlots(g, x, ip)
		}
		case 'tracesAbductorAside': {
			const e = enemy(g, s.enemy)
			if (e) abductorAside(g, e)
			return
		}
		case 'tracesAbductorTakes': {
			const e = enemy(g, s.enemy)
			if (!e) return
			const opts = allyOrWitness(g, e.loc)
			if (opts.length > 1) now(g, { k: 'tracesAsk', p: { kind: 'choose', inv: g.lead, title: 'The Abductor: something abducts an Ally or Witness asset here — which?', options: opts, then: 'tracesAbductPick' } })
			else if (opts.length) abductPicked(g, opts[0].id)
			abductorAside(g, e)
			return
		}
		case 'tracesAbductPick':
			return abductPicked(g, s.choice)
		case 'tracesElder': {
			if (!i) return
			if (s.hard) {
				const opts = allyOrWitness(g, null)
				if (!opts.length) return
				if (opts.length === 1) return abductPicked(g, opts[0].id)
				g.prompt = { kind: 'choose', inv: i.idx, title: 'Elder thing: choose an Ally or Witness asset — something abducts it', options: opts, then: 'tracesAbductPick' }
				return
			}
			const ws = witnessesInPlay(g)
			if (!ws.length) return
			if (ws.length === 1) return storyHurt(g, ws[0].code, 0, 1)
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Elder thing: deal 1 horror to a Witness asset', options: ws.map((w) => ({ id: w.code, label: nameOf(w.code), code: w.code })), then: 'tracesWitnessHorror' }
			return
		}
		case 'tracesWitnessHorror':
			return storyHurt(g, s.choice, 0, 1)
		case 'tracesCulpritParley':
			if (i) tracesCulpritParley(g, i, s.enemy)
			return
		case 'tracesCulpritWho': {
			const x = g.invs[Number(s.choice)]
			const e = enemy(g, s.data)
			if (!x || !e) return
			const max = Math.min(4, active(g).filter((y) => y.loc === e.loc).reduce((n, y) => n + y.clues, 0))
			if (!max) return now(g, { k: 'tracesCulpritTest', inv: x.idx, enemy: e.uid, n: 0 })
			g.prompt = { kind: 'choose', inv: x.idx, title: `${nameOf(e.code)}: spend clues as a group to make the test easier?`, options: [0, 1, 2, 3, 4].filter((n) => n <= max).map((n) => ({ id: String(n), label: n ? `Spend ${n} clue${n > 1 ? 's' : ''} (difficulty ${4 - n})` : 'Spend none (difficulty 4)' })), then: 'tracesCulpritClues', data: e.uid }
			return
		}
		case 'tracesCulpritClues': {
			const e = enemy(g, s.data)
			if (!i || !e) return
			let need = Number(s.choice)
			for (const y of [i, ...active(g).filter((y) => y.loc === e.loc && y !== i)]) {
				const k = Math.min(need, y.clues)
				y.clues -= k
				need -= k
			}
			return now(g, { k: 'tracesCulpritTest', inv: i.idx, enemy: e.uid, n: Number(s.choice) - need })
		}
		case 'tracesCulpritTest': {
			const e = enemy(g, s.enemy)
			if (!i || !e || !t.culprit) return
			const c = CULPRITS[t.culprit]
			return now(g, testStep(g, i, c.skill, 4 - s.n, 'other', nameOf(e.code + 'b'), { parley: true, onWin: [{ k: 'tracesCulpritWin', inv: i.idx, enemy: e.uid }], onFail: [{ k: 'tracesCulpritFail', inv: i.idx, enemy: e.uid }] }))
		}
		case 'tracesCulpritWin': {
			const e = enemy(g, s.enemy)
			if (!e) return
			const portal = tracesAt(g, T_.portal)
			if (portal && e.loc !== portal.id) return culpritAway(g, e, portal.id)
			const opts = g.locs.filter((l) => isArkham(l.code))
			g.prompt = { kind: 'choose', inv: s.inv, title: `${nameOf(e.code)} comes with you: move them to which Arkham location?`, options: tLocOpts(g, opts), then: 'tracesCulpritTo', data: e.uid }
			return
		}
		case 'tracesCulpritTo': {
			const e = enemy(g, s.data)
			if (e) culpritAway(g, e, s.choice)
			return
		}
		case 'tracesCulpritFail': {
			const e = enemy(g, s.enemy)
			if (!e || !i) return
			const sh = shamblerOf(g)
			now(g, { k: 'tracesCulpritBack', enemy: e.uid })
			now(g, { k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false, force: true })
			void sh
			return
		}
		case 'tracesCulpritBack': {
			const e = enemy(g, s.enemy)
			const sh = shamblerOf(g)
			if (!e) return
			e.engaged = null
			if (sh?.loc) culpritAway(g, e, sh.loc)
			return
		}
		case 'tracesCulpritHurt': {
			const e = enemy(g, s.enemy)
			if (!e) return
			e.damage++
			if (e.damage >= enemyHp(g, e)) {
				say(g, `${nameOf(e.code)} is defeated!`)
				tracesDefeated(g, g.invs[g.lead], e)
			}
			return
		}
		case 'tracesStation': {
			if (!i) return
			if (s.choice !== 'syndicate') return discover(g, i, s.data)
			return now(g, { k: 'tracesSyndicate', inv: i.idx, at: i.loc, n: 1 })
		}
		case 'tracesSyndicate': {
			// search the encounter deck and discard pile for n Syndicate enemies (you choose which) and spawn them
			if (!i) return
			const kinds = [...new Set([...g.encDeck, ...g.encDiscard].filter((c) => ENC[c]?.type === 'enemy' && hasTrait(c, 'syndicate')))].sort()
			if (s.n < 1 || !kinds.length) return void (g.encDeck = shuffle(g.encDeck, rng(g)))
			if (kinds.length === 1) return now(g, { k: 'tracesSyndicatePick', inv: i.idx, choice: kinds[0], data: { at: s.at, n: s.n } })
			g.prompt = { kind: 'choose', inv: i.idx, title: `Search for a Syndicate enemy to spawn at ${tracesName(g, s.at)}${s.n > 1 ? ` (${s.n} to go)` : ''}`, options: kinds.map((c) => ({ id: c, label: nameOf(c), code: c })), then: 'tracesSyndicatePick', data: { at: s.at, n: s.n } }
			return
		}
		case 'tracesSyndicatePick': {
			const c = s.choice as string
			if (g.encDeck.includes(c)) take(g.encDeck, c)
			else take(g.encDiscard, c)
			tracesSpawn(g, c, s.data.at)
			return now(g, { k: 'tracesSyndicate', inv: s.inv, at: s.data.at, n: s.data.n - 1 })
		}
		case 'tracesAdeleAt': {
			const l = storyOut(g, i ?? null, T_.adele, s.choice)
			if (l && s.data) abductorTo(g, l.id)
			return
		}
		case 'tracesAbductorAt':
			return abductorTo(g, s.choice)
		case 'tracesMost': {
			const x = g.invs[Number(s.choice)]
			if (x) tracesHunted(g, x)
			return
		}
		case 'tracesRainAt':
			return rainAt(g, s.choice)
		case 'tracesSkull': {
			const m = enemy(g, Number(s.choice))
			if (m && i) now(g, { k: 'attack', enemy: m.uid, inv: i.idx, exhaust: false, force: true })
			return
		}
		case 'tracesAzizaAsk': {
			// Aziza Steer: after an enemy attack's damage or horror is assigned to her, exhaust her to heal 1
			const a = i?.play.find((c) => c.code === T_.aziza)
			if (!i || !a || a.exhausted || isOut(i)) return
			const opts: Option[] = [
				...(i.damage > 0 ? [{ id: 'd', label: `Heal 1 damage from ${i.name}`, code: i.code }] : []),
				...(i.horror > 0 ? [{ id: 'h', label: `Heal 1 horror from ${i.name}`, code: i.code }] : []),
				...(a.damage > 0 ? [{ id: 'ad', label: 'Heal 1 damage from Aziza Steer', code: T_.aziza }] : []),
				...(a.horror > 0 ? [{ id: 'ah', label: 'Heal 1 horror from Aziza Steer', code: T_.aziza }] : []),
			]
			if (opts.length) g.prompt = { kind: 'choose', inv: i.idx, title: 'Aziza Steer took the blow: exhaust her to heal?', options: opts, then: 'tracesAzizaHeal', optional: true }
			return
		}
		case 'tracesAzizaHeal': {
			const a = i?.play.find((c) => c.code === T_.aziza)
			if (!i || !a || s.choice === 'skip') return
			a.exhausted = true
			const who = String(s.choice).startsWith('a') ? a : i
			const hor = String(s.choice).endsWith('h')
			if (hor) who.horror = Math.max(0, who.horror - 1)
			else who.damage = Math.max(0, who.damage - 1)
			return say(g, `Aziza Steer exhausts: ${who === a ? 'she' : i.name} heals 1 ${hor ? 'horror' : 'damage'}.`)
		}
		case 'tracesMystery': {
			if (!i) return
			// each clue may go to a different Crime Scene
			const here = loc(g, i.loc)
			const dest = mysteryTo(g, here)
			const n = Math.min(g.test?.by ?? 1, here?.clues ?? 0)
			if (!n || !dest.length) return now(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 2, direct: false, src: 'The Mystery Deepens' })
			if (dest.length === 1) return now(g, { k: 'tracesMysteryTo', inv: i.idx, choice: dest[0].id, data: n, all: true })
			return now(g, { k: 'tracesMysteryNext', inv: i.idx, n })
		}
		case 'tracesMysteryNext': {
			const here = loc(g, i?.loc ?? null)
			const dest = mysteryTo(g, here)
			if (!i || !here?.clues || s.n < 1 || !dest.length) return
			g.prompt = { kind: 'choose', inv: i.idx, title: `The Mystery Deepens: move ${s.n > 1 ? `a clue (${s.n} to move)` : '1 clue'} from here to which Crime Scene?`, options: tLocOpts(g, dest), then: 'tracesMysteryTo', data: s.n }
			return
		}
		case 'tracesMysteryTo': {
			const here = loc(g, i?.loc ?? null)
			const to = loc(g, s.choice)
			if (!i || !here || !to) return
			const n = Math.min(s.all ? s.data : 1, here.clues)
			here.clues -= n
			to.clues += n
			say(g, `The Mystery Deepens: ${n} clue${n > 1 ? 's move' : ' moves'} to ${nameOf(to.code)}.`)
			if (!s.all && s.data > 1) now(g, { k: 'tracesMysteryNext', inv: i.idx, n: s.data - 1 })
			return
		}
		case 'tracesLose':
			if (!i) return
			i.resources = Math.max(0, i.resources - s.n)
			return say(g, `${i.name} loses ${s.n} resources.`)
		case 'tracesEither': {
			if (!i) return
			const ev = s.code === T_.evidence
			const allies = allyOrWitness(g, i.loc, false)
			const opts: Option[] = [
				ev ? { id: 'card', label: 'Discard 1 card at random from your hand', disabled: !i.hand.length } : { id: 'action', label: 'Lose 1 action' },
				...allies.map((o) => ({ ...o, label: `${o.label} takes 1 ${ev ? 'horror' : 'damage'}` })),
			]
			if (!opts.some((o) => !o.disabled)) return
			g.prompt = { kind: 'choose', inv: i.idx, title: `${nameOf(s.code)}: you must either`, options: opts, then: 'tracesEitherPick', data: s.code }
			return
		}
		case 'tracesEitherPick': {
			if (!i) return
			if (s.choice === 'card') return now(g, { k: 'tracesRandomDiscard', inv: i.idx })
			if (s.choice === 'action') {
				const ahead: number[] = []
				loseAction(g, i, ahead)
				if (ahead.length) t.lose[i.idx] = (t.lose[i.idx] ?? 0) + 1
				return
			}
			const uid = Number(String(s.choice).slice(2))
			const x = g.invs.find((x) => x.play.some((c) => c.uid === uid))
			const c = x?.play.find((c) => c.uid === uid)
			if (!x || !c) return
			const hor = s.data === T_.evidence
			if (hor) c.horror++
			else c.damage++
			const so = soakOf(c.code)
			say(g, `${nameOf(c.code)} takes 1 ${hor ? 'horror' : 'damage'}.`)
			if ((so.hp && c.damage >= so.hp) || (so.san && c.horror >= so.san)) {
				say(g, `${nameOf(c.code)} is defeated.`)
				discardInPlay(g, x, c)
			}
			return
		}
		case 'tracesRandomDiscard': {
			if (!i || !i.hand.length) return
			const c = i.hand[pick(i.hand.length, rng(g))]
			say(g, `${i.name} discards ${nameOf(c.code)} at random.`)
			return discardFromHand(g, i, c)
		}
		case 'tracesPitHurt':
			if (!i) return
			return now(g, { k: 'damage', inv: i.idx, dmg: s.choice === 'd' ? 1 : 0, hor: s.choice === 'h' ? 1 : 0, direct: false, src: 'Bone Pit' })
		case 'tracesShoulder':
			if (!i) return
			if (s.choice === 'horror') return now(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: true, src: 'Over Your Shoulder' })
			return abductPicked(g, s.choice)
		case 'tracesBlight': {
			if (!i) return
			const as = i.play.filter((c) => !PCARDS[c.code]?.permanent)
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Aethereal Blight: you must either', options: [...as.map((c) => ({ id: `p:${c.uid}`, label: `Discard ${nameOf(c.code)}`, code: c.code })), { id: 'top', label: 'Remove the top 2 cards of your deck from the game', disabled: !i.deck.length }], then: 'tracesBlightPick' }
			if (!g.prompt.options.some((o) => !o.disabled)) g.prompt = null
			return
		}
		case 'tracesBlightPick': {
			if (!i) return
			if (s.choice === 'top') {
				const top = i.deck.splice(0, 2)
				const weak = top.filter((c) => PCARDS[c.code]?.subtype)
				if (weak.length) i.deck = shuffle([...i.deck, ...weak], rng(g))
				return say(g, `Aethereal Blight: ${top.filter((c) => !weak.includes(c)).map((c) => nameOf(c.code)).join(' and ') || 'nothing'} removed from the game.`)
			}
			const c = i.play.find((x) => x.uid === Number(String(s.choice).slice(2)))
			if (c) discardInPlay(g, i, c)
			return
		}
		case 'tracesVoid':
			if (!i) return
			if (s.choice === 'hurt') return now(g, { k: 'damage', inv: i.idx, dmg: 1, hor: 1, direct: false, src: 'Hungry Void' })
			g.agenda.doom++
			say(g, 'Hungry Void: 1 doom is placed on the agenda.')
			return now(g, { k: 'tracesDoom' }, { k: 'checkDoom' })
		case 'tracesAmbush':
			if (!i) return
			if (s.choice === 'clue') {
				i.clues = Math.max(0, i.clues - 1)
				return say(g, `${i.name} loses 1 clue.`)
			}
			return now(g, { k: 'tracesRandomDiscard', inv: i.idx })
		case 'tracesBruiser': {
			// Bruiser: damage it deals must be assigned to Ally assets, if able
			if (!i || isOut(i)) return
			const room = (c: InPlay) => (soakOf(c.code).hp ?? 0) - c.damage
			const allies = i.play.filter((c) => hasTrait(c.code, 'ally') && room(c) > 0)
			if (s.dmg > 0 && allies.length > 1) {
				g.prompt = { kind: 'choose', inv: i.idx, title: `Bruiser: which Ally takes ${s.dmg > 1 ? `a damage (${s.dmg} to assign)` : '1 damage'}?`, options: allies.map((c) => ({ id: String(c.uid), label: `${nameOf(c.code)} (${room(c)} health left)`, code: c.code })), then: 'tracesBruiserPick', data: { dmg: s.dmg, hor: s.hor, aziza: s.aziza } }
				return
			}
			if (s.dmg > 0 && allies.length) return now(g, { k: 'tracesBruiserPick', inv: i.idx, choice: String(allies[0].uid), data: { dmg: s.dmg, hor: s.hor, aziza: s.aziza } })
			if (s.aziza) now(g, { k: 'tracesAzizaAsk', inv: i.idx })
			return now(g, { k: 'damage', inv: i.idx, dmg: s.dmg, hor: s.hor, direct: false, src: 'Bruiser' })
		}
		case 'tracesBruiserPick': {
			const c = i?.play.find((x) => x.uid === Number(s.choice))
			if (!i || !c) return
			c.damage++
			say(g, `${nameOf(c.code)} takes 1 damage from the Bruiser.`)
			const aziza = !!s.data.aziza || c.code === T_.aziza
			now(g, { k: 'tracesBruiser', inv: i.idx, dmg: s.data.dmg - 1, hor: s.data.hor, aziza })
			if (c.damage >= (soakOf(c.code).hp ?? 0)) {
				say(g, `${nameOf(c.code)} is defeated.`)
				discardInPlay(g, i, c)
			}
			return
		}
		case 'tracesThreatTest': {
			if (!i) return
			return now(g, testStep(g, i, s.choice as Skill, 4, 'treachery', 'Drawing Heat', { onWin: [{ k: 'discardThreat', inv: i.idx, uid: s.data }] }))
		}
		case 'tracesWhy':
			if (s.choice === 'yes') tracesWhy(g)
			return
	}
}
/** The Mystery Deepens: the other revealed Crime Scene locations with no investigators. */
const mysteryTo = (g: Game, here?: Location) => g.locs.filter((l) => l.revealed && hasTrait(l.code, 'crime scene') && l.id !== here?.id && !active(g).some((x) => x.loc === l.id))
/** Blackjack at the Tick-Tock Club: symbols 5, auto-fail 10, numbers without the sign, the elder sign 1 or 11. */
export function blackjackTotal(toks: string[]) {
	let total = 0
	let signs = 0
	for (const x of toks) {
		if (['skull', 'cultist', 'tablet', 'elder_thing'].includes(x)) total += 5
		else if (x === 'auto_fail') total += 10
		else if (x === 'elder_sign') (total += 1), signs++
		else total += Math.abs(Number(x)) || 0
	}
	while (signs-- > 0 && total + 10 <= 21) total += 10
	return total
}

// ================================================================ The Final Evening (The Feast of Hemlock Vale, Day 3 prelude)
// The Feast, at dusk. The investigators believe Mother Rachel, lie to her, or (with Dr. Marquez) interrupt the feast.
// The Vale on its Day side with The Crossroads and The Old Mill on their Evening sides, no encounter deck, Around the
// Table as both the act and the agenda (Lambs to the Slaughter set aside). Residents come out on their asset side or —
// at a low Relationship Level — their enemy side; Frenzied Revelers dance at The Commons (and the chapel). Codex 1
// (Mother Rachel's parley) turns her against you (→ defeat her: R1), or — if you believed — turns every other resident
// against you and swaps in Lambs to the Slaughter (evade residents by 2 into the victory display: R3, devoured).
export const EVE = {
	agenda: '10688',
	lambs: '10689',
	dayThree: '10679',
	crossroads: '10690b',
	mill: '10691b',
	reveler: '10692',
	rachel: '10693b',
	bertie: '10701b',
	marquez: '10702',
}
export const isEve = (g: Game) => g.scenario === 'the_final_evening'
FINAL_BASE[EVE.crossroads] = VALE.crossroads
FINAL_BASE[EVE.mill] = VALE.mill
/** Where each resident comes out at setup (on their asset side above this Relationship Level, else their enemy side). */
const EVE_SPAWN: [string, string, number][] = [
	['leah', VALE.chapel, 2],
	['simeon', VALE.school, 3],
	['gideon', VALE.commons, 3],
	['judith', VALE.mill, 2],
	['theo', VALE.store, 2],
]
/** A resident's enemy side. */
const enemySide = (key: string) => (key === 'rachel' ? EVE.rachel : KEY_CODE[key] + 'b')
/** The resident key of an enemy-side card (Leah Atwood's 10694b → leah). */
const enemyKey = (code: string) => RESIDENT_KEY[code.replace(/b$/, '')]
const isResidentCard = (code: string) => hasTrait(code, 'resident')
/** Enemy-side Parleys: what each costs, what it tests, and whether the resident is set aside or removed. */
const EVE_PARLEY: Record<string, { skill?: Skill; diff?: number; actions: number; pay?: number; discard?: number; label: string }> = {
	'10694b': { skill: 'c', diff: 5, actions: 1, label: 'Parley: test Combat (5) — set her aside' },
	'10695b': { skill: 'a', diff: 5, actions: 1, label: 'Parley: test Agility (5) — set him aside' },
	'10696b': { skill: 'i', diff: 5, actions: 1, label: 'Parley: test Intellect (5) — set him aside' },
	'10697b': { skill: 'w', diff: 5, actions: 1, label: 'Parley: test Willpower (5) — set them aside' },
	'10698b': { actions: 3, label: 'Parley — set him aside' },
	'10699b': { actions: 1, pay: 5, label: 'Parley: spend 5 resources — set her aside' },
	'10700b': { actions: 1, discard: 3, label: 'Parley: discard 3 cards at random — set him aside' },
	[EVE.reveler]: { skill: 'a', diff: 4, actions: 1, label: 'Parley: test Agility (4) — remove it from the game' },
}

function setupEve(g: Game, s: Setup) {
	const sv = s.vale
	const flags = [...(sv?.flags ?? [])]
	const v: ValeState = { day: 3, time: 'day', codex: [], store: [], residents: [], rel: { ...(sv?.rel ?? {}) }, why: sv?.why, added: [...(sv?.added ?? [])], round: [] }
	g.vale = v
	for (const t of v.added) g.bag.push(t)
	g.dawn = { xp: g.invs.map(() => 0), notes: [], flags: [], log: flags, gone: [], errand: false, store: 'done', flipped: true, ate: [], hungry: [], fatigue: [] }
	g.eve = { choice: null, allies: [], extra: {}, lambs: false, hashing: false, aside: [], marquezFrom: null }
	for (const [code, x, y] of VALE_LAYOUT) {
		const real = code === VALE.crossroads ? EVE.crossroads : code === VALE.mill ? EVE.mill : code
		const l = addLoc(g, real, x, y)
		l.revealed = true
		l.clues = clueValue(g, real)
	}
	const cross = valeLoc(g, VALE.crossroads)!
	for (const i of g.invs) i.loc = cross.id
	g.invs.forEach((i, k) => {
		const t = s.trauma?.[k]
		if (t) {
			i.damage = t.physical ?? 0
			i.horror = t.mental ?? 0
		}
		drawOpening(g, i)
	})
	say(g, 'Day Three. The Final Evening: the Feast begins at the Crossroads.')
	g.steps = [{ k: 'eveIntro' }]
}

/** The Final Evening's codex entries that can't be read now ('omega' Bertie, 'theta' Dr. Marquez). */
function eveCodexClosed(g: Game, id: string) {
	return g.eve!.lambs || g.vale!.codex.includes(id)
}
const eveHas = (g: Game, f: string) => hasFlag(g, f)

function eveIntro(g: Game, choice: 'believed' | 'lied' | 'interrupted') {
	const e = g.eve!
	const v = g.vale!
	const d = g.dawn!
	const S = GUIDE.the_final_evening?.story ?? {}
	e.choice = choice
	const add = (toks: string[]) => {
		for (const t of toks) {
			v.added.push(t)
			g.bag.push(t)
		}
		say(g, `${toks.map((t) => '1 ' + t.replace('_', ' ')).join(' and ')} token${toks.length > 1 ? 's are' : ' is'} added to the chaos bag for the rest of the campaign.`)
	}
	if (choice === 'believed') {
		dawnStory(g, 'intro_3', 'You lay yourself at her feet', VALE.rachel, [S.add_cultist?.text, S.remove_dr_marquez?.text, S.believed?.text].filter(Boolean).join(' '))
		add(['cultist'])
		// Dr. Rosa Marquez leaves the game: out of every deck, hand and play area
		for (const i of g.invs) {
			const had = [...i.deck, ...i.hand, ...i.discard, ...i.play].some((c) => c.code === EVE.marquez)
			i.deck = i.deck.filter((c) => c.code !== EVE.marquez)
			i.hand = i.hand.filter((c) => c.code !== EVE.marquez)
			i.discard = i.discard.filter((c) => c.code !== EVE.marquez)
			i.play = i.play.filter((c) => c.code !== EVE.marquez)
			if (had) say(g, `Dr. Rosa Marquez is removed from ${i.name}'s deck.`)
		}
		dawnNote(g, 'believed', 'The investigators believed.')
		dawnNote(g, 'marquez_removed', 'Dr. Rosa Marquez was removed from the game.')
	} else if (choice === 'lied') {
		dawnStory(g, 'intro_4', 'You bow before Mother Rachel', VALE.rachel, S.add_cultist_and_elder_thing?.text)
		add(['cultist', 'elder_thing'])
		dawnNote(g, 'lied_to_mother_rachel', 'The investigators lied to Mother Rachel.')
	} else {
		dawnStory(g, 'intro_5', 'Dr. Marquez interrupts the feast', EVE.marquez, S.add_tablet_and_elder_thing?.text)
		add(['tablet', 'elder_thing'])
		dawnNote(g, 'interrupted_the_feast', 'The investigators interrupted the feast.')
	}
	void d
	now(g, { k: 'eveSetup' })
}

function eveSetup(g: Game) {
	const e = g.eve!
	const v = g.vale!
	const d = g.dawn!
	const S = GUIDE.the_final_evening?.story ?? {}
	const flags = d.log
	const lines: string[] = []
	notice(g, { kind: 'notice', style: 'card', title: 'Day Three', code: EVE.dayThree, text: S.day_three_card?.text?.replace(' Are you ready?', '') })
	// North Point Mine never surveyed: Leah's name is crossed out
	if (!flags.includes('area:north_point_mine') && !flags.includes('leah_crossed_out')) {
		dawnNote(g, 'leah_crossed_out', 'North Point Mine was never surveyed: Leah Atwood’s name is crossed out.')
	}
	const out = (k: string) => k !== 'rachel' && (crossedOut([...flags, ...d.flags], k) || !inLog(v.rel, flags, k))
	d.gone = RESIDENTS.filter(out)
	for (const k of d.gone) {
		lines.push(S[`remove_${k}`]?.text ?? `Remove ${relName(k)} from the game.`)
		if (FINAL_CLOSED[k]) v.codex.push(FINAL_CLOSED[k])
		if (k === 'simeon') v.codex.push('3')
	}
	// where the investigators begin
	const start = valeLoc(g, e.choice === 'interrupted' ? VALE.boarding : VALE.crossroads)!
	for (const i of g.invs) i.loc = start.id
	lines.push(S[e.choice === 'interrupted' ? 'start_at_boarding_house' : 'start_at_crossroads']?.text ?? '')
	// Mother Rachel at The Crossroads, asset side faceup
	const cross = valeLoc(g, VALE.crossroads)!
	v.residents.push({ code: VALE.rachel, loc: cross.id })
	lines.push(S.rachel_at_crossroads?.text ?? '')
	// Bertie
	if (flags.includes('bertie_had_an_epiphany')) {
		g.enemies.push({ uid: g.uid++, code: EVE.bertie, damage: 0, doom: 0, exhausted: false, engaged: null, loc: cross.id, keys: [] })
		lines.push(S.bertie_at_crossroads?.text ?? '')
	} else v.codex.push('omega')
	// the residents, by their Relationship Level
	for (const [k, at, max] of EVE_SPAWN) {
		if (d.gone.includes(k)) continue
		const l = valeLoc(g, at)!
		if ((v.rel[k] ?? 0) > max) {
			v.residents.push({ code: KEY_CODE[k], loc: l.id })
			lines.push(S[`spawn_${k}`]?.text ?? '')
		} else {
			g.enemies.push({ uid: g.uid++, code: enemySide(k), damage: 0, doom: 0, exhausted: false, engaged: null, loc: l.id, keys: [] })
			v.codex.push(FINAL_CLOSED[k] ?? '3')
			lines.push(S[`spawn_${k}_enemy`]?.text ?? '')
		}
	}
	// William and River (and anyone else still in the log) wait, set aside
	e.aside = RESIDENTS.filter((k) => k !== 'rachel' && !d.gone.includes(k) && !EVE_SPAWN.some(([x]) => x === k))
	lines.push(S.set_aside_residents?.text ?? '')
	// Frenzied Revelers: The Commons (and Hemlock Chapel with 3 or 4 investigators)
	const revelers = [VALE.commons, ...(players(g) >= 3 ? [VALE.chapel] : [])]
	for (const at of revelers) g.enemies.push({ uid: g.uid++, code: EVE.reveler, damage: 0, doom: 0, exhausted: false, engaged: null, loc: valeLoc(g, at)!.id, keys: [] })
	notice(g, { kind: 'notice', style: 'story', title: 'The Feast', story: 'gather_residents', text: lines.filter(Boolean).join(' ') })
	for (const k of d.gone) say(g, `${relName(k)} is removed from the game.`)
	say(g, `Mother Rachel waits at The Crossroads. ${revelers.length} Frenzied Reveler${revelers.length > 1 ? 's dance' : ' dances'} at the Feast.`)
	// interrupted: Dr. Marquez comes along (no ally slot for this prelude)
	if (e.choice === 'interrupted') {
		const owner = g.invs.find((i) => [...i.deck, ...i.hand, ...i.discard, ...i.play].some((c) => c.code === EVE.marquez))
		if (owner) {
			e.marquezFrom = owner.idx
			owner.deck = owner.deck.filter((c) => c.code !== EVE.marquez)
			owner.hand = owner.hand.filter((c) => c.code !== EVE.marquez)
			owner.discard = owner.discard.filter((c) => c.code !== EVE.marquez)
			owner.play = owner.play.filter((c) => c.code !== EVE.marquez)
		}
		const text = S.take_marquez?.text
		if (players(g) === 1) {
			e.allies.push({ code: EVE.marquez, owner: 0 })
			notice(g, { kind: 'notice', style: 'card', title: 'Dr. Rosa Marquez', code: EVE.marquez, text })
			say(g, `${g.invs[0].name} takes control of Dr. Rosa Marquez.`)
		} else
			now(g, dawnAsk({
				kind: 'choose', inv: g.lead, title: 'Dr. Marquez comes with you: who takes control of her?', text,
				options: g.invs.map((i) => ({ id: String(i.idx), label: i.name, code: i.code })), then: 'eveMarquez',
			}))
	} else if (!g.invs.some((i) => [...i.deck, ...i.hand, ...i.discard, ...i.play].some((c) => c.code === EVE.marquez))) v.codex.push('theta')
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'phase', p: 'investigation' })
}

/** Is Dr. Marquez with this investigator (under control for the prelude, or played from their deck)? */
const hasMarquez = (g: Game, i: Investigator) => g.eve!.allies.some((a) => a.code === EVE.marquez && a.owner === i.idx) || i.play.some((c) => c.code === EVE.marquez)

/** Parley options in The Final Evening: residents on their asset side (codex), and residents/revelers on their enemy side. */
function eveParleyOptions(g: Game, i: Investigator): { code: string; label: string; ok: boolean; why?: string }[] {
	const v = g.vale!
	const e = g.eve!
	const out: { code: string; label: string; ok: boolean; why?: string }[] = []
	const mine = e.allies.filter((a) => a.owner === i.idx && a.code !== EVE.marquez).map((a) => ({ code: a.code, loc: i.loc }))
	for (const r of [...residentAt(g, i.loc), ...mine]) {
		const p = PARLEY[r.code]
		if (!p || eveCodexClosed(g, String(p.n))) continue
		const cost = '➤'.repeat(p.actions) + (p.pay === 'resources' ? ` spend ${v.day} resources` : p.pay === 'discard' ? ` discard ${v.day} cards` : '')
		const test = p.skill ? ` · test ${p.skill === 'wi' ? 'Willpower or Intellect' : SKILL_NAME[p.skill]} (${p.diff})` : ''
		let why = ''
		if (i.actions < p.actions) why = 'Not enough actions'
		else if (p.pay === 'resources' && i.resources < v.day) why = 'Not enough resources'
		else if (p.pay === 'discard' && i.hand.length < v.day) why = 'Not enough cards in hand'
		out.push({ code: r.code, label: `${cost} Parley${test} (codex ${p.n})`, ok: !why, why })
	}
	for (const en of g.enemies) {
		const p = EVE_PARLEY[en.code]
		if (!p || en.loc !== i.loc) continue
		let why = ''
		if (i.actions < p.actions) why = 'Not enough actions'
		else if (p.pay && i.resources < p.pay) why = 'Not enough resources'
		else if (p.discard && i.hand.length < p.discard) why = 'Not enough cards in hand'
		out.push({ code: `e${en.uid}`, label: `${'➤'.repeat(p.actions)} ${p.label}`, ok: !why, why })
	}
	return out
}

function eveParley(g: Game, i: Investigator, code: string): boolean | void {
	const opt = eveParleyOptions(g, i).find((o) => o.code === code)
	if (!opt?.ok) return false
	if (!code.startsWith('e')) {
		// a resident on their asset side: the usual Vale parley (codex)
		const p = PARLEY[code]
		g.prompt = null
		spendAction(g, i, p.actions)
		say(g, `${i.name} parleys with ${nameOf(code)}.`)
		if (p.skill === 'wi') {
			g.prompt = {
				kind: 'choose', inv: i.idx, title: `Parley with ${nameOf(code)}: test which skill against ${p.diff}?`,
				options: (['w', 'i'] as Skill[]).map((s) => ({ id: s, label: `${SKILL_NAME[s]} (${skillValue(g, i, s)})` })),
				then: 'valeParleyTest', data: code,
			}
			return
		}
		if (p.skill) return void later(g, parleyTest(g, i, code, p.skill))
		if (p.pay === 'resources') {
			i.resources -= g.vale!.day
			say(g, `${i.name} spends ${g.vale!.day} resources.`)
		}
		if (p.pay === 'discard') {
			g.prompt = { kind: 'pickHand', inv: i.idx, title: `Parley with ${nameOf(code)}: choose and discard ${g.vale!.day} cards`, count: g.vale!.day, then: 'valeDiscardPaid', data: p.n }
			return
		}
		later(g, { k: 'valeCodex', inv: i.idx, n: p.n })
		return
	}
	const en = enemy(g, Number(code.slice(1)))
	if (!en) return false
	const p = EVE_PARLEY[en.code]
	g.prompt = null
	spendAction(g, i, p.actions)
	say(g, `${i.name} parleys with ${nameOf(en.code)}.`)
	if (p.skill) return void later(g, testStep(g, i, p.skill, p.diff!, 'other', `Parley with ${nameOf(en.code)}`, { parley: true, onWin: [{ k: 'eveParleyWon', inv: i.idx, enemy: en.uid }] }))
	if (p.pay) {
		i.resources -= p.pay
		say(g, `${i.name} spends ${p.pay} resources.`)
	}
	if (p.discard)
		for (let n = 0; n < p.discard && i.hand.length; n++) {
			const c = i.hand[pick(i.hand.length, rng(g))]
			say(g, `${i.name} discards ${nameOf(c.code)} at random.`)
			discardFromHand(g, i, c)
		}
	later(g, { k: 'eveParleyWon', inv: i.idx, enemy: en.uid })
}

function eveLocAbilities(g: Game, i: Investigator, l: Location) {
	const out: { what: string; label: string; action: boolean; code?: string; cost?: number }[] = []
	const base = valeCode(l.code)
	const cx = LOC_CODEX[base]
	if (l.code === EVE.mill) {
		if (!eveCodexClosed(g, '12')) out.push({ what: 'codex', label: 'Investigate the rustling in the undergrowth (codex 12)', action: true })
	} else if (l.code === EVE.crossroads) {
		if (i.damage > 0 && g.enemies.some((e) => e.loc === l.id && isResidentCard(e.code))) out.push({ what: 'exhort', label: 'Parley: exhort the locals — test Willpower (3) to move 1 of your damage to a Resident enemy here', action: true })
	} else if (cx && !eveCodexClosed(g, String(cx[0]))) out.push({ what: 'codex', label: `${cx[1]} (codex ${cx[0]})`, action: true })
	if (l.code === VALE.boarding && (i.damage || i.horror) && !i.used.includes('boarding@game')) out.push({ what: 'heal', label: 'Heal 1 damage or 1 horror', action: true })
	if (l.code === VALE.chapel && !i.used.includes('chapel@game')) out.push({ what: 'spell', label: 'Search the top 9 cards of your deck for a Spell', action: true })
	if (l.code === VALE.school && !i.used.includes('school@game')) out.push({ what: 'tome', label: 'Search your deck for a Tome asset', action: true })
	return out
}

function eveLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	if (what === 'codex') return now(g, { k: 'valeCodex', inv: i.idx, n: l.code === EVE.mill ? 12 : LOC_CODEX[valeCode(l.code)][0] })
	if (what === 'exhort') return now(g, testStep(g, i, 'w', 3, 'other', 'Exhort the locals', { parley: true, onWin: [{ k: 'eveExhort', inv: i.idx }] }))
	return valeLocAbility(g, i, l, what)
}

/** Take control of a resident (asset side): they leave the location and join the investigator. */
function eveTakeControl(g: Game, i: Investigator, key: string) {
	const e = g.eve!
	const v = g.vale!
	const code = KEY_CODE[key]
	v.residents = v.residents.filter((r) => r.code !== code)
	e.aside = e.aside.filter((k) => k !== key)
	if (!e.allies.some((a) => a.code === code)) e.allies.push({ code, owner: i.idx })
	say(g, `${i.name} takes control of ${relName(key)}.`)
}
/** A set-aside resident enters play (asset or enemy side) at a Vale location. */
function eveSpawn(g: Game, key: string, at: string, side: 'asset' | 'enemy') {
	const e = g.eve!
	if (!e.aside.includes(key)) return say(g, `${relName(key)} is not set aside: nothing happens.`)
	e.aside = e.aside.filter((k) => k !== key)
	const l = valeLoc(g, at)!
	if (side === 'asset') g.vale!.residents.push({ code: KEY_CODE[key], loc: l.id })
	else g.enemies.push({ uid: g.uid++, code: enemySide(key), damage: 0, doom: 0, exhausted: false, engaged: null, loc: l.id, keys: [] })
	say(g, `${relName(key)} is now at ${nameOf(at)}${side === 'enemy' ? ', enemy side faceup' : ''}.`)
}

function eveCodex(g: Game, i: Investigator, n: number | string) {
	const v = g.vale!
	const e = g.eve!
	const id = String(n)
	if (eveCodexClosed(g, id)) return
	v.codex.push(id)
	const S = GUIDE.the_final_evening?.story ?? {}
	const fx = (...k: string[]) => k.map((x) => S[x]?.text).filter(Boolean).join(' ')
	const P = VALE
	const story = (sid: string, title: string, code?: string, text?: string) => dawnStory(g, sid, title, code, text)
	const steps: Step[] = []
	say(g, `Codex ${id === 'omega' ? 'Ω' : id === 'theta' ? 'Θ' : id}.`)
	switch (id) {
		case '1': {
			const cross = v.residents.find((r) => r.code === P.rachel)?.loc ?? valeLoc(g, VALE.crossroads)!.id
			if (e.choice === 'believed') {
				story('codex_1_believed', 'Codex 1: Mother Rachel', P.rachel, fx('flip_all_residents', 'spawn_all_residents', 'swap_agenda'))
				// every resident but Mother Rachel turns: the ones at locations, the ones with you, the ones set aside
				for (const r of v.residents.filter((x) => x.code !== P.rachel)) g.enemies.push({ uid: g.uid++, code: r.code + 'b', damage: 0, doom: 0, exhausted: false, engaged: null, loc: r.loc, keys: [] })
				v.residents = v.residents.filter((x) => x.code === P.rachel)
				for (const a of e.allies.filter((x) => RESIDENT_KEY[x.code])) {
					g.enemies.push({ uid: g.uid++, code: a.code + 'b', damage: 0, doom: 0, exhausted: false, engaged: null, loc: g.invs[a.owner].loc, keys: [] })
					say(g, `${nameOf(a.code)} turns on ${g.invs[a.owner].name}.`)
				}
				e.allies = e.allies.filter((x) => !RESIDENT_KEY[x.code])
				for (const k of [...e.aside]) {
					const empty = g.locs.filter((l) => !active(g).some((x) => x.loc === l.id) && !g.enemies.some((en) => en.loc === l.id))
					const pool = empty.length ? empty : g.locs.filter((l) => !active(g).some((x) => x.loc === l.id))
					const l = (pool.length ? pool : g.locs)[pick((pool.length ? pool : g.locs).length, rng(g))]
					e.aside = e.aside.filter((x) => x !== k)
					g.enemies.push({ uid: g.uid++, code: enemySide(k), damage: 0, doom: 0, exhausted: false, engaged: null, loc: l.id, keys: [] })
					say(g, `${relName(k)} comes out at ${nameOf(l.code)}, enemy side faceup.`)
				}
				// Lambs to the Slaughter
				g.agenda.doom = 0
				for (const en of g.enemies) en.doom = 0
				e.lambs = true
				g.agenda.stage = 2
				notice(g, { kind: 'notice', style: 'agenda', title: 'Lambs to the Slaughter', code: EVE.lambs, text: ENC[EVE.lambs]?.text })
				say(g, 'The agenda is swapped for Lambs to the Slaughter.')
				engageAll(g)
				break
			}
			v.residents = v.residents.filter((x) => x.code !== P.rachel)
			const rachel: Enemy = { uid: g.uid++, code: EVE.rachel, damage: 0, doom: 0, exhausted: false, engaged: null, loc: cross, keys: [] }
			g.enemies.push(rachel)
			if (e.choice === 'lied') {
				story('codex_1_lied', 'Codex 1: Mother Rachel', P.rachel, fx('flip_mother_rachel_and_damage'))
				rachel.damage = 2
				say(g, 'Mother Rachel turns, with 2 damage on her.')
			} else {
				story('codex_1', 'Codex 1: Mother Rachel', P.rachel, fx('flip_mother_rachel'))
				say(g, 'Mother Rachel turns against you.')
			}
			break
		}
		case '2':
			if (eveHas(g, 'leah_saw_something_in_the_mine')) {
				story('leah_1', 'Codex 2: Leah Atwood', P.leah, fx('codex_2_choice'))
				steps.push(dawnAsk({
					kind: 'choose', inv: i.idx, title: 'Leah Atwood: you must decide (choose one)',
					options: [
						{ id: 'ask', label: 'Ask her what she saw in the mine', sub: 'Her Relationship Level is set to 0', code: P.leah },
						{ id: 'nothing', label: 'Say nothing and sit with her', sub: 'Her Relationship Level increases; she joins you', code: P.leah },
					],
					then: 'eveLeah',
				}))
			} else {
				story('codex_2', 'Codex 2: Leah Atwood', P.leah, fx('increase_leah_relationship'))
				relChange(g, 'leah', 1)
				xpAll(g, 1)
			}
			break
		case '3':
			if (eveHas(g, 'the_vale_is_full_of_fireworks')) {
				story('codex_3_fireworks', 'Codex 3: Simeon Atwood', P.simeon, fx('increase_simeon_relationship_by_2', 'take_control_of_simeon'))
				relChange(g, 'simeon', 2)
				xpAll(g, 2)
				eveTakeControl(g, i, 'simeon')
			} else {
				story('codex_3_no_fireworks', 'Codex 3: Simeon Atwood', P.simeon, fx('increase_simeon_relationship'))
				relChange(g, 'simeon', 1)
				xpAll(g, 1)
			}
			break
		case '4':
		case '5': {
			const [me, other] = id === '4' ? ['william', 'river'] : ['river', 'william']
			story(`codex_${id}`, `Codex ${id}: ${relName(me)}`, KEY_CODE[me], fx(`increase_${me}_relationship`, `take_control_of_${me}`, `set_${other}_relationship_to_0`, `spawn_${other}_enemy`))
			relChange(g, me, 1)
			xpAll(g, 2)
			eveTakeControl(g, i, me)
			if (!g.dawn!.gone.includes(other)) d0(g, other)
			eveSpawn(g, other, P.atwood, 'enemy')
			if (!v.codex.includes(id === '4' ? '5' : '4')) v.codex.push(id === '4' ? '5' : '4')
			break
		}
		case '6':
			if (eveHas(g, 'gideon_told_the_tale_of_the_annabelle_lee') && eveHas(g, 'gideon_found_his_treasure')) {
				story('codex_6_good', 'Codex 6: Gideon Mizrah', P.gideon, fx('gideon_finished_the_tale_of_the_annabelle_lee', 'increase_gideon_relationship_2xp', 'take_control_of_gideon'))
				dawnNote(g, 'gideon_finished_the_tale_of_the_annabelle_lee', 'In Gideon Mizrah’s Notes: Gideon finished the tale of the Annabelle Lee.')
				relChange(g, 'gideon', 1)
				xpAll(g, 2)
				eveTakeControl(g, i, 'gideon')
			} else {
				story('codex_6_bad', 'Codex 6: Gideon Mizrah', P.gideon, fx('increase_gideon_relationship'))
				relChange(g, 'gideon', 1)
				xpAll(g, 1)
			}
			break
		case '7':
			if (eveHas(g, 'you_backed_judith_up')) {
				story('codex_7_good', 'Codex 7: Judith Park', P.judith, fx('play_weapon', 'increase_judith_relationship_2xp', 'take_control_of_judith'))
				steps.push({ k: 'valeFreePlay', inv: i.idx, traits: ['weapon'], asset: false, title: 'You may play a Weapon card from your hand, ignoring its cost' })
				relChange(g, 'judith', 1)
				xpAll(g, 2)
				eveTakeControl(g, i, 'judith')
			} else {
				story('codex_7_bad', 'Codex 7: Judith Park', P.judith, fx('increase_judith_relationship'))
				relChange(g, 'judith', 1)
				xpAll(g, 1)
			}
			break
		case '8':
			if (eveHas(g, 'theo_is_having_second_thoughts') && eveHas(g, 'theo_reconciled_with_helen')) {
				story('codex_8_best', 'Codex 8: Theo Peters', P.theo, fx('increase_theo_relationship_2xp', 'take_control_of_theo'))
				relChange(g, 'theo', 1)
				xpAll(g, 2)
			} else if (eveHas(g, 'theo_is_having_second_thoughts')) {
				story('codex_8_okay', 'Codex 8: Theo Peters', P.theo, fx('increase_theo_relationship', 'take_control_of_theo'))
				relChange(g, 'theo', 1)
				xpAll(g, 1)
			} else story('codex_8_bad', 'Codex 8: Theo Peters', P.theo, fx('take_control_of_theo'))
			eveTakeControl(g, i, 'theo')
			break
		case '9':
			story('codex_9', 'Codex 9: Boarding House', P.boarding, fx('codex_9_effects'))
			steps.push(dawnAsk({
				kind: 'choose', inv: i.idx, title: 'Draw 3 cards or gain 3 resources?',
				options: [{ id: 'draw', label: 'Draw 3 cards' }, { id: 'gain', label: 'Gain 3 resources' }], then: 'eveThree',
			}))
			break
		case '10':
			story('codex_10', 'Codex 10: The Crossroads', EVE.crossroads, fx('codex_10_effects'))
			if (g.enemies.length)
				steps.push(dawnAsk({
					kind: 'choose', inv: i.idx, title: 'Choose an enemy: it disengages, moves to The Crossroads and exhausts',
					options: g.enemies.map((x) => ({ id: String(x.uid), label: `${nameOf(x.code)}${x.loc ? ` (${nameOf(loc(g, x.loc)!.code)})` : ''}`, code: x.code })), then: 'eveDance',
				}))
			break
		case '11':
			story('codex_11', 'Codex 11: Hemlock Chapel', P.chapel, fx('codex_11_effects'))
			steps.push({ k: 'valeDrawOrGain', inv: i.idx })
			break
		case '12':
		case '15': {
			const here = loc(g, i.loc)!
			const near = id === '12' ? [here.id, ...connected(g, here.id)] : [here.id]
			story(`codex_${id}`, `Codex ${id}: ${id === '12' ? 'The Old Mill' : 'Vale Schoolhouse'}`, id === '12' ? EVE.mill : P.school, fx(`codex_${id}_effects`))
			const targets = g.enemies.filter((x) => x.loc && near.includes(x.loc) && isResidentCard(x.code))
			if (targets.length)
				steps.push(dawnAsk({
					kind: 'choose', inv: i.idx, title: 'Choose a Resident enemy to slip away from (test any skill against 2)',
					options: targets.map((x) => ({ id: String(x.uid), label: `${nameOf(x.code)} (${nameOf(loc(g, x.loc)!.code)})`, code: x.code })), then: 'eveSlipPick',
				}))
			else say(g, 'There is no Resident enemy to slip away from.')
			break
		}
		case '13':
			if (e.hashing) {
				story('hemlocks_fight_story', 'Codex 13: The Atwood House', P.atwood, fx('increase_william_and_river_relationship', 'take_william_or_river'))
				dawnNote(g, 'the_hemlocks_made_a_truce', 'The Hemlocks made a truce.')
				relChange(g, 'william', 1)
				relChange(g, 'river', 1)
				xpAll(g, 2)
				for (const x of ['4', '5']) if (!v.codex.includes(x)) v.codex.push(x)
				const can = ['william', 'river'].filter((k) => e.aside.includes(k))
				if (can.length)
					steps.push(dawnAsk({
						kind: 'choose', inv: i.idx, title: 'Take William Hemlock or River Hawthorne under your control',
						options: can.map((k) => ({ id: k, label: relName(k), code: KEY_CODE[k] })), then: 'eveHeir',
					}))
				break
			}
			story('codex_13_story', 'Codex 13: The Atwood House', P.atwood, fx('codex_13_choice'))
			steps.push(dawnAsk({
				kind: 'choose', inv: i.idx, title: 'William and River fight over the papers: you must decide (choose one)',
				options: [
					{ id: 'river', label: 'Help River gather the papers', sub: 'Only if River is reclaiming their legacy', code: P.river, disabled: !eveHas(g, 'river_is_reclaiming_their_legacy') || !e.aside.includes('river') },
					{ id: 'william', label: 'Help William gather the papers', sub: 'Only if William is resolved', code: P.william, disabled: !eveHas(g, 'william_is_resolved') || !e.aside.includes('william') },
					{ id: 'fight', label: 'Let them fight it out' },
				],
				then: 'eveHashing',
			}))
			// the codex stays open until the choice says otherwise
			v.codex = v.codex.filter((x) => x !== '13')
			break
		case '14':
			story('codex_14', 'Codex 14: Tad’s General Store', P.store, fx('codex_14_effects'))
			steps.push({ k: 'gain', inv: i.idx, n: 3 }, { k: 'say', text: `${i.name} gains 3 resources.` })
			break
		case '16':
			story('codex_16', 'Codex 16: The Commons', P.commons, fx('codex_16_effects'))
			steps.push(dawnAsk({
				kind: 'choose', inv: i.idx, title: 'Martha Jean: you may move to any other location (then take an additional action this turn)',
				options: g.locs.filter((l) => l.id !== i.loc).map((l) => ({ id: l.id, label: nameOf(l.code), code: l.code })), then: 'eveMartha', optional: true,
			}))
			break
		case 'omega':
			story('codex_omega', 'Codex Ω: Bertie Musgrave', '10701', fx('codex_omega_effects'))
			dawnNote(g, 'bertie_perished', 'Bertie perished.')
			if (i.hand.length) steps.push({ k: 'eveOmega', inv: i.idx })
			break
		case 'theta':
			story('codex_sigma', 'Codex Θ: Dr. Rosa Marquez', EVE.marquez, fx('codex_sigma_effects'))
			steps.push(dawnAsk({
				kind: 'choose', inv: i.idx, title: 'Choose an investigator to draw 5 cards',
				options: active(g).map((x) => ({ id: String(x.idx), label: x.name, code: x.code })), then: 'eveFive',
			}))
			break
		default:
			v.codex = v.codex.filter((x) => x !== id)
			return
	}
	now(g, ...steps)
}
/** Set a resident's Relationship Level to 0. */
function d0(g: Game, key: string) {
	g.vale!.rel[key] = 0
	say(g, `${relName(key)}'s Relationship Level is set to 0.`)
}

function eveStep(g: Game, s: Step) {
	const i = s.inv != null ? g.invs[s.inv] : undefined
	const e = g.eve!
	const v = g.vale!
	const S = GUIDE.the_final_evening?.story ?? {}
	switch (s.k) {
		case 'eveIntro': {
			// (intro_1 is read on the Intro screen)
			const plan = g.dawn!.log.includes('dr_marquez_has_a_plan')
			if (!plan) return eveIntro(g, 'interrupted')
			notice(g, { kind: 'notice', style: 'story', title: 'Dr. Marquez speaks up', story: 'intro_2', code: EVE.marquez })
			const ok = (v.rel.rachel ?? 0) >= 3
			const why = ok ? undefined : 'Only if Mother Rachel’s Relationship Level is 3'
			later(g, dawnAsk({
				kind: 'choose', inv: g.lead, title: 'The investigators must decide (choose one)',
				text: `Mother Rachel’s Relationship Level: ${v.rel.rachel ?? 0}.`,
				options: [
					{ id: 'believed', label: 'Lay yourself at Mother Rachel’s feet', sub: why ?? 'Believe her (+1 cultist token)', code: VALE.rachel, disabled: !ok },
					{ id: 'lied', label: 'Signal Dr. Marquez, then bow to her', sub: why ?? 'Lie to her (+1 cultist, +1 elder thing)', code: VALE.rachel, disabled: !ok },
					{ id: 'interrupted', label: 'Let Dr. Marquez interrupt the feast', sub: '+1 tablet, +1 elder thing', code: EVE.marquez },
				],
				then: 'eveChoice',
			}))
			return
		}
		case 'eveChoice':
			return eveIntro(g, s.choice as 'believed' | 'lied' | 'interrupted')
		case 'eveSetup':
			return eveSetup(g)
		case 'eveMarquez': {
			const x = g.invs[Number(s.choice)]
			e.allies.push({ code: EVE.marquez, owner: x.idx })
			say(g, `${x.name} takes control of Dr. Rosa Marquez.`)
			return
		}
		case 'eveParleyWon': {
			const en = enemy(g, s.enemy)
			if (!en) return
			g.enemies = g.enemies.filter((x) => x !== en)
			if (en.code === EVE.reveler) return say(g, `${i!.name} talks the Frenzied Reveler down: it is removed from the game.`)
			const k = enemyKey(en.code)
			if (k && !e.aside.includes(k)) e.aside.push(k)
			say(g, `${nameOf(en.code)} is set aside, out of play.`)
			return
		}
		case 'eveExhort': {
			const here = g.enemies.filter((x) => x.loc === i!.loc && isResidentCard(x.code))
			if (!i!.damage || !here.length) return
			if (here.length === 1) return now(g, { k: 'eveExhortTo', inv: i!.idx, choice: String(here[0].uid) })
			g.prompt = { kind: 'choose', inv: i!.idx, title: 'Move 1 of your damage to which Resident enemy?', options: here.map((x) => ({ id: String(x.uid), label: nameOf(x.code), code: x.code })), then: 'eveExhortTo' }
			return
		}
		case 'eveExhortTo': {
			const en = enemy(g, Number(s.choice))
			if (!en || !i!.damage) return
			i!.damage--
			say(g, `The locals take ${i!.name}'s side: 1 damage moves to ${nameOf(en.code)}.`)
			return hitEnemy(g, i!, en.uid, 1, 'move')
		}
		case 'eveLeah':
			if (s.choice === 'ask') {
				dawnStory(g, 'leah_2', 'Leah Atwood', VALE.leah, S.leah_relationship_0?.text)
				d0(g, 'leah')
			} else {
				dawnStory(g, 'leah_3', 'Leah Atwood', VALE.leah, [S.increase_leah_relationship?.text, S.take_control_of_leah?.text].filter(Boolean).join(' '))
				relChange(g, 'leah', 1)
				xpAll(g, 1)
				eveTakeControl(g, i!, 'leah')
			}
			return
		case 'eveThree':
			if (s.choice === 'draw') {
				drawPlayer(g, i!, 3)
				say(g, `${i!.name} draws 3 cards.`)
			} else {
				i!.resources += 3
				say(g, `${i!.name} gains 3 resources.`)
			}
			return
		case 'eveDance': {
			const en = enemy(g, Number(s.choice))
			if (!en) return
			en.engaged = null
			en.loc = valeLoc(g, VALE.crossroads)!.id
			en.exhausted = true
			say(g, `${nameOf(en.code)} is swept into the dance at The Crossroads (exhausted).`)
			return
		}
		case 'eveSlipPick':
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: 'Test which skill against 2?',
				options: SKILLS.map((x) => ({ id: x, label: `${SKILL_NAME[x]} (${skillValue(g, i!, x)})` })), then: 'eveSlipTest', data: Number(s.choice),
			}
			return
		case 'eveSlipTest':
			return now(g, testStep(g, i!, s.choice as Skill, 2, 'other', 'Slip away', { onWin: [{ k: 'eveSlip', inv: i!.idx, enemy: s.data }] }))
		case 'eveSlip': {
			const en = enemy(g, s.enemy)
			if (!en) return
			en.engaged = null
			en.exhausted = true
			return say(g, `${i!.name} automatically evades ${nameOf(en.code)}.`)
		}
		case 'eveHeir':
			eveTakeControl(g, i!, s.choice as string)
			return
		case 'eveHashing': {
			const c = s.choice as string
			if (c === 'river' || c === 'william') {
				v.codex.push('13')
				dawnStory(g, `spawn_${c}`, relName(c), KEY_CODE[c], S[`spawn_${c}`]?.text)
				return eveSpawn(g, c, VALE.atwood, 'asset')
			}
			if (eveHas(g, 'william_is_resolved') || eveHas(g, 'river_is_reclaiming_their_legacy')) {
				e.hashing = true
				dawnStory(g, 'codex_13_story', 'The Hemlocks are hashing it out', VALE.atwood, S.remember_the_hemlocks_are_hasing_it_out?.text)
				return say(g, 'Remember: the Hemlocks are hashing it out. You may read codex 13 again.')
			}
			v.codex.push('13')
			return say(g, 'No effect.')
		}
		case 'eveMartha': {
			if (s.choice === 'skip') return
			moveTo(g, i!, s.choice)
			i!.actions += 1
			return say(g, `${i!.name} may take an additional action this turn.`)
		}
		case 'eveOmega':
			if (!i!.hand.length) return
			g.prompt = { kind: 'pickHand', inv: i!.idx, title: 'Codex Ω: choose and discard 3 cards from your hand', count: Math.min(3, i!.hand.length), then: 'discardPicked' }
			return
		case 'eveFive': {
			const x = g.invs[Number(s.choice)]
			drawPlayer(g, x, 5)
			return say(g, `${x.name} draws 5 cards.`)
		}
		case 'eveRachelHits': {
			// Mother Rachel, Forced: after you deal damage to her, a different Resident enemy at her location attacks you
			const r = g.enemies.find((x) => x.code === EVE.rachel)
			if (!r || !i || isOut(i)) return
			const others = g.enemies.filter((x) => x !== r && x.loc === r.loc && isResidentCard(x.code))
			if (!others.length) return
			if (others.length === 1) {
				say(g, `At Mother Rachel's word, ${nameOf(others[0].code)} attacks ${i.name}!`)
				return now(g, { k: 'attack', enemy: others[0].uid, inv: i.idx, exhaust: false, force: true })
			}
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Mother Rachel: choose a different Resident enemy at her location — it attacks you', options: others.map((x) => ({ id: String(x.uid), label: nameOf(x.code), code: x.code })), then: 'eveRachelPick' }
			return
		}
		case 'eveRachelPick': {
			const en = enemy(g, Number(s.choice))
			if (!en) return
			say(g, `At Mother Rachel's word, ${nameOf(en.code)} attacks ${i!.name}!`)
			return now(g, { k: 'attack', enemy: en.uid, inv: i!.idx, exhaust: false, force: true })
		}
		case 'eveElusive': {
			const en = enemy(g, s.enemy)
			if (en) elusive(g, en, 'slips away into the crowd')
			return
		}
		case 'eveLambAsk': {
			const en = enemy(g, s.enemy)
			if (!en || !e.lambs) return
			g.prompt = {
				kind: 'choose', inv: s.inv, title: `Lambs to the Slaughter: add ${nameOf(en.code)} to the victory display?`,
				text: `You evaded by 2 or more. ${residentsInVictory(g)} of ${1 + players(g)} Resident cards are in the victory display.`,
				options: [{ id: 'yes', label: 'Lead them to their place at the table', code: en.code }], then: 'eveLamb', data: en.uid, optional: true,
			}
			return
		}
		case 'eveLamb': {
			if (s.choice !== 'yes') return
			const en = enemy(g, s.data)
			if (!en) return
			g.enemies = g.enemies.filter((x) => x !== en)
			g.victory.push(en.code)
			say(g, `${nameOf(en.code)} is led to their place at the table (victory display).`)
			return eveLambsCheck(g)
		}
		case 'eveSleep':
			// The Sleep: each investigator is defeated and suffers 1 mental or 1 physical trauma
			if (!i || isOut(i)) return
			g.prompt = {
				kind: 'choose', inv: i.idx, title: `The Sleep: ${i.name} suffers 1 physical or 1 mental trauma`,
				options: [{ id: 'physical', label: '1 physical trauma', code: i.code }, { id: 'mental', label: '1 mental trauma', code: i.code }], then: 'eveSlept',
			}
			return
		case 'eveSlept':
			if (!i) return
			if (s.choice === 'mental') i.mental++
			else i.physical++
			i.defeated = true
			for (const en of g.enemies) if (en.engaged === i.idx) en.engaged = null
			return say(g, `${i.name} is defeated and suffers 1 ${s.choice} trauma.`)
	}
}

const residentsInVictory = (g: Game) => g.victory.filter(isResidentCard).length
/** Lambs to the Slaughter's objective: 1 plus 1 per investigator Resident cards in the victory display → R3. */
function eveLambsCheck(g: Game) {
	if (!g.eve?.lambs || g.over) return
	if (residentsInVictory(g) >= 1 + players(g)) {
		say(g, 'Mother Rachel’s flock is gathered at the table.')
		g.steps = []
		later(g, { k: 'end', res: 'R3' })
	}
}

/** After a test: Retaliate, Alert, Elusive; Lambs to the Slaughter's evade by 2. */
function eveTestDone(g: Game, t: SkillTest): Step[] {
	const out: Step[] = []
	if ((t.kind !== 'fight' && t.kind !== 'evade') || typeof t.target !== 'number') return out
	const en = enemy(g, t.target)
	if (!en) return out
	const txt = keyText(g, en.code)
	if (t.kind === 'fight' && !t.success && !en.exhausted && /\bRetaliate\b/.test(txt)) {
		say(g, `${nameOf(en.code)} retaliates!`)
		out.push({ k: 'attack', enemy: en.uid, inv: t.inv, exhaust: false, force: true })
	}
	if (t.kind === 'evade' && !t.success && /\bAlert\b/.test(txt)) {
		say(g, `${nameOf(en.code)} is alert — it lashes out!`)
		out.push({ k: 'attack', enemy: en.uid, inv: t.inv, exhaust: false, force: true })
	}
	if (t.kind === 'fight' && !en.exhausted && /\bElusive\b/.test(txt)) out.push({ k: 'eveElusive', enemy: en.uid })
	if (t.kind === 'evade' && t.success && (t.by ?? 0) >= 2 && g.eve!.lambs && isResidentCard(en.code)) out.push({ k: 'eveLambAsk', inv: t.inv, enemy: en.uid })
	return out
}

/** Bertie Musgrave: damage that would be assigned to a Resident enemy at his location goes to him while he is ready. */
function eveRedirect(g: Game, e: Enemy): Enemy {
	if (!isResidentCard(e.code)) return e
	const b = g.enemies.find((x) => x.code === EVE.bertie && x.loc === e.loc && !x.exhausted)
	if (!b) return e
	say(g, `Bertie Musgrave throws himself in the way: the damage is assigned to him instead.`)
	return b
}

/** An enemy of The Final Evening is defeated. Returns true if it was handled here. */
function eveDefeated(g: Game, i: Investigator, e: Enemy): boolean {
	g.enemies = g.enemies.filter((x) => x !== e)
	if (e.code === EVE.reveler) {
		g.agenda.doom++
		say(g, 'Frenzied Reveler, Forced: 1 doom is placed on the agenda.')
		later(g, { k: 'checkDoom' })
		return true
	}
	if (e.code === EVE.bertie) {
		say(g, 'Bertie Musgrave falls.')
		later(g, { k: 'valeCodex', inv: i.idx, n: 'omega' })
		return true
	}
	if (e.code === EVE.rachel) {
		g.victory.push(e.code)
		say(g, 'Mother Rachel staggers back, clutching her side.')
		if (!g.eve!.lambs) {
			g.steps = []
			later(g, { k: 'end', res: 'R1' })
		}
		return true
	}
	// residents: Victory 0, into the victory display
	g.victory.push(e.code)
	eveLambsCheck(g)
	return true
}

/** Bertie, Patrol (Mother Rachel's location): one step toward her during the enemy phase. */
function eveBertie(g: Game) {
	const b = g.enemies.find((x) => x.code === EVE.bertie)
	if (!b || b.exhausted || b.engaged != null || !b.loc) return
	const r = g.enemies.find((x) => x.code === EVE.rachel)?.loc ?? g.vale!.residents.find((x) => x.code === VALE.rachel)?.loc
	if (!r || r === b.loc) return
	const back = distances(g, r)
	const step = connected(g, b.loc).sort((a, c) => (back[a] ?? 99) - (back[c] ?? 99))[0]
	if (step) {
		b.loc = step
		say(g, 'Bertie Musgrave drifts toward Mother Rachel.')
	}
}

function eveAgendaEnds(g: Game) {
	const e = g.eve!
	g.steps = []
	if (e.lambs) {
		const a = ENC[EVE.lambs]
		say(g, `The agenda advances: ${a.backName}.`)
		notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
		for (const i of active(g)) {
			i.resigned = true
			say(g, `${i.name} resigns.`)
		}
		return later(g, { k: 'end', res: 'no_resolution' })
	}
	const a = ENC[EVE.agenda]
	say(g, `The agenda advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	later(g, ...rotate(g).map((i) => ({ k: 'eveSleep', inv: i.idx })), { k: 'end', res: 'no_resolution' })
}

/** The Final Evening ends. `over.chain` holds the resolutions to read; `over.log` the campaign log (`#` = flags);
 * devoured (R3) asks the players to replay the prelude or lose the campaign. */
function eveEnding(g: Game, res: string) {
	const d = g.dawn!
	const e = g.eve!
	let chain: string[]
	if (res === 'R1') chain = ['R1', 'R4']
	else if (res === 'R3') chain = ['R3']
	else chain = e.choice === 'believed' ? ['no_resolution', 'R2', 'R3'] : ['no_resolution', 'R4']
	const devoured = chain.includes('R3')
	const adds = e.choice === 'interrupted' && e.allies.some((a) => a.code === EVE.marquez) ? [{ inv: e.allies.find((a) => a.code === EVE.marquez)!.owner, code: EVE.marquez }] : []
	if (devoured) say(g, 'Each investigator is devoured by the Colour Out of Space.')
	g.over = {
		resolution: chain[chain.length - 1], xp: 0, trauma: {}, bonusXp: 0,
		log: [...d.notes, ...d.flags.map((f) => '#' + f), ...(devoured ? ['#devoured'] : [])],
		chain, adds,
	}
	g.steps = []
	return chain[chain.length - 1]
}

// ================================================================ Devil Reef (The Innsmouth Conspiracy, Scenario IV)
// Three weeks earlier: Mr. Moore's Fishing Vessel takes you out to Devil Reef. Churning Waters in the middle, five
// islands around it (connected by their icons: to Churning Waters, and in a ring once revealed); caves grow out of each island as it is
// revealed — Tidal Tunnels below, left and right, and the Unfathomable Depths of Y'ha-nthlei beyond them. Find the
// purple, white and black keys and get back to the boat before the tide swallows the reef.
export const REEF = {
	scenario: '07163',
	agendaV1: '07164',
	agendaV2: '07165',
	agenda2: '07166',
	terrorV1: '07164b',
	terrorV2: '07165b',
	act: '07167',
	churning: '07168',
	lonely: '07169',
	cove: '07170',
	waveworn: '07171',
	salt: '07172',
	black: '07173',
	bootA: '07174a',
	bootB: '07174b',
	grottoA: '07175a',
	grottoB: '07175b',
	ruinsA: '07176a',
	ruinsB: '07176b',
	templeA: '07177a',
	templeB: '07177b',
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
	lloigor: '07086',
	pull: '07087',
	malfunction: '07099',
}
export const isReef = (g: Game) => g.scenario === 'devil_reef'
const ISLANDS = [REEF.lonely, REEF.cove, REEF.waveworn, REEF.salt, REEF.black]
const TUNNELS = [PIT.underwaterCavern, PIT.underwaterCavern, PIT.tidalPool, PIT.tidalPool, PIT.undergroundRiver, PIT.undergroundRiver, REEF.bootA, REEF.bootB]
/** Each island's own place around Churning Waters (x, y on the table), in the order of the ring its icons make. Together
 * with REEF_GROW they are chosen so that no two connections cross or run over another location, and so that caves of
 * different islands are never adjacent. Unrevealed islands are dealt into the five places at random; an island takes its
 * own place when it is revealed (`settleReef`), so the map never hints at what is still facedown. */
export const REEF_AT: Record<string, [number, number]> = {
	[REEF.lonely]: [2.2, 0],
	[REEF.black]: [1, 1.4],
	[REEF.waveworn]: [3.1, 3.2],
	[REEF.cove]: [5.2, 1.3],
	[REEF.salt]: [3.7, 0],
}
export const REEF_CHURNING: [number, number] = [3.7, 1.7]
/** Where each island's revealed text puts its caves: Tidal Tunnels (t) and Unfathomable Depths (d), relative to it. */
export const REEF_GROW: Record<string, { t: [number, number][]; d: [number, number][] }> = {
	[REEF.lonely]: { t: [[-1, 0], [0, 1]], d: [] },
	[REEF.cove]: { t: [[0, 1]], d: [[0, 2]] },
	[REEF.waveworn]: { t: [[-1, 0], [0, 1]], d: [[1, 0]] },
	[REEF.salt]: { t: [[1, 0]], d: [] },
	[REEF.black]: { t: [[-1, 0], [0, 1]], d: [[-1, 1]] },
}
/** Where the caves grew before the islands had their own places (games saved then), in REEF_GROW's order. */
export const REEF_GROW_OLD: typeof REEF_GROW = {
	[REEF.lonely]: { t: [[-1, 0], [1, 0]], d: [] },
	[REEF.cove]: { t: [[0, 1]], d: [[-1, 1]] },
	[REEF.waveworn]: { t: [[-1, 0], [1, 0]], d: [[0, 1]] },
	[REEF.salt]: { t: [[0, 1]], d: [] },
	[REEF.black]: { t: [[-1, 0], [0, 1]], d: [[-1, 1]] },
}
/** The keys of Y'ha-nthlei: which key each Unfathomable Depths holds, the two keys and clues it asks for, the flashback. */
export const REEF_CLAIM: Record<string, { key: Key; need: [Key, Key]; per: number; fb: 'ix' | 'x' | 'xi' }> = {
	[REEF.grottoA]: { key: 'purple', need: ['red', 'blue'], per: 2, fb: 'ix' },
	[REEF.grottoB]: { key: 'purple', need: ['green', 'yellow'], per: 3, fb: 'ix' },
	[REEF.ruinsA]: { key: 'white', need: ['red', 'yellow'], per: 2, fb: 'x' },
	[REEF.ruinsB]: { key: 'white', need: ['blue', 'green'], per: 3, fb: 'x' },
	[REEF.templeA]: { key: 'black', need: ['red', 'green'], per: 2, fb: 'xi' },
	[REEF.templeB]: { key: 'black', need: ['blue', 'yellow'], per: 3, fb: 'xi' },
}
const REEF_FB: Record<string, { story: string; memory: string; title: string; relic: string; key: Key }> = {
	ix: { story: 'flashback_9_story', memory: 'discovery of a strange idol', title: 'Flashback IX', relic: REEF.idol, key: 'purple' },
	x: { story: 'flashback_10_story', memory: 'discovery of an unholy mantle', title: 'Flashback X', relic: REEF.mantle, key: 'white' },
	xi: { story: 'flashback_11_story', memory: 'discovery of a mystical relic', title: 'Flashback XI', relic: REEF.headdress, key: 'black' },
}
/** The story asset that follows each of the three keys. */
export const RELIC_OF: Partial<Record<Key, string>> = { purple: REEF.idol, white: REEF.mantle, black: REEF.headdress }
const REEF_SETS = ['devil_reef', 'agents_of_hydra', 'creatures_of_the_deep', 'malfunction', 'rising_tide']

const r10 = (v: number) => Math.round(v * 10) / 10
const isOcean = (l: Location) => hasTrait(l.code, 'ocean')
const isCave = (l: Location) => hasTrait(l.code, 'cave')
export const isIsland = (l: Location) => ISLANDS.includes(l.code)
export const isYha = (code: string) => !!REEF_CLAIM[code]
/** The name a location shows (its unrevealed side's name while unrevealed). */
export const reefName = (g: Game, id: string | null) => {
	const l = loc(g, id)
	if (!l) return '?'
	return l.revealed ? nameOf(l.code) : ((card(l.code) as { backName?: string }).backName ?? nameOf(l.code))
}
/** Is this investigator in the Fishing Vessel? */
export const aboard = (g: Game, i: Investigator) => !!g.reef?.aboard.includes(i.idx)
/** Your location's flood level — in the Fishing Vessel your location counts as unflooded. */
export function floodFor(g: Game, i: Investigator) {
	if (aboard(g, i)) return 0
	return loc(g, i.loc)?.flood ?? 0
}
/** Who controls a key (an active investigator), if anyone. */
export const keyHolder = (g: Game, k: Key) => active(g).find((i) => i.keys.includes(k))
/** Does this investigator control one of the story assets found in the reef (it follows its key)? */
export const holdsRelic = (g: Game, i: Investigator, k: Key) => !!g.reef?.relics.includes(k) && i.keys.includes(k) && !isOut(i)

/** The islands' connection icons (read off the cards): Churning Waters (triangle) connects to every island, either
 * side; an unrevealed island (circle) only to Churning Waters; revealed, they link in a ring — Lonely Isle (square) to
 * Black Reef (plus) and Salt Marshes (diamond), Hidden Cove (heart) to Salt Marshes and Waveworn Island (star),
 * Waveworn Island to Black Reef. */
export const ISLAND_LINKS: [string, string][] = [
	[REEF.lonely, REEF.black],
	[REEF.lonely, REEF.salt],
	[REEF.cove, REEF.salt],
	[REEF.cove, REEF.waveworn],
	[REEF.waveworn, REEF.black],
]
function reefConnected(g: Game, l: Location): string[] {
	if (l.code === REEF.churning) return g.locs.filter(isIsland).map((x) => x.id)
	const out: string[] = []
	if (isIsland(l)) {
		const c = g.locs.find((x) => x.code === REEF.churning)
		if (c) out.push(c.id)
		if (l.revealed)
			for (const [a, b] of ISLAND_LINKS) {
				const other = l.code === a ? b : l.code === b ? a : null
				const o = other ? g.locs.find((x) => x.code === other) : undefined
				if (o?.revealed) out.push(o.id)
			}
	}
	for (const o of g.locs) {
		if (o.id === l.id || o.code === REEF.churning) continue
		if (isOcean(l) && isOcean(o)) continue
		const dx = Math.abs(r10(o.x - l.x))
		const dy = Math.abs(r10(o.y - l.y))
		if ((dx === 1 && dy === 0) || (dx === 0 && dy === 1)) out.push(o.id)
	}
	return out
}
/** How many actions moving to a connecting location costs (null: you can't): in the vessel you can't move on your own;
 * swimming from one Ocean location to another costs 2 more. */
export function reefMoveCost(g: Game, i: Investigator, to: string): number | null {
	const l = loc(g, i.loc)
	const t = loc(g, to)
	if (!l || !t || !connected(g, l.id).includes(to)) return null
	if (aboard(g, i)) return null
	return isOcean(l) && isOcean(t) ? 3 : 1
}

/** Can a card's move go there? The agenda's 2 actions for swimming between Ocean locations are an additional cost of it. */
const swims = (g: Game, i: Investigator, to: string) => !g.reef || reefMoveCost(g, i, to) === 1 || (reefMoveCost(g, i, to) === 3 && i.actions >= 2)

function setupReef(g: Game, s: Setup) {
	const memories = [...(s.tic?.memories ?? [])]
	const flags = s.tic?.flags ?? []
	const r: ReefState = {
		vessel: null,
		aboard: [],
		noBoard: [],
		depthsAside: [],
		terror: memories.includes('a battle with a horrifying devil') ? 'v1' : 'v2',
		relics: [],
		actKeys: [],
		tide: false,
		peeked: [],
		ambush: 0,
		malfunction: 0,
		massive: [],
		stalled: [],
		lose: [],
		used: [],
		memories,
		flags: [...flags],
		notes: [],
	}
	g.reef = r
	for (const t of s.tic?.added ?? []) g.bag.push(t)
	// Investigator setup: Elina Harper is removed from the game for this scenario
	for (const i of g.invs) {
		i.deck = i.deck.filter((c) => c.code !== ELINA.harper)
		i.play = i.play.filter((c) => c.code !== ELINA.harper)
	}
	// Churning Waters (fully flooded) with the Fishing Vessel; everyone begins in the vessel
	const cw = addLoc(g, REEF.churning, REEF_CHURNING[0], REEF_CHURNING[1])
	cw.revealed = true
	cw.flood = 2
	r.vessel = cw.id
	for (const i of g.invs) i.loc = cw.id
	r.aboard = g.invs.map((i) => i.idx)
	// the five Devil Reef islands, shuffled into their spots, unrevealed
	const isl = shuffle([...ISLANDS], rng(g))
	isl.forEach((code, k) => addLoc(g, code, ...REEF_AT[ISLANDS[k]]))
	// the Unfathomable Depths: one of each name removed without looking; the other 3 set aside
	r.depthsAside = shuffle([[REEF.grottoA, REEF.grottoB], [REEF.ruinsA, REEF.ruinsB], [REEF.templeA, REEF.templeB]].map((p) => p[pick(2, rng(g))]), rng(g))
	g.tidal = shuffle([...TUNNELS], rng(g))
	// keys: purple, white and black faceup; the other four facedown
	g.keysAside = { up: ['purple', 'white', 'black'], down: shuffle<Key>(['red', 'yellow', 'green', 'blue'], rng(g)) }
	g.setAside = [REEF.idol, REEF.mantle, REEF.headdress]
	const enc: string[] = []
	for (const c of Object.values(ENC)) {
		if (!REEF_SETS.includes(c.set)) continue
		if (!['enemy', 'treachery'].includes(c.type) || [REEF.terrorV1, REEF.terrorV2].includes(c.code)) continue
		for (let k = 0; k < c.qty; k++) enc.push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	g.invs.forEach((i, k) => {
		const t = s.trauma?.[k]
		if (t) {
			i.damage = t.physical ?? 0
			i.horror = t.mental ?? 0
		}
		drawOpening(g, i)
	})
	say(g, 'Friday, September 2, 1927. Three weeks earlier: Mr. Moore takes you out to Devil Reef in his fishing boat.')
	notice(g, { kind: 'notice', style: 'card', title: 'Fishing Vessel', code: REEF.vessel, text: 'Everyone begins in the Fishing Vessel at Churning Waters. Tap your location to enter or leave it (free, once per round). While you are in it your location counts as unflooded, and you cannot move on your own; its ➤ ability (1 action) sails it — and everyone in it — to a connecting Ocean location. Swimming from one Ocean location to another costs 2 more actions.' })
	g.steps = []
	// Thomas Dawson: in an opening hand (the mission succeeded), else shuffled into a deck
	const ok = flags.includes('mission_succeeded')
	if (g.invs.length === 1) later(g, { k: ok ? 'reefDawsonHand' : 'reefDawsonDeck', inv: 0, choice: '0' })
	else later(g, { k: 'reefAsk', p: { kind: 'choose', inv: 0, title: ok ? 'Agent Dawson boards the ship: add Thomas Dawson to whose opening hand?' : 'Agent Dawson comes along: shuffle Thomas Dawson into whose deck?', options: g.invs.map((x) => ({ id: String(x.idx), label: x.name, code: x.code })), then: ok ? 'reefDawsonHand' : 'reefDawsonDeck' } })
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'phase', p: 'investigation' })
}

// ---------------------------------------------------------------- locations
function reefPlace(g: Game, from: Location, code: string, dx: number, dy: number) {
	const x = r10(from.x + dx)
	const y = r10(from.y + dy)
	if (g.locs.some((l) => r10(l.x) === x && r10(l.y) === y)) return
	addLoc(g, code, x, y)
}
/** Put every revealed island in its own place, its caves along with it, and the unrevealed ones in the places left over.
 * Only the picture changes: ids, clues, floods and whoever is there stay, and the same locations touch. Called when an
 * island is revealed, and when a game saved on the older map is loaded. */
export function settleReef<T extends Game>(g: T): T {
	if (!g.reef) return g
	const same = (l: Location, [x, y]: [number, number]) => r10(l.x) === x && r10(l.y) === y
	const moves: [Location, number, number][] = []
	const free = { ...REEF_AT }
	for (const l of g.locs) {
		if (l.code === REEF.churning) moves.push([l, ...REEF_CHURNING])
		if (!isIsland(l) || !l.revealed) continue
		const [x, y] = REEF_AT[l.code]
		delete free[l.code]
		if (same(l, [x, y])) continue
		moves.push([l, x, y])
		const old = REEF_GROW_OLD[l.code]
		const now = REEF_GROW[l.code]
		;[...old.t, ...old.d].forEach(([dx, dy], k) => {
			const cave = g.locs.find((c) => isCave(c) && same(c, [r10(l.x + dx), r10(l.y + dy)]))
			const [nx, ny] = [...now.t, ...now.d][k]
			if (cave) moves.push([cave, r10(x + nx), r10(y + ny)])
		})
	}
	const hidden = g.locs.filter((l) => isIsland(l) && !l.revealed)
	const homeless = hidden.filter((l) => {
		const k = Object.keys(free).find((c) => same(l, free[c]))
		if (k) delete free[k]
		return !k
	})
	Object.values(free).forEach(([x, y], k) => homeless[k] && moves.push([homeless[k], x, y]))
	for (const [l, x, y] of moves) [l.x, l.y] = [x, y]
	return g
}
function reefRevealed(g: Game, l: Location) {
	const r = g.reef!
	if (isIsland(l)) settleReef(g)
	const grow = REEF_GROW[l.code]
	if (grow) {
		for (const [dx, dy] of grow.t) {
			const c = g.tidal?.shift()
			if (c) (reefPlace(g, l, c, dx, dy), say(g, 'A Tidal Tunnel opens in the rock.'))
		}
		for (const [dx, dy] of grow.d) {
			const c = r.depthsAside.shift()
			if (c) (reefPlace(g, l, c, dx, dy), say(g, 'Beyond it, the Unfathomable Depths.'))
		}
	}
	switch (l.code) {
		case REEF.waveworn:
		case REEF.salt:
		case REEF.black:
		case PIT.undergroundRiver:
		case REEF.grottoA:
		case REEF.grottoB:
			raiseFlood(g, l)
			break
		case PIT.underwaterCavern:
		case REEF.ruinsA:
		case REEF.ruinsB:
			setFlood(g, l, 2)
			break
	}
	if ([PIT.tidalPool, REEF.bootA, REEF.bootB].includes(l.code)) placeKeyFacedown(g, l)
	const claim = REEF_CLAIM[l.code]
	if (claim && g.keysAside.up.includes(claim.key)) {
		take(g.keysAside.up as string[], claim.key)
		l.keys.push(claim.key)
		l.hiddenKeys.push(claim.key)
		say(g, `The ${claim.key} key lies in ${nameOf(l.code)}.`)
	}
}

type ReefAb = { what: string; label: string; action: boolean; code?: string; cost?: number }
export function reefLocAbilities(g: Game, i: Investigator, l: Location): ReefAb[] {
	const r = g.reef!
	const out: ReefAb[] = []
	const here = r.vessel === l.id
	const inIt = aboard(g, i)
	if (takeableKeys(g, i) && !isYha(l.code)) out.push({ what: 'keys', label: 'Take the key' + (l.keys.length > 1 ? 's' : ''), action: false })
	// Y'ha-nthlei: the investigators here control both keys and spend the clues, as a group
	const claim = REEF_CLAIM[l.code]
	if (claim && l.keys.includes(claim.key)) {
		const crew = active(g).filter((x) => x.loc === l.id)
		const keys = crew.flatMap((x) => x.keys)
		const need = claim.per * players(g)
		const have = crew.reduce((n, x) => n + x.clues, 0)
		if (claim.need.every((k) => keys.includes(k)) && have >= need) out.push({ what: 'claim', label: `Spend ${need} clues as a group (you hold the ${claim.need.join(' and ')} keys): take the ${claim.key} key and read ${REEF_FB[claim.fb].title}`, action: false, code: l.code })
	}
	// the Fishing Vessel: enter or leave it (free, once per round)
	if (here && !inIt && !i.used.includes('board@round') && canBoard(g, i)) out.push({ what: 'board', label: 'Enter the Fishing Vessel', action: false, code: REEF.vessel })
	if (inIt && !i.used.includes('board@round')) out.push({ what: 'leave', label: 'Leave the Fishing Vessel', action: false, code: REEF.vessel })
	if (inIt && !r.malfunction) {
		const sea = connected(g, l.id).filter((x) => isOcean(loc(g, x)!))
		if (sea.length) out.push({ what: 'sail', label: 'Fishing Vessel: sail to a connecting Ocean location (everyone in it comes along)', action: true, code: REEF.vessel })
	}
	if (here && r.malfunction) out.push({ what: 'fix', label: `Malfunction: test Intellect (3) to discard it${r.malfunction > 1 ? ` (${r.malfunction} attached)` : ''}`, action: true, code: REEF.malfunction })
	if (l.code === REEF.churning && inIt) out.push({ what: 'resign', label: 'Resign: everyone in the Fishing Vessel sails back to the harbour (their purple, white and black keys go on the act)', action: true })
	if (l.code === REEF.salt && i.keys.includes('purple') && !r.used.includes('salt') && g.locs.some((x) => !x.revealed && !isIsland(x))) out.push({ what: 'salt', label: 'You control the purple key: look at the revealed side of a Tidal Tunnel or Unfathomable Depths', action: true })
	if (l.code === REEF.bootA && i.keys.includes('white') && !r.used.includes('boot-a')) out.push({ what: 'bootA', label: 'You control the white key: draw 3 cards', action: true })
	if (l.code === REEF.bootB && i.keys.includes('black') && !r.used.includes('boot-b')) out.push({ what: 'bootB', label: 'You control the black key: gain 5 resources', action: true })
	if (l.code === PIT.underwaterCavern && g.locs.some((x) => x.id !== l.id && x.flood > 0 && x.revealed && isCave(x)) && !inIt) out.push({ what: 'cavern', label: 'Swim to a flooded cave', action: true })
	// Awakened Mantle: exhaust it to move to a connecting flooded location
	if (holdsRelic(g, i, 'white') && !r.used.includes('mantle@round') && floodFor(g, i) > 0 && connected(g, l.id).some((x) => loc(g, x)!.flood > 0 && swims(g, i, x))) out.push({ what: 'mantle', label: 'Awakened Mantle: exhaust it to move to a connecting flooded location', action: false, code: REEF.mantle })
	return out
}
/** Can this investigator get into the vessel now? */
function canBoard(g: Game, i: Investigator) {
	const r = g.reef!
	if (r.noBoard.includes(i.idx)) return false
	if (i.threat.some((t) => t.code === REEF.dragged)) return false
	if (g.enemies.some((e) => e.code === REEF.hunting && e.engaged === i.idx)) return false
	return true
}
function board(g: Game, i: Investigator) {
	const r = g.reef!
	if (r.aboard.includes(i.idx)) return
	r.aboard.push(i.idx)
	i.breathed = true
	say(g, `${i.name} climbs into the Fishing Vessel.`)
}
function unboard(g: Game, i: Investigator, why = '') {
	const r = g.reef!
	if (!r.aboard.includes(i.idx)) return
	r.aboard = r.aboard.filter((x) => x !== i.idx)
	say(g, `${i.name} ${why || 'climbs out of the Fishing Vessel'}.`)
}
function reefLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const r = g.reef!
	switch (what) {
		case 'keys':
			takeKeys(g, i, l)
			return reefCheckAct(g)
		case 'claim': {
			const c = REEF_CLAIM[l.code]
			if (!c) return
			let need = c.per * players(g)
			for (const x of [i, ...active(g).filter((x) => x !== i && x.loc === l.id)]) {
				const k = Math.min(need, x.clues)
				x.clues -= k
				need -= k
			}
			const n = l.keys.indexOf(c.key)
			if (n >= 0) (l.keys.splice(n, 1), l.hiddenKeys.splice(n, 1))
			i.keys.push(c.key)
			say(g, `${i.name} takes the ${c.key} key.`)
			reefFlashback(g, i, c.fb)
			return reefCheckAct(g)
		}
		case 'board':
			i.used.push('board@round')
			return board(g, i)
		case 'leave':
			i.used.push('board@round')
			return unboard(g, i)
		case 'sail': {
			const sea = connected(g, l.id).filter((x) => isOcean(loc(g, x)!))
			if (sea.length === 1) return now(g, { k: 'reefSail', inv: i.idx, choice: sea[0] })
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Sail the Fishing Vessel to…', options: sea.map((id) => ({ id, label: reefName(g, id), code: loc(g, id)!.code, back: !loc(g, id)!.revealed })), then: 'reefSail' }
			return
		}
		case 'fix':
			return now(g, testStep(g, i, 'i', 3, 'other', 'Malfunction', { onWin: [{ k: 'reefFixed' }] }))
		case 'resign':
			return reefResign(g, i)
		case 'salt': {
			const opts = g.locs.filter((x) => !x.revealed && !isIsland(x))
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Salt Marshes: look at the revealed side of…', options: opts.map((x) => ({ id: x.id, label: `${reefName(g, x.id)} (near ${reefName(g, nearestIsland(g, x)?.id ?? null)})`, code: x.code, back: true })), then: 'reefPeek' }
			return
		}
		case 'bootA':
			r.used.push('boot-a')
			say(g, `${i.name} finds a bootlegger's cache: draws 3 cards.`)
			return now(g, { k: 'draw', inv: i.idx, n: 3 })
		case 'bootB':
			r.used.push('boot-b')
			i.resources += 5
			return say(g, `${i.name} finds a bootlegger's stash: gains 5 resources.`)
		case 'cavern': {
			const opts = g.locs.filter((x) => x.id !== l.id && x.flood > 0 && x.revealed && isCave(x))
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Underwater Cavern: move to a flooded cave', options: opts.map((x) => ({ id: x.id, label: nameOf(x.code), code: x.code })), then: 'pickMove' }
			return
		}
		case 'mantle': {
			const opts = connected(g, l.id).filter((x) => loc(g, x)!.flood > 0 && swims(g, i, x))
			r.used.push('mantle@round')
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Awakened Mantle: move to a connecting flooded location', options: opts.map((id) => ({ id, label: reefName(g, id), code: loc(g, id)!.code, back: !loc(g, id)!.revealed })), then: 'pickMove' }
			return
		}
	}
}
const nearestIsland = (g: Game, l: Location) => [...g.locs.filter(isIsland)].sort((a, b) => Math.abs(a.x - l.x) + Math.abs(a.y - l.y) - (Math.abs(b.x - l.x) + Math.abs(b.y - l.y)))[0]
function reefResign(g: Game, i: Investigator) {
	const r = g.reef!
	const crew = active(g).filter((x) => r.aboard.includes(x.idx))
	for (const x of crew) {
		x.resigned = true
		const kept: Key[] = x.keys.filter((k) => k === 'purple' || k === 'white' || k === 'black')
		r.actKeys.push(...kept)
		x.keys = x.keys.filter((k) => !kept.includes(k))
		for (const e of g.enemies) if (e.engaged === x.idx) e.engaged = null
		say(g, `${x.name} sails back toward Innsmouth (resigned)${kept.length ? `; the ${kept.join(', ')} key${kept.length > 1 ? 's go' : ' goes'} on the act` : ''}.`)
	}
	r.aboard = []
	r.vessel = null
	r.malfunction = 0
	const left = active(g)
	if (left.length) say(g, `${left.map((x) => x.name).join(' and ')} ${left.length > 1 ? 'are' : 'is'} left to fend for themselves.`)
	if (!left.length) return later(g, { k: 'end', res: 'no_resolution' })
	if (isOut(i)) now(g, { k: 'endTurn', inv: i.idx })
}
function reefFlashback(g: Game, i: Investigator, id: string) {
	const r = g.reef!
	const f = REEF_FB[id]
	if (r.relics.includes(f.key)) return
	r.relics.push(f.key)
	take(g.setAside, f.relic)
	if (!r.memories.includes(f.memory)) r.memories.push(f.memory)
	say(g, `${f.title}: ${f.memory}. ${i.name} takes ${nameOf(f.relic)}.`)
	notice(g, { kind: 'notice', style: 'story', title: f.title, code: f.relic, text: strip(GUIDE.devil_reef?.story[f.story]?.text) + `\n\nMemories Recovered: ${f.memory}.\n\n${nameOf(f.relic)}: ${strip(card(f.relic).text)}\n(It follows the ${f.key} key: whoever controls the key controls it.)` })
}
/** Reef of Mysteries — Objective: if you control the purple, white and black keys, advance (→R1). */
function reefCheckAct(g: Game) {
	if (g.over || g.act.stage !== 1) return
	const held = active(g).flatMap((i) => i.keys)
	if (!(['purple', 'white', 'black'] as Key[]).every((k) => held.includes(k))) return
	g.act.stage = 2
	const a = ENC[REEF.act]
	say(g, `The act advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: strip(a.backFlavor) })
	g.steps = []
	later(g, { k: 'end', res: 'R1' })
}

// ---------------------------------------------------------------- enemies
function reefHp(g: Game, e: Enemy) {
	const c = card(e.code) as { hp?: number; hpPer?: boolean }
	let hp = (c.hp ?? 1) * (c.hpPer ? players(g) : 1)
	if (e.code === REEF.terrorV1) hp += 3 * players(g)
	return hp
}
/** Hunters: The Terror of Devil Reef cannot enter Cave locations. */
function reefHunters(g: Game) {
	for (const e of g.enemies) {
		if (e.engaged != null || e.exhausted || !e.loc) continue
		if (!/Hunter\./.test(card(e.code).text ?? '')) continue
		const terror = e.code === REEF.terrorV1 || e.code === REEF.terrorV2
		const ok = (id: string) => !terror || !isCave(loc(g, id)!)
		const dist = (from: string) => {
			const d: Record<string, number> = { [from]: 0 }
			const q = [from]
			while (q.length) {
				const cur = q.shift()!
				for (const n of connected(g, cur)) if (d[n] == null && ok(n)) (d[n] = d[cur] + 1), q.push(n)
			}
			return d
		}
		const d = dist(e.loc)
		const targets = active(g).filter((i) => i.loc && d[i.loc] != null).sort((a, b) => d[a.loc!] - d[b.loc!] || (a.idx === g.lead ? -1 : b.idx === g.lead ? 1 : 0))
		if (!targets.length || d[targets[0].loc!] === 0) continue
		const back = dist(targets[0].loc!)
		const step = connected(g, e.loc).filter(ok).sort((a, b) => (back[a] ?? 99) - (back[b] ?? 99))[0]
		if (!step) continue
		e.loc = step
		say(g, `${nameOf(e.code)} hunts toward ${targets[0].name}.`)
	}
	engageAll(g)
}
function reefEnemyDrawn(g: Game, i: Investigator, code: string) {
	// Lloigor: aloof — it waits at your location (it engages you only once your hand is empty)
	if (code === REEF.lloigor) {
		g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: i.loc, keys: [] })
		say(g, 'Lloigor coalesces out of the sea spray, feeding on what you remember.')
		return engageAll(g)
	}
	spawnEngaged(g, code, i)
	if (hasTrait(code, 'deep one')) idolWakes(g, loc(g, i.loc))
}
function reefAfterEngage(g: Game, e: Enemy, i: Investigator) {
	// Deep One Predator: move 1 of your clues or keys to it
	if (e.code === REEF.predator && (i.clues || i.keys.length)) {
		const opts: Option[] = [...(i.clues ? [{ id: 'clue', label: `1 clue (${i.clues})` }] : []), ...[...new Set(i.keys)].map((k) => ({ id: k, label: `The ${k} key` }))]
		if (opts.length === 1) return now(g, { k: 'reefPrey', inv: i.idx, choice: opts[0].id, data: e.uid })
		g.prompt = { kind: 'choose', inv: i.idx, title: 'Deep One Predator: move 1 of your clues or keys to it', options: opts, then: 'reefPrey', data: e.uid }
		return
	}
	// Hunting Deep One: out of the boat with you (or lose 2 resources)
	if (e.code === REEF.hunting) {
		if (aboard(g, i)) return unboard(g, i, 'is dragged out of the Fishing Vessel by the Hunting Deep One')
		i.resources = Math.max(0, i.resources - 2)
		say(g, `The Hunting Deep One tears at ${i.name}'s pockets: 2 resources lost.`)
	}
}
/** Deep One Predator: when you defeat or evade it, take control of its clues and keys. */
function predatorLoot(g: Game, i: Investigator, e: Enemy) {
	if (e.code !== REEF.predator) return
	if (e.clues) {
		i.clues += e.clues
		say(g, `${i.name} takes back ${e.clues} clue${e.clues > 1 ? 's' : ''} from the Deep One Predator.`)
		e.clues = 0
	}
	if (e.keys.length) {
		i.keys.push(...e.keys)
		say(g, `${i.name} takes the ${e.keys.join(' and ')} key${e.keys.length > 1 ? 's' : ''} from the Deep One Predator.`)
		e.keys = []
		reefCheckAct(g)
	}
}
/** The Terror of Devil Reef (v. II): when it would be defeated, it heals, exhausts and cannot ready this round. */
function terrorSurvives(g: Game, e: Enemy) {
	if (e.code !== REEF.terrorV2) return false
	e.damage = 0
	e.exhausted = true
	e.engaged = null
	if (!g.reef!.stalled.includes(e.uid)) g.reef!.stalled.push(e.uid)
	say(g, 'The Terror of Devil Reef sinks beneath the waves, wounded — it will not rise again this round.')
	return true
}
/** Waveworn Idol: after your location's flood level changes or a Deep One spawns there, exhaust it to take an action right
 * away, as if it were your turn. On your own turn that is +1 action; at any other time you are asked. In Devil Reef it lies on
 * the purple key; later it is an asset in play. */
function idolOf(g: Game, i: Investigator): boolean {
	if (isOut(i)) return false
	if (g.reef) return holdsRelic(g, i, 'purple') && !g.reef.used.includes('idol@round')
	return i.play.some((c) => c.code === REEF.idol && !c.exhausted)
}
function idolSpent(g: Game, i: Investigator) {
	if (g.reef) return void g.reef.used.push('idol@round')
	const c = i.play.find((c) => c.code === REEF.idol && !c.exhausted)
	if (c) c.exhausted = true
}
function idolWakes(g: Game, l: Location | undefined) {
	const i = l && active(g).find((x) => x.loc === l.id && idolOf(g, x))
	if (!i) return
	if (g.active === i.idx && g.phase === 'investigation') {
		idolSpent(g, i)
		i.actions++
		return say(g, `The Waveworn Idol stirs in ${i.name}'s hands: they may take an extra action.`)
	}
	if (g.steps.some((s) => s.k === 'idolAsk')) return
	// what a newly engaged enemy is forced to do comes before a reaction
	let n = 0
	while (g.steps[n]?.k === 'afterEngage') n++
	g.steps.splice(n, 0, { k: 'idolAsk', inv: i.idx })
}
/** Lloigor, at the end of the enemy phase: each investigator at its location or a connecting one discards a random card. */
function reefEnemyEnds(g: Game) {
	const r = g.reef!
	for (const uid of r.massive) {
		const e = enemy(g, uid)
		if (e) e.exhausted = true
	}
	r.massive = []
	lloigorFeeds(g)
}
function lloigorFeeds(g: Game) {
	for (const e of g.enemies.filter((x) => x.code === REEF.lloigor && x.loc)) {
		const near = [e.loc!, ...connected(g, e.loc!)]
		for (const i of active(g).filter((x) => x.loc && near.includes(x.loc) && x.hand.length)) {
			const c = i.hand[pick(i.hand.length, rng(g))]
			discardFromHand(g, i, c)
			say(g, `Lloigor feeds on ${i.name}'s thoughts: ${nameOf(c.code)} is discarded.`)
		}
	}
}

// ---------------------------------------------------------------- chaos tokens
function reefToken(g: Game, tok: string, i: Investigator, hard: boolean): { v: number; note: string } | null {
	switch (tok) {
		case 'skull': {
			const x = active(g).reduce((n, x) => n + x.keys.length, 0) + (hard ? 1 : 0)
			return { v: -x, note: `-X: X is ${hard ? '1 more than ' : ''}the number of keys the investigators control (${x}).` }
		}
		case 'cultist':
			return { v: hard ? -3 : -2, note: `${hard ? '' : 'If you fail and '}${hard ? 'If ' : ''}this is an attack or evasion attempt against a Deep One, it engages you.` }
		case 'tablet':
			return { v: hard ? -4 : -3, note: `${hard ? 'If' : 'If you fail and'} you are not in a vehicle, take 1 damage.` }
		case 'elder_thing':
			return { v: hard ? -5 : -4, note: `${hard ? 'If' : 'If you fail and'} your location has a key on it, take 1 horror.` }
	}
	return null
}
function reefTokenAfter(g: Game, tok: string, success: boolean, hard: boolean, i: Investigator): Step[] {
	if (success && !hard) return []
	const t = g.test!
	const l = loc(g, i.loc)
	if (tok === 'cultist' && (t.kind === 'fight' || t.kind === 'evade') && typeof t.target === 'number' && hasTrait(enemy(g, t.target)?.code ?? '', 'deep one')) return [{ k: 'reefReengage', inv: i.idx, enemy: t.target }]
	if (tok === 'tablet' && !aboard(g, i)) return [{ k: 'tokenDamage', inv: i.idx, dmg: 1 }]
	if (tok === 'elder_thing' && l && l.keys.length) return [{ k: 'tokenDamage', inv: i.idx, hor: 1 }]
	return []
}
/** Aquatic Ambush: when you reveal a token while attacking an enemy at a flooded location, reveal another. */
function ambushes(g: Game, i: Investigator) {
	const t = g.test
	if (!g.reef?.ambush || !t || t.kind !== 'fight' || typeof t.target !== 'number') return false
	const e = enemy(g, t.target)
	if (!e?.loc) return false
	const fl = e.loc === i.loc ? floodFor(g, i) : (loc(g, e.loc)?.flood ?? 0)
	return fl > 0
}
/** Retaliate (The Terror of Devil Reef): after you fail an attack against it while it is ready, it attacks you. */
function reefFailed(g: Game, t: SkillTest): Step[] {
	if (t.kind !== 'fight' || typeof t.target !== 'number') return []
	const e = enemy(g, t.target)
	if (!e || e.exhausted || !/Retaliate/.test(card(e.code).text ?? '')) return []
	return [{ k: 'attack', enemy: e.uid, inv: t.inv, exhaust: false, force: true }]
}

// ---------------------------------------------------------------- encounter cards
function reefTreachery(g: Game, i: Investigator, code: string, surge: () => void): boolean {
	const r = g.reef!
	const name = nameOf(code)
	const fl = floodFor(g, i)
	switch (code) {
		case REEF.shapes:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 2 + fl, 'treachery', name, { onFail: [{ k: 'damage', inv: i.idx, dmg: 0, hor: 2, direct: false, src: name }] }))
			return true
		case REEF.horrors:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'a', 2 + fl, 'treachery', name, { onFail: [{ k: 'damage', inv: i.idx, dmg: 2, hor: 0, direct: false, src: name }] }))
			return true
		case REEF.stowaway: {
			g.encDiscard.push(code)
			const crew = active(g).filter((x) => r.aboard.includes(x.idx))
			if (!crew.length) return (surge(), true)
			now(g, ...crew.map((x) => ({ k: 'reefStowAsk', inv: x.idx })))
			return true
		}
		case REEF.dragged:
			i.threat.push(threatCard(g, code, i.idx))
			if (aboard(g, i)) unboard(g, i, 'is dragged under, out of the Fishing Vessel')
			else say(g, `Something drags ${i.name} under.`)
			return true
		case REEF.ambush:
			r.ambush++
			say(g, 'Aquatic Ambush: attacking at a flooded location now reveals an extra token.')
			return true
		case REEF.malfunction:
			if (!r.vessel) {
				g.encDiscard.push(code)
				say(g, 'Malfunction: there is no vehicle left to break.')
				return true
			}
			r.malfunction++
			say(g, 'Malfunction: the Fishing Vessel’s engine sputters and dies (its ➤ ability cannot be used).')
			return true
		case REEF.pull: {
			g.encDiscard.push(code)
			if (!i.hand.length) return (surge(), true)
			const c = i.hand[pick(i.hand.length, rng(g))]
			discardFromHand(g, i, c)
			const x = PCARDS[c.code]?.cost ?? 0
			say(g, `Psychic Pull: ${i.name} loses ${nameOf(c.code)} (cost ${x}).`)
			now(g, testStep(g, i, 'w', x, 'treachery', name, { onFail: [{ k: 'reefLoseAction', inv: i.idx }] }))
			return true
		}
		case UNDERTOW:
			if (!fl) {
				g.encDiscard.push(code)
				return (surge(), true)
			}
			i.threat.push(threatCard(g, code, i.idx))
			return true
		case RIPTIDE:
			g.encDiscard.push(code)
			if (!fl) return (surge(), true)
			now(g, testStep(g, i, 'a', fl === 2 ? 4 : 3, 'treachery', 'Riptide', { onFail: [{ k: 'riptideFail', inv: i.idx }] }))
			return true
	}
	return false
}
/** Dragged Under (threat area): ⚡ test Combat or Agility (3) to discard it. */
function reefThreat(g: Game, i: Investigator, t: InPlay): boolean | void {
	if (t.code !== REEF.dragged) return
	if (i.actions < 1) return false
	g.prompt = null
	spendAction(g, i)
	g.prompt = { kind: 'choose', inv: i.idx, title: 'Dragged Under: test Combat or Agility (3)', options: (['c', 'a'] as Skill[]).map((x) => ({ id: x, label: `${SKILL_NAME[x]} (${skillValue(g, i, x)})` })), then: 'reefDragged', data: t.uid }
	return true
}

// ---------------------------------------------------------------- agenda, ending
function reefAgenda(g: Game) {
	const r = g.reef!
	g.agenda.doom = 0
	for (const e of g.enemies) e.doom = 0
	for (const l of g.locs) l.doom = 0
	if (g.agenda.stage === 1) {
		// Secrets of the Sea flips into The Terror of Devil Reef: it spawns at the Fishing Vessel's location
		const code = r.terror === 'v1' ? REEF.terrorV1 : REEF.terrorV2
		const at = r.vessel ?? g.locs.find((l) => l.code === REEF.churning)?.id ?? null
		say(g, 'The agenda advances: The Terror of Devil Reef rises out of the sea.')
		notice(g, { kind: 'notice', style: 'card', title: 'The Terror of Devil Reef', code, text: card(code).text })
		g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at, keys: [] })
		g.agenda.stage = 2
		return engageAll(g)
	}
	// Triumph of the Waves: the tide has grown stronger (→R1)
	const a = ENC[REEF.agenda2]
	say(g, `The agenda advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: strip(a.backFlavor) })
	r.tide = true
	g.steps = []
	later(g, { k: 'end', res: 'R1' })
}
/** Devil Reef ends: every way out leads to Resolution 1. The log records the Terror, the tide and where the purple,
 * white and black keys are (Interlude III: Beneath the Waves reads them). */
function reefEnding(g: Game, res: string) {
	const r = g.reef!
	const chain = res === 'R1' ? ['R1'] : ['no_resolution', 'R1']
	const notes: string[] = []
	if (r.tide) notes.push('The tide has grown stronger.', '#tide_has_grown_stronger')
	const dead = g.victory.includes(REEF.terrorV1)
	notes.push(dead ? 'The Terror of Devil Reef is dead.' : 'The Terror of Devil Reef is still alive.', dead ? '#terror_of_devil_reef_is_dead' : '#terror_of_devil_reef_is_still_alive')
	const what: Record<string, string> = { purple: 'a strange idol', white: 'an unholy mantle', black: 'a mystical headdress' }
	for (const k of ['purple', 'white', 'black'] as Key[]) {
		const holder = g.invs.find((i) => !i.defeated && i.keys.includes(k))
		const onAct = r.actKeys.includes(k)
		if (!onAct && !holder) continue
		notes.push(`The ${k} key (${what[k]}) was ${onAct ? 'on the act' : `controlled by ${holder!.name}`} when the scenario ended.`, `#${k}_key_kept`)
	}
	notes.push(...r.notes)
	g.over = { resolution: 'R1', xp: 0, trauma: {}, bonusXp: 0, log: notes, chain }
	g.prompt = null
	g.steps = []
	return 'R1'
}

// ---------------------------------------------------------------- steps
function reefStep(g: Game, s: Step) {
	const r = g.reef!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	switch (s.k) {
		case 'reefAsk':
			if (s.p.kind === 'choose' && !s.p.options.length) return
			g.prompt = s.p
			return
		case 'reefDawsonHand': {
			const x = g.invs[Number(s.choice)]
			if (!x) return
			x.hand.push({ uid: g.uid++, code: ELINA.dawson })
			return say(g, `Agent Dawson boards with a shotgun over his shoulder: Thomas Dawson joins ${x.name}'s opening hand.`)
		}
		case 'reefDawsonDeck': {
			const x = g.invs[Number(s.choice)]
			if (!x) return
			x.deck = shuffle([...x.deck, { uid: g.uid++, code: ELINA.dawson }], rng(g))
			return say(g, `Thomas Dawson is shuffled into ${x.name}'s deck for this scenario.`)
		}
		case 'reefSail': {
			const to = loc(g, s.choice)
			if (!to || !r.vessel) return
			r.vessel = to.id
			const crew = active(g).filter((x) => r.aboard.includes(x.idx))
			say(g, `The Fishing Vessel sails to ${reefName(g, to.id)}.`)
			for (const x of crew) moveTo(g, x, to.id)
			return
		}
		case 'reefFixed':
			if (r.malfunction) r.malfunction--
			g.encDiscard.push(REEF.malfunction)
			return say(g, 'The engine coughs back to life: Malfunction is discarded.')
		case 'reefPeek': {
			const l = loc(g, s.choice)
			if (!l) return
			r.used.push('salt')
			if (!r.peeked.includes(l.id)) r.peeked.push(l.id)
			say(g, `Salt Marshes: ${i?.name} sees what lies in that cave.`)
			notice(g, { kind: 'notice', style: 'location', title: nameOf(l.code), code: l.code, text: card(l.code).text })
			return
		}
		case 'reefStowAsk':
			if (!i || isOut(i) || !aboard(g, i)) return
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Stowaway: something is aboard the Fishing Vessel!',
				options: [
					{ id: 'hurt', label: 'Take 1 damage and 1 horror' },
					{ id: 'leave', label: 'Leave the vessel (you cannot get back in this round)', code: REEF.vessel },
				],
				then: 'reefStow',
			}
			return
		case 'reefStow':
			if (!i) return
			if (s.choice === 'hurt') return now(g, { k: 'damage', inv: i.idx, dmg: 1, hor: 1, direct: false, src: 'Stowaway' })
			unboard(g, i, 'jumps out of the Fishing Vessel')
			if (!r.noBoard.includes(i.idx)) r.noBoard.push(i.idx)
			return
		case 'reefPrey': {
			const e = enemy(g, s.data)
			if (!i || !e) return
			if (s.choice === 'clue') {
				if (!i.clues) return
				i.clues--
				e.clues = (e.clues ?? 0) + 1
				return say(g, `The Deep One Predator snatches 1 of ${i.name}'s clues.`)
			}
			const k = s.choice as Key
			const n = i.keys.indexOf(k)
			if (n < 0) return
			i.keys.splice(n, 1)
			e.keys.push(k)
			return say(g, `The Deep One Predator snatches the ${k} key from ${i.name}.`)
		}
		case 'reefReengage': {
			// the cultist: the Deep One disengages, then engages you again
			const e = enemy(g, s.enemy)
			if (!i || isOut(i) || !e || massive(g, e)) return
			e.engaged = i.idx
			e.loc = i.loc
			say(g, `${nameOf(e.code)} lunges at ${i.name} again.`)
			return now(g, { k: 'afterEngage', enemy: e.uid, inv: i.idx })
		}
		case 'reefLoseAction':
			if (!i) return
			return loseAction(g, i, r.lose)
		case 'reefDragged':
			if (!i) return
			return now(g, testStep(g, i, s.choice as Skill, 3, 'treachery', 'Dragged Under', { onWin: [{ k: 'discardThreat', inv: i.idx, uid: s.data }] }))
		case 'reefEnemyEnds':
			return reefEnemyEnds(g)
		case 'reefRoundEnds':
			if (r.ambush) {
				r.ambush--
				g.encDiscard.push(REEF.ambush)
				say(g, 'One Aquatic Ambush is discarded.')
			}
			r.noBoard = []
			r.used = r.used.filter((u) => !u.endsWith('@round'))
			return
		case 'reefCheck':
			return reefCheckAct(g)
	}
}

// ================================================================ Horror in High Gear (The Innsmouth Conspiracy, Scenario V)
// A car chase by night from Innsmouth to Falcon Point. The road is built as you drive: columns of facedown Old Innsmouth
// Road locations, left (rear) to right (front); every location connects to the whole column behind and ahead of it, never
// within its own column. Two cars (running or stopped) carry the investigators; each running car must move at the end of
// the investigation phase. Every enemy hunts. Everyone at Falcon Point Approach → R1.
export const GEAR = {
	scenario: '07198',
	agendaV1: '07199',
	terror: '07199b',
	agendaV2: '07200',
	agenda2: '07201',
	act: '07202',
	falcon: '07203',
	dimA: '07204a',
	dimB: '07204b',
	dimC: '07204c',
	cliffA: '07205a',
	cliffB: '07205b',
	forkA: '07206a',
	forkB: '07206b',
	crossA: '07207a',
	crossB: '07207b',
	turnA: '07208a',
	turnB: '07208b',
	turnC: '07208c',
	desolateA: '07209a',
	desolateB: '07209b',
	longWay: '07210',
	dawsonCar: '07211a',
	harperCar: '07212a',
	motorcar: '07213',
	van: '07214',
	assassin: '07215',
	bumpy: '07216',
	blind: '07217',
	eyes: '07218',
	catching: '07219',
	winged: '07094',
	fog: '07095',
	malfunction: '07099',
	evils: '01166',
}
export const isGear = (g: Game) => g.scenario === 'horror_in_high_gear'
const GEAR_SETS = ['horror_in_high_gear', 'fog_over_innsmouth', 'malfunction', 'shattered_memories', 'ancient_evils']
/** The 14 Old Innsmouth Road locations of the Road deck besides Falcon Point Approach (the 6 Long Way Around are set aside). */
export const GEAR_ROADS = [GEAR.dimA, GEAR.dimB, GEAR.dimC, GEAR.cliffA, GEAR.cliffB, GEAR.forkA, GEAR.forkB, GEAR.crossA, GEAR.crossB, GEAR.turnA, GEAR.turnB, GEAR.turnC, GEAR.desolateA, GEAR.desolateB]
/** What a vehicle leaving costs: clues for each investigator in it, and what each missing clue does. */
export const GEAR_LEAVE: Record<string, { per: number; dmg?: number; hor?: number; cliff?: true; desolate?: true }> = {
	[GEAR.dimA]: { per: 1, hor: 2 },
	[GEAR.dimB]: { per: 2, hor: 1 },
	[GEAR.dimC]: { per: 2, hor: 2 },
	[GEAR.cliffA]: { per: 2, cliff: true },
	[GEAR.cliffB]: { per: 2, cliff: true },
	[GEAR.turnA]: { per: 1, dmg: 2 },
	[GEAR.turnB]: { per: 2, dmg: 1 },
	[GEAR.turnC]: { per: 2, dmg: 2 },
	[GEAR.desolateA]: { per: 2, desolate: true },
	[GEAR.desolateB]: { per: 1, desolate: true },
}
/** The picture / text of a car as it is now: the a side is running, the b side stopped. */
export const carCode = (c: Car) => (c.running ? c.code : c.code.replace('a', 'b'))
export const carName = (c: Car) => nameOf(c.code)
/** The car this investigator is in, if any. */
export const carOf = (g: Game, i: Investigator) => g.gear?.cars.find((c) => c.crew.includes(i.idx))
const roadX = (code: string) => Number(ENC[code]?.text?.match(/^Road (\d)\./)?.[1] ?? 0)
/** The name a road location shows (Old Innsmouth Road while it is facedown). */
export const gearName = (l: Location) => (l.revealed ? nameOf(l.code) : ((card(l.code) as { backName?: string }).backName ?? nameOf(l.code)))

/** Each location is connected to each location in the column behind and the column ahead of it (the guide's rule; the
 * cards print no connection symbols). */
function gearConnected(g: Game, l: Location): string[] {
	return [...g.locs.filter((o) => o.x === l.x + 1), ...g.locs.filter((o) => o.x === l.x - 1)].map((o) => o.id)
}
/** Actions to move on foot: 1, plus the agenda's 2 (null: in a vehicle you can't move on your own). */
export function gearMoveCost(g: Game, i: Investigator, to: string): number | null {
	if (!i.loc || !connected(g, i.loc).includes(to) || carOf(g, i)) return null
	return 3
}
/** Put a new column of locations into play ahead of column x; a column is centred on the road. */
function gearColumn(g: Game, x: number, codes: string[]) {
	shuffle(codes, rng(g)).forEach((code, k) => addLoc(g, code, x, k - (codes.length - 1) / 2))
}
/** Road X: when a location is revealed with nothing ahead of it, X new locations go in front of it — the top card of the
 * Road deck, the rest set-aside Long Ways Around, shuffled together. */
function gearRevealed(g: Game, l: Location) {
	const r = g.gear!
	const x = roadX(l.code)
	if (!x || g.locs.some((o) => o.x > l.x)) return
	const codes = r.road.splice(0, 1)
	while (codes.length < x && r.longWay > 0) {
		codes.push(GEAR.longWay)
		r.longWay--
	}
	if (!codes.length) return
	gearColumn(g, l.x + 1, codes)
	say(g, codes.length > 1 ? `The road splits: ${codes.length} ways ahead.` : 'The road goes on into the dark.')
}

function setupGear(g: Game, s: Setup) {
	const flags = s.tic?.flags ?? []
	const roads = shuffle([...GEAR_ROADS], rng(g))
	const bottom = shuffle([GEAR.falcon, ...roads.splice(0, 2)], rng(g))
	const road = [...roads, ...bottom]
	const r: GearState = {
		road,
		longWay: ENC[GEAR.longWay]?.qty ?? 6,
		cars: [],
		agenda1: flags.includes('terror_of_devil_reef_is_dead') ? 'v2' : 'v1',
		peeked: [],
		fog: 0,
		chased: [],
		stalled: [],
		massive: [],
		used: [],
	}
	g.gear = r
	g.keysAside = { up: [], down: [] }
	for (const t of s.tic?.added ?? []) g.bag.push(t)
	// three facedown locations in a straight line, rear to front; everyone begins at the front one
	for (let x = 0; x < 3; x++) addLoc(g, r.road.shift()!, x, 0)
	for (const i of g.invs) i.loc = locAt(g, 2, 0)!.id
	const enc: string[] = []
	for (const c of Object.values(ENC)) {
		if (!GEAR_SETS.includes(c.set) || !['enemy', 'treachery'].includes(c.type) || c.code === GEAR.terror) continue
		for (let k = 0; k < c.qty; k++) enc.push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	g.invs.forEach((i, k) => {
		i.damage = s.trauma?.[k]?.physical ?? 0
		i.horror = s.trauma?.[k]?.mental ?? 0
		drawOpening(g, i)
	})
	say(g, 'The old dirt road out of Innsmouth. Headlights in the mirror.')
	g.steps = []
	for (const i of g.invs) later(g, { k: 'gearChoose', inv: i.idx })
	later(g, { k: 'gearDrivers' }, { k: 'gearBegin' })
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'phase', p: 'investigation' })
}

// ---------------------------------------------------------------- the cars
const gearLook = (g: Game, l: Location) => g.locs.filter((o) => o.x > l.x && !o.revealed)
const cluesAt = (g: Game, id: string) => active(g).filter((x) => x.loc === id).reduce((n, x) => n + x.clues, 0)
/** Spend up to n clues as a group from the investigators at a location (first this one); returns how many were missing. */
function gearSpend(g: Game, id: string, n: number, first?: number) {
	for (const x of active(g).filter((x) => x.loc === id).sort((a, b) => Number(b.idx === first) - Number(a.idx === first))) {
		const k = Math.min(n, x.clues)
		x.clues -= k
		n -= k
	}
	return n
}
/** A vehicle in Long Way Around cannot leave until the end of the next round. */
export const carStuck = (g: Game, c: Car) => c.stuck != null && g.round <= c.stuck
function gearLocAbilities(g: Game, i: Investigator, l: Location): ReturnType<typeof locAbilities> {
	const r = g.gear!
	const out: ReturnType<typeof locAbilities> = []
	const mine = carOf(g, i)
	if (mine && mine.driver === i.idx && !mine.malfunction) {
		if (mine.running) {
			if (!r.used.includes(`drive:${mine.code}@round`) && !carStuck(g, mine)) out.push({ what: 'drive', label: 'Drive on: draw an encounter card, then move the car', action: true, code: carCode(mine) })
			out.push({ what: 'stop', label: 'Stop the car', action: true, code: mine.code.replace('a', 'b') })
		} else out.push({ what: 'start', label: 'Start the engine', action: true, code: mine.code })
	}
	if (!i.used.includes('board@round')) {
		if (mine && !mine.running) out.push({ what: 'leave', label: `Get out of ${carName(mine)}`, action: false, code: carCode(mine) })
		if (!mine) for (const c of r.cars) if (c.loc === l.id && !c.running && c.crew.length < 2) out.push({ what: `board:${c.code}`, label: `Get into ${carName(c)}`, action: false, code: carCode(c) })
	}
	for (const c of r.cars) if (c.loc === l.id && c.malfunction) out.push({ what: `fix:${c.code}`, label: `Malfunction: repair ${carName(c)} (Intellect 3)`, action: true, code: GEAR.malfunction })
	if ((l.code === GEAR.forkA || l.code === GEAR.forkB || l.code === GEAR.crossA || l.code === GEAR.crossB) && cluesAt(g, l.id) >= players(g) && gearLook(g, l).some((o) => !r.peeked.includes(o.id)))
		out.push({ what: 'look', label: `Spend ${players(g)} clue${players(g) > 1 ? 's' : ''}: look at a location ahead`, action: false, code: l.code })
	return out
}
function gearLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const r = g.gear!
	const mine = carOf(g, i)
	const [verb, code] = what.split(':')
	const c = r.cars.find((x) => x.code === code)
	switch (verb) {
		case 'drive':
			if (!mine) return
			r.used.push(`drive:${mine.code}@round`)
			say(g, `${i.name} steps on the gas.`)
			now(g, { k: 'gearMove', code: mine.code })
			return drawEncounter(g, i)
		case 'stop':
		case 'start':
			if (!mine) return
			mine.running = verb === 'start'
			return say(g, mine.running ? `${i.name} starts ${carName(mine)}.` : `${i.name} stops ${carName(mine)}.`)
		case 'leave':
			if (!mine) return
			i.used.push('board@round')
			say(g, `${i.name} gets out of ${carName(mine)}.`)
			return gearOut(g, i)
		case 'board':
			if (!c || c.running || c.crew.length > 1) return
			i.used.push('board@round')
			c.crew.push(i.idx)
			if (c.driver == null) c.driver = i.idx
			return say(g, `${i.name} gets into ${carName(c)}${c.driver === i.idx ? ' and takes the wheel' : ''}.`)
		case 'fix':
			return now(g, testStep(g, i, 'i', 3, 'other', 'Malfunction', { onWin: [{ k: 'gearFixed', code }] }))
		case 'look': {
			gearSpend(g, l.id, players(g), i.idx)
			g.prompt = { kind: 'choose', inv: i.idx, title: `${nameOf(l.code)}: look at the revealed side of which location ahead?`, options: gearLook(g, l).filter((o) => !r.peeked.includes(o.id)).map((o) => ({ id: o.id, label: 'Old Innsmouth Road', code: o.code, back: true })), then: 'gearPeek' }
		}
	}
}
/** An investigator is no longer in their car (they got out, or were defeated): someone else in it takes the wheel. */
function gearOut(g: Game, i: Investigator) {
	const c = carOf(g, i)
	if (!c) return
	c.crew = c.crew.filter((x) => x !== i.idx)
	if (c.driver !== i.idx) return
	c.driver = c.crew[0] ?? null
	if (c.driver != null) say(g, `${g.invs[c.driver].name} takes the wheel of ${carName(c)}.`)
}
/** Forced – when a vehicle leaves this location (once per game for each vehicle). */
function gearLeaving(g: Game, c: Car) {
	const l = loc(g, c.loc)!
	const t = GEAR_LEAVE[l.code]
	const crew = c.crew.length
	if (!t || !l.revealed || !crew || c.paid.includes(l.id)) return
	c.paid.push(l.id)
	const need = t.per * crew
	const name = nameOf(l.code)
	if (t.desolate) {
		if (cluesAt(g, l.id) >= need) {
			gearSpend(g, l.id, need, c.driver ?? undefined)
			return say(g, `${name}: ${need} clue${need > 1 ? 's' : ''} spent to slip by unseen.`)
		}
		say(g, `${name}: something was waiting for you here.`)
		const code = gearUntil(g, isVehicleEnemy)
		if (code) gearSpawn(g, code, l.id)
		return
	}
	const missing = gearSpend(g, l.id, need, c.driver ?? undefined)
	say(g, `${name}: ${need - missing} of ${need} clue${need > 1 ? 's' : ''} spent${missing ? `, ${missing} short` : ''}.`)
	if (!missing) return
	if (!t.cliff) return now(g, { k: 'gearHurt', code: c.code, n: missing, of: missing, dmg: t.dmg ?? 0, hor: t.hor ?? 0, src: name })
	const d = g.invs[c.driver!]
	g.prompt = {
		kind: 'choose', inv: d.idx, title: `Cliffside Road: ${d.name} must keep ${carName(c)} on the road`,
		text: `${missing} clue${missing > 1 ? 's' : ''} short. Test Willpower or Agility (${missing}). If you fail, the car goes over the edge: it is removed from the game and everyone in it takes 10 damage.`,
		options: (['w', 'a'] as Skill[]).map((x) => ({ id: x, label: `${SKILL_NAME[x]} (${skillValue(g, d, x)}) vs ${missing}` })),
		then: 'gearCliff', data: { code: c.code, x: missing },
	}
}

// ---------------------------------------------------------------- enemies
const isVehicleEnemy = (code: string) => ENC[code]?.type === 'enemy' && hasTrait(code, 'vehicle')
/** Discard cards from the top of the encounter deck until one matches; it leaves the deck (the discard pile is shuffled
 * back in once if the deck runs out). */
function gearUntil(g: Game, ok: (code: string) => boolean): string | null {
	for (let pass = 0; pass < 2; pass++) {
		while (g.encDeck.length) {
			const code = g.encDeck.shift()!
			if (ok(code)) return code
			g.encDiscard.push(code)
		}
		g.encDeck = shuffle(g.encDiscard, rng(g))
		g.encDiscard = []
	}
	return null
}
function gearSpawn(g: Game, code: string, at: string) {
	g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at, keys: [] })
	say(g, `${nameOf(code)} appears at ${gearName(loc(g, at)!)}.`)
	engageAll(g)
}
/** Spawn – Rearmost location (the lead investigator chooses between several in the same column). */
function gearSpawnRear(g: Game, code: string) {
	const x = Math.min(...g.locs.map((l) => l.x))
	const rear = g.locs.filter((l) => l.x === x)
	if (rear.length === 1) return gearSpawn(g, code, rear[0].id)
	g.prompt = { kind: 'choose', inv: g.lead, title: `${nameOf(code)} spawns at the rearmost location: which one?`, options: rear.map((l) => ({ id: l.id, label: gearName(l), code: l.code, back: !l.revealed })), then: 'gearSpawnAt', data: code }
}
/** Pedal to the Metal: each enemy gains hunter. Resolves it on every enemy in play; returns how many moved. */
function gearHunt(g: Game): number {
	const r = g.gear!
	const hunt = (e: Enemy) => {
		if (e.engaged != null || e.exhausted || !e.loc) return false
		const d = distances(g, e.loc)
		const prefer = active(g).filter((i) => i.loc && d[i.loc] != null).sort((a, b) => d[a.loc!] - d[b.loc!] || Number(b.idx === g.lead) - Number(a.idx === g.lead))[0]
		if (!prefer || !d[prefer.loc!]) return false
		const back = distances(g, prefer.loc!)
		const step = connected(g, e.loc).sort((a, b) => (back[a] ?? 99) - (back[b] ?? 99))[0]
		if (!step) return false
		e.loc = step
		if (!r.chased.includes(e.uid)) r.chased.push(e.uid)
		say(g, `${nameOf(e.code)} hunts toward ${prefer.name}.`)
		engageAll(g)
		return true
	}
	let moved = 0
	for (const e of [...g.enemies]) {
		if (!hunt(e)) continue
		moved++
		// Hybrid Assassin: after it moves this way, if it is unengaged, again (once per round)
		const again = `assassin:${e.uid}@round`
		if (e.code === GEAR.assassin && e.engaged == null && !r.used.includes(again)) {
			r.used.push(again)
			hunt(e)
		}
	}
	engageAll(g)
	return moved
}
/** Hit Van cannot attack during the phase it moved by its hunter keyword. */
const vanHeld = (g: Game, e: Enemy) => !!g.mael?.held.includes(e.uid) || !!g.light?.held.includes(e.uid) || !!g.gear && e.code === GEAR.van && g.gear.chased.includes(e.uid)
/** The Terror of Devil Reef (v. I): when it would be defeated, it heals, exhausts and cannot ready this round. */
function gearTerror(g: Game, e: Enemy) {
	if (e.code !== GEAR.terror) return false
	e.damage = 0
	e.exhausted = true
	if (!g.gear!.stalled.includes(e.uid)) g.gear!.stalled.push(e.uid)
	say(g, 'The Terror of Devil Reef reels and falls behind — it will not rise again this round.')
	return true
}

// ---------------------------------------------------------------- chaos tokens
function gearToken(g: Game, tok: string, hard: boolean): { v: number; note: string } | null {
	const n = g.gear!.road.length
	switch (tok) {
		case 'skull':
			return { v: (n <= 6 ? -3 : -1) - (hard ? 1 : 0), note: `${n} location${n === 1 ? '' : 's'} left in the Road deck${n <= 6 ? ' (6 or fewer)' : ''}.` }
		case 'cultist':
			return { v: hard ? -2 : -1, note: 'For each point you fail by, an investigator in your vehicle places 1 of their clues on your location.' }
		case 'tablet':
			return { v: hard ? -3 : -2, note: 'For each point you fail by, an investigator in your vehicle loses 1 resource.' }
		case 'elder_thing':
			return { v: -4, note: `${hard ? 'Resolve' : 'If you fail, resolve'} the hunter keyword on each enemy in play.` }
	}
	return null
}
function gearTokenAfter(g: Game, tok: string, success: boolean, hard: boolean, i: Investigator): Step[] {
	const c = carOf(g, i)
	const by = g.test!.by ?? 1
	if (tok === 'elder_thing' && (hard || !success)) return [{ k: 'gearHuntNow' }]
	if (success || !c) return []
	if (tok === 'cultist') return [{ k: 'gearLose', code: c.code, n: by, what: 'clue' }]
	if (tok === 'tablet') return [{ k: 'gearLose', code: c.code, n: by, what: 'resource' }]
	return []
}

// ---------------------------------------------------------------- encounter cards
function gearEnemyDrawn(g: Game, i: Investigator, code: string) {
	if (code === GEAR.motorcar || code === GEAR.van) return gearSpawnRear(g, code)
	spawnEngaged(g, code, i)
}
function gearTreachery(g: Game, i: Investigator, code: string): boolean {
	const r = g.gear!
	const name = nameOf(code)
	const c = carOf(g, i)
	switch (code) {
		case GEAR.bumpy:
		case GEAR.blind: {
			g.encDiscard.push(code)
			const s: Skill = code === GEAR.bumpy ? 'a' : 'w'
			const hurt = (inv: number, n: number): Step => ({ k: 'damage', inv, dmg: s === 'a' ? n : 0, hor: s === 'w' ? n : 0, direct: false, src: name })
			if (!c) now(g, testStep(g, i, s, 5, 'treachery', name, { onFail: [hurt(i.idx, 3)] }))
			else now(g, testStep(g, g.invs[c.driver!], s, 3, 'treachery', name, { onFail: c.crew.map((x) => hurt(x, 2)) }))
			return true
		}
		case GEAR.eyes:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 4, 'treachery', name, { onFail: [{ k: 'gearEyesAll', inv: i.idx }] }))
			return true
		case GEAR.catching:
			g.encDiscard.push(code)
			if (!gearHunt(g)) {
				say(g, 'No one was close enough to move: another car joins the chase.')
				const v = gearUntil(g, isVehicleEnemy)
				if (v) gearSpawnRear(g, v)
			}
			return true
		case GEAR.fog:
			now(g, testStep(g, i, 'w', 3, 'treachery', name, { onWin: [{ k: 'gearFogAsk', inv: i.idx }], onFail: [{ k: 'gearFogIn' }, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: name }] }))
			return true
		case GEAR.malfunction: {
			const d = distances(g, i.loc!)
			const near = Math.min(...r.cars.map((x) => d[x.loc] ?? 99))
			const cars = r.cars.filter((x) => (d[x.loc] ?? 99) === near)
			if (!cars.length) {
				g.encDiscard.push(code)
				say(g, 'Malfunction: there is no vehicle left to break.')
			} else if (cars.length === 1) now(g, { k: 'gearBreak', choice: cars[0].code })
			else g.prompt = { kind: 'choose', inv: g.lead, title: 'Malfunction: attach it to which of the nearest vehicles?', options: cars.map((x) => ({ id: x.code, label: carName(x), code: carCode(x) })), then: 'gearBreak' }
			return true
		}
		case GEAR.evils:
			g.encDiscard.push(code)
			g.agenda.doom++
			say(g, '1 doom is placed on the agenda.')
			now(g, { k: 'checkDoom' })
			return true
	}
	return false
}

// ---------------------------------------------------------------- agenda, act, ending
function gearAgenda(g: Game) {
	const r = g.gear!
	g.agenda.doom = 0
	for (const e of g.enemies) e.doom = 0
	for (const l of g.locs) l.doom = 0
	for (const i of g.invs) for (const c of [...i.play, ...i.threat]) c.doom = 0
	if (g.agenda.stage === 1) {
		g.agenda.stage = 2
		if (r.agenda1 === 'v1') {
			say(g, 'The agenda advances: The Terror of Devil Reef has followed you inland.')
			notice(g, { kind: 'notice', style: 'card', title: 'The Terror of Devil Reef', code: GEAR.terror, text: card(GEAR.terror).text })
			return gearSpawnRear(g, GEAR.terror)
		}
		// Just Our Luck
		const a = ENC[GEAR.agendaV2]
		say(g, `The agenda advances: ${a.backName}. The engines sputter out.`)
		notice(g, { kind: 'notice', style: 'agenda', title: a.backName!, code: a.code, back: true, text: a.back })
		for (const c of r.cars) c.running = false
		g.encDeck = shuffle([...g.encDeck, ...g.encDiscard], rng(g))
		g.encDiscard = []
		if (players(g) >= 3) {
			const code = gearUntil(g, (x) => isVehicleEnemy(x) || x === GEAR.malfunction)
			if (code) now(g, { k: 'revealEnc', inv: g.lead, code })
		}
		return
	}
	// Out of Gas: each investigator is defeated and suffers 1 physical trauma
	const a = ENC[GEAR.agenda2]
	say(g, `The agenda advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName!, code: a.code, back: true, text: a.back })
	for (const i of active(g)) {
		i.defeated = true
		i.physical++
		say(g, `${i.name} is defeated and suffers 1 physical trauma.`)
	}
	g.steps = []
	later(g, { k: 'end', res: 'no_resolution' })
}
/** Falcon Point Approach — Objective: if each undefeated investigator is here, advance (→R1). */
function gearCheckAct(g: Game) {
	if (g.over || g.act.stage !== 1) return
	const here = active(g)
	const fp = g.locs.find((l) => l.code === GEAR.falcon)
	if (!fp?.revealed || !here.length || !here.every((i) => i.loc === fp.id)) return
	g.act.stage = 2
	const a = ENC[GEAR.act]
	say(g, `The act advances: ${a.backName}`)
	notice(g, { kind: 'notice', style: 'act', title: a.backName!, code: a.code, back: true, text: a.backFlavor })
	g.steps = []
	g.test = null
	later(g, { k: 'end', res: 'R1' })
}
/** The agenda's Forced, at the end of the round: the empty road behind you is gone. From the rear: each location with no
 * vehicle, enemy or investigator, up to the column right behind the rearmost investigator. A Long Way Around goes back to
 * the set-aside ones; a revealed Victory location without clues goes to the victory display. */
function gearRoadFades(g: Game) {
	const r = g.gear!
	const rearInv = Math.min(...active(g).map((i) => loc(g, i.loc)!.x))
	for (const x of [...new Set(g.locs.map((l) => l.x))].sort((a, b) => a - b)) {
		if (x >= rearInv - 1) return
		const col = g.locs.filter((l) => l.x === x)
		// Falcon Point Approach is the way out: it never leaves play
		const busy = (l: Location) => l.code === GEAR.falcon || r.cars.some((c) => c.loc === l.id) || g.enemies.some((e) => e.loc === l.id) || active(g).some((i) => i.loc === l.id)
		for (const l of col.filter((l) => !busy(l))) {
			g.locs = g.locs.filter((o) => o !== l)
			if (l.code === GEAR.longWay) r.longWay++
			const won = l.revealed && !l.clues && !!ENC[l.code]?.victory
			if (won) g.victory.push(l.code)
			say(g, `${gearName(l)} falls away behind you${won ? ' (victory display)' : ''}.`)
		}
		if (col.some(busy)) return
	}
}
function gearEnding(g: Game, res: string) {
	const ok = res === 'R1'
	g.over = {
		resolution: ok ? 'R1' : 'no_resolution', xp: 0, trauma: {}, bonusXp: 0, chain: [ok ? 'R1' : 'no_resolution'],
		log: [`The investigators reached Falcon Point ${ok ? 'before' : 'after'} sunrise.`, `#reached_falcon_point_${ok ? 'before' : 'after'}_sunrise`],
	}
	return g.over.resolution
}

// ---------------------------------------------------------------- steps
function gearStep(g: Game, s: Step) {
	const r = g.gear!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	const car = (code: string) => r.cars.find((c) => c.code === code)
	switch (s.k) {
		case 'gearChoose': {
			// 3–4 investigators fill both cars; no more than two in each
			const seats = (code: string) => car(code)?.crew.length ?? 0
			g.prompt = {
				kind: 'choose', inv: i!.idx, title: `${i!.name}: which car do you board?`, text: 'Two investigators at most in each car. A car nobody boards stays behind.',
				options: [GEAR.harperCar, GEAR.dawsonCar].map((code) => ({ id: code, label: `${nameOf(code)}${seats(code) ? ` (with ${car(code)!.crew.map((x) => g.invs[x].name).join(', ')})` : ''}`, code, disabled: seats(code) >= 2 })),
				then: 'gearBoard',
			}
			return
		}
		case 'gearBoard': {
			let c = car(s.choice)
			if (!c) r.cars.push((c = { code: s.choice, loc: i!.loc!, running: true, crew: [], driver: null, malfunction: 0, paid: [] }))
			c.crew.push(i!.idx)
			return say(g, `${i!.name} gets into ${carName(c)}.`)
		}
		case 'gearDrivers': {
			const c = r.cars.find((x) => x.driver == null)
			if (!c) return
			now(g, { k: 'gearDrivers' })
			if (c.crew.length === 1) {
				c.driver = c.crew[0]
				return
			}
			g.prompt = { kind: 'choose', inv: c.crew[0], title: `${carName(c)}: who drives?`, options: c.crew.map((x) => ({ id: String(x), label: g.invs[x].name, code: g.invs[x].code })), then: 'gearDriver', data: c.code }
			return
		}
		case 'gearDriver':
			car(s.data)!.driver = Number(s.choice)
			return say(g, `${g.invs[Number(s.choice)].name} takes the wheel of ${nameOf(s.data)}.`)
		case 'gearBegin': {
			// the front location is revealed (its Road X builds the road ahead); the pursuers start at the rear
			revealLocation(g, locAt(g, 2, 0)!.id)
			const n = players(g) === 1 ? 0 : players(g) === 4 ? 2 : 1
			for (let k = 0; k < n; k++) {
				const at = g.encDeck.map((c, x) => (isVehicleEnemy(c) ? x : -1)).filter((x) => x >= 0)
				gearSpawn(g, g.encDeck.splice(at[pick(at.length, rng(g))], 1)[0], locAt(g, 0, 0)!.id)
			}
			g.encDeck = shuffle(g.encDeck, rng(g))
			return
		}
		case 'gearInvEnds':
			// Pedal to the Metal, Forced: each running vehicle must move to a connecting Road location of the driver's choice
			return now(g, ...r.cars.filter((c) => c.running).map((c) => ({ k: 'gearMove', code: c.code })))
		case 'gearMove': {
			const c = car(s.code)
			if (!c || c.driver == null) return
			if (carStuck(g, c)) return say(g, `${carName(c)} is still on the Long Way Around.`)
			const opts = connected(g, c.loc)
			if (!opts.length) return
			if (opts.length === 1) return now(g, { k: 'gearTo', choice: opts[0], data: c.code })
			const x = loc(g, c.loc)!.x
			g.prompt = { kind: 'choose', inv: c.driver, title: `${carName(c)}: drive where?`, options: opts.map((id) => ({ id, label: `${gearName(loc(g, id)!)} (${loc(g, id)!.x > x ? 'ahead' : 'back'})`, code: loc(g, id)!.code, back: !loc(g, id)!.revealed })), then: 'gearTo', data: c.code }
			return
		}
		case 'gearTo': {
			const c = car(s.data)
			if (!c) return
			now(g, { k: 'gearArrive', code: c.code, loc: s.choice })
			return gearLeaving(g, c)
		}
		case 'gearArrive': {
			const c = car(s.code)
			const to = loc(g, s.loc)
			if (!c || !to || !c.crew.length) return
			c.loc = to.id
			say(g, `${carName(c)} drives to ${gearName(to)}.`)
			now(g, { k: 'gearEntered', code: c.code })
			for (const x of c.crew) moveTo(g, g.invs[x], to.id)
			return
		}
		case 'gearEntered': {
			const c = car(s.code)
			if (!c || loc(g, c.loc)?.code !== GEAR.longWay) return
			c.stuck = g.round + 1
			g.agenda.doom++
			say(g, `Long Way Around: 1 doom on the agenda, and ${carName(c)} cannot leave until the end of the next round.`)
			return now(g, { k: 'checkDoom' })
		}
		case 'gearCheckAct':
			return gearCheckAct(g)
		case 'gearCliff': {
			const c = car(s.data.code)
			if (!c || c.driver == null) return
			return now(g, testStep(g, g.invs[c.driver], s.choice as Skill, s.data.x, 'other', 'Cliffside Road', { onFail: [{ k: 'gearCrash', code: c.code }] }))
		}
		case 'gearCrash': {
			const c = car(s.code)
			if (!c) return
			r.cars = r.cars.filter((x) => x !== c)
			for (let k = 0; k < c.malfunction; k++) g.encDiscard.push(GEAR.malfunction)
			say(g, `${carName(c)} goes over the edge!`)
			return now(g, ...c.crew.map((x) => ({ k: 'damage', inv: x, dmg: 10, hor: 0, direct: false, src: 'Cliffside Road' })))
		}
		case 'gearHurt': {
			// for each clue they could not spend, an investigator in that vehicle takes the hurt (their choice who)
			const c = car(s.code)
			const crew = c?.crew.filter((x) => !isOut(g.invs[x])) ?? []
			if (!crew.length || s.n < 1) return
			const hit = (x: number): Step => ({ k: 'damage', inv: x, dmg: s.dmg, hor: s.hor, direct: false, src: s.src })
			const what = s.dmg ? `${s.dmg} damage` : `${s.hor} horror`
			if (crew.length === 1) return now(g, hit(crew[0]), { ...s, n: s.n - 1 })
			g.prompt = { kind: 'choose', inv: c!.driver!, title: `${s.src}: who takes ${what}?${s.of > 1 ? ` (${s.of - s.n + 1} of ${s.of})` : ''}`, options: crew.map((x) => ({ id: String(x), label: g.invs[x].name, code: g.invs[x].code })), then: 'gearHurtPick', data: s }
			return
		}
		case 'gearHurtPick':
			return now(g, { k: 'damage', inv: Number(s.choice), dmg: s.data.dmg, hor: s.data.hor, direct: false, src: s.data.src }, { ...s.data, n: s.data.n - 1 })
		case 'gearLose': {
			// cultist / tablet: for each point failed by, someone in the vehicle drops a clue / loses a resource
			const c = car(s.code)
			const clue = s.what === 'clue'
			const can = c?.crew.filter((x) => !isOut(g.invs[x]) && (clue ? g.invs[x].clues : g.invs[x].resources) > 0) ?? []
			if (!can.length || s.n < 1) return
			if (can.length === 1) return now(g, { k: 'gearLosePick', choice: String(can[0]), data: s })
			g.prompt = { kind: 'choose', inv: c!.driver!, title: clue ? `Who places 1 of their clues on your location? (${s.n} to go)` : `Who loses 1 resource? (${s.n} to go)`, options: can.map((x) => ({ id: String(x), label: `${g.invs[x].name} (${clue ? g.invs[x].clues : g.invs[x].resources})`, code: g.invs[x].code })), then: 'gearLosePick', data: s }
			return
		}
		case 'gearLosePick': {
			const x = g.invs[Number(s.choice)]
			if (s.data.what === 'clue') {
				x.clues--
				loc(g, x.loc)!.clues++
				say(g, `${x.name} drops 1 clue on their location.`)
			} else {
				x.resources--
				say(g, `${x.name} loses 1 resource.`)
			}
			return now(g, { ...s.data, n: s.data.n - 1 })
		}
		case 'gearHuntNow':
			gearHunt(g)
			return
		case 'gearSpawnAt':
			return gearSpawn(g, s.data, s.choice)
		case 'gearMotorcar': {
			// Pursuing Motorcar: it attacks each other investigator in that vehicle, as well
			const e = enemy(g, s.enemy)
			if (!e || !i || isOut(i)) return
			return attack(g, e.uid, i.idx, false, false, true, true)
		}
		case 'gearPeek': {
			const l = loc(g, s.choice)
			if (!l) return
			r.peeked.push(l.id)
			say(g, `${i?.name} makes out the road ahead.`)
			return notice(g, { kind: 'notice', style: 'location', title: nameOf(l.code), code: l.code, text: card(l.code).text })
		}
		case 'gearBreak': {
			const c = car(s.choice)
			if (!c) return
			c.malfunction++
			return say(g, `Malfunction: ${carName(c)}’s ➤ abilities cannot be used until it is repaired.`)
		}
		case 'gearFixed': {
			const c = car(s.code)
			if (!c?.malfunction) return
			c.malfunction--
			g.encDiscard.push(GEAR.malfunction)
			return say(g, `${carName(c)} is repaired: Malfunction is discarded.`)
		}
		case 'gearFogIn':
			r.fog++
			return say(g, 'Fog over Innsmouth rolls in next to the agenda: each location gets +1 shroud.')
		case 'gearFogAsk':
			g.prompt = { kind: 'choose', inv: i!.idx, title: 'Fog over Innsmouth: either', options: [{ id: 'hurt', label: 'Take 1 horror' }, { id: 'play', label: 'Put it into play next to the agenda (+1 shroud everywhere)', code: GEAR.fog }], then: 'gearFogPick' }
			return
		case 'gearFogPick':
			if (s.choice === 'play') return now(g, { k: 'gearFogIn' })
			g.encDiscard.push(GEAR.fog)
			return now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: 1, direct: false, src: 'Fog over Innsmouth' })
		case 'gearEyesAll': {
			const by = g.test?.by ?? 1
			const others = carOf(g, i!)?.crew.filter((x) => x !== i!.idx) ?? []
			return now(g, ...[i!.idx, ...others].map((x) => ({ k: 'gearEyes', inv: x, n: by })))
		}
		case 'gearEyes': {
			if (!i || isOut(i)) return
			const assets = i.play.filter((c) => !PCARDS[c.code]?.permanent)
			const cards = Math.min(s.n, i.hand.length)
			const hand: Step = { k: 'gearEyesPick', inv: i.idx, choice: 'hand', data: cards }
			if (!assets.length) return cards ? now(g, hand) : say(g, `Eyes in the Trees: ${i.name} has nothing to lose.`)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: `Eyes in the Trees: ${i.name} must discard an asset${cards ? `, or ${cards} card${cards > 1 ? 's' : ''} from hand` : ''}`,
				options: [...assets.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), ...(cards ? [{ id: 'hand', label: `Discard ${cards} card${cards > 1 ? 's' : ''} from hand` }] : [])],
				then: 'gearEyesPick', data: cards,
			}
			return
		}
		case 'gearEyesPick': {
			if (!i) return
			if (s.choice === 'hand') {
				g.prompt = { kind: 'pickHand', inv: i.idx, title: `Eyes in the Trees: discard ${s.data} card${s.data > 1 ? 's' : ''}`, count: s.data, then: 'discardPicked' }
				return
			}
			const c = i.play.find((x) => x.uid === Number(s.choice))
			if (c) (discardInPlay(g, i, c), say(g, `${i.name} discards ${nameOf(c.code)}.`))
			return
		}
		case 'gearEnemyEnds':
			for (const uid of r.massive) {
				const e = enemy(g, uid)
				if (e) e.exhausted = true
			}
			r.massive = []
			return
		case 'gearRoundEnds':
			if (r.fog) {
				r.fog--
				g.encDiscard.push(GEAR.fog)
				say(g, 'One Fog over Innsmouth lifts.')
			}
			r.used = r.used.filter((u) => !u.endsWith('@round'))
			return gearRoadFades(g)
	}
}

// ================================================================ One Last Job (The Drowned City, Scenario I)
// Arkham, one spring night. Randall Tillinghast's shipment from New Orleans went missing in a gang war: question the
// Sheldons and the O'Bannions (act 1: parley engaged Criminals away for clues on the act), find the gang that has it
// (act 1's back is their hideout, Hibb's Roadhouse or La Bella Luna), then win its boss over or hurt her (act 2), and
// let the gangs settle it between them until an Elite enemy is in the victory display (act 3 → R1).
export const JOB = {
	scenario: '11501',
	agendas: ['11502', '11503'],
	act1: { sheldon: '11504', obannion: '11505' } as Record<'sheldon' | 'obannion', string>,
	act2: { sheldon: '11506', obannion: '11507' } as Record<'sheldon' | 'obannion', string>,
	music: '11508',
	shop: '11509',
	sadie: '11510',
	naomi: '11511',
	soldier: '11512',
	enforcer: '11513',
	informant: '11514',
	crossfire: '11515',
	negotiations: '11516',
	hibbs: '11504b',
	luna: '11505b',
	northside: '01134',
	bank: '01130',
	asylum: '01131',
	easttown: '01132',
	university: '01129',
	rivertown: '01125',
	tortured: '11749',
	drawn: '11750',
	rotting: '01163',
	frozen: '01164',
	voices: '01165',
	cryptChill: '01167',
	fog: '01168',
	locked: '01174',
	rats: '01159',
}
/** Each gang's hideout (act 1's back) and boss; the other boss comes calling at act 2's back. */
export const GANG = {
	sheldon: { hideout: JOB.hibbs, boss: JOB.sadie, other: JOB.naomi, skills: ['w', 'c'] as Skill[] },
	obannion: { hideout: JOB.luna, boss: JOB.naomi, other: JOB.sadie, skills: ['i', 'a'] as Skill[] },
}
const JOB_SETS = ['one_last_job', 'dreams', 'chilling_cold', 'locked_doors', 'rats', 'striking_fear']
/** The guide's Location Placement (two rows: Northside, Downtown, Easttown above Tillinghast Esoterica, Miskatonic
 * University, Rivertown). Hibb's Roadhouse takes the empty space below Easttown, La Bella Luna a space above Downtown, so
 * that no connection crosses another. Both copies of Downtown share a place (one is removed at setup). */
export const JOB_AT: Record<string, [number, number]> = {
	[JOB.northside]: [1, 1], [JOB.bank]: [2, 1], [JOB.asylum]: [2, 1], [JOB.easttown]: [3, 1],
	[JOB.shop]: [0, 2], [JOB.university]: [1, 2], [JOB.rivertown]: [2, 2], [JOB.hibbs]: [3, 2],
	[JOB.luna]: [2, 0],
}
/** Connections, read off the symbols on the cards (Downtown by the First Bank's code: both copies show the same ones).
 * Tillinghast Esoterica connects to the location to its right (Miskatonic University); Hibb's Roadhouse to Easttown and
 * La Bella Luna to Downtown, as their text says. */
export const JOB_LINKS: [string, string][] = [
	[JOB.shop, JOB.university],
	[JOB.university, JOB.northside], [JOB.university, JOB.rivertown],
	[JOB.northside, JOB.bank],
	[JOB.bank, JOB.easttown],
	[JOB.easttown, JOB.rivertown],
	[JOB.easttown, JOB.hibbs],
	[JOB.bank, JOB.luna],
]
export const isJob = (g: Game) => g.scenario === 'one_last_job'
const jBase = (code: string) => (code === JOB.asylum ? JOB.bank : code)
export const isCriminal = (code: string) => hasTrait(code, 'criminal')
export const isElite = (code: string) => hasTrait(code, 'elite')
/** Sadie Sheldon and Naomi O'Bannion cannot move. */
export const jobFixed = (e: Enemy) => e.code === JOB.sadie || e.code === JOB.naomi
const jobAt = (g: Game, code: string) => g.locs.find((l) => jBase(l.code) === jBase(code))
/** The act 1 threshold: 2, +1 per investigator. */
export const jobThreshold = (g: Game) => 2 + players(g)
export const jobBoss = (g: Game) => g.enemies.find((e) => e.code === GANG[g.job!.gang].boss)
export const jobHideout = (g: Game) => jobAt(g, GANG[g.job!.gang].hideout)
export const criminalsInPlay = (g: Game) => g.enemies.filter((e) => isCriminal(e.code) && !!e.loc)
/** The End of Negotiations attached to an enemy, if any. */
export const negotiationsOn = (g: Game, uid: number) => g.job?.attached.find((a) => a.code === JOB.negotiations && a.enemy === uid)

function jobConnected(g: Game, l: Location): string[] {
	const a = jBase(l.code)
	return g.locs.filter((o) => o.id !== l.id && JOB_LINKS.some(([x, y]) => (x === a && y === jBase(o.code)) || (y === a && x === jBase(o.code)))).map((o) => o.id)
}
function jobShroud(g: Game, l: Location, s: number) {
	// Obscuring Fog: +2 shroud
	return s + 2 * g.job!.attached.filter((a) => a.code === JOB.fog && a.loc === l.id).length
}
function jobHp(g: Game, e: Enemy) {
	const c = card(e.code) as { hp?: number }
	// Sadie Sheldon / Naomi O'Bannion: +1 health per investigator
	return (c.hp ?? 1) + (jobFixed(e) ? players(g) : 0)
}
function jobStat(g: Game, e: Enemy, s: 'fight' | 'evade', v: number) {
	// Sadie Sheldon: +1 fight for each damage on her (to a maximum of +3)
	if (e.code === JOB.sadie && s === 'fight') return v + Math.min(3, e.damage)
	return v
}
/** Easttown: while you are there, each Ally asset you play costs 2 less. */
export function costOf(g: Game, i: Investigator, code: string) {
	const c = PCARDS[code]?.cost ?? 0
	if (g.job && loc(g, i.loc)?.code === JOB.easttown && loc(g, i.loc)?.revealed && hasTrait(code, 'ally')) return Math.max(0, c - 2)
	return c
}
/** Drawn to Darkness: your maximum hand size is 3 less (to a minimum of 1). */
export function maxHand(i: Investigator) {
	return i.threat.some((t) => t.code === JOB.drawn) ? Math.max(1, 8 - 3 * i.threat.filter((t) => t.code === JOB.drawn).length) : 8
}

function jobSpawnAt(g: Game, code: string, at: string): Enemy {
	const e: Enemy = { uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at, keys: [] }
	g.enemies.push(e)
	say(g, `${nameOf(code)} spawns at ${nameOf(loc(g, at)!.code)}.`)
	return e
}

function setupJob(g: Game, s: Setup) {
	g.bag = [...(TDC.bags[s.difficulty] ?? TDC.bags.standard)]
	for (const t of g.removedTokens) take(g.bag, t)
	for (const t of s.tdc?.added ?? []) g.bag.push(t)
	const gang: JobState['gang'] = pick(2, rng(g)) === 0 ? 'sheldon' : 'obannion'
	g.job = { gang, attached: [], used: [], notes: [] }
	g.keysAside = { up: [], down: [] }
	// St. Mary's Hospital, Southside, Graveyard, Your House and one copy of Downtown (at random) are removed
	const downtown = pick(2, rng(g)) === 0 ? JOB.bank : JOB.asylum
	for (const code of [JOB.northside, downtown, JOB.easttown, JOB.shop, JOB.university, JOB.rivertown]) addLoc(g, code, ...JOB_AT[code])
	const shop = jobAt(g, JOB.shop)!
	shop.revealed = true
	shop.clues = clueValue(g, shop.code)
	for (const i of g.invs) i.loc = shop.id
	g.setAside = [JOB.sadie, JOB.naomi, JOB.enforcer, JOB.enforcer]
	// the encounter deck: The Midnight Masks gives only its locations
	const enc: string[] = []
	for (const c of Object.values(ENC)) {
		if (!JOB_SETS.includes(c.set) || !['enemy', 'treachery'].includes(c.type)) continue
		if ([JOB.sadie, JOB.naomi, JOB.enforcer].includes(c.code)) continue
		for (let k = 0; k < c.qty; k++) enc.push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	g.invs.forEach((i, k) => {
		i.damage = s.trauma?.[k]?.physical ?? 0
		i.horror = s.trauma?.[k]?.mental ?? 0
		drawOpening(g, i)
	})
	say(g, 'A flickering street lamp outside Tillinghast Esoterica. The last job of the night.')
	g.steps = []
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'phase', p: 'investigation' })
}

// ---------------------------------------------------------------- parley
/** Parley abilities against the enemies at your location: act 1's (fast: discard an engaged Criminal for its remaining
 * health in clues), act 2's (the boss: resources and a test), act 3's (an enemy with clues hits another one). */
export function jobParleyOptions(g: Game, i: Investigator): { code: string; label: string; ok: boolean; why?: string }[] {
	const j = g.job!
	const out: { code: string; label: string; ok: boolean; why?: string }[] = []
	const here = g.enemies.filter((e) => e.loc && e.loc === i.loc)
	for (const e of here) {
		let label = ''
		let why = ''
		if (g.act.stage === 1 && isCriminal(e.code) && e.engaged != null) {
			const x = Math.max(0, enemyHp(g, e) - e.damage)
			label = `⚡ Parley: spend ${x} clue${x === 1 ? '' : 's'} — discard ${nameOf(e.code)} and place 1 clue on the act`
			if (i.clues < x) why = 'Not enough clues'
		} else if (g.act.stage === 2 && e.code === GANG[j.gang].boss) {
			const sk = GANG[j.gang].skills.map((x) => SKILL_NAME[x]).join(' or ')
			label = `➤ Parley: spend up to 4 resources, test ${sk} (5, −1 per resource) — 1 of your clues on her for each point you succeed by`
			if (i.actions < 1) why = 'No actions left'
			else if (i.clues < 1) why = 'You have no clues to give her'
		} else if (g.act.stage === 3 && isCriminal(e.code) && (e.clues ?? 0) > 0) {
			label = `➤ Parley: remove 1 clue from ${nameOf(e.code)} — it deals its ${enemyDmg(g, e)} damage to another enemy here`
			if (i.actions < 1) why = 'No actions left'
			else if (!here.some((o) => o !== e)) why = 'No other enemy here'
		} else continue
		out.push({ code: `e${e.uid}`, label, ok: !why, why })
	}
	return out
}
function jobParley(g: Game, i: Investigator, code: string): boolean | void {
	const opt = jobParleyOptions(g, i).find((o) => o.code === code)
	if (!opt?.ok) return false
	const e = enemy(g, Number(code.slice(1)))
	if (!e) return false
	g.prompt = null
	const neg: Step = { k: 'jobNegotiations', inv: i.idx, loc: i.loc }
	if (g.act.stage === 1) {
		const x = Math.max(0, enemyHp(g, e) - e.damage)
		i.clues -= x
		jobDiscardEnemy(g, e)
		g.act.clues++
		say(g, `${i.name} parleys with ${nameOf(e.code)} (${x} clue${x === 1 ? '' : 's'}): they talk, and leave. 1 clue on Questioning the Gangs (${g.act.clues} of ${jobThreshold(g)}).`)
		return void now(g, neg)
	}
	spendAction(g, i)
	if (g.act.stage === 2) {
		say(g, `${i.name} parleys with ${nameOf(e.code)}.`)
		const most = Math.min(4, i.resources)
		g.prompt = {
			kind: 'choose', inv: i.idx, title: `Parley with ${nameOf(e.code)}: spend how many resources?`, text: 'Each resource spent makes the test 1 easier (difficulty 5).',
			options: Array.from({ length: most + 1 }, (_, n) => ({ id: String(n), label: `${n} resource${n === 1 ? '' : 's'} — difficulty ${5 - n}` })),
			then: 'jobBossPay', data: e.uid,
		}
		return
	}
	// act 3: that enemy deals its damage to another enemy at your location
	e.clues = (e.clues ?? 1) - 1
	say(g, `${i.name} calls in a favour from ${nameOf(e.code)} (1 clue removed${e.clues ? `, ${e.clues} left` : ''}).`)
	const targets = g.enemies.filter((o) => o !== e && o.loc === e.loc)
	if (targets.length === 1) return void now(g, { k: 'jobAllyHit', inv: i.idx, enemy: e.uid, choice: String(targets[0].uid) }, neg)
	now(g, neg)
	g.prompt = { kind: 'choose', inv: i.idx, title: `${nameOf(e.code)} deals ${enemyDmg(g, e)} damage to which enemy?`, options: targets.map((o) => ({ id: String(o.uid), label: nameOf(o.code), code: o.code })), then: 'jobAllyHit', data: e.uid }
}
/** An enemy leaves play without being defeated (act 1's Parley): its attachments go too. */
function jobDiscardEnemy(g: Game, e: Enemy) {
	g.enemies = g.enemies.filter((x) => x !== e)
	g.encDiscard.push(e.code)
	jobDropAttached(g, e)
}
function jobDropAttached(g: Game, e: Enemy) {
	const j = g.job!
	for (const a of j.attached.filter((a) => a.enemy === e.uid)) {
		j.attached = j.attached.filter((x) => x !== a)
		g.encDiscard.push(a.code)
	}
	// clues on an enemy that leaves play are placed on its location
	const l = loc(g, e.loc)
	if (e.clues && l) {
		l.clues += e.clues
		say(g, `${e.clues} clue${e.clues > 1 ? 's' : ''} from ${nameOf(e.code)} ${e.clues > 1 ? 'are' : 'is'} placed on ${nameOf(l.code)}.`)
	}
	e.clues = 0
}

// ---------------------------------------------------------------- locations
export function jobLocAbilities(g: Game, i: Investigator, l: Location) {
	const j = g.job!
	const out: { what: string; label: string; action: boolean; code?: string; cost?: number }[] = []
	const here = active(g).filter((x) => x.loc === l.id)
	if (l.code === JOB.shop && !j.used.includes('alien@game')) {
		const n = players(g)
		const have = here.reduce((k, x) => k + x.clues, 0)
		if (have >= n) out.push({ what: 'alien', label: `Spend ${n} clue${n > 1 ? 's' : ''} as a group: the investigators discovered an alien language (once per game)`, action: true, code: JOB.shop })
	}
	if (l.code === JOB.bank && !i.used.includes('bank@game')) out.push({ what: 'bank', label: 'First Bank of Arkham: gain 3 resources (once per game)', action: true, code: JOB.bank })
	if (l.code === JOB.asylum && !i.used.includes('asylum@game') && i.horror > 0) out.push({ what: 'asylum', label: 'Arkham Asylum: heal 3 horror (once per game)', action: true, code: JOB.asylum })
	if (l.code === JOB.university && i.deck.length) out.push({ what: 'library', label: 'Miskatonic University: search the top 6 cards of your deck for a Tome or Spell', action: true, code: JOB.university })
	if (l.code === JOB.northside && !j.used.includes('northside@game') && i.resources >= 5) out.push({ what: 'northside', label: 'Northside: spend 5 resources to gain 2 clues (group limit once per game)', action: true, code: JOB.northside })
	for (const a of j.attached.filter((a) => a.code === JOB.locked && a.loc === l.id)) out.push({ what: `locked:${a.uid}`, label: 'Locked Door: test Combat or Agility (4)', action: true, code: JOB.locked })
	for (const a of j.attached.filter((a) => a.code === JOB.negotiations && enemy(g, a.enemy!)?.loc === l.id))
		out.push({ what: `neg:${a.uid}`, label: `End of Negotiations (on ${nameOf(enemy(g, a.enemy!)!.code)}): test Willpower (3) to discard it`, action: true, code: JOB.negotiations })
	return out
}
function jobLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const j = g.job!
	if (what === 'alien') {
		let need = players(g)
		for (const x of [i, ...active(g).filter((x) => x.loc === l.id && x !== i)]) {
			const k = Math.min(need, x.clues)
			x.clues -= k
			need -= k
		}
		j.used.push('alien@game')
		j.notes.push('The investigators discovered an alien language.', '#discovered_an_alien_language')
		say(g, 'Among Tillinghast’s curios, a scrap of writing in no human alphabet: the investigators discovered an alien language.')
		return notice(g, { kind: 'notice', style: 'card', title: 'An alien language', code: JOB.shop, text: 'In your Campaign Log, record: the investigators discovered an alien language.' })
	}
	if (what === 'bank') {
		i.used.push('bank@game')
		i.resources += 3
		return say(g, `${i.name} draws 3 resources from the First Bank of Arkham.`)
	}
	if (what === 'asylum') {
		i.used.push('asylum@game')
		const n = Math.min(3, i.horror)
		i.horror -= n
		return say(g, `${i.name} heals ${n} horror at Arkham Asylum.`)
	}
	if (what === 'northside') {
		j.used.push('northside@game')
		i.resources -= 5
		i.clues += 2
		return say(g, `${i.name} pays off a Northside informant: 5 resources for 2 clues.`)
	}
	if (what === 'library') {
		const top = i.deck.slice(0, 6)
		const hits = top.filter((c) => hasTrait(c.code, 'tome') || hasTrait(c.code, 'spell'))
		if (!hits.length) {
			i.deck = shuffle(i.deck, rng(g))
			return say(g, `${i.name} searches the stacks: no Tome or Spell among the top 6 cards. The deck is shuffled.`)
		}
		g.prompt = { kind: 'choose', inv: i.idx, title: 'Miskatonic University: add a Tome or Spell to your hand', options: hits.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'jobLibrary' }
		return
	}
	if (what.startsWith('locked:')) {
		const uid = Number(what.slice(7))
		g.prompt = {
			kind: 'choose', inv: i.idx, title: 'Locked Door: break it down (Combat) or pick the locks (Agility)? (4)',
			options: (['c', 'a'] as Skill[]).map((s) => ({ id: s, label: `${SKILL_NAME[s]} (${skillValue(g, i, s)})` })),
			then: 'jobLockTest', data: uid,
		}
		return
	}
	if (what.startsWith('neg:')) {
		const uid = Number(what.slice(4))
		return now(g, testStep(g, i, 'w', 3, 'treachery', 'End of Negotiations', { onWin: [{ k: 'jobUnattach', uid }] }))
	}
}

// ---------------------------------------------------------------- enemies
function jobHunters(g: Game) {
	for (const e of g.enemies) {
		if (e.engaged != null || e.exhausted || !e.loc || jobFixed(e)) continue
		if (!/Hunter\./.test(card(e.code).text ?? '')) continue
		const d = distances(g, e.loc)
		const targets = active(g).filter((i) => i.loc && d[i.loc] != null)
		if (!targets.length) continue
		const near = Math.min(...targets.map((i) => d[i.loc!]))
		if (near === 0) continue
		// Prey — Most clues (Gang Enforcer): among the nearest
		const goalInv = prey(g, e, targets.filter((i) => d[i.loc!] === near))
		const back = distances(g, goalInv.loc!)
		const step = connected(g, e.loc).sort((a, b) => (back[a] ?? 99) - (back[b] ?? 99))[0]
		if (step) {
			e.loc = step
			say(g, `${nameOf(e.code)} hunts toward ${goalInv.name}.`)
		}
	}
	engageAll(g)
}
function jobEnemyDrawn(g: Game, i: Investigator, code: string) {
	// Gang Informant — Spawn: the nearest Arkham location with clues
	if (code === JOB.informant) {
		const opts = g.locs.filter((l) => isArkham(l.code) && l.revealed && l.clues > 0).map((l) => l.id)
		if (!opts.length) {
			g.encDiscard.push(code)
			return say(g, 'The Gang Informant has nowhere to listen in: it is discarded.')
		}
		return void jobSpawnAt(g, code, heathNearest(g, i.loc, opts))
	}
	spawnEngaged(g, code, i)
}
/** The nearest empty location (no investigators, no enemies) to a location; else the nearest without investigators. */
function nearestEmpty(g: Game, from: string | null): string | null {
	const empty = g.locs.filter((l) => !active(g).some((x) => x.loc === l.id) && !g.enemies.some((e) => e.loc === l.id)).map((l) => l.id)
	const pool = empty.length ? empty : g.locs.filter((l) => !active(g).some((x) => x.loc === l.id)).map((l) => l.id)
	return pool.length ? heathNearest(g, from, pool) : null
}
/** Arkham Nightlife / Long Night, and the elder thing: take the top cards of the encounter deck into the discard pile. */
function jobMill(g: Game, n: number): string[] {
	const out: string[] = []
	for (let k = 0; k < n; k++) {
		if (!g.encDeck.length) {
			g.encDeck = shuffle(g.encDiscard, rng(g))
			g.encDiscard = []
		}
		const c = g.encDeck.shift()
		if (!c) break
		out.push(c)
		g.encDiscard.push(c)
	}
	if (out.length) say(g, `Discarded from the encounter deck: ${out.map(nameOf).join(', ')}.`)
	return out
}

// ---------------------------------------------------------------- chaos tokens
function jobToken(g: Game, tok: string, i: Investigator, hard: boolean): { v: number; note: string } | null {
	const n = criminalsInPlay(g).length
	switch (tok) {
		case 'skull':
			return hard ? { v: -(1 + n), note: `1 more than the Criminal enemies in play (${n}).` } : { v: -Math.min(4, n), note: `Criminal enemies in play: ${n} (max 4).` }
		case 'tablet': {
			const here = g.enemies.some((e) => e.loc && e.loc === i.loc && isCriminal(e.code))
			return { v: (hard ? -3 : -2) - (here ? 2 : 0), note: here ? 'A Criminal enemy is at your location.' : 'No Criminal enemy at your location.' }
		}
		case 'elder_thing':
			return { v: hard ? -4 : -3, note: `If you fail, discard the top ${hard ? 6 : 3} cards of the encounter deck and spawn a Criminal enemy among them engaged with you${hard ? '; it makes an immediate attack' : ''}.` }
	}
	return null
}
function jobTokenAfter(g: Game, tok: string, success: boolean, hard: boolean, i: Investigator): Step[] {
	if (tok === 'elder_thing' && !success) return [{ k: 'jobElder', inv: i.idx, n: hard ? 6 : 3, hard }]
	return []
}

// ---------------------------------------------------------------- tests, damage
function jobTestDone(g: Game, t: SkillTest): Step[] {
	const j = g.job!
	const i = g.invs[t.inv]
	const out: Step[] = []
	const l = typeof t.target === 'string' ? loc(g, t.target) : undefined
	// Obscuring Fog: after the attached location is successfully investigated, discard it
	if (t.kind === 'investigate' && l && t.success)
		for (const a of j.attached.filter((a) => a.code === JOB.fog && a.loc === l.id)) {
			j.attached = j.attached.filter((x) => x !== a)
			g.encDiscard.push(a.code)
			say(g, `The fog over ${nameOf(l.code)} lifts.`)
		}
	const en = typeof t.target === 'number' ? enemy(g, t.target) : undefined
	if (!en) return out
	// Retaliate (Sadie Sheldon): a failed attack against her while she is ready
	if (t.kind === 'fight' && !t.success && !en.exhausted && /\bRetaliate\b/.test(card(en.code).text ?? '')) {
		say(g, `${nameOf(en.code)} retaliates!`)
		out.push({ k: 'attack', enemy: en.uid, inv: t.inv, exhaust: false, force: true })
	}
	// Alert (Naomi O'Bannion): a failed attempt to evade her
	if (t.kind === 'evade' && !t.success && /\bAlert\b/.test(card(en.code).text ?? '')) {
		say(g, `${nameOf(en.code)} is alert: she attacks!`)
		out.push({ k: 'attack', enemy: en.uid, inv: t.inv, exhaust: false, force: true })
	}
	// Gang Enforcer: the first time each round an investigator at its location attacks another Criminal enemy
	if (t.kind === 'fight' && isCriminal(en.code))
		for (const f of g.enemies.filter((f) => f.code === JOB.enforcer && f !== en && f.loc && f.loc === i.loc && !j.used.includes(`enforcer:${f.uid}@round`))) {
			j.used.push(`enforcer:${f.uid}@round`)
			out.push({ k: 'jobEnforcer', inv: i.idx, enemy: f.uid })
		}
	return out
}
/** Caught in the Crossfire: when damage is dealt to a Criminal enemy at your location, test (3); fail → 1 less damage to
 * it and 1 direct damage to you. Then it is discarded. Returns true if the damage waits for that test. */
function jobCrossfire(g: Game, i: Investigator, e: Enemy, n: number, src?: string): boolean {
	if (!isCriminal(e.code) || !e.loc || n < 1) return false
	const who = active(g).find((x) => x.loc === e.loc && x.threat.some((t) => t.code === JOB.crossfire))
	if (!who) return false
	const t = who.threat.find((x) => x.code === JOB.crossfire)!
	who.threat = who.threat.filter((x) => x !== t)
	g.encDiscard.push(t.code)
	say(g, `${who.name} is caught in the crossfire!`)
	const hit = (k: number): Step => ({ k: 'jobHit', inv: i.idx, enemy: e.uid, n: k, src })
	g.prompt = {
		kind: 'choose', inv: who.idx, title: 'Caught in the Crossfire: test Intellect or Agility (3)', text: `If you fail, ${nameOf(e.code)} takes 1 less damage and you take 1 direct damage.`,
		options: (['i', 'a'] as Skill[]).map((s) => ({ id: s, label: `${SKILL_NAME[s]} (${skillValue(g, who, s)})` })),
		then: 'jobCrossTest', data: { win: [hit(n)], fail: [{ k: 'damage', inv: who.idx, dmg: 1, hor: 0, direct: true, src: 'Caught in the Crossfire' }, hit(n - 1)] },
	}
	return true
}
/** Act 2's first objective: when damage is placed on the boss, advance. */
function jobDamaged(g: Game, e: Enemy) {
	if (g.act.stage === 2 && e.code === GANG[g.job!.gang].boss && !g.steps.some((s) => s.k === 'jobAct')) now(g, { k: 'jobAct' })
}
function jobDefeated(g: Game, e: Enemy) {
	jobDropAttached(g, e)
	return false
}
/** Gang Informant: after an investigator at its location discovers clues while it is ready. Arkham Nightlife / Long
 * Night: after the last clue is discovered from an Arkham location (a reaction: the investigator may use it). */
function jobDiscovered(g: Game, i: Investigator, l: Location) {
	const steps: Step[] = []
	for (const e of g.enemies.filter((e) => e.code === JOB.informant && e.loc === l.id && !e.exhausted)) steps.push({ k: 'jobInformant', inv: i.idx, enemy: e.uid })
	if (l.clues === 0 && isArkham(l.code) && g.agenda.stage <= 2) steps.push({ k: 'jobNightAsk', inv: i.idx, loc: l.id })
	if (steps.length) now(g, ...steps)
}

// ---------------------------------------------------------------- encounter cards
function jobTreachery(g: Game, i: Investigator, code: string, surge: () => void): boolean {
	const j = g.job!
	const l = loc(g, i.loc)
	const name = nameOf(code)
	switch (code) {
		case JOB.crossfire:
		case JOB.frozen:
		case JOB.voices:
			i.threat.push(threatCard(g, code, i.idx))
			return true
		case JOB.drawn:
			// Limit 1 per investigator
			if (i.threat.some((t) => t.code === code)) {
				g.encDiscard.push(code)
				say(g, `${i.name} already has Drawn to Darkness: this one is discarded.`)
				return true
			}
			i.threat.push(threatCard(g, code, i.idx))
			say(g, `${i.name}'s maximum hand size is now ${maxHand(i)}.`)
			return true
		case JOB.negotiations: {
			const free = criminalsInPlay(g).filter((e) => !negotiationsOn(g, e.uid))
			if (!free.length) {
				g.encDiscard.push(code)
				surge()
				return true
			}
			const at = heathNearest(g, i.loc, [...new Set(free.map((e) => e.loc!))])
			const e = free.find((x) => x.loc === at)!
			j.attached.push({ uid: g.uid++, code, enemy: e.uid })
			say(g, `End of Negotiations: ${nameOf(e.code)} is done talking. Anyone who parleys at its location will be attacked.`)
			return true
		}
		case JOB.tortured: {
			g.encDiscard.push(code)
			const few = i.hand.length <= 3
			now(g, testStep(g, i, 'w', few ? 5 : 3, 'treachery', name + (few ? ' (+2: 3 or fewer cards in hand)' : ''), { onFail: [{ k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: true, src: name }, { k: 'jobRandomDiscard', inv: i.idx }] }))
			return true
		}
		case JOB.rotting:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 3, 'treachery', name, { onFail: [{ k: 'nightByHorror', inv: i.idx, src: name }] }))
			return true
		case JOB.cryptChill:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 4, 'treachery', name, { onFail: [{ k: 'rockCryptChill', inv: i.idx }] }))
			return true
		case JOB.fog:
			if (!l || j.attached.some((a) => a.code === code && a.loc === l.id)) {
				g.encDiscard.push(code)
				return true
			}
			j.attached.push({ uid: g.uid++, code, loc: l.id })
			say(g, `Obscuring Fog settles over ${nameOf(l.code)} (+2 shroud).`)
			return true
		case JOB.locked: {
			const free = g.locs.filter((x) => !j.attached.some((a) => a.code === code && a.loc === x.id))
			if (!free.length) {
				g.encDiscard.push(code)
				return true
			}
			const most = Math.max(...free.map((x) => x.clues))
			const at = heathNearest(g, i.loc, free.filter((x) => x.clues === most).map((x) => x.id))
			j.attached.push({ uid: g.uid++, code, loc: at })
			say(g, `A door slams shut and locks: ${nameOf(loc(g, at)!.code)} cannot be investigated.`)
			return true
		}
	}
	return false
}

// ---------------------------------------------------------------- agenda, act, ending
function jobAgenda(g: Game) {
	const a = agendaCard(g)
	g.agenda.doom = 0
	for (const e of g.enemies) e.doom = 0
	for (const l of g.locs) l.doom = 0
	for (const i of g.invs) for (const c of [...i.play, ...i.threat]) c.doom = 0
	say(g, `The agenda advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style: 'agenda', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
	if (g.agenda.stage === 1) {
		g.agenda.stage = 2
		// Wrong Neighborhood: a set-aside Gang Enforcer, engaged with the investigator with the most clues
		if (g.setAside.includes(JOB.enforcer) && active(g).length) {
			take(g.setAside, JOB.enforcer)
			const most = Math.max(...active(g).map((i) => i.clues))
			const who = active(g).find((i) => i.idx === g.lead && i.clues === most) ?? active(g).find((i) => i.clues === most)!
			spawnEngaged(g, JOB.enforcer, who)
		}
		g.encDeck = shuffle([...g.encDeck, ...g.encDiscard], rng(g))
		g.encDiscard = []
		return
	}
	// Curiosity Killed the Cat: each surviving investigator is defeated and suffers 1 physical trauma
	for (const i of active(g)) {
		i.defeated = true
		i.physical++
		say(g, `${i.name} is defeated and suffers 1 physical trauma.`)
	}
	g.steps = []
	later(g, { k: 'end', res: 'no_resolution' })
}
function jobAct(g: Game) {
	const j = g.job!
	const gang = GANG[j.gang]
	if (g.over) return
	if (g.act.stage === 1) {
		// the back of Questioning the Gangs is the gang's hideout: it comes into play, the boss with it
		const code = gang.hideout
		const [x, y] = JOB_AT[code]
		const l = addLoc(g, code, x, y)
		l.revealed = true
		l.clues = clueValue(g, code)
		say(g, `The act advances: ${nameOf(code)}. The shipment is with the ${j.gang === 'sheldon' ? 'Sheldons' : 'O’Bannions'}.`)
		notice(g, { kind: 'notice', style: 'location', title: nameOf(code), code, text: card(code).text })
		g.act.stage = 2
		g.act.clues = 0
		take(g.setAside, gang.boss)
		const boss = jobSpawnAt(g, gang.boss, l.id)
		notice(g, { kind: 'notice', style: 'card', title: nameOf(boss.code), code: boss.code, text: card(boss.code).text })
		engageAll(g)
		return
	}
	if (g.act.stage === 2) {
		const a = actCard(g)
		const hideout = jobHideout(g)!
		say(g, `The act advances: ${a.backName}.`)
		notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: a.back })
		g.act.stage = 3
		const boss = jobBoss(g)
		// the other boss and the set-aside Gang Enforcers come calling, and a Gang Soldier
		take(g.setAside, gang.other)
		const other = jobSpawnAt(g, gang.other, hideout.id)
		while (g.setAside.includes(JOB.enforcer)) {
			take(g.setAside, JOB.enforcer)
			jobSpawnAt(g, JOB.enforcer, hideout.id)
		}
		if (g.encDeck.includes(JOB.soldier)) {
			take(g.encDeck, JOB.soldier)
			g.encDeck = shuffle(g.encDeck, rng(g))
			jobSpawnAt(g, JOB.soldier, hideout.id)
		} else if (g.encDiscard.includes(JOB.soldier)) {
			take(g.encDiscard, JOB.soldier)
			jobSpawnAt(g, JOB.soldier, hideout.id)
		}
		if (boss && (boss.clues ?? 0) > 0) {
			other.damage += 2
			say(g, `${nameOf(boss.code)}’s people were ready: 2 damage on ${nameOf(other.code)}.`)
			// up to 2 of her clues go to the non-Elite Criminals at the hideout (Enforcers first: they hit harder)
			const helpers = g.enemies.filter((e) => e.loc === hideout.id && isCriminal(e.code) && !isElite(e.code)).sort((p, q) => enemyDmg(g, q) - enemyDmg(g, p))
			let moved = 0
			for (const h of helpers) {
				if (moved >= 2 || !(boss.clues ?? 0)) break
				boss.clues!--
				h.clues = (h.clues ?? 0) + 1
				moved++
				say(g, `1 clue moves from ${nameOf(boss.code)} to ${nameOf(h.code)}: they are on your side.`)
			}
		}
		// each enemy with clues on it disengages and gains aloof
		for (const e of g.enemies) if ((e.clues ?? 0) > 0) e.engaged = null
		engageAll(g)
		return
	}
	if (g.act.stage === 3) {
		const a = actCard(g)
		g.act.stage = 4
		say(g, `The act advances: ${a.backName}.`)
		notice(g, { kind: 'notice', style: 'act', title: a.backName ?? a.name, code: a.code, back: true, text: 'The gang war is over, and the shipment is yours.' })
		g.steps = []
		g.test = null
		later(g, { k: 'end', res: 'R1' })
	}
}
/** The end of the round: act 1 (clues on it) and act 3 (an Elite in the victory display) check their objectives. */
function jobRoundEnds(g: Game) {
	const j = g.job!
	j.used = j.used.filter((u) => !u.endsWith('@round'))
	// Dissonant Voices: discard at the end of the round
	for (const i of g.invs)
		for (const t of i.threat.filter((t) => t.code === JOB.voices)) {
			i.threat = i.threat.filter((x) => x !== t)
			g.encDiscard.push(t.code)
			say(g, `The dissonant voices fade from ${i.name}'s mind.`)
		}
	if (g.act.stage === 1 && g.act.clues >= jobThreshold(g)) return jobAct(g)
	if (g.act.stage === 3 && g.victory.some(isElite)) return jobAct(g)
}
function jobEnding(g: Game, res: string) {
	const j = g.job!
	const ok = res === 'R1'
	g.over = {
		resolution: ok ? 'R1' : 'no_resolution', xp: 0, trauma: {}, bonusXp: 0, chain: [ok ? 'R1' : 'no_resolution'],
		log: [ok ? 'Ruby lost the bet.' : 'Ruby won the bet.', ok ? '#ruby_lost_the_bet' : '#ruby_won_the_bet', ...j.notes],
	}
	return g.over.resolution
}

// ---------------------------------------------------------------- steps
function jobStep(g: Game, s: Step) {
	const j = g.job!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	switch (s.k) {
		case 'jobAct':
			return jobAct(g)
		case 'jobRoundEnds':
			return jobRoundEnds(g)
		case 'jobBossPay': {
			const e = enemy(g, s.data)
			if (!e || !i) return
			const n = Number(s.choice)
			i.resources -= n
			if (n) say(g, `${i.name} spends ${n} resource${n > 1 ? 's' : ''}.`)
			const skills = GANG[j.gang].skills
			g.prompt = { kind: 'choose', inv: i.idx, title: `Parley with ${nameOf(e.code)}: test which skill against ${5 - n}?`, options: skills.map((x) => ({ id: x, label: `${SKILL_NAME[x]} (${skillValue(g, i, x)})` })), then: 'jobBossTest', data: { uid: e.uid, diff: 5 - n } }
			return
		}
		case 'jobBossTest': {
			const e = enemy(g, s.data.uid)
			if (!e || !i) return
			const neg: Step = { k: 'jobNegotiations', inv: i.idx, loc: i.loc }
			return now(g, testStep(g, i, s.choice as Skill, s.data.diff, 'other', `Parley with ${nameOf(e.code)}`, { parley: true, onWin: [{ k: 'jobGive', inv: i.idx, enemy: e.uid }, neg], onFail: [neg] }))
		}
		case 'jobGive': {
			const e = enemy(g, s.enemy)
			if (!e || !i) return
			const k = Math.min(g.test?.by ?? 0, i.clues)
			if (!k) return say(g, `${nameOf(e.code)} hears you out, but you give her nothing she wants.`)
			i.clues -= k
			e.clues = (e.clues ?? 0) + k
			say(g, `${i.name} places ${k} clue${k > 1 ? 's' : ''} on ${nameOf(e.code)} (${e.clues} of 3).`)
			if (e.clues >= 3 && g.act.stage === 2) now(g, { k: 'jobAct' })
			return
		}
		case 'jobAllyHit': {
			const src = enemy(g, s.data ?? s.enemy)
			const target = enemy(g, Number(s.choice))
			if (!src || !target || !i) return
			say(g, `${nameOf(src.code)} turns on ${nameOf(target.code)}.`)
			return hitEnemy(g, i, target.uid, enemyDmg(g, src), 'ally')
		}
		case 'jobNegotiations': {
			// End of Negotiations: after an investigator parleys at this location, the attached enemy attacks them
			if (!i || isOut(i)) return
			for (const a of j.attached.filter((a) => a.code === JOB.negotiations)) {
				const e = enemy(g, a.enemy!)
				if (e && e.loc === s.loc && i.loc === s.loc) {
					say(g, `End of Negotiations: ${nameOf(e.code)} attacks ${i.name}.`)
					now(g, { k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false, force: true })
				}
			}
			return
		}
		case 'jobUnattach': {
			const a = j.attached.find((x) => x.uid === s.uid)
			if (!a) return
			j.attached = j.attached.filter((x) => x !== a)
			g.encDiscard.push(a.code)
			return say(g, a.code === JOB.locked ? 'The Locked Door gives way.' : `${nameOf(a.code)} is discarded.`)
		}
		case 'jobLockTest':
			return now(g, testStep(g, i!, s.choice as Skill, 4, 'other', 'Locked Door', { onWin: [{ k: 'jobUnattach', uid: s.data }] }))
		case 'jobLibrary': {
			const c = i!.deck.find((x) => x.uid === Number(s.choice))
			if (c) {
				i!.deck = i!.deck.filter((x) => x !== c)
				i!.hand.push(c)
				say(g, `${i!.name} finds ${nameOf(c.code)} in the university library.`)
			}
			i!.deck = shuffle(i!.deck, rng(g))
			return
		}
		case 'jobRandomDiscard': {
			if (!i || !i.hand.length) return
			const c = i.hand[pick(i.hand.length, rng(g))]
			say(g, `${i.name} discards ${nameOf(c.code)} at random.`)
			return discardFromHand(g, i, c)
		}
		case 'jobCrossTest':
			return now(g, testStep(g, i!, s.choice as Skill, 3, 'treachery', 'Caught in the Crossfire', { onWin: s.data.win, onFail: s.data.fail }))
		case 'jobHit':
			if (!i || s.n < 1) return s.n < 1 ? say(g, 'The shot goes wide: no damage.') : undefined
			return hitEnemy(g, i, s.enemy, s.n, 'xf')
		case 'jobEnforcer': {
			const e = enemy(g, s.enemy)
			if (!e || !i || isOut(i) || e.loc !== i.loc) return
			e.exhausted = false
			say(g, `The Gang Enforcer steps in for its crew: it readies and attacks ${i.name}.`)
			return now(g, { k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false, force: true })
		}
		case 'jobNaomi': {
			// Naomi O'Bannion, Forced: the first time she is evaded each round, ready her — unless someone there takes 1 damage
			const e = enemy(g, s.enemy)
			if (!e || !e.loc) return
			const here = active(g).filter((x) => x.loc === e.loc)
			if (!here.length) return jobNaomiReady(g, e)
			g.prompt = {
				kind: 'choose', inv: i && !isOut(i) ? i.idx : here[0].idx, title: 'Naomi O’Bannion shrugs it off: she readies — unless an investigator here takes 1 damage',
				options: [...here.map((x) => ({ id: String(x.idx), label: `${x.name} takes 1 damage`, code: x.code })), { id: 'ready', label: 'Let her ready', code: e.code }],
				then: 'jobNaomiPick', data: e.uid,
			}
			return
		}
		case 'jobNaomiPick': {
			const e = enemy(g, s.data)
			if (!e) return
			if (s.choice === 'ready') return jobNaomiReady(g, e)
			return now(g, { k: 'damage', inv: Number(s.choice), dmg: 1, hor: 0, direct: false, src: 'Naomi O’Bannion' })
		}
		case 'jobInformant': {
			const e = enemy(g, s.enemy)
			if (!e || !i || isOut(i)) return
			if (i.resources < 3) return now(g, { k: 'jobInformantPick', inv: i.idx, choice: 'doom' })
			g.prompt = { kind: 'choose', inv: i.idx, title: 'The Gang Informant saw you: you must either', options: [{ id: 'pay', label: 'Spend 3 resources' }, { id: 'doom', label: 'Place 1 doom on the agenda', code: agendaCard(g).code }], then: 'jobInformantPick' }
			return
		}
		case 'jobInformantPick':
			if (s.choice === 'pay') {
				i!.resources -= 3
				return say(g, `${i!.name} pays the Gang Informant 3 resources to keep quiet.`)
			}
			g.agenda.doom++
			say(g, 'The Gang Informant talks: 1 doom is placed on the agenda.')
			return now(g, { k: 'checkDoom' })
		case 'jobNightAsk': {
			if (!i || isOut(i) || g.over) return
			const l = loc(g, s.loc)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: `${agendaCard(g).name}: the last clue at ${l ? nameOf(l.code) : 'this location'} is gone`, text: 'You may discard the top 3 cards of the encounter deck: each Criminal enemy among them spawns at the nearest empty location — someone new to question.',
				options: [{ id: 'yes', label: 'Discard the top 3 cards', code: agendaCard(g).code }],
				then: 'jobNightlife', optional: true,
			}
			return
		}
		case 'jobNightlife': {
			if (s.choice !== 'yes' || !i) return
			const crooks = jobMill(g, 3).filter((c) => ENC[c]?.type === 'enemy' && isCriminal(c))
			if (!crooks.length) return say(g, 'No one turns up.')
			for (const c of crooks) {
				const at = nearestEmpty(g, i.loc)
				if (!at) break
				take(g.encDiscard, c)
				const e = jobSpawnAt(g, c, at)
				if (c === JOB.informant) say(g, `${nameOf(e.code)} keeps out of sight (aloof).`)
			}
			return engageAll(g)
		}
		case 'jobElder': {
			if (!i || isOut(i)) return
			const crooks = jobMill(g, s.n).filter((c) => ENC[c]?.type === 'enemy' && isCriminal(c))
			if (!crooks.length) return say(g, 'No Criminal among them.')
			if (crooks.length === 1 || new Set(crooks).size === 1) return now(g, { k: 'jobElderSpawn', inv: i.idx, choice: crooks[0], data: s.hard })
			g.prompt = { kind: 'choose', inv: i.idx, title: 'The elder thing: which Criminal spawns engaged with you?', options: [...new Set(crooks)].map((c) => ({ id: c, label: nameOf(c), code: c })), then: 'jobElderSpawn', data: s.hard }
			return
		}
		case 'jobElderSpawn': {
			if (!i || isOut(i)) return
			take(g.encDiscard, s.choice)
			spawnEngaged(g, s.choice, i)
			const e = g.enemies[g.enemies.length - 1]
			if (s.data && e) now(g, { k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false, force: true })
			return
		}
	}
}
function jobNaomiReady(g: Game, e: Enemy) {
	e.exhausted = false
	say(g, 'Naomi O’Bannion readies.')
	engageAll(g)
}

// ================================================================ A Light in the Fog (The Innsmouth Conspiracy, Scenario VI)
// The lighthouse at Falcon Point and the tunnels under it. Locations stand in rows: everything on a row connects to
// everything else on it (the agendas say so); between rows only the printed symbols count — Lantern Room, Stairwell and the
// three Sunken Grottos one below the other, and the Holding Cells, which belong to no row, to every Grotto. Oceiros Marsh
// hunts you, captures you and carries keys; the water climbs from the bottom row up. Find the black and red keys and get
// out by the Gatehouse (→R2) or, in a diving suit, through the Moon Room (→R1).
export const LIGHT = {
	scenario: '07231',
	agendas: ['07232', '07233', '07234', '07235'],
	acts: ['07236', '07237', '07238'],
	gatehouse: '07239',
	stairwell: '07240',
	lantern: '07241',
	cliffside: '07242',
	cottage: '07243',
	/** Sunken Grotto (Upper Depths); its unrevealed side is the Lighthouse Basement */
	upper: '07244',
	lower: '07245',
	final: '07246',
	shrine: '07247',
	nursery: '07248',
	moon: '07249',
	archives: '07250',
	pump: '07251',
	captured: '07252',
	cells: '07252b',
	oceiros: '07253',
	nursemaid: '07254',
	hatchling: '07255',
	lullaby: '07256',
	kiss: '07257',
	totality: '07258',
	salt: '07259',
	taken: '07260',
	tidal: '07100',
	syzygy: '07101',
	remains: '01163',
	frozen: '01164',
	voices: '01165',
}
export const isLight = (g: Game) => g.scenario === 'a_light_in_the_fog'
const LIGHT_SETS = ['a_light_in_the_fog', 'creatures_of_the_deep', 'rising_tide', 'syzygy', 'striking_fear']
const GROTTOS = [LIGHT.upper, LIGHT.lower, LIGHT.final]
/** The row at the lighthouse and the Lantern Room above the Stairwell. The guide lets the row be in any order; the
 * Stairwell stands at its end, so that the Grottos (below it) reach the Holding Cells without a line crossing a tunnel. */
export const LIGHT_AT: Record<string, [number, number]> = {
	[LIGHT.lantern]: [3, 0],
	[LIGHT.gatehouse]: [0, 1],
	[LIGHT.cliffside]: [1, 1],
	[LIGHT.cottage]: [2, 1],
	[LIGHT.stairwell]: [3, 1],
	[LIGHT.upper]: [3, 2],
	[LIGHT.lower]: [3, 3],
	[LIGHT.final]: [3, 4],
	[LIGHT.cells]: [4.2, 3],
}
/** The connections printed on the cards (both sides show the same symbols). */
export const LIGHT_LINKS: [string, string][] = [
	[LIGHT.lantern, LIGHT.stairwell],
	[LIGHT.stairwell, LIGHT.upper],
	[LIGHT.upper, LIGHT.lower],
	[LIGHT.lower, LIGHT.final],
	[LIGHT.cells, LIGHT.upper],
	[LIGHT.cells, LIGHT.lower],
	[LIGHT.cells, LIGHT.final],
]
export const RELICS: { code: string; flag: string }[] = [
	{ code: REEF.idol, flag: 'idol_brought_to_the_lighthouse' },
	{ code: REEF.mantle, flag: 'mantle_brought_to_the_lighthouse' },
	{ code: REEF.headdress, flag: 'headdress_brought_to_the_lighthouse' },
]
const LIGHT_FB: Record<string, { story: string; memory: string; title: string }> = {
	xii: { story: 'flashback_12_story', memory: 'a conversation with Mr. Moore', title: 'Flashback XII' },
	xiii: { story: 'flashback_13_story', memory: 'the lifecycle of a "Deep One"', title: 'Flashback XIII' },
}
/** The name a location shows (its unrevealed side's name while unrevealed). */
export const lightName = (l: Location) => (l.revealed ? nameOf(l.code) : ((card(l.code) as { backName?: string }).backName ?? nameOf(l.code)))
const byCode = (g: Game, code: string) => g.locs.find((l) => l.code === code)
/** Is this investigator a captive in the Holding Cells? They cannot move, fight or be engaged. */
export const captive = (g: Game, i: Investigator) => !!g.light?.captured.includes(i.idx)
/** Is the lamp still over you? (Agenda 3 slams the cellar door and takes the lighthouse out of play.) */
export const lampLit = (g: Game) => g.locs.some((l) => l.code === LIGHT.lantern)
/** Are most of the investigators still in the game under the lighthouse (the tunnels, the Holding Cells)? */
export function lightBelow(g: Game) {
	if (!g.light) return false
	const here = active(g)
	return here.filter((i) => (loc(g, i.loc)?.y ?? 0) >= 2).length * 2 > here.length
}
/** Who decides for the group: the lead investigator, or the next one still in the game. */
const leader = (g: Game) => active(g).find((i) => i.idx === g.lead) ?? active(g)[0]

function lightConnected(g: Game, l: Location): string[] {
	const out: string[] = []
	for (const o of g.locs) {
		if (o === l) continue
		const row = o.y === l.y && l.code !== LIGHT.cells && o.code !== LIGHT.cells
		if (row || LIGHT_LINKS.some(([a, b]) => (a === l.code && b === o.code) || (b === l.code && a === o.code))) out.push(o.id)
	}
	return out
}
/** May this investigator move there? Captives can't move; the locked Lighthouse Basement asks for the blue key. */
export function lightOpen(g: Game, i: Investigator, to: string) {
	if (g.lair) return lairOpen(g, i, to)
	if (!g.light) return true
	if (captive(g, i)) return false
	const t = loc(g, to)
	return !(t?.code === LIGHT.upper && !t.revealed && !i.keys.includes('blue'))
}
/** The highest flood level a location can have. */
export function floodMax(l: Location): 0 | 1 | 2 {
	// Into the Maelstrom: a Sanctum drained by its key cannot flood again
	if (l.dry) return 0
	if (l.code === LIGHT.lantern || l.code === LIGHT.cells) return 0
	if ([PIT.undergroundRiver, LIGHT.gatehouse, LIGHT.stairwell, LIGHT.cliffside, LIGHT.cottage].includes(l.code)) return 1
	return 2
}

function setupLight(g: Game, s: Setup) {
	const flags = s.tic?.flags ?? []
	const aside = RELICS.filter((r) => flags.includes(r.flag)).map((r) => r.code)
	const f: LightState = {
		// the 9 Tidal Tunnels under the lighthouse (both Underground Rivers are out of the game)
		tunnels: shuffle([LIGHT.shrine, LIGHT.nursery, LIGHT.moon, LIGHT.archives, LIGHT.pump, PIT.underwaterCavern, PIT.underwaterCavern, PIT.tidalPool, PIT.tidalPool], rng(g)),
		captured: [],
		peeked: [],
		salt: [],
		held: [],
		lose: [],
		noSurge: null,
		aside,
		relics: [],
		actKeys: [],
		out: [],
		used: [],
		flashbacks: [],
		memories: [...(s.tic?.memories ?? [])],
		removed: [],
	}
	g.light = f
	for (const t of s.tic?.added ?? []) g.bag.push(t)
	for (const code of [LIGHT.gatehouse, LIGHT.cliffside, LIGHT.cottage, LIGHT.stairwell, LIGHT.lantern]) addLoc(g, code, ...LIGHT_AT[code])
	for (const i of g.invs) i.loc = byCode(g, LIGHT.gatehouse)!.id
	g.keysAside = { up: ['white', 'black', 'blue', 'yellow', 'red'], down: shuffle<Key>(['purple', 'green'], rng(g)) }
	g.setAside = [LIGHT.oceiros, LIGHT.salt, LIGHT.salt, LIGHT.taken, LIGHT.taken]
	g.agenda.doom = Number(flags.includes('reached_falcon_point_after_sunrise')) + Number(flags.includes('tide_has_grown_stronger'))
	const enc: string[] = []
	for (const c of Object.values(ENC)) {
		if (!LIGHT_SETS.includes(c.set) || !['enemy', 'treachery'].includes(c.type) || g.setAside.includes(c.code)) continue
		for (let k = 0; k < c.qty; k++) enc.push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	g.invs.forEach((i, k) => {
		i.damage = s.trauma?.[k]?.physical ?? 0
		i.horror = s.trauma?.[k]?.mental ?? 0
		drawOpening(g, i)
	})
	say(g, 'Falcon Point. The lighthouse beacon cuts through the crimson fog.')
	if (g.agenda.doom) say(g, `The agenda begins with ${g.agenda.doom} doom (${[flags.includes('reached_falcon_point_after_sunrise') && 'you arrived after sunrise', flags.includes('tide_has_grown_stronger') && 'the tide has grown stronger'].filter(Boolean).join(', ')}).`)
	g.steps = []
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'revealLoc', loc: byCode(g, LIGHT.gatehouse)!.id }, { k: 'phase', p: 'investigation' })
}

// ---------------------------------------------------------------- locations
function keyOut(g: Game, l: Location, k: Key) {
	if (!g.keysAside.up.includes(k)) return
	take(g.keysAside.up, k)
	l.keys.push(k)
	l.hiddenKeys.push(k)
	say(g, `The ${k} key is on ${nameOf(l.code)}.`)
}
function lightRevealed(g: Game, l: Location) {
	switch (l.code) {
		case LIGHT.lantern:
			return keyOut(g, l, 'white')
		case LIGHT.cottage:
			return keyOut(g, l, 'yellow')
		case LIGHT.shrine:
			return keyOut(g, l, 'red')
		case LIGHT.archives:
			setFlood(g, l, 2)
			return keyOut(g, l, 'black')
		case PIT.underwaterCavern:
			return setFlood(g, l, 2)
		case PIT.tidalPool:
			return placeKeyFacedown(g, l)
		case LIGHT.nursery:
		case LIGHT.moon:
			raiseFlood(g, l)
	}
}
function lightEntered(g: Game, i: Investigator, l: Location) {
	// Totality: after you enter a flooded location, take 1 horror
	if (l.flood > 0) for (const t of i.threat) if (t.code === LIGHT.totality) later(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Totality' })
	if (g.act.stage === 2 && l.code === LIGHT.upper) lightPath(g)
}
/** A Light in the Fog, The Lair of Dagon and Into the Maelstrom: the Waveworn Idol, by location id. */
const lightIdol = (g: Game, id: string | null) => idolWakes(g, loc(g, id) ?? undefined)
function drain(g: Game, l: Location) {
	if (!l.flood) return
	l.flood = (l.flood - 1) as 0 | 1
	say(g, `${lightName(l)} is now ${l.flood ? 'partially flooded' : 'unflooded'}.`)
	lightIdol(g, l.id)
}
const tunnelsOn = (g: Game, y: number) => g.locs.filter((l) => l.y === y && !l.revealed && !GROTTOS.includes(l.code) && y >= 2).sort((a, b) => a.x - b.x)
const spot = (l: Location) => `${lightName(l)}${l.revealed || GROTTOS.includes(l.code) || l.y < 2 ? '' : ` (${['upper', 'lower', 'final'][l.y - 2]} depths, ${['1st', '2nd', '3rd'][l.x]})`}`
const locOpt = (l: Location): Option => ({ id: l.id, label: `${spot(l)}${l.flood ? ` — ${l.flood === 2 ? 'fully' : 'partially'} flooded` : ''}`, code: l.code, back: !l.revealed })

function lightLocAbilities(g: Game, i: Investigator, l: Location): ReturnType<typeof locAbilities> {
	const f = g.light!
	const out: ReturnType<typeof locAbilities> = []
	if (takeableKeys(g, i)) out.push({ what: 'keys', label: 'Take the key' + (l.keys.length > 1 ? 's' : ''), action: false })
	if (l.code === LIGHT.stairwell) for (const code of f.aside) out.push({ what: `relic:${code}`, label: `Add ${nameOf(code)} to your hand`, action: false, code })
	if (l.code === LIGHT.cliffside && i.keys.includes('white') && !f.flashbacks.includes('xii')) out.push({ what: 'fb:xii', label: 'You control the white key: peer out to sea and read Flashback XII', action: false })
	if (l.code === LIGHT.nursery && i.keys.includes('purple') && !f.flashbacks.includes('xiii')) out.push({ what: 'fb:xiii', label: 'You control the purple key: compare it to the eggs and read Flashback XIII', action: false })
	if (GROTTOS.includes(l.code) && cluesAt(g, l.id) >= players(g) && tunnelsOn(g, l.y).some((t) => !f.peeked.includes(t.id))) out.push({ what: 'look', label: `Spend ${players(g)} clue${players(g) > 1 ? 's' : ''} as a group: look at a Tidal Tunnel on this row`, action: false })
	if (l.code === LIGHT.pump) out.push({ what: 'pump', label: 'Work the pumps: test Intellect or Agility (2) to move the water from one location to another', action: true })
	if (l.code === LIGHT.cells && f.captured.length) out.push({ what: 'free', label: i.keys.includes('yellow') ? 'Open the cell with the yellow key' : 'Break out: test Combat or Agility (3) to free a captive', action: true })
	if (l.code === LIGHT.gatehouse) out.push({ what: 'resign', label: 'Resign: flee into the woods (your black and red keys go on the act)', action: true })
	if (l.code === LIGHT.moon && !l.flood) out.push({ what: 'resign', label: 'Resign: dive into the reflecting pool in a diving suit (your black and red keys go on the act)', action: true })
	if (l.code === PIT.underwaterCavern && caverns(g, i, l).length) out.push({ what: 'cavern', label: 'Swim to a flooded cave', action: true })
	// Awakened Mantle: exhaust it to move to a connecting flooded location
	if (i.play.some((c) => c.code === REEF.mantle && !c.exhausted) && l.flood > 0 && flooded(g, i, l).length) out.push({ what: 'mantle', label: 'Awakened Mantle: exhaust it to move to a connecting flooded location', action: false, code: REEF.mantle })
	return out
}
const caverns = (g: Game, i: Investigator, l: Location) => g.locs.filter((x) => x !== l && x.flood > 0 && hasTrait(x.code, 'cave') && lightOpen(g, i, x.id))
const flooded = (g: Game, i: Investigator, l: Location) => connected(g, l.id).map((id) => loc(g, id)!).filter((x) => x.flood > 0 && lightOpen(g, i, x.id))

function lightLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const f = g.light!
	const [verb, arg] = what.split(':')
	switch (verb) {
		case 'keys':
			return takeKeys(g, i, l)
		case 'relic':
			if (!f.aside.includes(arg)) return
			take(f.aside, arg)
			f.relics.push({ code: arg, inv: i.idx })
			i.hand.push({ uid: g.uid++, code: arg })
			return say(g, `${i.name} finds ${nameOf(arg)} and adds it to their hand.`)
		case 'fb': {
			const fb = LIGHT_FB[arg]
			if (f.flashbacks.includes(arg)) return
			f.flashbacks.push(arg)
			if (!f.memories.includes(fb.memory)) f.memories.push(fb.memory)
			const to = leader(g)
			const clues = arg === 'xii' ? players(g) : 0
			to.clues += clues
			say(g, `${fb.title}: ${fb.memory}.${clues ? ` ${to.name} gains ${clues} clue${clues > 1 ? 's' : ''}.` : ''}`)
			notice(g, { kind: 'notice', style: 'story', title: fb.title, story: fb.story, text: `Memories Recovered: ${fb.memory}.${clues ? ` ${to.name} gains ${clues} clue${clues > 1 ? 's' : ''}.` : ''} Remove 1 token from the chaos bag for the rest of the campaign.` })
			return now(g, { k: 'lightTokenAsk' })
		}
		case 'look':
			gearSpend(g, l.id, players(g), i.idx)
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Look at the revealed side of which Tidal Tunnel on this row?', options: tunnelsOn(g, l.y).filter((t) => !f.peeked.includes(t.id)).map(locOpt), then: 'lightPeek' }
			return
		case 'pump':
		case 'free': {
			if (verb === 'free' && i.keys.includes('yellow')) {
				say(g, `${i.name} finds the right key on the iron ring.`)
				return now(g, { k: 'lightFreeAsk', inv: i.idx })
			}
			const [skills, diff]: [Skill[], number] = verb === 'pump' ? [['i', 'a'], 2] : [['c', 'a'], 3]
			g.prompt = { kind: 'choose', inv: i.idx, title: verb === 'pump' ? 'Pump Room: which skill?' : 'Holding Cells: break the bars or pick the locks?', options: skills.map((x) => ({ id: x, label: `${SKILL_NAME[x]} (${skillValue(g, i, x)}) vs ${diff}` })), then: 'lightTry', data: { verb, diff } }
			return
		}
		case 'resign': {
			i.resigned = true
			const act: Key[] = i.keys.filter((k) => k === 'black' || k === 'red')
			f.actKeys.push(...act)
			for (const k of i.keys.filter((k) => !act.includes(k))) (l.keys.push(k), l.hiddenKeys.push(k))
			i.keys = []
			l.clues += i.clues
			i.clues = 0
			f.out.push({ inv: i.idx, moon: l.code === LIGHT.moon })
			for (const e of g.enemies) if (e.engaged === i.idx) e.engaged = null
			say(g, `${i.name} ${l.code === LIGHT.moon ? 'pulls on a diving suit and drops into the reflecting pool' : 'slips back into the woods'} (resigned)${act.length ? `; the ${act.join(' and ')} key${act.length > 1 ? 's go' : ' goes'} on the act` : ''}.`)
			if (!active(g).length) return lightOver(g)
			engageAll(g)
			return now(g, { k: 'endTurn', inv: i.idx })
		}
		case 'cavern':
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Underwater Cavern: swim to which flooded cave?', options: caverns(g, i, l).map(locOpt), then: 'pickMove' }
			return
		case 'mantle': {
			const c = i.play.find((c) => c.code === REEF.mantle && !c.exhausted)
			if (!c) return
			c.exhausted = true
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Awakened Mantle: move to which connecting flooded location?', options: flooded(g, i, l).map(locOpt), then: 'pickMove' }
		}
	}
}

// ---------------------------------------------------------------- captured
/** An investigator is captured: out of their location, their hand-slot assets back to hand, into the Holding Cells. */
function capture(g: Game, i: Investigator) {
	const f = g.light!
	if (isOut(i) || captive(g, i)) return
	let cells = byCode(g, LIGHT.cells)
	if (!cells) {
		cells = addLoc(g, LIGHT.cells, ...LIGHT_AT[LIGHT.cells])
		cells.revealed = true
		cells.clues = clueValue(g, cells.code)
		notice(g, { kind: 'notice', style: 'story', title: 'Captured!', code: LIGHT.captured, text: `${strip(card(LIGHT.captured).text).split('\n')[1] ?? ''}\n\nCaptives cannot move, fight or be engaged. In the Holding Cells, test Combat or Agility (3) to free one — the yellow key opens them for sure.` })
	}
	for (const e of g.enemies) if (e.engaged === i.idx) e.engaged = null
	for (const c of i.play.filter((c) => slotsOf(c.code).includes('hand') && !PCARDS[c.code]?.permanent)) {
		i.play = i.play.filter((x) => x !== c)
		i.hand.push({ uid: c.uid, code: c.code })
	}
	i.loc = cells.id
	f.captured.push(i.idx)
	say(g, `${i.name} is captured and thrown into the Holding Cells!`)
}
function dropKeys(g: Game, i: Investigator, l: Location | undefined) {
	if (!l || !i.keys.length) return
	say(g, `${i.name}'s key${i.keys.length > 1 ? 's' : ''} (${i.keys.join(', ')}) ${i.keys.length > 1 ? 'are' : 'is'} placed on ${nameOf(l.code)}.`)
	for (const k of i.keys) (l.keys.push(k), l.hiddenKeys.push(k))
	i.keys = []
}
/** Unchanging as the Sea, Forced: when an investigator is captured, advance this agenda. */
function captureCheck(g: Game) {
	if (g.agenda.stage === 2) now(g, { k: 'advanceAgenda' })
	else engageAll(g)
}

// ---------------------------------------------------------------- enemies
const lightHp = (g: Game, e: Enemy) => ((card(e.code) as { hp?: number }).hp ?? 1) * ((card(e.code) as { hpPer?: boolean }).hpPer ? players(g) : 1) + (e.code === LIGHT.oceiros && g.agenda.stage === 4 ? 2 * players(g) : 0)
function lightStat(g: Game, e: Enemy, s: 'fight' | 'evade', v: number) {
	if (e.code === LIGHT.oceiros && s === 'evade' && (loc(g, e.loc)?.flood ?? 0) > 0) v += 2
	// Deep One Nursemaid, unengaged: each other Deep One at its location or a connecting one gets +1 fight and +1 evade
	if (e.loc && hasTrait(e.code, 'deep one')) {
		const near = [e.loc, ...connected(g, e.loc)]
		v += g.enemies.filter((n) => n !== e && n.code === LIGHT.nursemaid && n.engaged == null && n.loc && near.includes(n.loc)).length
	}
	return v
}
/** One step toward a location, along the shortest path. Nothing can enter the Holding Cells: an enemy whose way leads only
 * through their bars stays where it is. */
function stepToward(g: Game, e: Enemy, goal: string): boolean {
	if (!e.loc || e.loc === goal) return false
	const back = distances(g, goal)
	const step = connected(g, e.loc)
		.filter((n) => loc(g, n)!.code !== LIGHT.cells && (back[n] ?? 99) < (back[e.loc!] ?? 99))
		.sort((a, b) => (back[a] ?? 99) - (back[b] ?? 99))[0]
	if (!step) return false
	e.loc = step
	return true
}
function lightHunters(g: Game) {
	const f = g.light!
	const hunt = (e: Enemy) => {
		if (e.engaged != null || e.exhausted || !e.loc || g.over) return false
		// the nearest investigator counts even behind bars ("even if one or more of those connections are blocked")
		const d = distances(g, e.loc)
		const to = active(g).filter((i) => i.loc && d[i.loc] != null).sort((a, b) => d[a.loc!] - d[b.loc!] || Number(b.idx === g.lead) - Number(a.idx === g.lead))[0]
		if (!to || !d[to.loc!] || !stepToward(g, e, to.loc!)) return false
		say(g, `${nameOf(e.code)} hunts toward ${to.name}.`)
		engageAll(g)
		return true
	}
	for (const e of [...g.enemies]) {
		if (!/Hunter\./.test(card(e.code).text ?? '') || !hunt(e) || e.code !== LIGHT.oceiros) continue
		// Worth His Salt: after he moves this way, if he is unengaged, again — and he cannot attack this phase
		for (let k = 0; k < f.salt.length; k++) {
			if (e.engaged != null || f.salt[k] === g.round) continue
			f.salt[k] = g.round
			f.held.push(e.uid)
			say(g, 'Worth His Salt: Oceiros Marsh presses on. He cannot attack this phase.')
			hunt(e)
		}
	}
	engageAll(g)
}
/** The nearest unengaged enemy moves once toward an investigator and loses aloof during this movement. */
function lure(g: Game, i: Investigator, ok: (e: Enemy) => boolean) {
	if (!i.loc) return
	const d = distances(g, i.loc)
	const e = g.enemies.filter((e) => e.engaged == null && e.loc && d[e.loc] != null && ok(e)).sort((a, b) => d[a.loc!] - d[b.loc!])[0]
	if (!e || !stepToward(g, e, i.loc)) return
	say(g, `${nameOf(e.code)} moves toward ${i.name}.`)
	const here = active(g).filter((x) => x.loc === e.loc && !captive(g, x))
	if (here.length && !e.exhausted) engage(g, e, prey(g, e, here))
}
function lightSpawn(g: Game, code: string, at: string, uid = g.uid++) {
	const e: Enemy = { uid, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at, keys: [] }
	g.enemies.push(e)
	say(g, `${nameOf(code)} spawns at ${lightName(loc(g, at)!)}.`)
	if (hasTrait(code, 'deep one')) lightIdol(g, at)
	engageAll(g)
	return e
}
/** Enemies cannot spawn at the Holding Cells: any Sunken Grotto instead. */
function spawnByCells(g: Game, i: Investigator, code: string, uid?: number) {
	const at = g.locs.filter((l) => GROTTOS.includes(l.code))
	if (at.length === 1) return void lightSpawn(g, code, at[0].id, uid)
	g.prompt = { kind: 'choose', inv: i.idx, title: `${nameOf(code)} cannot enter the Holding Cells: spawn it at which Sunken Grotto?`, options: at.map((l) => ({ ...locOpt(l), label: (card(l.code) as { sub?: string }).sub ?? nameOf(l.code) })), then: 'lightSpawnAt', data: { code, uid } }
}
function lightEnemyDrawn(g: Game, i: Investigator, code: string) {
	if (/^Surge\./.test(ENC[code]?.text ?? '')) lightSurge(g, i, code)
	if (loc(g, i.loc)?.code === LIGHT.cells) return spawnByCells(g, i, code)
	// aloof enemies spawn unengaged
	if (/\bAloof\b/.test(ENC[code]?.text ?? '')) return void lightSpawn(g, code, i.loc!)
	spawnEngaged(g, code, i)
	if (hasTrait(code, 'deep one')) lightIdol(g, i.loc)
}
function lightSurge(g: Game, i: Investigator, code: string) {
	if (g.light!.noSurge === code) return say(g, `${nameOf(code)} loses surge.`)
	say(g, `${nameOf(code)} surges.`)
	now(g, { k: 'surge', inv: i.idx })
}
function lightAfterEngage(g: Game, e: Enemy, i: Investigator) {
	if (e.code === LIGHT.nursemaid) now(g, { k: 'lightNursery', inv: i.idx })
	if (e.code === LIGHT.hatchling) now(g, { k: 'lightHatchAsk', inv: i.idx, enemy: e.uid })
}
function lightDefeated(g: Game, i: Investigator, e: Enemy) {
	if (e.code === LIGHT.hatchling) now(g, { k: 'lightLure', inv: i.idx, only: 'deep' })
	if (e.code === LIGHT.oceiros) saltOff(g)
}
/** Worth His Salt leaves with Oceiros (or is spent by his attack). */
function saltOff(g: Game) {
	for (const _ of g.light!.salt) g.encDiscard.push(LIGHT.salt)
	g.light!.salt = []
}
/** Oceiros leaves play some other way than by an investigator's hand: his keys stay on his location. */
function oceirosGone(g: Game): boolean {
	const e = g.enemies.find((x) => x.code === LIGHT.oceiros)
	if (!e) return false
	const l = loc(g, e.loc)
	if (l) for (const k of e.keys) (l.keys.push(k), l.hiddenKeys.push(k))
	if (l && e.keys.length) say(g, `His keys (${e.keys.join(', ')}) are left on ${lightName(l)}.`)
	g.enemies = g.enemies.filter((x) => x !== e)
	saltOff(g)
	return true
}

// ---------------------------------------------------------------- chaos tokens
function lightToken(g: Game, tok: string, i: Investigator, hard: boolean): { v: number; note: string; again?: boolean } | null {
	const wet = (loc(g, i.loc)?.flood ?? 0) > 0
	switch (tok) {
		case 'skull':
			return { v: hard ? -2 : -1, note: wet ? 'Your location is flooded: reveal another token.' : '', again: wet }
		case 'cultist':
			return { v: -2, note: `If you fail, the flood level of your location increases after this test${hard ? ' (if it cannot, take 1 horror)' : ''}.` }
		case 'tablet':
			return { v: -3, note: `If you fail and your location is flooded, take ${hard ? 2 : 1} damage.` }
		case 'elder_thing':
			return { v: -4, note: `${hard ? 'Move' : 'If you fail, move'} the nearest ${hard ? '' : 'ready '}unengaged enemy once toward you.` }
	}
	return null
}
function lightTokenAfter(g: Game, tok: string, success: boolean, hard: boolean, i: Investigator): Step[] {
	if (tok === 'elder_thing' && (hard || !success)) return [{ k: 'lightLure', inv: i.idx, only: hard ? 'any' : 'ready' }]
	if (success) return []
	if (tok === 'cultist') return [{ k: 'lightRise', inv: i.idx, hard }]
	if (tok === 'tablet' && (loc(g, i.loc)?.flood ?? 0) > 0) return [{ k: 'tokenDamage', inv: i.idx, dmg: hard ? 2 : 1 }]
	return []
}

// ---------------------------------------------------------------- encounter cards
function lightTreachery(g: Game, i: Investigator, code: string, surge: () => void): boolean {
	const f = g.light!
	const name = nameOf(code)
	const toThreat = (extra: Step[] = []) => ({ onFail: [...extra, { k: 'lightThreat', inv: i.idx, code }], onWin: [{ k: 'lightToss', code }] })
	switch (code) {
		case LIGHT.lullaby: {
			g.encDiscard.push(code)
			const deep = g.enemies.filter((e) => hasTrait(e.code, 'deep one'))
			if (!deep.length) return (surge(), true)
			const x = Math.max(...deep.map((e) => enemyStat(g, e, 'fight')))
			now(g, testStep(g, i, 'w', x, 'treachery', name, { onFail: [{ k: 'damage', inv: i.idx, dmg: 0, hor: 2, direct: false, src: name }] }))
			return true
		}
		case LIGHT.kiss:
			now(g, testStep(g, i, 'c', (loc(g, i.loc)?.flood ?? 0) > 0 ? 4 : 2, 'treachery', name, toThreat([{ k: 'damage', inv: i.idx, dmg: 1, hor: 0, direct: false, src: name }])))
			return true
		case LIGHT.totality:
			now(g, testStep(g, i, 'w', 3, 'treachery', name, toThreat()))
			return true
		case LIGHT.salt:
			if (g.enemies.some((e) => e.code === LIGHT.oceiros) || g.victory.includes(LIGHT.oceiros)) {
				f.salt.push(0)
				say(g, 'Worth His Salt is attached to Oceiros Marsh.')
			} else {
				g.encDiscard.push(code)
				say(g, 'Oceiros Marsh is nowhere to be found: Worth His Salt is discarded.')
			}
			return true
		case LIGHT.taken:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'a', 4, 'treachery', name, { onFail: [{ k: 'lightTaken', inv: i.idx }] }))
			return true
		case LIGHT.tidal: {
			g.encDiscard.push(code)
			const at = g.locs.filter((l) => active(g).some((x) => x.loc === l.id))
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Tidal Alignment (Peril): choose a location with an investigator — its flood level rises and each investigator there takes 1 damage', options: at.map(locOpt), then: 'lightTidal' }
			return true
		}
		case LIGHT.syzygy:
			g.encDiscard.push(code)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Syzygy (Peril): you must decide',
				options: [
					{ id: 'res', label: 'Each investigator loses 3 resources' },
					{ id: 'hor', label: 'Each investigator takes 2 horror' },
					{ id: 'doom', label: 'Place 1 doom on the current agenda (it may advance)' },
				],
				then: 'lightSyzygy',
			}
			return true
		case LIGHT.remains:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 3, 'treachery', name, { onFail: [{ k: 'lightRemains', inv: i.idx }] }))
			return true
		case LIGHT.frozen:
		case LIGHT.voices:
			now(g, { k: 'lightThreat', inv: i.idx, code })
			return true
		case ASSAULT:
			// in the Holding Cells no enemy can reach you: the search finds one, and it spawns at a Grotto
			if (loc(g, i.loc)?.code !== LIGHT.cells) return false
			g.encDiscard.push(code)
			for (const pile of [g.encDeck, g.encDiscard]) {
				const found = pile.find((x) => ENC[x]?.type === 'enemy' && hasTrait(x, 'deep one'))
				if (!found) continue
				take(pile, found)
				g.encDeck = shuffle(g.encDeck, rng(g))
				spawnByCells(g, i, found)
				break
			}
			return true
	}
	return false
}
/** Kiss of Brine: you cannot gain resources or draw cards. */
const brined = (g: Game, i: Investigator, what: string) => {
	if (!g.light || !i.threat.some((t) => t.code === LIGHT.kiss)) return false
	say(g, `Kiss of Brine: ${i.name} cannot ${what}.`)
	return true
}
function shed(g: Game, code: string, who = g.invs) {
	for (const i of who)
		for (const t of i.threat.filter((t) => t.code === code)) {
			i.threat = i.threat.filter((x) => x !== t)
			g.encDiscard.push(code)
			say(g, `${nameOf(code)} is discarded from ${i.name}'s threat area.`)
		}
}

// ---------------------------------------------------------------- agendas and acts
function lightNotice(g: Game, code: string, style: 'act' | 'agenda') {
	const a = ENC[code]
	say(g, `The ${style} advances: ${a.backName}.`)
	notice(g, { kind: 'notice', style, title: a.backName ?? a.name, code, back: true, text: a.back })
}
const intoDeck = (g: Game, code: string) => {
	const n = g.setAside.filter((c) => c === code).length
	if (!n) return
	g.setAside = g.setAside.filter((c) => c !== code)
	g.encDeck = shuffle([...g.encDeck, ...Array(n).fill(code)], rng(g))
}
/** Agendas 1 and 2 pass their doom on; doom elsewhere is swept away when an agenda runs out. */
function clearDoom(g: Game) {
	for (const e of g.enemies) e.doom = 0
	for (const l of g.locs) l.doom = 0
	for (const i of g.invs) for (const c of [...i.play, ...i.threat]) c.doom = 0
}
/** Act 1b / agenda 1b: Oceiros appears, his cards are shuffled in, the Lighthouse Basement opens below the Stairwell. */
function lightTwo(g: Game, ambush: boolean) {
	intoDeck(g, LIGHT.salt)
	addLoc(g, LIGHT.upper, ...LIGHT_AT[LIGHT.upper])
	g.act.stage = 2
	g.agenda.stage = 2
	take(g.setAside, LIGHT.oceiros)
	take(g.keysAside.up, 'blue')
	const lead = leader(g)
	const e: Enemy = { uid: g.uid++, code: LIGHT.oceiros, damage: 0, doom: 0, exhausted: !ambush, engaged: null, loc: ambush ? lead.loc : byCode(g, LIGHT.cottage)!.id, keys: ['blue'] }
	g.enemies.push(e)
	notice(g, { kind: 'notice', style: 'card', title: 'Oceiros Marsh', code: LIGHT.oceiros, text: card(LIGHT.oceiros).text })
	if (ambush) engage(g, e, lead)
}
/** Acts 2b and agenda 2b: the depths open — two more Grottos and three Tidal Tunnels on each row; Taken Captive joins the deck. */
function lightThree(g: Game) {
	for (const code of [LIGHT.lower, LIGHT.final]) addLoc(g, code, ...LIGHT_AT[code])
	for (const y of [2, 3, 4]) for (const x of [0, 1, 2]) addLoc(g, g.light!.tunnels.shift()!, x, y)
	intoDeck(g, LIGHT.taken)
	g.act.stage = 3
	g.agenda.stage = 3
}
/** The Lighthouse — Objective: spend the clues, as a group. */
function lightAct(g: Game) {
	if (!canAdvanceAct(g)) return
	let need = actClues(g)
	for (const i of [...active(g)].sort((a, b) => Number(b.idx === g.active) - Number(a.idx === g.active))) {
		const k = Math.min(need, i.clues)
		i.clues -= k
		need -= k
	}
	lightNotice(g, LIGHT.acts[0], 'act')
	lightTwo(g, false)
}
/** Finding the Path — Objective: an investigator enters the Lighthouse Basement. */
function lightPath(g: Game) {
	lightNotice(g, LIGHT.acts[1], 'act')
	if (oceirosGone(g)) g.victory.push(LIGHT.oceiros)
	lightThree(g)
}
function lightAgenda(g: Game) {
	const f = g.light!
	const stage = g.agenda.stage
	lightNotice(g, LIGHT.agendas[stage - 1], 'agenda')
	clearDoom(g)
	if (stage === 1) {
		for (const i of active(g)) i.clues = 0
		say(g, 'Each investigator loses their clues.')
		return lightTwo(g, true)
	}
	if (stage === 2) {
		for (const i of active(g)) capture(g, i)
		for (const i of active(g)) dropKeys(g, i, byCode(g, LIGHT.cells))
		if (oceirosGone(g)) g.setAside.push(LIGHT.oceiros)
		const base = byCode(g, LIGHT.upper)!
		lightThree(g)
		return revealLocation(g, base.id)
	}
	g.agenda.doom = 0
	if (stage === 3) {
		g.agenda.stage = 4
		const down = byCode(g, LIGHT.upper)!
		const gone = g.locs.filter((l) => hasTrait(l.code, 'falcon point'))
		const ids = gone.map((l) => l.id)
		for (const l of gone) if (l.revealed && !l.clues && ENC[l.code]?.victory) g.victory.push(l.code)
		for (const e of g.enemies) if (e.loc && ids.includes(e.loc)) e.loc = down.id
		const fell = active(g).filter((i) => i.loc && ids.includes(i.loc))
		for (const i of fell) i.loc = down.id
		g.locs = g.locs.filter((l) => !gone.includes(l))
		say(g, `The cellar door slams shut: the lighthouse is out of reach${fell.length ? `. ${fell.map((i) => i.name).join(' and ')} ${fell.length > 1 ? 'are' : 'is'} dragged down to the ${nameOf(down.code)}` : ''}.`)
		for (const i of fell) lightEntered(g, i, down)
		// Oceiros Marsh returns from wherever he is (even the victory display)
		if (g.setAside.includes(LIGHT.oceiros) || g.victory.includes(LIGHT.oceiros)) {
			take(g.setAside, LIGHT.oceiros)
			take(g.victory, LIGHT.oceiros)
			lightSpawn(g, LIGHT.oceiros, down.id)
		}
		return now(g, { k: 'lightTide', left: 4, done: [] })
	}
	// Full Tide: the water rises again; when nothing is left to flood, there is no air left (→R3)
	if (!g.locs.some((l) => l.flood < floodMax(l))) {
		say(g, 'The water reaches the ceiling of the caverns.')
		g.steps = []
		return later(g, { k: 'end', res: 'R3' })
	}
	f.used.push('fullTide')
	now(g, { k: 'lightTide', left: 4, done: [] })
}
/** Everyone is out of the scenario. Worshippers of the Deep: each undefeated investigator has resigned → R1 (someone by
 * the Moon Room) or R2; otherwise no resolution → R3 at agenda 4, else R4. */
function lightOutcome(g: Game) {
	const out = g.light!.out
	if (out.length && g.act.stage === 3) return out.some((o) => o.moon) ? 'R1' : 'R2'
	return !out.length && g.agenda.stage === 4 ? 'R3' : 'R4'
}
function lightOver(g: Game) {
	const res = lightOutcome(g)
	g.steps = []
	g.test = null
	if (res === 'R1' || res === 'R2') lightNotice(g, LIGHT.acts[2], 'act')
	later(g, { k: 'end', res })
}
function lightEnding(g: Game, res: string) {
	const f = g.light!
	const log: string[] = []
	if (res === 'R3') log.push('Each investigator is killed. The investigators lose the campaign.', '#lost_the_campaign')
	else {
		if (res === 'R1') for (const o of f.out.filter((o) => o.moon)) log.push(`${g.invs[o.inv].name} possesses a diving suit.`, `#possesses_a_diving_suit:${g.invs[o.inv].code}`)
		if (f.actKeys.includes('black')) log.push("The investigators possess a map of Y'ha-nthlei.", '#possess_a_map_of_yhanthlei')
		if (f.actKeys.includes('red')) log.push("The investigators possess the key to Y'ha-nthlei.", '#possess_the_key_to_yhanthlei')
	}
	g.over = {
		resolution: res, xp: 0, trauma: {}, log,
		chain: !f.out.length && res !== 'R1' && res !== 'R2' && !active(g).length ? ['no_resolution_defeated', res] : [res],
		// each Relic added to a hand may join a deck: by default that of whoever found it (the end screen can change it)
		adds: res === 'R3' ? [] : f.relics.map((r) => ({ ...r })),
	}
	return res
}

// ---------------------------------------------------------------- steps
function lightStep(g: Game, s: Step) {
	const f = g.light!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	const l = loc(g, i?.loc ?? null)
	const there = loc(g, s.choice ?? null)
	switch (s.k) {
		case 'lightTokenAsk': {
			const can = ['cultist', 'tablet', 'elder_thing'].filter((t) => g.bag.includes(t))
			if (!can.length) return
			g.prompt = { kind: 'choose', inv: leader(g).idx, title: 'Remove 1 token from the chaos bag for the rest of the campaign', options: can.map((t) => ({ id: t, label: t[0].toUpperCase() + t.slice(1).replace('_', ' ') })), then: 'lightTokenOff' }
			return
		}
		case 'lightTokenOff':
			take(g.bag, s.choice)
			f.removed.push(s.choice)
			return say(g, `1 ${s.choice.replace('_', ' ')} token is removed from the chaos bag for the rest of the campaign.`)
		case 'lightPeek':
			if (!there) return
			f.peeked.push(there.id)
			say(g, `${i!.name} sees what lies in that tunnel.`)
			return notice(g, { kind: 'notice', style: 'location', title: nameOf(there.code), code: there.code, text: card(there.code).text })
		case 'lightTry':
			return now(g, testStep(g, i!, s.choice as Skill, s.data.diff, 'other', s.data.verb === 'pump' ? 'Pump Room' : 'Holding Cells', { onWin: [{ k: s.data.verb === 'pump' ? 'lightPumpAsk' : 'lightFreeAsk', inv: i!.idx }] }))
		case 'lightFreeAsk': {
			const who = f.captured.filter((x) => !isOut(g.invs[x]))
			if (!who.length) return
			if (who.length === 1) return now(g, { k: 'lightFree', choice: String(who[0]) })
			g.prompt = { kind: 'choose', inv: i!.idx, title: 'Free which captive?', options: who.map((x) => ({ id: String(x), label: g.invs[x].name, code: g.invs[x].code })), then: 'lightFree' }
			return
		}
		case 'lightFree':
			f.captured = f.captured.filter((x) => x !== Number(s.choice))
			return say(g, `${g.invs[Number(s.choice)].name} is free!`)
		case 'lightPumpAsk': {
			const wet = g.locs.filter((x) => x.flood > 0)
			if (!wet.length) return say(g, 'The pumps rattle, but there is no water to move.')
			g.prompt = { kind: 'choose', inv: i!.idx, title: 'Pump Room: decrease the flood level of which location?', options: wet.map(locOpt), then: 'lightPumpDown', data: { by: g.test?.by ?? 0 } }
			return
		}
		case 'lightPumpDown': {
			if (!there) return
			drain(g, there)
			const to = g.locs.filter((x) => x !== there && x.flood < floodMax(x))
			if (!to.length) return
			const free = s.data.by >= 2
			g.prompt = { kind: 'choose', inv: i!.idx, title: `Pump Room: increase the flood level of which other location?${free ? ' (you succeeded by 2 or more: you may skip this)' : ''}`, options: to.map(locOpt), then: 'lightPumpUp', optional: free }
			return
		}
		case 'lightPumpUp':
			if (there) raiseFlood(g, there)
			return
		case 'lightSpawnAt':
			return void lightSpawn(g, s.data.code, s.choice, s.data.uid)
		case 'lightNursery':
			// Deep One Nursemaid: draw the top card of the encounter deck; that card loses surge
			if (!i || isOut(i)) return
			drawEncounter(g, i)
			f.noSurge = (g.steps[0]?.k === 'revealEnc' && g.steps[0].code) || null
			return
		case 'lightHatchAsk':
			if (!i || isOut(i) || !enemy(g, s.enemy)) return
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Deep One Hatchling: lose 1 action, or it attacks you', options: [{ id: 'lose', label: g.active === i.idx ? 'Lose 1 action' : turnOver(g, i) ? 'Lose 1 action (your turn is over: you have none left to lose)' : 'Lose 1 action on your next turn' }, { id: 'hit', label: 'It attacks you (1 horror)', code: LIGHT.hatchling }], then: 'lightHatch', data: s.enemy }
			return
		case 'lightHatch':
			if (s.choice === 'hit') return now(g, { k: 'attack', enemy: s.data, inv: i!.idx, exhaust: false, force: true })
			return loseAction(g, i!, f.lose)
		case 'lightLure':
			if (!i || isOut(i)) return
			return lure(g, i, (e) => (s.only === 'any' || !e.exhausted) && (s.only !== 'deep' || hasTrait(e.code, 'deep one')))
		case 'lightRise':
			if (l && !raiseFlood(g, l) && s.hard) now(g, { k: 'tokenDamage', inv: i!.idx, hor: 1 })
			return
		case 'lightThreat':
			if (!i || isOut(i)) return
			i.threat.push(threatCard(g, s.code, i.idx))
			return say(g, `${nameOf(s.code)} is put into play in ${i.name}'s threat area.`)
		case 'lightToss':
			return void g.encDiscard.push(s.code)
		case 'lightRemains':
			return now(g, { k: 'damage', inv: i!.idx, dmg: 0, hor: g.test?.by ?? 1, direct: false, src: 'Rotting Remains' })
		case 'lightTaken':
			if (!i || isOut(i)) return
			capture(g, i)
			dropKeys(g, i, byCode(g, LIGHT.cells))
			return captureCheck(g)
		case 'lightSeized': {
			// Oceiros Marsh, after he attacks you during the enemy phase: you are captured, your keys go on him
			const e = enemy(g, s.enemy)
			if (!i || isOut(i)) return
			if (e && i.keys.length) {
				say(g, `Oceiros Marsh takes ${i.name}'s keys (${i.keys.join(', ')}).`)
				e.keys.push(...i.keys)
				i.keys = []
			}
			capture(g, i)
			return captureCheck(g)
		}
		case 'lightKeysAsk': {
			const e = enemy(g, s.enemy)
			if (!i || !e?.keys.length || s.n < 1) return
			if (e.keys.length <= s.n) {
				say(g, `${i.name} snatches ${e.keys.length > 1 ? 'keys' : 'a key'} from Oceiros Marsh: ${e.keys.join(', ')}.`)
				i.keys.push(...e.keys)
				e.keys = []
				return
			}
			g.prompt = { kind: 'choose', inv: i.idx, title: `Take a key from Oceiros Marsh (${s.n} to take)`, options: e.keys.map((k) => ({ id: k, label: `Take the ${k} key` })), then: 'lightKey', data: { enemy: e.uid, n: s.n } }
			return
		}
		case 'lightKey': {
			const e = enemy(g, s.data.enemy)
			if (!i || !e?.keys.includes(s.choice)) return
			take(e.keys, s.choice)
			i.keys.push(s.choice)
			say(g, `${i.name} takes the ${s.choice} key from Oceiros Marsh.`)
			return now(g, { k: 'lightKeysAsk', inv: i.idx, enemy: e.uid, n: s.data.n - 1 })
		}
		case 'lightTidal':
			if (!there) return
			if (!raiseFlood(g, there)) now(g, { k: 'lightSurge', inv: i!.idx })
			return now(g, ...active(g).filter((x) => x.loc === there.id).map((x) => ({ k: 'damage', inv: x.idx, dmg: 1, hor: 0, direct: false, src: 'Tidal Alignment' })))
		case 'lightSurge':
			return lightSurge(g, i!, LIGHT.tidal)
		case 'lightSyzygy':
			say(g, `Syzygy: ${({ res: 'each investigator loses 3 resources', hor: 'each investigator takes 2 horror', doom: '1 doom on the agenda' } as Record<string, string>)[s.choice]}.`)
			if (s.choice === 'res') for (const x of active(g)) x.resources = Math.max(0, x.resources - 3)
			else if (s.choice === 'hor') now(g, ...active(g).map((x) => ({ k: 'damage', inv: x.idx, dmg: 0, hor: 2, direct: false, src: 'Syzygy' })))
			else {
				g.agenda.doom++
				now(g, { k: 'checkDoom' })
			}
			return
		case 'lightInvEnds':
			// Worshippers of the Deep, Forced: at a fully flooded location, take 3 damage or go down
			if (g.act.stage !== 3) return
			return now(g, ...rotate(g).map((x) => ({ k: 'lightSinkAsk', inv: x.idx })))
		case 'lightSinkAsk': {
			if (!i || isOut(i) || !l || l.flood < 2) return
			const below = locAt(g, l.x, l.y + 1)
			const hurt = { k: 'damage', inv: i.idx, dmg: 3, hor: 0, direct: false, src: 'Worshippers of the Deep' }
			if (!below) {
				say(g, `There is nowhere deeper to go: the water closes over ${i.name}.`)
				return now(g, hurt)
			}
			g.prompt = { kind: 'choose', inv: i.idx, title: `${lightName(l)} is fully flooded: ${i.name} must choose`, options: [{ id: 'hurt', label: 'Hold your breath: take 3 damage' }, { id: 'down', label: `Let the current take you down to ${spot(below)}`, code: below.code, back: !below.revealed }], then: 'lightSink', data: below.id }
			return
		}
		case 'lightSink':
			if (s.choice === 'down') return moveTo(g, i!, s.data)
			return now(g, { k: 'damage', inv: i!.idx, dmg: 3, hor: 0, direct: false, src: 'Worshippers of the Deep' })
		case 'lightEnemyEnds':
			return shed(g, LIGHT.kiss)
		case 'lightRoundEnds':
			return shed(g, LIGHT.voices)
		case 'lightTide': {
			// the bottommost locations whose flood level can be increased, each of them once; the lead picks within a row
			const can = g.locs.filter((x) => x.code !== LIGHT.cells && x.flood < floodMax(x) && !s.done.includes(x.id))
			if (!can.length || s.left < 1) {
				for (const id of s.done as string[]) raiseFlood(g, loc(g, id)!)
				return
			}
			const y = Math.max(...can.map((x) => x.y))
			const row = can.filter((x) => x.y === y)
			if (row.length <= s.left) return now(g, { k: 'lightTide', left: s.left - row.length, done: [...s.done, ...row.map((x) => x.id)] })
			g.prompt = { kind: 'choose', inv: leader(g).idx, title: `The tide rises: which location of this row floods? (${s.left} more)`, options: row.map(locOpt), then: 'lightTidePick', data: { left: s.left, done: s.done } }
			return
		}
		case 'lightTidePick':
			return now(g, { k: 'lightTide', left: s.data.left - 1, done: [...s.data.done, s.choice] })
	}
}

// ================================================================ The Lair of Dagon (The Innsmouth Conspiracy, Scenario VII)
// The masonic hall of the Esoteric Order of Dagon, one week earlier. Act 1: the hall — Grand Entryway, two halls on each
// floor behind Foul Corridors, and the locked third floor; find the purple key and open the way down. Act 2: only the
// Entryway is left, with the seven Tidal Tunnels around it; find the Doorway to the Depths and the green key. Act 3: the
// Lair, where Dagon sleeps; put 3 clues per investigator on the act before he wakes. Keys are spent onto the scenario card
// (each makes the skulls worse) and nearly everything adds curse tokens to the bag.
export const LAIR = {
	scenario: '07274',
	agenda1: { v1: '07275', v2: '07276' },
	agenda2: { v1: '07277', v2: '07278' },
	agenda3: '07279',
	acts: ['07280', '07281', '07282'],
	entryway: '07283',
	blood: '07284',
	deep: '07285',
	foul: '07286',
	loyalty: '07287',
	rebirth: '07288',
	silence: '07289',
	doorway: '07290',
	lair: '07291',
	/** Deep in Slumber / Awakened and Enraged */
	dagon: '07292a',
	awake: '07292b',
	apostle: '07293',
	cerenerian: '07294',
	oaths: '07295',
	gathering: '07296',
	ritual: '07297',
	heralds: '07298',
	barrier: '07299',
	statue: '07300',
	blessed: '07300b',
	acolyte: '01169',
	wizard: '01170',
	chanting: '01171',
	locked: '01174',
	tidal: '07100',
	syzygy: '07101',
}
export const isLair = (g: Game) => g.scenario === 'the_lair_of_dagon'
const LAIR_SETS = ['the_lair_of_dagon', 'agents_of_dagon', 'pentagram', 'locked_doors']
/** The hall as in the guide: the third floor on top, the Grand Entryway at the bottom. The pairs of halls are shuffled. */
const LAIR_ENTRY: [number, number] = [1, 2]
const LAIR_FIRST: [number, number][] = [[0, 2], [2, 2]]
const LAIR_SECOND: [number, number][] = [[0, 1], [2, 1]]
/** The seven caves around the Grand Entryway (each connects to it, none to another). */
export const LAIR_CAVES: [number, number][] = [[0, 1], [1, 1], [2, 1], [0, 2], [2, 2], [0, 3], [2, 3]]
/** The connections printed on the cards (both sides agree); "Grand Entryway is connected to each Cave" is text. */
export const LAIR_LINKS: [string, string][] = [
	[LAIR.entryway, LAIR.blood],
	[LAIR.entryway, LAIR.deep],
	[LAIR.entryway, LAIR.foul],
	[LAIR.foul, LAIR.loyalty],
	[LAIR.foul, LAIR.rebirth],
	[LAIR.foul, LAIR.silence],
	[LAIR.doorway, LAIR.lair],
]
/** The crests four abilities ask for ("the blue, red, white, or yellow key"). */
const CRESTS: Key[] = ['blue', 'red', 'white', 'yellow']
const MAX_CURSE = 10
export const inBag = (g: Game, tok: string) => g.bag.filter((t) => t === tok).length
/** Add curse or bless tokens to the chaos bag (never more than 10 of a kind); returns how many went in. */
function addTokens(g: Game, tok: 'curse' | 'bless', n: number) {
	const k = Math.max(0, Math.min(n, MAX_CURSE - inBag(g, tok)))
	for (let x = 0; x < k; x++) g.bag.push(tok)
	if (k) say(g, `${k} ${tok} token${k > 1 ? 's are' : ' is'} added to the chaos bag (${inBag(g, tok)} in it).`)
	return k
}
function dropTokens(g: Game, tok: 'curse' | 'bless', n: number) {
	const k = Math.min(n, inBag(g, tok))
	for (let x = 0; x < k; x++) take(g.bag, tok)
	if (k) say(g, `${k} ${tok} token${k > 1 ? 's leave' : ' leaves'} the chaos bag (${inBag(g, tok)} left).`)
	return k
}
/** Has an investigator remembered this ("unlocked the third floor", "…the entrance to the caves", "…the final depths")? */
export const lairKnows = (g: Game, what: 'third' | 'caves' | 'depths') => !!g.lair?.unlocked.includes(what)
/** How many resources wake Dagon. */
export const dagonWakesAt = (g: Game) => players(g) + 2
export const slumbering = (e: Enemy) => e.code === LAIR.dagon || e.code === MAEL.dagon || e.code === MAEL.hydra
const caveLoc = (l: Location) => hasTrait(l.code, 'cave')

function lairConnected(g: Game, l: Location): string[] {
	return g.locs
		.filter((o) => o !== l && ((l.code === LAIR.entryway && caveLoc(o)) || (o.code === LAIR.entryway && caveLoc(l)) || LAIR_LINKS.some(([a, b]) => (a === l.code && b === o.code) || (b === l.code && a === o.code))))
		.map((o) => o.id)
}
/** May this investigator move there? A ready Stone Barrier keeps everyone in; the Third Floor Hall is locked. */
export function lairOpen(g: Game, i: Investigator, to: string) {
	const f = g.lair!
	if (f.attached.some((a) => a.code === LAIR.barrier && a.loc === i.loc && !a.exhausted)) return false
	const t = loc(g, to)
	return !(t?.code === LAIR.silence && !t.revealed && !lairKnows(g, 'third'))
}
function lairHp(g: Game, e: Enemy) {
	const base = (card(e.code) as { hp?: number }).hp ?? 1
	if (e.code === LAIR.awake) return base + 6 * players(g)
	// the acts: each Suspect enemy gets +1 health per investigator; so does the Apostle
	return base + (e.code === LAIR.apostle || isSuspect(e.code) ? players(g) : 0)
}

function setupLair(g: Game, s: Setup) {
	const flags = s.tic?.flags ?? []
	const memories = [...(s.tic?.memories ?? [])]
	const together = memories.includes('a decision to stick together')
	const guard = memories.includes('a jailbreak') ? SUSPECT_BY_KEY[flags.find((x) => x.startsWith('kidnapper:'))?.slice(10) ?? ''] : undefined
	const f: LairState = {
		agenda1: memories.includes('an encounter with a secret cult') ? 'v1' : 'v2',
		agenda2: together ? 'v1' : 'v2',
		unlocked: [],
		spent: [],
		attached: [],
		dagon: 0,
		massive: [],
		guard: guard ?? null,
		dawsonAlly: together,
		how: null,
		teachings: flags.filter((x) => x.startsWith('teachings:')).map((x) => x.slice(10)),
		notes: [],
		memories,
		flags: [...flags],
	}
	g.lair = f
	for (const t of s.tic?.added ?? []) g.bag.push(t)
	// Investigator setup: Elina Harper sits this one out; Teachings of the Order is permanent (it starts in play)
	for (const i of g.invs) {
		i.deck = i.deck.filter((c) => c.code !== ELINA.harper)
		for (const c of i.deck.filter((c) => c.code === DEEP.teachings)) i.play.push(inPlay(g, c, i.idx))
		i.deck = i.deck.filter((c) => c.code !== DEEP.teachings)
	}
	g.keysAside = { up: ['black', 'blue', 'green', 'purple', 'red'], down: shuffle<Key>(['white', 'yellow'], rng(g)) }
	const entry = addLoc(g, LAIR.entryway, ...LAIR_ENTRY)
	shuffle([LAIR.blood, LAIR.deep], rng(g)).forEach((c, k) => addLoc(g, c, ...LAIR_FIRST[k]))
	addLoc(g, LAIR.foul, 1, 1)
	shuffle([LAIR.loyalty, LAIR.rebirth], rng(g)).forEach((c, k) => addLoc(g, c, ...LAIR_SECOND[k]))
	addLoc(g, LAIR.silence, 1, 0)
	for (const i of g.invs) i.loc = entry.id
	g.setAside = [LAIR.syzygy, LAIR.syzygy, LAIR.tidal, LAIR.tidal, LAIR.apostle, LAIR.dagon, LAIR.statue, ELINA.dawson]
	const enc: string[] = []
	for (const c of Object.values(ENC)) {
		if (!LAIR_SETS.includes(c.set) || !['enemy', 'treachery'].includes(c.type) || [LAIR.apostle, LAIR.dagon, LAIR.awake].includes(c.code)) continue
		for (let k = 0; k < c.qty; k++) enc.push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	g.invs.forEach((i, k) => {
		i.damage = s.trauma?.[k]?.physical ?? 0
		i.horror = s.trauma?.[k]?.mental ?? 0
		drawOpening(g, i)
	})
	say(g, 'Thursday, September 15, 1927. One week earlier: the masonic hall of the Esoteric Order of Dagon.')
	const n = memories.length
	say(g, `${n} ${n === 1 ? 'memory' : 'memories'} recovered:`)
	if (n <= 4) addTokens(g, 'bless', 5)
	else addTokens(g, 'curse', n <= 7 ? 2 : 5)
	g.steps = []
	if (together) later(g, { k: 'lairDawsonAsk' })
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'revealLoc', loc: entry.id }, { k: 'phase', p: 'investigation' })
}

// ---------------------------------------------------------------- locations
function lairRevealed(g: Game, l: Location, who?: number) {
	switch (l.code) {
		case LAIR.blood:
			return keyOut(g, l, 'red')
		case LAIR.silence:
			return keyOut(g, l, 'purple')
		case LAIR.deep:
		case PIT.undergroundRiver:
			raiseFlood(g, l)
			return
		case PIT.underwaterCavern:
			return setFlood(g, l, 2)
		case PIT.tidalPool:
			return placeKeyFacedown(g, l)
		case LAIR.rebirth:
			// the investigator who revealed it draws the set-aside Apostle of Dagon
			if (!g.setAside.includes(LAIR.apostle)) return
			take(g.setAside, LAIR.apostle)
			return now(g, { k: 'revealEnc', inv: who ?? leader(g).idx, code: LAIR.apostle })
		case LAIR.doorway: {
			// the green key goes on the location with the most clues
			const most = Math.max(...g.locs.map((x) => x.clues))
			const at = g.locs.filter((x) => x.clues === most)
			if (at.length === 1) return keyOut(g, at[0], 'green')
			return now(g, { k: 'lairAsk', p: { kind: 'choose', inv: leader(g).idx, title: 'Doorway to the Depths: the green key goes on the location with the most clues. Which one?', options: at.map(locOpt), then: 'lairGreen' } })
		}
	}
}
function lairEntered(g: Game, i: Investigator, l: Location) {
	if (g.act.stage === 1 && l.code === LAIR.entryway) now(g, { k: 'lairCheck' })
	if (l.code === LAIR.lair) now(g, { k: 'lairDread', inv: i.idx })
}
const crests = (i: Investigator) => i.keys.filter((k) => CRESTS.includes(k))
const statueOf = (i: Investigator) => i.play.find((c) => c.code === LAIR.statue || c.code === LAIR.blessed)
const humanoidsAt = (g: Game, id: string | null) => g.enemies.filter((e) => e.loc === id && !slumbering(e) && hasTrait(e.code, 'humanoid'))
const obstacles = (g: Game, id: string) => g.lair!.attached.filter((a) => a.loc === id)

function lairLocAbilities(g: Game, i: Investigator, l: Location): ReturnType<typeof locAbilities> {
	const f = g.lair!
	const out: ReturnType<typeof locAbilities> = []
	const price = 3 * players(g)
	const holds = (k: Key) => active(g).some((x) => x.loc === l.id && x.keys.includes(k))
	if (takeableKeys(g, i)) out.push({ what: 'keys', label: 'Take the key' + (l.keys.length > 1 ? 's' : ''), action: false })
	if (l.code === LAIR.entryway && !lairKnows(g, 'caves') && holds('purple') && cluesAt(g, l.id) >= price) out.push({ what: 'caves', label: `Spend the purple key and ${price} clues, as a group: unlock the entrance to the caves`, action: true })
	if (l.code === LAIR.deep && i.keys.includes('red')) out.push({ what: 'statue', label: 'Spend the red key: set the crest of blood into the altar and take the Y’ha-nthlei Statue', action: true, code: LAIR.statue })
	if (l.code === LAIR.foul && !lairKnows(g, 'third') && i.keys.includes('black')) out.push({ what: 'third', label: 'Spend the black key: unlock the third floor', action: true })
	if (l.code === LAIR.loyalty && crests(i).length) out.push({ what: 'loyalty', label: 'Spend the blue, red, white or yellow key: choose 3 boons', action: false })
	if (l.code === LAIR.doorway && !lairKnows(g, 'depths') && holds('green') && cluesAt(g, l.id) >= price) out.push({ what: 'depths', label: `Spend the green key and ${price} clues, as a group: unlock the final depths`, action: true })
	if (l.code === LAIR.lair && g.act.stage === 3 && i.clues) out.push({ what: 'ritual', label: 'Disrupt the ritual: test Willpower or Agility (3) to place 1 of your clues on the act', action: true })
	if (f.dagon > 0 && i.keys.length && g.enemies.some((e) => slumbering(e) && e.loc === l.id)) out.push({ what: 'calm', label: 'Spend 1 key: remove 1 resource from Dagon', action: true, code: LAIR.dagon })
	if (l.code === PIT.underwaterCavern && caverns(g, i, l).length) out.push({ what: 'cavern', label: 'Swim to a flooded cave', action: true })
	for (const a of obstacles(g, l.id)) {
		if (a.code === LAIR.locked) out.push({ what: `locked:${a.uid}`, label: 'Locked Door: test Combat or Agility (4) to discard it', action: true, code: a.code })
		else if (!a.exhausted) out.push({ what: `barrier:${a.uid}`, label: 'Stone Barrier: test Agility (1), Combat (2) or Intellect (3) to exhaust it', action: true, code: a.code })
	}
	if (obstacles(g, l.id).length && crests(i).length) out.push({ what: 'clear', label: 'Spend the blue, red, white or yellow key: discard each Obstacle attached here', action: false })
	const st = statueOf(i)
	if (st && !st.exhausted) {
		const cursed = st.code === LAIR.statue
		if (humanoidsAt(g, l.id).length && (!cursed || inBag(g, 'curse') <= MAX_CURSE - 2)) out.push({ what: 'strike', label: `Y’ha-nthlei Statue: exhaust it${cursed ? ' and add 2 curse tokens' : ''} to deal 1 damage to a Humanoid enemy here`, action: false, code: st.code })
		if (!cursed && inBag(g, 'curse')) out.push({ what: 'purify', label: 'Y’ha-nthlei Statue: exhaust it to replace 2 curse tokens in the bag with bless tokens', action: false, code: st.code })
	}
	if (st?.code === LAIR.statue && crests(i).length) out.push({ what: 'turn', label: 'Spend the blue, white, red or yellow key: ready the Y’ha-nthlei Statue and flip it to its Blessed side', action: true, code: LAIR.blessed })
	out.push(...giveKeys(g, i, l))
	if (i.play.some((c) => c.code === DEEP.teachings && !c.exhausted) && TEACHINGS.some((t) => !f.teachings.includes(t.id))) out.push({ what: 'teachings', label: 'Teachings of the Order: exhaust it for an effect not yet chosen this campaign', action: false, code: DEEP.teachings })
	if (i.play.some((c) => c.code === REEF.mantle && !c.exhausted) && l.flood > 0 && flooded(g, i, l).length) out.push({ what: 'mantle', label: 'Awakened Mantle: exhaust it to move to a connecting flooded location', action: false, code: REEF.mantle })
	if (l.code === LAIR.entryway) out.push({ what: 'resign', label: 'Resign: you’ve had enough of this place', action: true })
	return out
}
function spendKey(g: Game, i: Investigator, k: Key) {
	take(i.keys, k)
	g.lair!.spent.push(k)
	say(g, `${i.name} spends the ${k} key (${g.lair!.spent.length} on the scenario card).`)
}
/** Spend one of these keys (asking which, if there is a choice), then go on with `next`. */
function lairPay(g: Game, i: Investigator, keys: Key[], next: string, title: string) {
	if (keys.length === 1) return now(g, { k: 'lairPaid', inv: i.idx, choice: keys[0], data: { next } })
	g.prompt = { kind: 'choose', inv: i.idx, title: `${title}: spend which key?`, options: keys.map((k) => ({ id: k, label: `The ${k} key` })), then: 'lairPaid', data: { next } }
}
/** Abilities The Lair of Dagon and Into the Maelstrom share: passing keys, Teachings of the Order, the caverns, the Mantle. */
function delveAbility(g: Game, i: Investigator, l: Location, verb: string) {
	switch (verb) {
		case 'give':
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Give which keys to whom?',
				options: active(g).filter((x) => x !== i && x.loc === l.id).flatMap((x) => [...(i.keys.length > 1 ? [{ id: `${x.idx}:all`, label: `All ${i.keys.length} keys to ${x.name}` }] : []), ...i.keys.map((k) => ({ id: `${x.idx}:${k}`, label: `The ${k} key to ${x.name}` }))]),
				then: 'lairGive',
			}
			return
		case 'teachings':
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Teachings of the Order: choose an effect you have not yet chosen this campaign',
				options: TEACHINGS.map((t) => ({ id: t.id, label: t.label, disabled: (g.lair ?? g.mael)!.teachings.includes(t.id), code: DEEP.teachings })), then: 'lairTeachings', optional: true,
			}
			return
		case 'cavern':
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Underwater Cavern: swim to which flooded cave?', options: caverns(g, i, l).map(locOpt), then: 'pickMove' }
			return
		case 'mantle': {
			const c = i.play.find((c) => c.code === REEF.mantle && !c.exhausted)
			if (!c) return
			c.exhausted = true
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Awakened Mantle: move to which connecting flooded location?', options: flooded(g, i, l).map(locOpt), then: 'pickMove' }
			return
		}
	}
}
function lairLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const f = g.lair!
	const [verb, arg] = what.split(':')
	const group = (k: Key) => {
		const holder = [i, ...active(g).filter((x) => x !== i && x.loc === l.id)].find((x) => x.keys.includes(k))!
		spendKey(g, holder, k)
		gearSpend(g, l.id, 3 * players(g), i.idx)
	}
	switch (verb) {
		case 'keys':
			return takeKeys(g, i, l)
		case 'caves':
			group('purple')
			f.unlocked.push('caves')
			say(g, 'The entrance to the caves is unlocked. Gather at the Grand Entryway.')
			return now(g, { k: 'lairCheck' })
		case 'depths':
			group('green')
			f.unlocked.push('depths')
			say(g, 'The final depths are unlocked.')
			return now(g, { k: 'lairCheck' })
		case 'third':
			spendKey(g, i, 'black')
			f.unlocked.push('third')
			return say(g, 'The third floor is unlocked.')
		case 'statue': {
			spendKey(g, i, 'red')
			take(g.setAside, LAIR.statue)
			i.play.push(inPlay(g, { uid: g.uid++, code: LAIR.statue }, i.idx))
			say(g, `The crest fits the altar with a click: ${i.name} takes the Y’ha-nthlei Statue.`)
			return notice(g, { kind: 'notice', style: 'card', title: 'Y’ha-nthlei Statue', code: LAIR.statue, text: card(LAIR.statue).text })
		}
		case 'loyalty':
			return lairPay(g, i, crests(i), 'loyalty', 'Hall of Loyalty')
		case 'clear':
			return lairPay(g, i, crests(i), 'clear', 'Clear the way')
		case 'turn':
			return lairPay(g, i, crests(i), 'turn', 'Y’ha-nthlei Statue')
		case 'calm':
			return lairPay(g, i, [...i.keys], 'calm', 'Dagon stirs')
		case 'ritual':
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Disrupt the ritual: which skill?', options: (['w', 'a'] as Skill[]).map((x) => ({ id: x, label: `${SKILL_NAME[x]} (${skillValue(g, i, x)}) vs 3` })), then: 'lairTry', data: { diff: { w: 3, a: 3 }, label: 'Lair of Dagon', won: { k: 'lairPlace', inv: i.idx } } }
			return
		case 'locked':
		case 'barrier': {
			const diff: Partial<Record<Skill, number>> = verb === 'locked' ? { c: 4, a: 4 } : { a: 1, c: 2, i: 3 }
			const name = verb === 'locked' ? 'Locked Door' : 'Stone Barrier'
			g.prompt = { kind: 'choose', inv: i.idx, title: `${name}: which skill?`, options: (Object.keys(diff) as Skill[]).map((x) => ({ id: x, label: `${SKILL_NAME[x]} (${skillValue(g, i, x)}) vs ${diff[x]}` })), then: 'lairTry', data: { diff, label: name, won: { k: verb === 'locked' ? 'lairUnlock' : 'lairPush', uid: Number(arg) } } }
			return
		}
		case 'strike': {
			const st = statueOf(i)
			if (!st) return
			st.exhausted = true
			if (st.code === LAIR.statue) addTokens(g, 'curse', 2)
			const at = humanoidsAt(g, l.id)
			if (at.length === 1) return now(g, { k: 'hitEnemy', inv: i.idx, enemy: at[0].uid, n: 1, src: st.code })
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Y’ha-nthlei Statue: deal 1 damage to which Humanoid enemy?', options: at.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })), then: 'lairStrike', data: st.code }
			return
		}
		case 'purify': {
			const st = statueOf(i)
			if (!st) return
			st.exhausted = true
			addTokens(g, 'bless', dropTokens(g, 'curse', 2))
			return
		}
		case 'give':
		case 'teachings':
		case 'cavern':
		case 'mantle':
			return delveAbility(g, i, l, verb)
		case 'resign':
			i.resigned = true
			for (const k of i.keys) (l.keys.push(k), l.hiddenKeys.push(k))
			i.keys = []
			l.clues += i.clues
			i.clues = 0
			for (const e of g.enemies) if (e.engaged === i.idx) e.engaged = null
			say(g, `${i.name} slips out of the front doors (resigned).`)
			if (!active(g).length) {
				g.steps = []
				return later(g, { k: 'end', res: 'no_resolution' })
			}
			engageAll(g)
			return now(g, { k: 'endTurn', inv: i.idx }, { k: 'lairCheck' })
	}
}

// ---------------------------------------------------------------- enemies
/** An empty location has no investigators and no enemies. */
const emptyLocs = (g: Game) => g.locs.filter((l) => !active(g).some((i) => i.loc === l.id) && !g.enemies.some((e) => e.loc === l.id))
function lairSpawn(g: Game, code: string, at: string, exhausted = false) {
	const e: Enemy = { uid: g.uid++, code, damage: 0, doom: code === LAIR.acolyte ? 1 : 0, exhausted, engaged: null, loc: at, keys: [] }
	g.enemies.push(e)
	say(g, `${nameOf(code)} ${code === LAIR.dagon ? 'sleeps' : 'spawns'} at ${lightName(loc(g, at)!)}${e.doom ? ' with 1 doom' : ''}.`)
	engageAll(g)
	return e
}
function lairEnemyDrawn(g: Game, i: Investigator, code: string) {
	if (/Spawn<\/b> - Any empty location/.test(ENC[code]?.text ?? '')) {
		const at = emptyLocs(g)
		if (!at.length) {
			g.encDiscard.push(code)
			return say(g, `There is no empty location: ${nameOf(code)} is discarded.`)
		}
		if (at.length === 1) return void lairSpawn(g, code, at[0].id)
		g.prompt = { kind: 'choose', inv: i.idx, title: `${nameOf(code)} spawns at any empty location: choose one`, options: at.map(locOpt), then: 'lairSpawnAt', data: { code } }
		return
	}
	spawnEngaged(g, code, i)
	if (code === LAIR.apostle && g.keysAside.up.includes('black')) {
		take(g.keysAside.up, 'black')
		g.enemies.at(-1)!.keys.push('black')
		say(g, 'The Apostle of Dagon wears the black key.')
	}
	if (hasTrait(code, 'deep one')) lightIdol(g, i.loc)
}
/** Dagon (Deep in Slumber) turns over: Awakened and Enraged. */
function dagonWakes(g: Game, e: Enemy) {
	e.code = LAIR.awake
	e.damage = 0
	e.exhausted = false
	g.lair!.dagon = 0
	say(g, 'DAGON AWAKENS.')
	notice(g, { kind: 'notice', style: 'card', title: 'Dagon', code: LAIR.awake, text: card(LAIR.awake).text })
}

// ---------------------------------------------------------------- chaos tokens
function lairToken(g: Game, tok: string, i: Investigator, hard: boolean): { v: number; note: string; again?: boolean } | null {
	const n = g.lair!.spent.length
	switch (tok) {
		case 'skull':
			return { v: -(hard ? 2 : 1) * n, note: `${n} spent key${n === 1 ? '' : 's'} on the scenario card.` }
		case 'cultist':
			return { v: hard ? -2 : 0, note: 'Reveal another token: a curse token during this test makes you fail automatically.', again: true }
		case 'tablet':
			return { v: -3, note: hard ? 'Place each key you control on your location and take 1 damage.' : i.keys.length ? 'If you fail, place each key you control on your location.' : '' }
		case 'elder_thing':
			return { v: -4, note: hard ? 'Add 2 curse tokens to the chaos bag.' : 'If you fail, add 1 curse token to the chaos bag.' }
	}
	return null
}
function lairTokenAfter(tok: string, success: boolean, hard: boolean, i: Investigator): Step[] {
	if (!hard && success) return []
	if (tok === 'tablet') return [{ k: 'lairDrop', inv: i.idx }, ...(hard ? [{ k: 'tokenDamage', inv: i.idx, dmg: 1 }] : [])]
	if (tok === 'elder_thing') return [{ k: 'lairCurse', n: hard ? 2 : 1 }]
	return []
}
/** What failing a test sets off where you stand: the Halls of Blood and Silence, and Dagon. */
function lairFailed(g: Game, t: SkillTest): Step[] {
	const i = g.invs[t.inv]
	const l = loc(g, i.loc)
	if (!l?.revealed) return []
	const out: Step[] = []
	if (l.code === LAIR.silence) out.push({ k: 'lairCurse', n: 1 })
	if (l.code === LAIR.blood && t.kind === 'investigate') out.push({ k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Hall of Blood' })
	const d = g.enemies.find((e) => (e.code === LAIR.dagon || e.code === LAIR.awake) && e.loc === l.id)
	if (d) out.push({ k: slumbering(d) ? 'lairStir' : 'lairWrath', inv: i.idx, enemy: d.uid })
	return out
}
const cursedTest = (g: Game) => !!g.test?.seen?.includes('curse')

// ---------------------------------------------------------------- encounter cards
function lairTreachery(g: Game, i: Investigator, code: string, surge: () => void): boolean {
	const f = g.lair!
	const name = nameOf(code)
	switch (code) {
		case LAIR.oaths: {
			g.encDiscard.push(code)
			const tests: [Skill, number][] = ([['a', 3], ['c', 2], ['i', 2]] as [Skill, number][]).slice(0, g.act.stage)
			now(g, ...tests.map(([s, d]) => ({ k: 'lairOath', inv: i.idx, skill: s, diff: d })))
			return true
		}
		case LAIR.gathering:
			g.encDiscard.push(code)
			addTokens(g, 'curse', 1)
			now(g, testStep(g, i, 'w', 4, 'treachery', name, { onFail: [{ k: 'lairGather', inv: i.idx }] }))
			return true
		case LAIR.ritual:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 4, 'treachery', name, { onFail: [{ k: 'lairEsoteric', inv: i.idx }] }))
			return true
		case LAIR.heralds:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', (loc(g, i.loc)?.flood ?? 0) > 0 ? 5 : 3, 'treachery', name, { onFail: [{ k: 'lairHeralds', inv: i.idx }] }))
			return true
		case LAIR.barrier:
		case LAIR.locked: {
			let at = g.locs.filter((l) => !f.attached.some((a) => a.code === code && a.loc === l.id))
			if (code === LAIR.locked) {
				const most = Math.max(...at.map((l) => l.clues))
				at = at.filter((l) => l.clues === most)
			} else {
				const d = distances(g, i.loc!)
				const near = Math.min(...at.map((l) => d[l.id] ?? 99))
				at = at.filter((l) => (d[l.id] ?? 99) === near)
			}
			if (!at.length) {
				g.encDiscard.push(code)
				return true
			}
			if (at.length === 1) now(g, { k: 'lairAttach', inv: i.idx, choice: at[0].id, data: code })
			else g.prompt = { kind: 'choose', inv: leader(g).idx, title: `${name}: attach it to which location (${code === LAIR.locked ? 'the most clues' : 'the nearest'})?`, options: at.map(locOpt), then: 'lairAttach', data: code }
			return true
		}
		case LAIR.chanting: {
			g.encDiscard.push(code)
			const cult = g.enemies.filter((e) => e.loc && hasTrait(e.code, 'cultist'))
			if (cult.length) {
				const d = distances(g, i.loc!)
				const near = Math.min(...cult.map((e) => d[e.loc!] ?? 99))
				const at = cult.filter((e) => (d[e.loc!] ?? 99) === near)
				if (at.length === 1) now(g, { k: 'lairChant', choice: String(at[0].uid) })
				else g.prompt = { kind: 'choose', inv: leader(g).idx, title: 'Mysterious Chanting: 2 doom on which of the nearest Cultists?', options: at.map((e) => ({ id: String(e.uid), label: `${nameOf(e.code)} at ${lightName(loc(g, e.loc)!)}`, code: e.code })), then: 'lairChant' }
				return true
			}
			const found = cultistsIn([...g.encDeck, ...g.encDiscard])
			if (!found.length) return true
			if (found.length === 1) now(g, { k: 'lairSummon', inv: i.idx, choice: found[0] })
			else g.prompt = { kind: 'choose', inv: i.idx, title: 'Mysterious Chanting: no Cultist is in play. Search the encounter deck and discard pile for one and draw it', options: found.map((c) => ({ id: c, label: nameOf(c), code: c })), then: 'lairSummon' }
			return true
		}
		case LAIR.tidal:
			g.encDiscard.push(code)
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Tidal Alignment (Peril): choose a location with an investigator — its flood level rises and each investigator there takes 1 damage', options: g.locs.filter((l) => active(g).some((x) => x.loc === l.id)).map(locOpt), then: 'lairTidal' }
			return true
		case LAIR.syzygy:
			g.encDiscard.push(code)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Syzygy (Peril): you must decide',
				options: [
					{ id: 'res', label: 'Each investigator loses 3 resources' },
					{ id: 'hor', label: 'Each investigator takes 2 horror' },
					{ id: 'doom', label: 'Place 1 doom on the current agenda (it may advance)' },
				],
				then: 'lairSyzygy',
			}
			return true
	}
	void surge
	return false
}
const cultistsIn = (pile: string[]) => [...new Set(pile.filter((c) => ENC[c]?.type === 'enemy' && hasTrait(c, 'cultist')))]

// ---------------------------------------------------------------- agendas and acts
function lairAgendaCode(g: Game) {
	const f = g.lair!
	return g.agenda.stage === 1 ? LAIR.agenda1[f.agenda1] : g.agenda.stage === 2 ? LAIR.agenda2[f.agenda2] : LAIR.agenda3
}
function lairAgenda(g: Game) {
	const f = g.lair!
	const stage = g.agenda.stage
	lightNotice(g, lairAgendaCode(g), 'agenda')
	clearDoom(g)
	g.agenda.doom = 0
	if (stage === 1) {
		g.agenda.stage = 2
		if (f.agenda1 === 'v1') addTokens(g, 'curse', 2)
		else dropTokens(g, 'curse', 2)
		if (f.guard) {
			const at = byCode(g, LAIR.silence) ?? byCode(g, LAIR.entryway)!
			const e = lairSpawn(g, f.guard, at.id, f.agenda1 === 'v2')
			if (f.agenda1 === 'v1' && g.keysAside.up.includes('blue')) {
				take(g.keysAside.up, 'blue')
				e.keys.push('blue')
				say(g, `${nameOf(e.code)} carries the blue key.`)
			}
			return notice(g, { kind: 'notice', style: 'card', title: nameOf(e.code), code: e.code, text: `The one who held Agent Harper guards the Order’s hall${e.keys.length ? ', with the blue key' : ''}. Here they are not aloof, cannot be parleyed with, and have +1 health per investigator.` })
		}
		if (f.agenda1 === 'v2') return
		const found = cultistsIn(g.encDeck)
		if (!found.length) return
		return now(g, { k: 'lairAsk', p: { kind: 'choose', inv: leader(g).idx, title: 'Search the encounter deck for a Cultist enemy: it spawns at a location connecting to yours', options: found.map((c) => ({ id: c, label: nameOf(c), code: c })), then: 'lairLurk' } })
	}
	if (stage === 2) {
		g.agenda.stage = 3
		if (f.agenda2 === 'v1') return void addTokens(g, 'curse', 4)
		dropTokens(g, 'curse', 4)
		return now(g, { k: 'lairDawsonAsk' }, { k: 'lairSpentAsk' })
	}
	f.how = 'agenda'
	for (const i of active(g)) {
		i.defeated = true
		i.mental++
		say(g, `${i.name} is defeated and suffers 1 mental trauma.`)
	}
	g.steps = []
	later(g, { k: 'end', res: 'R1' })
}
/** Each act's Objective: it advances by itself as soon as it is met. */
export function lairReady(g: Game) {
	if (!g.lair || !active(g).length) return false
	if (g.act.stage === 1) return lairKnows(g, 'caves') && active(g).every((i) => loc(g, i.loc)?.code === LAIR.entryway)
	if (g.act.stage === 2) return lairKnows(g, 'depths')
	return g.act.clues >= 3 * players(g)
}
function lairAct(g: Game) {
	if (!lairReady(g) || g.over) return
	const f = g.lair!
	lightNotice(g, LAIR.acts[g.act.stage - 1], 'act')
	if (g.act.stage === 1) {
		g.act.stage = 2
		const entry = byCode(g, LAIR.entryway)!
		// a Suspect in play is removed from the game (the keys on it stay behind)
		for (const e of g.enemies.filter((e) => isSuspect(e.code))) {
			const l = loc(g, e.loc)
			if (l) for (const k of e.keys) (l.keys.push(k), l.hiddenKeys.push(k))
			g.enemies = g.enemies.filter((x) => x !== e)
			f.guard = null
			say(g, `${nameOf(e.code)} is removed from the game.`)
		}
		for (const l of g.locs.filter((l) => l !== entry)) {
			if (l.revealed && !l.clues && ENC[l.code]?.victory) g.victory.push(l.code)
			for (const e of g.enemies.filter((e) => e.loc === l.id)) if (ENC[e.code] && e.code !== LAIR.apostle) g.encDiscard.push(e.code)
			g.enemies = g.enemies.filter((e) => e.loc !== l.id)
			for (const a of obstacles(g, l.id)) g.encDiscard.push(a.code)
			f.attached = f.attached.filter((a) => a.loc !== l.id)
			// keys left behind are out of reach for good
			for (const k of [...l.hiddenKeys]) f.lost = [...(f.lost ?? []), k]
		}
		g.locs = [entry]
		const caves = shuffle([LAIR.doorway, PIT.underwaterCavern, PIT.underwaterCavern, PIT.tidalPool, PIT.tidalPool, PIT.undergroundRiver, PIT.undergroundRiver], rng(g))
		caves.forEach((c, k) => addLoc(g, c, ...LAIR_CAVES[k]))
		say(g, 'The trapdoor opens: seven Tidal Tunnels under the hall.')
		for (const l of g.locs) raiseFlood(g, l)
		const extra = [LAIR.syzygy, LAIR.syzygy, LAIR.tidal, LAIR.tidal]
		for (const c of extra) take(g.setAside, c)
		g.encDeck = shuffle([...g.encDeck, ...g.encDiscard, ...extra], rng(g))
		g.encDiscard = []
		return
	}
	if (g.act.stage === 2) {
		g.act.stage = 3
		g.act.clues = 0
		const door = byCode(g, LAIR.doorway)!
		// beyond the Doorway, on the side away from the Grand Entryway
		const l = addLoc(g, LAIR.lair, door.x === 1 ? 1 : door.x === 0 ? -1 : 3, door.x === 1 ? 0 : door.y)
		setFlood(g, l, 2)
		take(g.setAside, LAIR.dagon)
		lairSpawn(g, LAIR.dagon, l.id)
		notice(g, { kind: 'notice', style: 'card', title: 'Dagon', code: LAIR.dagon, text: card(LAIR.dagon).text })
		if (g.agenda.stage < 3) addTokens(g, 'curse', g.agenda.stage === 1 ? 10 : 5)
		return
	}
	f.how = 'act'
	g.steps = []
	g.test = null
	later(g, { k: 'end', res: 'R1' })
}
function lairEnding(g: Game, res: string) {
	const f = g.lair!
	const log: string[] = []
	if (f.how === 'act') {
		log.push('The Order’s ritual was disrupted.', '#orders_ritual_was_disrupted')
		if (g.enemies.some(slumbering)) log.push('Dagon still slumbers.', '#dagon_still_slumbers')
		else log.push('Dagon has awakened.', '#dagon_has_awakened')
	} else log.push('Dagon has awakened.', '#dagon_has_awakened')
	if (f.memories.includes('a jailbreak') && g.victory.some(isSuspect)) log.push('The gatekeeper has been defeated.', '#gatekeeper_has_been_defeated')
	log.push(...f.notes)
	g.over = { resolution: 'R1', xp: 0, trauma: {}, log, chain: res === 'no_resolution' ? ['no_resolution', 'R1'] : ['R1'] }
	return 'R1'
}

// ---------------------------------------------------------------- steps
function lairStep(g: Game, s: Step) {
	const f = g.lair!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	const l = loc(g, i?.loc ?? null)
	const there = loc(g, s.choice ?? null)
	const gone = !i || isOut(i)
	switch (s.k) {
		case 'lairAsk':
			// a choice that comes after a story window
			g.prompt = s.p as Prompt
			return
		case 'lairCheck':
			return lairAct(g)
		case 'lairGreen':
			if (there) keyOut(g, there, 'green')
			return
		case 'lairCurse':
			return void addTokens(g, 'curse', s.n)
		case 'lairDrop':
			if (!gone) dropKeys(g, i, l)
			return
		case 'lairDawsonAsk': {
			const who = active(g)
			if (!who.length || !g.setAside.includes(ELINA.dawson)) return
			if (who.length === 1) return now(g, { k: 'lairDawson', choice: String(who[0].idx) })
			g.prompt = { kind: 'choose', inv: leader(g).idx, title: `Thomas Dawson: who takes control of him?${f.dawsonAlly ? '' : ' (He does not take up an ally slot.)'}`, options: who.map((x) => ({ id: String(x.idx), label: x.name, code: x.code })), then: 'lairDawson' }
			return
		}
		case 'lairDawson': {
			const x = g.invs[Number(s.choice)]
			if (!x || !g.setAside.includes(ELINA.dawson)) return
			take(g.setAside, ELINA.dawson)
			x.play.push(inPlay(g, { uid: g.uid++, code: ELINA.dawson }, x.idx))
			say(g, `Thomas Dawson sticks with ${x.name} (+1 willpower, +1 combat${f.dawsonAlly ? '; an ally' : '; no ally slot'}).`)
			// Dawson Returns: that investigator may also take 1 spent key
			for (const t of g.steps) if (t.k === 'lairSpentAsk') t.inv = x.idx
			return
		}
		case 'lairSpentAsk':
			if (gone || !f.spent.length) return
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Dawson has something for you: take control of 1 spent key', options: [...new Set(f.spent)].map((k) => ({ id: k, label: `The ${k} key` })), then: 'lairSpentBack', optional: true }
			return
		case 'lairSpentBack':
			if (gone || !f.spent.includes(s.choice)) return
			take(f.spent, s.choice)
			i.keys.push(s.choice)
			return say(g, `${i.name} takes back the ${s.choice} key.`)
		case 'lairPaid':
			if (gone || !i.keys.includes(s.choice)) return
			spendKey(g, i, s.choice)
			return now(g, { k: 'lairThen', inv: i.idx, next: s.data.next })
		case 'lairThen':
			if (gone) return
			switch (s.next) {
				case 'loyalty':
					return now(g, { k: 'lairLoyalty', inv: i.idx, done: [] })
				case 'clear': {
					const obs = l ? obstacles(g, l.id) : []
					f.attached = f.attached.filter((a) => !obs.includes(a))
					for (const a of obs) g.encDiscard.push(a.code)
					return say(g, `${obs.map((a) => nameOf(a.code)).join(' and ')} ${obs.length > 1 ? 'are' : 'is'} discarded.`)
				}
				case 'turn': {
					const st = statueOf(i)
					if (!st) return
					st.exhausted = false
					st.code = LAIR.blessed
					say(g, 'The Y’ha-nthlei Statue turns to its Blessed side.')
					return notice(g, { kind: 'notice', style: 'card', title: 'Y’ha-nthlei Statue', code: LAIR.blessed, text: card(LAIR.blessed).text })
				}
				case 'calm':
					f.dagon = Math.max(0, f.dagon - 1)
					return say(g, `Dagon settles (${f.dagon} of ${dagonWakesAt(g)}).`)
				case 'place':
					return now(g, { k: 'lairPlace', inv: i.idx, more: true })
			}
			return
		case 'lairLoyalty': {
			const done = s.done as string[]
			if (gone || done.length >= 3) return
			const all = [
				{ id: 'heal', label: `Heal 1 damage${i.damage ? '' : ' (you have none)'}` },
				{ id: 'draw', label: 'Draw 2 cards' },
				{ id: 'res', label: 'Gain 3 resources' },
				{ id: 'bless', label: 'Add 4 bless tokens to the chaos bag' },
			]
			g.prompt = { kind: 'choose', inv: i.idx, title: `Hall of Loyalty: choose ${3 - done.length} more`, options: all.filter((o) => !done.includes(o.id)), then: 'lairBoon', data: done }
			return
		}
		case 'lairBoon':
			if (gone) return
			now(g, { k: 'lairLoyalty', inv: i.idx, done: [...s.data, s.choice] })
			if (s.choice === 'heal') i.damage = Math.max(0, i.damage - 1)
			else if (s.choice === 'draw') now(g, { k: 'draw', inv: i.idx, n: 2 })
			else if (s.choice === 'res') now(g, { k: 'gain', inv: i.idx, n: 3 })
			else addTokens(g, 'bless', 4)
			return
		case 'lairTry':
			if (!gone) now(g, testStep(g, i, s.choice as Skill, s.data.diff[s.choice], 'other', s.data.label, { onWin: [s.data.won] }))
			return
		case 'lairUnlock':
		case 'lairPush': {
			const a = f.attached.find((x) => x.uid === s.uid)
			if (!a) return
			if (s.k === 'lairPush') {
				a.exhausted = true
				return say(g, 'The Stone Barrier grinds aside (exhausted: the way out is open until it readies).')
			}
			f.attached = f.attached.filter((x) => x !== a)
			g.encDiscard.push(a.code)
			return say(g, 'The Locked Door gives way.')
		}
		case 'lairPlace':
			if (gone || g.act.stage !== 3 || !i.clues) return
			i.clues--
			g.act.clues++
			say(g, `${i.name} disrupts the ritual: ${g.act.clues} of ${3 * players(g)} clues on the act.`)
			if (lairReady(g)) return now(g, { k: 'lairCheck' })
			// "You may spend 1 key to place 1 more of your clues"
			if (!s.more && i.clues && i.keys.length) g.prompt = { kind: 'choose', inv: i.idx, title: 'Spend 1 key to place 1 more of your clues on the act?', options: i.keys.map((k) => ({ id: k, label: `Spend the ${k} key` })), then: 'lairPaid', data: { next: 'place' }, optional: true }
			return
		case 'lairDread': {
			// after you enter Lair of Dagon: test your lowest skill (3)
			if (gone || l?.code !== LAIR.lair) return
			const low = Math.min(...SKILLS.map((x) => skillValue(g, i, x)))
			const at = SKILLS.filter((x) => skillValue(g, i, x) === low)
			if (at.length === 1) return now(g, { k: 'lairDreadTest', inv: i.idx, choice: at[0] })
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Lair of Dagon: test your lowest skill (3)', options: at.map((x) => ({ id: x, label: `${SKILL_NAME[x]} (${low})` })), then: 'lairDreadTest' }
			return
		}
		case 'lairDreadTest':
			if (!gone) now(g, testStep(g, i, s.choice as Skill, 3, 'other', 'Lair of Dagon', { onFail: [{ k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Lair of Dagon' }] }))
			return
		case 'lairStir': {
			const e = enemy(g, s.enemy)
			if (!e || !slumbering(e)) return
			f.dagon++
			say(g, `Dagon stirs in his sleep (${f.dagon} of ${dagonWakesAt(g)}).`)
			if (f.dagon >= dagonWakesAt(g)) dagonWakes(g, e)
			return
		}
		case 'lairWrath': {
			const e = enemy(g, s.enemy)
			if (!e || gone) return
			e.exhausted = false
			return now(g, { k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false, force: true })
		}
		case 'lairStrike':
			return now(g, { k: 'hitEnemy', inv: s.inv, enemy: Number(s.choice), n: 1, src: s.data })
		case 'lairGive': {
			if (gone) return
			const [to, what] = String(s.choice).split(':')
			const x = g.invs[Number(to)]
			const keys = what === 'all' ? [...i.keys] : [what as Key]
			for (const k of keys) (take(i.keys, k), x.keys.push(k))
			// Devil Reef: a relic goes with its key
			return say(g, `${i.name} gives ${x.name} the ${keys.join(', ')} key${keys.length > 1 ? 's' : ''}.`)
		}
		case 'lairTeachings': {
			const tea0 = (g.lair ?? g.mael)!
			const tea = i?.play.find((c) => c.code === DEEP.teachings && !c.exhausted)
			if (gone || s.choice === 'skip' || !tea || tea0.teachings.includes(s.choice)) return
			tea.exhausted = true
			tea0.teachings.push(s.choice)
			tea0.notes.push(`#teachings:${s.choice}`)
			if (s.choice === 'curse') return void dropTokens(g, 'curse', MAX_CURSE)
			if (s.choice === 'flood') {
				const wet = g.locs.filter((x) => x.flood > 0)
				if (wet.length) g.prompt = { kind: 'choose', inv: i.idx, title: 'Teachings of the Order: lower which location’s flood level?', options: wet.map(g.mael ? maelOpt : locOpt), then: 'lairDrain' }
				return
			}
			const at = g.enemies.filter((e) => e.loc === i.loc && !hasTrait(e.code, 'elite'))
			if (!at.length) return say(g, 'There is no non-Elite enemy here.')
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Teachings of the Order: defeat which enemy?', options: at.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })), then: 'lairSmite' }
			return
		}
		case 'lairDrain':
			if (there) drain(g, there)
			return
		case 'lairSmite':
			return now(g, { k: 'hitEnemy', inv: s.inv, enemy: Number(s.choice), n: 99, src: 'enc' })
		case 'lairSpawnAt':
			return void lairSpawn(g, s.data.code, s.choice)
		case 'lairLurk': {
			// Encounter in the Deep: the Cultist found spawns at a location connecting to the lead investigator's
			const lead = leader(g)
			if (!lead?.loc || !g.encDeck.includes(s.choice)) return
			take(g.encDeck, s.choice)
			g.encDeck = shuffle(g.encDeck, rng(g))
			const at = connected(g, lead.loc).map((id) => loc(g, id)!)
			if (at.length === 1) return void lairSpawn(g, s.choice, at[0].id)
			g.prompt = { kind: 'choose', inv: lead.idx, title: `${nameOf(s.choice)} spawns at which connecting location?`, options: at.map(locOpt), then: 'lairSpawnAt', data: { code: s.choice } }
			return
		}
		case 'lairChant': {
			const e = enemy(g, Number(s.choice))
			if (e) (e.doom += 2), say(g, `The chanting swells: 2 doom on ${nameOf(e.code)}.`)
			g.encDeck = shuffle(g.encDeck, rng(g))
			return
		}
		case 'lairSummon':
			take(g.encDeck.includes(s.choice) ? g.encDeck : g.encDiscard, s.choice)
			g.encDeck = shuffle(g.encDeck, rng(g))
			return now(g, { k: 'revealEnc', inv: s.inv, code: s.choice })
		case 'lairOath':
			if (!gone) now(g, testStep(g, i, s.skill, s.diff, 'treachery', 'Fulfill the Oaths', { onFail: [{ k: 'damage', inv: i.idx, dmg: 1, hor: 0, direct: false, src: 'Fulfill the Oaths' }] }))
			return
		case 'lairGather': {
			const cult = g.enemies.filter((e) => hasTrait(e.code, 'cultist'))
			for (const e of cult) e.doom++
			if (cult.length) say(g, `Secret Gathering: 1 doom on ${cult.length > 1 ? `each of ${cult.length} Cultists` : nameOf(cult[0].code)}.`)
			return now(g, { k: 'damage', inv: s.inv, dmg: 0, hor: cursedTest(g) ? 2 : 1, direct: false, src: 'Secret Gathering' })
		}
		case 'lairEsoteric': {
			if (gone) return
			const hand = i.hand.length > 0
			const assets = lairAssets(i).length > 0
			if (cursedTest(g)) return now(g, ...['cards', 'asset'].map((c) => ({ k: 'lairPrice', inv: i.idx, choice: c })))
			if (!hand || !assets) return hand || assets ? now(g, { k: 'lairPrice', inv: i.idx, choice: hand ? 'cards' : 'asset' }) : undefined
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Esoteric Ritual: what do you give up?', options: [{ id: 'cards', label: `Discard 2 cards from your hand${i.hand.length < 2 ? ' (you have 1)' : ''}` }, { id: 'asset', label: 'Discard an asset you control' }], then: 'lairPrice' }
			return
		}
		case 'lairPrice': {
			if (gone) return
			if (s.choice === 'cards') {
				const n = Math.min(2, i.hand.length)
				if (n) g.prompt = { kind: 'pickHand', inv: i.idx, title: `Esoteric Ritual: discard ${n} card${n > 1 ? 's' : ''}`, count: n, then: 'discardPicked' }
				return
			}
			const at = lairAssets(i)
			if (at.length) g.prompt = { kind: 'choose', inv: i.idx, title: 'Esoteric Ritual: discard which asset?', options: at.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'lairSacrifice' }
			return
		}
		case 'lairSacrifice': {
			const c = i?.play.find((x) => x.uid === Number(s.choice))
			if (!i || !c) return
			say(g, `${i.name} gives up ${nameOf(c.code)}.`)
			// the Statue belongs to nobody's deck
			if (statueOf(i) === c) i.play = i.play.filter((x) => x !== c)
			else discardInPlay(g, i, c)
			return
		}
		case 'lairHeralds': {
			const n = g.test?.by ?? 1
			if (addTokens(g, 'curse', n) < n) {
				say(g, 'The bag can hold no more curses: Heralds of the Deep surges.')
				now(g, { k: 'surge', inv: s.inv })
			}
			return
		}
		case 'lairAttach':
			if (!there) return
			f.attached.push({ uid: g.uid++, code: s.data, loc: there.id, exhausted: false })
			say(g, `${nameOf(s.data)} is attached to ${lightName(there)}.`)
			if (s.data === LAIR.barrier && there.flood > 0) {
				say(g, 'Its location is flooded: Stone Barrier surges.')
				now(g, { k: 'surge', inv: s.inv })
			}
			return
		case 'lairTidal':
			if (!there) return
			if (!raiseFlood(g, there)) now(g, { k: 'surge', inv: s.inv })
			return now(g, ...active(g).filter((x) => x.loc === there.id).map((x) => ({ k: 'damage', inv: x.idx, dmg: 1, hor: 0, direct: false, src: 'Tidal Alignment' })))
		case 'lairSyzygy':
			if (s.choice === 'res') {
				for (const x of active(g)) x.resources = Math.max(0, x.resources - 3)
				return say(g, 'Syzygy: each investigator loses 3 resources.')
			}
			if (s.choice === 'hor') return now(g, ...active(g).map((x) => ({ k: 'damage', inv: x.idx, dmg: 0, hor: 2, direct: false, src: 'Syzygy' })))
			g.agenda.doom++
			say(g, 'Syzygy: 1 doom on the agenda.')
			return now(g, { k: 'checkDoom' })
		case 'lairMythosEnds':
			for (const e of g.enemies) if (e.code === LAIR.wizard) (e.doom++, say(g, 'The Wizard of the Order takes 1 doom.'))
			return
		case 'lairEnemyEnds':
			for (const uid of f.massive) {
				const e = enemy(g, uid)
				if (e) e.exhausted = true
			}
			f.massive = []
			return
		case 'lairRoundEnds':
			for (const e of g.enemies)
				if ((e.code === ELINA.priest || e.code === ELINA.initiate) && !e.exhausted && !e.doom) {
					e.doom = 1
					say(g, `${nameOf(e.code)} takes 1 doom.`)
				}
			return
	}
}
/** Assets an effect can make you discard: anything that isn't permanent. */
const lairAssets = (i: Investigator) => i.play.filter((c) => !PCARDS[c.code]?.permanent && c.code !== DEEP.teachings)

// ================================================================ Into the Maelstrom (The Innsmouth Conspiracy, Scenario VIII)
// The finale. Act 1: eight Tidal Tunnels around the Gateway to Y'ha-nthlei; find the blue, red, green and yellow keys
// (whatever the campaign log hasn't given you already) and gather at the Gateway. Act 2: the drowned city, laid out by the
// number of investigators. Every location floods you; the act drains them one level at a time and the four Sanctums only by
// their keys. Dagon and Hydra sleep in their lairs until something wakes them. All seven keys on the city's locations bring
// back Flashback XIV: help Agent Harper (v. II) or defy her (v. III), a second act next to the first.
// Everything on the table is connected orthogonally (the guide's rule): no printed symbols here.
export const MAEL = {
	scenario: '07311',
	agendas: ['07312', '07313', '07314'],
	act: '07315',
	city: { v1: '07316', v2: '07317', v3: '07318' },
	abyss: '07319',
	gateway: '07320',
	halls: '07321',
	vault: '07322',
	corridors: '07323',
	statues: '07324',
	temple: '07325',
	chamber: '07326',
	onyx: '07327',
	dagonLair: '07328',
	hydraLair: '07329',
	/** Deep in Slumber / Awakened and Enraged */
	dagon: '07330a',
	dagonAwake: '07330b',
	hydra: '07331a',
	hydraAwake: '07331b',
	abomination: '07332',
	dagonBrood: '07333',
	hydraBrood: '07334',
	depths: '07335',
	conspiracy: '07336',
	thalassophobia: '07337',
	suit: '07338',
	evils: '01166',
}
export const isMael = (g: Game) => g.scenario === 'into_the_maelstrom'
const MAEL_SETS = ['into_the_maelstrom', 'agents_of_hydra', 'creatures_of_the_deep', 'flooded_caverns', 'shattered_memories', 'syzygy', 'ancient_evils']
/** The campaign log line that puts each key in your hands at setup. */
export const MAEL_KEYS: { key: Key; flag: string }[] = [
	{ key: 'blue', flag: 'possess_the_key_to_yhanthlei' },
	{ key: 'red', flag: 'possess_a_map_of_yhanthlei' },
	{ key: 'green', flag: 'guardian_of_yhanthlei_is_dispatched' },
	{ key: 'yellow', flag: 'gateway_to_yhanthlei_recognizes_you_as_its_rightful_keeper' },
]
/** The key each Sanctum asks for. */
export const SANCTUMS: Record<string, Key> = { [MAEL.statues]: 'blue', [MAEL.temple]: 'green', [MAEL.chamber]: 'red', [MAEL.onyx]: 'yellow' }
/** Act 2 by number of investigators, as in the guide: G the Gateway, Y Y'ha-nthlei, S a Sanctum, H and D the lairs. */
export const MAEL_CITY: Record<number, string[]> = {
	1: ['..G..', 'SYYYS', 'SHYDS'],
	2: ['..G..', 'SYYYS', '.SYS.', '.HYD.'],
	3: ['...G...', 'SYYYYYS', '.SHYDS.'],
	4: ['...G...', 'SYYYYYS', '.S.Y.S.', '..HYD..'],
}
const ANCIENTS = [MAEL.dagon, MAEL.dagonAwake, MAEL.hydra, MAEL.hydraAwake]
const isAncient = (e: Enemy) => ANCIENTS.includes(e.code)
const isDagon = (e: Enemy) => e.code === MAEL.dagon || e.code === MAEL.dagonAwake
const ancientOf = (g: Game, brood: string) => g.enemies.find((e) => isAncient(e) && isDagon(e) === (brood === MAEL.dagonBrood))
const isSanctum = (l: Location) => l.code in SANCTUMS
/** Sanctum locations with a key on them. */
export const sanctumsKeyed = (g: Game) => g.locs.filter((l) => isSanctum(l) && l.keys.length).length
/** A location's name, unrevealed or not, and how deep the water is there. */
const maelOpt = (l: Location): Option => ({ id: l.id, label: `${lightName(l)}${l.flood ? ` — ${l.flood === 2 ? 'fully' : 'partially'} flooded` : ''}`, code: l.code, back: !l.revealed })
/** Act 1: everyone at the Gateway with the four keys between them? */
export function maelReady(g: Game) {
	const here = active(g)
	return isMael(g) && g.act.stage === 1 && here.length > 0 && here.every((i) => loc(g, i.loc)?.code === MAEL.gateway) && MAEL_KEYS.every(({ key }) => here.some((i) => i.keys.includes(key)))
}
/** How far along each act 2 objective is, in words' worth of numbers: [done, needed]. */
export function maelProgress(g: Game, v: 'v1' | 'v2' | 'v3'): [number, number] {
	if (v === 'v1') return [g.locs.filter((l) => !l.flood).length, g.locs.length]
	if (v === 'v2') {
		const bare = (l: Location | undefined) => !!l?.revealed && !l.clues
		const vault = g.locs.filter((l) => l.code === MAEL.vault && l.keys.includes('purple'))
		return [Number(bare(byCode(g, MAEL.dagonLair))) + Number(bare(byCode(g, MAEL.hydraLair))) + Number(vault.some(bare)), 3]
	}
	const need = 4 * players(g)
	const on = (dagon: boolean) => Math.min(need, g.enemies.find((e) => isAncient(e) && isDagon(e) === dagon)?.damage ?? 0)
	return [on(true) + on(false), 2 * need]
}

function setupMael(g: Game, s: Setup) {
	const flags = [...(s.tic?.flags ?? [])]
	const mine = MAEL_KEYS.filter((k) => flags.includes(k.flag)).map((k) => k.key)
	const aside = MAEL_KEYS.map((k) => k.key).filter((k) => !mine.includes(k))
	// purple, white and black fill the facedown keys up to four (three if you already have all the others)
	const extra = shuffle<Key>(['purple', 'white', 'black'], rng(g))
	const out = extra.splice(0, Math.max(0, aside.length - 1))
	const f: MaelState = {
		acts: ['v1'],
		done: [],
		out,
		used: [],
		where: {},
		floods: {},
		held: [],
		stalled: [],
		massive: [],
		lose: [],
		asked: false,
		teachings: flags.filter((x) => x.startsWith('teachings:')).map((x) => x.slice(10)),
		notes: [],
		memories: [...(s.tic?.memories ?? [])],
		flags,
	}
	g.mael = f
	for (const t of s.tic?.added ?? []) g.bag.push(t)
	for (const i of g.invs) {
		i.deck = i.deck.filter((c) => c.code !== ELINA.dawson)
		for (const c of i.deck.filter((c) => c.code === DEEP.teachings)) i.play.push(inPlay(g, c, i.idx))
		i.deck = i.deck.filter((c) => c.code !== DEEP.teachings)
		if (flags.includes(`possesses_a_diving_suit:${i.code}`)) i.play.push(inPlay(g, { uid: g.uid++, code: MAEL.suit }, i.idx))
	}
	g.keysAside = { up: [...mine], down: shuffle<Key>([...aside, ...extra], rng(g)) }
	const gate = addLoc(g, MAEL.gateway, 1, 1)
	gate.flood = 1
	const tunnels = shuffle([MAEL.abyss, MAEL.abyss, PIT.underwaterCavern, PIT.underwaterCavern, PIT.tidalPool, PIT.tidalPool, PIT.undergroundRiver, PIT.undergroundRiver], rng(g))
	for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) if (x !== 1 || y !== 1) addLoc(g, tunnels.shift()!, x, y)
	for (const i of g.invs) i.loc = gate.id
	g.setAside = [REEF.lloigor, MAEL.abomination, MAEL.dagon, MAEL.hydra]
	const enc: string[] = []
	for (const c of Object.values(ENC)) {
		if (!MAEL_SETS.includes(c.set) || !['enemy', 'treachery'].includes(c.type) || ANCIENTS.includes(c.code) || g.setAside.includes(c.code)) continue
		for (let k = 0; k < c.qty; k++) enc.push(c.code)
	}
	g.encDeck = shuffle(enc, rng(g))
	g.invs.forEach((i, k) => {
		i.damage = s.trauma?.[k]?.physical ?? 0
		i.horror = s.trauma?.[k]?.mental ?? 0
		drawOpening(g, i)
	})
	say(g, 'Back beneath Devil Reef, down to the gateway of the city of the Deep Ones.')
	for (const i of g.invs) if (suitOf(i)) say(g, `${i.name} wears a diving suit.`)
	g.steps = []
	for (const k of mine) later(g, { k: 'maelKeyAsk', key: k })
	g.invs.forEach((i) => later(g, { k: 'mulligan', inv: i.idx }))
	later(g, { k: 'revealLoc', loc: gate.id }, { k: 'phase', p: 'investigation' })
}
/** Diving Suit: you ignore the agenda's struggle for air, and it takes 1 of any damage placed on you (not direct damage). */
export const suitOf = (i: Investigator) => i.play.find((c) => c.code === MAEL.suit)

/** After every step: what the locations and acts notice — enemies entering Sunken Halls, water rising anywhere (Syzygy
 * Chamber), The Flood waking the sleepers, and the objectives. Returns true if it queued work. */
function maelWatch(g: Game): boolean {
	const f = g.mael!
	const out: Step[] = []
	const where: Record<number, string> = {}
	for (const e of g.enemies) {
		if (!e.loc) continue
		where[e.uid] = e.loc
		const l = loc(g, e.loc)
		// moving there or spawning there: both enter the location
		if (f.where[e.uid] !== e.loc && l?.code === MAEL.halls && l.keys.includes('black')) {
			say(g, `The black key's trap closes on ${nameOf(e.code)}.`)
			out.push({ k: 'hitEnemy', inv: leader(g)?.idx ?? 0, enemy: e.uid, n: 2, src: MAEL.halls })
		}
	}
	const floods: Record<string, number> = {}
	const chamber = byCode(g, MAEL.chamber)
	for (const l of g.locs) {
		floods[l.id] = l.flood
		if (f.floods[l.id] != null && l.flood > f.floods[l.id] && chamber?.revealed)
			for (const i of active(g).filter((i) => i.loc === chamber.id)) out.push({ k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Syzygy Chamber' })
	}
	f.where = where
	f.floods = floods
	if (!active(g).length) return false
	if (g.agenda.stage === 3) for (const e of g.enemies.filter(slumbering)) maelWake(g, e)
	if (g.act.stage === 2) {
		const met = f.acts.find((v) => { const [a, b] = maelProgress(g, v); return a >= b })
		if (met) {
			f.acts = f.acts.filter((x) => x !== met)
			f.done.push(met)
			g.victory.push(MAEL.city[met])
			lightNotice(g, MAEL.city[met], 'act')
			out.push({ k: 'maelLeaveAsk' })
		}
	} else if (!maelReady(g)) f.asked = false
	else if (!f.asked && g.active != null) {
		f.asked = true
		out.push({ k: 'maelGateAsk' })
	}
	if (out.length) now(g, ...out)
	return out.length > 0
}
function maelWake(g: Game, e: Enemy) {
	if (!slumbering(e)) return
	e.code = e.code === MAEL.dagon ? MAEL.dagonAwake : MAEL.hydraAwake
	say(g, `${nameOf(e.code).toUpperCase()} AWAKENS.`)
	notice(g, { kind: 'notice', style: 'card', title: nameOf(e.code), code: e.code, text: card(e.code).text })
}

// ---------------------------------------------------------------- locations
function maelRevealed(g: Game, l: Location) {
	if (l.code === PIT.underwaterCavern) return setFlood(g, l, 2)
	if (l.code === PIT.undergroundRiver) return void raiseFlood(g, l)
	if (l.code === PIT.tidalPool || l.code === MAEL.abyss) placeKeyFacedown(g, l)
}
/** Dark Abyss, Forced: after its last clue is discovered, it fills, and the water rises next door. */
function maelDiscovered(g: Game, l: Location) {
	if (l.code !== MAEL.abyss || l.clues) return
	say(g, 'Dark Abyss: the sea pours in through the hole you opened.')
	setFlood(g, l, 2)
	for (const id of connected(g, l.id)) raiseFlood(g, loc(g, id)!)
}
const maelShroud = (g: Game, l: Location, s: number) => (l.code === MAEL.dagonLair || l.code === MAEL.hydraLair ? s - sanctumsKeyed(g) : s)
/** All seven keys on locations (Flashback XIV). */
const allKeysPlaced = (g: Game) => g.locs.reduce((n, l) => n + l.keys.length, 0) === 7
const wounded = (g: Game, i: Investigator) => g.enemies.filter((e) => isAncient(e) && e.loc === i.loc && e.damage >= players(g))
const lairClues = (g: Game) => g.locs.filter((l) => hasTrait(l.code, 'lair') && cluesAt(g, l.id) >= players(g))
/** Locations the City of the Deep (v. I) can drain. */
const drainable = (g: Game) => g.locs.filter((l) => l.flood > 0 && !isSanctum(l))

function maelLocAbilities(g: Game, i: Investigator, l: Location): ReturnType<typeof locAbilities> {
	const f = g.mael!
	const out: ReturnType<typeof locAbilities> = []
	const n = players(g)
	const s = n > 1 ? 's' : ''
	const once = (k: string) => !f.used.includes(`${k}:${l.id}`)
	if (maelReady(g)) out.push({ what: 'gate', label: 'You hold the four keys: enter Y’ha-nthlei (the tunnels, and any key left in them, are gone for good)', action: false, code: MAEL.act })
	if (takeableKeys(g, i)) out.push({ what: 'keys', label: `Take the key${l.keys.length > 1 ? 's' : ''}${g.act.stage === 2 ? ' back' : ''}`, action: false })
	const k = SANCTUMS[l.code]
	if (k && i.keys.includes(k) && once('sanctum') && cluesAt(g, l.id) >= n) out.push({ what: 'sanctum', label: `Place the ${k} key here and spend ${n} clue${s}, as a group: evade Dagon and Hydra, drain this Sanctum for good`, action: true })
	if (l.code === MAEL.halls && i.keys.includes('black')) out.push({ what: 'place:black', label: 'Place the black key here: each enemy that enters takes 2 damage', action: true })
	if (l.code === MAEL.corridors && i.keys.includes('white')) out.push({ what: 'place:white', label: 'Place the white key here: a free move out of these corridors each round', action: true })
	if (l.code === MAEL.corridors && l.keys.includes('white') && !i.used.includes(`corridor:${l.id}@round`)) out.push({ what: 'corridor', label: 'Undersea Corridors: move to a connecting location (once per round)', action: false })
	if (l.code === MAEL.vault && i.keys.includes('purple') && once('vault')) out.push({ what: 'vault', label: 'Place the purple key here: evade a non-Elite enemy anywhere and lock it in this vault', action: true })
	if (l.code === MAEL.hydraLair && once('hydra') && g.enemies.some((e) => isAncient(e) && !slumbering(e))) {
		for (const key of (['black', 'purple', 'white'] as Key[]).filter((x) => i.keys.includes(x))) out.push({ what: `strike:${key}`, label: `Place the ${key} key here: deal 3 damage to an Ancient One that is awake`, action: true })
	}
	if (l.code === MAEL.dagonLair && !f.used.includes('xiv') && f.flags.includes('orders_ritual_was_disrupted') && allKeysPlaced(g)) out.push({ what: 'xiv', label: 'All seven keys are in place: recall what happened the last time you were here (Flashback XIV)', action: false })
	for (const e of g.enemies.filter((e) => slumbering(e) && e.loc === l.id)) out.push({ what: `soothe:${e.uid}`, label: `${nameOf(e.code)} sleeps: test Willpower (4) to exhaust ${isDagon(e) ? 'him' : 'her'} or remove 1 doom`, action: true, code: e.code })
	if (g.act.stage === 2 && f.acts.includes('v1') && drainable(g).length) {
		for (const x of lairClues(g)) out.push({ what: `drain:${x.id}`, label: `Drain the city: those at ${nameOf(x.code)} spend ${n} clue${s} to lower a flood level`, action: false, code: MAEL.city.v1 })
		for (const e of wounded(g, i)) out.push({ what: `bleed:${e.uid}`, label: `Drain the city: remove ${n} damage from ${nameOf(e.code)} to lower a flood level`, action: false, code: MAEL.city.v1 })
	}
	if (l.code === PIT.underwaterCavern && caverns(g, i, l).length) out.push({ what: 'cavern', label: 'Swim to a flooded cave', action: true })
	out.push(...giveKeys(g, i, l))
	if (i.play.some((c) => c.code === DEEP.teachings && !c.exhausted) && TEACHINGS.some((t) => !f.teachings.includes(t.id))) out.push({ what: 'teachings', label: 'Teachings of the Order: exhaust it for an effect not yet chosen this campaign', action: false, code: DEEP.teachings })
	if (i.play.some((c) => c.code === REEF.mantle && !c.exhausted) && l.flood > 0 && flooded(g, i, l).length) out.push({ what: 'mantle', label: 'Awakened Mantle: exhaust it to move to a connecting flooded location', action: false, code: REEF.mantle })
	return out
}
function placeKey(g: Game, i: Investigator, l: Location, k: Key) {
	take(i.keys, k)
	l.keys.push(k)
	l.hiddenKeys.push(k)
	say(g, `${i.name} places the ${k} key on ${nameOf(l.code)}.`)
}
function maelLocAbility(g: Game, i: Investigator, l: Location, what: string) {
	const f = g.mael!
	const [verb, arg] = what.split(':')
	const n = players(g)
	const ask = (title: string, options: Option[], then: string, data?: unknown, optional = false) => void (g.prompt = { kind: 'choose', inv: i.idx, title, options, then, data, optional })
	switch (verb) {
		case 'keys':
			return takeKeys(g, i, l)
		case 'gate':
			return now(g, { k: 'maelGate', choice: 'yes' })
		case 'sanctum': {
			placeKey(g, i, l, SANCTUMS[l.code])
			f.used.push(`sanctum:${l.id}`)
			gearSpend(g, l.id, n, i.idx)
			l.dry = true
			l.flood = 0
			say(g, `${nameOf(l.code)} drains, and will never flood again.`)
			lightIdol(g, l.id)
			return now(g, ...g.enemies.filter(isAncient).map((e) => ({ k: 'maelEvade', enemy: e.uid })))
		}
		case 'place':
			return placeKey(g, i, l, arg as Key)
		case 'corridor':
			i.used.push(`corridor:${l.id}@round`)
			return ask('Undersea Corridors: move to which connecting location?', connected(g, l.id).map((id) => maelOpt(loc(g, id)!)), 'pickMove')
		case 'vault': {
			placeKey(g, i, l, 'purple')
			f.used.push(`vault:${l.id}`)
			const at = g.enemies.filter((e) => e.loc && !hasTrait(e.code, 'elite'))
			if (!at.length) return
			return ask('Vault of Riches: lock which enemy in this vault?', at.map((e) => ({ id: String(e.uid), label: `${nameOf(e.code)} at ${lightName(loc(g, e.loc)!)}`, code: e.code })), 'maelVault', l.id)
		}
		case 'strike': {
			placeKey(g, i, l, arg as Key)
			f.used.push(`hydra:${l.id}`)
			const at = g.enemies.filter((e) => isAncient(e) && !slumbering(e))
			if (at.length === 1) return now(g, { k: 'hitEnemy', inv: i.idx, enemy: at[0].uid, n: 3, src: MAEL.hydraLair })
			return ask('Lair of Hydra: deal 3 damage to whom?', at.map((e) => ({ id: String(e.uid), label: nameOf(e.code), code: e.code })), 'maelStrike')
		}
		case 'xiv':
			f.used.push('xiv')
			if (!f.memories.includes('a stinging betrayal')) f.memories.push('a stinging betrayal')
			say(g, 'Flashback XIV. Memory recovered: a stinging betrayal.')
			notice(g, { kind: 'notice', style: 'story', title: 'Flashback XIV', story: 'flashback_14_story', text: 'Memory recovered: a stinging betrayal.' })
			return now(g, { k: 'maelHarperAsk' })
		case 'soothe': {
			const e = enemy(g, Number(arg))
			if (!e || !slumbering(e)) return
			return now(g, testStep(g, i, 'w', 4, 'other', `${nameOf(e.code)} (Deep in Slumber)`, { onWin: [{ k: 'maelSoothed', inv: i.idx, enemy: e.uid }], onFail: [{ k: 'maelStirred', enemy: e.uid }] }))
		}
		case 'drain':
		case 'bleed':
			return ask('City of the Deep: lower which location’s flood level?', drainable(g).map(maelOpt), 'maelDrain', { verb, arg }, true)
		default:
			return delveAbility(g, i, l, verb)
	}
}

// ---------------------------------------------------------------- enemies
function maelStat(g: Game, e: Enemy, s: 'fight' | 'evade', v: number) {
	if (s === 'evade') return v
	if (isAncient(e)) v -= sanctumsKeyed(g)
	// Submerged Temple: each Deep One there gets +2 fight
	const l = loc(g, e.loc)
	if (l?.code === MAEL.temple && l.revealed && hasTrait(e.code, 'deep one')) v += 2
	return Math.max(0, v)
}
/** Onyx Guardians: in the enemy phase each ready Ancient One can attack those there as if engaged. */
const onyxReach = (g: Game, e: Enemy, i: Investigator) => {
	const l = loc(g, i.loc)
	return !!g.mael && g.phase === 'enemy' && isAncient(e) && !slumbering(e) && l?.code === MAEL.onyx && l.revealed
}
function maelSpawn(g: Game, code: string, at: string) {
	const e: Enemy = { uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at, keys: [] }
	g.enemies.push(e)
	say(g, `${nameOf(code)} ${slumbering(e) ? 'sleeps' : 'spawns'} at ${lightName(loc(g, at)!)}.`)
	if (hasTrait(code, 'deep one')) lightIdol(g, at)
	engageAll(g)
	return e
}
function maelEnemyDrawn(g: Game, i: Investigator, code: string) {
	if (code === REEF.lloigor) return void maelSpawn(g, code, i.loc!)
	if (code === MAEL.dagonBrood || code === MAEL.hydraBrood) {
		// the lair or the Gateway, whichever is farther from you
		const d = distances(g, i.loc!)
		const at = [byCode(g, code === MAEL.dagonBrood ? MAEL.dagonLair : MAEL.hydraLair), byCode(g, MAEL.gateway)].filter((l): l is Location => !!l)
		const far = Math.max(...at.map((l) => d[l.id] ?? 0))
		const to = at.filter((l) => (d[l.id] ?? 0) === far)
		if (to.length === 1) return void maelSpawn(g, code, to[0].id)
		g.prompt = { kind: 'choose', inv: i.idx, title: `${nameOf(code)}: both are as far from you. Where does it spawn?`, options: to.map(maelOpt), then: 'maelSpawnAt', data: code }
		return
	}
	spawnEngaged(g, code, i)
	if (hasTrait(code, 'deep one')) lightIdol(g, i.loc)
}
/** A Brood engages you: 1 doom on its parent, or the parent attacks you (a sleeper can't attack). */
function maelAfterEngage(g: Game, e: Enemy, i: Investigator) {
	if (e.code !== MAEL.dagonBrood && e.code !== MAEL.hydraBrood) return
	const p = ancientOf(g, e.code)
	if (!p) return
	if (slumbering(p)) return maelDoom(g, p)
	g.prompt = {
		kind: 'choose', inv: i.idx, title: `${nameOf(e.code)} engages you: what does ${nameOf(p.code)} do?`,
		options: [{ id: 'doom', label: `Place 1 doom on ${nameOf(p.code)}` }, { id: 'attack', label: `${nameOf(p.code)} attacks you (${(card(p.code) as { dmg?: number }).dmg} damage, ${(card(p.code) as { hor?: number }).hor} horror)`, code: p.code }],
		then: 'maelBrood', data: p.uid,
	}
}
function maelDoom(g: Game, e: Enemy) {
	e.doom++
	say(g, `1 doom on ${nameOf(e.code)} (${e.doom}).`)
}
function maelHunters(g: Game) {
	const f = g.mael!
	for (const e of g.enemies) {
		if (e.engaged != null || e.exhausted || !e.loc || slumbering(e) || !/Hunter\./.test(card(e.code).text ?? '')) continue
		// Aquatic Abomination: while it moves, fully flooded locations are connected to one another
		const next = (id: string) => {
			const l = loc(g, id)!
			const near = connected(g, id)
			return e.code === MAEL.abomination && l.flood === 2 ? [...new Set([...near, ...g.locs.filter((x) => x !== l && x.flood === 2).map((x) => x.id)])] : near
		}
		const dist = (from: string) => {
			const d: Record<string, number> = { [from]: 0 }
			const q = [from]
			while (q.length) {
				const cur = q.shift()!
				for (const x of next(cur)) if (d[x] == null) (d[x] = d[cur] + 1), q.push(x)
			}
			return d
		}
		const d = dist(e.loc)
		const to = active(g).filter((i) => i.loc && d[i.loc] != null).sort((a, b) => d[a.loc!] - d[b.loc!] || Number(b.idx === g.lead) - Number(a.idx === g.lead))[0]
		if (!to || !d[to.loc!]) continue
		const back = dist(to.loc!)
		const step = next(e.loc).sort((a, b) => (back[a] ?? 99) - (back[b] ?? 99))[0]
		if (!step) continue
		e.loc = step
		if (e.code === MAEL.abomination) f.held.push(e.uid)
		say(g, `${nameOf(e.code)} hunts toward ${to.name}.`)
	}
	engageAll(g)
}

// ---------------------------------------------------------------- chaos tokens
function maelToken(g: Game, tok: string, i: Investigator, hard: boolean): { v: number; note: string } | null {
	switch (tok) {
		case 'skull': {
			const dry = g.locs.filter((l) => !l.flood && hasTrait(l.code, "y'ha-nthlei")).length
			return { v: (hard ? -2 : -1) - (dry >= 4 ? 2 : 0), note: `${dry} unflooded Y’ha-nthlei location${dry === 1 ? '' : 's'} in play (2 worse from 4 on).` }
		}
		case 'cultist':
			return { v: hard ? -4 : -3, note: 'If you fail, place 1 doom on the current agenda.' }
		case 'tablet':
			return { v: hard ? -5 : -4, note: 'If you fail, increase the flood level of your location or take 1 damage.' }
		case 'elder_thing':
			return { v: hard ? -6 : -5, note: loc(g, i.loc)?.keys.length ? 'If you fail, take 1 horror (there is a key on your location).' : '' }
	}
	return null
}
function maelTokenAfter(g: Game, tok: string, success: boolean, i: Investigator): Step[] {
	if (success) return []
	if (tok === 'cultist') return [{ k: 'maelAgendaDoom' }]
	if (tok === 'tablet') return [{ k: 'maelTablet', inv: i.idx }]
	if (tok === 'elder_thing' && loc(g, i.loc)?.keys.length) return [{ k: 'tokenDamage', inv: i.idx, hor: 1 }]
	return []
}
/** Statues in the Deep, Forced: after you fail a test while investigating it, take 1 damage. */
function maelFailed(g: Game, t: SkillTest): Step[] {
	return t.kind === 'investigate' && loc(g, g.invs[t.inv].loc)?.code === MAEL.statues ? [{ k: 'damage', inv: t.inv, dmg: 1, hor: 0, direct: false, src: 'Statues in the Deep' }] : []
}

// ---------------------------------------------------------------- encounter cards
const assetCost = (c: InPlay) => PCARDS[c.code]?.cost ?? 0
function maelTreachery(g: Game, i: Investigator, code: string, surge: () => void): boolean {
	const name = nameOf(code)
	const l = loc(g, i.loc)!
	switch (code) {
		case MAEL.evils:
			g.encDiscard.push(code)
			now(g, { k: 'maelAgendaDoom' })
			return true
		case MAEL.depths: {
			g.encDiscard.push(code)
			const x = shroud(g, l)
			const rise = l.flood < floodMax(l)
			const worth = lairAssets(i).reduce((n, c) => n + assetCost(c), 0)
			if (!rise && worth < x) return (say(g, 'Treacherous Depths: neither can happen.'), true)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Treacherous Depths (Peril): you must either',
				options: [
					{ id: 'flood', label: `Increase the flood level of ${nameOf(l.code)}`, disabled: !rise },
					{ id: 'assets', label: `Discard assets with a total cost of at least ${x}${worth < x ? ` (yours come to ${worth})` : ''}`, disabled: worth < x },
				],
				then: 'maelDepths', data: x,
			}
			return true
		}
		case MAEL.conspiracy:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 2 + sanctumsKeyed(g), 'treachery', name, { onFail: [{ k: 'maelConspiracy', inv: i.idx }] }))
			return true
		case MAEL.thalassophobia: {
			g.encDiscard.push(code)
			const wet = active(g).filter((x) => (loc(g, x.loc)?.flood ?? 0) > 0)
			if (!wet.length) surge()
			else now(g, ...wet.map((x) => ({ k: 'damage', inv: x.idx, dmg: 0, hor: 1, direct: loc(g, x.loc)!.flood === 2, src: name })))
			return true
		}
		case REEF.pull: {
			g.encDiscard.push(code)
			if (!i.hand.length) return (surge(), true)
			const c = i.hand[pick(i.hand.length, rng(g))]
			discardFromHand(g, i, c)
			const x = PCARDS[c.code]?.cost ?? 0
			say(g, `Psychic Pull: ${i.name} loses ${nameOf(c.code)} (cost ${x}).`)
			now(g, testStep(g, i, 'w', x, 'treachery', name, { onFail: [{ k: 'maelLose', inv: i.idx }] }))
			return true
		}
		case LAIR.tidal:
		case LAIR.syzygy:
			return lairTreachery(g, i, code, surge)
	}
	return false
}

// ---------------------------------------------------------------- agendas and acts
function maelAgenda(g: Game) {
	const stage = g.agenda.stage
	lightNotice(g, MAEL.agendas[stage - 1], 'agenda')
	clearDoom(g)
	g.agenda.doom = 0
	if (stage === 1) {
		g.agenda.stage = 2
		const extra = [REEF.lloigor, MAEL.abomination].filter((c) => g.setAside.includes(c))
		for (const c of extra) take(g.setAside, c)
		g.encDeck = shuffle([...g.encDeck, ...g.encDiscard, ...extra], rng(g))
		g.encDiscard = []
		return say(g, 'Something new prowls the dark waters.')
	}
	if (stage === 2) {
		g.agenda.stage = 3
		for (const e of g.enemies.filter(slumbering)) maelWake(g, e)
		return
	}
	g.steps = []
	g.test = null
	later(g, { k: 'end', res: 'R8' })
}
/** Act 1b: the tunnels are gone; the city by number of investigators, its lairs and their sleepers. */
function maelAct(g: Game) {
	if (!maelReady(g)) return
	const f = g.mael!
	lightNotice(g, MAEL.act, 'act')
	g.act.stage = 2
	f.asked = false
	const gate = byCode(g, MAEL.gateway)!
	for (const l of g.locs.filter((l) => l !== gate)) {
		if (l.revealed && !l.clues && ENC[l.code]?.victory) g.victory.push(l.code)
		for (const e of g.enemies.filter((e) => e.loc === l.id)) {
			if (ENC[e.code]) g.encDiscard.push(e.code)
			else (g.invs[e.owner ?? -1] ?? leader(g)).discard.push({ uid: e.uid, code: e.code })
		}
		g.enemies = g.enemies.filter((e) => e.loc !== l.id)
		f.out.push(...l.hiddenKeys)
	}
	g.locs = [gate]
	f.out.push(...g.keysAside.down)
	g.keysAside.down = []
	const rooms = shuffle([MAEL.halls, MAEL.halls, MAEL.vault, MAEL.vault, MAEL.corridors, MAEL.corridors, MAEL.corridors], rng(g))
	const sanctums = shuffle(Object.keys(SANCTUMS), rng(g))
	MAEL_CITY[Math.min(4, players(g))].forEach((row, y) =>
		[...row].forEach((c, x) => {
			if (c === 'G') (gate.x = x), (gate.y = y)
			if (c === 'Y') addLoc(g, rooms.shift()!, x, y).flood = 1
			if (c === 'S') addLoc(g, sanctums.shift()!, x, y).flood = 2
			if (c === 'H') addLoc(g, MAEL.hydraLair, x, y)
			if (c === 'D') addLoc(g, MAEL.dagonLair, x, y)
		}),
	)
	say(g, 'Y’ha-nthlei: a city of alien halls under the sea.')
	for (const c of [MAEL.hydra, MAEL.dagon]) take(g.setAside, c)
	maelSpawn(g, MAEL.hydra, byCode(g, MAEL.hydraLair)!.id)
	const dagon = maelSpawn(g, MAEL.dagon, byCode(g, MAEL.dagonLair)!.id)
	if (f.flags.includes('dagon_has_awakened')) maelWake(g, dagon)
	else notice(g, { kind: 'notice', style: 'card', title: 'Dagon', code: MAEL.dagon, text: card(MAEL.dagon).text })
	if (g.agenda.stage < 3) notice(g, { kind: 'notice', style: 'card', title: 'Hydra', code: MAEL.hydra, text: card(MAEL.hydra).text })
}
function maelEnding(g: Game, res: string) {
	const f = g.mael!
	const log: string[] = []
	const chain = res === 'no_resolution' ? ['no_resolution', 'R8'] : [res]
	let bonusXp = 0
	const hurt = (kind: 'physical' | 'mental') => { for (const i of g.invs) i[kind] += 2 }
	if (res === 'R1') {
		log.push('The investigators escaped Y’ha-nthlei.', '#escaped_yhanthlei')
		g.victory.push(MAEL.dagonAwake, MAEL.hydraAwake)
		hurt('physical')
		const won = f.done.includes('v1')
		chain.push(won ? 'R2' : 'R3')
		log.push(...(won ? ['The plot of the Deep Ones was thwarted.', '#plot_of_the_deep_ones_was_thwarted'] : ['The flood has begun.', '#flood_has_begun']))
		const harper = f.done.includes('v2')
		if (won && harper) log.push('Agent Harper’s mission is complete.', '#agent_harpers_mission_is_complete')
		else if (won && f.done.includes('v3')) log.push('The riches of the deep are lost forever.', '#riches_of_the_deep_are_lost_forever')
		else if (harper) log.push('Agent Harper’s mission is complete… but at what cost?', '#agent_harpers_mission_is_complete_at_what_cost')
		else if (f.done.includes('v3')) log.push('The riches of the deep are destroyed… but at what cost?', '#riches_of_the_deep_are_destroyed_at_what_cost')
		if (harper || f.done.includes('v3')) {
			chain.push(won ? (harper ? 'R4' : 'R5') : harper ? 'R6' : 'R7')
			if (won) bonusXp = 3
			else hurt('mental')
		}
	} else log.push('The Deep Ones have flooded the Earth.', '#deep_ones_have_flooded_the_earth', 'Each investigator is killed.')
	log.push(...f.notes)
	const last = chain[chain.length - 1]
	g.over = { resolution: last, xp: 0, bonusXp, trauma: {}, log, chain }
	return last
}

// ---------------------------------------------------------------- steps
function maelStep(g: Game, s: Step) {
	const f = g.mael!
	const i = s.inv != null ? g.invs[s.inv] : undefined
	const l = loc(g, i?.loc ?? null)
	const there = loc(g, s.choice ?? null)
	const gone = !i || isOut(i)
	const lead = leader(g)
	switch (s.k) {
		case 'maelKeyAsk':
			if (g.invs.length === 1) return now(g, { k: 'maelKey', choice: '0', data: s.key })
			g.prompt = { kind: 'choose', inv: lead.idx, title: `You already have the ${s.key} key: who carries it?`, options: g.invs.map((x) => ({ id: String(x.idx), label: x.name, code: x.code })), then: 'maelKey', data: s.key }
			return
		case 'maelKey': {
			const x = g.invs[Number(s.choice)]
			take(g.keysAside.up, s.data)
			x.keys.push(s.data)
			return say(g, `${x.name} carries the ${s.data} key.`)
		}
		case 'maelGateAsk':
			if (!maelReady(g)) return
			g.prompt = {
				kind: 'choose', inv: lead.idx, title: 'You are all at the Gateway with the blue, red, green and yellow keys. Enter Y’ha-nthlei?',
				text: 'The tunnels are removed from the game, with everything still in them: enemies, clues, and any key you left behind (purple, white and black are useful in the city). You can also enter later, from the Gateway.',
				options: [{ id: 'yes', label: 'Enter Y’ha-nthlei', code: MAEL.gateway }, { id: 'no', label: 'Not yet' }], then: 'maelGate',
			}
			return
		case 'maelGate':
			if (s.choice === 'yes') maelAct(g)
			return
		case 'maelLeaveAsk': {
			if (!f.acts.length) return now(g, { k: 'maelLeave', choice: 'go' })
			g.prompt = {
				kind: 'choose', inv: lead.idx, title: 'One objective is done, another is still open. Escape now, or stay for it?',
				options: [...f.acts.map((v) => ({ id: 'stay', label: `Stay: ${{ v1: 'drain the city', v2: 'recover the riches', v3: 'collapse the vault' }[v]}`, code: MAEL.city[v] })), { id: 'go', label: 'Escape Y’ha-nthlei now (→R1)', code: MAEL.gateway }], then: 'maelLeave',
			}
			return
		}
		case 'maelLeave':
			if (s.choice !== 'go') return
			g.steps = []
			g.test = null
			return later(g, { k: 'end', res: 'R1' })
		case 'maelHarperAsk':
			g.prompt = {
				kind: 'choose', inv: lead.idx, title: '“I still have a job to do. Are you going to get in my way?”',
				options: [{ id: 'v2', label: 'Help Agent Harper complete her mission', code: MAEL.city.v2 }, { id: 'v3', label: 'Defy Agent Harper', code: MAEL.city.v3 }], then: 'maelHarper',
			}
			return
		case 'maelHarper': {
			const v = s.choice as 'v2' | 'v3'
			f.acts.push(v)
			say(g, v === 'v2' ? 'You will help Agent Harper: recover the riches of the Deep Ones.' : 'You defy Agent Harper: collapse the vault with the riches in it.')
			if (v === 'v3')
				for (const x of g.invs) {
					x.deck = x.deck.filter((c) => c.code !== ELINA.harper)
					x.hand = x.hand.filter((c) => c.code !== ELINA.harper)
					x.discard = x.discard.filter((c) => c.code !== ELINA.harper)
					x.play = x.play.filter((c) => c.code !== ELINA.harper)
				}
			return
		}
		case 'maelEvade': {
			const e = enemy(g, s.enemy)
			if (!e) return
			e.exhausted = true
			e.engaged = null
			say(g, `${nameOf(e.code)} is evaded.`)
			return now(g, { k: 'maelEcho', enemy: e.uid, inv: s.inv })
		}
		// Dagon and Hydra, awake: after they are evaded or dealt damage, do the same to a copy of their Brood
		case 'maelEcho': {
			const e = enemy(g, s.enemy)
			if (!e || !isAncient(e) || slumbering(e) || !lead) return
			const at = g.enemies.filter((x) => x.code === (isDagon(e) ? MAEL.dagonBrood : MAEL.hydraBrood))
			if (!at.length) return
			if (at.length === 1) return now(g, { k: 'maelEchoTo', inv: s.inv ?? lead.idx, choice: String(at[0].uid), data: s.n })
			g.prompt = { kind: 'choose', inv: s.inv ?? lead.idx, title: `${nameOf(e.code)} was ${s.n ? `dealt ${s.n} damage` : 'evaded'}: do the same to which Brood?`, options: at.map((x) => ({ id: String(x.uid), label: `${nameOf(x.code)} at ${lightName(loc(g, x.loc)!)}${x.engaged != null ? `, engaged with ${g.invs[x.engaged].name}` : ''}`, code: x.code })), then: 'maelEchoTo', data: s.n }
			return
		}
		case 'maelEchoTo': {
			const e = enemy(g, Number(s.choice))
			if (!e) return
			if (s.data) return now(g, { k: 'hitEnemy', inv: s.inv, enemy: e.uid, n: s.data, src: 'enc' })
			e.exhausted = true
			e.engaged = null
			return say(g, `${nameOf(e.code)} is evaded too.`)
		}
		case 'maelVault': {
			const e = enemy(g, Number(s.choice))
			if (!e) return
			e.exhausted = true
			e.engaged = null
			e.loc = s.data
			f.stalled.push(e.uid)
			return say(g, `${nameOf(e.code)} is locked in the Vault of Riches: it does not ready in the next upkeep phase.`)
		}
		case 'maelStrike':
			return now(g, { k: 'hitEnemy', inv: s.inv, enemy: Number(s.choice), n: 3, src: MAEL.hydraLair })
		case 'maelSoothed': {
			const e = enemy(g, s.enemy)
			if (!e || !slumbering(e) || gone) return
			if (!e.doom || e.exhausted) {
				if (e.doom) return now(g, { k: 'maelSoothe', choice: 'doom', data: e.uid })
				return now(g, { k: 'maelSoothe', choice: 'exhaust', data: e.uid })
			}
			g.prompt = { kind: 'choose', inv: i.idx, title: `${nameOf(e.code)} settles`, options: [{ id: 'exhaust', label: `Exhaust ${nameOf(e.code)}: no doom from sleeping this round` }, { id: 'doom', label: `Remove 1 of the ${e.doom} doom` }], then: 'maelSoothe', data: e.uid }
			return
		}
		case 'maelSoothe': {
			const e = enemy(g, s.data)
			if (!e) return
			if (s.choice === 'doom') e.doom = Math.max(0, e.doom - 1)
			else e.exhausted = true
			return say(g, s.choice === 'doom' ? `1 doom is removed from ${nameOf(e.code)}.` : `${nameOf(e.code)} sleeps on (exhausted).`)
		}
		case 'maelStirred': {
			const e = enemy(g, s.enemy)
			if (e && (g.test?.by ?? 0) >= 3) maelDoom(g, e)
			return
		}
		case 'maelDrain': {
			if (gone || !there) return
			const n = players(g)
			if (s.data.verb === 'drain') {
				if (gearSpend(g, s.data.arg, n, i.idx)) return
			} else {
				const e = enemy(g, Number(s.data.arg))
				if (!e || e.damage < n) return
				e.damage -= n
				say(g, `${n} damage is removed from ${nameOf(e.code)}.`)
			}
			return drain(g, there)
		}
		case 'maelSpawnAt':
			return void maelSpawn(g, s.data, s.choice)
		case 'maelBrood': {
			const e = enemy(g, s.data)
			if (!e || gone) return
			if (s.choice === 'doom') return maelDoom(g, e)
			return now(g, { k: 'attack', enemy: e.uid, inv: i.idx, exhaust: false, force: true })
		}
		case 'maelAgendaDoom':
			g.agenda.doom++
			say(g, '1 doom is placed on the agenda.')
			return now(g, { k: 'checkDoom' })
		case 'maelTablet':
			if (gone || !l) return
			if (l.flood >= floodMax(l)) return now(g, { k: 'tokenDamage', inv: i.idx, dmg: 1 })
			g.prompt = { kind: 'choose', inv: i.idx, title: 'The tablet: you must either', options: [{ id: 'flood', label: `Increase the flood level of ${nameOf(l.code)}` }, { id: 'dmg', label: 'Take 1 damage' }], then: 'maelTabletPay' }
			return
		case 'maelTabletPay':
			if (gone || !l) return
			if (s.choice === 'flood') return void raiseFlood(g, l)
			return now(g, { k: 'tokenDamage', inv: i.idx, dmg: 1 })
		case 'maelDepths':
			if (gone || !l) return
			if (s.choice === 'flood') return void raiseFlood(g, l)
			return now(g, { k: 'maelTollAsk', inv: i.idx, left: s.data })
		case 'maelTollAsk': {
			if (gone || s.left <= 0) return
			const at = lairAssets(i)
			if (at.length) g.prompt = { kind: 'choose', inv: i.idx, title: `Treacherous Depths: discard assets worth ${s.left} more`, options: at.map((c) => ({ id: String(c.uid), label: `${nameOf(c.code)} (cost ${assetCost(c)})`, code: c.code })), then: 'maelToll', data: s.left }
			return
		}
		case 'maelToll': {
			const c = i?.play.find((x) => x.uid === Number(s.choice))
			if (!i || !c) return
			say(g, `${i.name} loses ${nameOf(c.code)} to the depths.`)
			discardInPlay(g, i, c)
			return now(g, { k: 'maelTollAsk', inv: i.idx, left: s.data - assetCost(c) })
		}
		case 'maelConspiracy': {
			if (gone) return
			const d = distances(g, i.loc!)
			const at = g.enemies.filter((e) => isAncient(e) && e.loc && d[e.loc] != null)
			const near = Math.min(...at.map((e) => d[e.loc!]))
			// the nearest one, if it is awake (a sleeper cannot attack)
			const e = at.find((x) => d[x.loc!] === near && !slumbering(x))
			if (!e) return now(g, { k: 'maelAgendaDoom' })
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Conspiracy of Deep Ones (Peril): you must either', options: [{ id: 'doom', label: 'Place 1 doom on the current agenda (it may advance)' }, { id: 'attack', label: `${nameOf(e.code)} attacks you`, code: e.code }], then: 'maelConspire', data: e.uid }
			return
		}
		case 'maelConspire':
			if (s.choice === 'doom') return now(g, { k: 'maelAgendaDoom' })
			return now(g, { k: 'attack', enemy: s.data, inv: s.inv, exhaust: false, force: true })
		case 'maelLose':
			if (gone) return
			return loseAction(g, i, f.lose)
		// the end of the investigation phase: an investigator in a ready sleeper's lair disturbs it
		case 'maelInvEnds':
			for (const e of g.enemies.filter((e) => slumbering(e) && !e.exhausted)) {
				const home = byCode(g, isDagon(e) ? MAEL.dagonLair : MAEL.hydraLair)
				if (home && active(g).some((x) => x.loc === home.id)) maelDoom(g, e)
			}
			return
		case 'maelEnemyEnds':
			for (const uid of f.massive) {
				const e = enemy(g, uid)
				if (e) e.exhausted = true
			}
			f.massive = []
			return lloigorFeeds(g)
	}
}
