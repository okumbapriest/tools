'use client'

import { useEffect, useState } from 'react'
import { appointStorekeeper, getAppointedStorekeeper, getStorekeeperCandidates, removeStorekeeper } from '@/lib/queries'
import { createStorekeeperAccount } from '@/app/actions'

type StorekeeperAssignment = {
  id: string
  user_id: string
  appointed_at: string
  users: { id: string; full_name: string | null; email: string; phone_number: string | null } | null
}
type Candidate = { id: string; full_name: string | null; email: string }

export default function StorekeeperControlPage() {
  const [current, setCurrent] = useState<StorekeeperAssignment | null>(null)
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [mode, setMode] = useState<'view' | 'appoint' | 'remove' | 'create'>('view')
  const [selectedUser, setSelectedUser] = useState('')
  const [confirmText, setConfirmText] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState('')
  const [createdEmail, setCreatedEmail] = useState('')
  const [error, setError] = useState('')

  async function loadData() {
    setLoading(true)
    setError('')
    try {
      const [assignment, availableUsers] = await Promise.all([getAppointedStorekeeper(), getStorekeeperCandidates()])
      setCurrent(assignment as StorekeeperAssignment | null)
      setCandidates(availableUsers as Candidate[])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load storekeeper access')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadData() }, [])

  async function handleAppoint() {
    if (!selectedUser) {
      setError('Select a user before confirming the appointment.')
      return
    }
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await appointStorekeeper(selectedUser)
      const name = candidates.find(user => user.id === selectedUser)?.full_name ?? 'The selected user'
      setSuccess(`${name} is now the active storekeeper.`)
      setMode('view')
      setSelectedUser('')
      await loadData()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to appoint storekeeper')
    } finally {
      setSaving(false)
    }
  }

  async function handleCreateAccount(formData: FormData) {
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const result = await createStorekeeperAccount(formData)
      if (result.error) {
        setError(result.error)
        return
      }
      setSuccess(result.success || 'Storekeeper account created.')
      setMode('view')
      setCreatedEmail('')
      await loadData()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to create the storekeeper account')
    } finally {
      setSaving(false)
    }
  }

  async function handleRemove() {
    const name = current?.users?.full_name ?? ''
    if (!current || confirmText.trim() !== name) {
      setError('Type the current storekeeper’s full name to confirm removal.')
      return
    }
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await removeStorekeeper(current.user_id)
      setSuccess(`${name} no longer has storekeeper access. Historical records are preserved.`)
      setMode('view')
      setConfirmText('')
      await loadData()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to remove storekeeper access')
    } finally {
      setSaving(false)
    }
  }

  const currentName = current?.users?.full_name ?? current?.users?.email ?? ''
  const selected = candidates.find(user => user.id === selectedUser)

  return (
    <div className="space-y-6 max-w-2xl">
      <div><h1 className="text-xl font-bold text-charcoal">Storekeeper Control</h1><p className="text-sm text-muted mt-0.5">Appoint and manage access to the physical store</p></div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {success && <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">{success}</p>}

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <h2 className="font-semibold text-charcoal mb-4">Current Storekeeper</h2>
        {loading ? <p className="py-4 text-sm text-muted">Loading current access…</p> : current ? (
          <div className="flex items-center gap-4 mb-5">
            <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center text-brand-blue font-bold text-2xl">{currentName.charAt(0).toUpperCase()}</div>
            <div><div className="font-bold text-lg text-charcoal">{currentName}</div><div className="text-sm text-muted">{current.users?.email}</div>
              <div className="text-xs text-slate-400 mt-1">Active since {new Date(current.appointed_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
            </div>
          </div>
        ) : <p className="text-muted py-4">No active storekeeper is appointed.</p>}

        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => { setError(''); setMode('create') }} className="btn-primary" disabled={loading}>
            Create Storekeeper Login
          </button>
          <button type="button" onClick={() => { setError(''); setMode('appoint') }} className="btn-secondary" disabled={loading}>
            Appoint Existing User
          </button>
          {current && <button type="button" onClick={() => { setError(''); setMode('remove') }} className="btn-danger" disabled={loading}>Remove Storekeeper</button>}
        </div>
      </div>

      {mode === 'create' && <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <h2 className="font-semibold text-charcoal mb-2">Create Storekeeper Login</h2>
        <p className="text-sm text-muted mb-5">Enter the email and temporary password the storekeeper will use to sign in. They can change the password themselves after signing in.</p>
        <form action={handleCreateAccount} className="space-y-4">
          <div><label htmlFor="storekeeper-name" className="form-label">Full name (optional)</label>
            <input id="storekeeper-name" name="full_name" type="text" maxLength={200} className="form-input" placeholder="Storekeeper's full name" /></div>
          <div><label htmlFor="storekeeper-email" className="form-label">Storekeeper email *</label>
            <input id="storekeeper-email" name="email" type="email" required autoComplete="email" className="form-input" placeholder="storekeeper@company.com" /></div>
          <div><label htmlFor="storekeeper-password" className="form-label">Temporary password *</label>
            <input id="storekeeper-password" name="password" type="password" required minLength={10} autoComplete="new-password" className="form-input" placeholder="At least 10 characters" />
            <p className="mt-1 text-xs text-slate-500">Share this password securely. The storekeeper can replace it from their Account & Password page.</p></div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setMode('view')} className="btn-secondary" disabled={saving}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Creating…' : 'Create & Appoint Storekeeper'}</button>
          </div>
        </form>
      </div>}

      {mode === 'appoint' && <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <h2 className="font-semibold text-charcoal mb-4">Appoint New Storekeeper</h2>
        {candidates.length ? <div className="space-y-4">
          <div><label className="form-label">Select an existing user *</label><select value={selectedUser} onChange={event => setSelectedUser(event.target.value)} className="form-input">
            <option value="">Choose a user…</option>{candidates.map(user => <option key={user.id} value={user.id}>{user.full_name || user.email} ({user.email})</option>)}
          </select></div>
          {selected && <div className="bg-slate-50 rounded-lg p-4 text-sm space-y-2">
            <div className="flex justify-between"><span className="text-muted">Full Name</span><span className="font-medium">{selected.full_name || 'Not provided'}</span></div>
            <div className="flex justify-between"><span className="text-muted">Email</span><span>{selected.email}</span></div>
            <div className="flex justify-between"><span className="text-muted">Role</span><span className="badge badge-blue">Storekeeper</span></div>
          </div>}
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setMode('view')} className="btn-secondary" disabled={saving}>Cancel</button>
            <button type="button" onClick={() => void handleAppoint()} className="btn-primary" disabled={saving || !selectedUser}>{saving ? 'Saving…' : 'Confirm Appointment'}</button>
          </div>
        </div> : <div>
          <p className="text-sm text-muted">No other user accounts are available to appoint. Create an account first, then return here.</p>
          <button type="button" onClick={() => setMode('view')} className="btn-secondary mt-4">Close</button>
        </div>}
      </div>}

      {mode === 'remove' && current && <div className="bg-white rounded-xl border border-red-200 p-6 shadow-sm">
        <h2 className="font-semibold text-red-700 mb-2">Remove Storekeeper Access</h2>
        <p className="text-sm text-red-600/80 mb-4">This removes {currentName}’s access to the store portal. Historical transactions remain preserved.</p>
        <label className="form-label">Type “{currentName}” to confirm</label>
        <input type="text" value={confirmText} onChange={event => setConfirmText(event.target.value)} className="form-input mb-4" placeholder="Enter full name…" />
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={() => setMode('view')} className="btn-secondary" disabled={saving}>Cancel</button>
          <button type="button" onClick={() => void handleRemove()} className="btn-danger" disabled={saving || confirmText.trim() !== currentName}>{saving ? 'Removing…' : 'Remove Access'}</button>
        </div>
      </div>}

      <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 text-sm text-blue-700">
        <strong>Note:</strong> Creating a login automatically appoints that account as the active storekeeper. Only one storekeeper account is active at a time; replacing the current storekeeper removes their portal role but preserves historical records.
      </div>
    </div>
  )
}
