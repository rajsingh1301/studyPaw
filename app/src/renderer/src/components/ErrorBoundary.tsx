import { Component, type ErrorInfo, type ReactNode } from 'react'

/**
 * Catches render errors so a bug shows a friendly message instead of a blank
 * window. `fallback` can replace the default card (e.g. the overlay hides).
 */
export class ErrorBoundary extends Component<
  { children: ReactNode; fallback?: (reset: () => void) => ReactNode; onError?: () => void },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ui] render error:', error, info.componentStack)
    this.props.onError?.()
  }

  reset = (): void => this.setState({ failed: false })

  render(): ReactNode {
    if (!this.state.failed) return this.props.children
    if (this.props.fallback) return this.props.fallback(this.reset)
    return (
      <div className="crash card">
        <h3>Oops — something went wrong 🐾</h3>
        <p className="muted">Your timer, tasks and progress are safe. Reloading this window usually fixes it.</p>
        <div className="row-actions">
          <button className="btn primary" onClick={() => location.reload()}>
            Reload
          </button>
          <button className="btn" onClick={this.reset}>
            Try to continue
          </button>
        </div>
      </div>
    )
  }
}
