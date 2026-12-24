// Children of Blood: the Epilogue as parchment pages (which ones: engine/cobepilogue.ts), then the whole campaign on one
// page, then the title screen. A log whose Epilogue has been read opens at that page.
import { useState, type ReactNode } from 'react'
import { CAMPAIGNS, card, GUIDE } from '../data/data'
import { cobChapters, cobEpilogueDone, cobEpiloguePages, cobOutcome } from '../engine/cobepilogue'
import { loadCobLog, saveCobLog, type CobLog } from '../store'
import { Moonlit } from './Blood'
import { Art, CROP, openZoom, strip } from './Card'
import { play } from './sound'
import { Parch } from './Table'

const VERDICT = {
	healed: ['The Blood Runs Clean', 'You won the campaign, and Arkham can breathe again.'],
	returned: ['Whispers in the Night', 'You won the campaign, but what you left under the plant is still feeding.'],
	fled: ['Nowhere Else to Run', 'You got out alive. So did the Children of Blood.'],
	lost: ['The City Feeds the Night', 'The campaign is lost.'],
} as const
const SUB = { intro_1: 'The road to Boston', intro_2: 'Arkham', intro_3: 'Arkham, then Boston', intro_4: 'Water Street, weeks later' } as const

export function BloodEpilogue({ onDone }: { onDone: () => void }) {
	const [log] = useState(loadCobLog)
	const read = !!log?.flags.includes('cob_epilogue')
	const pages = log ? [...(read ? [] : cobEpiloguePages(log)), 'summary' as const] : []
	const [page, setPage] = useState(0)
	const [saved, setSaved] = useState(true)
	const cur = pages[page]
	const go = (n: number) => {
		setPage(n)
		play('page')
		if (pages[n] === 'intro_4') play('chime', 0.5)
		if (pages[n] === 'summary' && log && !read) {
			const now = loadCobLog()
			setSaved(!!now && saveCobLog({ ...cobEpilogueDone(now), updated: Date.now() }))
			play('swell', 0.2)
		}
	}
	const buttons = (
		<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
			{page > 0 && <button className="btn" style={{ fontSize: 18 }} onClick={() => go(page - 1)}>‹ Back</button>}
			{log && page < pages.length - 1 ? (
				<button className="btn glow" style={{ fontSize: 19, minWidth: 170 }} onClick={() => go(page + 1)}>Continue</button>
			) : (
				<button className="btn glow" style={{ fontSize: 19, minWidth: 170 }} onClick={onDone}>Title screen</button>
			)}
		</div>
	)
	const dawn = !!log && cobOutcome(log) === 'healed'
	return (
		<div className={'cob-epilogue' + (dawn ? ' dawn' : '')} style={{ position: 'absolute', inset: 0 }}>
			<Moonlit />
			{dawn && <div className="cob-sunrise" aria-hidden />}
			<div className="overlay fade-in" key={cur} style={{ background: '#0004' }}>
				{!log || !cur ? (
					<Parch title="Epilogue">No campaign log was found in this browser.{buttons}</Parch>
				) : cur === 'summary' ? (
					<Summary log={log} saved={saved} buttons={buttons} />
				) : (
					<Parch title="Epilogue" sub={SUB[cur]} w={760}>
						<div className="story">{strip(GUIDE.cob_epilogue.story[cur].text).split('\n').map((p, k) => <p key={k} style={{ margin: '0 0 10px' }}>{p}</p>)}</div>
						{buttons}
					</Parch>
				)}
			</div>
		</div>
	)
}

function Summary({ log, saved, buttons }: { log: CobLog; saved: boolean; buttons: ReactNode }) {
	const [title, line] = VERDICT[cobOutcome(log)]
	return (
		<Parch title={title} sub={CAMPAIGNS.cob.name} w={900}>
			<div className="title" style={{ fontSize: 19 }}>{line}</div>
			<div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 26px', justifyContent: 'center', margin: '12px 0' }}>
				{log.investigators.map((code, k) => {
					const dead = log.flags.includes(`killed:${code}`)
					const t = log.trauma[k]
					const words = dead ? '' : [t.physical && `${t.physical} physical`, t.mental && `${t.mental} mental`].filter(Boolean).join(', ')
					return (
						<div key={code + k} style={{ display: 'flex', gap: 9, alignItems: 'center', textAlign: 'left', minWidth: 200, cursor: 'pointer' }} onClick={() => openZoom(code)}>
							<Art code={code} crop={CROP.portrait} style={{ width: 54, height: 62, borderRadius: 5, border: '2px solid #5c4a2c', flexShrink: 0, filter: dead ? 'grayscale(1) brightness(.6)' : undefined }} />
							<div style={{ fontSize: 15, lineHeight: 1.25 }}>
								<div className="title" style={{ fontSize: 17 }}>{card(code)?.name ?? code}</div>
								<div>{dead ? 'Killed' : 'Survived'}{words ? ` · ${words} trauma` : ''}</div>
								{log.story[k].length > 0 && <div style={{ color: '#5c4a2c' }}>{log.story[k].map((c) => card(c)?.name ?? c).join(', ')}</div>}
							</div>
						</div>
					)
				})}
			</div>
			<div className="journey">
				{cobChapters(log).map((c) => (
					<div key={c.name}>
						<span className={'dot' + (c.good ? ' good' : ' bad')} />
						<span><b>{c.name}.</b> {c.text}</span>
					</div>
				))}
				{log.flags.includes('earned_chosen_of_zburamoarte') && (
					<div>
						<span className="dot" />
						<span><b>Chosen of Zburamoarte.</b> Its blood is still in you. Decks in the other campaigns may take it now: look in the deck builder.</span>
					</div>
				)}
			</div>
			{!saved && <div style={{ marginTop: 8 }}>Could not save the campaign log in this browser.</div>}
			{buttons}
		</Parch>
	)
}
