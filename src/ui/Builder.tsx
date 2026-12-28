import { useEffect, useMemo, useState } from 'react'
import { CLASSES, PCARDS, requirements, type PCard } from '../data/data'
import { allowedBy, check, isDirective, isDiscipline, pool, starterDeck, type Deck } from '../data/decks'
import { weaknessPool } from '../engine/engine'
import { deckById, loadDecks, loadHistory, loadRewards, pushHistory, saveDeck, uid, type Party } from '../store'
import { Art, CardView, CROP, openZoom, usePress } from './Card'
import { ClassIcon } from './icons'
import { useStage } from './Stage'

const TABS = ['All', 'Hand', 'Ally', 'General', 'Events', 'Skills', 'Weaknesses'] as const
type Tab = (typeof TABS)[number]
const PER_PAGE = 8
const PER_PAGE_VERTICAL = 4
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

function tabOf(c: PCard, required: boolean): Tab[] {
	const out: Tab[] = ['All']
	if (c.subtype || (required && c.subtype)) return ['All', 'Weaknesses']
	const slot = (c.slot ?? '').toLowerCase()
	if (c.type === 'asset') {
		if (slot.includes('hand')) out.push('Hand')
		else if (slot.includes('ally')) out.push('Ally')
		else out.push('General')
	}
	if (c.type === 'event') out.push('Events')
	if (c.type === 'skill') out.push('Skills')
	return out
}

function Row({ c, n, onTap, dim }: { c: PCard; n?: number; onTap: () => void; dim?: boolean }) {
	const press = usePress(onTap, () => openZoom(c.code))
	return (
		<div className={'pool-row' + (dim ? ' no' : '')} {...press}>
			<ClassIcon cls={c.cls} size={26} />
			<div style={{ flex: 1 }}>
				<div className="nm">
					<span className="gold">{c.cost != null ? `[${c.cost}] ` : c.type === 'skill' ? '' : '[–] '}</span>
					{c.name}
					{c.permanent && /^(Discipline|Directive)$/.test(c.name) && c.sub ? `: ${c.sub}` : ''}
					{n ? <span className="gold"> ×{n}</span> : null}
				</div>
				<div className="sub">
					{cap(c.cls)}
					{c.cls2 ? '/' + cap(c.cls2) : ''} · Level {c.xp ?? 0}
				</div>
			</div>
		</div>
	)
}

