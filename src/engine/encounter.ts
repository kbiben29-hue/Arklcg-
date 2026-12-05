// Encounter cards shared by several Innsmouth scenarios (and the Night of the Zealot sets they borrow).
// Scenario-specific cards live with their scenario in ./scenarios.
import { ENC, SKILL_NAME, card, hasTrait } from '../data/data'
import {
	active,
	addTokens,
	agendaCard,
	chooseTest,
	connected,
	discardFromHand,
	discardInPlay,
	discardRandom,
	discardUntil,
	distances,
	drawEncounter,
	engage,
	enemy,
	enemyStat,
	gainRes,
	inv,
	isOut,
	loc,
	locName,
	maxFlood,
	moveTo,
	nameOf,
	now,
	raiseFlood,
	rng,
	say,
	skillValue,
	spawnEnemy,
	stepToward,
	surge,
	take,
	testStep,
	threatCard,
	type Enemy,
	type Game,
	type Investigator,
	type Location,
	type Step,
} from './engine'
import { pick, shuffle } from './rng'

const PRIEST = '07084'
const INITIATE = '07085'
const LLOIGOR = '07086'
const PSYCHIC_PULL = '07087'
const BULL = '07088'
const LURKING = '07089'
const ASSAULT = '07090'
const UNDERTOW = '07091'
const RISING = '07092'
const RIPTIDE = '07093'
const FOG = '07095'
const MEMENTO = '07096'
const FRACTURED = '07097'
const OBLIVION = '07098'
const MALFUNCTION = '07099'
const TIDAL_ALIGNMENT = '07100'
const SYZYGY = '07101'
const FURTIVE = '07107'
const CRYPT_CHILL = '01167'
const OBSCURING_FOG = '01168'
const LOCKED_DOOR = '01174'
const WINGS = '01173'
const ANCIENT_EVILS = '01166'
const CHANTING = '01171'
const YOUNG_DEEP_ONE = '01181'
const NURSEMAID = '07254'
const HATCHLING = '07255'
const LULLABY = '07256'
const KISS = '07257'
const TOTALITY = '07258'
const HUNTING_SHADOW = '01135'
const FALSE_LEAD = '01136'

export const isDeepOne = (code: string) => hasTrait(code, 'deep one')
export const nearestLoc = (g: Game, from: string, f: (l: Location) => boolean): Location[] => {
	const d = distances(g, from)
	const cand = g.locs.filter((l) => d[l.id] != null && f(l))
	if (!cand.length) return []
	const m = Math.min(...cand.map((l) => d[l.id]))
	return cand.filter((l) => d[l.id] === m)
}
const floodable = (g: Game, l: Location) => l.flood < maxFlood(g, l)

/** Choose an asset to discard (true if there was one). */
export function askDiscardAsset(g: Game, i: Investigator, title: string): boolean {
	const assets = i.play.filter((c) => !card(c.code).text?.includes('Permanent.') && !c.enc)
	if (!assets.length) return false
	g.prompt = { kind: 'choose', inv: i.idx, title, options: assets.map((c) => ({ id: String(c.uid), label: nameOf(c.code), code: c.code })), then: 'discardAsset' }
	return true
}

