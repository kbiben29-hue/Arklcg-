import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { ENC, GUIDE, PCARDS, RULES, SKILL_NAME, SKILLS, card, hasTrait, scenarioRules, type Skill } from '../data/data'
import {
	lampLit,
	lightBelow,
	canCancel,
	abilityOptions,
	committable,
	inReach,
	packed,
	committedIcons,
	heroTests,
	actCard,
	actClues,
	agendaCard,
	assetSlots,
	canAdvanceAct,
	captive,
	LIGHT,
	lightOpen,
	canCommit,
	connected,
	enemyHp,
	enemyStat,
	fightTargets,
	locAbilities,
	maxSan,
	maySoak,
	moveBarred,
	directiveNote,
	isBroken,
	parleyOptions,
	residentsAt,
	RESIDENT_KEY,
	VALE,
	ROCK,
	DIR_NAME,
	emptySpaces,
	facing,
	isRock,
	PIT,
	isVale,
	railsOf,
	rockCantMove,
	playable,
	shroud,
	skillValue,
	soakers,
	testTotal,
	totalDoom,
	tokenValue,
	type Enemy,
	type Game,
	type InPlay,
	type Intent,
	type Investigator,
	type Location,
	type Dir,
	HOLLOW,
	isDark,
	lanternCode,
	lanternLoc,
	bonusAction,
	EXTRA_LABEL,
	heroExtra,
	engagedWith,
	maxHp,
	enemyDmg,
	canFlipAct,
	DAWN,
	isDawn,
	FINAL,
	HOUSE,
	canInvestigate,
	floorOf,
	houseSeals,
	isLiving,
	siteEnemy,
	NIGHT,
	spotName,
	HEATH,
	beneathCount,
	insectsInPlay,
	insectsInVictory,
	isAloof,
	isRemains,
	remainsInVictory,
	soakOf,
	ELINA,
	SUSPECTS,
	HIDEOUTS,
	ruledOut,
	canSearchLeads,
	rescueProgress,
	isSuspect,
	LEAD_KEY,
	DEEP,
	deepOpen,
	barriersAround,
	REEF,
	GEAR,
	carCode,
	carName,
	carOf,
	carStuck,
	gearMoveCost,
	type Car,
	aboard,
	reefMoveCost,
	holdsRelic,
	RELIC_OF,
	TRACES,
	TRACES_CODEX,
	CULPRITS,
	abductedAll,
	isOtherworld,
	storyAt,
	tracesLocked,
	TRACES_WITNESSES,
	EVE,
	JOB,
	GANG,
	isElite,
	jobThreshold,
	negotiationsOn,
	criminalsInPlay,
	LAIR,
	MAEL,
	maelProgress,
	MAEL_KEYS,
	NO_HEALTH,
	SANCTUMS,
	lairKnows,
	dagonWakesAt,
	inBag,
	slumbering,
	bloodOn,
	sealsOn,
	COBC,
	COB_THREATS,
	RIVER,
	riverJulia,
	riverNight,
	isBeast,
	cobMoveCost,
	PLANT,
	MONEY,
} from '../engine/engine'
import { beneathApply, beneathPages, elinaHolders, KEY_REWARD, KEY_XP, keysKept } from '../engine/beneath'
import { Art, CardView, CROP, openZoom, strip, usePress } from './Card'
import { Bag, ChaosToken, ClassIcon, FloodToken, KeyDot, SkillIcon } from './icons'
import { dagonStirs, LairScene } from './LairScene'
import { ancientStirs, MaelScene } from './MaelScene'
import { useStage, useStageWidth } from './Stage'
import { PhaseTrack } from './PhaseTrack'
import { MEMORIES } from '../engine/epilogue'
import { SoundButton, useGameFx, useSoundOn } from './fx'
import { elinaEarned, truthsApply, truthsPages } from '../engine/truths'
import { addTrauma, deckCodes, maelApply, gearApply, lairApply, lightApply, OCEIROS, needsReinforcements, loadTdcLog, loadTicLog, loadValeLog, saveTdcLog, saveTicLog, saveTtnPlay, saveValeLog, tdcJobApply, type TicLog } from '../store'
import { TicReinforce } from './Reinforce'
import { GuestEnd, SeatChip, WaitNote, type Seat } from './Friend'
import { mayAct } from '../net/seats'
import { BloodEnd, HorizonMarker, horizonHint, MoneyMarker, moneyHint, riverHint, RiverMarker, Sealed } from './Blood'
import { RiverScene } from './RiverScene'
import { PlantScene } from './PlantScene'
import { PartyScene, partyOver } from './PartyScene'

type Act = (it: Intent) => void
const isJuliaCode = (code: string) => code >= '13024' && code <= '13026'
type Pop = { kind: 'loc'; id: string } | { kind: 'resident'; code: string } | { kind: 'enemy'; uid: number } | { kind: 'asset'; uid: number } | { kind: 'self' } | { kind: 'threat'; uid: number } | { kind: 'pursuit' } | { kind: 'predation' } | { kind: 'harper' } | { kind: 'abducted' } | { kind: 'car'; code: string } | { kind: 'maelstrom' } | null

export function Table({ game: g, act: send, seat, onFriend, undo, onHome, onNew, onBlood, onSurvey, onEvening, onDawn, onHouse, onSecond, onFinal, onHeath, onFinalEvening, onElina, onDeep, onReef, onGear, onLight, onLair, onTruths, onOffer, onEpilogue, onUpgrade }: { seat?: Seat; onFriend?: () => void; onBlood?: () => void; onUpgrade?: () => void; onEpilogue?: () => void; onTruths?: () => void; onOffer?: () => void; onLair?: () => void; onLight?: () => void; onGear?: () => void; game: Game; act: Act; undo?: () => void; onHome: () => void; onNew: () => void; onSurvey?: () => void; onEvening?: () => void; onDawn?: () => void; onHouse?: () => void; onSecond?: () => void; onFinal?: () => void; onHeath?: () => void; onFinalEvening?: () => void; onElina?: () => void; onDeep?: () => void; onReef?: () => void }) {
	const p = g.prompt
	const promptInv = p && 'inv' in p ? p.inv : g.active
	/** playing with a friend on another device: only your own investigators answer to you */
	const mine = (k: number) => !seat || seat.mine(k)
	const myPrompt = !p || !('inv' in p) || mine(p.inv)
	const [view, setView] = useState(() => (promptInv != null && mine(promptInv) ? promptInv : Math.max(0, g.invs.findIndex((i) => mine(i.idx)))))
	useEffect(() => {
		if (promptInv != null && mine(promptInv)) setView(promptInv)
	}, [promptInv, p?.kind])
	const [stop, setStop] = useState(0)
	useEffect(() => {
		if (!stop) return
		const t = window.setTimeout(() => setStop(0), 1800)
		return () => window.clearTimeout(t)
	}, [stop])
	const act: Act = (it) => (seat && !mayAct(g, it, mine) ? setStop(Date.now()) : send(it))
	const me = g.invs[view] ?? g.invs[0]
	const myTurn = p?.kind === 'turn' && p.inv === me.idx && myPrompt
	const [pop, setPop] = useState<Pop>(null)
	const [menu, setMenu] = useState<null | 'menu' | 'log' | 'tools' | 'rules'>(null)
	const [mull, setMull] = useState<number[]>([])
	const [picked, setPicked] = useState<number[]>([])
	useEffect(() => {
		setMull([])
		setPicked([])
		setPop(null)
	}, [p?.kind, promptInv, p && 'title' in p ? p.title : null, p && 'then' in p ? p.then : null])

	useEffect(() => {
		if (!menu && !pop) return
		const dismiss = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return
			event.preventDefault()
			if (menu) setMenu(null)
			else setPop(null)
		}
		window.addEventListener('keydown', dismiss)
		return () => window.removeEventListener('keydown', dismiss)
	}, [menu, pop])
	const cancellable = canCancel(g) && myPrompt
	useEffect(() => {
		if (menu || pop || !cancellable) return
		const back = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return
			event.preventDefault()
			act({ t: 'cancel' })
		}
		window.addEventListener('keydown', back)
		return () => window.removeEventListener('keydown', back)
	}, [menu, pop, cancellable, act])
	/** a tap on the open table (outside every window) closes what's open, or calls off the action being taken */
	const tapOutside = (e: MouseEvent) => {
		if (e.target !== e.currentTarget) return
		tapOpenTable()
	}
	const tapOpenTable = () => {
		if (menu === 'log') return setMenu(null)
		if (cancellable) return act({ t: 'cancel' })
		if (p?.kind === 'pickHand' && p.optional && myPrompt) return act({ t: 'pickHand', uids: [] })
	}

	const root = useRef<HTMLDivElement>(null)
	const fxLayer = useRef<HTMLDivElement>(null)
	useGameFx(g, root, fxLayer)

	const committing = p?.kind === 'commit'
	const pickingHand = p?.kind === 'pickHand' && p.inv === me.idx && myPrompt
	const mulligan = p?.kind === 'mulligan' && p.inv === me.idx && myPrompt

	const tapHand = (uid: number, code: string) => {
		if (mulligan) return setMull((m) => (m.includes(uid) ? m.filter((x) => x !== uid) : [...m, uid]))
		if (pickingHand) {
			const max = p.count
			return setPicked((m) => (m.includes(uid) ? m.filter((x) => x !== uid) : m.length < max ? [...m, uid] : m))
		}
		if (committing && mine(me.idx)) return act({ t: 'commit', uid })
		if (myTurn) {
			const c = inReach(me, uid)
			if (c && playable(g, me, c).ok) return act({ t: 'play', uid })
		}
		openZoom(code)
	}

	return (
		<div ref={root} style={{ position: 'absolute', inset: 0 }} onClick={tapOutside}>
			{g.hollow && <Fireflies />}
			{isDawn(g) && <Rain />}
			{g.final && <Morning />}
			{g.eve && <Dusk />}
			{g.house && <Storm />}
			{g.night && <Chaff />}
			{g.heath && <Ash />}
			{g.elina && <TownFog thick={g.elina.fog} />}
			{g.deep && <TownFog thick={0} />}
			{g.deep && <FloodTide stage={g.agenda.stage} />}
			{g.reef && <SeaSwell stage={g.agenda.stage} />}
			{g.gear && <NightRoad g={g} />}
			{g.light && <FalconPoint g={g} />}
			{g.lair && <LairScene g={g} />}
			{g.mael && <MaelScene g={g} />}
			{g.gear && g.gear.fog > 0 && <TownFog thick={g.gear.fog} />}
			{isPit(g) && <SeaCave />}
			{isPit(g) && <FloodTide stage={g.agenda.stage} />}
			{g.job && <Gangland g={g} />}
			{g.river && <RiverScene g={g} />}
			{g.horizon && <PlantScene g={g} />}
			{g.money && <PartyScene g={g} />}
			{g.traces && (g.invs.some((i) => !i.defeated && !i.resigned && isOtherworld(g.locs.find((l) => l.id === i.loc)?.code ?? '')) ? <Ozone /> : <Rain />)}
			<TopBar g={g} act={act} onMenu={() => { setPop(null); setMenu('menu') }} onLog={() => setMenu(menu === 'log' ? null : 'log')} myTurn={myTurn} onPursuit={() => (isPit(g) ? openZoom(PIT.scenario, g.difficulty === 'hard' || g.difficulty === 'expert') : g.gear ? openZoom(GEAR.scenario, g.difficulty === 'hard' || g.difficulty === 'expert') : g.light ? openZoom(LIGHT.scenario, g.difficulty === 'hard' || g.difficulty === 'expert') : g.lair ? openZoom(LAIR.scenario, g.difficulty === 'hard' || g.difficulty === 'expert') : g.reef ? openZoom(REEF.scenario, g.difficulty === 'hard' || g.difficulty === 'expert') : g.deep ? openZoom(DEEP.scenario, g.difficulty === 'hard' || g.difficulty === 'expert') : g.job ? openZoom(JOB.scenario, g.difficulty === 'hard' || g.difficulty === 'expert') : g.river || g.horizon || g.money ? openZoom(g.money ? MONEY.scenario : g.river ? RIVER.scenario : PLANT.scenario, g.difficulty === 'hard' || g.difficulty === 'expert') : setPop({ kind: g.mael ? 'maelstrom' : g.traces ? 'abducted' : g.elina ? 'harper' : g.house ? 'predation' : 'pursuit' }))} />
			<PhaseTrack phase={g.phase} round={g.round} />
			<Map g={g} me={me} myTurn={myTurn} act={act} setPop={setPop} onOpen={tapOpenTable} />
			<InvPanel g={g} me={me} setView={(p?.kind === 'mulligan' || p?.kind === 'pickHand') && myPrompt ? () => {} : setView} setPop={setPop} />
			<ActionBar g={g} me={me} myTurn={myTurn} act={act} />
			<PlayRow g={g} me={me} setPop={setPop} />
			<Hand g={g} me={me} pack={committing || pickingHand ? [] : packed(me)} myTurn={myTurn} committing={committing} marked={mulligan ? mull : pickingHand ? picked : []} onTap={tapHand} />
			<Piles g={g} me={me} committing={committing && myPrompt} act={act} />
			{(p?.kind === 'commit' || p?.kind === 'result') && <TestPanel g={g} act={act} mine={mine} />}
			{p && myPrompt && <PromptLayer g={g} act={act} mull={mull} picked={picked} me={me} />}
			{seat && !g.over && <SeatChip g={g} seat={seat} />}
			{stop > 0 && <WaitNote key={stop} />}
			{pop && <PopMenu g={g} me={me} pop={pop} act={act} close={() => setPop(null)} myTurn={myTurn} />}
			{menu === 'log' && <LogPanel g={g} close={() => setMenu(null)} />}
			{menu && menu !== 'log' && (
				<MenuLayer g={g} me={me} which={menu} setWhich={setMenu} act={act} undo={undo} onHome={onHome} onNew={onNew} onFriend={onFriend} guest={seat?.guest} />
			)}
			{g.over && seat?.guest && <GuestEnd g={g} />}
			{g.over && !seat?.guest && <EndScreen g={g} onBlood={onBlood} onUpgrade={onUpgrade} onHome={onHome} onNew={onNew} onSurvey={onSurvey} onEvening={onEvening} onDawn={onDawn} onHouse={onHouse} onSecond={onSecond} onFinal={onFinal} onHeath={onHeath} onFinalEvening={onFinalEvening} onElina={onElina} onDeep={onDeep} onReef={onReef} onGear={onGear} onLight={onLight} onLair={onLair} onTruths={onTruths} onOffer={onOffer} onEpilogue={onEpilogue} />}
			<div ref={fxLayer} className="fx-layer" />
		</div>
	)
}

// ---------------------------------------------------------------- top
function TopBar({ g, act, onMenu, onLog, myTurn, onPursuit }: { g: Game; act: Act; onMenu: () => void; onLog: () => void; myTurn: boolean; onPursuit: () => void }) {
	const center = useStageWidth() / 2
	const a = agendaCard(g)
	const ac = actCard(g)
	const doom = totalDoom(g)
	const canAct = myTurn && (canAdvanceAct(g) || canFlipAct(g) || canSearchLeads(g))
	const actPress = usePress(canAct ? () => act({ t: 'advanceAct' }) : undefined, () => openZoom(ac.code))
	const agPress = usePress(undefined, () => openZoom(a.code))
	const have = g.invs.filter((i) => !i.defeated && !i.resigned).reduce((n, i) => n + i.clues, 0)
	return (
		<>
			<div className="frame v-agenda" style={{ left: center - 220, top: 6, width: 212, height: 50, display: 'flex', alignItems: 'center', gap: 8, padding: 4, cursor: 'pointer' }} {...agPress}>
				<Art code={a.code} crop={CROP.agenda} style={{ width: 60, height: 40, borderRadius: 2 }} />
				<div style={{ lineHeight: 1.1 }}>
					<div className="title" style={{ fontSize: a.name.length > 18 ? 13 : 16, whiteSpace: 'nowrap' }}>
						{a.name}
					</div>
					<div style={{ fontSize: 15, whiteSpace: g.light ? 'nowrap' : undefined }}>
						<span style={{ color: '#e57' }}>◉</span> {doom} / {a.doom}
						<span className="muted" style={{ fontSize: 12 }}>
							{'  '}doom · agenda {g.agenda.stage}
						</span>
					</div>
				</div>
			</div>
			<div
				className={'frame v-act ' + (canAct ? 'glow' : '')}
				style={{
					left: center + 4,
					top: 6,
					width: 212,
					height: 50,
					display: 'flex',
					alignItems: 'center',
					gap: 8,
					padding: 4,
					cursor: 'pointer',
					boxShadow: canAct ? '0 0 18px #e8cf8f' : undefined,
				}}
				{...actPress}
			>
				<Art code={ac.code} crop={CROP.act} style={{ width: 60, height: 40, borderRadius: 2 }} />
				<div style={{ lineHeight: 1.1 }}>
					<div className="title" style={{ fontSize: ac.name.length > (g.gear ? 17 : 18) ? 13 : 16, whiteSpace: 'nowrap' }}>
						{ac.name}
					</div>
					<div style={{ fontSize: 15 }}>
						{g.eve ? (
							<span className="muted" style={{ fontSize: 13 }} title={g.eve.lambs ? 'Evade Resident enemies by 2 or more to add them to the victory display' : 'Objective: if Mother Rachel is defeated (→R1)'}>
								{g.eve.lambs ? `Lambs · at the table ${g.victory.filter((c) => hasTrait(c, 'resident')).length}/${1 + g.invs.length}` : g.enemies.some((e) => e.code === EVE.rachel) ? 'Defeat Mother Rachel (→R1)' : 'Confront Mother Rachel'}
							</span>
						) : g.final && g.dawn ? (
							<span className="muted" style={{ fontSize: 13 }}>
								{g.dawn.flipped ? 'The Bliss · ' : ''}codex {g.vale!.codex.length}
								{g.final.plan ? <span title="Simeon’s fireworks hidden" style={{ color: '#f0c46a' }}> · ✶{g.final.fireworks}/{g.invs.length}</span> : null}
							</span>
						) : isDawn(g) && g.dawn ? (
							<span className="muted" style={{ fontSize: 13 }}>
								{g.dawn.flipped ? 'A Mistake · ' : 'Talk to the locals · '}codex {g.vale!.codex.length}/16
							</span>
						) : isVale(g) && g.vale ? (
							<span className="muted" style={{ fontSize: 13 }}>
								Befriend the locals · codex {g.vale.codex.length}/16
							</span>
						) : g.rock ? (
							<span style={{ fontSize: 13 }}>
								<span style={{ color: '#d9a35b' }}>▣</span> {g.rock.ref} {g.act.stage === 1 ? 'scrap' : 'switch'}
								{g.rock.ref === 1 ? '' : g.act.stage === 1 ? 's' : 'es'}
								{g.act.stage === 2 && g.rock.cart && !railsReady(g) ? (
									<span style={{ color: '#ff8a6a' }}> · ⚠ track ahead!</span>
								) : (
									<span className="muted"> · {g.act.stage === 1 ? 'to the station' : 'to the exit'}</span>
								)}
							</span>
						) : g.night ? (
							<span style={{ fontSize: 13 }} title="Damage on The Captives (10 health). At dawn: 4 or less → Resolution 1">
								<span style={{ color: '#e0786a' }}>♥</span> Captives {10 - g.night.captives}/10
							</span>
						) : g.house ? (
							<span style={{ fontSize: 13 }}>
								{g.act.stage === 1 ? (
									<>
										<span style={{ color: '#c9a35b' }}>⛨</span> {g.locs.filter((l) => l.seal).length} sealed · {g.house.defeated} down
										<span className="muted"> · {g.locs.filter((l) => l.seal).length + g.house.defeated}/7</span>
									</>
								) : g.house.act2 === 'heart' ? (
									<span className="muted">Destroy the Shapeless Cellar</span>
								) : (
									<span className="muted">Bring it down · {g.locs.length} room{g.locs.length === 1 ? '' : 's'} left</span>
								)}
							</span>
						) : g.gear ? (
							<span style={{ fontSize: 13 }} title="Objective: every undefeated investigator at Falcon Point Approach → R1. It is one of the last three cards of the Road deck">
								{(() => {
									const fp = g.locs.find((l) => l.code === GEAR.falcon && l.revealed)
									const on = g.invs.filter((i) => !i.defeated)
									return fp ? `Falcon Point: ${on.filter((i) => i.loc === fp.id).length}/${on.length} there` : 'Drive to Falcon Point ⇢'
								})()}
							</span>
						) : g.light && g.act.stage > 1 ? (
							g.act.stage === 2 ? (
								<span style={{ fontSize: 13 }} title="Objective: enter the Lighthouse Basement, below the Stairwell. You need the blue key Oceiros Marsh carries: evade him (a key for each point you succeed by) or defeat him">
									<KeyDot k="blue" size={12} /> {g.invs.some((i) => i.keys.includes('blue')) ? 'Go to the basement' : 'Oceiros has it'}
								</span>
							) : (
								<span style={{ fontSize: 13 }} title="Find the black and red keys, then resign at the Falcon Point Gatehouse or in the Moon Room (while it is unflooded). At the end of the investigation phase a fully flooded location deals 3 damage or sweeps you down one level">
									{(['black', 'red'] as const).map((k) => (
										<span key={k} style={{ opacity: g.light!.actKeys.includes(k) || g.invs.some((i) => !i.defeated && i.keys.includes(k)) ? 1 : 0.35 }}>
											<KeyDot k={k} size={12} />
										</span>
									))}{' '}
									then get out{g.light.out.length ? ` · ${g.light.out.length} out` : ''}
								</span>
							)
						) : g.lair ? (
							g.act.stage === 1 ? (
								lairKnows(g, 'caves') ? (
									<span style={{ fontSize: 13 }} title="Objective: every surviving investigator at the Grand Entryway">
										Gather at the Entryway {g.invs.filter((i) => !i.defeated && !i.resigned && g.locs.find((l) => l.id === i.loc)?.code === LAIR.entryway).length}/{g.invs.filter((i) => !i.defeated && !i.resigned).length}
									</span>
								) : (
									<span style={{ fontSize: 13 }} title="Take the black key (the Apostle of Dagon has it) to Foul Corridors to unlock the third floor, and find the purple key there. Then spend it with the clues at the Grand Entryway">
										<span style={{ color: '#8c8' }}>◉</span> {have}/{3 * g.invs.length} · <KeyDot k={lairKnows(g, 'third') ? 'purple' : 'black'} size={12} /> {lairKnows(g, 'third') ? 'to the Entryway' : 'opens floor 3'}
									</span>
								)
							) : g.act.stage === 2 ? (
								<span style={{ fontSize: 13 }} title="Find the Doorway to the Depths among the Tidal Tunnels, then spend the green key and the clues there, as a group">
									<span style={{ color: '#8c8' }}>◉</span> {have}/{3 * g.invs.length} · <KeyDot k="green" size={12} /> Doorway
								</span>
							) : (
								<span style={{ fontSize: 13 }} title="At the Lair of Dagon, test Willpower or Agility (3) to place your clues on the act">
									Ritual <span style={{ color: '#8c8' }}>◉</span> {g.act.clues}/{3 * g.invs.length} · you {have}
								</span>
							)
						) : g.mael ? (
							g.act.stage === 1 ? (
								<span style={{ fontSize: 13 }} title="Objective: the blue, red, green and yellow keys, and every investigator at the Gateway to Y'ha-nthlei. Then you may enter the city">
									{MAEL_KEYS.map(({ key: k }) => (
										<span key={k} style={{ opacity: g.invs.some((i) => !i.defeated && i.keys.includes(k)) ? 1 : 0.3 }}>
											<KeyDot k={k} size={12} />
										</span>
									))}{' '}
									· <span style={{ color: '#8c8' }}>◉</span> {have}
								</span>
							) : (
								<span style={{ fontSize: 13, whiteSpace: 'nowrap' }} title="Objective: every location unflooded. Tap the marker next to the act for every objective">
									{g.mael.acts.map((v) => `${{ v1: 'Drained', v2: 'Riches', v3: 'Hurt' }[v]} ${maelProgress(g, v).join('/')}`).join(' · ')}
									{g.mael.acts.length < 2 && <> · <span style={{ color: '#8c8' }}>◉</span> {have}</>}
								</span>
							)
						) : g.reef ? (
							<span style={{ fontSize: 13 }} title="Objective: control the purple, white and black keys (claimed in the Unfathomable Depths of Y'ha-nthlei) → R1">
								<span style={{ color: '#8c8' }}>◉</span> {have} ·{' '}
								{(['purple', 'white', 'black'] as const).map((k) => (
									<span key={k} style={{ opacity: g.invs.some((i) => !i.defeated && !i.resigned && i.keys.includes(k)) ? 1 : 0.3 }}>
										<KeyDot k={k} size={12} />
									</span>
								))}
								{g.reef.actKeys.length ? <span className="muted"> · {g.reef.actKeys.length} on the act</span> : null}
							</span>
						) : g.deep ? (
							<span style={{ fontSize: 13 }} title="Objective: get to the Railroad Station (far west) and resign there">
								<span style={{ color: '#8c8' }}>◉</span> {have} · ⇠ Railroad Station{g.invs.some((i) => i.resigned) ? ` · ${g.invs.filter((i) => i.resigned).length} escaped` : ''}
							</span>
						) : g.job ? (
							<span style={{ fontSize: 13 }}>
								{g.act.stage === 1 ? (
									<span title="Parley with engaged Criminal enemies (spend clues equal to their remaining health): each puts 1 clue on the act. At the end of the round, with enough clues, the act advances">
										<span style={{ color: '#8c8' }}>◉</span> {g.act.clues} / {jobThreshold(g)} <span className="muted">on the act · you {have}</span>
									</span>
								) : g.act.stage === 2 ? (
									<span title="Damage her (→ advance), or parley and give her 3 of your clues (→ advance, and her gang sides with you)">
										{(() => {
											const b = g.enemies.find((e) => e.code === GANG[g.job!.gang].boss)
											return b ? `${card(b.code).name.split(' ')[0]}: ${b.clues ?? 0}/3 clues · or hurt her` : 'Deal with the boss'
										})()}
									</span>
								) : (
									<span title="At the end of the round, if an Elite enemy is in the victory display: Resolution 1">
										{g.victory.some(isElite) ? '✓ A boss is down' : 'Take down a boss'}
									</span>
								)}
							</span>
						) : g.cob ? (
							<span style={{ fontSize: 13, whiteSpace: 'nowrap' }} title={(g.money ? moneyHint : g.horizon ? horizonHint : riverHint)(g).title}>
								{(g.money ? moneyHint : g.horizon ? horizonHint : riverHint)(g).text}
							</span>
						) : g.traces ? (
							<span style={{ fontSize: 13 }}>
								{g.act.stage <= 2 ? (
									<span title="Follow up on your leads: each Witness's codex A, B or C seals a token">
										<span style={{ color: '#8c8' }}>◉</span> {have} · {g.traces.leads.length} leads · seal {g.traces.sealed.length + 1}
									</span>
								) : g.act.stage === 3 ? (
									<span className="muted">Hunt down the Suspects</span>
								) : (
									<span title="Defeat the Dimensional Shambler, then bring the culprit to an Arkham location">
										{g.victory.includes(TRACES.shambler) ? '✓' : '○'} Shambler · {tracesCulpritHome(g) ? '✓' : '○'} to Arkham
									</span>
								)}
							</span>
						) : g.elina ? (
							<span style={{ fontSize: 13 }}>
								{g.act.stage === 1 ? (
									<>
										<span style={{ color: '#8c8' }}>◉</span> {have} · {g.elina.leads.length} leads
										<span className="muted">{canAct ? ' · tap: Parley' : g.elina.used.includes('leads@round') ? ' · searched' : ''}</span>
									</>
								) : (
									<span title="The Rescue: free Elina Harper (no clues at the hideout) and/or subdue the kidnapper">
										{rescueProgress(g).freed ? '✓' : '○'} freed {rescueProgress(g).both ? '&' : 'or'} {rescueProgress(g).caught ? '✓' : '○'} caught
									</span>
								)}
							</span>
						) : g.heath ? (
							<span style={{ fontSize: 13 }}>
								{g.act.stage === 1 ? (
									<>
										<span style={{ color: '#8c8' }}>◉</span> {have} / {actClues(g)}
										<span className="muted"> · at the Ruins</span>
									</>
								) : (
									<span title="Crystal Remains in the victory display">
										<span style={{ color: '#bfe6ff' }}>✧</span> Remains laid {remainsInVictory(g)}/3
									</span>
								)}
							</span>
						) : g.hollow ? (
							<span style={{ fontSize: 13 }}>
								{g.act.stage === 1 ? (
									<>
										<span style={{ color: '#8c8' }}>◉</span> {have} / {actClues(g)}
										<span className="muted"> · all at one Lair</span>
									</>
								) : g.act.stage === 2 ? (
									<>
										<span style={{ color: '#8c8' }}>◉</span> {have} / {2 * g.invs.length}
										<span className="muted"> · find the Hollow</span>
									</>
								) : (
									<span className="muted">Find Glimmering Meadow · resign</span>
								)}
							</span>
						) : g.act.stage === 1 ? (
							<>
								<span style={{ color: '#8c8' }}>◉</span> {have} / {actClues(g)}
								<span className="muted" style={{ fontSize: 12 }}>
									{canAct ? '  tap to advance' : '  clues'}
								</span>
							</>
						) : (
							<span className="muted" style={{ fontSize: 13 }}>
								Find a way out
							</span>
						)}
					</div>
				</div>
			</div>
			<div className="v-marker">
			{g.vale && <DayMarker g={g} left={center + 226} onPursuit={onPursuit} />}
			{g.elina && <HarperMarker g={g} left={center + 226} onTap={onPursuit} />}
			{g.deep && <DeepMarker g={g} left={center + 226} onTap={onPursuit} />}
			{g.reef && <ReefMarker g={g} left={center + 226} onTap={onPursuit} />}
			{g.gear && <GearMarker g={g} left={center + 226} onTap={onPursuit} />}
			{g.light && <LightMarker g={g} left={center + 226} onTap={onPursuit} />}
			{g.lair && <LairMarker g={g} left={center + 226} onTap={onPursuit} />}
			{g.mael && <MaelMarker g={g} left={center + 226} onTap={onPursuit} />}
			{g.traces && <TracesMarker g={g} left={center + 226} onTap={onPursuit} />}
			{g.job && <JobMarker g={g} left={center + 226} onTap={onPursuit} />}
			{g.river && <RiverMarker g={g} left={center + 226} onTap={onPursuit} />}
			{g.horizon && <HorizonMarker g={g} left={center + 226} onTap={onPursuit} />}
			{g.money && <MoneyMarker g={g} left={center + 226} onTap={onPursuit} />}
			{isPit(g) && <PitMarker g={g} left={center + 226} onTap={onPursuit} />}
			</div>
			<SoundButton style={{ right: 146, top: 12 }} />
			<button className="btn sq" style={{ position: 'absolute', right: 98, top: 12 }} onClick={onLog} title="Log">
				☰
			</button>
			<button className="btn" style={{ position: 'absolute', right: 12, top: 12, zIndex: 45 }} onClick={onMenu}>
				Menu
			</button>
		</>
	)
}

// ---------------------------------------------------------------- left
function InvPanel({ g, me, setView, setPop }: { g: Game; me: Investigator; setView: (i: number) => void; setPop: (p: Pop) => void }) {
	const extra = heroExtra(g, me)
	const c = PCARDS[me.code]
	const slots = ['hand', 'hand', 'arcane', 'accessory', 'body', 'ally']
	const used: Record<string, InPlay[]> = {}
	for (const x of me.play) for (const s of assetSlots(g, x.code)) (used[s] ??= []).push(x)
	const slotCards: (InPlay | null)[] = []
	const counter: Record<string, number> = {}
	for (const s of slots) {
		const k = counter[s] ?? 0
		counter[s] = k + 1
		slotCards.push(used[s]?.[k] ?? null)
	}
	const own = g.prompt?.kind === 'turn' && g.prompt.inv === me.idx ? abilityOptions(g, me, 'turn').filter((a) => a.uid === 'inv') : []
	const press = usePress(() => (own.length ? setPop({ kind: 'self' }) : openZoom(me.code)), () => openZoom(me.code))
	return (
		<>
			<div style={{ position: 'absolute', left: 10, top: 6, display: 'flex', gap: 8, alignItems: 'center' }}>
				<ClassIcon cls={me.role ?? c.cls} size={52} />
				{g.invs.length > 1 &&
					g.invs.map((i) => (
						<div key={i.idx} onClick={() => setView(i.idx)} style={{ cursor: 'pointer', opacity: i.idx === me.idx ? 1 : 0.55, position: 'relative' }} title={i.name}>
							<Art code={i.code} crop={CROP.portrait} style={{ width: 34, height: 38, border: `1.5px solid ${i.idx === g.active ? '#e8cf8f' : '#555'}`, borderRadius: 3 }} />
							{bloodOn(g, i) > 0 && <div className="sealed-count">{bloodOn(g, i)}</div>}
							{(i.defeated || i.resigned) && <div style={{ position: 'absolute', inset: 0, background: '#000a', fontSize: 10, display: 'grid', placeItems: 'center' }}>{i.resigned ? 'out' : '✝'}</div>}
						</div>
					))}
			</div>
			<div className="frame v-portrait" style={{ left: 4, top: 64, width: 196, height: 170, padding: 4, display: 'flex', gap: 4 }}>
				<div {...press} style={{ flex: 1, cursor: 'pointer', position: 'relative', ...(own.some((a) => a.ok) ? { boxShadow: '0 0 0 2px #e8cf8f, 0 0 14px #e8cf8f' } : {}) }}>
					<Art code={me.code} crop={CROP.portrait} style={{ width: '100%', height: '100%', borderRadius: 2 }} />
					<Sealed g={g} i={me} />
					{(me.doom ?? 0) > 0 && (
						<div className="inv-doom" title={`${me.doom} doom on ${me.name}'s investigator card (it counts toward the agenda)`}>
							◉ {me.doom}
						</div>
					)}
				</div>
				<div className="v-slots" style={{ display: 'flex', flexDirection: 'column', gap: 3, width: 36 }}>
					{slotCards.map((x, k) =>
						x ? (
							<div key={k} onClick={() => setPop({ kind: 'asset', uid: x.uid })} style={{ cursor: 'pointer' }} title={card(x.code).name}>
								<Art code={x.code} style={{ width: 34, height: 24, border: '1px solid var(--gold)', borderRadius: 2, filter: x.exhausted ? 'grayscale(1) brightness(.6)' : undefined }} />
							</div>
						) : (
							<div key={k} style={{ width: 34, height: 24, border: '1px solid #333', borderRadius: 2, display: 'grid', placeItems: 'center', fontSize: 10, color: '#666' }}>
								{slots[k].slice(0, 3)}
							</div>
						),
					)}
				</div>
			</div>
			<div className="frame inv-panel v-stats" style={{ left: 4, top: 240, width: 142, height: 236, padding: '2px 0' }}>
				<div className="title" style={{ textAlign: 'center', fontSize: 17, padding: '4px 0', borderBottom: '1px solid var(--gold-dim)' }}>
					{me.name}
				</div>
				<div className="stats">
					<div>
						<span>♥ Health</span>
						<b style={{ color: me.damage ? '#f99' : undefined }}>
							{maxHp(g, me) - me.damage}/{maxHp(g, me)}
						</b>
					</div>
					<div>
						<span>☁ Sanity</span>
						<b style={{ color: me.horror ? '#9bf' : undefined }}>
							{maxSan(g, me) - me.horror}/{maxSan(g, me)}
						</b>
					</div>
					<div>
						<span>▣ Resources</span>
						<b>{me.resources}</b>
					</div>
					<div>
						<span>◉ Clues</span>
						<b>{me.clues}</b>
					</div>
				</div>
				<div className="v-skills" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, padding: 6 }}>
					{SKILLS.map((s) => (
						<div key={s} style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center' }} title={SKILL_NAME[s]}>
							<SkillIcon s={s} size={22} />
							<b style={{ fontSize: 17 }}>{skillValue(g, me, s)}</b>
						</div>
					))}
				</div>
				{me.keys.length > 0 && (
					<div style={{ display: 'flex', gap: 4, justifyContent: 'center', alignItems: 'center' }}>
						{me.keys.map((k, n) => (
							<KeyDot key={n} k={k} />
						))}
						{g.reef &&
							(['purple', 'white', 'black'] as const)
								.filter((k) => holdsRelic(g, me, k))
								.map((k) => <RelicChip key={k} code={RELIC_OF[k]!} k={k} />)}
					</div>
				)}
			</div>
			<div className="frame v-acts" style={{ left: 152, top: 240, width: 48, height: 236, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 8, gap: 6 }}>
				<div className="title muted" style={{ fontSize: 11 }}>
					Acts
				</div>
				{[0, 1, 2].map((k) => (
					<div
						key={k}
						style={{
							width: 26,
							height: 26,
							borderRadius: '50%',
							display: 'grid',
							placeItems: 'center',
							fontSize: 14,
							background: k < me.actions && g.active === me.idx ? 'radial-gradient(circle at 35% 30%, #fff, #e8cf8f 60%, #8c6a2c)' : '#222',
							color: '#2a2117',
							border: '1.5px solid #6b5a38',
						}}
					>
						➤
					</div>
				))}
				{me.actions > 3 && g.active === me.idx && <div className="gold">+{me.actions - 3}</div>}
				{extra && <div className="gold" style={{ fontSize: 11, lineHeight: 1.1, textAlign: 'center' }}>+1 {EXTRA_LABEL[extra]}</div>}
				<div className="muted" style={{ fontSize: 11, textAlign: 'center', marginTop: extra ? -4 : 6 }}>
					{me.defeated ? 'Defeated' : me.resigned ? 'Escaped' : g.active === me.idx ? (g.outOfTurn ? '1 action' : extra ? '' : 'Your turn') : me.turnDone && g.phase === 'investigation' ? 'Done' : ''}
				</div>
			</div>
		</>
	)
}

