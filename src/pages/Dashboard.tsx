import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'

type Account = { id: string; handle: string; tracking_started_at: string | null }
type Snap = { id: string; captured_at: string; followers: number | null; following: number | null; post_count: number | null; source: string }

const PERIODS: { key: string; label: string; days: number | null }[] = [
  { key: 'today', label: 'Today', days: 1 },
  { key: '7d', label: '7 days', days: 7 },
  { key: '30d', label: '30 days', days: 30 },
  { key: '90d', label: '90 days', days: 90 },
  { key: '12m', label: '12 months', days: 365 },
  { key: 'all', label: 'All time', days: null },
  { key: 'custom', label: 'Custom', days: -1 },
]

function fmt(n: number | null | undefined) {
  return n === null || n === undefined ? null : n.toLocaleString('en-GB')
}

function Stat({ label, cur, prev }: { label: string; cur: number | null; prev: number | null }) {
  const c = fmt(cur)
  let delta: React.ReactNode = <span className="delta">No earlier figure to compare</span>
  if (cur !== null && prev !== null) {
    const d = cur - prev
    const pct = prev !== 0 ? ((d / prev) * 100).toFixed(1) + '%' : 'n/a'
    delta = (
      <span className={`delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`}>
        {d > 0 ? '▲' : d < 0 ? '▼' : '•'} {d > 0 ? '+' : ''}{d} ({pct}) · was {fmt(prev)}
      </span>
    )
  }
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className={`value ${c === null ? 'na' : ''}`}>{c ?? 'Not recorded'}</div>
      {delta}
    </div>
  )
}

function Unavailable({ label }: { label: string }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className="value na">Unavailable</div>
      <span className="delta">Needs X API connection (not zero)</span>
    </div>
  )
}

function Spark({ points }: { points: number[] }) {
  if (points.length < 2) return <div className="muted">Chart appears once there are two or more snapshots.</div>
  const min = Math.min(...points), max = Math.max(...points)
  const span = max - min || 1
  const d = points.map((p, i) => `${(i / (points.length - 1)) * 300},${64 - ((p - min) / span) * 56}`).join(' ')
  return (
    <svg className="spark" viewBox="0 0 300 70" preserveAspectRatio="none" role="img" aria-label="Follower trend">
      <polyline points={d} fill="none" stroke="#ef0107" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  )
}

