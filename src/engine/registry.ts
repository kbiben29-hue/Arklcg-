// Step handlers added by scenario modules. Kept in a module with no imports so it is ready
// before the scenario modules (which import the engine) are evaluated.
import type { Game, Investigator, Step } from './types'

export const STEP: Record<string, (g: Game, s: Step, i: Investigator | undefined) => void> = {}
/** Scenario modules add their own step kinds here. */
export function defineStep(k: string, f: (g: Game, s: Step, i: Investigator | undefined) => void) {
	STEP[k] = f
}