function reveal(g: Game, i: Investigator, code: string): boolean {
	const l = loc(g, i.loc)
	switch (code) {
		case UNDERTOW:
			if (!l || l.flood === 0) {
				g.encDiscard.push(code)
				surge(g, i, code)
				return true
			}
			i.threat.push(threatCard(g, code, i.idx))
			return true
		case RISING: {
			g.encDiscard.push(code)
			const nearest = i.loc ? nearestLoc(g, i.loc, (x) => floodable(g, x)) : []
			if (!nearest.length) return surge(g, i, code), true
			if (nearest.length === 1) raiseFlood(g, nearest[0])
			else
				g.prompt = {
					kind: 'choose', inv: g.lead, title: 'Rising Tides: choose the nearest location to flood',
					options: nearest.map((x) => ({ id: x.id, label: locName(x), code: x.revealed ? x.code : undefined })),
					then: 'enc:flood',
				}
			return true
		}
		case RIPTIDE:
			g.encDiscard.push(code)
			if (!l || l.flood === 0) return surge(g, i, code), true
			now(g, testStep(g, i, 'a', l.flood === 2 ? 4 : 3, 'treachery', 'Riptide', { onFail: [{ k: 'enc:riptideFail', inv: i.idx }] }))
			return true
		case MEMENTO:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 3, 'treachery', 'Macabre Memento', { autoFailOn: 'cultist', onFail: [{ k: 'damage', inv: i.idx, dmg: 0, hor: 2, direct: false, src: 'Macabre Memento' }] }))
			return true
		case FRACTURED:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'i', 3, 'treachery', 'Fractured Consciousness', { autoFailOn: 'tablet', onFail: [{ k: 'damage', inv: i.idx, dmg: 2, hor: 0, direct: false, src: 'Fractured Consciousness' }] }))
			return true
		case OBLIVION:
			g.encDiscard.push(code)
			chooseTest(g, i, [['w', 4], ['i', 4]], 'Memory of Oblivion', { autoFailOn: 'elder_thing', onFail: [{ k: 'enc:discardBy', inv: i.idx, src: 'Memory of Oblivion' }] })
			return true
		case ASSAULT: {
			g.encDiscard.push(code)
			const near = [i.loc!, ...connected(g, i.loc!)]
			let n = 0
			for (const e of g.enemies.filter((e) => isDeepOne(e.code) && e.loc && near.includes(e.loc))) {
				e.loc = i.loc
				e.engaged = i.idx
				n++
				say(g, `${nameOf(e.code)} surges in and engages ${i.name}.`)
				now(g, { k: 'afterEngage', enemy: e.uid, inv: i.idx })
			}
			if (!n) {
				const pool = [...g.encDeck, ...g.encDiscard]
				const found = pool.find((x) => ENC[x]?.type === 'enemy' && isDeepOne(x))
				if (found) {
					if (g.encDeck.includes(found)) take(g.encDeck, found)
					else take(g.encDiscard, found)
					g.encDeck = shuffle(g.encDeck, rng(g))
					spawnEnemy(g, found, i.loc, i)
				}
			}
			return true
		}
		case FOG:
		case FURTIVE: {
			const sk = code === FOG ? 'w' : 'i'
			now(g, testStep(g, i, sk, 3, 'treachery', nameOf(code), { onWin: [{ k: 'enc:sideOrHurt', inv: i.idx, code }], onFail: [{ k: 'enc:sideAndHurt', inv: i.idx, code }] }))
			return true
		}
		case CRYPT_CHILL:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'w', 4, 'treachery', 'Crypt Chill', { onFail: [{ k: 'enc:cryptChill', inv: i.idx }] }))
			return true
		case OBSCURING_FOG:
			if (!l || (l.attached ?? []).some((a) => a.code === code)) {
				g.encDiscard.push(code)
				return true
			}
			l.attached = [...(l.attached ?? []), { uid: g.uid++, code }]
			say(g, `Obscuring Fog settles over ${locName(l)} (+2 shroud).`)
			return true
		case LOCKED_DOOR: {
			const cand = g.locs.filter((x) => !(x.attached ?? []).some((a) => a.code === code)).sort((a, b) => b.clues - a.clues)
			const target = cand[0]
			if (!target) {
				g.encDiscard.push(code)
				return true
			}
			target.attached = [...(target.attached ?? []), { uid: g.uid++, code }]
			say(g, `A Locked Door bars ${locName(target)}: it cannot be investigated.`)
			return true
		}
		case WINGS:
			g.encDiscard.push(code)
			now(g, testStep(g, i, 'a', 4, 'treachery', 'On Wings of Darkness', { onFail: [{ k: 'damage', inv: i.idx, dmg: 1, hor: 1, src: 'On Wings of Darkness' }, { k: 'enc:wings', inv: i.idx }] }))
			return true
		case ANCIENT_EVILS:
			g.encDiscard.push(code)
			now(g, { k: 'doomAgenda', n: 1 })
			return true
		case CHANTING: {
			g.encDiscard.push(code)
			const cultists = g.enemies.filter((e) => hasTrait(e.code, 'cultist') && e.loc)
			if (cultists.length) {
				const d = i.loc ? distances(g, i.loc) : {}
				const e = cultists.sort((a, b) => (d[a.loc!] ?? 99) - (d[b.loc!] ?? 99))[0]
				e.doom += 2
				say(g, `2 doom is placed on ${nameOf(e.code)}.`)
				now(g, { k: 'checkDoom' })
			} else {
				const found = [...g.encDeck, ...g.encDiscard].find((x) => ENC[x]?.type === 'enemy' && hasTrait(x, 'cultist'))
				if (found) {
					if (!take(g.encDeck, found)) take(g.encDiscard, found)
					g.encDeck = shuffle(g.encDeck, rng(g))
					now(g, { k: 'revealEnc', inv: i.idx, code: found })
				}
			}
			return true
		}
		case PSYCHIC_PULL: {
			g.encDiscard.push(code)
			if (!i.hand.length) return surge(g, i, code), true
			const c = i.hand[pick(i.hand.length, rng(g))]
			discardFromHand(g, i, c)
			say(g, `${i.name} discards ${nameOf(c.code)} at random (Psychic Pull).`)
			const cost = (card(c.code) as { cost?: number | null }).cost ?? 0
			now(g, testStep(g, i, 'w', cost, 'treachery', 'Psychic Pull', { onFail: [{ k: 'enc:loseAction', inv: i.idx }] }))
			return true
		}
		case MALFUNCTION: {
			g.encDiscard.push(code)
			const v = g.vehicles.find((v) => v.loc === i.loc) ?? g.vehicles[0]
			if (!v) return true
			v.malfunction = (v.malfunction ?? 0) + 1
			say(g, `${nameOf(v.code)} malfunctions: its [action] abilities cannot be used until it is fixed.`)
			return true
		}
		case TIDAL_ALIGNMENT: {
			g.encDiscard.push(code)
			const where = [...new Set(active(g).map((x) => x.loc!).filter(Boolean))].map((id) => loc(g, id)!).filter(Boolean)
			if (where.length === 1) return tidalAlignment(g, i, where[0].id), true
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Tidal Alignment: choose a location with an investigator', options: where.map((x) => ({ id: x.id, label: locName(x), code: x.revealed ? x.code : undefined })), then: 'enc:tidal' }
			return true
		}
		case SYZYGY:
			g.encDiscard.push(code)
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Syzygy: you must decide',
				options: [
					{ id: 'res', label: 'Each investigator loses 3 resources' },
					{ id: 'hor', label: 'Each investigator takes 2 horror' },
					{ id: 'doom', label: 'Place 1 doom on the current agenda' },
				],
				then: 'enc:syzygy',
			}
			return true
		case HUNTING_SHADOW:
			g.encDiscard.push(code)
			if (!i.clues) return now(g, { k: 'damage', inv: i.idx, dmg: 2, hor: 0, src: 'Hunting Shadow' }), true
			g.prompt = { kind: 'choose', inv: i.idx, title: 'Hunting Shadow: choose one', options: [{ id: 'clue', label: 'Spend 1 clue' }, { id: 'dmg', label: 'Take 2 damage' }], then: 'enc:huntingShadow' }
			return true
		case FALSE_LEAD:
			g.encDiscard.push(code)
			if (!i.clues) return surge(g, i, code), true
			now(g, testStep(g, i, 'i', 4, 'treachery', 'False Lead', { onFail: [{ k: 'enc:falseLead', inv: i.idx }] }))
			return true
		case LULLABY: {
			g.encDiscard.push(code)
			const ones = g.enemies.filter((e) => isDeepOne(e.code))
			if (!ones.length) return surge(g, i, code), true
			const x = Math.max(...ones.map((e) => enemyStat(g, e, 'fight')))
			now(g, testStep(g, i, 'w', x, 'treachery', 'Hideous Lullaby', { onFail: [{ k: 'damage', inv: i.idx, dmg: 0, hor: 2, src: 'Hideous Lullaby' }] }))
			return true
		}
		case KISS:
			now(g, testStep(g, i, 'c', 2 + ((l?.flood ?? 0) > 0 ? 2 : 0), 'treachery', 'Kiss of Brine', { onWin: [{ k: 'enc:discardCard', code }], onFail: [{ k: 'damage', inv: i.idx, dmg: 1, hor: 0, src: 'Kiss of Brine' }, { k: 'enc:toThreat', inv: i.idx, code }] }))
			return true
		case TOTALITY:
			now(g, testStep(g, i, 'w', 3, 'treachery', 'Totality', { onWin: [{ k: 'enc:discardCard', code }], onFail: [{ k: 'enc:toThreat', inv: i.idx, code }] }))
			return true
	}
	return false
}

