/// <reference types="vite/client" />
import type { CSSProperties } from 'react'

const CLASS_ICONS = new Set(['guardian', 'seeker', 'rogue', 'mystic', 'survivor'])
const SKILL_ICONS: Record<string, string> = { w: 'willpower', i: 'intellect', c: 'combat', a: 'agility', x: 'wild' }
const CHAOS_ICONS: Record<string, string> = {
	skull: 'skull', cultist: 'cultist', tablet: 'tablet', elder_thing: 'elder_thing',
	auto_fail: 'auto_fail', elder_sign: 'elder_sign', bless: 'bless', curse: 'curse',
	'+1': 'chaos-plus-1', '0': 'chaos-0',
	'-1': 'chaos-minus-1', '-2': 'chaos-minus-2', '-3': 'chaos-minus-3', '-4': 'chaos-minus-4',
	'-5': 'chaos-minus-5', '-6': 'chaos-minus-6', '-7': 'chaos-minus-7', '-8': 'chaos-minus-8',
}

function ArkhamIcon({ name, size, label = name.replaceAll('_', ' '), style }: { name: string; size: number; label?: string; style?: CSSProperties }) {
	return (
		<img
			src={`${import.meta.env.BASE_URL}arkham-icons/${name}.png`}
			alt={label}
			width={size}
			height={size}
			draggable={false}
			style={{ objectFit: 'contain', flex: 'none', verticalAlign: 'middle', ...style }}
		/>
	)
}

export function ClassIcon({ cls, size = 26, style }: { cls: string; size?: number; style?: CSSProperties }) {
	return CLASS_ICONS.has(cls) ? (
		<ArkhamIcon name={cls} size={size} style={style} />
	) : (
		<span title="Neutral" aria-label="Neutral" style={{ display: 'inline-grid', placeItems: 'center', width: size, height: size, ...style }}>N</span>
	)
}

export function SkillIcon({ s, size = 22 }: { s: string; size?: number }) {
	return <ArkhamIcon name={SKILL_ICONS[s]} size={size} />
}

export function ChaosToken({ t, size = 70 }: { t: string; size?: number }) {
	const label = t.replaceAll('_', ' ')
	const icon = CHAOS_ICONS[t]
	return icon ? <ArkhamIcon name={icon} size={size} label={label} /> : <span>{label}</span>
}

export function FloodToken({ full, size = 28 }: { full: boolean; size?: number }) {
	return <ArkhamIcon name={full ? 'flood-full' : 'flood-partial'} size={size} label="" />
}

export function KeyDot({ k, size = 18 }: { k: string; size?: number }) {
	const label = k === '?' ? 'Facedown key' : `${k} key`
	return (
		<span title={label}>
			<ArkhamIcon name={`key-${k === '?' ? 'facedown' : k}`} size={size} label={label} />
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
