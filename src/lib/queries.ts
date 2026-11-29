'use server'

import { createServerSupabaseClient } from './supabase/server'
import type {
  Worker, Tool, Issue, Return, Transfer, DamageRecord, Repair,
  ActivityLog, Site, DashboardStats, TodayMovements
} from '@/types/database'

// ============================================================
// DASHBOARD STATS
// ============================================================
export async function getDashboardStats(): Promise<DashboardStats> {
  const supabase = await createServerSupabaseClient()
  const { data: tools } = await supabase
    .from('tools')
    .select('total_quantity, available_quantity, issued_quantity, damaged_quantity, under_repair_quantity, missing_quantity')
    

  const { count: totalWorkers } = await supabase
    .from('workers')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'active')

  const today = new Date().toISOString().split('T')[0]

  const { count: overdueCount } = await supabase
    .from('issues')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'issued')
    .lt('expected_return_date', today)

  return {
    total_tools: tools?.reduce((sum, t) => sum + (t.total_quantity ?? 0), 0) ?? 0,
    in_store: tools?.reduce((sum, t) => sum + (t.available_quantity ?? 0), 0) ?? 0,
    issued: tools?.reduce((sum, t) => sum + (t.issued_quantity ?? 0), 0) ?? 0,
    damaged: tools?.reduce((sum, t) => sum + (t.damaged_quantity ?? 0), 0) ?? 0,
    overdue: overdueCount ?? 0,
    under_repair: tools?.reduce((sum, t) => sum + (t.under_repair_quantity ?? 0), 0) ?? 0,
    missing: tools?.reduce((sum, t) => sum + (t.missing_quantity ?? 0), 0) ?? 0,
    total_workers: totalWorkers ?? 0,
    active_workers: totalWorkers ?? 0,
  }
}

export async function getTodayMovements(): Promise<TodayMovements> {
  const supabase = await createServerSupabaseClient()
  const today = new Date().toISOString().split('T')[0]
  const [issueRes, returnRes] = await Promise.all([
    supabase.from('issues').select('*', { count: 'exact', head: true }).gte('created_at', today),
    supabase.from('returns').select('*', { count: 'exact', head: true }).gte('returned_at', today),
  ])
  return {
    issues: issueRes.count ?? 0,
    returns: returnRes.count ?? 0,
  }
}

// ============================================================
// WORKERS
// ============================================================
export async function getAllWorkers(): Promise<Worker[]> {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('workers')
    .select('*')
    .order('full_name')
  if (error) throw error
  return data ?? []
}

export async function searchWorkers(query: string): Promise<Worker[]> {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('workers')
    .select('*')
    .or(`full_name.ilike.%${query}%,worker_id.ilike.%${query}%,phone_number.ilike.%${query}%`)
    .order('full_name')
  if (error) throw error
  return data ?? []
}

export async function getWorker(workerId: string): Promise<Worker | null> {
  const supabase = await createServerSupabaseClient()
  const { data } = await supabase.from('workers').select('*').eq('id', workerId).single()
  return data
}

export async function getWorkerProfile(id: string) {
  const supabase = await createServerSupabaseClient()
  const { data: worker } = await supabase
    .from('workers')
    .select('*')
    .eq('id', id)
    .single()

  const { data: currentIssues } = await supabase
    .from('issues')
    .select(`
      id, reference, status, created_at, expected_return_date,
      site_id, work_area, purpose,
      issue_items ( tool_id, quantity )
    `)
    .eq('worker_id', id)
    .in('status', ['issued', 'partially_returned'])
    .order('created_at', { ascending: false })

  const { data: history } = await supabase
    .from('issues')
    .select(`
      id, reference, status, created_at,
      issue_items ( tool_id, quantity )
    `)
    .eq('worker_id', id)
    .not('status', 'eq', 'issued')
    .order('created_at', { ascending: false })
    .limit(50)

  const { data: transfers } = await supabase
    .from('transfers')
    .select('*')
    .or(`from_worker_id.eq.${id},to_worker_id.eq.${id}`)
    .order('created_at', { ascending: false })

  const { data: damages } = await supabase
    .from('damage_records')
    .select('*')
    .eq('worker_id', id)
    .order('reported_at', { ascending: false })

  return { worker, currentIssues, history, transfers, damages }
}

export async function createWorker(data: Omit<Worker, 'id' | 'created_at' | 'updated_at'>) {
  const supabase = await createServerSupabaseClient()
  const { data: result, error } = await supabase
    .from('workers')
    .insert(data)
    .select()
    .single()
  if (error) throw error
  return result
}

