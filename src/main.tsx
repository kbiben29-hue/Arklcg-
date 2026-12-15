import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './ui/styles.css'
import './ui/vertical.css'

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

createRoot(document.getElementById('root')!).render(
	<StrictMode>
		<Catch>
			<App />
		</Catch>
	</StrictMode>,
)
