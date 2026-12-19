import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Usage = { at: string; endpoint: string; units: number; est_cost_usd: number; ok: boolean; note: string | null }
type Credits = { ok: boolean; data?: Record<string, unknown>; status?: number; at: string } | null

const usd = (n: number) => '$' + n.toFixed(2)

export default function Money() {
  const [rows, setRows] = useState<Usage[]>([])
  const [credits, setCredits] = useState<Credits>(null)
  const [topUp, setTopUp] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      const since = new Date(); since.setDate(1); since.setHours(0, 0, 0, 0)
      const [u, c] = await Promise.all([
        supabase.from('api_usage').select('at,endpoint,units,est_cost_usd,ok,note').gte('at', since.toISOString()).order('at', { ascending: false }),
        supabase.from('application_settings').select('value').eq('key', 'x_credits').maybeSingle(),
      ])
      setRows((u.data as Usage[]) ?? [])
      setCredits((c.data?.value as Credits) ?? null)
      try { setTopUp(localStorage.getItem('xTopUp') ?? '') } catch { /* ignore */ }
      setLoading(false)
    })()
  }, [])

  if (loading) return <div className="muted">Loading…</div>

  const spent = rows.reduce((s, r) => s + Number(r.est_cost_usd), 0)
  const byEndpoint = new Map<string, { units: number; cost: number }>()
  rows.forEach((r) => {
    const e = byEndpoint.get(r.endpoint) ?? { units: 0, cost: 0 }
    e.units += r.units; e.cost += Number(r.est_cost_usd)
    byEndpoint.set(r.endpoint, e)
  })
  const days = new Date().getDate()
  const perDay = spent / Math.max(days, 1)

  // Real balance from X when the endpoint answers; otherwise the figure you enter by hand.
  const apiBalance = credits?.ok && credits.data
    ? Number((credits.data as Record<string, unknown>).total_balance ?? NaN)
    : NaN
  const manual = topUp ? Number(topUp) : NaN
  const balance = !Number.isNaN(apiBalance) ? apiBalance : Number.isNaN(manual) ? null : manual
  const runwayDays = balance !== null && perDay > 0 ? Math.floor(balance / perDay) : null

  return (
    <>
      <h1>Money</h1>
      <div className="muted">Spend figures are estimates from X's published rates. The X Developer Console is the source of truth.</div>

      <div className="grid" style={{ marginTop: 12 }}>
        <div className="stat">
          <div className="label">Credit balance</div>
          <div className={`value ${balance === null ? 'na' : ''}`}>{balance === null ? 'Not available' : usd(balance)}</div>
          <span className="delta">
            {!Number.isNaN(apiBalance) ? `From X, ${new Date(credits!.at).toLocaleString('en-GB')}` : credits && !credits.ok ? 'X would not give a balance (status ' + credits.status + '). Using the figure you entered.' : 'No sync yet. Enter your balance below.'}
          </span>
        </div>
        <div className="stat">
          <div className="label">Spent this month (est.)</div>
          <div className="value">{usd(spent)}</div>
          <span className="delta">{rows.length} logged calls</span>
        </div>
        <div className="stat">
          <div className="label">Runway at this pace</div>
          <div className={`value ${runwayDays === null ? 'na' : ''}`}>{runwayDays === null ? 'Not enough data' : `${runwayDays} days`}</div>
          <span className="delta">Based on {days} day{days === 1 ? '' : 's'} of usage</span>
        </div>
      </div>

      <h2>Your balance (manual)</h2>
      <div className="card plain stack">
        <div className="muted">Only used if X does not report your balance. Enter it in US dollars as shown in the console.</div>
        <input inputMode="decimal" placeholder="e.g. 25.00" value={topUp} onChange={(e) => { setTopUp(e.target.value); try { localStorage.setItem('xTopUp', e.target.value) } catch { /* ignore */ } }} />
      </div>

      <h2>Where it went this month</h2>
      {byEndpoint.size === 0 && <div className="muted">Nothing yet. Run a sync from the Overview.</div>}
      {[...byEndpoint.entries()].map(([k, v]) => (
        <div className="card plain" key={k}>
          <div className="row"><b>{k}</b><span style={{ textAlign: 'right' }}>{usd(v.cost)}</span></div>
          <div className="muted">{v.units} item{v.units === 1 ? '' : 's'} read</div>
        </div>
      ))}

      {rows.some((r) => !r.ok) && (
        <>
          <h2>Problems</h2>
          {rows.filter((r) => !r.ok).slice(0, 5).map((r, i) => (
            <div className="card plain" key={i}>
              <div><b>{r.endpoint}</b> <span className="muted">{new Date(r.at).toLocaleString('en-GB')}</span></div>
              <div className="error">{r.note}</div>
            </div>
          ))}
        </>
      )}
    </>
  )
}
