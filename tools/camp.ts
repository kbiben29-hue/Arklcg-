import { INVESTIGATORS } from '../src/data/data'
import { starterDeck } from '../src/data/decks'
import { apply, newGame, weaknessPool, type Game } from '../src/engine/engine'
import { botMove } from '../src/engine/bot'
import { advance, campaignCtx, finishScenario, newCampaign, respond, type Screen } from '../src/campaign/guide'
const seed = Number(process.argv[2] ?? 1), players = Number(process.argv[3] ?? 2)
let s = seed
const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff), s / 0x7fffffff)
const invs = Array.from({ length: players }, (_, k) => INVESTIGATORS[(seed * 3 + k * 17) % INVESTIGATORS.length])
const decks = Object.fromEntries(invs.map((c, k) => [c.code, starterDeck(c, weaknessPool()[k % 6], seed + k)]))
const c = newCampaign({ id: 'x', difficulty: 'standard', members: invs.map((i) => ({ code: i.code, deck: i.code })), lead: 0 })
let screen: Screen = advance(c)
for (let n = 0; n < 3000 && screen.kind !== 'end'; n++) {
	const tag = screen.kind === 'story' ? `story ${screen.id} ${screen.title ?? ''}` : screen.kind === 'choose' ? `choose ${screen.id}: ${screen.text?.slice(0, 60)} [${screen.choices.map((x) => x.text).join(' | ').slice(0, 120)}]` : `${screen.kind} ${'id' in screen ? screen.id : ''} ${'scenario' in screen ? screen.scenario : ''}`
	console.log(tag)
	if (screen.kind === 'play') {
		const alive = c.members.filter((m) => !m.killed && !m.insane)
		let g: Game = newGame({ scenario: screen.scenario, investigators: alive.map((m) => ({ code: m.code, deck: [...decks[m.code], ...m.cards], physical: m.physical, mental: m.mental })), difficulty: c.difficulty, seed: seed * 100 + n, bag: c.bag, campaign: campaignCtx(c) })
		let moves = 0
		while (!g.over && moves < 6000) (g = apply(g, botMove(g, r))), moves++
		console.log('   → played', screen.scenario, g.over?.resolution, 'xp', g.over?.xp, 'answers', JSON.stringify(g.over?.answers).slice(0, 200))
		finishScenario(c, g)
		screen = advance(c)
	} else if (screen.kind === 'choose') screen = respond(c, screen.multi ? [] : screen.choices[0].id)
	else if (screen.kind === 'who') screen = respond(c, c.members[0].code)
	else screen = respond(c, screen.kind === 'counter' ? 0 : null)
}
console.log('END', JSON.stringify(screen), c.data, 'bag', c.bag.join(','))
console.log(c.members.map((m) => `${m.code} xp ${m.xp} unspent ${m.unspent} trauma ${m.physical}/${m.mental} ${m.killed ? 'killed' : ''}${m.insane ? 'insane' : ''} cards ${m.cards}`).join('\n'))
console.log(JSON.stringify(c.log).slice(0, 1500))
