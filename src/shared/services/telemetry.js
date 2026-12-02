// Sentry error tracking – only active when VITE_SENTRY_DSN is set
// Install: pnpm add @sentry/react (not done here – skeleton only)

let _Sentry = null

export async function initTelemetry() {
  const dsn = import.meta.env.VITE_SENTRY_DSN
  if (!dsn) return
  try {
    const Sentry = await import('@sentry/react')
    Sentry.init({
      dsn,
      environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || 'production',
      tracesSampleRate: 0.1,
      beforeSend(event) {
        // Scrub room/table tokens from URLs
        if (event.request?.url) {
          event.request.url = event.request.url.replace(/[?&](code|room|table)=[^&]*/g, '')
        }
        return event
      },
    })
    _Sentry = Sentry
  } catch {
    // Sentry not installed – telemetry disabled
  }
}

export function captureException(error, context) {
  _Sentry?.captureException(error, context)
}

export function captureMessage(message, level = 'info') {
  _Sentry?.captureMessage(message, level)
}
