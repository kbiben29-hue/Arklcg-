// Deckbuilding rules from each investigator's ArkhamDB deck options, and a quick starter deck.
import { PCARDS, PLAYER, requirements, type DeckOption, type PCard } from './data'
import { abilities, boosts, eventEffects, skillBonus } from '../engine/cards'

export interface Deck {
	id: string
	name: string
	inv: string
	cards: string[] // every card, requirements and weaknesses included
	updated: number
	/** picks for deck options like "secondary class" */
	choices?: Record<string, string>
}

const lower = (s?: string) => (s ?? '').toLowerCase()
const traitsOf = (c: PCard) => lower(c.traits).split('.').map((t) => t.trim()).filter(Boolean)

function classesOf(c: PCard) {
	return [c.cls, c.cls2, c.cls3].filter(Boolean) as string[]
}

export function matches(c: PCard, o: DeckOption, choice?: string): boolean {
	const lvl = c.xp ?? 0
	if (o.level && (lvl < o.level.min || lvl > o.level.max)) return false
	let any = false
	if (o.faction) {
		if (!o.faction.some((f) => classesOf(c).includes(f))) return false
		any = true
	}
	if (o.faction_select) {
		const f = choice ?? o.faction_select[0]
		if (!classesOf(c).includes(f)) return false
		any = true
	}
	if (o.trait) {
		const t = traitsOf(c)
		if (!o.trait.some((x) => t.includes(x.toLowerCase()))) return false
		any = true
	}
	if (o.uses) {
		const m = (c.text ?? '').match(/Uses \(\d+ (\w+?)s?\)/)
		if (!m || !o.uses.some((u) => u.replace(/s$/, '') === m[1].toLowerCase().replace(/s$/, ''))) return false
		any = true
	}
	if (o.type) {
		if (!o.type.includes(c.type)) return false
		any = true
	}
	if (o.slot) {
		if (!o.slot.some((s) => lower(c.slot).includes(s.toLowerCase()))) return false
		any = true
	}
	if (o.text) {
		if (!o.text.some((re) => new RegExp(re, 'i').test(c.text ?? ''))) return false
		any = true
	}
	if (o.tag || o.permanent || o.option_select) return false
	return any || !!o.level
}

/** "Agnes Baker deck only.", "[[Miskatonic]], [[Scholar]] deck only.": newer printings say it only in their text. */
function someoneElses(inv: PCard, c: PCard) {
	const at = c.text?.indexOf(' deck only') ?? -1
	if (at < 0) return false
	const only = c.text!.slice(0, at + 10).split('\n').at(-1)!
	const traits = [...only.matchAll(/\[\[(.+?)\]\]/g)].map((m) => m[1].toLowerCase())
	return traits.length ? !traits.some((t) => (inv.traits ?? '').toLowerCase().includes(t)) : !only.includes(`${inv.name} deck only`)
}

/** Which option lets this card in (-1 = not allowed). */
export function allowedBy(inv: PCard, c: PCard, choices: Record<string, string> = {}): number {
	if (c.type === 'investigator') return -1
	if (c.restrict) return c.restrict.includes(inv.code) || (inv.parallelOf && c.restrict.includes(inv.parallelOf)) ? 99 : -1
	if (c.subtype || someoneElses(inv, c)) return -1
	const opts = inv.options ?? []
	for (let k = 0; k < opts.length; k++) {
		const o = opts[k]
		if (o.not) {
			if (matches(c, { ...o, not: false }, choices[k])) return -1
			continue
		}
		if (matches(c, o, choices[String(k)])) return k
	}
	return -1
}

export interface Check {
	ok: boolean
	size: number
	count: number
	errors: string[]
	limits: { label: string; used: number; max: number }[]
	weaknesses: number
	weaknessesNeeded: number
	xp: number
}

/** Roland Banks (The Fed): 3 different Directives, chosen when the deck is made. They share one title. */
export const DIRECTIVES = ['90025', '90026', '90027', '90028', '90029']
const FED = '90024'
export const isDirective = (inv: PCard, code: string) => inv.code === FED && DIRECTIVES.includes(code)

/** Lily Chen: one Discipline when the deck is made, and a different one for every 15 experience earned in total, each with
 * its own Burden of Destiny. They share one title. */
const LILY = '08010'
export const DISCIPLINES = ['08011a', '08012a', '08013a', '08014a']
export const BURDEN = '08015'
export const isDiscipline = (inv: PCard, code: string) => inv.code === LILY && DISCIPLINES.includes(code)
export const disciplineLimit = (earned = 0) => Math.min(DISCIPLINES.length, 1 + Math.floor(earned / 15))
/** How many more Disciplines this deck may take. */
export const disciplineRoom = (inv: PCard, cards: string[], earned = 0) =>
	inv.code === LILY ? Math.max(0, disciplineLimit(earned) - cards.filter((c) => isDiscipline(inv, c)).length) : 0

