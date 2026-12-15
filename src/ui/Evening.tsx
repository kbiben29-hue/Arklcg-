// The Feast of Hemlock Vale — Prelude: The First Evening. Dinner in the Commons, told in parchment windows over the
// hall at dusk. The choices are the residents' cards; the running campaign log sits on the left.
import { useEffect, useMemo, useRef, useState } from 'react'
import { GUIDE, PCARDS } from '../data/data'
import { eveAnswer, eveApply, eveStart, EVE_CARDS, residentName, type Eve, type EveLog } from '../engine/evening'
import { loadEvening, loadValeLog, saveEvening, saveValeLog } from '../store'
import { Art, CardView, CROP, strip } from './Card'
import { play } from './sound'

/** The campaign log as The First Evening reads it. */
function eveLog(): EveLog | null {
	const l = loadValeLog()
	if (!l?.decks) return null
	return {
		investigators: l.investigators,
		names: l.investigators.map((c) => PCARDS[c]?.name ?? c),
		rel: l.rel,
		flags: l.flags ?? [],
		areas: l.areas ?? [],
		added: l.added,
	}
}

export function Evening({ onHome, onHollow }: { onHome: () => void; onHollow?: () => void }) {
	const log = useMemo(eveLog, [])
	const key = useMemo(() => loadValeLog()?.updated ?? 0, [])
	const [e, setE] = useState<Eve | null>(() => {
		if (!log) return null
		const saved = loadEvening<{ key: number; e: Eve }>()
		return saved && saved.key === key ? saved.e : eveStart(log)
	})
	const [saved, setSaved] = useState(false)
	const prev = useRef(e)

	useEffect(() => {
		if (!e) return
		saveEvening({ key, e })
		const a = prev.current
		prev.current = e
		if (!a || a === e) return
		// a friendship made, a note written, a page turned
		const rel = (x: Eve) => Object.values(x.out.rel).reduce((n, v) => n + v, 0)
		if (rel(e) > rel(a)) play('chime', 0.25)
		if (e.out.flags.length > a.out.flags.length || e.out.adds.length > a.out.adds.length) play('paper', 0.1)
		if (e.page?.kind === 'story') play('page')
		if (a.page?.kind === 'choose' && a.page.title.includes('honeyed')) play('clink', 0.05)
	}, [e, key])

	// the evening is over: write the campaign log once
	useEffect(() => {
		if (!e?.done || saved) return
		const l = loadValeLog()
		if (l && !(l.flags ?? []).includes('first_evening')) saveValeLog({ ...eveApply(l, e.out), updated: Date.now() })
		saveEvening(null)
		setSaved(true)
		play('swell')
	}, [e?.done, saved, e])

	if (!e || !log)
		return (
			<div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
				<div className="frame" style={{ position: 'relative', padding: 24, width: 520, textAlign: 'center' }}>
					<div className="title gold" style={{ fontSize: 24 }}>The First Evening</div>
					<p>There is no Hemlock Vale campaign log in this browser yet. Play the prelude and Written in Rock first.</p>
					<button className="btn" onClick={onHome}>Title screen</button>
				</div>
			</div>
		)

	const answer = (id: string) => setE((x) => (x ? eveAnswer(x, id) : x))
	const p = e.page
	const guide = GUIDE.the_first_evening
	const story = p?.story ? guide.story[p.story]?.text : p?.title === 'Resolution 1' ? guide.resolutions[0].text : undefined
	const cards = p?.options?.filter((o) => o.code) ?? []
	const wide = cards.length > 3

	return (
		<div style={{ position: 'absolute', inset: 0 }}>
			<Art code={EVE_CARDS.commons} crop={CROP.location} style={{ position: 'absolute', inset: 0, filter: 'brightness(0.5) saturate(1.25) sepia(0.35) hue-rotate(-12deg)' }} />
			<div className="dusk" />
			<div className="embers" aria-hidden>
				{Array.from({ length: 14 }, (_, k) => (
					<span key={k} style={{ left: `${(k * 37) % 100}%`, animationDelay: `${(k * 1.3) % 9}s`, animationDuration: `${8 + (k % 5)}s` }} />
				))}
			</div>
			<div style={{ position: 'absolute', left: 16, top: 10 }}>
				<div className="title" style={{ fontSize: 15, color: '#e8dcc0', letterSpacing: 2 }}>{guide.header} · Day One, dusk</div>
				<div className="title gold" style={{ fontSize: 30, textShadow: '0 2px 10px #000' }}>The First Evening</div>
			</div>
			<button className="btn" style={{ position: 'absolute', right: 12, top: 12 }} onClick={onHome}>
				Title screen
			</button>
			<Tally e={e} />

			{p && (
				<div key={(p.story ?? p.title) + (p.who ?? '')} className="fade-in v-scene" style={{ position: 'absolute', left: 250, right: 20, top: 74, bottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
					{p.code && !cards.length && (
						<div className="pop" style={{ flex: 'none' }}>
							<CardView code={p.code} w={PCARDS[p.code]?.type === 'investigator' ? 330 : 250} />
						</div>
					)}
					<div className="parch pop" style={{ width: p.kind === 'story' ? 640 : wide ? 960 : 760, maxHeight: 620, display: 'flex', flexDirection: 'column' }}>
						<div className="head">
							<span className="stars" style={{ left: 14 }}>✶ ✶</span>
							<span className="stars" style={{ right: 14 }}>✶ ✶</span>
							<h2 style={{ fontSize: 26 }}>{p.kind === 'story' ? p.title : p.who != null ? log.names[p.who] : 'The First Evening'}</h2>
							<h3>{p.kind === 'story' ? guide.name : 'Choose'}</h3>
						</div>
						<div className="body scroll" style={{ overflowY: 'auto' }}>
							{p.kind === 'story' ? (
								<>
									{story && <div className="story">{strip(story)}</div>}
									{p.text && <div className="story" style={{ marginTop: 10, fontWeight: 600 }}>{strip(p.text)}</div>}
									<button className="btn glow" style={{ marginTop: 14, fontSize: 20, width: 170 }} onClick={() => answer('continue')}>
										Continue
									</button>
								</>
							) : (
								<>
									<div style={{ fontSize: 19, marginBottom: 4 }}>{cap(p.who != null ? p.title.replace(`${log.names[p.who]}: `, '') : p.title)}</div>
									{p.text && <div style={{ fontSize: 15, marginBottom: 10, color: '#4a3c28' }}>{p.text}</div>}
									<div style={{ display: 'flex', flexWrap: 'wrap', gap: wide ? 10 : 16, justifyContent: 'center' }}>
										{p.options!.map((o) =>
											o.code ? (
												<div key={o.id} style={{ width: wide ? 140 : 170, textAlign: 'center', opacity: o.disabled ? 0.35 : 1 }} title={o.disabled ? 'Not available' : o.label}>
													<CardView code={o.code} w={wide ? 140 : 170} onClick={o.disabled ? undefined : () => answer(o.id)} />
													<div style={{ fontSize: 14, marginTop: 4, fontStyle: 'italic', lineHeight: 1.15 }}>{o.label}</div>
													{o.sub && <div style={{ fontSize: 12, color: '#5c4a2c', lineHeight: 1.15, marginTop: 2 }}>{o.sub}</div>}
												</div>
											) : (
												<button key={o.id} className="btn" disabled={o.disabled} style={{ fontSize: 17, fontStyle: 'italic' }} onClick={() => answer(o.id)}>
													{o.label}
												</button>
											),
										)}
									</div>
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
							<h2 style={{ fontSize: 26 }}>The night ahead</h2>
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
								Next in the campaign:{' '}
								{e.out.next === 'the_twisted_hollow' ? 'Night 1, The Twisted Hollow.' : `a night survey (${GUIDE[e.out.next ?? '']?.name ?? ''}) — still being built.`}
							</div>
							<div style={{ textAlign: 'center', marginTop: 14, display: 'flex', gap: 10, justifyContent: 'center' }}>
								<button className={'btn' + (e.out.next === 'the_twisted_hollow' && onHollow ? '' : ' glow')} style={{ fontSize: 19 }} onClick={onHome}>
									Title screen
								</button>
								{e.out.next === 'the_twisted_hollow' && onHollow && saved && (
									<button className="btn glow" style={{ fontSize: 19 }} onClick={onHollow}>
										Into the Western Woods →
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

/** Tonight so far: relationships raised, notes written, bonus experience. */
function Tally({ e }: { e: Eve }) {
	const rel = Object.entries(e.out.rel)
	const notes = e.out.flags.filter((f) => !f.startsWith('ate:'))
	const ate = e.out.flags.filter((f) => f.startsWith('ate:')).map((f) => PCARDS[f.slice(4)]?.name)
	return (
		<div className="frame v-tally" style={{ left: 12, top: 74, width: 226, bottom: 70, padding: '10px 12px', fontSize: 14, lineHeight: 1.3, overflowY: 'auto' }}>
			<div className="title gold" style={{ fontSize: 18 }}>Tonight</div>
			<div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', margin: '6px 0' }}>
				{e.log.investigators.map((c, k) => (
					<Art key={c + k} code={c} crop={CROP.portrait} style={{ width: 40, height: 46, borderRadius: 3, border: '1.5px solid var(--gold-dim)' }} />
				))}
			</div>
			<div className="muted">Seats taken: {e.seats.length ? e.seats.map((s) => ({ theta: 'Θ', delta: 'Δ', sigma: 'Σ', omega: 'Ω', gamma: 'Γ', pi: 'Π' })[s]).join(' ') : '—'}</div>
			{rel.length > 0 && (
				<div style={{ marginTop: 8 }}>
					{rel.map(([k, n]) => (
						<div key={k}>
							<span style={{ color: '#f5e2a8' }}>♥</span> {residentName(k)} +{n}
						</div>
					))}
				</div>
			)}
			{e.out.bonus > 0 && <div style={{ marginTop: 8 }}>✦ Bonus XP: {e.out.bonus} each <span className="muted">(locked)</span></div>}
			{ate.length > 0 && <div style={{ marginTop: 8 }} className="muted">Finished their meal: {ate.join(', ')}</div>}
			{notes.length > 0 && (
				<div style={{ marginTop: 8 }}>
					{notes.map((n) => (
						<div key={n} style={{ fontStyle: 'italic' }}>
							✎ {e.out.notes.find((x) => x.toLowerCase().includes(n.split('_').slice(0, 2).join(' ')))?.replace(/^In .*?Notes: /, '') ?? n.replace(/_/g, ' ')}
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
