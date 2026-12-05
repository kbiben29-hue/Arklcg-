import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { ENC, GUIDE, PCARDS, RULES, SKILL_NAME, SKILLS, card, scenarioRules, type Skill } from '../data/data'
import {
	canCancel,
	abilityOptions,
	actCard,
	actClues,
	agendaCard,
	canAdvanceAct,
	canCommit,
	connected,
	enemyHp,
	enemyStat,
	fightTargets,
	iconsFor,
	locAbilities,
	maxSan,
	parleyOptions,
	residentsAt,
	RESIDENT_KEY,
	VALE,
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
} from '../engine/engine'
import { slotsOf } from '../engine/cards'
import { Art, CardView, CROP, openZoom, strip, usePress } from './Card'
import { Bag, ChaosToken, ClassIcon, FloodToken, KeyDot, SkillIcon } from './icons'
import { useStageWidth } from './Stage'
import { SoundButton, useGameFx, useSoundOn } from './fx'
import { loadValeLog, saveValeLog } from '../store'

type Act = (it: Intent) => void
type Pop = { kind: 'loc'; id: string } | { kind: 'resident'; code: string } | { kind: 'enemy'; uid: number } | { kind: 'asset'; uid: number } | { kind: 'threat'; uid: number } | null

export function Table({ game: g, act, undo, onHome, onNew }: { game: Game; act: Act; undo?: () => void; onHome: () => void; onNew: () => void }) {
	const p = g.prompt
	const promptInv = p && 'inv' in p ? p.inv : g.active
	const [view, setView] = useState(promptInv ?? 0)
	useEffect(() => {
		if (promptInv != null) setView(promptInv)
	}, [promptInv])
	const me = g.invs[view] ?? g.invs[0]
	const myTurn = p?.kind === 'turn' && p.inv === me.idx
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
	const cancellable = canCancel(g)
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
		if (menu === 'log') return setMenu(null)
		if (cancellable) return act({ t: 'cancel' })
		if (p?.kind === 'pickHand' && p.optional) return act({ t: 'pickHand', uids: [] })
	}

	const root = useRef<HTMLDivElement>(null)
	const fxLayer = useRef<HTMLDivElement>(null)
	useGameFx(g, root, fxLayer)

	const committing = p?.kind === 'commit'
	const pickingHand = p?.kind === 'pickHand' && p.inv === me.idx
	const mulligan = p?.kind === 'mulligan' && p.inv === me.idx

	const tapHand = (uid: number, code: string) => {
		if (mulligan) return setMull((m) => (m.includes(uid) ? m.filter((x) => x !== uid) : [...m, uid]))
		if (pickingHand) {
			const max = p.count
			return setPicked((m) => (m.includes(uid) ? m.filter((x) => x !== uid) : m.length < max ? [...m, uid] : m))
		}
		if (committing) return act({ t: 'commit', uid })
		if (myTurn) {
			const c = me.hand.find((x) => x.uid === uid)
			if (c && playable(g, me, c).ok) return act({ t: 'play', uid })
		}
		openZoom(code)
	}

	return (
		<div ref={root} style={{ position: 'absolute', inset: 0 }} onClick={tapOutside}>
			<TopBar g={g} act={act} onMenu={() => { setPop(null); setMenu('menu') }} onLog={() => setMenu(menu === 'log' ? null : 'log')} myTurn={myTurn} />
			<PhaseDots g={g} />
			<Map g={g} me={me} myTurn={myTurn} act={act} setPop={setPop} />
			<InvPanel g={g} me={me} setView={p?.kind === 'mulligan' || p?.kind === 'pickHand' ? () => {} : setView} setPop={setPop} />
			<ActionBar g={g} me={me} myTurn={myTurn} act={act} />
			<PlayRow g={g} me={me} setPop={setPop} />
			<Hand g={g} me={me} myTurn={myTurn} committing={committing} marked={mulligan ? mull : pickingHand ? picked : []} onTap={tapHand} />
			<Piles g={g} me={me} committing={committing} act={act} />
			{(p?.kind === 'commit' || p?.kind === 'result') && <TestPanel g={g} act={act} />}
			{p && <PromptLayer g={g} act={act} mull={mull} picked={picked} me={me} />}
			{pop && <PopMenu g={g} me={me} pop={pop} act={act} close={() => setPop(null)} myTurn={myTurn} />}
			{menu === 'log' && <LogPanel g={g} close={() => setMenu(null)} />}
			{menu && menu !== 'log' && (
				<MenuLayer g={g} me={me} which={menu} setWhich={setMenu} act={act} undo={undo} onHome={onHome} onNew={onNew} />
			)}
			{g.over && <EndScreen g={g} onHome={onHome} onNew={onNew} />}
			<div ref={fxLayer} className="fx-layer" />
		</div>
	)
}