/** earned: all the experience the investigator has earned in this campaign, spent or not */
export function check(inv: PCard, cards: string[], choices: Record<string, string> = {}, xpAvailable = 0, earned = 0): Check {
	const req = requirements(inv)
	const reqCodes = new Set(req.cards.flat())
	const errors: string[] = []
	let count = 0
	let weaknesses = 0
	const ownWeak = new Set<string>()
	let xp = 0
	const perName = new Map<string, PCard[]>()
	const perOption = new Map<number, number>()
	for (const code of cards) {
		const c = PCARDS[code]
		if (!c) continue
		if (c.subtype) {
			// more copies of a signature weakness don't stand in for a missing basic one
			if (!reqCodes.has(code) || !ownWeak.has(code)) weaknesses++
			ownWeak.add(code)
			continue
		}
		if (reqCodes.has(code) || c.restrict) continue
		// permanent cards don't count toward the deck's size
		if (!c.permanent) count++
		if (isDirective(inv, code) || isDiscipline(inv, code)) continue
		xp += (c.xp ?? 0) * (c.exceptional ? 2 : 1)
		// copies are counted by title, whatever their level
		perName.set(c.name, [...(perName.get(c.name) ?? []), c])
		const by = allowedBy(inv, c, choices)
		if (by < 0) errors.push(`${c.name} is not allowed for ${inv.name}.`)
		else perOption.set(by, (perOption.get(by) ?? 0) + 1)
	}
	for (const [name, copies] of perName) {
		const lim = Math.min(...copies.map((c) => c.limit ?? (c.exceptional ? 1 : 2)))
		if (copies.length > lim) errors.push(`Too many copies of ${name} (${copies.length}/${lim}).`)
	}
	const limits: Check['limits'] = []
	;(inv.options ?? []).forEach((o, k) => {
		if (!o.limit) return
		const used = perOption.get(k) ?? 0
		const label = o.error?.match(/more than \d+ (.+?) cards?/i)?.[1] ?? 'Other Classes'
		limits.push({ label: /class|guardian|seeker|rogue|mystic|survivor/i.test(label) ? 'Other Classes' : label, used, max: o.limit })
		if (used > o.limit) errors.push(o.error ?? `Too many cards from option ${k + 1}.`)
	})
	if (inv.code === FED) {
		const mine = cards.filter((c) => isDirective(inv, c))
		limits.push({ label: 'Directives', used: mine.length, max: 3 })
		if (mine.length > 3) errors.push(`Too many Directives (${mine.length}/3).`)
		if (new Set(mine).size < mine.length) errors.push('Each Directive can be in the deck only once.')
	}
	const disciplines = cards.filter((c) => isDiscipline(inv, c))
	if (disciplines.length) {
		const max = disciplineLimit(earned)
		if (disciplines.length > max) errors.push(`Too many Disciplines (${disciplines.length}/${max}): one more for every 15 experience earned.`)
		if (new Set(disciplines).size < disciplines.length) errors.push('Each Discipline can be in the deck only once.')
		if (disciplines.length > 1 && cards.filter((c) => c === BURDEN).length < disciplines.length) errors.push('Each Discipline needs its own Burden of Destiny.')
	}
	const missing = req.cards.filter((alts) => !alts.some((a) => cards.includes(a)))
	if (missing.length) errors.push(`Missing required cards: ${missing.map((m) => PCARDS[m[0]]?.name ?? m[0]).join(', ')}.`)
	if (count !== req.size) errors.push(`A deck needs ${req.size} cards (has ${count}).`)
	if (xp > xpAvailable) errors.push(`Spends ${xp} XP but only ${xpAvailable} is available.`)
	const sigWeak = req.cards.flat().filter((c) => PCARDS[c]?.subtype && cards.includes(c)).length
	const weaknessesNeeded = req.random + req.cards.filter((alts) => alts.some((a) => PCARDS[a]?.subtype)).length
	if (weaknesses < weaknessesNeeded) errors.push('Missing a weakness.')
	void sigWeak
	return { ok: !errors.length, size: req.size, count, errors, limits, weaknesses, weaknessesNeeded, xp }
}

/** How much of a card the game runs by itself (higher = better for quick decks). */
export function autoScore(c: PCard): number {
	if (c.type === 'skill') {
		const b = skillBonus(c.code)
		return b.manual ? 0 : 2
	}
	if (c.type === 'event') return eventEffects(c.code).auto ? 3 : 0
	if (c.type === 'asset') {
		const ab = abilities(c.code)
		const b = boosts(c.code)
		const all = ab.every((a) => a.auto && a.timing !== 'reaction')
		if (!all) return 0
		return (ab.length ? 2 : 0) + (b.length ? 2 : 0) + (c.hp || c.san ? 1 : 0)
	}
	return 0
}