function tidalAlignment(g: Game, i: Investigator, id: string) {
	const l = loc(g, id)
	if (!l) return
	const up = raiseFlood(g, l)
	for (const x of active(g).filter((x) => x.loc === id)) now(g, { k: 'damage', inv: x.idx, dmg: 1, hor: 0, src: 'Tidal Alignment' })
	if (!up) surge(g, i, TIDAL_ALIGNMENT)
}

function step(g: Game, s: Step, i: Investigator | undefined) {
	switch (s.k) {
		case 'enc:flood': {
			const l = loc(g, s.choice)
			if (l) raiseFlood(g, l)
			return
		}
		case 'enc:riptideFail': {
			const by = g.test?.by ?? 1
			if (!i) return
			if (!askDiscardAsset(g, i, 'Riptide: choose an asset to discard')) {
				i.resources = Math.max(0, i.resources - by)
				say(g, `${i.name} loses ${by} resource${by > 1 ? 's' : ''}.`)
			}
			return
		}
		case 'enc:discardBy': {
			if (!i) return
			const by = Math.min(g.test?.by ?? 0, i.hand.length)
			if (by > 0) g.prompt = { kind: 'pickHand', inv: i.idx, title: `${s.src}: discard ${by} card${by > 1 ? 's' : ''}`, count: by, then: 'discardPicked' }
			return
		}
		case 'enc:sideOrHurt':
			if (!i) return
			g.prompt = {
				kind: 'choose', inv: i.idx, title: `${nameOf(s.code)}: choose one`,
				options: [
					{ id: 'hurt', label: s.code === FOG ? 'Take 1 horror' : 'Take 1 damage' },
					{ id: 'side', label: `Put ${nameOf(s.code)} into play next to the agenda`, code: s.code },
				],
				then: 'enc:sideChoice', data: s.code,
			}
			return
		case 'enc:sideChoice':
			if (s.choice === 'side') putBesideAgenda(g, s.data)
			else {
				g.encDiscard.push(s.data)
				now(g, { k: 'damage', inv: s.inv, dmg: s.data === FOG ? 0 : 1, hor: s.data === FOG ? 1 : 0, src: nameOf(s.data) })
			}
			return
		case 'enc:sideAndHurt':
			putBesideAgenda(g, s.code)
			now(g, { k: 'damage', inv: s.inv, dmg: s.code === FOG ? 0 : 1, hor: s.code === FOG ? 1 : 0, src: nameOf(s.code) })
			return
		case 'enc:cryptChill':
			if (i && !askDiscardAsset(g, i, 'Crypt Chill: choose an asset to discard')) now(g, { k: 'damage', inv: i.idx, dmg: 2, hor: 0, src: 'Crypt Chill' })
			return
		case 'enc:wings': {
			if (!i) return
			for (const e of g.enemies) if (e.engaged === i.idx && !hasTrait(e.code, 'nightgaunt')) e.engaged = null
			const central = g.locs.filter((l) => hasTrait(l.code, 'central') && l.revealed)
			if (central.length) moveTo(g, i, central[0].id)
			return
		}
		case 'enc:loseAction':
			if (i && g.active === i.idx) i.actions = Math.max(0, i.actions - 1)
			if (i) say(g, `${i.name} loses 1 action.`)
			return
		case 'enc:tidal':
			if (i) tidalAlignment(g, i, s.choice)
			return
		case 'enc:syzygy':
			if (s.choice === 'res') for (const x of active(g)) x.resources = Math.max(0, x.resources - 3)
			if (s.choice === 'hor') now(g, ...active(g).map((x) => ({ k: 'damage', inv: x.idx, dmg: 0, hor: 2, src: 'Syzygy' })))
			if (s.choice === 'doom') now(g, { k: 'doomAgenda', n: 1 })
			say(g, `Syzygy: ${s.choice === 'res' ? 'each investigator loses 3 resources' : s.choice === 'hor' ? 'each investigator takes 2 horror' : '1 doom is placed on the agenda'}.`)
			return
		case 'enc:discardCard':
			g.encDiscard.push(s.code)
			return
		case 'enc:toThreat':
			if (i) i.threat.push(threatCard(g, s.code, i.idx))
			return
		case 'enc:bullDiscard':
			if (i && i.hand.length) g.prompt = { kind: 'pickHand', inv: i.idx, title: 'Deep One Bull: choose and discard 1 card from your hand', count: 1, then: 'discardPicked' }
			return
		case 'enc:huntingShadow':
			if (!i) return
			if (s.choice === 'clue' && i.clues) i.clues--
			else now(g, { k: 'damage', inv: i.idx, dmg: 2, hor: 0, src: 'Hunting Shadow' })
			return
		case 'enc:falseLead': {
			const l2 = i && loc(g, i.loc)
			if (!i || !l2) return
			const n = Math.min(g.test?.by ?? 1, i.clues)
			i.clues -= n
			l2.clues += n
			if (n) say(g, `${i.name} places ${n} clue${n > 1 ? 's' : ''} on ${locName(l2)} (False Lead).`)
			return
		}
		case 'enc:hatchling':
			if (!i) return
			if (s.choice === 'action') {
				if (g.active === i.idx) i.actions = Math.max(0, i.actions - 1)
				say(g, `${i.name} loses 1 action.`)
			} else now(g, { k: 'attack', enemy: s.data, inv: i.idx, exhaust: false, any: true })
			return
	}
}

