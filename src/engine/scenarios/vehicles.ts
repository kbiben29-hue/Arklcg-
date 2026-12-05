// Vehicles (Devil Reef's Fishing Vessel, the cars in Horror in High Gear).
// An investigator in a vehicle is at the vehicle's location and moves with it.
import { active, connected, loc, locName, moveTo, nameOf, say, type Game, type Investigator, type Vehicle } from '../engine'

export const vehicleOf = (g: Game, i: Investigator) => g.vehicles.find((v) => v.id === i.vehicle) ?? null
export const riders = (g: Game, v: Vehicle) => active(g).filter((i) => i.vehicle === v.id)
export const vehicleAt = (g: Game, locId: string | null) => g.vehicles.filter((v) => v.loc === locId)

export function enterVehicle(g: Game, i: Investigator, v: Vehicle) {
	i.vehicle = v.id
	i.used.push('vehicle@round')
	i.breathed = true
	say(g, `${i.name} climbs into ${nameOf(v.code)}.`)
}
export function leaveVehicle(g: Game, i: Investigator, voluntary = true) {
	const v = vehicleOf(g, i)
	if (!v) return
	i.vehicle = null
	if (voluntary) i.used.push('vehicle@round')
	if (v.driver === i.idx) v.driver = riders(g, v)[0]?.idx ?? null
	say(g, `${i.name} leaves ${nameOf(v.code)}.`)
}
/** Move a vehicle (and everyone in it) to a location. */
export function driveTo(g: Game, v: Vehicle, to: string) {
	const from = v.loc
	v.loc = to
	say(g, `${nameOf(v.code)} moves to ${locName(loc(g, to))}.`)
	for (const i of riders(g, v)) {
		moveTo(g, i, to)
		i.breathed = true
	}
	void from
}
export const vehicleTargets = (g: Game, v: Vehicle, f: (id: string) => boolean = () => true) => connected(g, v.loc).filter(f)
