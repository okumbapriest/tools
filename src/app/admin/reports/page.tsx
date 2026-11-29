'use client'

import ReportGenerator from '@/components/ReportGenerator'

const REPORTS = [
  { id: 'inventory', label: 'Complete Inventory', description: 'Full stock overview with balances' },
  { id: 'available', label: 'Available Stock', description: 'Tools currently available in store' },
  { id: 'issued', label: 'Issued Tools', description: 'Tools currently held by workers' },
  { id: 'outstanding', label: 'Overdue Tools', description: 'Tools past their expected return date' },
  { id: 'returns', label: 'Returns Log', description: 'Returned tools and recorded conditions' },
  { id: 'damaged', label: 'Damaged Tools', description: 'Reported damage and repair status' },
  { id: 'worker', label: 'Worker Responsibility', description: 'Outstanding tools by worker' },
  { id: 'movements', label: 'Tool Movement History', description: 'Stock movement ledger' },
]

export default function AdminReportsPage() {
  return (
    <div className="space-y-6 max-w-3xl">
      <div><h1 className="text-xl font-bold text-charcoal">Inventory Reports</h1><p className="text-sm text-muted mt-0.5">Generate and download live data reports for any period</p></div>
      <ReportGenerator reports={REPORTS} />
    </div>
  )
}
