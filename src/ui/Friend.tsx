// Playing with a friend on another device: the invitation (link, QR code, code), who plays whom, and what the table
// shows while it is the friend's move. The connection is in src/net; the friend's own screens are in Guest.tsx.
import { useEffect, useState } from 'react'
import { GUIDE, PCARDS } from '../data/data'
import type { Game } from '../engine/types'
import { cleanCode, joinLink, type Status } from '../net/transport'
import { waitingFor } from '../net/seats'
import type { Friend } from '../net/useFriend'
import type { Party } from '../store'
import { Art, CROP, strip } from './Card'
import { Parch } from './Table'

export interface Seat {
	guest: boolean
	status: Status
	/** does this device play investigator k? */
	mine: (k: number) => boolean
	open?: () => void
}

function Qr({ text }: { text: string }) {
	const [path, setPath] = useState<{ d: string; n: number } | null>(null)
	useEffect(() => {
		let on = true
		void import('qrcode-generator').then(({ default: qrcode }) => {
			const q = qrcode(0, 'M')
			q.addData(text)
			q.make()
			const n = q.getModuleCount()
			let d = ''
			for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`
			if (on) setPath({ d, n })
		}, () => {})
		return () => {
			on = false
		}
	}, [text])
	if (!path) return <div className="qr" />
	return (
		<svg className="qr" role="img" aria-label="QR code of the invitation" viewBox={`-3 -3 ${path.n + 6} ${path.n + 6}`} shapeRendering="crispEdges">
			<path d={path.d} fill="#000" />
		</svg>
	)
}

export function JoinByCode() {
	const [code, setCode] = useState('')
	const go = () => code.length === 6 && location.assign(joinLink(code))
	return (
		<div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
			<input className="search" aria-label="Your friend's code" placeholder="CODE" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} style={{ width: 150, fontSize: 24, textAlign: 'center', letterSpacing: 3 }} value={code} onChange={(e) => setCode(cleanCode(e.target.value))} onKeyDown={(e) => e.key === 'Enter' && go()} />
			<button className={'btn' + (code.length === 6 ? ' glow' : '')} disabled={code.length !== 6} onClick={go}>
				Join
			</button>
		</div>
	)
}

/** The friend window, on the device that runs the game. */
export function FriendPanel({ friend, game, party, onClose }: { friend: Friend; game: Game | null; party: Party; onClose: () => void }) {
	const [copied, setCopied] = useState(false)
	const link = joinLink(friend.code)
	const copy = () =>
		navigator.clipboard?.writeText(link).then(
			() => setCopied(true),
			() => prompt('Copy this link:', link),
		) ?? prompt('Copy this link:', link)
	const share = () => {
		if (!navigator.share) return void copy()
		navigator.share({ title: 'Arkham Horror', text: 'Come and play Arkham Horror with me:', url: link }).catch((e: Error) => (e.name === 'AbortError' ? undefined : void copy()))
	}
	const here = friend.status === 'connected'
	const brought = party.members.filter((m) => m.friend)
	return (
		<div className="overlay" style={{ zIndex: 60 }} data-back onClick={onClose}>
			<div className="frame pop friend-panel" role="dialog" aria-label="Play with a friend" onClick={(e) => e.stopPropagation()}>
				<div className="title gold" style={{ fontSize: 26 }}>
					Play with a friend
				</div>
				<div className="flourish" />
				{!friend.on ? (
					<>
						<p>Each of you plays on your own phone, tablet or computer. The game runs on this one, so keep it open while you play.</p>
						<button className="btn glow" style={{ width: 300, fontSize: 20 }} onClick={friend.invite}>
							Invite a friend
						</button>
						<div className="grp" style={{ margin: '22px 0 10px' }}>OR JOIN A FRIEND'S GAME WITH THEIR CODE</div>
						<JoinByCode />
					</>
				) : (
					<>
						{here ? (
							<>
								<p className="gold" style={{ fontSize: 20 }}>Your friend is here.</p>
								{friend.old && <p>One of you has an older version of the game. Reload the page on both devices.</p>}
								{game && !game.over && (
									<>
										<p style={{ marginBottom: 8 }}>{game.invs.length > 1 ? 'Tap the investigators your friend plays.' : 'This game has one investigator, so your friend can only watch. Start a new one with both of you.'}</p>
										{game.invs.length > 1 && (
											<div style={{ display: 'flex', gap: 14, justifyContent: 'center' }}>
												{game.invs.map((i) => {
													const theirs = friend.codes.includes(i.code)
													return (
														<div key={i.idx} role="button" aria-pressed={theirs} className="card" style={{ cursor: 'pointer', width: 104, background: 'none', boxShadow: 'none' }} onClick={() => friend.toggle(i.code)}>
															<Art code={i.code} crop={CROP.portrait} style={{ width: 104, height: 116, borderRadius: 4, border: `3px solid ${theirs ? '#7fb8c9' : '#8c7347'}` }} />
															<div style={{ fontSize: 14, lineHeight: 1.15, marginTop: 3 }}>{i.name}</div>
															<div style={{ fontSize: 14, color: theirs ? '#9fd4e4' : 'var(--gold)' }}>{theirs ? 'Your friend' : 'You'}</div>
														</div>
													)
												})}
											</div>
										)}
									</>
								)}
								{(!game || game.over || brought.length > 0) && (
									<p className="muted">
										{brought.length
											? `Your friend brings ${brought.map((m) => PCARDS[m.code].name).join(' and ')} to the next campaign or side story you begin.`
											: 'Your friend can pick an investigator and build a deck on their device. It joins yours on the Investigator Selection screen.'}
									</p>
								)}
							</>
						) : (
							<div className="friend-invite">
								<Qr text={link} />
								<div>
									<p style={{ marginTop: 0 }}>{friend.status === 'lost' ? 'Your friend is away. They can come back with the same link; until then you can play for them.' : 'Your friend points their camera at this, opens your link, or types this code:'}</p>
									<div className="title gold friend-code">{friend.code}</div>
									<div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
										<button className="btn glow" onClick={share}>
											Send the invite
										</button>
										<button className="btn" onClick={copy}>
											{copied ? 'Copied' : 'Copy the link'}
										</button>
									</div>
									<p className="muted" role="status">{friend.why ?? (friend.status === 'opening' ? 'Opening the invitation…' : 'Waiting for your friend…')}</p>
								</div>
							</div>
						)}
					</>
				)}
				<div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18 }}>
					{friend.on && (
						<button className="btn" onClick={friend.close}>
							{here ? 'Stop playing together' : 'Cancel the invitation'}
						</button>
					)}
					<button className="btn" onClick={onClose}>
						{here ? 'Back' : 'Close'}
					</button>
				</div>
			</div>
		</div>
	)
}

/** On the table: whose move it is, and whether the friend is still there. */
export function SeatChip({ g, seat }: { g: Game; seat: Seat }) {
	const p = g.prompt
	const here = seat.status === 'connected'
	const theirs = here && p && 'inv' in p && !seat.mine(p.inv)
	const text = !here ? (seat.guest ? 'Reconnecting to your friend…' : seat.status === 'lost' ? 'Your friend is away' : 'Waiting for your friend') : theirs ? waitingFor(g) : p && !('inv' in p) ? 'Either of you can go on' : 'Your move'
	return (
		<div className={'seat-chip' + (here ? (theirs ? ' wait' : ' go') : ' away')} role={seat.open ? 'button' : 'status'} onClick={seat.open}>
			<i /> {text}
		</div>
	)
}

export const WaitNote = () => <div className="wait-note fade-in" role="status">That is your friend's to decide</div>

/** The end of a scenario on the friend's device: what happened. The campaign log is kept on the other one. */
export function GuestEnd({ g }: { g: Game }) {
	const o = g.over!
	const all = GUIDE[g.scenario].resolutions
	const told = (o.chain ?? [o.resolution]).map((id) => all.find((r) => r.id === id)).filter((r) => !!r)
	return (
		<div className="overlay fade-in" style={{ zIndex: 50 }}>
			<Parch title={told[0]?.title ?? 'The End'} sub={GUIDE[g.scenario].name} w={820}>
				{told.map((r) => (
					<div key={r.id} className="story" style={{ marginBottom: 12 }}>
						{strip(r.text)}
					</div>
				))}
				<div style={{ textAlign: 'left', fontSize: 16 }}>
					{o.xp > 0 && <div>Experience earned: {o.xp}</div>}
					{g.invs.map((i) => (
						<div key={i.idx}>
							{i.name}: {i.resigned ? 'escaped' : i.defeated ? 'defeated' : 'made it'}
							{o.trauma[i.idx]?.physical ? ` · ${o.trauma[i.idx].physical} physical trauma` : ''}
							{o.trauma[i.idx]?.mental ? ` · ${o.trauma[i.idx].mental} mental trauma` : ''}
						</div>
					))}
				</div>
				<div style={{ marginTop: 12, fontStyle: 'italic' }}>Your friend's device keeps the campaign log. Stay here for the next scenario.</div>
			</Parch>
		</div>
	)
}
