// Upgrade decks (The Innsmouth Conspiracy, Children of Blood): spend experience between scenarios. The deck on one side, what may be bought on
// the other, all of it as cards: tap a higher level to upgrade, or tap a card of yours and then the one that replaces it.
// Nothing is spent until the last button; the result goes straight into the campaign log (`ark.tic`).
import { useMemo, useState } from 'react'
import { CLASSES, GUIDE, PCARDS } from '../data/data'
import { check, disciplineRoom, isDiscipline } from '../data/decks'
import { changes, isLocked, offers, swap, upgradeCost, upgradeOffers, type Offer } from '../data/upgrade'
import { loadRewards, loadTicLog, saveTicLog, ticFresh, ticOpts, ticUpgrade, type DeckLog, type TicLog } from '../store'
import { Art, CardView, CROP } from './Card'
import { ClassIcon } from './icons'
import { useStage } from './Stage'
import { play } from './sound'

const PAGE = 24
const LEVELS = [0, 1, 2, 3, 4, 5]

function Price({ n, dear }: { n: number; dear?: boolean }) {
	return <span className={'price' + (dear ? ' dear' : n < 0 ? ' back' : '')}>{n < 0 ? `+${-n}` : n === 0 ? 'free' : `${n} XP`}</span>
}

const TIC_BOOK = { load: loadTicLog, save: (l: DeckLog) => saveTicLog(l as TicLog) }
/** book: which campaign's log to read and write (The Innsmouth Conspiracy's unless told otherwise) */
export function Upgrade({ onHome, onNext, book = TIC_BOOK }: { onHome: () => void; onNext: () => void; book?: { load: () => DeckLog | null; save: (l: DeckLog) => boolean } }) {
	const [log, setLog] = useState<DeckLog | null>(book.load)
	const [plan, setPlan] = useState<string[][]>(() => log?.decks ?? [])
	const [k, setK] = useState(0)
	/** the card about to leave: a code, 'free' = an empty place in the deck, null = nothing picked */
	const [out, setOut] = useState<string | null>(null)
	const [q, setQ] = useState('')
	const [classes, setClasses] = useState<string[]>([])
	const [levels, setLevels] = useState<number[]>([])
	const [more, setMore] = useState(1)
	const [failed, setFailed] = useState(false)
	const [leaving, setLeaving] = useState(false)
	const vertical = useStage().vertical
	const rewards = useMemo(() => loadRewards(book === TIC_BOOK ? undefined : 'cob'), [book])

	const code = log?.investigators[k] ?? ''
	const inv = PCARDS[code]
	const from = log?.decks[k] ?? []
	const to = plan[k] ?? []
	const fresh = !!log && ticFresh(log, k)
	const opts = useMemo(() => (log ? ticOpts(log, k) : { fresh: false, earned: 0 }), [log, k])
	const lines = useMemo(() => (inv ? changes(inv, from, to, opts) : []), [inv, from, to, opts])
	const costs = (log?.investigators ?? []).map((c, i) => upgradeCost(PCARDS[c], log!.decks[i], plan[i], ticOpts(log!, i)))
	const left = (i: number) => (log?.spendable?.[i] ?? 0) - (costs[i] ?? 0)
	const ups = useMemo(() => (inv && out == null ? upgradeOffers(inv, from, to, opts, rewards) : []), [inv, from, to, opts, out, rewards])
	const all = useMemo(() => (inv ? offers(inv, from, to, out === 'free' ? null : out, opts, rewards) : []), [inv, from, to, opts, out, rewards])
	if (!log || !inv) return null

	const total = costs.reduce((a, b) => a + b, 0)
	const changed = log.investigators.some((c, i) => changes(PCARDS[c], log.decks[i], plan[i]).length > 0)
	const ck = check(inv, to, {}, Infinity)
	const room = Math.max(0, ck.size - ck.count)
	// a card may only be left out on the way to its replacement: the deck must be whole again at the end
	const short = log.investigators.findIndex((c, i) => {
		const now = check(PCARDS[c], plan[i], {}, Infinity)
		return now.count < now.size && now.count !== check(PCARDS[c], log.decks[i], {}, Infinity).count
	})
	const set = (deck: string[]) => {
		setPlan(plan.map((d, i) => (i === k ? deck : d)))
		setOut(null)
		setMore(1)
		setFailed(false)
	}
	const pick = (c: string | null) => {
		setOut(out === c ? null : c)
		setMore(1)
	}
	const buy = (o: Offer) => {
		if (o.cost > left(k)) return play('dull')
		play('coin')
		set(swap(to, o.out, o.code))
	}
	const turnTo = (i: number) => {
		setK(i)
		setOut(null)
		setMore(1)
	}
	const pay = () => {
		const now = book.load()
		if (!now) return
		const next = ticUpgrade(now, plan)
		if (next === now || !book.save({ ...next, updated: Date.now() })) return setFailed(true)
		play('stamp')
		const saved = book.load()!
		setLog(saved)
		setPlan(saved.decks)
		setOut(null)
	}

	const counts = new Map<string, number>()
	for (const c of to) counts.set(c, (counts.get(c) ?? 0) + 1)
	const bought = new Set(lines.flatMap((l) => (l.add ? [l.add] : [])))
	const mine = [...counts.keys()]
		.filter((c) => PCARDS[c])
		.sort((a, b) => Number(isLocked(inv, a)) - Number(isLocked(inv, b)) || PCARDS[a].type.localeCompare(PCARDS[b].type) || (PCARDS[a].cost ?? 0) - (PCARDS[b].cost ?? 0) || PCARDS[a].name.localeCompare(PCARDS[b].name))
	const story = log.story?.[k] ?? []
	const found = all
		.filter((o) => {
			const c = PCARDS[o.code]
			return (
				(!classes.length || classes.includes(c.cls) || (c.cls2 && classes.includes(c.cls2)) || (c.cls3 && classes.includes(c.cls3))) &&
				(!levels.length || levels.includes(c.xp ?? 0)) &&
				(!q || `${c.name} ${c.traits ?? ''} ${c.text ?? ''}`.toLowerCase().includes(q.toLowerCase()))
			)
		})
		// what you can pay for first
		.sort((a, b) => Number(a.cost > left(k)) - Number(b.cost > left(k)))
	const w = vertical ? 126 : 112
	const grid = { display: 'grid', gridTemplateColumns: `repeat(auto-fill, ${w}px)`, gap: 10, justifyContent: 'center' } as const
	const offer = (o: Offer) => (
		<CardView key={o.code + o.out} code={o.code} w={w} className={o.cost > left(k) ? 'too-dear' : ''} onClick={() => buy(o)}>
			<Price n={o.cost} dear={o.cost > left(k)} />
		</CardView>
	)
	const outName = out === 'free' ? 'an empty place' : out ? PCARDS[out].name : ''
	const next = GUIDE[log.step]?.name

	return (
		<div className={'upgrade' + (vertical ? ' upright' : '')}>
			<div className="frame bar">
				<div className="title gold head">Upgrade decks</div>
				<div className="who">
					{log.investigators.map((c, i) => (
						<div key={c} role="button" className={'inv' + (i === k ? ' on' : '')} onClick={() => turnTo(i)}>
							<Art code={c} crop={CROP.portrait} style={{ width: 44, height: 50, borderRadius: 3 }} />
							<div>
								<div className="nm">{PCARDS[c].name}</div>
								<div className={left(i) > 0 ? 'gold' : 'muted'}>{left(i)} XP left</div>
							</div>
						</div>
					))}
				</div>
			</div>

			<div className="frame side deck">
				<div className="cap">
					<b className="title">{inv.name}’s deck</b>
					<span className="muted">
						{ck.count} of {ck.size} cards
					</span>
				</div>
				<div className="hint muted">
					{fresh ? 'A new deck: level 0 cards may be swapped for free until its first scenario. ' : ''}Tap a card to replace it. Hold any card to read it.
				</div>
				<div className="scroll">
					<div style={grid}>
						{room > 0 && (
							<div role="button" className={'gap' + (out === 'free' ? ' picked' : '')} style={{ width: w, height: Math.round(w * 1.4) }} onClick={() => pick('free')}>
								{room} empty {room === 1 ? 'place' : 'places'}
							</div>
						)}
						{mine.map((c) => {
							const locked = isLocked(inv, c)
							return (
								<CardView key={c} code={c} w={w} className={(out === c ? 'picked ' : '') + (bought.has(c) ? 'bought ' : '') + (locked ? 'locked' : '')} onClick={locked || PCARDS[c].permanent ? undefined : () => pick(c)}>
									<span className="count-badge">
										×{counts.get(c)}
										{locked ? ' 🔒' : ''}
									</span>
								</CardView>
							)
						})}
						{story.map((c) => (
							<CardView key={'s' + c} code={c} w={w} className="locked">
								<span className="count-badge">story</span>
							</CardView>
						))}
					</div>
				</div>
			</div>

			<div className="frame side shop">
				<div className="cap">
					<b className="title">{out ? `In place of ${outName}` : 'What you can buy'}</b>
					{out && (
						<button className="btn small" onClick={() => setOut(null)}>
							Keep it
						</button>
					)}
				</div>
				{out && (
					<div className="filters">
						<input className="search" placeholder="Search cards…" value={q} onChange={(e) => (setQ(e.target.value), setMore(1))} />
						{[...CLASSES, 'neutral' as const]
							.filter((c) => all.some((o) => PCARDS[o.code].cls === c || PCARDS[o.code].cls2 === c))
							.map((c) => (
								<button key={c} aria-label={c} className={'btn sq ' + (classes.includes(c) ? 'on' : '')} onClick={() => (setClasses((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c])), setMore(1))}>
									{c === 'neutral' ? '–' : <ClassIcon cls={c} size={24} />}
								</button>
							))}
						<span className="muted">Level</span>
						{LEVELS.map((n) => (
							<button key={n} className={'btn sq ' + (levels.includes(n) ? 'on' : '')} onClick={() => (setLevels((x) => (x.includes(n) ? x.filter((y) => y !== n) : [...x, n])), setMore(1))}>
								{n}
							</button>
						))}
					</div>
				)}
				<div className="scroll" key={k + (out ?? '')}>
					{!out ? (
						<>
							{all.some((o) => isDiscipline(inv, o.code)) && (
								<>
									<div className="grp">
										A NEW DISCIPLINE ({disciplineRoom(inv, to, opts.earned)} TO CHOOSE, EACH WITH ITS BURDEN OF DESTINY)
									</div>
									<div style={grid}>{all.filter((o) => isDiscipline(inv, o.code)).map(offer)}</div>
								</>
							)}
							<div className="grp">HIGHER LEVELS OF YOUR CARDS</div>
							{ups.length ? <div style={grid}>{ups.map(offer)}</div> : <div className="muted none">None of the cards in this deck has a higher level this investigator may take.</div>}
							{all.some((o) => PCARDS[o.code].permanent && !isDiscipline(inv, o.code)) && (
								<>
									<div className="grp">PERMANENT CARDS (NOTHING LEAVES THE DECK)</div>
									<div style={grid}>{all.filter((o) => PCARDS[o.code].permanent && !isDiscipline(inv, o.code)).map(offer)}</div>
								</>
							)}
							<div className="muted none">For any other card, first tap the card of yours it replaces.</div>
						</>
					) : (
						<>
							{found.length ? <div style={grid}>{found.slice(0, more * PAGE).map(offer)}</div> : <div className="muted none">No card fits.</div>}
							{found.length > more * PAGE && (
								<div style={{ textAlign: 'center', margin: 12 }}>
									<button className="btn" onClick={() => setMore(more + 1)}>
										More cards ({found.length - more * PAGE})
									</button>
								</div>
							)}
						</>
					)}
				</div>
			</div>

			<div className="frame foot">
				<button className="btn" onClick={() => (changed ? setLeaving(true) : onHome())}>
					Title screen
				</button>
				<div className="lines">
					{lines.map((l, i) => (
						<div key={i} role="button" className="line" title="Tap to take this back" onClick={() => set(swap(to, l.add, l.out))}>
							{l.out && <Art code={l.out} style={{ width: 40, height: 40, borderRadius: 3, filter: 'grayscale(1) brightness(.6)' }} />}
							<span>→</span>
							{l.add && <Art code={l.add} style={{ width: 40, height: 40, borderRadius: 3 }} />}
							<span className="gold">{l.cost}</span>
							<span className="x">✕</span>
						</div>
					))}
					{!lines.length && <span className="muted">{(log.xp[k] ?? 0) > 0 ? `${log.xp[k]} more experience is recorded for later: the campaign says when it may be spent.` : 'Nothing is spent until you say so. Changes show up here: tap one to take it back.'}</span>}
				</div>
				{failed && <span style={{ color: '#e88' }}>Could not save these decks.</span>}
				{changed ? (
					<button className="btn glow" disabled={short >= 0} onClick={pay}>
						{short >= 0 ? `${PCARDS[log.investigators[short]].name}’s deck is short` : total ? `Spend ${total} experience` : 'Save the decks'}
					</button>
				) : (
					<button className="btn glow" onClick={onNext}>
						{next ? `${next} →` : 'Carry on →'}
					</button>
				)}
			</div>

			{leaving && (
				<div className="overlay" data-back onClick={() => setLeaving(false)}>
					<div className="frame pop" role="alertdialog" aria-modal="true" style={{ position: 'relative', width: 440, padding: 22 }} onClick={(e) => e.stopPropagation()}>
						<div className="title gold" style={{ fontSize: 22 }}>
							Leave without these changes?
						</div>
						<p>No experience has been spent yet. The decks stay as they were.</p>
						<div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
							<button className="btn" onClick={onHome}>
								Leave
							</button>
							<button className="btn glow" onClick={() => setLeaving(false)}>
								Keep upgrading
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	)
}
