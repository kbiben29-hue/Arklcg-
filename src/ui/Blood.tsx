// Children of Blood: the Prologue, the campaign log, the end of every scenario, and what its tables share (the blood
// tokens sealed on an investigator, the marker next to the act).
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { BLOOD_BLIGHT, CAMPAIGNS, card, COB, ENC, GUIDE, PCARDS } from '../data/data'
import { beneathCount, bloodOn, inBag, isBeast, MONEY, PLANT, plantKey, riverJulia, riverNight, RIVER, type Game, type Investigator } from '../engine/engine'
import { cobApply, cobInterludeDone, cobMayPay, cobMeeting, cobPrologueDone, cobRewards, deckCodes, loadCobLog, saveCobLog, type CobLog, type CobMeeting } from '../store'
import { Art, CardView, CROP, openZoom, strip, usePress } from './Card'
import { BloodToken } from './icons'
import { play } from './sound'

const isHard = (d?: string) => d === 'hard' || d === 'expert'

/** The Miskatonic by moonlight, behind the Prologue and the campaign log. */
export function Moonlit() {
	return (
		<>
			<Art code={CAMPAIGNS.cob.art} crop={[0.03, 0.14, 0.94, 0.26]} style={{ position: 'absolute', inset: 0, filter: 'brightness(0.34) saturate(0.55) contrast(1.2) hue-rotate(-20deg)' }} />
			<div className="cob-moon" aria-hidden />
			<div className="town-fog" aria-hidden>
				<div className="bank" />
				<div className="bank b2" />
				<div className="bank b3" />
			</div>
		</>
	)
}

function Cast({ log }: { log: CobLog }) {
	return (
		<div className="frame v-tally" style={{ left: 12, top: 74, width: 226, bottom: 70, padding: '10px 12px', fontSize: 14, lineHeight: 1.3, overflowY: 'auto' }}>
			<div className="title gold" style={{ fontSize: 18 }}>The investigators</div>
			{log.investigators.map((c, k) => (
				<div key={c + k} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
					<Art code={c} crop={CROP.portrait} style={{ width: 40, height: 46, borderRadius: 3, border: '1.5px solid var(--gold-dim)', flex: 'none' }} />
					<div style={{ minWidth: 0 }}>
						<div>{PCARDS[c]?.name ?? c}</div>
						{log.spendable[k] > 0 && <div className="gold" style={{ fontSize: 12 }}>{log.spendable[k]} experience to spend</div>}
					</div>
				</div>
			))}
			<div className="muted" style={{ marginTop: 10, fontSize: 12, display: 'flex', alignItems: 'center', gap: 5 }}>
				{log.difficulty ?? 'standard'} · <BloodToken size={15} /> {log.blood} in the bag
			</div>
		</div>
	)
}

type Page = { title: string; sub: string; body: ReactNode }
/** The Prologue as parchment pages: the epigraph, Christopher Stern's story, the new rules, the bonus experience of Hard and
 * Expert, then on to Scenario I. The last page writes it into the log. */
