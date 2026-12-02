import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '../shared/styles/global.css'
import '../shared/styles/shared.css'
import '../shared/styles/mobile.css'
import '../shared/styles/animations.css'
import App from './App.jsx'
import AppErrorBoundary from '../shared/components/AppErrorBoundary.jsx'
import '../shared/styles/theme.css'
import { initTelemetry } from '../shared/services/telemetry.js'

initTelemetry()

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    if (import.meta.env.PROD) {
      navigator.serviceWorker.register('/sw.js').catch(() => {/* SW optional */})
    } else {
      navigator.serviceWorker.getRegistrations()
        .then((registrations) => registrations.forEach((registration) => registration.unregister()))
        .catch(() => {})
    }
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </BrowserRouter>
  </StrictMode>,
)