function ActionBar({ g, me, myTurn, act }: { g: Game; me: Investigator; myTurn: boolean; act: Act }) {
	const l = g.locs.find((x) => x.id === me.loc)
	const B = ({ label, onClick, ok }: { label: string; onClick: () => void; ok: boolean }) => (
		<button className="btn" style={{ width: 106, fontSize: 16 }} disabled={!ok} onClick={onClick}>
			{label}
		</button>
	)
	const [moving, setMoving] = useState(false)
	useEffect(() => setMoving(false), [g.prompt])
	const can = myTurn && me.actions > 0
	// Theo Peters: an extra action that can only move
	const canMove = (can || (myTurn && bonusAction(g, me, 'move'))) && !g.rock?.cart
	return (
		<div className="v-actions" style={{ position: 'absolute', left: 6, top: 590, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, width: 218 }}>
			<B label="Investigate" ok={can && !!l && canInvestigate(g, l)} onClick={() => act({ t: 'investigate' })} />
			<B label={moving ? 'Tap a place' : g.rock?.cart ? 'Ride the cart' : 'Move'} ok={canMove} onClick={() => setMoving(true)} />
			<B label="Draw" ok={can} onClick={() => act({ t: 'draw' })} />
			<B label="Resource" ok={can} onClick={() => act({ t: 'resource' })} />
			<button className={'btn ' + (myTurn && me.actions === 0 ? 'glow' : '')} style={{ gridColumn: '1 / 3', fontSize: 16 }} disabled={!myTurn} onClick={() => act({ t: 'endTurn' })}>
				{myTurn && g.outOfTurn ? 'Skip action' : 'End Turn'}
			</button>
		</div>
	)
}

// ---------------------------------------------------------------- the map
/** A choice made by tapping the map (Written in Rock: slide/swap targets). */
function mapPick(g: Game): Set<string> | null {
	const p = g.prompt
	const night = nightPick(g)
	if (night) return new Set(night.filter((id) => !id.includes('|')))
	const road = gearPick(g)
	if (road) return new Set(road)
	if (p?.kind !== 'choose' || (p.data as { map?: string } | undefined)?.map !== 'shift') return null
	return new Set(p.options.filter((o) => !o.disabled).map((o) => o.id))
}
/** The Longest Night: a choice of locations (or of the gaps between two of them, for a barrier) is made on the map. */
function nightPick(g: Game): string[] | null {
	const p = g.prompt
	if (!g.night || p?.kind !== 'choose') return null
	const ids = p.options.filter((o) => !o.disabled).map((o) => o.id)
	const isLoc = (id: string) => g.locs.some((l) => l.id === id)
	if (!ids.length || !ids.every((id) => isLoc(id) || (id.includes('|') && id.split('|').every(isLoc)))) return null
	return ids
}

/** Horror in High Gear: where to drive, where to look, where a pursuer appears — chosen by tapping the road.
 * A Light in the Fog: which tunnel to look into, what to flood or drain. */
function gearPick(g: Game): string[] | null {
	const p = g.prompt
	if (!(g.gear || g.light || g.lair || g.mael || g.cob) || p?.kind !== 'choose' || !p.options.length || !p.options.every((o) => g.locs.some((l) => l.id === o.id))) return null
	return p.options.map((o) => o.id)
}

/** Vertical mode: the map's box, between the agenda / act and the cards in play; places never get smaller than this. */
const V_MAP_TOP = 172
const V_MAP_BOTTOM = 434
const V_MIN_TILE = 84
/** room on the right for the enemies and residents hanging off the last column */
const V_MAP_EDGE = 24
function Map({ g, me, myTurn, act, setPop, onOpen }: { g: Game; me: Investigator; myTurn: boolean; act: Act; setPop: (p: Pop) => void; onOpen: () => void }) {
	const { width: stageWidth, height: stageHeight, vertical } = useStage()
	const spaces = emptySpaces(g)
	// Hemlock House: the house keeps its shape (three columns, four floors) as rooms come down
	const house = !!g.house
	// Horror in High Gear: the road runs left to right, or bottom to top on a screen held upright
	const gear = !!g.gear
	const flat = (l: Location): [number, number] => (gear && vertical ? [l.y, -l.x] : [l.x, l.y])
	const xs = [...g.locs.map((l) => flat(l)[0]), ...spaces.map(([x]) => x), ...(house ? [0, 2] : [])]
	const ys = [...g.locs.map((l) => flat(l)[1]), ...spaces.map(([, y]) => y), ...(house ? [0, 3] : [])]
	const minX = Math.min(...xs)
	const maxX = Math.max(...xs)
	const minY = Math.min(...ys)
	const maxY = Math.max(...ys)
	const cols = maxX - minX + 1
	const rows = maxY - minY + 1
	// vertical mode: the map is its own box (it scrolls when the places would get too small to tap); floor labels need room
	const label = vertical && house ? 72 : 0
	const area = vertical ? { x: label + 8, y: 0, w: stageWidth - 16 - label - 8 - V_MAP_EDGE, h: stageHeight - V_MAP_TOP - V_MAP_BOTTOM } : gear ? { x: 12, y: 0, w: stageWidth - 340 - 12 - V_MAP_EDGE, h: 448 } : { x: 236, y: 64, w: stageWidth - 340, h: 448 }
	// the rail maze is drawn as compact art tiles (hold one to read the card), so the tunnels stay big enough to tap
	const rails = !!g.rock && g.act.stage === 2
	// a big forest is drawn as compact art tiles too, so it still fits and stays tappable
	// the Vale (its four preludes) is drawn as art tiles too, spaced wider so the residents stand beside each tile
	const vale = isVale(g)
	const tiles = rails || (!!g.hollow && rows > 3) || house || vale || !!g.night || !!g.heath || !!g.elina || !!g.deep || !!g.reef || !!g.traces || !!g.job || !!g.cob || !!g.light || !!g.lair || !!g.mael || gear || isPit(g)
	const ratio = house ? 0.78 : tiles ? 0.82 : 1.396
	const fitW = Math.min(house ? 150 : tiles ? 130 : 116, (area.w / cols) * (vale ? 0.62 : 0.78), (area.h / rows) / ratio * 0.86)
	const W = vertical || gear ? Math.max(fitW, V_MIN_TILE) : fitW
	const H = W * ratio
	const spread = W * (house ? 1.5 : vale ? 1.6 : tiles ? 1.25 : 1.32)
	const cw = vertical || gear ? Math.max(W * 1.25, Math.min(spread, area.w / cols)) : Math.min(spread, area.w / cols)
	const ch = gear ? Math.max(H * 1.3, Math.min(H * 1.6, area.h / rows)) : vertical ? Math.max(H * 1.15, Math.min(H * 1.4, area.h / rows)) : Math.min(H * 1.1, area.h / rows)
	const ox = area.x + Math.max(0, area.w - cw * cols) / 2
	const oy = area.y + Math.max(0, area.h - ch * rows) / 2
	const near = new Set(myTurn && !moveBarred(g, me) ? connected(g, me.loc!).filter((id) => !(g.rock && rockCantMove(g, me, id)) && deepOpen(g, me.loc!, id) && lightOpen(g, me, id) && (!g.reef || (reefMoveCost(g, me, id) ?? 99) <= me.actions) && (!g.gear || (gearMoveCost(g, me, id) ?? 99) <= me.actions) && (!g.cob || 1 + cobMoveCost(g, me, id) <= me.actions)) : [])
	const at = (x: number, y: number) => ({ left: ox + (x - minX) * cw + (cw - W) / 2, top: oy + (y - minY) * ch + (ch - H) / 2 })
	const pos = (l: Location) => at(...flat(l))
	const pick = mapPick(g)
	const edgePick = (nightPick(g) ?? []).filter((id) => id.includes('|'))
	const cartLoc = g.rock?.cart ? g.locs.find((l) => l.id === g.rock!.cart!.loc) : undefined
	const ahead = facing(g)
	// vertical mode: a map bigger than its box follows you
	const scroller = useRef<HTMLDivElement>(null)
	const mine = g.locs.find((l) => l.id === me.loc)
	const myX = mine ? pos(mine).left + W / 2 : 0
	const myY = mine ? pos(mine).top + H / 2 : 0
	useEffect(() => {
		const el = scroller.current
		if (el && mine) el.scrollTo({ left: myX - el.clientWidth / 2, top: myY - el.clientHeight / 2, behavior: 'smooth' })
	}, [vertical, me.loc, myX, myY])
	const board = (
		<>
			<svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
				{gear && <Road g={g} pos={pos} W={W} H={H} up={vertical} />}
				{!rails &&
					!gear &&
					g.locs.flatMap((l) =>
						connected(g, l.id)
							.filter((o) => o > l.id || (!!g.cob && !connected(g, o).includes(l.id)))
							// a whole row is connected: draw it as one line, from neighbour to neighbour
							.filter((o) => { const x = g.locs.find((y) => y.id === o)!; return !g.light || x.y !== l.y || Math.abs(x.x - l.x) < 1.5 })
							.map((o) => {
								const a = pos(l)
								const other = g.locs.find((x) => x.id === o)!
								const b = pos(other)
								// Hemlock House: a secret passage (not next door) glows violet
								const passage = house && Math.abs(other.x - l.x) + Math.abs(other.y - l.y) > 1
								// Children of Blood: some ways only lead one way
								if (g.cob && !connected(g, o).includes(l.id)) return <OneWay key={l.id + o} from={[a.left + W / 2, a.top + H / 2]} to={[b.left + W / 2, b.top + H / 2]} gap={H / 2} />
								return <line key={l.id + o} x1={a.left + W / 2} y1={a.top + H / 2} x2={b.left + W / 2} y2={b.top + H / 2} stroke={passage ? '#b48cffaa' : '#c9a56055'} strokeWidth={passage ? 4 : 3} strokeDasharray={passage ? '2 7' : '6 6'} />
							}),
					)}
				{/* rail icons: track stubs out of each edge; lined-up rails meet and glow */}
				{rails &&
					g.locs.flatMap((l) => {
						const p = pos(l)
						const cx = p.left + W / 2
						const cy = p.top + H / 2
						const linked = connected(g, l.id)
						return railsOf(g, l)
							.split('')
							.map((d) => {
								const dir = d as Dir
								const [dx, dy] = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }[dir]
								const other = g.locs.find((x) => x.x === l.x + dx && x.y === l.y + dy)
								const ok = !!other && linked.includes(other.id)
								const len = dx ? cw / 2 : ch / 2
								const x1 = cx + dx * (W / 2 - 4)
								const y1 = cy + dy * (H / 2 - 4)
								const x2 = cx + dx * (len + 1)
								const y2 = cy + dy * (len + 1)
								const off = 6
								const col = ok ? '#f2d58a' : '#9c8558'
								const ties = [0.25, 0.55, 0.85].map((f) => [x1 + (x2 - x1) * f, y1 + (y2 - y1) * f])
								return (
									<g key={l.id + d} opacity={ok ? 1 : 0.8}>
										{ok && <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#f2d58a44" strokeWidth={22} />}
										{ties.map(([tx, ty], k) => (
											<line key={k} x1={tx + dy * (off + 3)} y1={ty + dx * (off + 3)} x2={tx - dy * (off + 3)} y2={ty - dx * (off + 3)} stroke="#5b4632" strokeWidth={3} />
										))}
										<line x1={x1 + dy * off} y1={y1 + dx * off} x2={x2 + dy * off} y2={y2 + dx * off} stroke={col} strokeWidth={3} />
										<line x1={x1 - dy * off} y1={y1 - dx * off} x2={x2 - dy * off} y2={y2 - dx * off} stroke={col} strokeWidth={3} />
									</g>
								)
							})
					})}
			</svg>
			{spaces.map(([x, y]) => {
				const id = `E:${x},${y}`
				const p = at(x, y)
				const hot = pick?.has(id)
				return (
					<div
						key={id}
						className={'empty-space' + (hot ? ' pick' : '')}
						style={{ left: p.left, top: p.top, width: W, height: H }}
						onClick={() => hot && act({ t: 'choose', id })}
						title="Empty space"
					/>
				)
			})}
			{g.locs.map((l) => (
				<LocTile
					key={l.id}
					g={g}
					l={l}
					W={W}
					at={pos(l)}
					can={near.has(l.id) && (me.actions > 0 || bonusAction(g, me, 'move'))}
					here={l.id === me.loc}
					act={act}
					setPop={setPop}
					me={me}
					myTurn={myTurn}
					pick={pick?.has(l.id) ? () => act({ t: 'choose', id: l.id }) : undefined}
					picking={!!pick}
					ahead={!!ahead?.l && ahead.l.id === l.id ? (cartLoc && connected(g, cartLoc.id).includes(l.id) ? 'ok' : 'bad') : undefined}
					H={H}
				/>
			))}
			{house &&
				[0, 1, 2, 3, 4].filter((y) => y >= minY && y <= maxY).map((y) => (
					<div key={y} className="floor-label" style={{ left: vertical ? 0 : at(minX, y).left - 82, top: at(minX, y).top + H / 2 - 10, width: 70 }}>
						{['4th floor', '3rd floor', '2nd floor', '1st floor', 'Cellar'][y]}
					</div>
				))}
			{cartLoc && <MineCart g={g} at={pos(cartLoc)} W={W} dir={g.rock!.cart!.dir} />}
			{g.hollow && <LanternGlow g={g} pos={pos} W={W} H={H} />}
			{(g.night || g.deep) &&
				Object.entries((g.night ?? g.deep)!.barriers).map(([k, n]) => {
					const [a, b] = k.split('|').map((id) => g.locs.find((l) => l.id === id))
					if (!a || !b || !n) return null
					const pa = pos(a)
					const pb = pos(b)
					const x = (pa.left + pb.left) / 2 + W / 2
					const y = (pa.top + pb.top) / 2 + H / 2
					const vertical = a.x === b.x
					return (
						<div
							key={k}
							className={'barrier' + (vertical ? ' across' : '') + (edgePick.includes(k) ? ' pick' : '')}
							style={{ left: x - 17 + (vertical ? W * 0.3 : 0), top: y - 11 }}
							title={g.deep ? `${n} barrier${n > 1 ? 's' : ''} between ${card(a.code).name} and ${card(b.code).name}: no one can move this way until they are cleared` : `${n} barrier${n > 1 ? 's' : ''} between ${spotName(g, a)} and ${spotName(g, b)}: a beast moving by its keyword removes one instead of moving`}
							onClick={() => (edgePick.includes(k) ? act({ t: 'choose', id: k }) : openZoom(g.deep ? DEEP.scenario : NIGHT.ref))}
						>
							<span className="planks" />
							{n > 1 && <b>{n}</b>}
						</div>
					)
				})}
			{/* placing a barrier: each gap it can go into glows; tap one */}
			{edgePick
				.filter((k) => !g.night?.barriers[k])
				.map((k) => {
					const [a, b] = k.split('|').map((id) => g.locs.find((l) => l.id === id)!)
					const pa = pos(a)
					const pb = pos(b)
					return (
						<div
							key={'pick' + k}
							className={'barrier pick ghost' + (a.x === b.x ? ' across' : '')}
							style={{ left: (pa.left + pb.left) / 2 + W / 2 - 17 + (a.x === b.x ? W * 0.3 : 0), top: (pa.top + pb.top) / 2 + H / 2 - 11 }}
							title={`Place the barrier between ${spotName(g, a)} and ${spotName(g, b)}`}
							onClick={() => act({ t: 'choose', id: k })}
						>
							<span className="planks" />
						</div>
					)
				})}
		</>
	)
	if (!vertical && !gear) return board
	return (
		<div ref={scroller} className={vertical ? 'v-map' : 'road-map'} style={vertical ? { top: V_MAP_TOP, bottom: V_MAP_BOTTOM } : { left: 228, top: 64, width: stageWidth - 340, height: 448 }}>
			<div style={{ position: 'relative', width: area.x + Math.max(area.w, cw * cols) + V_MAP_EDGE, height: Math.max(area.h, ch * rows) }} onClick={(e) => e.target === e.currentTarget && onOpen()}>
				{board}
			</div>
		</div>
	)
}

/** A connection that only leads one way: an arrow in the gap before the place it leads to. */
function OneWay({ from: [x1, y1], to: [x2, y2], gap }: { from: [number, number]; to: [number, number]; gap: number }) {
	const len = Math.hypot(x2 - x1, y2 - y1) || 1
	const t = Math.max(0.3, 1 - (gap + 7) / len)
	const [x, y] = [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]
	return (
		<g>
			<line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#c9a56055" strokeWidth={3} strokeDasharray="6 6" />
			<path d="M -7 -6 L 6 0 L -7 6 Z" fill="#e8cf8f" transform={`translate(${x} ${y}) rotate(${(Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI})`} />
		</g>
	)
}

/** The Mine Cart on the map: it rolls (animated) from location to location; the arrow shows where it faces. */
function MineCart({ g, at, W, dir }: { g: Game; at: { left: number; top: number }; W: number; dir: Dir }) {
	const press = usePress(() => openZoom(ROCK.cart), () => openZoom(ROCK.cart))
	const s = Math.max(30, W * 0.5)
	const rot = { N: -90, E: 0, S: 90, W: 180 }[dir]
	return (
		<div className="mine-cart" {...press} style={{ left: at.left + W * 0.04, top: at.top + W * 0.02, width: s, height: s }} title={`Mine Cart · facing ${DIR_NAME[dir]} · ${g.rock!.ref} switches`}>
			<svg viewBox="-20 -20 40 40" width={s} height={s}>
				<g transform={`rotate(${rot})`}>
					<path d="M 9 -12 L 19 0 L 9 12 Z" fill="#f2d58a" stroke="#2a2117" strokeWidth="1.5" />
				</g>
				<path d="M -11 -4 L 11 -4 L 8 7 L -8 7 Z" fill="#5b4632" stroke="#e8cf8f" strokeWidth="1.6" />
				<path d="M -8 -4 L -5 -9 L 6 -9 L 8 -4" fill="#7a6a5a" stroke="#e8cf8f" strokeWidth="1" />
				<circle cx="-5" cy="9" r="3" fill="#2a2117" stroke="#e8cf8f" strokeWidth="1.2" />
				<circle cx="5" cy="9" r="3" fill="#2a2117" stroke="#e8cf8f" strokeWidth="1.2" />
			</svg>
		</div>
	)
}

const KEY_GLOW: Partial<Record<string, string>> = { blue: '#5aa8ff90', green: '#5fe07a90', red: '#ff6a5a90', yellow: '#ffd85a90' }
/** The name on a compact tile: the side that is up; the three Sunken Grottos by their depth. */
function tileName(g: Game, l: Location) {
	const c = card(l.code) as { name: string; sub?: string; backName?: string }
	if (g.light && c.sub?.endsWith('Depths') && (l.revealed || !c.backName)) return `Grotto · ${c.sub.split(' ')[0]}`
	// New Horizons: two Factory Floors, West and East
	if (g.horizon && c.name === 'Factory Floor') return `Floor · ${c.sub}`
	return l.revealed ? c.name : (c.backName ?? c.name)
}

function LocTile({
	g,
	l,
	W,
	at,
	can,
	here,
	act,
	setPop,
	me,
	myTurn,
	pick,
	picking,
	ahead,
	H: H0,
}: {
	g: Game
	l: Location
	H?: number
	W: number
	at: { left: number; top: number }
	can: boolean
	here: boolean
	act: Act
	setPop: (p: Pop) => void
	me: Investigator
	myTurn: boolean
	pick?: () => void
	picking?: boolean
	ahead?: 'ok' | 'bad'
}) {
	const { vertical } = useStage()
	const H = H0 ?? W * 1.396
	const compact = H < W
	const press = usePress(
		() => {
			if (pick) return pick()
			if (picking) return
			if (can) return act({ t: 'move', loc: l.id })
			if (here && myTurn) return setPop({ kind: 'loc', id: l.id })
			openZoom(l.code, !l.revealed)
		},
		() => openZoom(l.code, !l.revealed),
	)
	const invs = g.invs.filter((i) => i.loc === l.id && !i.defeated && !i.resigned)
	// Hemlock House: an enemy-location is the room itself (shown on the tile, not as a chip)
	const site = g.house ? siteEnemy(g, l) : undefined
	const enemies = g.enemies.filter((e) => e.loc === l.id && !e.site)
	const small = W < 70 || compact
	const tok = small ? 18 : 24
	const attached = (g.rock?.attached ?? g.hollow?.attached ?? g.house?.attached ?? g.night?.attached ?? g.elina?.attached ?? g.job?.attached ?? g.lair?.attached ?? []).filter((a) => a.loc === l.id)
	const burning = (!!g.house || !!g.night) && attached.some((a) => a.code === HOUSE.fire)
	// The Longest Night: a decoy or a trap on the location; The Captives at The Farmhouse
	const decoy = !!g.night?.decoys.includes(l.id)
	const trap = !!g.night?.traps.includes(l.id)
	const captives = !!g.night && l.code === NIGHT.farmhouse
	const passage = !!g.house?.passages.includes(l.id)
	const shard = g.rock?.shard.loc === l.id
	// The Twisted Hollow: Dark locations sink into shadow; the lantern lies where it fell; what you peeked at
	const dark = !!g.hollow && isDark(g, l)
	const lantern = !!g.hollow && g.hollow.lantern.owner == null && g.hollow.lantern.loc === l.id
	const peeked = ((!!g.hollow && g.hollow.peeked.includes(l.id)) || !!g.reef?.peeked.includes(l.id) || !!g.gear?.peeked.includes(l.id) || !!g.light?.peeked.includes(l.id)) && !l.revealed
	// Devil Reef: the Fishing Vessel moored here, and who is in it
	const vessel = g.reef?.vessel === l.id
	return (
		<div
			className={'loc ' + (g.reef ? 'drifts ' : '') + (pick ? 'pick' : can ? 'can' : here ? 'here' : '') + (ahead ? ' ahead ' + ahead : '') + (g.hollow ? (dark ? ' dark' : ' lit') : '') + (site ? ' living' + (site.exhausted ? ' sleeping' : '') : '') + (l.seal ? ' sealed' : '') + ((g.river && riverNight(g)) || (g.money && partyOver(g)) ? ' moonlit' : '') + (g.horizon?.night && hasTrait(l.code, 'night') ? ' torchlit' : '')}
			style={{ left: at.left, top: at.top, width: W, height: H, borderRadius: 6 }}
		>
			<div {...press}>
				{compact ? (
					<Art code={l.code} back={!l.revealed} crop={CROP.location} className="rail-tile" style={{ width: W, height: H }}>
						<div className="rail-name">{g.night ? spotName(g, l, true) : tileName(g, l)}</div>
					</Art>
				) : (
					<CardView code={l.code} back={!l.revealed} w={W} zoom={false} />
				)}
			</div>
			{g.river && riverJulia(g)?.loc === l.id && <div className="hunt-glow" aria-hidden />}
			{g.money && g.enemies.some((e) => e.code === g.money!.howard && e.loc === l.id) && <div className="hunt-glow" aria-hidden />}
			{g.cob?.attached.some((x) => x.loc === l.id && x.code === MONEY.lock) && <div className="lock-tag" title="Arcane Lock: 1 more action to enter or leave; test Willpower or Intellect (4) to break it">⚿</div>}
			{g.horizon && g.enemies.some((e) => e.code === PLANT.watchman && e.loc === l.id) && <div className="watch-glow" aria-hidden />}
			{g.horizon && g.enemies.some((e) => isBeast(e) && e.loc === l.id) && <div className="brood-breath" aria-hidden />}
			{burning && <div className="fire-glow" aria-hidden />}
			{g.light && l.code === LIGHT.cells && <div className="cell-bars" aria-hidden />}
			{g.light && l.code === LIGHT.lantern && <div className="lamp-glow" aria-hidden />}
			{g.lair && l.code === LAIR.doorway && l.revealed && <div className="door-glow" aria-hidden />}
			{g.mael && l.code === MAEL.gateway && <div className="gate-glow" aria-hidden />}
			{g.mael && l.keys.some((k) => SANCTUMS[l.code] === k) && <div className="key-glow" style={{ '--key': KEY_GLOW[SANCTUMS[l.code]] } as CSSProperties} aria-hidden />}
			{g.mael && (l.code === MAEL.dagonLair || l.code === MAEL.hydraLair) && ((x) => x && <div className={'lair-breath' + (l.code === MAEL.hydraLair ? ' hydra' : '') + (x.awake ? ' awake' : '')} aria-hidden />)(ancientStirs(g, l.code === MAEL.hydraLair ? 'hydra' : 'dagon'))}
			{g.lair && l.code === LAIR.lair && dagonStirs(g) != null && <div className={'lair-breath' + (dagonStirs(g) === 1 ? ' awake' : '')} aria-hidden />}
			{site && (
				<div className="site-hp" title={`${card(l.code).name}: fight ${enemyStat(g, site, 'fight')}, evade ${enemyStat(g, site, 'evade')}${site.exhausted ? ' (exhausted)' : ''}`}>
					{enemyHp(g, site) - site.damage}♥{site.exhausted ? ' · zZ' : ''}
				</div>
			)}
			{(l.revealed || !!g.deep || !!g.light || !!g.lair || !!g.mael) && l.flood > 0 && (
				<>
					<div className="flood" style={{ height: l.flood === 2 ? '72%' : '36%' }} />
					{compact && (
						<div className="rail-name wet">{tileName(g, l)}</div>
					)}
					<div className={'flood-status' + (compact ? ' slim' : '')} title={l.flood === 2 ? 'Fully flooded' : 'Partially flooded'}>
						<FloodToken full={l.flood === 2} size={compact ? Math.min(22, W * 0.24) : Math.min(30, W * 0.36)} />
						<span>{compact ? (l.flood === 2 ? 'Full' : 'Partial') : l.flood === 2 ? 'Fully flooded' : 'Partially flooded'}</span>
					</div>
				</>
			)}
			<div style={{ position: 'absolute', left: -6, top: H * (small ? 0.3 : 0.38), display: 'flex', flexDirection: 'column', gap: 3, pointerEvents: 'none' }}>
				{l.revealed && (
					<div className="token" style={{ position: 'relative', width: tok, height: tok, background: '#222', border: '1.5px solid #aaa', color: '#ddd', fontSize: small ? 11 : 13 }} title="Shroud">
						{shroud(g, l)}
					</div>
				)}
				{l.revealed && l.clues > 0 && (
					<div className="token clue" style={{ position: 'relative', width: tok, height: tok, fontSize: small ? 12 : 14 }}>
						{l.clues}
					</div>
				)}
				{(l.seal ?? 0) > 0 && (
					<div className="token seal" style={{ position: 'relative', width: tok, height: tok, fontSize: small ? 12 : 14 }} title="Sealed: it cannot come alive by a predation test">
						⛨
					</div>
				)}
				{passage && (
					<div className="token passage" style={{ position: 'relative', width: tok, height: tok, fontSize: small ? 11 : 13 }} title="Secret passage: connected to each Library">
						☁
					</div>
				)}
				{decoy && (
					<div className="token decoy" style={{ position: 'relative', width: tok, height: tok, fontSize: small ? 11 : 13 }} title="Decoy: the next enemy to enter (unless it ignores decoys) takes 1 damage, disengages, exhausts and cannot ready this round">
						◎
					</div>
				)}
				{trap && (
					<div className="token trap" style={{ position: 'relative', width: tok, height: tok, fontSize: small ? 11 : 13 }} title="Trap: the next enemy to enter (unless it ignores traps) takes 2 damage">
						✴
					</div>
				)}
				{(l.scrap ?? 0) > 0 && (
					<div className="token scrap" style={{ position: 'relative', width: tok, height: tok, fontSize: small ? 11 : 13 }} title="Scrap: take it with the agenda's ➤ ability">
						▣
					</div>
				)}
			</div>
			{vessel && (
				<div style={{ position: 'absolute', left: W * 0.14, top: vertical ? -W * 0.5 : Math.max(-W * 0.5, 64 - at.top), zIndex: 3 }}>
					<VesselChip g={g} w={W * 0.72} onTap={() => (here && myTurn ? setPop({ kind: 'loc', id: l.id }) : openZoom(REEF.vessel))} hot={myTurn && here} />
				</div>
			)}
			{g.gear && g.gear.cars.some((c) => c.loc === l.id) && (
				<div style={{ position: 'absolute', left: 2, right: 2, top: -W * 0.24, zIndex: 3, display: 'flex', justifyContent: 'center', gap: 3 }}>
					{g.gear.cars.filter((c) => c.loc === l.id).map((c) => (
						<CarChip key={c.code} g={g} c={c} w={W * 0.48} onTap={() => setPop({ kind: 'car', code: c.code })} hot={myTurn && here} />
					))}
				</div>
			)}
			{(g.heath || g.river) && beneathCount(g, l.id) > 0 && (
				<div className="beneath" title={`${beneathCount(g, l.id)} card${beneathCount(g, l.id) > 1 ? 's' : ''} facedown beneath this location`}>
					<span className="back" />
					{beneathCount(g, l.id)}
				</div>
			)}
			{g.traces && (g.traces.beneath[l.id]?.length ?? 0) > 0 && (
				<div className="beneath" style={{ right: 'auto', left: W * 0.3, bottom: 'auto', top: 4 }} title={`${g.traces.beneath[l.id].length} abducted card${g.traces.beneath[l.id].length > 1 ? 's' : ''} facedown beneath this location`}>
					<span className="back" />
					{g.traces.beneath[l.id].length}
				</div>
			)}
			{g.traces?.rain.includes(l.id) && (
				<div className="peek-tag" title="Heavy Rain: +1 shroud; no more than 1 clue at a time may be discovered here">
					☂ Heavy Rain
				</div>
			)}
			{g.heath?.seen[l.id] && (
				<div className="peek-tag" title="The top card beneath it, which you have looked at">
					👁 {isRemains(g.heath.seen[l.id]) ? 'Remains' : card(g.heath.seen[l.id]).name}
				</div>
			)}
			{peeked && (
				<div className="peek-tag" title="You have looked at its revealed side">
					👁 {card(l.code).name}
				</div>
			)}
			{l.keys.length > 0 && (
				<div style={{ position: 'absolute', right: -6, top: H * 0.38, display: 'flex', flexDirection: 'column', gap: 2 }}>
					{l.keys.map((k, n) => (
						<KeyDot key={n} k={k} />
					))}
				</div>
			)}
			{/* the Vale's tiles keep their name clear: investigators stand on the top of the picture */}
			<div style={{ position: 'absolute', left: 0, right: 0, ...(isVale(g) && compact ? { top: 3 } : { bottom: small ? -8 : -12 }), display: 'flex', justifyContent: 'center', gap: 2 }}>
				{invs.filter((i) => !aboard(g, i) && !carOf(g, i)).map((i) => (
					<div key={i.idx} style={captive(g, i) ? { transform: 'rotate(90deg)' } : undefined} title={captive(g, i) ? `${i.name} is a captive` : i.name}>
						<Art
							code={i.code}
							crop={CROP.portrait}
							style={{ width: small ? 22 : 30, height: small ? 22 : 30, borderRadius: '50%', border: `2px solid ${captive(g, i) ? '#e07a6a' : i.idx === g.active ? '#e8cf8f' : '#9ad'}`, boxShadow: '0 2px 6px #000' }}
						/>
					</div>
				))}
			</div>
			<div style={{ position: 'absolute', right: isVale(g) && compact ? -W * 0.52 : -W * 0.24, top: g.gear?.cars.some((c) => c.loc === l.id) ? H * 0.36 : 4, display: 'flex', flexDirection: 'column', gap: 3, ...(g.job ? { flexWrap: 'wrap', maxHeight: H + 4, alignContent: 'flex-start', right: 'auto', left: W * 0.78 } : {}) }}>
				{residentsAt(g, l.id).map((r) => (
					<ResidentChip key={r.code} g={g} code={r.code} w={W * 0.46} onTap={() => setPop({ kind: 'resident', code: r.code })} hot={myTurn && here && parleyOptions(g, me).some((o) => o.code === r.code && o.ok)} />
				))}
				{shard && <StoryChip code={ROCK.shard} w={W * 0.46} hot={myTurn && here} onTap={() => (here && myTurn ? setPop({ kind: 'loc', id: l.id }) : openZoom(ROCK.shard))} />}
				{captives && (
					<div className="captives" title={`The Captives: ${g.night!.captives} damage of 10`} style={{ position: 'relative' }}>
						<StoryChip code={NIGHT.captives} w={W * 0.46} onTap={() => openZoom(NIGHT.captives)} />
						<div className={'captive-hp' + (g.night!.captives >= 5 ? ' bad' : '')}>{10 - g.night!.captives}♥</div>
					</div>
				)}
				{g.elina?.elinaAt === l.id && <StoryChip code={ELINA.harper} w={W * 0.46} onTap={() => openZoom(ELINA.harper)} />}
				{g.traces &&
					storyAt(g, l.id).map((st) => {
						const opt = parleyOptions(g, me).find((o) => o.code === st.code)
						return <TracesChip key={st.code} g={g} code={st.code} w={W * 0.46} hot={myTurn && here && !!opt?.ok} onTap={() => (myTurn && here && opt?.ok ? act({ t: 'parley', code: st.code }) : openZoom(st.code))} />
					})}
				{lantern && <StoryChip code={lanternCode(g)} w={W * 0.46} hot={myTurn && here} onTap={() => (here && myTurn ? setPop({ kind: 'loc', id: l.id }) : openZoom(lanternCode(g)))} />}
				{attached.map((a) => (
					<StoryChip key={a.uid} code={a.code} w={W * 0.46} danger spent={'exhausted' in a && !!a.exhausted} onTap={() => (myTurn && (here || ahead) ? setPop({ kind: 'loc', id: me.loc! }) : openZoom(a.code))} />
				))}
				{enemies.map((e) => (
					<EnemyChip key={e.uid} g={g} e={e} w={W * 0.46} onTap={() => setPop({ kind: 'enemy', uid: e.uid })} hot={myTurn && fightTargets(g, me).includes(e)} />
				))}
			</div>
		</div>
	)
}

/** A story asset or an attachment sitting on a location (tap: its abilities; hold: read it). */
function StoryChip({ code, w, onTap, hot, danger, spent }: { code: string; w: number; onTap: () => void; hot?: boolean; danger?: boolean; spent?: boolean }) {
	const press = usePress(onTap, () => openZoom(code))
	return (
		<div {...press} style={{ cursor: 'pointer', ...(spent ? { transform: 'rotate(12deg)', filter: 'brightness(.6)' } : {}) }} title={card(code).name + (spent ? ' (exhausted)' : '')}>
			<Art
				code={code}
				style={{ width: w, height: w * 0.8, borderRadius: 4, border: `2px solid ${danger ? '#c86' : '#b9a3ff'}`, boxShadow: hot ? '0 0 12px #cbb8ff' : '0 2px 6px #000' }}
			/>
		</div>
	)
}

