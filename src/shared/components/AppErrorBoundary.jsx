import { Component } from 'react'
import '../styles/components/AppErrorBoundary.css'
import { captureException } from '../services/telemetry.js'

function isChunkLoadFailure(error) {
  return /ChunkLoadError|Loading chunk .* failed|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i
    .test(`${error?.name || ''} ${error?.message || ''}`)
}

export default class AppErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('JigsawMult render error:', error, info.componentStack)
    captureException(error, { contexts: { react: { componentStack: info.componentStack } } })
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    const chunkFailure = isChunkLoadFailure(error)
    return (
      <main className="app-error-screen" role="alert">
        <section className="app-error-card" aria-labelledby="app-error-title">
          <p className="section-eyebrow">JIGSAWMULT</p>
          <h1 id="app-error-title">{chunkFailure ? 'This page could not load.' : 'Something went wrong.'}</h1>
          <p>{chunkFailure
            ? 'A fresh reload can load the latest game files.'
            : 'Reload the app to try again.'}</p>
          <button type="button" className="button button-primary" onClick={() => window.location.reload()}>
            Reload app
          </button>
        </section>
      </main>
    )
  }
}
