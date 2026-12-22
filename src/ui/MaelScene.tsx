// Into the Maelstrom: what stands behind the table, and in the intro. Two places: the whirlpool in the tunnels around the
// Gateway, and Y'ha-nthlei itself, with Hydra and Dagon on either side of the map. The sun and the moon close in on each
// other as the agenda advances; the water falls as the city is drained. Only transforms and opacity move (phones).
import { useMemo } from 'react'
import { MAEL, slumbering, type Game } from '../engine/engine'
import { Caves, Eye, SceneDefs } from './LairScene'

/** How far open the eyes of Dagon or Hydra are: a slit that widens with doom while asleep, wide awake, narrowing again as
 * they are hurt. Null while they are not in play. */
export function ancientStirs(g: Game, who: 'dagon' | 'hydra'): { open: number; awake: boolean } | null {
	const codes = who === 'dagon' ? [MAEL.dagon, MAEL.dagonAwake] : [MAEL.hydra, MAEL.hydraAwake]
	const e = g.enemies.find((x) => codes.includes(x.code))
	if (!e) return null
	if (slumbering(e)) return { open: Math.min(1, e.doom / 4) * 0.35, awake: false }
	return { open: 1 - 0.5 * Math.min(1, e.damage / (4 * g.invs.length)), awake: true }
}
/** The share of the city still under water. */
export const drowned = (g: Game) => (g.locs.length ? g.locs.reduce((n, l) => n + l.flood, 0) / (2 * g.locs.length) : 0)

/** The maelstrom: arms of water turning about the Gateway. */
export function Vortex() {
	const arms = useMemo(
		() =>
			Array.from({ length: 9 }, (_, k) => {
				const pts = Array.from({ length: 30 }, (_, n) => {
					const r = 46 + n * 15
					const a = (k * 2 * Math.PI) / 9 + Math.log(r / 46) * 2.1
					return `${(500 + r * Math.cos(a)).toFixed(0)} ${(500 + r * Math.sin(a)).toFixed(0)}`
				})
				return 'M' + pts.join('L')
			}),
		[],
	)
	return (
		<div className="vortex">
			<svg viewBox="0 0 1000 1000">
				{arms.map((d, k) => (
					<path key={k} d={d} fill="none" stroke={k % 3 ? '#4fb0a8' : '#c4f0dc'} strokeWidth={k % 3 ? 22 : 4} strokeLinecap="round" strokeLinejoin="round" opacity={k % 3 ? 0.16 : 0.5} />
				))}
			</svg>
			<div className="throat" />
		</div>
	)
}

/** The sun and the moon as they look from under the sea: apart, touching, one over the other, or let go again. */
function Alignment({ stage }: { stage: 1 | 2 | 3 | 'broken' }) {
	return (
		<div className={'alignment a-' + stage}>
			<div className="corona" />
			<div className="sun" />
			<div className="moon" />
		</div>
	)
}

/** A row of the city: terraces, horns, domes and gates that lean the wrong way, with lights in some of the windows. */
function skyline(seed: number, base: number, lo: number, hi: number) {
	let s = seed
	const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
	let d = `M-20 ${base}`
	const lights: { x: number; y: number; k: number }[] = []
	for (let x = -20, n = 0; x < 1300; n++) {
		const w = 54 + r() * 74
		const h = lo + r() * (hi - lo)
		const lean = (r() - 0.5) * 34
		const top = base - h
		const kind = Math.floor(r() * 5)
		if (kind === 0) {
			// a stepped terrace
			d += `V${base - h * 0.4}H${x + w * 0.14}V${base - h * 0.68}H${x + w * 0.3}V${top}H${x + w * 0.7}V${base - h * 0.68}H${x + w * 0.86}V${base - h * 0.4}H${x + w}V${base}`
		} else if (kind === 1) {
			// a horn
			d += `C${x + w * 0.3} ${base - h * 0.4} ${x + w * 0.42} ${base - h * 0.8} ${x + w * 0.5 + lean * 1.5} ${top - 26}C${x + w * 0.62} ${base - h * 0.7} ${x + w * 0.74} ${base - h * 0.35} ${x + w} ${base}`
		} else if (kind === 2) {
			// a dome on a drum
			d += `L${x + 7} ${base - h * 0.62}H${x + w * 0.12}C${x + w * 0.1} ${top} ${x + w * 0.9} ${top} ${x + w * 0.88} ${base - h * 0.62}H${x + w - 7}L${x + w} ${base}`
		} else if (kind === 3) {
			// two pillars and a lintel
			d += `L${x + lean * 0.3} ${top}H${x + w}V${base}H${x + w * 0.76}V${base - h * 0.62}Q${x + w * 0.5} ${top + 12} ${x + w * 0.24} ${base - h * 0.62}V${base}H${x + w}`
		} else {
			// a leaning obelisk, swollen in the middle
			d += `C${x + lean - 4} ${base - h * 0.5} ${x + w * 0.16 + lean} ${base - h * 0.8} ${x + w * 0.24 + lean} ${top + 18}L${x + w * 0.46 + lean * 1.3} ${top - 14}L${x + w * 0.7 + lean} ${top + 18}C${x + w * 0.8 + lean} ${base - h * 0.8} ${x + w + lean + 4} ${base - h * 0.5} ${x + w} ${base}`
		}
		if (kind !== 1 && kind !== 3) for (let i = 0; i < 5; i++) if (r() < 0.62) lights.push({ x: x + w * (0.34 + r() * 0.32) + (kind === 4 ? lean * 0.5 : 0), y: base - h * (0.16 + r() * 0.62), k: Math.floor(r() * 3) })
		x += w
	}
	return { d: d + 'V400H-20Z', lights }
}
const FAR = skyline(77, 330, 110, 250)
const NEAR = skyline(4021, 390, 60, 170)

