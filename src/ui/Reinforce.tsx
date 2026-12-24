// Reinforcements: a player whose investigator was killed or driven insane picks a new investigator and deck (Hemlock
// Vale before Dawn of the Final Day, The Drowned City before any scenario). The new deck may be upgraded with half the
// old investigator's earned experience (rounded up).
import { useState } from 'react'
import { GUIDE, PCARDS } from '../data/data'
import { starterDeck } from '../data/decks'
import { weaknessPool } from '../engine/engine'
import { loadDecks, loadTicLog, lostIn, needsReinforcements, reinforce, reinforcementXp, saveTicLog, saveValeLog, ticReinforce, loadCobLog, saveCobLog, type CobLog, type RosterLog, type TicLog } from '../store'
import { Art, CROP, strip } from './Card'
import { Portrait, useInvestigators } from './Select'

const VALE_WORDS = {
	story: () => GUIDE.dawn_of_the_final_day?.story.reinforcements?.text,
	lost: 'killed in The Longest Night',
	done: 'The survey team is ready for the last day.',
	join: 'Join the survey ›',
	start: 'Dawn of the Final Day ›',
}
export type ReinforceWords = typeof VALE_WORDS

export function Reinforce<L extends RosterLog>({
	log,
	onBack,
	onStart,
	save = saveValeLog as unknown as (l: L) => void,
	words = VALE_WORDS,
	replace = reinforce,
	xpOf = reinforcementXp,
	onEdit,
}: {
	/** change the new deck before it is played */
	onEdit?: () => void
	log: L
	onBack: () => void
	onStart: () => void
	save?: (l: L) => void
	words?: ReinforceWords
	replace?: (log: L, k: number, code: string, deck: string[]) => L
	xpOf?: (log: L, k: number) => number
}) {
	const all = useInvestigators()
	const slots = needsReinforcements(log)
	const [cur, setCur] = useState(log)
	const [pick, setPick] = useState<string | null>(null)
	const [deckId, setDeckId] = useState<string>('starter')
	const k = needsReinforcements(cur)[0]
	const done = k == null
	const taken = new Set([...cur.investigators, ...lostIn(cur.flags ?? [])])
	// by name: another printing of someone lost or already playing is the same person
	const names = new Set([...taken].map((c) => PCARDS[c]?.name))
	const list = all.filter((c) => !names.has(c.name) && !c.parallelOf)
	const decks = pick ? loadDecks().filter((d) => d.inv === pick) : []
	const confirm = () => {
		if (k == null || !pick) return
		const inv = PCARDS[pick]
		const deck = deckId === 'starter' ? starterDeck(inv, weaknessPool()[Math.floor(Math.random() * weaknessPool().length)]) : (decks.find((d) => d.id === deckId)?.cards ?? starterDeck(inv, weaknessPool()[0]))
		const next = replace(cur, k, pick, deck)
		save(next)
		setCur(next)
		setPick(null)
		setDeckId('starter')
	}
	const story = words.story()
	return (
		<div className="v-select" style={{ position: 'absolute', inset: 0 }}>
			<div className="frame v-head" style={{ left: 8, top: 8, right: 8, height: 64, display: 'flex', alignItems: 'center', padding: '0 18px', gap: 16 }}>
				<div className="title gold" style={{ fontSize: 26 }}>
					Reinforcements
				</div>
				<div className="muted" style={{ fontSize: 14, lineHeight: 1.2 }}>{strip(story)}</div>
			</div>
			<div className="frame scroll v-pool" style={{ left: 8, top: 80, right: 330, bottom: 8, padding: 16 }}>
				{done ? (
					<div className="title gold" style={{ textAlign: 'center', marginTop: 60, fontSize: 22 }}>
						{words.done}
					</div>
				) : (
					<div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 12 }}>
						{list.map((c) => (
							<Portrait key={c.code} code={c.code} size={86} picked={pick === c.code} onTap={() => (setPick(c.code), setDeckId('starter'))} />
						))}
					</div>
				)}
			</div>
			<div className="frame v-party" style={{ right: 8, top: 80, width: 314, bottom: 8, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
				{slots.map((s) => {
					const old = log.investigators[s]
					const now = cur.investigators[s]
					return (
						<div key={s} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 6, border: '1px solid #2b2e2e', background: '#ffffff08' }}>
							<Art code={old} crop={CROP.portrait} style={{ width: 44, height: 50, borderRadius: 3, filter: 'grayscale(1) brightness(0.6)' }} />
							<div style={{ flex: 1, fontSize: 14, lineHeight: 1.2 }}>
								<div style={{ textDecoration: 'line-through' }}>{PCARDS[old]?.name}</div>
								{now !== old ? (
									<div className="gold">→ {PCARDS[now]?.name}</div>
								) : (
									<div className="muted">{(cur.flags ?? []).includes(`insane:${old}`) ? 'driven insane' : words.lost}</div>
								)}
								<div className="muted" style={{ fontSize: 12 }}>
									{xpOf(log, s) ? `${xpOf(log, s)} experience to upgrade the new deck` : 'The new deck starts with no experience'}
								</div>
							</div>
						</div>
					)
				})}
				{!done && (
					<>
						<div className="grp">NEW INVESTIGATOR</div>
						{pick ? (
							<div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
								<Art code={pick} crop={CROP.portrait} style={{ width: 52, height: 58, borderRadius: 3 }} />
								<div style={{ fontSize: 17 }}>{PCARDS[pick].name}</div>
							</div>
						) : (
							<div className="muted">Tap an investigator to take their place. Hold to read their card.</div>
						)}
						{pick && (
							<>
								<div className="grp">DECK</div>
								<div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
									<button className={'btn small' + (deckId === 'starter' ? ' on' : '')} onClick={() => setDeckId('starter')}>
										A ready-made starter deck
									</button>
									{decks.map((d) => (
										<button key={d.id} className={'btn small' + (deckId === d.id ? ' on' : '')} onClick={() => setDeckId(d.id)}>
											{d.name}
										</button>
									))}
								</div>
								{k != null && xpOf(log, k) > 0 && (
									<div className="muted" style={{ fontSize: 12 }}>
										Spending experience in the deck builder isn’t built yet: the experience is saved in your campaign log.
									</div>
								)}
							</>
						)}
					</>
				)}
				<div style={{ flex: 1 }} />
				{done && onEdit && (
					<button className="btn" onClick={onEdit}>
						Change the new deck
					</button>
				)}
				<div style={{ display: 'flex', gap: 8 }}>
					<button className="btn" onClick={onBack}>
						Back
					</button>
					{done ? (
						<button className="btn glow" style={{ flex: 1 }} onClick={onStart}>
							{words.start}
						</button>
					) : (
						<button className="btn glow" style={{ flex: 1 }} disabled={!pick} onClick={confirm}>
							{words.join}
						</button>
					)}
				</div>
			</div>
		</div>
	)
}

