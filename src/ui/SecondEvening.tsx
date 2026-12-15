// The Feast of Hemlock Vale — Prelude: The Second Evening. The dance in the Commons on a rainy night, told in
// parchment windows over the hall: lamps swaying on ribbons, dancers' shadows, rain beyond the open doors. The
// choices are the cards themselves; tonight's tally sits on the left.
import { useEffect, useMemo, useRef, useState } from 'react'
import { GUIDE, PCARDS } from '../data/data'
import { residentName } from '../engine/evening'
import { codexLabel, SEC_CARDS, secAnswer, secApply, secStart, type Sec, type SecLog } from '../engine/secondevening'
import { loadSecond, loadValeLog, saveSecond, saveValeLog } from '../store'
import { Art, CardView, CROP, strip } from './Card'
import { play } from './sound'

/** The campaign log as The Second Evening reads it. */
function secLog(): SecLog | null {
	const l = loadValeLog()
	if (!l?.decks) return null
	return {
		investigators: l.investigators,
		names: l.investigators.map((c) => PCARDS[c]?.name ?? c),
		rel: l.rel,
		flags: l.flags ?? [],
		areas: l.areas ?? [],
	}
}

export function SecondEvening({ onHome, onNight }: { onHome: () => void; onNight?: () => void }) {
	const log = useMemo(secLog, [])
	const key = useMemo(() => loadValeLog()?.updated ?? 0, [])
	const [e, setE] = useState<Sec | null>(() => {
		if (!log) return null
		const saved = loadSecond<{ key: number; e: Sec }>()
		return saved && saved.key === key ? saved.e : secStart(log)
	})
	const [saved, setSaved] = useState(false)
	const prev = useRef(e)

	useEffect(() => {
		if (!e) return
		saveSecond({ key, e })
		const a = prev.current
		prev.current = e
		if (!a || a === e) return
		// a dance shared (the band swells, feet on the boards), a note written, a page turned
		if (e.out.dances > a.out.dances) {
			play('chime', 0.2)
			play('feet', 0.1)
		}
		if (e.out.flags.length > a.out.flags.length || e.out.adds.length > a.out.adds.length) play('paper', 0.1)
		if (e.out.bonus > a.out.bonus) play('offkey', 0.3)
		if (e.page?.kind === 'story') play('page')
		if (e.page?.res === 'R1' && a.page?.res !== 'R1') play('thunder', 0.4)
	}, [e, key])

	// the evening is over: write the campaign log once
	useEffect(() => {
		if (!e?.done || saved) return
		const l = loadValeLog()
		if (l && !(l.flags ?? []).includes('the_second_evening')) saveValeLog({ ...secApply(l, e.out), updated: Date.now() })
		saveSecond(null)
		setSaved(true)
		play('swell')
	}, [e?.done, saved, e])

	if (!e || !log)
		return (
			<div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
				<div className="frame" style={{ position: 'relative', padding: 24, width: 520, textAlign: 'center' }}>
					<div className="title gold" style={{ fontSize: 24 }}>The Second Evening</div>
					<p>There is no Hemlock Vale campaign log in this browser yet. Play the campaign up to Hemlock House first.</p>
					<button className="btn" onClick={onHome}>Title screen</button>
				</div>
			</div>
		)

	const answer = (id: string) => setE((x) => (x ? secAnswer(x, id) : x))
	const p = e.page
	const guide = GUIDE.the_second_evening
	const st = p?.story ? guide.story[p.story] : undefined
	const story = p?.res ? guide.resolutions.find((r) => r.id === p.res)?.text : st?.text
	const cards = p?.options?.filter((o) => o.code) ?? []
	const plain = p?.options?.filter((o) => !o.code) ?? []
	const wide = cards.length > 4
	const who = p?.who != null && p.kind === 'choose' && wide

	return (
		<div style={{ position: 'absolute', inset: 0 }}>
			<Art code={SEC_CARDS.commons} crop={CROP.location} style={{ position: 'absolute', inset: 0, filter: 'brightness(0.42) saturate(1.2) sepia(0.3) hue-rotate(-10deg)' }} />
			<div className="dusk night" />
			<Rainfall />
			<Dancers />
			<Lamps />
			<div style={{ position: 'absolute', left: 16, top: 10 }}>
				<div className="title" style={{ fontSize: 15, color: '#e8dcc0', letterSpacing: 2 }}>{guide.header} · Day Two, a rainy night</div>
				<div className="title gold" style={{ fontSize: 30, textShadow: '0 2px 10px #000' }}>The Second Evening</div>
			</div>
			<button className="btn" style={{ position: 'absolute', right: 12, top: 12 }} onClick={onHome}>
				Title screen
			</button>
			<Tally e={e} />

			{p && (
				<div key={(p.story ?? p.res ?? p.title) + (p.who ?? '') + e.chosen.length} className="fade-in v-scene" style={{ position: 'absolute', left: 250, right: 16, top: 70, bottom: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
					{p.code && !cards.length && (
						<div className="pop" style={{ flex: 'none' }}>
							<CardView code={p.code} w={PCARDS[p.code]?.type === 'investigator' ? 330 : 250} />
						</div>
					)}
					<div className="parch pop" style={{ width: p.kind === 'story' ? 640 : wide ? 1000 : 780, maxHeight: 640, display: 'flex', flexDirection: 'column' }}>
						<div className="head">
							<span className="stars" style={{ left: 14 }}>✶ ✶</span>
							<span className="stars" style={{ right: 14 }}>✶ ✶</span>
							<h2 style={{ fontSize: 26 }}>{p.kind === 'story' ? p.title : p.who != null ? log.names[p.who] : 'The Second Evening'}</h2>
							<h3>{p.kind === 'story' ? guide.name : 'Choose'}</h3>
						</div>
						<div className="body scroll" style={{ overflowY: 'auto' }}>
							{p.kind === 'story' ? (
								<>
									{story && <div className="story">{strip(story)}</div>}
									{st?.bullets && (
										<div className="story" style={{ marginTop: 8, textAlign: 'left', fontWeight: 600 }}>
											{st.bullets.map((b) => (
												<div key={b}>• {strip(b)}</div>
											))}
										</div>
									)}
									<button className="btn glow" style={{ marginTop: 14, fontSize: 20, width: 170 }} onClick={() => answer('continue')}>
										Continue
									</button>
								</>
							) : (
								<>
									<div style={{ fontSize: 19, marginBottom: 4 }}>{cap(p.who != null ? p.title.replace(`${log.names[p.who]}: `, '') : p.title)}</div>
									{p.text && <div style={{ fontSize: 15, marginBottom: who ? 6 : 10, color: '#4a3c28' }}>{p.text}</div>}
									<div style={{ display: 'flex', flexWrap: 'wrap', gap: wide ? '6px 10px' : 16, justifyContent: 'center' }}>
										{cards.map((o) => (
											<div key={o.id} style={{ width: wide ? 118 : 170, textAlign: 'center', opacity: o.disabled ? 0.35 : 1 }} title={o.text ?? o.label}>
												<CardView code={o.code!} w={wide ? (PCARDS[o.code!]?.type === 'investigator' ? 118 : 100) : 170} style={{ margin: '0 auto' }} onClick={o.disabled ? undefined : () => answer(o.id)} />
												<div style={{ fontSize: wide ? 12.5 : 14, marginTop: 3, fontStyle: 'italic', lineHeight: 1.12 }}>{o.label}</div>
												{o.text && <div style={{ fontSize: 11, color: '#3e3020', lineHeight: 1.1, marginTop: 1 }}>{o.text.length > 70 ? o.text.slice(0, o.text.indexOf(',')) + '…' : o.text}</div>}
												{o.sub && <div style={{ fontSize: 11, color: '#7a5a2c', lineHeight: 1.1, marginTop: 1 }}>{o.sub}</div>}
											</div>
										))}
									</div>
									{plain.length > 0 && (
										<div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: cards.length ? 10 : 0 }}>
											{plain.map((o) => (
												<button key={o.id} className="btn" disabled={o.disabled} style={{ fontSize: 17, fontStyle: 'italic' }} onClick={() => answer(o.id)}>
													{o.label}
												</button>
											))}
										</div>
									)}
									{cards.length > 0 && <div className="muted" style={{ fontSize: 12, marginTop: 8, color: '#5c4a2c' }}>Tap a card to choose · hold to read it</div>}
								</>
							)}
						</div>
					</div>
				</div>
			)}

			{e.done && (
				<div className="fade-in v-scene" style={{ position: 'absolute', left: 250, right: 20, top: 74, bottom: 14, display: 'grid', placeItems: 'center' }}>
					<div className="parch pop" style={{ width: 720, maxHeight: 600, display: 'flex', flexDirection: 'column' }}>
						<div className="head">
							<span className="stars" style={{ left: 14 }}>✶ ✶</span>
							<span className="stars" style={{ right: 14 }}>✶ ✶</span>
							<h2 style={{ fontSize: 26 }}>The shortest night</h2>
							<h3>Campaign log</h3>
						</div>
						<div className="body scroll" style={{ overflowY: 'auto', textAlign: 'left', fontSize: 16 }}>
							{e.out.notes.map((n, k) => (
								<div key={k}>• {n}</div>
							))}
							<div style={{ marginTop: 8 }}>
								• Bonus experience this evening: {e.out.bonus} each. Record it as unspent experience, <b>but do not spend any of it until the end of the next scenario.</b>
							</div>
							<div className="muted" style={{ color: '#5c4a2c', marginTop: 10 }}>
								{saved ? 'Saved to your campaign log. ' : ''}
								Next in the campaign: {e.out.next === 'the_longest_night' ? 'Night 2, The Longest Night.' : `a night survey (${GUIDE[e.out.next ?? '']?.name ?? ''}) — still being built.`}
							</div>
							<div style={{ textAlign: 'center', marginTop: 14, display: 'flex', gap: 10, justifyContent: 'center' }}>
								<button className={'btn' + (e.out.next === 'the_longest_night' && onNight && saved ? '' : ' glow')} style={{ fontSize: 19 }} onClick={onHome}>
									Title screen
								</button>
								{e.out.next === 'the_longest_night' && onNight && saved && (
									<button className="btn glow" style={{ fontSize: 19 }} onClick={onNight}>
										The Longest Night →
									</button>
								)}
							</div>
						</div>
					</div>
				</div>
			)}
		</div>
	)
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Tonight so far: partners chosen, dances shared, notes written, bonus experience. */
function Tally({ e }: { e: Sec }) {
	const notes = e.out.flags.filter((f) => !f.endsWith('_crossed_out'))
	return (
		<div className="frame v-tally" style={{ left: 12, top: 74, width: 226, bottom: 70, padding: '10px 12px', fontSize: 14, lineHeight: 1.3, overflowY: 'auto' }}>
			<div className="title gold" style={{ fontSize: 18 }}>Tonight</div>
			<div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', margin: '6px 0' }}>
				{e.log.investigators.map((c, k) => (
					<Art key={c + k} code={c} crop={CROP.portrait} style={{ width: 40, height: 46, borderRadius: 3, border: '1.5px solid var(--gold-dim)' }} />
				))}
			</div>
			<div className="muted">Codex chosen: {e.chosen.length ? e.chosen.map(codexLabel).join(' ') : '—'}</div>
			{e.out.dances > 0 && (
				<div style={{ marginTop: 8 }}>
					<span style={{ color: '#f5e2a8' }}>♪</span> Dances shared: {e.out.dances}
				</div>
			)}
			{e.out.bonus > 0 && <div style={{ marginTop: 8 }}>✦ Bonus XP: {e.out.bonus} each <span className="muted">(locked)</span></div>}
			{e.out.resources > 0 && <div style={{ marginTop: 8 }}>◈ +{e.out.resources} resources next scenario</div>}
			{e.out.flags.filter((f) => f.endsWith('_crossed_out')).map((f) => (
				<div key={f} style={{ marginTop: 6, textDecoration: 'line-through', opacity: 0.8 }}>
					{residentName(f.replace('_crossed_out', ''))}
				</div>
			))}
			{notes.length > 0 && (
				<div style={{ marginTop: 8 }}>
					{notes.map((n) => (
						<div key={n} style={{ fontStyle: 'italic' }}>
							✎ {e.out.notes.find((x) => x.toLowerCase().includes(n.replace(/_/g, ' ')))?.replace(/^In .*?Notes: /, '') ?? cap(n.replace(/_/g, ' '))}
						</div>
					))}
				</div>
			)}
			{e.out.adds.map((a, k) => (
				<div key={k} style={{ marginTop: 6 }}>
					+ {PCARDS[a.code]?.name} → {e.log.names[a.inv]}’s deck
				</div>
			))}
		</div>
	)
}

/** Rain beyond the open barn doors: fine slanted streaks, faint. */
function Rainfall() {
	const drops = useMemo(() => Array.from({ length: 45 }, (_, k) => ({ k, left: ((k * 37) % 103) - 2, d: 0.6 + ((k * 13) % 7) * 0.07, delay: -((k * 0.173) % 1.2), h: 22 + ((k * 11) % 5) * 7, o: 0.08 + ((k * 7) % 5) * 0.03 })), [])
	return (
		<div className="rain" aria-hidden>
			{drops.map((r) => (
				<span key={r.k} style={{ left: `${r.left}%`, height: r.h, opacity: r.o, animationDuration: `${r.d}s`, animationDelay: `${r.delay}s` }} />
			))}
		</div>
	)
}

/** Warm lamps hung from colorful ribbons, swaying a little. */
function Lamps() {
	const lamps = useMemo(() => Array.from({ length: 9 }, (_, k) => ({ k, left: 24 + k * 7.6, drop: 26 + ((k * 17) % 4) * 9, hue: ['#c0504d', '#d9a441', '#6f8fbf', '#8d5aa8', '#5f9e6e'][k % 5], d: 5 + (k % 3) * 1.3 })), [])
	return (
		<div className="lamps" aria-hidden>
			{lamps.map((l) => (
				<span key={l.k} style={{ left: `${l.left}%`, height: l.drop + 8, borderColor: l.hue, animationDuration: `${l.d}s`, animationDelay: `${-l.k * 0.7}s` }} />
			))}
		</div>
	)
}

/** Dancers' shadows sway across the floor: too many of them, and not all quite in time. */
function Dancers() {
	const ds = useMemo(() => Array.from({ length: 10 }, (_, k) => ({ k, left: 6 + k * 9.4, s: 0.8 + ((k * 7) % 4) * 0.12, d: 1.6 + (k % 4) * 0.25, off: k === 6 })), [])
	return (
		<div className="dancers" aria-hidden>
			{ds.map((d) => (
				<span key={d.k} className={d.off ? 'off' : ''} style={{ left: `${d.left}%`, height: Math.round(120 * d.s), width: Math.round(40 * d.s), animationDuration: `${d.off ? 4.3 : d.d}s`, animationDelay: `${-d.k * 0.37}s` }} />
			))}
		</div>
	)
}
