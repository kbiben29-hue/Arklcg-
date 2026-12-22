import { useEffect, useState } from 'react'
import { GUIDE, PCARDS } from '../data/data'
import { completedSide, offerPages, recommended, takeTask, taskCard, TASKS, type OfferChoice } from '../engine/offer'
import { loadTdcPage, saveTdcLog, saveTdcPage, TDC_TASKS, tdcOfferApply, type TdcLog, type TdcTask } from '../store'
import { CardView, strip } from './Card'
import { NightArkham, Party } from './Drowned'
import { play } from './sound'

const taskName = (key: TdcTask) => TDC_TASKS.find((t) => t.key === key)!.name

/** Interlude I: An Offer You Can't Refuse, as parchment pages over Arkham by night. Tasks are picked by tapping their
 * cards. Nothing is written until the last button, so every choice can be changed before then. */
export function DrownedOffer({ log, onHome, onLog }: { log: TdcLog; onHome: () => void; onLog: () => void }) {
	const [start] = useState(() => {
		const s = loadTdcPage()
		return s && s.key === log.updated ? s : null
	})
	const [page, setPage] = useState(start?.page ?? 0)
	const [tasks, setTasks] = useState<(TdcTask | null)[]>(() => start?.tasks ?? log.investigators.map(() => null))
	const [choice, setChoice] = useState<OfferChoice | null>(start?.choice ?? null)
	const [sure, setSure] = useState(false)
	const [done, setDone] = useState<TdcLog | null>(null)

	const guide = GUIDE.an_offer_you_cant_refuse
	const text = (id: string) => strip(guide.story[id]?.text)
	const pages = offerPages(log.investigators, tasks, choice)
	const at = Math.min(page, pages.length - 1)
	const p = pages[at]
	const name = (k: number) => PCARDS[log.investigators[k]]?.name ?? log.investigators[k]

	useEffect(() => {
		if (done) return
		saveTdcPage({ key: log.updated, page: at, tasks, choice })
		if (at > 0) play('page')
	}, [at, tasks, choice, done, log.updated])

	const go = (n: number) => {
		setSure(false)
		setPage(n)
	}
	const write = () => {
		const next = tdcOfferApply(log, tasks as TdcTask[], choice!, Date.now())
		saveTdcLog(next)
		saveTdcPage(null)
		setDone(next)
		play('swell')
	}

	let title = guide.name
	let sub = guide.header
	let body: React.ReactNode
	let forward: React.ReactNode = (
		<button className="btn glow" style={{ fontSize: 20, width: 170 }} onClick={() => go(at + 1)}>
			Continue
		</button>
	)
	let width = 680

	if (done) {
		const lost = choice === 'refuse'
		title = lost ? 'The campaign is lost' : 'Your Campaign Log'
		sub = lost ? 'The door closes behind you' : 'Next: the expedition to R’lyeh'
		body = (
			<div style={{ textAlign: 'left', fontSize: 16 }}>
				{log.investigators.map((c, k) => (
					<div key={c + k}>
						• {name(k)}: <b>{taskName(tasks[k]!)}</b>
					</div>
				))}
				<div style={{ marginTop: 10, color: '#5c4a2c' }}>
					{lost ? 'You can start a new campaign from the title screen.' : 'Each Task card is now part of its investigator’s deck. Interlude II, Expedition to R’lyeh, is still being built.'}
				</div>
			</div>
		)
		forward = (
			<>
				<button className="btn" style={{ fontSize: 18 }} onClick={onLog}>
					Campaign log
				</button>
				<button className="btn glow" style={{ fontSize: 18 }} onClick={onHome}>
					Title screen
				</button>
			</>
		)
	} else if (p.kind === 'story') {
		title = p.title
		sub = guide.name
		body = <div className="story" style={{ whiteSpace: 'pre-line' }}>{text(p.id)}</div>
	} else if (p.kind === 'task') {
		const code = log.investigators[p.who]
		width = 640
		title = name(p.who)
		sub = 'Choose your Task'
		body = (
			<>
				<div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 14px', justifyContent: 'center' }}>
					{TASKS.map((t) => {
						const holder = tasks.slice(0, p.who).indexOf(t.key)
						const free = holder < 0
						return (
							<div key={t.key} style={{ width: 128, textAlign: 'center', opacity: free ? 1 : 0.35 }}>
								<CardView
									code={t.code}
									w={128}
									className={tasks[p.who] === t.key ? 'glow' : ''}
									onClick={
										free
											? () => {
													setTasks(takeTask(tasks, p.who, t.key))
													go(at + 1)
												}
											: undefined
									}
								/>
								<div style={{ fontSize: 13, marginTop: 3, lineHeight: 1.15, fontStyle: 'italic' }}>{free ? (recommended(code, t.key) ? '★ Suits them' : taskName(t.key)) : `${name(holder)}’s`}</div>
							</div>
						)
					})}
				</div>
				<div style={{ fontSize: 12, marginTop: 8, textAlign: 'center', color: '#5c4a2c' }}>Tap a card to choose · hold to read it · each investigator takes a different one</div>
			</>
		)
		// the cards are the choice; Continue appears only when coming back to a Task already picked
		forward = tasks[p.who] ? forward : null
	} else if (p.kind === 'taken') {
		const code = taskCard(p.task)
		title = taskName(p.task)
		sub = `${name(p.who)}’s Task`
		body = (
			<>
				<div style={{ display: 'flex', gap: 24, justifyContent: 'center', marginBottom: 10 }}>
					{[
						[code, 'In your deck now'],
						[completedSide(code), 'Once completed'],
					].map(([c, label]) => (
						<div key={c} style={{ textAlign: 'center', fontSize: 13, color: '#5c4a2c' }}>
							<CardView code={c} w={150} />
							<div style={{ marginTop: 3 }}>{label}</div>
						</div>
					))}
				</div>
				<div className="story">{text(`${p.task}_story`)}</div>
			</>
		)
	} else if (p.kind === 'choose') {
		title = 'Your answer'
		sub = 'Tillinghast is waiting'
		body = <div className="story">“Should you accept, I shall absolve you of any remaining debt…”</div>
		const answer = (c: OfferChoice) => {
			setChoice(c)
			go(at + 1)
		}
		forward = (
			<>
				<button className="btn" style={{ fontSize: 18 }} onClick={() => (sure ? answer('refuse') : setSure(true))}>
					{sure ? 'Tap again: this loses the campaign' : 'Refuse'}
				</button>
				<button className="btn glow" style={{ fontSize: 20, width: 170 }} onClick={() => answer('accept')}>
					Accept
				</button>
			</>
		)
	} else {
		title = p.choice === 'accept' ? 'You accept' : 'You refuse'
		sub = guide.name
		body = (
			<>
				<div className="story" style={{ whiteSpace: 'pre-line' }}>{text(`${p.choice}_story`)}</div>
				{p.choice === 'refuse' && <div style={{ marginTop: 10, fontWeight: 600 }}>{text('lose_campaign')}</div>}
			</>
		)
		forward = (
			<button className="btn glow" style={{ fontSize: 18 }} onClick={write}>
				Write it in the log
			</button>
		)
	}

	return (
		<div style={{ position: 'absolute', inset: 0 }}>
			<NightArkham />
			<div style={{ position: 'absolute', left: 16, top: 10 }}>
				<div className="title" style={{ fontSize: 15, color: '#d6e2e4', letterSpacing: 2 }}>{guide.header} · Tillinghast Esoterica</div>
				<div className="title gold" style={{ fontSize: 30, textShadow: '0 2px 10px #000' }}>{guide.name}</div>
			</div>
			<button className="btn" style={{ position: 'absolute', right: 12, top: 12 }} onClick={onHome}>
				Title screen
			</button>
			<Party log={done ?? { ...log, tasks }} />
			<div key={done ? 'done' : at} className="fade-in v-scene" style={{ position: 'absolute', left: 250, right: 20, top: 74, bottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
				<div className="parch pop" style={{ width, maxHeight: 620, display: 'flex', flexDirection: 'column' }}>
					<div className="head">
						<span className="stars" style={{ left: 14 }}>✶ ✶</span>
						<span className="stars" style={{ right: 14 }}>✶ ✶</span>
						<h2 style={{ fontSize: 26 }}>{title}</h2>
						<h3>{sub}</h3>
					</div>
					<div className="body scroll" style={{ overflowY: 'auto' }}>
						{body}
						<div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 14 }}>
							{!done && at > 0 && (
								<button className="btn" style={{ fontSize: 18 }} onClick={() => go(at - 1)}>
									‹ Back
								</button>
							)}
							{forward}
						</div>
					</div>
				</div>
			</div>
		</div>
	)
}