export function Builder({
	party,
	setParty,
	editing,
	setEditing,
	onBack,
	onStart,
	onDeleteDeck,
	startLabel,
}: {
	startLabel?: string
	party: Party
	setParty: (p: Party) => void
	editing: number
	setEditing: (i: number) => void
	onBack: () => void
	onStart: () => void
	onDeleteDeck: (deck: Deck) => void
}) {
	const member = party.members[editing]
	const inv = PCARDS[member.code]
	const [editedDeck, setDeck] = useState<Deck | null>(null)
	const deck = editedDeck?.id === member.deck ? editedDeck : deckById(member.deck)
	const cards = useMemo(() => deck?.cards ?? [], [deck])
	const req = requirements(inv)
	const reqCodes = useMemo(() => new Set(req.cards.flat()), [inv.code])
	const ck = check(inv, cards)
	const [classes, setClasses] = useState<string[]>([])
	const [levels, setLevels] = useState<number[]>([])
	const [costs, setCosts] = useState<number[]>([])
	const [q, setQ] = useState('')
	const [dq, setDq] = useState('')
	const [tab, setTab] = useState<Tab>('All')
	const [page, setPage] = useState(0)
	const [focusDeck, setFocusDeck] = useState(false)
	const [modal, setModal] = useState<null | 'stats' | 'load' | 'history' | 'errors'>(null)
	useEffect(() => {
		if (!modal) return
		const dismiss = (event: KeyboardEvent) => {
			if (event.key === 'Escape') setModal(null)
		}
		window.addEventListener('keydown', dismiss)
		return () => window.removeEventListener('keydown', dismiss)
	}, [modal])
	const [importText, setImportText] = useState('')
	const [importMsg, setImportMsg] = useState('')

	const savedDecks = modal === 'load' ? loadDecks().filter((d) => PCARDS[d.inv]?.code === inv.code) : []
	const selectDeck = (d: Deck) => {
		setParty({ ...party, members: party.members.map((m, i) => (i === editing ? { ...m, deck: d.id } : m)) })
		setDeck(d)
		setModal(null)
	}
	const newStarterDeck = () => {
		const weaknesses = weaknessPool()
		const d: Deck = {
			id: uid(),
			name: `${inv.name} starter deck`,
			inv: inv.code,
			cards: starterDeck(inv, weaknesses[Math.floor(Math.random() * weaknesses.length)]),
			updated: Date.now(),
		}
		return saveDeck(d) ? d : null
	}
	const update = (nextCards: string[]) => {
		if (!deck) return
		pushHistory(deck.id, cards)
		const d = { ...deck, cards: nextCards, updated: Date.now() }
		setDeck(d)
		saveDeck(d)
	}
	const counts = useMemo(() => {
		const m = new Map<string, number>()
		for (const c of cards) m.set(c, (m.get(c) ?? 0) + 1)
		return m
	}, [cards])
	const byName = (c: PCard) => isDiscipline(inv, c.code) ? (counts.get(c.code) ?? 0) : isDirective(inv, c.code) ? (cards.filter((x) => isDirective(inv, x)).length >= 3 ? 9 : (counts.get(c.code) ?? 0)) : cards.filter((x) => PCARDS[x]?.name === c.name && (PCARDS[x]?.xp ?? 0) === (c.xp ?? 0)).length

	const allPool = useMemo(() => pool(inv, {}, loadRewards(party.campaign)), [inv.code, party.campaign])
	const shown = allPool
		.filter((c) => !classes.length || classes.includes(c.cls) || (c.cls2 && classes.includes(c.cls2)))
		.filter((c) => !levels.length || levels.includes(c.xp ?? 0))
		.filter((c) => !costs.length || costs.includes(Math.min(5, c.cost ?? 0)))
		.filter((c) => !q || (c.name + ' ' + (c.traits ?? '') + ' ' + (c.text ?? '')).toLowerCase().includes(q.toLowerCase()))
		.sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0) || a.name.localeCompare(b.name))
	const add = (c: PCard) => {
		if (!deck) return setModal('load')
		const lim = c.limit ?? (c.exceptional ? 1 : 2)
		if (byName(c) >= lim) return
		if ((c.xp ?? 0) > 0) return setImportMsg('')
		// a new deck has one Discipline: another one takes its place
		update([...cards.filter((x) => !isDiscipline(inv, c.code) || !isDiscipline(inv, x)), c.code])
	}
	const remove = (code: string) => {
		if (reqCodes.has(code) || PCARDS[code]?.subtype) return
		const i = cards.lastIndexOf(code)
		if (i >= 0) update(cards.filter((_, k) => k !== i))
	}

	const deckCards = [...counts.keys()]
		.map((code) => PCARDS[code])
		.filter(Boolean)
		.filter((c) => tabOf(c, reqCodes.has(c.code)).includes(tab))
		.filter((c) => !dq || c.name.toLowerCase().includes(dq.toLowerCase()))
		.sort((a, b) => Number(!!a.subtype) - Number(!!b.subtype) || (a.cost ?? 0) - (b.cost ?? 0) || a.name.localeCompare(b.name))
	const perPage = useStage().vertical ? PER_PAGE_VERTICAL : PER_PAGE
	const pages = Math.max(1, Math.ceil(deckCards.length / perPage))
	const pg = Math.min(page, pages - 1)

	const allValid = party.members.every((m) => {
		const d = deckById(m.deck)
		return d && check(PCARDS[m.code], d.cards).ok
	})
	const notRule = (inv.options ?? []).find((o) => o.not)
	const groups: [string, PCard[]][] = focusDeck
		? [['IN THIS DECK', [...counts.keys()].map((c) => PCARDS[c]).filter(Boolean)]]
		: [
				['ASSETS', shown.filter((c) => c.type === 'asset')],
				['EVENTS', shown.filter((c) => c.type === 'event')],
				['SKILLS', shown.filter((c) => c.type === 'skill')],
			]

	const doImport = async () => {
		const m = importText.match(/(decklist|deck)\/(?:view\/)?(\d+)/) ?? importText.match(/^(\d+)$/)
		const id = m ? m[m.length - 1] : ''
		const kind = m && m[1] === 'deck' ? 'deck' : 'decklist'
		if (!id) return setImportMsg('Paste an ArkhamDB deck link or number.')
		setImportMsg('Loading…')
		try {
			const r = await fetch(`https://arkhamdb.com/api/public/${kind}/${id}`)
			if (!r.ok) throw new Error('not found')
			const j = (await r.json()) as { name: string; investigator_code: string; slots: Record<string, number> }
			const cards = Object.entries(j.slots).flatMap(([c, n]) => Array(n).fill(c) as string[])
			const invCode = PCARDS[j.investigator_code] ? j.investigator_code : member.code
			const d: Deck = { id: uid(), name: j.name, inv: invCode, cards, updated: Date.now() }
			saveDeck(d)
			setParty({ ...party, members: party.members.map((x, i) => (i === editing ? { code: invCode, deck: d.id } : x)) })
			setDeck(d)
			setImportMsg(`Loaded “${j.name}”.`)
			setModal(null)
		} catch {
			setImportMsg('Could not load that deck from ArkhamDB (it must be public).')
		}
	}

	return (
		<div className="v-builder" style={{ position: 'absolute', inset: 0 }}>
			{!deck && (
				<div className="frame v-nodeck" style={{ left: 'calc(50% - 120px)', top: 62, zIndex: 2, padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
					<span>No deck selected</span>
					<button className="btn small" onClick={() => setModal('load')}>Choose deck</button>
				</div>
			)}
			{/* top bar */}
			<div className="frame v-head" style={{ left: 0, top: 0, right: 0, height: 56, display: 'flex', alignItems: 'center', gap: 14, padding: '0 12px', borderRadius: 0 }}>
				<ClassIcon cls={inv.cls} size={44} />
				<Art code={inv.code} crop={CROP.portrait} style={{ width: 42, height: 48, border: '2px solid var(--gold-dim)', borderRadius: 3 }} onClick={() => openZoom(inv.code)} />
				<div style={{ width: 190, textAlign: 'center', lineHeight: 1.15 }}>
					<div className="gold" style={{ fontSize: 18, textDecoration: 'underline', cursor: 'pointer' }} onClick={() => openZoom(inv.code)}>
						{inv.name} – {inv.sub}
					</div>
					<div style={{ fontSize: 14 }}>The Innsmouth Conspiracy</div>
				</div>
				{notRule && <span className="pill">No {(notRule.trait ?? []).map(cap).join('/')}</span>}
				{ck.limits.map((l) => (
					<span className="pill" key={l.label}>
						{l.label} <span className="gold">{l.used}/{l.max}</span>
					</span>
				))}
				<div style={{ flex: 1 }} />
				<span style={{ fontSize: 18 }}>0 XP remaining</span>
				<span style={{ fontSize: 18, marginLeft: 26 }}>{ck.xp} XP spent</span>
				<span className="gold" style={{ fontSize: 18, marginLeft: 26 }}>
					{ck.count} of {ck.size} cards
				</span>
				<span className="gold" style={{ fontSize: 18, marginLeft: 16 }}>
					{ck.weaknesses} / {ck.weaknessesNeeded} weaknesses
				</span>
				<button className="btn small" style={{ marginLeft: 14, color: ck.ok ? undefined : '#e88' }} onClick={() => setModal('errors')}>
					{ck.ok ? 'Valid' : 'Invalid'}
				</button>
			</div>

			{/* filters */}
			<div className="frame v-filters" style={{ left: 14, top: 66, width: 184, height: 530, padding: '16px 14px', textAlign: 'center' }}>
				<div style={{ fontSize: 17 }}>Filters</div>
				<input className="search" style={{ marginTop: 8, fontSize: 14 }} placeholder="Search this deck…" value={dq} onChange={(e) => setDq(e.target.value)} />
				<div className="flourish" style={{ margin: '12px auto' }} />
				<div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
					{[...CLASSES, 'neutral'].map((c) => (
						<button
							key={c}
							className={'btn sq ' + (classes.includes(c) ? 'on' : '')}
							style={{ width: 'auto', height: 40, fontSize: 13 }}
							onClick={() => setClasses((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]))}
						>
							{c === 'neutral' ? 'Neutral' : <ClassIcon cls={c} size={28} />}
						</button>
					))}
				</div>
				<div className="flourish" style={{ margin: '12px auto' }} />
				<div style={{ fontSize: 15, marginBottom: 6 }}>Card Pool Level</div>
				<div style={{ display: 'flex', gap: 3, justifyContent: 'center' }}>
					{[0, 1, 2, 3, 4, 5].map((n) => (
						<button key={n} className={'btn sq ' + (levels.includes(n) ? 'on' : '')} style={{ width: 25, height: 28, fontSize: 14 }} onClick={() => setLevels((x) => (x.includes(n) ? x.filter((y) => y !== n) : [...x, n]))}>
							{n}
						</button>
					))}
				</div>
				<div style={{ fontSize: 15, margin: '14px 0 6px' }}>Cost</div>
				<div style={{ display: 'flex', gap: 3, justifyContent: 'center' }}>
					{[0, 1, 2, 3, 4, 5].map((n) => (
						<button key={n} className={'btn sq ' + (costs.includes(n) ? 'on' : '')} style={{ width: 25, height: 28, fontSize: 13 }} onClick={() => setCosts((x) => (x.includes(n) ? x.filter((y) => y !== n) : [...x, n]))}>
							{n === 5 ? '5+' : n}
						</button>
					))}
				</div>
				<div className="muted" style={{ fontSize: 13, marginTop: 18, lineHeight: 1.3 }}>
					Tap a card to add or remove it. Hold a card to read it.
				</div>
			</div>

			{/* card pool */}
			<div className="frame v-pool" style={{ left: 210, top: 66, width: 390, height: 530, padding: '16px 16px' }}>
				<div style={{ display: 'flex', gap: 8 }}>
					<input className="search" placeholder="Search cards…" value={q} onChange={(e) => setQ(e.target.value)} />
					<button className="btn small" onClick={() => setModal('stats')}>
						▮▮ Stats
					</button>
				</div>
				<div style={{ textAlign: 'center', fontSize: 19, marginTop: 14 }}>{focusDeck ? 'Your Deck' : 'Card Pool'}</div>
				<div className="flourish" />
				<div className="scroll" style={{ height: 392, border: '1.5px solid var(--gold-dim)', borderRadius: 4, padding: '6px 10px' }}>
					{groups.map(([name, cards]) =>
						cards.length ? (
							<div key={name}>
								<div className="grp">{name}</div>
								{cards.slice(0, 150).map((c) => (
									<Row
										key={c.code}
										c={c}
										n={focusDeck ? counts.get(c.code) : byName(c) || undefined}
										dim={!focusDeck && ((c.xp ?? 0) > 0 || byName(c) >= (c.limit ?? (c.exceptional ? 1 : 2)))}
										onTap={() => (focusDeck ? remove(c.code) : add(c))}
									/>
								))}
							</div>
						) : null,
					)}
				</div>
			</div>

			{/* deck */}
			<div className="frame v-deck" style={{ left: 612, top: 66, right: 14, height: 530, padding: '18px 22px' }}>
				<div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
					{TABS.map((t) => (
						<button key={t} className={'btn small ' + (tab === t ? 'on' : '')} onClick={() => (setTab(t), setPage(0))}>
							{t}
						</button>
					))}
				</div>
				<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 136px)', gap: 12, justifyContent: 'center', marginTop: 16, height: 386 }}>
					{deckCards.slice(pg * perPage, pg * perPage + perPage).map((c) => {
						const locked = reqCodes.has(c.code) || !!c.subtype
						return (
							<CardView key={c.code} code={c.code} w={136} onClick={() => remove(c.code)} style={{ height: 187 }}>
								<span className="count-badge">
									{counts.get(c.code)}/{locked ? counts.get(c.code) : c.limit ?? 2}
									{locked ? ' 🔒' : ''}
								</span>
							</CardView>
						)
					})}
				</div>
				<div style={{ display: 'flex', alignItems: 'center', gap: 20, marginTop: 4 }}>
					<button className={'btn ' + (focusDeck ? 'on' : '')} style={{ width: 180 }} onClick={() => setFocusDeck((f) => !f)}>
						Focus: {focusDeck ? 'Deck' : 'Pool'}
					</button>
					<div style={{ flex: 1 }} />
					<button className="btn sq" disabled={pg === 0} onClick={() => setPage(pg - 1)}>
						‹
					</button>
					<span className="muted" style={{ fontSize: 17, width: 170, textAlign: 'center' }}>
						{tab} · Page {pg + 1} of {pages}
					</span>
					<button className="btn sq" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>
						›
					</button>
					<div style={{ flex: 1 }} />
				</div>
			</div>

			{/* bottom */}
			<div className="v-decks" style={{ position: 'absolute', left: 14, top: 616, display: 'flex', gap: 10 }}>
				<button className="btn" style={{ width: 118 }} disabled={!deck} onClick={() => deck && (saveDeck(deck), setImportMsg('Deck saved.'), setModal('load'))}>
					Save Deck
				</button>
				<button className="btn" style={{ width: 118 }} onClick={() => setModal('load')}>
					Load Deck
				</button>
				<button className="btn" style={{ width: 118 }} disabled={!deck} onClick={() => setModal('history')}>
					History
				</button>
			</div>
			<button className="btn v-back" style={{ position: 'absolute', left: 14, top: 664, width: 220, fontSize: 15 }} onClick={onBack}>
				‹ Back to Investigator Selection
			</button>
			<div className="v-portraits" style={{ position: 'absolute', left: 'calc(50% - 80px)', top: 604, display: 'flex', gap: 10, alignItems: 'flex-end' }}>
				{party.members.map((m, i) =>
					i === editing ? (
						<div key={m.code} className="frame" style={{ position: 'relative', padding: 5 }}>
							<Art code={m.code} crop={CROP.portrait} style={{ width: 82, height: 92 }} onClick={() => openZoom(m.code)} />
							<div className="title" style={{ fontSize: 11, textAlign: 'center' }}>
								{PCARDS[m.code].name}
								{party.lead === i ? ' ★' : ''}
							</div>
						</div>
					) : (
						<div key={m.code} style={{ opacity: 0.6, cursor: 'pointer' }} onClick={() => setEditing(i)} title={`Edit ${PCARDS[m.code].name}'s deck`}>
							<Art code={m.code} crop={CROP.portrait} style={{ width: 50, height: 56, border: '1px solid var(--gold-dim)' }} />
						</div>
					),
				)}
			</div>
			<div className="v-lead" style={{ position: 'absolute', right: 14, top: 616, display: 'flex', gap: 10 }}>
				<button className={'btn ' + (party.lead === editing ? 'on' : '')} style={{ fontSize: 15 }} onClick={() => setParty({ ...party, lead: editing })}>
					Lead Investigator
				</button>
				<button
					className="btn"
					disabled={!deck}
					onClick={() => {
						if (deck && confirm('Remove every card except the required ones?')) update(cards.filter((c) => reqCodes.has(c) || PCARDS[c]?.subtype))
					}}
				>
					Clear Deck
				</button>
			</div>
			<button
				className={'btn v-start ' + (allValid ? 'glow' : '')}
				style={{ position: 'absolute', right: 14, top: 664, width: 300, fontSize: 18 }}
				onClick={() => (allValid ? onStart() : setModal('errors'))}
			>
				{startLabel ?? (party.campaign === 'tdc' || party.campaign === 'cob' ? 'Begin the Prologue' : 'Start Scenario')}
			</button>

			{modal && (
				<div className="overlay" data-back onClick={() => setModal(null)}>
					<div className="frame pop" style={{ position: 'relative', width: 620, maxHeight: 600, overflowY: 'auto', padding: '20px 24px' }} onClick={(e) => e.stopPropagation()}>
						{modal === 'errors' && (
							<>
								<div className="title gold" style={{ fontSize: 22 }}>
									Deck check
								</div>
								{party.members.map((m) => {
									const d = deckById(m.deck)
									const c = d && check(PCARDS[m.code], d.cards)
									return (
										<div key={m.code} style={{ marginTop: 10 }}>
											<b>{PCARDS[m.code].name}</b>: {!c ? 'No deck selected' : c.ok ? <span className="gold">valid</span> : c.errors.map((e) => <div key={e}>• {e}</div>)}
										</div>
									)
								})}
							</>
						)}
						{modal === 'stats' && <Stats cards={cards} />}
						{modal === 'load' && (
							<>
								<div className="title gold" style={{ fontSize: 22 }}>
									Decks for {inv.name}
								</div>
								{importMsg && <div className="gold">{importMsg}</div>}
								{!savedDecks.length && <div className="muted">No saved decks for this investigator.</div>}
								<div className="scroll" style={{ maxHeight: 260, marginTop: 8 }}>
									{savedDecks
										.map((d) => (
											<div key={d.id} className="pool-row">
												<div style={{ flex: 1 }}>
													<div className="nm">{d.name}</div>
													<div className="sub">
														{check(inv, d.cards).count} cards · {new Date(d.updated).toLocaleString()}
														{d.id === deck?.id ? ' · in use' : ''}
													</div>
												</div>
												<button className="btn small" onClick={() => selectDeck(d)} disabled={d.id === deck?.id}>
													Load
												</button>
												<button className="btn small" aria-label={`Delete ${d.name}`} onClick={() => onDeleteDeck(d)}>
													Delete
												</button>
											</div>
										))}
								</div>
								<div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
									<button
										className="btn small"
										onClick={() => {
											const d = newStarterDeck()
											if (d) selectDeck(d)
											else setImportMsg('Could not save a starter deck.')
										}}
									>
										New starter deck
									</button>
									<button
										className="btn small"
										disabled={!deck}
										onClick={() => {
											if (!deck) return
											const name = prompt('Deck name', deck.name)
											if (name) {
												const d = { ...deck, name }
												saveDeck(d)
												setDeck(d)
											}
										}}
									>
										Rename
									</button>
								</div>
								<div className="grp" style={{ marginTop: 16 }}>
									IMPORT FROM ARKHAMDB
								</div>
								<div style={{ display: 'flex', gap: 8 }}>
									<input className="search" placeholder="arkhamdb.com/decklist/view/…" value={importText} onChange={(e) => setImportText(e.target.value)} />
									<button className="btn small" onClick={doImport}>
										Import
									</button>
								</div>
								<div className="muted" style={{ fontSize: 13, marginTop: 6 }}>
									Random basic weaknesses: the game runs {weaknessPool().length} of them by itself; others are resolved by hand.
								</div>
							</>
						)}
						{modal === 'history' && deck && (
							<>
								<div className="title gold" style={{ fontSize: 22 }}>
									History
								</div>
								<div className="muted">Tap an earlier version to go back to it.</div>
								<div className="scroll" style={{ maxHeight: 420, marginTop: 8 }}>
									{loadHistory(deck.id).map((h, k) => {
										const added = h.filter((c) => !cards.includes(c))
										const removed = cards.filter((c) => !h.includes(c))
										return (
											<div key={k} className="pool-row" onClick={() => (update(h), setModal(null))}>
												<div className="sub">
													{k + 1} change{k ? 's' : ''} ago · {h.length} cards
													{added.length ? ` · had ${[...new Set(added)].map((c) => PCARDS[c]?.name).join(', ')}` : ''}
													{removed.length ? ` · without ${[...new Set(removed)].map((c) => PCARDS[c]?.name).join(', ')}` : ''}
												</div>
											</div>
										)
									})}
									{!loadHistory(deck.id).length && <div className="muted">No changes yet.</div>}
								</div>
							</>
						)}
						<div style={{ textAlign: 'right', marginTop: 14 }}>
							<button className="btn small" onClick={() => setModal(null)}>
								Close
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	)
	void allowedBy
}

function Stats({ cards }: { cards: string[] }) {
	const cs = cards.map((c) => PCARDS[c]).filter((c) => c && !c.subtype)
	const curve = [0, 1, 2, 3, 4, 5].map((n) => cs.filter((c) => c.cost != null && Math.min(5, c.cost) === n).length)
	const max = Math.max(1, ...curve)
	const icons = { w: 0, i: 0, c: 0, a: 0, x: 0 } as Record<string, number>
	for (const c of cs) for (const [k, v] of Object.entries(c.icons ?? {})) icons[k] += v ?? 0
	const types = ['asset', 'event', 'skill'].map((t) => [t, cs.filter((c) => c.type === t).length] as const)
	return (
		<div>
			<div className="title gold" style={{ fontSize: 22 }}>
				Deck stats
			</div>
			<div style={{ display: 'flex', gap: 30, marginTop: 10 }}>
				<div>
					<div className="grp">COST CURVE</div>
					<div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', height: 130 }}>
						{curve.map((n, i) => (
							<div key={i} style={{ textAlign: 'center' }}>
								<div style={{ fontSize: 13 }}>{n}</div>
								<div style={{ width: 26, height: (n / max) * 100, background: 'var(--gold-dim)' }} />
								<div className="muted">{i === 5 ? '5+' : i}</div>
							</div>
						))}
					</div>
				</div>
				<div>
					<div className="grp">SKILL ICONS</div>
					{Object.entries({ w: 'Willpower', i: 'Intellect', c: 'Combat', a: 'Agility', x: 'Wild' }).map(([k, n]) => (
						<div key={k}>
							{n}: <span className="gold">{icons[k]}</span>
						</div>
					))}
				</div>
				<div>
					<div className="grp">CARD TYPES</div>
					{types.map(([t, n]) => (
						<div key={t}>
							{cap(t)}s: <span className="gold">{n}</span>
						</div>
					))}
				</div>
			</div>
		</div>
	)
}
