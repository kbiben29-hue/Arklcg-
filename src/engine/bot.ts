// Answers every prompt with a legal, mostly sensible move (tests play whole games with it).
import { PCARDS } from '../data/data'
import { packed, bloodOn, isBeast, isHoward, isJulia, isCob, cobMoveCost, plantKey, MAEL, MAEL_KEYS, SANCTUMS, LAIR, lairKnows, LIGHT, lightOpen, carOf, GEAR, GEAR_LEAVE, canFlipAct, maySoak, connected, deepOpen, DEEP, aboard, reefMoveCost, TRACES, TRACES_CODEX, CULPRITS, isOtherworld, fightTargets, committable, iconsFor, locAbilities, loc, parleyOptions, playable, shroud, skillValue, testTotal, canAdvanceAct, type Game, type Intent } from './engine'

export function botMove(g: Game, r: () => number): Intent {
	const p = g.prompt!
	switch (p.kind) {
		case 'notice':
		case 'manual':
		case 'result':
			return { t: 'continue' }
		case 'mulligan':
			return { t: 'mulligan', uids: [] }
		case 'pickInv':
			return { t: 'pickInv', inv: p.options[0] }
		case 'choose': {
			const o = p.options.filter((x) => !x.disabled)
			// Written in Rock: keep the Mine Cart on the rails when it can
			if (p.then === 'rockCartAnswer') return { t: 'choose', id: /OFF THE RAILS|Cave-In/.test(p.title) && o.some((x) => x.id === 'cancel') ? 'cancel' : 'go' }
			// The Silent Heath: always open the Warrens when the clues are there
			if (p.then === 'heathActAnswer') return { t: 'choose', id: 'yes' }
			// In Too Deep: clear the barrier that leads west (or north/south toward the station)
			if (p.then === 'deepClear' && g.deep) {
				const me = g.invs[p.inv]
				const score = (id: string) => {
					const other = id.split('|').find((x) => x !== me.loc)
					const l = other ? loc(g, other) : undefined
					return l ? l.x * 2 + l.y * 0.5 : 99
				}
				return { t: 'choose', id: [...o].sort((a, b) => score(a.id) - score(b.id))[0].id }
			}
			// Horror in High Gear: keep driving toward Falcon Point
			if (p.then === 'gearTo') {
				const ahead = o.filter((x) => x.label.includes('(ahead)'))
				if (ahead.length) return { t: 'choose', id: ahead[Math.floor(r() * ahead.length)].id }
			}
			// The Vanishing of Elina Harper: accuse once the leads have narrowed things down (or time runs short)
			if (p.then === 'elinaAccuseNow') return { t: 'choose', id: g.round >= 4 + Math.floor(r() * 6) || g.agenda.stage >= 2 ? 'yes' : 'skip' }
			if ((p.then === 'elinaAccuseSuspect' || p.then === 'elinaAccuseHideout') && o.some((x) => !x.label.includes('ruled out'))) {
				const fresh = o.filter((x) => !x.label.includes('ruled out'))
				return { t: 'choose', id: fresh[Math.floor(r() * fresh.length)].id }
			}
			// Traces to Nowhere: spend the clue on a Witness, all the clues on a culprit, stand on 17+
			if (p.then === 'tracesWitnessTest' && o.some((x) => x.id === '1')) return { t: 'choose', id: '1' }
			if (p.then === 'tracesCulpritClues') return { t: 'choose', id: o[o.length - 1].id }
			if (p.then === 'tracesHitOrStand') return { t: 'choose', id: /Blackjack: (1[7-9]|2\d)/.test(p.title) ? 'stand' : 'hit' }
			if (p.then === 'tracesTammPay' && o.length) return { t: 'choose', id: o[0].id }
			if (p.then === 'rockFaced') {
				const safe = o.filter((x) => !x.label.includes('('))
				if (safe.length) return { t: 'choose', id: safe[Math.floor(r() * safe.length)].id }
			}
			return { t: 'choose', id: o[Math.floor(r() * o.length)]?.id ?? 'skip' }
		}
		case 'pickHand': {
			const i = g.invs[p.inv]
			return { t: 'pickHand', uids: i.hand.slice(0, Math.min(p.count, i.hand.length)).map((c) => c.uid) }
		}
		case 'assign': {
			const i = g.invs[p.inv]
			const kind = p.damage > 0 ? 'damage' : 'horror'
			const soak = i.play.find((c) => maySoak(g, i, c.code) && (kind === 'damage' ? (PCARDS[c.code]?.hp ?? 0) > c.damage : (PCARDS[c.code]?.san ?? 0) > c.horror))
			return { t: 'assign', target: soak && r() < 0.7 ? soak.uid : 'inv', kind }
		}
		case 'commit': {
			const t = g.test!
			const i = g.invs[t.inv]
			if (testTotal(g) < t.diff + 1) {
				const c = [...i.hand, ...committable(i)].find((c) => iconsFor(c.code, t.skill) > 0)
				if (c && r() < 0.8) return { t: 'commit', uid: c.uid }
			}
			return { t: 'reveal' }
		}
		case 'turn': {
			const i = g.invs[p.inv]
			if (i.actions === 0) return { t: 'endTurn' }
			const l = loc(g, i.loc)!
			if (canAdvanceAct(g) && r() < 0.8) return { t: 'advanceAct' }
			// Dawn of the Second Day / Final Day: now and then, flip the act (A Mistake, codex 17 / The Bliss)
			if (canFlipAct(g) && r() < 0.04) return { t: 'advanceAct' }
			const la = locAbilities(g, i)
			const exit = la.find((x) => x.what === 'exit' || x.what === 'keys' || x.what === 'flashback' || x.what === 'altar')
			if (exit) return { t: 'loc', loc: l.id, what: exit.what }
			// Hemlock Vale: parley with residents and read codex entries
			const talk = parleyOptions(g, i).filter((o) => o.ok)
			if (talk.length && r() < 0.7) return { t: 'parley', code: talk[Math.floor(r() * talk.length)].code }
			// The Twisted Hollow: resign at Glimmering Meadow only on the way back to the Vale
			if (g.hollow) {
				const resign = la.find((x) => x.what === 'resign')
				if (resign && g.act.stage === 3) return { t: 'loc', loc: l.id, what: 'resign' }
				const other = la.filter((x) => x.what !== 'resign' && (!x.action || i.actions > 0))
				if (other.length && r() < 0.25) return { t: 'loc', loc: l.id, what: other[Math.floor(r() * other.length)].what }
			}
			// Hemlock House: seal rooms when the clues are there; now and then use a room or the agenda; flee late
			if (g.house) {
				const seal = la.find((x) => x.what === 'seal')
				if (seal && r() < 0.85) return { t: 'loc', loc: l.id, what: 'seal' }
				const other = la.filter((x) => x.what !== 'resign' && x.what !== 'seal' && (!x.action || i.actions > 0))
				if (other.length && r() < 0.15) return { t: 'loc', loc: l.id, what: other[Math.floor(r() * other.length)].what }
				if (g.agenda.stage === 3 && la.some((x) => x.what === 'resign') && r() < 0.3) return { t: 'loc', loc: l.id, what: 'resign' }
			}
			// The Longest Night: fortify (barriers, decoys, traps), use the farm now and then, flee only rarely
			if (g.night) {
				const def = la.find((x) => x.what === 'defend')
				if (def && r() < 0.3) return { t: 'loc', loc: l.id, what: 'defend' }
				const other = la.filter((x) => x.what !== 'resign' && x.what !== 'defend' && (!x.action || i.actions > 0))
				if (other.length && r() < 0.2) return { t: 'loc', loc: l.id, what: other[Math.floor(r() * other.length)].what }
				if (r() < 0.01) return { t: 'loc', loc: l.id, what: 'resign' }
			}
			// The Silent Heath: search beneath the locations, lay the remains to rest, and leave the heath with them
			if (g.heath) {
				const use = (w: string, p: number) => la.some((x) => x.what === w && (!x.action || i.actions > 0)) && r() < p
				const carrying = i.play.some((c) => ['10566', '10567', '10568'].includes(c.code))
				if (use('resign', carrying ? 0.7 : g.agenda.stage === 2 ? 0.08 : 0.01)) return { t: 'loc', loc: l.id, what: 'resign' }
				for (const [w, p] of [['grove', 0.8], ['search', 0.7], ['salt', 0.5], ['peek', 0.1], ['burrow', 0.2]] as const) if (use(w, p)) return { t: 'loc', loc: l.id, what: w }
				// carrying remains: head for the Ruins
				if (carrying && r() < 0.6) {
					const ruins = g.locs.find((x) => x.code === '10556')
					const nb = connected(g, l.id)
					if (ruins && nb.includes(ruins.id)) return { t: 'move', loc: ruins.id }
				}
				// act 1: gather at the Ruins with the clues to open the Warrens
				const need = 2 * g.invs.length
				const have = g.invs.filter((x) => !x.defeated && !x.resigned).reduce((n, x) => n + x.clues, 0)
				if (g.act.stage === 1 && have >= need && r() < 0.7) {
					const ruins = g.locs.find((x) => x.code === '10556')
					if (ruins && ruins.id !== l.id && connected(g, l.id).includes(ruins.id)) return { t: 'move', loc: ruins.id }
					if (ruins?.id === l.id) return { t: 'endTurn' }
				}
				// engage an aloof Insect sometimes, so it can be fought
				const aloof = g.enemies.find((e) => e.loc === i.loc && e.engaged == null && !fightTargets(g, i).includes(e))
				if (aloof && r() < 0.15) return { t: 'engage', enemy: aloof.uid }
			}
			// In Too Deep: head west for the Railroad Station along open streets; clear barriers when the way is shut
			if (g.deep && !g.enemies.some((e) => e.engaged === i.idx)) {
				const ok = (x: { action: boolean; cost?: number }) => !x.action || i.actions >= (x.cost ?? 1)
				const pick = (w: string) => la.find((x) => x.what === w && ok(x))
				for (const w of ['resign', 'keys', 'fb5', 'fb6', 'fb7', 'fb8']) if (pick(w)) return { t: 'loc', loc: l.id, what: w }
				const station = g.locs.find((x) => x.code === DEEP.station)!
				// distances to the station through open streets
				const dist: Record<string, number> = { [station.id]: 0 }
				const q = [station.id]
				while (q.length) {
					const c = q.shift()!
					for (const n of connected(g, c)) if (dist[n] == null && deepOpen(g, c, n)) (dist[n] = dist[c] + 1), q.push(n)
				}
				const next = connected(g, l.id).filter((n) => deepOpen(g, l.id, n) && dist[n] != null && (dist[l.id] == null || dist[n] < dist[l.id]))
				if (next.length && i.actions >= 1 && r() < 0.85) return { t: 'move', loc: next[0] }
				const clear = la.filter((x) => ok(x) && !['keys', 'resign', 'joe', 'teachings', 'refineryMove', 'square'].includes(x.what) && !x.what.startsWith('fb'))
				if (clear.length && r() < 0.8) return { t: 'loc', loc: l.id, what: clear[Math.floor(r() * clear.length)].what }
				// nothing to clear here: walk west/north through open streets
				const wander = connected(g, l.id).filter((n) => deepOpen(g, l.id, n) && (loc(g, n)!.x < l.x || (loc(g, n)!.x === l.x && r() < 0.5)))
				if (!clear.length && wander.length && i.actions >= 1 && r() < 0.6) return { t: 'move', loc: wander[Math.floor(r() * wander.length)] }
			}
			// Horror in High Gear: keep the engine running, gather clues for the road, stop at Falcon Point
			if (g.gear) {
				const can = (w: string) => la.find((x) => x.what.startsWith(w) && (!x.action || i.actions >= 1))
				const go = (w: string) => ({ t: 'loc', loc: l.id, what: can(w)!.what }) as Intent
				const car = carOf(g, i)
				const on = g.enemies.some((e) => e.engaged === i.idx)
				if (l.code === GEAR.falcon) return can('stop') ? go('stop') : { t: 'endTurn' }
				if (can('fix') && r() < 0.8) return go('fix')
				if (!car && can('board')) return go('board')
				if (can('look') && r() < 0.4) return go('look')
				// what the road asks for when the car leaves; wait for it with the engine off while there are clues to find
				const t = car && !car.paid.includes(l.id) ? GEAR_LEAVE[l.code] : undefined
				const have = g.invs.filter((x) => !x.defeated && x.loc === l.id).reduce((n, x) => n + x.clues, 0)
				const wait = !!t && have < t.per * car!.crew.length && l.clues > 0
				if (wait && i.actions === 1 && can('stop')) return go('stop')
				if (!wait && can('start')) return go('start')
				if (!on && wait) return { t: 'investigate' }
				if (!on && can('drive') && r() < 0.7) return go('drive')
				if (!on && l.clues > 0 && r() < 0.6) return { t: 'investigate' }
				if (!car && i.actions >= 3) {
					const ahead = connected(g, l.id).filter((n) => loc(g, n)!.x > l.x)
					if (ahead.length) return { t: 'move', loc: ahead[0] }
				}
			}
			// A Light in the Fog: find the clues and the blue key, go down, take the black and red keys, get out
			if (g.light) {
				const ok = (x: { action: boolean }) => !x.action || i.actions >= 1
				const go = (w: string, p: number) => la.some((x) => x.what === w && ok(x)) && r() < p
				const engagedHere = g.enemies.some((e) => e.engaged === i.idx)
				for (const x of la) if (/^(keys|relic|fb)/.test(x.what)) return { t: 'loc', loc: l.id, what: x.what }
				if (go('free', 0.8)) return { t: 'loc', loc: l.id, what: 'free' }
				const prize = i.keys.includes('black') || i.keys.includes('red')
				if (go('resign', g.act.stage < 3 ? 0.002 : prize || g.agenda.stage === 4 || g.agenda.doom >= 7 ? 0.9 : 0.03)) return { t: 'loc', loc: l.id, what: 'resign' }
				if (!engagedHere) {
					if (go('look', 0.5)) return { t: 'loc', loc: l.id, what: 'look' }
					if (go('pump', g.locs.some((x) => x.flood) ? 0.5 : 0)) return { t: 'loc', loc: l.id, what: 'pump' }
					const o = g.enemies.find((e) => e.code === LIGHT.oceiros)
					const leave = g.act.stage === 3 && (prize || g.agenda.stage === 4 || g.agenda.doom >= 7)
					const goals = g.locs.filter((x) => x.id !== l.id && (leave ? (x.code === LIGHT.moon && x.revealed) || x.code === LIGHT.gatehouse || (g.agenda.stage === 4 && !x.revealed) : g.act.stage === 2 ? (i.keys.includes('blue') ? x.code === LIGHT.upper : x.id === o?.loc || x.hiddenKeys.includes('blue')) : !x.revealed || x.clues > 0 || x.keys.length > 0))
					if (goals.length && r() < (l.clues > 0 && !leave && g.act.stage !== 2 ? 0.25 : 0.85)) {
						const dist: Record<string, number> = {}
						const q = goals.map((x) => x.id)
						for (const x of q) dist[x] = 0
						while (q.length) {
							const c = q.shift()!
							for (const n of connected(g, c)) if (dist[n] == null) (dist[n] = dist[c] + 1), q.push(n)
						}
						const next = connected(g, l.id).filter((n) => lightOpen(g, i, n) && dist[n] != null && dist[n] < (dist[l.id] ?? 99)).sort((a, b) => dist[a] - dist[b])
						if (next.length) return { t: 'move', loc: next[0] }
					}
				}
			}
			// The Lair of Dagon: open the hall floor by floor, gather at the Entryway, find the Doorway, disrupt the ritual
			if (g.lair) {
				const ok = (x: { action: boolean }) => !x.action || i.actions >= 1
				const go = (w: string) => la.find((x) => x.what.startsWith(w) && ok(x))
				for (const [w, p] of [['caves', 1], ['depths', 1], ['third', 1], ['ritual', 0.95], ['statue', 0.7], ['strike', 0.4], ['purify', 0.3], ['calm', 0.5], ['teachings', 0.1], ['give', 0.05], ['turn', 0.1], ['loyalty', 0.3], ['clear', 0.3], ['barrier', 0.8], ['locked', 0.6], ['mantle', 0.05], ['resign', 0.0005]] as const) {
					const x = go(w)
					if (x && r() < p) return { t: 'loc', loc: l.id, what: x.what }
				}
				if (!g.enemies.some((e) => e.engaged === i.idx)) {
					const mates = g.invs.filter((x) => !x.defeated && !x.resigned)
					const has = (k: string) => mates.some((x) => x.keys.includes(k as never))
					const clues = mates.reduce((n, x) => n + x.clues, 0)
					const at = (code: string) => g.locs.find((x) => x.code === code && (x.revealed || code === LAIR.silence))
					const home = g.act.stage === 1 && (lairKnows(g, 'caves') || (has('purple') && clues >= 3 * g.invs.length))
					const door = g.act.stage === 2 && has('green') && clues >= 3 * g.invs.length
					const meet = home ? at(LAIR.entryway) : door ? at(LAIR.doorway) : g.act.stage === 3 && i.clues ? at(LAIR.lair) ?? g.locs.find((x) => x.code === LAIR.lair) : i.keys.includes('black') ? at(LAIR.foul) : undefined
					if (meet?.id === l.id && (home || door)) return { t: 'endTurn' }
					const goals = meet ? [meet] : g.locs.filter((x) => x.id !== l.id && (x.code !== LAIR.silence || x.revealed || lairKnows(g, 'third')) && (!x.revealed || x.clues > 0 || x.keys.length > 0))
					if (goals.length && r() < (l.clues > 0 && !meet ? 0.15 : 0.9)) {
						const dist: Record<string, number> = {}
						const q = goals.map((x) => x.id)
						for (const x of q) dist[x] = 0
						while (q.length) {
							const c = q.shift()!
							for (const n of connected(g, c)) if (dist[n] == null) (dist[n] = dist[c] + 1), q.push(n)
						}
						const next = connected(g, l.id).filter((n) => lightOpen(g, i, n) && dist[n] != null && dist[n] < (dist[l.id] ?? 99)).sort((a, b) => dist[a] - dist[b])
						if (next.length) return { t: 'move', loc: next[0] }
					}
				}
			}
			// Into the Maelstrom: find the keys, gather at the Gateway; then the Sanctums, the lairs' clues, and drain the city
			if (g.mael) {
				const ok = (x: { action: boolean }) => !x.action || i.actions >= 1
				for (const [w, p] of [['gate', 0.9], ['sanctum', 1], ['xiv', 1], ['drain', 0.9], ['bleed', 0.8], ['strike', 0.4], ['vault', 0.7], ['place', 0.7], ['soothe', 0.4], ['corridor', 0.3], ['cavern', 0.1], ['mantle', 0.05], ['teachings', 0.1], ['give', 0.05], ['keys', g.act.stage === 1 ? 1 : 0.02]] as const) {
					const x = la.find((x) => x.what.startsWith(w) && ok(x))
					if (x && r() < p) return { t: 'loc', loc: l.id, what: x.what }
				}
				if (!g.enemies.some((e) => e.engaged === i.idx)) {
					const mates = g.invs.filter((x) => !x.defeated)
					const four = MAEL_KEYS.every(({ key }) => mates.some((x) => x.keys.includes(key)))
					const mine = (x: { code: string; keys: unknown[]; dry?: boolean }) => !!SANCTUMS[x.code] && !x.dry && i.keys.includes(SANCTUMS[x.code])
					const home = g.act.stage === 1 && four
					if (home && l.code === MAEL.gateway) return { t: 'endTurn' }
					const goals = home ? g.locs.filter((x) => x.code === MAEL.gateway) : g.act.stage === 1 ? g.locs.filter((x) => x.id !== l.id && (!x.revealed || x.clues > 0 || x.keys.length > 0)) : g.locs.filter((x) => x.id !== l.id && (!x.revealed || x.clues > 0 || (mine(x) && i.clues > 0)))
					if (goals.length && r() < (l.clues > 0 && !home ? 0.15 : 0.9)) {
						const dist: Record<string, number> = {}
						const q = goals.map((x) => x.id)
						for (const x of q) dist[x] = 0
						while (q.length) {
							const c = q.shift()!
							for (const n of connected(g, c)) if (dist[n] == null) (dist[n] = dist[c] + 1), q.push(n)
						}
						const next = connected(g, l.id).filter((n) => dist[n] != null && dist[n] < (dist[l.id] ?? 99)).sort((a, b) => dist[a] - dist[b])
						if (next.length) return { t: 'move', loc: next[0] }
					}
				}
			}
			// Devil Reef: sail to the islands, explore the caves, claim the keys, and get back to the boat
			if (g.reef) {
				const rf = g.reef
				const ok = (x: { action: boolean; cost?: number }) => !x.action || i.actions >= (x.cost ?? 1)
				const use = (w: string, p: number) => la.some((x) => x.what === w && ok(x)) && r() < p
				for (const [w, p] of [['claim', 0.95], ['keys', 0.9], ['fix', 0.6], ['bootA', 0.8], ['bootB', 0.8], ['salt', 0.3]] as const) if (use(w, p)) return { t: 'loc', loc: l.id, what: w }
				const late = g.agenda.stage === 2 && g.agenda.doom >= 5
				// out of air: get into the boat, or out of the deep water
				if (i.gasping && !i.breathed) {
					if (use('board', 1)) return { t: 'loc', loc: l.id, what: 'board' }
					const air = connected(g, l.id).filter((n) => loc(g, n)!.flood < 2 && (reefMoveCost(g, i, n) ?? 9) <= i.actions)
					if (air.length) return { t: 'move', loc: air[Math.floor(r() * air.length)] }
				}
				// don't end a turn in deep water outside the boat
				if (!aboard(g, i) && l.flood === 2 && i.actions <= 1) {
					if (use('board', 1)) return { t: 'loc', loc: l.id, what: 'board' }
					const air = connected(g, l.id).filter((n) => loc(g, n)!.flood < 2 && (reefMoveCost(g, i, n) ?? 9) <= i.actions)
					if (air.length) return { t: 'move', loc: air[0] }
				}
				const engagedHere = g.enemies.some((e) => e.engaged === i.idx)
				if (engagedHere && !(i.gasping && !i.breathed)) {
					// deal with what's on you first (below)
				} else if (aboard(g, i)) {
					if (use('resign', late ? 0.9 : 0.02)) return { t: 'loc', loc: l.id, what: 'resign' }
					if (late && l.code !== '07168' && use('sail', 0.9)) return { t: 'loc', loc: l.id, what: 'sail' }
					if (!late && l.code === '07168' && use('sail', 0.85)) return { t: 'loc', loc: l.id, what: 'sail' }
					if (!late && l.code !== '07168' && use('leave', 0.8)) return { t: 'loc', loc: l.id, what: 'leave' }
				} else {
					if (rf.vessel === l.id && (late || !connected(g, l.id).some((x) => !loc(g, x)!.revealed || loc(g, x)!.clues > 0)) && use('board', 0.8)) return { t: 'loc', loc: l.id, what: 'board' }
					if (!engagedHere && i.actions >= 1) {
						const goals = g.locs.filter((x) => (late ? x.id === rf.vessel : !x.revealed || x.clues > 0 || x.keys.length > 0) && x.id !== l.id).map((x) => x.id)
						if (goals.length && r() < 0.6) {
							const dist: Record<string, number> = {}
							const q = [...goals]
							for (const x of goals) dist[x] = 0
							while (q.length) {
								const c = q.shift()!
								for (const n of connected(g, c)) if (dist[n] == null) (dist[n] = dist[c] + 1), q.push(n)
							}
							const next = connected(g, l.id).filter((n) => dist[n] != null && (dist[l.id] == null || dist[n] < dist[l.id]) && (reefMoveCost(g, i, n) ?? 9) <= i.actions && (loc(g, n)!.flood < 2 || i.actions >= 2))
							if (next.length) return { t: 'move', loc: next[0] }
						}
					}
				}
				if (!engagedHere && l.clues > 0 && r() < 0.7) return { t: 'investigate' }
				if (!engagedHere && r() < 0.5) return r() < 0.5 ? { t: 'draw' } : { t: 'resource' }
			}
			// Children of Blood: talk to civilians (above), use what the places offer, go where the clues and the quarry are
			if (isCob(g)) {
				const ok = (x: { action: boolean }) => !x.action || i.actions >= 1
				for (const [w, p] of [['lair', 1], ['snare', 0.9], ['dagger', 0.7], ['captain', 0.3], ['burn', 0.15], ['help', 0.3], ['slip', 0.05], ['learn', 0.5], ['lockup', 0.6], ['tunnel', 1], ['lab', 0.95], ['locked', 1], ['slay', 1], ['door', 0.1], ['dash', 0.3], ['hide', 0.9], ['usher', 0.3], ['shove', 0.2], ['unlock', 0.4], ['mingle', 0.15], ['resign', (g.money || g.act.stage === 3) && i.hp - i.damage < 3 ? 0.5 : 0.01]] as const) {
					const x = la.find((x) => x.what.startsWith(w) && ok(x))
					if (x && r() < p) return { t: 'loc', loc: l.id, what: x.what }
				}
				if (!g.enemies.some((e) => e.engaged === i.idx)) {
					const mates = g.invs.filter((x) => !x.defeated && !x.resigned)
					const clues = mates.reduce((n, x) => n + x.clues, 0)
					const julia = g.enemies.find(isJulia)
					if (julia && julia.loc === i.loc && julia.snares && r() < 0.9) return { t: 'fight', enemy: julia.uid }
					const under = g.river ? g.locs.filter((x) => g.river!.beneath[x.id]?.length) : []
					const hz = g.horizon
					const hatch = hz && g.act.stage === 1 && clues >= 3 * g.invs.length ? g.locs.filter((x) => plantKey(x.code) === 'storage') : undefined
					if (hatch?.includes(l)) return { t: 'endTurn' }
					const lair = hz && g.act.stage === 3 ? g.locs.filter((x) => plantKey(x.code) === 'lair') : undefined
					// Blood Money: into the Master Bedroom as soon as the clues are there, then after Howard Wilkes
					const bed = g.money && g.act.stage === 2 && g.locs.find((x) => x.code === '13079')
					if (bed && connected(g, l.id).includes(bed.id) && 1 + cobMoveCost(g, i, bed.id) <= i.actions) return { t: 'move', loc: bed.id }
					const wilkes = g.enemies.find(isHoward)
					if (wilkes && wilkes.loc === i.loc && r() < 0.8) return { t: 'fight', enemy: wilkes.uid }
					const party = wilkes ? g.locs.filter((x) => x.id === wilkes.loc) : bed && clues >= 3 * g.invs.length ? g.locs.filter((x) => x.code === '13077') : g.money && g.act.stage === 1 && i.clues >= g.invs.length ? g.locs.filter((x) => g.enemies.some((e) => e.code === '13083' && e.loc === x.id)) : undefined
					if (party?.includes(l) && bed) return { t: 'endTurn' }
					const beast = g.enemies.find(isBeast)
					if (beast && beast.loc === i.loc && r() < 0.7) return { t: 'fight', enemy: beast.uid }
					// under the plant: the two chambers with evidence, or the entrance while there are chambers to find
					const caves = hz && g.act.stage === 2 && clues ? g.locs.filter((x) => ['lab', 'locked', 'secret'].includes(plantKey(x.code)) && (!x.revealed || la.some((y) => y.what === plantKey(x.code)) || (x.clues > 0 && plantKey(x.code) !== 'secret'))) : []
					const down = caves.length ? caves : hz && g.act.stage === 2 && clues ? g.locs.filter((x) => plantKey(x.code) === 'entrance') : []
					const goals = (party?.length ? party : null) ?? hatch ?? (lair && r() < 0.8 ? lair : null) ?? (down.length && r() < 0.8 ? down : null) ?? (julia && (julia.snares || clues >= g.invs.length) ? g.locs.filter((x) => x.id === julia.loc) : g.river && clues >= 2 * g.invs.length && under.length ? under : g.locs.filter((x) => x.id !== l.id && (!x.revealed || x.clues > 0)))
					if (goals.length && !goals.includes(l) && r() < (l.clues > 0 && !julia ? 0.2 : 0.9)) {
						const next = toward(g, l.id, goals.map((x) => x.id))
						if (next && 1 + cobMoveCost(g, i, next) <= i.actions) return { t: 'move', loc: next }
					}
				}
				const blight = i.play.find((c) => c.code === '13118')
				if (blight && bloodOn(g, i) && i.hp - i.damage > 4 && r() < 0.2) return { t: 'ability', uid: blight.uid, ab: 0 }
			}
			// The Vanishing of Elina Harper: follow leads, use the town, and lay low only late
			if (g.elina) {
				const use = (w: string, p: number) => la.some((x) => x.what === w && (!x.action || i.actions >= (x.cost ?? 1))) && r() < p
				if (use('leads', 0.7)) return { t: 'loc', loc: l.id, what: 'leads' }
				for (const [w, p] of [['refinery', 0.2], ['bridge', 0.2], ['gilman', 0.5], ['grocery', 0.3], ['green', 0.5]] as const) if (use(w, p)) return { t: 'loc', loc: l.id, what: w }
				const locked = la.find((x) => x.what.startsWith('locked:'))
				if (locked && r() < 0.3) return { t: 'loc', loc: l.id, what: locked.what }
				if (use('resign', g.agenda.stage === 3 ? 0.02 : 0.003)) return { t: 'loc', loc: l.id, what: 'resign' }
				// The Rescue: go for the hideout
				if (g.act.stage === 2 && g.elina.elinaAt && i.loc !== g.elina.elinaAt && r() < 0.6) {
					const nb = connected(g, l.id)
					if (nb.includes(g.elina.elinaAt)) return { t: 'move', loc: g.elina.elinaAt }
				}
				const aloof = g.enemies.find((e) => e.loc === i.loc && e.engaged == null && !fightTargets(g, i).includes(e))
				if (aloof && r() < 0.05) return { t: 'engage', enemy: aloof.uid }
			}
			// Traces to Nowhere: follow the leads, talk to the witnesses and suspects, then go after the Shambler and the culprit
			if (g.traces) {
				const t = g.traces
				const ok = (x: { action: boolean; cost?: number }) => !x.action || i.actions >= (x.cost ?? 1)
				const use = (w: string, p: number) => la.some((x) => x.what === w && ok(x)) && r() < p
				for (const [w, p] of [['lead', 0.85], ['rescue', 0.7], ['pit', 0.5], ['flip', 0.3], ['notes', 0.1], ['headlines', 0.3], ['society', 0.2], ['church', 0.1], ['doorHorror', 0.5], ['blackDoor', 0.2]] as const) if (use(w, p)) return { t: 'loc', loc: l.id, what: w }
				const engagedHere = g.enemies.some((e) => e.engaged === i.idx)
				let goals: string[] = []
				if (g.act.stage === 4 && t.culprit) {
					const sh = g.enemies.find((e) => e.code === TRACES.shambler)
					const cu = g.enemies.find((e) => e.code === CULPRITS[t.culprit!].enemy)
					if (sh?.loc) goals = [sh.loc]
					else if (cu?.loc && isOtherworld(loc(g, cu.loc)?.code ?? '')) goals = [cu.loc]
					// the Portal leads back to Arkham
					if (!goals.length && use('portalMove', 0.5)) return { t: 'loc', loc: l.id, what: 'portalMove' }
					if (sh && sh.loc === i.loc && !engagedHere && r() < 0.6) return { t: 'fight', enemy: sh.uid }
				} else {
					goals = t.story.filter((x) => TRACES_CODEX[x.code] && !t.codex.includes(TRACES_CODEX[x.code])).map((x) => x.loc)
					const office = g.locs.find((x) => x.code === TRACES.office)
					const clues = g.invs.filter((x) => !x.defeated && !x.resigned).reduce((n, x) => n + x.clues, 0)
					if (office && t.leads.length && clues >= g.invs.length && (!goals.length || r() < 0.5)) goals = [office.id]
				}
				if (goals.length && !goals.includes(l.id) && !engagedHere && i.actions >= 1 && r() < 0.6) {
					const dist: Record<string, number> = {}
					const q = [...goals]
					for (const x of goals) dist[x] = 0
					while (q.length) {
						const c = q.shift()!
						for (const n of connected(g, c)) if (dist[n] == null) (dist[n] = dist[c] + 1), q.push(n)
					}
					const next = connected(g, l.id).filter((n) => dist[n] != null && (dist[l.id] == null || dist[n] < dist[l.id]))
					if (next.length) return { t: 'move', loc: next[0] }
				}
				if (use('cab2', 0.03)) return { t: 'loc', loc: l.id, what: 'cab2' }
			}
			// The Final Evening: engage Mother Rachel (aloof) to fight her
			if (g.eve) {
				const rachel = g.enemies.find((e) => e.code === '10693b' && e.loc === i.loc && e.engaged == null)
				if (rachel && r() < 0.4) return { t: 'engage', enemy: rachel.uid }
			}
			const vale = la.filter((x) => !x.action || i.actions >= (x.cost ?? 1))
			if (g.rock && g.act.stage === 2) {
				// ride the cart: investigate for clues, sometimes reshape the maze
				const shift = vale.filter((x) => x.what !== 'mazeClues' || r() < 0.3)
				if (shift.length && r() < 0.35) return { t: 'loc', loc: l.id, what: shift[Math.floor(r() * shift.length)].what }
				if (r() < 0.5) return { t: 'investigate' }
				return r() < 0.5 ? { t: 'draw' } : { t: 'endTurn' }
			}
			if (g.vale && !g.hollow && !g.house && !g.night && !g.heath && vale.length && r() < 0.6) return { t: 'loc', loc: l.id, what: vale[Math.floor(r() * vale.length)].what }
			const engaged = g.enemies.filter((e) => e.engaged === i.idx)
			if (engaged.length && r() < 0.8) return r() < 0.6 ? { t: 'fight', enemy: engaged[0].uid } : { t: 'evade', enemy: engaged[0].uid }
			const ft = fightTargets(g, i)
			if (ft.length && r() < 0.3) return { t: 'fight', enemy: ft[0].uid }
			const play = [...i.hand, ...packed(i)].find((c) => playable(g, i, c).ok)
			if (play && r() < 0.4) return { t: 'play', uid: play.uid }
			if (l.clues > 0 && skillValue(g, i, 'i') + 1 >= shroud(g, l) && r() < 0.8) return { t: 'investigate' }
			const nb = connected(g, l.id)
			const x = r()
			if (x < 0.45 && nb.length) return { t: 'move', loc: nb[Math.floor(r() * nb.length)] }
			if (x < 0.6) return { t: 'investigate' }
			if (x < 0.75) return { t: 'draw' }
			if (x < 0.85) return { t: 'resource' }
			return { t: 'endTurn' }
		}
	}
}

/** The next step along the investigators' connections (some of them one way) toward the nearest of the goals. */
function toward(g: Game, from: string, goals: string[]): string | undefined {
	const seen: Record<string, string> = { [from]: '' }
	const q = [from]
	for (const c of q) {
		if (c !== from && goals.includes(c)) {
			let x = c
			while (seen[x] !== from) x = seen[x]
			return x
		}
		for (const n of connected(g, c)) if (seen[n] == null) (seen[n] = c), q.push(n)
	}
	return undefined
}
