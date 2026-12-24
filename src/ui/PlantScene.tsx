// New Horizons: what stands behind the table, and in the intro. The meat packing plant with its line running by day and hanging
// still after dark, the tunnels somebody dug under it, and the chamber at the bottom. The picture (and the ambience, App.tsx)
// goes where most of the investigators are. Only transforms and opacity move (phones).
import { type CSSProperties } from 'react'
import { bloodTotal, enemyHp, isBeast, PLANT, plantKey, type Game } from '../engine/engine'
import { Caves } from './LairScene'
import { useStage } from './Stage'

export type PlantPlace = 'floor' | 'tunnels' | 'brood'
export function plantPlace(g: Game): PlantPlace {
	const here = g.invs.filter((i) => !i.defeated && !i.resigned).map((i) => g.locs.find((l) => l.id === i.loc)).filter((l) => !!l)
	const most = (f: (k: string) => boolean) => here.filter((l) => f(plantKey(l.code))).length * 2 > here.length
	if (most((k) => k === 'lair')) return 'brood'
	return most((k) => ['entrance', 'lab', 'locked', 'secret', 'lair'].includes(k)) ? 'tunnels' : 'floor'
}

/** A side of beef on its hook. */
function Side({ k }: { k: number }) {
	return (
		<svg className="side" viewBox="0 0 100 300" style={{ animationDelay: `${-((k * 1.9) % 7)}s`, animationDuration: `${5.6 + ((k * 3) % 4) * 0.7}s` }}>
			<path className="iron" d="M50 0V58q0 15 11 15t10-12" />
			<path className="meat" d="M56 58C48 62 50 76 46 90 32 98 20 114 21 134 22 150 32 156 31 170 24 186 23 212 28 232 32 246 38 252 37 268 38 280 46 286 56 284 64 282 64 270 66 258 70 262 74 274 82 272 90 268 84 250 80 238 84 214 83 188 75 170 73 158 82 148 82 128 82 108 72 96 67 88 68 74 66 60 56 58Z" />
			<path className="fat" d="M46 90C32 98 20 114 21 134 22 150 32 156 31 170 24 186 23 212 28 232 32 246 38 252 37 268 42 250 36 236 35 220 34 200 38 184 41 170 42 154 34 146 34 130 34 112 44 104 50 94Z" />
			<path className="rib" d="M40 178Q60 172 74 184M38 188Q60 182 77 195M37 198Q60 192 79 206M36 208Q59 203 79 217M37 218Q58 214 78 228M39 228Q56 225 72 237" />
		</svg>
	)
}
const LINE = [0, 1, 2, 3, 4, 5, 6]

/** Someone at the block, with a cleaver. */
function Butcher({ side }: { side: 'l' | 'r' }) {
	return (
		<svg className={'butcher ' + side} viewBox="0 0 200 220">
			<path d="M74 40c0-17 10-27 23-27s22 10 22 26c0 13-6 23-12 27 21 5 32 18 34 40l3 70H50l4-72c2-22 12-33 32-38-7-5-12-14-12-26Z" />
			<g className="arm">
				<path d="M126 82l44-28 9 10-44 39ZM160 26l30 8-7 32-30-10Z" />
			</g>
			<path d="M20 168h172v14h-12v38h-14v-38H44v38H30v-38H20Z" />
		</svg>
	)
}

function Floor({ g, intro }: { g: Game; intro?: boolean }) {
	const night = g.horizon!.night
	// the shift goes home when the hatch is opened
	const idle = night || (!intro && g.act.stage > 1)
	const watch = !intro && g.enemies.some((e) => e.code === PLANT.watchman)
	return (
		<>
			<div className="wall" />
			<svg className="panes" viewBox="0 0 1280 260" preserveAspectRatio="xMidYMin slice">
				{[70, 300, 530, 760, 990, 1220].map((x) => (
					<g key={x}>
						<path className="glass" d={`M${x - 78} 250V54Q${x} 4 ${x + 78} 54V250Z`} />
						<path className="lead" d={`M${x - 39} 34V250M${x} 24V250M${x + 39} 34V250M${x - 78} 100H${x + 78}M${x - 78} 150H${x + 78}M${x - 78} 200H${x + 78}M${x - 78} 250V54Q${x} 4 ${x + 78} 54V250Z`} />
					</g>
				))}
			</svg>
			{[9, 41, 72].map((x, k) => (
				<div key={x} className="ray" style={{ left: `${x}%`, animationDelay: `${-k * 4}s` }} />
			))}
			<div className="ground">
				<div className="wet" />
			</div>
			{!idle && (
				<>
					<svg className="wheel" viewBox="-60 -60 120 120">
						<path d="M0-46V46M-46 0H46M-33-33 33 33M33-33-33 33" />
						<circle r="48" />
						<circle r="9" />
					</svg>
					<svg className="wheel small" viewBox="-60 -60 120 120">
						<path d="M0-46V46M-46 0H46" />
						<circle r="46" />
					</svg>
					<Butcher side="l" />
					<Butcher side="r" />
					<div className="steam" />
					<div className="steam s2" />
				</>
			)}
			<div className="rail" />
			<div className={'line' + (idle ? '' : ' running')}>
				{[0, 1].map((half) => (
					<div key={half} className="half">
						{LINE.map((k) => (
							<div key={k} className={'hang' + (night && k === 4 ? ' brushed' : '')} style={{ left: `${((k + 0.5) * 100) / LINE.length}%`, '--s': 0.82 + ((k * 5) % 4) * 0.09 } as CSSProperties}>
								<Side k={k + half * 3} />
							</div>
						))}
					</div>
				))}
			</div>
			{night && (
				<>
					<div className="torch" />
					<div className="between">
						<b />
						<b />
					</div>
				</>
			)}
			{watch && (
				<div className="rounds">
					<div className="lantern" />
					<svg viewBox="0 0 90 220">
						<path d="M45 8c14 0 20 9 20 21h7l-6 6c-1 9-5 16-10 20 19 5 26 18 27 40l3 62h-11l-4 60H18L14 157H4l4-62c1-22 8-35 27-40-5-4-9-11-10-20l-6-6h7C26 17 32 8 45 8Z" />
					</svg>
				</div>
			)}
		</>
	)
}