export function BloodPrologue({ log, onHome, onNext, onUpgrade }: { log: CobLog; onHome: () => void; onNext: () => void; onUpgrade: () => void }) {
	const [page, setPage] = useState(0)
	const [cur, setCur] = useState(log)
	const [quote, by] = strip(COB.prologue).split(/\n- /)
	const paras = strip(GUIDE.cob_prologue.story.intro.text).split('\n')
	const blood = COB.rules.$blood_tokens_rule
	const story = (from: number, to: number) => <div className="story">{paras.slice(from, to).map((p, k) => <p key={k} style={{ margin: '0 0 10px' }}>{p}</p>)}</div>
	const hard = isHard(log.difficulty)
	const pages: Page[] = [
		{ title: 'A Powerful Hunger', sub: CAMPAIGNS.cob.name, body: <div className="story" style={{ fontStyle: 'italic', padding: '4px 14px' }}>{quote}<div style={{ textAlign: 'right', fontStyle: 'normal', marginTop: 12 }}>{by}</div></div> },
		{ title: 'Prologue', sub: 'The Waterfront District', body: story(0, 5) },
		{ title: 'Christopher Stern', sub: 'Water Street', body: story(5, 99) },
		{
			title: 'Blood Tokens', sub: 'New in this campaign',
			body: (
				<div style={{ fontSize: 16, textAlign: 'left', lineHeight: 1.35 }}>
					<div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
						<BloodToken size={74} />
						<div>
							<b>−1, and reveal another token.</b> If the test fails, one blood token revealed during it is sealed on you: it leaves the bag and sits on your investigator, where many cards will notice it.
						</div>
					</div>
					<ul style={{ paddingLeft: 20, margin: '10px 0 0' }}>
						<li>Never more than 3 on one investigator, or 12 in the bag and sealed together.</li>
						<li>Blood tokens added to the bag stay from scenario to scenario.</li>
						<li><b>Predator:</b> after hunters move, a ready, unengaged predator deals 1 damage to a weaker non-Elite enemy beside it.</li>
						<li><b>Doomed:</b> when this enemy is defeated, 1 doom goes on the agenda. Keep the civilians alive.</li>
					</ul>
					<div className="muted" style={{ color: '#5c4a2c', marginTop: 8 }}>{log.blood ? `You begin with ${log.blood} in the bag (${log.difficulty}).` : `None are in the bag at first (${log.difficulty ?? 'standard'}). ${blood.title} come later.`}</div>
				</div>
			),
		},
		{
			title: `${GUIDE.river_of_blood.header}: ${GUIDE.river_of_blood.name}`, sub: 'Next in the campaign',
			body: (
				<>
					<div className="story">{strip(GUIDE.river_of_blood.story.intro.text).split('\n')[0]}</div>
					{hard && <div style={{ marginTop: 12 }}>{strip(GUIDE.cob_prologue.story.earn_xp.text)}</div>}
				</>
			),
		},
	]
	const last = page === pages.length - 1
	const p = pages[page]
	useEffect(() => {
		if (page > 0) play('page')
		if (last && !cur.flags.includes('cob_prologue')) {
			const next = cobPrologueDone(cur, Date.now())
			saveCobLog(next)
			setCur(next)
			play('swell')
		}
	}, [page, last, cur])
	return (
		<div style={{ position: 'absolute', inset: 0 }}>
			<Moonlit />
			<div style={{ position: 'absolute', left: 16, top: 10 }}>
				<div className="title" style={{ fontSize: 15, color: '#e8cfc4', letterSpacing: 2 }}>{CAMPAIGNS.cob.name}</div>
				<div className="title gold" style={{ fontSize: 30, textShadow: '0 2px 10px #000' }}>Prologue</div>
			</div>
			<button className="btn" style={{ position: 'absolute', right: 12, top: 12 }} onClick={onHome}>
				Title screen
			</button>
			<Cast log={cur} />
			<div key={page} className="fade-in v-scene" style={{ position: 'absolute', left: 250, right: 20, top: 74, bottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
				<div className="parch pop" style={{ width: 680, maxHeight: 620, display: 'flex', flexDirection: 'column' }}>
					<div className="head">
						<span className="stars" style={{ left: 14 }}>✶ ✶</span>
						<span className="stars" style={{ right: 14 }}>✶ ✶</span>
						<h2 style={{ fontSize: 26 }}>{p.title}</h2>
						<h3>{p.sub}</h3>
					</div>
					<div className="body scroll" style={{ overflowY: 'auto' }}>
						{p.body}
						<div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 16 }}>
							{page > 0 && (
								<button className="btn" style={{ fontSize: 18 }} onClick={() => setPage(page - 1)}>
									‹ Back
								</button>
							)}
							{last && cur.spendable.some(Boolean) && (
								<button className="btn" style={{ fontSize: 18 }} onClick={onUpgrade}>
									Upgrade decks
								</button>
							)}
							<button className="btn glow" style={{ fontSize: 19, minWidth: 170 }} onClick={() => (last ? onNext() : setPage(page + 1))}>
								{last ? `${GUIDE.river_of_blood.name} →` : 'Continue'}
							</button>
						</div>
						<div style={{ textAlign: 'center', marginTop: 8, fontSize: 13, color: '#5c4a2c' }}>
							{page + 1} / {pages.length}
						</div>
					</div>
				</div>
			</div>
		</div>
	)
}

