import { useState } from 'react'
import { GUIDE, PCARDS, scenarioRules } from '../data/data'
import { DEEP, LAIR, MAEL, LIGHT, MONEY, GEAR, REEF, ELINA, EVE, TRACES, JOB, PLANT, RIVER, FINAL, HEATH, HOLLOW, HOUSE, NIGHT, PIT, ROCK, VALE, type Game } from '../engine/engine'
import { Art, CROP, strip } from './Card'
import { LairScene } from './LairScene'
import { MaelScene } from './MaelScene'
import { PlantScene } from './PlantScene'
import { PartyScene } from './PartyScene'
import { useStage } from './Stage'

export function Intro({ game, onDone }: { game: Game; onDone: () => void }) {
	const [step, setStep] = useState(0)
	const guide = GUIDE[game.scenario]
	const n = game.invs.length
	const W = 120
	const gap = 28
	const total = n * W + (n - 1) * gap
	const { width, height, vertical } = useStage()
	const center = width / 2
	// vertical mode: the same tableau, centred in the taller screen
	const dy = vertical ? (height - 720) / 2 : 0
	const x0 = center - total / 2
	const vale = game.campaign === 'fhv'
	// the Vale: Mother Rachel greets you, with golden light instead of the Amalgam's glare
	const mine = game.scenario === 'written_in_rock'
	// North Point Mine: crystal light, and something burrowing toward you
	// the Western Woods by night: fungus-light, and something huge glowing between the trees
	const woods = game.scenario === 'the_twisted_hollow'
	// Day Two: the Vale under a grey sky, rain coming down
	// Hemlock House on Day Two: rain on a crooked manor, and the bedroom that isn't empty
	const house = game.scenario === 'hemlock_house'
	// Atwood Farm at a blood-red sunset, and the bear in the fields
	const farm = game.scenario === 'the_longest_night'
	const rain = game.scenario === 'dawn_of_the_second_day' || house
	// Day Three: thin sunlight after the rain, the effigy at The Crossroads hung with ribbons
	const morning = game.scenario === 'dawn_of_the_final_day'
	// The Final Evening: bonfires at the Crossroads, the effigy spinning with reflected light
	const evening = game.scenario === 'the_final_evening'
	// Pearl Ridge on Day Three: the white heath under a prismatic sky, and the brood below
	const heath = game.scenario === 'the_silent_heath'
	// Innsmouth, five weeks earlier: the square at night in the fog, and the bus driver who never blinks
	const town = game.scenario === 'the_vanishing_of_elina_harper' || game.scenario === 'in_too_deep'
	const deep = game.scenario === 'in_too_deep'
	// Devil Reef, three weeks earlier: the black line of the reef at dusk from Mr. Moore's boat, and what lives under it
	const reef = game.scenario === 'devil_reef'
	// Horror in High Gear: headlights on a foggy road, and the assassin who comes out of the dark behind you
	const road = game.scenario === 'horror_in_high_gear'
	// A Light in the Fog: the lighthouse on its cliff, and its keeper
	const light = game.scenario === 'a_light_in_the_fog'
	// Into the Maelstrom: the gateway under the reef, the water turning about it, and Hydra
	const mael = game.scenario === 'into_the_maelstrom'
	// The Lair of Dagon: the masonic hall at night, and a robed figure on the stairs
	const lair = game.scenario === 'the_lair_of_dagon' || mael
	// where the lamp is in the cliff's picture, which fills the screen like object-fit: cover (its crop is 300 × 151)
	const scale = Math.max(width / 300, height / 150.8)
	const lamp = { left: width / 2 + (0.54 - 0.5) * 300 * scale, top: height / 2 + (0.245 - 0.5) * 150.8 * scale }
	// Traces to Nowhere: Steer's Office at night, rain on the window, and the Abductor somewhere out there
	const traces = game.scenario === 'traces_to_nowhere'
	// One Last Job: Tillinghast Esoterica under a flickering street lamp, and the gangs out in the rain
	const job = game.scenario === 'one_last_job'
	const wendy = job && game.invs.some((i) => PCARDS[i.code]?.name === 'Wendy Adams')
	// River of Blood: the Waterfront under a full moon, and Julia Stern
	const blood = game.campaign === 'cob'
	const glow = game.money ? '#ffcf7a' : game.horizon && !game.horizon.night ? '#ffd08a' : blood ? '#ff6a5a' : mael ? '#6fe0c0' : lair ? '#c8d88a' : light ? '#ffe9a8' : job ? '#ffbf6a' : road ? '#ffe08a' : evening ? '#ffb070' : traces ? '#e6c27a' : reef ? '#8fd0c8' : town ? '#9fc7b8' : heath ? '#cfeaff' : morning ? '#f6e7b8' : farm ? '#ff8a6a' : house ? '#9fd8b0' : woods ? '#8fe8cf' : mine ? '#8fc8ff' : vale ? '#f0d78a' : '#ff7a3a'
	const bg = game.money ? MONEY.foyer : game.horizon ? PLANT.dock[game.horizon.night ? 1 : 0] : blood ? (game.locs.find((l) => RIVER.bridge.includes(l.code))?.code ?? RIVER.bridge[0]) : mael ? MAEL.gateway : lair ? LAIR.entryway : light ? LIGHT.cliffside : job ? JOB.shop : road ? GEAR.act : evening ? EVE.crossroads : traces ? TRACES.office : reef ? REEF.churning : deep ? DEEP.coastline : town ? ELINA.square : heath ? HEATH.ruins : morning ? FINAL.crossroads : farm ? NIGHT.farmhouse : house ? HOUSE.foyer : woods ? HOLLOW.hollow : mine ? ROCK.station : vale ? VALE.crossroads : '07042'
	const face = game.money ? MONEY.priscilla : game.horizon ? (game.horizon.night ? PLANT.watchman : PLANT.javier) : blood ? (game.river?.julia ?? RIVER.julia.standard) : mael ? MAEL.hydra : lair ? LAIR.apostle : light ? LIGHT.oceiros : job ? JOB.soldier : road ? GEAR.assassin : traces ? TRACES.aziza : reef ? REEF.terrorV1 : deep ? ELINA.harper : town ? ELINA.dawson : heath ? HEATH.queen : farm ? NIGHT.ursine : house ? '10532b' : woods ? HOLLOW.ursine : mine ? ROCK.hybrid : vale ? VALE.rachel : PIT.amalgam
	const intro = mael ? guide.story.intro?.text : lair ? [guide.story.intro_1?.text, guide.story[game.lair?.flags.includes('mission_succeeded') ? 'intro_2' : 'intro_3']?.text, guide.story[game.lair?.agenda2 === 'v1' ? 'intro_4' : 'intro_5']?.text].filter(Boolean).join('\n\n') : job ? [guide.story.intro?.text, wendy ? guide.story.wendy_story?.text : '', guide.story.intro_continued?.text].filter(Boolean).join('\n\n') : evening ? guide.story.intro_1?.text : reef ? [guide.story.intro_1?.text, guide.story[game.reef?.flags.includes('mission_succeeded') ? 'intro_2' : 'intro_3']?.text].filter(Boolean).join('\n\n') : traces ? [guide.story.intro?.text, guide.story.abducted_rule?.text].filter(Boolean).join('\n\n') : deep ? guide.story.intro?.text : town ? [guide.story.intro_1?.text, [guide.setup.find((x) => x.id === 'info_summary')?.text, ...(guide.setup.find((x) => x.id === 'info_summary')?.bullets ?? []).map((b) => '• ' + b)].join('\n'), guide.story.intro_2?.text].filter(Boolean).join('\n\n') : heath ? [guide.story.intro_day_3?.text, guide.story.intro_3?.text, guide.story.intro_5?.text].filter(Boolean).join('\n\n') : morning ? [guide.story[game.dawn?.log.includes('dr_marquez_has_a_plan') ? 'intro_1' : 'intro_2']?.text, guide.story.intro_3?.text].filter(Boolean).join('\n\n') : farm ? guide.story.intro_1?.text : house ? [guide.story.intro_day_2?.text, guide.story.intro_2?.text].filter(Boolean).join('\n\n') : guide.story.intro?.text
	return (
		<div style={{ position: 'absolute', inset: 0 }} onClick={() => step === 0 && setStep(1)}>
			<Art code={bg} back={woods} crop={blood ? [0.03, 0.14, 0.94, 0.26] : road ? CROP.act : vale || town || traces || reef || job || light || lair || blood ? CROP.location : CROP.agenda} style={{ position: 'absolute', inset: 0, filter: game.money ? 'brightness(0.62) saturate(0.95) contrast(1.1)' : game.horizon && !game.horizon.night ? 'brightness(0.62) saturate(0.9) contrast(1.1)' : blood ? 'brightness(0.42) saturate(0.6) contrast(1.2) hue-rotate(-15deg)' : lair ? 'brightness(0.5) saturate(0.8) contrast(1.1)' : light ? 'brightness(0.62) saturate(0.9) contrast(1.1)' : job ? 'brightness(0.45) saturate(0.7) sepia(0.4) contrast(1.15)' : road ? 'brightness(0.62) saturate(0.9) contrast(1.1)' : reef ? 'brightness(0.5) saturate(0.7) hue-rotate(-10deg) contrast(1.1)' : evening ? 'brightness(0.52) saturate(1.25) sepia(0.35) hue-rotate(-12deg) contrast(1.08)' : traces ? 'brightness(0.42) saturate(0.55) sepia(0.35) contrast(1.12)' : town ? 'brightness(0.5) saturate(0.55) hue-rotate(40deg) contrast(1.05) blur(1px)' : heath ? 'brightness(0.6) saturate(0.7) contrast(1.1) hue-rotate(-8deg)' : morning ? 'brightness(0.68) saturate(0.85) sepia(0.18) contrast(1.05)' : farm ? 'brightness(0.45) saturate(1.3) sepia(0.45) hue-rotate(-25deg) contrast(1.1)' : house ? 'brightness(0.42) saturate(0.6) hue-rotate(60deg) contrast(1.1)' : woods ? 'brightness(0.38) saturate(1.1) hue-rotate(25deg)' : rain ? 'brightness(0.55) saturate(0.55) contrast(1.05)' : mine ? 'brightness(0.55) saturate(1.3) hue-rotate(-10deg)' : vale ? 'brightness(0.7) saturate(1.2)' : 'brightness(0.6)' }} />
			<div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(70% 60% at 50% 45%, transparent, #050a0ccc)' }} />
			{blood && !game.horizon && !game.money && <div className="cob-moon red" aria-hidden />}
			{game.horizon && <PlantScene g={game} intro />}
			{game.money && <PartyScene g={game} intro />}
			{(town || reef || road || (blood && !game.horizon && !game.money)) && <div className="town-fog" aria-hidden />}
			{light && (
				<div className="falcon-point intro" aria-hidden>
					<div className="town-fog">
						<div className="bank" />
						<div className="bank b2" />
						<div className="bank b3" />
					</div>
					<div className="tower" style={lamp}>
						<div className="lamp" />
						<div className="beam" />
					</div>
				</div>
			)}
			{lair && (mael ? <MaelScene g={game} intro /> : <LairScene g={game} intro />)}
			{(rain || traces || job) && (
				<div className="rain" aria-hidden>
					{Array.from({ length: 60 }, (_, k) => (
						<span key={k} style={{ left: `${(k * 37) % 103 - 2}%`, height: 26 + ((k * 11) % 5) * 8, opacity: 0.2 + ((k * 7) % 5) * 0.05, animationDuration: `${0.55 + ((k * 13) % 7) * 0.07}s`, animationDelay: `${-((k * 0.173) % 1.2)}s` }} />
					))}
				</div>
			)}
			{morning && (
				<div className="morning" aria-hidden>
					<div className="shaft" style={{ left: '22%' }} />
					<div className="shaft" style={{ left: '58%', animationDelay: '-6s' }} />
				</div>
			)}
			{/* glowing lines from the enemy to each investigator */}
			<svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, opacity: step === 0 ? 1 : 0.35, transition: 'opacity .5s' }}>
				<defs>
					<filter id="glow">
						<feGaussianBlur stdDeviation="4" result="b" />
						<feMerge>
							<feMergeNode in="b" />
							<feMergeNode in="SourceGraphic" />
						</feMerge>
					</filter>
				</defs>
				{game.invs.map((_, k) => {
					const tx = x0 + k * (W + gap) + W / 2
					return (
						<path
							key={k}
							d={`M${center} ${320 + dy} C ${center + (tx - center) * 0.2} ${380 + dy}, ${tx} ${380 + dy}, ${tx} ${430 + dy}`}
							stroke={glow}
							strokeWidth="5"
							fill="none"
							filter="url(#glow)"
							opacity="0.85"
						>
							<animate attributeName="stroke-opacity" values="0.5;1;0.5" dur="2.4s" repeatCount="indefinite" />
						</path>
					)
				})}
			</svg>
			<div
				className="pop"
				style={{
					position: 'absolute',
					left: center - 85,
					top: 150 + dy,
					width: 170,
					height: 170,
					borderRadius: 10,
					border: `3px solid ${blood ? '#ffb0a0' : mael ? '#c4f5e0' : lair ? '#e4ecb0' : road || light ? '#ffe9a8' : reef ? '#bfe8e0' : town ? '#c8e0d4' : heath ? '#e6f4ff' : farm ? '#ffb39a' : house ? '#cfe8c0' : woods ? '#bff5e6' : mine ? '#bfe0ff' : vale ? '#f5e2a8' : '#ff9a5a'}`,
					boxShadow: blood ? '0 0 40px #d02a2a, 0 0 90px #8a101099' : mael ? '0 0 40px #4fc0a0, 0 0 90px #1f7a6a99' : lair ? '0 0 40px #8fa04a, 0 0 90px #4f6a2a99' : road || light ? '0 0 40px #e8c860, 0 0 90px #a0803099' : reef ? '0 0 40px #5fb0a8, 0 0 90px #2f706899' : town ? '0 0 40px #6fa898, 0 0 90px #3f6f6299' : heath ? '0 0 40px #9fd4ff, 0 0 90px #c9a0ff77' : farm ? '0 0 40px #ff6a4a, 0 0 90px #b0302088' : house ? '0 0 40px #6fbf8a, 0 0 90px #3f7f5a99' : woods ? '0 0 40px #5fe0c0, 0 0 90px #5fe0c077' : mine ? '0 0 40px #6fb6ff, 0 0 90px #6fb6ff77' : vale ? '0 0 40px #e8cf8f, 0 0 90px #e8cf8f77' : '0 0 40px #ff6a2a, 0 0 90px #ff6a2a77',
					overflow: 'hidden',
					opacity: step === 0 ? 1 : 0.4,
				}}
			>
				{house || heath ? (
					<div className="creep enemy" style={{ position: 'absolute', inset: 0 }}>
						<Art code={face} crop={heath ? [0.14, 0.62, 0.5, 0.34] : [0.1, 0.13, 0.8, 0.5]} style={{ width: '100%', height: '100%' }} />
					</div>
				) : (
					// the loom animation goes on a wrapper: on the art itself it would replace the picture's centring transform
					<div className={woods || farm || reef || road || light || lair || blood ? 'creep enemy' : undefined} style={{ position: 'absolute', inset: 0 }}>
						<Art code={face} crop={light ? [0.15, 0.62, 0.4, 0.286] : road || job || lair || blood ? CROP.enemy : reef || farm ? [0.06, 0.56, 0.88, 0.37] : town || traces ? CROP.asset : mine || woods ? CROP.enemy : vale ? CROP.asset : undefined} style={{ width: '100%', height: '100%' }} />
					</div>
				)}
			</div>
			{game.invs.map((inv, k) => (
				<div
					key={inv.idx}
					className="pop"
					style={{
						position: 'absolute',
						left: x0 + k * (W + gap),
						top: 430 + dy,
						width: W,
						height: W * 1.2,
						borderRadius: 8,
						border: `3px solid ${glow}`,
						boxShadow: `0 0 18px ${glow}99`,
						overflow: 'hidden',
						opacity: step === 0 ? 1 : 0.4,
					}}
				>
					<Art code={inv.code} crop={CROP.portrait} style={{ width: '100%', height: '100%' }} />
				</div>
			))}
			{step === 0 && (
				<div className="fade-in" style={{ position: 'absolute', left: 0, right: 0, top: 40 + dy, textAlign: 'center' }}>
					<div className="title" style={{ fontSize: 22, color: '#e8dcc0', letterSpacing: 3 }}>
						{guide.header}
					</div>
					<div className="title gold" style={{ fontSize: vertical ? 40 : 50, whiteSpace: vertical ? 'nowrap' : undefined, textShadow: '0 2px 12px #000' }}>
						{guide.name}
					</div>
					<div className="muted" style={{ fontSize: 18, marginTop: 610 - 150 }}>
						{game.invs.map((i) => PCARDS[i.code].name).join(' · ')} — {game.difficulty[0].toUpperCase() + game.difficulty.slice(1)}
						<br />
						Tap to continue
					</div>
				</div>
			)}
			{step > 0 && (
				<div className="overlay fade-in" onClick={(e) => e.stopPropagation()}>
					<div className="parch pop" style={{ width: 760, maxHeight: 640, display: 'flex', flexDirection: 'column' }}>
						<div className="head">
							<span className="stars" style={{ left: 16 }}>
								✶ ✶
							</span>
							<span className="stars" style={{ right: 16 }}>
								✶ ✶
							</span>
							<h2>{step === 1 ? 'Intro' : 'Scenario Rules'}</h2>
							<h3>{guide.name}</h3>
						</div>
						<div className="body scroll" style={{ flex: 1, overflowY: 'auto' }}>
							{step === 1 ? (
								<div className="story" style={{ whiteSpace: 'pre-line' }}>{strip(intro)}</div>
							) : (
								<div className="story" style={{ fontSize: 15.5 }}>
									{scenarioRules(game.scenario).map((s, k) => {
										return (
											<div key={k} style={{ marginBottom: 10 }}>
												<b className="title" style={{ fontSize: 18 }}>
													{s.title}
												</b>
												<div>{strip(s.text)}</div>
												{s.bullets?.map((b) => (
													<div key={b}>• {strip(b)}</div>
												))}
											</div>
										)
									})}
									{game.scenario === 'the_pit_of_despair' && <div>
										<b className="title" style={{ fontSize: 18 }}>
											Struggle for air
										</b>
										<div>
											If you begin your turn at a fully flooded location, you must enter an unflooded or partially flooded location before your turn ends, or take 5 direct
											damage.
										</div>
									</div>}
								</div>
							)}
						</div>
						<div style={{ textAlign: 'center', padding: 12 }}>
							<button className="btn glow" style={{ fontSize: 20, width: 200 }} onClick={() => (step === 1 ? setStep(2) : onDone())}>
								{step === 1 ? 'Continue' : 'Begin'}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	)
}
