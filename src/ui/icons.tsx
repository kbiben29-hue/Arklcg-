import type { CSSProperties, ReactElement } from 'react'
import { CLASS_COLOR } from '../data/data'

/** Simple class emblems in the class colours. */
export function ClassIcon({ cls, size = 26, style }: { cls: string; size?: number; style?: CSSProperties }) {
	const c = CLASS_COLOR[cls] ?? '#777'
	const glyph: Record<string, ReactElement> = {
		guardian: <path d="M16 6 L18.6 13 L26 13.2 L20.2 17.8 L22.3 25 L16 20.8 L9.7 25 L11.8 17.8 L6 13.2 L13.4 13 Z" fill="#fff" />,
		seeker: (
			<g fill="none" stroke="#fff" strokeWidth="2">
				<circle cx="16" cy="16" r="7.5" />
				<path d="M8.5 16 h15 M16 8.5 c-4 4 -4 11 0 15 M16 8.5 c4 4 4 11 0 15" />
			</g>
		),
		rogue: <path d="M16 6 L26 16 L16 26 L6 16 Z M16 11 L21 16 L16 21 L11 16 Z" fill="#fff" fillRule="evenodd" />,
		mystic: (
			<g fill="none" stroke="#fff" strokeWidth="2">
				<path d="M16 7 L25 23 H7 Z" />
				<circle cx="16" cy="18" r="3" />
			</g>
		),
		survivor: <path d="M8 9 H24 L21 14 H18 L16 25 L14 14 H11 Z" fill="#fff" />,
		neutral: <circle cx="16" cy="16" r="6" fill="none" stroke="#fff" strokeWidth="2" />,
	}
	return (
		<svg width={size} height={size} viewBox="0 0 32 32" style={style}>
			<circle cx="16" cy="16" r="15" fill={c} stroke="#e8cf8f" strokeWidth="1.2" />
			{glyph[cls] ?? glyph.neutral}
		</svg>
	)
}

const SKILL_COLOR: Record<string, string> = { w: '#5a6fae', i: '#9b6b2e', c: '#a33a3a', a: '#3c8a4c', x: '#888' }
const SKILL_GLYPH: Record<string, string> = { w: '✺', i: '✎', c: '✊', a: '➶', x: '?' }
export function SkillIcon({ s, size = 22 }: { s: string; size?: number }) {
	return (
		<span
			style={{
				width: size,
				height: size,
				borderRadius: '50%',
				background: `radial-gradient(circle at 35% 30%, #fff8, transparent 60%), ${SKILL_COLOR[s]}`,
				display: 'inline-grid',
				placeItems: 'center',
				color: '#fff',
				fontSize: size * 0.58,
				border: '1.5px solid #e8dcc0',
				flex: 'none',
				boxShadow: '0 1px 3px #000',
			}}
		>
			{SKILL_GLYPH[s]}
		</span>
	)
}

const TOKEN_GLYPH: Record<string, string> = { skull: '☠', cultist: '⛧', tablet: '▤', elder_thing: '✺', auto_fail: '✖', elder_sign: '✪' }
export function ChaosToken({ t, size = 70 }: { t: string; size?: number }) {
	const special = TOKEN_GLYPH[t]
	const bg =
		t === 'auto_fail'
			? '#7a1414'
			: t === 'elder_sign'
				? '#1f5a3a'
				: special
					? '#2b2b33'
					: '#7d1f1f'
	return (
		<div
			style={{
				width: size,
				height: size,
				borderRadius: '50%',
				display: 'grid',
				placeItems: 'center',
				background: `radial-gradient(circle at 35% 30%, #fff5, transparent 55%), ${bg}`,
				border: `${size * 0.06}px solid #d8cba7`,
				boxShadow: `0 0 0 ${size * 0.03}px #6b5a38, 0 6px 16px #000a`,
				color: '#f2e8cf',
				fontFamily: 'var(--title)',
				fontSize: special ? size * 0.5 : size * 0.42,
			}}
		>
			{special ?? t}
		</div>
	)
}

export function KeyDot({ k, size = 18 }: { k: string; size?: number }) {
	const col: Record<string, string> = { red: '#c0392b', blue: '#2e6fd0', green: '#2f9e57', yellow: '#d9b21f', purple: '#8e44ad', black: '#222', white: '#eee', '?': '#6b5a38' }
	return (
		<span className="key" style={{ background: col[k], width: size, height: size }} title={k === '?' ? 'facedown key' : `${k} key`}>
			{k === '?' ? '?' : '⚷'}
		</span>
	)
}

export function Bag({ size = 74, glow = false, onClick }: { size?: number; glow?: boolean; onClick?: () => void }) {
	return (
		<div
			onClick={onClick}
			title="Chaos bag"
			style={{
				width: size,
				height: size,
				borderRadius: '50%',
				cursor: onClick ? 'pointer' : 'default',
				background: 'radial-gradient(circle at 40% 35%, #4f9a55, #173d1d 70%)',
				border: '3px solid #c9a560',
				boxShadow: glow ? '0 0 0 3px #2a2a2a, 0 0 26px #8fe39a' : '0 0 0 3px #2a2a2a, 0 6px 16px #000',
				display: 'grid',
				placeItems: 'center',
				transition: 'box-shadow .3s',
			}}
		>
			<svg width={size * 0.66} height={size * 0.66} viewBox="0 0 40 40">
				<g fill="none" stroke="#bfe7b4" strokeWidth="1.6">
					<path d="M20 3 L24.5 15 L37 15.5 L27 23 L30.5 35.5 L20 28 L9.5 35.5 L13 23 L3 15.5 L15.5 15 Z" />
					<circle cx="20" cy="20" r="16" />
				</g>
			</svg>
		</div>
	)
}