function City() {
	return (
		<div className="city">
			<div className="shaft" style={{ left: '34%' }} />
			<div className="shaft s2" style={{ left: '56%' }} />
			<svg className="far" viewBox="0 0 1280 400" preserveAspectRatio="xMidYMax slice">
				<path d={FAR.d} />
				{FAR.lights.map((l, k) => (
					<ellipse key={k} className={'w' + l.k} cx={l.x} cy={l.y} rx="1.8" ry="3.4" />
				))}
			</svg>
			<svg className="near" viewBox="0 0 1280 400" preserveAspectRatio="xMidYMax slice">
				<path d={NEAR.d} />
				{NEAR.lights.map((l, k) => (
					<ellipse key={k} className={'w' + l.k} cx={l.x} cy={l.y} rx="2.4" ry="4.4" />
				))}
			</svg>
		</div>
	)
}

/** Its people, going about their business over the roofs. */
function Swimmer({ k }: { k: number }) {
	const back = k % 2 === 1
	return (
		<div className={'swimmer' + (back ? ' back' : '')} style={{ top: `${[24, 47, 33, 58, 17][k]}%`, animationDuration: `${[31, 44, 38, 27, 52][k]}s`, animationDelay: `${[-6, -20, -31, -12, -40][k]}s` }}>
			{/* a hunched head, one long arm reaching, the other trailing, two legs in a frog's kick, webbed at the ends */}
			<svg viewBox="0 0 130 60" width={[66, 44, 36, 78, 32][k]}>
				<path d="M96 20C98 12 108 9 115 14 121 18 120 26 113 28 107 30 101 29 97 27 98 31 104 36 112 38L124 36 119 41 127 43 118 45 122 50 112 46C100 45 90 38 86 33 78 36 68 36 60 33 50 32 42 26 36 17L22 19 9 12 13 20 3 22 13 25 8 32 20 27 34 27C38 34 44 38 50 39 40 40 32 44 27 52L14 50 18 55 9 59 21 58 31 58C38 52 46 47 56 47 66 47 74 43 80 38 84 32 90 26 96 20ZM74 21C68 13 58 8 46 9L38 4 41 10 35 13 46 15C54 14 62 18 68 24Z" />
			</svg>
		</div>
	)
}

function Bubbles() {
	return (
		<>
			{[13, 22, 37, 48, 61, 70, 79, 88].map((x, k) => (
				<i key={x} className="bubble" style={{ left: `${x}%`, width: 4 + ((k * 5) % 4) * 2, height: 4 + ((k * 5) % 4) * 2, animationDuration: `${9 + ((k * 7) % 6)}s`, animationDelay: `${-k * 2.3}s` }} />
			))}
		</>
	)
}

export function MaelScene({ g, intro }: { g: Game; intro?: boolean }) {
	const city = !intro && g.act.stage >= 2
	const flood = !intro && g.agenda.stage === 3
	const sky = g.mael?.done.includes('v1') ? 'broken' : intro ? 1 : (Math.min(3, g.agenda.stage) as 1 | 2 | 3)
	const hydra = city ? ancientStirs(g, 'hydra') : null
	const dagon = city ? ancientStirs(g, 'dagon') : null
	return (
		<div className={'lair-scene mael-scene ' + (city ? 'yhanthlei' : 'tunnels') + (flood ? ' flood' : '') + (intro ? ' intro' : '')} aria-hidden>
			<SceneDefs />
			{!intro && <Alignment stage={sky} />}
			{(!city || flood) && <Vortex />}
			{city ? <City /> : <Caves />}
			{city && (
				<>
					{Array.from({ length: flood ? 5 : 3 }, (_, k) => <Swimmer key={k} k={k} />)}
					<Bubbles />
					{flood && (
						<svg className="leviathan" viewBox="0 0 900 260">
							<path d="M890 120C850 60 760 50 690 74 560 40 400 60 280 104 190 128 120 110 60 40 66 90 84 122 110 142 78 160 50 190 34 236 110 210 190 176 290 172 420 206 580 214 700 176 780 184 860 172 890 120ZM560 58C540 20 500 6 460 4 480 26 486 46 486 62Z" />
						</svg>
					)}
				</>
			)}
			{hydra && (
				<div className={'sleeper hydra' + (hydra.awake ? ' awake' : '')}>
					<div className="deep-glow" />
					<Eye side="l" open={hydra.open} fill="hydra-eye" slit={20} />
				</div>
			)}
			{dagon && (
				<div className={'sleeper dagon' + (dagon.awake ? ' awake' : '')}>
					<div className="deep-glow" />
					<Eye side="r" open={dagon.open} />
				</div>
			)}
			{!intro && (
				<div className="flood-tide reef" style={{ height: `${6 + 26 * drowned(g)}%` }}>
					<div className="wave" />
					<div className="wave w2" />
					<div className="wave w3" />
				</div>
			)}
		</div>
	)
}

