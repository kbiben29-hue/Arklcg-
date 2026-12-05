import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

const STAGE_WIDTH = 1280
const STAGE_HEIGHT = 720
const StageWidth = createContext(STAGE_WIDTH)

export function useStageWidth() {
	return useContext(StageWidth)
}

/** Wide phone screens gain layout space while using the same scale for both axes. */
export function Stage({ children, className = 'sky' }: { children: ReactNode; className?: string }) {
	const box = useRef<HTMLDivElement>(null)
	const [layout, setLayout] = useState({ width: STAGE_WIDTH, scale: 1 })
	useLayoutEffect(() => {
		const el = box.current
		if (!el) return
		const phoneLandscape = window.matchMedia('(orientation: landscape) and (max-height: 480px)')
		const fit = () => {
			const { width, height } = el.getBoundingClientRect()
			if (!width || !height) return
			const heightScale = height / STAGE_HEIGHT
			const stageWidth = phoneLandscape.matches ? Math.max(STAGE_WIDTH, width / heightScale) : STAGE_WIDTH
			const scale = Math.min(width / stageWidth, heightScale)
			setLayout((previous) => previous.width === stageWidth && previous.scale === scale ? previous : { width: stageWidth, scale })
		}
		fit()
		const observer = new ResizeObserver(fit)
		observer.observe(el)
		phoneLandscape.addEventListener('change', fit)
		return () => {
			observer.disconnect()
			phoneLandscape.removeEventListener('change', fit)
		}
	}, [])
	return (
		<StageWidth.Provider value={layout.width}>
			<div className={layout.width > STAGE_WIDTH ? 'safe ' + className : 'safe'}>
				<div className="safe-inner" ref={box}>
					<div className={'stage ' + className} style={{ width: layout.width, height: STAGE_HEIGHT, transform: `translate(-50%, -50%) scale(${layout.scale})` }}>
						{children}
					</div>
				</div>
				<div className="rotate-hint">Turn your phone sideways to play.</div>
			</div>
		</StageWidth.Provider>
	)
}
