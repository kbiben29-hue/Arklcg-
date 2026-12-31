// Reads player card text into things the engine can run. Anything it can't read is left
// to the player ("do this by hand"), with the card text shown and the manual tools open.
import { PCARDS, SKILL_TAG, type Skill } from '../data/data'

/** What a card adds to its own fight, investigation or evasion, beyond a bonus and damage (`cardTest` in engine.ts). */
export interface TestMods {
	/** less shroud (below 0: more), or less evade */
	less?: number
	/** the bonus when there are clues on your location, instead of the usual one */
	clued?: number
	/** +n damage when you succeed by `at` or more */
	by?: { at: number; n: number }
	/** damage to the enemy you evaded */
	hurt?: number
	/** a revealed token among these costs you damage or horror, once; `drop` cards from your hand, `lose` actions, the card itself (`toss`), or the rest of your turn (`end`) */
	sym?: { toks: string[]; dmg: number; hor: number; drop?: number; lose?: number; toss?: boolean; end?: boolean }
	/** on a success you may exhaust or discard the card for +n damage; `alone`: only against the one enemy engaged with you */
	trade?: { how: 'exhaust' | 'discard'; n: number; alone?: boolean }
	/** add these skills of yours to the skill value */
	adds?: Skill[]
	/** +n (and +dmg damage) for each clue you have or enemy engaged with you, `max` at most */
	per?: { of: 'clue' | 'enemy'; n: number; dmg?: number; max?: number }[]
	/** against an exhausted enemy */
	tired?: { bonus: number; dmg: number }
	/** a choice of skills, asked before the test; `orEvade`: "Fight/Evade" */
	ways?: { skill: Skill; bonus?: number }[]
	orEvade?: boolean
	/** you may move to a connecting location: on a success, or whatever the result */
	walk?: 'win' | 'always'
	/** the event returns to your hand at the end of your turn: on a success by `by` or more, a revealed symbol, or a failure */
	back?: { by?: number; sym?: boolean; fail?: boolean }
	/** a success by this much or more also evades the attacked enemy */
	slip?: number
	/** no success by `at` or more: the card loses `uses`, or is discarded (0) */
	short?: { at: number; uses: number }
}

export type Eff =
	| { k: 'fight'; bonus: number; dmg: number; skill?: Skill; mods?: TestMods }
	| { k: 'investigate'; bonus: number; clues: number; skill?: Skill; mods?: TestMods }
	| { k: 'evade'; bonus: number; skill?: Skill; mods?: TestMods }
	| { k: 'gain'; n: number }
	| { k: 'draw'; n: number }
	| { k: 'discover'; n: number }
	| { k: 'heal'; dmg: number; hor: number }
	| { k: 'boost'; skill: Skill | 'any'; n: number }
	| { k: 'move' }
	| { k: 'manual'; text: string }

export interface Ability {
	idx: number
	timing: 'action' | 'fast' | 'reaction'
	actions: number
	spend?: { n: number; kind: string }
	resources?: number
	exhaust?: boolean
	discardSelf?: boolean
	text: string
	effects: Eff[]
	/** every sentence was understood */
	auto: boolean
	limit?: 'round' | 'phase' | 'game' | 'test'
}

export interface Boost {
	skill: Skill
	n: number
	when?: 'investigate' | 'fight' | 'evade'
}

const strip = (t: string) =>
	t
		.replace(/<\/?[bi]>/g, '')
		.replace(/\[\[([^\]]+)\]\]/g, '$1')
		.trim()

const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5 }
const n = (s: string) => NUM[s.toLowerCase()] ?? Number(s)
const skillOf = (s: string): Skill | undefined => SKILL_TAG[s.replace(/[[\]]/g, '')]

