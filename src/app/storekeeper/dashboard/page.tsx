import { getDashboardStats, getTodayMovements, getOutstandingTools, searchWorkers } from '@/lib/queries'
import Link from 'next/link'
import { createServerSupabaseClient } from '@/lib/supabase/server'

const reportPeriods = [['This Week',7],['This Month',30],['3 Months',90],['6 Months',180],['1 Year',365]] as const

export default async function StorekeeperDashboardPage({searchParams}:{searchParams:Promise<{q?:string}>}) {
  const {q=''}=await searchParams
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = await supabase.from('users').select('full_name').eq('id', user?.id).single()
  const welcomeName = profile?.full_name || 'Storekeeper'
  const query=q.trim()
  const [stats,movements,outstanding,workers]=await Promise.all([
    getDashboardStats(),getTodayMovements(),getOutstandingTools({status:'all'}),query?searchWorkers(query):Promise.resolve([]),
  ])

  return (
    <div className="portal-storekeeper-dashboard">
      <div className="flex items-start justify-between gap-4">
        <div><h1 className="text-2xl font-bold text-brand-charcoal">Welcome, {welcomeName}</h1><p className="text-sm text-brand-muted mt-1">Manage the store. Keep track of every tool.</p></div>
        <p className="hidden sm:block text-right text-sm font-semibold leading-tight text-brand-blue">Every Tool<br/>Accounted For.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Metric title="Total Tools" value={stats.total_tools.toLocaleString()} icon="tool"/>
        <Metric title="Available" value={stats.in_store.toLocaleString()} icon="store"/>
        <Metric title="Issued" value={stats.issued.toLocaleString()} icon="issued"/>
        <Metric title="Overdue" value={stats.overdue.toLocaleString()} icon="warning" danger/>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Link href="/storekeeper/issue-tools" className="dashboard-action bg-brand-blue text-white hover:bg-blue-700"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3v18m9-9H3"/></svg>Issue Tools</Link>
        <Link href="/storekeeper/returns" className="dashboard-action border border-brand-blue bg-white text-brand-blue hover:bg-blue-50"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v4"/></svg>Record Return</Link>
      </div>

      <div className="portal-storekeeper-middle">
        <section className="portal-panel">
          <div className="flex items-center gap-3 mb-3"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="w-5 h-5 text-brand-blue"><circle cx="10.8" cy="10.8" r="6.4"/><path d="m16 16 4.5 4.5"/></svg><h2 className="portal-panel-title">Search Workers</h2></div>
          <form method="get" className="flex gap-2 mb-3"><input className="worker-search-input flex-1" name="q" defaultValue={query} placeholder="Enter name or ID..." aria-label="Search workers by name or ID"/><button className="btn-primary" type="submit">Search</button></form>
          <div className="divide-y divide-slate-100">
            {query&&(workers??[]).slice(0,3).map((worker:any)=><div key={worker.id} className="flex items-center justify-between gap-2 py-2 text-sm"><div className="min-w-0"><p className="font-semibold text-slate-800 truncate">{worker.full_name}</p><p className="text-xs text-slate-500">{worker.worker_id} · {worker.trade||'Worker'}</p></div><span className={worker.status==='active'?'badge badge-green':'badge badge-gray'}>{worker.status}</span></div>)}
            {query&&(!workers||workers.length===0)&&<p className="text-sm text-slate-500 py-4">No workers match your search.</p>}
          </div>
          <Link href="/storekeeper/workers" className="inline-block text-xs text-brand-blue mt-2 hover:underline">Manage workers →</Link>
        </section>

        <section className="portal-panel">
          <h2 className="portal-panel-title mb-3">Quick Actions</h2>
          <QuickLink href="/storekeeper/workers" label="Add Worker"/>
          <QuickLink href="/storekeeper/tools" label="Register Tools"/>
          <QuickLink href="/storekeeper/damages" label="Record Damage"/>
        </section>
      </div>

      <div className="portal-storekeeper-bottom">
        <section className="portal-panel">
          <div className="flex items-center justify-between mb-3"><h2 className="portal-panel-title">Outstanding Tools</h2><Link href="/storekeeper/outstanding" className="text-xs text-brand-blue font-semibold">View All →</Link></div>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-slate-100"><th className="text-left py-2 pr-2 text-xs text-slate-500">Worker</th><th className="text-left py-2 pr-2 text-xs text-slate-500">Tools</th><th className="text-left py-2 text-xs text-slate-500">Since</th></tr></thead>
            <tbody>{(outstanding??[]).slice(0,3).map((issue:any)=><tr key={issue.id} className="border-b border-slate-50"><td className="py-2 pr-2 font-medium">{issue.workers?.full_name||'—'}</td><td className="py-2 pr-2 text-slate-600">{issue.issue_items?.reduce((sum:number,item:any)=>sum+item.quantity,0)??0}</td><td className="py-2 text-slate-500 whitespace-nowrap">{issue.created_at?new Date(issue.created_at).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):'—'}</td></tr>)}
            {(!outstanding||outstanding.length===0)&&<tr><td colSpan={3} className="py-6 text-center text-slate-500">No outstanding tools</td></tr>}</tbody></table></div>
        </section>

        <section className="portal-panel">
          <div className="flex items-center justify-between mb-3"><h2 className="portal-panel-title">Today’s Movements</h2><Link href="/storekeeper/history" className="text-xs text-brand-blue font-semibold">View All →</Link></div>
          <table className="w-full text-sm"><thead><tr><th className="text-left">Type</th><th className="text-right">Count</th></tr></thead>
            <tbody>
              <tr><td><span className="inline-flex items-center gap-3"><span className="text-lg font-bold text-blue-600">↑</span>Issues</span></td><td className="text-right font-semibold">{movements.issues}</td></tr>
              <tr><td><span className="inline-flex items-center gap-3"><span className="text-lg font-bold text-green-600">↓</span>Returns</span></td><td className="text-right font-semibold">{movements.returns}</td></tr>
            </tbody>
          </table>
        </section>
      </div>

      <section className="portal-panel">
        <h2 className="portal-panel-title mb-2">Inventory Reports</h2><p className="text-sm text-slate-600 mb-3">Download inventory reports for any period</p>
        <div className="portal-report-links">{reportPeriods.map(([label,days])=><Link key={label} href={`/storekeeper/reports?days=${days}`} className="portal-report-link">{label} <span aria-hidden="true">↓</span></Link>)}</div>
      </section>
    </div>
  )
}