/** The campaign log, read-only: the investigators and what they carry, the blood in the bag, the notes. */
export function BloodLog({ log, onClose }: { log: CobLog; onClose: () => void }) {
	const head = (t: string) => <b className="title" style={{ display: 'block', fontSize: 18, margin: '14px 0 4px', borderBottom: '1px solid #0002' }}>{t}</b>
	return (
		<div className="overlay" style={{ zIndex: 60 }} data-back onClick={onClose}>
			<div className="parch pop" style={{ width: 720, maxHeight: 640, display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
				<div className="head">
					<span className="stars" style={{ left: 14 }}>✶ ✶</span>
					<span className="stars" style={{ right: 14 }}>✶ ✶</span>
					<h2 style={{ fontSize: 26 }}>Campaign Log</h2>
					<h3>{CAMPAIGNS.cob.name} · next: {GUIDE[log.step]?.name ?? '—'}</h3>
				</div>
				<div className="body scroll" style={{ overflowY: 'auto', fontSize: 16, textAlign: 'left' }}>
					{head('Investigators')}
					{log.investigators.map((c, k) => (
						<div key={c + k} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '4px 0' }}>
							<Art code={c} crop={CROP.portrait} style={{ width: 40, height: 46, borderRadius: 3, flex: 'none' }} />
							<div style={{ flex: 1, minWidth: 0 }}>
								<b>{PCARDS[c]?.name ?? c}</b>
								<div style={{ fontSize: 13, color: '#4a3c28' }}>
									{log.spendable[k]} experience to spend{log.xp[k] ? ` (${log.xp[k]} more after the interlude)` : ''} · trauma: {log.trauma[k].physical} physical, {log.trauma[k].mental} mental
								</div>
							</div>
							{log.story[k].map((s) => (
								<span key={s} onClick={() => openZoom(s)} style={{ cursor: 'pointer' }} title={card(s).name}>
									<Art code={s} style={{ width: 52, height: 42, borderRadius: 3, border: `2px solid ${s === BLOOD_BLIGHT ? '#9a1d24' : '#8a6a3a'}` }} />
								</span>
							))}
						</div>
					))}
					{head('Chaos Bag')}
					<div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
						{log.blood ? Array.from({ length: log.blood }, (_, k) => <BloodToken key={k} size={26} />) : 'No blood tokens'}
						{log.blood > 0 && <span style={{ marginLeft: 6 }}>{log.blood} of 12 blood tokens</span>}
					</div>
					{log.added.length > 0 && <div>Added for the campaign: {log.added.map((t) => t.replace('_', ' ')).join(', ')}.</div>}
					{head('Campaign Notes')}
					{log.notes.length ? log.notes.map((n, k) => <div key={k}>• {n}</div>) : <i style={{ color: '#5c4a2c' }}>Nothing yet.</i>}
				</div>
				<div style={{ textAlign: 'center', padding: '10px 0 4px' }}>
					<button className="btn" style={{ width: 200, fontSize: 18 }} onClick={onClose}>
						Close
					</button>
				</div>
			</div>
		</div>
	)
}

/** The blood tokens sealed on an investigator, over a corner of their portrait. */
export function Sealed({ g, i, size = 24 }: { g: Game; i: Investigator; size?: number }) {
	const n = bloodOn(g, i)
	if (!n) return null
	return (
		<div className="sealed-blood" title={`${n} blood token${n > 1 ? 's' : ''} sealed on ${i.name}${g.cob ? ' (3 at most)' : ''}`}>
			{Array.from({ length: n }, (_, k) => (
				<BloodToken key={k} size={size} />
			))}
		</div>
	)
}

/** River of Blood, next to the act: day or night, Julia Stern (hidden, or out with her snares), the blood in the bag. */
export function RiverMarker({ g, left, onTap }: { g: Game; left: number; onTap: () => void }) {
	const press = usePress(onTap, onTap)
	const night = riverNight(g)
	const e = riverJulia(g)
	const under = g.locs.reduce((n, l) => n + beneathCount(g, l.id), 0)
	return (
		<div className="frame harper-marker river-marker" style={{ left, top: 6, width: 190, height: 50, padding: '3px 8px 3px 50px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="Day or night · Julia Stern · blood tokens in the chaos bag. Tap: the scenario reference card">
			<div className={'face' + (e ? ' awake' : '')}>
				<Art code={g.river!.julia} crop={CROP.enemy} style={{ width: '100%', height: '100%', filter: e ? undefined : 'grayscale(1) brightness(.28)' }} />
			</div>
			<div className="title" style={{ color: night ? '#f0b0a4' : '#f3dfa8', fontSize: 15, whiteSpace: 'nowrap' }}>
				{night ? '☾' : '☼'} {['Day One', 'Night One', 'Day Two', 'The last night'][Math.min(4, g.agenda.stage) - 1]}
			</div>
			<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4 }}>
				{e ? <span style={{ color: e.snares ? '#a8d8a0' : '#e8a090' }}>{e.snares ? `${e.snares} snare${e.snares > 1 ? 's' : ''}` : 'no snare'}</span> : <span>{under} hidden</span>}
				<span>·</span>
				<BloodToken size={15} /> {inBag(g, 'blood')}
				{g.river!.wounds > 0 && <span title="Damage that returns to Julia on the last night"> · ✹{g.river!.wounds}</span>}
			</div>
		</div>
	)
}