/** Timber props, bare bulbs and candle ends; the stone sweats, and something in it beats. */
function Tunnels() {
	const { vertical } = useStage()
	const bulbs = vertical ? [[92, 236], [330, 262], [520, 240]] : [[296, 142], [575, 139], [842, 134]]
	return (
		<svg className="props" viewBox={vertical ? '0 0 600 1300' : '0 0 1280 720'} preserveAspectRatio="xMidYMid slice">
			<g className="timber">
				{vertical ? <path d="M14 1000 24 196h24L62 1000ZM542 1000l8-804h24l14 804ZM-20 182l640-12 4 28L-18 212ZM48 290 130 208h30L48 324ZM550 286 470 202h-30l110 118Z" /> : <><path d="M196 720 214 96h26L252 720ZM1040 720l10-624h26l18 624Z" />
				<path d="M150 78l990-14 4 30L152 112ZM240 190 340 104h32L240 226ZM1050 190 950 98h-32l132 128Z" /></>}
			</g>
			<path className="wire" d={vertical ? 'M-10 206Q90 270 210 214T440 214 610 200' : 'M150 116Q300 176 430 110T720 112 960 108 1150 104'} />
			{bulbs.map(([x, y], k) => (
				<g key={x} className="bulb" style={{ animationDelay: `${-k * 3.1}s` }}>
					<circle cx={x} cy={y + 12} r="70" fill="url(#bulb-halo)" />
					<circle cx={x} cy={y + 12} r="5" fill="#ffe9b0" />
				</g>
			))}
			<g className="veins">
				<path d={vertical ? 'M-10 900Q50 850 60 760T130 640 150 540M60 760Q140 780 180 850T300 900M610 860Q540 820 530 720T450 600 440 500M530 720Q460 750 430 840T330 920' : "M-10 640Q90 600 130 520T220 430 250 330M130 520Q200 540 260 610T390 660M1290 610Q1190 590 1150 500T1060 400 1040 300M1150 500Q1080 530 1040 620T900 690"} />
			</g>
			<defs>
				<radialGradient id="bulb-halo">
					<stop offset="0" stopColor="#ffd890" stopOpacity=".6" />
					<stop offset=".3" stopColor="#ffb050" stopOpacity=".22" />
					<stop offset="1" stopColor="#ff9030" stopOpacity="0" />
				</radialGradient>
			</defs>
		</svg>
	)
}

/** One great webbed wing, half folded, reaching out of the dark at the edge of the table. */
function Wing({ side }: { side: 'l' | 'r' }) {
	return (
		<svg className={'wing ' + side} viewBox="0 0 420 560">
			<path className="web" d="M20 560C40 420 60 300 118 176 150 108 214 50 300 14 292 70 306 118 352 150 312 176 298 224 318 280 262 290 232 334 236 398 176 402 134 452 132 560Z" />
			<path className="bone" d="M20 560C40 420 60 300 118 176 150 108 214 50 300 14M118 176Q240 130 352 150M118 176Q220 206 318 280M118 176Q196 272 236 398M118 176Q138 350 132 560" />
		</svg>
	)
}
function Brood({ g }: { g: Game }) {
	const beast = g.enemies.find(isBeast)
	const hurt = beast ? Math.min(1, beast.damage / enemyHp(g, beast)) : 0
	return (
		<div className={'brood-dark' + (beast ? ' awake' : '')} style={{ '--hurt': hurt, '--beat': `${(3.4 - 1.5 * hurt - Math.min(1, bloodTotal(g) / 12) * 0.7).toFixed(2)}s` } as CSSProperties}>
			<div className="pulse" />
			{beast && (
				<>
					<Wing side="l" />
					<Wing side="r" />
				</>
			)}
			{/* what held it, once */}
			<svg className="shackles" viewBox="0 0 1280 180" preserveAspectRatio="xMidYMax slice">
				<path d="M-10 40Q160 170 330 140T520 176M1290 20Q1130 160 960 134T770 172" />
			</svg>
			<div className="pool" />
		</div>
	)
}

export function PlantScene({ g, intro }: { g: Game; intro?: boolean }) {
	const place = intro ? 'floor' : plantPlace(g)
	const night = g.horizon!.night
	if (place === 'floor')
		return (
			<div className={'plant-scene ' + (night ? 'night' : g.act.stage > 1 && !intro ? 'day over' : 'day') + (intro ? ' intro' : '')} aria-hidden>
				<Floor g={g} intro={intro} />
				<div className="hush" />
			</div>
		)
	return (
		<div className={'lair-scene plant-below ' + place} aria-hidden>
			{place === 'brood' ? <Brood g={g} /> : <Tunnels />}
			<Caves />
			<div className="hush" />
		</div>
	)
}
