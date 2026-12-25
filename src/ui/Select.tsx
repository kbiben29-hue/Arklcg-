import { useMemo, useState } from 'react'
import { CAMPAIGNS, CLASSES, GUIDE, INVESTIGATORS, PCARDS, type CampaignId, type Cls } from '../data/data'
import type { Difficulty } from '../engine/types'
import { cobEnded, deckById, deleteDeck, needsReinforcements, type CobLog, type Party, type TdcLog } from '../store'
import { Art, CROP, openZoom, usePress } from './Card'
import { ClassIcon } from './icons'
import { CampaignGuide } from './Drowned'

export function Home({
	canContinue,
	continueName,
	onContinue,
	onNew,
	onSurvey,
	onEvening,
	onHollow,
	onDawn,
	onHouse,
	onSecond,
	onNight,
	onFinal,
	onHeath,
	onFinalEvening,
	onFate,
	onElina,
	onSyzygy,
	onDeep,
	onReef,
	onGear,
	onLight,
	onLair,
	onTruths,
	onMael,
	onEpilogue,
	onTicSummary,
	onBeneath,
	onUpgrade,
	drowned,
	blood,
	onFriend,
	friendHere,
}: {
	/** play with a friend on another device; friendHere: the invitation is open */
	onFriend?: () => void
	friendHere?: string
	canContinue: boolean
	continueName?: string
	onContinue: () => void
	onNew: (c: CampaignId) => void
	/** The Feast of Hemlock Vale: start the survey chosen at the end of the prelude */
	onSurvey?: () => void
	/** The Feast of Hemlock Vale: Prelude, The First Evening (after Written in Rock) */
	onEvening?: () => void
	/** The Feast of Hemlock Vale: Night 1, The Twisted Hollow (after The First Evening) */
	onHollow?: () => void
	/** The Feast of Hemlock Vale: Day 2 prelude, Dawn of the Second Day (after The Twisted Hollow) */
	onDawn?: () => void
	/** The Feast of Hemlock Vale: the Day 2 survey Hemlock House (picked at the end of Dawn of the Second Day) */
	onHouse?: () => void
	/** The Feast of Hemlock Vale: Prelude, The Second Evening (after the Day 2 survey) */
	onSecond?: () => void
	/** The Feast of Hemlock Vale: Night 2, The Longest Night (after The Second Evening) */
	onNight?: () => void
	/** The Feast of Hemlock Vale: Day 3 prelude, Dawn of the Final Day (after The Longest Night) */
	onFinal?: () => void
	/** The Feast of Hemlock Vale: the Day 3 survey The Silent Heath (picked at the end of Dawn of the Final Day) */
	onHeath?: () => void
	onFinalEvening?: () => void
	onFate?: () => void
	/** The Innsmouth Conspiracy: Scenario II, The Vanishing of Elina Harper (after The Pit of Despair) */
	onElina?: () => void
	/** Interlude II, The Syzygy */
	onSyzygy?: () => void
	/** Scenario III, In Too Deep */
	onDeep?: () => void
	onReef?: () => void
	onGear?: () => void
	onLight?: () => void
	onLair?: () => void
	onTruths?: () => void
	onMael?: () => void
	/** The Epilogue of The Innsmouth Conspiracy, and the summary of a campaign that is over */
	onEpilogue?: () => void
	onTicSummary?: () => void
	/** Interlude III, Beneath the Waves */
	onBeneath?: () => void
	/** The Innsmouth Conspiracy: experience waiting to be spent (or a new investigator's deck to change) */
	onUpgrade?: { xp: number; open: () => void }
	/** The Drowned City campaign in progress: carry on (Prologue, reinforcements, the log) or read the log */
	drowned?: { log: TdcLog; onContinue: () => void; onLog: () => void }
	/** Children of Blood, the same: carry on, read the log, spend experience */
	blood?: { log: CobLog; onContinue: () => void; onLog: () => void; onUpgrade?: () => void }
}) {
	const [guide, setGuide] = useState<'tdc' | 'cob' | null>(null)
	const [restart, setRestart] = useState<'tdc' | 'cob' | null>(null)
	const open: Partial<Record<CampaignId, { step: string; label: string; onContinue: () => void; onLog: () => void; onUpgrade?: () => void }>> = {}
	if (blood) open.cob = { ...blood, step: blood.log.step, label: !cobEnded(blood.log) && needsReinforcements(blood.log).length ? 'Reinforcements' : blood.log.step === 'cob_prologue' ? 'Read the Prologue' : blood.log.step === 'river_of_blood' ? 'River of Blood' : blood.log.step === 'new_horizons' ? 'New Horizons' : blood.log.step === 'friends_in_low_places' ? 'Friends in Low Places' : blood.log.step === 'blood_money' ? 'Blood Money' : blood.log.flags.includes('cob_epilogue') ? 'How it ended' : 'Read the Epilogue' }
	const tdcLog = drowned?.log
	const tdcLabel: string = !tdcLog ? '' : needsReinforcements(tdcLog).length ? 'Reinforcements' : tdcLog.step === 'tdc_prologue' ? 'Continue the Prologue' : tdcLog.step === 'one_last_job' ? 'One Last Job' : tdcLog.step === 'an_offer_you_cant_refuse' ? 'Interlude I' : 'Campaign log'
	return (
		<div className="v-home" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
			<Art code="07042" crop={CROP.agenda} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '50%', opacity: 0.35 }} />
			<Art code={CAMPAIGNS.fhv.art} crop={CROP.location} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '50%', opacity: 0.35 }} />
			<div className="frame fade-in" style={{ position: 'relative', width: 1210, maxWidth: 'calc(100% - 24px)', padding: '28px 34px', textAlign: 'center' }}>
				<div className="title" style={{ fontSize: 22, color: 'var(--muted)', letterSpacing: 2 }}>
					Arkham Horror · The Card Game
				</div>
				<div className="flourish" />
				{canContinue && (
					<button className="btn glow" style={{ width: 340, fontSize: 21, margin: '8px 0 4px' }} onClick={onContinue}>
						Continue{continueName ? ` · ${continueName}` : ''}
					</button>
				)}
				{onSyzygy && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onSyzygy}>
						Innsmouth · Interlude II: The Syzygy
					</button>
				)}
				{onDeep && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onDeep}>
						Innsmouth · Scenario III: In Too Deep
					</button>
				)}
				{onReef && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onReef}>
						Innsmouth · Scenario IV: Devil Reef
					</button>
				)}
				{onGear && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onGear}>
						Innsmouth · Scenario V: Horror in High Gear
					</button>
				)}
				{onLight && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onLight}>
						Innsmouth · Scenario VI: A Light in the Fog
					</button>
				)}
				{onLair && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onLair}>
						Innsmouth · Scenario VII: The Lair of Dagon
					</button>
				)}
				{onTruths && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onTruths}>
						Innsmouth · Interlude IV: Hidden Truths
					</button>
				)}
				{onMael && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onMael}>
						Innsmouth · Scenario VIII: Into the Maelstrom
					</button>
				)}
				{onEpilogue && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onEpilogue}>
						Innsmouth · Epilogue
					</button>
				)}
				{onBeneath && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onBeneath}>
						Innsmouth · Interlude III: Beneath the Waves
					</button>
				)}
				{onElina && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onElina}>
						Innsmouth · Scenario II: The Vanishing of Elina Harper
					</button>
				)}
				{onUpgrade && (
					<div>
						<button className="btn" style={{ width: 420, fontSize: 17, margin: '4px 0' }} onClick={onUpgrade.open}>
							Innsmouth · Upgrade decks{onUpgrade.xp ? ` · ${onUpgrade.xp} experience to spend` : ''}
						</button>
					</div>
				)}
				{onSurvey && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onSurvey}>
						Hemlock Vale · Day One: Written in Rock
					</button>
				)}
				{onEvening && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onEvening}>
						Hemlock Vale · Prelude: The First Evening
					</button>
				)}
				{onHollow && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onHollow}>
						Hemlock Vale · Night One: The Twisted Hollow
					</button>
				)}
				{onDawn && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onDawn}>
						Hemlock Vale · Prelude: Dawn of the Second Day
					</button>
				)}
				{onHouse && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onHouse}>
						Hemlock Vale · Day Two: Hemlock House
					</button>
				)}
				{onSecond && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onSecond}>
						Hemlock Vale · Prelude: The Second Evening
					</button>
				)}
				{onNight && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onNight}>
						Hemlock Vale · Night Two: The Longest Night
					</button>
				)}
				{onFinal && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onFinal}>
						Hemlock Vale · Prelude: Dawn of the Final Day
					</button>
				)}
				{onFinalEvening && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onFinalEvening}>
						Hemlock Vale · Prelude: The Final Evening
					</button>
				)}
				{onFate && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onFate}>
						Fate of the Vale →
					</button>
				)}
				{onHeath && (
					<button className="btn glow" style={{ width: 420, fontSize: 19, margin: '4px 0' }} onClick={onHeath}>
						Hemlock Vale · Day Three: The Silent Heath
					</button>
				)}
				<div className="v-campaigns" style={{ display: 'flex', gap: 18, justifyContent: 'center', marginTop: 14 }}>
					{(['tic', 'fhv', 'ttn', 'tdc', 'cob'] as CampaignId[]).map((id) => {
						const c = CAMPAIGNS[id]
						const first = GUIDE[c.first]
						return (
							<div key={id} className="campaign-pick" onClick={() => (c.soon ? setGuide(id === 'cob' ? 'cob' : 'tdc') : id === 'tdc' && drowned ? drowned.onContinue() : open[id] ? open[id].onContinue() : onNew(id))} style={{ cursor: 'pointer', width: 214 }}>
								<Art code={c.art} crop={id === 'tic' ? CROP.agenda : CROP.location} style={{ width: 214, height: 112, borderRadius: 4, border: '2px solid var(--gold-dim)', boxShadow: '0 4px 16px #000a' }} />
								<div className="title gold" style={{ fontSize: 18, marginTop: 6, lineHeight: 1.1, whiteSpace: 'nowrap' }}>
									{c.name}
								</div>
								<div className="muted" style={{ fontSize: 14, margin: '2px 0 8px' }}>
									{c.soon ? 'Campaign guide · coming soon' : c.standalone ? 'Side story · a standalone scenario' : id === 'tdc' && tdcLog ? tdcLog.step === 'campaign_ended' ? 'The campaign is lost' : `Next: ${GUIDE[tdcLog.step]?.name ?? first.name}` : open[id] ? `Next: ${GUIDE[open[id].step]?.name ?? first.name}` : first.header ? `${first.header}: ${first.name}` : first.name}
								</div>
								<button className={'btn' + ((id === 'tdc' && tdcLog) || open[id] ? ' glow' : '')} style={{ width: 206, fontSize: 17 }}>
									{c.soon ? 'Read the guide' : c.standalone ? 'Play this side story' : id === 'tdc' && tdcLog ? tdcLabel : open[id] ? open[id].label : 'Begin this campaign'}
								</button>
								{id === 'tic' && onTicSummary && (
									<div className="v-links" style={{ marginTop: 6, fontSize: 14 }} onClick={(e) => e.stopPropagation()}>
										<span role="button" className="link" onClick={onTicSummary}>
											Your last campaign
										</span>
									</div>
								)}
								{id === 'cob' && (
									<div className="v-links" style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 14px', justifyContent: 'center', marginTop: 6, fontSize: 14 }} onClick={(e) => e.stopPropagation()}>
										<span role="button" className="link" onClick={() => setGuide('cob')}>
											Campaign guide
										</span>
										{blood && open.cob!.label !== 'Campaign log' && (
											<span role="button" className="link" onClick={blood.onLog}>
												Log
											</span>
										)}
										{blood?.onUpgrade && (
											<span role="button" className="link" onClick={blood.onUpgrade}>
												Upgrade decks
											</span>
										)}
										{blood && (
											<span role="button" className="link" onClick={() => (restart === 'cob' ? (setRestart(null), onNew('cob')) : setRestart('cob'))}>
												{restart === 'cob' ? 'Tap again: a new campaign' : 'New campaign'}
											</span>
										)}
									</div>
								)}
								{id === 'tdc' && (
									<div className="v-links" style={{ display: 'flex', gap: 14, justifyContent: 'center', marginTop: 6, fontSize: 14 }} onClick={(e) => e.stopPropagation()}>
										<span role="button" className="link" onClick={() => setGuide('tdc')}>
											Campaign guide
										</span>
										{tdcLog && tdcLabel !== 'Campaign log' && (
											<span role="button" className="link" onClick={drowned!.onLog}>
												Log
											</span>
										)}
										{tdcLog && (
											<span role="button" className="link" onClick={() => (restart === 'tdc' ? (setRestart(null), onNew('tdc')) : setRestart('tdc'))}>
												{restart === 'tdc' ? 'Tap again: a new campaign' : 'New campaign'}
											</span>
										)}
									</div>
								)}
							</div>
						)
					})}
				</div>
				{onFriend && (
					<button className={'btn' + (friendHere ? ' glow' : '')} style={{ width: 340, fontSize: 18, marginTop: 14 }} onClick={onFriend}>
						{friendHere === 'connected' ? 'Your friend is here' : friendHere ? 'Waiting for your friend' : 'Play with a friend'}
					</button>
				)}
				<div className="muted" style={{ fontSize: 13, marginTop: onFriend ? 10 : 24 }}>
					Unofficial fan table. Card pictures load from ArkhamDB and arkham.build.
				</div>
			</div>
			{guide && <CampaignGuide campaign={guide} onClose={() => setGuide(null)} />}
		</div>
	)
}

