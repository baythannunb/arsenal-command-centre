import { useState } from 'react'
import { supabase } from '../supabase'
import { APP_VERSION } from '../version'

// Compare dotted versions like 1.7 and 1.10 numerically.
const newer = (a: string, b: string) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number)
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d > 0 }
  return false
}

export default function Settings({ email }: { email: string }) {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')

  const [check, setCheck] = useState<{ state: 'idle' | 'checking' | 'latest' | 'available' | 'error'; latest?: string }>({ state: 'idle' })

  async function checkUpdates() {
    setCheck({ state: 'checking' })
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' })
      if (!r.ok) throw new Error('bad response')
      const { version } = await r.json()
      setCheck(newer(String(version), APP_VERSION) ? { state: 'available', latest: String(version) } : { state: 'latest', latest: String(version) })
    } catch { setCheck({ state: 'error' }) }
  }

  // Clears the saved copy of the app on this phone, then reloads to fetch the newest one. Your data is not touched.
  async function updateNow() {
    try {
      const regs = await navigator.serviceWorker?.getRegistrations?.()
      await Promise.all((regs ?? []).map((g) => g.unregister()))
      const keys = await caches?.keys?.()
      await Promise.all((keys ?? []).map((k) => caches.delete(k)))
    } catch { /* reload anyway */ }
    location.reload()
  }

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
      <div className="card plain stack">
        <div>You have version {APP_VERSION}.</div>
        <div className="row">
          <button onClick={checkUpdates} disabled={check.state === 'checking'}>{check.state === 'checking' ? 'Checking...' : 'Check for updates'}</button>
          {check.state === 'available' && <button className="primary" onClick={updateNow}>Update to {check.latest}</button>}
        </div>
        {check.state === 'latest' && <div className="muted">You're on the latest version ({check.latest}).</div>}
        {check.state === 'available' && <div className="muted">Version {check.latest} is available. Updating reloads the app. Your posts and data are kept.</div>}
        {check.state === 'error' && <div className="error">Couldn't check. Try again when you have signal.</div>}
        <button className="ghost" onClick={updateNow}>Force a fresh reload</button>
      </div>
    </>
  )
}
