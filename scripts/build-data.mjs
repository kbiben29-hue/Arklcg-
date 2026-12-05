// Builds the game data from two public card databases:
//   https://github.com/Kamalisk/arkhamdb-json-data   (every card)
//   https://github.com/zzorba/arkham-cards-data       (campaign guide: setup, story, resolutions)
// Usage: node scripts/build-data.mjs ../arkhamdb-json-data ../arkham-cards-data
// Writes src/data/player.json (player cards + investigators) and src/data/tic.json (The Innsmouth Conspiracy).
import fs from 'node:fs'
import path from 'node:path'

const [db, guide] = process.argv.slice(2)
if (!db || !guide) {
	console.error('Usage: node scripts/build-data.mjs <arkhamdb-json-data> <arkham-cards-data>')
	process.exit(1)
}
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const packs = read(path.join(db, 'packs.json'))
const packInfo = Object.fromEntries(packs.map((p, i) => [p.code, { i, date: p.date_release || '9999', name: p.name, cycle: p.cycle_code }]))

const raw = []
for (const dir of fs.readdirSync(path.join(db, 'pack'))) {
	for (const f of fs.readdirSync(path.join(db, 'pack', dir))) if (f.endsWith('.json')) raw.push(...read(path.join(db, 'pack', dir, f)))
}
const byCode = Object.fromEntries(raw.map((c) => [c.code, c]))
const full = raw.map((c) => (c.duplicate_of && byCode[c.duplicate_of] ? { ...byCode[c.duplicate_of], ...c } : c))

const clean = (t) => (t ?? '').replace(/\r/g, '')
const icons = (c) => {
	const o = {}
	if (c.skill_willpower) o.w = c.skill_willpower
	if (c.skill_intellect) o.i = c.skill_intellect
	if (c.skill_combat) o.c = c.skill_combat
	if (c.skill_agility) o.a = c.skill_agility
	if (c.skill_wild) o.x = c.skill_wild
	return o
}

// ---------- player cards ----------
// Reprints: keep one card per name+level+text, preferring the newest printing (newest wording),
// but remember the other codes so pictures can fall back to an older printing.
const isPlayer = (c) =>
	!c.encounter_code &&
	c.pack_code !== 'promo' &&
	(['investigator', 'asset', 'event', 'skill'].includes(c.type_code) ||
		(['treachery', 'enemy'].includes(c.type_code) && /weakness/.test(c.subtype_code || '')))
const groups = new Map()
for (const c of full.filter(isPlayer)) {
	const id = c.duplicate_of || c.code
	if (!groups.has(id)) groups.set(id, [])
	groups.get(id).push(c)
}
const player = []
for (const [id, list] of groups) {
	list.sort((a, b) => (packInfo[b.pack_code]?.date || '').localeCompare(packInfo[a.pack_code]?.date || ''))
	const c = list[0]
	const o = {
		code: c.code,
		alt: [...new Set(list.map((x) => x.code).concat(id))].filter((x) => x !== c.code),
		name: c.name,
		type: c.type_code,
		cls: c.faction_code,
		pack: c.pack_code,
		qty: c.quantity ?? 1,
	}
	if (c.subname) o.sub = c.subname
	if (c.faction2_code) o.cls2 = c.faction2_code
	if (c.faction3_code) o.cls3 = c.faction3_code
	if (c.xp != null) o.xp = c.xp
	if (c.cost != null) o.cost = c.cost
	if (c.cost == null && c.type_code !== 'skill' && c.type_code !== 'investigator') o.cost = null
	const ic = icons(c)
	if (Object.keys(ic).length) o.icons = ic
	if (c.slot) o.slot = c.slot
	if (c.traits) o.traits = c.traits
	if (c.text) o.text = clean(c.text)
	if (c.type_code === 'enemy') Object.assign(o, { fight: c.enemy_fight, evade: c.enemy_evade, dmg: c.enemy_damage, hor: c.enemy_horror })
	if (c.health != null) o.hp = c.health
	if (c.sanity != null) o.san = c.sanity
	if (c.is_unique) o.unique = 1
	if (c.deck_limit != null && c.deck_limit !== 2) o.limit = c.deck_limit
	if (c.subtype_code) o.subtype = c.subtype_code
	if (c.restrictions?.investigator) o.restrict = Object.keys(c.restrictions.investigator)
	if (c.exceptional) o.exceptional = 1
	if (c.myriad) o.myriad = 1
	if (c.permanent) o.permanent = 1
	if (c.bonded_to) o.bonded = c.bonded_to
	if (c.hidden) o.hidden = 1
	if (c.customization_text) o.customizable = 1
	if (c.type_code === 'investigator') {
		o.skills = { w: c.skill_willpower, i: c.skill_intellect, c: c.skill_combat, a: c.skill_agility }
		delete o.icons
		o.back = clean(c.back_text)
		o.options = c.deck_options || []
		o.req = c.deck_requirements || ''
		if (c.alternate_of && c.code.startsWith('90')) o.parallelOf = c.alternate_of
		else if (c.alternate_of && !o.alt.includes(c.alternate_of)) o.alt.push(c.alternate_of)
		o.date = packInfo[c.pack_code]?.date
	}
	player.push(o)
}
player.sort((a, b) => (packInfo[a.pack]?.i ?? 999) - (packInfo[b.pack]?.i ?? 999) || a.code.localeCompare(b.code))

