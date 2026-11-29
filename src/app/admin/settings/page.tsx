'use client'

import { useEffect, useState } from 'react'
import { getReportPreferences, saveReportPreferences } from '@/lib/queries'
import { REPORT_PERIODS } from '@/lib/constants'

export default function SettingsPage() {
  const [periodDays, setPeriodDays] = useState(30)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    getReportPreferences()
      .then(value => setPeriodDays(Number(value.periodDays) || 30))
      .catch(e => setError(e instanceof Error ? e.message : 'Unable to load report preferences'))
      .finally(() => setLoading(false))
  }, [])

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSaved(false)
    try {
      await saveReportPreferences({ periodDays, format: 'csv' })
      setSaved(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save report preferences')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div><h1 className="text-xl font-bold text-charcoal">Settings</h1><p className="text-sm text-muted mt-0.5">Configure supported report defaults</p></div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <form onSubmit={handleSave} className="space-y-6">
        <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <h2 className="font-semibold text-charcoal mb-4">Report Defaults</h2>
          <div className="space-y-4">
            <div><label htmlFor="report-period" className="form-label">Default Report Period</label>
              <select id="report-period" value={periodDays} onChange={event => setPeriodDays(Number(event.target.value))} className="form-input max-w-md" disabled={loading}>
                {REPORT_PERIODS.map(period => <option key={period.days} value={period.days}>{period.label}</option>)}
              </select>
            </div>
            <div><label className="form-label">Export Format</label><p className="form-input max-w-md bg-slate-50 text-slate-500">CSV</p>
              <p className="mt-1 text-xs text-slate-400">CSV is the currently supported downloadable report format.</p>
            </div>
          </div>
        </section>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
          Email notifications, two-factor authentication, session enforcement, and automatic data retention are not configured in this application. Those controls are intentionally not presented as active settings.
        </div>

        <div className="flex items-center gap-4">
          <button type="submit" className="btn-primary py-2.5 px-8" disabled={saving || loading}>{saving ? 'Saving…' : 'Save Settings'}</button>
          {saved && <span role="status" className="text-sm text-green-600">Report preferences saved.</span>}
        </div>
      </form>
    </div>
  )
}
