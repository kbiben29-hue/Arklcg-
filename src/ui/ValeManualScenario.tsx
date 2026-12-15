import { useState } from 'react'
import { FHV, GUIDE } from '../data/data'
import { finalEveningAnswer, finalEveningOptions, finalEveningStart } from '../engine/finaleveningguide'
import { startManualTable, type ManualTableState } from '../engine/manualtable'
import { ManualTable } from './ManualTable'
import { canPlayFate, completeFate, completeFinalEvening, loadValeLog, saveValeLog, type FinalEveningOutcome, type ManualOutcome, type ValeLog } from '../store'
import { ValeManualEnd } from './ValeManualEnd'
import { Art, CardView, CROP, strip } from './Card'
import { play } from './sound'

export type ManualScenario = 'the_final_evening' | 'fate_of_the_vale'

export function ValeManualScenario({ scenario, onHome, onFate }: {
	scenario: ManualScenario
	onHome: () => void
	onFate: () => void
}) {
	const finale = scenario === 'fate_of_the_vale'
	const guide = GUIDE[scenario]
	const [log, setLog] = useState(loadValeLog)
	const [saveError, setSaveError] = useState(false)
	const [finishing, setFinishing] = useState(false)
	const [referencePage, setReferencePage] = useState('')
	const table = finale ? log?.fateTable : log?.finalEveningTable
	const outcome = finale ? log?.fateOutcome : log?.finalEveningOutcome
	const [manual, setManual] = useState(() => !!table)
	const active = finale ? canPlayFate(log) : log?.step === scenario
	const progress = !finale && log ? finalEveningStart(log, log.finalEveningGuide) : undefined
	const page = active ? finale ? log?.fateGuidePage ?? guide.setup[0].id : progress?.page : undefined
	const entry = guide.story[referencePage || page || '']
	const options = log && progress ? finalEveningOptions(log, progress) : []
	const stopped = page === '$play_scenario'

	const save = (changes: Partial<ValeLog>) => {
		const current = loadValeLog()
		if (!current || current.step !== scenario || current.updated !== log?.updated) {
			setSaveError(true)
			return false
		}
		const updated = { ...current, ...changes, updated: Math.max(Date.now(), current.updated + 1) }
		if (!saveValeLog(updated)) {
			setSaveError(true)
			return false
		}
		setSaveError(false)
		setLog(updated)
		return true
	}
	const answer = (id: string) => {
		if (!log) return
		if (finale) {
			const index = guide.setup.findIndex((entry) => entry.id === page)
			const next = guide.setup[index + 1]
			if (next && save({ fateGuidePage: next.id })) play('page')
		} else if (progress) {
			const next = finalEveningAnswer(log, progress, id)
			if (next !== progress && save({ finalEveningGuide: next })) play('page')
		}
	}
	const saveTable = (table: ManualTableState) => save(finale ? { fateTable: table } : { finalEveningTable: table })
	const openTable = () => {
		if (!log || !active || !stopped) return
		if (table) {
			setManual(true)
			return
		}
		const initial = startManualTable(
			crypto.getRandomValues(new Uint32Array(1))[0],
			FHV.bags[log.difficulty ?? 'standard'],
			log.removed ?? [],
			log.added,
		)
		if (finale && log.finalEveningTable) initial.bag = [...log.finalEveningTable.bag]
		if (saveTable(initial)) setManual(true)
	}

	const saveOutcome = (outcome: ManualOutcome, next?: FinalEveningOutcome['next']) => {
		const current = loadValeLog()
		const updated = current && Math.max(Date.now(), current.updated + 1)
		const finished = current && updated && current.updated === log?.updated
			? finale ? completeFate(current, outcome, updated) : next ? completeFinalEvening(current, { ...outcome, next }, updated) : null
			: null
		if (!finished || !saveValeLog(finished)) {
			setSaveError(true)
			return
		}
		setSaveError(false)
		setLog(finished)
		play('page')
	}

	return (
		<div style={{ position: 'absolute', inset: 0 }}>
			<Art code={finale ? '10666' : '10712b'} crop={CROP.location} style={{ position: 'absolute', inset: 0, filter: 'brightness(0.35) saturate(0.75)' }} />
			<div className="dusk night" />

			{log && (outcome || finishing) ? (
				<ValeManualEnd scenario={scenario} log={log} onFate={onFate} onSave={saveOutcome} onBack={() => { setSaveError(false); setFinishing(false) }} onHome={onHome} saveError={saveError} />
			) : manual && stopped && log && table ? (
				<>
					<ManualTable scenario={scenario} table={table} log={log} onSave={saveTable} onGuide={() => { setReferencePage(''); setManual(false) }} onHome={onHome} onFinish={() => { setSaveError(false); setFinishing(true) }} />
					{saveError && <div className="manual-save-error" role="alert">Could not save your table. Return to the title screen and reopen it.</div>}
				</>
			) : <>
				<div className="title gold" style={{ position: 'absolute', left: 16, top: 12, fontSize: 30 }}>{guide.name}</div>
				<button className="btn" style={{ position: 'absolute', right: 12, top: 12 }} onClick={onHome}>Title screen</button>
				<div key={referencePage || page} className="fade-in v-guide" style={{ position: 'absolute', inset: '62px 16px 12px', display: 'grid', gridTemplateRows: 'minmax(0, 1fr)', placeItems: 'center' }}>
					<div className="parch pop" style={{ width: options.length ? 820 : 680, maxHeight: '100%', display: 'flex', flexDirection: 'column' }}>
						<div className="head">
							<span className="stars" style={{ left: 14 }}>✶ ✶</span>
							<span className="stars" style={{ right: 14 }}>✶ ✶</span>
							<h2>{entry?.title ?? guide.name}</h2>
						</div>
						<div className="body scroll" style={{ minHeight: 0, overflowY: 'auto' }}>
							{saveError && <p role="alert">Could not save your progress. Return to the title screen and reopen the guide.</p>}
							{!active ? <p>This scenario is closed.</p> : stopped ? (
								<>
									<p className="story">Continue with your physical copy of {guide.name}.</p>
									{finale && <label style={{ display: 'block', marginBottom: 12 }}>
										Setup and rules{' '}
										<select value={referencePage} onChange={(event) => setReferencePage(event.target.value)}>
											<option value="">Choose a guide page</option>
											{guide.setup.filter(({ id }) => id !== '$play_scenario').map(({ id, title }) => (
												<option key={id} value={id}>{title ?? id.replaceAll('_', ' ')}</option>
											))}
										</select>
									</label>}
									{referencePage && <>
										<p style={{ whiteSpace: 'pre-line' }}>{strip(entry?.text ?? '')}</p>
										{entry?.bullets?.length ? <ul>{entry.bullets.map((bullet) => <li key={bullet}>{strip(bullet)}</li>)}</ul> : null}
										{referencePage === 'gather_encounter_sets' && <p>{guide.sets.map((set) => set.replaceAll('_', ' ')).join(' · ')}</p>}
										{referencePage === 'cosmic_emissary_diagram' && <p>Refer to the diagram in your physical campaign guide.</p>}
									</>}
									<button className="btn glow" onClick={openTable}>{table ? 'Resume manual table' : 'Open manual table'}</button>
								</>
							) : (
								<>
									{page === 'gather_encounter_sets' && <p>{guide.sets.map((set) => set.replaceAll('_', ' ')).join(' · ')}</p>}
									{page === 'cosmic_emissary_diagram' && <p>Refer to the diagram in your physical campaign guide.</p>}
									{entry?.text && <p className="story" style={{ whiteSpace: 'pre-line' }}>{strip(entry.text)}</p>}
									{entry?.bullets?.length ? <ul>{entry.bullets.map((bullet) => <li key={bullet}>{strip(bullet)}</li>)}</ul> : null}
									<div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginTop: 16 }}>
										{options.length ? options.map((option) => (
											<div key={option.id} style={{ display: 'grid', justifyItems: 'center', gap: 8 }}>
												<CardView code={option.code} w={130} onClick={() => answer(option.id)} />
												<button className="btn" onClick={() => answer(option.id)}>{option.label}</button>
											</div>
										)) : <button className="btn glow" onClick={() => answer('continue')}>Continue →</button>}
									</div>
								</>
							)}
						</div>
					</div>
				</div>
			</>}
		</div>
	)
}