/** The steps of the campaign that can be played so far. */
const NEXT_BUILT = ['river_of_blood', 'new_horizons', 'friends_in_low_places', 'blood_money', 'cob_epilogue']
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
/** A scenario of Children of Blood is over: the resolutions, who takes the story cards, the experience, and (when the guide
 * offers it) experience spent to take a blood token out of the bag. Saved once, with the last button. */
export function BloodEnd({ g, onHome, onNew, onNext, onUpgrade }: { g: Game; onHome: () => void; onNew: () => void; onNext?: () => void; onUpgrade?: () => void }) {
	const o = g.over!
	const guide = GUIDE[g.scenario]
	const chain = (o.chain ?? [o.resolution]).map((id) => guide.resolutions.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => !!r)
	const mark = `${g.scenario}:${g.seed}`
	const log = useMemo(() => {
		const l = loadCobLog()
		return l && l.investigators.length === g.invs.length && g.invs.every((i, k) => l.investigators[k] === i.code) && (l.step === g.scenario || l.flags.includes(mark)) ? l : null
	}, [g, mark])
	const [saved, setSaved] = useState<'yes' | 'no' | 'none'>(() => (log?.flags.includes(mark) ? 'yes' : 'none'))
	const rewards = cobRewards(g)
	const [bearers, setBearers] = useState<Record<string, number>>(() => Object.fromEntries(rewards.map((c, k) => [c, k % g.invs.length])))
	const n = g.invs.length
	const have = g.invs.map((_, k) => (log ? log.spendable[k] + log.xp[k] : 0) + o.xp)
	const [pay, setPay] = useState<number[] | null>(null)
	const price = 2 * n
	const canPay = cobMayPay(g) && sum(have) >= price
	const split = () => {
		const p = have.map((x) => Math.min(2, x))
		for (let k = 0; sum(p) < price; k = (k + 1) % n) if (p[k] < have[k]) p[k]++
		return p
	}
	/** tap an investigator: they pay 1 more, whoever pays most pays 1 less */
	const shift = (k: number) =>
		setPay((p) => {
			if (!p || p[k] >= have[k]) return p
			const from = p.map((v, j) => [v, j] as const).filter(([v, j]) => j !== k && v > 0).sort((x, y) => y[0] - x[0])[0]
			return from ? p.map((v, j) => (j === k ? v + 1 : j === from[1] ? v - 1 : v)) : p
		})
	const record = () => {
		if (!log || saved === 'yes') return
		setSaved(saveCobLog(cobApply(log, g, g.invs.map(deckCodes), { bearers, pay }, Date.now())) ? 'yes' : 'no')
		play('stamp')
	}
	const lines = (o.log ?? []).filter((l) => !l.startsWith('#'))
	const face = (k: number, on: boolean, tap: () => void, note?: string) => (
		<div key={k} role="button" onClick={tap} style={{ cursor: 'pointer', textAlign: 'center', width: 74, opacity: on ? 1 : 0.45 }}>
			<Art code={g.invs[k].code} crop={CROP.portrait} style={{ width: 56, height: 60, margin: '0 auto', borderRadius: 4, border: `3px solid ${on ? '#9a1d24' : '#8a6a3a'}` }} />
			<div style={{ fontSize: 13, lineHeight: 1.1 }}>{note ?? g.invs[k].name.split(' ')[0]}</div>
		</div>
	)
	const next = GUIDE[log && saved === 'yes' ? (loadCobLog()?.step ?? '') : '']
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<div className="parch pop" style={{ width: 860, maxHeight: 650, display: 'flex', flexDirection: 'column' }}>
				<div className="head">
					<span className="stars" style={{ left: 14 }}>✶ ✶</span>
					<span className="stars" style={{ right: 14 }}>✶ ✶</span>
					<h2 style={{ fontSize: 26 }}>{chain[0]?.title ?? 'The End'}</h2>
					<h3>{guide.name}</h3>
				</div>
				<div className="body scroll" style={{ overflowY: 'auto' }}>
					{saved !== 'yes' && chain.map((r) => <div key={r.id} className="story" style={{ whiteSpace: 'pre-line', marginBottom: 8 }}>{strip(r.text)}</div>)}
					<div style={{ textAlign: 'left', fontSize: 16 }}>
						<b>Campaign log</b>
						{lines.map((l) => <div key={l}>{l}</div>)}
						<div>
							Experience: {o.xp} each{g.victory.some((c) => ENC[c]?.victory) ? ` (${[...new Set(g.victory.filter((c) => ENC[c]?.victory))].map((c) => card(c).name).join(', ')})` : ''}.
						</div>
						{g.horizon && saved === 'yes' && <div>The experience is recorded; the interlude says when it may be spent.</div>}
						<div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
							<BloodToken size={20} /> {(o.blood ?? 0) - (pay ? 1 : 0)} blood token{(o.blood ?? 0) - (pay ? 1 : 0) === 1 ? '' : 's'} in the bag from now on.
						</div>
						{g.invs.map((i) => (
							<div key={i.idx}>
								{i.name}: {i.defeated ? 'defeated' : i.resigned ? 'got out' : 'still standing'}
								{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
								{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
								{o.adds?.some((a) => a.inv === i.idx) && <span style={{ color: '#8b1e1e' }}> · now carries The Blood Blight</span>}
							</div>
						))}
					</div>
					{saved !== 'yes' && canPay && (
						<div style={{ marginTop: 10 }}>
							<button className="btn" onClick={() => setPay(pay ? null : split())}>
								{pay ? 'Keep the experience' : `Spend ${price} experience as a group: remove 1 blood token`}
							</button>
							{pay && n > 1 && <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 8 }}>{g.invs.map((_, k) => face(k, pay[k] > 0, () => shift(k), `pays ${pay[k]}`))}</div>}
						</div>
					)}
					{saved !== 'yes' && rewards.length > 0 && (
						<div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, justifyContent: 'center', marginTop: 12 }}>
							{rewards.map((c) => (
								<div key={c} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
									<CardView code={c} w={92} />
									<div>
										<div style={{ fontSize: 15, marginBottom: 4 }}>Who takes {card(c).name}?</div>
										<div style={{ display: 'flex', gap: 4 }}>{g.invs.map((_, k) => face(k, bearers[c] === k, () => setBearers({ ...bearers, [c]: k })))}</div>
									</div>
								</div>
							))}
						</div>
					)}
					<div className="muted" style={{ color: '#5c4a2c', marginTop: 8, fontSize: 14 }}>
						{saved === 'yes' ? 'Saved to your Children of Blood campaign log.' : saved === 'no' ? 'Could not save the campaign log in this browser.' : !log ? 'This game isn’t part of the campaign in your log.' : ''}
					</div>
					<div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 10 }}>
						{saved === 'yes' || !log ? (
							<>
								<button className="btn" onClick={onHome}>
									Title screen
								</button>
								{!log && (
									<button className="btn glow" onClick={onNew}>
										Play again
									</button>
								)}
								{log && onUpgrade && !g.horizon && !g.money && (
									<button className="btn" onClick={onUpgrade}>
										Upgrade decks
									</button>
								)}
								{log && onNext && next && NEXT_BUILT.includes(loadCobLog()?.step ?? '') && (
									<button className="btn glow" onClick={onNext}>
										{next.name} →
									</button>
								)}
							</>
						) : (
							<>
								<button className="btn" onClick={onNew}>
									Play it again
								</button>
								<button className="btn glow" onClick={record}>
									Record it in the log
								</button>
							</>
						)}
					</div>
				</div>
			</div>
		</div>
	)
}

