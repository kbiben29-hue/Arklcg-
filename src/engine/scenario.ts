// What a scenario can change about the rules. The engine calls these hooks; anything a scenario
// leaves out falls back to the normal rules of the game.
import type { Enemy, Game, Investigator, Location, SkillTest } from './types'

export interface TokenInfo {
	v: number
	note: string
	auto?: boolean
}

/** A scenario action shown on a location, enemy or the act (Parley, Resign, spend clues...). */
export interface ScAbility {
	what: string
	label: string
	/** costs actions (0 = fast) */
	actions: number
	/** card to show on the button */
	code?: string
	/** where the button appears */
	on?: 'loc' | 'enemy' | 'act' | 'vehicle'
	/** enemy uid / vehicle id it belongs to */
	target?: number | string
	disabled?: boolean
	/** does it provoke attacks of opportunity (default: yes, if it costs actions) */
	provoke?: boolean
}

export interface Scenario {
	id: string
	/** card art for the intro screen: background agenda, highlighted card */
	art: { agenda: string; focus?: string }
	/** guide step ids explaining the scenario's special rules (shown before play and in the rules panel) */
	rules: string[]
	/** extra rules text shown under them */
	rulesExtra?: { title: string; text: string }[]
	setup(g: Game): void
	token(g: Game, tok: string, i: Investigator): TokenInfo
	/** after the token is revealed: push steps on t.after, or reveal more tokens */
	tokenAfter?(g: Game, t: SkillTest, tok: string, i: Investigator): void
	/** the agenda at this stage just advanced (its back side). Return true if the hook set the next stage itself. */
	agendaAdvanced?(g: Game, stage: number): boolean | void
	/** the act at this stage just advanced */
	actAdvanced?(g: Game, stage: number): boolean | void
	/** players may advance the act now (Objective - "You may advance...") */
	actReady?(g: Game): boolean
	/** auto objectives and constant checks, after each step */
	check?(g: Game): void
	revealed?(g: Game, l: Location): void
	entered?(g: Game, i: Investigator, l: Location, from: string | null): void
	abilities?(g: Game, i: Investigator): ScAbility[]
	ability?(g: Game, i: Investigator, what: string): void
	/** scripted encounter card: return true if handled */
	encounter?(g: Game, i: Investigator, code: string): boolean
	/** where an enemy spawns; undefined = normal rules */
	spawnAt?(g: Game, code: string, i: Investigator | null): string | null | undefined
	engaged?(g: Game, e: Enemy, i: Investigator): void
	/** an enemy is about to be defeated by i: return true if the hook handled it (it is not defeated) */
	defeat?(g: Game, e: Enemy, i: Investigator | null): boolean
	/** after an enemy left play by being defeated */
	defeated?(g: Game, e: Enemy, i: Investigator | null): void
	evaded?(g: Game, e: Enemy, i: Investigator, by: number): void
	/** after an enemy attacked an investigator */
	attacked?(g: Game, e: Enemy, i: Investigator): void
	endTurn?(g: Game, i: Investigator): void
	endRound?(g: Game): void
	endInvestigation?(g: Game): void
	endEnemyPhase?(g: Game): void
	endMythos?(g: Game): void
	shroud?(g: Game, l: Location, s: number): number
	enemyStat?(g: Game, e: Enemy, stat: 'fight' | 'evade', v: number): number
	enemyHp?(g: Game, e: Enemy, v: number): number
	/** is this enemy aloof right now? (undefined = printed keyword) */
	aloof?(g: Game, e: Enemy): boolean | undefined
	/** the highest flood level this location can have */
	maxFlood?(g: Game, l: Location): number
	/** extra connections or removed ones */
	connect?(g: Game, l: Location, ids: string[]): string[]
	canMove?(g: Game, i: Investigator, from: Location, to: Location): boolean
	/** extra actions it costs to move */
	moveCost?(g: Game, i: Investigator, from: Location, to: Location): number
	enemyCanEnter?(g: Game, e: Enemy, to: Location): boolean
	canInvestigate?(g: Game, i: Investigator, l: Location): boolean
	canDiscover?(g: Game, i: Investigator, l: Location, investigating: boolean): boolean
	/** after a skill test ends (success or failure) */
	testDone?(g: Game, t: SkillTest, i: Investigator): void
	/** after the last clue is discovered from a location */
	lastClue?(g: Game, l: Location, i: Investigator): void
	/** struggle for air is in effect */
	air?(g: Game): boolean
	/** treat this investigator's location as unflooded for the struggle for air (vehicles) */
	breathes?(g: Game, i: Investigator): boolean
	/** the scenario is ending with this resolution: record answers for the campaign guide */
	finish?(g: Game, res: string): void
	/** each investigator is out: which resolution? */
	allOut?(g: Game): string
	/** cards in the encounter sets that are not shuffled into the encounter deck */
	notInDeck?: string[]
	/** encounter sets */
	sets: string[]
	/** text for the round/side panel (Leads deck, barriers...) */
	status?(g: Game): string[]
}
