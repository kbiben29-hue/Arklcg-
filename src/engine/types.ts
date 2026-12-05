import type { Skill } from '../data/data'

export type Key = 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'black' | 'white'
export const ALL_KEYS: Key[] = ['red', 'blue', 'green', 'yellow', 'purple', 'black', 'white']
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
	/** encounter cards (treacheries in a threat area, story assets) */
	enc?: boolean
	/** story asset that takes no slot (Thomas Dawson in some scenarios) */
	noSlot?: boolean
	/** keys sitting on this card */
	keys?: Key[]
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
	/** trauma suffered this scenario */
	physical: number
	mental: number
	mulligan: boolean
	/** id of the vehicle this investigator is in (Devil Reef, Horror in High Gear) */
	vehicle?: string | null
	/** A Light in the Fog: held in the Holding Cells */
	captured?: boolean
	/** trauma carried in from the campaign (already counted in damage/horror at setup) */
	startPhysical?: number
	startMental?: number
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
	/** encounter cards attached here (Locked Door, Obscuring Fog, Stone Barrier...) */
	attached?: { uid: number; code: string; exhausted?: boolean }[]
	/** resources placed on it */
	res?: number
	/** can never be flooded again (Into the Maelstrom sanctums) */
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
	clues?: number
	/** resources on it (Dagon) */
	res?: number
	/** does not ready during the next upkeep phase */
	noReady?: boolean
	/** the round it made its enemy phase attack */
	attackedRound?: number
	/** moved via hunter this phase (Hit Van) */
	moved?: boolean
	attached?: string[]
}

export interface Vehicle {
	id: string
	code: string
	loc: string
	running: boolean
	driver: number | null
	movedRound: number
	/** cannot leave Long Way Around until the end of this round */
	stuckUntil?: number
	/** location codes that already took their toll from this vehicle */
	paid?: string[]
	malfunction?: number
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
	| { kind: 'notice'; title: string; code?: string; back?: boolean; text?: string; story?: string; guide?: string[]; style: 'location' | 'card' | 'story' | 'phase' | 'act' | 'agenda' }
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
	/** additional tokens revealed with the first */
	extra?: string[]
	autoFail?: boolean
	autoFailOn?: string
	total?: number
	success?: boolean
	by?: number
	onWin: Step[]
	onFail: Step[]
	after: Step[]
	/** double the negative modifier of each token (Hunting Nightgaunt) */
	doubleNeg?: boolean
	/** the code of the card that set up this test (for scenario hooks) */
	tag?: string
}

/** What the campaign log said when the scenario was set up (read-only during play). */
export interface CampaignCtx {
	/** "section.id" for each entry that is recorded and not crossed out */
	has: string[]
	/** "section.id" for crossed out entries */
	crossed: string[]
	/** counts: "section.id" → n */
	counts: Record<string, number>
	/** circled / underlined entries "section.id" */
	decorated?: string[]
	/** entries that list investigators ("section.id" → investigator codes), e.g. who possesses a diving suit */
	cards?: Record<string, string[]>
}

export interface Game {
	v: 2
	seed: number
	uid: number
	scenario: string
	difficulty: Difficulty
	bag: string[]
	round: number
	phase: Phase
	lead: number
	active: number | null
	invs: Investigator[]
	locs: Location[]
	enemies: Enemy[]
	/** act and agenda decks (card codes) */
	acts: string[]
	agendas: string[]
	act: { stage: number; clues: number }
	agenda: { stage: number; doom: number }
	encDeck: string[]
	encDiscard: string[]
	setAside: string[]
	tidal: string[] | null
	depths: { keys: Key[] } | null
	keysAside: { up: Key[]; down: Key[] }
	/** keys placed on the act / scenario reference card */
	actKeys: Key[]
	victory: string[]
	/** 0 = nothing, 1 = reveals increase flood level, 2 = reveals become fully flooded */
	floodMode: 0 | 1 | 2
	/** locations next to each other are connected */
	grid: boolean
	/** extra connections "idA|idB" */
	links: string[]
	/** barriers between locations "idA|idB" → count (In Too Deep) */
	barriers: Record<string, number>
	vehicles: Vehicle[]
	/** encounter cards next to the agenda deck (Fog over Innsmouth, Furtive Locals...) */
	agendaSide: string[]
	steps: Step[]
	prompt: Prompt | null
	notices: Prompt[]
	test: SkillTest | null
	log: string[]
	flashbacks: number[]
	memories: string[]
	removedTokens: string[]
	/** campaign guide branches triggered during play (flashbacks); their log effects are applied after the scenario */
	branches: string[]
	/** campaign log at setup */
	campaign: CampaignCtx
	/** scenario-specific state */
	sd: Record<string, any>
	over: null | {
		resolution: string
		xp: number
		trauma: Record<number, { physical: number; mental: number }>
		/** answers the engine already knows for the campaign guide's questions (step id → value) */
		answers?: Record<string, any>
		/** campaign guide effects the engine produced during play (campaign_log entries etc.) */
		effects?: Record<string, any>[]
		/** player cards each investigator gained this scenario (story assets) */
		gained?: Record<number, string[]>
		/** player cards removed from decks (e.g. Joe Sargent leaves play) */
		lost?: Record<number, string[]>
	}
	/** temporary effects: "this attack deals +1 damage" etc. */
	turnFlags: Record<string, number>
}