/** A resident of Hemlock Vale on a location (story asset side faceup): tap to parley, hold to read. */
function ResidentChip({ g, code, w, onTap, hot }: { g: Game; code: string; w: number; onTap: () => void; hot?: boolean }) {
	const press = usePress(onTap, () => openZoom(code))
	const rel = g.vale?.rel[RESIDENT_KEY[code]] ?? 0
	return (
		<div {...press} className="resident" style={{ position: 'relative', cursor: 'pointer' }} title={card(code).name}>
			<Art
				code={code}
				crop={CROP.asset}
				style={{ width: w, height: w * 0.8, borderRadius: '50% 50% 6px 6px', border: '2px solid #e8cf8f', boxShadow: hot ? '0 0 14px #f5e2a8' : '0 2px 6px #000' }}
			/>
			{rel > 0 && (
				<div style={{ position: 'absolute', right: -3, bottom: -3, fontSize: 11, background: '#2a2117', color: '#f5e2a8', border: '1px solid #e8cf8f', borderRadius: 8, padding: '0 4px' }} title="Relationship Level">
					♥{rel}
				</div>
			)}
		</div>
	)
}

/** Will the Mine Cart's next move stay on the rails? */
function railsReady(g: Game) {
	const f = facing(g)
	return !!f?.l && connected(g, g.rock!.cart!.loc).includes(f.l.id) && !g.rock!.attached.some((a) => a.code === ROCK.caveIn && a.loc === f.l!.id)
}
const hardRef = (g: Game) => g.difficulty === 'hard' || g.difficulty === 'expert'
/** Hemlock Vale's Time Marker: Day One. */
function DayMarker({ g, left, onPursuit }: { g: Game; left: number; onPursuit: () => void }) {
	// hold: the Time Marker (or, in a survey, the scenario reference card with its chaos tokens)
	const press = usePress(g.night ? () => openZoom(NIGHT.ref) : g.hollow || g.house ? onPursuit : g.heath ? () => openZoom(HEATH.dayThree) : undefined, () =>
		g.heath ? openZoom(HEATH.scenario, hardRef(g)) : g.night ? openZoom(NIGHT.scenario, hardRef(g)) : g.house ? openZoom(HOUSE.scenario, hardRef(g)) : g.hollow ? openZoom(HOLLOW.scenario, hardRef(g)) : g.rock ? openZoom(hardRef(g) ? ROCK.scenarioHard : ROCK.scenario, g.act.stage === 2) : openZoom(g.final || g.eve ? FINAL.dayThree : g.dawn ? DAWN.dayTwo : VALE.dayOne),
	)
	if (g.eve)
		return (
			<div className="frame dusk-marker" style={{ left, top: 6, width: 150, height: 50, padding: '3px 8px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="Tap: Day Three · hold: the scenario reference card">
				<div className="title" style={{ color: '#ffd9a8', fontSize: 15 }}>
					☼ Day Three
				</div>
				<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
					the Feast · evening
				</div>
			</div>
		)
	if (g.night) {
		const n = g.night
		const barriers = Object.values(n.barriers).reduce((a, b) => a + b, 0)
		return (
			<div className="frame night-marker" style={{ left, top: 6, width: 182, height: 50, padding: '3px 8px', lineHeight: 1.12, cursor: 'pointer' }} {...press} title="Tap: barriers, decoys and traps · hold: the scenario reference card">
				<div className="title" style={{ color: '#f0b8a8', fontSize: 15 }}>
					☾ Night Two
				</div>
				<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
					Enemy deck {n.enemyDeck.length} · <span style={{ color: '#c9a35b' }}>▤</span>{barriers} <span style={{ color: '#9bf' }}>◎</span>{n.decoys.length} <span style={{ color: '#f88' }}>✴</span>{n.traps.length}
					{n.desiccation ? <span style={{ color: '#e0a070' }}> · Desiccation ×{n.desiccation}</span> : null}
				</div>
			</div>
		)
	}
	if (g.heath)
		return (
			<div className="frame heath-marker" style={{ left, top: 6, width: 168, height: 50, padding: '3px 8px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="Tap: Day Three · hold: the scenario reference card">
				<div className="title" style={{ color: '#eef3f6', fontSize: 15 }}>
					☼ Day Three
				</div>
				<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }} title="Insect enemies in play / in the victory display (the skull token, the agenda)">
					Pearl Ridge · <span style={{ color: '#d8e8c8' }}>✲</span> {insectsInPlay(g)} · {insectsInVictory(g)} down
					{g.setAside.includes(HEATH.queen) ? '' : <span style={{ color: '#ffb0a0' }}> · Queen!</span>}
					{g.heath.desiccation ? <span style={{ color: '#e0a070' }}> · Desic. ×{g.heath.desiccation}</span> : null}
				</div>
			</div>
		)
	if (g.house)
		return (
			<div className="frame house-marker" style={{ left, top: 6, width: 168, height: 50, padding: '3px 8px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="Tap: the predation bag · hold: the scenario reference card">
				<div className="title" style={{ color: '#cfe0ea', fontSize: 15 }}>
					☂ Day Two · the House
				</div>
				<div className="muted" style={{ fontSize: 12 }}>
					{g.house.bagMade ? `Predation bag: ${g.house.pred.length}` : 'The house sleeps…'}
					{g.house.desiccation ? <span style={{ color: '#e0a070' }}> · Desiccation ×{g.house.desiccation}</span> : null}
				</div>
			</div>
		)
	if (g.hollow)
		return (
			<div className="frame night-marker" style={{ left, top: 6, width: 150, height: 50, padding: '3px 8px', lineHeight: 1.1, cursor: 'pointer' }} {...press} title="Tap: the pursuit area · hold: the scenario reference card">
				<div className="title" style={{ color: '#bfe8ff', fontSize: 15 }}>
					☾ Night One
				</div>
				<div style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 12 }} title={`Darkness level ${g.hollow.dark} of 6`}>
					{[1, 2, 3, 4, 5, 6].map((n) => (
						<span key={n} className={'dark-pip' + (n <= g.hollow!.dark ? ' on' : '')} />
					))}
					<span className="muted" style={{ marginLeft: 4 }}>
						{g.hollow.pursuit.length} in pursuit
					</span>
				</div>
			</div>
		)
	return (
		<div className="frame" style={{ left, top: 6, width: 128, height: 50, padding: '4px 8px', lineHeight: 1.15, cursor: 'pointer' }} {...press}>
			<div className="title" style={{ color: g.final ? '#f3e6c4' : g.dawn ? '#cfe0ea' : '#f5e2a8', fontSize: 16 }}>
				{g.final ? '☼' : g.dawn ? '☂' : '☀'} Day {['', 'One', 'Two', 'Three'][g.vale!.day]}
			</div>
			<div className="muted" style={{ fontSize: 12 }}>
				{g.final ? 'the Vale · morning' : `${g.rock ? 'North Point Mine' : 'Hemlock Vale'} · ${g.dawn ? 'rain' : g.vale!.time}`}
			</div>
		</div>
	)
}

function EnemyChip({ g, e, w, onTap, hot }: { g: Game; e: Enemy; w: number; onTap: () => void; hot?: boolean }) {
	const press = usePress(onTap, () => openZoom(e.code))
	return (
		<div {...press} style={{ position: 'relative', cursor: 'pointer', transform: e.exhausted ? 'rotate(12deg)' : undefined }}>
			<Art
				code={e.code}
				crop={CROP.enemy}
				style={{
					width: w,
					height: w * 0.8,
					borderRadius: 4,
					border: `2px solid ${e.engaged != null ? '#d33' : '#a66'}`,
					boxShadow: hot ? '0 0 12px #f66' : '0 2px 6px #000',
					filter: e.exhausted ? 'brightness(.6)' : undefined,
				}}
			/>
			<div style={{ position: 'absolute', left: 2, bottom: 1, fontSize: 11, background: '#000b', padding: '0 3px', borderRadius: 2 }}>
				{slumbering(e) ? (g.mael ? 'zZ' : `zZ ${g.lair?.dagon ?? 0}/${dagonWakesAt(g)}`) : enemyHp(g, e) === NO_HEALTH ? `${e.damage}✹` : `${enemyHp(g, e) - e.damage}♥`}
			</div>
			{e.doom > 0 && (
				<div className="enemy-doom" title={`${e.doom} doom on it`}>
					◉{e.doom}
				</div>
			)}
			{(e.bounties ?? 0) > 0 && (
				<div className="snare-tag bounty-tag" title={`${e.bounties} bount${e.bounties === 1 ? 'y' : 'ies'} on it`}>
					{`$${e.bounties}`}
				</div>
			)}
			{g.hunts?.some((x) => x.enemy === e.uid) && (
				<div className={`snare-tag hunt-tag${e.bounties ? ' low' : ''}`} title="On the Hunt is attached: 3 resources for whoever played it, when they defeat it">
					Hunt
				</div>
			)}
			{(e.snares ?? 0) > 0 && (
				<div className="snare-tag" title={`${e.snares} snare${e.snares === 1 ? '' : 's'}: she can be hurt`}>
					⛓{e.snares}
				</div>
			)}
			{g.money && (!!g.money.sealed[e.uid]?.length || (e.code === MONEY.priscilla && g.money.horror > 0)) && (
				<div className="enemy-sealed" title="Chaos tokens sealed here (they go back into the bag when it leaves play)">
					{(g.money.sealed[e.uid] ?? []).map((t, k) => <ChaosToken key={k} t={t} size={16} />)}
					{e.code === MONEY.priscilla && g.money.horror > 0 && <b title="Horror on Priscilla Thomas: with 4 she leaves">☹{g.money.horror}/4</b>}
				</div>
			)}
			{sealsOn(g, { enemy: e.uid }).length > 0 && (
				<div className="enemy-sealed" title="Chaos tokens sealed here (they go back into the bag when it leaves play)">
					{sealsOn(g, { enemy: e.uid }).map((t, k) => <ChaosToken key={k} t={t} size={16} />)}
				</div>
			)}
			{g.cob?.attached.some((x) => x.enemy === e.uid && x.code === MONEY.rebirth) && (
				<div className="strength-tag" style={{ top: 'auto', bottom: 2 }} title="Sanguine Rebirth: when it is defeated, a Spawn of Zburamoarte rises here">
					♻
				</div>
			)}
			{g.cob?.attached.some((x) => x.enemy === e.uid && x.code === COBC.strength) && (
				<div className="strength-tag" title="Unnatural Strength: +1 fight, +1 damage, until it takes damage">
					✊
				</div>
			)}
			{(g.heath || g.elina || g.eve || g.job || g.cob) && isAloof(g, e) && e.engaged == null && (
				<div className="aloof-tag" title="Aloof: it does not engage you; engage it first to fight it">
					aloof
				</div>
			)}
			{(e.clues ?? 0) > 0 && (
				<div className="token clue" style={{ position: 'absolute', right: -4, bottom: -4, width: 18, height: 18, fontSize: 12 }} title={g.job ? `${e.clues} clue${e.clues === 1 ? '' : 's'} on them: on your side (aloof)` : `${e.clues} clue${e.clues === 1 ? '' : 's'} on them: parley to take them`}>
					{e.clues}
				</div>
			)}
			{e.keys.length > 0 && (
				<div style={{ position: 'absolute', right: 1, top: 1 }}>
					{e.keys.map((k) => (
						<KeyDot key={k} k={k} size={12} />
					))}
				</div>
			)}
		</div>
	)
}

// ---------------------------------------------------------------- your area
function PlayRow({ g, me, setPop }: { g: Game; me: Investigator; setPop: (p: Pop) => void }) {
	const engaged = g.enemies.filter((e) => e.engaged === me.idx)
	return (
		<div className="v-play" style={{ position: 'absolute', left: 236, top: 520, right: 300, height: 66, display: 'flex', gap: 6, alignItems: 'flex-end' }}>
			{engaged.map((e) => (
				<div key={e.uid} title="Engaged with you">
					<EnemyChip g={g} e={e} w={70} onTap={() => setPop({ kind: 'enemy', uid: e.uid })} hot />
				</div>
			))}
			{g.hollow?.lantern.owner === me.idx && (
				<div title="Vale Lantern (tap: its abilities · hold: read it)" style={{ position: 'relative' }}>
					<StoryChip code={lanternCode(g)} w={66} hot={g.hollow.lantern.lit && !g.hollow.lantern.exhausted} onTap={() => setPop({ kind: 'loc', id: me.loc! })} />
					<div style={{ position: 'absolute', left: 2, bottom: 2, fontSize: 11, background: '#000c', padding: '0 3px', borderRadius: 2 }}>
						{g.hollow.lantern.lit ? (g.hollow.lantern.exhausted ? 'lit · exhausted' : 'lit') : 'unlit'}
					</div>
				</div>
			)}
			{(g.rock?.allies ?? g.hollow?.allies ?? g.house?.allies ?? g.night?.allies ?? g.final?.allies ?? g.eve?.allies ?? [])
				.filter((a) => a.owner === me.idx)
				.map((a) => {
					const hurt = (g.rock?.hurt ?? g.hollow?.hurt ?? g.house?.hurt ?? g.night?.hurt ?? {})[a.code]
					return (
						<div key={a.code} title={`${card(a.code).name} (under your control)`} style={{ position: 'relative' }}>
							<ResidentChip g={g} code={a.code} w={66} onTap={() => setPop({ kind: 'resident', code: a.code })} />
							{(hurt?.d || hurt?.h) && (
								<div style={{ position: 'absolute', left: 2, bottom: 2, fontSize: 11, background: '#000c', padding: '0 3px', borderRadius: 2 }}>
									{hurt.d ? `${hurt.d}♥ ` : ''}
									{hurt.h ? `${hurt.h}☁` : ''}
								</div>
							)}
						</div>
					)
				})}
			{g.rock?.shard.owner === me.idx && (
				<div title="Prismatic Shard" style={{ position: 'relative' }} onClick={() => openZoom(ROCK.shard)}>
					<Art code={ROCK.shard} style={{ width: 66, height: 52, border: '2px solid #b9a3ff', borderRadius: 4, cursor: 'pointer', filter: g.rock.shard.exhausted ? 'grayscale(1) brightness(.6)' : undefined }} />
					<div style={{ position: 'absolute', left: 2, bottom: 2, fontSize: 11, background: '#000c', padding: '0 3px', borderRadius: 2 }}>{g.rock.shard.uses} brilliance</div>
				</div>
			)}
			{me.threat.map((t) => (
				<div key={t.uid} onClick={() => setPop({ kind: 'threat', uid: t.uid })} style={{ cursor: 'pointer', position: 'relative' }} title="Threat area">
					<Art code={t.code} style={{ width: 66, height: 52, border: '2px solid #a5f', borderRadius: 4 }} />
					{(g.rock ?? g.heath)?.brilliance[t.uid] != null && (
						<div style={{ position: 'absolute', left: 2, bottom: 2, fontSize: 11, background: '#000c', padding: '0 3px', borderRadius: 2 }}>{(g.rock ?? g.heath)!.brilliance[t.uid]}/6 ✦</div>
					)}
				</div>
			))}
			{me.play.map((c) => (
				<div key={c.uid} className={isRemains(c.code) ? 'remains-chip' : undefined} onClick={() => setPop({ kind: 'asset', uid: c.uid })} style={{ position: 'relative', cursor: 'pointer' }} title={isRemains(c.code) ? `Crystal Remains (${card(c.code).sub}): bring it to Crystal Grove or out of the heath at the Ruins` : card(c.code).name}>
					<Art
						code={c.code}
						style={{ width: 66, height: 52, border: isRemains(c.code) ? '2px solid #bfe6ff' : '2px solid var(--gold-dim)', borderRadius: 4, filter: c.exhausted ? 'grayscale(1) brightness(.6)' : undefined, transform: c.exhausted ? 'rotate(8deg)' : undefined, opacity: c.down ? 0.35 : 1 }}
					/>
					{c.down && <div style={{ position: 'absolute', left: 2, bottom: 2, fontSize: 11, background: '#000c', padding: '0 3px', borderRadius: 2 }}>facedown</div>}
					{isBroken(c.code) && <div style={{ position: 'absolute', left: 2, bottom: 2, fontSize: 11, background: '#000c', color: '#e98', padding: '0 3px', borderRadius: 2 }}>broken</div>}
					{(c.uses > 0 || c.damage > 0 || c.horror > 0 || c.clues > 0 || c.doom > 0) && (
						<div style={{ position: 'absolute', left: 2, bottom: 2, fontSize: 11, background: '#000c', padding: '0 3px', borderRadius: 2 }}>
							{c.uses > 0 && `${c.uses} ${c.useKind}`} {c.damage > 0 && `${c.damage}♥`} {c.horror > 0 && `${c.horror}☁`} {c.clues > 0 && <span style={{ color: '#8c8' }}>{c.clues > 1 && c.clues}◉</span>} {c.doom > 0 && <span style={{ color: '#e57' }}>{c.doom > 1 && c.doom}◉</span>}
						</div>
					)}
				</div>
			))}
		</div>
	)
}

function Hand({
	g,
	me,
	pack,
	myTurn,
	committing,
	marked,
	onTap,
}: {
	g: Game
	me: Investigator
	pack: Investigator['hand']
	myTurn: boolean
	committing: boolean
	marked: number[]
	onTap: (uid: number, code: string) => void
}) {
	const { width: stageWidth, vertical } = useStage()
	const center = stageWidth / 2
	const under = committing ? committable(me) : []
	const cards = [...me.hand, ...under, ...pack]
	const committed = committing ? g.test!.committed.filter((c) => (c.owner ?? g.test!.inv) === me.idx) : []
	const all = [...cards.map((c) => ({ ...c, com: false })), ...committed.map((c) => ({ ...c, com: true }))]
	const W = vertical ? 112 : 100
	const span = Math.min(vertical ? stageWidth - W - 24 : 560, Math.max(0, all.length - 1) * (vertical ? 84 : 70))
	const left0 = center - (span + W) / 2
	return (
		<>
			{all.map((c, k) => {
				const n = all.length
				const x = n > 1 ? left0 + (k * span) / (n - 1) : left0
				const rot = n > 1 ? (k / (n - 1) - 0.5) * (vertical ? 8 : 16) : 0
				const ok = c.com
					? true
					: committing
						? canCommit(g, me, c)
						: myTurn && playable(g, me, c).ok
				return (
					<div
						key={c.uid}
						className={'hand-card ' + (!c.com && g.traces && PCARDS[c.code]?.unique && tracesLocked(g, PCARDS[c.code].name) ? 'locked ' : '') + (c.com ? 'committed ' : '') + (marked.includes(c.uid) ? 'up ' : '') + (ok ? 'ok ' : committing ? 'dim ' : '')}
						style={{ left: x, transform: `rotate(${rot}deg)`, zIndex: k + 1, bottom: marked.includes(c.uid) ? (vertical ? 30 : 10) : undefined }}
					>
						<CardView code={c.code} w={W} onClick={() => onTap(c.uid, c.code)} />
						{!c.com && g.traces && PCARDS[c.code]?.unique && tracesLocked(g, PCARDS[c.code].name) && (
							<div className="locked-note" title="A copy of this unique card has been abducted: no copy can be played until each one is rescued">
								abducted — rescue it first
							</div>
						)}
						{!c.com && under.some((x) => x.uid === c.uid) && <div className="locked-note">beneath {me.name.split(' ')[0]}</div>}
						{pack.some((x) => x.uid === c.uid) && <div className="locked-note" title="In the Backpack: it may be played as if it were in your hand">Backpack</div>}
						{marked.includes(c.uid) && (
							<div style={{ position: 'absolute', top: -22, width: '100%', textAlign: 'center', fontSize: 13 }} className="gold">
								✔ chosen
							</div>
						)}
					</div>
				)
			})}
		</>
	)
}

function Piles({ g, me, committing, act }: { g: Game; me: Investigator; committing: boolean; act: Act }) {
	const top = me.discard[me.discard.length - 1]
	const etop = g.encDiscard[g.encDiscard.length - 1]
	const P = ({ children, label, n }: { children: ReactNode; label: string; n: number }) => (
		<div style={{ position: 'relative', textAlign: 'center' }} title={label}>
			<div className="frame" style={{ position: 'relative', width: 62, height: 86, padding: 2, display: 'grid', placeItems: 'center', fontSize: 11 }}>
				{children}
			</div>
			<div style={{ fontSize: 11 }} className="muted">
				{label} {n}
			</div>
		</div>
	)
	return (
		<>
			<div className="v-bag" style={{ position: 'absolute', right: 108, top: 500 }}>
				<Bag glow={committing} onClick={committing ? () => act({ t: 'reveal' }) : () => alert('Chaos bag: ' + g.bag.map((t) => t.replace('_', ' ')).join(', '))} />
			</div>
			{(inBag(g, 'bless') > 0 || inBag(g, 'curse') > 0 || sealsOn(g, { inv: me.idx }).length > 0) && (
				<div className="v-blessed" title="Bless and curse tokens in the chaos bag; tokens sealed on this investigator">
					{(['bless', 'curse'] as const).filter((t) => inBag(g, t)).map((t) => <span key={t}><ChaosToken t={t} size={20} />{inBag(g, t)}</span>)}
					{sealsOn(g, { inv: me.idx }).map((t, k) => <span key={k} className="on-me"><ChaosToken t={t} size={20} /></span>)}
				</div>
			)}
			<div className="v-piles" style={{ position: 'absolute', right: 8, top: 590, display: 'flex', gap: 6 }}>
				<P label="Deck" n={me.deck.length}>
					<div style={{ width: '100%', height: '100%', borderRadius: 4, background: 'radial-gradient(circle, #24343a, #0b1416)', display: 'grid', placeItems: 'center', fontSize: 24, color: '#6aa' }}>✪</div>
				</P>
				<P label="Discard" n={me.discard.length}>
					{top ? <CardView code={top.code} w={56} /> : 'DISCARD'}
				</P>
				<P label="Encounter" n={g.encDeck.length}>
					<div style={{ width: '100%', height: '100%', borderRadius: 4, background: 'radial-gradient(circle, #3a2a1a, #120b06)', display: 'grid', placeItems: 'center', fontSize: 24, color: '#c96' }}>✺</div>
				</P>
				<P label="Disc." n={g.encDiscard.length}>
					{etop ? <CardView code={etop} w={56} /> : '—'}
				</P>
			</div>
		</>
	)
}

// ---------------------------------------------------------------- skill test
function TestPanel({ g, act, mine }: { g: Game; act: Act; mine: (inv: number) => boolean }) {
	const t = g.test!
	const i = g.invs[t.inv]
	const done = g.prompt?.kind === 'result'
	const srcCode = useMemo(() => {
		if (t.kind === 'fight' || t.kind === 'evade') return g.enemies.find((e) => e.uid === t.target)?.code
		if (t.kind === 'investigate') return g.locs.find((l) => l.id === t.target)?.code
		const name = t.label.split(':')[0]
		return Object.values(ENC).find((c) => c.name === name)?.code ?? Object.values(PCARDS).find((c) => c.name === name)?.code
	}, [t.label])
	const total = done ? t.total! : testTotal(g)
	const yours = mine(t.inv)
	const fast = yours ? abilityOptions(g, i, 'test') : []
	const icons = committedIcons(t)
	// investigators whose own ability helps here: their card is the button
	const heroes = heroTests(g).filter((h) => mine(h.inv)).map((h) => (
		<div key={`hero-${h.inv}`} style={{ width: 104, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
			<CardView code={h.code} w={84} onClick={() => act({ t: 'hero', inv: h.inv })} />
			<div style={{ fontSize: 12, lineHeight: 1.15 }}>{h.label}</div>
		</div>
	))
	const heroRow: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginTop: 8 }
	return (
		<div className="overlay clear" style={{ alignItems: 'flex-start', paddingTop: 90, zIndex: 30 }}>
			<div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }} className="pop duo v-test">
				{srcCode && (
					<div className="frame" style={{ position: 'relative', width: 340, height: 270, padding: 0, overflow: 'hidden' }}>
						<Art code={srcCode} style={{ width: '100%', height: '100%' }} onClick={() => openZoom(srcCode)} />
						<div className="title" style={{ position: 'absolute', top: 0, left: 0, right: 0, textAlign: 'center', background: 'linear-gradient(#efe4cbee, #ddcca8ee)', color: '#2a2117', fontSize: 22, padding: '4px 0' }}>
							{card(srcCode).name}
						</div>
					</div>
				)}
				<div className="parch" style={{ width: 420 }}>
					<div className="head">
						<span className="stars" style={{ left: 10 }}>
							✶
						</span>
						<span className="stars" style={{ right: 10 }}>
							✶
						</span>
						<h2>{SKILL_NAME[t.skill]} Test</h2>
						<h3>{i.name}</h3>
					</div>
					<div className="body">
						<div style={{ fontStyle: 'italic', marginBottom: 6 }}>{t.label}</div>
						<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around' }}>
							<div>
								<div className="title" style={{ fontSize: 14 }}>
									FINAL SKILL
								</div>
								<div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 32 }} className="title">
									<SkillIcon s={t.skill} size={34} /> × {total}
								</div>
							</div>
							{done ? (
								<div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', maxWidth: 190, gap: 4 }}>
									<ChaosToken t={t.token!} size={t.seen && t.seen.length > 2 ? 44 : t.token2 ? 64 : 84} />
									{t.token2 && <ChaosToken t={t.token2} size={t.seen && t.seen.length > 2 ? 44 : 64} />}
									{(t.seen ?? []).slice(2).map((x, k) => <ChaosToken key={k} t={x} size={44} />)}
								</div>
							) : <Bag size={84} glow={yours} onClick={() => act({ t: 'reveal' })} />}
							<div>
								<div className="title" style={{ fontSize: 14, color: '#8b1e1e' }}>
									DIFFICULTY
								</div>
								<div className="title" style={{ fontSize: 32, color: '#8b1e1e' }}>
									{t.diff}
								</div>
							</div>
						</div>
						<div style={{ fontSize: 15, marginTop: 8, color: '#4a3c28' }}>
							Base {t.base}
							{icons ? ` + ${icons} from committed cards` : ''}
							{t.bonus ? ` + ${t.bonus} (${t.bonusNotes.join(', ')})` : ''}
							{done && t.token ? ` · token ${t.tokenValue! >= 0 ? '+' : ''}${t.tokenValue}` : ''}
						</div>
						{done ? (
							<>
								{t.tokenNote && <div style={{ fontSize: 15, marginTop: 4 }}>{t.tokenNote}</div>}
								<div key={t.again ?? 0} style={{ marginTop: 10 }}>
									<span className={'stamp ' + (t.success ? 'win' : 'fail')}>{t.success ? 'SUCCESS' : 'FAILURE'}</span>
								</div>
								{heroes.length > 0 && <div style={heroRow}>{heroes}</div>}
								{yours ? (
									<button className="btn glow" style={{ marginTop: 12, fontSize: 19, width: 170 }} onClick={() => act({ t: 'continue' })}>
										Continue
									</button>
								) : (
									<div style={{ marginTop: 12, fontStyle: 'italic' }}>Waiting for your friend to continue…</div>
								)}
							</>
						) : (
							<>
								<div style={{ fontSize: 15, marginTop: 6 }}>{yours ? 'Tap cards to commit, then reveal a token. Other investigators here may each commit one card.' : 'Your friend is taking this test. If you are at the same location you may commit one card to help.'}</div>
								{t.autoFailOn && <div style={{ fontSize: 14, color: '#8b1e1e' }}>Revealing {t.autoFailOn.replace('_', ' ')} fails automatically.</div>}
								{heroes.length > 0 && <div style={heroRow}>{heroes}</div>}
								{fast.length > 0 && (
									<div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginTop: 8 }}>
										{fast.filter((f) => f.uid === 'inv' && f.ok).map((f) => (
											<div key={`inv-${f.ab}`} style={{ width: 84 }}>
												<CardView code={f.code} w={84} onClick={() => act({ t: 'ability', uid: 'inv', ab: f.ab })} />
												<div style={{ fontSize: 12 }}>⚡ Use</div>
											</div>
										))}
										{fast.filter((f) => f.uid !== 'inv').map((f) => (
											<button key={`${f.uid}-${f.ab}`} className="btn small" disabled={!f.ok} onClick={() => act({ t: 'ability', uid: f.uid, ab: f.ab })}>
												{card(f.code).name}: {strip(f.label).split(':').slice(1).join(':').slice(0, 40) || 'use'}
											</button>
										))}
									</div>
								)}
								{yours ? (
								<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 10 }}>
									<button className="btn glow" style={{ fontSize: 19, width: 200 }} onClick={() => act({ t: 'reveal' })}>
										Reveal Token
									</button>
									{canCancel(g) && (
										<button className="btn" style={{ fontSize: 17 }} title="Take back this action (or tap outside this window)" onClick={() => act({ t: 'cancel' })}>
											Cancel
										</button>
									)}
								</div>
								) : (
									<div style={{ marginTop: 10, fontStyle: 'italic' }}>Waiting for your friend to reveal a token…</div>
								)}
							</>
						)}
					</div>
				</div>
			</div>
		</div>
	)
}

// ---------------------------------------------------------------- prompts
export function Parch({ title, sub, children, w = 640 }: { title: string; sub?: string; children: ReactNode; w?: number }) {
	return (
		<div className="parch pop" style={{ width: w, maxHeight: 640, display: 'flex', flexDirection: 'column' }}>
			<div className="head">
				<span className="stars" style={{ left: 14 }}>
					✶ ✶
				</span>
				<span className="stars" style={{ right: 14 }}>
					✶ ✶
				</span>
				<h2 style={{ fontSize: 26 }}>{title}</h2>
				{sub && <h3>{sub}</h3>}
			</div>
			<div className="body scroll" style={{ overflowY: 'auto' }}>
				{children}
			</div>
		</div>
	)
}

const MAP_CHOICES = ['rockShiftFrom', 'rockShiftTo', 'rockFaced', 'rockCartAnswer']
function PromptLayer({ g, act, mull, picked, me }: { g: Game; act: Act; mull: number[]; picked: number[]; me: Investigator }) {
	const p = g.prompt!
	const { vertical } = useStage()
	switch (p.kind) {
		case 'notice': {
			if (p.style === 'location' || p.style === 'card') {
				const c = card(p.code!) as ReturnType<typeof card> & { flavor?: string; shroud?: number; clues?: number; cluesFixed?: boolean; fight?: number; evade?: number; hp?: number; dmg?: number; hor?: number }
				const stat =
					p.code === LAIR.dagon || p.code === MAEL.dagon ? 'Asleep: he cannot attack or be attacked' : p.code === MAEL.hydra ? 'Asleep: she cannot attack or be attacked' : c.type === 'location'
						? `Shroud ${c.shroud} · ${c.clues ?? 0} Clue${c.clues === 1 ? '' : 's'}${c.cluesFixed ? '' : ' per investigator'}`
						: c.type === 'enemy' || c.type === 'enemy_location'
							? `Fight ${c.fight} · Health ${c.hp ?? '–'}${c.type === 'enemy_location' ? '+' : ''} · Evade ${c.evade} · ${c.dmg ?? 0} damage, ${c.hor ?? 0} horror${c.type === 'enemy_location' ? ` · Shroud ${c.shroud}` : ''}`
							: ''
				return (
					<div className="overlay fade-in" data-back onClick={() => act({ t: 'continue' })}>
						<div className="duo" style={{ display: 'flex', alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
							<div className={'v-reveal pop' + (c.type === 'enemy' || c.type === 'enemy_location' ? ' monster' : '')} style={{ width: 560, height: 400, borderRadius: 6, overflow: 'hidden', border: '2px solid #2a2117', boxShadow: '0 10px 40px #000', position: 'relative' }}>
								<div key={p.code} className={'creep ' + c.type + (isBeast({ code: p.code! }) ? ' colossus brood' : p.code === LAIR.dagon || p.code === MAEL.dagon || p.code === MAEL.hydra ? ' colossus' : p.code === LAIR.awake || p.code === MAEL.dagonAwake || p.code === MAEL.hydraAwake ? ' colossus awake' : '') + (p.code === MAEL.hydra || p.code === MAEL.hydraAwake ? ' hydra' : '')} style={{ position: 'absolute', inset: 0 }}>
									<Art code={p.code!} style={{ width: '100%', height: '100%' }} onClick={() => openZoom(p.code!)} />
								</div>
								<div className="title" style={{ position: 'absolute', top: 0, left: 0, right: 0, textAlign: 'center', fontSize: 30, padding: '6px 0', background: 'linear-gradient(#efe4cbee, #ddcca8dd)', color: '#2a2117' }}>
									{c.name}
								</div>
							</div>
							<div key={p.code} className={'parch pop' + (c.type === 'enemy' || c.type === 'enemy_location' ? ' late' : '')} style={{ width: 520, marginLeft: -10 }}>
								<div className="head">
									<span className="stars" style={{ left: 14 }}>
										✶ ✶
									</span>
									<span className="stars" style={{ right: 14 }}>
										✶ ✶
									</span>
									<h2>{c.type === 'enemy_location' ? 'Enemy-Location' : c.type[0].toUpperCase() + c.type.slice(1)}</h2>
									<h3>{c.traits?.split('.')[0] || c.name}</h3>
								</div>
								<div className="body">
									{stat && <div className="stat">{stat}</div>}
									{c.traits && <div className="traits">{c.traits}</div>}
									<div>{strip(c.text)}</div>
									{c.flavor && <div className="flavor">{strip(c.flavor)}</div>}
									<button className="btn glow" style={{ marginTop: 14, fontSize: 20, width: 170 }} onClick={() => act({ t: 'continue' })}>
										Continue
									</button>
								</div>
							</div>
						</div>
					</div>
				)
			}
			const story = p.story ? GUIDE[g.scenario].story[p.story]?.text : undefined
			return (
				<div className="overlay fade-in" data-back>
					<div className="duo" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
						{p.code &&
							(p.style === 'act' || p.style === 'agenda' ? (
								<div className="frame" style={{ position: 'relative', width: 300, height: 420, padding: 0, overflow: 'hidden' }}>
									<Art code={p.code} style={{ width: '100%', height: '100%' }} />
								</div>
							) : (
								<CardView code={p.code} back={p.back} w={vertical ? 270 : 360} />
							))}
						<Parch title={p.title} sub={p.style === 'story' ? GUIDE[g.scenario].name : p.style === 'agenda' ? 'Agenda advances' : p.style === 'act' ? 'Act advances' : undefined} w={p.code ? 520 : 680}>
							{story && <div className="story">{strip(story)}</div>}
							{p.text && <div className="story" style={{ marginTop: story ? 12 : 0, fontWeight: story ? 600 : 400 }}>{strip(p.text)}</div>}
							<button data-back-go className="btn glow" style={{ marginTop: 14, fontSize: 20, width: 170 }} onClick={() => act({ t: 'continue' })}>
								Continue
							</button>
						</Parch>
					</div>
				</div>
			)
		}
		case 'manual':
			return (
				<div className="overlay fade-in">
					<div className="duo" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
						<CardView code={p.code} w={vertical ? 200 : 240} />
						<Parch title="Do this by hand" sub={card(p.code).name} w={560}>
							<div style={{ fontSize: 17 }}>{strip(p.text)}</div>
							<div className="muted" style={{ fontSize: 14, margin: '10px 0', color: '#5c4a2c' }}>
								The game can't do this part by itself. Use the tools below (or Menu → Tools) to make the changes, then continue.
							</div>
							<Tools g={g} inv={g.invs[p.inv]} act={act} light />
							<button className="btn glow" style={{ marginTop: 12, fontSize: 19, width: 170 }} onClick={() => act({ t: 'continue' })}>
								Done
							</button>
						</Parch>
					</div>
				</div>
			)
		case 'mulligan':
			return (
				<div className="overlay clear" style={{ alignItems: 'flex-start', paddingTop: 120 }}>
					<Parch title="Opening Hand" sub={g.invs[p.inv].name} w={560}>
						<div>Tap any cards you want to shuffle back and redraw (a mulligan), then confirm.</div>
						<button className="btn glow" style={{ marginTop: 14, fontSize: 19 }} onClick={() => act({ t: 'mulligan', uids: mull })}>
							{mull.length ? `Redraw ${mull.length} card${mull.length > 1 ? 's' : ''}` : 'Keep this hand'}
						</button>
					</Parch>
				</div>
			)
		case 'pickInv':
			return (
				<div className="overlay fade-in">
					<Parch title="Investigation Phase" sub="Who takes the next turn?">
						<div style={{ display: 'flex', gap: 18, justifyContent: 'center' }}>
							{p.options.map((i) => (
								<div key={i} style={{ cursor: 'pointer', textAlign: 'center' }} onClick={() => act({ t: 'pickInv', inv: i })}>
									<Art code={g.invs[i].code} crop={CROP.portrait} style={{ width: 110, height: 124, border: '3px solid #8c7347', borderRadius: 4 }} />
									<div className="title">{g.invs[i].name}</div>
								</div>
							))}
						</div>
					</Parch>
				</div>
			)
		case 'choose': {
			// Written in Rock: choices about the map stay out of the way of the map
			if (MAP_CHOICES.includes(p.then) || nightPick(g) || gearPick(g)) {
				const onMap = p.then === 'rockShiftFrom' || p.then === 'rockShiftTo' || !!nightPick(g) || !!gearPick(g)
				return (
					<div className="map-banner fade-in">
						<div className="title" style={{ fontSize: 19 }}>{p.title}</div>
						{p.text && <div style={{ fontSize: 14, marginTop: 2 }}>{p.text}</div>}
						<div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 8 }}>
							{!onMap &&
								p.options.map((o) => (
									<button key={o.id} className={'btn' + (o.id === 'go' && !o.label.includes('⚠') ? ' glow' : '')} disabled={o.disabled} onClick={() => act({ t: 'choose', id: o.id })}>
										{o.label}
									</button>
								))}
							{onMap && p.optional && (
								<button className="btn" onClick={() => act({ t: 'choose', id: 'skip' })}>
									Skip
								</button>
							)}
							{canCancel(g) && (
								<button className="btn" onClick={() => act({ t: 'cancel' })}>
									Cancel
								</button>
							)}
						</div>
					</div>
				)
			}
			const back = canCancel(g) ? () => act({ t: 'cancel' }) : p.optional ? () => act({ t: 'choose', id: 'skip' }) : null
			return (
				<div className="overlay fade-in" data-back={back ? '' : undefined} onClick={(e) => e.target === e.currentTarget && back?.()}>
					<Parch title={g.invs[p.inv]?.name ?? 'Choose'} sub="Choose" w={p.options.some((o) => o.code) ? 860 : 600}>
						<div style={{ fontSize: 19, marginBottom: 6 }}>{p.title}</div>
						{p.text && <div style={{ fontSize: 15, marginBottom: 10 }}>{p.text}</div>}
						<div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: 'center' }}>
							{p.options.map((o) =>
								o.tokens ? (
									<div key={o.id} className="token-choice" onClick={() => act({ t: 'choose', id: o.id })}>
										<div>{o.tokens.map((x, k) => <ChaosToken key={k} t={x} size={56} />)}</div>
										<div style={{ fontSize: 14, marginTop: 4 }}>{o.label}</div>
									</div>
								) : o.code && (o.look || !o.disabled) ? (
									<div key={o.id} style={{ textAlign: 'center', width: 130, opacity: o.disabled ? 0.75 : 1 }}>
										<CardView code={o.code} back={o.back} w={130} onClick={o.disabled ? undefined : () => act({ t: 'choose', id: o.id })} />
										<div style={{ fontSize: 14, marginTop: 4 }}>
											{p.then === 'heroRoleDo' && <ClassIcon cls={o.id} size={22} style={{ verticalAlign: 'middle', marginRight: 5 }} />}
											{o.label}
										</div>
									</div>
								) : (
									<button key={o.id} className="btn" disabled={o.disabled} onClick={() => act({ t: 'choose', id: o.id })}>
										{o.label}
									</button>
								),
							)}
							{p.optional && (
								<button className="btn" onClick={() => act({ t: 'choose', id: 'skip' })}>
									Skip
								</button>
							)}
							{canCancel(g) && (
								<button className="btn" onClick={() => act({ t: 'cancel' })}>
									Cancel
								</button>
							)}
						</div>
					</Parch>
				</div>
			)
		}
		case 'pickHand': {
			const need = Math.min(p.count, g.invs[p.inv].hand.length)
			return (
				<div className="overlay clear" style={{ alignItems: 'flex-start', paddingTop: 130 }}>
					<Parch title={g.invs[p.inv].name} sub="Choose from your hand" w={560}>
						<div style={{ fontSize: 18 }}>{p.title}</div>
						<div className="muted" style={{ color: '#5c4a2c' }}>
							Tap cards in your hand below ({picked.length}/{need}).
						</div>
						<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 12 }}>
							<button className="btn glow" disabled={!p.optional && picked.length !== need} onClick={() => act({ t: 'pickHand', uids: picked })}>
								Confirm
							</button>
							{(p.optional || canCancel(g)) && (
								<button className="btn" onClick={() => act(canCancel(g) ? { t: 'cancel' } : { t: 'pickHand', uids: [] })}>
									Cancel
								</button>
							)}
						</div>
					</Parch>
				</div>
			)
		}
		case 'assign': {
			const i = g.invs[p.inv]
			const sk = soakers(i).filter((c) => maySoak(g, i, c.code))
			return (
				<div className="overlay fade-in">
					<Parch title="Assign Damage and Horror" sub={p.source} w={900}>
						<div style={{ fontSize: 18, marginBottom: 10 }}>
							Left to assign: <b style={{ color: '#8b1e1e' }}>{p.damage} damage</b> · <b style={{ color: '#1e4a8b' }}>{p.horror} horror</b>
						</div>
						<div style={{ display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap' }}>
							{[{ uid: 'inv' as const, code: i.code, info: `${i.hp - i.damage}♥ ${maxSan(g, i) - i.horror}☁` }, ...sk.map((c) => ({ uid: c.uid, code: c.code, info: `${(soakOf(c.code).hp ?? 0) - c.damage}♥ ${(soakOf(c.code).san ?? 0) - c.horror}☁` }))].map((x) => {
								const pc = soakOf(x.code)
								const asset = x.uid !== 'inv' ? i.play.find((c) => c.uid === x.uid)! : null
								const canD = p.damage > 0 && (!asset || (pc.hp ?? 0) > asset.damage)
								const canH = p.horror > 0 && (!asset || (pc.san ?? 0) > asset.horror)
								return (
									<div key={String(x.uid)} style={{ textAlign: 'center' }}>
										<CardView code={x.code} w={x.uid === 'inv' ? 200 : 110} />
										<div style={{ fontSize: 15 }}>{x.info}</div>
										<div style={{ display: 'flex', gap: 4, justifyContent: 'center', marginTop: 4 }}>
											<button className="btn small" disabled={!canD} onClick={() => act({ t: 'assign', target: x.uid, kind: 'damage' })}>
												+ Damage
											</button>
											<button className="btn small" disabled={!canH} onClick={() => act({ t: 'assign', target: x.uid, kind: 'horror' })}>
												+ Horror
											</button>
										</div>
									</div>
								)
							})}
						</div>
					</Parch>
				</div>
			)
		}
		default:
			void me
			return null
	}
}

