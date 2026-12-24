// Blood Money: what stands behind the table, and in the intro. Howard Wilkes's penthouse with the band playing under the
// chandeliers; then the blood starts: the lamps die, the moon in the windows turns red and the guests are something else.
// Only transforms and opacity move (phones).
import { type CSSProperties } from 'react'
import { type Game } from '../engine/engine'

/** The music has stopped: the frenzy (agenda 2) or Howard Wilkes himself (act 3), whichever comes first. */
export const partyOver = (g: Game) => g.act.stage >= 3 || g.agenda.stage >= 2

function Chandelier({ k }: { k: number }) {
	return (
		<svg className={'chandelier c' + k} viewBox="0 0 200 190" style={{ animationDelay: `${-k * 2.3}s` }}>
			<path className="brass" d="M98 0h4v70h-4ZM100 66q-62 4-74 40h8q14-28 66-32 52 4 66 32h8q-12-36-74-40ZM60 84h80l-8 12H68Z" />
			<path className="crystal" d="M36 112q64 44 128 0M54 104q46 60 92 0M100 100v56" />
			{[30, 65, 100, 135, 170].map((x) => <circle key={x} className="flame" cx={x} cy={x === 100 ? 90 : 100 - Math.abs(x - 100) / 14} r="6" />)}
		</svg>
	)
}
/** Somebody with a glass. */
const Guest = ({ x, k }: { x: number; k: number }) => (
	<svg className={'guest' + (k % 2 ? ' gown' : '')} viewBox="0 0 110 260" style={{ left: `${x}%`, animationDelay: `${-k * 1.3}s`, '--h': 0.88 + ((k * 3) % 4) * 0.05 } as CSSProperties}>
		<path d={k % 2 ? 'M52 12c14 0 21 10 20 23-1 10-5 16-9 20 14 6 18 18 17 36l-6 28 26 141H8l24-141-5-28c-1-18 5-30 18-36-6-5-10-12-10-21 0-13 6-22 17-22Z' : 'M54 10c14 0 21 10 20 24-1 10-5 17-10 21 18 5 26 16 27 36l4 72H83l-5 97H34l-6-97H15l4-72c2-20 10-31 27-36-6-5-10-12-10-22 0-14 6-23 18-23Z'} />
		<path className="arm" d="M80 84l22-22-4-14 8-2 4 20-24 38Z" />
		<path className="glass" d="M94 28h16q0 16-7 17v9h-3v-9q-6-1-6-17Z" />
	</svg>
)
/** The band: a double bass, a cornet, a piano. */
const Band = () => (
	<svg className="band" viewBox="0 0 420 240">
		<path d="M250 240V150q0-14 16-16l70-6q36-30 78-16v128Z" />
		<g className="plays">
			<path d="M226 78c12 0 18 9 17 20-1 9-4 14-8 17 15 5 21 15 22 31l3 94h-68l3-94c1-16 8-26 22-31-5-4-9-10-9-18 0-11 6-19 18-19Z" />
			<path d="M214 100l-46-12-12-10v30l12-8 46 8ZM206 134l-24-30 8-6 26 26Z" />
		</g>
		<g className="plays p2">
			<path d="M106 40c13 0 20 9 19 22-1 9-4 15-9 19 17 5 24 17 25 34l4 125H68l4-125c1-17 9-29 25-34-6-5-10-11-10-20 0-13 7-21 19-21Z" />
			<path d="M52 24h7l3 92c20 6 26 18 22 32-3 10-3 14 4 24 14 22 4 68-32 68s-46-46-32-68c7-10 7-14 4-24-4-14 2-26 22-32Z" />
		</g>
	</svg>
)
/** One of the guests, later. */
const Thing = ({ x, k }: { x: number; k: number }) => (
	<svg className="thing" viewBox="0 0 170 200" style={{ left: `${x}%`, animationDelay: `${-k * 2.1}s`, '--h': 0.9 + (k % 3) * 0.1, '--f': k % 2 ? -1 : 1 } as CSSProperties}>
		<path d="M62 26c14-10 32-4 36 10 3 11-1 20-9 27 26 6 40 26 42 54l24 38-6 24-8-2 2-18-22-26 4 67H40l6-66-20 34 4 26-9 3-9-30 22-50c3-28 12-44 30-50-10-6-16-14-14-24 1-8 6-13 12-17Z" />
		<circle className="eye" cx="74" cy="42" r="3.4" />
		<circle className="eye" cx="87" cy="41" r="3.4" />
	</svg>
)

export function PartyScene({ g, intro }: { g: Game; intro?: boolean }) {
	const over = !intro && partyOver(g)
	return (
		<div className={'party-scene ' + (over ? 'over' : 'on') + (intro ? ' intro' : '')} aria-hidden>
			<div className="wall" />
			<div className="windows">
				<div className="moon" />
				<svg viewBox="0 0 1280 330" preserveAspectRatio="xMidYMax slice">
					<path className="city" d="M0 330V236h60v-34h44v22h50v-60h36v-22h14v22h30v76h70v-40h56v24h60v-84h44v-30h10v30h40v96h66v-36h60v20h64v-66h52v52h50v-88h26l12-34 12 34h26v104h70v-44h62v28h60v-58h50v40h90V330Z" />
					<path className="lit" d="M168 184h8v8h-8ZM190 210h8v8h-8ZM474 160h8v8h-8ZM500 190h8v8h-8ZM474 222h8v8h-8ZM752 206h8v8h-8ZM876 180h8v8h-8ZM898 214h8v8h-8ZM1096 226h8v8h-8ZM78 226h8v8h-8Z" />
				</svg>
				<div className="mullions" />
			</div>
			<div className="ground" />
			{!over && (
				<>
					<div className="pool-light" />
					{!intro && <Band />}
					{!intro && [36, 47, 60, 71, 82, 92].map((x, k) => <Guest key={x} x={x} k={k} />)}
				</>
			)}
			{over && (
				<>
					<div className="curtain l" />
					<div className="curtain r" />
					<div className="blood-pool" />
					{[4, 24, 70, 87].slice(0, g.agenda.stage >= 3 ? 4 : 3).map((x, k) => <Thing key={x} x={x} k={k} />)}
				</>
			)}
			{[0, 1, 2].map((k) => <Chandelier key={k} k={k} />)}
			<div className="hush" />
		</div>
	)
}
