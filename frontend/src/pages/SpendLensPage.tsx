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
    try {
      const res = await api.getSpendLens()
      setSummary(res)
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
    }
  }

  const handleDelete = async (id: number) => {
    await api.deleteSpendRecord(id)
    await loadSummary()
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
          <Wallet className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-extrabold text-slate-900">Spend Lens — Smart Expense Tracker</h1>
        <p className="mt-2 text-sm text-slate-600">
          Inspired by Buyhatke Spend Lens: track your orders across Amazon, Flipkart, Blinkit, Zepto, Instamart, and Croma to visualize monthly spending and real MRP savings.
        </p>
        <Link
          to="/auth"
          className="mt-5 inline-block rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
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
      <section className="rounded-3xl bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-emerald-200">
              <Wallet className="h-3.5 w-3.5" />
              Buyhatke-Style Spend Lens
            </div>
            <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">Your Online Shopping Spend & Savings</h1>
            <p className="mt-1 text-sm text-slate-200">
              Track verified purchases across quick-commerce & e-commerce stores or log directly from any product page.
            </p>
          </div>
        </div>
      </section>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>TOTAL SPENT</span>
            <ShoppingBag className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">
            {formatINR(summary?.total_spent ?? 0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">{summary?.order_count ?? 0} logged order(s)</div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
            <span>TOTAL SAVED VS MRP</span>
            <PiggyBank className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-800">
            {formatINR(summary?.total_saved ?? 0)}
          </div>
          <div className="mt-1 text-xs font-medium text-emerald-700">{savingsPct}% average savings</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>AVERAGE ORDER VALUE</span>
            <TrendingUp className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">
            {formatINR(summary?.average_order_value ?? 0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Across tracked retailers</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>TOTAL MRP VALUE</span>
            <Wallet className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">
            {formatINR(summary?.total_mrp ?? 0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Before discounts & deals</div>
        </div>
      </div>

      {/* Charts */}
      {summary && summary.order_count > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-base font-bold text-slate-900">Monthly Spend vs Savings</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.by_month}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} tick={{ fontSize: 11 }} width={72} />
                  <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
                  <Legend />
                  <Bar dataKey="spent" name="Spent (₹)" fill="#0f172a" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="saved" name="Saved (₹)" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-base font-bold text-slate-900">Platform Spend Breakdown</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.by_retailer} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="display_name" width={110} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
                  <Bar dataKey="spent" name="Spent (₹)" fill="#059669" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Log Purchase + Records Table */}
      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleAddPurchase}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">Log a Purchase</h2>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Platform</label>
            <select
              value={retailer}
              onChange={(e) => setRetailer(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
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
            <label className="block text-xs font-semibold text-slate-700">Product / Order Name</label>
            <input
              type="text"
              required
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="e.g., OnePlus Nord 6 256GB"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Category</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Smartphones, Groceries..."
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Amount Paid (₹)</label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">MRP (₹ optional)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Notes (optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Bank offer / coupon used"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
          >
            Add to Spend Lens
          </button>
          {formMsg && <p className="text-xs font-semibold text-emerald-700">{formMsg}</p>}
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="mb-4 text-base font-bold text-slate-900">Logged Orders</h2>
          {loading ? (
            <div className="h-40 animate-pulse rounded-xl bg-slate-100" />
          ) : !summary || summary.records.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
              No purchases logged yet. Add an order on the left or click <strong>Log Purchase</strong> on any product page.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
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
                    <tr key={rec.id} className="border-b border-slate-100">
                      <td className="py-2.5 font-medium text-slate-900">
                        {rec.product_id ? (
                          <Link to={`/products/${rec.product_id}`} className="text-emerald-700 hover:underline">
                            {rec.item_title}
                          </Link>
                        ) : (
                          rec.item_title
                        )}
                        {rec.category && (
                          <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                            {rec.category}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-xs font-bold uppercase text-slate-600">{rec.retailer}</td>
                      <td className="py-2.5 font-bold text-slate-900">{formatINR(rec.amount_paid)}</td>
                      <td className="py-2.5 font-semibold text-emerald-700">
                        {rec.savings > 0 ? formatINR(rec.savings) : '—'}
                      </td>
                      <td className="py-2.5 text-xs text-slate-500">
                        {new Date(rec.purchased_at).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(rec.id)}
                          aria-label={`Delete ${rec.item_title}`}
                          className="rounded-lg p-1 text-rose-600 hover:bg-rose-50"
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