/** Splits text into its sentences, keeping "(...)" reminders out. */
function sentences(t: string): string[] {
	return strip(t)
		// "Fight ([combat])." names the skill; Roland's .38 Special puts its second bonus in brackets
		.replace(/\b(Fight|Investigate|Evade) \((\[\w+\])\)/g, '$1 $2')
		.replace(/ \(if there are 1 or more clues on your location, you get \+(\d) \[\w+\],? instead\)\./g, '. With clues here +$1.')
		.replace(/\b(Fight|Investigate|Evade) \((\[\w+\]) or (\[\w+\])\)\./g, '$1 $2. You may use $3.')
		.replace(/\bFight\/Evade\./g, 'Fight. Or evade.')
		.replace(/You get \+X (\[\w+\]) for this attack\. X is the number of enemies engaged with you\./g, 'You get +1 $1 for this attack for each enemy engaged with you.')
		.replace(/ \(to a maximum of \+(\d)(?: damage)?\)/g, ' up to $1')
		.replace(/\([^)]*\)/g, '')
		.split(/(?<=[.!])\s+/)
		.map((s) => s.trim())
		.filter(Boolean)
}

/** Sentences about the fight, investigation or evasion just before them. False: not one of these. */
function testWords(s: string, e: Eff | undefined): boolean {
	if (e?.k !== 'fight' && e?.k !== 'investigate' && e?.k !== 'evade') return false
	const mods = (m: TestMods) => ((e.mods = { ...e.mods, ...m }), true)
	const what = { fight: 'attack', investigate: 'investigation', evade: 'evasion attempt' }[e.k]
	let m: RegExpMatchArray | null
	if ((m = s.match(/^You get \+(\d) (?:\[\w+\]|skill value) for this (?:test|attack|investigation|evasion|evasion attempt)$/))) return (e.bonus += Number(m[1])), true
	if ((m = s.match(/^With clues here \+(\d)$/))) return mods({ clued: Number(m[1]) })
	if ((m = s.match(/^This (attack|investigation|evasion attempt) uses (\[\w+\]) instead of \[\w+\](?: and deals \+(\d) damage)?$/)) && m[1] === what) {
		e.skill = skillOf(m[2])
		if (m[3] && e.k === 'fight') e.dmg += Number(m[3])
		return true
	}
	if ((m = s.match(/^If an? (.+) (?:symbol|token) is revealed during this (attack|investigation|evasion attempt|test), (.+)$/)) && (m[2] === what || m[2] === 'test')) {
		const toks = [...m[1].matchAll(/\[(\w+)\]|(\+\d|\b0\b)/g)].map((x) => x[1] ?? x[2])
		if (!toks.length) return false
		const sym = { toks, dmg: 0, hor: 0 }
		const cost = m[3]
		if ((m = cost.match(/^take (\d) (damage|horror)$/))) return mods({ sym: { ...sym, [m[2] === 'damage' ? 'dmg' : 'hor']: Number(m[1]) } })
		if ((m = cost.match(/^lose (\d) actions? this turn(?: and take (\d) horror)?$/))) return mods({ sym: { ...sym, lose: Number(m[1]), hor: Number(m[2] ?? 0) } })
		if (cost === 'choose and discard a card from your hand') return mods({ sym: { ...sym, drop: 1 } })
		if (cost === 'after this test resolves lose all remaining actions and immediately end your turn') return mods({ sym: { ...sym, end: true } })
		// (every card with these words means itself)
		if (/^discard .+ after the attack resolves$/.test(cost)) return mods({ sym: { ...sym, toss: true } })
		return false
	}
	// your other skills: added, or used instead
	if ((m = s.match(/^Add your (\[\w+\])(?: value)? to your (?:skill value|\[\w+\]) for this (?:test|attack|investigation|evasion attempt)$/))) return mods({ adds: [...(e.mods?.adds ?? []), skillOf(m[1])!] })
	const usual = { skill: e.skill ?? ({ fight: 'c', investigate: 'i', evade: 'a' } as const)[e.k] }
	if (s === 'Or evade' && e.k === 'fight') return mods({ orEvade: true })
	if ((m = s.match(/^You may use (\[\w+\])$/))) return mods({ ways: [usual, { skill: skillOf(m[1])! }] })
	if ((m = s.match(/^(?:For this (?:attack|investigation|evasion attempt), )?you may use (?:your )?(\[\w+\]) (?:instead|in place) of (?:your )?\[\w+\](?: or \[\w+\])?(?: for this (?:attack|investigation|evasion attempt|attack or evasion attempt))?(?:,? and you get \+(\d) skill value(?: for this test)?)?$/i))) {
		e.bonus += Number(m[2] ?? 0)
		return mods({ ways: [usual, { skill: skillOf(m[1])! }] })
	}
	if ((m = s.match(/^Either use your (\[\w+\]) or get \+(\d) \[\w+\] for this (?:attack|investigation|evasion attempt)$/))) return mods({ ways: [{ ...usual, bonus: Number(m[2]) }, { skill: skillOf(m[1])! }] })
	if ((m = s.match(/^You may use either (\[\w+\]) or (\[\w+\]) for this attack, instead of \[\w+\]$/))) return mods({ ways: [usual, { skill: skillOf(m[1])! }, { skill: skillOf(m[2])! }] })
	if ((m = s.match(/^You must use either (\[\w+\]) or (\[\w+\]) instead of \[\w+\] and get \+(\d) skill value for this attack$/))) {
		e.bonus += Number(m[3])
		return mods({ ways: [{ skill: skillOf(m[1])! }, { skill: skillOf(m[2])! }] })
	}
	if ((m = s.match(/^You get \+(\d) \[\w+\] for this (?:attack|investigation|evasion|evasion attempt) for each (clue|enemy) (?:you control|engaged with you)(?: up to (\d))?$/)))
		return mods({ per: [...(e.mods?.per ?? []), { of: m[2] as 'clue' | 'enemy', n: Number(m[1]), ...(m[3] ? { max: Number(m[3]) } : {}) }] })
	// what happens after it
	if (/^If you succeed, (?:after evading the chosen enemy, )?you may move to a connecting location$/.test(s)) return mods({ walk: 'win' })
	if (s === 'After this test resolves, you may move to a connecting location') return mods({ walk: 'always' })
	if ((m = s.match(/^If (you succeed by (\d) or more|you fail|a symbol was revealed during this (?:attack|investigation|evasion attempt)), return .+ to your hand at the end of your turn$/)))
		return mods({ back: m[2] ? { by: Number(m[2]) } : m[1] === 'you fail' ? { fail: true } : { sym: true } })
	if ((m = s.match(/^If you do not succeed by at least (\d), (?:remove (\d) \w+ from|discard) .+$/))) return mods({ short: { at: Number(m[1]), uses: Number(m[2] ?? 0) } })
	if (e.k === 'fight') {
		if ((m = s.match(/^You deal \+(\d) damage for this attack$/))) return (e.dmg += Number(m[1])), true
		if ((m = s.match(/^If you succeed by (\d) or more, this attack deals \+(\d) damage$/))) return mods({ by: { at: Number(m[1]), n: Number(m[2]) } })
		if ((m = s.match(/^You deal \+(\d) damage for this attack for each clue you have(?: up to (\d))?$/))) return mods({ per: [...(e.mods?.per ?? []), { of: 'clue', n: 0, dmg: Number(m[1]), ...(m[2] ? { max: Number(m[2]) } : {}) }] })
		if ((m = s.match(/^If the (?:targeted|attacked) enemy is exhausted, (?:you get \+(\d) \[\w+\] and deal \+(\d) damage for this attack|this attack deals \+(\d) damage)$/))) return mods({ tired: { bonus: Number(m[1] ?? 0), dmg: Number(m[2] ?? m[3]) } })
		if ((m = s.match(/^If you succeed by (\d) or more, automatically evade the attacked enemy$/))) return mods({ slip: Number(m[1]) })
		// (every card with these words means itself)
		if ((m = s.match(/^If you succeed( and the attacked enemy is the only enemy engaged with you)?, you may (exhaust|discard) .+? to deal \+(\d) damage(?: for this attack)?$/)))
			return mods({ trade: { how: m[2] as 'exhaust' | 'discard', n: Number(m[3]), ...(m[1] ? { alone: true } : {}) } })
	}
	if (e.k === 'investigate') {
		if ((m = s.match(/^Your location gets ([-+]\d) shroud for this investigation$/))) return mods({ less: -Number(m[1]) })
		if ((m = s.match(/^If (?:you succeed|successful),? (?:you )?discover (\d) additional clues? at (?:this|your) location$/))) return (e.clues += Number(m[1])), true
	}
	if (e.k === 'evade') {
		if ((m = s.match(/^The chosen enemy gets -(\d) evade for this evasion attempt$/))) return mods({ less: Number(m[1]) })
		if ((m = s.match(/^If you succeed, deal (\d) damage to the (?:evaded enemy|enemy just evaded)$/))) return mods({ hurt: Number(m[1]) })
	}
	return false
}

