// The Innsmouth Conspiracy's Epilogue: the drive home to Arkham, the fourteen memories checked one by one, Flashback XV if
// all of them came back, and the whole campaign on one page. A campaign that is already over opens at that page, won or
// lost. The rules are in engine/epilogue.ts.
import { useState, type ReactNode } from 'react'
import { card, GUIDE } from '../data/data'
import { allRecovered, chapters, epilogueApply, epiloguePages, fateOf, MEMORIES, outcomeOf, recovered, type EpiloguePage } from '../engine/epilogue'
import { loadTicLog, saveTicLog } from '../store'
import { Art, CROP, openZoom, strip } from './Card'
import { Homeward } from './MaelScene'
import { play } from './sound'
import { useStage } from './Stage'
import { Parch } from './Table'

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV']
const VERDICT = {
	won: ['The Alignment Is Broken', 'You won the campaign.'],
	cost: ['…But at What Cost?', 'You struck back at Y’ha-nthlei, but the flood had already begun.'],
	flood: ['The Flood Has Begun', 'You escaped with your lives. The sea kept the coast.'],
	drowned: ['The Sea Has Won', 'The campaign is lost.'],
} as const
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export function TicEpilogue({ onDone }: { onDone: () => void }) {
	const { vertical } = useStage()
	// the log as it was when the window opened: recording it must not change the pages being read
	const [log] = useState(loadTicLog)
	const reading = log?.step === 'tic_epilogue'
	const pages: (EpiloguePage | 'summary')[] = log ? [...(reading ? epiloguePages(log) : []), 'summary'] : []
	const [page, setPage] = useState(0)
	const [saved, setSaved] = useState(!reading)
	const cur = pages[page]
	const all = !!log && allRecovered(log)
	const go = (n: number) => {
		const to = pages[n]
		setPage(n)
		play('page')
		if (to === 'memories') play(all ? 'whispers' : 'creak', 0.6, 0.5, 2.4)
		if (to === 'flashback_15') {
			play('whispers', 0.2, 0.6, 2.5)
			play('choir', 1.6, 0.7)
		}
		if (to === 'summary' && log && !saved) {
			const now = loadTicLog()
			if (all) play('skid', 0.1)
			setSaved(!!now && saveTicLog({ ...epilogueApply(now), updated: Date.now() }))
		}
	}
	const buttons = (
		<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
			{page > 0 && (
				<button className="btn" onClick={() => go(page - 1)}>
					Back
				</button>
			)}
			{log && page < pages.length - 1 ? (
				<button className="btn glow" onClick={() => go(page + 1)}>
					Continue
				</button>
			) : (
				<button className="btn glow" onClick={onDone}>
					Title screen
				</button>
			)}
		</div>
	)
	const st = GUIDE.tic_epilogue
	const chart = cur === 'flashback_15'
	return (
		<div style={{ position: 'absolute', inset: 0 }}>
			<Homeward chart={chart} calm={cur === 'summary'} tall={vertical} />
			<div className="overlay fade-in" key={cur} style={{ zIndex: 50, background: chart ? 'transparent' : '#0006', ...(chart ? (vertical ? { alignItems: 'end' } : { justifyContent: 'end', justifyItems: 'end', paddingRight: 40 }) : {}) }}>
				{!log ? (
					<Parch title="Epilogue">No campaign log was found in this browser.{buttons}</Parch>
				) : cur === 'summary' ? (
					<Summary log={{ ...log }} buttons={buttons} saved={saved} />
				) : (
					<Parch title={chart ? 'Flashback XV' : 'Epilogue'} sub={chart ? 'Boston, before Innsmouth' : 'The road to Arkham'} w={chart ? 600 : 800}>
						{cur === 'memories' ? (
							<>
								<div>{all ? 'Every memory has come back.' : `${recovered(log).filter(Boolean).length} of 14 memories have come back. The rest is still dark.`}</div>
								<div className="memory-list">
									{recovered(log).map((on, k) => (
										<div key={k} className={on ? '' : 'lost'} style={{ animationDelay: `${0.25 + k * 0.16}s` }}>
											<b>{ROMAN[k]}</b>
											{on ? cap(MEMORIES[k]) : 'a gap'}
										</div>
									))}
								</div>
							</>
						) : (
							<div className="story" style={{ whiteSpace: 'pre-line', maxHeight: vertical ? 520 : chart ? 430 : 360, overflowY: 'auto' }}>{strip(st.story[cur!]?.text)}</div>
						)}
						{buttons}
					</Parch>
				)}
			</div>
		</div>
	)
}

function Summary({ log, buttons, saved }: { log: NonNullable<ReturnType<typeof loadTicLog>>; buttons: ReactNode; saved: boolean }) {
	const [title, line] = VERDICT[outcomeOf(log) ?? 'drowned']
	const got = recovered(log)
	return (
		<Parch title={title} sub="The Innsmouth Conspiracy" w={940}>
			<div className="title" style={{ fontSize: 19 }}>{line}</div>
			<div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 26px', justifyContent: 'center', margin: '12px 0' }}>
				{log.investigators.map((code, k) => {
					const fate = fateOf(log, k)
					const t = log.trauma[k] ?? { physical: 0, mental: 0 }
					const words = fate === 'alive' ? [t.physical && `${t.physical} physical`, t.mental && `${t.mental} mental`].filter(Boolean).join(', ') : ''
					return (
						<div key={k} style={{ display: 'flex', gap: 9, alignItems: 'center', textAlign: 'left', minWidth: 200 }} onClick={() => openZoom(code)}>
							<Art code={code} crop={CROP.portrait} style={{ width: 54, height: 62, borderRadius: 5, border: '2px solid #5c4a2c', flexShrink: 0, filter: fate === 'alive' ? undefined : 'grayscale(1) brightness(.6)' }} />
							<div style={{ fontSize: 15, lineHeight: 1.25 }}>
								<div className="title" style={{ fontSize: 17 }}>{card(code)?.name ?? code}</div>
								<div>{fate === 'killed' ? 'Killed' : fate === 'insane' ? 'Driven insane' : 'Survived'}{words ? ` · ${words} trauma` : ''}</div>
								{(log.story?.[k] ?? []).length > 0 && <div style={{ color: '#5c4a2c' }}>{log.story![k].map((c) => card(c)?.name ?? c).join(', ')}</div>}
							</div>
						</div>
					)
				})}
			</div>
			<div className="journey">
				{chapters(log).map((c) => (
					<div key={c.name}>
						<span className={'dot' + (c.good == null ? '' : c.good ? ' good' : ' bad')} />
						<span><b>{c.name}.</b> {c.text}</span>
					</div>
				))}
				<div>
					<span className={'dot' + (got.every(Boolean) ? ' good' : '')} />
					<span>
						<b>Memories recovered: {got.filter(Boolean).length} of 14.</b> {got.every(Boolean) ? 'Y’ha-nthlei was not the home of the Deep Ones. It was just one of many.' : `Still missing: ${got.flatMap((on, k) => (on ? [] : [`Flashback ${ROMAN[k]}`])).join(', ')}.`}
					</span>
				</div>
			</div>
			{!saved && <div style={{ marginTop: 8 }}>Could not save the campaign log in this browser.</div>}
			{buttons}
		</Parch>
	)
}
