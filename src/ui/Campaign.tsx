// Between scenarios: the Campaign Guide's story, choices and upgrades, and the campaign log.
import { useState } from 'react'
import { PCARDS } from '../data/data'
import { CAMPAIGN_SCENARIOS, guideText, logSections, scenarioFile, scenarioName, type Campaign, type Screen } from '../campaign/guide'
import { deckById } from '../store'
import { Art, CardView, CROP, openZoom } from './Card'
import { ChaosToken } from './icons'
import { useStageWidth } from './Stage'

/** Guide text with its bold/italic markup kept (the text is bundled data, not user input). */
export function GuideText({ text, style }: { text?: string; style?: React.CSSProperties }) {
	const html = guideText(text)
		.replace(/&/g, '&amp;')
		.replace(/<(?!\/?(b|i|br)\b)[^>]*>/g, '')
		.replace(/\n/g, '<br/>')
	return <div className="story" style={{ whiteSpace: 'normal', ...style }} dangerouslySetInnerHTML={{ __html: html }} />
}

const ART: Record<string, string> = {
	the_pit_of_despair: '07042',
	puzzle_pieces: '07042',
	the_vanishing_of_elina_harper: '07057',
	the_syzygy: '07058',
	in_too_deep: '07124',
	devil_reef: '07166',
	beneath_the_waves: '07164',
	horror_in_high_gear: '07201',
	a_light_in_the_fog: '07232',
	the_lair_of_dagon: '07279',
	hidden_truths: '07277',
	into_the_maelstrom: '07313',
	tic_epilogue: '07314',
}

