// River of Blood: the Waterfront behind the table. The sun crosses the sky with the doom on a day's agenda; by night the moon
// does, redder on the last night, over a river that carries its light. The skyline is the same at both hours.
import { useMemo, type CSSProperties } from 'react'
import { agendaCard, riverJulia, riverNight, totalDoom, type Game } from '../engine/engine'

const LAMPS = [96, 242, 402, 560, 731, 903, 1064, 1198]
/** Windows of the warehouses and mills: a few stay lit after dark. */
const PANES = Array.from({ length: 46 }, (_, k) => ({ x: 34 + ((k * 137) % 1210), y: 214 + ((k * 53) % 62), late: k % 5 === 0 }))

function Skyline() {
	return (
		<svg className="skyline" viewBox="0 0 1280 330" preserveAspectRatio="xMidYMax slice">
			{/* the far bank */}
			<path className="far" d="M0 250h60v-34h26v-22h10v22h64v-46l22-14 22 14v46h70v-70h12v-26h8v26h12v70h84v-30l40-18 40 18v30h60v-58h30v-16h10v16h48v58h90v-40l26-18 26 18v40h74v-84h14v-30h9v30h14v84h60v-36h92v36h110v-52l30-18 30 18v52h67v80H0Z" />
			{/* Erwin Bridge */}
			<g className="bridge">
				<path d="M356 262h568v12H356z" />
				<path d="M400 262v44M560 262v44M720 262v44M880 262v44" strokeWidth="12" />
				<path d="M372 262q34-52 68 0M440 262q60-74 120 0M560 262q80-88 160 0M720 262q60-74 120 0M840 262q34-52 68 0" fill="none" strokeWidth="5" />
			</g>
			{/* the near bank: warehouses, the packing plant's stacks, a crane, masts */}
			<path className="near" d="M0 330V238h40v-26l60-30 60 30v26h26v-60h118v60h20v30h30v62ZM1280 330V222h-52v-30h-96v30h-24v-96h-18v96h-14v-118h-20v118h-30v32h-70l-24-14-24 14h-22v76Z" />
			<path className="rig" d="M332 300V176l92 34M332 176l-26 34M424 210v34M470 300V196M470 206l-24 62M470 206l26 62M872 300V188M872 198l-28 72M872 198l28 72" fill="none" strokeWidth="4" />
			<g className="panes">
				{PANES.map((p, k) => (
					<rect key={k} className={p.late ? 'late' : ''} x={p.x} y={p.y} width="6" height="8" style={{ animationDelay: `${-(k * 1.7) % 13}s` }} />
				))}
			</g>
			<g className="lamps">
				{LAMPS.map((x) => (
					<circle key={x} cx={x} cy="296" r="3.5" />
				))}
			</g>
		</svg>
	)
}

export function RiverScene({ g }: { g: Game }) {
	const night = riverNight(g)
	const last = g.agenda.stage >= 4
	const hunting = night && !!riverJulia(g)
	// how far the day (or the night) has gone
	const t = Math.min(1, totalDoom(g) / Math.max(1, (agendaCard(g).doom ?? 5) - 1))
	const glints = useMemo(() => Array.from({ length: 16 }, (_, k) => ({ left: (k * 61) % 100, top: 6 + ((k * 37) % 86), w: 40 + ((k * 29) % 90), d: 3.4 + (k % 5) * 0.7, delay: -((k * 1.3) % 6) })), [])
	return (
		<div className={`waterfront ${night ? 'night' : 'day'}${last ? ' last' : ''}`} style={{ '--t': t } as CSSProperties} aria-hidden>
			<div className="sky-day" />
			<div className="sky-night" />
			<div className="orb sun" />
			<div className="orb moon" />
			<Skyline />
			<div className="river">
				<div className="path" />
				{glints.map((x, k) => (
					<i key={k} style={{ left: `${x.left}%`, top: `${x.top}%`, width: x.w, animationDuration: `${x.d}s`, animationDelay: `${x.delay}s` }} />
				))}
			</div>
			{hunting && (
				<div className="watcher">
					<b />
					<b />
				</div>
			)}
			<div className="hush" />
		</div>
	)
}