/** One effect sentence → effect, or null. Later sentences can modify the previous effect. */
export function parseEffects(text: string): { effects: Eff[]; auto: boolean } {
	const out: Eff[] = []
	let auto = true
	for (const s0 of sentences(text)) {
		const s = s0.replace(/\.$/, '')
		let m: RegExpMatchArray | null
		// a sentence about the test still counts after one that has to be done by hand
		const last = out.findLast((x) => x.k === 'fight' || x.k === 'investigate' || x.k === 'evade') ?? out[out.length - 1]
		if (/^(Max|Limit) (once|twice|1|2)/i.test(s)) continue
		// Tony's .38 Long Colt: counted in the engine (`fightStep`, `bountyPaid`)
		if (/^You get \+1 \[combat\] for each bounty|^If this attack defeats an enemy with 1 or more bounties/.test(s)) continue
		if (/^(Fast|Uses|Exceptional|Myriad|Permanent|Seal|Peril|Surge)\b/.test(s)) continue
		if (testWords(s, last)) continue
		// Rite of Seeking: "Investigate. Investigate using [willpower] instead of [intellect]." is one investigation
		if ((m = s.match(/^Investigate using (\[\w+\]) instead of \[\w+\]$/)) && last?.k === 'investigate') {
			last.skill = skillOf(m[1])
			continue
		}
		if ((m = s.match(/^(Fight|Investigate|Evade)(?: (?:using )?(\[\w+\])(?: instead of \[\w+\])?)?$/))) {
			const own = m[2] ? { skill: skillOf(m[2]) } : {}
			out.push(m[1] === 'Fight' ? { k: 'fight', bonus: 0, dmg: 0, ...own } : m[1] === 'Investigate' ? { k: 'investigate', bonus: 0, clues: 0, ...own } : { k: 'evade', bonus: 0, ...own })
		}
		else if ((m = s.match(/^Move$/))) out.push({ k: 'move' })
		else if (
			(m = s.match(/^You get \+(\d) (\[\w+\]) (?:and deal \+(\d) damage )?for this (attack|investigation|evasion|skill test)$/))
		) {
			const sk = skillOf(m[2])
			if (last && (last.k === 'fight' || last.k === 'investigate' || last.k === 'evade') && m[4] !== 'skill test') {
				last.bonus += Number(m[1])
				if (m[3] && last.k === 'fight') last.dmg += Number(m[3])
			} else if (sk) out.push({ k: 'boost', skill: sk, n: Number(m[1]) })
			else auto = false
		} else if ((m = s.match(/^This attack deals \+ ?(\d) damage$/)) && last?.k === 'fight') last.dmg += Number(m[1])
		else if ((m = s.match(/^(?:Use|Test) (\[\w+\]) instead of (\[\w+\])$/)) && last && 'bonus' in last) {
			;(last as { skill?: Skill }).skill = skillOf(m[1])
		} else if (
			(m = s.match(/^If (?:you succeed|this investigation (?:is successful|succeeds)), (?:instead of discovering 1 clue, )?discover (\w+) additional clues?(?: at that location)?$/)) &&
			last?.k === 'investigate'
		)
			last.clues += n(m[1])
		else if ((m = s.match(/^Gain (\w+) resources?$/))) out.push({ k: 'gain', n: n(m[1]) })
		else if ((m = s.match(/^Draw (\w+) cards?$/))) out.push({ k: 'draw', n: n(m[1]) })
		else if ((m = s.match(/^Discover (\w+) clues? at your location$/))) out.push({ k: 'discover', n: n(m[1]) })
		else if ((m = s.match(/^Heal (\w+) (damage|horror)(?: from (?:yourself|an investigator at your location|you))?$/)))
			out.push({ k: 'heal', dmg: m[2] === 'damage' ? n(m[1]) : 0, hor: m[2] === 'horror' ? n(m[1]) : 0 })
		else if ((m = s.match(/^Heal (\w+) damage and (\w+) horror(?: from (?:yourself|you))?$/)))
			out.push({ k: 'heal', dmg: n(m[1]), hor: n(m[2]) })
		else if ((m = s.match(/^You get \+(\d) (\[\w+\]) for this skill test$/))) {
			const sk = skillOf(m[2])
			if (sk) out.push({ k: 'boost', skill: sk, n: Number(m[1]) })
		} else if ((m = s.match(/^You get \+(\d) skill value for this skill test$/))) out.push({ k: 'boost', skill: 'any', n: Number(m[1]) })
		else {
			auto = false
			out.push({ k: 'manual', text: s0 })
		}
	}
	return { effects: out, auto }
}

