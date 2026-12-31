import type { Skill } from '../data/data'
import type { TestMods } from './cards'

export type Key = 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'black' | 'white'
export const PHASES = ['mythos', 'investigation', 'enemy', 'upkeep'] as const
export type Phase = typeof PHASES[number]
export type Difficulty = 'easy' | 'standard' | 'hard' | 'expert'

export interface PlayerCard {
	uid: number
	code: string
}
export interface InPlay extends PlayerCard {
	owner: number
	exhausted: boolean
	damage: number
	horror: number
	uses: number
	useKind: string
	doom: number
	clues: number
	/** encounter treacheries in a threat area */
	enc?: boolean
	/** turned facedown: blank (Roland Banks' Directives); missing in games saved before December 24, 2026 */
	down?: boolean
}

export interface Investigator {
	idx: number
	code: string
	name: string
	skills: Record<Skill, number>
	hp: number
	san: number
	damage: number
	horror: number
	resources: number
	clues: number
	/** the whole deck this scenario began with (what the campaign log keeps); missing in games saved before December 23, 2026 */
	start?: string[]
	deck: PlayerCard[]
	hand: PlayerCard[]
	discard: PlayerCard[]
	play: InPlay[]
	threat: InPlay[]
	loc: string | null
	/** where this round began (Monterey Jack); missing until the next round in games saved before December 24, 2026 */
	from?: string | null
	actions: number
	turnDone: boolean
	defeated: boolean
	resigned: boolean
	keys: Key[]
	/** struggle for air: began the turn at a fully flooded location */
	gasping: boolean
	/** entered an unflooded or partially flooded location this turn */
	breathed: boolean
	/** once-per-round / once-per-phase markers */
	used: string[]
	/** temporary skill boosts for the current test */
	physical: number
	mental: number
	/** draws a basic weakness shuffled in at setup etc. */
	mulligan: boolean
	/** doom on the investigator card (The Silent Heath: Dawn of the Final Day ended without a resolution) */
	doom?: number
	/** the events beneath Sefina Rousseau, the cards beneath George Barnaby, Gloria Goldberg (encounter cards) or Subject 5U-21's Ravenous; missing in games saved before December 24, 2026 */
	beneath?: (PlayerCard & { owner?: number })[]
	/** what Subject 5U-21 devoured with Uncontrolled Hunger faceup: set aside (the rest is `beneath` Ravenous) */
	eaten?: (PlayerCard & { owner?: number })[]
	/** Backpack: the cards attached to each one whose search is over (`uid`: the Backpack), playable as if in hand; missing in games saved before December 29, 2026 */
	packs?: { uid: number; cards: PlayerCard[] }[]
	/** Lola Hayes' role (a class, or neutral); missing until she has chosen one */
	role?: string
}

export interface Location {
	id: string
	code: string
	revealed: boolean
	clues: number
	doom: number
	flood: 0 | 1 | 2
	keys: (Key | '?')[]
	hiddenKeys: Key[] // the real colours of facedown keys ('?'), same order
	x: number
	y: number
	/** Written in Rock: resources on the location, as scraps */
	scrap?: number
	/** Hemlock House: resources on the location, as seals */
	seal?: number
	/** Into the Maelstrom: a Sanctum drained by its key cannot be flooded again */
	dry?: boolean
}

export interface Enemy {
	uid: number
	code: string
	damage: number
	doom: number
	exhausted: boolean
	engaged: number | null
	loc: string | null
	keys: Key[]
	/** Hemlock House: an enemy-location — the enemy is this location (by id) and never moves */
	site?: string
	/** clues on the enemy (The Vanishing of Elina Harper: the Suspects) */
	clues?: number
	/** River of Blood: resources on Julia Stern, as snares */
	snares?: number
	/** Tony Morgan: bounties on it */
	bounties?: number
	/** a weakness: whose deck it came from (its discard pile when it is defeated) */
	owner?: number
}

/** One piece of work for the engine. Data only, so games can be saved. */
export type Step = { k: string; [key: string]: any }

export interface Option {
	id: string
	label: string
	code?: string
	sub?: string
	disabled?: boolean
	/** with `disabled`: only to be looked at, still shown as a card */
	look?: boolean
	/** show the card's other side (an unrevealed location) */
	back?: boolean
	/** chaos tokens shown as the choice itself */
	tokens?: string[]
}

export type Prompt =
	| { kind: 'mulligan'; inv: number }
	| { kind: 'pickInv'; options: number[] }
	| { kind: 'turn'; inv: number }
	| { kind: 'commit'; inv: number }
	| { kind: 'result'; inv: number }
	| { kind: 'choose'; inv: number; title: string; text?: string; options: Option[]; then: string; data?: any; optional?: boolean }
	| { kind: 'pickHand'; inv: number; title: string; count: number; then: string; data?: any; filter?: string; optional?: boolean }
	| { kind: 'assign'; inv: number; damage: number; horror: number; direct: boolean; source: string; assignedDamage?: boolean; assignedHorror?: boolean; soaked?: boolean; suited?: boolean; atk?: boolean; aziza?: boolean; then?: Step[] }
	| { kind: 'notice'; title: string; code?: string; back?: boolean; text?: string; story?: string; style: 'location' | 'card' | 'story' | 'phase' | 'act' | 'agenda' }
	| { kind: 'manual'; inv: number; code: string; text: string }

