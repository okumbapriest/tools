'use client'

import { useState } from 'react'
import { changeStorekeeperPassword } from '@/app/actions'

export default function StorekeeperAccountPage() {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    const form = event.currentTarget
    try {
      const result = await changeStorekeeperPassword(new FormData(form))
      if (result.error) setError(result.error)
      if (result.success) {
        setSuccess(result.success)
        form.reset()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to change your password')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-charcoal">Account & Password</h1>
        <p className="mt-1 text-sm text-muted">Manage the password for your Storekeeper login.</p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-2 font-semibold text-charcoal">Change Password</h2>
        <p className="mb-5 text-sm text-slate-600">Your administrator provided your initial password. Change it here to a private password only you know.</p>

        {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {success && <p role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">{success}</p>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="new-password" className="form-label">New password *</label>
            <input id="new-password" name="new_password" type="password" required minLength={10} autoComplete="new-password" className="form-input" placeholder="At least 10 characters" />
          </div>
          <div>
            <label htmlFor="confirm-password" className="form-label">Confirm new password *</label>
            <input id="confirm-password" name="confirm_password" type="password" required minLength={10} autoComplete="new-password" className="form-input" placeholder="Enter the new password again" />
          </div>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Updating…' : 'Change Password'}</button>
        </form>
      </section>

      <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800">
        <strong>Security tip:</strong> Do not share your password with anyone. Use a unique password that you do not use for another account.
      </div>
    </div>
  )
}
