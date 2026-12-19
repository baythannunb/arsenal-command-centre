import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Draft = { id: string; text: string; post_type: string; status: string; notes: string | null; reply_to_url: string | null; planned_for: string | null; category_id: string | null }
type Cat = { id: string; name: string }

export default function Approvals() {
  const [items, setItems] = useState<Draft[]>([])
  const [cats, setCats] = useState<Cat[]>([])
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ id: string; ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    const [d, c] = await Promise.all([
      supabase.from('content_drafts').select('*').in('status', ['pending_approval', 'approved']).order('created_at', { ascending: true }),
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
      <div className="muted">Only posts you approve here can be posted. Yes records your approval. The server will not post anything that is not approved, or that was edited after you approved it.</div>
      {items.length === 0 && <div className="card plain" style={{ marginTop: 12 }}>Nothing waiting for your decision.</div>}
      {items.map((d) => (
        <div className="card stack" key={d.id} style={{ marginTop: 12 }}>
          <div className="row">
            <span className={`pill ${d.status}`}>{d.status === 'approved' ? 'approved, not posted' : 'needs your decision'}</span>
            <span className="pill">{d.post_type}</span>
            {catName(d.category_id) && <span className="pill">{catName(d.category_id)}</span>}
          </div>
          <div style={{ whiteSpace: 'pre-wrap', fontSize: 17, lineHeight: 1.4 }}>{d.text}</div>
          <div className="muted">{d.text.length}/280 characters</div>
          {d.reply_to_url && <div className="muted">Re: {d.reply_to_url}</div>}
          {d.notes && <div className="muted">Note: {d.notes}</div>}
          <div className="row">
            <button className="primary" disabled={busy === d.id} onClick={() => yes(d, true)}>Yes, post now</button>
            {d.status === 'pending_approval' && <button disabled={busy === d.id} onClick={() => yes(d, false)}>Yes, post later</button>}
            <button disabled={busy === d.id} onClick={() => no(d)}>No</button>
          </div>
          {msg?.id === d.id && <div className={msg.ok ? 'muted' : 'error'}>{msg.text}</div>}
        </div>
      ))}
    </>
  )
}
