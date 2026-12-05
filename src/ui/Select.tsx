import { useMemo, useState } from 'react'
import { CLASSES, GUIDE, INVESTIGATORS, PCARDS, type Cls } from '../data/data'
import type { Difficulty } from '../engine/types'
import { deckById, deleteDeck, type Party } from '../store'
import { Art, CROP, openZoom, usePress } from './Card'
import { ClassIcon } from './icons'

export function Home({
	canContinue,
	continueLabel,
	onContinue,
	onNewCampaign,
	onScenario,
}: {
	canContinue: boolean
	continueLabel?: string
	onContinue: () => void
	onNewCampaign: () => void
	onScenario: (id: string) => void
}) {
	const [pick, setPick] = useState(false)
	return (
		<div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
			<Art code="07042" crop={CROP.agenda} style={{ position: 'absolute', inset: 0, opacity: 0.35 }} />
			<div className="frame fade-in" style={{ position: 'relative', width: pick ? 720 : 560, padding: '30px 40px', textAlign: 'center' }}>
				<div className="title" style={{ fontSize: 22, color: 'var(--muted)', letterSpacing: 2 }}>
					Arkham Horror · The Card Game
				</div>
				<div className="title gold" style={{ fontSize: 44, margin: '8px 0 2px' }}>
					The Innsmouth Conspiracy
				</div>
				<div className="flourish" />
				{!pick ? (
					<>
						<div className="muted" style={{ fontSize: 18, margin: '6px 0 20px' }}>
							The full campaign: eight scenarios, interludes and the epilogue
						</div>
						<div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
							{canContinue && (
								<button className="btn glow" style={{ width: 300, fontSize: 21 }} onClick={onContinue}>
									{continueLabel ?? 'Continue'}
								</button>
							)}
							<button className="btn" style={{ width: 300, fontSize: 21 }} onClick={() => (!canContinue || confirm('Start a new campaign? The one in progress will be replaced.')) && onNewCampaign()}>
								{canContinue ? 'New campaign' : 'Begin the campaign'}
							</button>
							<button className="btn" style={{ width: 300, fontSize: 18 }} onClick={() => setPick(true)}>
								Play a single scenario
							</button>
						</div>
					</>
				) : (
					<>
						<div className="muted" style={{ fontSize: 16, margin: '6px 0 14px' }}>
							A single scenario uses a fresh campaign log (nothing remembered from earlier scenarios).
						</div>
						<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
							{SCENARIOS.map(([id, art]) => (
								<div key={id} onClick={() => onScenario(id)} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, border: '1.5px solid var(--gold-dim)', borderRadius: 4, padding: 6, textAlign: 'left' }}>
									<Art code={art} crop={CROP.agenda} style={{ width: 74, height: 50, borderRadius: 3, flex: 'none' }} />
									<div style={{ lineHeight: 1.15 }}>
										<div className="muted" style={{ fontSize: 13 }}>{GUIDE[id].header}</div>
										<div className="title" style={{ fontSize: 18 }}>{GUIDE[id].name}</div>
									</div>
								</div>
							))}
						</div>
						<button className="btn small" style={{ marginTop: 14 }} onClick={() => setPick(false)}>
							Back
						</button>
					</>
				)}
				<div className="muted" style={{ fontSize: 13, marginTop: 20 }}>
					Unofficial fan table. Card pictures load from ArkhamDB.
				</div>
			</div>
		</div>
	)
}
const SCENARIOS: [string, string][] = [
	['the_pit_of_despair', '07042'],
	['the_vanishing_of_elina_harper', '07057'],
	['in_too_deep', '07124'],
	['devil_reef', '07166'],
	['horror_in_high_gear', '07201'],
	['a_light_in_the_fog', '07232'],
	['the_lair_of_dagon', '07279'],
	['into_the_maelstrom', '07313'],
]

const DIFFS: Difficulty[] = ['easy', 'standard', 'hard', 'expert']

/** One investigator per name (newest printing); parallel versions are listed separately. */
function useInvestigators() {
	return useMemo(() => {
		const seen = new Map<string, (typeof INVESTIGATORS)[number]>()
		for (const c of INVESTIGATORS) {
			const key = c.name + (c.parallelOf ? ' (parallel)' : '')
			const prev = seen.get(key)
			if (!prev || (c.date ?? '') > (prev.date ?? '')) seen.set(key, c)
		}
		return [...seen.values()].sort((a, b) => CLASSES.indexOf(a.cls) - CLASSES.indexOf(b.cls) || a.name.localeCompare(b.name))
	}, [])
}

function Portrait({ code, size = 96, picked, onTap }: { code: string; size?: number; picked?: boolean; onTap: () => void }) {
	const press = usePress(onTap, () => openZoom(code))
	const c = PCARDS[code]
	return (
		<div {...press} style={{ cursor: 'pointer', textAlign: 'center', width: size }}>
			<Art
				code={code}
				crop={CROP.portrait}
				style={{
					width: size,
					height: size * 1.12,
					borderRadius: 4,
					border: `2px solid ${picked ? '#e8cf8f' : '#3d3a33'}`,
					boxShadow: picked ? '0 0 16px #e8cf8f99' : '0 3px 10px #000a',
				}}
			/>
			<div style={{ fontSize: 13, lineHeight: 1.1, marginTop: 3 }}>{c.name}</div>
			{c.parallelOf && <div style={{ fontSize: 11, color: 'var(--muted)' }}>parallel</div>}
		</div>
	)
}

