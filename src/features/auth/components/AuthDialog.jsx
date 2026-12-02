import { useState } from 'react'
import { Globe2, Mail, UserRound } from 'lucide-react'
import Modal from '../../../shared/components/Modal'
import { readableError } from '../utils/authErrorText.js'
import '../styles/components/AuthDialog.css'

export default function AuthDialog({ open, onClose, auth, onAuthenticated, onNavigate, initialMode = 'guest' }) {
  const [values, setValues] = useState({ displayName: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)

  return (
    <Modal open={open} onClose={onClose} title="Come on in" description="Save your little corner and meet your puzzle pals." className="auth-modal">
      {open && <AuthDialogContent
        key={initialMode}
        initialMode={initialMode}
        auth={auth}
        onAuthenticated={onAuthenticated}
        onNavigate={onNavigate}
        values={values}
        setValues={setValues}
        busy={busy}
        setBusy={setBusy}
      />}
    </Modal>
  )
}

function AuthDialogContent({ initialMode, auth, onAuthenticated, onNavigate, values, setValues, busy, setBusy }) {
  const [mode, setMode] = useState(initialMode)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const hasGuestAccount = Boolean(auth.user?.isAnonymous)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const nextUser = mode === 'register'
        ? await auth.register(values)
        : mode === 'login'
          ? await auth.login(values)
          : hasGuestAccount ? auth.user : await auth.guest(values.displayName)
      onAuthenticated(nextUser)
    } catch (authError) {
      setError(readableError(authError, hasGuestAccount))
    } finally {
      setBusy(false)
    }
  }

  async function google() {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      onAuthenticated(await auth.google())
    } catch (authError) {
      setError(readableError(authError, hasGuestAccount))
    } finally {
      setBusy(false)
    }
  }

  async function resetPassword() {
    setError('')
    setNotice('')
    const email = values.email.trim()
    if (!email) {
      setError('Enter your account email first.')
      return
    }
    setBusy(true)
    try {
      await auth.resetPassword(email)
      setNotice('If an account matches that email, password reset instructions are on the way.')
    } catch (resetError) {
      if (resetError?.code === 'auth/user-not-found') {
        setNotice('If an account matches that email, password reset instructions are on the way.')
      } else {
        setError(readableError(resetError))
      }
    } finally {
      setBusy(false)
    }
  }

  function openLegal(event, page) {
    if (!onNavigate) return
    event.preventDefault()
    onNavigate(page)
  }

  return (
    <>
      <div className="auth-tabs" role="tablist" aria-label="Account options">
        <button type="button" className={mode === 'guest' ? 'active' : ''} onClick={() => { setMode('guest'); setError(''); setNotice('') }}>Play as guest</button>
        <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); setNotice('') }}>{hasGuestAccount ? 'Link email' : 'Sign in'}</button>
        <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setError(''); setNotice('') }}>Create account</button>
      </div>

      {mode === 'guest' ? (
        <form className="auth-form" onSubmit={submit}>
          <label>What should we call you?<input value={values.displayName} onChange={(event) => setValues({ ...values, displayName: event.target.value })} maxLength={32} autoComplete="nickname" placeholder="Puzzle Pal" /></label>
          <p className="auth-hint">{hasGuestAccount ? 'Link email or Google to keep this guest account and its saved progress across devices.' : 'Guest progress stays on this browser and won’t transfer. Sign in or create an account to save future progress online.'}</p>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="button button-primary button-block" disabled={busy}><UserRound size={17} /> {busy ? 'Opening the room…' : hasGuestAccount ? 'Keep playing as guest' : 'Continue as guest'}</button>
        </form>
      ) : (
        <form className="auth-form" onSubmit={submit}>
          {mode === 'register' && <label>Display name<input value={values.displayName} onChange={(event) => setValues({ ...values, displayName: event.target.value })} maxLength={32} autoComplete="nickname" required placeholder="Your name in the room" /></label>}
          <label>Email address<input type="email" value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} autoComplete="email" required placeholder="you@example.com" /></label>
          <label>Password<input type="password" value={values.password} onChange={(event) => setValues({ ...values, password: event.target.value })} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength={6} required placeholder="At least 6 characters" /></label>
          {mode === 'login' && <button type="button" className="auth-text-button" onClick={resetPassword} disabled={busy}>Forgot password?</button>}
          {error && <p className="form-error" role="alert">{error}</p>}
          {notice && <p className="auth-hint" role="status">{notice}</p>}
          <button type="submit" className="button button-primary button-block" disabled={busy}><Mail size={17} /> {busy ? 'One moment…' : hasGuestAccount ? mode === 'register' ? 'Create account and keep progress' : 'Link email and keep progress' : mode === 'register' ? 'Create my account' : 'Sign in with email'}</button>
          <div className="auth-divider"><span>or</span></div>
          <button type="button" className="button button-outline button-block" onClick={google} disabled={busy}><Globe2 size={17} /> {hasGuestAccount ? 'Link Google and keep progress' : 'Continue with Google'}</button>
        </form>
      )}
      {!auth.firebaseReady && mode !== 'guest' && <p className="firebase-hint">Online accounts turn on when Firebase credentials are set in `.env`.</p>}
      {!auth.firebaseReady && <p className="firebase-hint">Local play is ready. Cloud accounts and rooms need Firebase setup.</p>}
      <p className="auth-legal-links">
        <a href="?page=privacy" onClick={(event) => openLegal(event, 'privacy')}>Privacy policy</a>
        <span aria-hidden="true">·</span>
        <a href="?page=terms" onClick={(event) => openLegal(event, 'terms')}>Terms</a>
      </p>
    </>
  )
}
