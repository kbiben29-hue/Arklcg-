// Runs The Innsmouth Conspiracy's Campaign Guide (the step graph from arkham-cards-data, see
// scripts/build-data.mjs): story, branches on the campaign log, choices, experience, trauma and the
// chaos bag. The game engine plays each scenario and hands back its resolution and what it knows.
import guideRaw from '../data/guide.json'
import { BAGS } from '../data/data'
import type { CampaignCtx, Difficulty, Game } from '../engine/types'

type Json = any // eslint-disable-line @typescript-eslint/no-explicit-any
const G = guideRaw as unknown as { campaign: Json; core: Json; scenarios: Record<string, Json> }

export const CAMPAIGN_SCENARIOS: string[] = G.campaign.scenarios
export const PLAYABLE = ['the_pit_of_despair', 'the_vanishing_of_elina_harper', 'in_too_deep', 'devil_reef', 'horror_in_high_gear', 'a_light_in_the_fog', 'the_lair_of_dagon', 'into_the_maelstrom']
export const scenarioFile = (id: string) => G.scenarios[id]
export const scenarioName = (id: string) => G.scenarios[id]?.full_name ?? G.scenarios[id]?.scenario_name ?? id
export const logSections: { id: string; title: string; hidden?: boolean }[] = G.campaign.campaign_log

export interface LogEntry {
	text?: string
	crossed?: boolean
	decorate?: string
	cards?: string[]
}
export interface Member {
	code: string
	deck: string | null
	/** experience to spend now */
	xp: number
	/** experience recorded under "Unspent Experience" (Innsmouth holds it back until told to spend it) */
	unspent: number
	physical: number
	mental: number
	killed?: boolean
	insane?: boolean
	/** story cards earned during the campaign (added to the deck, not counting toward deck size) */
	cards: string[]
	/** experience spent so far */
	spent: number
}
export interface Frame {
	id: string
	file: string
	/** "setup" before play, "after" for resolutions and interludes */
	part: 'setup' | 'after'
}
export type Screen =
	| { kind: 'story'; id: string; title?: string; text?: string; bullets?: string[] }
	| { kind: 'choose'; id: string; text?: string; choices: { id: string; text: string; description?: string }[]; multi: boolean }
	| { kind: 'counter'; id: string; text?: string; label: string; value: number }
	| { kind: 'who'; id: string; text: string; card?: string; choices?: { id: string; text: string }[] }
	| { kind: 'upgrade'; id: string }
	| { kind: 'play'; scenario: string }
	| { kind: 'end'; result: 'win' | 'lose' | 'done' }

export interface Campaign {
	v: 1
	id: string
	difficulty: Difficulty
	members: Member[]
	lead: number
	bag: string[]
	log: Record<string, Record<string, LogEntry>>
	counts: Record<string, number>
	/** campaign_data settings (result, skipped scenarios) */
	data: Record<string, Json>
	/** which scenario file of the campaign we are in */
	at: number
	queue: Frame[]
	/** waiting for the player's answer */
	pending: { screen: Screen; frame: Frame } | null
	/** answers the game engine knew when the scenario ended */
	answers: Record<string, Json>
	/** the resolution of the scenario just played */
	resolution: string | null
	/** player count of the last scenario */
	players: number
	history: { scenario: string; resolution: string; xp: number }[]
	started: number
}

// ---------------------------------------------------------------- campaign log
const entry = (c: Campaign, section: string, id: string) => c.log[section]?.[id]
const hasEntry = (c: Campaign, section: string, id: string) => {
	if (id === '$num_entries') return countEntries(c, section) > 0
	const e = entry(c, section, id)
	return !!e && !e.crossed
}
const countEntries = (c: Campaign, section: string) => Object.values(c.log[section] ?? {}).filter((e) => !e.crossed).length
function setEntry(c: Campaign, section: string, id: string, patch: LogEntry) {
	c.log[section] = { ...(c.log[section] ?? {}) }
	c.log[section][id] = { ...(c.log[section][id] ?? {}), ...patch }
}

