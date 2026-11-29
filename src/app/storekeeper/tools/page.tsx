'use client'

import { useEffect, useMemo, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import { createTool, getAllTools, getCategories, getTool, updateTool } from '@/lib/queries'

type Tool = {
  id: string
  tool_name: string
  asset_code: string | null
  category_id: string | null
  categories: { name: string } | null
  total_quantity: number
  available_quantity: number
  issued_quantity: number
  damaged_quantity: number
  under_repair_quantity: number
  missing_quantity: number
  condition: string
  storage_location: string | null
  minimum_stock: number
  description: string | null
}

type Category = { id: string; name: string }
type Movement = { id: string; movement_type: string; quantity_change: number; reason: string | null; created_at: string }

const EMPTY_FORM = {
  tool_name: '',
  asset_code: '',
  category_id: '',
  total_quantity: 0,
  storage_location: '',
  condition: 'good',
  minimum_stock: 5,
  description: '',
}

export default function ToolStorePage() {
  const [tools, setTools] = useState<Tool[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [search, setSearch] = useState('')
  const [filterCategory, setFilterCategory] = useState('all')
  const [showForm, setShowForm] = useState(false)
  const [editingTool, setEditingTool] = useState<Tool | null>(null)
  const [historyTool, setHistoryTool] = useState<Tool | null>(null)
  const [history, setHistory] = useState<Movement[]>([])
  const [formData, setFormData] = useState(EMPTY_FORM)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function loadData() {
    setLoading(true)
    setError('')
    try {
      const [toolRows, categoryRows] = await Promise.all([getAllTools(), getCategories()])
      setTools(toolRows as Tool[])
      setCategories(categoryRows)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load inventory')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadData() }, [])

  const filtered = useMemo(() => tools.filter(tool => {
    if (search && !tool.tool_name.toLowerCase().includes(search.toLowerCase()) &&
      !(tool.asset_code ?? '').toLowerCase().includes(search.toLowerCase())) return false
    if (filterCategory !== 'all' && tool.category_id !== filterCategory) return false
    return true
  }), [tools, search, filterCategory])

  function openNew() {
    setEditingTool(null)
    setFormData({ ...EMPTY_FORM, category_id: categories[0]?.id ?? '' })
    setError('')
    setShowForm(true)
  }

  function openEdit(tool: Tool) {
    setEditingTool(tool)
    setFormData({
      tool_name: tool.tool_name,
      asset_code: tool.asset_code ?? '',
      category_id: tool.category_id ?? '',
      total_quantity: tool.total_quantity,
      storage_location: tool.storage_location ?? '',
      condition: tool.condition,
      minimum_stock: tool.minimum_stock,
      description: tool.description ?? '',
    })
    setError('')
    setShowForm(true)
  }

  async function openHistory(tool: Tool) {
    setError('')
    try {
      const result = await getTool(tool.id) as Tool & { stock_movements: Movement[] }
      setHistory(result.stock_movements ?? [])
      setHistoryTool(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load tool history')
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!formData.category_id) {
      setError('Choose a tool category before saving.')
      return
    }
    const remaining = formData.total_quantity - (editingTool?.issued_quantity ?? 0)
      - (editingTool?.damaged_quantity ?? 0) - (editingTool?.under_repair_quantity ?? 0)
      - (editingTool?.missing_quantity ?? 0)
    if (remaining < 0) {
      setError('Total quantity cannot be lower than the quantity issued, damaged, under repair, or missing.')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')
    const payload = {
      tool_name: formData.tool_name.trim(),
      asset_code: formData.asset_code.trim() || null,
      category_id: formData.category_id,
      total_quantity: formData.total_quantity,
      available_quantity: remaining,
      storage_location: formData.storage_location.trim() || null,
      condition: formData.condition,
      minimum_stock: formData.minimum_stock,
      description: formData.description.trim() || null,
    }
    try {
      if (editingTool) await updateTool(editingTool.id, payload)
      else await createTool(payload)
      setShowForm(false)
      setSuccess(editingTool ? 'Tool updated.' : 'Tool registered.')
      await loadData()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save tool')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-charcoal">Tool Store</h1>
          <p className="text-sm text-muted mt-0.5">Register and manage live inventory</p>
        </div>
        <Button onClick={openNew}>+ Register Tool</Button>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {success && <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">{success}</p>}

      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-3 items-end">
        <div className="relative flex-1 min-w-52">
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name or asset code…" className="form-input" />
        </div>
        <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)} className="form-input w-44">
          <option value="all">All Categories</option>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm data-table">
          <thead><tr><th>Tool</th><th>Asset Code</th><th>Category</th><th>Total</th><th>Available</th><th>Issued</th><th>Damaged</th><th>Min Stock</th><th>Condition</th><th>Actions</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={10} className="text-center py-10 text-muted">Loading inventory…</td></tr> :
              filtered.map(tool => (
                <tr key={tool.id} className="hover:bg-slate-50">
                  <td className="font-medium">{tool.tool_name}</td>
                  <td><span className="font-mono text-xs text-brand-blue">{tool.asset_code || '—'}</span></td>
                  <td className="text-muted">{tool.categories?.name ?? '—'}</td>
                  <td>{tool.total_quantity}</td>
                  <td className={tool.available_quantity <= tool.minimum_stock ? 'text-red-600 font-semibold' : ''}>{tool.available_quantity}</td>
                  <td>{tool.issued_quantity}</td>
                  <td className={tool.damaged_quantity > 0 ? 'text-red-600' : ''}>{tool.damaged_quantity}</td>
                  <td>{tool.minimum_stock}</td>
                  <td><StatusBadge condition={tool.condition} /></td>
                  <td className="whitespace-nowrap">
                    <button onClick={() => openEdit(tool)} className="text-brand-blue hover:underline text-xs mr-3">Edit</button>
                    <button onClick={() => void openHistory(tool)} className="text-slate-500 hover:text-slate-700 hover:underline text-xs">History</button>
                  </td>
                </tr>
              ))}
            {!loading && filtered.length === 0 && <tr><td colSpan={10} className="text-center py-10 text-muted">No tools match your filters</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal open={showForm} onClose={() => setShowForm(false)} title={editingTool ? 'Edit Tool' : 'Register New Tool'} size="lg"
        footer={<>
          <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
          <Button type="submit" form="tool-form" loading={saving}>{editingTool ? 'Save Changes' : 'Register Tool'}</Button>
        </>}>
        <form id="tool-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input label="Tool Name *" value={formData.tool_name} onChange={e => setFormData(d => ({ ...d, tool_name: e.target.value }))} required placeholder="e.g., Hammer" />
            <Input label="Asset Code" value={formData.asset_code} onChange={e => setFormData(d => ({ ...d, asset_code: e.target.value.toUpperCase() }))} placeholder="e.g., T-HAM-001" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="form-label">Category *</label><select required className="form-input" value={formData.category_id} onChange={e => setFormData(d => ({ ...d, category_id: e.target.value }))}>
              <option value="">Select category…</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select></div>
            <Input label="Total Quantity *" type="number" min={0} required value={String(formData.total_quantity)} onChange={e => setFormData(d => ({ ...d, total_quantity: Number(e.target.value) }))} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input label="Storage Location" value={formData.storage_location} onChange={e => setFormData(d => ({ ...d, storage_location: e.target.value }))} placeholder="e.g., Shelf A1" />
            <div><label className="form-label">Condition</label><select className="form-input" value={formData.condition} onChange={e => setFormData(d => ({ ...d, condition: e.target.value }))}>
              {['good', 'damaged', 'under_repair', 'missing', 'retired'].map(condition => <option key={condition} value={condition}>{condition.replace('_', ' ')}</option>)}
            </select></div>
          </div>
          <Input label="Minimum Stock Alert" type="number" min={0} value={String(formData.minimum_stock)} onChange={e => setFormData(d => ({ ...d, minimum_stock: Number(e.target.value) }))} />
          <Input label="Description" value={formData.description} onChange={e => setFormData(d => ({ ...d, description: e.target.value }))} placeholder="Optional details about the tool…" />
        </form>
      </Modal>

      <Modal open={!!historyTool} onClose={() => setHistoryTool(null)} title={`Stock History — ${historyTool?.tool_name ?? ''}`} size="lg">
        <div className="divide-y divide-slate-100">
          {history.length ? history.map(movement => <div key={movement.id} className="py-3 flex justify-between gap-4 text-sm">
            <div><strong>{movement.movement_type.replace('_', ' ')}</strong><p className="text-xs text-muted">{movement.reason || 'No note recorded'}</p></div>
            <div className="text-right"><span>{movement.quantity_change > 0 ? '+' : ''}{movement.quantity_change}</span><p className="text-xs text-muted">{new Date(movement.created_at).toLocaleString()}</p></div>
          </div>) : <p className="py-8 text-center text-sm text-muted">No stock movements are recorded for this tool.</p>}
        </div>
      </Modal>
    </div>
  )
}

function StatusBadge({ condition }: { condition: string }) {
  const map: Record<string, string> = { good: 'badge badge-green', damaged: 'badge badge-red', under_repair: 'badge badge-yellow' }
  return <span className={map[condition] || 'badge badge-gray'}>{condition.replace('_', ' ')}</span>
}