export interface SkillTest {
	inv: number
	skill: Skill
	base: number
	diff: number
	kind: 'investigate' | 'fight' | 'evade' | 'treachery' | 'other'
	source: string
	target?: number | string
	label: string
	/** `wild`: an icon given by Minh; `bound`: committed from the discard pile by Isabelle, goes into the deck afterwards; `under`: from beneath George */
	committed: (PlayerCard & { owner?: number; wild?: number; bound?: boolean; under?: boolean })[]
	bonus: number
	bonusNotes: string[]
	extraDamage: number
	extraClues: number
	token?: string
	tokenValue?: number
	tokenNote?: string
	autoFail?: boolean
	autoFailOn?: string
	total?: number
	success?: boolean
	by?: number
	onWin: Step[]
	onFail: Step[]
	after: Step[]
	/** a parley attempt (Hemlock Vale: the cultist and elder thing tokens care) */
	parley?: boolean
	/** a second token revealed by the elder thing during a parley */
	token2?: string
	/** Fang of Zburamoarte / Sanguine Song: reveal 2 tokens and resolve both; what each blood token revealed adds */
	twice?: boolean
	perBlood?: 'damage' | 'clue'
	/** Bloodthirst: seal every blood token revealed, not just one on a failure */
	sealAll?: boolean
	/** every token revealed during the test, in order (curse and bless tokens chain) */
	seen?: string[]
	/** every token as drawn, in any scenario; `before` is the test as it stood then, for cancelling or replacing one */
	draws?: string[]
	before?: { test: SkillTest; bag: string[] }
	/** Mandy is still searching for her elder sign: the result is not final */
	open?: boolean
	/** how many times tokens were revealed anew (Wendy, Mateo, Silas) */
	again?: number
	/** tokens due beyond the usual one, and tokens cancelled that stay out until the test ends (Jacqueline, Agatha) */
	extra?: number
	aside?: string[]
	/** the bless token resolved was a sealed one: it goes back into the bag (Father Mateo) */
	keepBless?: boolean
	/** bless and curse tokens revealed without effect (Wendy's elder sign) */
	shown?: string[]
	/** what the card used for this test adds, and that card in play (`cardTest`) */
	mods?: TestMods
	with?: number
	/** the code of that card */
	own?: string
	/** a base value of its own ("Skids" gambling): only wild boosts help */
	flat?: boolean
}

/** The Feast of Hemlock Vale: the day, the residents and the codex. */
export interface ValeState {
	day: number
	time: 'day' | 'night'
	/** codex entries already read this prelude ('1'…'16') */
	codex: string[]
	/** investigators who resolved Tad's General Store (codex 14), which each may do once */
	store: number[]
	/** resident story assets in play at a location (asset side faceup, nobody controls them) */
	residents: { code: string; loc: string }[]
	/** relationship levels gained this prelude, by resident key (rachel, leah, …) */
	rel: Record<string, number>
	/** why you came: 'work' adds a tablet token, 'feast' an elder thing */
	why?: 'work' | 'feast'
	/** chaos tokens added to the bag for the rest of the campaign */
	added: string[]
	/** group limits that reset each round */
	round: string[]
}

export type Dir = 'N' | 'E' | 'S' | 'W'

/** Written in Rock: the scenario reference card's scraps/switches, the rail maze and the Mine Cart. */
export interface RockState {
	/** resources on the scenario reference card: scraps during act 1, switches during act 2 */
	ref: number
	/** rail icons printed on each Rail location (by location id), e.g. 'NE' */
	rails: Record<string, string>
	/** the Mine Cart: its location and the way its rail icon faces (act 2) */
	cart: { loc: string; dir: Dir } | null
	/** act 2 spaces (x,y) that can hold a location; those without one are empty spaces */
	spaces: [number, number][]
	/** switch reactions spent this phase (group limit twice per phase) */
	switchUses: number
	/** residents under an investigator's control (their story asset side) */
	allies: { code: string; owner: number }[]
	/** damage and horror on resident story assets, in play or controlled (by code) */
	hurt: Record<string, { d: number; h: number }>
	/** the Prismatic Shard story asset: at a location, or controlled */
	shard: { loc: string | null; owner: number | null; uses: number; exhausted: boolean }
	/** cards attached to locations (Cave-In, Obscuring Fog) */
	attached: { uid: number; code: string; loc: string }[]
	/** group limits and once-per-scenario markers (e.g. 'station@game', 'bridge@round', 'codex5') */
	used: string[]
	/** investigators who have moved this round (Calcification) */
	moved: number[]
	/** brilliance on each Chroma Blight (by its uid) */
	brilliance: Record<number, number>
	/** campaign log notes made during the scenario */
	notes: string[]
}