export function CampaignScreen({
	c,
	onAnswer,
	onPlay,
	onUpgrade,
	onHome,
}: {
	c: Campaign
	onAnswer: (value: unknown) => void
	onPlay: () => void
	onUpgrade: (member: number) => void
	onHome: () => void
}) {
	const screen = c.pending?.screen as Screen | undefined
	const file = CAMPAIGN_SCENARIOS[c.at] ?? 'the_pit_of_despair'
	const f = scenarioFile(file)
	const [log, setLog] = useState(false)
	const [multi, setMulti] = useState<string[]>([])
	const [count, setCount] = useState(0)
	const width = useStageWidth()
	const key = JSON.stringify(screen ?? {}).slice(0, 80)
	const answer = (v: unknown) => {
		setMulti([])
		setCount(0)
		onAnswer(v)
	}
	if (!screen) return null
	return (
		<div style={{ position: 'absolute', inset: 0 }}>
			<Art code={ART[file] ?? '07042'} crop={CROP.agenda} style={{ position: 'absolute', inset: 0, filter: 'brightness(0.45)' }} />
			<div style={{ position: 'absolute', left: 16, top: 12, right: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
				<div style={{ flex: 1 }}>
					<div className="title muted" style={{ fontSize: 16, letterSpacing: 2 }}>
						The Innsmouth Conspiracy{f?.header ? ` · ${f.header}` : ''}
					</div>
					<div className="title gold" style={{ fontSize: 28, textShadow: '0 2px 8px #000' }}>
						{f?.scenario_name ?? 'Prologue'}
					</div>
				</div>
				<button className="btn" onClick={() => setLog(true)}>
					Campaign Log
				</button>
				<button className="btn" onClick={onHome}>
					Title screen
				</button>
			</div>

			<div className="overlay clear" style={{ top: 70 }} key={key}>
				{screen.kind === 'story' && (
					<Parch title={screen.title || (screen.id.startsWith('res:') ? 'Resolution' : f?.scenario_name ?? '')} sub={f?.full_name}>
						<GuideText text={screen.text} />
						{screen.bullets?.map((b, n) => <GuideText key={n} text={'• ' + b} style={{ marginTop: 6 }} />)}
						<Buttons>
							<button className="btn glow" style={{ fontSize: 20, width: 200 }} onClick={() => answer(null)}>
								Continue
							</button>
						</Buttons>
					</Parch>
				)}
				{screen.kind === 'choose' && (
					<Parch title={f?.scenario_name ?? 'Campaign'} sub={screen.multi ? 'Choose any that apply' : 'Choose'}>
						{screen.text && <GuideText text={screen.text} style={{ marginBottom: 12 }} />}
						<div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'stretch' }}>
							{screen.choices.map((ch) => (
								<button
									key={ch.id}
									className={'btn ' + (screen.multi && multi.includes(ch.id) ? 'on glow' : '')}
									style={{ fontSize: 17, whiteSpace: 'normal', textAlign: 'left', padding: '10px 14px' }}
									onClick={() => (screen.multi ? setMulti((m) => (m.includes(ch.id) ? m.filter((x) => x !== ch.id) : [...m, ch.id])) : answer(ch.id))}
								>
									<span dangerouslySetInnerHTML={{ __html: guideText(ch.text).replace(/<(?!\/?(b|i)\b)[^>]*>/g, '') }} />
									{ch.description && <div className="muted" style={{ fontSize: 13 }} dangerouslySetInnerHTML={{ __html: guideText(ch.description) }} />}
								</button>
							))}
						</div>
						{screen.multi && (
							<Buttons>
								<button className="btn glow" style={{ fontSize: 19, width: 200 }} onClick={() => answer(multi)}>
									Confirm
								</button>
							</Buttons>
						)}
					</Parch>
				)}
				{screen.kind === 'counter' && (
					<Parch title={f?.scenario_name ?? 'Campaign'} sub={screen.label}>
						{screen.text && <GuideText text={screen.text} style={{ marginBottom: 12 }} />}
						<div style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'center', fontSize: 28 }}>
							<button className="btn sq" onClick={() => setCount((n) => Math.max(0, n - 1))}>
								−
							</button>
							<b style={{ width: 50, textAlign: 'center' }}>{count}</b>
							<button className="btn sq" onClick={() => setCount((n) => n + 1)}>
								+
							</button>
						</div>
						<Buttons>
							<button className="btn glow" style={{ fontSize: 19, width: 200 }} onClick={() => answer(count)}>
								Confirm
							</button>
						</Buttons>
					</Parch>
				)}
				{screen.kind === 'who' && (
					<Parch title={screen.card && PCARDS[screen.card] ? PCARDS[screen.card].name : 'Choose an investigator'} sub={screen.text} w={820}>
						<div style={{ display: 'flex', gap: 18, justifyContent: 'center', alignItems: 'flex-start' }}>
							{screen.card && <CardView code={screen.card} w={170} />}
							{c.members
								.filter((m) => !m.killed && !m.insane)
								.map((m) => (
									<div key={m.code} style={{ textAlign: 'center', cursor: 'pointer' }} onClick={() => answer(m.code)}>
										<Art code={m.code} crop={CROP.portrait} style={{ width: 120, height: 136, border: '3px solid #8c7347', borderRadius: 4 }} />
										<div className="title">{PCARDS[m.code]?.name}</div>
									</div>
								))}
						</div>
					</Parch>
				)}
				{screen.kind === 'upgrade' && (
					<Parch title="Spend Experience" sub="Upgrade your decks" w={860}>
						<div style={{ fontSize: 16, marginBottom: 12 }}>Each investigator may spend their experience now. A new card costs its level (at least 1); upgrading a card to a higher level costs the difference.</div>
						<div style={{ display: 'flex', gap: 18, justifyContent: 'center', flexWrap: 'wrap' }}>
							{c.members.map((m, n) => (
								<div key={m.code} style={{ textAlign: 'center', width: 160 }}>
									<Art code={m.code} crop={CROP.portrait} style={{ width: 120, height: 136, border: '3px solid #8c7347', borderRadius: 4, filter: m.killed || m.insane ? 'grayscale(1)' : undefined }} />
									<div className="title">{PCARDS[m.code]?.name}</div>
									<div style={{ fontSize: 15 }}>
										{m.killed ? 'Killed' : m.insane ? 'Insane' : `${m.xp} XP to spend`}
										{m.unspent ? <div className="muted">{m.unspent} XP held back</div> : null}
									</div>
									{!m.killed && !m.insane && (
										<button className="btn small" style={{ marginTop: 6 }} disabled={!m.xp || !deckById(m.deck)} onClick={() => onUpgrade(n)}>
											Upgrade deck
										</button>
									)}
								</div>
							))}
						</div>
						<Buttons>
							<button className="btn glow" style={{ fontSize: 19, width: 200 }} onClick={() => answer(null)}>
								Continue
							</button>
						</Buttons>
					</Parch>
				)}
				{screen.kind === 'play' && (
					<div className="fade-in" style={{ textAlign: 'center' }}>
						<div className="title" style={{ fontSize: 22, color: '#e8dcc0', letterSpacing: 3 }}>
							{scenarioFile(screen.scenario)?.header}
						</div>
						<div className="title gold" style={{ fontSize: 50, textShadow: '0 2px 12px #000' }}>
							{scenarioFile(screen.scenario)?.scenario_name}
						</div>
						<div style={{ display: 'flex', gap: 14, justifyContent: 'center', margin: '26px 0' }}>
							{c.members
								.filter((m) => !m.killed && !m.insane)
								.map((m) => (
									<div key={m.code} style={{ textAlign: 'center' }}>
										<Art code={m.code} crop={CROP.portrait} style={{ width: 110, height: 124, border: '3px solid #ff7a3a', boxShadow: '0 0 18px #ff6a2a99', borderRadius: 4 }} />
										<div className="muted" style={{ fontSize: 13 }}>
											{m.physical || m.mental ? `Trauma ${m.physical}/${m.mental}` : ''}
										</div>
									</div>
								))}
						</div>
						<button className="btn glow" style={{ fontSize: 24, width: 260 }} onClick={onPlay}>
							Begin the scenario
						</button>
					</div>
				)}
				{screen.kind === 'end' && (
					<Parch title={screen.result === 'win' ? 'The investigators win the campaign' : screen.result === 'lose' ? 'The investigators lose the campaign' : 'The End'} sub="The Innsmouth Conspiracy">
						<div className="story">
							{c.history.map((h) => (
								<div key={h.scenario}>
									{scenarioName(h.scenario)}: {h.resolution.startsWith('no_resolution') ? 'no resolution' : `Resolution ${h.resolution.slice(1)}`}
								</div>
							))}
						</div>
						<Buttons>
							<button className="btn glow" style={{ fontSize: 19, width: 200 }} onClick={onHome}>
								Title screen
							</button>
						</Buttons>
					</Parch>
				)}
			</div>
			{log && <CampaignLog c={c} close={() => setLog(false)} />}
			{void width}
		</div>
	)
}

