/** Swipe right to close, like going back on an iPhone: for windows whose Close button may be out of reach.
 * A window takes part when its `.overlay` / `.zoom` has `data-back`: the swipe then does what a tap beside the window
 * does (or presses the `data-back-go` button inside it). Windows that need a decision don't have it and stay put. */

const SLOP = 12
/** Safari's own "previous page" swipe starts this close to the edge. */
const EDGE = 30

/** What a finger that has moved this far is doing. */
export function swipeAxis(dx: number, dy: number): 'wait' | 'swipe' | 'other' {
	if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return 'wait'
	return dx >= SLOP && dx > Math.abs(dy) * 1.5 ? 'swipe' : 'other'
}

/** Whether letting go here closes the window: far enough, or a quick flick (`speed` in px/ms at the end). */
export function swipeCloses(dx: number, speed: number): boolean {
	return dx > 90 || (dx > 35 && speed > 0.4)
}

const windowOf = (el: Element | null) => el?.closest<HTMLElement>('.overlay, .zoom') ?? null

/** The window under the finger; beside the stage (next to the notch), the one in the middle of the screen. */
function windowAt(target: Element): HTMLElement | null {
	const win = target.closest('.stage') ? windowOf(target) : windowOf(document.elementFromPoint(innerWidth / 2, innerHeight / 2))
	return win?.hasAttribute('data-back') ? win : null
}

/** Something under the finger that a swipe to the right would scroll or drag itself. */
function ownsSwipe(target: Element, win: Element): boolean {
	if (target.closest('input, select, textarea')) return true
	for (let el: Element | null = target; el && el !== win; el = el.parentElement) if (el.scrollLeft > 0) return true
	return false
}

export function installSwipeBack() {
	const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
	let s: { win: HTMLElement; target: Element; x: number; y: number; dx: number; at: number; speed: number; swiping: boolean; held: boolean } | null = null

	const settle = (win: HTMLElement) => {
		win.style.transition = 'translate 0.18s ease-out'
		win.style.translate = '0px'
		window.setTimeout(() => {
			win.style.transition = ''
			win.style.translate = ''
		}, 200)
	}
	const drop = () => {
		if (s?.swiping) settle(s.win)
		s = null
	}

	document.addEventListener('touchstart', (e) => {
		drop()
		const target = e.target as Element
		if (e.touches.length !== 1 || !(target instanceof Element)) return
		const win = windowAt(target)
		if (!win || ownsSwipe(target, win)) return
		const { clientX: x, clientY: y } = e.touches[0]
		// in a browser tab, keep Safari from leaving the game; a plain tap there is passed on in `touchend`
		const held = !standalone && x < EDGE && e.cancelable
		if (held) e.preventDefault()
		s = { win, target, x, y, dx: 0, at: e.timeStamp, speed: 0, swiping: false, held }
	}, { passive: false })

	document.addEventListener('touchmove', (e) => {
		if (!s) return
		if (e.touches.length !== 1) return drop()
		const { clientX, clientY } = e.touches[0]
		const dx = clientX - s.x
		if (!s.swiping) {
			const axis = swipeAxis(dx, clientY - s.y)
			if (axis === 'wait') return
			// scrolling, or the hold has opened a card on top meanwhile
			const zoom = document.querySelector('.zoom')
			if (axis === 'other' || !e.cancelable || !s.win.isConnected || (zoom && zoom !== s.win)) {
				s = null
				return
			}
			s.swiping = true
			s.win.style.transition = 'none'
			// the finger is no longer holding a card to read it
			s.target.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }))
		}
		e.preventDefault()
		const ms = e.timeStamp - s.at
		if (ms > 0) s.speed = (dx - s.dx) / ms
		s.dx = dx
		s.at = e.timeStamp
		s.win.style.translate = `${Math.max(0, dx) / stageScale(s.win)}px`
	}, { passive: false })

	document.addEventListener('touchend', (e) => {
		if (!s) return
		const { win, target, dx, at, speed, swiping, held } = s
		s = null
		if (!swiping) {
			if (held && target instanceof HTMLElement) target.click()
			return
		}
		e.preventDefault() // no tap on what the swipe started on
		if (!swipeCloses(dx, e.timeStamp - at > 100 ? 0 : speed)) return settle(win)
		win.style.transition = 'translate 0.15s ease-in'
		win.style.translate = '100%'
		window.setTimeout(() => {
			if (win.isConnected && win.hasAttribute('data-back')) (win.querySelector<HTMLElement>('[data-back-go]') ?? win).click()
			// React may use the same element for the next window
			win.style.transition = ''
			win.style.translate = ''
		}, 150)
	}, { passive: false })
	document.addEventListener('touchcancel', drop)
}

/** The stage is scaled to the screen, so a finger's pixels are not the window's. */
function stageScale(win: HTMLElement): number {
	return win.offsetWidth ? win.getBoundingClientRect().width / win.offsetWidth || 1 : 1
}
