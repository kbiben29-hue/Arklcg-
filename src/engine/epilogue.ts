// The Innsmouth Conspiracy — the Epilogue (campaign guide step `tic_epilogue`), and the summary of a whole campaign.
// No table: the drive home, the fourteen memories checked one by one, then Flashback XV if every one was recovered, else
// the shorter ending. Only a thwarted plot leads here (`maelApply`). Step → campaign_ended. The summary reads any
// finished log, won or lost. Pure data in, data out.

/** What the Epilogue and the summary read from the Innsmouth campaign log. */
export interface EndLog {
	investigators: string[]
	memories: string[]
	flags: string[]
	notes: string[]
	trauma: { physical: number; mental: number }[]
	spendable?: number[]
	xp?: number[]
	step: string
}

/** The entries the guide checks under "Recovered Memories", in the order of their Flashbacks (I–XIV). */
export const MEMORIES = [
	'a meeting with Thomas Dawson',
	'a battle with a horrifying devil',
	'a decision to stick together',
	'an encounter with a secret cult',
	'a deal with Joe Sargent',
	'a followed lead',
	'an intervention',
	'a jailbreak',
	'discovery of a strange idol',
	'discovery of an unholy mantle',
	'discovery of a mystical relic',
	'a conversation with Mr. Moore',
	'the lifecycle of a "Deep One"',
	'a stinging betrayal',
]
export const recovered = (l: Pick<EndLog, 'memories'>) => MEMORIES.map((m) => l.memories.includes(m))
export const allRecovered = (l: Pick<EndLog, 'memories'>) => recovered(l).every(Boolean)

export type EpiloguePage = 'epilogue_1' | 'memories' | 'flashback_15' | 'epilogue_2'
export const epiloguePages = (l: Pick<EndLog, 'memories'>): EpiloguePage[] => ['epilogue_1', 'memories', allRecovered(l) ? 'flashback_15' : 'epilogue_2']

/** Close the campaign after the Epilogue. Applying it twice changes nothing. */
export function epilogueApply<L extends EndLog>(l: L): L {
	if (l.step !== 'tic_epilogue') return l
	return {
		...l,
		notes: [...l.notes, ...(allRecovered(l) ? ['Every memory was recovered. Y’ha-nthlei was not the home of the Deep Ones: it was just one of many.'] : [])],
		flags: [...new Set([...l.flags, 'tic_epilogue', ...(allRecovered(l) ? ['flashback_xv'] : [])])],
		step: 'campaign_ended',
	}
}

export type Outcome = 'won' | 'cost' | 'flood' | 'drowned'
/** How the campaign ended, or null while it is still being played. `cost`: the flood began, but Y'ha-nthlei was hurt. */
export function outcomeOf(l: Pick<EndLog, 'flags' | 'step'>): Outcome | null {
	const has = (f: string) => l.flags.includes(f)
	if (has('deep_ones_have_flooded_the_earth') || has('lost_the_campaign')) return 'drowned'
	if (has('plot_of_the_deep_ones_was_thwarted')) return 'won'
	if (has('agent_harpers_mission_is_complete_at_what_cost') || has('riches_of_the_deep_are_destroyed_at_what_cost')) return 'cost'
	if (has('flood_has_begun')) return 'flood'
	return l.step === 'campaign_ended' ? 'drowned' : null
}

export type Chapter = { name: string; text: string; good: boolean | null }
/** The campaign as it went, a line for every scenario the log knows was played. */
export function chapters(l: Pick<EndLog, 'flags'>): Chapter[] {
	const has = (f: string) => l.flags.includes(f)
	const played = (mark: string) => l.flags.some((f) => f.startsWith(mark + ':'))
	const out: Chapter[] = []
	const add = (on: boolean, name: string, text: string, good: boolean | null = null) => void (on && out.push({ name, text, good }))
	add(played('pit'), 'The Pit of Despair', 'You woke in the dark, with the tide coming in and nothing left of the last weeks.')
	add(has('mission_succeeded') || has('mission_failed'), 'The Vanishing of Elina Harper', has('mission_succeeded') ? 'You named the kidnapper and brought Agent Harper back.' : 'The kidnapper got away, and Agent Harper stayed missing.', has('mission_succeeded'))
	add(played('deep'), 'In Too Deep', has('made_it_safely_to_their_vehicles') ? 'You made it to your vehicles before the streets went under.' : 'The rising tide caught you in the streets of Innsmouth.', has('made_it_safely_to_their_vehicles'))
	const slain = has('terror_of_devil_reef_is_dead')
	const keys = ['purple', 'white', 'black'].filter((k) => has(`${k}_key_kept`)).length
	add(has('devil_reef'), 'Devil Reef', `${slain ? 'The Terror of Devil Reef is dead' : 'The Terror of Devil Reef still lives'}; you kept ${keys ? `${keys} of the 3 relic keys` : 'none of the relic keys'}.`, slain)
	add(has('horror_in_high_gear'), 'Horror in High Gear', has('reached_falcon_point_before_sunrise') ? 'You reached Falcon Point before sunrise.' : 'The sun was already up when you reached Falcon Point.', has('reached_falcon_point_before_sunrise'))
	add(has('a_light_in_the_fog'), 'A Light in the Fog', has('lost_the_campaign') ? 'The sea took the tunnels under the lighthouse, and you with them.' : has('possess_the_key_to_yhanthlei') || has('possess_a_map_of_yhanthlei') ? `You left the lighthouse with ${[has('possess_a_map_of_yhanthlei') && 'a map of', has('possess_the_key_to_yhanthlei') && 'the key to'].filter(Boolean).join(' and ')} Y’ha-nthlei.` : 'You got out from under the lighthouse with your lives.', !has('lost_the_campaign'))
	const stopped = has('orders_ritual_was_disrupted')
	add(has('the_lair_of_dagon'), 'The Lair of Dagon', `${stopped ? 'You broke up the Order’s ritual' : 'The Order finished its ritual'}, and Dagon ${has('dagon_has_awakened') ? 'woke' : 'slept on'}.`, stopped && !has('dagon_has_awakened'))
	const end = outcomeOf({ flags: l.flags, step: '' })
	add(
		has('into_the_maelstrom'),
		'Into the Maelstrom',
		(end === 'drowned' ? 'The ritual was completed.' : `You came back from Y’ha-nthlei. ${end === 'won' ? 'The sun and the moon let go of each other.' : 'The sun and the moon stayed locked together.'}`) +
			(has('agent_harpers_mission_is_complete') || has('agent_harpers_mission_is_complete_at_what_cost') ? ' Agent Harper has what she came for.' : has('riches_of_the_deep_are_lost_forever') || has('riches_of_the_deep_are_destroyed_at_what_cost') ? ' The riches of the deep are buried with the vault.' : ''),
		end === 'won',
	)
	return out
}

/** What became of each investigator at the end. The flood kills everyone. */
export function fateOf(l: EndLog, k: number): 'killed' | 'insane' | 'alive' {
	const c = l.investigators[k]
	if (outcomeOf(l) === 'drowned' || l.flags.includes(`killed:${c}`)) return 'killed'
	return l.flags.includes(`insane:${c}`) ? 'insane' : 'alive'
}
