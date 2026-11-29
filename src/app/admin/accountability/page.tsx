import { getOutstandingTools } from '@/lib/queries'

export default async function AccountabilityPage() {
  const issues = await getOutstandingTools({ status: 'all' }) as any[] ?? []
  const records = issues.flatMap(issue => (issue.issue_items ?? []).map((item: any) => {
    const returned = (item.return_items ?? []).reduce((sum: number, row: any) => sum + (row.quantity_returned ?? 0), 0)
    const issued = item.quantity ?? 0
    const remaining = Math.max(0, issued - returned)
    return { issue, item, issued, returned, remaining }
  })).filter((row: any) => row.remaining > 0)
  const today = new Date().toISOString().slice(0, 10)
  const overdue = records.filter((r: any) => r.issue.expected_return_date && r.issue.expected_return_date < today)
  const totalOutstanding = records.reduce((sum: number, r: any) => sum + r.remaining, 0)
  return <div className="space-y-6">
    <header><h1 className="text-xl font-bold text-charcoal">Tool Accountability</h1><p className="text-sm text-muted mt-1">Live custody register: who holds each tool, at which site and when it is due back.</p></header>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <SummaryCard label="Open issue lines" value={records.length}/>
      <SummaryCard label="Tools still with workers" value={totalOutstanding}/>
      <SummaryCard label="Overdue issue lines" value={overdue.length}/>
    </div>
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
      <table className="w-full text-sm data-table"><thead><tr><th>Issue reference</th><th>Worker / ID</th><th>Tool</th><th>Issued</th><th>Returned</th><th>Outstanding</th><th>Site</th><th>Due date</th><th>Status</th></tr></thead>
        <tbody>{records.map(({issue,item,issued,returned,remaining}: any) => {
          const isOverdue = !!issue.expected_return_date && issue.expected_return_date < today
          return <tr key={item.id}><td className="font-mono text-xs text-brand-blue">{issue.reference}</td><td className="font-medium">{issue.workers?.full_name ?? '—'}<span className="block text-xs text-muted">{issue.workers?.worker_id ?? '—'}</span></td><td>{item.tools?.tool_name ?? '—'}<span className="block text-xs text-muted">{item.tools?.asset_code ?? ''}</span></td><td>{issued}</td><td>{returned}</td><td className="font-bold">{remaining}</td><td>{issue.workers?.sites?.name ?? '—'}</td><td>{issue.expected_return_date ? new Date(issue.expected_return_date+'T00:00:00').toLocaleDateString('en-GB') : '—'}</td><td><span className={isOverdue?'badge badge-red':'badge badge-blue'}>{isOverdue?'Overdue':returned?'Partially returned':'Issued'}</span></td></tr>
        })}{records.length===0&&<tr><td colSpan={9} className="text-center py-10 text-muted">No tools are currently outstanding.</td></tr>}</tbody>
      </table>
    </div>
  </div>
}
function SummaryCard({label,value}:{label:string;value:number}) { return <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-sm text-slate-500">{label}</p><p className="text-3xl font-bold text-slate-900 mt-1">{value.toLocaleString()}</p></div> }
