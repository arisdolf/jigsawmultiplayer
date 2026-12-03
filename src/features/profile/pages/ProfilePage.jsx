import { useState } from 'react'
import { ArrowLeft, BookOpen, Clock3, Coffee, Crown, Hand, House, Image, Layers3, LogOut, Palette, Puzzle, Save, Settings2, Sparkles, Trash2, UserRound, UsersRound, Zap } from 'lucide-react'
import Avatar from '../../../shared/components/Avatar'
import { setImageFallback } from '../../../shared/utils/imageFallback'
import '../styles/pages/ProfilePage.css'
import '../styles/pages/ProfilePage.mobile.css'
import { ACHIEVEMENTS } from '../../../shared/utils/progress'
import { formatCompletionDuration, formatTotalDuration } from '../../game/utils/puzzlePresentation'

const achievementIcons = { Puzzle, Hand, House, Crown, Coffee, Image, Layers3, Palette, UsersRound, Zap }

export default function ProfilePage({ user, completions, completionsLoading = false, roomsVisited = 0, levels, onBack, onNavigate, onRename, onSignOut, onDeleteAccount, isAdmin, onAdmin }) {
  const [name, setName] = useState(user?.displayName || '')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const pieces = completions.reduce((total, item) => {
    const personalContribution = item.contributions?.find((entry) => entry.uid === user?.uid)?.piecesPlaced
    return total + Number(item.piecesPlaced || personalContribution || 0)
  }, 0)
  const completedLevels = new Set(completions.map((item) => item.levelId)).size
  const totalTime = completions.reduce((total, item) => total + Number(item.totalTime || item.bestTimeSeconds || 0), 0)
  const earnedAchievements = new Set(completions.flatMap((item) => item.achievements || []))
  const profileStats = [
    { label: 'Puzzles finished', value: completions.length.toLocaleString(), Icon: Puzzle },
    { label: 'Scenes completed', value: completedLevels.toLocaleString(), Icon: BookOpen },
    { label: 'Pieces placed', value: pieces.toLocaleString(), Icon: Sparkles },
    { label: 'Time puzzling', value: formatTotalDuration(totalTime), Icon: Clock3 },
    { label: 'Rooms joined', value: Number(roomsVisited || 0).toLocaleString(), Icon: UsersRound },
  ]

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setSaved(false)
    try {
      await onRename(name.trim())
      setSaved(true)
    } catch (renameError) {
      setError(renameError.message || 'Could not update your profile.')
    } finally {
      setBusy(false)
    }
  }

  async function deleteAccount() {
    if (!window.confirm('Delete your account and saved puzzle data? This cannot be undone.')) return
    const googleAccount = user?.providerData?.some((provider) => provider.providerId === 'google.com')
    const passwordAccount = !googleAccount && user?.providerData?.some((provider) => provider.providerId === 'password')
    const password = passwordAccount ? window.prompt('Enter your password to confirm account deletion.') : undefined
    if (passwordAccount && password === null) return
    setDeleting(true)
    setDeleteError('')
    try {
      await onDeleteAccount({ password })
    } catch (deleteError) {
      setDeleteError(deleteError.message || 'Could not delete your account.')
      setDeleting(false)
    }
  }

  return (
    <main className="page-wrap profile-page">
      <div className="page-back-row">
        <button type="button" className="back-link" onClick={onBack}><ArrowLeft size={16} /> Back to the puzzle shelf</button>
        {isAdmin && <button type="button" className="profile-studio-button" onClick={onAdmin}><Settings2 size={16} /> Open Studio</button>}
      </div>

      <header className="profile-heading">
        <div className="profile-avatar-large"><Avatar player={user} size="xl" /><span><Sparkles size={14} /></span></div>
        <div><p className="section-eyebrow">YOUR LITTLE CORNER</p><h1>{user?.displayName || 'Puzzle Pal'}</h1><p>{user?.email || (user?.isAnonymous ? 'Playing as a guest' : 'Local puzzle profile')}</p></div>
      </header>

      <div className="profile-layout">
        <section className="profile-card">
          <p className="section-eyebrow">A FEW DETAILS</p>
          <h2>Make yourself at home.</h2>
          <form className="auth-form" onSubmit={save}>
            <label>Display name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={32} required /></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            {saved && <p className="admin-success" role="status">Profile saved.</p>}
            <button className="button button-primary" type="submit" disabled={busy || !name.trim()}><Save size={16} /> Save name</button>
          </form>
          <button type="button" className="profile-signout" onClick={onSignOut}><LogOut size={16} /> Sign out</button>
          {!user?.isGuest && <button type="button" className="profile-signout" onClick={deleteAccount} disabled={deleting}><Trash2 size={16} /> {deleting ? 'Deleting account…' : 'Delete account'}</button>}
          {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
          <p className="auth-legal-links">
            <a href="?page=privacy" onClick={(event) => { if (onNavigate) { event.preventDefault(); onNavigate('privacy') } }}>Privacy policy</a><span aria-hidden="true">·</span><a href="?page=terms" onClick={(event) => { if (onNavigate) { event.preventDefault(); onNavigate('terms') } }}>Terms</a>
          </p>
        </section>

        <section className={'profile-card profile-records' + (completionsLoading ? ' is-loading' : '')} aria-busy={completionsLoading}>
          {completionsLoading && (
            <div className="profile-record-loading">
              <div className="section-title-row">
                <div><p className="section-eyebrow">YOUR PUZZLE NOTES</p><span className="data-skeleton profile-loading-title" /></div>
                <span className="data-skeleton profile-loading-count" />
              </div>
              <p className="puzzles-loading-status" role="status"><span className="live-dot" aria-hidden="true" /> Puzzle notes are loading…</p>
              <div className="profile-loading-stat-skeleton"><span className="data-skeleton" /><span className="data-skeleton" /><span className="data-skeleton" /><span className="data-skeleton" /><span className="data-skeleton" /></div>
              <div className="profile-loading-list"><span className="data-skeleton" /><span className="data-skeleton" /><span className="data-skeleton" /></div>
            </div>
          )}

          <div className="section-title-row">
            <div><p className="section-eyebrow">YOUR PUZZLE NOTES</p><h2>Little wins</h2></div>
            <span className="profile-win-count"><Sparkles size={15} /> {completions.length} finishes</span>
          </div>

          <div className="profile-stat-grid" role="group" aria-label="Puzzle statistics">
            {profileStats.map(({ label, value, Icon }) => (
              <div className="profile-stat-card" key={label}>
                <span className="profile-stat-icon" aria-hidden="true"><Icon size={16} /></span>
                <strong>{value}</strong>
                <small>{label}</small>
              </div>
            ))}
          </div>

          <section className="profile-achievements" aria-labelledby="profile-achievements-title">
            <div className="profile-achievements-heading">
              <div><p className="section-eyebrow">PUZZLE MILESTONES</p><h3 id="profile-achievements-title">Achievements</h3></div>
              <span>{earnedAchievements.size} / {ACHIEVEMENTS.length} earned</span>
            </div>
            <ul className="profile-achievements-grid">
              {ACHIEVEMENTS.map((achievement) => {
                const earned = earnedAchievements.has(achievement.id)
                const Icon = achievementIcons[achievement.icon] || Sparkles
                return (
                  <li className={'profile-achievement-card ' + (earned ? 'is-earned' : 'is-locked')} key={achievement.id}>
                    <span className="profile-achievement-icon" aria-hidden="true"><Icon size={18} /></span>
                    <span className="profile-achievement-copy"><strong>{achievement.name}</strong><small>{achievement.hint}</small></span>
                    <span className="profile-achievement-status">{earned ? 'Earned' : 'Locked'}</span>
                  </li>
                )
              })}
            </ul>
          </section>

          {completions.length ? (
            <ul className="profile-completion-list">
              {completions.slice().sort((a, b) => (b.completedAt?.seconds || b.completedAt || 0) - (a.completedAt?.seconds || a.completedAt || 0)).map((item, index) => {
                const level = levels.find((entry) => entry.id === item.levelId)
                return (
                  <li key={item.levelId + '-' + (item.roomId || index)}>
                    <span className="profile-completion-image">{level?.thumbnailURL && <img src={level.thumbnailURL} alt="" onError={setImageFallback} />}</span>
                    <span><strong>{level?.title || 'Level ' + item.levelId}</strong><small>{level?.pieceCount?.toLocaleString() || item.placedCount || 0} pieces · {formatCompletionDuration(item.totalTime || item.bestTimeSeconds)}</small></span>
                    <Sparkles size={16} />
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="profile-empty"><UserRound size={21} /><span>Your first completed puzzle will be waiting here.</span></div>
          )}
        </section>
      </div>
    </main>
  )
}
