// The Lair of Dagon: what stands behind the table, and in the intro. Three places, one per act: the Order's hall by
// candlelight, the caves under it, and the drowned dark where Dagon sleeps. Into the Maelstrom (MaelScene.tsx) shares the caves and the eyes.
import { useMemo } from 'react'
import { dagonWakesAt, LAIR, slumbering, type Game } from '../engine/engine'

/** Dagon in play: how far his eyes are open (0 asleep … 1 awake), or null while he is still somewhere below. */
export function dagonStirs(g: Game): number | null {
	if (g.enemies.some((e) => e.code === LAIR.awake)) return 1
	if (!g.enemies.some(slumbering)) return null
	return Math.min(1, (g.lair?.dagon ?? 0) / dagonWakesAt(g)) * 0.4
}

/** The Order at prayer: hooded figures with candles, swaying together, one of them half a beat behind. */
function Order({ side, n }: { side: 'left' | 'right'; n: number }) {
	return (
		<div className={'order ' + side}>
			{Array.from({ length: n }, (_, k) => (
				<svg key={k} viewBox="0 0 80 170" style={{ height: `${100 - ((k * 3) % 4) * 8}%`, animationDelay: side === 'right' && k === 1 ? '-0.7s' : '0s' }}>
					<path className="robe" d="M40 6C27 6 21 19 21 33c0 9-8 14-12 29C3 88 5 132 2 170h76c-3-38-1-82-7-108-4-15-12-20-12-29C59 19 53 6 40 6Z" />
					<path className="hood" d="M40 15c-8 0-11 9-11 18 0 10 5 17 11 17s11-7 11-17c0-9-3-18-11-18Z" />
					<path className="fold" d="M25 74c-4 28-5 60-6 96M55 74c4 28 5 60 6 96M40 98v72" />
					<path className="wax" d="M37 74h6v18h-6z" />
					<circle className="halo" cx="40" cy="66" r="44" fill="url(#candle-halo)" />
					<path className="flame" d="M40 54c5 7 5 10 5 13a5 5 0 0 1-10 0c0-3 2-6 5-13Z" />
				</svg>
			))}
		</div>
	)
}

function Hall() {
	return (
		<>
			<svg className="arches" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice">
				<g fill="none" stroke="#c8b070" strokeWidth="3">
					{[120, 330, 850, 1060].map((x) => (
						<path key={x} d={`M${x} 600V270Q${x} 150 ${x + 75} 90Q${x + 150} 150 ${x + 150} 270V600M${x + 14} 600V274Q${x + 14} 166 ${x + 75} 112Q${x + 136} 166 ${x + 136} 274V600M${x + 75} 112V600M${x + 14} 300H${x + 136}M${x + 14} 440H${x + 136}`} />
					))}
				</g>
			</svg>
			<Order side="left" n={4} />
			<Order side="right" n={4} />
		</>
	)
}

export function Caves() {
	const drops = useMemo(() => [11, 23, 34, 68, 79, 91], [])
	return (
		<>
			<svg className="fangs" viewBox="0 0 1280 200" preserveAspectRatio="none">
				<path d="M0 0H1280V40L1250 96 1226 44 1190 150 1160 58 1120 88 1090 40 1040 120 1004 36 930 66 880 24 800 52 740 18 660 44 590 16 520 56 450 22 400 74 352 30 310 134 270 44 226 90 190 40 150 176 112 60 70 108 40 48 0 120Z" />
			</svg>
			{drops.map((x, k) => (
				<div key={x} className="drip" style={{ left: `${x}%`, bottom: `${9 + ((k * 5) % 4) * 4}%` }}>
					<i style={{ animationDuration: `${4.6 + ((k * 7) % 5)}s`, animationDelay: `${-k * 1.7}s` }} />
					<b style={{ animationDuration: `${4.6 + ((k * 7) % 5)}s`, animationDelay: `${-k * 1.7}s` }} />
				</div>
			))}
		</>
	)
}

/** One eye of something too big to see all of: `open` from 0 (asleep) to 1. */
export function Eye({ side, open, fill = 'dagon-eye', slit = 11 }: { side: 'l' | 'r'; open: number; fill?: string; slit?: number }) {
	return (
		<svg className={'eye ' + side} viewBox="-160 -90 320 180">
			<g className="lid" style={{ transform: `scaleY(${0.035 + open * 0.965})` }}>
				<path fill={`url(#${fill})`} d="M-150 14C-90-62 60-78 150-10 80 66-70 74-150 14Z" />
				<ellipse cx="4" cy="-2" rx={slit} ry="56" fill="#020604" />
			</g>
			<path className="brow" d="M-156 6C-92-74 62-92 156-20" />
			<path className="brow low" d="M-140 34C-70 88 70 80 140 14" />
		</svg>
	)
}
/** What the scenes' pictures are painted with. */
export function SceneDefs() {
	return (
		<svg width="0" height="0" style={{ position: 'absolute' }}>
			<defs>
				<radialGradient id="candle-halo">
					<stop offset="0" stopColor="#ffd890" stopOpacity=".75" />
					<stop offset=".35" stopColor="#ffb050" stopOpacity=".34" />
					<stop offset="1" stopColor="#ff9030" stopOpacity="0" />
				</radialGradient>
				<radialGradient id="dagon-eye">
					<stop offset="0" stopColor="#f4ffb0" />
					<stop offset=".35" stopColor="#b8d83c" />
					<stop offset="1" stopColor="#1c4a28" />
				</radialGradient>
				<radialGradient id="hydra-eye">
					<stop offset="0" stopColor="#fff0c8" />
					<stop offset=".35" stopColor="#ff9a4a" />
					<stop offset="1" stopColor="#5a1430" />
				</radialGradient>
			</defs>
		</svg>
	)
}

/** Only the eyes show, one on either side of the map. */
function Sleeper({ open }: { open: number }) {
	return (
		<div className={'sleeper' + (open >= 1 ? ' awake' : '')}>
			<div className="deep-glow" />
			<Eye side="l" open={open} />
			<Eye side="r" open={open} />
		</div>
	)
}

export function LairScene({ g, intro }: { g: Game; intro?: boolean }) {
	const stirs = dagonStirs(g)
	const place = intro || g.act.stage === 1 ? 'hall' : g.act.stage === 2 ? 'caves' : 'depths'
	return (
		<div className={`lair-scene ${place}` + (intro ? ' intro' : '')} aria-hidden>
			<SceneDefs />
			{place === 'hall' && <Hall />}
			{place !== 'hall' && <Caves />}
			{place === 'depths' && stirs != null && <Sleeper open={stirs} />}
			{place !== 'hall' && (
				<div className={'flood-tide reef s' + (place === 'depths' ? 3 : 2)}>
					<div className="wave" />
					<div className="wave w2" />
					<div className="wave w3" />
				</div>
			)}
		</div>
	)
}