/** The Twisted Hollow (Night 1): darkness, the Woods deck, the pursuit area and the Vale Lantern. */
export interface HollowState {
	/** resources under "Darkness Level" on the scenario reference card */
	dark: number
	/** the Woods deck, top card first (Western Woods side faceup) */
	woods: string[]
	/** enemies in the pursuit area (out of play; they keep their tokens) */
	pursuit: Enemy[]
	/** the Vale Lantern: with or without the Boon trait, Lit or Unlit, controlled or lying at a location */
	lantern: { boon: boolean; lit: boolean; owner: number | null; loc: string | null; exhausted: boolean }
	/** residents under an investigator's control (Dr. Rosa Marquez, Bertie, Judith, Theo) */
	allies: { code: string; owner: number }[]
	/** damage and horror on resident story assets (by code) */
	hurt: Record<string, { d: number; h: number }>
	/** residents set aside, out of play */
	aside: string[]
	/** Wall of Thorns attached to locations */
	attached: { uid: number; code: string; loc: string }[]
	/** overgrowth on each Poisonblossom (by uid) */
	growth: Record<number, number>
	/** codex entries read ('omega', 'theta', 'sigma') and limits ('meadow0@round', 'bertie@round') */
	used: string[]
	/** campaign log keys recorded during the scenario */
	notes: string[]
	/** unrevealed locations whose revealed side the investigators have looked at */
	peeked: string[]
	/** investigators who have drawn from their deck this round (Psychotropic Spores) */
	drew: number[]
	/** Judith's extra fight / Theo's extra move, used this turn (by investigator) */
	extra: Record<number, string[]>
	/** Massive enemies that attacked this enemy phase (they exhaust when the phase's attacks are done) */
	massive: number[]
	/** the investigator who read codex Σ */
	bravest?: number
	/** an investigator resigned with Bertie Musgrave under their control */
	bertieOut?: boolean
}

/** Dawn of the Final Day (Day 3 prelude): Simeon's fireworks, Tad's, Theo's package, Judith under control, The Bliss.
 * The codex's bonus experience, notes and flags live in `Game.dawn` (shared with Dawn of the Second Day). */
export interface FinalState {
	/** Simeon's plan is underway (from Dawn of the Second Day): codex 10, 11, 14 and 15 hide fireworks */
	plan: boolean
	/** fireworks hidden: tallies next to "the plan is underway" */
	fireworks: number
	/** codex 14 without the plan: investigators who have read it (each may once) */
	store: number[]
	/** "you are delivering a package" (codex 8 → codex 16) */
	package: boolean
	/** residents under an investigator's control (Judith, codex 7) */
	allies: { code: string; owner: number }[]
	/** Judith's extra fight action, used this turn (by investigator) */
	extra: Record<number, string[]>
	/** the act was flipped (The Bliss): by whom, and what it cost them */
	bliss: { inv: number; madness?: string; trauma?: boolean } | null
	/** residents' names that were crossed out or never recorded: removed from the game */
	gone: string[]
}

/** The Final Evening: how the investigators answered Mother Rachel, who is with them, and the agenda swap. */
export interface EveState {
	/** believed Mother Rachel, lied to her, or interrupted the feast (with Dr. Marquez) */
	choice: 'believed' | 'lied' | 'interrupted' | null
	/** residents (and Dr. Marquez) under an investigator's control */
	allies: { code: string; owner: number }[]
	/** Judith's extra fight action / Theo's extra move action, used this turn (by investigator) */
	extra: Record<number, string[]>
	/** Lambs to the Slaughter replaced Around the Table (codex 1, believed) */
	lambs: boolean
	/** "the Hemlocks are hashing it out" (codex 13 may be read again) */
	hashing: boolean
	/** residents set aside, out of play (keys) */
	aside: string[]
	/** whose deck Dr. Marquez was taken from (interrupted the feast) */
	marquezFrom: number | null
}

/** Dawn of the Second Day: what the prelude's codex entries have done so far. */
export interface DawnState {
	/** bonus experience earned this prelude, by investigator (not spendable until after the next scenario) */
	xp: number[]
	/** campaign log lines for the end screen */
	notes: string[]
	/** campaign log keys recorded this prelude (william_took_heart, plan_is_underway, curse_opening:<code>…) */
	flags: string[]
	/** the campaign log keys from earlier scenarios (mother_rachel_intervened, ate:<code>…) */
	log: string[]
	/** residents whose names are crossed out (removed from the game), by key */
	gone: string[]
	/** codex 10: an investigator is "running an errand" */
	errand: boolean
	/** codex 14 (Tad's): open, read without an errand (open again once running one), or done */
	store: 'open' | 'errand' | 'done'
	/** the act was flipped (A Mistake → codex 17) */
	flipped: boolean
	/** investigators who finished their meal (The Hemlock Curse) and who didn't (Gnawing Hunger) */
	ate: number[]
	hungry: number[]
	/** fatigue: the chaos tokens swapped for one a value lower, [old, new] */
	fatigue: [string, string][]
}