export async function updateWorker(id: string, data: Partial<Worker>) {
  const supabase = await createServerSupabaseClient()
  const { data: result, error } = await supabase
    .from('workers')
    .update({ ...data, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return result
}

// ============================================================
// TOOLS
// ============================================================
export async function searchTools(query: string) {
  const supabase = await createServerSupabaseClient()
  const { data } = await supabase
    .from('tools')
    .select(`
      *,
      categories ( name ),
      stock_movements ( movement_type, quantity_change, created_at, performed_by )
    `)
    .or(`tool_name.ilike.%${query}%,asset_code.ilike.%${query}%`)
    .order('tool_name')
  return data
}

export async function getTool(toolId: string) {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('tools')
    .select(`
      *,
      categories ( name ),
      stock_movements (*)
    `)
    .eq('id', toolId)
    .single()
  if (error) throw error
  return data
}

export async function getAllTools() {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('tools')
    .select('*, categories(name)')
    .order('tool_name')
  if (error) throw error
  return data ?? []
}

export async function createTool(data: any) {
  const supabase = await createServerSupabaseClient()
  const { data: result, error } = await supabase
    .from('tools')
    .insert(data)
    .select()
    .single()
  if (error) throw error
  return result
}

export async function updateTool(id: string, data: any) {
  const supabase = await createServerSupabaseClient()
  const { data: result, error } = await supabase
    .from('tools')
    .update({ ...data, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return result
}

// ============================================================
// ISSUES
// ============================================================
export async function createIssue(issueData: any, items: Array<{ tool_id: string; quantity: number }>) {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase.rpc('create_tool_issue', {
    p_issue: issueData,
    p_items: items,
  })
  if (error) throw error
  return data
}

export async function getOutstandingTools(filters?: {
  worker_id?: string
  tool_id?: string
  site_id?: string
  status?: string
}) {
  const supabase = await createServerSupabaseClient()
  let query = supabase
    .from('issues')
    .select(`
      *,
      workers ( full_name, worker_id, assigned_site_id ),
      sites ( name ),
      issue_items ( id, quantity, tools ( tool_name, asset_code, category_id ), return_items ( quantity_returned ) )
    `)
    .in('status', ['issued', 'partially_returned'])

  if (filters?.worker_id) query = query.eq('worker_id', filters.worker_id)
  if (filters?.site_id) query = query.eq('site_id', filters.site_id)
  if (filters?.status === 'overdue') {
    query = query.lt('expected_return_date', new Date().toISOString().split('T')[0])
  }

  const { data } = await query.order('expected_return_date', { ascending: true })
  return data
}

// ============================================================
// RETURNS
// ============================================================
export async function getWorkerOutstandingItems(workerId: string) {
  const supabase = await createServerSupabaseClient()
  const { data } = await supabase
    .from('issues')
    .select(`
      id, reference,
      issue_items (
        id as issue_item_id,
        tool_id,
        quantity,
        tools ( tool_name, asset_code )
      )
    `)
    .eq('worker_id', workerId)
    .in('status', ['issued', 'partially_returned'])
    .order('created_at', { ascending: false })
  return data
}

export async function getOutstandingIssueItems() {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('issues')
    .select(`
      id, reference, worker_id, site_id, created_at, expected_return_date,
      workers ( full_name, worker_id ),
      sites ( name ),
      issue_items (
        id, tool_id, quantity,
        tools ( tool_name, asset_code ),
        return_items ( quantity_returned )
      )
    `)
    .in('status', ['issued', 'partially_returned'])
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map((issue: any) => ({
    ...issue,
    issue_items: (issue.issue_items ?? []).map((item: any) => ({
      ...item,
      remaining: Math.max(0, item.quantity - (item.return_items ?? []).reduce((sum: number, r: any) => sum + r.quantity_returned, 0)),
    })).filter((item: any) => item.remaining > 0),
  })).filter((issue: any) => issue.issue_items.length > 0)
}

export async function getTransferCandidates() {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('issues')
    .select(`
      id, reference, worker_id, site_id, expected_return_date,
      workers ( full_name, worker_id, assigned_site_id ),
      issue_items (
        id, quantity, tools ( tool_name, asset_code ),
        return_items ( quantity_returned )
      )
    `)
    .in('status', ['issued', 'partially_returned'])
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((issue: any) => ({
    ...issue,
    issue_items: (issue.issue_items ?? []).map((item: any) => ({
      ...item,
      remaining: Math.max(0, item.quantity - (item.return_items ?? []).reduce(
        (sum: number, row: any) => sum + row.quantity_returned, 0,
      )),
    })).filter((item: any) => item.remaining > 0),
  })).filter((issue: any) => issue.issue_items.length > 0)
}

export async function createToolTransfer(issueId: string, toWorkerId: string, reason: string) {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase.rpc('create_tool_transfer', {
    p_issue_id: issueId,
    p_to_worker_id: toWorkerId,
    p_reason: reason || null,
  })
  if (error) throw error
  return data
}

export async function acknowledgeToolTransfer(transferId: string) {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase.rpc('acknowledge_tool_transfer', {
    p_transfer_id: transferId,
  })
  if (error) throw error
  return data
}

export async function createReturnTransaction(issueId: string, items: Array<{
  issue_item_id: string
  quantity_returned: number
  condition: string
  inspection_notes?: string
}>, notes?: string) {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase.rpc('record_tool_return', {
    p_issue_id: issueId,
    p_items: items,
    p_notes: notes ?? null,
  })
  if (error) throw error
  return data
}

// ============================================================
// TRANSFERS
// ============================================================
export async function createTransfer(data: any) {
  const supabase = await createServerSupabaseClient()
  const { data: result, error } = await supabase
    .from('transfers')
    .insert(data)
    .select()
    .single()
  if (error) throw error
  return result
}

export async function getPendingTransfers() {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('transfers')
    .select(`
      id, reference, issue_item_id, from_worker_id, to_worker_id, transfer_reason,
      confirmed_by_storekeeper_at, acknowledged_by_new_holder_at, created_at,
      workers_from:workers!transfers_from_worker_id_fkey ( full_name, worker_id ),
      workers_to:workers!transfers_to_worker_id_fkey ( full_name, worker_id ),
      issue_items ( issue_id, quantity, tools ( tool_name, asset_code ) )
    `)
    .is('acknowledged_by_new_holder_at', null)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data ?? []
}

// ============================================================
// DAMAGE & REPAIRS
// ============================================================
export async function reportDamage(data: {
  tool_id: string
  worker_id: string | null
  site_id: string | null
  damage_description: string
}) {
  const supabase = await createServerSupabaseClient()
  const { data: record, error } = await supabase.rpc('create_damage_report', {
    p_tool_id: data.tool_id,
    p_worker_id: data.worker_id,
    p_site_id: data.site_id,
    p_description: data.damage_description,
  })
  if (error) throw error
  return record
}

export async function updateDamageStatus(id: string, status: string) {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase.rpc('update_damage_status', {
    p_damage_record_id: id,
    p_status: status,
  })
  if (error) throw error
  return data
}

export async function getDamagedAndRepairs() {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('damage_records')
    .select(`
      *,
      tools ( tool_name, asset_code ),
      workers ( full_name, worker_id ),
      sites ( name ),
      users ( full_name ),
      repairs (*)
    `)
    .order('reported_at', { ascending: false })
  if (error) throw error
  return data ?? []
}

// ============================================================
// ACTIVITY LOG
// ============================================================
export async function getActivityLogs(filters?: {
  action?: string
  dateFrom?: string
  dateTo?: string
  user_id?: string
}) {
  const supabase = await createServerSupabaseClient()
  let query = supabase
    .from('activity_logs')
    .select(`
      *,
      users ( full_name, email )
    `)
    .order('created_at', { ascending: false })
    .limit(200)

  if (filters?.action) query = query.eq('action', filters.action)
  if (filters?.dateFrom) query = query.gte('created_at', filters.dateFrom)
  if (filters?.dateTo) query = query.lte('created_at', filters.dateTo)
  if (filters?.user_id) query = query.eq('user_id', filters.user_id)

  const { data, error } = await query
  if (error) throw error
  return data ?? []
}

// ============================================================
// REPORTS (aggregated data for export)
// ============================================================
export async function getInventoryReport(periodDays: number) {
  const supabase = await createServerSupabaseClient()
  const startDate = new Date()
  startDate.setDate(startDate.getDate() - periodDays)

  const { data: tools, error: toolsError } = await supabase
    .from('tools')
    .select(`
      id, tool_name, asset_code,
      total_quantity, available_quantity, issued_quantity,
      damaged_quantity, under_repair_quantity, missing_quantity,
      storage_location, minimum_stock, description,
      categories ( name ),
      sites ( name )
    `)
    .order('tool_name')
  if (toolsError) throw toolsError

  const { data: movements, error: movementsError } = await supabase
    .from('stock_movements')
    .select(`
      tool_id, movement_type, quantity_change, reason,
      performed_by, created_at,
      issues ( worker_id, reference ),
      workers ( full_name, worker_id )
    `)
    .gte('created_at', startDate.toISOString())
  if (movementsError) throw movementsError

  return { tools, movements }
}

export async function getReportRows(reportType: string, periodDays: number): Promise<Array<Record<string, unknown>>> {
  const supabase = await createServerSupabaseClient()
  const start = new Date()
  start.setDate(start.getDate() - periodDays)
  const startIso = start.toISOString()

  if (reportType === 'inventory' || reportType === 'available' || reportType === 'missing') {
    const { data, error } = await supabase
      .from('tools')
      .select(`
        tool_name, asset_code, total_quantity, available_quantity, issued_quantity,
        damaged_quantity, under_repair_quantity, missing_quantity, storage_location,
        minimum_stock, condition, categories ( name )
      `)
      .order('tool_name')
    if (error) throw error
    const tools = (data ?? []).filter(tool =>
      reportType === 'available' ? tool.available_quantity > 0 :
      reportType === 'missing' ? tool.missing_quantity > 0 : true)
    return tools.map(tool => ({
      tool: tool.tool_name,
      asset_code: tool.asset_code,
      category: firstRelation(tool.categories)?.name ?? '',
      total: tool.total_quantity,
      available: tool.available_quantity,
      issued: tool.issued_quantity,
      damaged: tool.damaged_quantity,
      under_repair: tool.under_repair_quantity,
      missing: tool.missing_quantity,
      storage_location: tool.storage_location,
      minimum_stock: tool.minimum_stock,
      condition: tool.condition,
    }))
  }

  if (reportType === 'issued' || reportType === 'outstanding' || reportType === 'worker' || reportType === 'site') {
    const issues = await getOutstandingIssueItems() as any[]
    const today = new Date().toISOString().slice(0, 10)
    const rows = issues.flatMap(issue => issue.issue_items.map((item: any) => ({
      issue_reference: issue.reference,
      worker: issue.workers?.full_name ?? '',
      worker_id: issue.workers?.worker_id ?? issue.worker_id,
      tool: item.tools?.tool_name ?? '',
      asset_code: item.tools?.asset_code ?? '',
      quantity_outstanding: item.remaining,
      site: issue.sites?.name ?? '',
      issued_at: issue.created_at,
      due_date: issue.expected_return_date,
      status: issue.expected_return_date && issue.expected_return_date < today ? 'overdue' : 'outstanding',
    })))
    if (reportType === 'outstanding') return rows.filter(row => row.status === 'overdue')
    if (reportType === 'site') return rows.map(({ issue_reference, ...row }) => row)
    return rows
  }

  if (reportType === 'returns') {
    const { data, error } = await supabase
      .from('returns')
      .select(`
        reference, returned_at, notes,
        workers ( full_name, worker_id ),
        return_items ( quantity_returned, condition, inspection_notes, tools ( tool_name, asset_code ) )
      `)
      .gte('returned_at', startIso)
      .order('returned_at', { ascending: false })
    if (error) throw error
    return (data ?? []).flatMap(record => (record.return_items ?? []).map((item: any) => ({
      reference: record.reference,
      returned_at: record.returned_at,
      worker: firstRelation(record.workers)?.full_name ?? '',
      worker_id: firstRelation(record.workers)?.worker_id ?? '',
      tool: item.tools?.tool_name ?? '',
      asset_code: item.tools?.asset_code ?? '',
      quantity_returned: item.quantity_returned,
      condition: item.condition,
      inspection_notes: item.inspection_notes,
      notes: record.notes,
    })))
  }

  if (reportType === 'damaged') {
    const { data, error } = await supabase
      .from('damage_records')
      .select(`
        reported_at, damage_description, status,
        tools ( tool_name, asset_code ),
        workers ( full_name, worker_id ),
        sites ( name ),
        repairs ( status, issue_type, started_at, completed_at, cost_estimate )
      `)
      .gte('reported_at', startIso)
      .order('reported_at', { ascending: false })
    if (error) throw error
    return (data ?? []).map(record => ({
      reported_at: record.reported_at,
      tool: firstRelation(record.tools)?.tool_name ?? '',
      asset_code: firstRelation(record.tools)?.asset_code ?? '',
      worker: firstRelation(record.workers)?.full_name ?? '',
      worker_id: firstRelation(record.workers)?.worker_id ?? '',
      site: firstRelation(record.sites)?.name ?? '',
      description: record.damage_description,
      status: record.status,
      repairs: record.repairs,
    }))
  }

  if (reportType === 'movements') {
    const { data, error } = await supabase
      .from('stock_movements')
      .select(`
        movement_type, quantity_change, reason, created_at,
        tools ( tool_name, asset_code ),
        issues ( reference, workers ( full_name, worker_id ) )
      `)
      .gte('created_at', startIso)
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []).map(row => ({
      created_at: row.created_at,
      movement: row.movement_type,
      tool: firstRelation(row.tools)?.tool_name ?? '',
      asset_code: firstRelation(row.tools)?.asset_code ?? '',
      quantity_change: row.quantity_change,
      issue_reference: firstRelation(row.issues)?.reference ?? '',
      worker: firstRelation(firstRelation(row.issues)?.workers)?.full_name ?? '',
      reason: row.reason,
    }))
  }

  throw new Error(`Unsupported report type: ${reportType}`)
}

// ============================================================
// STOREKEEPER CONTROL (Admin only)
// ============================================================
export async function getAppointedStorekeeper() {
  const supabase = await createServerSupabaseClient()
  const { data: role, error: roleError } = await supabase
    .from('roles')
    .select('id')
    .eq('name', 'storekeeper')
    .single()
  if (roleError) throw roleError

  const { data, error } = await supabase
    .from('user_roles')
    .select(`
      *,
      users!user_roles_user_id_fkey ( id, email, full_name, phone_number, avatar_url ),
      roles ( name )
    `)
    .eq('role_id', role.id)
    .eq('status', 'active')
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function getStorekeeperCandidates() {
  const supabase = await createServerSupabaseClient()
  const { data: role, error: roleError } = await supabase
    .from('roles')
    .select('id')
    .eq('name', 'storekeeper')
    .single()
  if (roleError) throw roleError

  const [{ data: users, error: usersError }, { data: activeRoles, error: rolesError }] = await Promise.all([
    supabase.from('users').select('id, full_name, email').order('full_name'),
    supabase.from('user_roles').select('user_id').eq('role_id', role.id).eq('status', 'active'),
  ])
  if (usersError) throw usersError
  if (rolesError) throw rolesError
  const activeIds = new Set((activeRoles ?? []).map(row => row.user_id))
  return (users ?? []).filter(user => !activeIds.has(user.id))
}

export async function appointStorekeeper(userId: string) {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase.rpc('appoint_storekeeper', {
    p_user_id: userId,
  })
  if (error) throw error
  return data
}

export async function removeStorekeeper(userId: string) {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase.rpc('remove_storekeeper', {
    p_user_id: userId,
  })
  if (error) throw error
  return data
}

export async function recordReportGeneration(data: {
  reportType: string
  periodStart: string
  periodEnd: string
  format: string
}) {
  const supabase = await createServerSupabaseClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  if (!user) throw new Error('You must be signed in to generate a report')

  const { error } = await supabase.from('report_records').insert({
    generated_by: user.id,
    report_type: data.reportType,
    period_start: data.periodStart,
    period_end: data.periodEnd,
    format: data.format,
  })
  if (error) throw error
}

export async function getReportPreferences() {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('system_settings')
    .select('setting_value')
    .eq('setting_key', 'report_preferences')
    .maybeSingle()
  if (error) throw error
  return data?.setting_value ?? { periodDays: 30, format: 'csv' }
}

export async function saveReportPreferences(preferences: { periodDays: number; format: 'csv' }) {
  const supabase = await createServerSupabaseClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  if (!user) throw new Error('You must be signed in to save report preferences')

  const { error } = await supabase.from('system_settings').upsert({
    setting_key: 'report_preferences',
    setting_value: preferences,
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

// ============================================================
// SITES
// ============================================================
export async function getSites(activeOnly = true) {
  const supabase = await createServerSupabaseClient()
  let query = supabase
    .from('sites')
    .select('*')
    .order('name')
  if (activeOnly) query = query.eq('is_active', true)
  const { data, error } = await query
  if (error) throw error
  return data ?? []
}

// ============================================================
// CATEGORIES
// ============================================================
export async function getCategories() {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('categories')
    .select('id, name')
    .order('name')
  if (error) throw error
  return data ?? []
}


// Company-wide worker directory for administrator oversight.
export async function getWorkerDirectory() {
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('workers')
    .select('*, sites:sites!workers_assigned_site_id_fkey(name)')
    .order('full_name')
  if (error) throw error
  return data ?? []
}

function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null
}