/** What a game needs to know about the campaign log. */
export function campaignCtx(c: Campaign): CampaignCtx {
	const has: string[] = []
	const crossed: string[] = []
	const decorated: string[] = []
	const cards: Record<string, string[]> = {}
	for (const [section, ids] of Object.entries(c.log))
		for (const [id, e] of Object.entries(ids)) {
			const k = `${section}.${id}`
			if (e.crossed) crossed.push(k)
			else has.push(k)
			if (e.decorate) decorated.push(k)
			if (e.cards?.length) cards[k] = e.cards
		}
	return { has, crossed, counts: { ...c.counts }, decorated, cards }
}

// ---------------------------------------------------------------- starting a campaign
export function newCampaign(o: { id: string; difficulty: Difficulty; members: { code: string; deck: string | null }[]; lead: number }): Campaign {
	const c: Campaign = {
		v: 1,
		id: o.id,
		difficulty: o.difficulty,
		members: o.members.map((m) => ({ code: m.code, deck: m.deck, xp: 0, unspent: 0, physical: 0, mental: 0, cards: [], spent: 0 })),
		lead: o.lead,
		bag: [...BAGS[o.difficulty]],
		log: {},
		counts: {},
		data: { difficulty: o.difficulty },
		at: -1,
		queue: (G.campaign.setup as string[]).map((id) => ({ id, file: '__campaign', part: 'setup' as const })),
		pending: null,
		answers: {},
		resolution: null,
		players: o.members.length,
		history: [],
		started: Date.now(),
	}
	advance(c)
	return c
}

// ---------------------------------------------------------------- the runner
function fileOf(name: string): Json {
	if (name === '__campaign') return G.campaign
	return G.scenarios[name]
}
function findStep(f: Frame): Json | null {
	const files = [fileOf(f.file), G.core, G.campaign]
	for (const file of files) {
		const s = (file?.steps as Json[] | undefined)?.find((x) => x.id === f.id)
		if (s) return s
	}
	return null
}
function current(c: Campaign): string {
	return CAMPAIGN_SCENARIOS[c.at]
}

/** Run steps until there is something to show; the screen is left in c.pending. */
export function advance(c: Campaign): Screen {
	let guard = 0
	while (!c.pending) {
		if (++guard > 5000) throw new Error('guide loop')
		const f = c.queue.shift()
		if (!f) {
			if (!nextScenario(c)) {
				c.pending = { screen: { kind: 'end', result: c.data.result ?? 'done' }, frame: { id: '__end', file: '', part: 'after' } }
			}
			continue
		}
		runStep(c, f)
	}
	return c.pending.screen
}

function nextScenario(c: Campaign): boolean {
	for (;;) {
		c.at++
		const id = CAMPAIGN_SCENARIOS[c.at]
		if (!id) return false
		if ((c.data.skip ?? []).includes(id)) continue
		if (c.data.result === 'lose') return false
		const f = G.scenarios[id]
		if (!f) continue
		c.resolution = null
		// answers from the last game also cover the interlude that follows it
		if (PLAYABLE.includes(id)) c.answers = {}
		c.queue = (f.setup as string[]).map((sid) => ({ id: sid, file: id, part: 'setup' as const }))
		return true
	}
}

const SKIP_TYPES = new Set(['encounter_sets', 'location_setup', 'rule_reminder', 'binary', 'count', 'list', 'internal'])

