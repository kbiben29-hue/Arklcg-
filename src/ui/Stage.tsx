import { useEffect, useRef, useState, type ReactNode } from 'react'

/** A 1280×720 stage scaled to fit inside the safe area (never under the notch or status bar). */
export function Stage({ children, className = 'sky' }: { children: ReactNode; className?: string }) {
	const box = useRef<HTMLDivElement>(null)
	const [scale, setScale] = useState(1)
	useEffect(() => {
		const fit = () => {
			const el = box.current
			if (!el) return
			const r = el.getBoundingClientRect()
			setScale(Math.min(r.width / 1280, r.height / 720))
		}
		fit()
		const ro = new ResizeObserver(fit)
		if (box.current) ro.observe(box.current)
		window.addEventListener('orientationchange', fit)
		return () => {
			ro.disconnect()
			window.removeEventListener('orientationchange', fit)
		}
	}, [])
	return (
		<div className="safe">
			<div className="safe-inner" ref={box}>
				<div className={'stage ' + className} style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
					{children}
				</div>
			</div>
			<div className="rotate-hint">Turn your phone sideways to play.</div>
		</div>
	)
}