// ---------------------------------------------------------------- pop menus
function PopMenu({ g, me, pop, act, close, myTurn }: { g: Game; me: Investigator; pop: NonNullable<Pop>; act: Act; close: () => void; myTurn: boolean }) {
	const go = (it: Intent) => {
		act(it)
		close()
	}
	let code = ''
	let back = false
	const buttons: ReactNode[] = []
	let info: ReactNode = null
	const can = myTurn && me.actions > 0
	const canEvade = can || (myTurn && heroExtra(g, me) === 'evade')
	if (pop.kind === 'loc') {
		const l = g.locs.find((x) => x.id === pop.id)!
		code = l.code
		back = !l.revealed
		const site = g.house ? siteEnemy(g, l) : undefined
		info = (
			<div>
				{g.house ? `${['Cellar', '1st floor', '2nd floor', '3rd floor', '4th floor'][floorOf(l)]} · ` : ''}
				{site ? `Living: fight ${enemyStat(g, site, 'fight')} · evade ${enemyStat(g, site, 'evade')} · health ${enemyHp(g, site) - site.damage}/${enemyHp(g, site)}${site.exhausted ? ' · exhausted' : ''} · ` : ''}
				{l.seal ? 'Sealed · ' : ''}
				Shroud {shroud(g, l)} · {l.clues} clue{l.clues === 1 ? '' : 's'}
				{l.flood ? ` · ${l.flood === 2 ? 'fully' : 'partially'} flooded` : ''}
				{(l.scrap ?? 0) > 0 ? ' · 1 scrap here' : ''}
				{g.night?.decoys.includes(l.id) ? ' · a decoy' : ''}
				{g.night?.traps.includes(l.id) ? ' · a trap' : ''}
				{g.night && l.code === NIGHT.farmhouse ? ` · The Captives: ${g.night.captives}/10 damage` : ''}
				{g.heath && beneathCount(g, l.id) ? ` · ${beneathCount(g, l.id)} card${beneathCount(g, l.id) > 1 ? 's' : ''} facedown beneath it${g.heath.seen[l.id] ? ` (on top: ${isRemains(g.heath.seen[l.id]) ? 'a Crystal Remains' : card(g.heath.seen[l.id]).name})` : ''}` : ''}
				{g.rock?.cart?.loc === l.id ? ` · the Mine Cart faces ${DIR_NAME[g.rock.cart.dir]} (${g.rock.ref} switch${g.rock.ref === 1 ? '' : 'es'})` : ''}
			</div>
		)
		buttons.push(
			<button key="inv" className="btn" disabled={!can || !canInvestigate(g, l)} onClick={() => go({ t: 'investigate' })}>
				{canInvestigate(g, l) ? `Investigate (${skillValue(g, me, 'i', 'investigate')} vs ${shroud(g, l)})` : 'Investigate (a Locked Door bars it)'}
			</button>,
		)
		// Hemlock House: the room itself is the enemy
		if (site && l.id === me.loc) {
			const canFight = can || (myTurn && heroExtra(g, me) === 'bounty' && !!site.bounties) || (myTurn && bonusAction(g, me, 'fight'))
			buttons.push(
				<button key="sf" className="btn" disabled={!canFight} onClick={() => go({ t: 'fight', enemy: site.uid })}>
					Fight the room ({skillValue(g, me, 'c', 'fight')} vs {enemyStat(g, site, 'fight')})
				</button>,
				<button key="se" className="btn" disabled={!canEvade || !engagedWith(g, site, me)} onClick={() => go({ t: 'evade', enemy: site.uid })}>
					Evade the room ({skillValue(g, me, 'a', 'evade')} vs {enemyStat(g, site, 'evade')})
				</button>,
			)
			for (const ab of abilityOptions(g, me, 'turn').filter((a) => /Fight|Evade/.test(a.label)))
				buttons.push(
					<button key={`${ab.uid}-${ab.ab}`} className="btn" disabled={!myTurn || !ab.ok} onClick={() => go({ t: 'ability', uid: ab.uid, ab: ab.ab })}>
						{card(ab.code).name}
					</button>,
				)
		}
		for (const ab of locAbilities(g, me))
			buttons.push(
				<button key={ab.what} className="btn glow" style={{ whiteSpace: 'normal', fontSize: 15 }} disabled={!myTurn || (ab.action && me.actions < 1 && !(heroExtra(g, me) === 'parley' && /^Parley\b/.test(ab.label)))} onClick={() => go({ t: 'loc', loc: l.id, what: ab.what })}>
					{ab.action ? '➤ ' : '⚡ '}
					{ab.label}
				</button>,
			)
	}
	if (pop.kind === 'resident') {
		code = pop.code
		const rel = g.vale?.rel[RESIDENT_KEY[code]] ?? 0
		const here = residentsAt(g, me.loc).some((r) => r.code === code)
		const owner = (g.rock?.allies ?? g.hollow?.allies ?? g.house?.allies ?? g.night?.allies ?? g.final?.allies ?? g.heath?.allies ?? g.eve?.allies)?.find((a) => a.code === code)?.owner
		info = (
			<div>
				{owner != null ? `Under ${g.invs[owner].name}'s control.` : here ? 'Here with you.' : g.rock ? 'Somewhere in the mine.' : g.hollow ? 'Somewhere in the woods.' : g.house ? 'Somewhere in the house.' : g.night ? 'Somewhere on the farm.' : g.heath ? 'Somewhere on the heath.' : 'Elsewhere in the Vale.'}
				{g.night && code === NIGHT.rosa ? (g.night.codex.includes('theta') ? ' Codex Θ has been read.' : ' Codex Θ: after you discover the last clue at your location, she places 2 barriers there.') : ''}
				{g.eve && code === EVE.marquez ? (g.vale!.codex.includes('theta') ? ' Codex Θ has been read.' : ' +1 intellect and +1 agility. Codex Θ: after you discover the last clue at your location.') : ''}
				{rel ? (g.rock || g.house || g.heath || g.eve ? ` Relationship Level ${rel}.` : ` Relationship Level +${rel} this prelude.`) : ''}
				{g.house && (code === VALE.william || code === VALE.judith) && g.house.codex.includes(code === VALE.william ? 'c4asked' : 'c7asked') && !g.house.codex.includes(code === VALE.william ? 'c4' : 'c7')
					? ' Bring William and Judith to the same room to parley again (codex Σ).'
					: ''}
			</div>
		)
		const opt = parleyOptions(g, me).find((o) => o.code === code)
		if (opt)
			buttons.push(
				<button key="parley" className="btn glow" style={{ whiteSpace: 'normal', fontSize: 15 }} disabled={!myTurn || !opt.ok} onClick={() => go({ t: 'parley', code })} title={opt.why}>
					{opt.label}
				</button>,
			)
		else if ((g.hollow || g.night) && owner === me.idx && locAbilities(g, me).some((x) => x.code === code))
			for (const ab of locAbilities(g, me).filter((x) => x.code === code))
				buttons.push(
					<button key={ab.what} className="btn glow" style={{ whiteSpace: 'normal', fontSize: 15 }} disabled={!myTurn} onClick={() => go({ t: 'loc', loc: me.loc!, what: ab.what })}>
						⚡ {ab.label}
					</button>,
				)
		else if ((here || owner === me.idx) && !(g.night && (code === NIGHT.rosa || code === NIGHT.ajax))) buttons.push(<div key="done" className="muted">You've already read this resident's codex entry.</div>)
	}
	if (pop.kind === 'enemy') {
		const e = g.enemies.find((x) => x.uid === pop.uid)
		if (!e) return null
		code = e.code
		info = (
			<div>
				{g.mael && slumbering(e) ? 'Asleep: cannot attack, engage or be harmed. If it is ready and anyone is in its lair at the end of the investigation phase, it takes 1 doom. Stand here to soothe it (Willpower 4)' : slumbering(e) ? `Asleep: ${g.lair?.dagon ?? 0} of the ${dagonWakesAt(g)} resources that wake him. He cannot be attacked, evaded or engaged` : <>Fight {enemyStat(g, e, 'fight')} · Evade {enemyStat(g, e, 'evade')} · {enemyHp(g, e) === NO_HEALTH ? `No health: ${e.damage} damage so far` : `Health ${enemyHp(g, e) - e.damage}/${enemyHp(g, e)}`}</>}
				{g.hollow && e.code === HOLLOW.poison ? ` · ${enemyDmg(g, e)} damage (${g.hollow.growth[e.uid] ?? 0} overgrowth)` : ''}
				{e.engaged != null ? ` · engaged with ${g.invs[e.engaged].name}` : ''}
				{e.exhausted ? ' · exhausted' : ''}
				{e.doom ? ` · ${e.doom} doom` : ''}
				{e.bounties ? ` · ${e.bounties} bount${e.bounties === 1 ? 'y' : 'ies'}` : ''}
				{g.hunts?.filter((x) => x.enemy === e.uid).map((x) => ` · On the Hunt: ${g.invs[x.owner].name} gains 3 resources by defeating it`)}
				{e.snares != null ? ` · ${e.snares || 'no'} snare${e.snares === 1 ? '' : 's'}${e.snares ? '' : ': damage does nothing'}` : g.river && isJuliaCode(e.code) ? ' · no snare: damage does nothing' : ''}
				{g.cob?.attached.some((x) => x.enemy === e.uid && x.code === COBC.strength) ? ' · Unnatural Strength (+1 fight, +1 damage)' : ''}
				{g.cob?.attached.some((x) => x.enemy === e.uid && x.code === MONEY.rebirth) ? ' · Sanguine Rebirth (a Spawn of Zburamoarte rises when it is defeated)' : ''}
				{(g.heath || g.elina || g.eve || g.job || g.cob) && isAloof(g, e) && e.engaged == null ? ' · aloof (engage it to fight it)' : ''}
				{g.job && (e.clues ?? 0) > 0 ? ' · on your side' : ''}
				{g.job && negotiationsOn(g, e.uid) ? ' · End of Negotiations: parley here and it attacks you' : ''}
				{g.eve && e.code === EVE.rachel ? ' · defeat her: Resolution 1' : ''}
				{g.eve && g.eve.lambs && hasTrait(e.code, 'resident') ? ' · evade by 2 or more: to the victory display' : ''}
				{(e.clues ?? 0) > 0 ? ` · ${e.clues} clue${e.clues === 1 ? '' : 's'} on them` : ''}
				{g.elina && g.act.stage === 2 && e.code === g.elina.kidnapper ? ' · the kidnapper' : ''}
				{g.traces && e.code === TRACES.shambler ? ` · ${g.traces.attached.length} abducted card${g.traces.attached.length === 1 ? '' : 's'} attached (+${Math.min(4, g.traces.attached.length)} fight; each hit sheds one and heals 2)` : ''}
				{g.traces?.culprit && e.code === CULPRITS[g.traces.culprit].enemy ? ' · the culprit: bring them back to Arkham (Parley)' : ''}
			</div>
		)
		for (const o of g.elina || g.traces || g.eve || g.job || g.cob ? parleyOptions(g, me).filter((o) => o.code === `e${e.uid}`) : [])
			buttons.push(
				<button key="parley" className="btn glow" style={{ whiteSpace: 'normal', fontSize: 15 }} disabled={!myTurn || !o.ok} onClick={() => go({ t: 'parley', code: o.code })} title={o.why}>
					{o.label}
					{o.why ? <span className="muted" style={{ fontSize: 12 }}> ({o.why})</span> : null}
				</button>,
			)
		const fightable = fightTargets(g, me).includes(e)
		const wanted = myTurn && heroExtra(g, me) === 'bounty' && !!e.bounties
		const canFight = can || wanted || (myTurn && bonusAction(g, me, 'fight'))
		if (!slumbering(e)) buttons.push(
			<button key="f" className="btn" disabled={!canFight || !fightable} onClick={() => go({ t: 'fight', enemy: e.uid })}>
				Fight ({skillValue(g, me, 'c', 'fight')} vs {enemyStat(g, e, 'fight')})
			</button>,
			<button key="e" className="btn" disabled={!canEvade || !engagedWith(g, e, me)} onClick={() => go({ t: 'evade', enemy: e.uid })}>
				Evade ({skillValue(g, me, 'a', 'evade')} vs {enemyStat(g, e, 'evade')})
			</button>,
		)
		if (e.loc === me.loc && e.engaged !== me.idx && !slumbering(e))
			buttons.push(
				<button key="g" className="btn" disabled={!can && !wanted} onClick={() => go({ t: 'engage', enemy: e.uid })}>
					Engage
				</button>,
			)
		// weapons and spells that fight
		for (const ab of abilityOptions(g, me, 'turn').filter((a) => /Fight|Evade/.test(a.label)))
			buttons.push(
				<button key={`${ab.uid}-${ab.ab}`} className="btn" disabled={!myTurn || !ab.ok} onClick={() => go({ t: 'ability', uid: ab.uid, ab: ab.ab })}>
					{card(ab.code).name}
				</button>,
			)
		buttons.push(
			<div key="tools" style={{ display: 'flex', gap: 4 }}>
				<button className="btn small" onClick={() => act({ t: 'toolEnemy', uid: e.uid, what: 'damage', delta: 1 })}>
					+1 dmg
				</button>
				<button className="btn small" onClick={() => act({ t: 'toolEnemy', uid: e.uid, what: 'damage', delta: -1 })}>
					−1 dmg
				</button>
				<button className="btn small" onClick={() => act({ t: 'toolEnemy', uid: e.uid, what: 'exhaust' })}>
					{e.exhausted ? 'Ready' : 'Exhaust'}
				</button>
			</div>,
		)
	}
	// your own ability: the investigator card is the thing to tap
	let useCard: (() => void) | undefined
	if (pop.kind === 'self') {
		code = me.code
		const own = abilityOptions(g, me, 'turn').filter((a) => a.uid === 'inv')
		const first = own.find((a) => a.ok)
		if (first && myTurn) useCard = () => go({ t: 'ability', uid: 'inv', ab: first.ab })
		info = useCard ? <b className="gold">Tap the card to use: {strip(first!.label).slice(0, 110)}</b> : 'Nothing to use right now.'
		if (me.beneath || me.role || me.eaten)
			info = (
				<>
					{info}
					{me.role && <div>Role: {me.role[0].toUpperCase() + me.role.slice(1)}</div>}
					{me.beneath && <div>Beneath: {me.beneath.map((x) => card(x.code).name).join(', ') || 'nothing'}</div>}
					{!!me.eaten?.length && <div>Devoured, set aside: {me.eaten.map((x) => card(x.code).name).join(', ')}</div>}
				</>
			)
		for (const ab of own.filter((a) => a !== first))
			buttons.push(
				<button key={ab.ab} className="btn" style={{ whiteSpace: 'normal', textAlign: 'left', fontSize: 14 }} disabled={!myTurn || !ab.ok} onClick={() => go({ t: 'ability', uid: 'inv', ab: ab.ab })}>
					{strip(ab.label).slice(0, 90)}
				</button>,
			)
	}
	if (pop.kind === 'asset') {
		const c = me.play.find((x) => x.uid === pop.uid)
		if (!c) return null
		code = c.code
		info = (
			<div>
				{c.uses > 0 && `${c.uses} ${c.useKind} · `}
				{c.clues > 0 && `${c.clues} clue${c.clues > 1 ? 's' : ''} · `}
				{c.doom > 0 && `${c.doom} doom · `}
				{soakOf(c.code).hp != null && `${(soakOf(c.code).hp ?? 0) - c.damage} health · `}
				{soakOf(c.code).san != null && `${(soakOf(c.code).san ?? 0) - c.horror} sanity · `}
				{c.exhausted ? 'exhausted' : 'ready'}
				{directiveNote(g, me, c) && ` · ${directiveNote(g, me, c)}`}
			</div>
		)
		for (const ab of abilityOptions(g, me, 'turn').filter((a) => a.uid === c.uid))
			buttons.push(
				<button key={ab.ab} className="btn" style={{ whiteSpace: 'normal', textAlign: 'left', fontSize: 14 }} disabled={!myTurn || !ab.ok} onClick={() => go({ t: 'ability', uid: c.uid, ab: ab.ab })}>
					{strip(ab.label).slice(0, 90)}
				</button>,
			)
		buttons.push(
			<div key="tools" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
				<button className="btn small" onClick={() => act({ t: 'toolCard', uid: c.uid, what: 'exhaust' })}>
					{c.exhausted ? 'Ready' : 'Exhaust'}
				</button>
				<button className="btn small" onClick={() => act({ t: 'toolCard', uid: c.uid, what: 'uses', delta: -1 })}>
					−1 use
				</button>
				<button className="btn small" onClick={() => act({ t: 'toolCard', uid: c.uid, what: 'uses', delta: 1 })}>
					+1 use
				</button>
				<button className="btn small" onClick={() => go({ t: 'toolCard', uid: c.uid, what: 'discard' })}>
					Discard
				</button>
			</div>,
		)
	}
	if (pop.kind === 'predation') {
		const h = g.house
		const sym: Record<string, string> = { cultist: 'cultist', tablet: 'tablet', elder_thing: 'elder_thing' }
		return (
			<div className="overlay" data-back onClick={close}>
				<div className="frame pop" style={{ position: 'relative', padding: 18, width: 800, display: 'flex', gap: 16 }} onClick={(e) => e.stopPropagation()}>
					<CardView code={h?.bagMade ? HOUSE.storyB : HOUSE.story} w={260} />
					<div style={{ flex: 1 }}>
						<div className="title gold" style={{ fontSize: 22 }}>The Predatory House</div>
						{!h?.bagMade ? (
							<div className="muted" style={{ fontSize: 15, marginTop: 6 }}>The house is still asleep. When the first agenda advances, the predation bag is made: cultist, cultist, tablet and elder thing.</div>
						) : (
							<>
								<div style={{ fontSize: 15, margin: '6px 0' }}>In the predation bag ({h.pred.length}):</div>
								<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
									{h.pred.map((t, k) => (
										<ChaosToken key={k} t={sym[t] ?? t} size={52} />
									))}
								</div>
								<div style={{ fontSize: 15, margin: '10px 0 6px' }}>Set aside ({h.predAside.length}):</div>
								<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', opacity: 0.6, minHeight: 52 }}>
									{h.predAside.map((t, k) => (
										<ChaosToken key={k} t={sym[t] ?? t} size={44} />
									))}
								</div>
								<div className="muted" style={{ fontSize: 13, marginTop: 8 }}>
									Agendas 2 and 3 make a predation test when the mythos phase ends. The tablet puts every set-aside token back.
								</div>
							</>
						)}
						<div style={{ fontSize: 14, marginTop: 10 }}>
							Seals in play: {houseSeals(g)} · enemy-locations in the victory display: {h?.defeated ?? 0}
						</div>
						<button className="btn" style={{ marginTop: 12 }} onClick={close}>
							Close
						</button>
					</div>
				</div>
			</div>
		)
	}
	// Horror in High Gear: the car itself — its card (running or stopped), who is in it, what you can do with it
	if (pop.kind === 'car') {
		const c = g.gear?.cars.find((x) => x.code === pop.code)
		if (!c) return null
		code = carCode(c)
		const name = (k: number) => g.invs[k].name
		info = (
			<div>
				{c.crew.length ? c.crew.map((k) => `${name(k)}${k === c.driver ? ' (driver)' : ''}`).join(', ') : 'Nobody is in it'}
				{c.malfunction ? ` · Malfunction${c.malfunction > 1 ? ` ×${c.malfunction}` : ''}: its ➤ abilities cannot be used` : ''}
				{carStuck(g, c) ? ` · Long Way Around: it cannot leave until the end of round ${c.stuck}` : ''}
			</div>
		)
		const mine = carOf(g, me) === c
		for (const ab of locAbilities(g, me).filter((x) => (['drive', 'stop', 'start', 'leave'].includes(x.what) ? mine : x.what.endsWith(':' + c.code))))
			buttons.push(
				<button key={ab.what} className="btn glow" style={{ whiteSpace: 'normal', fontSize: 15 }} disabled={!myTurn || (ab.action && me.actions < 1 && !(heroExtra(g, me) === 'parley' && /^Parley\b/.test(ab.label)))} onClick={() => go({ t: 'loc', loc: me.loc!, what: ab.what })}>
					{ab.action ? '➤ ' : '⚡ '}
					{ab.label}
				</button>,
			)
	}
	if (pop.kind === 'maelstrom') return <MaelWindow g={g} close={close} />
	if (pop.kind === 'harper') return <HarperNotebook g={g} close={close} />
	if (pop.kind === 'abducted') return <AbductedPile g={g} close={close} />
	if (pop.kind === 'pursuit') {
		const p = g.hollow?.pursuit ?? []
		return (
			<div className="overlay" data-back onClick={close}>
				<div className="frame pop" style={{ position: 'relative', padding: 18, width: 760 }} onClick={(e) => e.stopPropagation()}>
					<div className="title gold" style={{ fontSize: 22 }}>The pursuit area</div>
					<div className="muted" style={{ fontSize: 14, margin: '4px 0 10px' }}>
						Out of play, somewhere in the dark. Cards bring these enemies back — spawning at a location or engaged with you. Darkness level {g.hollow?.dark} of 6.
					</div>
					<div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center', minHeight: 100 }}>
						{p.length ? (
							p.map((e) => (
								<div key={e.uid} style={{ textAlign: 'center' }}>
									<CardView code={e.code} w={110} />
									<div style={{ fontSize: 13 }}>
										{e.damage ? `${e.damage} damage` : ''}
										{e.doom ? ` ${e.doom} doom` : ''}
									</div>
								</div>
							))
						) : (
							<div className="muted" style={{ alignSelf: 'center' }}>Nothing is following you… yet.</div>
						)}
					</div>
					<div style={{ textAlign: 'right', marginTop: 10 }}>
						<button className="btn small" onClick={close}>
							Close
						</button>
					</div>
				</div>
			</div>
		)
	}
	if (pop.kind === 'threat') {
		const t = me.threat.find((x) => x.uid === pop.uid)
		if (!t) return null
		code = t.code
		const name = card(t.code).name
		const label =
			name === "Dreams of R'lyeh"
				? '➤ Test willpower (3) to discard it'
				: name === 'Undertow'
					? '⚡ Discard a card: test combat or agility (3)'
					: ['Haunted', 'Psychosis', 'Hypochondria'].includes(name)
						? '➤➤ Discard it'
						: t.code === ROCK.calcification
							? '➤ Test Agility (3) to discard it (or take 1 direct damage)'
							: t.code === HOLLOW.spores
								? '➤ Test Intellect (3) to discard it (or take 1 direct horror)'
								: t.code === ELINA.look || COB_THREATS.includes(t.code)
									? '➤ Test Willpower (3) to discard it'
									: ''
		if (label)
			buttons.push(
				<button key="t" className="btn" disabled={!myTurn} onClick={() => go({ t: 'threat', uid: t.uid })}>
					{label}
				</button>,
			)
	}
	return (
		<div className="overlay" data-back onClick={close}>
			<div className="frame pop" style={{ position: 'relative', display: 'flex', gap: 16, padding: 18 }} onClick={(e) => e.stopPropagation()}>
				<CardView code={code} back={back} w={220} onClick={useCard} />
				<div style={{ width: 300, display: 'flex', flexDirection: 'column', gap: 8 }}>
					<div className="title gold" style={{ fontSize: 22 }}>
						{back ? ((card(code) as { backName?: string }).backName ?? (g.rock ? card(code).name : 'Tidal Tunnel')) : card(code).name}
						{!back && (card(code) as { sub?: string }).sub ? <span className="muted" style={{ fontSize: 15 }}> · {strip((card(code) as { sub?: string }).sub)}</span> : null}
					</div>
					<div style={{ fontSize: 15 }}>{info}</div>
					{!back && <div style={{ fontSize: 14, color: 'var(--muted)', maxHeight: 130, overflow: 'auto' }}>{strip(card(code).text)}</div>}
					{buttons}
					<button className="btn small" style={{ alignSelf: 'flex-end', marginTop: 'auto' }} onClick={close}>
						Close
					</button>
				</div>
			</div>
		</div>
	)
}

// ---------------------------------------------------------------- menu, tools, log, end
function Tools({ g, inv, act, light }: { g: Game; inv: Investigator; act: Act; light?: boolean }) {
	const Row = ({ label, what, value }: { label: string; what: 'res' | 'clue' | 'dmg' | 'hor' | 'action' | 'bless' | 'curse'; value: number }) => (
		<div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'space-between' }}>
			<span style={{ width: 90, textAlign: 'left' }}>{label}</span>
			<button className="btn small" onClick={() => act({ t: 'tool', inv: inv.idx, what, delta: -1 })}>
				−
			</button>
			<b style={{ width: 24, textAlign: 'center' }}>{value}</b>
			<button className="btn small" onClick={() => act({ t: 'tool', inv: inv.idx, what, delta: 1 })}>
				+
			</button>
		</div>
	)
	return (
		<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, color: light ? 'var(--text)' : undefined, background: light ? '#1b1f20' : undefined, padding: light ? 10 : 0, borderRadius: 4 }}>
			<Row label="Resources" what="res" value={inv.resources} />
			<Row label="Clues" what="clue" value={inv.clues} />
			<Row label="Damage" what="dmg" value={inv.damage} />
			<Row label="Horror" what="hor" value={inv.horror} />
			<Row label="Actions" what="action" value={inv.actions} />
			<Row label="Bless in bag" what="bless" value={inBag(g, 'bless')} />
			<Row label="Curse in bag" what="curse" value={inBag(g, 'curse')} />
			<div style={{ display: 'flex', gap: 6 }}>
				<button className="btn small" onClick={() => act({ t: 'tool', inv: inv.idx, what: 'draw', delta: 1 })}>
					Draw 1
				</button>
				<button className="btn small" onClick={() => act({ t: 'tool', inv: inv.idx, what: 'discover', delta: 1 })}>
					Discover 1 clue
				</button>
			</div>
			{inv.hand.length > 0 && (
				<div style={{ gridColumn: '1 / 3', fontSize: 13 }}>
					Discard from hand:{' '}
					{inv.hand.map((c) => (
						<button key={c.uid} className="btn small" style={{ margin: 2, fontSize: 12 }} onClick={() => act({ t: 'toolCard', uid: c.uid, what: 'discard' })}>
							{card(c.code).name}
						</button>
					))}
				</div>
			)}
		</div>
	)
}

function SoundMenuItem() {
	const [on, set] = useSoundOn()
	return (
		<button className="btn" onClick={() => set(!on)}>
			Sound: {on ? 'On' : 'Off'}
		</button>
	)
}

