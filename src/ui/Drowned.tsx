import { useEffect, useMemo, useState } from 'react'
import { CAMPAIGNS, COB, COB_CHAPTERS, card, GUIDE, INVESTIGATORS, PCARDS, TDC, TDC_CHAPTERS } from '../data/data'
import { GLYPHS, loadTdcPage, RLYEH, saveTdcLog, saveTdcPage, TDC_TASKS, tdcPrologueDone, type TdcLog } from '../store'
import { Art, CROP, strip } from './Card'
import { play } from './sound'

/** The campaign guide of The Drowned City or Children of Blood (from the home-screen card): the prologue, then every
 * chapter in the guide's order; tap one to read how it opens (not an epilogue: that would give the ending away). */
export function CampaignGuide({ campaign, onClose }: { campaign: 'tdc' | 'cob'; onClose: () => void }) {
	const book = campaign === 'cob' ? COB : TDC
	const chapters = campaign === 'cob' ? COB_CHAPTERS : TDC_CHAPTERS
	const rules = campaign === 'cob' ? Object.values(COB.rules) : []
	const [open, setOpen] = useState('')
	const newcomers = [...new Set(INVESTIGATORS.filter((c) => campaign === 'tdc' && c.pack === 'tdcp').map((c) => c.name))]
	return (
		<div className="overlay" style={{ zIndex: 60 }} data-back onClick={onClose}>
			<div className="parch pop" style={{ width: 760, maxHeight: 640, display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
				<div className="head">
					<span className="stars" style={{ left: 14 }}>
						✶ ✶
					</span>
					<span className="stars" style={{ right: 14 }}>
						✶ ✶
					</span>
					<h2 style={{ fontSize: 26 }}>{CAMPAIGNS[campaign].name}</h2>
					<h3>Campaign guide</h3>
				</div>
				<div className="body scroll" style={{ overflowY: 'auto' }}>
					<div className="story" style={{ whiteSpace: 'pre-line', fontStyle: 'italic' }}>
						{strip(book.prologue)}
					</div>
					<b className="title" style={{ display: 'block', fontSize: 19, margin: '14px 0 4px' }}>
						The campaign
					</b>
					{chapters.map((id) => {
						const s = GUIDE[id]
						const intro = id === 'cob_epilogue' ? undefined : s.story.intro?.text ?? s.story.intro_1?.text ?? Object.values(s.story)[0]?.text
						const isOpen = open === id
						return (
							<div key={id} style={{ borderTop: '1px solid #0002', padding: '6px 0' }}>
								<div onClick={() => intro && setOpen(isOpen ? '' : id)} style={{ cursor: intro ? 'pointer' : 'default', display: 'flex', gap: 10, alignItems: 'baseline' }}>
									<span style={{ width: 120, flex: 'none', opacity: 0.7, fontSize: 14 }}>{s.header || '—'}</span>
									<b style={{ flex: 1, fontSize: 16 }}>{s.name}</b>
									{intro && <span style={{ opacity: 0.6 }}>{isOpen ? '▴' : '▾'}</span>}
								</div>
								{isOpen && intro && (
									<div className="story" style={{ whiteSpace: 'pre-line', fontSize: 15, margin: '6px 0 4px 130px' }}>
										{strip(intro)}
									</div>
								)}
							</div>
						)
					})}
					{rules.map((r) => (
						<div key={r.title} style={{ borderTop: '1px solid #0002', marginTop: 10, paddingTop: 8, textAlign: 'left' }}>
							<b className="title" style={{ display: 'block', textAlign: 'center', fontSize: 19 }}>{r.title}</b>
							<div style={{ whiteSpace: 'pre-line', fontSize: 15, marginTop: 4 }}>{strip(r.text)}</div>
							<ul style={{ margin: '6px 0 0', paddingLeft: 20, fontSize: 15 }}>
								{r.bullets?.map((b) => (
									<li key={b} style={{ whiteSpace: 'pre-line', marginBottom: 4 }}>{strip(b)}</li>
								))}
							</ul>
						</div>
					))}
					{newcomers.length > 0 && (
						<div style={{ marginTop: 14, fontSize: 15 }}>
							Its investigators are already in the deck builder: {newcomers.join(', ')}.
						</div>
					)}
				</div>
				<div style={{ textAlign: 'center', padding: '10px 0 4px' }}>
					<button className="btn" style={{ width: 200, fontSize: 18 }} onClick={onClose}>
						Close
					</button>
				</div>
			</div>
		</div>
	)
}

/** The guide's epigraph: the quote, and the `<right>` attribution line set apart. */
function epigraph(t: string) {
	const m = t.match(/<right>([\s\S]*?)<\/right>/)
	return { quote: strip(t.replace(/<right>[\s\S]*?<\/right>/, '')).trim(), by: m ? strip(m[1]).trim() : '' }
}
/** "<fancy>April 15</fancy>\nSomething…": the date heading and the story. */
function dated(t: string) {
	const m = t.match(/^<fancy>([\s\S]*?)<\/fancy>\n?/)
	return { date: m ? strip(m[1]) : '', text: strip(m ? t.slice(m[0].length) : t) }
}

const TASK_NAME: Record<string, string> = Object.fromEntries(TDC_TASKS.map((t) => [t.key, t.name]))

/** Arkham by night, behind the Prologue and the campaign log: Tillinghast Esoterica in the rain. */
export function NightArkham() {
	const drops = useMemo(() => Array.from({ length: 60 }, (_, k) => ({ k, left: (k * 37) % 103 - 2, d: 0.55 + ((k * 13) % 7) * 0.07, delay: -((k * 0.173) % 1.2), h: 26 + ((k * 11) % 5) * 8, o: 0.16 + ((k * 7) % 5) * 0.05 })), [])
	return (
		<>
			<Art code={CAMPAIGNS.tdc.art} crop={CROP.location} style={{ position: 'absolute', inset: 0, filter: 'brightness(0.42) saturate(0.6) sepia(0.3) hue-rotate(150deg) contrast(1.12)' }} />
			<div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(70% 60% at 50% 45%, transparent, #03080bdd)' }} />
			<div className="town-fog" aria-hidden>
				<div className="bank" />
				<div className="bank b2" />
			</div>
			<div className="rain" aria-hidden>
				{drops.map((r) => (
					<span key={r.k} style={{ left: `${r.left}%`, height: r.h, opacity: r.o, animationDuration: `${r.d}s`, animationDelay: `${r.delay}s` }} />
				))}
			</div>
		</>
	)
}

/** The party along the left: portraits, Task and progress, trauma. */
export function Party({ log }: { log: TdcLog }) {
	return (
		<div className="frame v-tally" style={{ left: 12, top: 74, width: 226, bottom: 70, padding: '10px 12px', fontSize: 14, lineHeight: 1.3, overflowY: 'auto' }}>
			<div className="title gold" style={{ fontSize: 18 }}>The crew</div>
			{log.investigators.map((c, k) => (
				<div key={c + k} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
					<Art code={c} crop={CROP.portrait} style={{ width: 40, height: 46, borderRadius: 3, border: '1.5px solid var(--gold-dim)', flex: 'none' }} />
					<div style={{ minWidth: 0 }}>
						<div>{PCARDS[c]?.name ?? c}</div>
						<div className="muted" style={{ fontSize: 12 }}>{log.tasks[k] ? TASK_NAME[log.tasks[k]!] : 'No Task yet'}</div>
					</div>
				</div>
			))}
			<div className="muted" style={{ marginTop: 10, fontSize: 12 }}>
				{CAMPAIGNS.tdc.name} · {log.difficulty ?? 'standard'}
			</div>
		</div>
	)
}

type Page = { title: string; sub: string; body: React.ReactNode }

/** The Prologue, as parchment pages over Arkham by night: the epigraph, April 15, the campaign log, then on to Scenario
 * I. Its last page writes `tdc_prologue` into the log (step `one_last_job`). The page is saved, so a reload opens it
 * again. */
export function DrownedPrologue({ log, onHome, onLog, onJob }: { log: TdcLog; onHome: () => void; onLog: () => void; onJob?: () => void }) {
	const key = log.updated
	const [page, setPage] = useState(() => {
		const s = loadTdcPage()
		return s && s.key === key ? s.page : 0
	})
	const [cur, setCur] = useState(log)
	const ep = epigraph(TDC.prologue)
	const april = dated(GUIDE.tdc_prologue.story.intro?.text ?? '')
	const first = GUIDE.one_last_job
	const pages: Page[] = [
		{
			title: 'Prologue',
			sub: CAMPAIGNS.tdc.name,
			body: (
				<div className="story" style={{ fontStyle: 'italic', fontSize: 19, lineHeight: 1.5, padding: '6px 18px' }}>
					{ep.quote}
					{ep.by && <div style={{ textAlign: 'right', fontStyle: 'normal', marginTop: 12, fontSize: 16 }}>{ep.by}</div>}
				</div>
			),
		},
		{
			title: april.date || 'Prologue',
			sub: 'Arkham, Massachusetts',
			body: <div className="story" style={{ whiteSpace: 'pre-line' }}>{april.text}</div>,
		},
		{
			title: 'Your Campaign Log',
			sub: 'Kept for you as you play',
			body: (
				<div style={{ fontSize: 16, lineHeight: 1.35, textAlign: 'left' }}>
					<div className="story" style={{ marginBottom: 8 }}>{strip(TDC.rules.$tasks_rule_1?.text)}</div>
					{[
						['Tasks', 'At Interlude I each investigator takes a different Task. Progress is marked or erased beneath it as you go; the more you complete, the better.'],
						['Artifacts', 'Relics you take from R’lyeh. They are never added to a deck, and one not under anyone’s control when a scenario ends is crossed out.'],
						['Alien Glyphs', 'Twenty-six glyphs. When you translate one, its meaning is written beneath it.'],
						['The R’lyeh map', 'Each place of the drowned city is crossed out once you have been there.'],
						['Flooded Neighborhoods', 'The parts of Arkham under water when you come home.'],
					].map(([t, d]) => (
						<div key={t} style={{ marginTop: 6 }}>
							<b>{t}.</b> {d}
						</div>
					))}
				</div>
			),
		},
		{
			title: `${first.header}: ${first.name}`,
			sub: 'Next in the campaign',
			body: (
				<div style={{ fontSize: 16 }}>
					<div className="story" style={{ whiteSpace: 'pre-line' }}>{strip(first.story.intro?.text).split('\n')[0]}</div>
					<div style={{ marginTop: 12, color: '#5c4a2c' }}>Your campaign log is saved. Spend a moment in the deck builder if you like, then take the job.</div>
				</div>
			),
		},
	]
	const last = page >= pages.length - 1
	const p = pages[Math.min(page, pages.length - 1)]

	useEffect(() => {
		saveTdcPage({ key, page })
		if (page > 0) play('page')
		if (last && !cur.flags.includes('tdc_prologue')) {
			const next = tdcPrologueDone(cur, Date.now())
			saveTdcLog(next)
			setCur(next)
			play('swell')
		}
	}, [page, last, key, cur])

	return (
		<div style={{ position: 'absolute', inset: 0 }}>
			<NightArkham />
			<div style={{ position: 'absolute', left: 16, top: 10 }}>
				<div className="title" style={{ fontSize: 15, color: '#d6e2e4', letterSpacing: 2 }}>{CAMPAIGNS.tdc.name}</div>
				<div className="title gold" style={{ fontSize: 30, textShadow: '0 2px 10px #000' }}>Prologue</div>
			</div>
			<button className="btn" style={{ position: 'absolute', right: 12, top: 12 }} onClick={onHome}>
				Title screen
			</button>
			<Party log={cur} />
			<div key={page} className="fade-in v-scene" style={{ position: 'absolute', left: 250, right: 20, top: 74, bottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
				<div className="parch pop" style={{ width: 680, maxHeight: 620, display: 'flex', flexDirection: 'column' }}>
					<div className="head">
						<span className="stars" style={{ left: 14 }}>✶ ✶</span>
						<span className="stars" style={{ right: 14 }}>✶ ✶</span>
						<h2 style={{ fontSize: 26 }}>{p.title}</h2>
						<h3>{p.sub}</h3>
					</div>
					<div className="body scroll" style={{ overflowY: 'auto' }}>
						{p.body}
						<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 16 }}>
							{page > 0 && (
								<button className="btn" style={{ fontSize: 18 }} onClick={() => setPage(page - 1)}>
									‹ Back
								</button>
							)}
							{last ? (
								<>
									<button className="btn" style={{ fontSize: 18 }} onClick={onLog}>
										Campaign log
									</button>
									{onJob ? (
										<button className="btn glow" style={{ fontSize: 18 }} onClick={onJob}>
											One Last Job →
										</button>
									) : (
										<button className="btn glow" style={{ fontSize: 18 }} onClick={onHome}>
											Title screen
										</button>
									)}
								</>
							) : (
								<button className="btn glow" style={{ fontSize: 20, width: 170 }} onClick={() => setPage(page + 1)}>
									Continue
								</button>
							)}
						</div>
						<div style={{ textAlign: 'center', marginTop: 8, fontSize: 13, color: '#5c4a2c' }}>
							{page + 1} / {pages.length}
						</div>
					</div>
				</div>
			</div>
		</div>
	)
}

/** The Drowned City's Campaign Log, read-only: the crew (Task, progress, experience, trauma), Artifacts, the Alien
 * Glyphs, the R'lyeh map, Flooded Neighborhoods and the notes. */
export function DrownedLog({ log, onClose }: { log: TdcLog; onClose: () => void }) {
	const translated = GLYPHS.filter((g) => log.glyphs[g])
	const section = (t: string) => (
		<b className="title" style={{ display: 'block', fontSize: 18, margin: '14px 0 4px', borderBottom: '1px solid #0002' }}>
			{t}
		</b>
	)
	const none = (t: string) => <div style={{ color: '#5c4a2c', fontStyle: 'italic' }}>{t}</div>
	return (
		<div className="overlay" style={{ zIndex: 60 }} data-back onClick={onClose}>
			<div className="parch pop" style={{ width: 760, maxHeight: 640, display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
				<div className="head">
					<span className="stars" style={{ left: 14 }}>✶ ✶</span>
					<span className="stars" style={{ right: 14 }}>✶ ✶</span>
					<h2 style={{ fontSize: 26 }}>Campaign Log</h2>
					<h3>{CAMPAIGNS.tdc.name} · {log.step === 'campaign_ended' ? 'lost' : `next: ${GUIDE[log.step]?.name ?? log.step.replace(/_/g, ' ')}`}</h3>
				</div>
				<div className="body scroll" style={{ overflowY: 'auto', fontSize: 16, textAlign: 'left' }}>
					{section('Investigators')}
					{log.investigators.map((c, k) => (
						<div key={c + k} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '4px 0' }}>
							<Art code={c} crop={CROP.portrait} style={{ width: 40, height: 46, borderRadius: 3, flex: 'none' }} />
							<div style={{ flex: 1, minWidth: 0 }}>
								<b>{PCARDS[c]?.name ?? c}</b>
								<div style={{ fontSize: 14 }}>
									Task: {log.tasks[k] ? TASK_NAME[log.tasks[k]!] : '—'}
									{log.tasks[k] && <span style={{ marginLeft: 8, letterSpacing: 2 }}>{'☑'.repeat(log.progress[k]) || '☐'}</span>}
								</div>
							</div>
							<div style={{ fontSize: 13, textAlign: 'right', color: '#4a3c28' }}>
								<div>XP {log.xp[k] ?? 0}{(log.spendable?.[k] ?? 0) > 0 ? ` (+${log.spendable![k]} to spend)` : ''}</div>
								<div>Trauma {log.trauma[k]?.physical ?? 0} physical · {log.trauma[k]?.mental ?? 0} mental</div>
							</div>
						</div>
					))}
					{section('Artifacts')}
					{log.artifacts.length ? (
						<div>
							{log.artifacts.map((a) => (
								<span key={a} style={{ marginRight: 14, textDecoration: log.artifactsLost.includes(a) ? 'line-through' : 'none' }}>
									{card(a).name}
								</span>
							))}
						</div>
					) : (
						none('None yet.')
					)}
					{section('Alien Glyphs')}
					<div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
						{GLYPHS.map((g) => (
							<span key={g} title={log.glyphs[g] ?? 'Untranslated'} style={{ width: 24, height: 24, display: 'grid', placeItems: 'center', border: '1px solid #0003', borderRadius: 3, fontSize: 13, background: log.glyphs[g] ? '#5c4a2c22' : 'transparent', opacity: log.glyphs[g] ? 1 : 0.45 }}>
								{g.toUpperCase()}
							</span>
						))}
					</div>
					{translated.length ? translated.map((g) => <div key={g} style={{ marginTop: 4 }}><b>{g.toUpperCase()}.</b> {log.glyphs[g]}</div>) : none('None translated yet.')}
					{section('The R’lyeh Map')}
					<div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 16px' }}>
						{RLYEH.map((r) => (
							<span key={r} style={{ textDecoration: log.rlyeh.includes(r) ? 'line-through' : 'none', opacity: log.rlyeh.includes(r) ? 0.6 : 1 }}>
								{GUIDE[r]?.name ?? r}
							</span>
						))}
					</div>
					{section('Flooded Neighborhoods')}
					{log.flooded.length ? <div>{log.flooded.join(', ')}</div> : none('None.')}
					{section('Campaign Notes')}
					{log.notes.length ? log.notes.map((n, k) => <div key={k}>• {n}</div>) : none('Nothing yet.')}
				</div>
				<div style={{ textAlign: 'center', padding: '10px 0 4px' }}>
					<button className="btn" style={{ width: 200, fontSize: 18 }} onClick={onClose}>
						Close
					</button>
				</div>
			</div>
		</div>
	)
}