function runStep(c: Campaign, f: Frame) {
	if (f.id === '$check_tarot_reading') return
	if (f.id === '$pr_no_resolution') return proceedTo(c, f.file, 'no_resolution')
	const s = findStep(f)
	if (!s) {
		if (f.id === '$upgrade_decks') return pend(c, { kind: 'upgrade', id: f.id }, f)
		return
	}
	if (s.effects && s.type !== 'input' && s.type !== 'branch') applyEffects(c, s.effects, f)
	switch (s.type) {
		case 'branch':
			return branch(c, s, f)
		case 'input':
			return input(c, s, f)
		case 'resolution':
			return proceedTo(c, f.file, s.resolution)
		case 'story':
			if (s.text || s.bullets) pend(c, { kind: 'story', id: s.id, title: s.title, text: s.text, bullets: s.bullets?.map((b: Json) => b.text) }, f)
			return
		default:
			if (SKIP_TYPES.has(s.type)) return
			// plain text: setup instructions are done by the game; after a scenario they are worth reading
			if (!s.hidden && f.part === 'after' && (s.text || s.bullets) && s.text !== 'dummy')
				pend(c, { kind: 'story', id: s.id, title: s.title, text: s.text, bullets: s.bullets?.map((b: Json) => b.text) }, f)
	}
}
function pend(c: Campaign, screen: Screen, frame: Frame) {
	c.pending = { screen, frame }
}
function push(c: Campaign, f: Frame, ids: string[] | undefined) {
	if (ids?.length) c.queue.unshift(...ids.map((id) => ({ id, file: f.file, part: f.part })))
}
function proceedTo(c: Campaign, file: string, res: string) {
	const r = (fileOf(file)?.resolutions as Json[] | undefined)?.find((x) => x.id === res)
	c.resolution = res
	c.queue = []
	if (!r) return
	const steps = [...(r.steps ?? [])]
	c.queue.unshift(...steps.map((id: string) => ({ id, file, part: 'after' as const })))
	if (r.text) pend(c, { kind: 'story', id: `res:${res}`, title: r.title, text: r.text }, { id: `res:${res}`, file, part: 'after' })
}

// ---------------------------------------------------------------- conditions
function evalCond(c: Campaign, cond: Json): Json | null {
	const opts: Json[] = cond.options ?? []
	const byBool = (b: boolean) => opts.find((o) => o.boolCondition === b) ?? (b ? null : cond.default_option ?? null)
	const byNum = (n: number) => opts.find((o) => o.numCondition === n) ?? cond.default_option ?? null
	switch (cond.type) {
		case 'campaign_log':
			return byBool(hasEntry(c, cond.section, cond.id))
		case 'campaign_log_count': {
			const n = cond.id === '$num_entries' ? countEntries(c, cond.section) : c.counts[`${cond.section}.${cond.id}`] ?? 0
			return byNum(cond.max != null ? Math.min(n, cond.max) : n)
		}
		case 'campaign_log_cards':
			return byBool(!!entry(c, cond.section, cond.id)?.cards?.length)
		case 'campaign_data':
			if (cond.campaign_data === 'version') return byBool(true)
			if (cond.campaign_data === 'chaos_bag') return byNum(c.bag.filter((t) => t === cond.token).length)
			if (cond.campaign_data === 'difficulty') return opts.find((o) => o.condition === c.difficulty) ?? cond.default_option ?? null
			return byBool(!!c.data[cond.campaign_data])
		case 'scenario_data':
			if (cond.scenario_data === 'resolution') return opts.find((o) => o.condition === c.resolution) ?? cond.default_option ?? null
			if (cond.scenario_data === 'player_count') return byNum(c.players)
			return cond.default_option ?? null
		case 'multi': {
			const n = (cond.conditions as Json[]).filter((x) => {
				const o = evalCond(c, { ...x, options: x.options?.length ? x.options : [{ boolCondition: true }] })
				return !!o && (o.boolCondition !== false)
			}).length
			return byBool(n >= (cond.count ?? cond.conditions.length))
		}
		case 'has_card': {
			const any = c.members.some((m) => !m.killed && m.cards.includes(cond.card))
			return byBool(any)
		}
	}
	return cond.default_option ?? null
}
/** Is a choice (with its own condition) available? */
function choiceVisible(c: Campaign, ch: Json): boolean {
	if (!ch.condition) return true
	const o = evalCond(c, ch.condition)
	return !!o && o.boolCondition !== false
}

function branch(c: Campaign, s: Json, f: Frame) {
	const o = evalCond(c, s.condition)
	if (!o) return
	push(c, f, o.steps)
	if (o.effects) applyEffects(c, o.effects, f)
}