const cache = new Map<string, Ability[]>()
/** Triggered abilities on an asset or investigator. */
export function abilities(code: string): Ability[] {
	if (cache.has(code)) return cache.get(code)!
	const c = PCARDS[code]
	const out: Ability[] = []
	for (const raw of (c?.text ?? '').split('\n')) {
		const line = raw.trim()
		const m = line.match(/^((?:\[(?:action|fast|free|reaction)\]\s*)+)(.*)$/)
		if (!m) continue
		const marks = m[1]
		const timing: Ability['timing'] = marks.includes('[action]') ? 'action' : marks.includes('reaction') ? 'reaction' : 'fast'
		const actions = (marks.match(/\[action\]/g) ?? []).length
		let rest = m[2]
		let condition = ''
		const ab: Ability = { idx: out.length, timing, actions, text: strip(line), effects: [], auto: true }
		// "Cost: effect"
		const colon = rest.indexOf(':')
		if (colon >= 0) {
			const cost = rest.slice(0, colon)
			rest = rest.slice(colon + 1)
			for (const part of cost.split(/,| and /).map((s) => strip(s))) {
				let mm: RegExpMatchArray | null
				if (!part) continue
				if ((mm = part.match(/^Spend (\w+) resources?$/i))) ab.resources = n(mm[1])
				else if ((mm = part.match(/^Spend (\w+) (\w+?)s?$/i))) ab.spend = { n: n(mm[1]), kind: mm[2].toLowerCase() }
				// Mysterious Grimoire: the first secret; the second is spent when the size of the search is chosen
				else if (code === '12040' && /^spend 1 or 2 secrets$/i.test(part)) ab.spend = { n: 1, kind: 'secret' }
				else if (/^Exhaust /i.test(part)) ab.exhaust = true
				else if (/^Discard /i.test(part) && part.includes(c.name)) ab.discardSelf = true
				else if (timing === 'reaction' || /^(When|After|If)\b/i.test(part)) condition = part
				else {
					ab.auto = false
					condition = part
				}
			}
		}
		const lim = rest.match(/\((?:Limit|Max) once per (round|phase|game|test)\.?\)/i)
		if (lim) ab.limit = lim[1].toLowerCase() as Ability['limit']
		const p = parseEffects(rest)
		ab.effects = p.effects
		if (!p.auto) ab.auto = false
		if (condition && timing !== 'reaction') ab.text = strip(line)
		out.push(ab)
	}
	cache.set(code, out)
	return out
}

