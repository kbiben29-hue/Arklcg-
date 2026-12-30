// Spending experience between scenarios: what turning one deck into another costs, and what may be bought.
// Rules Reference, "Campaign Play": a new card costs its level (at least 1), an upgrade to a higher level of the same
// title costs the difference (at least 1) and replaces the old copy, an Exceptional card costs double, and cards may leave
// the deck for free as long as the deck stays legal.
import { PCARDS, requirements, type PCard } from './data'
import { BURDEN, check, disciplineRoom, DISCIPLINES, isDirective, isDiscipline, pool } from './decks'

export interface Change {
	/** the card that joined the deck (null: a card that only left) */
	add: string | null
	/** the copy it took the place of (null: nothing, a permanent or a free place) */
	out: string | null
	cost: number
	/** a higher level of the same card */
	upgrade: boolean
}
export interface UpgradeOpts {
	/** a new investigator's deck, not played yet: it is still being built, so level 0 cards come and go for free */
	fresh?: boolean
	/** all the experience earned in this campaign, spent or not (Lily Chen's Disciplines) */
	earned?: number
}

export const priceOf = (c: PCard) => (c.xp ?? 0) * (c.exceptional ? 2 : 1)
/** Two printings of the same card at the same level are the same card. */
const same = (code: string) => {
	const c = PCARDS[code]
	return c ? `${c.name}|${c.sub ?? ''}|${c.xp ?? 0}` : code
}
/** Cards that can never be bought on their own, only as an upgrade of the lower level. */
export const researched = (c: PCard) => /^Researched\./.test(c.text ?? '')
export const isLocked = (inv: PCard, code: string) => !!PCARDS[code]?.subtype || !!PCARDS[code]?.restrict || requirements(inv).cards.flat().includes(code) || isDiscipline(inv, code)

/** What changed between two decks, card by card, and what each change costs. */
export function changes(inv: PCard, from: string[], to: string[], opts: UpgradeOpts = {}): Change[] {
	const left = [...from]
	const added: string[] = []
	for (const code of to) {
		let k = left.indexOf(code)
		if (k < 0) k = left.findIndex((x) => same(x) === same(code))
		if (k < 0) added.push(code)
		else left.splice(k, 1)
	}
	const min = opts.fresh ? 0 : 1
	const out: Change[] = []
	const bought: string[] = []
	// upgrades first: the highest card takes the place of the highest lower level of the same title
	for (const code of added.sort((a, b) => (PCARDS[b]?.xp ?? 0) - (PCARDS[a]?.xp ?? 0))) {
		const c = PCARDS[code]
		const old = left
			.filter((x) => PCARDS[x]?.name === c?.name && (PCARDS[x]?.xp ?? 0) < (c?.xp ?? 0) && !isLocked(inv, x))
			.sort((a, b) => (PCARDS[b].xp ?? 0) - (PCARDS[a].xp ?? 0))[0]
		if (!old) {
			bought.push(code)
			continue
		}
		left.splice(left.indexOf(old), 1)
		out.push({ add: code, out: old, cost: Math.max(min, priceOf(c) - priceOf(PCARDS[old])), upgrade: true })
	}
	// a deck that is short of cards may be filled up with level 0 cards for free
	let short = Math.max(0, requirements(inv).size - check(inv, from).count)
	for (const code of bought) {
		// a Discipline costs nothing, and its Burden of Destiny comes with it: one change, not two
		if (code === BURDEN && added.some((x) => isDiscipline(inv, x))) continue
		if (isDiscipline(inv, code)) {
			out.push({ add: code, out: null, cost: 0, upgrade: false })
			continue
		}
		const c = PCARDS[code]
		const free = !c?.xp && !c?.permanent && short > 0
		if (free) short--
		const k = c?.permanent || free ? -1 : left.findIndex((x) => !PCARDS[x]?.permanent)
		out.push({ add: code, out: k < 0 ? null : left.splice(k, 1)[0], cost: free ? 0 : Math.max(min, c ? priceOf(c) : 0), upgrade: false })
	}
	for (const code of left) out.push({ add: null, out: code, cost: 0, upgrade: false })
	return out
}
export const upgradeCost = (inv: PCard, from: string[], to: string[], opts: UpgradeOpts = {}) => changes(inv, from, to, opts).reduce((n, c) => n + c.cost, 0)