const TIC_WORDS: ReinforceWords = {
	story: () => 'Trauma has taken its toll. Choose a new investigator to carry on the case.',
	lost: 'killed',
	done: 'The investigation goes on.',
	join: 'Join the case ›',
	start: 'Carry on ›',
}

/** The Innsmouth Conspiracy: replace whoever was killed or driven insane before the campaign goes on. */
export function TicReinforce({ onBack, onStart, onEdit }: { onBack: () => void; onStart: () => void; onEdit?: () => void }) {
	// the log as it was when the screen opened: it keeps the list of who was lost while they are replaced
	const [log] = useState<TicLog | null>(loadTicLog)
	if (!log) return null
	return (
		<div className="tic-reinforce" style={{ position: 'absolute', inset: 0, zIndex: 60, background: 'radial-gradient(120% 100% at 50% 0%, #12211d, #050908)' }}>
			<Reinforce log={log} onBack={onBack} onStart={onStart} save={saveTicLog} words={TIC_WORDS} replace={ticReinforce} xpOf={() => 0} onEdit={onEdit} />
		</div>
	)
}

/** Children of Blood: the same, by the standard rules (its guide says nothing about it): no trauma, experience or story cards. */
export function CobReinforce({ onBack, onStart, onEdit }: { onBack: () => void; onStart: () => void; onEdit?: () => void }) {
	const [log] = useState<CobLog | null>(loadCobLog)
	if (!log) return null
	return (
		<div className="tic-reinforce" style={{ position: 'absolute', inset: 0, zIndex: 60, background: 'radial-gradient(120% 100% at 50% 0%, #2a1012, #080304)' }}>
			<Reinforce log={log} onBack={onBack} onStart={onStart} save={saveCobLog} words={{ ...TIC_WORDS, story: () => 'The hunt has taken its toll. Choose a new investigator to carry on the case.' }} replace={ticReinforce} xpOf={() => 0} onEdit={onEdit} />
		</div>
	)
}
