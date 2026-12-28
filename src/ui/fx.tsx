// Watches the game change and adds production value: sounds plus screen effects
// (shake and red flash on damage, ink flicker on horror, rising water on floods, darkening on monsters).
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { card } from '../data/data'
import { bloodOn, bloodTotal, COBC, inBag, isBeast, isJulia, PLANT, plantKey, lampLit, riverJulia, riverNight, isHoward, isJuliaBack, MONEY, LAIR, LIGHT, MAEL, maxSan, SANCTUMS, slumbering, totalDoom, type Game } from '../engine/engine'
import { partyOver } from './PartyScene'
import { onSoundChange, play, setHeartbeat, setSoundOn, soundOn, type Sfx } from './sound'

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Sound for a card that is revealed: monsters roar, cultists chant, terrors whisper. */
export function cardSound(code: string): [Sfx, ...number[]] | null {
	const c = card(code)
	const tr = (c.traits ?? '').toLowerCase()
	const name = c.name.toLowerCase()
	// Hemlock House: a room comes alive
	if (c.type === 'enemy_location') return ['groan']
	if (c.type === 'enemy') {
		// Children of Blood: Julia, the civilians she hunts, the vermin and the mongrels, the things that feed by night
		if (isJulia({ code })) return ['hiss', 0, 1.2]
		if (code === COBC.civilian) return ['steps']
		// New Horizons: what is chained at the bottom, the manager and his keys, the watchman and his cleaver, the shift, the ones it changed
		if (isBeast({ code })) return ['zburamoarte', 0, 1.2]
		if (code === PLANT.javier) return ['keys', 0, 1.8]
		if (code === PLANT.watchman) return ['cleaver', 0.2, 1.4, 1]
		if (code === PLANT.worker) return ['steps']
		if (code === PLANT.blighted) return ['wheeze', 0, 1.4]
		// Blood Money: the host, Julia again, Priscilla Thomas, the guests, what they turn into
		if (isHoward({ code })) return ['zburamoarte', 0, 0.6]
		if (isJuliaBack({ code })) return ['hiss', 0, 1.2]
		if (code === MONEY.priscilla) return ['steps']
		if (code === MONEY.guest) return ['clink', 0, 1.6]
		if (MONEY.children.includes(code)) return ['hiss']
		if (code === COBC.vermin) return ['rats']
		if (code === COBC.mongrel) return ['howl', 0, 1.4]
		if (code === COBC.bat) return ['wings']
		if (code === COBC.feeder || code === COBC.child) return ['hiss']
		if (name.includes('rat')) return ['rats']
		if (tr.includes('nightgaunt')) return ['wings']
		// under the lighthouse: the brood slithers and croaks, its nurse hums to it
		if (code === LIGHT.hatchling) return ['slither']
		if (code === LIGHT.nursemaid) return ['lullaby']
		// The Lair of Dagon: he breathes, or he bellows; his Apostle leads the prayer
		if (code === LAIR.dagon) return ['slumber', 0, 1.3]
		if (code === LAIR.awake) return ['awaken']
		if (code === LAIR.apostle) return ['litany']
		if (code === LAIR.cerenerian) return ['croak', 0, 1.4]
		// Into the Maelstrom: the father, the mother, and their children
		if (code === MAEL.dagon) return ['slumber', 0, 1.3]
		if (code === MAEL.dagonAwake) return ['awaken']
		if (code === MAEL.hydra) return ['hydraSleeps', 0, 1.3]
		if (code === MAEL.hydraAwake) return ['hydraWakes']
		if (code === MAEL.dagonBrood || code === MAEL.hydraBrood) return ['croak', 0, 1.5]
		if (code === MAEL.abomination) return ['terror']
		// Horror in High Gear: the Order's cars sound their horns in the dark
		if (tr.includes('vehicle')) return ['horn']
		if (tr.includes('cultist')) return ['chant']
		if (tr.includes('hound') || name.includes('wolf') || name.includes('dog')) return ['howl']
		if (name.includes('ursine')) return ['growl', 0, 1]
		// The Longest Night's hybrids: the wolf-thing howls, the goat- and horse-things bleat wrong, one slithers
		if (name.includes('lupine')) return ['howl']
		if (name.includes('capra') || name.includes('equine')) return ['bleat']
		if (name.includes('slithering')) return ['slither']
		// Pearl Ridge: the Brood Queen comes with a hundred beating wings; the larvae and soldiers skitter out of the dark
		if (name === 'brood queen') return ['swarm', 0, 1.3]
		if (name === 'colorless larva' || name === 'brood soldier') return ['skitter']
		if (tr.includes('flora') && !tr.includes('monster')) return ['rustle']
		if (tr.includes('insect') || tr.includes('mutated')) return ['chitter']
		return ['growl', 0, tr.includes('elite') ? 1 : 0]
	}
	if (c.type === 'treachery') {
		if (code === COBC.moon || code === COBC.blighted || code === COBC.bloodthirst) return ['blood', 0, 1.3]
		if (code === COBC.grisly || code === COBC.transformation || code === COBC.hunger) return ['feed']
		if (code === COBC.aerial) return ['wings']
		if (code === COBC.grounds) return ['scream', 0, 1.6]
		if (code === COBC.ofNight || code === COBC.shadows) return ['scratch']
		if (code === COBC.voices || code === COBC.echoing) return ['whispers', 0, 0.8, 2.4]
		if (code === COBC.herring || code === COBC.misinformation || code === COBC.suspicions) return ['paper']
		if (code === '13028') return ['bell', 0, 146.8, 4]
		if (name === 'cave-in') return ['rumble']
		if (code === LIGHT.lullaby) return ['lullaby', 0, 1.3]
		if (code === LIGHT.kiss) return ['splash']
		if (code === LIGHT.totality) return ['offkey', 0, 1.2]
		if (code === LIGHT.salt) return ['croak', 0, 1]
		if (code === LIGHT.taken) return ['chains', 0, 1.6]
		if (code === LAIR.oaths || code === LAIR.gathering || code === LAIR.ritual) return ['litany']
		if (code === LAIR.heralds) return ['slumber']
		if (code === LAIR.barrier) return ['stone']
		if (code === MAEL.depths) return ['whirl']
		if (code === MAEL.conspiracy) return ['choir', 0, 1.4]
		if (code === MAEL.thalassophobia) return ['heartbeat']
		if (name === 'bumpy ride') return ['skid']
		if (name === "\"i can't see!\"") return ['horror']
		if (name === 'eyes in the trees') return ['rustle']
		if (name.includes('catching up')) return ['horn']
		if (name === 'malfunction') return ['rattle']
		if (name === 'fire!') return ['crackle', 0, 1.4]
		if (name === 'downpour') return ['patter']
		if (name === 'incursion') return ['howl']
		if (name === 'endless night') return ['captives']
		if (name === 'out of the walls' || name === 'pulled in') return ['slither']
		if (name === 'locked door') return ['thud']
		if (name === 'wild ride') return ['cart']
		if (name === 'commanding resonance') return ['hum']
		if (name === 'defend the nest') return ['skitter']
		if (name === 'otherworldly visions') return ['whispers', 0, 0.6, 2]
		if (tr.includes('colour') || tr.includes('blight')) return ['crystal']
		if (tr.includes('terror')) return ['horror']
		if (tr.includes('hazard')) return ['water']
		if (tr.includes('omen')) return ['bell', 0, 87.3, 2]
		if (tr.includes('hex') || tr.includes('curse')) return ['chant']
		return ['sting']
	}
	if (c.type === 'location') return ['reveal']
	return null
}