/** What to do now, on the act (River of Blood). */
export function riverHint(g: Game): { text: string; title: string } {
	const have = g.invs.filter((i) => !i.defeated && !i.resigned).reduce((n, i) => n + i.clues, 0)
	const e = riverJulia(g)
	if (g.act.stage === 1) return { text: `◉ ${have} · search a Lair (2)`, title: 'At a Lair with cards beneath it, spend 2 clues as a group (tap the place you are at). When Julia Stern enters play, the act advances' }
	if (!e) return { text: 'Julia is gone', title: '' }
	return e.snares ? { text: `Snared ×${e.snares}: strike now`, title: 'Each time Julia would take damage a snare comes off; without one the damage is 0' } : { text: `◉ ${have} · snare her (${g.invs.length})`, title: 'At Julia Stern’s location, spend 1 clue per investigator as a group: 1 snare. Without a snare she takes no damage' }
}

/** New Horizons, next to the act: the hour, who is in charge, the keys, the evidence, the blood in the bag. */
export function HorizonMarker({ g, left, onTap }: { g: Game; left: number; onTap: () => void }) {
	const press = usePress(onTap, onTap)
	const h = g.horizon!
	const beast = g.enemies.find(isBeast)
	const boss = beast ?? g.enemies.find((e) => e.code === PLANT.javier || e.code === PLANT.watchman)
	const face = beast ? beast.code : h.night ? PLANT.watchman : PLANT.javier
	return (
		<div className="frame harper-marker river-marker" style={{ left, top: 6, width: 190, height: 50, padding: '3px 8px 3px 50px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="New Horizons by day or after dark · the manager’s keys · blood tokens in the chaos bag. Tap: the scenario reference card">
			<div className={'face' + (boss ? ' awake' : '')}>
				<Art code={face} crop={CROP.enemy} style={{ width: '100%', height: '100%', filter: boss ? undefined : 'grayscale(1) brightness(.28)' }} />
			</div>
			<div className="title" style={{ color: h.night ? '#f0b0a4' : '#f3dfa8', fontSize: 15, whiteSpace: 'nowrap' }}>
				{g.act.stage > 1 ? '▼ Under the plant' : h.night ? '☾ After dark' : '☼ The day shift'}
			</div>
			<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4 }}>
				<BloodToken size={15} /> {inBag(g, 'blood')}
				<span style={{ color: g.cob!.used.includes('keys') ? '#e8cf8f' : undefined }}>· {g.cob!.used.includes('keys') ? '⚿ keys' : 'no keys'}</span>
				{h.night && h.door && <span>· door open</span>}
			</div>
		</div>
	)
}
/** What to do now, on the act (New Horizons). */
export function horizonHint(g: Game): { text: string; title: string } {
	const have = g.invs.filter((i) => !i.defeated && !i.resigned).reduce((n, i) => n + i.clues, 0)
	if (g.act.stage === 1) return { text: `◉ ${have} / ${3 * g.invs.length} · to Storage`, title: 'At the end of a round, investigators at Storage may spend the clues as a group to open the hatch. Or resign at the Loading Dock' }
	if (g.act.stage === 2) return { text: `Evidence ${g.act.clues}/2 · ◉ ${have}`, title: 'Under the plant: use the Hidden Laboratory and the Locked Chamber (tap the place you are at), each puts 1 clue on the act. With 2 at the end of a round the way down opens' }
	const lair = g.locs.find((l) => plantKey(l.code) === 'lair')
	return { text: lair?.revealed ? 'Slay the beast' : 'Down the tunnel', title: 'Defeat Zburamoarte (→ Resolution 3), or resign at the Loading Dock (→ Resolution 2)' }
}

