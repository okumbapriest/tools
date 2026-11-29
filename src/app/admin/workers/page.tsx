import { getWorkerDirectory } from '@/lib/queries'

export default async function AdminWorkersPage() {
  const workers = await getWorkerDirectory() as any[]
  const active = workers.filter(worker => worker.status === 'active').length
  return <div className="space-y-6">
    <header><h1 className="text-xl font-bold text-brand-charcoal">Workers</h1><p className="text-sm text-brand-muted mt-1">Company-wide worker directory across registered construction sites.</p></header>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="stat-card"><p className="text-sm text-slate-500">Registered workers</p><p className="text-3xl font-bold mt-1">{workers.length.toLocaleString()}</p></div>
      <div className="stat-card"><p className="text-sm text-slate-500">Active workers</p><p className="text-3xl font-bold mt-1">{active.toLocaleString()}</p></div>
    </div>
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
      <table className="w-full text-sm data-table"><thead><tr><th>Worker ID</th><th>Full name</th><th>Trade</th><th>Phone</th><th>Assigned site</th><th>Status</th><th>Registered</th></tr></thead>
      <tbody>{workers.map(worker=><tr key={worker.id}><td className="font-mono text-xs text-brand-blue">{worker.worker_id}</td><td className="font-semibold">{worker.full_name}</td><td>{worker.trade||'—'}</td><td>{worker.phone_number||'—'}</td><td>{worker.sites?.name||'—'}</td><td><span className={worker.status==='active'?'badge badge-green':'badge badge-gray'}>{worker.status}</span></td><td>{new Date(worker.created_at).toLocaleDateString('en-GB')}</td></tr>)}{workers.length===0&&<tr><td colSpan={7} className="text-center py-8 text-muted">No workers have been registered.</td></tr>}</tbody></table>
    </section>
  </div>
}
