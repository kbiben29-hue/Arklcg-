import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { play } from './sound'
import { ENC, PCARDS, card, img, imgBuild } from '../data/data'

/** Written in Rock's and The Twisted Hollow's locations: ArkhamDB has their sides swapped (or missing); arkham.build
 * has both sides right. The Ursine Hybrid and the unlit Vale Lanterns exist only on arkham.build. */
const BUILD_ONLY_SETS = ['written_in_rock', 'horrors_in_the_rock', 'the_twisted_hollow']
const BUILD_ONLY_CODES = ['10607b', '10610b', '10611b']
const buildOnly = (code: string) => {
	if (BUILD_ONLY_CODES.includes(code)) return true
	const c = ENC[code]
	// Hemlock House: the double-sided rooms (Dormant / Living), the story card and the Shapeless Cellar
	if (c?.set === 'hemlock_house' && c.type !== 'enemy' && c.type !== 'treachery') return true
	// The Longest Night: the Farmhouse, the Atwood Farm and the Outer Fields, agenda and act (ArkhamDB swaps the sides)
	if (c?.set === 'the_longest_night' && c.type !== 'enemy' && c.type !== 'treachery') return true
	// The Silent Heath: the locations, agendas, acts and Crystal Remains (arkham.build has both sides right)
	if (c?.set === 'the_silent_heath' && c.type !== 'enemy' && c.type !== 'treachery') return true
	return !!c && c.type === 'location' && BUILD_ONLY_SETS.includes(c.set)
}

/** Traces to Nowhere's double-sided cards (scenario reference, agendas, acts, locations with a story side, the Abductor /
 * Dimensional Shambler and the culprits): arkham.build first, then ArkhamDB — whether ArkhamDB swaps their sides like
 * other recent double-sided cards couldn't be checked. */
const buildFirst = (code: string) => {
	const c = ENC[code]
	if (!c || (c.set !== 'traces_to_nowhere' && c.set !== 'dimensional_madness')) return false
	return ['scenario', 'agenda', 'act', 'location', 'story'].includes(c.type) || /^730(19|20|21|53)/.test(code)
}