/** Scenario II begins with a choice: during the day, or after dark. Two cards, one tap. */
export function BloodChoice({ onHome, onPick }: { onHome: () => void; onPick: (time: 'day' | 'night') => void }) {
	const guide = GUIDE.new_horizons
	const way = (time: 'day' | 'night', title: string, hint: string, about: string) => (
		<div style={{ width: 250, textAlign: 'center' }}>
			<div style={{ display: 'flex', justifyContent: 'center' }}>
				<CardView code={time === 'day' ? PLANT.javier : PLANT.watchman} w={150} onClick={() => onPick(time)} className="ok" />
			</div>
			<div className="title" style={{ fontSize: 20, marginTop: 6 }}>{title}</div>
			<div style={{ fontStyle: 'italic', fontSize: 15 }}>{hint}</div>
			<div style={{ fontSize: 14, color: '#5c4a2c' }}>{about}</div>
		</div>
	)
	return (
		<div style={{ position: 'absolute', inset: 0 }}>
			<Moonlit />
			<button className="btn" style={{ position: 'absolute', right: 12, top: 12, zIndex: 2 }} onClick={onHome}>
				Title screen
			</button>
			<div className="fade-in" style={{ position: 'absolute', inset: '60px 10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
				<div className="parch pop" style={{ width: 760, maxWidth: '100%', maxHeight: '100%', display: 'flex', flexDirection: 'column' }}>
					<div className="head">
						<span className="stars" style={{ left: 14 }}>✶ ✶</span>
						<span className="stars" style={{ right: 14 }}>✶ ✶</span>
						<h2 style={{ fontSize: 26 }}>{guide.name}</h2>
						<h3>{guide.header}</h3>
					</div>
					<div className="body scroll" style={{ overflowY: 'auto' }}>
						<div className="story">{strip(guide.story.intro.text)}</div>
						<div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, justifyContent: 'center', marginTop: 14 }}>
							{way('day', 'Search during the day', 'Prepare to talk your way in.', 'Workers on the floor, and a manager with the keys.')}
							{way('night', 'Search after dark', 'Prepare to fight your way in.', 'An empty plant, more or less, and a watchman.')}
						</div>
					</div>
				</div>
			</div>
		</div>
	)
}

