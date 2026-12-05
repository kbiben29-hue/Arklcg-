// Answers every prompt with a legal, mostly sensible move (tests play whole games with it).
import { PCARDS } from '../data/data'
import { connected, fightTargets, iconsFor, locAbilities, loc, playable, shroud, skillValue, testTotal, canAdvanceAct, canMoveTo, moveCost, canInvestigate, type Game, type Intent } from './engine'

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
			const la = locAbilities(g, i).filter((x) => !x.disabled && i.actions >= x.actions)
			const exit = la.find((x) => ['exit', 'keys', 'flashback', 'altar'].includes(x.what) || /flashback|resign/i.test(x.what + x.label))
			if (exit && (!/resign/i.test(exit.label) || g.round > 6 || r() < 0.05)) return { t: 'loc', loc: l.id, what: exit.what }
			const other = la.filter((x) => x !== exit && !/resign/i.test(x.label))
			if (other.length && r() < 0.35) return { t: 'loc', loc: l.id, what: other[Math.floor(r() * other.length)].what }
			const engaged = g.enemies.filter((e) => e.engaged === i.idx)
			if (engaged.length && r() < 0.8) return r() < 0.6 ? { t: 'fight', enemy: engaged[0].uid } : { t: 'evade', enemy: engaged[0].uid }
			const ft = fightTargets(g, i)
			if (ft.length && r() < 0.3) return { t: 'fight', enemy: ft[0].uid }
			const play = i.hand.find((c) => playable(g, i, c).ok)
			if (play && r() < 0.4) return { t: 'play', uid: play.uid }
			const inv = canInvestigate(g, i, l)
			if (inv && l.clues > 0 && skillValue(g, i, 'i') + 1 >= shroud(g, l) && r() < 0.8) return { t: 'investigate' }
			const nb = connected(g, l.id).filter((id) => canMoveTo(g, i, l, loc(g, id)!) && i.actions >= moveCost(g, i, l, loc(g, id)!))
			const x = r()
			if (x < 0.45 && nb.length) return { t: 'move', loc: nb[Math.floor(r() * nb.length)] }
			if (x < 0.6 && inv) return { t: 'investigate' }
			if (x < 0.75) return { t: 'draw' }
			if (x < 0.85) return { t: 'resource' }
			return { t: 'endTurn' }
		}
	}
}
