'use client'

import { useEffect, useMemo, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import Button from '@/components/ui/Button'
import { getAllTools, getAllWorkers, getDamagedAndRepairs, getSites, reportDamage, updateDamageStatus } from '@/lib/queries'
import type { Site, Tool, Worker } from '@/types/database'

type DamageStatus = 'reported' | 'inspected' | 'under_repair' | 'written_off' | 'resolved'
type DamageRecord = {
  id: string
  tool_id: string
  worker_id: string | null
  site_id: string | null
  tool_name: string
  asset_code: string
  reported_by: string
  worker_name: string | null
  site: string
  reported_at: string
  damage_description: string
  status: DamageStatus
  repair?: { status: string; started_at?: string | null; completed_at?: string | null }
}

const STATUS_OPTIONS: DamageStatus[] = ['reported', 'inspected', 'under_repair', 'written_off', 'resolved']

export default function DamagesPage() {
  const [damages, setDamages] = useState<DamageRecord[]>([])
  const [tools, setTools] = useState<Tool[]>([])
  const [workers, setWorkers] = useState<Worker[]>([])
  const [sites, setSites] = useState<Site[]>([])
  const [filterStatus, setFilterStatus] = useState('all')
  const [showForm, setShowForm] = useState(false)
  const [viewDetail, setViewDetail] = useState<DamageRecord | null>(null)
  const [form, setForm] = useState({ tool_id: '', worker_id: '', site_id: '', damage_description: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function loadData() {
    setLoading(true)
    setError('')
    try {
      const [damageRows, toolRows, workerRows, siteRows] = await Promise.all([
        getDamagedAndRepairs(), getAllTools(), getAllWorkers(), getSites(),
      ])
      setDamages((damageRows as any[]).map(row => ({
        id: row.id,
        tool_id: row.tool_id,
        worker_id: row.worker_id,
        site_id: row.site_id,
        tool_name: firstRelation(row.tools)?.tool_name ?? 'Unknown tool',
        asset_code: firstRelation(row.tools)?.asset_code ?? '—',
        reported_by: firstRelation(row.users)?.full_name ?? 'Storekeeper',
        worker_name: firstRelation(row.workers)?.full_name ?? null,
        site: firstRelation(row.sites)?.name ?? '—',
        reported_at: row.reported_at,
        damage_description: row.damage_description ?? '',
        status: row.status,
        repair: firstRelation(row.repairs) ?? undefined,
      })))
      setTools(toolRows as Tool[])
      setWorkers(workerRows.filter(worker => worker.status === 'active'))
      setSites(siteRows)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load damage records')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadData() }, [])

  const filtered = useMemo(
    () => damages.filter(damage => filterStatus === 'all' || damage.status === filterStatus),
    [damages, filterStatus],
  )

  async function submitDamage(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!form.tool_id) {
      setError('Select the tool before submitting the report.')
      return
    }
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await reportDamage({
        tool_id: form.tool_id,
        worker_id: form.worker_id || null,
        site_id: form.site_id || null,
        damage_description: form.damage_description.trim(),
      })
      setShowForm(false)
      setForm({ tool_id: '', worker_id: '', site_id: '', damage_description: '' })
      setSuccess('Damage report recorded.')
      await loadData()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save damage report')
    } finally {
      setSaving(false)
    }
  }

  async function changeStatus(record: DamageRecord, status: DamageStatus) {
    setError('')
    try {
      await updateDamageStatus(record.id, status)
      setDamages(current => current.map(item => item.id === record.id
        ? { ...item, status, repair: status === 'under_repair'
          ? { status: 'in_progress', started_at: item.repair?.started_at ?? new Date().toISOString() }
          : status === 'resolved' && item.repair
            ? { ...item.repair, status: 'completed', completed_at: new Date().toISOString() }
            : item.repair }
        : item))
      setViewDetail(current => current?.id === record.id ? { ...current, status } : current)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update damage status')
    }
  }

  const count = (status: DamageStatus) => damages.filter(record => record.status === status).length

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-xl font-bold text-charcoal">Damaged & Repairs</h1><p className="text-sm text-muted mt-0.5">Record damage and track repair status</p></div>
        <Button onClick={() => { setError(''); setShowForm(true) }}>+ Report Damage</Button>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {success && <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">{success}</p>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatTile label="Reported" count={count('reported')} color="red" />
        <StatTile label="Inspected" count={count('inspected')} color="amber" />
        <StatTile label="Under Repair" count={count('under_repair')} color="blue" />
        <StatTile label="Resolved / Written Off" count={count('resolved') + count('written_off')} color="green" />
      </div>

      <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="form-input w-48">
        <option value="all">All Status</option>
        {STATUS_OPTIONS.map(status => <option key={status} value={status}>{status.replace('_', ' ')}</option>)}
      </select>

      <div className="space-y-3">
        {loading ? <p className="py-8 text-center text-sm text-muted">Loading damage records…</p> :
          filtered.map(record => <DamageCard key={record.id} record={record} onView={() => setViewDetail(record)} />)}
        {!loading && filtered.length === 0 && <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-muted">No damage records found</div>}
      </div>

      <Modal open={showForm} onClose={() => setShowForm(false)} title="Report Damage" size="md"
        footer={<>
          <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
          <Button type="submit" form="damage-form" loading={saving}>Submit Report</Button>
        </>}>
        <form id="damage-form" onSubmit={submitDamage} className="space-y-4">
          <div><label className="form-label">Tool *</label><select value={form.tool_id} onChange={e => setForm(current => ({ ...current, tool_id: e.target.value }))} className="form-input" required>
            <option value="">Select tool…</option>
            {tools.map(tool => <option key={tool.id} value={tool.id}>{tool.tool_name}{tool.asset_code ? ` (${tool.asset_code})` : ''}</option>)}
          </select></div>
          <div><label className="form-label">Worker (if applicable)</label><select value={form.worker_id} onChange={e => setForm(current => ({ ...current, worker_id: e.target.value }))} className="form-input">
            <option value="">Not applicable</option>{workers.map(worker => <option key={worker.id} value={worker.id}>{worker.full_name} ({worker.worker_id})</option>)}
          </select></div>
          <div><label className="form-label">Site</label><select value={form.site_id} onChange={e => setForm(current => ({ ...current, site_id: e.target.value }))} className="form-input">
            <option value="">Not specified</option>{sites.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
          </select></div>
          <div><label className="form-label">Damage Description *</label><textarea value={form.damage_description} onChange={e => setForm(current => ({ ...current, damage_description: e.target.value }))} className="form-input" rows={3} required placeholder="Describe what happened…" /></div>
          <p className="text-xs text-muted">Damage reports are attributed to your signed-in account. They do not presume misconduct by the worker.</p>
        </form>
      </Modal>

      <Modal open={!!viewDetail} onClose={() => setViewDetail(null)} title="Damage Details" size="md"
        footer={<Button variant="secondary" onClick={() => setViewDetail(null)}>Close</Button>}>
        {viewDetail && <div className="space-y-4">
          <div className="flex items-center justify-between"><div><div className="font-bold text-lg">{viewDetail.tool_name}</div><div className="text-xs text-muted font-mono">{viewDetail.asset_code}</div></div><StatusBadge status={viewDetail.status} /></div>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <DetailRow label="Reported By" value={viewDetail.reported_by} />
            <DetailRow label="Date" value={new Date(viewDetail.reported_at).toLocaleDateString('en-GB')} />
            <DetailRow label="Worker" value={viewDetail.worker_name || '—'} />
            <DetailRow label="Site" value={viewDetail.site} />
          </div>
          <div><div className="text-sm font-medium text-muted mb-1">Description</div><p className="text-sm">{viewDetail.damage_description}</p></div>
          {viewDetail.repair && <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm">
            <div className="font-medium text-amber-800">Repair Status: {viewDetail.repair.status.replace('_', ' ')}</div>
            {viewDetail.repair.started_at && <div className="text-amber-700 mt-1">Started: {new Date(viewDetail.repair.started_at).toLocaleDateString('en-GB')}</div>}
            {viewDetail.repair.completed_at && <div className="text-green-700 mt-1">Completed: {new Date(viewDetail.repair.completed_at).toLocaleDateString('en-GB')}</div>}
          </div>}
          <div><label className="form-label">Update Status</label><select value={viewDetail.status} onChange={e => void changeStatus(viewDetail, e.target.value as DamageStatus)} className="form-input">
            {STATUS_OPTIONS.map(status => <option key={status} value={status}>{status.replace('_', ' ')}</option>)}
          </select></div>
        </div>}
      </Modal>
    </div>
  )
}

function DamageCard({ record, onView }: { record: DamageRecord; onView: () => void }) {
  return <button type="button" className="w-full text-left bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:shadow-md transition-shadow" onClick={onView}>
    <div className="flex items-start justify-between gap-4">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2"><span className="font-semibold">{record.tool_name}</span><span className="font-mono text-xs text-muted">{record.asset_code}</span></div>
        <p className="text-sm text-slate-600 mt-1 line-clamp-1">{record.damage_description}</p>
        <div className="flex items-center gap-2 mt-2 text-xs text-muted"><span>{record.reported_by}</span><span>·</span><span>{record.site}</span><span>·</span><span>{new Date(record.reported_at).toLocaleDateString('en-GB')}</span>{record.worker_name && <><span>·</span><span>Worker: {record.worker_name}</span></>}</div>
      </div>
      <StatusBadge status={record.status} />
    </div>
  </button>
}

function StatusBadge({ status }: { status: string }) {
  const cls: Record<string, string> = { reported: 'badge badge-red', inspected: 'badge badge-yellow', under_repair: 'badge badge-blue', written_off: 'badge badge-gray', resolved: 'badge badge-green' }
  return <span className={cls[status] || 'badge badge-gray'}>{status.replace('_', ' ')}</span>
}

function StatTile({ label, count, color }: { label: string; count: number; color: string }) {
  const colors: Record<string, string> = { red: 'bg-red-50 border-red-200 text-red-700', amber: 'bg-amber-50 border-amber-200 text-amber-700', blue: 'bg-blue-50 border-blue-200 text-blue-700', green: 'bg-green-50 border-green-200 text-green-700' }
  return <div className={`rounded-xl border p-4 ${colors[color]}`}><p className="text-sm opacity-80">{label}</p><p className="text-2xl font-bold mt-1">{count}</p></div>
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return <div><div className="text-xs text-muted">{label}</div><div className="font-medium">{value}</div></div>
}

function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null
}
