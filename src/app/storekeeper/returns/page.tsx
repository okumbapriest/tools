'use client'

import { useEffect, useMemo, useState } from 'react'
import { createReturnTransaction, getOutstandingIssueItems } from '@/lib/queries'

type OutstandingIssue = {
  id: string
  reference: string
  worker_id: string
  workers: { full_name: string; worker_id: string } | null
  issue_items: Array<{
    id: string
    tool_id: string
    quantity: number
    remaining: number
    tools: { tool_name: string; asset_code: string | null } | null
  }>
}
type SelectedReturn = { issue_item_id: string; quantity_returned: number; condition: string; inspection_notes: string }

const CONDITIONS = [
  { value: 'good', label: 'Good — return to available stock' },
  { value: 'damaged', label: 'Damaged — quarantine' },
  { value: 'needs_repair', label: 'Needs repair — quarantine' },
  { value: 'incomplete', label: 'Incomplete / discrepancy' },
]

export default function ReturnsPage() {
  const [issues, setIssues] = useState<OutstandingIssue[]>([])
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<OutstandingIssue | null>(null)
  const [items, setItems] = useState<SelectedReturn[]>([])
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function refresh() {
    setLoading(true)
    setError('')
    try { setIssues(await getOutstandingIssueItems() as OutstandingIssue[]) }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to load outstanding issues') }
    finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [])

  const workers = useMemo(() => {
    const term = search.trim().toLowerCase()
    return issues.filter(issue => !term ||
      issue.workers?.full_name?.toLowerCase().includes(term) ||
      issue.workers?.worker_id?.toLowerCase().includes(term) ||
      issue.reference.toLowerCase().includes(term))
  }, [issues, search])

  function selectIssue(issue: OutstandingIssue) {
    setSelected(issue)
    setItems([])
    setSuccess('')
    setError('')
  }
  function toggleItem(item: OutstandingIssue['issue_items'][number]) {
    setItems(current => current.some(x => x.issue_item_id === item.id)
      ? current.filter(x => x.issue_item_id !== item.id)
      : [...current, { issue_item_id: item.id, quantity_returned: item.remaining, condition: 'good', inspection_notes: '' }])
  }
  function updateItem(id: string, patch: Partial<SelectedReturn>) {
    setItems(current => current.map(item => item.issue_item_id === id ? { ...item, ...patch } : item))
  }
  async function submit() {
    if (!selected || items.length === 0) return
    setSaving(true); setError('')
    try {
      const result = await createReturnTransaction(selected.id, items, notes)
      setSuccess(`Return ${result?.reference ?? ''} recorded successfully.`.trim())
      setSelected(null); setItems([]); setNotes('')
      await refresh()
    } catch (e) { setError(e instanceof Error ? e.message : 'Return could not be recorded') }
    finally { setSaving(false) }
  }

  return <div className="space-y-6 max-w-4xl">
    <header>
      <h1 className="text-xl font-bold text-brand-charcoal">Record Return</h1>
      <p className="text-sm text-brand-muted mt-1">Select an actual outstanding issue, inspect each returned item and record its condition.</p>
    </header>
    {success && <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{success}</div>}
    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    {!selected ? <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="font-semibold text-slate-900">Workers with outstanding tools</h2>
        <span className="text-xs text-slate-500">{issues.length} open issue records</span>
      </div>
      <input className="form-input mb-4" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search worker name, worker ID or issue reference"/>
      {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading live issue records…</p> :
        workers.length ? <div className="divide-y divide-slate-100">
          {workers.map(issue => <button key={issue.id} onClick={() => selectIssue(issue)} className="w-full py-4 flex items-center justify-between gap-4 text-left hover:bg-blue-50/60 px-2 rounded-lg">
            <span><strong className="block text-sm text-slate-900">{issue.workers?.full_name ?? 'Worker record'}</strong><span className="text-xs text-slate-500">{issue.workers?.worker_id ?? issue.worker_id} · {issue.reference}</span><span className="block text-xs text-slate-500 mt-1">{issue.issue_items.length} tool line(s) still outstanding</span></span>
            <span className="text-sm font-semibold text-brand-blue">Inspect & return →</span>
          </button>)}
        </div> : <p className="py-8 text-center text-sm text-slate-500">No outstanding tools found for this search.</p>}
      <button className="btn-secondary mt-4" onClick={() => void refresh()} disabled={loading}>Refresh records</button>
    </section> : <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
      <div className="flex flex-wrap justify-between gap-3">
        <div><h2 className="font-semibold text-slate-900">Inspect returned tools</h2><p className="text-sm text-slate-500">{selected.workers?.full_name} · {selected.reference}</p></div>
        <button className="btn-secondary" onClick={() => setSelected(null)}>← Choose another issue</button>
      </div>
      <div className="space-y-3">
        {selected.issue_items.map(item => {
          const chosen = items.find(x => x.issue_item_id === item.id)
          return <div key={item.id} className="rounded-lg border border-slate-200 p-4">
            <label className="flex items-start gap-3"><input type="checkbox" checked={!!chosen} onChange={() => toggleItem(item)} className="mt-1"/>
              <span className="flex-1"><strong className="text-sm text-slate-900">{item.tools?.tool_name ?? 'Tool'}</strong><span className="block text-xs text-slate-500">{item.tools?.asset_code ?? 'No asset code'} · {item.remaining} still with worker</span></span>
            </label>
            {chosen && <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
              <div><label className="form-label">Quantity received</label><input className="form-input" type="number" min={1} max={item.remaining} value={chosen.quantity_returned} onChange={e => updateItem(item.id,{quantity_returned:Math.min(item.remaining,Math.max(1,Number(e.target.value)||1))})}/><p className="text-xs text-slate-500 mt-1">Maximum return: {item.remaining}</p></div>
              <div><label className="form-label">Inspected condition</label><select className="form-input" value={chosen.condition} onChange={e => updateItem(item.id,{condition:e.target.value})}>{CONDITIONS.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}</select></div>
              <div className="md:col-span-2"><label className="form-label">Inspection notes</label><input className="form-input" value={chosen.inspection_notes} onChange={e => updateItem(item.id,{inspection_notes:e.target.value})} placeholder="Optional observations"/></div>
            </div>}
          </div>
        })}
      </div>
      <div><label className="form-label">Return notes</label><textarea className="form-input" rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional notes about the handover"/></div>
      <div className="flex items-center justify-between border-t border-slate-100 pt-4"><span className="text-sm text-slate-600">{items.reduce((n,item)=>n+item.quantity_returned,0)} tool(s) recorded for return</span><button className="btn-primary" onClick={() => void submit()} disabled={saving || !items.length}>{saving ? 'Recording…' : 'Confirm physical return'}</button></div>
      <p className="text-xs text-slate-500">Confirm only equipment physically received and inspected. The system validates outstanding quantities before saving.</p>
    </section>}
  </div>
}
