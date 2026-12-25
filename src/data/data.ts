// Typed access to the card data built by scripts/build-data.mjs.
import playerRaw from './player.json'
import ticRaw from './tic.json'
import fhvRaw from './fhv.json'
import ttnRaw from './ttn.json'
import tdcRaw from './tdc.json'
import cobRaw from './cob.json'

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
	// investigators
	skills?: Record<Skill, number>
	back?: string
	options?: DeckOption[]
	req?: string
	parallelOf?: string
	date?: string
	/** Hemlock Vale story assets the campaign adds to a deck (Worry Rock, Helen Peters…) */
	story?: 'deck'
}

export interface ECard {
	code: string
	name: string
	type: 'scenario' | 'act' | 'agenda' | 'location' | 'enemy' | 'enemy_location' | 'treachery' | 'asset' | 'story' | 'key'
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
	san?: number
	cost?: number
	slot?: string
	/** the other side of a double-sided card with its own code (e.g. 10705a → 10705b) */
	link?: string
	icons?: Partial<Record<Skill | 'x', number>>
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
interface CampaignData {
	cards: Record<string, ECard>
	scenarios: Record<string, ScenarioGuide>
	bags: Record<string, string[]>
	prologue: string
	rules: Record<string, unknown>
}
const T = ticRaw as unknown as CampaignData & { rules: Record<string, string> }
const F = fhvRaw as unknown as CampaignData & { rules: Record<string, Story> }
const TT = ttnRaw as unknown as CampaignData
const TD = tdcRaw as unknown as CampaignData & { rules: Record<string, Story> }
const CB = cobRaw as unknown as CampaignData & { rules: Record<string, Story> }

export const PACKS = P.packs
export const PLAYER: PCard[] = P.cards
export const PCARDS: Record<string, PCard> = Object.fromEntries(PLAYER.map((c) => [c.code, c]))
// let any printing's code find the card
for (const c of PLAYER) for (const a of c.alt ?? []) if (!PCARDS[a]) PCARDS[a] = c
export const ENC: Record<string, ECard> = { ...T.cards, ...F.cards, ...TT.cards, ...TD.cards, ...CB.cards }
// Gloria Goldberg's Prophecy of the End is shuffled into the encounter deck
if (PCARDS['11016']) ENC['11016'] = { code: '11016', name: PCARDS['11016'].name, type: 'treachery', set: 'gloria_goldberg', qty: 3, traits: PCARDS['11016'].traits, text: PCARDS['11016'].text }
// Blood Money's Foyer has two revealed sides: (Boring Party), and (Bloody Night) as a card of its own
if (ENC['13076']) ENC['13076b'] = { ...ENC['13076'], code: '13076b', sub: 'Bloody Night', text: ENC['13076'].back, back: undefined, double: undefined }
/** Hemlock Vale story assets the campaign adds to decks (The First Evening: Worry Rock, Helen Peters; the heirlooms;
 * The Longest Night: Ajax, Dr. Rosa Marquez): playable like player cards, but never in the deckbuilding pool. */
export const STORY_DECK = ['10703', '10713', '10714', '10715', '10642', '10702']
for (const code of STORY_DECK) {
	const e = F.cards[code]
	if (!e || PCARDS[code]) continue
	PCARDS[code] = { code, name: e.name, sub: e.sub, type: 'asset', cls: 'neutral', pack: 'fhvc', qty: 1, cost: e.cost ?? null, slot: e.slot, traits: e.traits, text: e.text, hp: e.hp, san: e.san, icons: e.icons, unique: 1, hidden: 1, story: 'deck' }
}
/** The Innsmouth Conspiracy story assets: Thomas Dawson (no ally slot in The Vanishing of Elina Harper) and Elina Harper. */
/** … and the three relics of Devil Reef, found again in A Light in the Fog. */
/** … and the Diving Suit of Into the Maelstrom. */
export const TIC_STORY = ['07082', '07083', '07179', '07180', '07181', '07338']
for (const code of TIC_STORY) {
	const e = T.cards[code]
	if (!e || PCARDS[code]) continue
	PCARDS[code] = { code, name: e.name, sub: e.sub, type: 'asset', cls: 'neutral', pack: 'tic', qty: 1, cost: e.cost ?? null, slot: code === '07082' ? undefined : e.slot, traits: e.traits, text: e.text, hp: e.hp, san: e.san, icons: e.icons, unique: code === '07338' ? undefined : 1, hidden: 1, story: 'deck' }
}
/** Traces to Nowhere story assets: the Suspects and Witnesses (they stand at locations; nobody controls them), Aziza
 * Steer (Has a Bone to Pick: an ally once she is rescued) and the reward Aziza Steer (Hardboiled). Hidden: never in the
 * deckbuilding pool. */
export const TTN_STORY = ['73013', '73014', '73015', '73016', '73017', '73018', '73034', '73035', '73036', '73037', '73049', '73059']
for (const code of TTN_STORY) {
	const e = TT.cards[code]
	if (!e || PCARDS[code]) continue
	PCARDS[code] = { code, name: e.name, sub: e.sub, type: 'asset', cls: 'neutral', pack: 'ttn', qty: 1, cost: e.cost ?? null, slot: e.slot, traits: e.traits, text: e.text, hp: e.hp, san: e.san, icons: e.icons, unique: 1, hidden: 1, story: 'deck' }
}
/** The Hemlock Curse (Day of Rain): a skill weakness the campaign adds to decks (Dawn of the Second Day). */
export const HEMLOCK_CURSE = '10685'
{
	const e = F.cards[HEMLOCK_CURSE]
	if (e && !PCARDS[HEMLOCK_CURSE])
		PCARDS[HEMLOCK_CURSE] = { code: HEMLOCK_CURSE, name: e.name, sub: e.sub, type: 'skill', cls: 'neutral', pack: 'fhvc', qty: 1, cost: null, traits: e.traits, text: e.text, icons: e.icons, hidden: 1, subtype: 'weakness', story: 'deck' }
}
/** The Drowned City's Task cards (Interlude I): permanent story assets, weakness side up. Their Forced effects aren't
 * automated yet. */
export const TDC_STORY = ['11753a', '11754a', '11755a', '11756a', '11757a', '11758a', '11759a', '11760a']
for (const code of TDC_STORY) {
	const e = TD.cards[code]
	if (!e || PCARDS[code]) continue
	PCARDS[code] = { code, name: e.name, sub: e.sub, type: 'asset', cls: 'neutral', pack: 'tdcc', qty: 1, cost: null, traits: e.traits, text: e.text, permanent: 1, hidden: 1, story: 'deck' }
}
/** Children of Blood story assets (Detective Reynolds, the Fang of Zburamoarte, Sanguine Song, the Forged Permit, Charlie
 * Kane) and The Blood Blight, a permanent weakness the campaign adds to decks. Never in the deckbuilding pool. */
export const BLOOD_BLIGHT = '13118'
export const COB_STORY = ['13029', '13030', '13066', '13067', '13105', BLOOD_BLIGHT]
for (const code of COB_STORY) {
	const e = CB.cards[code]
	if (!e || PCARDS[code]) continue
	const blight = code === BLOOD_BLIGHT
	PCARDS[code] = { code, name: e.name, sub: e.sub, type: blight ? 'treachery' : 'asset', cls: 'neutral', pack: 'cob', qty: 1, cost: e.cost ?? null, slot: e.slot, traits: e.traits, text: e.text, hp: e.hp, san: e.san, icons: e.icons, unique: e.hp ? 1 : undefined, hidden: 1, story: 'deck', ...(blight ? { permanent: 1, subtype: 'weakness' } : {}) } as PCard
}
/** Chosen of Zburamoarte, the reward for winning Children of Blood with The Blood Blight in a deck: a permanent player card
 * (hidden until it is earned, see `loadRewards`) with two sides, Fighting the Hunger and Compelled to Feed. */
export const CHOSEN = '13093a'
export const CHOSEN_FED = '13093b'
for (const code of [CHOSEN, CHOSEN_FED]) {
	const e = CB.cards[code]
	if (!e || PCARDS[code]) continue
	PCARDS[code] = { code, name: e.name, sub: e.sub, type: 'asset', cls: 'neutral', pack: 'cob', qty: 1, limit: 1, cost: null, traits: e.traits, text: e.text, permanent: 1, hidden: 1, story: 'deck' } as PCard
}
export const GUIDE: Record<string, ScenarioGuide> = { ...T.scenarios, ...F.scenarios, ...TT.scenarios, ...TD.scenarios, ...CB.scenarios }
export const BAGS = T.bags
export const RULES = T.rules
export const PROLOGUE = T.prologue

/** The Feast of Hemlock Vale: chaos bags, campaign rules (codex, residents, day and night…) and prologue. */
export const FHV = { bags: F.bags, rules: F.rules, prologue: F.prologue }
/** Traces to Nowhere: the chaos bag for each difficulty (the guide's choose_difficulty step) and the intro. */
export const TTN_GUIDE = { bags: TT.bags, intro: TT.prologue }
/** The Drowned City: chaos bags, the campaign guide's `$` rules and the prologue's epigraph (DROWNED-TODO.md). */
export const TDC = { bags: TD.bags, rules: TD.rules, prologue: TD.prologue }
/** The Drowned City's chapters in the guide's order (the scenarios after Interlude I are branches the guide picks). */
export const TDC_CHAPTERS = Object.keys(TD.scenarios)
/** Children of Blood: chaos bags (a `blood` token from Hard up), the guide's `$` rules (blood tokens, Predator) and the
 * prologue's epigraph (ARKHAM-TODO.md, Part 3). */
export const COB = { bags: CB.bags, rules: CB.rules, prologue: CB.prologue }
export const COB_CHAPTERS = Object.keys(CB.scenarios)

const GUIDE_TEXT = (scenario: string, id: string) => F.scenarios[scenario]?.story[id]?.text
/** The rules to show for a scenario (Intro and Menu → Scenario rules). */
export function scenarioRules(scenario: string): Story[] {
	const story = GUIDE[scenario]?.story ?? {}
	if (scenario === 'fhv_prologue')
		return [
			story.playing_preludes_rule,
			F.rules['$codex_rule'],
			F.rules['$residents_rule'],
			F.rules['$day_and_night_rule'],
			{ title: 'Parley', text: 'Some residents and locations have Parley abilities. When you parley with a skill test, the cultist token makes you succeed automatically and the elder thing token reveals another token (see the scenario reference).' },
			{ title: 'Supplies for your first survey', text: story.prelude_supplies?.text, bullets: story.prelude_supplies?.bullets },
		].filter((x): x is Story => !!x)
	if (scenario === 'dawn_of_the_second_day')
		return [
			{ title: 'Day Two', text: 'Played like Welcome to Hemlock Vale!, on Day 2: the skull token is -2, Judith’s Parley costs 2 resources and Theo’s asks you to discard 2 cards. There is no encounter deck, and investigators cannot take damage or horror. Each investigator begins at the Boarding House.' },
			F.scenarios.fhv_prologue?.story.playing_preludes_rule,
			{ title: 'The Prelude’s Codex', text: 'Residents come out through the codex: Ms. Olmstead at the Boarding House (codex 9 — you may read it again) knows where Simeon and Gideon are; the chapel brings out Mother Rachel, the schoolhouse Theo, and the Atwood House William or River (if you are good friends). Leah sends you on an errand to Tad’s. Judith waits at The Crossroads if she is in your campaign log.' },
			{ title: 'The Act', text: 'Dawn of the Second Day has no objective to meet. You may flip it during your turn (tap the act): that reads codex 17 — 2 bonus experience for you, and The Hemlock Curse.' },
			{ title: 'The Hemlock Curse', text: F.cards['10685']?.text },
			F.rules['$codex_rule'],
			F.rules['$residents_rule'],
			{ title: 'Bonus experience', text: GUIDE_TEXT('dawn_of_the_second_day', 'no_xp') },
			{ title: 'Supplies for your next survey', text: F.scenarios.fhv_prologue?.story.prelude_supplies?.text, bullets: F.scenarios.fhv_prologue?.story.prelude_supplies?.bullets },
		].filter((x): x is Story => !!x)
	if (scenario === 'dawn_of_the_final_day')
		return [
			{ title: 'Day Three', text: 'Played like Dawn of the Second Day, on Day 3: the skull token is -3, Judith’s Parley costs 3 resources and Theo’s asks you to discard 3 cards. There is no encounter deck. Investigators start at the Boarding House with damage and horror equal to their trauma — and this morning they can be hurt, and defeated.' },
			F.scenarios.fhv_prologue?.story.playing_preludes_rule,
			{ title: 'The Crossroads and The Old Mill (Morning)', text: 'Mother Rachel and Judith Park wait at The Crossroads (codex 10). The Old Mill’s ➤➤ ability discovers its clue — it has no codex this morning.' },
			{ title: 'The Prelude’s Codex', text: 'The codex reads your campaign log: who stood by you in The Longest Night, whether the Southern Fields were surveyed, whether Simeon is still with you. Ms. Olmstead at the Boarding House (codex 9 — you may read it again) knows where William, Theo and River are; the chapel brings out Gideon, the Atwood House Leah. Theo may give you a package for the Commons (codex 16).' },
			{ title: 'Simeon’s Plan', text: 'If his plan is underway, codex 10, 11, 14 and 15 are skill tests to hide his fireworks — you may try again until you succeed. Hide 1 per investigator and the Vale will be full of fireworks.' },
			{ title: 'Codex 7', text: 'Judith sees something in the sky: a Miasmatic Shadow descends on The Crossroads. Aloof and Hunter; only Spell, Relic and Science cards can hurt it; when you discard cards from your hand at its location, it engages you and attacks. If Judith trusts you, she comes with you (an extra action each turn, for fighting only).' },
			{ title: 'The Act', text: 'Dawn of the Final Day has no objective to meet. You may flip it during your turn (tap the act): The Bliss — 2 bonus experience for you, and 1 mental trauma or a random basic Madness weakness.' },
			{ title: 'The Agenda', text: 'All is Full of Love: when you draw a weakness, cancel its revelation effect and discard it. When its doom runs out: Bertie’s Choice (→R1, or →R2 if Bertie had an epiphany).' },
			F.rules['$codex_rule'],
			F.rules['$residents_rule'],
			{ title: 'Bonus experience', text: GUIDE_TEXT('dawn_of_the_final_day', 'earn_xp') },
			{ title: 'Supplies for your final survey', text: GUIDE_TEXT('dawn_of_the_final_day', 'survey_preparations'), bullets: F.scenarios.dawn_of_the_final_day?.story.survey_preparations?.bullets },
		].filter((x): x is Story => !!x?.text || !!x?.bullets)
	if (scenario === 'the_final_evening')
		return [
			{ title: 'The Final Evening', text: 'Day 3, at dusk: the skull token is -3. There is no encounter deck. Investigators start with damage and horror equal to their trauma, and can be hurt and defeated. First the investigators decide: believe Mother Rachel, lie to her (both only at Relationship Level 3), or let Dr. Marquez interrupt the feast (she comes with you: +1 intellect and +1 agility, no ally slot).' },
			{ title: 'Around the Table', text: 'The agenda is both the act and the agenda. Objective: confront Mother Rachel — parley with her (codex 1) and she turns on you; defeat her (→R1). She is aloof and retaliates; each time you hurt her, another Resident enemy at her location attacks you. If the doom runs out: The Sleep (each investigator is defeated with 1 physical or mental trauma).' },
			{ title: 'The Residents', text: 'Residents come out on their asset side if your Relationship Level with them is high enough, else on their enemy side (with a hard Parley that sets them aside). William and River wait at the Atwood House (codex 13). Frenzied Revelers dance at The Commons: defeating one places 1 doom on the agenda; their Parley removes them. Bertie, if he had an epiphany, follows Mother Rachel and takes the damage meant for Resident enemies near him.' },
			{ title: 'The Evening Crossroads and Old Mill', text: 'The Crossroads: Parley, test Willpower (3) to move 1 of your damage to a Resident enemy there. The Old Mill: investigate the rustling in the undergrowth (codex 12). The other locations keep their Day codex.' },
			{ title: 'Lambs to the Slaughter', text: 'If you believed Mother Rachel, codex 1 turns every other resident against you and swaps the agenda: no more codex; evade a Resident enemy by 2 or more to add them to the victory display (1 + 1 per investigator → R3).' },
			F.rules['$elusive_rule'],
			F.rules['$alert_rule'],
			F.rules['$patrol_rule'],
			F.rules['$codex_rule'],
			F.rules['$residents_rule'],
		].filter((x): x is Story => !!x?.text)
	if (scenario === 'written_in_rock')
		return [
			{ title: 'Day One', text: 'This survey takes place during the Day. Your hand from the prelude is your opening hand (no mulligan), and you keep the asset, resources and clues you chose.' },
			{ title: 'Scraps', text: 'Each location starts with 1 resource on it, as a scrap. Use the agenda\'s ➤ ability (draw the top card of the encounter deck) to move a scrap from your location to the scenario reference card. The scraps you gather become switches when the mine caves in. To enter the Control Station from the cave next to it, the investigators there spend 2 clues per investigator, as a group.' },
			{ title: 'The Rail Line and Adjacency in Act 2', text: story.rail_line_and_adjacency_rule?.text, bullets: story.rail_line_and_adjacency_rule?.bullets },
			{ title: 'Sliding and Swapping Locations', text: story.sliding_and_swapping_locations_rule?.text, bullets: story.sliding_and_swapping_locations_rule?.bullets },
			{ title: 'The Mine Cart and Switches', text: story.the_mine_cart_and_switches_rule?.text, bullets: story.the_mine_cart_and_switches_rule?.bullets },
			F.rules['$codex_rule'],
			F.rules['$residents_rule'],
		].filter((x): x is Story => !!x)
	if (scenario === 'hemlock_house')
		return [
			{ title: 'Day Two', text: 'This survey takes place during the Day, on Day 2. Your hand from Dawn of the Second Day is your opening hand (no mulligan); you keep the asset, resources and clues you chose. Each investigator begins with damage and horror equal to their physical and mental trauma, in the Foyer.' },
			{ title: 'The House', text: 'Hemlock House has four floors of rooms in three columns (and, later, a Cellar: floor 0). ' + (FHV.rules['$location_adjacency_rule'] as Story | undefined)?.text, bullets: story.setup_locations?.bullets?.slice(-1) },
			{ title: 'Seals', text: 'The act\'s ➤ ability: if your room is unsealed and Dormant, the investigators in it spend 1 clue per investigator, as a group, to place a seal on it. Strange Infestation advances at the end of a round when 7 rooms are sealed and/or in the victory display.' },
			{ title: story.enemy_locations_rule?.title ?? 'Enemy-Locations', text: story.enemy_locations_rule?.text, bullets: [...(story.enemy_locations_rule?.bullets ?? []), 'Enemy-locations here are Massive (engaged with everyone in them, they never move) and cannot make attacks of opportunity.'] },
			{ title: 'Sealed Locations', text: story.sealed_locations?.text, bullets: story.sealed_locations?.bullets },
			{ title: 'Defeated Locations', text: story.defeated_locations?.text, bullets: story.defeated_locations?.bullets },
			{ title: 'The Predatory House', text: 'When the house wakes (agenda 1b), the predation bag is made: cultist, cultist, tablet and elder thing. A predation test draws one token — cultist: set aside; tablet: each enemy-location attacks each investigator in it (or the lead draws an encounter card), then every token goes back; elder thing: set aside, and the unsealed Dormant room nearest to the lead investigator comes alive. Agendas 2 and 3 make a predation test when the mythos phase ends, and their ⚡ ability lets you wake your own room by placing 1 clue per investigator on it or removing its seal.' },
			{ title: 'Fire!', text: story.fire_treacheries?.text?.replace(/<[^>]+>/g, '') + ' Dark and Stormy (agenda 2b) sets the leftmost room on the highest floor alight and shuffles the other Fire! into the encounter deck. At the end of each round, each card with health in a burning room takes 1 direct damage.' },
			F.rules['$codex_rule'],
			F.rules['$residents_rule'],
			{ title: 'William and Judith', text: 'William Hemlock waits on the 4th floor (Parley: test Intellect 2, codex 4); Judith Park in the Parlor if she is in your campaign log (Parley: spend 2 resources, codex 7). Take control of one, bring them together, and read codex Σ: The Argument.' },
		].filter((x): x is Story => !!x?.text)
	if (scenario === 'the_silent_heath')
		return [
			{ title: 'Day Three', text: 'This survey takes place during the Day, on Day 3. Your hand from Dawn of the Final Day is your opening hand (no mulligan); you keep the asset, resources and clues you chose. Each investigator begins with damage and horror equal to their physical and mental trauma, at the Pearl Estate Ruins. If Dawn of the Final Day ended without a resolution, 1 doom starts on the lead investigator’s card (it counts toward the agenda).' },
			{ title: 'Pearl Ridge', text: 'Crystal Grove, the Pearl Estate Ruins and Ashen Slope are connected by their icons. ' + (FHV.rules['$location_adjacency_rule'] as Story | undefined)?.text, bullets: ['New locations are placed in an empty space next to the location they come from.'] },
			{ title: 'A Lost Legacy', text: 'At the end of each round, the investigators at the Pearl Estate Ruins may spend 2 clues per investigator, as a group, to advance. Then three Horrors in the Rock caves open next to the starting locations, and one card is dealt facedown beneath each location: the three Lairs (Salt Chamber, Larval Tunnel, Crystal Nursery) are hidden among them.' },
			{ title: 'Searching the Heath', text: '➤ If there are no clues on your location, draw the top card beneath it (a Lair comes into play next to it and reads its codex; a Crystal Remains joins your play area; anything else is resolved as if drawn from the encounter deck). ⚡ Spend 1 clue per investigator at your location to look at the top card beneath it and maybe slide it to the bottom. Each Lair\'s codex hides one Crystal Remains in a stack of three beneath it.' },
			{ title: 'The Crystal Remains', text: 'Each Crystal Remains hurts the investigator who carries it at the start of their turn. Crystal Grove (spend 1 clue per investigator) adds one you control to the victory display; resigning at the Pearl Estate Ruins adds all yours. If one is defeated, it goes back beneath the nearest Lair with the top 2 encounter cards. When everyone has resigned (or been defeated) with 1 or more in the victory display, the act advances: 3 → Resolution 1, 1–2 → Resolution 2; none → Resolution 4.' },
			{ title: 'Insects and the Brood Queen', text: 'Insects are aloof (they don\'t engage you; use an engage action to fight them) until the agenda advances to Desolation, or while the Brood Queen is at their location. Brood Soldiers patrol toward the nearest Cave with clues and add 2 shroud to their location while ready. Each time doom is placed on the agenda, reveal a token for each Insect in the victory display: a skull or auto-fail (Desolation: any symbol token) brings the Brood Queen — codex Σ: she spawns near the most investigators, in a Cave if able, and every Insect in the victory display returns to her.' },
			F.rules['$codex_rule'],
			F.rules['$residents_rule'],
			{ title: 'Mother Rachel', text: 'Mother Rachel stands on the Ashen Slope (Parley: test Willpower 2, codex 1 — her Relationship Level and 1 bonus experience each). Leah’s codex 2 is closed; Dr. Marquez’s codex Θ opens only if she is in someone’s deck (after you discover the last clue at your location).' },
		].filter((x): x is Story => !!x?.text)
	if (scenario === 'the_longest_night')
		return [
			{ title: 'Night Two', text: 'This scenario takes place at Night, on Day 2. Each investigator begins with damage and horror equal to their physical and mental trauma, at a location of their choice. Survive until the agenda runs out (dawn) and protect The Captives at The Farmhouse: they have 10 health. At 10 damage they are lost (→R3). When the agenda advances, 4 or less damage on them is Resolution 1, more is Resolution 2.' },
			{ title: 'The Onslaught', text: F.cards['10628']?.text?.replace(/<[^>]+>/g, '') },
			{ title: story.enemy_deck_rule?.title ?? 'The Enemy Deck', text: story.enemy_deck_rule?.text },
			{ title: 'The Captives', text: F.cards['10641']?.text?.replace(/<[^>]+>/g, '') },
			{ title: story.barriers_rule?.title ?? 'Barriers', text: story.barriers_rule?.text, bullets: story.barriers_rule?.bullets },
			{ title: story.decoys_rule?.title ?? 'Decoys', text: story.decoys_rule?.text, bullets: story.decoys_rule?.bullets },
			{ title: story.traps_rule?.title ?? 'Traps', text: story.traps_rule?.text, bullets: story.traps_rule?.bullets },
			{ title: 'The Act', text: 'During your turn, spend 1 clue to place 1 barrier, decoy or trap at your location (tap your location). The act\'s ➤ Resign: if each undefeated investigator has resigned, the captives are left to their fate (→R3).' },
			{ title: 'Patrol and Hunter', text: 'Every beast from the Enemy deck patrols toward The Farmhouse in the enemy phase (one location at a time); the Ursine Hybrid hunts the nearest investigator (the lead investigator if tied), and while it moves every Field location connects to the others. Aloof beasts don\'t engage you on their own — engage them to fight them.' },
			F.rules['$codex_rule'],
			{ title: 'Residents', text: 'Dr. Rosa Marquez comes along (codex Θ: after you discover the last clue at your location, place 2 barriers there), and so does each resident who shared a dance with you — use their Parley to read their codex entry once. Revealing the Barn brings Ajax (codex Ω).' },
			F.rules['$alert_rule'],
			{ title: 'Massive', text: 'The Ursine Hybrid is engaged with each investigator at its location and does not move with them. It attacks each of them in the enemy phase, then exhausts.' },
		].filter((x): x is Story => !!x?.text)
	if (scenario === 'the_twisted_hollow')
		return [
			{ title: 'Night One', text: 'This scenario takes place at Night: text after (Night) on the encounter cards is active, text after (Day) is not. Each investigator begins with damage and horror equal to their physical and mental trauma.' },
			story.darkness_level_rule,
			{ title: 'Dark locations and the Vale Lantern', text: 'Every Western Woods location is Dark, and an unrevealed one always counts as Dark. The Vale Lantern, while Lit, takes away the Dark trait: from its own location only (A Faint Hope), or from its location and each connecting location (Beacon of Hope, with the Boon trait). Lose the lantern and it lies Unlit where it fell until someone at that location picks it up and lights it again. With more than one investigator it takes up a hand slot.' },
			{ title: 'The Woods Deck', text: 'Whenever a location is revealed (while Deepening Dark is the agenda), locations from the top of the Woods deck are put into play above, below, left and right of it, unrevealed. ' + (story.location_adjacency_rule?.text ?? ''), bullets: story.location_adjacency_rule?.bullets },
			story.pursuit_rule,
			{ title: 'Looking at the revealed side', text: 'Some abilities let you look at the revealed side of a location without revealing it. The game shows you the card and marks the location with an eye on the map so you remember what you saw.' },
			F.rules['$codex_rule'],
			F.rules['$elusive_rule'],
			F.rules['$alert_rule'],
			{ title: 'Massive', text: 'An enemy with massive (Black Amanita, at Night) is engaged with each investigator at its location and does not move with them. It attacks each of them in the enemy phase, then exhausts.' },
		].filter((x): x is Story => !!x)
	if (scenario === 'in_too_deep')
		return ([
			{ title: 'Investigator Setup', text: 'Each investigator begins at the Desolate Coastline (far east), with damage and horror equal to their trauma. Your deck is the one in your campaign log (spend the experience The Syzygy made available first: Upgrade decks), plus any story assets the campaign added.' },
			{ title: story.barriers_rule?.title ?? 'Barriers', text: [story.barriers_rule?.text, ...(T.scenarios.in_too_deep?.setup.find((x) => x.id === 'barriers_rule')?.bullets ?? []).map((b) => '• ' + b)].join('\n') },
			{ title: story.location_adjacency?.title ?? 'Location Adjacency', text: [story.location_adjacency?.text, ...(T.scenarios.in_too_deep?.setup.find((x) => x.id === 'location_adjacency')?.bullets ?? []).map((b) => '• ' + b)].join('\n') },
			{ title: 'Keys', text: 'Five streets get a random facedown key when they are revealed; the black key waits at the hideout where Agent Harper was held. Take a key from a location with no clues (free). ➤ Give any of your keys to another investigator at your location. Keys open the flashbacks: 2 at Innsmouth Square (V), 5 at The Little Bookshop (VI), all 7 at Sawbone Alley (VII), the black key at Innsmouth Jail (VIII).' },
			{ title: 'Getting Out', text: 'Get to the Railroad Station in the far west and resign there. Every street has a Parley to clear a barrier; the act clears one for 1 per investigator + 1 clues. The tide rises with every agenda, and ending your turn in a fully flooded street hurts. When the last agenda falls, Innsmouth is swallowed by the sea.' },
		] as Story[]).filter((x) => !!x?.text)
	if (scenario === 'devil_reef')
		return ([
			{ title: 'Investigator Setup', text: 'Three weeks earlier. Each investigator begins in the Fishing Vessel at Churning Waters (fully flooded), with damage and horror equal to their trauma. Elina Harper sits this one out. Agent Dawson comes along: in an opening hand if the mission succeeded, else shuffled into a deck. In play he takes up the ally slot.' },
			{ title: T.scenarios.devil_reef?.setup.find((x) => x.id === 'vehicles_rule')?.title ?? 'Vehicles', text: ['Enter or leave the Fishing Vessel at your location for free, once per round (tap your location). While you are in it, your location counts as unflooded for you, and you cannot move on your own: the vessel’s ➤ ability (1 action) sails it — with everyone in it — to a connecting Ocean location. Enemies are not slowed by it.'].join('\n') },
			{ title: 'The Sea', text: 'Moving from one Ocean location to another while not in a vehicle costs 2 more actions (3 in all). If you begin your turn at a fully flooded location outside the vessel, you struggle for air: enter an unflooded or partially flooded location, or the vessel, before your turn ends, or take 5 direct damage.' },
			{ title: T.scenarios.devil_reef?.setup.find((x) => x.id === 'location_adjacency_rule')?.title ?? 'Location Adjacency', text: 'Every island connects to Churning Waters, and the revealed islands connect to each other in a ring by the symbols on their cards: Lonely Isle, Black Reef, Waveworn Island, Hidden Cove, Salt Marshes, and back to Lonely Isle. The dashed lines on the map show every connection. An island moves to its own place on the map when it is revealed, so that no lines cross. Its caves then come out of the rock below, left or right of it — Tidal Tunnels and the Unfathomable Depths — and adjacent caves are connected. The Terror of Devil Reef cannot enter caves.' },
			{ title: 'Keys', text: 'Tidal Pools and Bootlegger’s Hideaways hold the red, yellow, green and blue keys (facedown): take one when its location has no clues. The purple, white and black keys lie in the Unfathomable Depths of Y’ha-nthlei, and can only be claimed there: the investigators at the location must control the two keys it names and spend the clues it asks for, as a group. Each one reads a Flashback and brings out a relic that follows its key.' },
			{ title: 'Getting Out', text: 'Control the purple, white and black keys to finish (→R1). At Churning Waters, everyone in the vessel may resign together; their purple, white and black keys go on the act — the others are left to fend for themselves. The keys’ final places matter in Interlude III. When agenda 1 runs out, The Terror of Devil Reef rises where the vessel is; when agenda 2 runs out, the tide has grown stronger (→R1).' },
		] as Story[]).filter((x) => !!x?.text)
	if (scenario === 'horror_in_high_gear')
		return ([
			{ title: 'Investigator Setup', text: 'Each investigator boards one of the two cars (no more than two in each; a car nobody boards is out of the game), and each car has a driver. Everyone begins at the front of the road, with damage and horror equal to their trauma.' },
			{ title: 'The Old Innsmouth Road', text: 'The road is laid out in columns, from the rear (left, or the bottom on a screen held upright) to the front. Each location is connected to every location in the column behind it and the column ahead of it, but not to the others in its own column; the cards print no connection symbols. When a location with Road X is revealed and nothing is ahead of it, X facedown locations go in front of it: the top card of the Road deck, and Long Ways Around for the rest, shuffled together. Falcon Point Approach is one of the last three cards of the Road deck.' },
			{ title: 'Vehicles', text: 'Tap a car to see what you can do with it. While you are in a car you cannot move on your own; everyone in it moves with it. You can only get in or out while it is stopped (free, once per round). Only the driver can use its ➤ abilities; if the driver gets out or is defeated, the other investigator takes the wheel. On foot, moving costs 3 actions in all. Cars do not keep enemies from moving or engaging you.' },
			{ title: 'Running / Stopped', text: 'Running, the driver may drive on once per round: draw an encounter card, then move the car. At the end of each investigation phase every running car must move to a connecting location of the driver’s choice. A stopped car stays put. Stopping and starting cost 1 action each: stop before a Cliffside Road or a Tight Turn takes its toll, and gather the clues it asks for.' },
			{ title: 'Leaving a Location', text: 'Many roads ask for clues when a car leaves, for each investigator in it, once per game for each car: Dimly Lit Road (horror for each clue you lack), Tight Turn (damage), Cliffside Road (the driver tests; failing loses the car and deals 10 damage to everyone in it), Desolate Road (a pursuer catches up with you there). A car on the Long Way Around cannot leave until the end of the next round.' },
			{ title: 'The Chase', text: 'Every enemy hunts. At the end of each round the empty road behind you is removed, up to the location behind the rearmost investigator; places with Victory and no clues left go to the victory display. When every undefeated investigator is at Falcon Point Approach, you have made it (→R1).' },
		] as Story[]).filter((x) => !!x?.text)
	if (scenario === 'a_light_in_the_fog')
		return ([
			{ title: 'Investigator Setup', text: 'Each investigator begins at the Falcon Point Gatehouse, with damage and horror equal to their trauma. The agenda begins with 1 doom if you arrived after sunrise, and 1 more if the tide has grown stronger. The relics you brought to the lighthouse wait at the Lighthouse Stairwell (⚡ add 1 to your hand).' },
			{ title: 'Location Placement', text: 'Locations stand in rows, and every location on a row is connected to all the others on it. Between rows only the symbols on the cards connect: Lantern Room, Lighthouse Stairwell and the three Sunken Grottos, one below the other. The Holding Cells belong to no row and connect to each Sunken Grotto. The lighthouse can only be partially flooded, the Lantern Room and the Holding Cells not at all.' },
			{ title: 'The Lighthouse Basement', text: 'Spend 3 clues per investigator, as a group, before the agenda runs out — or Oceiros Marsh ambushes you. Either way he carries the blue key, and the basement is locked without it. Evade him to take a key for each point you succeed by, or defeat him. Entering the basement opens three rows of Tidal Tunnels.' },
			{ title: 'Captured!', text: 'When Oceiros Marsh attacks you in the enemy phase you are captured and he takes your keys; Taken Captive drags you off too. The cards in your hand slots go back to your hand, and you are put in the Holding Cells: captives cannot move, fight or be engaged. Hunters still come for a captive who is the nearest investigator, and wait outside the bars. ➤ Test Combat or Agility (3) to free a captive; the yellow key opens the cells for sure. If anyone is captured during agenda 2, everyone is, and the depths open at once.' },
			{ title: 'Keys', text: 'Red: a gilded key of coral, inscribed “Y’ha-nthlei” (Shrine to Hydra). Black: a map of the depths beneath Devil Reef (Sunken Archives). Blue: a key with an engorged fish eye (Oceiros Marsh). Yellow: a ring of prison cell keys (the Cottage). White: a pocket telescope (Lantern Room). Purple and green lie in the Tidal Pools: the larva of a malformed fish, and a cluster of raw peridot. Take a key from a location with no clues (free). ➤ Give any of your keys to another investigator at your location.' },
			{ title: 'The Tide', text: 'In act 3, at the end of the investigation phase, each investigator at a fully flooded location takes 3 damage or moves to the location directly below. When agenda 3 runs out the lighthouse is cut off and Oceiros returns; from then on the 4 bottommost locations flood again and again. When nothing is left to flood, everyone drowns (→R3) and the campaign is lost.' },
			{ title: 'Getting Out', text: 'Resign at the Falcon Point Gatehouse, or in the Moon Room while it is unflooded (the Pump Room can drain it) — the diving suits are there. Your black and red keys go on the act: you will want them later. When every undefeated investigator has resigned, the act advances (→R1 if anyone left through the Moon Room, else →R2).' },
		] as Story[]).filter((x) => !!x?.text)
	if (scenario === 'into_the_maelstrom')
		return ([
			{ title: 'Investigator Setup', text: 'Each investigator begins at the Gateway to Y’ha-nthlei, with damage and horror equal to their trauma. The campaign log decides which keys you already carry: blue (you possess the key to Y’ha-nthlei), red (a map of it), green (its guardian is dispatched), yellow (the gateway recognizes you as its rightful keeper). The rest are hidden facedown in the tunnels, with some of the purple, white and black keys. Whoever brought a diving suit wears it.' },
			{ title: 'Location Adjacency', text: 'Locations next to each other (left, right, above, below) are connected; diagonals are not. Act 1: eight Tidal Tunnels around the Gateway. Act 2: the city, bigger with more investigators.' },
			{ title: 'Into the City', text: 'Act 1: find the blue, red, green and yellow keys (Dark Abyss and Tidal Pool hide them), and gather everyone at the Gateway. You choose when to enter: whatever is left in the tunnels then is gone, keys too. Purple, white and black are worth bringing.' },
			{ title: 'Draining Y’ha-nthlei', text: 'The city enters play partially flooded, its four Sanctums fully. Act 2 is won when every location is unflooded. ⚡ Spend 1 clue per investigator at a Lair, as a group, or remove 1 damage per investigator from an Ancient One at your location, to lower the flood level of a location that is not a Sanctum. A Sanctum drains only by its own key and 1 clue per investigator: blue at Statues in the Deep, green at Submerged Temple, red at Syzygy Chamber, yellow at Onyx Guardians. It never floods again, and Dagon and Hydra are evaded.' },
			{ title: 'Dagon and Hydra', text: 'Asleep, they cannot attack, engage or be harmed, but if anyone is in their lair at the end of the investigation phase while they are ready, 1 doom goes on them. ➤ Test Willpower (4) to exhaust them or remove 1 doom; fail by 3 or more and they take 1. Awake, they hunt, are Massive, retaliate, and have no health: they can be hurt but never defeated. Each Sanctum with a key on it gives them −1 fight. What you do to them happens to one of their Brood too.' },
			{ title: 'Memories', text: 'If the Order’s ritual was disrupted, placing all seven keys on locations and going to the Lair of Dagon brings back Flashback XIV, and with it a second objective of your choosing.' },
			{ title: 'Struggle for Air', text: 'If you begin your turn at a fully flooded location, enter an unflooded or partially flooded one before your turn ends, or take 5 direct damage. A diving suit spares you this, and takes 1 of any damage placed on you, except direct damage.' },
		] as Story[]).filter((x) => !!x?.text)
	if (scenario === 'the_lair_of_dagon')
		return ([
			{ title: 'Investigator Setup', text: 'One week earlier. Each investigator begins at the Grand Entryway, with damage and horror equal to their trauma. Elina Harper sits this one out. Your memories decide the rest: 4 or fewer add 5 bless tokens to the chaos bag, 5 to 7 add 2 curse tokens, 8 or more add 5. If you decided to stick together, Agent Dawson comes in with you (he takes up the ally slot).' },
			{ title: 'Location Placement', text: 'Locations connect by the symbols on their cards; the dashed lines on the map show every connection. The Grand Entryway connects to both First Floor Halls and to Foul Corridors; Foul Corridors connects to both Second Floor Halls and to the Third Floor Hall, which is locked. The halls on each floor are shuffled. When the caves open, everything but the Grand Entryway is gone: it connects to each of the seven Tidal Tunnels, and the tunnels do not connect to each other. The Lair of Dagon lies beyond the Doorway to the Depths.' },
			{ title: 'Keys', text: 'Take a key from a location with no clues (free), or from the enemy that carries it by defeating it. Black: a crest carved with an arcane sigil (the Apostle of Dagon, on the second floor). Purple: a crest inscribed with a circle of words (the third floor). Red: a crest depicting a great sacrifice (Hall of Blood). Green: a crest depicting a widening fish-eye (appears with the Doorway to the Depths). White and yellow: crests of the sun and moon (the Tidal Pools). Blue: a scroll of the Order’s secrets. ➤ Give any number of your keys to an investigator at your location.' },
			{ title: 'Spending Keys', text: 'Many abilities ask you to spend a key: only whoever controls it may. Spent keys go on the scenario card, and each one there makes the skull token worse. Black at Foul Corridors unlocks the third floor; red at Hall of the Deep earns the Y’ha-nthlei Statue; a blue, red, white or yellow key buys boons at Hall of Loyalty, clears the Obstacles at your location, or turns the Statue to its Blessed side.' },
			{ title: 'Going Down', text: 'Act 1: at the Grand Entryway, spend the purple key and 3 clues per investigator, as a group, then gather everyone there. Act 2: find the Doorway to the Depths and spend the green key and 3 clues per investigator there. Act 3: at the Lair of Dagon, test Willpower or Agility (3) to place your clues on the act, 3 per investigator in all (→R1).' },
			{ title: 'Dagon', text: 'Dagon sleeps in his lair. While he does, he cannot attack, engage or be harmed, but each skill test an investigator fails there puts 1 resource on him, and at 2 + 1 per investigator he awakens. ➤ Spend 1 key to remove 1 resource. Awake, he is Massive and attacks whoever fails a test there.' },
			{ title: 'Curse and Bless Tokens', text: 'Curse is −2, bless is +2, and each makes you reveal another token. Once revealed they leave the bag at the end of the test. There are never more than 10 of a kind in it. A curse revealed during the same test as the cultist token makes you fail.' },
			{ title: 'Struggle for Air', text: 'If you begin your turn at a fully flooded location, enter an unflooded or partially flooded one before your turn ends, or take 5 direct damage.' },
		] as Story[]).filter((x) => !!x?.text)
	if (scenario === 'traces_to_nowhere')
		return ([
			{ title: 'Investigator Setup', text: 'A side story (standalone). Each investigator begins at Steer’s Office. Aziza Steer has been abducted: her card waits facedown beneath the scenario reference card.' },
			{ title: story.abducted_rule?.title ?? 'Abducted', text: [story.abducted_rule?.text, story.something_abducts_rule?.text, story.rescued_rule?.text].filter(Boolean).join('\n\n') },
			{ title: 'The Leads Deck', text: 'The four Witnesses and the top encounter cards (2, or 3 with 3–4 investigators) make the Leads deck. At Steer’s Office the investigators there may spend 1 clue per investigator, as a group (⚡), to draw its top card. A Witness or Suspect comes into play where their card says; anything else resolves as an encounter card.' },
			{ title: 'Witnesses, Suspects and the Codex', text: 'Witnesses and Suspects are story assets with Parley abilities (tap their chip on the map). Each Parley reads a codex entry (A–J): A, B and C seal a chaos token on the scenario reference card — the first seal advances act 1, the second act 2, whose back picks the Suspects by the two tokens sealed. The Suspects’ entries lead to the culprit, and to Interlude: The Culprit.' },
			{ title: 'The Otherworld', text: 'In the interlude everyone is pulled down into Bone Pit, the Abductor turns into the Dimensional Shambler, and the culprit climbs out of the pit. The abducted cards lie beneath Bone Pit (spend clues there to move them beneath The Portal, where they can be rescued) and the Shambler carries one per investigator. Defeat the Shambler and bring the culprit back to an Arkham location (their Parley) — anyone still abducted is left behind.' },
			{ title: 'Location Placement', text: 'Locations connect by the symbols on their cards; the dashed lines on the map show every connection. Steer’s Office is at the top, between Merchant District and French Hill; the other locations join the map as the case brings them into play. The Otherworld is a row of its own below Arkham: Ethereal Perch connects to both The Portal and Bone Pit, but those two don’t connect to each other. No connection joins Arkham and the Otherworld: only card abilities, such as The Portal’s and the Black Door’s, move you between them.' },
		] as Story[]).filter((x) => !!x?.text)
	if (scenario === 'the_vanishing_of_elina_harper')
		return ([
			{ title: 'Investigator Setup', text: 'Five weeks earlier, in Innsmouth. Each investigator begins at Innsmouth Square, with damage and horror equal to their trauma. Each investigator may now spend the experience under “Unspent Experience”: Upgrade decks, on the title screen, before you start this scenario.' },
			{ title: story.find_agent_harper_rule?.title ?? 'Find Agent Harper', text: story.find_agent_harper_rule?.text },
			{ title: 'The Leads Deck', text: 'One Suspect and one Hideout lie facedown beneath Finding Agent Harper. The other five of each are shuffled into the Leads deck. The act’s ⚡ Parley ability (once per round, tap the act or your location): spend X clues per investigator, as a group, to reveal the top X cards (up to 3) and draw 1 of them. The rest go back, shuffled, with the top card of the encounter deck. A Suspect comes into play, aloof, at their location with 1 clue per investigator; a Hideout comes into play; anything else is resolved as an encounter card. Everything you see is ruled out — the Finding Agent Harper notebook (next to the act) crosses it off for you.' },
			{ title: 'Suspects', text: 'Each Suspect has a Parley ability (tap them) to take their clues; with none left, they go to the victory display. If you defeat a Suspect who isn’t the kidnapper, you take the clues on them — and they are out for blood.' },
			{ title: 'The Accusation', text: 'At the end of any round you may advance the act: name one Suspect (not in play or in the victory display) and one Hideout (not in play). Both wrong: you are on the wrong track and resign (→R1). One right: an Angry Mob gathers in Innsmouth Square. Then The Rescue begins at the real Hideout, with the kidnapper (no longer aloof, +1 health per investigator) and 1 extra clue per investigator. Free Elina Harper (no clues left there) or subdue the kidnapper — with 2 or more investigators, both. If agenda 2 runs out first, you are Driven Out (→R1).' },
			{ title: 'Location Placement', text: 'Locations connect by the symbols on their cards; the dashed lines on the map show every connection. The town is a diamond around Innsmouth Square, and the Hideouts join it in the spaces above and below as they are found. Innsmouth Jail and New Church Green each connect to three town locations (Innsmouth Square is one of them); the other Hideouts connect to two. No two Hideouts connect to each other.' },
		] as Story[]).filter((x) => !!x?.text)
	if (scenario === 'one_last_job')
		return ([
			{ title: 'Investigator Setup', text: 'Each investigator begins at Tillinghast Esoterica, with damage and horror equal to their trauma. Your deck is the one saved in the deck builder.' },
			{ title: 'Location Placement', text: 'Locations connect by the symbols on their cards; the dashed lines on the map show every connection. Northside, Downtown and Easttown are the top row; Tillinghast Esoterica, Miskatonic University and Rivertown the bottom one. Tillinghast Esoterica connects only to the location to its right (Miskatonic University). Northside connects to Miskatonic University and Downtown, Downtown to Easttown, Easttown to Rivertown, and Rivertown to Miskatonic University. The gang’s hideout comes into play later: Hibb’s Roadhouse below Easttown, or La Bella Luna above Downtown.' },
			{ title: 'Questioning the Gangs', text: 'Act 1: ⚡ spend clues equal to the remaining health of an engaged Criminal enemy at your location to parley it away (discard it): 1 clue goes on the act. At the end of the round, with 2 + 1 per investigator clues on the act, it advances: the gang that has the shipment shows its hideout, and its boss is there. Whenever the last clue is taken from an Arkham location, the agenda lets you discard the top 3 encounter cards: each Criminal enemy among them spawns at the nearest empty location — someone new to question.' },
			{ title: 'The Boss', text: 'Act 2: hurt her (the act advances), or parley — spend up to 4 resources (each makes the test 1 easier, difficulty 5) and place 1 of your clues on her for each point you succeed by; with 3 clues on her the act advances. Then the other gang comes calling. If she has clues, her people are on your side: the other boss starts hurt, and some of her clues pass to her crew.' },
			{ title: 'Face the Music', text: 'Act 3: each Criminal enemy with clues on it is aloof — on your side. ➤ Parley: remove 1 clue from one at your location and it deals its damage to another enemy there. At the end of a round with an Elite enemy (Sadie Sheldon or Naomi O’Bannion) in the victory display: Resolution 1. When agenda 2 runs out, everyone is defeated and suffers 1 physical trauma.' },
			{ title: 'Sadie and Naomi', text: 'Neither can move: when you move away they stay behind (and disengage). Both get +1 health per investigator. Sadie Sheldon retaliates (a failed attack while she is ready: she attacks you) and gets +1 fight for each damage on her (max +3). Naomi O’Bannion is alert (a failed evade: she attacks you), and the first time she is evaded each round she readies — unless an investigator at her location takes 1 damage.' },
			{ title: 'Tillinghast Esoterica', text: '➤ The investigators there spend 1 clue per investigator, as a group (once per game): the investigators discovered an alien language. It is recorded in your campaign log, and after the scenario you translate your first glyph.' },
			{ title: 'Alert', text: (TD.rules['$alert_rule'] as Story | undefined)?.text },
		] as Story[]).filter((x) => !!x?.text)
	if (scenario === 'river_of_blood')
		return ([
			CB.rules['$blood_tokens_rule'] && { title: 'Blood Tokens', text: '−1, and reveal another token. If the test fails, 1 blood token revealed during it is sealed on you: out of the bag, on your investigator. No more than 3 on one investigator, or 12 in all. The marker next to the act counts those in the bag.' },
			{ title: 'Julia Stern', text: 'She lies facedown beneath one of the three Lairs (Waterfront Warehouse, Back Alley, Unvisited Isle), among encounter cards. Act 1: at a Lair, ➤ spend 2 clues as a group to draw every card beneath it; Julia comes out with a snare on her. Act 2: ➤ at her location, spend 1 clue per investigator as a group for another snare. Each time she would take damage a snare comes off; without one the damage is 0. If she leaves play undefeated, act 1 begins again.' },
			{ title: 'Day and Night', text: 'Agendas 1 and 3 are days: when the enemy phase ends Julia hides again beneath the Lair she is at (her damage is gone), or moves toward the nearest one. At dusk everything beneath the Lairs is turned up, and with 2 or more cards there a blood token goes into the bag. Agendas 2 and 4 are nights: she stays out, and hunts the nearest Civilian. At the dawn after the first night she heals and hides; half that damage comes back on the last night. The third dawn is Resolution 3.' },
			{ title: 'Civilians', text: 'Waterfront Civilians are Aloof and Doomed: when one is defeated, 1 doom goes on the agenda, and it may advance. ➤ Parley: test Willpower (2) to send one home, set aside until the next dusk or dawn.' },
			{ title: 'Predator', text: 'After hunters move and before enemies attack, each ready, unengaged enemy with Predator deals 1 damage to a non-Elite enemy at its location with a lower fight value (the one with the least health left).' },
			F.rules['$elusive_rule'],
			F.rules['$patrol_rule'],
			{ title: 'Location Placement', text: 'Locations connect by the symbols on their cards; the lines on the map show them. Water Street, Garrison Street and the Waterfront Warehouse connect to each other, and so do River Docks, Main Street and the Back Alley; Erwin Bridge joins the four streets. An arrow is a way that leads only one way: from Unvisited Isle back to River Docks. To reach the Isle, hire a captain at River Docks — or fall off the bridge. Until the Isle is revealed, enemies pass between it and River Docks.' },
		] as Story[]).filter((x) => !!x?.text)
	if (scenario === 'new_horizons')
		return ([
			{ title: 'By Day or After Dark', text: 'By day there are Factory Workers on the floor (➤ Parley: test Intellect (2) to send one away) and, once the first agenda turns, the manager, Javier Rivera: parley to steal his keys. After dark the keys are in Storage, the Night Watchman comes when the agenda turns, and he follows every noise: whenever you discover clues he readies, or moves toward you.' },
			{ title: 'The Hatch', text: 'Act 1: at the end of a round, investigators at Storage may spend 3 clues per investigator as a group. The Cavern Entrance opens below, the workers are gone, and the dark comes into the encounter deck.' },
			{ title: 'Under the Plant', text: 'Act 2: three Side Chambers hide the Hidden Laboratory, the Locked Chamber and the Secret Chamber. On Easy and Standard all three are there at once, and entering an unseen one costs 1 clue per investigator at the Cavern Entrance; on Hard and Expert you spend those clues at the Entrance to find each one. The Laboratory and the Locked Chamber each put 1 clue on the act; with 2 at the end of a round, a tunnel leads on from the Secret Chamber.' },
			{ title: 'Zburamoarte', text: 'Massive, Predator, Retaliate; it cannot move, and it heals whenever it deals damage. ➤ In its Lair, spend 1 clue per investigator as a group for an attack that succeeds and deals 2 damage. Defeat it: Resolution 3.' },
			{ title: 'Getting Out', text: '➤ Resign at the Loading Dock (after dark, someone must force the door first: Combat 3, or 1 with 1 doom of noise). When everyone left has resigned: Resolution 1, or Resolution 2 if the act has reached Bring Down the Beast. When the second agenda runs out: Resolution 4.' },
			CB.rules['$blood_tokens_rule'] && { title: 'Blood Tokens', text: '−1, and reveal another token. If the test fails, 1 blood token revealed during it is sealed on you. Here the cultist and the tablet are worse while one is.' },
			F.rules['$patrol_rule'],
			F.rules['$alert_rule'],
			{ title: 'Location Placement', text: 'Locations connect by the symbols on their cards; the lines on the map show them. An arrow is a way that leads only one way: from Storage down to the Cavern Entrance, and from the Cavern Entrance out to the Loading Dock.' },
		] as Story[]).filter((x) => !!x?.text)
	if (scenario === 'blood_money')
		return ([
			{ title: 'The Guests', text: 'Tap a ready Suspicious Guest at your location, on your turn, and spend 1 clue or 2 resources to talk (codex A, no action). Chaos tokens are revealed until one shows a symbol that isn’t sealed on an enemy yet; the symbol says what happens. Most guests are evaded, and the token is sealed on them — or, for the skull, cultist and blood, on Priscilla Thomas while she is here.' },
			{ title: 'Priscilla Thomas', text: '➤ Parley at her location: spend 1 clue per investigator, all of them yours (codex B). Every token sealed on her is released and becomes 1 horror on her; then an investigator there tests Willpower or Intellect (3) for 1 more. With 4 horror she leaves. When she is gone at the end of a round, however that happened, act 1 advances.' },
			{ title: 'Where Is Wilkes?', text: 'Act 2: investigators at the Study or the Dining Hall spend 3 clues per investigator as a group to enter the Master Bedroom. Howard Wilkes is there, and the party is over. If Zburamoarte is dead he arrives exhausted; otherwise he attacks everybody in the room.' },
			{ title: 'Bloodbath', text: 'Act 3: defeat Howard Wilkes for Resolution 1. When everyone left has resigned at the Foyer: Resolution 2. ➤ Lead the Civilians at your location to the next room (test Willpower or Intellect (4), or spend 1 clue per investigator), and ➤ at the Foyer get them out, one at a time: each is worth 1 experience to everybody.' },
			{ title: 'Who Dies', text: 'Under agendas 1 and 2 every defeated Ally, Civilian and Cultist goes to the victory display, and each one there is a Child of Blood when agenda 2 ends. Investigators who are defeated in this scenario are killed.' },
			CB.rules['$blood_tokens_rule'] && { title: 'Blood Tokens', text: '−1, and reveal another token. If the test fails, 1 blood token revealed during it is sealed on you. Here the skull is worse for each one.' },
			F.rules['$elusive_rule'],
			F.rules['$alert_rule'],
			{ title: 'Location Placement', text: 'Locations connect by the symbols on their cards; the lines on the map show them. The Foyer, the Study and the Dining Hall connect to each other; the Office opens off the Study and the Kitchen off the Dining Hall. The Master Bedroom, later, connects to the Study and the Dining Hall, and the Balcony to the Master Bedroom.' },
		] as Story[]).filter((x) => !!x?.text)
	return ['the_depths_rule', 'location_connectivity_rule', 'keys_rule', 'flashbacks_rule'].map((id) => story[id]).filter((x): x is Story => !!x)
}

export type CampaignId = 'tic' | 'fhv' | 'ttn' | 'tdc' | 'cob'
export const CAMPAIGNS: Record<CampaignId, { name: string; first: string; art: string; standalone?: boolean; soon?: boolean }> = {
	tic: { name: 'The Innsmouth Conspiracy', first: 'the_pit_of_despair', art: '07042' },
	fhv: { name: 'The Feast of Hemlock Vale', first: 'fhv_prologue', art: '10706a' },
	ttn: { name: 'Traces to Nowhere', first: 'traces_to_nowhere', art: '73008', standalone: true },
	/** soon: the home screen opens the campaign guide instead of starting a game */
	tdc: { name: 'The Drowned City', first: 'tdc_prologue', art: '11509' },
	cob: { name: 'Children of Blood', first: 'cob_prologue', art: '13016' },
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

export const hasTrait = (code: string, t: string) => traitsOf(code).includes(t.toLowerCase())

/** Card picture. Falls back through other printings in the UI (see ui/Card.tsx). */
export const img = (code: string, back = false) => `https://arkhamdb.com/bundles/cards/${code}${back ? 'b' : ''}.png`
/** arkham.build's card image bucket: every card, fronts and backs (`<code>b`). */
export const imgBuild = (code: string, back = false) => `https://assets.arkham.build/optimized/${code}${back ? 'b' : ''}.webp`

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
