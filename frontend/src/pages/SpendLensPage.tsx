import { PiggyBank, PlusCircle, ShoppingBag, Trash2, TrendingUp, Wallet } from 'lucide-react'
import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatINR } from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'
import { api, SpendLensSummaryOut } from '../services/api'

export function SpendLensPage() {
  const { user } = useAuth()
  const [summary, setSummary] = useState<SpendLensSummaryOut | null>(null)
  const [loading, setLoading] = useState(false)

  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [retailer, setRetailer] = useState('flipkart')
  const [itemTitle, setItemTitle] = useState('')
  const [category, setCategory] = useState('Smartphones')
  const [amountPaid, setAmountPaid] = useState('')
  const [mrp, setMrp] = useState('')
  const [notes, setNotes] = useState('')
  const [formMsg, setFormMsg] = useState<string | null>(null)

  const loadSummary = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError('')
    try {
      const res = await api.getSpendLens()
      setSummary(res)
    } catch {
      setError('Could not load purchases.')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    loadSummary()
  }, [loadSummary])

  const handleAddPurchase = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormMsg(null)
    setSaving(true)
    try {
      await api.addSpendRecord({
        retailer,
        item_title: itemTitle,
        category: category || undefined,
        amount_paid: Number(amountPaid),
        mrp: mrp ? Number(mrp) : undefined,
        notes: notes || undefined,
      })
      setItemTitle('')
      setAmountPaid('')
      setMrp('')
      setNotes('')
      setFormMsg('Purchase logged to Spend Lens!')
      await loadSummary()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setFormMsg(msg || 'Failed to log purchase.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    setSaving(true)
    setFormMsg(null)
    try {
      await api.deleteSpendRecord(id)
      await loadSummary()
    } catch {
      setError('Could not delete this purchase.')
    } finally {
      setSaving(false)
    }
  }

  if (!user) {
    return (
      <div className="account-gate">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-ember text-honey">
          <Wallet className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-extrabold text-paper">Spend Lens</h1>
        <p className="mt-2 text-sm text-copy">
          Track your orders across stores, review monthly spending and see how much you saved on each purchase.
        </p>
        <Link
          to="/auth"
          className="mt-5 inline-block rounded-xl bg-brass px-6 py-2.5 text-sm font-bold text-white hover:bg-rose-700"
        >
          Sign In to Open Spend Lens
        </Link>
      </div>
    )
  }

  const savingsPct =
    summary && summary.total_mrp > 0 ? ((summary.total_saved / summary.total_mrp) * 100).toFixed(1) : '0.0'

  return (
    <div className="space-y-8 pb-16">
      <section className="page-banner p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-emerald-200">
              <Wallet className="h-3.5 w-3.5" />
              Spend Lens
            </div>
            <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">Spending & savings</h1>
            <p className="mt-1 text-sm text-copy">
              Track verified purchases across quick-commerce & e-commerce stores or log directly from any product page.
            </p>
          </div>
        </div>
      </section>

      {error && <p role="alert">{error} <button onClick={loadSummary} className="underline">Reload purchases</button></p>}

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-line bg-panel p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-muted">
            <span>TOTAL SPENT</span>
            <ShoppingBag className="h-4 w-4 text-muted" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-paper">
            {formatINR(summary?.total_spent ?? 0)}
          </div>
          <div className="mt-1 text-xs text-muted">{summary?.order_count ?? 0} logged order(s)</div>
        </div>

        <div className="rounded-2xl border border-brass bg-ember p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-honey">
            <span>TOTAL SAVED VS MRP</span>
            <PiggyBank className="h-4 w-4 text-honey" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-honey">
            {formatINR(summary?.total_saved ?? 0)}
          </div>
          <div className="mt-1 text-xs font-medium text-honey">{savingsPct}% average savings</div>
        </div>

        <div className="rounded-2xl border border-line bg-panel p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-muted">
            <span>AVERAGE ORDER VALUE</span>
            <TrendingUp className="h-4 w-4 text-muted" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-paper">
            {formatINR(summary?.average_order_value ?? 0)}
          </div>
          <div className="mt-1 text-xs text-muted">Across tracked retailers</div>
        </div>

        <div className="rounded-2xl border border-line bg-panel p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-muted">
            <span>TOTAL MRP VALUE</span>
            <Wallet className="h-4 w-4 text-muted" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-paper">
            {formatINR(summary?.total_mrp ?? 0)}
          </div>
          <div className="mt-1 text-xs text-muted">Before discounts & deals</div>
        </div>
      </div>

      {/* Charts */}
      {summary && summary.order_count > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-line bg-panel p-5 shadow-sm">
            <h2 className="mb-3 text-base font-bold text-paper">Monthly Spend vs Savings</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.by_month}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#383838" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} tick={{ fontSize: 11 }} width={72} />
                  <Tooltip contentStyle={{ backgroundColor: '#141414', borderColor: '#383838' }} formatter={(val: unknown) => formatINR(Number(val))} />
                  <Legend />
                  <Bar dataKey="spent" name="Spent (₹)" fill="#ff6276" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="saved" name="Saved (₹)" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-panel p-5 shadow-sm">
            <h2 className="mb-3 text-base font-bold text-paper">Platform Spend Breakdown</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.by_retailer} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#383838" />
                  <XAxis type="number" tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="display_name" width={110} tick={{ fontSize: 12 }} />
                  <Tooltip contentStyle={{ backgroundColor: '#141414', borderColor: '#383838' }} formatter={(val: unknown) => formatINR(Number(val))} />
                  <Bar dataKey="spent" name="Spent (₹)" fill="#84b6d6" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Log Purchase + Records Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleAddPurchase}
          className="space-y-3 rounded-2xl border border-line bg-panel p-6 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-honey" />
            <h2 className="text-base font-bold text-paper">Log a Purchase</h2>
          </div>
          <div>
            <label className="block text-xs font-semibold text-copy">Platform</label>
            <select
              value={retailer}
              onChange={(e) => setRetailer(e.target.value)}
              className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm"
            >
              <option value="amazon">Amazon India</option>
              <option value="flipkart">Flipkart</option>
              <option value="blinkit">Blinkit</option>
              <option value="zepto">Zepto</option>
              <option value="instamart">Swiggy Instamart</option>
              <option value="croma">Croma</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-copy">Product / Order Name</label>
            <input
              type="text"
              required
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="e.g., OnePlus Nord 6 256GB"
              className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-copy">Category</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Smartphones, Groceries..."
              className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-copy">Amount Paid (₹)</label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-copy">MRP (₹ optional)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-copy">Notes (optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Bank offer / coupon used"
              className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-brass py-2.5 text-sm font-bold text-white hover:bg-rose-700"
          >
            Add to Spend Lens
          </button>
          {formMsg && <p className="text-xs font-semibold text-honey">{formMsg}</p>}
        </form>

        <div className="rounded-2xl border border-line bg-panel p-6 shadow-sm lg:col-span-2">
          <h2 className="mb-4 text-base font-bold text-paper">Logged Orders</h2>
          {loading ? (
            <div className="h-40 animate-pulse rounded-xl bg-inset" />
          ) : !summary || summary.records.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-canvas p-8 text-center text-sm text-muted">
              No purchases logged yet. Add an order here or choose <strong>Log to Spend Lens</strong> on a product page.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase text-muted">
                    <th className="py-2">Item</th>
                    <th className="py-2">Store</th>
                    <th className="py-2">Paid</th>
                    <th className="py-2">Saved</th>
                    <th className="py-2">Date</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.records.map((rec) => (
                    <tr key={rec.id} className="border-b border-line">
                      <td className="py-2.5 font-medium text-paper">
                        {rec.product_id ? (
                          <Link to={`/products/${rec.product_id}`} className="text-honey hover:underline">
                            {rec.item_title}
                          </Link>
                        ) : (
                          rec.item_title
                        )}
                        {rec.category && (
                          <span className="ml-2 rounded bg-inset px-1.5 py-0.5 text-[10px] text-copy">
                            {rec.category}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-xs font-bold uppercase text-copy">{rec.retailer}</td>
                      <td className="py-2.5 font-bold text-paper">{formatINR(rec.amount_paid)}</td>
                      <td className="py-2.5 font-semibold text-honey">
                        {rec.savings > 0 ? formatINR(rec.savings) : '—'}
                      </td>
                      <td className="py-2.5 text-xs text-muted">
                        {new Date(rec.purchased_at).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleDelete(rec.id)}
                          aria-label={`Delete ${rec.item_title}`}
                          className="rounded-lg p-1 text-rose-200 hover:bg-rose-950"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
