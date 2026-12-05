import type { Skill } from '../data/data'

export type Key = 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'black' | 'white'
export type Phase = 'mythos' | 'investigation' | 'enemy' | 'upkeep'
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
	deck: PlayerCard[]
	hand: PlayerCard[]
	discard: PlayerCard[]
	play: InPlay[]
	threat: InPlay[]
	loc: string | null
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
}

/** One piece of work for the engine. Data only, so games can be saved. */
export type Step = { k: string; [key: string]: any }

export interface Option {
	id: string
	label: string
	code?: string
	sub?: string
	disabled?: boolean
}

export type Prompt =
	| { kind: 'mulligan'; inv: number }
	| { kind: 'pickInv'; options: number[] }
	| { kind: 'turn'; inv: number }
	| { kind: 'commit'; inv: number }
	| { kind: 'result'; inv: number }
	| { kind: 'choose'; inv: number; title: string; text?: string; options: Option[]; then: string; data?: any; optional?: boolean }
	| { kind: 'pickHand'; inv: number; title: string; count: number; then: string; data?: any; filter?: string; optional?: boolean }
	| { kind: 'assign'; inv: number; damage: number; horror: number; direct: boolean; source: string; assignedDamage?: boolean; assignedHorror?: boolean; then?: Step[] }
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
	committed: (PlayerCard & { owner?: number })[]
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

export interface Game {
	v: 1
	seed: number
	uid: number
	scenario: 'the_pit_of_despair' | 'fhv_prologue'
	/** missing in games saved before Hemlock Vale: The Innsmouth Conspiracy */
	campaign?: 'tic' | 'fhv'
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
	log: string[]
	flashbacks: number[]
	memories: string[]
	removedTokens: string[]
	over: null | { resolution: string; xp: number; trauma: Record<number, { physical: number; mental: number }> }
	/** temporary effects: "this attack deals +1 damage" etc. */
	turnFlags: Record<string, number>
	/** the table just before the current action was taken, while that action can still be called off
	 * (until its skill test token is revealed or something new comes to light) */
	undoAction?: Game | null
}