export function InvSelect({ party, setParty, onBack, onBuild }: { party: Party; setParty: (p: Party) => void; onBack: () => void; onBuild: (i: number) => void }) {
	const all = useInvestigators()
	const [cls, setCls] = useState<Cls | 'all'>('all')
	const [q, setQ] = useState('')
	const [deleteError, setDeleteError] = useState('')
	const list = all.filter((c) => (cls === 'all' || c.cls === cls) && (!q || c.name.toLowerCase().includes(q.toLowerCase())))
	const removeInvestigator = (index: number, deletedDeck?: string) => {
		const members = party.members
			.filter((_, i) => i !== index)
			.map((m) => (m.deck === deletedDeck ? { ...m, deck: null } : m))
		const lead = party.lead === index ? 0 : party.lead - Number(index < party.lead)
		setParty({ ...party, members, lead })
	}
	const toggle = (code: string) => {
		const has = party.members.findIndex((m) => m.code === code)
		if (has >= 0) removeInvestigator(has)
		else if (party.members.length < 4) setParty({ ...party, members: [...party.members, { code, deck: null }] })
	}
	const deleteAssignedDeck = (index: number, id: string) => {
		if (!deleteDeck(id)) {
			setDeleteError('Could not delete the deck. Try again.')
			return
		}
		setDeleteError('')
		removeInvestigator(index, id)
	}
	return (
		<div style={{ position: 'absolute', inset: 0 }}>
			<div className="frame" style={{ left: 8, top: 8, right: 8, height: 56, display: 'flex', alignItems: 'center', padding: '0 18px', gap: 16 }}>
				<div className="title gold" style={{ fontSize: 26 }}>
					Investigator Selection
				</div>
				<div className="muted">The Innsmouth Conspiracy · up to 4 investigators on this device</div>
				<div style={{ flex: 1 }} />
				<input className="search" style={{ width: 220 }} placeholder="Search investigators…" value={q} onChange={(e) => setQ(e.target.value)} />
			</div>
			<div className="frame" style={{ left: 8, top: 72, width: 70, bottom: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, paddingTop: 18 }}>
				<button className={'btn small ' + (cls === 'all' ? 'on' : '')} onClick={() => setCls('all')}>
					All
				</button>
				{CLASSES.map((c) => (
					<button key={c} className={'btn sq ' + (cls === c ? 'on' : '')} style={{ width: 46, height: 46 }} onClick={() => setCls(c)} title={c}>
						<ClassIcon cls={c} size={32} />
					</button>
				))}
			</div>
			<div className="frame scroll" style={{ left: 86, top: 72, right: 330, bottom: 8, padding: 16 }}>
				<div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 14 }}>
					{list.map((c) => (
						<Portrait key={c.code} code={c.code} picked={party.members.some((m) => m.code === c.code)} onTap={() => toggle(c.code)} />
					))}
				</div>
			</div>
			<div className="frame" style={{ right: 8, top: 72, width: 314, bottom: 8, padding: '16px 18px', display: 'flex', flexDirection: 'column' }}>
				<div className="title gold" style={{ fontSize: 20, textAlign: 'center' }}>
					Your Investigators
				</div>
				<div className="flourish" />
				{deleteError && <div role="alert">{deleteError}</div>}
				<div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
					{!party.members.length && <div className="muted" style={{ textAlign: 'center', marginTop: 30 }}>Tap an investigator to add them. Hold to read their card.</div>}
					{party.members.map((m, i) => {
						const deck = deckById(m.deck)
						return (
							<div key={m.code} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 6, border: '1px solid #2b2e2e', background: '#ffffff08' }}>
								<Art code={m.code} crop={CROP.portrait} style={{ width: 48, height: 54, borderRadius: 3 }} />
								<div style={{ flex: 1, minWidth: 0 }}>
									<div style={{ fontSize: 17 }}>{PCARDS[m.code].name}</div>
									<div style={{ fontSize: 13 }} className={party.lead === i ? 'gold' : 'muted'}>
										{party.lead === i ? 'Lead investigator' : <span style={{ cursor: 'pointer' }} onClick={() => setParty({ ...party, lead: i })}>Make lead</span>}
									</div>
									<div className="muted" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={deck?.name}>{deck?.name ?? 'No deck selected'}</div>
								</div>
								<div style={{ display: 'grid', gap: 4 }}>
									<button className="btn small" onClick={() => onBuild(i)}>
										Deck
									</button>
									<button className="btn small" style={{ fontSize: 13 }} aria-label={`Remove ${PCARDS[m.code].name} from party`} onClick={() => removeInvestigator(i)}>
										Remove
									</button>
									{deck && (
										<button
											className="btn small"
											style={{ fontSize: 13, whiteSpace: 'nowrap' }}
											aria-label={`Delete deck for ${PCARDS[m.code].name}`}
											onClick={() => deleteAssignedDeck(i, deck.id)}
										>
											Delete deck
										</button>
									)}
								</div>
							</div>
						)
					})}
				</div>
				<div className="grp">DIFFICULTY</div>
				<div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
					{DIFFS.map((d) => (
						<button key={d} className={'btn small ' + (party.difficulty === d ? 'on' : '')} style={{ flex: 1, padding: '4px 2px' }} onClick={() => setParty({ ...party, difficulty: d })}>
							{d[0].toUpperCase() + d.slice(1)}
						</button>
					))}
				</div>
				<div style={{ display: 'flex', gap: 8 }}>
					<button className="btn" onClick={onBack}>
						Back
					</button>
					<button className="btn glow" style={{ flex: 1 }} disabled={!party.members.length} onClick={() => onBuild(0)}>
						Build Decks ›
					</button>
				</div>
			</div>
		</div>
	)
}
