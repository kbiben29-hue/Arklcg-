import { useState } from 'react'
import { FHV } from '../data/data'
import { addManualCard, drawManualToken, TABLE_ZONES, type ManualTableState, type TableZone } from '../engine/manualtable'

const counters = [
	{ key: 'round', label: 'Round', min: 1 },
	{ key: 'clues', label: 'Clues', min: 0 },
	{ key: 'doom', label: 'Doom', min: 0 },
] as const

export function ManualTable({ table, onSave, onGuide }: { table: ManualTableState; onSave: (table: ManualTableState) => boolean; onGuide: () => void }) {
	const [label, setLabel] = useState('')
	const [token, setToken] = useState('')
	const tokenTypes = [...new Set([...Object.values(FHV.bags).flat(), ...table.bag, 'bless', 'curse', 'frost'])]
	const addCard = (event: React.FormEvent) => {
		event.preventDefault()
		const updated = addManualCard(table, label)
		if (updated !== table && onSave(updated)) setLabel('')
	}

	return (
		<section style={{ position: 'absolute', inset: '64px 32px 54px', padding: 20, overflowY: 'auto' }} className="frame scroll">
			<div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'center' }}>
				<div>
					<h2 className="title gold" style={{ margin: 0 }}>Manual table</h2>
					<p>Follow your physical guide and cards. Adjust this table as you play.</p>
				</div>
				<button className="btn" onClick={onGuide}>Guide handoff</button>
			</div>
			<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
				<section aria-label="Counters">
					{counters.map(({ key, label, min }) => (
						<div key={key} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
							<span style={{ width: 100 }}>{label}</span>
							<button className="btn" aria-label={`Decrease ${label}`} disabled={table[key] <= min} onClick={() => onSave({ ...table, [key]: table[key] - 1 })}>−</button>
							<output aria-label={label}>{table[key]}</output>
							<button className="btn" aria-label={`Increase ${label}`} onClick={() => onSave({ ...table, [key]: table[key] + 1 })}>+</button>
						</div>
					))}
				</section>
				<section aria-label="Chaos bag">
					<button className="btn glow" disabled={!table.bag.length} onClick={() => onSave(drawManualToken(table))}>Draw chaos token</button>
					<output aria-label="Last chaos token" style={{ marginLeft: 12 }}>{table.lastToken?.replaceAll('_', ' ') ?? '—'}</output>
					<details style={{ marginTop: 10 }}>
						<summary>Chaos bag · {table.bag.length} tokens</summary>
						<p>{table.bag.map((value) => value.replaceAll('_', ' ')).join(', ')}</p>
						<select aria-label="Chaos token type" value={token} onChange={(e) => setToken(e.target.value)}>
							<option value="">Choose a token</option>
							{tokenTypes.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
						</select>
						<button className="btn" disabled={!token} onClick={() => onSave({ ...table, bag: [...table.bag, token] })}>Add</button>
						<button className="btn" disabled={!table.bag.includes(token)} onClick={() => {
							const bag = [...table.bag]
							bag.splice(bag.indexOf(token), 1)
							onSave({ ...table, bag })
						}}>Remove</button>
					</details>
				</section>
			</div>
			<form onSubmit={addCard} style={{ display: 'flex', gap: 8, margin: '18px 0 10px' }}>
				<input aria-label="Card name" placeholder="Card name from your physical copy" value={label} maxLength={100} onChange={(event) => setLabel(event.target.value)} style={{ width: 340 }} />
				<button className="btn" disabled={!label.trim()}>Add card</button>
			</form>
			<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
				{TABLE_ZONES.map((zone) => (
					<section key={zone} aria-label={zone} className="frame" style={{ padding: 10, minHeight: 92 }}>
						<h3 className="title gold" style={{ marginTop: 0 }}>{zone}</h3>
						{table.cards.filter((card) => card.zone === zone).map((card) => (
							<div key={card.id} style={{ marginBottom: 10, overflowWrap: 'anywhere' }}>
								<div>{card.name}</div>
								<select aria-label={`Move ${card.name}`} value={card.zone} onChange={(event) => {
									const destination = event.target.value as TableZone
									onSave({ ...table, cards: table.cards.map((item) => item.id === card.id ? { ...item, zone: destination } : item) })
								}}>
									{TABLE_ZONES.map((destination) => <option key={destination}>{destination}</option>)}
								</select>
								<button className="btn" aria-label={`Remove ${card.name}`} onClick={() => onSave({ ...table, cards: table.cards.filter((item) => item.id !== card.id) })}>×</button>
							</div>
						))}
					</section>
				))}
			</div>
			<label style={{ display: 'block', marginTop: 14 }}>
				Table notes
				<textarea value={table.notes} onChange={(event) => onSave({ ...table, notes: event.target.value })} rows={3} style={{ display: 'block', width: '100%', boxSizing: 'border-box' }} />
			</label>
		</section>
	)
}
