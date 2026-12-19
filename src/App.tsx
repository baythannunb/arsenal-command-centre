import { useEffect, useState } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import Dashboard from './pages/Dashboard'
import Planner from './pages/Planner'
import Approvals from './pages/Approvals'
import Fixtures from './pages/Fixtures'
import Settings from './pages/Settings'
import Money from './pages/Money'
import { APP_VERSION } from './version'

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    const { error } =
      mode === 'in'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.href.split('#')[0] } })
    if (error) setMsg(error.message)
    else if (mode === 'up') setMsg('Check your email to confirm, then sign in.')
    setBusy(false)
  }

  return (
    <div className="center">
      <form className="card login stack" onSubmit={submit}>
        <div className="brand"><img src={`${import.meta.env.BASE_URL}logo-64.png`} alt="" />Arsenal <b>Command Centre</b></div>
        <h1>{mode === 'in' ? 'Sign in' : 'Create your account'}</h1>
        <input type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input type="password" placeholder="Password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
        <button className="primary" disabled={busy} style={{ width: '100%' }}>{mode === 'in' ? 'Sign in' : 'Sign up'}</button>
        {msg && <div className="error">{msg}</div>}
        <button type="button" className="ghost" style={{ width: '100%' }} onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
          {mode === 'in' ? 'First time? Create account' : 'I already have an account'}
        </button>
        <div className="muted">Private app. Unofficial fan tool, not affiliated with Arsenal FC.</div>
      </form>
    </div>
  )
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [owner, setOwner] = useState<boolean | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) { setOwner(null); return }
    supabase.rpc('claim_ownership').then(({ data, error }) => setOwner(error ? false : Boolean(data)))
  }, [session])

  if (!ready) return <div className="center muted">Loading…</div>
  if (!session) return <Login />
  if (owner === null) return <div className="center muted">Checking access…</div>
  if (!owner)
    return (
      <div className="center">
        <div className="card login stack">
          <h1>Private app</h1>
          <div className="muted">This account isn't the owner of this Command Centre.</div>
          <button onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </div>
    )

  return (
    <div className="shell">
      <header className="top">
        <div className="brand"><img src={`${import.meta.env.BASE_URL}logo-64.png`} alt="" />Arsenal <b>Command Centre</b></div>
      </header>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/planner" element={<Planner />} />
        <Route path="/approvals" element={<Approvals />} />
        <Route path="/fixtures" element={<Fixtures />} />
        <Route path="/money" element={<Money />} />
        <Route path="/settings" element={<Settings email={session.user.email ?? ''} />} />
        <Route path="*" element={<Dashboard />} />
      </Routes>
      <div className="footer-note">Unofficial fan tool. Not affiliated with or endorsed by Arsenal FC. v{APP_VERSION}</div>
      <nav className="bottom">
        <NavLink to="/" end>Overview</NavLink>
        <NavLink to="/planner">Planner</NavLink>
        <NavLink to="/approvals">Approvals</NavLink>
        <NavLink to="/fixtures">Fixtures</NavLink>
        <NavLink to="/money">Money</NavLink>
        <NavLink to="/settings">Settings</NavLink>
      </nav>
    </div>
  )
}
