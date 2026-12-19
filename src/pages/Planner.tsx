import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Cat = { id: string; name: string }
type Draft = {
  id: string; text: string; post_type: string; status: string; planned_for: string | null
  category_id: string | null; reply_to_url: string | null; notes: string | null
}

const FILTERS = ['all', 'draft', 'pending_approval', 'approved', 'rejected', 'published']

export default function Planner() {
  const [cats, setCats] = useState<Cat[]>([])
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [filter, setFilter] = useState('all')
  const [text, setText] = useState('')
  const [type, setType] = useState('original')
  const [cat, setCat] = useState('')
  const [when, setWhen] = useState('')
  const [replyUrl, setReplyUrl] = useState('')
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    const [c, d] = await Promise.all([
      supabase.from('content_categories').select('id,name').order('name'),
      supabase.from('content_drafts').select('*').order('planned_for', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false }),
    ])
    setCats((c.data as Cat[]) ?? [])
    setDrafts((d.data as Draft[]) ?? [])
  }, [])
  useEffect(() => { load() }, [load])

  async function create(e: React.FormEvent) {
    e.preventDefault(); setErr('')
    const { error } = await supabase.from('content_drafts').insert({
      text, post_type: type, category_id: cat || null,
      planned_for: when ? new Date(when).toISOString() : null,
      reply_to_url: type === 'original' ? null : replyUrl || null,
    })
    if (error) setErr(error.message); else { setText(''); setWhen(''); setReplyUrl(''); load() }
  }

  async function setStatus(d: Draft, status: string) {
    setErr('')
    const { error } = await supabase.from('content_drafts').update({ status }).eq('id', d.id)
    if (error) setErr(error.message); else load()
  }

  // Approval is recorded first; the database then only accepts "approved" if a matching record exists.
  async function decide(d: Draft, decision: 'approved' | 'rejected') {
    setErr('')
    const r = await supabase.from('approval_records').insert({ draft_id: d.id, decision })
    if (r.error) { setErr(r.error.message); return }
    await setStatus(d, decision)
  }

  async function remove(d: Draft) {
    if (!confirm('Delete this draft? This cannot be undone.')) return
    const { error } = await supabase.from('content_drafts').delete().eq('id', d.id)
    if (error) setErr(error.message); else load()
  }

  const shown = drafts.filter((d) => filter === 'all' || d.status === filter)
  const catName = (id: string | null) => cats.find((c) => c.id === id)?.name

  return (
    <>
      <h1>Content planner</h1>
      <div className="muted">Nothing here publishes anything. Approving a draft only records your decision. The database refuses to mark anything approved without it.</div>

      <h2>New draft</h2>
      <form className="card plain stack" onSubmit={create}>
        <textarea placeholder="Write the post, reply or quote…" value={text} onChange={(e) => setText(e.target.value)} required />
        <div className="row">
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="original">Original post</option>
            <option value="reply">Reply</option>
            <option value="quote">Quote post</option>
          </select>
          <select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">No category</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        {type !== 'original' && <input placeholder="Link to the post you're replying to / quoting" value={replyUrl} onChange={(e) => setReplyUrl(e.target.value)} />}
        <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        <button className="primary">Save draft</button>
        {err && <div className="error">{err}</div>}
      </form>

      <h2>Queue</h2>
      <div className="chips">
        {FILTERS.map((x) => <button key={x} className={filter === x ? 'on' : ''} onClick={() => setFilter(x)}>{x.replace('_', ' ')}</button>)}
      </div>
      {shown.length === 0 && <div className="muted">Nothing here yet.</div>}
      {shown.map((d) => (
        <div className="card stack" key={d.id}>
          <div className="row">
            <span className={`pill ${d.status}`}>{d.status.replace('_', ' ')}</span>
            <span className="pill">{d.post_type}</span>
            {catName(d.category_id) && <span className="pill">{catName(d.category_id)}</span>}
          </div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{d.text}</div>
          {d.reply_to_url && <div className="muted">Re: {d.reply_to_url}</div>}
          {d.planned_for && <div className="muted">Planned {new Date(d.planned_for).toLocaleString('en-GB')}</div>}
          <div className="row">
            {d.status === 'draft' && <button onClick={() => setStatus(d, 'pending_approval')}>Send for approval</button>}
            {d.status === 'pending_approval' && (<>
              <button className="primary" onClick={() => decide(d, 'approved')}>Approve</button>
              <button onClick={() => decide(d, 'rejected')}>Reject</button>
            </>)}
            {(d.status === 'rejected' || d.status === 'approved') && <button onClick={() => setStatus(d, 'draft')}>Back to draft</button>}
            {d.status !== 'published' && <button className="ghost" onClick={() => remove(d)}>Delete</button>}
          </div>
        </div>
      ))}
    </>
  )
}
