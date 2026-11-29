import { getDashboardStats, getActivityLogs, getAppointedStorekeeper } from '@/lib/queries'
import Link from 'next/link'

const reportPeriods = [
  { label: 'This Week', days: 7 }, { label: 'This Month', days: 30 },
  { label: '3 Months', days: 90 }, { label: '6 Months', days: 180 }, { label: '1 Year', days: 365 },
]

export default async function AdminDashboardPage() {
  const [stats, logs, storekeeper] = await Promise.all([
    getDashboardStats(), getActivityLogs(), getAppointedStorekeeper(),
  ])
  const total = Math.max(stats.total_tools || 0, 1)
  const storePercent = (stats.in_store / total) * 100
  const issuedPercent = (stats.issued / total) * 100
  const damagedPercent = (stats.damaged / total) * 100
  const repairPercent = ((stats.under_repair || 0) / total) * 100

  return (
    <div className="space-y-4 portal-admin-dashboard">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-brand-charcoal">Welcome, Administrator</h1>
          <p className="text-sm text-brand-muted mt-1">System oversight. Complete control.</p>
        </div>
        <p className="hidden sm:block text-right text-sm font-semibold leading-tight text-brand-blue">Every Tool<br/>Accounted For.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <AdminStat title="Total Tools" value={stats.total_tools.toLocaleString()} icon="tool" href="/admin/inventory"/>
        <AdminStat title="In Store" value={stats.in_store.toLocaleString()} icon="store" href="/admin/inventory"/>
        <AdminStat title="Issued" value={stats.issued.toLocaleString()} icon="issued" href="/admin/accountability"/>
        <AdminStat title="Damaged" value={stats.damaged.toLocaleString()} icon="warning" href="/admin/accountability" danger/>
      </div>

      <div className="portal-admin-mid">
        <section className="portal-panel">
          <h2 className="portal-panel-title mb-4">Current Storekeeper</h2>
          {storekeeper ? (
            <div className="flex items-center gap-3 mb-4">
              <div className="w-16 h-16 rounded-full bg-blue-100 overflow-hidden flex items-center justify-center">
                <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#dceaff"/><circle cx="32" cy="23" r="12" fill="#2563eb"/><path d="M8 58c2-14 11-21 24-21s22 7 24 21" fill="#1d4ed8"/></svg>
              </div>
              <div className="min-w-0">
                <p className="font-bold text-slate-900">{storekeeper.users?.full_name || 'Storekeeper'}</p>
                <p className="text-sm text-slate-600">Active Storekeeper</p>
                {storekeeper.users?.last_login && <p className="text-xs text-slate-500 mt-1">Active Since: {new Date(storekeeper.users.last_login).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</p>}
              </div>
            </div>
          ) : <p className="text-sm text-slate-500 py-5">No storekeeper appointed</p>}
          <div className="flex gap-2">
            <Link href="/admin/storekeeper-control" className="btn-primary flex-1">⇄ &nbsp;Change</Link>
            <Link href="/admin/storekeeper-control" className="btn-secondary flex-1">▤ &nbsp;Remove</Link>
          </div>
        </section>

        <section className="portal-panel">
          <h2 className="portal-panel-title mb-2">Inventory Reports</h2>
          <p className="text-sm text-slate-600 mb-4">Download reports for any period</p>
          <div className="portal-report-links">
            {reportPeriods.map(period => <Link key={period.label} href={`/admin/reports?days=${period.days}`} className="portal-report-link">{period.label} <span aria-hidden="true">↓</span></Link>)}
          </div>
        </section>
      </div>

      <div className="portal-admin-lower">
        <section className="portal-panel">
          <h2 className="portal-panel-title mb-3">Tool Accountability Overview</h2>
          <div className="flex items-center gap-4">
            <div className="relative portal-donut">
              <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="#e7edf7" strokeWidth="5"/>
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="#2563eb" strokeWidth="5" strokeDasharray={`${storePercent} ${100-storePercent}`} strokeLinecap="round"/>
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="#173f8a" strokeWidth="5" strokeDasharray={`${issuedPercent} ${100-issuedPercent}`} strokeDashoffset={`-${storePercent}`} strokeLinecap="round"/>
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="#f59e0b" strokeWidth="5" strokeDasharray={`${damagedPercent} ${100-damagedPercent}`} strokeDashoffset={`-${storePercent+issuedPercent}`} strokeLinecap="round"/>
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="#8da3c7" strokeWidth="5" strokeDasharray={`${repairPercent} ${100-repairPercent}`} strokeDashoffset={`-${storePercent+issuedPercent+damagedPercent}`} strokeLinecap="round"/>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center"><strong className="text-xl text-slate-900">{stats.total_tools.toLocaleString()}</strong><span className="text-xs text-slate-500">Total</span></div>
            </div>
            <div className="flex-1 space-y-2 text-xs">
              <Legend color="bg-blue-600" label="In Store" value={stats.in_store}/>
              <Legend color="bg-blue-900" label="Issued" value={stats.issued}/>
              <Legend color="bg-amber-500" label="Damaged" value={stats.damaged}/>
              <Legend color="bg-slate-400" label="Under Repair" value={stats.under_repair || 0}/>
            </div>
          </div>
        </section>

        <section className="portal-panel">
          <div className="flex items-center justify-between mb-2">
            <h2 className="portal-panel-title">Recent Activity</h2>
            <Link href="/admin/activity-log" className="text-xs font-semibold text-brand-blue">View All →</Link>
          </div>
          {(logs ?? []).slice(0,4).map((log:any) => <Activity key={log.id} log={log}/>)}
          {(!logs || logs.length === 0) && <p className="text-sm text-slate-500 py-5">No recent activity</p>}
        </section>
      </div>
    </div>
  )
}

function AdminStat({title,value,icon,href,danger=false}:{title:string;value:string;icon:string;href:string;danger?:boolean}) {
  const path:Record<string,string> = {
    tool:'M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 11l-3-3 3.7-1.7Z',
    store:'M3 10 12 4l9 6v10H3V10Zm5 10v-6h8v6',
    issued:'M4 7h15l-4-4m5 14H5l4 4',
    warning:'M12 3 2.5 20h19L12 3Zm0 6v5m0 3h.01',
  }
  return <Link href={href} className="stat-card portal-admin-stat flex flex-col items-center justify-center text-center bg-white hover:border-blue-300 transition-colors">
    <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-1 ${danger?'bg-red-50 text-red-600':'bg-blue-50 text-brand-blue'}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-7 h-7"><path d={path[icon]}/></svg>
    </div>
    <span className="text-sm text-slate-800">{title}</span><strong className={`text-3xl font-bold mt-1 ${danger?'text-red-600':'text-slate-900'}`}>{value}</strong>
  </Link>
}
function Legend({color,label,value}:{color:string;label:string;value:number}) {
  return <div className="flex items-center gap-2"><span className={`w-3 h-3 rounded-full ${color}`}/><span className="text-slate-600 flex-1">{label}</span><strong className="text-slate-900">{value.toLocaleString()}</strong></div>
}
function Activity({log}:{log:any}) {
  const actions:Record<string,{label:string;color:string;symbol:string}> = {
    tool_issued:{label:'Tools issued',color:'text-blue-600 bg-blue-50',symbol:'↑'},
    tool_returned:{label:'Tools returned',color:'text-green-600 bg-green-50',symbol:'↩'},
    worker_registered:{label:'Worker registered',color:'text-blue-600 bg-blue-50',symbol:'+'},
    tool_added:{label:'New tools added',color:'text-blue-600 bg-blue-50',symbol:'+'},
    login:{label:'User login',color:'text-slate-600 bg-slate-100',symbol:'↪'},
  }
  const action=actions[log.action] || {label:String(log.action).replaceAll('_',' '),color:'text-slate-600 bg-slate-100',symbol:'•'}
  const date=new Date(log.created_at)
  const ago=Math.max(0,Math.floor((Date.now()-date.getTime())/3600000))
  return <div className="portal-activity-row"><span className={`w-7 h-7 rounded-full flex items-center justify-center font-bold ${action.color}`}>{action.symbol}</span><div className="min-w-0 flex-1"><p className="text-slate-800 truncate">{action.label}{log.users?.full_name ? ` by ${log.users.full_name}` : ''}</p><p className="text-xs text-slate-500">{ago<1?'Just now':ago===1?'1h ago':`${ago}h ago`}</p></div></div>
}
