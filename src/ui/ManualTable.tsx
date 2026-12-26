import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ENC, FHV, GUIDE, PCARDS } from '../data/data'
import { addManualCard, advanceManualPhase, drawManualToken, TABLE_ZONES, type InvestigatorCounters, type ManualTableState, type TableZone } from '../engine/manualtable'
import type { ValeLog } from '../store'
import { CardView } from './Card'
import { Bag, ChaosToken } from './icons'
import { PhaseTrack } from './PhaseTrack'

import type { ManualScenario } from './ValeManualScenario'
const investigatorStats = { damage: 'Damage', horror: 'Horror', resources: 'Resources', clues: 'Clues' } as const

function Counter({ label, value, set, min = 0 }: { label: string; value: number; set: (value: number) => void; min?: number }) {
	return (
		<div className="manual-counter">
			<span>{label}</span>
			<button className="btn small" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => set(value - 1)}>−</button>
			<output aria-label={label}>{value}</output>
			<button className="btn small" aria-label={`Increase ${label}`} onClick={() => set(value + 1)}>+</button>
		</div>
	)
}

export function ManualTable({ scenario, table, log, onSave, onGuide, onHome, onFinish }: {
	scenario: ManualScenario
	table: ManualTableState
	log: ValeLog
	onSave: (table: ManualTableState) => boolean
	onGuide: () => void
	onHome: () => void
	onFinish: () => void
}) {
	const guide = GUIDE[scenario]
	const finale = scenario === 'fate_of_the_vale'
	const encounterCards = useMemo(() => {
		const sets = new Set(guide.sets)
		return Object.values(ENC).filter(({ set }) => sets.has(set)).sort((a, b) => a.name.localeCompare(b.name))
	}, [guide])
	const [deckView, setDeckView] = useState(0)
	const [zone, setZone] = useState<TableZone>('In play')
	const [label, setLabel] = useState('')
	const [code, setCode] = useState('')
	const [token, setToken] = useState('')
	const [view, setView] = useState(0)
	const [menu, setMenu] = useState<'menu' | 'bag' | 'notes' | 'campaign' | null>(null)
	const [history, setHistory] = useState<ManualTableState[]>([])

	useEffect(() => {
		if (!menu) return
		const close = (event: KeyboardEvent) => {
			if (event.key === 'Escape') setMenu(null)
		}
		window.addEventListener('keydown', close)
		return () => window.removeEventListener('keydown', close)
	}, [menu])

	const update = (next: ManualTableState, remember = true) => {
		if (next === table || !onSave(next)) return false
		if (remember) setHistory((previous) => [...previous.slice(-14), table])
		return true
	}
	const undo = () => {
		const previous = history.at(-1)
		if (previous && onSave({ ...previous, notes: table.notes })) {
			setHistory((items) => items.slice(0, -1))
			setMenu(null)
		}
	}
	const addCard = (event: FormEvent) => {
		event.preventDefault()
		if (update(addManualCard(table, ENC[code]?.name ?? label, zone, code || undefined))) {
			setLabel('')
			setCode('')
		}
	}
	const moveCard = (id: number, destination: TableZone) => {
		if (update({ ...table, cards: table.cards.map((card) => card.id === id ? { ...card, zone: destination } : card) })) setZone(destination)
	}
	const investigator = log.investigators[view]
	const stats = table.investigators?.[view] ?? {
		damage: log.trauma?.[view]?.physical ?? 0,
		horror: log.trauma?.[view]?.mental ?? 0,
		resources: 5,
		clues: 0,
	}
	const setStat = (stat: keyof InvestigatorCounters, value: number) => {
		update({ ...table, investigators: { ...table.investigators, [view]: { ...stats, [stat]: value } } })
	}
	const visibleCards = table.cards.filter((card) => card.zone === zone)
	const tokenTypes = [...new Set([...Object.values(FHV.bags).flat(), ...table.bag, 'bless', 'curse', 'frost'])]
	const changeToken = (delta: number) => {
		if (!token) return
		const index = table.bag.indexOf(token)
		if (delta > 0) update({ ...table, bag: [...table.bag, token] })
		else if (index >= 0) update({ ...table, bag: table.bag.filter((_, i) => i !== index) })
	}

	return (
		<section className="manual-board" aria-label={`${guide.name} table`}>
			<header className="manual-header">
				<h1 className="title gold">{guide.name}</h1>
				<div className="frame manual-totals">
					<Counter label="Doom" value={table.doom} set={(doom) => update({ ...table, doom })} />
					<Counter label="Table clues" value={table.clues} set={(clues) => update({ ...table, clues })} />
				</div>
				<div className="manual-menu-buttons">
					<button className="btn" onClick={() => setMenu('notes')}>Notes</button>
					<button className="btn" onClick={() => setMenu('menu')}>Menu</button>
				</div>
			</header>
			<PhaseTrack phase={table.phase ?? 'investigation'} round={table.round} />

			{investigator && <aside className="frame manual-investigator" aria-label="Investigators">
				{log.investigators.length > 1 && <div className="manual-party">
					{log.investigators.map((member, index) => (
						<button key={index} className={`btn small ${index === view ? 'on' : ''}`} aria-label={PCARDS[member]?.name ?? member} aria-pressed={index === view} onClick={() => setView(index)}>{index + 1}</button>
					))}
				</div>}
				<h2 className="title gold">{PCARDS[investigator]?.name ?? investigator}</h2>
				{finale && <div>{log.xp?.[view] ?? 0} unspent XP</div>}
				{PCARDS[investigator] && <CardView code={investigator} w={194} />}
				{Object.entries(investigatorStats).map(([key, display]) => {
					const stat = key as keyof InvestigatorCounters
					return <Counter key={stat} label={display} value={stats[stat]} set={(value) => setStat(stat, value)} />
				})}
			</aside>}

			<div className={`frame manual-spread ${investigator ? '' : 'without-investigator'}`}>
				<nav className="manual-zones" aria-label="Card zones">
					{TABLE_ZONES.map((destination) => (
						<button key={destination} className={`btn ${zone === destination ? 'on' : ''}`} aria-pressed={zone === destination} onClick={() => setZone(destination)}>
							{destination} <small>{table.cards.filter((card) => card.zone === destination).length}</small>
						</button>
					))}
				</nav>
				<div className="manual-cards scroll" aria-label={`${zone} cards`}>
					{!visibleCards.length && <p className="muted">No cards {zone.toLowerCase()}.</p>}
					{visibleCards.map((card) => (
						<div className="manual-card-item" key={card.id}>
							{card.code && ENC[card.code] ? <CardView code={card.code} w={115} /> : <div className="manual-name-card">{card.name}</div>}
							<div className="manual-card-actions">
								<select aria-label={`Move ${card.name}`} value={card.zone} onChange={(event) => moveCard(card.id, event.target.value as TableZone)}>
									{TABLE_ZONES.map((destination) => <option key={destination}>{destination}</option>)}
								</select>
								<button className="btn small" aria-label={`Remove ${card.name}`} onClick={() => update({ ...table, cards: table.cards.filter((item) => item.id !== card.id) })}>×</button>
							</div>
						</div>
					))}
				</div>
				<form className="manual-add" onSubmit={addCard}>
					<select aria-label="Scenario card" value={code} onChange={(event) => setCode(event.target.value)}>
						<option value="">Choose a scenario card</option>
						{encounterCards.map((card) => <option key={card.code} value={card.code}>{card.name}{card.sub ? ` · ${card.sub}` : ''}</option>)}
					</select>
					<span className="muted">or</span>
					<input aria-label="Card name" placeholder="Enter a card name" value={label} maxLength={100} onChange={(event) => { setLabel(event.target.value); setCode('') }} />
					<button className="btn" disabled={!code && !label.trim()}>Add card</button>
				</form>
			</div>

			<footer className="manual-footer">
				<div className="manual-bag">
					<button className="manual-draw" aria-label="Draw chaos token" disabled={!table.bag.length} onClick={() => update(drawManualToken(table))}><Bag size={58} /></button>
					{table.lastToken && <output aria-label="Last chaos token"><ChaosToken t={table.lastToken} size={44} /></output>}
					<button className="btn" onClick={() => setMenu('bag')}>Chaos bag</button>
				</div>
				<div className="manual-turn">
					<Counter label="Round" min={1} value={table.round} set={(round) => update({ ...table, round })} />
					<div className="title">{table.phase ?? 'investigation'}</div>
					<button className="btn glow" onClick={() => update(advanceManualPhase(table))}>Next phase →</button>
				</div>
			</footer>

			{menu && <div className="overlay manual-overlay" data-back onClick={() => setMenu(null)}>
				<section role="dialog" aria-modal="true" aria-label={menu === 'bag' ? 'Chaos bag' : menu === 'notes' ? 'Table notes' : menu === 'campaign' ? 'Campaign log' : 'Menu'} className="frame pop manual-dialog" onClick={(event) => event.stopPropagation()}>
					{menu === 'menu' ? <>
						<h2 className="title gold">Menu</h2>
						<button className="btn" onClick={() => setMenu(null)}>Resume</button>
						<button className="btn" disabled={!history.length} onClick={undo}>Undo last move</button>
						{finale && <button className="btn" onClick={() => { setDeckView(view); setMenu('campaign') }}>Campaign log &amp; decks</button>}
						<button className="btn" onClick={onGuide}>Scenario guide</button>
						<button className="btn" onClick={onFinish}>Finish scenario</button>
						<button className="btn" onClick={onHome}>Save and quit to title</button>
					</> : menu === 'bag' ? <>
						<h2 className="title gold">Chaos bag · {table.bag.length} tokens</h2>
						<div className="manual-tokens scroll">{table.bag.map((value, index) => <ChaosToken key={index} t={value} size={36} />)}</div>
						<div className="manual-edit-bag">
							<select aria-label="Chaos token type" value={token} onChange={(event) => setToken(event.target.value)}>
								<option value="">Choose a token</option>
								{tokenTypes.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
							</select>
							<button className="btn" disabled={!token} onClick={() => changeToken(1)}>Add</button>
							<button className="btn" disabled={!table.bag.includes(token)} onClick={() => changeToken(-1)}>Remove</button>
						</div>
						<button className="btn" onClick={() => setMenu(null)}>Done</button>
					</> : menu === 'campaign' ? <>
						<h2 className="title gold">Campaign log</h2>
						<div className="manual-campaign-details scroll">
							{log.notes?.map((note, index) => <p key={index}>{note}</p>)}
							{log.finalEveningTable?.notes && <p>{log.finalEveningTable.notes}</p>}
							<label>
								Saved deck{' '}
								<select value={deckView} onChange={(event) => setDeckView(Number(event.target.value))}>
									{log.investigators.map((member, index) => <option key={index} value={index}>{PCARDS[member]?.name ?? member}</option>)}
								</select>
							</label>
							<p>{log.xp?.[deckView] ?? 0} unspent XP · {log.trauma?.[deckView]?.physical ?? 0} physical trauma · {log.trauma?.[deckView]?.mental ?? 0} mental trauma</p>
							{log.decks?.[deckView]?.length ? <ul>
								{log.decks[deckView].map((card, index) => <li key={index}>{PCARDS[card]?.name ?? ENC[card]?.name ?? card}</li>)}
							</ul> : <p>No saved deck for this investigator.</p>}
						</div>
						<button className="btn" onClick={() => setMenu('menu')}>Back to menu</button>
					</> : <>
						<h2 className="title gold">Table notes</h2>
						<textarea aria-label="Table notes" value={table.notes} onChange={(event) => update({ ...table, notes: event.target.value }, false)} rows={7} />
						<button className="btn" onClick={() => setMenu(null)}>Done</button>
					</>}
				</section>
			</div>}
		</section>
	)
}