function Metric({title,value,icon,danger=false}:{title:string;value:string;icon:string;danger?:boolean}) {
  const paths:Record<string,string>={tool:'M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 11l-3-3 3.7-1.7Z',store:'M3 10 12 4l9 6v10H3V10Zm5 10v-6h8v6',issued:'M4 7h15l-4-4m5 14H5l4 4',warning:'M12 3 2.5 20h19L12 3Zm0 6v5m0 3h.01'}
  return <div className={`stat-card portal-store-stat bg-white ${danger?'border-red-200':''}`}><div className="flex flex-col items-center justify-center text-center"><div className={`w-12 h-12 rounded-full flex items-center justify-center mb-1 ${danger?'bg-red-50 text-red-600':'bg-blue-50 text-brand-blue'}`}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-7 h-7"><path d={paths[icon]}/></svg></div><p className="text-sm text-slate-800">{title}</p><p className={`text-3xl font-bold mt-1 ${danger?'text-red-600':'text-slate-900'}`}>{value}</p></div></div>
}
function QuickLink({href,label}:{href:string;label:string}) { return <Link href={href} className="quick-action-link"><span className="text-2xl leading-none font-light">＋</span>{label}</Link> }
function Movement({label,count,arrow,blue=false}:{label:string;count:number;arrow:string;blue?:boolean}) { return <div className="flex items-center justify-between border-b border-slate-100 py-3"><div className="flex items-center gap-3"><span className={`text-xl font-bold ${blue?'text-blue-600':'text-green-600'}`}>{arrow}</span><span className="text-sm text-slate-700">{label}</span></div><strong className={`text-sm ${blue?'text-blue-600':'text-green-600'}`}>{count}</strong></div> }