/** Blood Money, next to the act: Priscilla's doubts, the host, the guests who got out, the blood in the bag. */
export function MoneyMarker({ g, left, onTap }: { g: Game; left: number; onTap: () => void }) {
	const press = usePress(onTap, onTap)
	const m = g.money!
	const her = g.enemies.some((e) => e.code === MONEY.priscilla)
	const him = g.enemies.find((e) => e.code === m.howard)
	const act = g.act.stage
	return (
		<div className="frame harper-marker river-marker" style={{ left, top: 6, width: 190, height: 50, padding: '3px 8px 3px 50px', lineHeight: 1.15, cursor: 'pointer' }} {...press} title="Priscilla Thomas · Howard Wilkes · blood tokens in the chaos bag. Tap: the scenario reference card">
			<div className={'face' + (him || (act === 1 && her) ? ' awake' : '')}>
				<Art code={act === 1 ? MONEY.priscilla : m.howard} crop={CROP.enemy} style={{ width: '100%', height: '100%', filter: him || act === 1 ? undefined : 'grayscale(1) brightness(.28)' }} />
			</div>
			<div className="title" style={{ color: act === 3 ? '#f0b0a4' : '#f3dfa8', fontSize: 15, whiteSpace: 'nowrap' }}>
				{act === 1 ? (her ? `Doubts ${m.horror} / 4` : 'No deal') : act === 2 ? 'Where is Wilkes?' : '☾ Bloody night'}
			</div>
			<div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4 }}>
				<BloodToken size={15} /> {inBag(g, 'blood')}
				{act === 3 && <span>· {m.beneath.length} got out</span>}
			</div>
		</div>
	)
}
/** What to do now, on the act (Blood Money). */
export function moneyHint(g: Game): { text: string; title: string } {
	const n = g.invs.length
	const have = g.invs.filter((i) => !i.defeated && !i.resigned).reduce((x, i) => x + i.clues, 0)
	if (g.act.stage === 1) return g.enemies.some((e) => e.code === MONEY.priscilla) ? { text: `◉ ${have} · talk to Priscilla`, title: `Tap Priscilla Thomas at your location (${n} of your own clues and an action). Talk to the other guests first: the tokens they seal on her count as doubts` } : { text: 'Priscilla is gone', title: 'The act advances at the end of the round' }
	if (g.act.stage === 2) return { text: `◉ ${have} / ${3 * n} · Master Bedroom`, title: 'From the Study or the Dining Hall, spend the clues of everyone there to enter the Master Bedroom' }
	return { text: 'Kill Wilkes, or get out', title: 'Defeat Howard Wilkes (→ Resolution 1), or resign at the Foyer (→ Resolution 2). Civilians you get out at the Foyer are worth experience' }
}

