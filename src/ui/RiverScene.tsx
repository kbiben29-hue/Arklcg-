import type { Game } from '../engine/engine'
/** River of Blood's Waterfront, behind the table (step 11c draws it). */
export function RiverScene({ g }: { g: Game }) {
	return <div className={'waterfront ' + (g.agenda.stage % 2 ? 'day' : 'night')} aria-hidden />
}
