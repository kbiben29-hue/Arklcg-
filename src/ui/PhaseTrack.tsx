import { PHASES, type Phase } from '../engine/types'

export function PhaseTrack({ phase, round }: { phase: Phase; round: number }) {
	return (
		<div aria-label="Phase track" className="v-phases" style={{ position: 'absolute', right: 10, top: 70, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
			{(['I', 'II', 'III', 'IV'] as const).map((number, index) => (
				<div key={number} className={'phase-dot ' + (PHASES[index] === phase ? 'on' : '')} title={PHASES[index]} aria-label={PHASES[index]} aria-current={PHASES[index] === phase ? 'step' : undefined}>
					{number}
				</div>
			))}
			<div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Rd {round}</div>
		</div>
	)
}