// ---------------------------------------------------------------- the Epilogue
/** The marks on Thomas Dawson's chart: name, place on the sheet, and whether he knew exactly where. */
const MARKS: [string, number, number, boolean][] = [
	['P’tha’wei', 560, 120, true], ['Yhe’nthalla', 575, 470, true], ['R’lyeh', 190, 560, true], ['Th’all-iewa', 1090, 500, true],
	['', 860, 250, false], ['', 330, 330, false], ['', 960, 620, false], ['', 480, 610, false], ['', 90, 250, false], ['', 1190, 210, false], ['', 640, 285, false], ['', 270, 130, false], ['', 820, 90, false],
]
/** The drive home: an empty road, the trees going by, the mirror. Flashback XV: the chart on Dawson's desk. */
export function Homeward({ chart, calm, tall }: { chart?: boolean; calm?: boolean; tall?: boolean }) {
	return (
		<div className={'homeward' + (chart ? ' charted' : '') + (calm ? ' calm' : '')} aria-hidden>
			<div className="night-road rolling">
				<div className="moon" />
				<div className="trees far" />
				<div className="trees" />
			</div>
			<svg className="lane" viewBox="0 0 1280 400" preserveAspectRatio="xMidYMax slice">
				<path d="M600 0H680L1120 400H160Z" fill="#0b0d12" />
				<path className="dash" d="M640 6V400" stroke="#d8c890" strokeWidth="9" strokeDasharray="46 54" fill="none" />
				<path d="M600 0 160 400M680 0 1120 400" stroke="#8a8468" strokeWidth="3" fill="none" opacity=".5" />
			</svg>
			<div className="mirror">
				<i />
				<i />
			</div>
			<svg className="sea-chart" viewBox={tall ? '290 -40 410 888' : '0 0 1280 720'} preserveAspectRatio="xMidYMid slice">
				<rect x="-300" y="-300" width="1900" height="1400" fill="#cbb98c" />
				<g stroke="#7a6440" strokeWidth="1" opacity=".4" fill="none">
					{Array.from({ length: 12 }, (_, k) => <path key={k} d={`M${k * 116} 0V720M0 ${k * 80}H1280`} />)}
					{Array.from({ length: 16 }, (_, k) => <path key={'r' + k} d={`M880 380L${880 + 1500 * Math.cos((k * Math.PI) / 8)} ${380 + 1500 * Math.sin((k * Math.PI) / 8)}`} />)}
				</g>
				<g fill="none" stroke="#5a4628" strokeWidth="2.4" opacity=".6">
					<path d="M300-10C330 60 420 90 410 150 440 190 380 220 400 270 360 330 300 330 330 380 380 420 440 450 430 520 420 600 370 650 380 730" />
					<path d="M770-10C750 60 790 100 770 160 720 190 760 260 740 310 760 370 830 380 820 450 830 530 880 580 890 640 940 600 960 520 960 450 1000 400 990 340 960 290" />
					<path d="M1070-10C1060 60 1130 120 1100 190 1060 230 1120 280 1090 330M1120 560C1160 530 1230 540 1290 570M1110 600C1120 650 1190 680 1290 690" />
				</g>
				{MARKS.map(([name, x, y, sure], k) => (
					<g key={k} className="mark" style={{ animationDelay: `${0.5 + k * 0.32}s` }}>
						{sure ? <path d={`M${x - 9} ${y - 9}l18 18m0-18-18 18`} stroke="#120d08" strokeWidth="4" /> : <circle cx={x} cy={y} r="22" fill="none" stroke="#120d08" strokeWidth="3" />}
						<text x={x + (sure ? 17 : 0)} y={y + 8} textAnchor={sure ? 'start' : 'middle'} fontSize="25">{sure ? name : k % 2 ? '?' : ''}</text>
					</g>
				))}
				<g className="mark last" style={{ animationDelay: '5.4s' }}>
					<path d="M445 215l20 20m0-20-20 20" stroke="#7a1208" strokeWidth="5" />
					<circle cx="455" cy="225" r="30" fill="none" stroke="#7a1208" strokeWidth="4" />
					<text x="494" y="234" fontSize="29" fill="#7a1208">Y’ha-nthlei</text>
				</g>
			</svg>
		</div>
	)
}
