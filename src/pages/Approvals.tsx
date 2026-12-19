import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Draft = { id: string; text: string; post_type: string; status: string; notes: string | null; reply_to_url: string | null; planned_for: string | null; category_id: string | null }
type Cat = { id: string; name: string }

const late = (d: { planned_for: string | null }) => !!d.planned_for && Date.now() - new Date(d.planned_for).getTime() > 90 * 60 * 1000

export default function Approvals() {
  const [items, setItems] = useState<Draft[]>([])
  const [cats, setCats] = useState<Cat[]>([])
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ id: string; ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    const [d, c] = await Promise.all([
      supabase.from('content_drafts').select('*').in('status', ['pending_approval', 'approved', 'scheduled']).order('created_at', { ascending: true }),
      supabase.from('content_categories').select('id,name'),
    ])
    setItems((d.data as Draft[]) ?? [])
    setCats((c.data as Cat[]) ?? [])
  }, [])
  useEffect(() => { load() }, [load])

  async function record(d: Draft, decision: 'approved' | 'rejected') {
    const r = await supabase.from('approval_records').insert({ draft_id: d.id, decision })
    if (r.error) throw new Error(r.error.message)
    const u = await supabase.from('content_drafts').update({ status: decision }).eq('id', d.id)
    if (u.error) throw new Error(u.error.message)
  }

  async function post(d: Draft) {
    const { data, error } = await supabase.functions.invoke('x-post', { body: { draft_id: d.id } })
    if (error) {
      let detail = error.message
      try { const j = await (error as any).context?.json?.(); if (j) detail = j.error + (j.detail ? ' ' + JSON.stringify(j.detail).slice(0, 200) : '') } catch { /* keep default */ }
      throw new Error(detail)
    }
    return data as { url?: string }
  }

  async function schedule(d: Draft) {
    if (!d.planned_for) return
    setBusy(d.id); setMsg(null)
    try {
      if (d.status === 'pending_approval') await record(d, 'approved')
      const u = await supabase.from('content_drafts').update({ status: 'scheduled' }).eq('id', d.id)
      if (u.error) throw new Error(u.error.message)
      setMsg({ id: d.id, ok: true, text: 'Scheduled. It posts at the planned time.' })
    } catch (e: any) { setMsg({ id: d.id, ok: false, text: String(e.message ?? e) }) }
    setBusy(''); load()
  }

  async function unschedule(d: Draft) {
    setBusy(d.id)
    await supabase.from('content_drafts').update({ status: 'pending_approval' }).eq('id', d.id)
    setBusy(''); load()
  }

  async function yes(d: Draft, postNow: boolean) {
    if (postNow && !confirm(`Post this to X now?\n\n${d.text}`)) return
    setBusy(d.id); setMsg(null)
    try {
      if (d.status === 'pending_approval') await record(d, 'approved')
      if (postNow) { const r = await post(d); setMsg({ id: d.id, ok: true, text: 'Posted. ' + (r.url ?? '') }) }
      else setMsg({ id: d.id, ok: true, text: 'Approved. Not posted yet.' })
    } catch (e: any) {
      setMsg({ id: d.id, ok: false, text: String(e.message ?? e) })
    }
    setBusy(''); load()
  }

  async function no(d: Draft) {
    setBusy(d.id); setMsg(null)
    try { await record(d, 'rejected') } catch (e: any) { setMsg({ id: d.id, ok: false, text: String(e.message ?? e) }) }
    setBusy(''); load()
  }

  const catName = (id: string | null) => cats.find((c) => c.id === id)?.name
  return (
    <>
      <h1>Approvals</h1>
      <div className="muted">Only posts you approve here can be posted. Scheduled posts go out within about 5 minutes of their planned time, and never more than 90 minutes late. Yes records your approval. The server will not post anything that is not approved, or that was edited after you approved it.</div>
      {items.length === 0 && <div className="card plain" style={{ marginTop: 12 }}>Nothing waiting for your decision.</div>}
      {items.map((d) => (
        <div className="card stack" key={d.id} style={{ marginTop: 12 }}>
          <div className="row">
            <span className={`pill ${d.status}`}>{d.status === 'approved' ? 'approved, not posted' : d.status === 'scheduled' ? (late(d) ? 'missed, not posted' : 'scheduled') : 'needs your decision'}</span>
            <span className="pill">{d.post_type}</span>
            {catName(d.category_id) && <span className="pill">{catName(d.category_id)}</span>}
          </div>
          <div style={{ whiteSpace: 'pre-wrap', fontSize: 17, lineHeight: 1.4 }}>{d.text}</div>
          <div className="muted">{d.text.length}/280 characters</div>
          {d.reply_to_url && <div className="muted">Re: {d.reply_to_url}</div>}
          {d.planned_for && <div className="muted">Planned for {new Date(d.planned_for).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</div>}
          {d.notes && <div className="muted">Note: {d.notes}</div>}
          <div className="row">
            {d.status !== 'scheduled' && d.planned_for && new Date(d.planned_for).getTime() > Date.now() && (
              <button className="primary" disabled={busy === d.id} onClick={() => schedule(d)}>Yes, post at planned time</button>
            )}
            <button className={d.status === 'scheduled' || d.planned_for ? '' : 'primary'} disabled={busy === d.id} onClick={() => yes(d, true)}>Yes, post now</button>
            {d.status === 'pending_approval' && <button disabled={busy === d.id} onClick={() => yes(d, false)}>Yes, post later</button>}
            {d.status === 'scheduled' && <button disabled={busy === d.id} onClick={() => unschedule(d)}>Cancel schedule</button>}
            {d.status !== 'scheduled' && <button disabled={busy === d.id} onClick={() => no(d)}>No</button>}
          </div>
          {msg?.id === d.id && <div className={msg.ok ? 'muted' : 'error'}>{msg.text}</div>}
        </div>
      ))}
    </>
  )
}