// ---------------------------------------------------------------- inputs
function input(c: Campaign, s: Json, f: Frame) {
	const inp = s.input
	const known = Object.prototype.hasOwnProperty.call(c.answers, s.id)
	switch (inp.type) {
		case 'play_scenario':
			return pend(c, { kind: 'play', scenario: f.file }, f)
		case 'upgrade_decks':
			return pend(c, { kind: 'upgrade', id: s.id }, f)
		case 'scenario_investigators':
		case 'save_decks':
			return
		case 'choose_one': {
			if (s.id === 'difficulty_choice') {
				// the standard bag for the difficulty (the step's add_chaos_token would add a second copy)
				const ch = inp.choices.find((x: Json) => x.id === c.difficulty)
				if (ch?.tokens) c.bag = [...ch.tokens]
				if (ch) applyEffects(c, (ch.effects ?? []).filter((e: Json) => e.type !== 'add_chaos_token'), f)
				return
			}
			if (known) {
				const a = c.answers[s.id]
				if (a == null) return
				const id = typeof a === 'object' ? a.choice : a
				const ch = (inp.choices as Json[]).find((x) => x.id === id) ?? (String(id).includes('#') ? inp.choices[Number(String(id).split('#')[1])] : null)
				if (ch) applyChoice(c, ch, f, typeof a === 'object' ? a : undefined)
				return
			}
			const choices = (inp.choices as Json[]).map((x, n) => ({ ...x, n })).filter((x) => choiceVisible(c, x))
			if (!choices.length) return
			// a single yes/no question
			const yesNo = choices.length === 1 && inp.choices.length === 1
			pend(c, {
				kind: 'choose', id: s.id, text: s.text ?? (yesNo ? undefined : inp.text),
				choices: yesNo ? [{ id: '0', text: 'Yes' }, { id: 'no', text: 'No' }] : choices.map((x) => ({ id: String(x.n), text: x.text, description: x.description })),
				multi: false,
			}, f)
			if (yesNo) (c.pending!.screen as { text?: string }).text = [s.text, choices[0].text].filter(Boolean).join('\n')
			return
		}
		case 'checklist': {
			const choices = (inp.choices as Json[]).map((x, n) => ({ ...x, n })).filter((x) => choiceVisible(c, x))
			if (known) {
				const a = c.answers[s.id] as string[] | null
				for (const id of a ?? []) {
					const ch = choices.find((x) => x.id === id)
					if (ch) applyChoice(c, ch, f)
				}
				return
			}
			if (!choices.length) return
			return pend(c, { kind: 'choose', id: s.id, text: s.text ?? inp.text, choices: choices.map((x) => ({ id: String(x.n), text: x.text })), multi: true }, f)
		}
		case 'counter': {
			if (known) return applyCounter(c, inp, f, Number(c.answers[s.id]) || 0)
			return pend(c, { kind: 'counter', id: s.id, text: s.text, label: inp.text ?? 'Count', value: 0 }, f)
		}
		case 'investigator_choice': {
			if (s.id === 'draw_weakness') return // the deck builder handles random weaknesses
			if (known) {
				const a = c.answers[s.id] as Record<string, string> | null
				if (!a) return
				for (const ch of inp.choices as Json[]) {
					const who = Object.entries(a).filter(([, v]) => v === ch.id).map(([k]) => k)
					if (!who.length) continue
					applyEffects(c, ch.effects ?? [], f, who)
					push(c, f, ch.steps)
				}
				return
			}
			return
		}
	}
}

function applyChoice(c: Campaign, ch: Json, f: Frame, a?: { investigator?: string }) {
	push(c, f, ch.steps)
	applyEffects(c, ch.effects ?? [], f, a?.investigator ? [a.investigator] : undefined)
}
function applyCounter(c: Campaign, inp: Json, f: Frame, n: number) {
	for (const e of inp.effects ?? []) {
		if (e.type === 'earn_xp') earnXp(c, e, n)
		else applyEffects(c, [e], f)
	}
}

