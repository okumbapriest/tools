'use client'

import { useEffect, useMemo, useState } from 'react'
import { getActivityLogs } from '@/lib/queries'

type ActivityAction = 'tool_issued' | 'tool_returned' | 'worker_registered' | 'tool_added' |
  'storekeeper_changed' | 'report_downloaded' | 'tool_transferred' | 'damage_reported' |
  'repair_started' | 'repair_completed' | 'tool_edited' | 'login' | 'logout' | 'stock_adjusted'
type LogEntry = {
  id: string
  action: ActivityAction
  users: { full_name: string | null; email: string } | null
  target_table: string | null
  target_id: string | null
  details: Record<string, unknown> | string | null
  created_at: string
}

const ACTION_LABELS: Record<ActivityAction, string> = {
  tool_issued: 'Tool Issued', tool_returned: 'Tool Returned', worker_registered: 'Worker Registered',
  tool_added: 'Tool Added', storekeeper_changed: 'Storekeeper Changed', report_downloaded: 'Report Downloaded',
  tool_transferred: 'Tool Transferred', damage_reported: 'Damage Reported', repair_started: 'Repair Started',
  repair_completed: 'Repair Completed', tool_edited: 'Tool Edited', login: 'User Login', logout: 'User Logout',
  stock_adjusted: 'Stock Adjusted',
}
const ACTION_COLORS: Record<ActivityAction, string> = {
  tool_issued: 'text-blue-600', tool_returned: 'text-green-600', worker_registered: 'text-green-600',
  tool_added: 'text-blue-600', storekeeper_changed: 'text-purple-600', report_downloaded: 'text-slate-600',
  tool_transferred: 'text-amber-600', damage_reported: 'text-red-600', repair_started: 'text-amber-600',
  repair_completed: 'text-green-600', tool_edited: 'text-slate-600', login: 'text-slate-500',
  logout: 'text-slate-500', stock_adjusted: 'text-slate-600',
}
const ACTIONS = Object.keys(ACTION_LABELS) as ActivityAction[]

export default function ActivityLogPage() {
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [actionFilter, setActionFilter] = useState<ActivityAction | 'all'>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [searchUser, setSearchUser] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadLogs() {
    setLoading(true)
    setError('')
    try { setLogs(await getActivityLogs() as LogEntry[]) }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to load activity log') }
    finally { setLoading(false) }
  }
  useEffect(() => { void loadLogs() }, [])

  const filtered = useMemo(() => logs.filter(log => {
    if (actionFilter !== 'all' && log.action !== actionFilter) return false
    if (dateFrom && new Date(log.created_at) < new Date(`${dateFrom}T00:00:00`)) return false
    if (dateTo && new Date(log.created_at) > new Date(`${dateTo}T23:59:59.999`)) return false
    const term = searchUser.trim().toLowerCase()
    if (term && !`${log.users?.full_name ?? ''} ${log.users?.email ?? ''}`.toLowerCase().includes(term)) return false
    return true
  }), [logs, actionFilter, dateFrom, dateTo, searchUser])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div><h1 className="text-xl font-bold text-charcoal">Activity Log</h1><p className="text-sm text-muted mt-0.5">Full audit trail of recorded system actions</p></div>
        <button type="button" onClick={() => void loadLogs()} className="btn-secondary" disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-3 items-end">
        <div><label className="form-label">Action</label><select value={actionFilter} onChange={event => setActionFilter(event.target.value as ActivityAction | 'all')} className="form-input w-48">
          <option value="all">All Actions</option>{ACTIONS.map(action => <option key={action} value={action}>{ACTION_LABELS[action]}</option>)}
        </select></div>
        <div><label className="form-label">From</label><input type="date" value={dateFrom} onChange={event => setDateFrom(event.target.value)} className="form-input w-40" /></div>
        <div><label className="form-label">To</label><input type="date" value={dateTo} onChange={event => setDateTo(event.target.value)} className="form-input w-40" /></div>
        <div className="flex-1 min-w-48"><label className="form-label">User</label><input type="text" placeholder="Search name or email…" value={searchUser} onChange={event => setSearchUser(event.target.value)} className="form-input" /></div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm data-table">
          <thead><tr><th>Timestamp</th><th>Action</th><th>User</th><th>Target</th><th>Details</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={5} className="text-center py-10 text-muted">Loading audit records…</td></tr> :
              filtered.map(log => <tr key={log.id} className="hover:bg-slate-50">
                <td className="text-muted whitespace-nowrap">{formatDateTime(log.created_at)}</td>
                <td><span className={`font-medium text-xs uppercase tracking-wide ${ACTION_COLORS[log.action] ?? 'text-slate-600'}`}>{ACTION_LABELS[log.action] ?? log.action}</span></td>
                <td><div className="font-medium">{log.users?.full_name || 'Unknown user'}</div><div className="text-xs text-muted">{log.users?.email ?? '—'}</div></td>
                <td>{log.target_table && <span className="badge badge-gray">{log.target_table} · {log.target_id?.slice(0, 8) ?? '—'}</span>}</td>
                <td className="text-slate-600 max-w-sm truncate" title={formatDetails(log.details)}>{formatDetails(log.details)}</td>
              </tr>)}
            {!loading && filtered.length === 0 && <tr><td colSpan={5} className="text-center py-10 text-muted">No activity matches your filters</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted text-center">Showing {filtered.length} of {logs.length} loaded records (latest 200). Audit records are not deleted from this screen.</p>
    </div>
  )
}

function formatDetails(details: LogEntry['details']) {
  if (!details) return '—'
  if (typeof details === 'string') return details
  const values = ['reference', 'tool_name', 'full_name', 'worker_id', 'damage_description', 'transfer_reason', 'purpose']
    .map(key => details[key])
    .filter((value): value is string | number => typeof value === 'string' || typeof value === 'number')
  return values.length ? values.join(' · ') : JSON.stringify(details)
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