const DIFFS: Difficulty[] = ['easy', 'standard', 'hard', 'expert']

/** One investigator per name (newest printing); parallel versions are listed separately. */
export function useInvestigators() {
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

export function Portrait({ code, size = 96, picked, onTap }: { code: string; size?: number; picked?: boolean; onTap: () => void }) {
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

export function InvSelect({ party, setParty, onBack, onBuild, onFriend, note }: { onFriend?: () => void; note?: string; party: Party; setParty: (p: Party) => void; onBack: () => void; onBuild: (i: number) => void }) {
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
		<div className="v-select" style={{ position: 'absolute', inset: 0 }}>
			<div className="frame v-head" style={{ left: 8, top: 8, right: 8, height: 56, display: 'flex', alignItems: 'center', padding: '0 18px', gap: 16 }}>
				<div className="title gold" style={{ fontSize: 26 }}>
					Investigator Selection
				</div>
				<div className="muted">{note ?? `${CAMPAIGNS[party.campaign ?? 'tic'].name} · up to 4 investigators`}</div>
				<div style={{ flex: 1 }} />
				{onFriend && (
					<button className="btn small" style={{ whiteSpace: 'nowrap' }} onClick={onFriend}>
						Play with a friend
					</button>
				)}
				<input className="search" style={{ width: 220 }} placeholder="Search investigators…" value={q} onChange={(e) => setQ(e.target.value)} />
			</div>
			<div className="frame v-classes" style={{ left: 8, top: 72, width: 70, bottom: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, paddingTop: 18 }}>
				<button className={'btn small ' + (cls === 'all' ? 'on' : '')} onClick={() => setCls('all')}>
					All
				</button>
				{CLASSES.map((c) => (
					<button key={c} className={'btn sq ' + (cls === c ? 'on' : '')} style={{ width: 46, height: 46 }} onClick={() => setCls(c)} title={c}>
						<ClassIcon cls={c} size={32} />
					</button>
				))}
			</div>
			<div className="frame scroll v-pool" style={{ left: 86, top: 72, right: 330, bottom: 8, padding: 16 }}>
				<div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 14 }}>
					{list.map((c) => (
						<Portrait key={c.code} code={c.code} picked={party.members.some((m) => m.code === c.code)} onTap={() => toggle(c.code)} />
					))}
				</div>
			</div>
			<div className="frame v-party" style={{ right: 8, top: 72, width: 314, bottom: 8, padding: '16px 18px', display: 'flex', flexDirection: 'column' }}>
				<div className="title gold" style={{ fontSize: 20, textAlign: 'center' }}>
					Your Investigators
				</div>
				<div className="flourish" />
				{deleteError && <div role="alert">{deleteError}</div>}
				<div className="v-members" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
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
									<div className="muted" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={deck?.name}>{m.friend ? "Your friend's" : deck?.name ?? 'No deck selected'}</div>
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
				{!note && (
					<>
						<div className="grp">DIFFICULTY</div>
						<div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
							{DIFFS.map((d) => (
								<button key={d} className={'btn small ' + (party.difficulty === d ? 'on' : '')} style={{ flex: 1, padding: '4px 2px' }} onClick={() => setParty({ ...party, difficulty: d })}>
									{d[0].toUpperCase() + d.slice(1)}
								</button>
							))}
						</div>
					</>
				)}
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
