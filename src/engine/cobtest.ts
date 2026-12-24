// What the Children of Blood tests share: games to start from, and hands to play them with.
import assert from 'node:assert/strict'
import { INVESTIGATORS } from '../data/data'
import { starterDeck } from '../data/decks'
import { botMove } from './bot'
import { apply, bloodTotal, newGame, weaknessPool, type Difficulty, type Enemy, type Game, type Intent, type Step } from './engine'

export function rand(seed: number) {
	let s = seed
	return () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff
		return s / 0x7fffffff
	}
}
const NAMES = ['Roland Banks', 'Rex Murphy', 'Agnes Baker', 'Wendy Adams']
export type O = { players?: number; seed?: number; difficulty?: Difficulty; blood?: number; flags?: string[]; extra?: string[]; trauma?: { physical: number; mental: number }[] }
export function fresh(o: O = {}, scenario: Game['scenario'] = 'river_of_blood'): Game {
	const invs = NAMES.slice(0, o.players ?? 1).map((n) => INVESTIGATORS.find((c) => c.name === n)!)
	return newGame({
		investigators: invs.map((c) => ({ code: c.code, deck: [...starterDeck(c, weaknessPool()[0], 1), ...(o.extra ?? [])] })),
		difficulty: o.difficulty ?? 'standard', seed: o.seed ?? 5, scenario, trauma: o.trauma, cob: { flags: o.flags ?? [], blood: o.blood },
	})
}
export function toTurn(g: Game): Game {
	let n = 0
	while (g.prompt && g.prompt.kind !== 'turn' && n++ < 100) {
		const p = g.prompt
		if (p.kind === 'mulligan') g = apply(g, { t: 'mulligan', uids: [] })
		else if (p.kind === 'pickInv') g = apply(g, { t: 'pickInv', inv: p.options[0] })
		else if (['notice', 'manual', 'result'].includes(p.kind)) g = apply(g, { t: 'continue' })
		else break
	}
	return g
}
export function step(g: Game, ...s: Step[]): Game {
	const x = structuredClone(g)
	x.prompt = null
	x.steps.unshift(...s)
	return apply(x, { t: 'tool', inv: 0, what: 'action', delta: 0 })
}
/** Click through windows and tests (passing or failing them) and take damage on the investigator, up to a real choice. */
export function settle(g: Game, pass = true): Game {
	let n = 0
	while (g.prompt && !['turn', 'choose', 'pickInv', 'pickHand'].includes(g.prompt.kind) && !g.over && n++ < 150) {
		const p = g.prompt
		if (p.kind === 'commit') {
			const x = structuredClone(g)
			x.bag = ['0']
			x.test!.base = pass ? 30 : Math.max(0, x.test!.diff - 2)
			g = { ...apply(x, { t: 'reveal' }), bag: g.bag }
		} else if (p.kind === 'assign') g = apply(g, { t: 'assign', target: 'inv', kind: p.damage > 0 ? 'damage' : 'horror' })
		else g = apply(g, { t: 'continue' })
	}
	return g
}
export function bring(g: Game, code: string, at: string, o: Partial<Enemy> = {}): Game {
	g = structuredClone(g)
	g.enemies.push({ uid: g.uid++, code, damage: 0, doom: 0, exhausted: false, engaged: null, loc: at, keys: [], ...o } as Enemy)
	return g
}
export const last = (g: Game) => g.enemies[g.enemies.length - 1]
export const by = (g: Game, code: string) => g.locs.find((l) => l.code === code)!
export const pickOf = (g: Game, id: string): Game => apply(g, { t: 'choose', id })
export const titleOf = (g: Game) => (g.prompt && 'title' in g.prompt ? g.prompt.title : g.prompt?.kind)
/** Reveal exactly these tokens for the test now waiting for its token. */
export function reveal(g: Game, bag: string[], base?: number): Game {
	const x = structuredClone(g)
	x.bag = bag
	if (base != null) x.test!.base = base
	return apply(x, { t: 'reveal' })
}
export function put(g: Game, code: string, inv = 0, uses = 0) {
	g = structuredClone(g)
	g.invs[inv].play.push({ uid: g.uid++, code, owner: inv, exhausted: false, damage: 0, horror: 0, uses, useKind: 'charge', doom: 0, clues: 0 })
	return g
}

export function playOut(g: Game, seed: number, max = 6000): Game {
	const r = rand(seed)
	let n = 0
	while (!g.over && n++ < max) {
		const it: Intent = botMove(g, r)
		const next = apply(g, it)
		if (next === g) {
			const alt = g.prompt?.kind === 'turn' ? apply(g, { t: 'endTurn' }) : g
			assert.notEqual(alt, g, `stuck on ${JSON.stringify(g.prompt).slice(0, 300)} with ${JSON.stringify(it)}`)
			g = alt
		} else g = next
		assert.ok(bloodTotal(g) <= 12)
		if (g.cob) for (const x of g.cob.sealed) assert.ok(x >= 0 && x <= 3)
		for (const e of g.enemies) assert.ok(!e.loc || g.locs.some((l) => l.id === e.loc), `${e.code} is nowhere`)
		for (const i of g.invs) if (!i.defeated && !i.resigned) assert.ok(g.locs.some((l) => l.id === i.loc))
	}
	assert.ok(g.over, 'the game ends')
	return g
}