/** Hemlock House: the Predatory House, seals, the residents and the house's attachments. */
export interface HouseState {
	/** the predation bag (after agenda 1 advances) and the tokens set aside from it */
	pred: string[]
	predAside: string[]
	bagMade: boolean
	/** act 2: The Heart of the House or Against the House */
	act2?: 'heart' | 'against'
	/** residents under an investigator's control (William Hemlock, Judith Park) */
	allies: { code: string; owner: number }[]
	/** damage and horror on resident story assets (by code) */
	hurt: Record<string, { d: number; h: number }>
	/** residents removed from the game or set aside */
	aside: string[]
	/** Judith's extra fight action, used this turn (by investigator) */
	extra: Record<number, string[]>
	/** Massive enemies that attacked this enemy phase (they exhaust when the phase's attacks are done) */
	massive: number[]
	/** codex entries read and markers ('c4', 'c4asked', 'c7', 'c7asked', 'sigma', 'theta', 'c6', 'c8') */
	codex: string[]
	/** Fire! and Locked Door attached to locations */
	attached: { uid: number; code: string; loc: string }[]
	/** Fungal Rot (in a threat area) attached to an asset (uid) */
	rot: { uid: number; asset: number }[]
	/** copies of Desiccation next to the agenda deck */
	desiccation: number
	/** locations with a secret passage (a horror token) and the Libraries that found one */
	passages: string[]
	libraries: string[]
	/** enemy-locations defeated (in the victory display) */
	defeated: number
	/** limits: 'parlor@round', 'wash<id>@turn', 'foyer@turn', 'desic@round' */
	used: string[]
	/** actions to lose at the start of an investigator's next turn (Downpour in the mythos phase) */
	lose: Record<number, number>
	/** campaign log lines recorded during the scenario */
	notes: string[]
	/** bonus experience each investigator has earned */
	xp: number
	/** codex 6: cancel the next predation */
	cancelPred?: boolean
}

/** The Longest Night (Night 2): the siege of Atwood Farm — The Captives, barriers, decoys and traps, the Enemy deck. */
export interface NightState {
	/** damage on The Captives story asset (10 health; at 10 they are defeated) and doom placed on it */
	captives: number
	captiveDoom: number
	/** barriers (resource tokens) between two connected locations: key 'idA|idB' (sorted) → how many */
	barriers: Record<string, number>
	/** locations with a decoy (horror token) and with a trap (damage token); limit 1 each per location */
	decoys: string[]
	traps: string[]
	/** the Enemy deck (top card first) and its own discard pile */
	enemyDeck: string[]
	enemyDiscard: string[]
	/** codex 6: the next time an investigator would draw from the Enemy deck, that card is discarded instead */
	cancelDraw?: boolean
	/** residents (and Ajax) under an investigator's control */
	allies: { code: string; owner: number }[]
	/** damage and horror on resident story assets (by code) */
	hurt: Record<string, { d: number; h: number }>
	/** residents set aside or removed */
	aside: string[]
	/** Judith's extra fight / Theo's extra move, used this turn (by investigator) */
	extra: Record<number, string[]>
	/** Massive enemies that attacked this enemy phase (they exhaust when the phase's attacks are done) */
	massive: number[]
	/** codex entries read: 'c2'…'c8', 'theta', 'omega' */
	codex: string[]
	/** Fire! and Obscuring Fog attached to locations */
	attached: { uid: number; code: string; loc: string }[]
	/** Fungal Rot (in a threat area) attached to an asset (uid) */
	rot: { uid: number; asset: number }[]
	/** copies of Desiccation next to the agenda deck */
	desiccation: number
	/** actions to lose at the start of an investigator's next turn (Downpour outside their turn) */
	lose: Record<number, number>
	/** limits: 'farm@round', 'fire<id>@round', 'vine<inv>@turn', 'bloodied@game'… */
	used: string[]
	/** enemies a decoy stopped: they cannot ready for the rest of the round */
	stalled: number[]
	/** where each location sits around the farmhouse (location id → 'north', 'far west'…) */
	spots: Record<string, string>
	/** campaign log lines and keys recorded during the scenario */
	notes: string[]
	flags: string[]
	/** A Final Sacrifice: 'trauma', or the key of the resident who sacrificed themselves */
	sacrifice?: string
}

/** The Silent Heath (Day 3 survey): the cards beneath locations, the Crystal Remains, the Brood Queen, the codex. */
export interface HeathState {
	/** cards facedown beneath each location (by location id), top card first: encounter cards, Lairs, Crystal Remains */
	beneath: Record<string, string[]>
	/** the top card beneath a location that the investigators have looked at (by location id) */
	seen: Record<string, string>
	/** the set-aside Crystal Remains, shuffled facedown */
	remainsAside: string[]
	/** the 3 set-aside Horrors in the Rock locations (unrevealed), put into play when act 1 advances */
	horrors: string[]
	/** codex entries read or closed: 'c1', 'c2', 'theta1', 'theta2', 'psi', 'omega', 'phi', 'sigma' */
	codex: string[]
	/** group limits: 'salt@round', 'larval@round', 'nursery@round', 'burrow@round' */
	used: string[]
	/** investigators who have moved this round (Calcification) */
	moved: number[]
	/** brilliance on each Chroma Blight (by its uid) */
	brilliance: Record<number, number>
	/** Fungal Rot (in a threat area) attached to an asset (uid) */
	rot: { uid: number; asset: number }[]
	/** copies of Desiccation next to the agenda deck */
	desiccation: number
	/** cards attached to locations (none so far; kept for the shared Fire!/Locked Door helpers) */
	attached: { uid: number; code: string; loc: string }[]
	lose: Record<number, number>
	/** Massive enemies that attacked this enemy phase (the Brood Queen exhausts when the phase's attacks are done) */
	massive: number[]
	extra: Record<number, string[]>
	allies: { code: string; owner: number }[]
	hurt: Record<string, { d: number; h: number }>
	aside: string[]
	/** campaign log lines recorded during the scenario */
	notes: string[]
	/** bonus experience each investigator has earned (codex 1) */
	xp: number
}

