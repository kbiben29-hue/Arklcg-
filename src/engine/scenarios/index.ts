// The scenarios of The Innsmouth Conspiracy. Looked up lazily so the modules can import the engine.
import type { Scenario } from '../scenario'
import { pit } from './pit'
import { elina } from './elina'
import { deep } from './deep'
import { reef } from './reef'
import { gear } from './gear'
import { fog } from './fog'
import { lair } from './lair'
import { maelstrom } from './maelstrom'

let REG: Record<string, Scenario> | null = null
export function scenarioOf(id: string): Scenario {
	REG ??= Object.fromEntries([pit, elina, deep, reef, gear, fog, lair, maelstrom].map((s) => [s.id, s]))
	const s = REG[id]
	if (!s) throw new Error('Unknown scenario ' + id)
	return s
}
export function allScenarios(): Scenario[] {
	scenarioOf('the_pit_of_despair')
	return Object.values(REG!)
}