function Parch({ title, sub, children, w = 760 }: { title: string; sub?: string; children: React.ReactNode; w?: number }) {
	return (
		<div className="parch pop" style={{ width: w, maxHeight: 610, display: 'flex', flexDirection: 'column' }}>
			<div className="head">
				<span className="stars" style={{ left: 16 }}>
					✶ ✶
				</span>
				<span className="stars" style={{ right: 16 }}>
					✶ ✶
				</span>
				<h2>{title}</h2>
				{sub && <h3>{sub}</h3>}
			</div>
			<div className="body scroll" style={{ flex: 1, overflowY: 'auto' }}>
				{children}
			</div>
		</div>
	)
}
const Buttons = ({ children }: { children: React.ReactNode }) => <div style={{ textAlign: 'center', padding: '14px 0 4px', display: 'flex', gap: 10, justifyContent: 'center' }}>{children}</div>

export function CampaignLog({ c, close }: { c: Campaign; close: () => void }) {
	return (
		<div className="overlay" style={{ zIndex: 60 }} onClick={close}>
			<div className="parch pop" style={{ width: 900, maxHeight: 640, display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
				<div className="head">
					<h2>Campaign Log</h2>
					<h3>The Innsmouth Conspiracy · {c.difficulty[0].toUpperCase() + c.difficulty.slice(1)}</h3>
				</div>
				<div className="body scroll" style={{ flex: 1, overflowY: 'auto', fontSize: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
					<div>
						<b className="title" style={{ fontSize: 19 }}>
							Investigators
						</b>
						{c.members.map((m) => (
							<div key={m.code} style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0' }}>
								<Art code={m.code} crop={CROP.portrait} style={{ width: 40, height: 46, borderRadius: 3 }} onClick={() => openZoom(m.code)} />
								<div style={{ lineHeight: 1.25 }}>
									<b>{PCARDS[m.code]?.name}</b> {m.killed ? '(killed)' : m.insane ? '(insane)' : ''}
									<div>
										XP to spend {m.xp} · held back {m.unspent} · spent {m.spent}
									</div>
									<div>
										Trauma: {m.physical} physical, {m.mental} mental
									</div>
									{m.cards.length > 0 && <div>Story cards: {m.cards.map((x) => PCARDS[x]?.name ?? x).join(', ')}</div>}
								</div>
							</div>
						))}
						<b className="title" style={{ fontSize: 19, display: 'block', marginTop: 10 }}>
							Chaos bag
						</b>
						<div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
							{[...c.bag].sort().map((t, n) => (
								<ChaosToken key={n} t={t} size={30} />
							))}
						</div>
						<b className="title" style={{ fontSize: 19, display: 'block', marginTop: 10 }}>
							Scenarios
						</b>
						{c.history.map((h, n) => (
							<div key={n}>
								{scenarioName(h.scenario)} — {h.resolution.startsWith('no_resolution') ? 'no resolution' : `Resolution ${h.resolution.slice(1)}`} · {h.xp} XP
							</div>
						))}
					</div>
					<div>
						{logSections
							.filter((s) => !s.hidden)
							.map((s) => {
								const entries = Object.entries(c.log[s.id] ?? {})
								if (!entries.length) return null
								return (
									<div key={s.id} style={{ marginBottom: 10 }}>
										<b className="title" style={{ fontSize: 19 }}>
											{s.title}
										</b>
										{entries.map(([id, e]) => (
											<div key={id} style={{ textDecoration: e.crossed ? 'line-through' : undefined, fontWeight: e.decorate ? 700 : undefined, opacity: e.crossed ? 0.55 : 1 }}>
												• {guideText(e.text ?? id)}
												{e.decorate ? ' ◯' : ''}
												{e.cards?.length ? ` (${e.cards.map((x) => PCARDS[x]?.name ?? x).join(', ')})` : ''}
											</div>
										))}
									</div>
								)
							})}
					</div>
				</div>
				<div style={{ textAlign: 'center', padding: 10 }}>
					<button className="btn" onClick={close}>
						Close
					</button>
				</div>
			</div>
		</div>
	)
}
