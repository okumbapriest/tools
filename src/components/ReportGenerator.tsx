'use client'

import { useEffect, useState } from 'react'
import { REPORT_PERIODS } from '@/lib/constants'
import { downloadCsvReport } from '@/lib/report-export'
import { getReportPreferences, getReportRows, recordReportGeneration } from '@/lib/queries'

export type ReportOption = { id: string; label: string; description: string }

export default function ReportGenerator({ reports }: { reports: ReportOption[] }) {
  const [periodDays, setPeriodDays] = useState(30)
  const [selectedType, setSelectedType] = useState('inventory')
  const [generating, setGenerating] = useState(false)
  const [loadingPreferences, setLoadingPreferences] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    getReportPreferences()
      .then(value => setPeriodDays(Number(value.periodDays) || 30))
      .catch(e => setError(e instanceof Error ? e.message : 'Unable to load report preferences'))
      .finally(() => setLoadingPreferences(false))
  }, [])

  async function generateReport() {
    setGenerating(true)
    setError('')
    setSuccess('')
    try {
      const period = REPORT_PERIODS.find(item => item.days === periodDays) ?? REPORT_PERIODS[1]
      const now = new Date()
      const start = new Date(now)
      start.setDate(start.getDate() - period.days)
      const rows = await getReportRows(selectedType, period.days)
      await recordReportGeneration({
        reportType: selectedType,
        periodStart: start.toISOString().slice(0, 10),
        periodEnd: now.toISOString().slice(0, 10),
        format: 'csv',
      })
      const report = reports.find(item => item.id === selectedType)
      const date = now.toISOString().slice(0, 10)
      downloadCsvReport(`toolroom-${selectedType}-${date}.csv`, rows)
      setSuccess(`${report?.label ?? selectedType} downloaded as CSV (${rows.length} row${rows.length === 1 ? '' : 's'}).`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to generate report')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {success && <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">{success}</p>}

      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h2 className="font-semibold text-charcoal mb-3">Select Period</h2>
        <div className="flex flex-wrap gap-2">
          {REPORT_PERIODS.map(period => <button key={period.days} type="button" onClick={() => setPeriodDays(period.days)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${periodDays === period.days ? 'bg-brand-blue text-white' : 'border border-slate-200 text-slate-600 hover:border-brand-blue hover:text-brand-blue'}`}>
            {period.label}
          </button>)}
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h2 className="font-semibold text-charcoal mb-3">Report Type</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {reports.map(report => <button key={report.id} type="button" onClick={() => setSelectedType(report.id)}
            className={`text-left p-4 rounded-xl border-2 transition-all ${selectedType === report.id ? 'border-brand-blue bg-blue-50' : 'border-slate-200 hover:border-slate-300'}`}>
            <div className={`font-semibold text-sm ${selectedType === report.id ? 'text-brand-blue' : 'text-charcoal'}`}>{report.label}</div>
            <div className="text-xs text-muted mt-0.5">{report.description}</div>
          </button>)}
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h2 className="font-semibold text-charcoal mb-2">Export Format</h2>
        <p className="text-sm text-slate-700 mb-5">CSV — opens in spreadsheet applications</p>
        <button type="button" onClick={() => void generateReport()} disabled={generating || loadingPreferences} className="btn-primary py-3 px-8 text-base">
          {generating ? 'Generating and downloading…' : 'Generate & Download CSV →'}
        </button>
      </section>

      <p className="text-xs text-muted text-center">The selected report is built from live operational data. Generated reports are recorded in the audit table.</p>
    </div>
  )
}
