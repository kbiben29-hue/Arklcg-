// Typed access to the card data built by scripts/build-data.mjs.
import playerRaw from './player.json'
import ticRaw from './tic.json'

export type Cls = 'guardian' | 'seeker' | 'rogue' | 'mystic' | 'survivor' | 'neutral' | 'mythos'
export type Skill = 'w' | 'i' | 'c' | 'a'
export const SKILLS: Skill[] = ['w', 'i', 'c', 'a']
export const SKILL_NAME: Record<Skill, string> = { w: 'Willpower', i: 'Intellect', c: 'Combat', a: 'Agility' }
export const SKILL_TAG: Record<string, Skill> = { willpower: 'w', intellect: 'i', combat: 'c', agility: 'a' }

export interface DeckOption {
	faction?: string[]
	level?: { min: number; max: number }
	trait?: string[]
	uses?: string[]
	type?: string[]
	slot?: string[]
	tag?: string[]
	text?: string[]
	name?: string
	not?: boolean
	limit?: number
	atleast?: { factions?: number; min?: number; types?: number }
	faction_select?: string[]
	deck_size_select?: string[]
	option_select?: { id: string; name: string; level?: { min: number; max: number }; trait?: string[]; faction?: string[] }[]
	error?: string
	id?: string
	base_level?: { min: number; max: number }
	permanent?: boolean
}

export interface PCard {
	code: string
	alt?: string[]
	name: string
	sub?: string
	type: 'investigator' | 'asset' | 'event' | 'skill'
	cls: Cls
	cls2?: Cls
	cls3?: Cls
	pack: string
	qty: number
	xp?: number
	cost?: number | null
	icons?: Partial<Record<Skill | 'x', number>>
	slot?: string
	traits?: string
	text?: string
	hp?: number
	san?: number
	unique?: number
	limit?: number
	subtype?: 'weakness' | 'basicweakness'
	restrict?: string[]
	exceptional?: number
	myriad?: number
	permanent?: number
	bonded?: string
	hidden?: number
	customizable?: number
	/** a campaign story asset (not in the normal card pool) */
	story?: number
	// investigators
	skills?: Record<Skill, number>
	back?: string
	options?: DeckOption[]
	req?: string
	parallelOf?: string
	date?: string
}

export interface ECard {
	code: string
	name: string
	type: 'scenario' | 'act' | 'agenda' | 'location' | 'enemy' | 'treachery' | 'asset' | 'story' | 'key'
	set: string
	qty: number
	sub?: string
	text?: string
	flavor?: string
	back?: string
	backName?: string
	backFlavor?: string
	traits?: string
	shroud?: number
	clues?: number
	cluesFixed?: boolean
	doom?: number
	hp?: number
	hpPer?: boolean
	dmg?: number
	hor?: number
	fight?: number
	evade?: number
	stage?: number
	victory?: number
	double?: boolean
}

export interface Story {
	title?: string
	text?: string
	bullets?: string[]
}
export interface ScenarioGuide {
	name: string
	header: string
	chaos: string
	sets: string[]
	setup: { id: string; title?: string; text?: string; bullets?: string[] }[]
	story: Record<string, Story>
	resolutions: { id: string; title: string; text: string; description?: string }[]
}

const P = playerRaw as unknown as { packs: Record<string, string>; cards: PCard[] }
const T = ticRaw as unknown as {
	cards: Record<string, ECard>
	scenarios: Record<string, ScenarioGuide>
	bags: Record<string, string[]>
	prologue: string
	rules: Record<string, string>
}

export const PACKS = P.packs
export const PLAYER: PCard[] = P.cards
export const PCARDS: Record<string, PCard> = Object.fromEntries(PLAYER.map((c) => [c.code, c]))
// let any printing's code find the card
for (const c of PLAYER) for (const a of c.alt ?? []) if (!PCARDS[a]) PCARDS[a] = c
export const ENC: Record<string, ECard> = T.cards
export const GUIDE = T.scenarios
export const BAGS = T.bags
export const RULES = T.rules
export const PROLOGUE = T.prologue

/** Story assets from the campaign that investigators can add to their decks (or that come into play under their control). */
export const STORY_ASSETS = ['07082', '07083', '07150', '07151', '07179', '07180', '07181', '07338']
for (const code of STORY_ASSETS) {
	const e = T.cards[code] as ECard & { cost?: number; slot?: string; san?: number; icons?: PCard['icons']; unique?: number; permanent?: number }
	if (!e || PCARDS[code]) continue
	PCARDS[code] = { code, name: e.name, sub: e.sub, type: 'asset', cls: 'neutral', pack: 'tic', qty: 1, cost: e.cost ?? null, slot: e.slot, hp: e.hp, san: e.san, icons: e.icons, traits: e.traits, text: e.text, unique: e.unique, permanent: e.permanent, story: 1 } as PCard
}

export const INVESTIGATORS = PLAYER.filter((c) => c.type === 'investigator' && !c.hidden)

/** Any card by code (player or encounter). */
export function card(code: string): (PCard | ECard) & { name: string; type: string; text?: string; traits?: string } {
	return PCARDS[code] ?? ENC[code] ?? { code, name: code, type: 'unknown' as never }
}

export const traitsOf = (code: string): string[] =>
	(card(code).traits ?? '')
		.split('.')
		.map((t) => t.trim().toLowerCase())
		.filter(Boolean)

/** Total skill icons on a player card (wild icons included). */
export const iconsOf = (code: string) => Object.values(PCARDS[code]?.icons ?? {}).reduce((n, v) => n + (v ?? 0), 0)

export const hasTrait = (code: string, t: string) => traitsOf(code).includes(t.toLowerCase())

/** Card picture. Falls back through other printings in the UI (see ui/Card.tsx). */
export const img = (code: string, back = false) => `https://arkhamdb.com/bundles/cards/${code}${back ? 'b' : ''}.png`

export const CLASS_COLOR: Record<string, string> = {
	guardian: '#2b80c5',
	seeker: '#ec8426',
	rogue: '#107116',
	mystic: '#6d2aa4',
	survivor: '#cc3038',
	neutral: '#606060',
	mythos: '#3a3a3a',
}
export const CLASSES: Cls[] = ['guardian', 'seeker', 'rogue', 'mystic', 'survivor']

/** Deck requirements: signature cards and the number of random basic weaknesses. */
export function requirements(inv: PCard): { cards: string[][]; random: number; size: number } {
	const out = { cards: [] as string[][], random: 0, size: 30 }
	for (const part of (inv.req ?? '').split(',').map((s) => s.trim())) {
		if (part.startsWith('size:')) out.size = Number(part.slice(5))
		else if (part.startsWith('card:')) out.cards.push(part.slice(5).split(':'))
		else if (part.startsWith('random:')) out.random++
	}
	return out
}
