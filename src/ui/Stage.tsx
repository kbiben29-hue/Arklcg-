import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

const STAGE_WIDTH = 1280
const STAGE_HEIGHT = 720
/** Vertical mode: the stage is at least this big, and fills the whole screen. */
const VERTICAL_WIDTH = 600
const VERTICAL_HEIGHT = 1000
interface Layout {
	width: number
	height: number
	scale: number
	vertical: boolean
}
const HORIZONTAL: Layout = { width: STAGE_WIDTH, height: STAGE_HEIGHT, scale: 1, vertical: false }
const StageLayout = createContext<Layout>(HORIZONTAL)

export function useStageWidth() {
	return useContext(StageLayout).width
}

/** The stage's size, and whether the screen is held upright (vertical mode: vertical.css + the `vertical` branches). */
export function useStage() {
	return useContext(StageLayout)
}

/** Wide phone screens gain layout space while using the same scale for both axes. Upright screens get vertical mode. */
export function Stage({ children, className = 'sky' }: { children: ReactNode; className?: string }) {
	const box = useRef<HTMLDivElement>(null)
	const [layout, setLayout] = useState(HORIZONTAL)
	useLayoutEffect(() => {
		const el = box.current
		if (!el) return
		const phoneLandscape = window.matchMedia('(orientation: landscape) and (max-height: 480px)')
		const portrait = window.matchMedia('(orientation: portrait)')
		const fit = () => {
			const { width, height } = el.getBoundingClientRect()
			if (!width || !height) return
			let next: Layout
			if (portrait.matches) {
				const scale = Math.min(width / VERTICAL_WIDTH, height / VERTICAL_HEIGHT)
				next = { width: width / scale, height: height / scale, scale, vertical: true }
			} else {
				const heightScale = height / STAGE_HEIGHT
				const stageWidth = phoneLandscape.matches ? Math.max(STAGE_WIDTH, width / heightScale) : STAGE_WIDTH
				next = { width: stageWidth, height: STAGE_HEIGHT, scale: Math.min(width / stageWidth, heightScale), vertical: false }
			}
			setLayout((previous) => (Object.keys(next) as (keyof Layout)[]).every((key) => previous[key] === next[key]) ? previous : next)
		}
		fit()
		const observer = new ResizeObserver(fit)
		observer.observe(el)
		phoneLandscape.addEventListener('change', fit)
		portrait.addEventListener('change', fit)
		// iPhone app mode can leave the page shifted after the keyboard closes or the phone turns: taps then land off target
		const settle = () => {
			if (portrait.matches && (window.scrollX || window.scrollY)) window.scrollTo(0, 0)
		}
		const later = () => window.setTimeout(settle, 120)
		window.addEventListener('focusout', later)
		window.addEventListener('orientationchange', later)
		window.visualViewport?.addEventListener('resize', later)
		return () => {
			observer.disconnect()
			phoneLandscape.removeEventListener('change', fit)
			portrait.removeEventListener('change', fit)
			window.removeEventListener('focusout', later)
			window.removeEventListener('orientationchange', later)
			window.visualViewport?.removeEventListener('resize', later)
		}
	}, [])
	return (
		<StageLayout.Provider value={layout}>
			<div className={layout.vertical || layout.width > STAGE_WIDTH ? 'safe ' + className : 'safe'}>
				<div className="safe-inner" ref={box}>
					<div className={'stage ' + (layout.vertical ? 'vertical ' : '') + className} style={{ width: layout.width, height: layout.height, transform: `translate(-50%, -50%) scale(${layout.scale})` }}>
						{children}
					</div>
				</div>
			</div>
		</StageLayout.Provider>
	)
}