/** The Vanishing of Elina Harper: the Leads deck, the suspects and hideouts, the accusation. */
export interface ElinaState {
	/** the Suspect enemy and the Hideout location facedown beneath Finding Agent Harper */
	kidnapper: string
	hideout: string
	/** the Leads deck, top card first: Suspects, Hideouts and encounter cards shuffled in */
	leads: string[]
	/** the Leads deck was removed from the game (the accusation) */
	leadsGone: boolean
	/** Suspects and Hideouts the investigators have seen (looked at, drawn, put into play) — they can't be the answer */
	seen: string[]
	/** copies of Fog over Innsmouth and Furtive Locals next to the agenda deck */
	fog: number
	furtive: number
	/** Obscuring Fog and Locked Door attached to locations */
	attached: { uid: number; code: string; loc: string }[]
	/** limits: 'leads@round', 'harbour@round', 'green@game', 'fog@round', 'furtive@round' */
	used: string[]
	/** Innsmouth Troublemakers that do not ready during the next upkeep phase */
	stalled: number[]
	/** Massive enemies (the Angry Mob) that attacked this enemy phase */
	massive: number[]
	/** campaign log lines and keys (#flag) recorded during the scenario */
	notes: string[]
	/** the Memories Recovered from earlier scenarios */
	memories: string[]
	/** the accusation: who and where, and how many were right */
	accused?: { suspect: string; hideout: string; correct: number }
	/** where Elina Harper is held (the hideout's location id), once the accusation is made */
	elinaAt?: string
}

/** In Too Deep: barriers between the streets of a flooding Innsmouth, keys, the flashbacks. */
/** Devil Reef (The Innsmouth Conspiracy, Scenario IV): the Fishing Vessel, the islands' caves, the keys of Y'ha-nthlei. */
export interface ReefState {
	/** where the Fishing Vessel is (null: it left with the investigators who resigned) */
	vessel: string | null
	/** investigators in the Fishing Vessel */
	aboard: number[]
	/** investigators who cannot enter the vessel for the rest of the round (Stowaway) */
	noBoard: number[]
	/** the set-aside Unfathomable Depths (3 of the 6, one of each name) */
	depthsAside: string[]
	/** the agenda 1 used: v1 (a battle with a horrifying devil) or v2 */
	terror: 'v1' | 'v2'
	/** the story assets found (Flashbacks IX–XI): each follows its key (purple → Waveworn Idol, white → Awakened
	 * Mantle, black → Headdress of Y'ha-nthlei) */
	relics: Key[]
	/** purple, white or black keys placed on the act by investigators who resigned at Churning Waters */
	actKeys: Key[]
	/** the agenda 2 ran out: the tide has grown stronger */
	tide: boolean
	/** Salt Marshes: locations whose revealed side has been looked at */
	peeked: string[]
	/** copies of Aquatic Ambush next to the agenda deck */
	ambush: number
	/** copies of Malfunction attached to the Fishing Vessel */
	malfunction: number
	/** Massive enemies that attacked this enemy phase */
	massive: number[]
	/** The Terror of Devil Reef (v. II) cannot ready for the rest of the round */
	stalled: number[]
	/** Psychic Pull: these investigators lose 1 action on their next turn */
	lose: number[]
	/** limits: 'salt', 'boot-a', 'boot-b' (group, per game), 'mantle@round', 'idol@round' */
	used: string[]
	/** the Memories Recovered (from the campaign log, plus this scenario's) */
	memories: string[]
	/** the campaign log keys known at setup (mission_succeeded…) */
	flags: string[]
	/** campaign log lines and #flags recorded during the scenario */
	notes: string[]
}

