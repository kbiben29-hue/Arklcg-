// npx tsx tools/sim.ts <scenario> [games] — plays bot games and reports resolutions and hand-resolved cards.
import { INVESTIGATORS } from '../src/data/data'
import { starterDeck } from '../src/data/decks'
import { apply, newGame, weaknessPool, nameOf, type Game } from '../src/engine/engine'
import { botMove } from '../src/engine/bot'

const scenario = process.argv[2] ?? 'the_pit_of_despair'
const n = Number(process.argv[3] ?? 30)
const res: Record<string, number> = {}
const manual: Record<string, number> = {}
let rounds = 0
for (let seed = 1; seed <= n; seed++) {
	let s = seed * 99
	const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff), s / 0x7fffffff)
	const players = 1 + (seed % 4)
	const invs = Array.from({ length: players }, (_, k) => INVESTIGATORS[(seed * 5 + k * 11) % INVESTIGATORS.length])
	let g: Game = newGame({ scenario, investigators: invs.map((c) => ({ code: c.code, deck: starterDeck(c, weaknessPool()[seed % 6], seed) })), difficulty: 'standard', seed })
	let moves = 0
	while (!g.over && moves < 6000 && g.prompt) {
		if (g.prompt.kind === 'manual') manual[nameOf(g.prompt.code)] = (manual[nameOf(g.prompt.code)] ?? 0) + 1
		g = apply(g, botMove(g, r))
		moves++
	}
	const k = g.over ? g.over.resolution : `stuck(${g.prompt?.kind ?? 'none'} ${(g.prompt as { title?: string })?.title ?? ''} seed ${seed})`
	res[k] = (res[k] ?? 0) + 1
	rounds += g.round
	if (process.env.LOG && seed === Number(process.env.LOG)) console.log(g.log.slice(-60).join('\n'))
}
console.log(scenario, res, 'avg rounds', (rounds / n).toFixed(1))
console.log('by hand:', Object.entries(manual).sort((a, b) => b[1] - a[1]).slice(0, 15))