// ---------- The Innsmouth Conspiracy ----------
const tic = { packs: ['tic', 'itd', 'def', 'hhg', 'lif', 'lod', 'itm'], cards: {}, scenarios: {} }
const guideDir = path.join(guide, 'campaigns', 'tic')
const campaign = read(path.join(guideDir, 'campaign.json'))
const allSets = new Set()
for (const id of campaign.scenarios) {
	const f = path.join(guideDir, id + '.json')
	if (!fs.existsSync(f)) continue
	const s = read(f)
	const steps = Object.fromEntries(s.steps.map((x) => [x.id, x]))
	const sets = s.steps.find((x) => x.type === 'encounter_sets')?.encounter_sets ?? []
	sets.forEach((x) => allSets.add(x))
	const story = {}
	for (const x of s.steps) if (x.type === 'story' || x.title) story[x.id] = { title: x.title, text: clean(x.text), bullets: x.bullets?.map((b) => clean(b.text)) }
	tic.scenarios[id] = {
		name: s.scenario_name,
		header: s.header,
		chaos: s.chaos_bag_card,
		sets,
		setup: (s.setup || []).filter((x) => steps[x]).map((x) => ({ id: x, title: steps[x].title, text: clean(steps[x].text), bullets: steps[x].bullets?.map((b) => clean(b.text)) })),
		story,
		resolutions: (s.resolutions || []).map((r) => ({ id: r.id, title: r.title, text: clean(r.text), description: r.description })),
	}
}
const diff = campaign.steps.find((x) => x.id === 'difficulty_choice')
tic.bags = Object.fromEntries(diff.input.choices.map((c) => [c.id, c.tokens]))
tic.prologue = clean(campaign.steps.find((x) => x.id === 'prologue')?.text)
const rules = read(path.join(guide, 'rules', 'en', 'rules.json'))
const flat = []
;(function walk(x) {
	if (Array.isArray(x)) x.forEach(walk)
	else if (x && typeof x === 'object') {
		if (x.id && x.text) flat.push(x)
		Object.values(x).forEach(walk)
	}
})(rules)
tic.rules = Object.fromEntries(['Flood_Tokens', 'Keys'].map((id) => [id, clean(flat.find((r) => r.id === id)?.text)]))

for (const c of full) {
	if (!c.encounter_code || !allSets.has(c.encounter_code)) continue
	if (tic.cards[c.code]) continue
	const o = { code: c.code, name: c.name, type: c.type_code, set: c.encounter_code, qty: c.quantity ?? 1 }
	for (const [k, v] of Object.entries({
		sub: c.subname, text: clean(c.text) || undefined, flavor: clean(c.flavor) || undefined, back: clean(c.back_text) || undefined,
		backName: c.back_name, backFlavor: clean(c.back_flavor) || undefined, traits: c.traits, shroud: c.shroud, clues: c.clues,
		cluesFixed: c.clues_fixed, doom: c.doom, hp: c.health, hpPer: c.health_per_investigator, dmg: c.enemy_damage,
		hor: c.enemy_horror, fight: c.enemy_fight, evade: c.enemy_evade, stage: c.stage, victory: c.victory,
		vengeance: c.vengeance, double: c.double_sided, link: c.back_link,
		// story assets that can join an investigator's deck during the campaign
		...(c.type_code === 'asset' ? { cost: c.cost, slot: c.slot, san: c.sanity, icons: Object.keys(icons(c)).length ? icons(c) : undefined, unique: c.is_unique ? 1 : undefined, permanent: c.permanent ? 1 : undefined } : {}),
	}))
		if (v != null && v !== '') o[k] = v
	tic.cards[c.code] = o
}

const out = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'src', 'data')
fs.mkdirSync(out, { recursive: true })
fs.writeFileSync(path.join(out, 'player.json'), JSON.stringify({ packs: Object.fromEntries(packs.map((p) => [p.code, p.name])), cards: player }))
fs.writeFileSync(path.join(out, 'tic.json'), JSON.stringify(tic))

// ---------- the campaign guide as a step graph (story, branches, choices, campaign log) ----------
// src/campaign/guide.ts runs it. Narration and translation links are dropped.
const dropKeys = new Set(['narration', 'lang'])
const prune = (x) =>
	Array.isArray(x) ? x.map(prune) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([k]) => !dropKeys.has(k)).map(([k, v]) => [k, prune(v)])) : x
const guideOut = { campaign: prune(campaign), core: prune(read(path.join(guideDir, 'core.json'))), scenarios: {} }
for (const id of campaign.scenarios) {
	const f = path.join(guideDir, id + '.json')
	if (fs.existsSync(f)) guideOut.scenarios[id] = prune(read(f))
}
fs.writeFileSync(path.join(out, 'guide.json'), JSON.stringify(guideOut))
console.log(`player cards: ${player.length}, investigators: ${player.filter((c) => c.type === 'investigator').length}, Innsmouth encounter cards: ${Object.keys(tic.cards).length}`)