// ---------------------------------------------------------------- top
function TopBar({ g, act, onMenu, onLog, myTurn }: { g: Game; act: Act; onMenu: () => void; onLog: () => void; myTurn: boolean }) {
	const center = useStageWidth() / 2
	const a = agendaCard(g)
	const ac = actCard(g)
	const doom = totalDoom(g)
	const canAct = myTurn && canAdvanceAct(g)
	const actPress = usePress(canAct ? () => act({ t: 'advanceAct' }) : undefined, () => openZoom(ac.code))
	const agPress = usePress(undefined, () => openZoom(a.code))
	const have = g.invs.filter((i) => !i.defeated && !i.resigned).reduce((n, i) => n + i.clues, 0)
	return (
		<>
			<div className="frame" style={{ left: center - 220, top: 6, width: 212, height: 50, display: 'flex', alignItems: 'center', gap: 8, padding: 4, cursor: 'pointer' }} {...agPress}>
				<Art code={a.code} crop={CROP.agenda} style={{ width: 60, height: 40, borderRadius: 2 }} />
				<div style={{ lineHeight: 1.1 }}>
					<div className="title" style={{ fontSize: a.name.length > 18 ? 13 : 16, whiteSpace: 'nowrap' }}>
						{a.name}
					</div>
					<div style={{ fontSize: 15 }}>
						<span style={{ color: '#e57' }}>◉</span> {doom} / {a.doom}
						<span className="muted" style={{ fontSize: 12 }}>
							{'  '}doom · agenda {g.agenda.stage}
						</span>
					</div>
				</div>
			</div>
			<div
				className={'frame ' + (canAct ? 'glow' : '')}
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
					<div className="title" style={{ fontSize: ac.name.length > 18 ? 13 : 16, whiteSpace: 'nowrap' }}>
						{ac.name}
					</div>
					<div style={{ fontSize: 15 }}>
						{g.vale ? (
							<span className="muted" style={{ fontSize: 13 }}>
								Befriend the locals · codex {g.vale.codex.length}/16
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
			{g.vale && <DayMarker g={g} left={center + 226} />}
			{g.depths && (
				<div className="frame" style={{ left: center + 226, top: 6, width: 120, height: 50, padding: '6px 8px', fontSize: 13, lineHeight: 1.15 }} title="The Amalgam is in the depths">
					<div className="title" style={{ color: '#8cc' }}>
						The Depths
					</div>
					<div className="muted">The Amalgam lurks {g.depths.keys.map((k) => <KeyDot key={k} k={k} size={12} />)}</div>
				</div>
			)}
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

function PhaseDots({ g }: { g: Game }) {
	const ph = ['mythos', 'investigation', 'enemy', 'upkeep']
	return (
		<div style={{ position: 'absolute', right: 10, top: 70, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
			{['I', 'II', 'III', 'IV'].map((n, i) => (
				<div key={n} className={'phase-dot ' + (ph[i] === g.phase ? 'on' : '')} title={ph[i]}>
					{n}
				</div>
			))}
			<div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
				Rd {g.round}
			</div>
		</div>
	)
}

// ---------------------------------------------------------------- left
function InvPanel({ g, me, setView, setPop }: { g: Game; me: Investigator; setView: (i: number) => void; setPop: (p: Pop) => void }) {
	const c = PCARDS[me.code]
	const slots = ['hand', 'hand', 'arcane', 'accessory', 'body', 'ally']
	const used: Record<string, InPlay[]> = {}
	for (const x of me.play) for (const s of slotsOf(x.code)) (used[s] ??= []).push(x)
	const slotCards: (InPlay | null)[] = []
	const counter: Record<string, number> = {}
	for (const s of slots) {
		const k = counter[s] ?? 0
		counter[s] = k + 1
		slotCards.push(used[s]?.[k] ?? null)
	}
	const press = usePress(undefined, () => openZoom(me.code))
	return (
		<>
			<div style={{ position: 'absolute', left: 10, top: 6, display: 'flex', gap: 8, alignItems: 'center' }}>
				<ClassIcon cls={c.cls} size={52} />
				{g.invs.length > 1 &&
					g.invs.map((i) => (
						<div key={i.idx} onClick={() => setView(i.idx)} style={{ cursor: 'pointer', opacity: i.idx === me.idx ? 1 : 0.55, position: 'relative' }} title={i.name}>
							<Art code={i.code} crop={CROP.portrait} style={{ width: 34, height: 38, border: `1.5px solid ${i.idx === g.active ? '#e8cf8f' : '#555'}`, borderRadius: 3 }} />
							{(i.defeated || i.resigned) && <div style={{ position: 'absolute', inset: 0, background: '#000a', fontSize: 10, display: 'grid', placeItems: 'center' }}>{i.resigned ? 'out' : '✝'}</div>}
						</div>
					))}
			</div>
			<div className="frame" style={{ left: 4, top: 64, width: 196, height: 170, padding: 4, display: 'flex', gap: 4 }}>
				<div {...press} style={{ flex: 1, cursor: 'pointer' }}>
					<Art code={me.code} crop={CROP.portrait} style={{ width: '100%', height: '100%', borderRadius: 2 }} />
				</div>
				<div style={{ display: 'flex', flexDirection: 'column', gap: 3, width: 36 }}>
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
			<div className="frame inv-panel" style={{ left: 4, top: 240, width: 142, height: 236, padding: '2px 0' }}>
				<div className="title" style={{ textAlign: 'center', fontSize: 17, padding: '4px 0', borderBottom: '1px solid var(--gold-dim)' }}>
					{me.name}
				</div>
				<div className="stats">
					<div>
						<span>♥ Health</span>
						<b style={{ color: me.damage ? '#f99' : undefined }}>
							{me.hp - me.damage}/{me.hp}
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
				<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, padding: 6 }}>
					{SKILLS.map((s) => (
						<div key={s} style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center' }} title={SKILL_NAME[s]}>
							<SkillIcon s={s} size={22} />
							<b style={{ fontSize: 17 }}>{skillValue(g, me, s)}</b>
						</div>
					))}
				</div>
				{me.keys.length > 0 && (
					<div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
						{me.keys.map((k, n) => (
							<KeyDot key={n} k={k} />
						))}
					</div>
				)}
			</div>
			<div className="frame" style={{ left: 152, top: 240, width: 48, height: 236, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 8, gap: 6 }}>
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
				<div className="muted" style={{ fontSize: 11, textAlign: 'center', marginTop: 6 }}>
					{me.defeated ? 'Defeated' : me.resigned ? 'Escaped' : g.active === me.idx ? 'Your turn' : me.turnDone && g.phase === 'investigation' ? 'Done' : ''}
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
	return (
		<div style={{ position: 'absolute', left: 6, top: 590, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, width: 218 }}>
			<B label="Investigate" ok={can && !!l && l.revealed} onClick={() => act({ t: 'investigate' })} />
			<B label={moving ? 'Tap a place' : 'Move'} ok={can} onClick={() => setMoving(true)} />
			<B label="Draw" ok={can} onClick={() => act({ t: 'draw' })} />
			<B label="Resource" ok={can} onClick={() => act({ t: 'resource' })} />
			<button className={'btn ' + (myTurn && me.actions === 0 ? 'glow' : '')} style={{ gridColumn: '1 / 3', fontSize: 16 }} disabled={!myTurn} onClick={() => act({ t: 'endTurn' })}>
				End Turn
			</button>
		</div>
	)
}

// ---------------------------------------------------------------- the map
function Map({ g, me, myTurn, act, setPop }: { g: Game; me: Investigator; myTurn: boolean; act: Act; setPop: (p: Pop) => void }) {
	const stageWidth = useStageWidth()
	const xs = g.locs.map((l) => l.x)
	const ys = g.locs.map((l) => l.y)
	const minX = Math.min(...xs)
	const maxX = Math.max(...xs)
	const minY = Math.min(...ys)
	const maxY = Math.max(...ys)
	const cols = maxX - minX + 1
	const rows = maxY - minY + 1
	const area = { x: 236, y: 64, w: stageWidth - 340, h: 448 }
	const W = Math.min(116, (area.w / cols) * 0.78, (area.h / rows) / 1.396 * 0.86)
	const H = W * 1.396
	const cw = Math.min(W * 1.32, area.w / cols)
	const ch = Math.min(H * 1.1, area.h / rows)
	const ox = area.x + (area.w - cw * cols) / 2
	const oy = area.y + (area.h - ch * rows) / 2
	const near = new Set(myTurn ? connected(g, me.loc!) : [])
	const pos = (l: Location) => ({ left: ox + (l.x - minX) * cw + (cw - W) / 2, top: oy + (l.y - minY) * ch + (ch - H) / 2 })
	return (
		<>
			<svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
				{g.locs.flatMap((l) =>
					connected(g, l.id)
						.filter((o) => o > l.id)
						.map((o) => {
							const a = pos(l)
							const b = pos(g.locs.find((x) => x.id === o)!)
							return <line key={l.id + o} x1={a.left + W / 2} y1={a.top + H / 2} x2={b.left + W / 2} y2={b.top + H / 2} stroke="#c9a56055" strokeWidth={3} strokeDasharray="6 6" />
						}),
				)}
			</svg>
			{g.locs.map((l) => (
				<LocTile key={l.id} g={g} l={l} W={W} at={pos(l)} can={near.has(l.id) && me.actions > 0} here={l.id === me.loc} act={act} setPop={setPop} me={me} myTurn={myTurn} />
			))}
		</>
	)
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
}: {
	g: Game
	l: Location
	W: number
	at: { left: number; top: number }
	can: boolean
	here: boolean
	act: Act
	setPop: (p: Pop) => void
	me: Investigator
	myTurn: boolean
}) {
	const H = W * 1.396
	const press = usePress(
		() => {
			if (can) return act({ t: 'move', loc: l.id })
			if (here && myTurn) return setPop({ kind: 'loc', id: l.id })
			openZoom(l.code, !l.revealed)
		},
		() => openZoom(l.code, !l.revealed),
	)
	const invs = g.invs.filter((i) => i.loc === l.id && !i.defeated && !i.resigned)
	const enemies = g.enemies.filter((e) => e.loc === l.id)
	return (
		<div className={'loc ' + (can ? 'can' : here ? 'here' : '')} style={{ left: at.left, top: at.top, width: W, height: H, borderRadius: 6 }}>
			<div {...press}>
				<CardView code={l.code} back={!l.revealed} w={W} zoom={false} />
			</div>
			{l.revealed && l.flood > 0 && (
				<>
					<div className="flood" style={{ height: l.flood === 2 ? '72%' : '36%' }} />
					<div className="flood-status" title={l.flood === 2 ? 'Fully flooded' : 'Partially flooded'}>
						<FloodToken full={l.flood === 2} size={Math.min(30, W * 0.36)} />
						<span>{l.flood === 2 ? 'Fully flooded' : 'Partially flooded'}</span>
					</div>
				</>
			)}
			{l.revealed && (
				<div style={{ position: 'absolute', left: -6, top: H * 0.38, display: 'flex', flexDirection: 'column', gap: 3, pointerEvents: 'none' }}>
					<div className="token" style={{ position: 'relative', width: 24, height: 24, background: '#222', border: '1.5px solid #aaa', color: '#ddd', fontSize: 13 }} title="Shroud">
						{shroud(g, l)}
					</div>
					{l.clues > 0 && (
						<div className="token clue" style={{ position: 'relative', width: 24, height: 24, fontSize: 14 }}>
							{l.clues}
						</div>
					)}
				</div>
			)}
			{l.keys.length > 0 && (
				<div style={{ position: 'absolute', right: -6, top: H * 0.38, display: 'flex', flexDirection: 'column', gap: 2 }}>
					{l.keys.map((k, n) => (
						<KeyDot key={n} k={k} />
					))}
				</div>
			)}
			<div style={{ position: 'absolute', left: 0, right: 0, bottom: -12, display: 'flex', justifyContent: 'center', gap: 2 }}>
				{invs.map((i) => (
					<Art
						key={i.idx}
						code={i.code}
						crop={CROP.portrait}
						style={{ width: 30, height: 30, borderRadius: '50%', border: `2px solid ${i.idx === g.active ? '#e8cf8f' : '#9ad'}`, boxShadow: '0 2px 6px #000' }}
					/>
				))}
			</div>
			<div style={{ position: 'absolute', right: -W * 0.24, top: 4, display: 'flex', flexDirection: 'column', gap: 3 }}>
				{residentsAt(g, l.id).map((r) => (
					<ResidentChip key={r.code} g={g} code={r.code} w={W * 0.46} onTap={() => setPop({ kind: 'resident', code: r.code })} hot={myTurn && here && parleyOptions(g, me).some((o) => o.code === r.code && o.ok)} />
				))}
				{enemies.map((e) => (
					<EnemyChip key={e.uid} g={g} e={e} w={W * 0.46} onTap={() => setPop({ kind: 'enemy', uid: e.uid })} hot={myTurn && fightTargets(g, me).includes(e)} />
				))}
			</div>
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

/** Hemlock Vale's Time Marker: Day One. */
function DayMarker({ g, left }: { g: Game; left: number }) {
	const press = usePress(undefined, () => openZoom(VALE.dayOne))
	return (
		<div className="frame" style={{ left, top: 6, width: 128, height: 50, padding: '4px 8px', lineHeight: 1.15, cursor: 'pointer' }} {...press}>
			<div className="title" style={{ color: '#f5e2a8', fontSize: 16 }}>
				☀ Day {['', 'One', 'Two', 'Three'][g.vale!.day]}
			</div>
			<div className="muted" style={{ fontSize: 12 }}>
				Hemlock Vale · {g.vale!.time}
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
				{enemyHp(g, e) - e.damage}♥
			</div>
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
		<div style={{ position: 'absolute', left: 236, top: 520, right: 300, height: 66, display: 'flex', gap: 6, alignItems: 'flex-end' }}>
			{engaged.map((e) => (
				<div key={e.uid} title="Engaged with you">
					<EnemyChip g={g} e={e} w={70} onTap={() => setPop({ kind: 'enemy', uid: e.uid })} hot />
				</div>
			))}
			{me.threat.map((t) => (
				<div key={t.uid} onClick={() => setPop({ kind: 'threat', uid: t.uid })} style={{ cursor: 'pointer' }} title="Threat area">
					<Art code={t.code} style={{ width: 66, height: 52, border: '2px solid #a5f', borderRadius: 4 }} />
				</div>
			))}
			{me.play.map((c) => (
				<div key={c.uid} onClick={() => setPop({ kind: 'asset', uid: c.uid })} style={{ position: 'relative', cursor: 'pointer' }} title={card(c.code).name}>
					<Art
						code={c.code}
						style={{ width: 66, height: 52, border: '2px solid var(--gold-dim)', borderRadius: 4, filter: c.exhausted ? 'grayscale(1) brightness(.6)' : undefined, transform: c.exhausted ? 'rotate(8deg)' : undefined }}
					/>
					{(c.uses > 0 || c.damage > 0 || c.horror > 0) && (
						<div style={{ position: 'absolute', left: 2, bottom: 2, fontSize: 11, background: '#000c', padding: '0 3px', borderRadius: 2 }}>
							{c.uses > 0 && `${c.uses} ${c.useKind}`} {c.damage > 0 && `${c.damage}♥`} {c.horror > 0 && `${c.horror}☁`}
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
	myTurn,
	committing,
	marked,
	onTap,
}: {
	g: Game
	me: Investigator
	myTurn: boolean
	committing: boolean
	marked: number[]
	onTap: (uid: number, code: string) => void
}) {
	const center = useStageWidth() / 2
	const cards = me.hand
	const committed = committing ? g.test!.committed.filter((c) => (c.owner ?? g.test!.inv) === me.idx) : []
	const all = [...cards.map((c) => ({ ...c, com: false })), ...committed.map((c) => ({ ...c, com: true }))]
	const W = 100
	const span = Math.min(560, Math.max(0, all.length - 1) * 70)
	const left0 = center - (span + W) / 2
	return (
		<>
			{all.map((c, k) => {
				const n = all.length
				const x = n > 1 ? left0 + (k * span) / (n - 1) : left0
				const rot = n > 1 ? (k / (n - 1) - 0.5) * 16 : 0
				const ok = c.com
					? true
					: committing
						? canCommit(g, me, c)
						: myTurn && playable(g, me, c).ok
				return (
					<div
						key={c.uid}
						className={'hand-card ' + (c.com ? 'committed ' : '') + (marked.includes(c.uid) ? 'up ' : '') + (ok ? 'ok ' : committing ? 'dim ' : '')}
						style={{ left: x, transform: `rotate(${rot}deg)`, zIndex: k + 1, bottom: marked.includes(c.uid) ? 10 : undefined }}
					>
						<CardView code={c.code} w={W} onClick={() => onTap(c.uid, c.code)} />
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
			<div style={{ position: 'absolute', right: 108, top: 500 }}>
				<Bag glow={committing} onClick={committing ? () => act({ t: 'reveal' }) : () => alert('Chaos bag: ' + g.bag.map((t) => t.replace('_', ' ')).join(', '))} />
			</div>
			<div style={{ position: 'absolute', right: 8, top: 590, display: 'flex', gap: 6 }}>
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
function TestPanel({ g, act }: { g: Game; act: Act }) {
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
	const fast = abilityOptions(g, i, 'test')
	const icons = t.committed.reduce((n, c) => n + iconsFor(c.code, t.skill), 0)
	return (
		<div className="overlay clear" style={{ alignItems: 'flex-start', paddingTop: 90, zIndex: 30 }}>
			<div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }} className="pop">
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
								<div style={{ display: 'flex', gap: 4 }}>
									<ChaosToken t={t.token!} size={t.token2 ? 64 : 84} />
									{t.token2 && <ChaosToken t={t.token2} size={64} />}
								</div>
							) : <Bag size={84} glow onClick={() => act({ t: 'reveal' })} />}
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
								<div style={{ marginTop: 10 }}>
									<span className={'stamp ' + (t.success ? 'win' : 'fail')}>{t.success ? 'SUCCESS' : 'FAILURE'}</span>
								</div>
								<button className="btn glow" style={{ marginTop: 12, fontSize: 19, width: 170 }} onClick={() => act({ t: 'continue' })}>
									Continue
								</button>
							</>
						) : (
							<>
								<div style={{ fontSize: 15, marginTop: 6 }}>Tap cards to commit, then reveal a token. Other investigators here may each commit one card.</div>
								{t.autoFailOn && <div style={{ fontSize: 14, color: '#8b1e1e' }}>Revealing {t.autoFailOn.replace('_', ' ')} fails automatically.</div>}
								{fast.length > 0 && (
									<div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginTop: 8 }}>
										{fast.map((f) => (
											<button key={`${f.uid}-${f.ab}`} className="btn small" disabled={!f.ok} onClick={() => act({ t: 'ability', uid: f.uid, ab: f.ab })}>
												{card(f.code).name}: {strip(f.label).split(':').slice(1).join(':').slice(0, 40) || 'use'}
											</button>
										))}
									</div>
								)}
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
							</>
						)}
					</div>
				</div>
			</div>
		</div>
	)
}

// ---------------------------------------------------------------- prompts
function Parch({ title, sub, children, w = 640 }: { title: string; sub?: string; children: ReactNode; w?: number }) {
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

function PromptLayer({ g, act, mull, picked, me }: { g: Game; act: Act; mull: number[]; picked: number[]; me: Investigator }) {
	const p = g.prompt!
	switch (p.kind) {
		case 'notice': {
			if (p.style === 'location' || p.style === 'card') {
				const c = card(p.code!) as ReturnType<typeof card> & { flavor?: string; shroud?: number; clues?: number; cluesFixed?: boolean; fight?: number; evade?: number; hp?: number; dmg?: number; hor?: number }
				const stat =
					c.type === 'location'
						? `Shroud ${c.shroud} · ${c.clues ?? 0} Clue${c.clues === 1 ? '' : 's'}${c.cluesFixed ? '' : ' per investigator'}`
						: c.type === 'enemy'
							? `Fight ${c.fight} · Health ${c.hp} · Evade ${c.evade} · ${c.dmg ?? 0} damage, ${c.hor ?? 0} horror`
							: ''
				return (
					<div className="overlay fade-in" onClick={() => act({ t: 'continue' })}>
						<div style={{ display: 'flex', alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
							<div className={'pop' + (c.type === 'enemy' ? ' monster' : '')} style={{ width: 560, height: 400, borderRadius: 6, overflow: 'hidden', border: '2px solid #2a2117', boxShadow: '0 10px 40px #000', position: 'relative' }}>
								<div key={p.code} className={'creep ' + c.type} style={{ position: 'absolute', inset: 0 }}>
									<Art code={p.code!} style={{ width: '100%', height: '100%' }} onClick={() => openZoom(p.code!)} />
								</div>
								<div className="title" style={{ position: 'absolute', top: 0, left: 0, right: 0, textAlign: 'center', fontSize: 30, padding: '6px 0', background: 'linear-gradient(#efe4cbee, #ddcca8dd)', color: '#2a2117' }}>
									{c.name}
								</div>
							</div>
							<div key={p.code} className={'parch pop' + (c.type === 'enemy' ? ' late' : '')} style={{ width: 520, marginLeft: -10 }}>
								<div className="head">
									<span className="stars" style={{ left: 14 }}>
										✶ ✶
									</span>
									<span className="stars" style={{ right: 14 }}>
										✶ ✶
									</span>
									<h2>{c.type[0].toUpperCase() + c.type.slice(1)}</h2>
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
				<div className="overlay fade-in">
					<div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
						{p.code &&
							(p.style === 'act' || p.style === 'agenda' ? (
								<div className="frame" style={{ position: 'relative', width: 300, height: 420, padding: 0, overflow: 'hidden' }}>
									<Art code={p.code} style={{ width: '100%', height: '100%' }} />
								</div>
							) : (
								<CardView code={p.code} back={p.back} w={360} />
							))}
						<Parch title={p.title} sub={p.style === 'story' ? GUIDE[g.scenario].name : p.style === 'agenda' ? 'Agenda advances' : p.style === 'act' ? 'Act advances' : undefined} w={p.code ? 520 : 680}>
							{story && <div className="story">{strip(story)}</div>}
							{p.text && <div className="story" style={{ marginTop: story ? 12 : 0, fontWeight: story ? 600 : 400 }}>{strip(p.text)}</div>}
							<button className="btn glow" style={{ marginTop: 14, fontSize: 20, width: 170 }} onClick={() => act({ t: 'continue' })}>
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
					<div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
						<CardView code={p.code} w={240} />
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
			const back = canCancel(g) ? () => act({ t: 'cancel' }) : p.optional ? () => act({ t: 'choose', id: 'skip' }) : null
			return (
				<div className="overlay fade-in" onClick={(e) => e.target === e.currentTarget && back?.()}>
					<Parch title={g.invs[p.inv]?.name ?? 'Choose'} sub="Choose" w={p.options.some((o) => o.code) ? 860 : 600}>
						<div style={{ fontSize: 19, marginBottom: 6 }}>{p.title}</div>
						{p.text && <div style={{ fontSize: 15, marginBottom: 10 }}>{p.text}</div>}
						<div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: 'center' }}>
							{p.options.map((o) =>
								o.code && !o.disabled ? (
									<div key={o.id} style={{ textAlign: 'center', width: 130 }}>
										<CardView code={o.code} w={130} onClick={() => act({ t: 'choose', id: o.id })} />
										<div style={{ fontSize: 14, marginTop: 4 }}>{o.label}</div>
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
			const sk = soakers(i)
			return (
				<div className="overlay fade-in">
					<Parch title="Assign Damage and Horror" sub={p.source} w={900}>
						<div style={{ fontSize: 18, marginBottom: 10 }}>
							Left to assign: <b style={{ color: '#8b1e1e' }}>{p.damage} damage</b> · <b style={{ color: '#1e4a8b' }}>{p.horror} horror</b>
						</div>
						<div style={{ display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap' }}>
							{[{ uid: 'inv' as const, code: i.code, info: `${i.hp - i.damage}♥ ${maxSan(g, i) - i.horror}☁` }, ...sk.map((c) => ({ uid: c.uid, code: c.code, info: `${(PCARDS[c.code].hp ?? 0) - c.damage}♥ ${(PCARDS[c.code].san ?? 0) - c.horror}☁` }))].map((x) => {
								const pc = PCARDS[x.code]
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
	if (pop.kind === 'loc') {
		const l = g.locs.find((x) => x.id === pop.id)!
		code = l.code
		back = !l.revealed
		info = (
			<div>
				Shroud {shroud(g, l)} · {l.clues} clue{l.clues === 1 ? '' : 's'}
				{l.flood ? ` · ${l.flood === 2 ? 'fully' : 'partially'} flooded` : ''}
			</div>
		)
		buttons.push(
			<button key="inv" className="btn" disabled={!can} onClick={() => go({ t: 'investigate' })}>
				Investigate ({skillValue(g, me, 'i', 'investigate')} vs {shroud(g, l)})
			</button>,
		)
		for (const ab of locAbilities(g, me))
			buttons.push(
				<button key={ab.what} className="btn glow" disabled={!myTurn || (ab.action && me.actions < 1)} onClick={() => go({ t: 'loc', loc: l.id, what: ab.what })}>
					{ab.action ? '➤ ' : '⚡ '}
					{ab.label}
				</button>,
			)
	}
	if (pop.kind === 'resident') {
		code = pop.code
		const rel = g.vale?.rel[RESIDENT_KEY[code]] ?? 0
		const here = residentsAt(g, me.loc).some((r) => r.code === code)
		info = <div>{here ? 'Here with you.' : 'Elsewhere in the Vale.'}{rel ? ` Relationship Level +${rel} this prelude.` : ''}</div>
		const opt = parleyOptions(g, me).find((o) => o.code === code)
		if (opt)
			buttons.push(
				<button key="parley" className="btn glow" style={{ whiteSpace: 'normal', fontSize: 15 }} disabled={!myTurn || !opt.ok} onClick={() => go({ t: 'parley', code })} title={opt.why}>
					{opt.label}
				</button>,
			)
		else if (here) buttons.push(<div key="done" className="muted">You've already read this resident's codex entry.</div>)
	}
	if (pop.kind === 'enemy') {
		const e = g.enemies.find((x) => x.uid === pop.uid)
		if (!e) return null
		code = e.code
		info = (
			<div>
				Fight {enemyStat(g, e, 'fight')} · Evade {enemyStat(g, e, 'evade')} · Health {enemyHp(g, e) - e.damage}/{enemyHp(g, e)}
				{e.engaged != null ? ` · engaged with ${g.invs[e.engaged].name}` : ''}
				{e.exhausted ? ' · exhausted' : ''}
			</div>
		)
		const fightable = fightTargets(g, me).includes(e)
		buttons.push(
			<button key="f" className="btn" disabled={!can || !fightable} onClick={() => go({ t: 'fight', enemy: e.uid })}>
				Fight ({skillValue(g, me, 'c', 'fight')} vs {enemyStat(g, e, 'fight')})
			</button>,
			<button key="e" className="btn" disabled={!can || e.engaged !== me.idx} onClick={() => go({ t: 'evade', enemy: e.uid })}>
				Evade ({skillValue(g, me, 'a', 'evade')} vs {enemyStat(g, e, 'evade')})
			</button>,
		)
		if (e.loc === me.loc && e.engaged !== me.idx)
			buttons.push(
				<button key="g" className="btn" disabled={!can} onClick={() => go({ t: 'engage', enemy: e.uid })}>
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
	if (pop.kind === 'asset') {
		const c = me.play.find((x) => x.uid === pop.uid)
		if (!c) return null
		code = c.code
		info = (
			<div>
				{c.uses > 0 && `${c.uses} ${c.useKind} · `}
				{PCARDS[c.code]?.hp != null && `${(PCARDS[c.code].hp ?? 0) - c.damage} health · `}
				{PCARDS[c.code]?.san != null && `${(PCARDS[c.code].san ?? 0) - c.horror} sanity · `}
				{c.exhausted ? 'exhausted' : 'ready'}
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
						: ''
		if (label)
			buttons.push(
				<button key="t" className="btn" disabled={!myTurn} onClick={() => go({ t: 'threat', uid: t.uid })}>
					{label}
				</button>,
			)
	}
	return (
		<div className="overlay" onClick={close}>
			<div className="frame pop" style={{ position: 'relative', display: 'flex', gap: 16, padding: 18 }} onClick={(e) => e.stopPropagation()}>
				<CardView code={code} back={back} w={220} />
				<div style={{ width: 300, display: 'flex', flexDirection: 'column', gap: 8 }}>
					<div className="title gold" style={{ fontSize: 22 }}>
						{back ? 'Tidal Tunnel' : card(code).name}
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
	const Row = ({ label, what, value }: { label: string; what: 'res' | 'clue' | 'dmg' | 'hor' | 'action'; value: number }) => (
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
			{void g}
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
}: {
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
		<div className="overlay" style={{ zIndex: 48 }} onClick={() => setWhich(null)}>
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
						<button className="btn" onClick={onHome}>
							Save and quit to title
						</button>
						<button className="btn" onClick={() => confirm('Abandon this game and start a new one?') && onNew()}>
							New game
						</button>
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
						{!g.vale && (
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
function ValeEnd({ g, onHome, onNew }: { g: Game; onHome: () => void; onNew: () => void }) {
	const o = g.over!
	const v = g.vale!
	const guide = GUIDE[g.scenario]
	const res = guide.resolutions.find((r) => r.id === o.resolution)
	const [pick, setPick] = useState<string | null>(loadValeLog()?.nextSurvey ?? null)
	const choose = (id: string) => {
		setPick(id)
		saveValeLog({ updated: Date.now(), investigators: g.invs.map((i) => i.code), rel: v.rel, added: v.added, why: v.why, nextSurvey: id })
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
							{guide.story.survey_preparations?.bullets?.map((b) => (
								<div key={b}>• {strip(b)}</div>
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
						{pick && (
							<div style={{ marginTop: 8, textAlign: 'center' }}>
								Recorded: you will survey <b>{GUIDE[pick]?.name}</b> next. That scenario is still being built — your relationships and chaos bag are saved for it.
							</div>
						)}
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

function EndScreen({ g, onHome, onNew }: { g: Game; onHome: () => void; onNew: () => void }) {
	if (g.vale) return <ValeEnd g={g} onHome={onHome} onNew={onNew} />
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

export type { Skill }
