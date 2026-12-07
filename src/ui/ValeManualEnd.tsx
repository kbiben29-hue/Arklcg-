import { useState, type FormEvent } from 'react'
import { GUIDE, PCARDS } from '../data/data'
import type { FinalEveningOutcome, ManualOutcome, ValeLog } from '../store'

import type { ManualScenario } from './ValeManualScenario'
const fields = { xp: 'XP earned', physical: 'Physical trauma gained', mental: 'Mental trauma gained' } as const
type Award = FinalEveningOutcome['awards'][number]

export function ValeManualEnd({ scenario, log, onSave, onBack, onHome, onFate, saveError }: {
	scenario: ManualScenario
	log: ValeLog
	onSave: (outcome: ManualOutcome, next?: FinalEveningOutcome['next']) => void
	onBack: () => void
	onHome: () => void
	onFate: () => void
	saveError: boolean
}) {
	const finale = scenario === 'fate_of_the_vale'
	const guide = GUIDE[scenario]
	const saved = finale ? log.fateOutcome : log.finalEveningOutcome
	const advancing = !finale && log.step === 'fate_of_the_vale'
	const [resolution, setResolution] = useState('')
	const [next, setNext] = useState<FinalEveningOutcome['next'] | ''>('')
	const [awards, setAwards] = useState<Award[]>(() => log.investigators.map(() => ({ xp: 0, physical: 0, mental: 0 })))
	const [notes, setNotes] = useState('')
	const save = (event: FormEvent) => {
		event.preventDefault()
		if (resolution && (finale || next)) onSave({ resolution, awards, notes }, next || undefined)
	}
	const savedResolution = guide.resolutions.find(({ id }) => id === saved?.resolution)
	return (
		<div className="overlay fade-in" style={{ zIndex: 48 }}>
			<div className="parch pop" role="dialog" aria-modal="true" aria-labelledby="final-evening-outcome" style={{ width: 800, maxHeight: 630, display: 'flex', flexDirection: 'column' }}>
				<header className="head">
					<h2 id="final-evening-outcome">{saved ? savedResolution?.title ?? 'Outcome saved' : 'Finish scenario'}</h2>
					<h3>{guide.name}</h3>
				</header>
				<div className="body scroll" style={{ overflowY: 'auto', textAlign: 'left' }}>
					{saved ? <>
						<p role="status">Saved to your campaign log. {advancing ? 'Next in the campaign: Fate of the Vale.' : finale || log.fateOutcome ? 'The campaign is complete.' : 'The campaign ended in defeat.'}</p>
						{saved.awards.map(({ xp, physical, mental }, index) => (
							<div key={index}>{PCARDS[log.investigators[index]]?.name ?? log.investigators[index]} · {xp} XP · {physical} physical trauma · {mental} mental trauma</div>
						))}
						{saved.notes && <p style={{ whiteSpace: 'pre-wrap' }}>{saved.notes}</p>}
						{advancing && <button className="btn glow" style={{ marginRight: 10 }} onClick={onFate}>Fate of the Vale →</button>}
						<button className="btn" style={{ marginTop: 12 }} onClick={onHome}>Title screen</button>
					</> : <form onSubmit={save} style={{ display: 'grid', gap: 12 }}>
						<p style={{ margin: 0 }}>Enter the final outcome from your campaign guide. Add only the XP and trauma gained in this scenario.</p>
						<div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
							<label>
								Resolution{' '}
								<select value={resolution} onChange={(event) => setResolution(event.target.value)} required>
									<option value="">Choose a resolution</option>
									{guide.resolutions.map(({ id, title }) => <option key={id} value={id}>{title ?? id}</option>)}
								</select>
							</label>
							{!finale && <label>
								Campaign outcome{' '}
								<select value={next} onChange={(event) => setNext(event.target.value as typeof next)} required>
									<option value="">Choose an outcome</option>
									<option value="fate_of_the_vale">Continue to Fate of the Vale</option>
									<option value="campaign_ended">Campaign lost</option>
								</select>
							</label>}
						</div>
						{finale && resolution && <p style={{ whiteSpace: 'pre-line' }}>{guide.resolutions.find(({ id }) => id === resolution)?.text}</p>}
						{awards.map((award, index) => (
							<fieldset key={index} style={{ display: 'flex', flexWrap: 'wrap', gap: 12, border: '1px solid #9b815b', padding: '8px 12px' }}>
								<legend>{PCARDS[log.investigators[index]]?.name ?? log.investigators[index]}</legend>
								{(Object.keys(fields) as (keyof Award)[]).map((key) => (
									<label key={key}>
										{fields[key]}{' '}
										<input type="number" min={0} step={1} required value={Number.isNaN(award[key]) ? '' : award[key]} style={{ width: 65 }} onChange={(event) => {
											const value = event.currentTarget.valueAsNumber
											setAwards((previous) => previous.map((item, i) => i === index ? { ...item, [key]: value } : item))
										}} />
									</label>
								))}
							</fieldset>
						))}
						<label>
							Campaign notes
							<textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} style={{ display: 'block', width: '100%', boxSizing: 'border-box' }} />
						</label>
						{saveError && <div role="alert">Could not save this outcome. Your existing campaign log is intact.</div>}
						<div style={{ display: 'flex', gap: 10 }}>
							<button className="btn" type="button" onClick={onBack}>Back to table</button>
							<button className="btn glow" disabled={!resolution || (!finale && !next)}>Save outcome</button>
						</div>
					</form>}
				</div>
			</div>
		</div>
	)
}