export default function Dashboard() {
  const [account, setAccount] = useState<Account | null>(null)
  const [snaps, setSnaps] = useState<Snap[]>([])
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState('30d')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [handle, setHandle] = useState('OdegHaardAFC')
  const [f, setF] = useState(''); const [g, setG] = useState(''); const [p, setP] = useState('')
  const [err, setErr] = useState('')
  const [syncMsg, setSyncMsg] = useState('')
  const [syncing, setSyncing] = useState(false)

  const load = useCallback(async () => {
    const a = await supabase.from('connected_accounts').select('id,handle,tracking_started_at').limit(1).maybeSingle()
    setAccount(a.data as Account | null)
    if (a.data) {
      const s = await supabase.from('account_snapshots').select('id,captured_at,followers,following,post_count,source')
        .eq('account_id', a.data.id).order('captured_at', { ascending: true })
      setSnaps((s.data as Snap[]) ?? [])
    }
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  async function addAccount(e: React.FormEvent) {
    e.preventDefault(); setErr('')
    const { error } = await supabase.from('connected_accounts').insert({ handle: handle.replace('@', '').trim(), tracking_started_at: new Date().toISOString() })
    if (error) setErr(error.message); else load()
  }

  async function sync(force: boolean) {
    setSyncing(true); setSyncMsg('')
    const { data, error } = await supabase.functions.invoke('x-sync', { body: { force } })
    if (error) {
      let detail = error.message
      try { const j = await (error as { context?: Response }).context?.json(); detail = j?.error ? `${j.error}${j.missing ? ' (' + j.missing + ')' : ''}` : detail } catch { /* keep message */ }
      setSyncMsg(detail)
    } else if (data?.skipped) setSyncMsg('Already synced in the last 3 hours, so no new X calls were made.')
    else setSyncMsg(`Synced. ${data?.posts_synced ?? 0} posts updated.${data?.impressions_available ? '' : ' Impressions were not returned by X.'}`)
    setSyncing(false); load()
  }

  async function addSnap(e: React.FormEvent) {
    e.preventDefault(); setErr('')
    if (!account) return
    const num = (v: string) => (v.trim() === '' ? null : Number(v))
    const { error } = await supabase.from('account_snapshots').insert({
      account_id: account.id, followers: num(f), following: num(g), post_count: num(p), source: 'manual',
    })
    if (error) setErr(error.message); else { setF(''); setG(''); setP(''); load() }
  }

  const { windowSnaps, baseline, latest } = useMemo(() => {
    const def = PERIODS.find((x) => x.key === period)!
    let start = 0, end = Infinity
    if (def.days && def.days > 0) start = Date.now() - def.days * 86400000
    if (period === 'custom') { start = from ? new Date(from).getTime() : 0; end = to ? new Date(to).getTime() + 86400000 : Infinity }
    const inWin = snaps.filter((s) => { const t = new Date(s.captured_at).getTime(); return t >= start && t < end })
    const before = snaps.filter((s) => new Date(s.captured_at).getTime() < start)
    const latest = inWin[inWin.length - 1] ?? null
    const baseline = before[before.length - 1] ?? (inWin.length > 1 ? inWin[0] : null)
    return { windowSnaps: inWin, baseline, latest }
  }, [snaps, period, from, to])

  if (loading) return <div className="muted">Loading…</div>

  if (!account)
    return (
      <>
        <h1>Connect your account</h1>
        <form className="card stack" onSubmit={addAccount}>
          <div className="muted">Which X account are we tracking? Tracking starts the moment you add it. No history is invented from before that.</div>
          <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="Handle without @" required />
          <button className="primary">Start tracking</button>
          {err && <div className="error">{err}</div>}
        </form>
      </>
    )

  const tracking = account.tracking_started_at ? new Date(account.tracking_started_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'unknown'
  const net = latest && baseline && latest.followers !== null && baseline.followers !== null ? latest.followers - baseline.followers : null

  return (
    <>
      <h1>@{account.handle}</h1>
      <div className="muted">Tracking began {tracking}. Nothing earlier is shown.</div>

      <div className="card plain stack" style={{ marginTop: 10 }}>
        <div className="row">
          <button className="primary" disabled={syncing} onClick={() => sync(false)}>{syncing ? 'Syncing…' : 'Sync from X'}</button>
          <button disabled={syncing} onClick={() => sync(true)}>Force refresh</button>
        </div>
        <div className="muted">Read-only. Never posts or interacts. Skips if synced within 3 hours to save credit.</div>
        {syncMsg && <div className={syncMsg.startsWith('Synced') || syncMsg.startsWith('Already') ? 'muted' : 'error'}>{syncMsg}</div>}
      </div>

      <h2>Period</h2>
      <div className="chips">
        {PERIODS.map((x) => <button key={x.key} className={period === x.key ? 'on' : ''} onClick={() => setPeriod(x.key)}>{x.label}</button>)}
      </div>
      {period === 'custom' && (
        <div className="row" style={{ marginBottom: 10 }}>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      )}

      <div className="grid">
        <Stat label="Followers" cur={latest?.followers ?? null} prev={baseline?.followers ?? null} />
        <Stat label="Following" cur={latest?.following ?? null} prev={baseline?.following ?? null} />
        <Stat label="Net followers gained" cur={net} prev={null} />
        <Stat label="Total posts" cur={latest?.post_count ?? null} prev={baseline?.post_count ?? null} />
        <Unavailable label="Impressions" />
        <Unavailable label="Engagement rate" />
      </div>

      <h2>Follower trend</h2>
      <div className="card plain">
        <Spark points={windowSnaps.map((s) => s.followers).filter((v): v is number => v !== null)} />
        <div className="muted">{windowSnaps.length} snapshot{windowSnaps.length === 1 ? '' : 's'} in this period. Small samples say little.</div>
      </div>

      <h2>Record a snapshot</h2>
      <form className="card plain stack" onSubmit={addSnap}>
        <div className="muted">Until the X API is connected, enter the numbers from your profile. These are labelled "manual".</div>
        <div className="row">
          <input inputMode="numeric" placeholder="Followers" value={f} onChange={(e) => setF(e.target.value)} />
          <input inputMode="numeric" placeholder="Following" value={g} onChange={(e) => setG(e.target.value)} />
          <input inputMode="numeric" placeholder="Posts" value={p} onChange={(e) => setP(e.target.value)} />
        </div>
        <button className="primary" disabled={!f && !g && !p}>Save snapshot</button>
        {err && <div className="error">{err}</div>}
      </form>
    </>
  )
}