function putBesideAgenda(g: Game, code: string) {
	g.agendaSide.push(code)
	say(g, `${nameOf(code)} is put into play next to the agenda.`)
}

function engaged(g: Game, e: Enemy, i: Investigator) {
	switch (e.code) {
		case LURKING:
			now(g, { k: 'damage', inv: i.idx, dmg: 1, hor: 0, direct: false, src: 'Lurking Deep One' })
			return
		case YOUNG_DEEP_ONE:
			now(g, { k: 'damage', inv: i.idx, dmg: 0, hor: 1, direct: false, src: 'Young Deep One' })
			return
		case BULL:
			now(g, { k: 'enc:bullDiscard', inv: i.idx })
			return
		case NURSEMAID:
			drawEncounter(g, i, true)
			return
		case HATCHLING:
			g.prompt = {
				kind: 'choose', inv: i.idx, title: 'Deep One Hatchling: lose 1 action, or it attacks you',
				options: [
					{ id: 'action', label: 'Lose 1 action' },
					{ id: 'attack', label: 'It attacks you' },
				],
				then: 'enc:hatchling', data: e.uid,
			}
			return
	}
}

function defeat(g: Game, e: Enemy, i: Investigator | null): boolean {
	if (e.code === PRIEST && e.doom === 0) {
		e.damage = 0
		e.exhausted = false
		e.doom = 1
		say(g, 'The Priest of Dagon refuses to fall: it heals, readies, and gains 1 doom.')
		now(g, { k: 'checkDoom' })
		return true
	}
	void i
	return false
}
function defeated(g: Game, e: Enemy, i: Investigator | null) {
	if (isDeepOne(e.code) && i)
		for (const b of g.enemies.filter((b) => b.code === BULL)) {
			b.exhausted = false
			if (b.engaged == null && b.loc && i.loc && b.loc !== i.loc) stepToward(g, b, i.loc, false)
			say(g, 'The Deep One Bull bellows and charges.')
		}
	if (e.code === HATCHLING && i?.loc) {
		const d = distances(g, i.loc)
		const n = g.enemies.filter((x) => isDeepOne(x.code) && !x.exhausted && x.engaged == null && x.loc && d[x.loc] != null).sort((a, b) => d[a.loc!] - d[b.loc!])[0]
		if (n) stepToward(g, n, i.loc, false)
	}
}
function evaded(g: Game, e: Enemy, i: Investigator, by: number) {
	if (e.code === PRIEST && e.doom === 0) {
		e.exhausted = false
		e.doom = 1
		engage(g, e, i)
		say(g, 'The Priest of Dagon will not be shaken off: it readies and gains 1 doom.')
		now(g, { k: 'checkDoom' })
	}
	void by
}
function attacked(g: Game, e: Enemy, i: Investigator) {
	void g, e, i
}
function damaged(g: Game, e: Enemy, n: number) {
	void g, e, n
}
function testDone(g: Game, t: { kind: string; success?: boolean; target?: number | string; tag?: string; inv: number }, i: Investigator) {
	void g, t, i
}
function lastClue(g: Game, l: Location, i: Investigator) {
	void g, l, i
}
/** Modifiers from shared enemies (Initiate of Dagon). */
export function sharedStat(g: Game, e: Enemy, s: 'fight' | 'evade', v: number) {
	if (e.code === INITIATE && e.doom === 0) v += 2
	void s
	return v
}
/** Lloigor loses aloof while an investigator at its location has no cards in hand. */
export function sharedAloof(g: Game, e: Enemy): boolean | undefined {
	if (e.code === LLOIGOR) return !active(g).some((x) => x.loc === e.loc && !x.hand.length)
	return undefined
}

export const sharedEncounter = { reveal, step, engaged, defeat, defeated, evaded, attacked, damaged, testDone, lastClue }
