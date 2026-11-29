'use client'

import { useEffect, useMemo, useState } from 'react'
import { acknowledgeToolTransfer, createToolTransfer, getAllWorkers, getPendingTransfers, getTransferCandidates } from '@/lib/queries'
import type { Worker } from '@/types/database'

type TransferItem = { id: string; remaining: number; tools: { tool_name: string; asset_code: string | null } | null }
type TransferIssue = {
  id: string
  reference: string
  worker_id: string
  workers: { full_name: string; worker_id: string } | null
  issue_items: TransferItem[]
}

function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null
}
type PendingTransfer = {
  id: string
  reference: string
  from_worker_id: string
  to_worker_id: string
  transfer_reason: string | null
  created_at: string
  workers_from: { full_name: string; worker_id: string } | { full_name: string; worker_id: string }[] | null
  workers_to: { full_name: string; worker_id: string } | { full_name: string; worker_id: string }[] | null
  issue_items: { issue_id: string; tools: { tool_name: string; asset_code: string | null } | { tool_name: string; asset_code: string | null }[] | null } | { issue_id: string; tools: { tool_name: string; asset_code: string | null } | { tool_name: string; asset_code: string | null }[] | null }[] | null
}

export default function TransfersPage() {
  const [issues, setIssues] = useState<TransferIssue[]>([])
  const [workers, setWorkers] = useState<Worker[]>([])
  const [pendingTransfers, setPendingTransfers] = useState<PendingTransfer[]>([])
  const [selectedIssue, setSelectedIssue] = useState('')
  const [toWorker, setToWorker] = useState('')
  const [reason, setReason] = useState('')
  const [witnessed, setWitnessed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function loadData() {
    setLoading(true)
    setError('')
    try {
      const [issueRows, workerRows, transferRows] = await Promise.all([
        getTransferCandidates(), getAllWorkers(), getPendingTransfers(),
      ])
      setIssues((issueRows as any[]).map(row => ({
        ...row,
        workers: firstRelation(row.workers),
        issue_items: (row.issue_items ?? []).map((item: any) => ({ ...item, tools: firstRelation(item.tools) })),
      })))
      setWorkers(workerRows.filter(worker => worker.status === 'active'))
      setPendingTransfers((transferRows as any[]).map(row => ({
        ...row,
        workers_from: firstRelation(row.workers_from),
        workers_to: firstRelation(row.workers_to),
        issue_items: firstRelation(row.issue_items),
      })))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load transfer records')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadData() }, [])

  const issue = issues.find(item => item.id === selectedIssue)
  const recipientOptions = useMemo(
    () => workers.filter(worker => worker.id !== issue?.worker_id),
    [workers, issue],
  )
  const pendingGroups = useMemo(() => {
    const groups = new Map<string, PendingTransfer[]>()
    for (const transfer of pendingTransfers) {
      const issueId = firstRelation(transfer.issue_items)?.issue_id
      if (!issueId) continue
      groups.set(issueId, [...(groups.get(issueId) ?? []), transfer])
    }
    return [...groups.entries()].map(([issueId, rows]) => ({ issueId, rows }))
  }, [pendingTransfers])

  async function submitTransfer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedIssue || !toWorker || !issue) {
      setError('Choose an issue and a different active worker.')
      return
    }
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const result = await createToolTransfer(selectedIssue, toWorker, reason.trim())
      setSuccess(`Transfer ${Array.isArray(result) ? result.map((row: { reference: string }) => row.reference).join(', ') : ''} recorded. It remains pending until recipient acknowledgement is witnessed.`)
      setSelectedIssue('')
      setToWorker('')
      setReason('')
      await loadData()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to record transfer')
    } finally {
      setSaving(false)
    }
  }

  async function recordAcknowledgement(transfer: PendingTransfer) {
    if (!witnessed) {
      setError('Confirm that you witnessed the new holder acknowledge receipt.')
      return
    }
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await acknowledgeToolTransfer(transfer.id)
      setSuccess(`Recipient acknowledgement recorded for transfer ${transfer.reference}. Custody is now assigned to the new holder.`)
      setWitnessed(false)
      await loadData()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to record acknowledgement')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <header><h1 className="text-xl font-bold text-charcoal">Transfers</h1><p className="text-sm text-muted mt-0.5">Formally record tool handovers between workers</p></header>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {success && <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">{success}</p>}

      <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <h2 className="font-semibold text-charcoal mb-4">Start a Transfer</h2>
        <form onSubmit={submitTransfer} className="space-y-4">
          <div><label className="form-label">Issue / Current Holder *</label><select required value={selectedIssue} onChange={event => { setSelectedIssue(event.target.value); setToWorker('') }} className="form-input">
            <option value="">Select an outstanding issue…</option>
            {issues.map(item => <option key={item.id} value={item.id}>{item.workers?.full_name ?? 'Worker'} ({item.workers?.worker_id}) · {item.reference}</option>)}
          </select></div>
          {issue && <div className="rounded-lg bg-slate-50 p-4">
            <p className="text-sm font-medium mb-2">All outstanding items on this issue will move together:</p>
            <ul className="space-y-1 text-sm">{issue.issue_items.map(item => <li key={item.id}>{item.remaining} × {item.tools?.tool_name ?? 'Tool'} {item.tools?.asset_code ? `(${item.tools.asset_code})` : ''}</li>)}</ul>
          </div>}
          <div><label className="form-label">New Holder *</label><select required value={toWorker} onChange={event => setToWorker(event.target.value)} className="form-input" disabled={!issue}>
            <option value="">Select an active worker…</option>
            {recipientOptions.map(worker => <option key={worker.id} value={worker.id}>{worker.full_name} ({worker.worker_id})</option>)}
          </select></div>
          <div><label className="form-label">Reason</label><textarea value={reason} onChange={event => setReason(event.target.value)} placeholder="Optional reason for this transfer" className="form-input" rows={2} /></div>
          <button type="submit" className="btn-primary" disabled={saving || loading || !issue || !toWorker}>{saving ? 'Recording…' : 'Confirm Transfer'}</button>
        </form>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4"><h2 className="font-semibold text-charcoal">Awaiting Recipient Acknowledgement</h2><button type="button" className="btn-secondary text-sm" onClick={() => void loadData()} disabled={loading}>Refresh</button></div>
        {loading ? <p className="py-6 text-center text-sm text-muted">Loading transfers…</p> : pendingGroups.length === 0 ?
          <p className="py-6 text-center text-sm text-muted">No transfers are awaiting acknowledgement.</p> :
          <div className="space-y-4">{pendingGroups.map(group => {
            const first = group.rows[0]
            return <div key={group.issueId} className="rounded-lg border border-slate-200 p-4">
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <p className="font-semibold">{firstRelation(first.workers_from)?.full_name ?? 'Current holder'} → {firstRelation(first.workers_to)?.full_name ?? 'New holder'}</p>
                  <p className="text-xs text-muted">{first.reference} · Initiated {new Date(first.created_at).toLocaleDateString('en-GB')}</p>
                  {first.transfer_reason && <p className="text-sm text-slate-600 mt-1">{first.transfer_reason}</p>}
                  <ul className="mt-2 text-sm">{group.rows.map(row => {
                    const item = firstRelation(row.issue_items)
                    const tool = firstRelation(item?.tools)
                    return <li key={row.id}>{tool?.tool_name ?? 'Tool'} {tool?.asset_code ? `(${tool.asset_code})` : ''}</li>
                  })}</ul>
                </div>
              </div>
              <label className="flex items-start gap-2 mt-4 text-sm text-slate-600">
                <input type="checkbox" checked={witnessed} onChange={event => setWitnessed(event.target.checked)} className="mt-1" />
                I witnessed the new holder acknowledge receipt in person.
              </label>
              <button type="button" onClick={() => void recordAcknowledgement(first)} disabled={saving || !witnessed} className="btn-primary mt-3">{saving ? 'Saving…' : 'Record Acknowledgement'}</button>
            </div>
          })}</div>}
      </section>
    </div>
  )
}
