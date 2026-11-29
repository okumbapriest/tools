'use client'

import ReportGenerator from '@/components/ReportGenerator'

const REPORTS = [
  { id: 'inventory', label: 'Complete Inventory', description: 'Full tool register with balances' },
  { id: 'available', label: 'Available Stock', description: 'Tools ready for issue' },
  { id: 'issued', label: 'Issued Tools', description: 'Tools currently held by workers' },
  { id: 'outstanding', label: 'Overdue Tools', description: 'Tools past their expected return date' },
  { id: 'returns', label: 'Returns Log', description: 'Returns and inspected conditions' },
  { id: 'damaged', label: 'Damaged Tools', description: 'Reported damage and repairs' },
  { id: 'missing', label: 'Missing Tools', description: 'Inventory marked missing' },
  { id: 'worker', label: 'Worker Responsibility', description: 'Outstanding tools by worker' },
  { id: 'movements', label: 'Movement History', description: 'Stock movement ledger' },
  { id: 'site', label: 'Site Inventory', description: 'Tools currently held per site' },
]

export default function StorekeeperReportsPage() {
  return (
    <div className="space-y-6 max-w-3xl">
      <div><h1 className="text-xl font-bold text-charcoal">Inventory Reports</h1><p className="text-sm text-muted mt-0.5">Generate and download live store reports</p></div>
      <ReportGenerator reports={REPORTS} />
    </div>
  )
}