/** The player answered the pending screen. */
export function respond(c: Campaign, value: Json): Screen {
	const p = c.pending
	if (!p) return advance(c)
	c.pending = null
	const s = findStep(p.frame)
	const sc = p.screen
	if (sc.kind === 'choose' && s) {
		const inp = s.input
		if (sc.multi) {
			for (const n of (value as string[]) ?? []) applyChoice(c, inp.choices[Number(n)], p.frame)
		} else if (value !== 'no') {
			const ch = inp.choices[Number(value)]
			if (ch) {
				if ((ch.effects ?? []).some((e: Json) => e.type === 'add_card' && e.investigator === 'choice')) {
					// ask who gets the card
					c.pending = { screen: { kind: 'who', id: s.id, text: 'Which investigator takes it?', card: ch.effects.find((e: Json) => e.type === 'add_card').card }, frame: { ...p.frame, id: `${p.frame.id}#${value}` } }
					return c.pending.screen
				}
				applyChoice(c, ch, p.frame)
			}
		}
	}
	if (sc.kind === 'who' && p.frame.id.startsWith('__add:')) {
		const m = c.members.find((x) => x.code === value)
		const card = p.frame.id.slice(6)
		if (m && !m.cards.includes(card)) m.cards.push(card)
		return advance(c)
	}
	if (sc.kind === 'who') {
		const [sid, n] = p.frame.id.split('#')
		const st = findStep({ ...p.frame, id: sid })
		const ch = st?.input?.choices?.[Number(n)]
		if (ch) applyChoice(c, ch, { ...p.frame, id: sid }, { investigator: value })
	}
	if (sc.kind === 'counter' && s) applyCounter(c, s.input, p.frame, Number(value) || 0)
	return advance(c)
}

// ---------------------------------------------------------------- effects
function earnXp(c: Campaign, e: Json, n: number) {
	for (const m of c.members.filter((m) => !m.killed && !m.insane)) {
		if (e.transfer_special_xp) {
			m.xp += m.unspent
			m.unspent = 0
			continue
		}
		const amount = n + (e.bonus ?? 0)
		if (e.special_xp) m.unspent += amount
		else m.xp += amount
	}
}
function applyEffects(c: Campaign, effects: Json[], f: Frame, input?: string[]) {
	for (const e of effects) {
		switch (e.type) {
			case 'campaign_log':
				if (e.remove) {
					if (c.log[e.section]) delete c.log[e.section][e.id]
				} else if (e.cross_out) setEntry(c, e.section, e.id, { crossed: true })
				else if (e.decorate) setEntry(c, e.section, e.id, { decorate: e.decorate })
				else setEntry(c, e.section, e.id, { text: e.text, crossed: false })
				break
			case 'campaign_log_count': {
				const k = `${e.section}.${e.id}`
				c.counts[k] = e.operation === 'set' ? e.value : (c.counts[k] ?? 0) + (e.value ?? 1)
				break
			}
			case 'campaign_log_cards':
				setEntry(c, e.section, e.id, { text: e.text, cards: [...new Set([...(entry(c, e.section, e.id)?.cards ?? []), ...(input ?? [])])] })
				break
			case 'earn_xp':
				earnXp(c, e, 0)
				break
			case 'add_chaos_token':
				c.bag.push(...e.tokens)
				break
			case 'remove_chaos_token':
				for (const t of e.tokens) {
					const n = c.bag.indexOf(t)
					if (n >= 0) c.bag.splice(n, 1)
				}
				break
			case 'trauma':
				for (const m of c.members.filter((m) => !m.killed && !m.insane)) {
					if (e.killed) m.killed = true
					if (e.insane) m.insane = true
					m.physical += e.physical ?? 0
					m.mental += e.mental ?? 0
				}
				break
			case 'add_card': {
				const who = input?.length ? input : e.investigator === 'all' ? c.members.map((m) => m.code) : []
				if (!who.length && e.investigator === 'choice') {
					c.pending = { screen: { kind: 'who', id: `add:${e.card}`, text: 'Which investigator takes it?', card: e.card }, frame: { ...f, id: `__add:${e.card}` } }
					break
				}
				for (const code of who) {
					const m = c.members.find((x) => x.code === code)
					if (m && !m.cards.includes(e.card)) m.cards.push(e.card)
				}
				break
			}
			case 'campaign_data':
				if (e.setting === 'skip_scenario') c.data.skip = [...(c.data.skip ?? []), e.scenario]
				else c.data[e.setting] = e.value
				break
		}
	}
}