/** Card picture with fallbacks: .png → .jpg → other printings → a text card. */
export function useImage(code: string, back = false): string | null {
	return usePicture(code, back).src
}
function usePicture(code: string, back = false): { src: string | null; missing: boolean } {
	// reprinted investigators' pictures can be stored sideways, so show the oldest printing first
	const pc = PCARDS[code]
	const alts =
		pc?.type === 'investigator'
			? [code, ...(pc.alt ?? [])].sort((a, b) => Number(a.startsWith('12')) - Number(b.startsWith('12')) || a.localeCompare(b))
			: [code, ...(pc?.alt ?? [])]
	// newer cycles (Hemlock Vale on) are stored on ArkhamDB as .jpg; try that first for them
	const jpgFirst = (c: string) => {
		const n = parseInt(c, 10)
		return n >= 10000 && n < 90000
	}
	// ArkhamDB has no picture for a few hundred cards (Custom Grip, much of Hemlock Vale…): arkham.build's image
	// bucket has them all, so it is the last resort for each printing
	const urls = buildOnly(code)
		? [imgBuild(code, back)]
		: buildFirst(code)
			? [imgBuild(code, back), img(code, back).replace('.png', '.jpg'), img(code, back)]
			: alts.flatMap((c) => [
				...(jpgFirst(c) ? [img(c, back).replace('.png', '.jpg'), img(c, back)] : [img(c, back), img(c, back).replace('.png', '.jpg')]),
				imgBuild(c, back),
			])
	const [n, setN] = useState(0)
	const [ok, setOk] = useState<string | null>(null)
	useEffect(() => {
		setN(0)
		setOk(null)
	}, [code, back])
	useEffect(() => {
		if (n >= urls.length) return
		const im = new Image()
		im.onload = () => setOk(urls[n])
		im.onerror = () => setN((x) => x + 1)
		im.src = urls[n]
		return () => {
			im.onload = null
			im.onerror = null
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [n, code, back])
	return { src: ok, missing: n >= urls.length }
}

/** An unrevealed location whose back has no picture anywhere (ordinary locations of Traces to Nowhere, the Hideouts,
 * the Vale…), or whose back is a story that must not be spoiled: `unseen`, shown as its own art without any text. */
const storyBack = (code: string) => {
	const link = (ENC[code] as { link?: string } | undefined)?.link
	return !!link && ENC[link]?.type === 'story'
}
function useSide(code: string, back: boolean) {
	const place = back && ENC[code]?.type === 'location'
	const spoiler = place && storyBack(code)
	const side = usePicture(code, back && !spoiler)
	const unseen = place && (spoiler || side.missing)
	const front = usePicture(code)
	return { src: unseen ? front.src : side.src, unseen }
}

export const strip = (t?: string) =>
	(t ?? '')
		.replace(/<\/?b>/g, '')
		.replace(/<\/?i>/g, '')
		.replace(/\[\[([^\]]+)\]\]/g, '$1')
		.replace(/\[(\w+)\]/g, (_, k) => SYM[k] ?? `[${k}]`)
		.replace(/<[^>]+>/g, '')

export const SYM: Record<string, string> = {
	action: '➤',
	fast: '⚡',
	free: '⚡',
	reaction: '↺',
	willpower: '✦W',
	intellect: '✦I',
	combat: '✦C',
	agility: '✦A',
	wild: '?',
	skull: '☠',
	cultist: '⛧',
	tablet: '▤',
	elder_thing: '✺',
	auto_fail: '✖',
	elder_sign: '✪',
	per_investigator: '👤',
	guardian: 'Guardian',
	seeker: 'Seeker',
	rogue: 'Rogue',
	mystic: 'Mystic',
	survivor: 'Survivor',
	curse: 'curse',
	bless: 'bless',
	codex: '❖ codex',
	day: '☀',
	night: '☾',
}

export function CardView({
	code,
	w = 120,
	back = false,
	onClick,
	className = '',
	style,
	children,
	zoom = true,
}: {
	code: string
	w?: number
	back?: boolean
	onClick?: () => void
	className?: string
	style?: CSSProperties
	children?: ReactNode
	zoom?: boolean
}) {
	const c = card(code)
	const landscape = c.type === 'investigator' || ((c.type === 'act' || c.type === 'agenda') && !back) || (c.type === 'act' && back) || (c.type === 'agenda' && back)
	const h = landscape ? w * 0.716 : w * 1.396
	const { src, unseen } = useSide(code, back)
	const press = usePress(onClick, zoom ? () => openZoom(code, back) : undefined)
	return (
		<div className={'card ' + className} style={{ width: w, height: h, ...style }} {...press}>
			{unseen ? (
				<div className="unseen">
					{src && <img src={src} alt="" draggable={false} />}
					<b>{(c as { backName?: string }).backName ?? c.name}</b>
					<span>Unrevealed</span>
				</div>
			) : src ? (
				<img src={src} alt={c.name} draggable={false} />
			) : (
				<div className="face">
					<b className="n">{back && (c as { backName?: string }).backName ? (c as { backName?: string }).backName : c.name}</b>
					{strip(back ? (c as { back?: string }).back : c.text)}
				</div>
			)}
			{children}
		</div>
	)
}

/** Part of a card's picture (the art), given as fractions of the card: x, y, width, height. */
export const CROP = {
	location: [0.0, 0.09, 1.0, 0.36],
	enemy: [0.0, 0.59, 1.0, 0.37],
	treachery: [0.0, 0.02, 1.0, 0.48],
	asset: [0.05, 0.08, 0.9, 0.4],
	event: [0.0, 0.02, 1.0, 0.46],
	skill: [0.04, 0.06, 0.92, 0.38],
	investigator: [0.02, 0.16, 0.42, 0.6],
	portrait: [0.03, 0.17, 0.4, 0.62],
	agenda: [0.0, 0.0, 0.42, 1.0],
	act: [0.58, 0.0, 0.42, 1.0],
	scenario: [0.0, 0.1, 1.0, 0.4],
} as const

const LANDSCAPE = new Set(['investigator', 'act', 'agenda'])

/** The art of a card, filling its box without stretching (like object-fit: cover). */
export function Art({
	code,
	crop,
	back = false,
	style,
	className = '',
	children,
	onClick,
}: {
	code: string
	crop?: readonly number[]
	back?: boolean
	style?: CSSProperties
	className?: string
	children?: ReactNode
	onClick?: () => void
}) {
	const c = card(code)
	const box = crop ?? (CROP as Record<string, readonly number[]>)[c.type] ?? CROP.treachery
	const { src, unseen } = useSide(code, back)
	const [x, y, w, h] = box
	const [iw, ih] = LANDSCAPE.has(c.type) ? [419, 300] : [300, 419]
	const R = (w * iw) / (h * ih)
	return (
		<div className={'art ' + (unseen ? 'unseen-art ' : '') + className} style={{ containerType: 'size', ...style }} onClick={onClick}>
			{src && (
				<div
					style={{
						position: 'absolute',
						left: '50%',
						top: '50%',
						transform: 'translate(-50%, -50%)',
						width: `max(100cqw, calc(100cqh * ${R}))`,
						height: `max(100cqh, calc(100cqw / ${R}))`,
						overflow: 'hidden',
					}}
				>
					<img
						src={src}
						alt=""
						draggable={false}
						style={{ width: `${100 / w}%`, height: `${100 / h}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%` }}
					/>
				</div>
			)}
			{children}
		</div>
	)
}

// ---------------------------------------------------------------- hold to read
let zoomSetter: ((z: { code: string; back: boolean } | null) => void) | null = null
export function openZoom(code: string, back = false) {
	if (zoomSetter) play('swish')
	zoomSetter?.({ code, back })
}
export function ZoomLayer() {
	const [z, setZ] = useState<{ code: string; back: boolean } | null>(null)
	useEffect(() => {
		zoomSetter = setZ
		return () => {
			zoomSetter = null
		}
	}, [])
	useEffect(() => {
		if (!z) return
		const dismiss = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return
			event.preventDefault()
			event.stopImmediatePropagation()
			setZ(null)
		}
		window.addEventListener('keydown', dismiss, true)
		return () => window.removeEventListener('keydown', dismiss, true)
	}, [z])
	if (!z) return null
	const c = card(z.code) as ReturnType<typeof card> & { back?: string; backName?: string; flavor?: string }
	return (
		<div className="zoom fade-in" onClick={() => setZ(null)}>
			<CardView code={z.code} back={z.back} w={c.type === 'investigator' || c.type === 'act' || c.type === 'agenda' ? 560 : 400} zoom={false} />
			<div className="text" onClick={(event) => event.stopPropagation()}>
				<b className="title" style={{ fontSize: 22 }}>
					{z.back && c.backName ? c.backName : c.name}
				</b>
				{c.traits && (
					<div>
						<i>{c.traits}</i>
					</div>
				)}
				<div style={{ marginTop: 8 }}>{z.back && c.type === 'location' && (!c.back || storyBack(z.code)) ? 'Not revealed yet. Enter this location to see its other side.' : strip(z.back ? c.back : c.text)}</div>
				{c.type === 'investigator' && c.back && <div style={{ marginTop: 10, fontSize: 14 }}>{strip(c.back)}</div>}
				<button className="btn" style={{ marginTop: 12 }} onClick={() => setZ(null)}>
					Close
				</button>
			</div>
		</div>
	)
}

/** The hold in progress, so a drag (panning the vertical map) can call it off. */
let holding: number | null = null
export function cancelHold() {
	if (holding) clearTimeout(holding)
	holding = null
}

/** Tap = action, hold (or right-click) = read the card. */
export function usePress(onTap?: () => void, onHold?: () => void) {
	const t = useRef<number | null>(null)
	const held = useRef(false)
	const start = () => {
		held.current = false
		if (!onHold) return
		t.current = window.setTimeout(() => {
			held.current = true
			onHold()
		}, 450)
		holding = t.current
	}
	const end = () => {
		if (t.current) clearTimeout(t.current)
		t.current = null
	}
	return {
		onPointerDown: start,
		onPointerUp: end,
		onPointerLeave: end,
		onPointerCancel: end,
		onContextMenu: (e: React.MouseEvent) => {
			e.preventDefault()
			end()
			if (onHold) {
				held.current = true
				onHold()
			}
		},
		onClick: (e: React.MouseEvent) => {
			if (held.current) {
				e.stopPropagation()
				held.current = false
				return
			}
			if (onTap) {
				e.stopPropagation()
				onTap()
			} else if (onHold) {
				e.stopPropagation()
				onHold()
			}
		},
	}
}
