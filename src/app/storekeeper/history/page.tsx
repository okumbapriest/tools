'use client'

import { useEffect, useMemo, useState } from 'react'
import { getActivityLogs } from '@/lib/queries'

type ActionType = 'issue' | 'return' | 'register' | 'transfer' | 'damage' | 'repair' | 'adjustment'
type HistoryEntry = { id: string; action: ActionType; reference: string; detail: string; date: string; user: string }
type Activity = { id: string; action: string; details: Record<string, unknown> | string | null; target_id: string | null; created_at: string; users: { full_name: string | null } | null }

const ACTION_CONFIG: Record<ActionType, { label: string; icon: string; color: string; bg: string }> = {
  issue: { label: 'Issue', icon: '＋', color: 'text-blue-700', bg: 'bg-blue-50' },
  return: { label: 'Return', icon: '↩', color: 'text-green-700', bg: 'bg-green-50' },
  register: { label: 'Registration', icon: '▤', color: 'text-purple-700', bg: 'bg-purple-50' },
  transfer: { label: 'Transfer', icon: '↔', color: 'text-amber-700', bg: 'bg-amber-50' },
  damage: { label: 'Damage', icon: '!', color: 'text-red-700', bg: 'bg-red-50' },
  repair: { label: 'Repair', icon: '⚒', color: 'text-orange-700', bg: 'bg-orange-50' },
  adjustment: { label: 'Adjustment', icon: '±', color: 'text-slate-700', bg: 'bg-slate-50' },
}

export default function HistoryPage() {
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [actionFilter, setActionFilter] = useState<ActionType | 'all'>('all')
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadHistory() {
    setLoading(true)
    setError('')
    try {
      const logs = await getActivityLogs() as Activity[]
      setEntries(logs.flatMap(toHistoryEntry))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load operational history')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { void loadHistory() }, [])

  const filtered = useMemo(() => entries.filter(entry => {
    if (actionFilter !== 'all' && entry.action !== actionFilter) return false
    const term = search.trim().toLowerCase()
    if (term && !`${entry.detail} ${entry.reference}`.toLowerCase().includes(term)) return false
    if (dateFrom && new Date(entry.date) < new Date(`${dateFrom}T00:00:00`)) return false
    if (dateTo && new Date(entry.date) > new Date(`${dateTo}T23:59:59.999`)) return false
    return true
  }), [entries, actionFilter, search, dateFrom, dateTo])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div><h1 className="text-xl font-bold text-charcoal">History</h1><p className="text-sm text-muted mt-0.5">Recent operational activity recorded in the system</p></div>
        <button type="button" className="btn-secondary" onClick={() => void loadHistory()} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-3 items-end">
        <div className="flex-1 min-w-52"><label className="form-label">Search</label><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search reference or detail…" className="form-input" /></div>
        <div><label className="form-label">Action</label><select value={actionFilter} onChange={event => setActionFilter(event.target.value as ActionType | 'all')} className="form-input w-40">
          <option value="all">All Actions</option>{Object.entries(ACTION_CONFIG).map(([key, config]) => <option key={key} value={key}>{config.label}</option>)}
        </select></div>
        <div><label className="form-label">From</label><input type="date" value={dateFrom} onChange={event => setDateFrom(event.target.value)} className="form-input w-36" /></div>
        <div><label className="form-label">To</label><input type="date" value={dateTo} onChange={event => setDateTo(event.target.value)} className="form-input w-36" /></div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-100">
        {loading ? <p className="py-10 text-center text-sm text-muted">Loading history…</p> :
          filtered.map(entry => {
            const config = ACTION_CONFIG[entry.action]
            return <div key={entry.id} className="flex items-start gap-4 px-5 py-4 hover:bg-slate-50">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-base flex-shrink-0 ${config.bg}`}>{config.icon}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap"><span className={`text-xs font-semibold uppercase tracking-wide ${config.color}`}>{config.label}</span><span className="font-mono text-xs text-brand-blue">{entry.reference}</span><span className="text-xs text-slate-400 ml-auto">{formatDateTime(entry.date)}</span></div>
                <p className="text-sm text-charcoal mt-0.5">{entry.detail}</p><p className="text-xs text-muted mt-1">by {entry.user}</p>
              </div>
            </div>
          })}
        {!loading && filtered.length === 0 && <div className="py-12 text-center text-muted">No history matches your filters</div>}
      </div>
      <p className="text-xs text-muted text-center">Showing {filtered.length} matching records from the latest 200 audit entries.</p>
    </div>
  )
}

function toHistoryEntry(log: Activity): HistoryEntry[] {
  const actionMap: Record<string, ActionType> = {
    tool_issued: 'issue', tool_returned: 'return', worker_registered: 'register', tool_added: 'register',
    tool_transferred: 'transfer', damage_reported: 'damage', repair_started: 'repair',
    repair_completed: 'repair', stock_adjusted: 'adjustment',
  }
  const action = actionMap[log.action]
  if (!action) return []
  const details = typeof log.details === 'string' ? {} : log.details ?? {}
  const value = (...keys: string[]) => keys.map(key => details[key]).find(item => typeof item === 'string' || typeof item === 'number')?.toString()
  const reference = value('reference', 'worker_id', 'asset_code') ?? log.target_id?.slice(0, 8) ?? '—'
  const detail = value('description', 'damage_description', 'transfer_reason', 'purpose', 'tool_name', 'full_name', 'worker_id')
    ?? `${log.action.replaceAll('_', ' ')} recorded`
  return [{ id: log.id, action, reference, detail, date: log.created_at, user: log.users?.full_name ?? 'Unknown user' }]
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