/** Constant skill boosts printed on an asset ("You get +1 [intellect] while investigating."). */
export function boosts(code: string): Boost[] {
	const c = PCARDS[code]
	const out: Boost[] = []
	for (const line of (c?.text ?? '').split('\n')) {
		if (/^\s*\[/.test(line)) continue
		for (const m of strip(line).matchAll(/You get \+(\d) (\[\w+\])(?:,? and \+(\d) (\[\w+\]))?( while (investigating|attacking|evading))?\./g)) {
			const when = m[6] === 'investigating' ? 'investigate' : m[6] === 'attacking' ? 'fight' : m[6] === 'evading' ? 'evade' : undefined
			const s1 = skillOf(m[2])
			if (s1) out.push({ skill: s1, n: Number(m[1]), when })
			const s2 = m[4] ? skillOf(m[4]) : undefined
			if (s2) out.push({ skill: s2, n: Number(m[3]), when })
		}
	}
	return out
}

/** "Uses (4 ammo)" */
export function usesOf(code: string): { n: number; kind: string } | null {
	const m = (PCARDS[code]?.text ?? '').match(/Uses \((\d+) (\w+?)s?\)/)
	return m ? { n: Number(m[1]), kind: m[2].toLowerCase().replace(/^bountie$/, 'bounties') } : null
}

/** Slots an asset takes: ["hand","hand"] for "Hand x2". */
export function slotsOf(code: string): string[] {
	const s = PCARDS[code]?.slot
	if (!s) return []
	const out: string[] = []
	for (const part of s.split('.').map((x) => x.trim().toLowerCase()).filter(Boolean)) {
		const m = part.match(/^(\w+)(?: x(\d))?$/)
		if (m) for (let i = 0; i < Number(m[2] ?? 1); i++) out.push(m[1])
	}
	return out
}
export const SLOT_LIMIT: Record<string, number> = { hand: 2, arcane: 2, accessory: 1, body: 1, ally: 1, tarot: 1 }

export const isFast = (code: string) => /(^|\n)\s*Fast\./.test(PCARDS[code]?.text ?? '') || /^\[(fast|free|reaction)\]/.test(PCARDS[code]?.text ?? '')

/** Effect of an event when played (null = only by hand). */
export function eventEffects(code: string): { effects: Eff[]; auto: boolean } {
	const lines = (PCARDS[code]?.text ?? '')
		.split('\n')
		.map((l) => l.replace(/^\s*(Fast\.|Myriad\.|Exceptional\.)\s*/, ''))
		.filter((l) => l.trim() && !/^\s*(Seal|Customizable)/.test(strip(l)))
	const text = lines.join(' ').replace(/^\s*\[(fast|free|reaction|action)\][^:]*:/, '')
	return parseEffects(text)
}

/** What a skill card does when its test succeeds (`draw2`, `clues2`: by 2 or more; `performer`: whoever takes the test draws). */
export function skillBonus(code: string): { draw: number; clues: number; dmg: number; draw2?: number; clues2?: number; performer?: boolean; manual?: string } {
	const t = strip(PCARDS[code]?.text ?? '')
	const out = { draw: 0, clues: 0, dmg: 0 } as ReturnType<typeof skillBonus>
	if (!t) return out
	let m: RegExpMatchArray | null
	if ((m = t.match(/If this skill test is successful, draw (\w+) cards?\.?$/))) out.draw = n(m[1])
	else if ((m = t.match(/If this test is successful, (the performing investigator draws|draw) (\w+) cards?(?: \((\w+) cards instead if it succeeds by 2 or more\))?\.?$/))) {
		out.draw = n(m[2])
		if (m[3]) out.draw2 = n(m[3])
		if (m[1] !== 'draw') out.performer = true
	} else if ((m = t.match(/If this skill test is successful while investigating a location, discover (\w+) additional clues? at that location(?: \((\w+) additional clues instead if it succeeds by 2 or more\))?\.?$/))) {
		out.clues = n(m[1])
		if (m[2]) out.clues2 = n(m[2])
	} else if ((m = t.match(/If this skill test is successful during an investigation, discover (\w+) additional clue/))) out.clues = n(m[1])
	else if ((m = t.match(/If this skill test is successful during an attack, that attack deals \+(\d) damage/))) out.dmg = Number(m[1])
	else if (!/^Max \w+ committed/.test(t)) out.manual = t
	return out
}

/** Investigator elder sign: a flat "+N" if that's what it says. */
export function elderSign(code: string): { n: number; text: string } {
	const t = strip(PCARDS[code]?.text ?? '')
	const m = t.match(/\[elder_sign\] effect: ([^\n]*)/)
	const text = m?.[1] ?? '+1'
	const plus = text.match(/^\+(\d+)\.?$/)
	const lead = text.match(/^\+(\d+)/)
	return { n: plus ? Number(plus[1]) : lead ? Number(lead[1]) : 0, text }
}