/** The interlude, Friends in Low Places: the diner, Charlie Kane (what he does depends on the log), then the party. */
export function BloodInterlude({ log, onHome, onNext, onUpgrade }: { log: CobLog; onHome: () => void; onNext: () => void; onUpgrade: () => void }) {
	const s = GUIDE.friends_in_low_places.story
	const [cur, setCur] = useState(log)
	const [page, setPage] = useState(0)
	const [how, setHow] = useState<CobMeeting | null>(null)
	const paras = strip(s.intro.text).split('\n')
	const prose = (t?: string) => strip(t).split('\n').map((p, k) => <p key={k} style={{ margin: '0 0 10px' }}>{p}</p>)
	const finish = (h: CobMeeting, bearer = 0) => {
		const next = cobInterludeDone(cur, h, bearer, Date.now())
		saveCobLog(next)
		setCur(next)
		play('page')
	}
	const choose = (c: 'thank' | 'join') => {
		const h = cobMeeting(cur, c)
		setHow(h)
		if (h !== 'comes') finish(h)
		else play('page')
	}
	const flees = cobMeeting(cur, 'thank') === 'flees'
	const done = cur.step !== 'friends_in_low_places'
	const btn = (label: string, tap: () => void, glow = false) => (
		<button key={label} className={'btn' + (glow ? ' glow' : '')} style={{ fontSize: 18, minWidth: glow ? 170 : undefined }} onClick={tap}>
			{label}
		</button>
	)
	const way = (c: 'thank' | 'join', code: string, title: string, says: string) => (
		<div key={c} style={{ width: 250, textAlign: 'center' }}>
			<div style={{ display: 'flex', justifyContent: 'center' }}>
				<CardView code={code} w={130} onClick={() => choose(c)} className="ok" />
			</div>
			<div className="title" style={{ fontSize: 19, marginTop: 6 }}>{title}</div>
			<div style={{ fontStyle: 'italic', fontSize: 15 }}>{says}</div>
		</div>
	)
	const body: ReactNode = how ? (
		<>
			<div className="story">
				{prose({ flees: s.intro_4, thank: s.intro_2, comes: s.intro_3, refuses: s.intro_3 }[how].text)}
				{(how === 'comes' || how === 'refuses') && prose(s[how === 'comes' ? 'intro_5' : 'intro_6'].text)}
			</div>
			{how === 'thank' && <b>{strip(s.earn_2_xp.text)}</b>}
			{how === 'flees' && <b>{strip(s.mental_trauma.text)}</b>}
			{how === 'refuses' && <div style={{ fontSize: 14, color: '#5c4a2c' }}>He comes only if you dealt with Julia Stern, completed your search, and nobody carries The Blood Blight.</div>}
			{how === 'comes' && (
				<div style={{ display: 'flex', gap: 16, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', marginTop: 8 }}>
					<CardView code="13105" w={110} />
					{done ? <b>{cur.notes[cur.notes.length - 1]}</b> : (
						<div>
							<div className="title" style={{ fontSize: 18, marginBottom: 6 }}>Who brings Charlie Kane?</div>
							<div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
								{cur.investigators.map((c, k) => (
									<div key={c + k} role="button" onClick={() => finish('comes', k)} style={{ cursor: 'pointer', textAlign: 'center', width: 78 }}>
										<Art code={c} crop={CROP.portrait} style={{ width: 62, height: 68, margin: '0 auto', borderRadius: 4, border: '3px solid #8a6a3a' }} />
										<div style={{ fontSize: 13, lineHeight: 1.1 }}>{PCARDS[c]?.name.split(' ')[0]}</div>
									</div>
								))}
							</div>
						</div>
					)}
				</div>
			)}
		</>
	) : page < 2 ? (
		<div className="story">{(page ? paras.slice(3) : paras.slice(0, 3)).map((p, k) => <p key={k} style={{ margin: '0 0 10px' }}>{p}</p>)}</div>
	) : flees ? (
		<div className="story">There is blood in the chaos bag, and in you: 12 tokens of it. Charlie Kane has noticed.</div>
	) : (
		<div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, justifyContent: 'center' }}>
			{way('thank', cur.investigators[0], 'Thank him, and let him go', '“Thanks for the help, Charlie. If you decide to run again, I’ll be sure to vote for you this time.”')}
			{way('join', '13105', 'Ask him along', '“Why don’t you come with us, Charlie? Let whoever’s after you know you’re not afraid of them.”')}
		</div>
	)
	return (
		<div style={{ position: 'absolute', inset: 0 }}>
			<Moonlit />
			<div style={{ position: 'absolute', left: 16, top: 10 }}>
				<div className="title" style={{ fontSize: 15, color: '#e8cfc4', letterSpacing: 2 }}>{CAMPAIGNS.cob.name}</div>
				<div className="title gold" style={{ fontSize: 30, textShadow: '0 2px 10px #000' }}>Interlude</div>
			</div>
			<button className="btn" style={{ position: 'absolute', right: 12, top: 12 }} onClick={onHome}>
				Title screen
			</button>
			<Cast log={cur} />
			<div key={`${page}${how}`} className="fade-in v-scene" style={{ position: 'absolute', left: 250, right: 20, top: 74, bottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
				<div className="parch pop" style={{ width: 680, maxHeight: 620, display: 'flex', flexDirection: 'column' }}>
					<div className="head">
						<span className="stars" style={{ left: 14 }}>✶ ✶</span>
						<span className="stars" style={{ right: 14 }}>✶ ✶</span>
						<h2 style={{ fontSize: 26 }}>{GUIDE.friends_in_low_places.name}</h2>
						<h3>Velma’s Diner</h3>
					</div>
					<div className="body scroll" style={{ overflowY: 'auto' }}>
						{body}
						<div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 16 }}>
							{!how && page > 0 && btn('‹ Back', () => setPage(page - 1))}
							{!how && page < 2 && btn('Continue', () => (setPage(page + 1), play('page')), true)}
							{!how && page === 2 && flees && btn('Shake his hand', () => choose('thank'), true)}
							{how && done && cur.spendable.some(Boolean) && btn('Upgrade decks', onUpgrade)}
							{how && done && btn(`${GUIDE.blood_money.name} →`, onNext, true)}
						</div>
					</div>
				</div>
			</div>
		</div>
	)
}
