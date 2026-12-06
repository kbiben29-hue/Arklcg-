// Answers every prompt with a legal, mostly sensible move (tests play whole games with it).
import { PCARDS } from '../data/data'
import { canFlipAct, connected, fightTargets, iconsFor, locAbilities, loc, parleyOptions, playable, shroud, skillValue, testTotal, canAdvanceAct, type Game, type Intent } from './engine'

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
			const soak = i.play.find((c) => (kind === 'damage' ? (PCARDS[c.code]?.hp ?? 0) > c.damage : (PCARDS[c.code]?.san ?? 0) > c.horror))
			return { t: 'assign', target: soak && r() < 0.7 ? soak.uid : 'inv', kind }
		}
		case 'commit': {
			const t = g.test!
			const i = g.invs[t.inv]
			if (testTotal(g) < t.diff + 1) {
				const c = i.hand.find((c) => iconsFor(c.code, t.skill) > 0)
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
			const vale = la.filter((x) => !x.action || i.actions >= (x.cost ?? 1))
			if (g.rock && g.act.stage === 2) {
				// ride the cart: investigate for clues, sometimes reshape the maze
				const shift = vale.filter((x) => x.what !== 'mazeClues' || r() < 0.3)
				if (shift.length && r() < 0.35) return { t: 'loc', loc: l.id, what: shift[Math.floor(r() * shift.length)].what }
				if (r() < 0.5) return { t: 'investigate' }
				return r() < 0.5 ? { t: 'draw' } : { t: 'endTurn' }
			}
			if (g.vale && !g.hollow && !g.house && !g.night && vale.length && r() < 0.6) return { t: 'loc', loc: l.id, what: vale[Math.floor(r() * vale.length)].what }
			const engaged = g.enemies.filter((e) => e.engaged === i.idx)
			if (engaged.length && r() < 0.8) return r() < 0.6 ? { t: 'fight', enemy: engaged[0].uid } : { t: 'evade', enemy: engaged[0].uid }
			const ft = fightTargets(g, i)
			if (ft.length && r() < 0.3) return { t: 'fight', enemy: ft[0].uid }
			const play = i.hand.find((c) => playable(g, i, c).ok)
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