// ---------------------------------------------------------------- the end of a scenario
/** A scenario was played: take its resolution, trauma, story cards and campaign log entries. */
export function finishScenario(c: Campaign, g: Game) {
	const o = g.over!
	const file = current(c)
	c.players = g.invs.length
	c.answers = { ...(o.answers ?? {}) }
	// trauma, deaths and madness
	const members = c.members.filter((m) => !m.killed && !m.insane)
	g.invs.forEach((i, n) => {
		const m = members.find((x) => x.code === i.code) ?? members[n]
		if (!m) return
		const t = o.trauma[i.idx]
		m.physical += t?.physical ?? 0
		m.mental += t?.mental ?? 0
		if (m.physical >= i.hp) m.killed = true
		if (m.mental >= i.san) m.insane = true
		for (const code of o.gained?.[i.idx] ?? []) if (!m.cards.includes(code)) m.cards.push(code)
		for (const code of o.lost?.[i.idx] ?? []) m.cards = m.cards.filter((x) => x !== code)
	})
	// the chaos bag changes made during play
	applyEffects(c, (o.effects ?? []).filter((e) => e.type !== 'campaign_log' && e.type !== 'campaign_log_count'), { id: '', file, part: 'after' })
	applyEffects(c, (o.effects ?? []).filter((e) => e.type === 'campaign_log' || e.type === 'campaign_log_count'), { id: '', file, part: 'after' })
	// Campaign Guide sections read during play (flashbacks): their campaign log effects
	const play = (fileOf(file)?.steps as Json[] | undefined)?.find((x) => x.id === '$play_scenario')
	for (const b of play?.input?.branches ?? []) {
		if (!g.branches.includes(b.id)) continue
		applyEffects(c, b.effects ?? [], { id: '', file, part: 'after' })
		for (const sid of b.steps ?? []) {
			const st = findStep({ id: sid, file, part: 'after' })
			if (st?.effects && st.type !== 'input') applyEffects(c, st.effects.filter((e: Json) => e.type !== 'add_card'), { id: sid, file, part: 'after' })
		}
	}
	c.history.push({ scenario: file, resolution: o.resolution, xp: o.xp })
	c.pending = null
	c.queue = []
	proceedTo(c, file, o.resolution)
}

/** Experience it costs to put a card into a deck: its level (at least 1). */
export const xpCost = (level: number | undefined) => Math.max(1, level ?? 0)

/**
 * Experience spent going from one deck list to another: each card added costs its level (at least 1);
 * upgrading a lower-level copy of the same card costs the difference. Removing cards refunds nothing.
 * Story assets and weaknesses are free.
 */
export function upgradeCost(before: string[], after: string[], info: (code: string) => { name: string; xp?: number; free?: boolean } | undefined): number {
	const left = [...before]
	const added: string[] = []
	for (const c of after) {
		const n = left.indexOf(c)
		if (n >= 0) left.splice(n, 1)
		else added.push(c)
	}
	// removed cards can be "upgraded" into a higher level copy of the same name
	const removed = left.map((c) => info(c)).filter((x): x is NonNullable<ReturnType<typeof info>> => !!x)
	let cost = 0
	for (const code of added.sort((a, b) => (info(b)?.xp ?? 0) - (info(a)?.xp ?? 0))) {
		const c = info(code)
		if (!c || c.free) continue
		const lvl = c.xp ?? 0
		const k = removed.findIndex((r) => r.name === c.name && (r.xp ?? 0) < lvl)
		if (k >= 0) {
			cost += Math.max(1, lvl - (removed[k].xp ?? 0))
			removed.splice(k, 1)
		} else cost += xpCost(lvl)
	}
	return cost
}

/** Guide story text: icons and traits in plain words. */
export function guideText(t?: string): string {
	return (t ?? '')
		.replace(/\[\[([^\]]+)\]\]/g, '$1')
		.replace(/\[(skull|cultist|tablet|elder_thing|elder_sign|auto_fail|bless|curse)\]/g, (_m, x) => `[${x.replace('_', ' ')}]`)
		.replace(/\[per_investigator\]/g, ' per investigator')
}
export { BAGS }
