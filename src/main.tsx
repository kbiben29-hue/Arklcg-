import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { Guest } from './ui/Guest'
import { cleanCode } from './net/transport'
import { installSwipeBack } from './ui/swipe'
import './ui/styles.css'
import './ui/vertical.css'

/** iOS can leave the page scrolled by a few points after the keyboard closes (or the app comes back), and then every tap
 * lands beside what it aims at. The page itself never scrolls, so put it back — but not while someone is typing. */
function settlePage() {
	if (document.activeElement?.matches('input, textarea')) return
	window.scrollTo(0, 0)
	document.documentElement.scrollTop = 0
	document.body.scrollTop = 0
}
const settleSoon = () => {
	settlePage()
	window.setTimeout(settlePage, 350) // the keyboard is still sliding away
}
for (const type of ['focusout', 'orientationchange', 'pageshow']) window.addEventListener(type, settleSoon)
document.addEventListener('visibilitychange', settleSoon)
window.addEventListener('scroll', settlePage)
window.visualViewport?.addEventListener('resize', settlePage)

installSwipeBack()

/** Shows what went wrong instead of a blank page. */
class Catch extends Component<{ children: ReactNode }, { err: Error | null }> {
	state = { err: null as Error | null }
	static getDerivedStateFromError(err: Error) {
		return { err }
	}
	render() {
		const { err } = this.state
		if (!err) return this.props.children
		return (
			<div style={{ padding: 30, color: '#eee', fontFamily: 'Georgia' }}>
				<h3>Something went wrong</h3>
				<p>{err.message}</p>
				<pre style={{ whiteSpace: 'pre-wrap', fontSize: 11 }}>{(err.stack ?? '').split('\n').slice(0, 6).join('\n')}</pre>
				<button onClick={() => location.reload()}>Reload</button>{' '}
				<button
					onClick={() => {
						localStorage.removeItem('ark.game')
						location.reload()
					}}
				>
					Reload without the saved game
				</button>
			</div>
		)
	}
}

/** `?join=CODE` (the invite link or its QR code): this device sits down at a friend's table. */
const joining = cleanCode(new URLSearchParams(location.search).get('join') ?? '')

createRoot(document.getElementById('root')!).render(
	<StrictMode>
		<Catch>
			{joining ? <Guest code={joining} /> : <App />}
		</Catch>
	</StrictMode>,
)