/** Horror in High Gear: a car with up to two investigators in it. */
export interface Car {
	/** 07211a (Thomas Dawson's) or 07212a (Elina Harper's): its running side; the stopped side is the b */
	code: string
	loc: string
	running: boolean
	crew: number[]
	driver: number | null
	/** copies of Malfunction attached to it */
	malfunction: number
	/** Long Way Around: it cannot leave until the end of this round */
	stuck?: number
	/** locations whose "when a vehicle leaves" has been resolved for this car (once per game each) */
	paid: string[]
}
/** Horror in High Gear (The Innsmouth Conspiracy, Scenario V): the road, the cars, the chase. */
/** A Light in the Fog: the tunnels, the captives, Oceiros Marsh's attachments, who got out and how. */
export interface LightState {
	/** the 9 set-aside Tidal Tunnels, shuffled (they come into play with act 3) */
	tunnels: string[]
	/** investigators captured in the Holding Cells */
	captured: number[]
	/** unrevealed tunnels whose revealed side has been looked at */
	peeked: string[]
	/** each Worth His Salt attached to Oceiros Marsh: the round its hunter effect was last used (0: never) */
	salt: number[]
	/** enemies that cannot attack this phase (Oceiros, after Worth His Salt) */
	held: number[]
	/** investigators who lose an action at the start of their next turn (Deep One Hatchling) */
	lose: number[]
	/** the encounter card just drawn that loses surge (Deep One Nursemaid) */
	noSurge: string | null
	/** Relic story assets set aside at setup, and those added to a hand (by whom) */
	aside: string[]
	relics: { code: string; inv: number }[]
	/** black and red keys placed on the act by resigning investigators */
	actKeys: Key[]
	/** who resigned, and whether it was in the Moon Room */
	out: { inv: number; moon: boolean }[]
	used: string[]
	/** flashbacks read: 'xii', 'xiii' */
	flashbacks: string[]
	memories: string[]
	/** chaos tokens removed for the rest of the campaign */
	removed: string[]
}
/** The Lair of Dagon: what has been unlocked, the spent keys, Dagon's sleep. */
export interface LairState {
	/** which agenda 1 and 2 (the Memories Recovered decide) */
	agenda1: 'v1' | 'v2'
	agenda2: 'v1' | 'v2'
	unlocked: ('third' | 'caves' | 'depths')[]
	/** keys spent, on the scenario reference card */
	spent: Key[]
	/** Locked Doors and Stone Barriers attached to locations (an exhausted barrier lets you out) */
	attached: { uid: number; code: string; loc: string; exhausted: boolean }[]
	/** resources on Dagon (Deep in Slumber) */
	dagon: number
	massive: number[]
	/** a jailbreak: the Suspect who held Agent Harper, set aside until agenda 1 advances */
	guard: string | null
	/** Thomas Dawson came in with you: he takes up the ally slot */
	dawsonAlly: boolean
	/** what led to Resolution 1 (null: everyone resigned or was defeated) */
	how: 'act' | 'agenda' | null
	/** keys left in the hall when the caves opened */
	lost?: Key[]
	/** Teachings of the Order: effects already chosen this campaign */
	teachings: string[]
	notes: string[]
	memories: string[]
	/** the campaign log's flags (the intro reads mission_succeeded) */
	flags: string[]
}
/** Into the Maelstrom: the city of the Deep Ones, the acts in play, what the keys have done. */
export interface MaelState {
	/** the act 2 cards in play: v1 (drain the city), v2 (help Agent Harper) or v3 (defy her) — and those done */
	acts: ('v1' | 'v2' | 'v3')[]
	done: ('v1' | 'v2' | 'v3')[]
	/** keys out of the game: not used at setup, or left in the tunnels */
	out: Key[]
	/** once per game: 'sanctum:<loc>', 'vault:<loc>', 'hydra:<loc>', 'xiv' */
	used: string[]
	/** where each enemy was and how deep each location was when the engine last looked (see maelWatch) */
	where: Record<number, string>
	floods: Record<string, number>
	/** enemies that moved by hunter and cannot attack this phase (Aquatic Abomination) */
	held: number[]
	/** enemies that do not ready during the next upkeep phase (Vault of Riches) */
	stalled: number[]
	massive: number[]
	/** Psychic Pull: these investigators lose 1 action on their next turn */
	lose: number[]
	/** the way into the city was offered (again only after someone leaves the Gateway) */
	asked: boolean
	teachings: string[]
	notes: string[]
	memories: string[]
	flags: string[]
}
export interface GearState {
	/** the Road deck, top card first */
	road: string[]
	/** set-aside copies of Long Way Around */
	longWay: number
	cars: Car[]
	/** the agenda 1 used: v1 (the Terror of Devil Reef is still alive) or v2 */
	agenda1: 'v1' | 'v2'
	/** facedown locations whose revealed side has been looked at */
	peeked: string[]
	/** copies of Fog over Innsmouth next to the agenda */
	fog: number
	/** enemies that moved by hunter this phase (Hit Van cannot attack in the same phase) */
	chased: number[]
	/** The Terror of Devil Reef cannot ready for the rest of the round */
	stalled: number[]
	/** Massive enemies that attacked this enemy phase */
	massive: number[]
	/** limits: 'drive:<car>@round', 'assassin:<uid>@round' */
	used: string[]
}

export interface DeepState {
	/** barriers between two adjacent locations (edgeKey → count) */
	barriers: Record<string, number>
	/** limits: 'joe@turn'…; flashbacks read: 'v', 'vi', 'vii', 'viii' */
	used: string[]
	flashbacks: string[]
	/** copies of Furtive Locals next to the agenda deck (no one can parley) */
	furtive: number
	/** Innsmouth Troublemakers that do not ready during the next upkeep phase */
	stalled: number[]
	/** Massive enemies (Innsmouth Shoggoth, Angry Mob) that attacked this enemy phase */
	massive: number[]
	/** the Memories Recovered (from the campaign log, plus this scenario's) */
	memories: string[]
	/** campaign log lines and #flags recorded during the scenario */
	notes: string[]
	/** chaos tokens added / removed for the rest of the campaign */
	added: string[]
	removed: string[]
	/** Teachings of the Order: the effects already chosen this campaign */
	teachings: string[]
	/** story assets added to decks this scenario */
	adds: { inv: number; code: string }[]
	/** which key texts have been read ('black', 'other') */
	keysRead: string[]
}

/** A card beneath the scenario reference card (abducted), beneath an Otherworld location or attached to the Shambler:
 * player cards keep their owner and uid so a rescue returns them to their owner's hand. */