const tokenSound: Record<string, Sfx> = {
	auto_fail: 'shriek',
	elder_sign: 'chime',
	skull: 'creepy',
	cultist: 'chant',
	tablet: 'creepy',
	elder_thing: 'creepy',
	curse: 'creepy',
	bless: 'chime',
	blood: 'blood',
}

export function useGameFx(g: Game, root: RefObject<HTMLDivElement | null>, layer: RefObject<HTMLDivElement | null>) {
	const prev = useRef<Game | null>(null)

	useEffect(() => {
		const a = prev.current
		prev.current = g
		// heartbeat while anyone is one hit from defeat
		setHeartbeat(!g.over && g.invs.some((i) => !i.defeated && !i.resigned && (i.hp - i.damage <= 1 || maxSan(g, i) - i.horror <= 1)))
		if (!a || a === g || a.seed !== g.seed) return
		// an undo goes back in time: stay quiet
		if (g.log.length < a.log.length) return

		const flash = (cls: string, ms: number) => {
			const el = layer.current
			if (!el) return
			const d = document.createElement('div')
			d.className = 'fx ' + cls
			d.style.animationDuration = ms + 'ms'
			el.appendChild(d)
			setTimeout(() => d.remove(), ms + 50)
		}
		const shake = (px: number) => {
			if (reduced() || !root.current?.animate) return
			root.current.animate(
				[0, 1, 2, 3, 4, 5, 0].map((k) => ({ transform: k ? `translate(${(Math.random() - 0.5) * px * 2}px, ${(Math.random() - 0.5) * px * 2}px)` : 'none' })),
				{ duration: 380, easing: 'ease-out' },
			)
		}

		const p = g.prompt
		const ap = a.prompt
		const newNotice = p?.kind === 'notice' && (ap?.kind !== 'notice' || ap.title !== p.title || ap.code !== p.code)
		let cardFx = false
		if (newNotice && p?.kind === 'notice') {
			if ((p.style === 'card' || p.style === 'location') && p.code) {
				const s = cardSound(p.code)
				if (s) {
					play(s[0], 0.15, ...(s.slice(1) as number[]))
					cardFx = true
				}
				const c = card(p.code)
				if (c.type === 'enemy' || c.type === 'enemy_location') {
					flash('dread', 2600)
					shake(c.traits?.includes('Elite') ? 9 : 4)
				} else if (c.type === 'treachery') flash('dread', 1800)
			} else if (p.style === 'agenda') {
				play('bell', 0, 73.4, 3)
				flash('dread', 2400)
			} else if (p.style === 'act') play('swell')
			else if (p.style === 'story' && p.code === '10524b') {
				// Hemlock House: a predation test — the house's heartbeat, then whatever the token brings
				play('heartbeat')
				play('heartbeat', 0.9)
				play(/tablet|elder/.test(p.title) ? 'groan' : 'creak', 1.6)
				flash('dread', 2000)
			} else if (p.style === 'story') play('swell')
		}

		// The Twisted Hollow: the lantern gutters out or flares up again
		if (a.hollow && g.hollow) {
			if (a.hollow.lantern.lit && !g.hollow.lantern.lit) {
				play('whoosh')
				flash('dread', 1800)
			}
			if (!a.hollow.lantern.lit && g.hollow.lantern.lit) play('chime')
			if (g.hollow.dark > a.hollow.dark) play('wheeze', 0.6)
			if (g.hollow.peeked.length > a.hollow.peeked.length) play('rustle')
		}

		// phases
		if (a.phase !== g.phase) {
			if (g.phase === 'mythos') play('bell', 0, 98, 1, 0.6)
			if (g.phase === 'enemy' && g.enemies.some((e) => e.engaged != null)) play('growl', 0.1)
		}

		// enemies arriving (spawned outside of a reveal) and leaving
		const had = new Set(a.enemies.map((e) => e.uid))
		const has = new Set(g.enemies.map((e) => e.uid))
		const spawned = g.enemies.filter((e) => !had.has(e.uid))
		if (spawned.length && !cardFx) {
			const s = cardSound(spawned[0].code)
			if (s) play(s[0], 0, ...(s.slice(1) as number[]))
			flash('dread', 1600)
		}
		if (a.enemies.some((e) => !has.has(e.uid)) && g.victory.length >= a.victory.length) play('death')

		// damage, horror and clues on investigators
		let dmg = 0
		let hor = 0
		let clue = 0
		g.invs.forEach((i, k) => {
			const o = a.invs[k]
			if (!o) return
			dmg += Math.max(0, i.damage - o.damage) + i.play.reduce((n, c) => n + Math.max(0, c.damage - (o.play.find((x) => x.uid === c.uid)?.damage ?? c.damage)), 0)
			hor += Math.max(0, i.horror - o.horror) + i.play.reduce((n, c) => n + Math.max(0, c.horror - (o.play.find((x) => x.uid === c.uid)?.horror ?? c.horror)), 0)
			clue += Math.max(0, i.clues - o.clues)
			if (i.defeated && !o.defeated) play('defeat', 0.3)
		})
		if (dmg) {
			play('thud', 0.05)
			flash('hit', 600)
			shake(6 + Math.min(dmg, 3) * 3)
		}
		if (hor) {
			play('horror', dmg ? 0.25 : 0)
			flash('ink', 1100)
		}
		if (clue) play('paper')

		// the feel of the table: cards, coins, footsteps
		let drawn = 0
		let played = 0
		let coins = 0
		let keys = 0
		g.invs.forEach((i, k) => {
			const o = a.invs[k]
			if (!o) return
			const oldHand = new Set(o.hand.map((c) => c.uid))
			const newHand = new Set(i.hand.map((c) => c.uid))
			drawn += i.hand.filter((c) => !oldHand.has(c.uid) && !o.play.some((x) => x.uid === c.uid)).length
			const left = o.hand.filter((c) => !newHand.has(c.uid))
			const committedNow = new Set((g.test?.committed ?? []).map((c) => c.uid))
			played += left.filter((c) => !committedNow.has(c.uid)).length
			coins += Math.max(0, i.resources - o.resources)
			keys += Math.max(0, i.keys.length - o.keys.length)
			// (no footsteps in a car)
			if (i.loc && o.loc && i.loc !== o.loc && !g.gear?.cars.some((c) => c.crew.includes(k)) && !(g.rock?.cart && a.rock?.cart && g.rock.cart.loc !== a.rock.cart.loc)) {
				const l = g.locs.find((x) => x.id === i.loc)
				play('steps', 0, l?.flood ?? 0)
			}
			if (i.turnDone && !o.turnDone && !i.defeated && !i.resigned) play('endTurn')
		})
		for (let n = 0; n < Math.min(drawn, 4); n++) play('swish', n * 0.12)
		if (played) play('slap', 0.05)
		for (let n = 0; n < Math.min(coins, 3); n++) play('coin', n * 0.09)
		if (keys) play('key')
		if ((g.test?.committed.length ?? 0) > (a.test?.committed.length ?? 0) && a.test) play('slide')

		// evading: engaged enemy slips away exhausted
		const evaded = g.enemies.some((e) => {
			const o = a.enemies.find((x) => x.uid === e.uid)
			return o && o.engaged != null && e.engaged == null && e.exhausted && !o.exhausted
		})
		if (evaded) play('whoosh')

		// a notice or story page closed
		if (ap?.kind === 'notice' && !newNotice && p !== ap) play('page')

		// enemies hurt
		const hurt = g.enemies.some((e) => {
			const o = a.enemies.find((x) => x.uid === e.uid)
			return o && e.damage > o.damage
		})
		if (hurt) play('hit', 0.05)

		// floods rise
		const floodUp = g.locs.some((l) => l.flood > (a.locs.find((x) => x.id === l.id)?.flood ?? 0))
		if (floodUp) {
			play('water', 0.1)
			flash('tide', 2200)
		}

		// Hemlock Vale: a codex entry read, a friendship made, a resident arriving
		if (g.vale && a.vale) {
			if (g.vale.codex.length > a.vale.codex.length || g.vale.store.length > a.vale.store.length) play('paper')
			const rel = (v: typeof g.vale) => Object.values(v!.rel).reduce((n, x) => n + x, 0)
			if (rel(g.vale) > rel(a.vale)) play('chime', 0.3)
			if (g.vale.residents.length > a.vale.residents.length) play(g.final || g.eve ? 'bell' : g.dawn ? 'mirrors' : 'bird', 0.6)
		}
		// Dawn of the Final Day: fireworks hidden (a fuse fizzing, a laugh), The Bliss (a bright, wrong shimmer),
		// the Miasmatic Shadow coming down (crows scatter), Judith joining you
		if (g.final && a.final) {
			if (g.final.fireworks > a.final.fireworks) play('crackle', 0.1)
			if (g.final.bliss && !a.final.bliss) {
				play('offkey')
				flash('dread', 1600)
			}
			if (g.final.allies.length > a.final.allies.length) play('chime', 0.4)
			if (g.enemies.length > a.enemies.length) {
				play('crow')
				play('whispers', 0.3, 0.5, 2)
			}
		}
		// Dawn of the Second Day: A Mistake (thunder, and the ink of something wrong); the Hemlock Curse eating a hand
		if (g.dawn && a.dawn && !g.final) {
			if (g.dawn.flipped && !a.dawn.flipped) {
				play('thunder')
				flash('ink', 1400)
			}
			if (g.log.length > a.log.length && g.log.slice(a.log.length).some((l) => l.startsWith('The Hemlock Curse'))) play('whispers', 0, 0.5, 1.5)
		}
		if (!g.dawn && g.log.length > a.log.length && g.log.slice(a.log.length).some((l) => l.startsWith('The Hemlock Curse'))) {
			play('whispers', 0, 0.6, 1.5)
			flash('ink', 900)
		}

		// The Silent Heath: a Lair opens (the nursery hums, the tunnel skitters, the salt chamber chimes); a card drawn
		// from beneath a location; a Crystal Remains recovered (crystal) or laid to rest (a low bell)
		if (g.heath && a.heath) {
			const fresh = g.locs.filter((l) => !a.locs.some((x) => x.id === l.id))
			for (const l of fresh) play(l.code === '10560' ? 'hum' : l.code === '10559' ? 'skitter' : l.code === '10558' ? 'crystal' : 'grind', 0.3)
			const under = (x: Game) => Object.values(x.heath!.beneath).reduce((n, s) => n + s.length, 0)
			if (under(g) < under(a)) play('slide')
			const held = (x: Game) => x.invs.reduce((n, i) => n + i.play.filter((c) => ['10566', '10567', '10568'].includes(c.code)).length, 0)
			const laid = (x: Game) => x.victory.filter((c) => ['10566', '10567', '10568'].includes(c)).length
			if (held(g) > held(a)) play('crystal', 0.2)
			if (laid(g) > laid(a)) play('bell', 0.2, 73.4, 1, 0.5)
			if (g.agenda.stage > a.agenda.stage) play('swarm', 0.4, 0.8)
		}

		// The Vanishing of Elina Harper: leads turned over (paper), a Suspect found or talked out of their clues, the
		// accusation (a stamp, then the truth), the agenda turning (wings overhead), a door locking, the fog rolling in
		if (g.elina && a.elina) {
			if (g.elina.seen.length > a.elina.seen.length) play('page')
			const sus = (x: Game) => x.enemies.filter((e) => ['07076', '07077', '07078', '07079', '07080', '07081'].includes(e.code)).length
			if (sus(g) > sus(a)) play('croak', 0.4, 0.6)
			const clues = (x: Game) => x.enemies.reduce((n, e) => n + (e.clues ?? 0), 0)
			if (clues(g) < clues(a)) play('coin', 0.1)
			if (g.elina.accused && !a.elina.accused) {
				play('stamp', 0.2)
				flash(g.elina.accused.correct ? 'dread' : 'ink', 1400)
			}
			if (g.agenda.stage === 2 && a.agenda.stage === 1) {
				play('wings', 0.3)
				play('gull', 1.2, 0.5)
			}
			if (g.elina.attached.some((x) => x.code === '01174') && g.elina.attached.length > a.elina.attached.length) play('thud', 0.1)
			if (g.elina.fog > a.elina.fog) play('surf', 0.2, 0.9)
			if (g.enemies.some((e) => e.code === '07062b') && !a.enemies.some((e) => e.code === '07062b')) {
				play('growl', 0.3)
				shake(8)
			}
		}

		// Traces to Nowhere: something abducts a card (a rush into nothing, the screen goes violet-dark), a rescue (a rising
		// chord), a token sealed on the scenario reference card, the interlude (the floor gives way: the Shambler screeches)
		if (g.traces && a.traces) {
			const gone = (x: Game) => x.traces!.abducted.length + Object.values(x.traces!.beneath).reduce((n, p) => n + p.length, 0) + x.traces!.attached.length
			const story = (x: Game) => x.victory.filter((c) => /^730(1[3-8]|3[4-7]|49)$/.test(c)).length
			if (!g.traces.culprit && gone(g) > gone(a)) {
				play('abduct', 0.1)
				flash('ink', 900)
			}
			if (g.traces.culprit && gone(g) < gone(a) && g.traces.lost.length === a.traces.lost.length) play('rescue', 0.1)
			if (story(g) > story(a) && g.traces.sealed.length === a.traces.sealed.length) play('rescue', 0.2)
			if (g.traces.sealed.length > a.traces.sealed.length) {
				play('seal', 0.1)
				flash('dread', 900)
			}
			if (g.traces.lost.length > a.traces.lost.length) play('screech', 0.1, 0.7)
			if (g.traces.culprit && !a.traces.culprit) {
				play('collapse', 0.1)
				play('screech', 1.2)
				shake(14)
				flash('dread', 2200)
			}
			if (g.traces.flags.length > a.traces.flags.length) play('page', 0.1)
			if (g.enemies.some((e) => e.code === '73053a') && !a.enemies.some((e) => e.code === '73053a')) {
				play('clicks', 0.2)
				shake(6)
			}
		}

		// In Too Deep: a barrier cleared (planks wrenched away) or thrown up (a thud), the tide rising, a flashback
		if (g.deep && a.deep) {
			const bars = (x: Game) => Object.values(x.deep!.barriers).reduce((n, v) => n + v, 0)
			if (bars(g) < bars(a)) play('grind', 0.1)
			if (bars(g) > bars(a)) play('thud', 0.1)
			const water = (x: Game) => x.locs.reduce((n, l) => n + l.flood, 0)
			if (water(g) > water(a)) play('surf', 0.2, 1)
			if (g.deep.flashbacks.length > a.deep.flashbacks.length) {
				play('whispers', 0.1, 0.5, 2)
				flash('ink', 1200)
			}
			if (g.agenda.stage > a.agenda.stage) {
				play('surf', 0.1, 1.2)
				shake(6)
			}
			if (g.enemies.some((e) => e.code === '07144') && !a.enemies.some((e) => e.code === '07144')) {
				play('slither', 0.3)
				play('growl', 0.8)
				shake(10)
			}
		}

		// Devil Reef: the boat's engine when it sails, a splash going over the side (or climbing back in), the tide,
		// a key of Y'ha-nthlei (a flashback), and the Terror breaking the surface
		if (g.reef && a.reef) {
			if (g.reef.vessel !== a.reef.vessel && g.reef.vessel) play('engine', 0.05)
			if (g.reef.aboard.length !== a.reef.aboard.length && g.reef.vessel === a.reef.vessel) play('splash', 0.05, 0.8)
			const water = (x: Game) => x.locs.reduce((n, l) => n + l.flood, 0)
			if (water(g) > water(a)) play('surf', 0.2, 1)
			if (g.reef.relics.length > a.reef.relics.length) {
				play('whispers', 0.1, 0.5, 2)
				flash('ink', 1200)
			}
			if (g.reef.malfunction > a.reef.malfunction) play('rattle', 0.1)
			if (g.enemies.some((e) => e.code === '07164b' || e.code === '07165b') && !a.enemies.some((e) => e.code === '07164b' || e.code === '07165b')) {
				play('terror', 0.1)
				shake(14)
				flash('dread', 2200)
			}
			if (g.agenda.stage > a.agenda.stage || (g.over && !a.over && g.reef.tide)) play('surf', 0.1, 1.2)
		}

		// Horror in High Gear: a car pulling away, an engine starting or dying, over the cliff, something breaking down,
		// the Terror of Devil Reef on the road
		if (g.gear && a.gear) {
			const was = (code: string) => a.gear!.cars.find((c) => c.code === code)
			for (const c of g.gear.cars) {
				const o = was(c.code)
				if (!o) continue
				if (o.loc !== c.loc) play('drive', 0.05)
				else if (!o.running && c.running) play('engine', 0.05)
				else if (o.running && !c.running) play('stall', 0.05)
				if (c.malfunction > o.malfunction) play('rattle', 0.15)
			}
			if (a.gear.road.length < 12 && g.gear.cars.length < a.gear.cars.length) {
				play('skid')
				play('crash', 0.7)
				shake(18)
				flash('dread', 2200)
			}
			if (g.gear.fog > a.gear.fog) play('swell', 0.1)
			if (g.enemies.some((e) => e.code === '07199b') && !a.enemies.some((e) => e.code === '07199b')) {
				play('terror', 0.1)
				shake(14)
				flash('dread', 2200)
			}
		}

		// A Light in the Fog: the horn and the beam swinging over the table each round while the lamp is lit; Oceiros Marsh
		// stepping out of the fog; a cell door slammed on a captive, or broken open; the way down opening under you; the
		// cellar door slammed over your head and the light gone; the water climbing; a flashback; the way out
		if (g.light && a.light) {
			const lit = lampLit(g)
			if (lit && a.phase !== g.phase && g.phase === 'mythos') {
				play('foghorn', 0.3, 0.7)
				if (!reduced()) flash('sweep', 2600)
			}
			const keeper = (x: Game) => x.enemies.some((e) => e.code === LIGHT.oceiros)
			if (keeper(g) && !keeper(a)) {
				play('foghorn', 0.2)
				play('growl', 1.1, 1)
				shake(9)
				flash('dread', 2600)
			}
			const caught = g.light.captured.filter((k) => !a.light!.captured.includes(k)).length
			const freed = a.light.captured.filter((k) => !g.light!.captured.includes(k) && !g.invs[k].defeated).length
			if (caught) {
				play('gate', 0.1)
				shake(10)
				flash('dread', 2000)
			}
			if (freed && !g.over) {
				play('chains', 0)
				play('gate', 0.4, 0.5)
				play('chime', 0.9)
			}
			if (g.act.stage === 3 && a.act.stage < 3) {
				play('grind', 0.2)
				play('surf', 0.7, 1.2)
				shake(8)
			}
			if (!lit && lampLit(a)) {
				play('collapse', 0.1)
				play('gate', 0.3, 1.2)
				shake(16)
				flash('dread', 3000)
			}
			const water = (x: Game) => x.locs.reduce((n, l) => n + l.flood, 0)
			if (water(g) > water(a)) play('surf', 0.2, 1)
			if (g.light.salt.length > a.light.salt.length) play('chant', 0.5)
			if (g.light.flashbacks.length > a.light.flashbacks.length) {
				play('whispers', 0.1, 0.5, 2)
				flash('ink', 1200)
			}
			if (g.light.relics.length > a.light.relics.length) play('chime', 0.2)
			if (g.light.out.length > a.light.out.length) play(g.light.out.at(-1)!.moon ? 'splash' : 'steps', 0.2)
		}

		// The Lair of Dagon: a gong and the prayer each round; the floor locks opening; the trapdoor and the sea under it; keys
		// spent; curses and blessings going into the bag; a barrier grinding shut; Dagon stirring in his sleep, and waking
		if (g.lair && a.lair) {
			const woke = g.enemies.some((e) => e.code === LAIR.awake) && !a.enemies.some((e) => e.code === LAIR.awake)
			if (a.phase !== g.phase && g.phase === 'mythos') {
				play('gong', 0.2, g.act.stage === 1 ? 0.8 : 0.4)
				if (g.act.stage === 3) play('slumber', 1.2, 0.9)
				else play('litany', 1.2, g.act.stage === 1 ? 0.8 : 0.4)
			}
			if (g.act.stage === 2 && a.act.stage === 1) {
				play('stone', 0.1, 1.3)
				play('collapse', 0.9)
				play('surf', 1.4, 1.3)
				shake(14)
				flash('dread', 2600)
			} else if (g.act.stage === 3 && a.act.stage === 2) {
				play('stone', 0.1, 1.3)
				play('gong', 0.8)
				shake(10)
			} else if (g.lair.unlocked.length > a.lair.unlocked.length) {
				play('key')
				play('gate', 0.25, 0.7)
			}
			if (g.lair.spent.length > a.lair.spent.length) play('seal', 0.1)
			// (tokens drawn in a test leave the bag; only what is added counts, not what a test puts back)
			if (!a.test && inBag(g, 'curse') > inBag(a, 'curse')) {
				play('whispers', 0.3, 0.6, 2)
				flash('ink', 1200)
			}
			if (!a.test && inBag(g, 'bless') > inBag(a, 'bless')) play('chime', 0.3)
			const shut = (x: Game, code: string) => x.lair!.attached.filter((y) => y.code === code).length
			if (shut(g, LAIR.barrier) > shut(a, LAIR.barrier)) {
				play('stone', 0.2)
				shake(6)
			}
			if (shut(g, LAIR.locked) > shut(a, LAIR.locked)) play('gate', 0.2, 0.7)
			if (woke) {
				if (!cardFx) play('awaken', 0.1)
				shake(24)
				flash('wrath', 2600)
			} else if (g.lair.dagon > a.lair.dagon) {
				play('slumber', 0.1, 1.2)
				shake(7)
				flash('stir', 2600)
			}
		}

		// Into the Maelstrom: the water turning each round, then the city singing; the way in; a key set in its Sanctum; a hall
		// drained; the sleepers stirring, soothed, waking, hurt; the eclipse; Flashback XIV; an objective done
		if (g.mael && a.mael) {
			const city = g.act.stage === 2
			if (a.phase !== g.phase && g.phase === 'mythos') {
				play('gong', 0.2, 0.5)
				if (g.agenda.stage === 3) play('whirl', 1, 1.1)
				else play(city ? 'choir' : 'whirl', 1, 0.8)
			}
			if (city && a.act.stage === 1) {
				play('stone', 0.1, 1.3)
				play('whirl', 0.8, 1.3)
				play('choir', 2.2, 1.4)
				shake(16)
				flash('stir', 3000)
			}
			const placed = (x: Game) => x.locs.reduce((n, l) => n + l.keys.length, 0)
			const sanctum = (x: Game) => x.locs.filter((l) => l.keys.some((k) => SANCTUMS[l.code] === k)).length
			if (city && a.act.stage === 2) {
				if (sanctum(g) > sanctum(a)) {
					play('seal', 0.05)
					play('stone', 0.3)
					play('choir', 0.9, 1.1)
					shake(8)
				} else if (placed(g) > placed(a)) play('seal', 0.1)
				if (g.locs.some((l) => l.flood < (a.locs.find((x) => x.id === l.id)?.flood ?? 0))) {
					play('gurgle', 0.1, 1.2)
					flash('drain', 1700)
				}
			}
			for (const who of ['dagon', 'hydra'] as const) {
				const asleep = MAEL[who]
				const awake = who === 'dagon' ? MAEL.dagonAwake : MAEL.hydraAwake
				const find = (x: Game) => x.enemies.find((e) => e.code === asleep || e.code === awake)
				const [now, was] = [find(g), find(a)]
				if (!now || !was) continue
				if (slumbering(was) && !slumbering(now)) {
					if (!cardFx) play(who === 'dagon' ? 'awaken' : 'hydraWakes', who === 'dagon' ? 0.1 : 1.6)
					shake(24)
					flash('wrath', 2600)
				} else if (slumbering(now) && now.doom > was.doom) {
					play(who === 'dagon' ? 'slumber' : 'hydraSleeps', 0.1, 1.3)
					shake(6)
					flash('stir', 2400)
				} else if (slumbering(now) && (now.doom < was.doom || (now.exhausted && !was.exhausted))) play('lullaby', 0.1, 0.8)
				else if (now.damage > was.damage) {
					play('terror', 0.2, 0.8)
					shake(10)
				}
			}
			if (g.agenda.stage > a.agenda.stage) flash('eclipse', g.agenda.stage === 3 ? 3200 : 1800)
			if (g.mael.used.includes('xiv') && !a.mael.used.includes('xiv')) {
				play('whispers', 0.1, 0.6, 2.4)
				flash('ink', 1400)
			}
			if (g.mael.done.length > a.mael.done.length) {
				play('chime', 0.2)
				play(g.mael.done.at(-1) === 'v3' ? 'collapse' : 'gurgle', 0.5, 1.3)
				shake(12)
			}
			if (g.mael.stalled.length > a.mael.stalled.length) play('gate', 0.1)
		}

		// Chosen of Zburamoarte in another campaign: its blood is sealed, its owner feeds
		if (g.chosen && a.chosen) {
			if (g.chosen.sealed > a.chosen.sealed) {
				play('blood', 0.1, 1.2)
				flash('bloodseal', 1500)
			} else if (g.chosen.sealed < a.chosen.sealed) play('feed', 0.1)
		}
		// Children of Blood: a token sealed on somebody, blood going into the bag, a predator feeding on whoever was nearest
		if (g.cob && a.cob) {
			const sealed = g.invs.some((i) => bloodOn(g, i) > bloodOn(a, a.invs[i.idx]))
			if (sealed) {
				play('blood', 0.1, 1.2)
				flash('bloodseal', 1500)
			} else if (bloodTotal(g) > bloodTotal(a)) {
				play('blood', 0.1)
				play('whispers', 0.4, 0.4, 2)
			}
			if (g.cob.lost > a.cob.lost) {
				play('scream', 0, 2.4)
				play('feed', 0.7)
				flash('hit', 900)
			}
		}
		// River of Blood: dusk and dawn, the snares, the captain, the fire and the ritual, a civilian who gets home
		if (g.river && a.river) {
			if (riverNight(g) !== riverNight(a)) {
				if (riverNight(g)) {
					play('bell', 0.1, 98, 4)
					play('howl', 1.4, 0.7)
					flash('dusk', 3200)
				} else {
					play('bell', 0.1, 146.8, 3)
					play('gull', 1, 0.9)
					flash('dawn', 3200)
				}
			}
			const [now, was] = [riverJulia(g), riverJulia(a)]
			if (now && was && (now.snares ?? 0) > (was.snares ?? 0)) play('chains', 0.1)
			if (now && was && (now.snares ?? 0) < (was.snares ?? 0)) {
				play('snap', 0.05)
				play('hiss', 0.25, 0.9)
				shake(8)
			}
			if (was && !now && !g.over) play('whoosh', 0.2)
			if (g.river.hired && !a.river.hired) {
				play('hull', 0.1)
				play('foghorn', 0.8, 0.5)
			}
			const did = (w: string) => g.cob!.used.includes(w) && !a.cob!.used.includes(w)
			if (did('burned')) {
				play('crackle', 0, 1.6)
				play('collapse', 1.1)
				shake(10)
				flash('blaze', 2600)
			}
			if (did('cleansed')) {
				play('chant', 0.1)
				play('chime', 1.4)
			}
			if (did('dagger')) play('mirrors', 0.1)
			if (g.setAside.filter((c) => c === COBC.civilian).length > a.setAside.filter((c) => c === COBC.civilian).length) play('steps', 0.2)
		}

		// New Horizons: the hatch, the evidence, the way down, the keys, the door, papers taken from the plant, the watchman's rounds, the beast
		if (g.horizon && a.horizon) {
			const did = (w: string) => g.cob!.used.includes(w) && !a.cob!.used.includes(w)
			if (g.act.stage === 2 && a.act.stage === 1) {
				if (!g.horizon.night) play('shift')
				play('gate', g.horizon.night ? 0.1 : 1.5)
				play('throb', g.horizon.night ? 1.5 : 2.8)
				flash('lightsout', 2600)
			} else if (g.act.stage === 3 && a.act.stage === 2) {
				play('rumble', 0.1)
				play('zburamoarte', 1.6, 0.35)
				shake(8)
				flash('dread', 2200)
			} else if (g.act.stage === 2 && g.act.clues > a.act.clues) {
				play('page', 0.1)
				play('whispers', 0.4, 0.6, 2.4)
				flash('ink', 1300)
			}
			if (did('keys')) play('keys', 0.1, 1.8)
			if (did('permits') || did('symbols')) play('paper', 0.1)
			if (g.horizon.door && !a.horizon.door) {
				play('gate', 0.1, 1.2)
				shake(6)
			}
			const at = (x: Game, code: string) => x.enemies.find((e) => e.code === code)
			const [w, v] = [at(g, PLANT.watchman), at(a, PLANT.watchman)]
			if (w && v && (w.loc !== v.loc || (v.exhausted && !w.exhausted))) {
				play('keys', 0.05, 0.9)
				play('steps', 0.3)
			}
			// a chamber dug out of the dark (Hard and Expert find them one by one)
			if (g.act.stage === a.act.stage && g.locs.length > a.locs.length && g.locs.some((l) => ['lab', 'locked', 'secret'].includes(plantKey(l.code)) && !a.locs.includes(l) && !a.locs.some((x) => x.id === l.id))) play('stone', 0.1, 0.8)
			const [now, was] = [g.enemies.find(isBeast), a.enemies.find(isBeast)]
			if (now && !was) {
				if (!cardFx) play('zburamoarte', 0.1, 1.2)
				shake(18)
				flash('gorge', 2600)
			} else if (now && was && now.damage < was.damage) {
				play('gorge', 0.2, 1.3)
				flash('gorge', 1700)
			} else if (now && was && now.damage > was.damage) {
				play('zburamoarte', 0.1, 0.5)
				shake(12)
			} else if (was && !now) {
				play('zburamoarte', 0.1, 0.9)
				play('collapse', 1.6)
				shake(20)
				flash('gorge', 2600)
			}
		}

		// Blood Money: the music stops; the guests' talk, Priscilla's doubts, the host arriving, being hurt and dying, guests got out
		if (g.money && a.money) {
			const howard = (x: Game) => x.enemies.find((e) => e.code === x.money!.howard)
			if (partyOver(g) && !partyOver(a)) {
				play('bandstops', 0, 1.3)
				play('scream', 1.7, 1.8)
				shake(10)
				flash('lightsout', 2600)
			} else if (g.agenda.stage === 3 && a.agenda.stage < 3) {
				play('scream', 0.2, 1.6)
				play('zburamoarte', 1.2, 0.4)
				flash('bloodrise', 2600)
			}
			const sealed = (x: Game) => Object.values(x.money!.sealed).flat().length
			if (sealed(g) > sealed(a)) play(partyOver(g) ? 'seal' : 'clink', 0.1, 1.2)
			if (g.money.horror > a.money.horror) play('whispers', 0.2, 0.6, 2)
			if (g.money.beneath.length > a.money.beneath.length) {
				play('steps', 0.1)
				play('chime', 0.4)
			}
			const [now, was] = [howard(g), howard(a)]
			if (now && !was) {
				shake(12)
				if (partyOver(a)) flash('bloodrise', 2200)
			} else if (now && was && now.damage > was.damage) {
				play('zburamoarte', 0.1, 0.3)
				shake(8)
			} else if (was && !now) {
				play('zburamoarte', 0.1, 0.7)
				play('collapse', 1.4)
				shake(16)
				flash('gorge', 2600)
			}
		}

		// One Last Job: gunfire when Criminals turn up, a Thompson gun when the hideout is found and the boss's crew comes
		// calling, the cash register for a parley that puts a clue on the act, a door slamming (Locked Door)
		if (g.job && a.job) {
			const crooks = (x: Game) => x.enemies.filter((e) => ['11510', '11511', '11512', '11513', '11514'].includes(e.code)).length
			if (crooks(g) > crooks(a) && g.act.stage === a.act.stage) play('gunfire', 0.15, 0.8)
			if (g.act.stage > a.act.stage && g.act.stage <= 3) {
				play('tommy', 0.2)
				shake(10)
				flash('dread', 1600)
			}
			if (g.act.clues > a.act.clues) play('coin', 0.1)
			if (g.job.attached.filter((x) => x.code === '01174').length > a.job.attached.filter((x) => x.code === '01174').length) play('thud', 0.1)
			if (g.victory.filter((c) => c === '11510' || c === '11511').length > a.victory.filter((c) => c === '11510' || c === '11511').length) {
				play('gunfire', 0, 1)
				shake(8)
			}
			if (g.job.used.includes('alien@game') && !a.job.used.includes('alien@game')) {
				play('whispers', 0.1)
				flash('ink', 1200)
			}
		}

		// Hemlock House: planks hammered over a room (a seal); a room crashing down; fire spreading
		if (g.house && a.house) {
			const seals = (x: Game) => x.locs.reduce((n, l) => n + (l.seal ?? 0), 0)
			if (seals(g) > seals(a) && !g.over) play('hammer')
			if (g.house.defeated > a.house.defeated) {
				play('collapse')
				shake(12)
				flash('dread', 1800)
			}
			const fires = (x: Game) => x.house!.attached.filter((f) => f.code === '10743').length
			if (fires(g) > fires(a)) {
				play('crackle', 0, 1.4)
				flash('hit', 700)
			}
			if (g.agenda.stage === 3 && a.agenda.stage === 2) play('thunder', 0.3)
			const moved = g.locs.some((l) => {
				const o = a.locs.find((x) => x.id === l.id)
				return o && (o.x !== l.x || o.y !== l.y)
			})
			if (moved) play('grind', 0.5)
		}

		// The Longest Night: boards hammered up and smashed, a trap snapping shut, a decoy taken, The Captives mauled,
		// another beast coming out of the dark
		if (g.night && a.night) {
			const bars = (x: Game) => Object.values(x.night!.barriers).reduce((n, v) => n + v, 0)
			if (bars(g) > bars(a)) play('hammer')
			if (bars(g) < bars(a) && !g.over) {
				play('thud')
				shake(5)
			}
			if (g.night.traps.length < a.night.traps.length && g.log.slice(a.log.length).some((l) => l.startsWith('SNAP!'))) {
				play('snap')
				flash('hit', 600)
			}
			if (g.night.decoys.length < a.night.decoys.length && g.log.slice(a.log.length).some((l) => l.includes('decoy'))) play('bleat', 0.2)
			if (g.night.captives > a.night.captives) {
				play('captives', 0, 1.2)
				play('shriek', 0.3)
				flash('hit', 900)
				shake(6)
			}
			if (g.night.captives < a.night.captives) play('chime', 0.2)
			if (g.night.enemyDeck.length < a.night.enemyDeck.length) play('howl', 0.2, 0.6)
			if (g.night.allies.length > a.night.allies.length && g.night.allies.some((x) => x.code === '10642') && !a.night.allies.some((x) => x.code === '10642')) play('steps', 0.3)
		}

		// Written in Rock: the cart rolls, crashes; tunnels grind into new places; rocks come down
		if (g.rock && a.rock) {
			if (g.rock.cart && a.rock.cart && g.rock.cart.loc !== a.rock.cart.loc) play('cart')
			if (!g.rock.cart && a.rock.cart) {
				play('crash')
				shake(14)
				flash('hit', 900)
			}
			const moved = g.locs.some((l) => {
				const o = a.locs.find((x) => x.id === l.id)
				return o && (o.x !== l.x || o.y !== l.y) && g.act.stage === a.act.stage
			})
			if (moved) play('grind')
			if (g.rock.attached.filter((x) => x.code === '10520').length > a.rock.attached.filter((x) => x.code === '10520').length) shake(6)
			if (g.rock.ref > a.rock.ref) play('coin')
			if (!a.rock.cart && g.rock.cart) play('rumble')
		}

		// doom
		if (totalDoom(g) > totalDoom(a) && !(newNotice && p?.kind === 'notice' && p.style === 'agenda')) play('tick')

		// chaos token pulled
		const tok = g.test?.token
		if (tok && !g.test!.open && (!a.test?.token || a.test.open || (g.test!.again ?? 0) > (a.test.again ?? 0))) {
			play('rattle')
			const s = tokenSound[tok]
			if (s) play(s, 0.4)
			else play('click', 0.4)
			if (tok === 'auto_fail') {
				flash('dread', 1600)
				shake(8)
			}
			if (g.test!.success != null) play(g.test!.success ? 'success' : 'fail', 0.75)
		}

		if (g.over && !a.over) {
			setHeartbeat(false)
			if (g.over.log?.includes('#deep_ones_have_flooded_the_earth')) play('drowned', 0.2)
			else play(g.over.resolution.includes('no_resolution') || g.invs.every((i) => i.defeated) ? 'defeat' : 'victory', 0.4)
		}
	}, [g])

	useEffect(() => () => setHeartbeat(false), [])
}

export function useSoundOn() {
	const [on, set] = useState(soundOn())
	useEffect(() => onSoundChange(set), [])
	return [on, setSoundOn] as const
}

/** Speaker button: sound on or off (remembered). */
export function SoundButton({ style }: { style?: CSSProperties }) {
	const [on, set] = useSoundOn()
	return (
		<button className="btn sq" style={{ position: 'absolute', ...style }} onClick={() => set(!on)} title={on ? 'Sound on' : 'Sound off'} aria-label={on ? 'Turn sound off' : 'Turn sound on'}>
			{on ? '🔊' : '🔇'}
		</button>
	)
}
