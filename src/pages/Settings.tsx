import { useState } from 'react'
import { supabase } from '../supabase'
import { APP_VERSION } from '../version'

export default function Settings({ email }: { email: string }) {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')

  function choose(t: 'dark' | 'light') {
    document.documentElement.dataset.theme = t
    try { localStorage.setItem('theme', t) } catch { /* storage may be unavailable */ }
    setTheme(t)
  }

  return (
    <>
      <h1>Settings</h1>
      <h2>Appearance</h2>
      <div className="row">
        <button className={theme === 'dark' ? 'primary' : ''} onClick={() => choose('dark')}>Dark</button>
        <button className={theme === 'light' ? 'primary' : ''} onClick={() => choose('light')}>Light</button>
      </div>
      <h2>Account</h2>
      <div className="card plain stack">
        <div className="muted">Signed in as {email}</div>
        <button onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
      <h2>Version</h2>
      <div className="muted">Version {APP_VERSION}. Post analytics, reply tracking and insights come in later versions.</div>
    </>
  )
}
