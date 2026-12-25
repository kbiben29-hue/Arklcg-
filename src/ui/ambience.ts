// What is heard on every screen, for the player at the table and for a friend on another device.
import { useEffect } from 'react'
import { isOtherworld, lightBelow, type Game } from '../engine/engine'
import { plantPlace } from './PlantScene'
import { partyOver } from './PartyScene'
import { play, unlockAudio, type setAmbience } from './sound'

/** A small sound under every tap (and the first tap wakes the audio up). */
export function useTapSounds() {
	useEffect(() => {
		const tap = (e: Event) => {
			unlockAudio()
			if (e.type !== 'pointerdown') return
			const el = (e.target as HTMLElement | null)?.closest?.('button, .btn, .card, .hand-card, .art, [role="button"]')
			if (!el) return
			if (el.matches('button, .btn')) play((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true' ? 'dull' : 'tap')
			else play('flick')
		}
		window.addEventListener('pointerdown', tap, true)
		window.addEventListener('keydown', tap, true)
		return () => {
			window.removeEventListener('pointerdown', tap, true)
			window.removeEventListener('keydown', tap, true)
		}
	}, [])
}

export function ambienceFor(screen: string, game: Game | null): Parameters<typeof setAmbience>[0] {
	const vale = game?.campaign === 'fhv'
	const mine = game?.scenario === 'written_in_rock'
	const woods = game?.scenario === 'the_twisted_hollow'
	const rain = game?.scenario === 'dawn_of_the_second_day'
	const house = game?.scenario === 'hemlock_house'
	const farm = game?.scenario === 'the_longest_night'
	const morning = game?.scenario === 'dawn_of_the_final_day'
	const heath = game?.scenario === 'the_silent_heath'
	const evening = game?.scenario === 'the_final_evening'
	const town = game?.scenario === 'the_vanishing_of_elina_harper' || game?.scenario === 'in_too_deep'
	const reef = game?.scenario === 'devil_reef'
	// A Light in the Fog: the cliff and its foghorn, or the drowned tunnels once most of the investigators are down there
	const light = game?.scenario === 'a_light_in_the_fog'
	const below = !!game && light && lightBelow(game)
	const road = game?.scenario === 'horror_in_high_gear'
	// The Lair of Dagon: the Order chanting in its hall, the caves under it, and the dark where Dagon breathes
	// Into the Maelstrom: the water turning about the Gateway, the city singing, then the sea on the move
	const lair = game?.scenario === 'into_the_maelstrom' ? (game.agenda.stage === 3 ? 'cataclysm' : game.act.stage === 1 ? 'maelstrom' : 'yhanthlei') : game?.scenario === 'the_lair_of_dagon' ? (game.act.stage === 1 ? 'order' : game.act.stage === 2 ? 'undertow' : 'dagon') : null
	const traces = game?.scenario === 'traces_to_nowhere'
	const job = game?.scenario === 'one_last_job'
	// Children of Blood: River of Blood by day or by night; New Horizons: the plant, the tunnels, the lair, wherever most of you are
	const blood = game?.scenario === 'river_of_blood' ? (game.agenda.stage % 2 ? 'waterfront' : 'bloodmoon') : game?.scenario === 'new_horizons' ? { floor: game.horizon?.night ? 'afterhours' : game.act.stage > 1 ? 'closing' : 'packing', tunnels: 'burrow', brood: 'brood' }[screen === 'intro' ? 'floor' : plantPlace(game)] as 'packing' | 'afterhours' | 'closing' | 'burrow' | 'brood' : game?.scenario === 'blood_money' ? (partyOver(game) ? 'bloodmoon' : 'penthouse') : null
	// Traces to Nowhere: the Otherworld's bed once most of the investigators are beyond the Black Door
	const here = traces && game ? game.invs.filter((i) => !i.defeated && !i.resigned) : []
	const beyond = here.filter((i) => isOtherworld(game!.locs.find((l) => l.id === i.loc)?.code ?? '')).length * 2 > here.length
	return screen === 'evening' ? 'feast' : screen === 'second' ? 'dance' : (screen === 'finalEvening' || screen === 'fate') ? 'commons' : screen === 'cobPrologue' || screen === 'cobInterlude' || screen === 'cobEpilogue' || screen === 'cobReinforce' || screen === 'cobUpgrade' || screen === 'cobChoice' ? 'bloodmoon' : screen === 'play' || screen === 'intro' ? (blood ? blood : traces ? (beyond ? 'otherworld' : 'arkham') : job ? 'gangland' : road ? 'road' : light ? (below ? 'grotto' : 'lighthouse') : lair ? lair : reef ? 'reef' : town ? 'innsmouth' : evening ? 'commons' : mine ? 'mine' : woods ? 'forest' : rain ? 'rain' : house ? 'house' : farm ? 'farm' : morning ? 'morning' : heath ? 'heath' : vale ? 'vale' : 'caves') : screen === 'reinforce' ? 'morning' : screen === 'ticReinforce' || screen === 'upgrade' || screen === 'truths' || screen === 'syzygy' ? 'innsmouth' : screen === 'beneath' ? 'reef' : screen === 'ticEpilogue' ? 'homeward' : screen === 'prologue' || screen === 'tdcReinforce' || screen === 'offer' ? 'arkham' : 'menu'
}
