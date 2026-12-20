import { useState } from 'react'
import { CAMPAIGNS, GUIDE, INVESTIGATORS, TDC, TDC_CHAPTERS } from '../data/data'
import { strip } from './Card'

/** The Drowned City isn't playable yet (DROWNED-TODO.md): its home-screen card opens this campaign guide instead. The
 * prologue, then every chapter in the guide's order; tap one to read how it opens. */
export function DrownedGuide({ onClose }: { onClose: () => void }) {
	const [open, setOpen] = useState('')
	const newcomers = [...new Set(INVESTIGATORS.filter((c) => c.pack === 'tdcp').map((c) => c.name))]
	return (
		<div className="overlay" style={{ zIndex: 60 }} onClick={onClose}>
			<div className="parch pop" style={{ width: 760, maxHeight: 640, display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
				<div className="head">
					<span className="stars" style={{ left: 14 }}>
						✶ ✶
					</span>
					<span className="stars" style={{ right: 14 }}>
						✶ ✶
					</span>
					<h2 style={{ fontSize: 26 }}>{CAMPAIGNS.tdc.name}</h2>
					<h3>Campaign guide · coming to the table soon</h3>
				</div>
				<div className="body scroll" style={{ overflowY: 'auto' }}>
					<div className="story" style={{ whiteSpace: 'pre-line', fontStyle: 'italic' }}>
						{strip(TDC.prologue)}
					</div>
					<b className="title" style={{ display: 'block', fontSize: 19, margin: '14px 0 4px' }}>
						The campaign
					</b>
					{TDC_CHAPTERS.map((id) => {
						const s = GUIDE[id]
						const intro = s.story.intro?.text ?? s.story.intro_1?.text ?? Object.values(s.story)[0]?.text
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