export interface Abducted {
	code: string
	owner?: number
	uid?: number
}

/** Traces to Nowhere (side story): the Leads deck, abducted cards, sealed tokens, the codex, the culprit. */
export interface TracesState {
	/** the Leads deck, top card first: Witnesses, Suspects, encounter cards, Crooked Cops */
	leads: string[]
	/** abducted cards, facedown beneath the scenario reference card */
	abducted: Abducted[]
	/** cards facedown beneath an Otherworld location (Bone Pit, The Portal), by location id */
	beneath: Record<string, Abducted[]>
	/** cards attached facedown to the Dimensional Shambler (no longer abducted) */
	attached: Abducted[]
	/** chaos tokens sealed on the scenario reference card, in the order they were sealed */
	sealed: string[]
	/** codex entries done for good ('a'…'j'), and the "first time" stories read ('d', 'g') */
	codex: string[]
	first: string[]
	/** remembered: found_bribe, funeral_basement, glimpsed_another_world, albrecht_is_the_culprit,
	 * lina_opened_the_door, eugene_not_what_he_seems */
	flags: string[]
	/** Witness and Suspect story assets standing at locations (nobody controls them), with damage and horror */
	story: { code: string; loc: string; d: number; h: number }[]
	/** the culprit, once the interlude has been read */
	culprit?: 'albrecht' | 'lina' | 'eugene'
	/** location story sides that can't be flipped again (by code) */
	flipped: string[]
	/** Heavy Rain attached to locations (by location id) */
	rain: string[]
	/** actions to lose at the start of an investigator's next turn (Locked Out outside their turn) */
	lose: Record<number, number>
	/** limits: 'society@game', 'church@round'… */
	used: string[]
	/** cards removed from the game off the Shambler (left behind) */
	lost: string[]
	/** campaign log lines and #flags recorded during the scenario */
	notes: string[]
}

/** One Last Job (The Drowned City, Scenario I): the gang war over Tillinghast's missing shipment. */
export interface JobState {
	/** whose hideout act 1's back reveals: the Sheldons (Hibb's Roadhouse) or the O'Bannions (La Bella Luna) */
	gang: 'sheldon' | 'obannion'
	/** encounter cards attached: Obscuring Fog / Locked Door to a location, End of Negotiations to an enemy */
	attached: { uid: number; code: string; loc?: string; enemy?: number }[]
	/** limits: 'enforcer:<uid>@round', 'naomi@round', 'alien@game' */
	used: string[]
	/** campaign log lines and #flags recorded during the scenario */
	notes: string[]
}

/** Children of Blood, every scenario: the blood tokens, attachments, the campaign's keywords. */
export interface CobState {
	/** blood tokens sealed on each investigator (by index; 3 at most, 12 in the bag and sealed together) */
	sealed: number[]
	/** how many were sealed on an investigator when they left the game (their tokens go back into the bag) */
	ended: (number | null)[]
	/** encounter cards attached to an enemy (Unnatural Strength) or a location */
	attached: { uid: number; code: string; loc?: string; enemy?: number }[]
	/** limits: 'docks@game', 'water:0@turn', … and what the investigators remember: 'dagger', 'keys', 'permits', 'symbols' */
	used: string[]
	/** the campaign log keys known at setup */
	flags: string[]
	/** campaign log lines and #flags recorded during the scenario */
	notes: string[]
	/** Massive enemies that attacked this enemy phase */
	massive: number[]
	/** Civilian enemies defeated */
	lost: number
}
/** River of Blood (Children of Blood, Scenario I): the hunt for Julia Stern. */
export interface RiverState {
	/** cards facedown beneath each Lair (by location id), top first: encounter cards, Julia Stern among them */
	beneath: Record<string, string[]>
	/** a captain was hired: River Docks is connected to Unvisited Isle */
	hired: boolean
	/** damage on the scenario reference card: Julia's again on the last night */
	wounds: number
	/** which Julia Stern this difficulty uses */
	julia: string
}

/** New Horizons (Children of Blood, Scenario II): the meat packing plant, and the caves under it. */
export interface HorizonState {
	/** searched after dark (else during the day, among the workers) */
	night: boolean
	/** the loading door was forced open: investigators may resign at the Loading Dock (by night) */
	door: boolean
	/** the set-aside Side Chambers, shuffled */
	chambers: string[]
	/** which Zburamoarte this difficulty uses */
	beast: string
}

/** Blood Money (Children of Blood, Scenario III): the party at Howard Wilkes's penthouse. */
export interface MoneyState {
	/** which Howard Wilkes and which Julia Stern this difficulty uses (null: she was killed) */
	howard: string
	julia: string | null
	/** the investigators defeated Zburamoarte: agenda 2 is version II, and Howard arrives exhausted */
	slain: boolean
	/** chaos tokens sealed on enemies, by enemy uid (out of the bag until the enemy leaves play) */
	sealed: Record<number, string[]>
	/** horror on Priscilla Thomas (4: she leaves) */
	horror: number
	/** Civilians who got out: beneath the scenario reference card */
	beneath: string[]
}

