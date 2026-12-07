import { useState } from 'react'
import { FHV, GUIDE } from '../data/data'
import { finalEveningAnswer, finalEveningOptions, finalEveningStart } from '../engine/finaleveningguide'
import { startManualTable, type ManualTableState } from '../engine/manualtable'
import { ManualTable } from './ManualTable'
import { completeFinalEvening, loadValeLog, saveValeLog, type FinalEveningOutcome } from '../store'
import { FinalEveningEnd } from './FinalEveningEnd'
import { Art, CardView, CROP, strip } from './Card'
import { play } from './sound'

const guide = GUIDE.the_final_evening

export function FinalEvening({ onHome }: { onHome: () => void }) {
	const [log, setLog] = useState(loadValeLog)
	const [saveError, setSaveError] = useState(false)
	const [finishing, setFinishing] = useState(false)
	const [manual, setManual] = useState(() => !!log?.finalEveningTable)
	const progress = log ? finalEveningStart(log, log.finalEveningGuide) : undefined
	const page = progress?.page
	const entry = page ? guide.story[page] : undefined
	const options = log && progress ? finalEveningOptions(log, progress) : []
	const stopped = page === '$play_scenario'

	const save = (changes: Pick<NonNullable<typeof log>, 'finalEveningGuide' | 'finalEveningTable'>) => {
		const current = loadValeLog()
		if (!current || current.step !== 'the_final_evening' || current.updated !== log?.updated) {
			setSaveError(true)
			return false
		}
		const updated = { ...current, ...changes }
		if (!saveValeLog(updated)) {
			setSaveError(true)
			return false
		}
		setSaveError(false)
		setLog(updated)
		return true
	}
	const answer = (id: string) => {
		if (!log || !progress) return
		const next = finalEveningAnswer(log, progress, id)
		if (next !== progress && save({ finalEveningGuide: next })) play('page')
	}
	const saveTable = (table: ManualTableState) => save({ finalEveningTable: table })
	const openTable = () => {
		if (!log) return
		if (log.finalEveningTable || saveTable(startManualTable(
			crypto.getRandomValues(new Uint32Array(1))[0],
			FHV.bags[log.difficulty ?? 'standard'],
			log.removed ?? [],
			log.added,
		))) setManual(true)
	}

	const saveOutcome = (outcome: FinalEveningOutcome) => {
		const current = loadValeLog()
		const finished = current && current.updated === log?.updated ? completeFinalEvening(current, outcome, Date.now()) : null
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
			<Art code="10712b" crop={CROP.location} style={{ position: 'absolute', inset: 0, filter: 'brightness(0.35) saturate(0.75)' }} />
			<div className="dusk night" />

			{log && (log.finalEveningOutcome || finishing) ? (
				<FinalEveningEnd log={log} onSave={saveOutcome} onBack={() => { setSaveError(false); setFinishing(false) }} onHome={onHome} saveError={saveError} />
			) : manual && stopped && log?.finalEveningTable ? (
				<>
					<ManualTable table={log.finalEveningTable} log={log} onSave={saveTable} onGuide={() => setManual(false)} onHome={onHome} onFinish={() => { setSaveError(false); setFinishing(true) }} />
					{saveError && <div className="manual-save-error" role="alert">Could not save your table. Return to the title screen and reopen it.</div>}
				</>
			) : <>
				<div className="title gold" style={{ position: 'absolute', left: 16, top: 12, fontSize: 30 }}>{guide.name}</div>
				<button className="btn" style={{ position: 'absolute', right: 12, top: 12 }} onClick={onHome}>Title screen</button>
				<div key={page} className="fade-in" style={{ position: 'absolute', inset: '62px 16px 12px', display: 'grid', placeItems: 'center' }}>
					<div className="parch pop" style={{ width: options.length ? 820 : 680, maxHeight: '100%', display: 'flex', flexDirection: 'column' }}>
						<div className="head">
							<span className="stars" style={{ left: 14 }}>✶ ✶</span>
							<span className="stars" style={{ right: 14 }}>✶ ✶</span>
							<h2>{entry?.title ?? guide.name}</h2>
						</div>
						<div className="body scroll" style={{ overflowY: 'auto' }}>
							{saveError && <p role="alert">Could not save your progress. Return to the title screen and reopen the guide.</p>}
							{!progress ? <p>No Hemlock Vale campaign log is available.</p> : stopped ? (
								<>
									<p className="story">Continue with your physical copy of The Final Evening.</p>
									<button className="btn glow" onClick={openTable}>{log?.finalEveningTable ? 'Resume manual table' : 'Open manual table'}</button>
								</>
							) : (
								<>
									{page === 'gather_encounter_sets' && <p>{guide.sets.map((set) => set.replaceAll('_', ' ')).join(' · ')}</p>}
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
