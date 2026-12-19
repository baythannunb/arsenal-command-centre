import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Fx = {
  id: string; competition: string; match_date: string; kickoff_uk: string | null; opponent: string; venue: 'home' | 'away'
  broadcaster: string | null; home_score: number | null; away_score: number | null; source_url: string; fetched_at: string
}

export default function Fixtures() {
  const [rows, setRows] = useState<Fx[]>([])
  const [show, setShow] = useState<'upcoming' | 'all'>('upcoming')
  useEffect(() => {
    supabase.from('fixtures').select('*').order('match_date').then(({ data }) => setRows((data as Fx[]) ?? []))
  }, [])
  const today = new Date().toISOString().slice(0, 10)
  const list = rows.filter((r) => show === 'all' || r.match_date >= today)
  return (
    <>
      <h1>Fixtures 2026/27</h1>
      <div className="muted">Premier League only so far, copied from the Premier League's published list. Kick-off shows "not announced" until the league confirms it. Results and stats are not collected yet.</div>
      <div className="chips" style={{ marginTop: 10 }}>
        <button className={show === 'upcoming' ? 'on' : ''} onClick={() => setShow('upcoming')}>Upcoming</button>
        <button className={show === 'all' ? 'on' : ''} onClick={() => setShow('all')}>All {rows.length}</button>
      </div>
      {list.map((r) => (
        <div className="card plain row" key={r.id} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 700 }}>{r.venue === 'home' ? `Arsenal v ${r.opponent}` : `${r.opponent} v Arsenal`}</div>
            <div className="muted">{new Date(r.match_date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · {r.kickoff_uk ? r.kickoff_uk.slice(0, 5) : 'kick-off not announced'}{r.broadcaster ? ' · ' + r.broadcaster : ''}</div>
          </div>
          <span className="pill">{r.venue}</span>
        </div>
      ))}
      <div className="muted" style={{ marginTop: 10 }}>Source: premierleague.com. Fixtures can change for TV or cup ties.</div>
    </>
  )
}