export interface Game {
	v: 1
	seed: number
	uid: number
	scenario: 'the_pit_of_despair' | 'fhv_prologue' | 'written_in_rock' | 'the_twisted_hollow' | 'dawn_of_the_second_day' | 'hemlock_house' | 'the_longest_night' | 'dawn_of_the_final_day' | 'the_final_evening' | 'the_silent_heath' | 'the_vanishing_of_elina_harper' | 'in_too_deep' | 'devil_reef' | 'horror_in_high_gear' | 'a_light_in_the_fog' | 'the_lair_of_dagon' | 'into_the_maelstrom' | 'traces_to_nowhere' | 'one_last_job' | 'river_of_blood' | 'new_horizons' | 'blood_money'
	/** Blood Money (Children of Blood, Scenario III) */
	money?: MoneyState
	/** New Horizons (Children of Blood, Scenario II) */
	horizon?: HorizonState
	/** Children of Blood: what all its scenarios share */
	cob?: CobState
	/** Chosen of Zburamoarte (a Children of Blood reward) in another campaign: whose it is, and the blood tokens sealed on them */
	chosen?: { owner: number; sealed: number }
	/** Tony Morgan: the enemies already in play when the engine last looked (uids); a new one may get bounties. Missing in games saved before this. */
	met?: number[]
	/** On the Hunt (3): the copies attached to an enemy (by uid), until it is gone */
	hunts?: { uid: number; code: string; owner: number; enemy: number }[]
	/** bless and curse tokens sealed on an enemy (by uid) or an investigator: out of the bag until it is gone */
	seals?: { tok: string; enemy?: number; inv?: number }[]
	/** River of Blood (Children of Blood, Scenario I) */
	river?: RiverState
	/** Traces to Nowhere (side story) */
	traces?: TracesState
	/** One Last Job (The Drowned City, Scenario I) */
	job?: JobState
	/** Dawn of the Final Day (the Day 3 prelude); `dawn` holds its codex XP, notes and flags */
	final?: FinalState
	/** The Final Evening (Day 3 prelude) */
	eve?: EveState
	/** The Longest Night (Night 2) */
	night?: NightState
	/** The Silent Heath (Day 3 survey) */
	heath?: HeathState
	/** The Vanishing of Elina Harper (The Innsmouth Conspiracy, Scenario II) */
	elina?: ElinaState
	/** In Too Deep (The Innsmouth Conspiracy, Scenario III) */
	deep?: DeepState
	/** Devil Reef (The Innsmouth Conspiracy, Scenario IV) */
	reef?: ReefState
	/** Horror in High Gear (The Innsmouth Conspiracy, Scenario V) */
	gear?: GearState
	/** A Light in the Fog (The Innsmouth Conspiracy, Scenario VI) */
	light?: LightState
	/** The Lair of Dagon (The Innsmouth Conspiracy, Scenario VII) */
	lair?: LairState
	/** Into the Maelstrom (The Innsmouth Conspiracy, Scenario VIII) */
	mael?: MaelState
	/** Hemlock House (Day 2 survey) */
	house?: HouseState
	/** Dawn of the Second Day (the Day 2 prelude) */
	dawn?: DawnState
	/** Written in Rock */
	rock?: RockState
	/** The Twisted Hollow */
	hollow?: HollowState
	/** missing in games saved before Hemlock Vale: The Innsmouth Conspiracy */
	campaign?: 'tic' | 'fhv' | 'ttn' | 'tdc' | 'cob'
	vale?: ValeState
	difficulty: Difficulty
	bag: string[]
	round: number
	phase: Phase
	lead: number
	active: number | null
	invs: Investigator[]
	locs: Location[]
	enemies: Enemy[]
	act: { stage: number; clues: number }
	agenda: { stage: number; doom: number }
	encDeck: string[]
	encDiscard: string[]
	setAside: string[]
	tidal: string[] | null
	depths: { keys: Key[] } | null
	keysAside: { up: Key[]; down: Key[] }
	victory: string[]
	/** 0 = nothing, 1 = reveals increase flood level, 2 = reveals become fully flooded */
	floodMode: 0 | 1 | 2
	steps: Step[]
	prompt: Prompt | null
	notices: Prompt[]
	test: SkillTest | null
	/** an action taken outside your turn (Waveworn Idol): what waits until it is spent */
	outOfTurn?: { inv: number; active: number | null; actions: number; steps: Step[]; test: SkillTest | null }
	log: string[]
	flashbacks: number[]
	memories: string[]
	removedTokens: string[]
	over: null | {
		resolution: string
		xp: number
		trauma: Record<number, { physical: number; mental: number }>
		bonusXp?: number
		log?: string[]
		/** cards the campaign adds to investigators' decks at the end (Ajax, Dr. Rosa Marquez, a Madness weakness) */
		adds?: { inv: number; code: string }[]
		/** the resolutions to read, in order (The Silent Heath: no resolution → R2 → R3 → R4) */
		chain?: string[]
		/** bonus experience the players split among the investigators (Traces to Nowhere: 1 per story asset) */
		bonusPool?: number
		/** Children of Blood: the blood tokens the campaign goes on with (in the bag, once the sealed ones are released) */
		blood?: number
	}
	/** temporary effects: "this attack deals +1 damage" etc. */
	turnFlags: Record<string, number>
	/** the table just before the current action was taken, while that action can still be called off
	 * (until its skill test token is revealed or something new comes to light) */
	undoAction?: Game | null
}
