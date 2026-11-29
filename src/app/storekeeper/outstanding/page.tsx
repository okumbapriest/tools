'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { getOutstandingIssueItems } from '@/lib/queries'

type OutstandingRow = {
  id: string
  issue_id: string
  reference: string
  worker_name: string
  worker_id: string
  tool_name: string
  asset_code: string
  quantity: number
  issue_date: string
  expected_return: string | null
  status: 'outstanding' | 'overdue' | 'due_today'
  site: string
}

export default function OutstandingToolsPage() {
  const [rows, setRows] = useState<OutstandingRow[]>([])
  const [statusFilter, setStatusFilter] = useState<'all' | OutstandingRow['status']>('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadRows() {
    setLoading(true)
    setError('')
    try {
      const issues = await getOutstandingIssueItems() as any[]
      const today = localDateString(new Date())
      setRows(issues.flatMap(issue => issue.issue_items.map((item: any) => {
        const due = issue.expected_return_date ?? null
        const status = !due || due > today ? 'outstanding' : due < today ? 'overdue' : 'due_today'
        return {
          id: item.id,
          issue_id: issue.id,
          reference: issue.reference,
          worker_name: issue.workers?.full_name ?? 'Unknown worker',
          worker_id: issue.workers?.worker_id ?? issue.worker_id,
          tool_name: item.tools?.tool_name ?? 'Unknown tool',
          asset_code: item.tools?.asset_code ?? '—',
          quantity: item.remaining,
          issue_date: issue.created_at,
          expected_return: due,
          status,
          site: issue.sites?.name ?? '—',
        } satisfies OutstandingRow
      })))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load outstanding tools')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadRows() }, [])

  const filtered = useMemo(() => rows.filter(row => {
    if (statusFilter !== 'all' && row.status !== statusFilter) return false
    const term = search.trim().toLowerCase()
    if (term && ![row.worker_name, row.worker_id, row.tool_name, row.reference].some(value => value.toLowerCase().includes(term))) return false
    return true
  }), [rows, statusFilter, search])

  const quantityByStatus = (status?: OutstandingRow['status']) =>
    rows.filter(row => !status || row.status === status).reduce((sum, row) => sum + row.quantity, 0)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div><h1 className="text-xl font-bold text-charcoal">Outstanding Tools</h1><p className="text-sm text-muted mt-0.5">Track every tool currently held by workers</p></div>
        <Link href="/storekeeper/returns" className="btn-secondary text-xs">Record Return</Link>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <SummaryCard label="Total Outstanding" value={quantityByStatus()} color="blue" />
        <SummaryCard label="Overdue" value={quantityByStatus('overdue')} color="red" />
        <SummaryCard label="Due Today" value={quantityByStatus('due_today')} color="amber" />
        <SummaryCard label="On Time" value={quantityByStatus('outstanding')} color="green" />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-3 items-end">
        <div className="relative flex-1 min-w-52">
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search worker, tool, or reference…" className="form-input" />
        </div>
        <select value={statusFilter} onChange={event => setStatusFilter(event.target.value as typeof statusFilter)} className="form-input w-40">
          <option value="all">All Status</option><option value="outstanding">On Time</option><option value="overdue">Overdue</option><option value="due_today">Due Today</option>
        </select>
        <button type="button" className="btn-secondary" onClick={() => void loadRows()} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm data-table">
          <thead><tr><th>Reference</th><th>Worker</th><th>Tool</th><th>Qty</th><th>Site</th><th>Issued</th><th>Due</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={9} className="text-center py-10 text-muted">Loading outstanding tools…</td></tr> :
              filtered.map(row => <tr key={row.id} className="hover:bg-slate-50">
                <td><span className="font-mono text-xs text-brand-blue">{row.reference}</span></td>
                <td><div className="font-medium">{row.worker_name}</div><div className="text-xs text-muted">{row.worker_id}</div></td>
                <td>{row.tool_name}<div className="text-xs text-muted">{row.asset_code}</div></td>
                <td className="text-center font-semibold">{row.quantity}</td>
                <td className="text-muted">{row.site}</td>
                <td>{formatDate(row.issue_date)}</td>
                <td className={row.status === 'overdue' ? 'text-red-600 font-semibold' : ''}>{row.expected_return ? formatDate(row.expected_return) : '—'}</td>
                <td><StatusChip status={row.status} /></td>
                <td className="space-x-2 whitespace-nowrap">
                  <Link href="/storekeeper/returns" className="text-brand-blue hover:underline text-xs">Return</Link>
                  <Link href="/storekeeper/transfers" className="text-slate-500 hover:underline text-xs">Transfer</Link>
                </td>
              </tr>)}
            {!loading && filtered.length === 0 && <tr><td colSpan={9} className="text-center py-10 text-muted">No outstanding tools found</td></tr>}
          </tbody>
        </table>
      </div>
      {!loading && <p className="text-xs text-muted">{filtered.length} outstanding item line(s), showing {quantityByStatus()} units total before filtering.</p>}
    </div>
  )
}

function SummaryCard({ label, value, color }: { label: string; value: number; color: string }) {
  const colors: Record<string, string> = { blue: 'border-blue-200 bg-blue-50 text-blue-700', red: 'border-red-200 bg-red-50 text-red-700', amber: 'border-amber-200 bg-amber-50 text-amber-700', green: 'border-green-200 bg-green-50 text-green-700' }
  return <div className={`rounded-xl border p-5 ${colors[color]}`}><p className="text-sm opacity-80">{label}</p><p className="text-3xl font-bold mt-1">{value}</p></div>
}

function StatusChip({ status }: { status: OutstandingRow['status'] }) {
  if (status === 'overdue') return <span className="badge badge-red">Overdue</span>
  if (status === 'due_today') return <span className="badge badge-yellow">Due Today</span>
  return <span className="badge badge-green">On Time</span>
}

function localDateString(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatDate(dateStr: string) {
  return new Date(`${dateStr.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