/** The cards a deck may take; `rewards` adds hidden campaign reward cards the player has earned (Aziza Steer, Chosen of Zburamoarte). */
export function pool(inv: PCard, choices: Record<string, string> = {}, rewards: string[] = []): PCard[] {
	const extra = rewards.map((r) => PCARDS[r]).filter((c) => c && !PLAYER.includes(c))
	return [...PLAYER, ...extra].filter(
		(c) => c.type !== 'investigator' && (!c.hidden || rewards.includes(c.code)) && !c.subtype && !c.myriad && !c.customizable && !c.bonded && allowedBy(inv, c, choices) >= 0,
	)
}

/** Signature cards that come in more than one copy (the investigator's back says how many). Not here: On the Mend (one for
 * each investigator: the engine sets them aside) and Occult Evidence (one in a deck of 30). */
export const COPIES: Record<string, number> = {
	'03012': 3, // The Painted World
	'03018': 2, // Improvisation
	'03019': 2, // Crisis of Identity
	'06011': 2, // Tony's .38 Long Colt
	'09002': 2, // "As you wish"
	'10010': 3, // Beguile
	'11002': 2, // Determined
	'11015': 3, // Psychic Sensitivity
	'11016': 3, // Prophecy of the End
	'11018': 3, // Grim Resolve
	'60502': 3, // Neither Rain nor Snow
	'89003': 3, // Regurgitation
	'89004': 3, // Reality Acid
}
/** Lily Chen starts with one Discipline of her choice; the starter deck takes Prescience of Fate (+1 combat). */
const DISCIPLINE = '08013a'

/** A legal level-0 deck that the game runs well, plus the required cards and a random basic weakness. */
export function starterDeck(inv: PCard, weakness: string, seed = Date.now()): string[] {
	let s = seed
	const rnd = () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
	const req = requirements(inv)
	// signature cards and their replacements don't count toward the deck's size: they are added at the end
	const own = new Set(req.cards.flat())
	const cands = pool(inv)
		.filter((c) => !own.has(c.code) && (c.xp ?? 0) === 0 && !c.restrict && !/campaign|story/i.test(c.text ?? '') && c.cost !== null)
		.map((c) => ({ c, score: autoScore(c) + (c.cls === inv.cls ? 1.5 : 0) + rnd() * 2 }))
		.sort((a, b) => b.score - a.score)
	const out: string[] = []
	const used = new Set<string>()
	const want: Record<string, number> = { asset: 12, event: 10, skill: 8 }
	const have: Record<string, number> = { asset: 0, event: 0, skill: 0 }
	const options = inv.options ?? []
	const optUsed = new Map<number, number>()
	for (const { c, score } of cands) {
		if (out.length >= req.size) break
		if (score < 2) break
		if (used.has(c.name)) continue
		if (have[c.type] >= want[c.type]) continue
		const by = allowedBy(inv, c)
		const lim = options[by]?.limit
		const copies = Math.min(c.limit ?? 2, req.size - out.length, lim ? lim - (optUsed.get(by) ?? 0) : 2)
		if (copies <= 0) continue
		used.add(c.name)
		for (let k = 0; k < copies; k++) out.push(c.code)
		have[c.type] += copies
		if (lim) optUsed.set(by, (optUsed.get(by) ?? 0) + copies)
	}
	// top up with anything legal
	for (const { c } of cands) {
		if (out.length >= req.size) break
		if (used.has(c.name)) continue
		const by = allowedBy(inv, c)
		const lim = options[by]?.limit
		if (lim && (optUsed.get(by) ?? 0) >= lim) continue
		used.add(c.name)
		const copies = Math.min(c.limit ?? 2, req.size - out.length, lim ? lim - (optUsed.get(by) ?? 0) : 2)
		for (let k = 0; k < copies; k++) out.push(c.code)
		if (lim) optUsed.set(by, (optUsed.get(by) ?? 0) + copies)
	}
	for (const alts of req.cards) {
		const code = alts.find((a) => PCARDS[a]) ?? alts[0]
		// (Lola's Improvisation is listed once for each card that can replace it)
		if (out.includes(code)) continue
		for (let k = 0; k < (COPIES[code] ?? 1); k++) out.push(code)
	}
	if (inv.code === LILY) out.push(DISCIPLINE)
	if (inv.code === FED) out.push('90026', '90028', '90029')
	for (let k = 0; k < req.random; k++) out.push(weakness)
	return out
}
