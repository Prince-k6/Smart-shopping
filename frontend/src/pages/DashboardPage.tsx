import { Bell, Check, PlusCircle, Trash2, Upload } from 'lucide-react'
import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatINR } from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'
import { AlertItem, api, WatchlistItem } from '../services/api'

export function DashboardPage() {
  const { user, refreshAlertsCount } = useAuth()
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([])
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [loading, setLoading] = useState(false)
  const [actionMessage, setActionMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [editingTarget, setEditingTarget] = useState<Record<number, string>>({})

  // User-submitted observation form state
  const [retailer, setRetailer] = useState('amazon')
  const [productTitle, setProductTitle] = useState('')
  const [brand, setBrand] = useState('')
  const [category, setCategory] = useState('')
  const [price, setPrice] = useState('')
  const [mrp, setMrp] = useState('')
  const [productUrl, setProductUrl] = useState('')
  const [availability, setAvailability] = useState('in_stock')
  const [obsStatus, setObsStatus] = useState<string | null>(null)
  const [csvStatus, setCsvStatus] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const [wl, al] = await Promise.all([api.getWatchlist(), api.getAlerts(false)])
      setWatchlist(wl)
      setAlerts(al)
      const map: Record<number, string> = {}
      wl.forEach((item) => {
        map[item.id] = String(item.target_price)
      })
      setEditingTarget(map)
    } catch {
      setActionMessage('Could not load watchlist and alerts. Refresh to try again.')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const updateDashboard = async (change: () => Promise<unknown>, message: string) => {
    setSaving(true)
    setActionMessage('')
    try {
      await change()
      setActionMessage(message)
      await loadDashboard()
    } catch {
      setActionMessage('Could not save this change. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleUpdateTarget = (id: number) => {
    const val = Number(editingTarget[id])
    if (!Number.isFinite(val) || val < 1) {
      setActionMessage('Enter a target of at least ₹1.')
      return
    }
    return updateDashboard(() => api.updateWatchlist(id, val), 'Target price updated.')
  }

  const handleToggleAlertRead = (alert: AlertItem) => updateDashboard(async () => {
    await api.markAlertRead(alert.id, !alert.is_read)
    await refreshAlertsCount()
  }, alert.is_read ? 'Alert marked as unread.' : 'Alert marked as read.')

  const handleSubmitObservation = async (e: React.FormEvent) => {
    e.preventDefault()
    setObsStatus(null)
    try {
      const res = await api.submitObservation({
        retailer,
        product_title: productTitle,
        brand: brand || undefined,
        category: category || undefined,
        price: Number(price),
        mrp: mrp ? Number(mrp) : undefined,
        availability,
        product_url: productUrl,
      })
      setObsStatus(
        `Saved observation #${res.observation_id} (alerts triggered: ${res.alerts_triggered}).`
      )
      setProductTitle('')
      setPrice('')
      setMrp('')
      setProductUrl('')
      await Promise.all([loadDashboard(), refreshAlertsCount()])
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setObsStatus(msg || 'Failed to record observation.')
    }
  }

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    setCsvStatus(null)
    try {
      const res = await api.importObservationsCsv(file)
      setCsvStatus(
        `Imported ${res.imported_count} observations (${res.deduplicated_count} deduplicated, ${res.alerts_triggered} alerts triggered).`
      )
      await Promise.all([loadDashboard(), refreshAlertsCount()])
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setCsvStatus(msg || 'CSV import failed.')
    }
  }

  if (!user) {
    return (
      <div className="account-gate">
        <h1 className="text-xl font-bold text-paper">Your watchlist</h1>
        <p className="mt-2 text-sm text-copy">
          Sign in or sign up to manage your watchlist, target prices, price-drop alerts, and observed price submissions.
        </p>
        <Link
          to="/auth"
          className="mt-5 inline-block rounded-xl bg-brass px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
        >
          Sign In / Sign Up
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-8 pb-16">
      <div>
        <h1 className="text-2xl font-extrabold text-paper">Watchlist</h1>
        <p className="text-sm text-muted">{user.name}, manage your price alerts, targets and price submissions here.</p>
      </div>

      {actionMessage && <p role="status" className="text-copy">{actionMessage}</p>}

      {/* Price Alerts */}
      <section className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Bell className="h-5 w-5 text-rose-200" />
          <h2 className="text-lg font-bold text-paper">Price-Drop Alerts</h2>
        </div>

        {loading ? (
          <div className="h-24 animate-pulse rounded-xl bg-inset" />
        ) : alerts.length === 0 ? (
          <p className="text-sm text-muted">
            No alerts triggered yet. Alerts fire automatically when a verified price drops to or below your target price.
          </p>
        ) : (
          <div className="space-y-2.5">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
                  alert.is_read ? 'border-line bg-canvas' : 'border-brass bg-ember'
                }`}
              >
                <div>
                  <Link to={`/products/${alert.product_id}`} className="text-sm font-bold text-paper hover:underline">
                    {alert.message}
                  </Link>
                  <div className="mt-1 text-xs text-muted">
                    {new Date(alert.created_at).toLocaleString('en-IN')}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleToggleAlertRead(alert)}
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-semibold text-copy hover:bg-inset"
                >
                  <Check className="h-3.5 w-3.5" />
                  {alert.is_read ? 'Mark Unread' : 'Mark Read'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Watchlist */}
      <section className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-bold text-paper">Tracked Watchlist</h2>
        {watchlist.length === 0 ? (
          <p className="text-sm text-muted">
            Your watchlist is empty. Open any product from <Link to="/search" className="text-honey underline">Search</Link> to track it.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase text-muted">
                  <th className="py-2">Product</th>
                  <th className="py-2">Current Lowest</th>
                  <th className="py-2">Target Price</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {watchlist.map((item) => (
                  <tr key={item.id} className="border-b border-line">
                    <td className="py-3">
                      <Link to={`/products/${item.product_id}`} className="font-semibold text-honey hover:underline">
                        {item.canonical_name}
                      </Link>
                    </td>
                    <td className="py-3 font-bold text-paper">
                      {formatINR(item.current_lowest_price)}
                      {item.cheapest_retailer && (
                        <span className="ml-1.5 text-xs font-normal uppercase text-muted">
                          ({item.cheapest_retailer})
                        </span>
                      )}
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="1"
                          step="0.01"
                          aria-label={`Target price for ${item.canonical_name}`}
                          value={editingTarget[item.id] ?? ''}
                          onChange={(e) =>
                            setEditingTarget((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="w-28 rounded-lg border border-line px-2.5 py-1 text-sm"
                        />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleUpdateTarget(item.id)}
                          className="rounded-lg bg-inset px-2.5 py-1 text-xs font-semibold text-copy hover:bg-inset"
                        >
                          Update
                        </button>
                      </div>
                    </td>
                    <td className="py-3">
                      {item.target_met ? (
                        <span className="rounded-full bg-ember px-2.5 py-0.5 text-xs font-semibold text-honey">
                          Target Met
                        </span>
                      ) : (
                        <span className="rounded-full bg-inset px-2.5 py-0.5 text-xs font-medium text-copy">
                          Monitoring
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => updateDashboard(() => api.removeFromWatchlist(item.id), 'Product removed from watchlist.')}
                        aria-label={`Remove ${item.canonical_name}`}
                        className="inline-flex items-center gap-1 rounded-lg p-1.5 text-rose-200 hover:bg-rose-950"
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
      </section>

      {/* Record User-Provided Observations */}
      <section className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handleSubmitObservation} className="rounded-2xl border border-line bg-panel p-6 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-honey" />
            <h2 className="text-lg font-bold text-paper">Record Observed Retailer Price</h2>
          </div>
          <p className="text-xs text-muted">
            Explicitly user-submitted observations are stored with source <code>user_submitted</code> and matched into canonical products.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-copy">Retailer</label>
              <select
                value={retailer}
                onChange={(e) => setRetailer(e.target.value)}
                className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm"
              >
                <option value="amazon">Amazon India</option>
                <option value="flipkart">Flipkart</option>
                <option value="croma">Croma</option>
                <option value="blinkit">Blinkit</option>
                <option value="zepto">Zepto</option>
                <option value="instamart">Swiggy Instamart</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-copy">Availability</label>
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm"
              >
                <option value="in_stock">In Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-copy">Product Title</label>
            <input
              type="text"
              required
              value={productTitle}
              onChange={(e) => setProductTitle(e.target.value)}
              placeholder="e.g. Samsung Galaxy S24 5G 256GB Onyx Black"
              className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-copy">Brand (optional)</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Samsung"
                className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-copy">Category (optional)</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Smartphones"
                className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-copy">Observed Price (₹)</label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-copy">Verified MRP (₹ optional)</label>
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
            <label className="block text-xs font-semibold text-copy">Retailer Product URL</label>
            <input
              type="url"
              required
              value={productUrl}
              onChange={(e) => setProductUrl(e.target.value)}
              placeholder="https://www.amazon.in/dp/..."
              className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-brass py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
          >
            Submit Price Observation
          </button>
          {obsStatus && <p className="text-xs font-medium text-honey">{obsStatus}</p>}
        </form>

        <div className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-honey" />
            <h2 className="text-lg font-bold text-paper">Import Observed History (CSV)</h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-copy">
            Upload a UTF-8 CSV file containing your collected historical price observations. Required columns:
            <code className="ml-1 rounded bg-inset px-1 py-0.5">retailer, product_title, price, product_url</code>.
            Optional columns: <code className="rounded bg-inset px-1 py-0.5">brand, category, mrp, availability, collected_at</code>.
          </p>
          <label className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-line bg-canvas p-8 text-center hover:border-honey">
            <Upload className="h-7 w-7 text-muted" />
            <span className="mt-2 text-sm font-semibold text-copy">Choose CSV File to Import</span>
            <input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} className="hidden" />
          </label>
          {csvStatus && <p className="mt-3 text-xs font-medium text-honey">{csvStatus}</p>}
        </div>
      </section>
    </div>
  )
}