function MenuLayer({
	g,
	me,
	which,
	setWhich,
	act,
	undo,
	onHome,
	onNew,
	onFriend,
	guest,
}: {
	onFriend?: () => void
	guest?: boolean
	g: Game
	me: Investigator
	which: 'menu' | 'tools' | 'rules'
	setWhich: (w: null | 'menu' | 'log' | 'tools' | 'rules') => void
	act: Act
	undo?: () => void
	onHome: () => void
	onNew: () => void
}) {
	return (
		<div className="overlay" style={{ zIndex: 48 }} data-back onClick={() => setWhich(null)}>
			<div className="frame pop" style={{ position: 'relative', width: which === 'menu' ? 340 : 640, padding: 22, maxHeight: 640, display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
				{which === 'menu' && (
					<div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
						<div className="title gold" style={{ fontSize: 24, textAlign: 'center' }}>
							Menu
						</div>
						<button className="btn" onClick={() => setWhich(null)}>
							Resume
						</button>
						<button className="btn" disabled={!undo} onClick={() => (undo?.(), setWhich(null))}>
							Undo last move
						</button>
						<button className="btn" onClick={() => setWhich('tools')}>
							Tools (do things by hand)
						</button>
						<button className="btn" onClick={() => setWhich('rules')}>
							Scenario rules
						</button>
						<SoundMenuItem />
						{onFriend && (
							<button className="btn" onClick={() => (setWhich(null), onFriend())}>
								Play with a friend
							</button>
						)}
						<button className="btn" onClick={onHome}>
							{guest ? "Leave your friend's game" : 'Save and quit to title'}
						</button>
						{!guest && (
							<button className="btn" onClick={() => confirm('Abandon this game and start a new one?') && onNew()}>
								New game
							</button>
						)}
					</div>
				)}
				{which === 'tools' && (
					<>
						<div className="title gold" style={{ fontSize: 22 }}>
							Tools · {me.name}
						</div>
						<div className="muted" style={{ marginBottom: 10 }}>
							For card text the game doesn't run by itself. Changes are logged.
						</div>
						<div className="scroll"><Tools g={g} inv={me} act={act} /></div>
					</>
				)}
				{which === 'rules' && (
					<div className="scroll" style={{ maxHeight: 590, fontSize: 16, lineHeight: 1.35 }}>
						<div className="title gold" style={{ fontSize: 22 }}>
							{GUIDE[g.scenario].name}
						</div>
						{scenarioRules(g.scenario).map((s, k) => (
							<div key={k} style={{ marginTop: 8 }}>
								<b>{s.title}</b>
								<div>{strip(s.text)}</div>
								{s.bullets?.map((b) => <div key={b}>• {strip(b)}</div>)}
							</div>
						))}
						{!g.vale && !g.cob && (
							<>
								<div style={{ marginTop: 8 }}>
									<b>Flood tokens</b>
									<div style={{ whiteSpace: 'pre-wrap' }}>{strip(RULES.Flood_Tokens)}</div>
								</div>
								<div style={{ marginTop: 8 }}>
									<b>Keys</b>
									<div style={{ whiteSpace: 'pre-wrap' }}>{strip(RULES.Keys)}</div>
								</div>
							</>
						)}
						<div style={{ marginTop: 8 }}>
							<b>Chaos bag</b>: {g.bag.map((t) => t.replace('_', ' ')).join(', ')}
						</div>
						<div style={{ marginTop: 4 }}>
							{['skull', 'cultist', 'tablet', 'elder_thing'].map((t) => (
								<div key={t}>
									<b>{t.replace('_', ' ')}</b>: {tokenValue(g, t, me).v} — {tokenValue(g, t, me).note}
								</div>
							))}
						</div>
					</div>
				)}
				{which !== 'menu' && (
					<div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
						<button className="btn small" onClick={() => setWhich('menu')}>
							Back
						</button>
						<button className="btn small" onClick={() => setWhich(null)}>Close</button>
					</div>
				)}
			</div>
		</div>
	)
}

function LogPanel({ g, close }: { g: Game; close: () => void }) {
	return (
		<div className="frame fade-in" style={{ right: 8, top: 62, width: 380, height: 520, zIndex: 35, padding: '12px 14px', display: 'flex', flexDirection: 'column' }}>
			<div style={{ display: 'flex', alignItems: 'center' }}>
				<div className="title gold" style={{ fontSize: 20, flex: 1 }}>
					Log
				</div>
				<button className="btn small" onClick={close}>
					Close
				</button>
			</div>
			<div className="log scroll" style={{ flex: 1, marginTop: 6 }} ref={(el) => { if (el) el.scrollTop = el.scrollHeight }}>
				{g.log.map((l, k) => (
					<div key={k}>{l}</div>
				))}
			</div>
		</div>
	)
}

const SURVEYS: [string, string][] = [
	['written_in_rock', 'To the north, the abandoned North Point Mine lies empty and overrun with strange wildlife.'],
	['hemlock_house', 'To the south, the old Hemlock House is said to be host to a strange infestation.'],
	['the_silent_heath', 'The devastated Pearl Ridge up northwest is covered in a persistent layer of white ash.'],
	['the_lost_sister', 'Northeast is Akwan: a dwindling settlement of Abenaki and mariners on the desolate coastline.'],
	['the_thing_in_the_depths', 'Dr. Marquez believes Eastwick Bog to the southeast may be the origin of the sample that drew you here.'],
]

/** Hemlock Vale, Resolution 1: the campaign log, preparations for the survey, and where to survey first. */
/** Everything an investigator owns in a game: their whole deck again. */
const wholeDeck = (i: Investigator) => [...i.deck, ...i.hand, ...i.discard, ...i.play, ...i.threat.filter((t) => !t.enc)].map((c) => c.code).filter((c) => PCARDS[c])
const keepable = (i: Investigator) => i.play.filter((c) => !PCARDS[c.code]?.permanent && PCARDS[c.code])
const bestAsset = (i: Investigator) => [...keepable(i)].sort((a, b) => (PCARDS[b.code].cost ?? 0) - (PCARDS[a.code].cost ?? 0))[0]?.code

function ValeEnd({ g, onHome, onNew, onSurvey }: { g: Game; onHome: () => void; onNew: () => void; onSurvey?: () => void }) {
	const o = g.over!
	const v = g.vale!
	const guide = GUIDE[g.scenario]
	const res = guide.resolutions.find((r) => r.id === o.resolution)
	const [pick, setPick] = useState<string | null>(loadValeLog()?.nextSurvey ?? null)
	const [kept, setKept] = useState<(string | undefined)[]>(() => g.invs.map(bestAsset))
	const save = (next: string | null, keep = kept) =>
		saveValeLog({
			updated: Date.now(),
			investigators: g.invs.map((i) => i.code),
			rel: v.rel,
			added: v.added,
			why: v.why,
			nextSurvey: next ?? undefined,
			difficulty: g.difficulty,
			decks: g.invs.map(wholeDeck),
			// prelude supplies: hand up to 5, one asset, resources up to 5, all clues
			carry: g.invs.map((i, k) => ({ hand: i.hand.slice(0, 5).map((c) => c.code), asset: keep[k], resources: Math.min(5, i.resources), clues: i.clues })),
			areas: [],
			xp: g.invs.map(() => 0),
			notes: [],
		})
	useEffect(() => {
		save(pick)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])
	const choose = (id: string) => {
		setPick(id)
		save(id)
	}
	const keep = (k: number, code: string) => {
		const next = kept.map((x, n) => (n === k ? code : x))
		setKept(next)
		save(pick, next)
	}
	const friends = Object.entries(RESIDENT_KEY).filter(([, k]) => v.rel[k])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={res?.title ?? 'The End'} sub={guide.name} w={980}>
				<div className="scroll" style={{ maxHeight: 430, overflowY: 'auto', textAlign: 'left' }}>
					<div className="story">{strip(res?.text)}</div>
					<div style={{ marginTop: 12, fontSize: 16 }}>
						<b>Campaign log</b>
						<div>
							Relationship Levels:{' '}
							{friends.length ? friends.map(([code, k]) => `${card(code).name} +${v.rel[k]}`).join(', ') : 'no new friends yet'}.
						</div>
						<div>Codex entries read: {v.codex.length} of 16.</div>
						<div>Added to the chaos bag for the rest of the campaign: {v.added.map((t) => t.replace('_', ' ')).join(', ')}.</div>
						<div className="muted" style={{ color: '#5c4a2c' }}>{strip(guide.story.add_auto_fail?.text)}</div>
						<div style={{ marginTop: 8 }}>
							<b>{strip(guide.story.survey_preparations?.text)}</b>
							{g.invs.map((i, k) => (
								<div key={i.idx} style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
									<div style={{ width: 210 }}>
										<b>{i.name}</b> keeps {Math.min(5, i.hand.length)} card{Math.min(5, i.hand.length) === 1 ? '' : 's'} in hand, {Math.min(5, i.resources)} resource
										{Math.min(5, i.resources) === 1 ? '' : 's'}, {i.clues} clue{i.clues === 1 ? '' : 's'}
										{keepable(i).length ? ', and one asset (tap to choose):' : '.'}
									</div>
									{keepable(i).map((c) => (
										<div key={c.uid} style={{ opacity: kept[k] === c.code ? 1 : 0.45, boxShadow: kept[k] === c.code ? '0 0 12px #e8cf8f' : undefined, borderRadius: 6 }}>
											<CardView code={c.code} w={64} onClick={() => keep(k, c.code)} />
										</div>
									))}
								</div>
							))}
						</div>
					</div>
					<div style={{ marginTop: 12 }}>
						<b style={{ fontSize: 18 }}>Where will you survey today?</b>
						<div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 8 }}>
							{SURVEYS.map(([id, text]) => (
								<div key={id} onClick={() => choose(id)} style={{ width: 170, cursor: 'pointer', textAlign: 'center', opacity: pick && pick !== id ? 0.5 : 1 }}>
									<Art code={GUIDE[id]?.chaos ?? VALE.scenario} crop={CROP.scenario} style={{ width: 170, height: 96, borderRadius: 4, border: `2px solid ${pick === id ? '#e8cf8f' : '#8c7347'}`, boxShadow: pick === id ? '0 0 14px #e8cf8f' : undefined }} />
									<div className="title" style={{ fontSize: 16 }}>{GUIDE[id]?.name}</div>
									<div style={{ fontSize: 13, lineHeight: 1.2 }}>{text}</div>
								</div>
							))}
						</div>
						{pick && pick !== 'written_in_rock' && (
							<div style={{ marginTop: 8, textAlign: 'center' }}>
								Recorded: you will survey <b>{GUIDE[pick]?.name}</b> next. That scenario is still being built — your relationships, chaos bag and supplies are saved for it. Written in Rock is ready now.
							</div>
						)}
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					<button className="btn" onClick={onHome}>
						Title screen
					</button>
					<button className="btn" onClick={onNew}>
						Play again
					</button>
					{pick === 'written_in_rock' && onSurvey && (
						<button className="btn glow" onClick={onSurvey}>
							Survey North Point Mine →
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}

/** Written in Rock is over: the resolution, Resolution 6, and the campaign log. */
function RockEnd({ g, onHome, onNew, onEvening }: { g: Game; onHome: () => void; onNew: () => void; onEvening?: () => void }) {
	const o = g.over!
	const guide = GUIDE[g.scenario]
	const res = guide.resolutions.find((r) => r.id === o.resolution)
	const none = guide.resolutions.find((r) => r.id === 'no_resolution')
	const r6 = guide.resolutions.find((r) => r.id === 'R6')
	const defeated = (o.log ?? []).some((l) => l.startsWith('No resolution'))
	useEffect(() => {
		const log = loadValeLog()
		if (!log || log.areas?.includes('north_point_mine')) return
		saveValeLog({
			...log,
			updated: Date.now(),
			rel: g.vale!.rel,
			areas: [...(log.areas ?? []), 'north_point_mine'],
			// the prelude's bonus experience can be spent now that a scenario is over
			xp: g.invs.map((_, k) => (log.xp?.[k] ?? 0) + o.xp + (log.xpLocked?.[k] ?? 0)),
			xpLocked: g.invs.map(() => 0),
			notes: [...(log.notes ?? []), ...(o.log ?? []), ...g.rock!.notes.filter((n) => !n.includes('_'))],
			flags: [...(log.flags ?? []), o.resolution === 'R1' ? 'simeon_survived' : 'simeon_disappeared', ...((o.log ?? []).includes('You helped River.') ? ['you_helped_river'] : [])],
			nextSurvey: undefined,
			step: 'the_first_evening',
			trauma: addTrauma(log, g.invs.length, o.trauma),
		})
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={res?.title ?? 'The End'} sub={guide.name} w={900}>
				<div className="scroll" style={{ maxHeight: 440, overflowY: 'auto', textAlign: 'left' }}>
					{defeated && <div className="story" style={{ marginBottom: 10 }}>{strip(none?.text)}</div>}
					<div className="story">{strip(res?.text)}</div>
					<div className="story" style={{ marginTop: 10, fontStyle: 'italic' }}>{strip(r6?.text)}</div>
					<div style={{ marginTop: 12, fontSize: 16 }}>
						<b>Campaign log</b>
						{(o.log ?? []).map((l) => (
							<div key={l}>• {l}</div>
						))}
						{g.rock!.notes.filter((n) => !n.includes('_')).map((l) => (
							<div key={l}>• {l}</div>
						))}
						<div>• Experience: {o.xp} each (victory display{o.bonusXp ? ` + ${o.bonusXp} bonus` : ''}). You may spend it now.</div>
						{g.invs.map((i) => (
							<div key={i.idx}>
								{i.name}: {i.defeated ? 'defeated' : 'made it out'}
								{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
								{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
							</div>
						))}
						<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
							Next in the campaign: The First Evening (still being built — your campaign log is saved for it).
						</div>
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					<button className="btn" onClick={onHome}>
						Title screen
					</button>
					<button className="btn glow" onClick={onNew}>
						Play again
					</button>
				</div>
			</Parch>
		</div>
	)
}

/** The Twisted Hollow is over: the resolution, Resolution 3, and the campaign log (trauma, XP, Bertie's fate). */
function HollowEnd({ g, onHome, onNew, onDawn }: { g: Game; onHome: () => void; onNew: () => void; onDawn?: () => void }) {
	const o = g.over!
	const guide = GUIDE[g.scenario]
	const res = guide.resolutions.find((r) => r.id === o.resolution)
	const r3 = guide.resolutions.find((r) => r.id === 'R3')
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const flags = (o.log ?? []).filter((l) => l.startsWith('#')).map((l) => l.slice(1))
	const [saved, setSaved] = useState(false)
	useEffect(() => {
		const log = loadValeLog()
		setSaved(!!log?.decks)
		if (!log || log.areas?.includes('western_woods')) return
		saveValeLog({
			...log,
			updated: Date.now(),
			rel: g.vale!.rel,
			added: g.vale!.added,
			areas: [...(log.areas ?? []), 'western_woods'],
			// The First Evening's bonus experience can be spent now that this scenario is over
			xp: g.invs.map((_, k) => (log.xp?.[k] ?? 0) + o.xp + (log.xpLocked?.[k] ?? 0)),
			xpLocked: g.invs.map(() => 0),
			notes: [...(log.notes ?? []), ...lines],
			flags: [...new Set([...(log.flags ?? []), ...flags, 'the_twisted_hollow'])],
			trauma: addTrauma(log, g.invs.length, o.trauma),
			step: 'dawn_of_the_second_day',
		})
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={res?.title ?? 'The End'} sub={guide.name} w={900}>
				<div className="scroll" style={{ maxHeight: 440, overflowY: 'auto', textAlign: 'left' }}>
					<div className="story">{strip(res?.text)}</div>
					<div className="story" style={{ marginTop: 10, fontStyle: 'italic' }}>{strip(r3?.text)}</div>
					<div style={{ marginTop: 12, fontSize: 16 }}>
						<b>Campaign log</b>
						{lines.map((l) => (
							<div key={l}>• {l}</div>
						))}
						<div>• Experience: {o.xp} each (victory display{o.bonusXp ? ` + ${o.bonusXp} bonus` : ''}). The First Evening’s bonus experience can be spent now too.</div>
						{g.invs.map((i) => (
							<div key={i.idx}>
								{i.name}: {i.resigned ? 'made it out' : 'defeated'}
								{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
								{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
							</div>
						))}
						<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
							Saved to your campaign log. Next in the campaign: the prelude, Dawn of the Second Day.
						</div>
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					<button className={'btn' + (onDawn && saved ? '' : ' glow')} onClick={onHome}>
						Title screen
					</button>
					<button className="btn" onClick={onNew}>
						Play again
					</button>
					{onDawn && saved && (
						<button className="btn glow" onClick={onDawn}>
							Dawn of the Second Day →
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}

/** Day Two: a light rain over the Vale (streaks falling at a slant; still when reduced motion is on). */
function Rain() {
	const drops = useMemo(() => Array.from({ length: 70 }, (_, k) => ({ k, left: (k * 37) % 103 - 2, d: 0.55 + ((k * 13) % 7) * 0.07, delay: -((k * 0.173) % 1.2), h: 26 + ((k * 11) % 5) * 8, o: 0.18 + ((k * 7) % 5) * 0.05 })), [])
	return (
		<div className="rain" aria-hidden>
			{drops.map((r) => (
				<span key={r.k} style={{ left: `${r.left}%`, height: r.h, opacity: r.o, animationDuration: `${r.d}s`, animationDelay: `${r.delay}s` }} />
			))}
		</div>
	)
}

/** Day survey areas not yet surveyed (by area key), for "choose the next scenario". */
const DAY_AREAS: Record<string, string> = { written_in_rock: 'north_point_mine', hemlock_house: 'hemlock_house', the_silent_heath: 'pearl_ridge', the_lost_sister: 'akwan', the_thing_in_the_depths: 'eastwick_bog' }

/** Dawn of the Second Day is over: Resolution 1 or 2, then 3; the campaign log; supplies; the next survey. */
function DawnEnd({ g, onHome, onNew, onHouse }: { g: Game; onHome: () => void; onNew: () => void; onHouse?: () => void }) {
	const o = g.over!
	const v = g.vale!
	const d = g.dawn!
	const guide = GUIDE[g.scenario]
	const res = guide.resolutions.find((r) => r.id === o.resolution)
	const r3 = guide.resolutions.find((r) => r.id === 'R3')
	// the campaign log as it was before this prelude (kept in the log, so a reload doesn't count the prelude twice)
	const first = useMemo(() => {
		const l = loadValeLog()
		return l?.flags?.includes('dawn_of_the_second_day') && l.before ? l.before : l
	}, [])
	const surveyed = first?.areas ?? []
	const open = SURVEYS.filter(([id]) => !surveyed.includes(DAY_AREAS[id]))
	const [pick, setPick] = useState<string | null>(null)
	const [kept, setKept] = useState<(string | undefined)[]>(() => g.invs.map(bestAsset))
	const save = (next: string | null, keep = kept) => {
		const log = first
		if (!log) return
		saveValeLog({
			...log,
			updated: Date.now(),
			rel: v.rel,
			added: v.added,
			removed: [...g.removedTokens],
			decks: g.invs.map(wholeDeck),
			carry: g.invs.map((i, k) => ({ hand: i.hand.slice(0, 5).map((c) => c.code), asset: keep[k], resources: Math.min(5, i.resources), clues: i.clues })),
			xpLocked: g.invs.map((_, k) => (log.xpLocked?.[k] ?? 0) + d.xp[k]),
			notes: [...(log.notes ?? []), ...d.notes],
			flags: [...new Set([...(log.flags ?? []), ...d.flags, 'dawn_of_the_second_day'])],
			trauma: addTrauma(log, g.invs.length, o.trauma),
			day: 2,
			nextSurvey: next ?? undefined,
			step: next ?? 'day_two_survey',
			before: { ...log, before: undefined },
		})
	}
	useEffect(() => {
		save(pick)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])
	const choose = (id: string) => {
		setPick(id)
		save(id)
	}
	const keep = (k: number, code: string) => {
		const next = kept.map((x, n) => (n === k ? code : x))
		setKept(next)
		save(pick, next)
	}
	const friends = Object.entries(RESIDENT_KEY).filter(([, k]) => v.rel[k])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={res?.title ?? 'The End'} sub={guide.name} w={980}>
				<div className="scroll" style={{ maxHeight: 430, overflowY: 'auto', textAlign: 'left' }}>
					<div className="story">{strip(res?.text)}</div>
					<div className="story" style={{ marginTop: 10, fontStyle: 'italic' }}>{strip(r3?.text)}</div>
					<div style={{ marginTop: 12, fontSize: 16 }}>
						<b>Campaign log</b>
						<div>Relationship Levels: {friends.length ? friends.map(([code, k]) => `${card(code).name} ${v.rel[k]}`).join(', ') : 'none yet'}.</div>
						<div>Codex entries read: {v.codex.length} of 16.</div>
						{d.notes.map((l) => (
							<div key={l}>• {l}</div>
						))}
						{d.ate.map((k) => (
							<div key={'a' + k}>• {g.invs[k].name}: The Hemlock Curse is in their deck.</div>
						))}
						{d.hungry.map((k) => (
							<div key={'h' + k}>• {g.invs[k].name}: Gnawing Hunger — 1 physical trauma.</div>
						))}
						{d.fatigue.length > 0 && <div>• Fatigue: {d.fatigue.map(([a, b]) => `${a} → ${b}`).join(', ')} in the chaos bag for the rest of the campaign.</div>}
						<div>
							• Bonus experience: {g.invs.map((i, k) => `${i.name} ${d.xp[k]}`).join(', ')}. {strip(guide.story.no_xp?.text).replace(/^.*?Record/, 'Record')}
						</div>
						<div style={{ marginTop: 8 }}>
							<b>{strip(guide.story.survey_preparations?.text)}</b>
							{g.invs.map((i, k) => (
								<div key={i.idx} style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
									<div style={{ width: 210 }}>
										<b>{i.name}</b> keeps {Math.min(5, i.hand.length)} card{Math.min(5, i.hand.length) === 1 ? '' : 's'} in hand, {Math.min(5, i.resources)} resource
										{Math.min(5, i.resources) === 1 ? '' : 's'}, {i.clues} clue{i.clues === 1 ? '' : 's'}
										{keepable(i).length ? ', and one asset (tap to choose):' : '.'}
									</div>
									{keepable(i).map((c) => (
										<div key={c.uid} style={{ opacity: kept[k] === c.code ? 1 : 0.45, boxShadow: kept[k] === c.code ? '0 0 12px #e8cf8f' : undefined, borderRadius: 6 }}>
											<CardView code={c.code} w={64} onClick={() => keep(k, c.code)} />
										</div>
									))}
								</div>
							))}
						</div>
					</div>
					<div style={{ marginTop: 12 }}>
						<b style={{ fontSize: 18 }}>Where will you survey today?</b>
						<div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 8 }}>
							{open.map(([id, text]) => (
								<div key={id} onClick={() => choose(id)} style={{ width: 170, cursor: 'pointer', textAlign: 'center', opacity: pick && pick !== id ? 0.5 : 1 }}>
									<Art code={GUIDE[id]?.chaos ?? VALE.scenario} crop={CROP.scenario} style={{ width: 170, height: 96, borderRadius: 4, border: `2px solid ${pick === id ? '#e8cf8f' : '#8c7347'}`, boxShadow: pick === id ? '0 0 14px #e8cf8f' : undefined }} />
									<div className="title" style={{ fontSize: 16 }}>{GUIDE[id]?.name}</div>
									<div style={{ fontSize: 13, lineHeight: 1.2 }}>{text}</div>
								</div>
							))}
						</div>
						{pick && (
							<div style={{ marginTop: 8, textAlign: 'center' }}>
								Recorded: you will survey <b>{GUIDE[pick]?.name}</b> on Day Two.{' '}
								{pick === 'hemlock_house' ? 'Your relationships, chaos bag, decks and supplies are saved for it.' : 'That scenario is still being built — your relationships, chaos bag, decks and supplies are saved for it.'}
							</div>
						)}
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					<button className={'btn' + (pick === 'hemlock_house' && onHouse ? '' : ' glow')} onClick={onHome}>
						Title screen
					</button>
					<button className="btn" onClick={onNew}>
						Play again
					</button>
					{pick === 'hemlock_house' && onHouse && (
						<button className="btn glow" onClick={onHouse}>
							Hemlock House →
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}

/** Dawn of the Final Day: thin sunlight after the rain — pale light shafts, a few crows crossing the sky, wet glints. */
/** The Final Evening: dusk over the Feast — a bonfire glow at the Crossroads, sparks drifting up, a crimson sky edge. */
function Dusk() {
	const sparks = useMemo(() => Array.from({ length: 16 }, (_, k) => ({ k, left: 30 + ((k * 37) % 40), d: 5 + (k % 5) * 1.3, delay: -(k * 0.9) })), [])
	return (
		<div className="dusk" aria-hidden>
			<div className="bonfire" />
			{sparks.map((x) => (
				<span key={x.k} className="spark" style={{ left: `${x.left}%`, animationDuration: `${x.d}s`, animationDelay: `${x.delay}s` }} />
			))}
		</div>
	)
}

/** The Final Evening is over: the resolutions in order, the campaign log saved (→ Fate of the Vale), or — devoured —
 * the choice to play the prelude again (crossing out "the investigators believed") or lose the campaign. */
function EveEnd({ g, onHome, onNew, onReplay }: { g: Game; onHome: () => void; onNew: () => void; onReplay?: () => void }) {
	const o = g.over!
	const v = g.vale!
	const d = g.dawn!
	const guide = GUIDE[g.scenario]
	const S = guide.story
	const chain = (o.chain ?? [o.resolution]).map((id) => guide.resolutions.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => !!r)
	const devoured = (o.chain ?? []).includes('R3')
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const flags = (o.log ?? []).filter((l) => l.startsWith('#')).map((l) => l.slice(1)).filter((f) => f !== 'devoured')
	const [saved, setSaved] = useState<'fate' | 'lost' | 'replay' | null>(null)
	// R4: experience from the victory display and the prelude's bonus experience; everything can be spent now
	useEffect(() => {
		if (devoured) return
		const log = loadValeLog()
		if (!log || log.flags?.includes('the_final_evening')) {
			if (log?.flags?.includes('the_final_evening')) setSaved('fate')
			return
		}
		const decks = g.invs.map(wholeDeck)
		for (const a of o.adds ?? []) decks[a.inv] = [...decks[a.inv], a.code]
		saveValeLog({
			...log,
			updated: Date.now(),
			rel: v.rel,
			added: v.added,
			removed: [...g.removedTokens],
			decks,
			xp: g.invs.map((_, k) => (log.xp?.[k] ?? 0) + o.xp + d.xp[k] + (log.xpLocked?.[k] ?? 0)),
			xpLocked: g.invs.map(() => 0),
			notes: [...(log.notes ?? []), ...lines],
			flags: [...new Set([...(log.flags ?? []), ...flags, 'the_final_evening'])],
			trauma: addTrauma(log, g.invs.length, o.trauma),
			carry: undefined,
			nextSurvey: undefined,
			step: 'fate_of_the_vale',
		})
		setSaved('fate')
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])
	const lose = () => {
		const log = loadValeLog()
		if (!log) return
		saveValeLog({ ...log, updated: Date.now(), step: 'campaign_ended', notes: [...(log.notes ?? []), 'Each investigator was devoured by the Colour Out of Space. The investigators lost the campaign.'], flags: [...new Set([...(log.flags ?? []), 'lost_the_campaign'])] })
		setSaved('lost')
	}
	const replay = () => {
		const log = loadValeLog()
		if (!log) return
		// the campaign log goes back to how it was before the prelude, with "the investigators believed" crossed out
		saveValeLog({ ...log, updated: Date.now(), flags: [...new Set([...(log.flags ?? []), 'believed_crossed_out'])] })
		setSaved('replay')
		onReplay?.()
	}
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={chain[0]?.title ?? 'The End'} sub={guide.name} w={920}>
				<div className="scroll" style={{ maxHeight: 440, overflowY: 'auto', textAlign: 'left' }}>
					{chain.map((r, k) => (
						<div key={r.id} className="story" style={{ marginTop: k ? 10 : 0, fontStyle: k ? 'italic' : undefined }}>
							{k > 0 && <b style={{ fontStyle: 'normal' }}>{r.title}. </b>}
							{strip(r.text)}
						</div>
					))}
					{devoured ? (
						<div style={{ marginTop: 12, fontSize: 16 }}>
							<div className="story"><b>{strip(S.devoured_by_colour?.text)}</b> {strip(S.explain_replay?.text)}</div>
							<div style={{ marginTop: 8 }}>
								Play The Final Evening again from the start (your campaign log as it was before it, with <i>the investigators believed</i> crossed out) — or the investigators lose the campaign.
							</div>
							{saved === 'lost' && <div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>Saved: the campaign is over.</div>}
						</div>
					) : (
						<div style={{ marginTop: 12, fontSize: 16 }}>
							{g.victory.length > 0 && (
								<div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '6px 0' }}>
									{g.victory.map((c, k) => (
										<CardView key={k} code={c} w={60} />
									))}
								</div>
							)}
							<b>Campaign log</b>
							{lines.map((l) => (
								<div key={l}>• {l}</div>
							))}
							{(o.adds ?? []).map((a) => (
								<div key={a.code}>• {card(a.code).name} goes back into {g.invs[a.inv].name}’s deck.</div>
							))}
							{g.invs.map((i, k) => (
								<div key={i.idx}>
									{i.name}: {o.xp + d.xp[k]} experience ({o.xp} victory display{d.xp[k] ? `, ${d.xp[k]} bonus` : ''})
									{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
									{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
								</div>
							))}
							<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>{strip(S.earn_xp?.text)}</div>
							<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
								{saved ? 'Saved to your campaign log. ' : ''}Next in the campaign: Fate of the Vale.
							</div>
						</div>
					)}
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					<button className="btn" onClick={onHome}>Title screen</button>
					{devoured && saved !== 'lost' && (
						<>
							<button className="btn glow" onClick={replay} disabled={!onReplay}>Play The Final Evening again</button>
							<button className="btn" onClick={lose}>Lose the campaign</button>
						</>
					)}
					{!devoured && <button className="btn" onClick={onNew}>Play again</button>}
				</div>
			</Parch>
		</div>
	)
}

function Morning() {
	const crows = useMemo(() => Array.from({ length: 4 }, (_, k) => ({ k, top: 6 + k * 9, d: 26 + k * 7, delay: -(k * 9.5), s: 0.7 + (k % 3) * 0.2 })), [])
	return (
		<div className="morning" aria-hidden>
			<div className="shaft" style={{ left: '18%' }} />
			<div className="shaft" style={{ left: '46%', animationDelay: '-4s' }} />
			<div className="shaft" style={{ left: '71%', animationDelay: '-8s' }} />
			{crows.map((c) => (
				<span key={c.k} className="crow" style={{ top: `${c.top}%`, animationDuration: `${c.d}s`, animationDelay: `${c.delay}s`, transform: `scale(${c.s})` }}>
					<svg viewBox="0 0 40 16" width="34" height="14">
						<path d="M0 8 Q10 0 20 8 Q30 0 40 8 Q30 4 20 11 Q10 4 0 8Z" fill="#141210" />
					</svg>
				</span>
			))}
		</div>
	)
}

/** Dawn of the Final Day is over: the resolution (and Resolution 2), the campaign log, bonus experience (the
 * investigator counter, at most 2 each), preparations for the final survey, and the Day 3 survey. */
function FinalEnd({ g, onHome, onNew, onHeath }: { g: Game; onHome: () => void; onNew: () => void; onHeath?: () => void }) {
	const o = g.over!
	const v = g.vale!
	const d = g.dawn!
	const f = g.final!
	const guide = GUIDE[g.scenario]
	const res = guide.resolutions.find((r) => r.id === o.resolution)
	const r2 = guide.resolutions.find((r) => r.id === 'R2')
	// the campaign log as it was before this prelude (so a reload doesn't count the prelude twice)
	const first = useMemo(() => {
		const l = loadValeLog()
		return l?.flags?.includes('dawn_of_the_final_day') && l.before ? l.before : l
	}, [])
	const surveyed = first?.areas ?? []
	// the mine and the house are already surveyed: only the three unbuilt surveys are left
	const open = SURVEYS.filter(([id]) => id !== 'written_in_rock' && id !== 'hemlock_house' && !surveyed.includes(DAY_AREAS[id]))
	const [pick, setPick] = useState<string | null>(null)
	const [kept, setKept] = useState<(string | undefined)[]>(() => g.invs.map(bestAsset))
	// ask_bonus_xp: the act's bonus experience by investigator (at most 2 each), pre-filled from The Bliss
	const [bonus, setBonus] = useState<number[]>(() => g.invs.map((_, k) => Math.min(2, f.bliss?.inv === k ? 2 : 0)))
	const codexXp = (k: number) => d.xp[k] - (f.bliss?.inv === k ? 2 : 0)
	const save = (next: string | null, keep = kept, extra = bonus) => {
		const log = first
		if (!log) return
		const decks = g.invs.map(wholeDeck)
		saveValeLog({
			...log,
			updated: Date.now(),
			rel: v.rel,
			added: v.added,
			removed: [...g.removedTokens],
			decks,
			carry: g.invs.map((i, k) => ({ hand: i.hand.slice(0, 5).map((c) => c.code), asset: keep[k], resources: Math.min(5, i.resources), clues: i.clues })),
			xpLocked: g.invs.map((_, k) => (log.xpLocked?.[k] ?? 0) + codexXp(k) + extra[k]),
			notes: [...(log.notes ?? []), ...d.notes],
			flags: [...new Set([...(log.flags ?? []), ...d.flags, 'dawn_of_the_final_day'])],
			trauma: addTrauma(log, g.invs.length, o.trauma),
			day: 3,
			nextSurvey: next ?? undefined,
			step: next ?? 'day_three_survey',
			before: { ...log, before: undefined },
		})
	}
	useEffect(() => {
		save(pick)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])
	const choose = (id: string) => {
		setPick(id)
		save(id)
	}
	const keep = (k: number, code: string) => {
		const next = kept.map((x, n) => (n === k ? code : x))
		setKept(next)
		save(pick, next)
	}
	const bump = (k: number, n: number) => {
		const next = bonus.map((x, m) => (m === k ? Math.max(0, Math.min(2, x + n)) : x))
		setBonus(next)
		save(pick, kept, next)
	}
	const friends = Object.entries(RESIDENT_KEY).filter(([, k]) => v.rel[k])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={res?.title ?? 'The End'} sub={guide.name} w={980}>
				<div className="scroll" style={{ maxHeight: 430, overflowY: 'auto', textAlign: 'left' }}>
					<div className="story">{strip(res?.text)}</div>
					{o.resolution !== 'R2' && <div className="story" style={{ marginTop: 10, fontStyle: 'italic' }}>{strip(r2?.text)}</div>}
					<div style={{ marginTop: 12, fontSize: 16 }}>
						<b>Campaign log</b>
						<div>Relationship Levels: {friends.length ? friends.map(([code, k]) => `${card(code).name} ${v.rel[k]}`).join(', ') : 'none yet'}.</div>
						<div>Codex entries read: {v.codex.length}.</div>
						{f.plan && <div>• Simeon’s plan: {f.fireworks} of {g.invs.length} fireworks hidden{f.fireworks >= g.invs.length ? ' — the Vale is full of fireworks.' : '.'}</div>}
						{d.notes.filter((l) => !/fireworks/.test(l)).map((l) => (
							<div key={l}>• {l}</div>
						))}
						{d.fatigue.length > 0 && <div>• Fatigue: {d.fatigue.map(([a, b]) => `${a} → ${b}`).join(', ')} in the chaos bag for the rest of the campaign.</div>}
						<div style={{ marginTop: 8 }}>
							<b>{strip(guide.story.ask_bonus_xp?.text)}</b>{' '}
							<span className="muted" style={{ color: '#5c4a2c', fontSize: 14 }}>(at most 2 each — The Bliss gives 2 to whoever flipped the act)</span>
							<div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 4 }}>
								{g.invs.map((i, k) => (
									<div key={i.idx} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
										<Art code={i.code} crop={CROP.portrait} style={{ width: 30, height: 34, borderRadius: 3 }} />
										<span>{i.name}</span>
										<button className="btn small" aria-label={`Less bonus experience for ${i.name}`} disabled={bonus[k] <= 0} onClick={() => bump(k, -1)}>−</button>
										<b style={{ minWidth: 14, textAlign: 'center' }}>{bonus[k]}</b>
										<button className="btn small" aria-label={`More bonus experience for ${i.name}`} disabled={bonus[k] >= 2} onClick={() => bump(k, 1)}>+</button>
										<span className="muted" style={{ color: '#5c4a2c', fontSize: 14 }}>+ {codexXp(k)} from the codex</span>
									</div>
								))}
							</div>
							<div className="muted" style={{ color: '#5c4a2c', fontSize: 14 }}>{strip(guide.story.earn_xp?.text)}</div>
						</div>
						<div style={{ marginTop: 8 }}>
							<b>{strip(guide.story.survey_preparations?.text)}</b>
							{g.invs.map((i, k) => (
								<div key={i.idx} style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
									<div style={{ width: 210 }}>
										<b>{i.name}</b> keeps {Math.min(5, i.hand.length)} card{Math.min(5, i.hand.length) === 1 ? '' : 's'} in hand, {Math.min(5, i.resources)} resource
										{Math.min(5, i.resources) === 1 ? '' : 's'}, {i.clues} clue{i.clues === 1 ? '' : 's'}
										{keepable(i).length ? ', and one asset (tap to choose):' : '.'}
									</div>
									{keepable(i).map((c) => (
										<div key={c.uid} style={{ opacity: kept[k] === c.code ? 1 : 0.45, boxShadow: kept[k] === c.code ? '0 0 12px #e8cf8f' : undefined, borderRadius: 6 }}>
											<CardView code={c.code} w={64} onClick={() => keep(k, c.code)} />
										</div>
									))}
								</div>
							))}
						</div>
					</div>
					<div style={{ marginTop: 12 }}>
						<b style={{ fontSize: 18 }}>Where will you make your final survey?</b>
						<div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 8 }}>
							{open.map(([id, text]) => (
								<div key={id} onClick={() => choose(id)} style={{ width: 170, cursor: 'pointer', textAlign: 'center', opacity: pick && pick !== id ? 0.5 : 1 }}>
									<Art code={GUIDE[id]?.chaos ?? VALE.scenario} crop={CROP.scenario} style={{ width: 170, height: 96, borderRadius: 4, border: `2px solid ${pick === id ? '#e8cf8f' : '#8c7347'}`, boxShadow: pick === id ? '0 0 14px #e8cf8f' : undefined }} />
									<div className="title" style={{ fontSize: 16 }}>{GUIDE[id]?.name}</div>
									<div style={{ fontSize: 13, lineHeight: 1.2 }}>{text}</div>
								</div>
							))}
						</div>
						{pick && (
							<div style={{ marginTop: 8, textAlign: 'center' }}>
								Recorded: you will survey <b>{GUIDE[pick]?.name}</b> on Day Three.{' '}
								{pick === 'the_silent_heath' ? 'Your relationships, chaos bag, decks and supplies go with you.' : 'That scenario is still being built — your relationships, chaos bag, decks and supplies are saved for it.'}
							</div>
						)}
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					<button className={'btn' + (pick === 'the_silent_heath' && onHeath ? '' : ' glow')} onClick={onHome}>
						Title screen
					</button>
					<button className="btn" onClick={onNew}>
						Play again
					</button>
					{pick === 'the_silent_heath' && onHeath && (
						<button className="btn glow" onClick={onHeath}>
							The Silent Heath →
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}

/** Hemlock House on Day Two: the storm outside — a dark vignette, and now and then lightning through the windows. */
function Storm() {
	return (
		<div className="storm" aria-hidden>
			<div className="lightning" />
		</div>
	)
}

/** Hemlock House is over: the resolution (and Resolution 2), seals and the victory display, the campaign log. */
function HouseEnd({ g, onHome, onNew, onSecond }: { g: Game; onHome: () => void; onNew: () => void; onSecond?: () => void }) {
	const o = g.over!
	const guide = GUIDE[g.scenario]
	const res = guide.resolutions.find((r) => r.id === o.resolution)
	const r2 = guide.resolutions.find((r) => r.id === 'R2')
	const [saved, setSaved] = useState(false)
	useEffect(() => {
		const log = loadValeLog()
		setSaved(!!log?.decks)
		if (!log || log.areas?.includes('hemlock_house')) return
		saveValeLog({
			...log,
			updated: Date.now(),
			rel: g.vale!.rel,
			added: g.vale!.added,
			areas: [...(log.areas ?? []), 'hemlock_house'],
			// the Dawn prelude's bonus experience can be spent now that this scenario is over
			xp: g.invs.map((_, k) => (log.xp?.[k] ?? 0) + o.xp + (log.xpLocked?.[k] ?? 0)),
			xpLocked: g.invs.map(() => 0),
			notes: [...(log.notes ?? []), ...(o.log ?? [])],
			flags: [...new Set([...(log.flags ?? []), 'hemlock_house'])],
			trauma: addTrauma(log, g.invs.length, o.trauma),
			carry: undefined,
			nextSurvey: undefined,
			step: 'the_second_evening',
		})
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={res?.title ?? 'The End'} sub={guide.name} w={900}>
				<div className="scroll" style={{ maxHeight: 440, overflowY: 'auto', textAlign: 'left' }}>
					<div className="story">{strip(res?.text)}</div>
					{o.resolution !== 'R2' && <div className="story" style={{ marginTop: 10, fontStyle: 'italic' }}>{strip(r2?.text)}</div>}
					<div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '10px 0' }}>
						{g.victory.map((c, k) => (
							<CardView key={k} code={c} w={64} />
						))}
					</div>
					<div style={{ marginTop: 6, fontSize: 16 }}>
						<b>Campaign log</b>
						{(o.log ?? []).map((l) => (
							<div key={l}>• {l}</div>
						))}
						<div>• Experience: {o.xp} each (victory display{o.bonusXp ? ` + ${o.bonusXp} bonus` : ''}). Dawn of the Second Day’s bonus experience can be spent now too.</div>
						{g.invs.map((i) => (
							<div key={i.idx}>
								{i.name}: {i.defeated ? 'defeated' : 'made it out'}
								{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
								{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
							</div>
						))}
						<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
							{saved ? 'Saved to your campaign log. ' : ''}Next in the campaign: the prelude, The Second Evening — a dance in the Commons.
						</div>
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					<button className={'btn' + (onSecond && saved ? '' : ' glow')} onClick={onHome}>
						Title screen
					</button>
					<button className="btn" onClick={onNew}>
						Play again
					</button>
					{onSecond && saved && (
						<button className="btn glow" onClick={onSecond}>
							The Second Evening →
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}

/** The Longest Night: dry chaff and corn silk blowing across the fields in the wind, under a pale moon. */
function Chaff() {
	const bits = useMemo(() => Array.from({ length: 18 }, (_, k) => ({ k, top: 8 + ((k * 53) % 84), d: 6 + (k % 5) * 1.7, delay: -(k * 1.3), s: 2 + (k % 3) })), [])
	return (
		<div className="chaff" aria-hidden>
			<div className="moon" />
			{bits.map((b) => (
				<span key={b.k} style={{ top: `${b.top}%`, width: b.s * 2, height: b.s, animationDuration: `${b.d}s`, animationDelay: `${b.delay}s` }} />
			))}
		</div>
	)
}

/** The Longest Night is over: the resolution, Resolution 4, the campaign log (killed investigators, the captives,
 * cards added to decks) — saved once, with The Second Evening's locked experience made spendable. */
function NightEnd({ g, onHome, onNew, onFinal }: { g: Game; onHome: () => void; onNew: () => void; onFinal?: () => void }) {
	const o = g.over!
	const guide = GUIDE[g.scenario]
	const res = guide.resolutions.find((r) => r.id === o.resolution)
	const r4 = guide.resolutions.find((r) => r.id === 'R4')
	const defeat = guide.resolutions.find((r) => r.id === 'investigator_defeat')
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const flags = (o.log ?? []).filter((l) => l.startsWith('#')).map((l) => l.slice(1))
	const [saved, setSaved] = useState(false)
	useEffect(() => {
		const log = loadValeLog()
		setSaved(!!log?.decks)
		if (!log || log.flags?.includes('the_longest_night')) return
		const decks = g.invs.map(wholeDeck)
		for (const a of o.adds ?? []) decks[a.inv]?.push(a.code)
		saveValeLog({
			...log,
			updated: Date.now(),
			rel: g.vale!.rel,
			added: g.vale!.added,
			decks,
			areas: [...(log.areas ?? []), 'southern_fields'],
			// The Second Evening's bonus experience can be spent now that this scenario is over
			xp: g.invs.map((_, k) => (log.xp?.[k] ?? 0) + o.xp + (log.xpLocked?.[k] ?? 0)),
			xpLocked: g.invs.map(() => 0),
			notes: [...(log.notes ?? []), ...lines],
			flags: [...new Set([...(log.flags ?? []), ...flags])],
			trauma: addTrauma(log, g.invs.length, o.trauma),
			startResources: undefined,
			carry: undefined,
			nextSurvey: undefined,
			day: 3,
			step: 'dawn_of_the_final_day',
		})
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])
	const killed = g.invs.filter((i) => i.defeated)
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={res?.title ?? 'The End'} sub={guide.name} w={900}>
				<div className="scroll" style={{ maxHeight: 440, overflowY: 'auto', textAlign: 'left' }}>
					{killed.length > 0 && <div className="story" style={{ marginBottom: 10 }}>{strip(defeat?.text)}</div>}
					<div className="story">{strip(res?.text)}</div>
					<div className="story" style={{ marginTop: 10, fontStyle: 'italic' }}>{strip(r4?.text)}</div>
					{(o.adds?.length ?? 0) > 0 && (
						<div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '10px 0' }}>
							{o.adds!.map((a, k) => (
								<CardView key={k} code={a.code} w={64} />
							))}
							{g.victory.map((c, k) => (
								<CardView key={'v' + k} code={c} w={64} />
							))}
						</div>
					)}
					<div style={{ marginTop: 6, fontSize: 16 }}>
						<b>Campaign log</b>
						<div>• Damage on The Captives: {g.night!.captives} of 10.</div>
						{lines.map((l) => (
							<div key={l}>• {l}</div>
						))}
						<div>• Experience: {o.xp} each (victory display{o.bonusXp ? ` + ${o.bonusXp} bonus` : ''}). The Second Evening’s bonus experience can be spent now too.</div>
						{g.invs.map((i) => (
							<div key={i.idx}>
								{i.name}: {i.defeated ? 'devoured' : i.resigned ? 'fled into the corn' : 'saw the dawn'}
								{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
								{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
							</div>
						))}
						<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
							{saved ? 'Saved to your campaign log. ' : ''}Next in the campaign: Day 3, the prelude Dawn of the Final Day.
							{killed.length > 0 && g.invs.some((i) => !i.defeated) ? ' Reinforcements: whoever lost their investigator picks a new one first.' : ''}
						</div>
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					<button className={'btn' + (onFinal && saved && g.invs.some((i) => !i.defeated) ? '' : ' glow')} onClick={onHome}>
						Title screen
					</button>
					<button className="btn" onClick={onNew}>
						Play again
					</button>
					{onFinal && saved && g.invs.some((i) => !i.defeated) && (
						<button className="btn glow" onClick={onFinal}>
							Dawn of the Final Day →
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}

/** Pearl Ridge on Day Three: white ash blowing over the heath under a pale, prismatic sky. */
function Ash() {
	const flakes = useMemo(() => Array.from({ length: 26 }, (_, k) => ({ k, top: 4 + ((k * 37) % 90), d: 9 + (k % 6) * 2.1, delay: -(k * 1.1), s: 1.5 + (k % 4) })), [])
	return (
		<div className="ash" aria-hidden>
			<div className="prism" />
			{flakes.map((f) => (
				<span key={f.k} style={{ top: `${f.top}%`, width: f.s, height: f.s, animationDuration: `${f.d}s`, animationDelay: `${f.delay}s` }} />
			))}
		</div>
	)
}

/** The Silent Heath is over: the resolutions in order (no resolution / R1 / R2 → R3 → R4), the Crystal Remains and the
 * victory display, the campaign log — saved once, with Dawn of the Final Day's locked experience made spendable. */
function HeathEnd({ g, onHome, onNew, onFinalEvening }: { g: Game; onHome: () => void; onNew: () => void; onFinalEvening?: () => void }) {
	const o = g.over!
	const guide = GUIDE[g.scenario]
	const chain = (o.chain ?? [o.resolution]).map((id) => guide.resolutions.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => !!r)
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const flags = (o.log ?? []).filter((l) => l.startsWith('#')).map((l) => l.slice(1))
	const [saved, setSaved] = useState(false)
	useEffect(() => {
		const log = loadValeLog()
		setSaved(!!log?.decks)
		if (!log || log.flags?.includes('the_silent_heath')) return
		saveValeLog({
			...log,
			updated: Date.now(),
			rel: g.vale!.rel,
			added: g.vale!.added,
			removed: [...g.removedTokens],
			decks: g.invs.map(wholeDeck),
			areas: [...new Set([...(log.areas ?? []), 'pearl_ridge'])],
			// transfer_xp: Dawn of the Final Day's bonus experience can be spent now that this scenario is over
			xp: g.invs.map((_, k) => (log.xp?.[k] ?? 0) + o.xp + (log.xpLocked?.[k] ?? 0)),
			xpLocked: g.invs.map(() => 0),
			notes: [...(log.notes ?? []), ...lines],
			flags: [...new Set([...(log.flags ?? []).filter((f) => f !== 'doom_on_lead'), ...flags, 'the_silent_heath'])],
			trauma: addTrauma(log, g.invs.length, o.trauma),
			carry: undefined,
			nextSurvey: undefined,
			step: 'the_final_evening',
		})
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])
	const remains = g.victory.filter(isRemains)
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={chain[0]?.title ?? 'The End'} sub={guide.name} w={920}>
				<div className="scroll" style={{ maxHeight: 440, overflowY: 'auto', textAlign: 'left' }}>
					{chain.map((r, k) => (
						<div key={r.id} className="story" style={{ marginTop: k ? 10 : 0, fontStyle: k ? 'italic' : undefined }}>
							{k > 0 && <b style={{ fontStyle: 'normal' }}>{r.title}. </b>}
							{strip(r.text)}
						</div>
					))}
					<div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '10px 0', alignItems: 'flex-end' }}>
						{[0, 1, 2].map((k) => (
							<div key={k} style={{ opacity: remains[k] ? 1 : 0.3, filter: remains[k] ? 'drop-shadow(0 0 8px #bfe6ff)' : 'grayscale(1)' }}>
								<CardView code={remains[k] ?? HEATH.remains[k]} w={72} />
							</div>
						))}
						{g.victory.filter((c) => !isRemains(c)).map((c, k) => (
							<CardView key={k} code={c} w={60} />
						))}
					</div>
					<div style={{ marginTop: 6, fontSize: 16 }}>
						<b>Campaign log</b>
						{lines.map((l) => (
							<div key={l}>• {l}</div>
						))}
						<div>• Experience: {o.xp} each (victory display{o.bonusXp ? `, ${o.bonusXp} of it bonus` : ''}). Dawn of the Final Day’s bonus experience can be spent now too.</div>
						{g.invs.map((i) => (
							<div key={i.idx}>
								{i.name}: {i.defeated ? 'defeated on the heath' : 'left the heath behind'}
								{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
								{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
							</div>
						))}
						<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
							{saved ? 'Saved to your campaign log. ' : ''}Next in the campaign: The Final Evening.
						</div>
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					<button className="btn" onClick={onHome}>Title screen</button>
					<button className="btn" onClick={onNew}>Play again</button>
					{saved && onFinalEvening && <button className="btn glow" onClick={onFinalEvening}>The Final Evening →</button>}
				</div>
			</Parch>
		</div>
	)
}

/** Fireflies (or something like them) drifting over the Western Woods. */
function Fireflies() {
	const flies = useMemo(() => Array.from({ length: 14 }, (_, k) => ({ k, left: (k * 83) % 100, top: 12 + ((k * 47) % 76), d: 7 + (k % 5) * 2.3, delay: -(k * 1.7) })), [])
	return (
		<div className="fireflies" aria-hidden>
			{flies.map((f) => (
				<span key={f.k} style={{ left: `${f.left}%`, top: `${f.top}%`, animationDuration: `${f.d}s, ${2 + (f.k % 3)}s`, animationDelay: `${f.delay}s, ${f.delay / 2}s` }} />
			))}
		</div>
	)
}
/** The lantern's warm pool of light on the map (around its location; with the Boon, the connecting ones too). */
function LanternGlow({ g, pos, W, H }: { g: Game; pos: (l: Location) => { left: number; top: number }; W: number; H: number }) {
	const at = g.locs.find((l) => l.id === lanternLoc(g))
	if (!at || !g.hollow?.lantern.lit) return null
	const p = pos(at)
	const r = (g.hollow.lantern.boon ? 2.2 : 1.1) * Math.max(W, H)
	return <div className="lantern-glow" style={{ left: p.left + W / 2 - r, top: p.top + H / 2 - r, width: r * 2, height: r * 2 }} />
}

function EndScreen({ g, onBlood, onHome, onNew, onSurvey, onEvening, onDawn, onHouse, onSecond, onFinal, onHeath, onFinalEvening, onElina, onDeep, onReef, onGear, onLight, onLair, onTruths, onOffer, onEpilogue, onUpgrade }: { onBlood?: () => void; onUpgrade?: () => void; onEpilogue?: () => void; onTruths?: () => void; onOffer?: () => void; onLair?: () => void; onLight?: () => void; onGear?: () => void; g: Game; onHome: () => void; onNew: () => void; onSurvey?: () => void; onEvening?: () => void; onDawn?: () => void; onHouse?: () => void; onSecond?: () => void; onFinal?: () => void; onHeath?: () => void; onFinalEvening?: () => void; onElina?: () => void; onDeep?: () => void; onReef?: () => void }) {
	if (g.cob) return <BloodEnd g={g} onHome={onHome} onNew={onNew} onNext={onBlood} onUpgrade={onUpgrade} />
	if (g.traces) return <TracesEnd g={g} onHome={onHome} onNew={onNew} />
	if (g.job) return <JobEnd g={g} onHome={onHome} onNew={onNew} onOffer={onOffer} />
	if (g.elina) return <ElinaEnd g={g} onUpgrade={onUpgrade} onHome={onHome} onNew={onNew} onDeep={onDeep} />
	if (g.deep) return <DeepEnd g={g} onHome={onHome} onNew={onNew} onReef={onReef} />
	if (g.reef) return <ReefEnd g={g} onUpgrade={onUpgrade} onHome={onHome} onNew={onNew} onGear={onGear} />
	if (g.gear) return <GearEnd g={g} onUpgrade={onUpgrade} onHome={onHome} onNew={onNew} onLight={onLight} />
	if (g.light) return <LightEnd g={g} onHome={onHome} onNew={onNew} onLair={onLair} />
	if (g.lair) return <LairEnd g={g} onHome={onHome} onNew={onNew} onTruths={onTruths} />
	if (g.mael) return <MaelEnd g={g} onHome={onHome} onNew={onNew} onEpilogue={onEpilogue} />
	if (g.scenario === 'the_pit_of_despair') return <PitEnd g={g} onUpgrade={onUpgrade} onHome={onHome} onNew={onNew} onElina={onElina} />
	if (g.heath) return <HeathEnd g={g} onHome={onHome} onNew={onNew} onFinalEvening={onFinalEvening} />
	if (g.night) return <NightEnd g={g} onHome={onHome} onNew={onNew} onFinal={onFinal} />
	if (g.house) return <HouseEnd g={g} onHome={onHome} onNew={onNew} onSecond={onSecond} />
	if (g.eve) return <EveEnd g={g} onHome={onHome} onNew={onNew} onReplay={onFinalEvening} />
	if (g.final) return <FinalEnd g={g} onHome={onHome} onNew={onNew} onHeath={onHeath} />
	if (g.dawn) return <DawnEnd g={g} onHome={onHome} onNew={onNew} onHouse={onHouse} />
	if (g.hollow) return <HollowEnd g={g} onHome={onHome} onNew={onNew} onDawn={onDawn} />
	if (g.rock) return <RockEnd g={g} onHome={onHome} onNew={onNew} onEvening={onEvening} />
	if (g.vale) return <ValeEnd g={g} onHome={onHome} onNew={onNew} onSurvey={onSurvey} />
	const o = g.over!
	const res = GUIDE[g.scenario].resolutions.find((r) => r.id === o.resolution)
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={res?.title ?? 'The End'} sub={GUIDE[g.scenario].name} w={820}>
				<div className="story">{strip(res?.text)}</div>
				<div style={{ marginTop: 14, textAlign: 'left', fontSize: 16 }}>
					<b>Campaign log</b>
					<div>Experience earned: {o.xp} (record it, but don't spend it yet — the campaign guide says you'll spend it later).</div>
					{g.memories.length > 0 && <div>Memories recovered: {g.memories.join('; ')}.</div>}
					{g.removedTokens.length > 0 && <div>Removed from the chaos bag for the campaign: {g.removedTokens.map((t) => t.replace('_', ' ')).join(', ')}.</div>}
					{g.invs.map((i) => (
						<div key={i.idx}>
							{i.name}: {i.resigned ? 'escaped' : 'defeated'}
							{o.trauma[i.idx].physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
							{o.trauma[i.idx].mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
						</div>
					))}
					<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
						Next in the campaign: Scenario II, The Vanishing of Elina Harper.
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					<button className="btn" onClick={onHome}>
						Title screen
					</button>
					<button className="btn glow" onClick={onNew}>
						Play again
					</button>
				</div>
			</Parch>
		</div>
	)
}

// ---------------------------------------------------------------- The Innsmouth Conspiracy: Innsmouth, five weeks earlier
/** Sea fog rolling through the streets of Innsmouth (thicker while Fog over Innsmouth is in play). */
function TownFog({ thick }: { thick: number }) {
	return (
		<div className={'town-fog' + (thick ? ' thick' : '')} aria-hidden>
			<div className="bank" />
			<div className="bank b2" />
			<div className="bank b3" />
		</div>
	)
}

/** Finding Agent Harper, next to the act: how many Suspects and Hideouts are still possible (tap: the notebook). */
function HarperMarker({ g, left, onTap }: { g: Game; left: number; onTap: () => void }) {
	const press = usePress(onTap, () => openZoom(ELINA.scenario, g.difficulty === 'hard' || g.difficulty === 'expert'))
	const sus = SUSPECTS.filter((c) => !ruledOut(g, c)).length
	const hid = HIDEOUTS.filter((c) => !ruledOut(g, c)).length
	const e = g.elina!
	return (
		<div className="frame harper-marker" style={{ left, top: 6, width: 176, height: 50, padding: '3px 8px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="Tap: the Finding Agent Harper notebook · hold: the scenario reference card">
			<div className="title" style={{ color: '#cfe6dc', fontSize: 15, whiteSpace: 'nowrap' }}>
				✎ Finding Agent Harper
			</div>
			<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
				{e.accused ? (
					<>Held at {card(e.hideout).name}</>
				) : (
					<>
						{sus} suspect{sus === 1 ? '' : 's'} · {hid} hideout{hid === 1 ? '' : 's'} left
					</>
				)}
				{e.fog ? <span style={{ color: '#bcd' }}> · Fog ×{e.fog}</span> : null}
				{e.furtive ? <span style={{ color: '#e0a070' }}> · no parley</span> : null}
			</div>
		</div>
	)
}

/** The campaign log's Possible Suspects / Possible Hideouts, crossed off as the leads turn up. */
function HarperNotebook({ g, close }: { g: Game; close: () => void }) {
	const e = g.elina!
	const where = (code: string) =>
		g.victory.includes(code) ? 'in the victory display' : g.enemies.some((x) => x.code === code) || g.locs.some((l) => l.code === code) ? 'in play' : e.seen.includes(code) ? 'in the Leads deck' : ''
	const row = (code: string) => {
		const out = ruledOut(g, code) && !(e.accused && (code === e.kidnapper || code === e.hideout))
		const truth = !!e.accused && (code === e.kidnapper || code === e.hideout)
		return (
			<div key={code} className={'lead-row' + (out ? ' out' : '') + (truth ? ' truth' : '')} onClick={() => openZoom(code)} style={{ cursor: 'pointer' }}>
				<Art code={code} crop={isSuspect(code) ? CROP.enemy : CROP.location} style={{ width: 54, height: 40, borderRadius: 3, filter: out ? 'grayscale(1) brightness(.5)' : undefined }} />
				<div style={{ flex: 1 }}>
					<div className="name">{card(code).name}</div>
					<div className="muted" style={{ fontSize: 12 }}>{truth ? (code === e.kidnapper ? 'the kidnapper' : 'where she is held') : out ? `ruled out — ${where(code)}` : 'still possible'}</div>
				</div>
			</div>
		)
	}
	return (
		<div className="overlay" data-back onClick={close}>
			<div className="parch pop" style={{ width: 860, maxHeight: 640, display: 'flex', flexDirection: 'column' }} onClick={(ev) => ev.stopPropagation()}>
				<div className="head">
					<h2>Finding Agent Harper</h2>
					<h3>{e.accused ? `You accused ${card(e.accused.suspect).name}, at ${card(e.accused.hideout).name}` : `${e.leads.length} card${e.leads.length === 1 ? '' : 's'} in the Leads deck`}</h3>
				</div>
				<div className="body scroll" style={{ display: 'flex', gap: 24, overflowY: 'auto' }}>
					<div style={{ flex: 1 }}>
						<b className="title" style={{ fontSize: 18 }}>Possible Suspects</b>
						{SUSPECTS.map(row)}
					</div>
					<div style={{ flex: 1 }}>
						<b className="title" style={{ fontSize: 18 }}>Possible Hideouts</b>
						{HIDEOUTS.map(row)}
					</div>
				</div>
				<div className="muted" style={{ fontSize: 13, padding: '0 22px 6px', color: '#5c4a2c' }}>
					Anything that turns up in the Leads deck can’t be the answer: the kidnapper and the hideout are facedown beneath Finding Agent Harper. At the end of any round, the lead investigator may make the accusation.
				</div>
				<div style={{ textAlign: 'center', padding: 10 }}>
					<button className="btn" onClick={close}>
						Close
					</button>
				</div>
			</div>
		</div>
	)
}

const PIECES: [string, string][] = [
	['a meeting with Thomas Dawson', 'thomas_dawson_story'],
	['a battle with a horrifying devil', 'devil_fight_story'],
	['a decision to stick together', 'stayed_together_story'],
	['an encounter with a secret cult', 'encounter_with_a_secret_cult_story'],
]
/** The Pit of Despair is over: the resolution, the campaign log, Interlude I (Puzzle Pieces), then Scenario II. */
function PitEnd({ g, onHome, onNew, onElina, onUpgrade }: { onUpgrade?: () => void; g: Game; onHome: () => void; onNew: () => void; onElina?: () => void }) {
	const o = g.over!
	const res = GUIDE[g.scenario].resolutions.find((r) => r.id === o.resolution)
	const pp = GUIDE.puzzle_pieces
	const pieces = PIECES.filter(([m]) => g.memories.includes(m))
	const pages = [pp?.story.intro?.text, ...(pieces.length ? pieces.map(([, id]) => pp?.story[id]?.text) : [pp?.story.no_memories_recovered_story?.text]), pp?.story.outro?.text].filter(Boolean) as string[]
	const [page, setPage] = useState(-1)
	const [saved, setSaved] = useState(false)
	useEffect(() => {
		const mark = `pit:${g.seed}`
		const old = loadTicLog()
		if (old?.flags.includes(mark)) return void setSaved(true)
		const log: TicLog = {
			updated: Date.now(),
			investigators: g.invs.map((i) => i.code),
			difficulty: g.difficulty,
			decks: g.invs.map(deckCodes),
			// the Pit's victory display, and Interlude I: 1 more for each memory recovered
			// (free to spend at once: Elina Harper's setup, the very next step, says so)
			xp: g.invs.map(() => 0),
			spendable: g.invs.map(() => o.xp + pieces.length),
			memories: [...g.memories],
			removed: [...g.removedTokens],
			trauma: g.invs.map((i) => ({ physical: o.trauma[i.idx]?.physical ?? 0, mental: o.trauma[i.idx]?.mental ?? 0 })),
			notes: [],
			flags: ['the_pit_of_despair', 'puzzle_pieces', mark],
			step: 'the_vanishing_of_elina_harper',
		}
		setSaved(saveTicLog(log))
	}, [g, o, pieces.length])
	if (page >= 0)
		return (
			<div className="overlay fade-in" style={{ zIndex: 50 }}>
				<Parch title={pp?.name ?? 'Puzzle Pieces'} sub={`${pp?.header ?? 'Interlude I'} · ${page + 1} / ${pages.length}`} w={820}>
					<div className="story" style={{ whiteSpace: 'pre-line', maxHeight: 400, overflowY: 'auto' }}>{strip(pages[page])}</div>
					{page === pages.length - 1 && (
						<div style={{ marginTop: 12, textAlign: 'left', fontSize: 16 }}>
							<b>Campaign log</b>
							<div>
								{pieces.length
									? `The conspiracy deepens: each investigator records ${pieces.length} more experience under Unspent Experience (${o.xp + pieces.length} in all).`
									: `Unspent Experience: ${o.xp} each.`}
							</div>
							<div className="muted" style={{ color: '#5c4a2c' }}>
								Next: Scenario II, The Vanishing of Elina Harper — five weeks earlier. Spend your experience first if you like: Upgrade decks.
							</div>
						</div>
					)}
					<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
						{page > 0 && (
							<button className="btn" onClick={() => setPage(page - 1)}>
								Back
							</button>
						)}
						{page < pages.length - 1 ? (
							<button className="btn glow" onClick={() => setPage(page + 1)}>
								Continue
							</button>
						) : (
							<>
								<button className="btn" onClick={onHome}>
									Title screen
								</button>
								{onUpgrade && saved && (
									<button className="btn" onClick={onUpgrade}>
										Upgrade decks
									</button>
								)}
								{onElina && saved && (
									<button className="btn glow" onClick={onElina}>
										Scenario II: The Vanishing of Elina Harper →
									</button>
								)}
							</>
						)}
					</div>
				</Parch>
			</div>
		)
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={res?.title ?? 'The End'} sub={GUIDE[g.scenario].name} w={820}>
				<div className="story">{strip(res?.text)}</div>
				<div style={{ marginTop: 14, textAlign: 'left', fontSize: 16 }}>
					<b>Campaign log</b>
					<div>Experience earned: {o.xp} (recorded under Unspent Experience — the campaign guide says when to spend it).</div>
					{g.memories.length > 0 && <div>Memories recovered: {g.memories.join('; ')}.</div>}
					{g.removedTokens.length > 0 && <div>Removed from the chaos bag for the campaign: {g.removedTokens.map((t) => t.replace('_', ' ')).join(', ')}.</div>}
					{g.invs.map((i) => (
						<div key={i.idx}>
							{i.name}: {i.resigned ? 'escaped' : 'defeated'}
							{o.trauma[i.idx].physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
							{o.trauma[i.idx].mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
						</div>
					))}
					<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
						{saved ? 'Saved to your Innsmouth campaign log.' : 'Could not save the campaign log in this browser.'}
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					<button className="btn" onClick={onNew}>
						Play again
					</button>
					<button className="btn glow" onClick={() => setPage(0)}>
						Interlude I: Puzzle Pieces →
					</button>
				</div>
			</Parch>
		</div>
	)
}

/** The Vanishing of Elina Harper is over: the resolutions, the accusation, the campaign log — saved once. */
function ElinaEnd({ g, onHome, onNew, onDeep, onUpgrade }: { onUpgrade?: () => void; g: Game; onHome: () => void; onNew: () => void; onDeep?: () => void }) {
	const [syz, setSyz] = useState(false)
	if (syz) return <Syzygy onUpgrade={onUpgrade} g={g} onHome={onHome} onDeep={onDeep} />
	return <ElinaEndLog g={g} onHome={onHome} onNew={onNew} onSyzygy={() => setSyz(true)} />
}
function ElinaEndLog({ g, onHome, onNew, onSyzygy }: { g: Game; onHome: () => void; onNew: () => void; onSyzygy: () => void }) {
	const o = g.over!
	const e = g.elina!
	const guide = GUIDE[g.scenario]
	const chain = (o.chain ?? [o.resolution]).map((id) => guide.resolutions.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => !!r)
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const flags = (o.log ?? []).filter((l) => l.startsWith('#')).map((l) => l.slice(1))
	const [saved, setSaved] = useState<'yes' | 'no' | 'none'>('none')
	useEffect(() => {
		const log = loadTicLog()
		const mark = `elina:${g.seed}`
		if (!log) return void setSaved('none')
		if (log.flags.includes(mark)) return void setSaved('yes')
		const n = log.investigators.length
		const same = n === g.invs.length && g.invs.every((i, k) => log.investigators[k] === i.code)
		if (!same) return void setSaved('none')
		const next: TicLog = {
			...log,
			updated: Date.now(),
			decks: g.invs.map(deckCodes),
			xp: g.invs.map((_, k) => (log.xp[k] ?? 0) + o.xp),
			trauma: addTrauma({ trauma: log.trauma } as never, n, o.trauma),
			notes: [...log.notes, ...lines],
			flags: [...new Set([...log.flags, ...flags, 'the_vanishing_of_elina_harper', mark])],
			step: 'the_syzygy',
		}
		setSaved(saveTicLog(next) ? 'yes' : 'no')
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [g])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={chain.at(-1)?.title ?? 'The End'} sub={guide.name} w={860}>
				<div style={{ maxHeight: 330, overflowY: 'auto' }}>
					{chain.map((r) => (
						<div key={r.id} style={{ marginBottom: 10 }}>
							{chain.length > 1 && <b className="title" style={{ fontSize: 18 }}>{r.title}</b>}
							<div className="story" style={{ whiteSpace: 'pre-line' }}>{strip(r.text)}</div>
						</div>
					))}
				</div>
				<div style={{ marginTop: 12, textAlign: 'left', fontSize: 16 }}>
					<b>Campaign log</b>
					{e.accused ? (
						<div>
							You accused {card(e.accused.suspect).name}, at {card(e.accused.hideout).name}: {['wrong on both counts', 'half right', 'right on both counts'][e.accused.correct]}. The kidnapper was {card(e.kidnapper).name}, at {card(e.hideout).name}.
						</div>
					) : (
						<div>No accusation was made. The kidnapper was {card(e.kidnapper).name}, at {card(e.hideout).name}.</div>
					)}
					{lines.filter((l) => !/^You accused|^The kidnapper was/.test(l)).map((l) => (
						<div key={l}>{l}</div>
					))}
					<div>Unspent Experience: +{o.xp} each (the victory display: {g.victory.map((c) => card(c).name).join(', ') || 'empty'}). Don’t spend it yet.</div>
					{g.invs.map((i) => (
						<div key={i.idx}>
							{i.name}: {i.defeated ? 'defeated' : i.resigned ? 'laid low' : 'stayed on the case'}
							{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
							{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
						</div>
					))}
					<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
						{saved === 'yes' ? 'Saved to your Innsmouth campaign log. ' : saved === 'no' ? 'Could not save the campaign log in this browser. ' : ''}
						Next in the campaign: Interlude II, The Syzygy, then Scenario III, In Too Deep.
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					{saved !== 'yes' && (
						<button className="btn" onClick={onNew}>
							Play again
						</button>
					)}
					<button className="btn" onClick={onHome}>
						Title screen
					</button>
					{saved === 'yes' && (
						<button className="btn glow" onClick={onSyzygy}>
							Interlude II: The Syzygy →
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}

/** Interlude II: The Syzygy — the story by the campaign log; Elina Harper may join a deck; experience becomes spendable. */
export function Syzygy({ g, onHome, onDeep, onUpgrade }: { onUpgrade?: () => void; g: Game | null; onHome: () => void; onDeep?: () => void }) {
	const log = loadTicLog()
	const [, again] = useState(0)
	const st = GUIDE.the_syzygy
	const ok = !!log?.flags.includes('mission_succeeded')
	const failed = !!log?.flags.includes('mission_failed')
	const pages: { text: string; elina?: boolean }[] = [
		{ text: st?.story.syzygy_1?.text ?? '' },
		...(failed ? [{ text: st?.story.syzygy_2?.text ?? '' }] : ok ? [{ text: st?.story.syzygy_3?.text ?? '', elina: true }] : []),
		{ text: st?.story.syzygy_4?.text ?? '' },
	].filter((x) => x.text)
	const [page, setPage] = useState(0)
	const [who, setWho] = useState<number | null>(null)
	const [done, setDone] = useState(!!log?.flags.includes('the_syzygy'))
	const names = (log?.investigators ?? []).map((c) => card(c)?.name ?? c)
	const finish = () => {
		const l = loadTicLog()
		if (!l || l.flags.includes('the_syzygy')) return setDone(true)
		const story = l.investigators.map((_, k) => [...(l.story?.[k] ?? [])])
		if (ok && who != null && who >= 0) story[who].push('07083')
		const next: TicLog = {
			...l,
			updated: Date.now(),
			story,
			// "Each investigator may now spend the experience recorded under Unspent Experience"
			spendable: l.investigators.map((_, k) => (l.spendable?.[k] ?? 0) + (l.xp[k] ?? 0)),
			xp: l.investigators.map(() => 0),
			notes: [...l.notes, ...(ok && who != null && who >= 0 ? [`${names[who]} added Elina Harper to their deck.`] : [])],
			flags: [...l.flags, 'the_syzygy'],
			step: 'in_too_deep',
		}
		saveTicLog(next)
		setDone(true)
	}
	const last = page === pages.length - 1
	const cur = pages[page]
	void g
	if (!done && needsReinforcements(log).length) return <TicReinforce onBack={onHome} onStart={() => again((x) => x + 1)} />
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={st?.name ?? 'The Syzygy'} sub={`${st?.header ?? 'Interlude II'} · ${page + 1} / ${pages.length}`} w={840}>
				<div className="story" style={{ whiteSpace: 'pre-line', maxHeight: 340, overflowY: 'auto' }}>{strip(cur?.text)}</div>
				{cur?.elina && !done && (
					<div style={{ marginTop: 10 }}>
						<b>Any one investigator may add the Elina Harper story asset to their deck</b> <span className="muted">(it doesn’t count against deck size)</span>
						<div style={{ display: 'flex', gap: 10, justifyContent: 'center', alignItems: 'flex-end', marginTop: 8, flexWrap: 'wrap' }}>
							{(log?.investigators ?? []).map((c, k) => (
								<div key={c} onClick={() => setWho(k)} style={{ cursor: 'pointer', textAlign: 'center', outline: who === k ? '3px solid #7a2a1a' : undefined, borderRadius: 6, padding: 2 }}>
									<CardView code={c} w={92} onClick={() => setWho(k)} />
									<div style={{ fontSize: 13 }}>{names[k]}</div>
								</div>
							))}
							<div onClick={() => setWho(-1)} style={{ cursor: 'pointer', textAlign: 'center', outline: who === -1 ? '3px solid #7a2a1a' : undefined, borderRadius: 6, padding: 2 }}>
								<CardView code="07083" w={92} onClick={() => setWho(-1)} />
								<div style={{ fontSize: 13 }}>No one</div>
							</div>
						</div>
					</div>
				)}
				{last && (
					<div style={{ marginTop: 12, textAlign: 'left', fontSize: 16 }}>
						<b>Campaign log</b>
						<div>With a fragment of your memories returned, each investigator may now spend the experience recorded under Unspent Experience: {(log?.investigators ?? []).map((_, k) => `${names[k]} ${(log?.xp[k] ?? 0) + (log?.spendable?.[k] ?? 0) - (done ? log?.xp[k] ?? 0 : 0)}`).join(', ')}. Upgrade your decks before In Too Deep.</div>
					</div>
				)}
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					{page > 0 && (
						<button className="btn" onClick={() => setPage(page - 1)}>
							Back
						</button>
					)}
					{!last ? (
						<button className="btn glow" disabled={!!cur?.elina && !done && who == null} onClick={() => setPage(page + 1)}>
							Continue
						</button>
					) : !done ? (
						<button className="btn glow" disabled={!log} onClick={finish}>
							Record in the campaign log
						</button>
					) : (
						<>
							<button className="btn" onClick={onHome}>
								Title screen
							</button>
							{onUpgrade && (
								<button className="btn" onClick={onUpgrade}>
									Upgrade decks
								</button>
							)}
							{onDeep && (
								<button className="btn glow" onClick={onDeep}>
									Scenario III: In Too Deep →
								</button>
							)}
						</>
					)}
				</div>
			</Parch>
		</div>
	)
}

const isPit = (g: Game) => g.scenario === 'the_pit_of_despair'
/** The Pit of Despair: the dark closing in, water light moving on the rock, drips falling from the roof of the cave. */
function SeaCave() {
	return (
		<div className="sea-cave" aria-hidden>
			<div className="glimmer" />
			<div className="glimmer g2" />
			{[14, 31, 47, 66, 83].map((x, k) => (
				<span key={x} className="drop" style={{ left: `${x}%`, animationDuration: `${5.5 + ((k * 7) % 5) * 1.3}s`, animationDelay: `${-k * 2.3}s` }} />
			))}
		</div>
	)
}

/** The Pit of Despair: keys held, flashbacks read, the Amalgam in the depths (tap / hold: the scenario reference card). */
function PitMarker({ g, left, onTap }: { g: Game; left: number; onTap: () => void }) {
	const press = usePress(onTap, onTap)
	const keys = g.invs.reduce((n, i) => n + i.keys.length, 0)
	return (
		<div className="frame harper-marker" style={{ left, top: 6, width: 176, height: 50, padding: '3px 8px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="Keys held · flashbacks I–IV read · whether The Amalgam is in the depths, and the keys it took. Tap: the scenario reference card">
			<div className="title" style={{ color: '#9fd0d8', fontSize: 15, whiteSpace: 'nowrap' }}>
				≈ The Depths
			</div>
			<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
				⚷{keys} · ✦{g.flashbacks.length}/4
				{g.depths ? <span style={{ color: '#e0a070' }}> · Amalgam lurks {g.depths.keys.map((k) => <KeyDot key={k} k={k} size={12} />)}</span> : null}
			</div>
		</div>
	)
}

/** In Too Deep: the sea climbing up the edge of the screen as the agenda advances. */
function FloodTide({ stage }: { stage: number }) {
	return (
		<div className={'flood-tide s' + stage} aria-hidden>
			<div className="wave" />
			<div className="wave w2" />
		</div>
	)
}

/** In Too Deep: barriers left, keys held, flashbacks read (tap / hold: the scenario reference card). */
function DeepMarker({ g, left, onTap }: { g: Game; left: number; onTap: () => void }) {
	const press = usePress(onTap, onTap)
	const d = g.deep!
	const bars = Object.values(d.barriers).reduce((a, b) => a + b, 0)
	const keys = g.invs.reduce((n, i) => n + i.keys.length, 0)
	return (
		<div className="frame harper-marker" style={{ left, top: 6, width: 176, height: 50, padding: '3px 8px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="Barriers · keys held · flashbacks read. Tap: the scenario reference card">
			<div className="title" style={{ color: '#bfe0ee', fontSize: 15, whiteSpace: 'nowrap' }}>
				≈ The Rising Tide
			</div>
			<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
				<span style={{ color: '#c9a35b' }}>▤</span>{bars} · ⚷{keys} · ✦{d.flashbacks.length}/4
				{d.furtive ? <span style={{ color: '#e0a070' }}> · no parley</span> : null}
			</div>
		</div>
	)
}

/** In Too Deep is over: the resolution, the campaign log (memories, tokens, story assets) — saved once. */
function DeepEnd({ g, onHome, onNew, onReef }: { g: Game; onHome: () => void; onNew: () => void; onReef?: () => void }) {
	const o = g.over!
	const d = g.deep!
	const guide = GUIDE[g.scenario]
	const chain = (o.chain ?? [o.resolution]).map((id) => guide.resolutions.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => !!r)
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const flags = (o.log ?? []).filter((l) => l.startsWith('#')).map((l) => l.slice(1))
	// In Too Deep's own flashbacks (V–VIII), not the ones brought along from The Pit
	const newMem = d.memories.filter((m) => MEMORIES.slice(4, 8).includes(m))
	const [saved, setSaved] = useState<'yes' | 'no' | 'none'>('none')
	useEffect(() => {
		const log = loadTicLog()
		const mark = `deep:${g.seed}`
		if (!log) return
		if (log.flags.includes(mark)) return void setSaved('yes')
		const n = log.investigators.length
		if (n !== g.invs.length || !g.invs.every((i, k) => log.investigators[k] === i.code)) return
		const story = log.investigators.map((_, k) => [...(log.story?.[k] ?? [])])
		for (const a of d.adds) story[a.inv]?.push(a.code)
		const next: TicLog = {
			...log,
			updated: Date.now(),
			decks: g.invs.map(deckCodes),
			xp: g.invs.map((_, k) => (log.xp[k] ?? 0) + o.xp),
			memories: [...new Set([...log.memories, ...d.memories])],
			removed: [...log.removed, ...d.removed],
			added: [...(log.added ?? []), ...d.added],
			story,
			trauma: addTrauma({ trauma: log.trauma } as never, n, o.trauma),
			notes: [...log.notes, ...lines],
			flags: [...new Set([...log.flags, ...flags, 'in_too_deep', mark])],
			step: 'devil_reef',
		}
		setSaved(saveTicLog(next) ? 'yes' : 'no')
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [g])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={chain.at(-1)?.title ?? 'The End'} sub={guide.name} w={860}>
				<div style={{ maxHeight: 330, overflowY: 'auto' }}>
					{chain.map((r) => (
						<div key={r.id} style={{ marginBottom: 10 }}>
							{chain.length > 1 && <b className="title" style={{ fontSize: 18 }}>{r.title}</b>}
							<div className="story" style={{ whiteSpace: 'pre-line' }}>{strip(r.text)}</div>
						</div>
					))}
				</div>
				<div style={{ marginTop: 12, textAlign: 'left', fontSize: 16 }}>
					<b>Campaign log</b>
					{lines.map((l) => (
						<div key={l}>{l}</div>
					))}
					{newMem.length > 0 && <div>Memories recovered: {newMem.join('; ')}.</div>}
					{d.added.length > 0 && <div>Added to the chaos bag for the campaign: {d.added.join(', ')}.</div>}
					{d.removed.length > 0 && <div>Removed from the chaos bag for the campaign: {d.removed.map((t) => t.replace('_', ' ')).join(', ')}.</div>}
					{d.adds.map((a) => (
						<div key={a.code}>{g.invs[a.inv].name} adds {card(a.code).name} to their deck.</div>
					))}
					<div>
						Unspent Experience: +{o.xp} each{o.bonusXp ? ` (2 for reaching the vehicles)` : ''} — don’t spend it yet.
					</div>
					{g.invs.map((i) => (
						<div key={i.idx}>
							{i.name}: {i.defeated ? 'defeated' : i.resigned ? 'escaped' : 'stayed'}
							{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
							{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
						</div>
					))}
					<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
						{saved === 'yes' ? 'Saved to your Innsmouth campaign log. ' : saved === 'no' ? 'Could not save the campaign log in this browser. ' : ''}
						Next in the campaign: Scenario IV, Devil Reef (three weeks earlier).
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					{saved !== 'yes' && (
						<button className="btn" onClick={onNew}>
							Play again
						</button>
					)}
					<button className="btn" onClick={onHome}>
						Title screen
					</button>
					{onReef && saved === 'yes' && (
						<button className="btn glow" onClick={onReef}>
							Scenario IV: Devil Reef →
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}

// ---------------------------------------------------------------- Devil Reef
/** Devil Reef: the open sea at the bottom of the screen, heaving harder as the tide comes in; a slow fog over the reef. */
function SeaSwell({ stage }: { stage: number }) {
	return (
		<>
			<div className="sea-mist" aria-hidden />
			<div className={'flood-tide reef s' + (stage + 1)} aria-hidden>
				<div className="wave" />
				<div className="wave w2" />
				<div className="wave w3" />
			</div>
		</>
	)
}

/** Devil Reef: keys held, the story assets found, what's next to the agenda (tap / hold: the scenario reference card). */
function ReefMarker({ g, left, onTap }: { g: Game; left: number; onTap: () => void }) {
	const press = usePress(onTap, onTap)
	const r = g.reef!
	const keys = g.invs.filter((i) => !i.defeated && !i.resigned).reduce((n, i) => n + i.keys.length, 0)
	return (
		<div className="frame harper-marker" style={{ left, top: 6, width: 176, height: 50, padding: '3px 8px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="Keys held (the skull counts them) · Flashbacks IX–XI read · Aquatic Ambush / Malfunction in play. Tap: the scenario reference card">
			<div className="title" style={{ color: '#a8dcd4', fontSize: 15, whiteSpace: 'nowrap' }}>
				≋ Devil Reef
			</div>
			<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
				⚷{keys} · ✦{r.relics.length}/3
				{r.ambush ? <span style={{ color: '#e0a070' }}> · ambush</span> : null}
				{r.malfunction ? <span style={{ color: '#e0a070' }}> · engine dead</span> : null}
				{!r.vessel ? <span style={{ color: '#e0a070' }}> · the boat is gone</span> : null}
			</div>
		</div>
	)
}

/** The Fishing Vessel at its location, with whoever is in it (tap: enter / leave / sail; hold: read it). */
function VesselChip({ g, w, onTap, hot }: { g: Game; w: number; onTap: () => void; hot?: boolean }) {
	const press = usePress(onTap, () => openZoom(REEF.vessel))
	const r = g.reef!
	const crew = g.invs.filter((i) => r.aboard.includes(i.idx) && !i.defeated && !i.resigned)
	return (
		<div {...press} className={'vessel' + (r.malfunction ? ' broken' : '')} style={{ position: 'relative', cursor: 'pointer', width: w }} title={`Fishing Vessel${crew.length ? ': ' + crew.map((i) => i.name).join(', ') + ' aboard' : ' (empty)'}${r.malfunction ? ' — Malfunction: it cannot sail' : ''}`}>
			<Art code={REEF.vessel} crop={CROP.asset} style={{ width: w, height: w * 0.62, borderRadius: '4px 4px 40% 40%', border: `2px solid ${r.malfunction ? '#c86' : '#8fd0e0'}`, boxShadow: hot ? '0 0 14px #9fe4f0' : '0 2px 6px #000' }} />
			<div style={{ position: 'absolute', left: 0, right: 0, bottom: -9, display: 'flex', justifyContent: 'center', gap: 1 }}>
				{crew.map((i) => (
					<Art key={i.idx} code={i.code} crop={CROP.portrait} style={{ width: 18, height: 18, borderRadius: '50%', border: `1.5px solid ${i.idx === g.active ? '#e8cf8f' : '#8fd0e0'}`, boxShadow: '0 1px 4px #000' }} />
				))}
			</div>
			{r.malfunction > 0 && <div className="vessel-broken">⚙✕</div>}
		</div>
	)
}

/** A story asset found in the reef, next to the key it follows. */
/** Interlude III: Beneath the Waves — a story window for each key Devil Reef kept (+2 XP each, its token, its relic at
 * the lighthouse), else the no-keys story; the outro; Elina Harper back; all experience becomes spendable. */
export function Beneath({ onHome, onGear, onUpgrade }: { onUpgrade?: () => void; onHome: () => void; onGear?: () => void }) {
	const log = loadTicLog()
	const [, again] = useState(0)
	const st = GUIDE.beneath_the_waves
	const flags = log?.flags ?? []
	const pages = beneathPages(flags)
	const keys = keysKept(flags)
	const [page, setPage] = useState(0)
	const [done, setDone] = useState(flags.includes('beneath_the_waves'))
	const [drop, setDrop] = useState<number[]>([])
	const names = (log?.investigators ?? []).map((c) => card(c)?.name ?? c)
	const elina = log ? elinaHolders(log) : []
	const finish = () => {
		const l = loadTicLog()
		if (!l) return
		saveTicLog({ ...beneathApply(l, names, drop), updated: Date.now() })
		setDone(true)
	}
	const cur = pages[page]
	const last = page === pages.length - 1
	const now = loadTicLog()
	const spend = (log?.investigators ?? []).map((_, k) => (done ? now?.spendable?.[k] ?? 0 : (log?.spendable?.[k] ?? 0) + (log?.xp[k] ?? 0) + keys.length * KEY_XP))
	if (!done && needsReinforcements(log).length) return <TicReinforce onBack={onHome} onStart={() => again((x) => x + 1)} />
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={cur?.key ? `The ${cur.key[0].toUpperCase()}${cur.key.slice(1)} Key` : st?.name ?? 'Beneath the Waves'} sub={`${st?.header ?? 'Interlude III'}${cur?.key ? ' · Beneath the Waves' : ''} · ${page + 1} / ${pages.length}`} w={860}>
				{cur?.key && (
					<div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
						<KeyDot k={cur.key} size={30} />
					</div>
				)}
				<div className="story" style={{ whiteSpace: 'pre-line', maxHeight: cur?.key ? 250 : 330, overflowY: 'auto' }}>{strip(st?.story[cur?.id ?? '']?.text)}</div>
				{cur?.key && (
					<div style={{ marginTop: 10, display: 'flex', gap: 14, alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>
						<ChaosToken t={KEY_REWARD[cur.key].token} size={44} />
						<div style={{ textAlign: 'left' }}>
							<div>The conspiracy deepens: every investigator records <b>+{KEY_XP} experience</b>.</div>
							<div>
								This token joins the chaos bag for the rest of the campaign. {KEY_REWARD[cur.key].relic[0].toUpperCase() + KEY_REWARD[cur.key].relic.slice(1)} was brought to the lighthouse.
							</div>
						</div>
					</div>
				)}
				{last && (
					<div style={{ marginTop: 12, textAlign: 'left', fontSize: 16 }}>
						<b>Campaign log</b>
						<div>Thomas Dawson returns to the collection.</div>
						{elina.length > 0 && !done && (
							<div style={{ marginTop: 6 }}>
								Elina Harper may come back to the deck of whoever earned her (tap to leave her out):
								<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 6 }}>
									{elina.map((k) => (
										<div key={k} onClick={() => setDrop(drop.includes(k) ? drop.filter((x) => x !== k) : [...drop, k])} style={{ cursor: 'pointer', textAlign: 'center', opacity: drop.includes(k) ? 0.4 : 1, outline: drop.includes(k) ? undefined : '3px solid #7a2a1a', borderRadius: 6, padding: 2 }}>
											<CardView code="07083" w={78} onClick={() => setDrop(drop.includes(k) ? drop.filter((x) => x !== k) : [...drop, k])} />
											<div style={{ fontSize: 13 }}>{drop.includes(k) ? `Left out (${names[k]})` : `Back with ${names[k]}`}</div>
										</div>
									))}
								</div>
							</div>
						)}
						<div>
							{keys.length ? `Keys kept: ${keys.join(', ')} — ${keys.map((k) => KEY_REWARD[k].token.replace('_', ' ')).join(', ')} added to the bag. ` : 'No keys were kept. '}
							With a fragment of your memories returned, each investigator may now spend their experience: {names.map((n, k) => `${n} ${spend[k]}`).join(', ')}. Upgrade your decks before Horror in High Gear.
						</div>
						{done && <div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>Saved to your Innsmouth campaign log. Next: Scenario V, Horror in High Gear.</div>}
					</div>
				)}
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					{page > 0 && (
						<button className="btn" onClick={() => setPage(page - 1)}>
							Back
						</button>
					)}
					{!last ? (
						<button className="btn glow" onClick={() => setPage(page + 1)}>
							Continue
						</button>
					) : !done ? (
						<button className="btn glow" disabled={!log} onClick={finish}>
							Record in the campaign log
						</button>
					) : (
						<>
							<button className={onGear ? 'btn' : 'btn glow'} onClick={onHome}>
								Title screen
							</button>
							{onUpgrade && (
								<button className="btn" onClick={onUpgrade}>
									Upgrade decks
								</button>
							)}
							{onGear && (
								<button className="btn glow" onClick={onGear}>
									Scenario V: Horror in High Gear →
								</button>
							)}
						</>
					)}
				</div>
			</Parch>
		</div>
	)
}

function RelicChip({ code, k }: { code: string; k: string }) {
	const press = usePress(() => openZoom(code), () => openZoom(code))
	return (
		<div {...press} style={{ cursor: 'pointer' }} title={`${card(code).name} (follows the ${k} key)`}>
			<Art code={code} crop={CROP.asset} style={{ width: 26, height: 22, borderRadius: 3, border: '1.5px solid #b9a3ff' }} />
		</div>
	)
}

/** Devil Reef is over: the resolution, the campaign log (the Terror, the tide, where the three keys are) — saved once. */
function ReefEnd({ g, onHome, onNew, onGear, onUpgrade }: { onUpgrade?: () => void; g: Game; onHome: () => void; onNew: () => void; onGear?: () => void }) {
	const [btw, setBtw] = useState(false)
	if (btw) return <Beneath onUpgrade={onUpgrade} onHome={onHome} onGear={onGear} />
	return <ReefEndLog g={g} onHome={onHome} onNew={onNew} onBeneath={() => setBtw(true)} />
}
function ReefEndLog({ g, onHome, onNew, onBeneath }: { g: Game; onHome: () => void; onNew: () => void; onBeneath: () => void }) {
	const o = g.over!
	const r = g.reef!
	const guide = GUIDE[g.scenario]
	const chain = (o.chain ?? [o.resolution]).map((id) => guide.resolutions.find((x) => x.id === id)).filter((x): x is NonNullable<typeof x> => !!x)
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const flags = (o.log ?? []).filter((l) => l.startsWith('#')).map((l) => l.slice(1))
	const newMem = r.memories.filter((m) => m.startsWith('discovery of'))
	const [saved, setSaved] = useState<'yes' | 'no' | 'none'>('none')
	useEffect(() => {
		const log = loadTicLog()
		const mark = `reef:${g.seed}`
		if (!log) return
		if (log.flags.includes(mark)) return void setSaved('yes')
		const n = log.investigators.length
		if (n !== g.invs.length || !g.invs.every((i, k) => log.investigators[k] === i.code)) return
		const next: TicLog = {
			...log,
			updated: Date.now(),
			decks: g.invs.map(deckCodes),
			xp: g.invs.map((_, k) => (log.xp[k] ?? 0) + o.xp),
			memories: [...new Set([...log.memories, ...r.memories])],
			trauma: addTrauma({ trauma: log.trauma } as never, n, o.trauma),
			notes: [...log.notes, ...lines],
			flags: [...new Set([...log.flags, ...flags, 'devil_reef', mark])],
			step: 'beneath_the_waves',
		}
		setSaved(saveTicLog(next) ? 'yes' : 'no')
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [g])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={chain.at(-1)?.title ?? 'The End'} sub={guide.name} w={860}>
				<div style={{ maxHeight: 300, overflowY: 'auto' }}>
					{chain.map((x) => (
						<div key={x.id} style={{ marginBottom: 10 }}>
							{chain.length > 1 && <b className="title" style={{ fontSize: 18 }}>{x.title}</b>}
							<div className="story" style={{ whiteSpace: 'pre-line' }}>{strip(x.text) || x.description}</div>
						</div>
					))}
				</div>
				<div style={{ marginTop: 12, textAlign: 'left', fontSize: 16 }}>
					<b>Campaign log</b>
					{lines.map((l) => (
						<div key={l}>{l}</div>
					))}
					{newMem.length > 0 && <div>Memories recovered: {newMem.join('; ')}.</div>}
					<div>Unspent Experience: +{o.xp} each (the victory display) — don’t spend it yet.</div>
					{g.invs.map((i) => (
						<div key={i.idx}>
							{i.name}: {i.defeated ? 'defeated' : i.resigned ? 'sailed back to Innsmouth' : 'still on the reef'}
							{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
							{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
						</div>
					))}
					<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
						{saved === 'yes' ? 'Saved to your Innsmouth campaign log. ' : saved === 'no' ? 'Could not save the campaign log in this browser. ' : ''}
						The keys stay where they are: Interlude III, Beneath the Waves, reads them.
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					{saved !== 'yes' && (
						<button className="btn" onClick={onNew}>
							Play again
						</button>
					)}
					<button className={saved === 'yes' ? 'btn' : 'btn glow'} onClick={onHome}>
						Title screen
					</button>
					{saved === 'yes' && (
						<button className="btn glow" onClick={onBeneath}>
							Interlude III: Beneath the Waves →
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}

// ---------------------------------------------------------------- Horror in High Gear
/** The Old Innsmouth Road under the tiles: each column runs into one stretch of road before the next column, so that
 * "every location connects to the whole column behind and ahead" never needs lines that cross. */
function Road({ g, pos, W, H, up }: { g: Game; pos: (l: Location) => { left: number; top: number }; W: number; H: number; up: boolean }) {
	const mid = (l: Location) => ({ x: pos(l).left + W / 2, y: pos(l).top + H / 2 })
	const cols = [...new Set(g.locs.map((l) => l.x))].sort((a, b) => a - b)
	const paths: string[] = []
	for (const x of cols) {
		const a = g.locs.filter((l) => l.x === x).map(mid)
		const b = g.locs.filter((l) => l.x === x + 1).map(mid)
		if (!b.length) continue
		// where the lanes meet, halfway between the two columns, on the middle of the road
		const avg = (ps: { x: number; y: number }[], k: 'x' | 'y') => ps.reduce((n, p) => n + p[k], 0) / ps.length
		const hub = { x: (avg(a, 'x') + avg(b, 'x')) / 2, y: (avg(a, 'y') + avg(b, 'y')) / 2 }
		for (const p of [...a, ...b]) paths.push(up ? `M${p.x} ${p.y} Q${p.x} ${(p.y + 2 * hub.y) / 3} ${hub.x} ${hub.y}` : `M${p.x} ${p.y} Q${(p.x + 2 * hub.x) / 3} ${p.y} ${hub.x} ${hub.y}`)
	}
	return (
		<g fill="none" strokeLinecap="round">
			{paths.map((d, k) => <path key={'v' + k} d={d} stroke="#8c734755" strokeWidth={27} />)}
			{paths.map((d, k) => <path key={'r' + k} d={d} stroke="#25221f" strokeWidth={23} />)}
			{paths.map((d, k) => <path key={'l' + k} d={d} stroke="#d9c07a99" strokeWidth={2} strokeDasharray="8 9" />)}
		</g>
	)
}

/** The night outside the car: a moon, black trees rushing past (they stand still with every engine off), headlights
 * sweeping the road and, when someone is right behind you, another pair of lights in the mirror. */
function NightRoad({ g }: { g: Game }) {
	const rolling = g.gear!.cars.some((c) => c.running && c.crew.length > 0)
	const near = g.enemies.some((e) => hasTrait(e.code, 'vehicle') && g.invs.some((i) => !i.defeated && Math.abs((g.locs.find((l) => l.id === i.loc)?.x ?? 0) - (g.locs.find((l) => l.id === e.loc)?.x ?? 99)) <= 1))
	return (
		<div className={'night-road' + (rolling ? ' rolling' : '')} aria-hidden>
			<div className="moon" />
			<div className="trees far" />
			<div className="trees" />
			<div className="beam" />
			{near && <div className="pursuit-lights"><i /><i /></div>}
		</div>
	)
}

/** Horror in High Gear: the Road deck, the cars' engines (tap / hold: the scenario reference card). */
function GearMarker({ g, left, onTap }: { g: Game; left: number; onTap: () => void }) {
	const press = usePress(onTap, onTap)
	const r = g.gear!
	const late = r.road.length <= 6
	return (
		<div className="frame harper-marker" style={{ left, top: 6, width: 190, height: 50, padding: '3px 8px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="Locations left in the Road deck (6 or fewer: the skull is worse) · each car: running ▶, stopped ■, malfunction ⚙. Tap: the scenario reference card">
			<div className="title" style={{ color: '#f0d890', fontSize: 15, whiteSpace: 'nowrap' }}>
				⇢ Road deck <span style={{ color: late ? '#ff9a70' : undefined }}>{r.road.length}</span>
				{r.fog ? <span style={{ color: '#bcd', fontSize: 12 }}> · fog +{r.fog}</span> : null}
			</div>
			<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
				{r.cars.map((c, k) => (
					<span key={c.code}>
						{k ? ' · ' : ''}
						{carName(c).split(' ')[0]} <span style={{ color: c.malfunction ? '#e0a070' : c.running ? '#9fd88a' : '#e07a6a' }}>{c.malfunction ? '⚙' : ''}{c.running ? '▶' : '■'}</span>
					</span>
				))}
				{!r.cars.length && r.road.length < 12 && <span style={{ color: '#e0a070' }}>on foot</span>}
			</div>
		</div>
	)
}

/** A car on the road with whoever is in it, the driver first (tap: the car's card and what you can do; hold: read it). */
function CarChip({ g, c, w, onTap, hot }: { g: Game; c: Car; w: number; onTap: () => void; hot?: boolean }) {
	const press = usePress(onTap, () => openZoom(carCode(c)))
	const crew = [...c.crew].sort((a, b) => Number(b === c.driver) - Number(a === c.driver)).map((k) => g.invs[k])
	const face = Math.max(20, w * 0.4)
	return (
		<div {...press} className={'car-chip' + (c.running ? ' running' : '')} style={{ width: w }} title={`${carName(c)}: ${c.running ? 'running' : 'stopped'}${crew.length ? ` — ${crew.map((i) => i.name).join(', ')}` : ' (empty)'}${c.malfunction ? ' — Malfunction' : ''}${carStuck(g, c) ? ' — on the Long Way Around' : ''}`}>
			<Art code={carCode(c)} crop={CROP.asset} style={{ width: w, height: w * 0.62, borderRadius: 6, border: `2px solid ${c.malfunction ? '#d98' : c.running ? '#f0d078' : '#8a8a92'}`, boxShadow: hot ? '0 0 14px #ffe9a0' : '0 2px 6px #000', filter: c.running ? undefined : 'brightness(.7) saturate(.6)' }} />
			<div className="car-state" style={{ color: c.running ? '#bff09a' : '#ffb0a0' }}>{c.malfunction ? '⚙' : ''}{carStuck(g, c) ? '⏳' : c.running ? '▶' : '■'}</div>
			<div style={{ position: 'absolute', left: -4, right: -4, top: w * 0.62 - face * 0.4, display: 'flex', justifyContent: 'center', gap: 1 }}>
				{crew.map((i) => (
					<Art key={i.idx} code={i.code} crop={CROP.portrait} style={{ width: face, height: face, borderRadius: '50%', border: `2px solid ${i.idx === g.active ? '#e8cf8f' : '#9ad'}`, boxShadow: '0 1px 4px #000' }} />
				))}
			</div>
		</div>
	)
}

/** Horror in High Gear is over: the resolution, before or after sunrise, the experience (free to spend) — saved once. */
function GearEnd({ g, onHome, onNew, onLight, onUpgrade }: { onUpgrade?: () => void; g: Game; onHome: () => void; onNew: () => void; onLight?: () => void }) {
	const o = g.over!
	const guide = GUIDE[g.scenario]
	const res = guide.resolutions.find((x) => x.id === o.resolution)
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const flags = (o.log ?? []).filter((l) => l.startsWith('#')).map((l) => l.slice(1))
	const [saved, setSaved] = useState<'yes' | 'no' | 'none'>('none')
	useEffect(() => {
		const log = loadTicLog()
		if (!log) return
		if (log.flags.includes(`gear:${g.seed}`)) return void setSaved('yes')
		if (log.investigators.length !== g.invs.length || !g.invs.every((i, k) => log.investigators[k] === i.code)) return
		setSaved(saveTicLog({ ...gearApply(log, g, lines, flags, g.invs.map(deckCodes)), updated: Date.now() }) ? 'yes' : 'no')
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [g])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={res?.title ?? 'The End'} sub={guide.name} w={860}>
				<div className="story" style={{ whiteSpace: 'pre-line', maxHeight: 300, overflowY: 'auto' }}>{strip(res?.text)}</div>
				<div style={{ marginTop: 12, textAlign: 'left', fontSize: 16 }}>
					<b>Campaign log</b>
					{lines.map((l) => (
						<div key={l}>{l}</div>
					))}
					<div>
						Experience: +{o.xp} each (the victory display{g.victory.length ? `: ${[...new Set(g.victory)].map((c) => card(c).name + (g.victory.filter((x) => x === c).length > 1 ? ` ×${g.victory.filter((x) => x === c).length}` : '')).join(', ')}` : ''}). You may spend it now: Upgrade decks.
					</div>
					{g.invs.map((i) => (
						<div key={i.idx}>
							{i.name}: {i.defeated ? 'defeated' : 'reached Falcon Point'}
							{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
							{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
						</div>
					))}
					<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
						{saved === 'yes' ? 'Saved to your Innsmouth campaign log. ' : saved === 'no' ? 'Could not save the campaign log in this browser. ' : ''}
						Next in the campaign: Scenario VI, A Light in the Fog.
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					{saved !== 'yes' && (
						<button className="btn" onClick={onNew}>
							Play again
						</button>
					)}
					<button className={onLight && saved === 'yes' ? 'btn' : 'btn glow'} onClick={onHome}>
						Title screen
					</button>
					{onUpgrade && saved === 'yes' && (
						<button className="btn" onClick={onUpgrade}>
							Upgrade decks
						</button>
					)}
					{onLight && saved === 'yes' && (
						<button className="btn glow" onClick={onLight}>
							Scenario VI: A Light in the Fog →
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}

// ---------------------------------------------------------------- A Light in the Fog
/** Falcon Point: the lighthouse on its cliff, the beam swinging round over the fog, the sea at its foot. Once most of you
 * are under it, the light is gone and the water plays on the rock; once the cellar door has slammed, the lamp is dark. */
function FalconPoint({ g }: { g: Game }) {
	const lit = lampLit(g)
	const below = lightBelow(g) || !lit
	return (
		<div className={'falcon-point' + (below ? ' below' : '')} aria-hidden>
			<TownFog thick={0} />
			{lit && (
				<div className="tower">
					<svg viewBox="0 0 300 330" preserveAspectRatio="none">
						<path fill="#04080c" d="M8 330 L22 300 L30 286 L46 262 L60 238 L84 214 L118 208 L196 206 L236 214 L262 236 L282 270 L300 330Z" />
						<path fill="#070d13" d="M136 208 L143 78 L167 78 L174 208Z M137 70h36v9h-36z M143 48h24v22h-24z M140 48 L155 32 L170 48Z M153 20h4v14h-4z M88 214v-26l18-14 18 14v26z" />
						<path fill="#ffe9a8" d="M147 52h16v16h-16z" />
						<path fill="#e8a850" opacity=".7" d="M100 194h7v8h-7z M152 120h5v9h-5z M153 160h5v9h-5z" />
					</svg>
					<div className="lamp" />
					<div className="beam" />
				</div>
			)}
			<div className="caustics" />
			<div className={'flood-tide reef s' + g.agenda.stage}>
				<div className="wave" />
				<div className="wave w2" />
				<div className="wave w3" />
			</div>
		</div>
	)
}

/** A Light in the Fog: the lamp, the water, Oceiros Marsh and the keys on him, the captives behind bars (tap / hold: the
 * scenario reference card). */
function LightMarker({ g, left, onTap }: { g: Game; left: number; onTap: () => void }) {
	const press = usePress(onTap, onTap)
	const f = g.light!
	const o = g.enemies.find((e) => e.code === LIGHT.oceiros)
	const held = f.captured.filter((k) => !g.invs[k].defeated)
	const beaten = !o && g.victory.includes(LIGHT.oceiros)
	const wet = g.locs.filter((l) => l.flood > 0).length
	return (
		<div className="frame harper-marker light-marker" style={{ left, top: 6, width: 190, height: 50, padding: '3px 8px 3px 50px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="Oceiros Marsh: the keys on him, and Worth His Salt (+1 damage and horror each on his next attack) · flooded locations · captives in the Holding Cells. Tap: the scenario reference card">
			<Art code={LIGHT.oceiros} crop={[0.15, 0.62, 0.4, 0.286]} style={{ position: 'absolute', left: 6, top: 5, width: 38, height: 38, borderRadius: 5, border: `1.5px solid ${o ? '#e0a070' : '#5a6a70'}`, filter: o ? undefined : 'grayscale(1) brightness(.4)' }} />
			<div className="title" style={{ color: '#f0d890', fontSize: 15, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4 }}>
				Oceiros
				{o ? o.keys.map((k) => <KeyDot key={k} k={k} size={12} />) : <span className="muted" style={{ fontSize: 12 }}>{beaten ? 'beaten… for now' : 'unseen'}</span>}
				{f.salt.length ? <span style={{ color: '#ff9a70', fontSize: 12 }}>+{f.salt.length}✹</span> : null}
			</div>
			<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4 }}>
				<span style={{ color: wet ? '#8fd0e0' : undefined }}>≈{wet}</span>
				{held.length ? (
					<>
						<span style={{ color: '#e0a090' }}>· held</span>
						{held.map((k) => (
							<span key={k} className="held" title={`${g.invs[k].name} is in the Holding Cells`}>
								<Art code={g.invs[k].code} crop={CROP.portrait} style={{ width: 18, height: 18 }} />
							</span>
						))}
					</>
				) : (
					<span>· no captives</span>
				)}
			</div>
		</div>
	)
}

/** A Light in the Fog is over: the resolution, the log (diving suits, the map, the key), who takes each relic — saved
 * once, when the player confirms. Drowned (R3): play it again, or accept the end of the campaign. */
function LightEnd({ g, onHome, onNew, onLair }: { g: Game; onHome: () => void; onNew: () => void; onLair?: () => void }) {
	const o = g.over!
	const lost = o.resolution === 'R3'
	const guide = GUIDE[g.scenario]
	const chain = (o.chain ?? [o.resolution]).map((id) => guide.resolutions.find((x) => x.id === id)).filter((x): x is NonNullable<typeof x> => !!x)
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const newMem = g.light!.flashbacks.map((f) => (f === 'xii' ? 'a conversation with Mr. Moore' : 'the lifecycle of a “Deep One”'))
	const [relics, setRelics] = useState(o.adds ?? [])
	const mine = (() => {
		const log = loadTicLog()
		if (!log || log.investigators.length !== g.invs.length || !g.invs.every((i, k) => log.investigators[k] === i.code)) return null
		return log
	})()
	const [saved, setSaved] = useState<'yes' | 'no' | 'none'>(() => (mine?.flags.includes(`light:${g.seed}`) ? 'yes' : 'none'))
	const canSave = !!mine && mine.step === 'a_light_in_the_fog' && saved !== 'yes'
	const record = () => mine && setSaved(saveTicLog({ ...lightApply(mine, g, g.invs.map(deckCodes), relics.filter((r) => r.inv >= 0)), updated: Date.now() }) ? 'yes' : 'no')
	// nothing to decide: record it at once
	useEffect(() => {
		if (canSave && !lost && !relics.length) record()
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [g])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={chain.at(-1)?.title ?? 'The End'} sub={guide.name} w={860}>
				<div style={{ maxHeight: 260, overflowY: 'auto' }}>
					{chain.map((x) => (
						<div key={x.id} className="story" style={{ whiteSpace: 'pre-line', marginBottom: 8 }}>{strip(x.text) || `${x.title}. ${x.description ?? ''}`}</div>
					))}
				</div>
				<div style={{ marginTop: 12, textAlign: 'left', fontSize: 16 }}>
					<b>Campaign log</b>
					{lines.map((l) => (
						<div key={l}>{l}</div>
					))}
					{!lost && newMem.length > 0 && <div>Memories recovered: {newMem.join('; ')}.</div>}
					{!lost && <div>Unspent Experience: +{o.xp} each (the victory display) — don’t spend it yet.</div>}
					{!lost && g.invs.map((i) => (
						<div key={i.idx}>
							{i.name}: {i.defeated ? 'defeated' : g.light!.out.find((x) => x.inv === i.idx)?.moon ? 'escaped through the Moon Room' : 'fled into the woods'}
							{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
							{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
						</div>
					))}
					{!lost && relics.length > 0 && (
						<div style={{ marginTop: 8 }}>
							{saved === 'yes' ? 'The relics:' : `Each relic you found may join a deck${g.invs.length > 1 ? ' (tap a relic to pass it on, or to leave it)' : ' (tap a relic to leave it or take it)'}:`}
							<div style={{ display: 'flex', gap: 14, justifyContent: 'center', marginTop: 6 }}>
								{relics.map((r) => (
									<div key={r.code} style={{ cursor: canSave ? 'pointer' : 'default', textAlign: 'center', opacity: r.inv < 0 ? 0.45 : 1 }} onClick={() => canSave && setRelics(relics.map((x) => (x === r ? { ...x, inv: x.inv + 1 >= g.invs.length ? -1 : x.inv + 1 } : x)))}>
										<CardView code={r.code} w={78} zoom={false} />
										<div style={{ fontSize: 13 }}>{r.inv < 0 ? 'Left behind' : g.invs[r.inv].name}</div>
									</div>
								))}
							</div>
						</div>
					)}
					<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
						{saved === 'yes' ? 'Saved to your Innsmouth campaign log. ' : saved === 'no' ? 'Could not save the campaign log in this browser. ' : ''}
						{lost ? (saved === 'yes' ? 'The Innsmouth Conspiracy ends here.' : 'Play it again, or accept the end of the campaign.') : 'Next in the campaign: Scenario VII, The Lair of Dagon.'}
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					{saved !== 'yes' && (
						<button className={lost ? 'btn glow' : 'btn'} onClick={onNew}>
							Play again
						</button>
					)}
					{canSave && (lost || relics.length > 0) && (
						<button className={lost ? 'btn' : 'btn glow'} onClick={record}>
							{lost ? 'The campaign is lost' : 'Record in the campaign log'}
						</button>
					)}
					<button className={canSave || (onLair && saved === 'yes' && !lost) ? 'btn' : 'btn glow'} onClick={onHome}>
						Title screen
					</button>
					{onLair && saved === 'yes' && !lost && (
						<button className="btn glow" onClick={onLair}>
							Scenario VII: The Lair of Dagon →
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}

export type { Skill }

// ---------------------------------------------------------------- Traces to Nowhere
const SEAL_SYM: Record<string, string> = { a: 'cultist', b: 'tablet', c: 'skull' }
/** Is the culprit back at an Arkham location? */
function tracesCulpritHome(g: Game) {
	const t = g.traces
	const e = t?.culprit ? g.enemies.find((x) => x.code === CULPRITS[t.culprit!].enemy) : undefined
	return !!e && !isOtherworld(g.locs.find((l) => l.id === e.loc)?.code ?? 'x') && !!e.loc
}
/** The Abducted marker: cards facedown beneath the scenario reference card, the Leads deck, the sealed tokens. */
function TracesMarker({ g, left, onTap }: { g: Game; left: number; onTap: () => void }) {
	const press = usePress(onTap, () => openZoom(TRACES.scenario, hardRef(g)))
	const t = g.traces!
	return (
		<div className="frame traces-marker" style={{ left, top: 6, width: 190, height: 50, padding: '3px 8px', lineHeight: 1.12, cursor: 'pointer' }} {...press} title="Tap: the abducted cards · hold: the scenario reference card">
			<div className="title" style={{ color: '#e6c27a', fontSize: 15, whiteSpace: 'nowrap' }}>
				✋ Abducted {abductedAll(g).length}
				{t.attached.length ? <span style={{ color: '#c9a3ff', fontSize: 12 }}> · {t.attached.length} attached</span> : null}
			</div>
			<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4 }}>
				Leads {t.leads.length} · sealed {t.sealed.length ? t.sealed.map((x, k) => <ChaosToken key={k} t={x} size={16} />) : '—'}
			</div>
		</div>
	)
}
/** A Witness or Suspect on the map: tap to parley (when you can), hold to read; the codex letter in the corner. */
function TracesChip({ g, code, w, onTap, hot }: { g: Game; code: string; w: number; onTap: () => void; hot?: boolean }) {
	const press = usePress(onTap, () => openZoom(code))
	const x = TRACES_CODEX[code]
	const st = g.traces!.story.find((s) => s.code === code)
	return (
		<div {...press} className="resident" style={{ position: 'relative', cursor: 'pointer' }} title={`${card(code).name}${x ? ` · codex ${x.toUpperCase()}` : ''}`}>
			<Art code={code} crop={CROP.asset} style={{ width: w, height: w * 0.8, borderRadius: '50% 50% 6px 6px', border: `2px solid ${TRACES_WITNESSES.includes(code) ? '#b9a3ff' : '#e6c27a'}`, boxShadow: hot ? '0 0 14px #f5e2a8' : '0 2px 6px #000' }} />
			{x && (
				<div className="codex-letter" title={`Codex ${x.toUpperCase()}${SEAL_SYM[x] ? ` — seals a ${SEAL_SYM[x]}` : ''}`}>
					{x.toUpperCase()}
				</div>
			)}
			{st && (st.d > 0 || st.h > 0) && <div className="story-hurt">{st.d ? `${st.d}♥` : ''}{st.h ? `${st.h}✺` : ''}</div>}
		</div>
	)
}
/** The facedown pile beneath the scenario reference card, the cards beneath the Otherworld, and the Shambler's. */
function AbductedPile({ g, close }: { g: Game; close: () => void }) {
	const t = g.traces!
	const piles: [string, number, string[]?][] = [
		['Beneath the scenario reference card', t.abducted.length, t.abducted.map((a) => a.code)],
		...Object.entries(t.beneath).filter(([id]) => g.locs.some((l) => l.id === id)).map(([id, p]) => [`Beneath ${card(g.locs.find((l) => l.id === id)!.code).name}`, p.length, p.map((a) => a.code)] as [string, number, string[]]),
		...(t.attached.length ? [['Attached to the Dimensional Shambler (no longer abducted)', t.attached.length] as [string, number]] : []),
	]
	const mine = (who: number) => abductedAll(g).filter((a) => a.owner === who).length
	return (
		<div className="overlay" data-back onClick={close}>
			<div className="frame pop" style={{ position: 'relative', padding: 18, width: 760 }} onClick={(e) => e.stopPropagation()}>
				<div className="title gold" style={{ fontSize: 22 }}>Something abducts…</div>
				<div className="muted" style={{ fontSize: 14, margin: '4px 0 10px' }}>
					Abducted cards lie out of play, but you may look at them at any time (tap one to read it). In the Otherworld they can be pulled from Bone Pit to The Portal and rescued there, at random: a story asset goes to the victory display, a player card to its owner's hand, an encounter card is resolved as if just drawn.
				</div>
				{piles.map(([label, n, codes]) => (
					<div key={label} style={{ margin: '8px 0' }}>
						<div style={{ fontSize: 15 }}>{label}: {n}</div>
						<div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', minHeight: 30 }}>
							{codes
								? codes.map((c, k) => (
										<span key={k} onClick={() => openZoom(c)} title={card(c).name} style={{ cursor: 'pointer' }}>
											<Art code={c} crop={PCARDS[c] ? CROP.asset : ENC[c]?.type === 'treachery' ? CROP.treachery : CROP.enemy} style={{ width: 74, height: 56, borderRadius: 4, border: '1px solid #8a6a3a' }} />
										</span>
									))
								: Array.from({ length: Math.min(n, 24) }, (_, k) => <span key={k} className="abducted-back" />)}
						</div>
					</div>
				))}
				<div style={{ fontSize: 14, marginTop: 8 }}>
					{g.invs.map((i) => `${i.name}: ${mine(i.idx)} of yours`).join(' · ')}
					{t.lost.length ? ` · ${t.lost.length} lost to the void for good` : ''}
				</div>
				<div style={{ fontSize: 14, marginTop: 6 }}>
					Sealed on the scenario reference card: {t.sealed.length ? t.sealed.map((x) => x.replace('_', ' ')).join(', ') : 'nothing yet'} · Leads deck: {t.leads.length}
				</div>
				<button className="btn" style={{ marginTop: 12 }} onClick={close}>
					Close
				</button>
			</div>
		</div>
	)
}
/** Beyond the Black Door: a violet, ozone-heavy haze over the table. */
function Ozone() {
	return (
		<div className="ozone" aria-hidden>
			<div className="swirl" />
			<div className="swirl s2" />
		</div>
	)
}
/** Traces to Nowhere is over: the resolutions (then R5), the victory display, XP and the bonus XP handed out by tapping
 * the investigators (an even split to start), Aziza Steer's reward — saved once. */
function TracesEnd({ g, onHome, onNew }: { g: Game; onHome: () => void; onNew: () => void }) {
	const o = g.over!
	const guide = GUIDE[g.scenario]
	const chain = (o.chain ?? [o.resolution]).map((id) => guide.resolutions.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => !!r)
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const flags = (o.log ?? []).filter((l) => l.startsWith('#')).map((l) => l.slice(1))
	const pool = o.bonusPool ?? 0
	const n = g.invs.length
	const [bonus, setBonus] = useState<number[]>(() => g.invs.map((_, k) => Math.floor(pool / n) + (k < pool % n ? 1 : 0)))
	const aziza = flags.includes('aziza_reward')
	const victory = g.victory.filter((c) => ENC[c]?.victory || PCARDS[c]?.story)
	// tap an investigator: they take 1 bonus XP from the one holding the most (others keep theirs)
	const give = (k: number) =>
		setBonus((b) => {
			if (!pool) return b
			const from = b.map((v, j) => [v, j] as const).filter(([v, j]) => j !== k && v > 0).sort((x, y) => y[0] - x[0])[0]
			if (!from) return b
			const next = [...b]
			next[from[1]]--
			next[k]++
			return next
		})
	useEffect(() => {
		saveTtnPlay({ seed: g.seed, resolution: o.resolution, investigators: g.invs.map((i) => i.code), xp: g.invs.map((_, k) => o.xp + (bonus[k] ?? 0)), flags, updated: Date.now() }, aziza ? TRACES.hardboiled : undefined)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [bonus])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={chain.at(-1)?.title ?? 'The End'} sub={guide.name} w={900}>
				<div style={{ maxHeight: 190, overflowY: 'auto' }}>
					{chain.map((r) => (
						<div key={r.id} style={{ marginBottom: 10 }}>
							{chain.length > 1 && <b className="title" style={{ fontSize: 18 }}>{r.title}</b>}
							<div className="story" style={{ whiteSpace: 'pre-line' }}>{strip(r.text)}</div>
						</div>
					))}
				</div>
				<div style={{ marginTop: 10, textAlign: 'left', fontSize: 16, maxHeight: 250, overflowY: 'auto' }}>
					{lines.map((l) => (
						<div key={l}>{l}</div>
					))}
					{victory.length > 0 && (
						<div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', margin: '6px 0' }}>
							<span>Victory display:</span>
							{victory.map((c, k) => (
								<span key={k} onClick={() => openZoom(c)} style={{ cursor: 'pointer' }}>
									<Art code={c} crop={PCARDS[c] ? CROP.asset : CROP.enemy} style={{ width: 46, height: 34, borderRadius: 3, border: '1px solid #8a6a3a' }} />
								</span>
							))}
						</div>
					)}
					<div>Experience: {o.xp} each (Victory X in the victory display).</div>
					{pool > 0 && (
						<>
							<div style={{ marginTop: 6 }}>
								Bonus experience: {pool} (1 for each story asset in the victory display). Tap an investigator to give them one more.
							</div>
							<div style={{ display: 'flex', gap: 12, marginTop: 6 }}>
								{g.invs.map((i, k) => (
									<div key={i.idx} onClick={() => give(k)} style={{ cursor: 'pointer', textAlign: 'center' }} title={`Give ${i.name} 1 bonus experience`}>
										<Art code={i.code} crop={CROP.portrait} style={{ width: 56, height: 56, borderRadius: '50%', border: '2px solid #8a6a3a' }} />
										<div style={{ fontSize: 14 }}>
											{i.name.split(' ')[0]} +{bonus[k]}
										</div>
									</div>
								))}
							</div>
						</>
					)}
					{aziza && (
						<div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8 }}>
							<span onClick={() => openZoom(TRACES.hardboiled)} style={{ cursor: 'pointer' }}>
								<Art code={TRACES.hardboiled} crop={CROP.asset} style={{ width: 60, height: 46, borderRadius: 3, border: '1px solid #8a6a3a' }} />
							</span>
							<span>Reward: Aziza Steer (Hardboiled) joins the player card pool — find her in the deck builder.</span>
						</div>
					)}
					{g.invs.map((i) => (
						<div key={i.idx} className="muted" style={{ color: '#5c4a2c' }}>
							{i.name}: {o.xp + (bonus[i.idx] ?? 0)} XP{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
							{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
							{i.defeated ? ' · defeated' : ''}
						</div>
					))}
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					<button className="btn" onClick={onNew}>
						Play again
					</button>
					<button className="btn glow" onClick={onHome}>
						Title screen
					</button>
				</div>
			</Parch>
		</div>
	)
}

// ---------------------------------------------------------------- One Last Job (The Drowned City, Scenario I)
/** Next to the act: the two gangs, the Criminals in play (the skull), who is on your side. Tap: the scenario reference
 * card. */
function JobMarker({ g, left, onTap }: { g: Game; left: number; onTap: () => void }) {
	const press = usePress(onTap, onTap)
	const j = g.job!
	const crooks = criminalsInPlay(g)
	const friends = crooks.filter((e) => (e.clues ?? 0) > 0).length
	const found = g.act.stage >= 2
	return (
		<div className="frame harper-marker job-marker" style={{ left, top: 6, width: 190, height: 50, padding: '3px 8px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="The gang war: Criminal enemies in play (the skull counts them) and those on your side. Tap: the scenario reference card">
			<div className="title" style={{ color: '#f0d890', fontSize: 15, whiteSpace: 'nowrap' }}>
				{found ? (j.gang === 'sheldon' ? 'The Sheldons' : 'The O’Bannions') : 'Sheldons ✕ O’Bannions'}
			</div>
			<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
				<span style={{ color: crooks.length ? '#e0a070' : undefined }}>✦ {crooks.length} Criminal{crooks.length === 1 ? '' : 's'}</span>
				{friends ? <span style={{ color: '#9fd88a' }}> · {friends} on your side</span> : null}
				{j.used.includes('alien@game') ? <span style={{ color: '#c9a3ff' }}> · ᚦ</span> : null}
			</div>
		</div>
	)
}

/** Arkham by night: rain, a street lamp that will not stop flickering, and now and then a muzzle flash a few blocks off
 * (more of them while the gangs are out in force). Still under prefers-reduced-motion. */
function Gangland({ g }: { g: Game }) {
	const n = Math.min(4, criminalsInPlay(g).length)
	const flashes = useMemo(() => Array.from({ length: 5 }, (_, k) => ({ k, left: 8 + ((k * 23) % 84), top: 6 + ((k * 17) % 22), delay: -(k * 2.9), d: 9 + (k % 3) * 4 })), [])
	return (
		<>
			<Rain />
			<div className="gangland" aria-hidden>
				<div className="lamp" />
				{flashes.slice(0, 1 + n).map((f) => (
					<span key={f.k} className="flash" style={{ left: `${f.left}%`, top: `${f.top}%`, animationDelay: `${f.delay}s`, animationDuration: `${f.d}s` }} />
				))}
			</div>
		</>
	)
}

/** One Last Job is over: the resolution, the bet, the alien language, experience, trauma — saved to The Drowned City's
 * campaign log (once per game). Next: Interlude I. */
function JobEnd({ g, onHome, onNew, onOffer }: { g: Game; onHome: () => void; onNew: () => void; onOffer?: () => void }) {
	const o = g.over!
	const guide = GUIDE[g.scenario]
	const res = guide.resolutions.find((x) => x.id === o.resolution)
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const flags = (o.log ?? []).filter((l) => l.startsWith('#')).map((l) => l.slice(1))
	const alien = flags.includes('discovered_an_alien_language')
	const [saved, setSaved] = useState<'yes' | 'no' | 'none'>('none')
	useEffect(() => {
		const log = loadTdcLog()
		if (!log) return
		if (log.flags.includes(`job:${g.seed}`)) return void setSaved('yes')
		if (log.investigators.length !== g.invs.length || !g.invs.every((i, k) => log.investigators[k] === i.code)) return
		setSaved(saveTdcLog(tdcJobApply(log, g, lines, flags, g.invs.map(deckCodes), Date.now())) === false ? 'no' : 'yes')
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [g])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={res?.title ?? 'The End'} sub={guide.name} w={860}>
				<div className="story" style={{ whiteSpace: 'pre-line', maxHeight: 280, overflowY: 'auto' }}>{strip(res?.text)}</div>
				{alien && <div className="story" style={{ whiteSpace: 'pre-line', marginTop: 10 }}>You discover this symbol: ᚦ. In your Campaign Log, “Depths” is written beneath it on the glyph record. This glyph has been translated.</div>}
				<div style={{ marginTop: 12, textAlign: 'left', fontSize: 16 }}>
					<b>Campaign log</b>
					{lines.map((l) => (
						<div key={l}>{l}</div>
					))}
					<div>
						Experience: +{o.xp} each (the victory display{g.victory.length ? `: ${[...new Set(g.victory)].map((c) => card(c).name + (g.victory.filter((x) => x === c).length > 1 ? ` ×${g.victory.filter((x) => x === c).length}` : '')).join(', ')}` : ''}). You may spend it in the deck builder now.
					</div>
					{g.invs.map((i) => (
						<div key={i.idx}>
							{i.name}: {i.defeated ? 'defeated' : 'made it back to the shop'}
							{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
							{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
						</div>
					))}
					<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
						{saved === 'yes' ? 'Saved to your Drowned City campaign log. ' : saved === 'no' ? 'Could not save the campaign log in this browser. ' : ''}
						Next in the campaign: Interlude I, An Offer You Can’t Refuse.
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					<button className="btn" onClick={onNew}>
						Play again
					</button>
					<button className={onOffer && saved === 'yes' ? 'btn' : 'btn glow'} onClick={onHome}>
						Title screen
					</button>
					{onOffer && saved === 'yes' && (
						<button className="btn glow" onClick={onOffer}>
							Interlude I →
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}

// ---------------------------------------------------------------- The Lair of Dagon
/** The Lair of Dagon: the spent keys (each one makes the skulls worse), curse and bless tokens in the bag, and how close
 * Dagon is to waking (tap / hold: the scenario reference card). */
function LairMarker({ g, left, onTap }: { g: Game; left: number; onTap: () => void }) {
	const press = usePress(onTap, onTap)
	const f = g.lair!
	const curse = inBag(g, 'curse')
	const bless = inBag(g, 'bless')
	const asleep = g.enemies.some(slumbering)
	const awake = g.enemies.some((e) => e.code === LAIR.awake)
	return (
		<div className="frame harper-marker lair-marker" style={{ left, top: 6, width: 190, height: 50, padding: '3px 8px 3px 50px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="Keys spent on the scenario card (the skull token) · curse and bless tokens in the chaos bag · Dagon. Tap: the scenario reference card">
			<div className={'face' + (awake ? ' awake' : asleep ? ' asleep' : '')}>
				<Art code={awake ? LAIR.awake : LAIR.dagon} crop={CROP.enemy} style={{ width: '100%', height: '100%', filter: awake ? undefined : asleep ? 'brightness(.7)' : 'grayscale(1) brightness(.25)' }} />
				{asleep && <span style={{ color: f.dagon ? '#ffc09a' : undefined }}>{f.dagon}/{dagonWakesAt(g)}</span>}
			</div>
			<div className="title" style={{ color: '#d8e0a8', fontSize: 15, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: f.spent.length > 5 ? 1 : 4 }}>
				{f.spent.length <= 4 && 'Spent'}
				{f.spent.length ? f.spent.map((k) => <KeyDot key={k} k={k} size={12} />) : <span className="muted" style={{ fontSize: 12 }}>no keys yet</span>}
			</div>
			<div className="muted" style={{ fontSize: 13, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 5 }}>
				<ChaosToken t="curse" size={17} /> {curse}
				<ChaosToken t="bless" size={17} /> {bless}
				{asleep && <span style={{ color: '#a8c890' }}>· asleep</span>}
				{awake && <span style={{ color: '#ff9a6a' }}>· awake!</span>}
			</div>
		</div>
	)
}

/** The Lair of Dagon is over: what happened, then the lead investigator's answer to Oceiros Marsh (one of three), which
 * adds a token to the bag for the rest of the campaign. Saved once, when the answer is given. */
function LairEnd({ g, onHome, onNew, onTruths }: { g: Game; onHome: () => void; onNew: () => void; onTruths?: () => void }) {
	const o = g.over!
	const guide = GUIDE[g.scenario]
	const [answer, setAnswer] = useState<'R2' | 'R3' | 'R4' | null>(null)
	const chain = [...(o.chain ?? [o.resolution]), ...(answer ? [answer] : [])].map((id) => guide.resolutions.find((x) => x.id === id)).filter((x): x is NonNullable<typeof x> => !!x)
	const shown = answer ? chain.slice(-1) : chain
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const mine = (() => {
		const log = loadTicLog()
		if (!log || log.investigators.length !== g.invs.length || !g.invs.every((i, k) => log.investigators[k] === i.code)) return null
		return log
	})()
	const [saved, setSaved] = useState<'yes' | 'no' | 'none'>(() => (mine?.flags.includes(`lair:${g.seed}`) ? 'yes' : 'none'))
	const say = (id: 'R2' | 'R3' | 'R4') => {
		setAnswer(id)
		if (mine && mine.step === 'the_lair_of_dagon' && saved !== 'yes') setSaved(saveTicLog({ ...lairApply(mine, g, g.invs.map(deckCodes), id), updated: Date.now() }) ? 'yes' : 'no')
	}
	const asking = !answer && saved !== 'yes'
	const token = OCEIROS.find((x) => x.id === answer)?.token
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={chain.at(-1)?.title ?? 'The End'} sub={guide.name} w={860}>
				<div style={{ maxHeight: 260, overflowY: 'auto' }}>
					{shown.map((x) => (
						<div key={x.id} className="story" style={{ whiteSpace: 'pre-line', marginBottom: 8 }}>{strip(x.text)}</div>
					))}
				</div>
				<div style={{ marginTop: 12, textAlign: 'left', fontSize: 16 }}>
					<b>Campaign log</b>
					{lines.map((l) => (
						<div key={l}>{l}</div>
					))}
					<div>Unspent Experience: +{o.xp} each (the victory display) — don’t spend it yet.</div>
					{g.invs.map((i) => (
						<div key={i.idx}>
							{i.name}: {i.resigned ? 'resigned, then captured' : i.defeated ? 'defeated and captured' : 'captured'}
							{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
							{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
						</div>
					))}
					{token && (
						<div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
							Added to the chaos bag for the rest of the campaign: <ChaosToken t={token} size={26} />
						</div>
					)}
					<div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>
						{saved === 'yes' ? 'Saved to your Innsmouth campaign log. ' : saved === 'no' ? 'Could not save the campaign log in this browser. ' : ''}
						{!asking && 'Next in the campaign: Interlude IV, Hidden Truths.'}
					</div>
				</div>
				{asking && <div className="title" style={{ marginTop: 10, fontSize: 18 }}>The lead investigator must decide:</div>}
				<div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 10 }}>
					{asking
						? OCEIROS.map((x) => (
								<button key={x.id} className="btn glow" onClick={() => say(x.id)}>
									{x.label}
								</button>
							))
						: (
								<button className={onTruths && saved === 'yes' ? 'btn' : 'btn glow'} onClick={onHome}>
									Title screen
								</button>
							)}
					{!asking && onTruths && saved === 'yes' && (
						<button className="btn glow" onClick={onTruths}>
							Interlude IV: Hidden Truths →
						</button>
					)}
					{saved !== 'yes' && (
						<button className="btn" onClick={onNew}>
							Play again
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}

// ---------------------------------------------------------------- Interlude IV: Hidden Truths
/** The Innsmouth Conspiracy — Interlude IV: Hidden Truths. Read by the campaign log: the guardian (the green key), the
 * keeper (yellow), Elina Harper back for whoever earned her, and the experience free to spend. */
export function Truths({ onHome, onMael, onUpgrade }: { onUpgrade?: () => void; onHome: () => void; onMael?: () => void }) {
	// the log as it was when the interlude opened: recording it must not change the pages being read
	const [log, setLog] = useState(loadTicLog)
	const st = GUIDE.hidden_truths
	const pages = log ? truthsPages(log) : []
	const [page, setPage] = useState(0)
	const [done, setDone] = useState(!!log?.flags.includes('hidden_truths'))
	const [drop, setDrop] = useState<number[]>([])
	const names = (log?.investigators ?? []).map((c) => card(c)?.name ?? c)
	const elina = log ? elinaEarned(log, names) : []
	const cur = pages[page]
	const last = page === pages.length - 1
	const found = pages.filter((p) => p.key)
	const spend = (log?.investigators ?? []).map((_, k) => (log?.spendable?.[k] ?? 0) + (log?.xp[k] ?? 0))
	const finish = () => {
		const l = loadTicLog()
		if (l && saveTicLog({ ...truthsApply(l, names, drop), updated: Date.now() })) setDone(true)
	}
	if (!done && needsReinforcements(log).length) return <TicReinforce onBack={onHome} onStart={() => setLog(loadTicLog())} />
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={st?.name ?? 'Hidden Truths'} sub={`${st?.header ?? 'Interlude IV'} · ${page + 1} / ${Math.max(1, pages.length)}`} w={860}>
				{cur && cur.id !== 'end' && <div className="story" style={{ whiteSpace: 'pre-line', maxHeight: cur.key ? 270 : 330, overflowY: 'auto' }}>{strip(st?.story[cur.id]?.text)}</div>}
				{cur?.key && (
					<div style={{ marginTop: 10, display: 'flex', gap: 14, alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>
						<KeyDot k={cur.key} size={30} />
						<div style={{ textAlign: 'left' }}>
							<div>The conspiracy deepens: <b>{cur.note}</b></div>
							<div>You will begin Into the Maelstrom with the {cur.key} key.</div>
						</div>
					</div>
				)}
				{last && (
					<div style={{ textAlign: 'left', fontSize: 16 }}>
						<b>Campaign log</b>
						{found.length ? found.map((p) => <div key={p.id}>{p.note}</div>) : <div>You found nothing that opens the way to Y’ha-nthlei: its keys must be found in the tunnels.</div>}
						<div>Thomas Dawson returns to the collection.</div>
						{elina.length > 0 && !done && (
							<div style={{ marginTop: 6 }}>
								Elina Harper may join the deck of whoever earned her (tap to leave her out):
								<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 6 }}>
									{elina.map((k) => (
										<div key={k} onClick={() => setDrop(drop.includes(k) ? drop.filter((x) => x !== k) : [...drop, k])} style={{ cursor: 'pointer', textAlign: 'center', opacity: drop.includes(k) ? 0.4 : 1, outline: drop.includes(k) ? undefined : '3px solid #7a2a1a', borderRadius: 6, padding: 2 }}>
											<CardView code="07083" w={78} onClick={() => setDrop(drop.includes(k) ? drop.filter((x) => x !== k) : [...drop, k])} />
											<div style={{ fontSize: 13 }}>{drop.includes(k) ? `Left out (${names[k]})` : `With ${names[k]}`}</div>
										</div>
									))}
								</div>
							</div>
						)}
						<div style={{ marginTop: 6 }}>
							Each investigator may now spend their experience: {names.map((n, k) => `${n} ${spend[k]}`).join(', ')}. Upgrade your decks before Into the Maelstrom.
						</div>
						{done && <div className="muted" style={{ color: '#5c4a2c', marginTop: 6 }}>Saved to your Innsmouth campaign log. Next: Scenario VIII, Into the Maelstrom.</div>}
					</div>
				)}
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					{page > 0 && (
						<button className="btn" onClick={() => setPage(page - 1)}>
							Back
						</button>
					)}
					{!last && log ? (
						<button className="btn glow" onClick={() => setPage(page + 1)}>
							Continue
						</button>
					) : !done ? (
						<button className="btn glow" disabled={!log} onClick={finish}>
							Record in the campaign log
						</button>
					) : (
						<>
							<button className={onMael ? 'btn' : 'btn glow'} onClick={onHome}>
								Title screen
							</button>
							{onUpgrade && (
								<button className="btn" onClick={onUpgrade}>
									Upgrade decks
								</button>
							)}
							{onMael && (
								<button className="btn glow" onClick={onMael}>
									Scenario VIII: Into the Maelstrom →
								</button>
							)}
						</>
					)}
				</div>
			</Parch>
		</div>
	)
}

// ---------------------------------------------------------------- Into the Maelstrom
const ancient = (g: Game, codes: string[]) => g.enemies.find((e) => codes.includes(e.code))
/** Into the Maelstrom: Dagon and Hydra (asleep or awake, their doom and damage) and the four Sanctums (lit once their key
 * is in place). Tap: the objectives, the scenario reference card. */
function MaelMarker({ g, left, onTap }: { g: Game; left: number; onTap: () => void }) {
	const press = usePress(onTap, () => openZoom(MAEL.scenario, hardRef(g)))
	const face = (codes: [string, string]) => {
		const e = ancient(g, codes)
		const awake = !!e && !slumbering(e)
		return (
			<div className={'face' + (awake ? ' awake' : e ? ' asleep' : '')} style={{ position: 'relative', left: 0, top: 0, flexShrink: 0 }}>
				<Art code={codes[awake ? 1 : 0]} crop={CROP.enemy} style={{ width: '100%', height: '100%', filter: awake ? undefined : e ? 'brightness(.7)' : 'grayscale(1) brightness(.25)' }} />
				{e && <span>{awake ? `${e.damage}✹` : 'zZ'}{e.doom ? ` ◉${e.doom}` : ''}</span>}
			</div>
		)
	}
	return (
		<div className="frame harper-marker lair-marker" style={{ left, top: 6, width: 190, height: 50, padding: '3px 6px', lineHeight: 1.15, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }} {...press} title="Dagon and Hydra: asleep (zZ) or awake (✹ damage on them), ◉ doom · the Sanctums drained by their keys. Tap: the objectives. Hold: the scenario reference card">
			{face([MAEL.dagon, MAEL.dagonAwake])}
			{face([MAEL.hydra, MAEL.hydraAwake])}
			<div style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
				<div className="title" style={{ color: '#bfe0d0', fontSize: 14 }}>{g.act.stage === 1 ? 'The tunnels' : 'Sanctums'}</div>
				<div style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
					{g.act.stage === 1 ? (
						<span className="muted">{g.keysAside.down.length} hidden</span>
					) : (
						Object.entries(SANCTUMS).map(([code, k]) => (
							<span key={code} style={{ opacity: g.locs.some((l) => l.code === code && l.keys.length) ? 1 : 0.3 }}>
								<KeyDot k={k} size={13} />
							</span>
						))
					)}
				</div>
			</div>
		</div>
	)
}
/** Every objective in play and how far along it is, with the act cards to read, and the scenario reference card. */
function MaelWindow({ g, close }: { g: Game; close: () => void }) {
	const f = g.mael!
	const cards: [string, string][] =
		g.act.stage === 1
			? [[MAEL.act, 'Find the four keys, gather at the Gateway']]
			: [
					...f.acts.map((v): [string, string] => {
						const [a, b] = maelProgress(g, v)
						return [MAEL.city[v], `${{ v1: 'Locations unflooded', v2: 'Hoards emptied', v3: 'Damage on Dagon and Hydra' }[v]}: ${a} of ${b}`]
					}),
					...f.done.map((v): [string, string] => [MAEL.city[v], 'Done']),
				]
	return (
		<div className="overlay" data-back onClick={close}>
			<div className="frame pop" style={{ position: 'relative', padding: 18, maxWidth: '94%' }} onClick={(e) => e.stopPropagation()}>
				<div className="title gold" style={{ fontSize: 22 }}>Into the Maelstrom</div>
				<div className="muted" style={{ fontSize: 14, margin: '4px 0 10px' }}>Tap a card to read it.</div>
				<div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center', alignItems: 'flex-start' }}>
					{cards.map(([code, label]) => (
						<div key={code} style={{ textAlign: 'center', width: 190 }} onClick={() => openZoom(code)}>
							<Art code={code} crop={CROP.act} style={{ width: 190, height: 120, borderRadius: 6, border: '1px solid #8a7a4a' }} />
							<div className="title" style={{ fontSize: 15, marginTop: 4 }}>{card(code).name}</div>
							<div style={{ fontSize: 14 }}>{label}</div>
						</div>
					))}
					<div style={{ textAlign: 'center' }} onClick={() => openZoom(MAEL.scenario, hardRef(g))}>
						<CardView code={MAEL.scenario} back={hardRef(g)} w={96} />
						<div style={{ fontSize: 14 }}>Chaos tokens</div>
					</div>
				</div>
				<div style={{ textAlign: 'center' }}>
					<button className="btn" style={{ marginTop: 12 }} onClick={close}>
						Close
					</button>
				</div>
			</div>
		</div>
	)
}
/** Into the Maelstrom is over: every resolution in order, the campaign log, saved once. The flood (R8): play it again, or
 * accept the end of the campaign. */
function MaelEnd({ g, onHome, onNew, onEpilogue }: { g: Game; onHome: () => void; onNew: () => void; onEpilogue?: () => void }) {
	const o = g.over!
	const lost = o.resolution === 'R8'
	const guide = GUIDE[g.scenario]
	const chain = (o.chain ?? [o.resolution]).map((id) => guide.resolutions.find((x) => x.id === id)).filter((x): x is NonNullable<typeof x> => !!x)
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const thwarted = !!o.log?.includes('#plot_of_the_deep_ones_was_thwarted')
	const mine = (() => {
		const log = loadTicLog()
		if (!log || log.investigators.length !== g.invs.length || !g.invs.every((i, k) => log.investigators[k] === i.code)) return null
		return log
	})()
	const [saved, setSaved] = useState<'yes' | 'no' | 'none'>(() => (mine?.flags.includes(`mael:${g.seed}`) ? 'yes' : 'none'))
	const canSave = !!mine && mine.step === 'into_the_maelstrom' && saved !== 'yes'
	const record = () => mine && setSaved(saveTicLog({ ...maelApply(mine, g, g.invs.map(deckCodes)), updated: Date.now() }) ? 'yes' : 'no')
	useEffect(() => {
		if (canSave && !lost) record()
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [g])
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={lost ? 'The Flood' : thwarted ? 'The Alignment Is Broken' : 'The Flood Has Begun'} sub={guide.name} w={860}>
				<div style={{ maxHeight: 290, overflowY: 'auto' }}>
					{chain.map((x) => (
						<div key={x.id} className="story" style={{ whiteSpace: 'pre-line', marginBottom: 8 }}>{strip(x.text)}</div>
					))}
				</div>
				<div style={{ marginTop: 12, textAlign: 'left', fontSize: 16 }}>
					<b>Campaign log</b>
					{lines.map((l) => (
						<div key={l}>{l}</div>
					))}
					{!lost && <div>Experience: +{o.xp} each{o.bonusXp ? ` (${o.bonusXp} of it a bonus)` : ''}.</div>}
					{!lost && g.invs.map((i) => (
						<div key={i.idx}>
							{i.name}: {i.defeated ? 'defeated' : 'escaped'}
							{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
							{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
						</div>
					))}
					<div className="title" style={{ marginTop: 8, fontSize: 18 }}>{lost ? 'The investigators lose the campaign.' : thwarted ? 'The investigators win the campaign!' : chain.length > 2 ? 'The investigators win the campaign…?' : 'The Innsmouth Conspiracy ends here.'}</div>
					<div className="muted" style={{ color: '#5c4a2c', marginTop: 4 }}>
						{saved === 'yes' ? 'Saved to your Innsmouth campaign log. ' : saved === 'no' ? 'Could not save the campaign log in this browser. ' : ''}
						{saved === 'yes' && thwarted ? 'One thing is left: the drive home.' : ''}
					</div>
				</div>
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
					{saved !== 'yes' && (
						<button className={lost ? 'btn glow' : 'btn'} onClick={onNew}>
							Play again
						</button>
					)}
					{canSave && lost && (
						<button className="btn" onClick={record}>
							The campaign is lost
						</button>
					)}
					<button className={saved === 'yes' ? 'btn' : lost ? 'btn' : 'btn glow'} onClick={onHome}>
						Title screen
					</button>
					{saved === 'yes' && onEpilogue && (
						<button className="btn glow" onClick={onEpilogue}>
							{thwarted ? 'Epilogue →' : 'The whole campaign →'}
						</button>
					)}
				</div>
			</Parch>
		</div>
	)
}
