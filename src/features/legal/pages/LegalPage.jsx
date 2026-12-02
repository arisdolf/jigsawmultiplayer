import { ArrowLeft } from 'lucide-react'

export default function LegalPage({ page, onBack }) {
  const isPrivacy = page === 'privacy'

  return (
    <main className="page-wrap profile-page">
      <div className="page-back-row">
        <button type="button" className="back-link" onClick={onBack}><ArrowLeft size={16} /> Back to JigsawMult</button>
      </div>
      <header className="profile-heading">
        <div>
          <p className="section-eyebrow">JIGSAWMULT</p>
          <h1>{isPrivacy ? 'Privacy policy' : 'Terms of use'}</h1>
        </div>
      </header>
      <article className="profile-card">
        {isPrivacy ? (
          <>
            <p>JigsawMult uses account and game data to provide puzzle play and multiplayer rooms.</p>
            <h2>Information used</h2>
            <p>When Firebase is enabled, Firebase Authentication handles sign-in details for email, Google, and anonymous guest sessions. The app stores your display name and puzzle completion records with that Firebase user.</p>
            <p>Multiplayer rooms use Firebase Realtime Database to sync room details, puzzle pieces, player presence, and chat with room members. Other people in your room can see your display name, puzzle activity, and messages.</p>
            <p>Guest progress cannot be transferred to another device. In local mode, guest data stays in browser storage. Firebase-backed guest data stays with its anonymous account and may become inaccessible if that browser session is cleared.</p>
            <h2>How information is used</h2>
            <p>Account and game information is used to sign you in, save progress, show achievements, and keep multiplayer play in sync. Firebase processes online data to provide these features.</p>
            <h2>Your choices</h2>
            <p>You can play as a guest without creating an online account. You can delete an online account from your profile; the app removes your profile, personal completions, and tables you own before deleting the Firebase Authentication user. Messages and shared records in other players' rooms may remain.</p>
            <p>Clearing browser storage removes locally saved preferences and local-mode guest data from that browser.</p>
          </>
        ) : (
          <>
            <p>By using JigsawMult, you agree to these terms.</p>
            <h2>Using the game</h2>
            <p>Use the game lawfully and treat other players respectfully. Do not use room chat to harass others, share unlawful content, or disrupt another player's use of the service.</p>
            <h2>Accounts and saved data</h2>
            <p>You are responsible for access to your account. Guest progress is kept in the browser where you played; online progress depends on your Firebase account and the availability of the service.</p>
            <p>You can delete your online account, personal completions, and tables you own from your profile. Deletion cannot be undone.</p>
            <h2>Service availability</h2>
            <p>Features may change or become unavailable. Puzzle progress can be affected by network, browser, or service interruptions.</p>
            <h2>Changes</h2>
            <p>These terms may be updated as JigsawMult changes. Continued use after an update means you accept the updated terms.</p>
          </>
        )}
      </article>
    </main>
  )
}