/** What is wrong with the new deck that wasn't already wrong with the old one (an imported deck may break a rule). */
export function upgradeErrors(inv: PCard, from: string[], to: string[], opts: UpgradeOpts = {}): string[] {
	const old = new Set(check(inv, from, {}, Infinity, opts.earned).errors)
	const errors = check(inv, to, {}, Infinity, opts.earned).errors.filter((e) => !old.has(e))
	for (const c of changes(inv, from, to, opts)) {
		if (c.out && !c.upgrade && isLocked(inv, c.out)) errors.push(`${PCARDS[c.out]?.name} can’t leave the deck.`)
		if (c.add && !c.upgrade && researched(PCARDS[c.add])) errors.push(`${PCARDS[c.add].name} can only be bought as an upgrade.`)
	}
	return errors
}

/** The deck with one copy of `out` replaced by `add` (either may be missing). A Discipline
 * brings its Burden of Destiny, and takes it along again. */
export function swap(deck: string[], out: string | null, add: string | null): string[] {
	if (!out && add && DISCIPLINES.includes(add)) return [...deck, add, BURDEN]
	if (out && !add && DISCIPLINES.includes(out)) return swap(deck, BURDEN, null).filter((c) => c !== out)
	const next = [...deck]
	const k = out ? next.indexOf(out) : -1
	if (k >= 0) next.splice(k, 1, ...(add ? [add] : []))
	else if (add) next.push(add)
	return next
}

export interface Offer {
	code: string
	/** the copy it replaces (null for a permanent card or a free place) */
	out: string | null
	/** how much more experience the whole plan costs with it (negative: some comes back) */
	cost: number
}
/** Every card the investigator may put in the place of `out`: legal, whatever it costs, the priciest level first.
 * `out: null` = nothing leaves: permanent cards, or anything when the deck is short. */
export function offers(inv: PCard, from: string[], to: string[], out: string | null, opts: UpgradeOpts = {}, rewards: string[] = []): Offer[] {
	const now = upgradeCost(inv, from, to, opts)
	const seen = new Set<string>()
	const size = requirements(inv).size
	const fits = out ? !PCARDS[out]?.permanent : check(inv, to).count < size
	const was = check(inv, to, {}, Infinity, opts.earned).errors
	const room = out ? 0 : disciplineRoom(inv, to, opts.earned)
	return pool(inv, {}, rewards)
		// Directives are chosen when the deck is made
		.filter((c) => !isDirective(inv, c.code) && (!isDiscipline(inv, c.code) || (room > 0 && !to.includes(c.code))))
		.filter((c) => (out ? !c.permanent && fits : c.permanent || fits))
		// the newest printing of a card stands for all of them; one already in the deck stands for itself
		.sort((a, b) => Number(to.includes(b.code)) - Number(to.includes(a.code)) || Number(from.includes(b.code)) - Number(from.includes(a.code)))
		.flatMap((c) => {
			const key = same(c.code)
			if (seen.has(key)) return []
			seen.add(key)
			if (out && same(out) === key) return []
			const next = swap(to, out, c.code)
			// (a card that fills a short deck takes one error away: a third copy must not slip in for it)
			const errs = check(inv, next, {}, Infinity, opts.earned).errors
			if (errs.length > was.length || errs.some((e) => /^Too many copies/.test(e) && !was.includes(e))) return []
			if (changes(inv, from, next, opts).some((x) => x.add && !x.upgrade && researched(PCARDS[x.add]))) return []
			return [{ code: c.code, out, cost: upgradeCost(inv, from, next, opts) - now }]
		})
		.sort((a, b) => (PCARDS[b.code].xp ?? 0) - (PCARDS[a.code].xp ?? 0) || PCARDS[a.code].name.localeCompare(PCARDS[b.code].name))
}
/** Every higher level of a card already in the deck. */
export function upgradeOffers(inv: PCard, from: string[], to: string[], opts: UpgradeOpts = {}, rewards: string[] = []): Offer[] {
	const all = pool(inv, {}, rewards)
	return [...new Set(to)]
		.filter((x) => PCARDS[x] && !isLocked(inv, x) && all.some((c) => c.name === PCARDS[x].name && (c.xp ?? 0) > (PCARDS[x].xp ?? 0)))
		.flatMap((x) => offers(inv, from, to, x, opts, rewards).filter((o) => PCARDS[o.code].name === PCARDS[x].name && (PCARDS[o.code].xp ?? 0) > (PCARDS[x].xp ?? 0)))
}
