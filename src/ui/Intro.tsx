import { useState } from 'react'
import { GUIDE, PCARDS } from '../data/data'
import { S, type Game } from '../engine/engine'
import { scenarioFile } from '../campaign/guide'
import { Art, CROP, strip } from './Card'
import { GuideText } from './Campaign'
import { useStageWidth } from './Stage'

/** The rules a scenario adds (from the Campaign Guide), for the intro and the in-game rules panel. */
export function ScenarioRules({ g }: { g: Game }) {
	const sc = S(g)
	const f = scenarioFile(g.scenario)
	const steps: { id: string; title?: string; text?: string; bullets?: { text: string }[] }[] = f?.steps ?? []
	return (
		<div className="story" style={{ fontSize: 15.5 }}>
			{sc.rules.map((id) => {
				const s = steps.find((x) => x.id === id)
				if (!s) return null
				return (
					<div key={id} style={{ marginBottom: 10 }}>
						{s.title && (
							<b className="title" style={{ fontSize: 18 }}>
								{s.title}
							</b>
						)}
						<GuideText text={s.text} />
						{s.bullets?.map((b) => <GuideText key={b.text} text={'• ' + b.text} />)}
					</div>
				)
			})}
			{sc.rulesExtra?.map((r) => (
				<div key={r.title} style={{ marginBottom: 10 }}>
					<b className="title" style={{ fontSize: 18 }}>
						{r.title}
					</b>
					<div>{r.text}</div>
				</div>
			))}
		</div>
	)
}

export function Intro({ game, onDone, campaign }: { game: Game; onDone: () => void; campaign?: boolean }) {
	const [step, setStep] = useState(0)
	const guide = GUIDE[game.scenario]
	const sc = S(game)
	const n = game.invs.length
	const W = 120
	const gap = 28
	const total = n * W + (n - 1) * gap
	const center = useStageWidth() / 2
	const x0 = center - total / 2
	// in a campaign the Campaign Guide has already told the story
	const intro = guide.story.intro?.text ?? guide.story.intro_1?.text
	const pages = campaign || !intro ? ['rules'] : ['intro', 'rules']
	const page = pages[Math.max(0, step - 1)]
	return (
		<div style={{ position: 'absolute', inset: 0 }} onClick={() => step === 0 && setStep(1)}>
			<Art code={sc.art.agenda} crop={CROP.agenda} style={{ position: 'absolute', inset: 0, filter: 'brightness(0.6)' }} />
			<div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(70% 60% at 50% 45%, transparent, #050a0ccc)' }} />
			<svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, opacity: step === 0 ? 1 : 0.35, transition: 'opacity .5s' }}>
				<defs>
					<filter id="glow">
						<feGaussianBlur stdDeviation="4" result="b" />
						<feMerge>
							<feMergeNode in="b" />
							<feMergeNode in="SourceGraphic" />
						</feMerge>
					</filter>
				</defs>
				{game.invs.map((_, k) => {
					const tx = x0 + k * (W + gap) + W / 2
					return (
						<path key={k} d={`M${center} 320 C ${center + (tx - center) * 0.2} 380, ${tx} 380, ${tx} 430`} stroke="#ff7a3a" strokeWidth="5" fill="none" filter="url(#glow)" opacity="0.85">
							<animate attributeName="stroke-opacity" values="0.5;1;0.5" dur="2.4s" repeatCount="indefinite" />
						</path>
					)
				})}
			</svg>
			{sc.art.focus && (
				<div
					className="pop"
					style={{
						position: 'absolute', left: center - 85, top: 150, width: 170, height: 170, borderRadius: 10,
						border: '3px solid #ff9a5a', boxShadow: '0 0 40px #ff6a2a, 0 0 90px #ff6a2a77', overflow: 'hidden', opacity: step === 0 ? 1 : 0.4,
					}}
				>
					<Art code={sc.art.focus} style={{ width: '100%', height: '100%' }} />
				</div>
			)}
			{game.invs.map((inv, k) => (
				<div
					key={inv.idx}
					className="pop"
					style={{
						position: 'absolute', left: x0 + k * (W + gap), top: 430, width: W, height: W * 1.2, borderRadius: 8,
						border: '3px solid #ff7a3a', boxShadow: '0 0 18px #ff6a2a99', overflow: 'hidden', opacity: step === 0 ? 1 : 0.4,
					}}
				>
					<Art code={inv.code} crop={CROP.portrait} style={{ width: '100%', height: '100%' }} />
				</div>
			))}
			{step === 0 && (
				<div className="fade-in" style={{ position: 'absolute', left: 0, right: 0, top: 40, textAlign: 'center' }}>
					<div className="title" style={{ fontSize: 22, color: '#e8dcc0', letterSpacing: 3 }}>
						{guide.header}
					</div>
					<div className="title gold" style={{ fontSize: 50, textShadow: '0 2px 12px #000' }}>
						{guide.name}
					</div>
					<div className="muted" style={{ fontSize: 18, marginTop: 610 - 150 }}>
						{game.invs.map((i) => PCARDS[i.code].name).join(' · ')} — {game.difficulty[0].toUpperCase() + game.difficulty.slice(1)}
						<br />
						Tap to continue
					</div>
				</div>
			)}
			{step > 0 && (
				<div className="overlay fade-in" onClick={(e) => e.stopPropagation()}>
					<div className="parch pop" style={{ width: 760, maxHeight: 640, display: 'flex', flexDirection: 'column' }}>
						<div className="head">
							<span className="stars" style={{ left: 16 }}>
								✶ ✶
							</span>
							<span className="stars" style={{ right: 16 }}>
								✶ ✶
							</span>
							<h2>{page === 'intro' ? 'Intro' : 'Scenario Rules'}</h2>
							<h3>{guide.name}</h3>
						</div>
						<div className="body scroll" style={{ flex: 1, overflowY: 'auto' }}>
							{page === 'intro' ? <div className="story">{strip(intro)}</div> : <ScenarioRules g={game} />}
						</div>
						<div style={{ textAlign: 'center', padding: 12 }}>
							<button className="btn glow" style={{ fontSize: 20, width: 200 }} onClick={() => (step < pages.length ? setStep(step + 1) : onDone())}>
								{step < pages.length ? 'Continue' : 'Begin'}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	)
}
