import {
  AlertTriangle,
  ArrowLeft,
  BellPlus,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  Layers,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wallet,
} from 'lucide-react'
import React, { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PriceHistoryChart } from '../charts/PriceHistoryChart'
import { DecisionBadge, formatINR, IntegrationBadge } from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'
import {
  api,
  DealScoreOut,
  ForecastOut,
  LookalikeProductOut,
  OffersComparison,
  ProductAnalytics,
  ProductDetail,
  ProductHistory,
  RecommendationOut,
} from '../services/api'

const QUICK_COMMERCE_RETAILERS = new Set(['blinkit', 'zepto', 'instamart'])

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>()
  const productId = Number(id)
  const { user } = useAuth()

  const [detail, setDetail] = useState<ProductDetail | null>(null)
  const [comparison, setComparison] = useState<OffersComparison | null>(null)
  const [history, setHistory] = useState<ProductHistory | null>(null)
  const [analytics, setAnalytics] = useState<ProductAnalytics | null>(null)
  const [forecast, setForecast] = useState<ForecastOut | null>(null)
  const [recommendation, setRecommendation] = useState<RecommendationOut | null>(null)
  const [dealScore, setDealScore] = useState<DealScoreOut | null>(null)
  const [alternatives, setAlternatives] = useState<LookalikeProductOut[]>([])

  const [days, setDays] = useState<number | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [targetPrice, setTargetPrice] = useState('')
  const [watchlistMsg, setWatchlistMsg] = useState<string | null>(null)
  const [spendMsg, setSpendMsg] = useState<string | null>(null)
  const [retraining, setRetraining] = useState(false)
  const [showQuickObs, setShowQuickObs] = useState(false)
  const [obsRetailer, setObsRetailer] = useState('amazon')
  const [obsPrice, setObsPrice] = useState('')
  const [obsMsg, setObsMsg] = useState<string | null>(null)

  const loadAll = useCallback(async () => {
    if (!productId || Number.isNaN(productId)) {
      setError('Invalid product ID.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [d, comp, hist, ana, pred, rec, ds, alts] = await Promise.all([
        api.getProductDetail(productId),
        api.getProductOffers(productId),
        api.getProductHistory(productId, days),
        api.getProductAnalytics(productId),
        api.getProductPrediction(productId),
        api.getProductRecommendation(productId),
        api.getProductDealScore(productId),
        api.getProductAlternatives(productId, 6),
      ])
      setDetail(d)
      setComparison(comp)
      setHistory(hist)
      setAnalytics(ana)
      setForecast(pred)
      setRecommendation(rec)
      setDealScore(ds)
      setAlternatives(alts)
      if (!targetPrice && comp.cheapest_offer?.price) {
        setTargetPrice(String(Math.round(comp.cheapest_offer.price * 0.95)))
      }
      if (comp.cheapest_offer?.retailer) {
        setObsRetailer(comp.cheapest_offer.retailer)
      }
      if (comp.cheapest_offer?.price && !obsPrice) {
        setObsPrice(String(comp.cheapest_offer.price))
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(msg || 'Failed to load product intelligence.')
    } finally {
      setLoading(false)
    }
  }, [productId, days])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleHistoryPeriod = async (nextDays: number | undefined) => {
    setDays(nextDays)
    try {
      const hist = await api.getProductHistory(productId, nextDays)
      setHistory(hist)
    } catch {
      // handled by existing state
    }
  }

  const handleAddWatchlist = async (e: React.FormEvent) => {
    e.preventDefault()
    setWatchlistMsg(null)
    const numericTarget = Number(targetPrice)
    if (!numericTarget || numericTarget <= 0) {
      setWatchlistMsg('Enter a valid target price greater than ₹0.')
      return
    }
    try {
      await api.addToWatchlist(productId, numericTarget)
      setWatchlistMsg(`Added to watchlist with target ${formatINR(numericTarget)}.`)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setWatchlistMsg(msg || 'Please sign in to save products to your watchlist.')
    }
  }

  const handleLogPurchase = async () => {
    if (!detail || !comparison?.cheapest_offer?.price) return
    setSpendMsg(null)
    try {
      await api.addSpendRecord({
        product_id: detail.id,
        retailer: comparison.cheapest_offer.retailer,
        item_title: detail.canonical_name,
        category: detail.category || undefined,
        amount_paid: comparison.cheapest_offer.price,
        mrp: comparison.cheapest_offer.mrp || undefined,
        notes: 'Logged from Product Intelligence page',
      })
      setSpendMsg('Logged to your Spend Lens!')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setSpendMsg(msg || 'Sign in to log purchases to Spend Lens.')
    }
  }

  const handleQuickObservation = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!detail) return
    setObsMsg(null)
    const priceNum = Number(obsPrice)
    if (!priceNum || priceNum <= 0) {
      setObsMsg('Enter a valid positive price.')
      return
    }
    const matchingOffer =
      allOffers.find((o) => o.retailer === obsRetailer) || comparison?.cheapest_offer || allOffers[0]
    try {
      await api.submitObservation({
        retailer: obsRetailer,
        product_title: detail.canonical_name,
        brand: detail.brand || undefined,
        category: detail.category || undefined,
        price: priceNum,
        mrp: matchingOffer?.mrp || undefined,
        availability: 'in_stock',
        product_url: matchingOffer?.product_url || `https://www.${obsRetailer}.in`,
      })
      setObsMsg('Observation saved! Refreshing analytics...')
      setShowQuickObs(false)
      await loadAll()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setObsMsg(msg || 'Sign in to record an observed price.')
    }
  }

  const handleRetrain = async () => {
    setRetraining(true)
    try {
      const [pred, rec, ds] = await Promise.all([
        api.getProductPrediction(productId, true),
        api.getProductRecommendation(productId),
        api.getProductDealScore(productId),
      ])
      setForecast(pred)
      setRecommendation(rec)
      setDealScore(ds)
    } finally {
      setRetraining(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 py-8">
        <div className="h-32 animate-pulse rounded-2xl bg-inset" />
        <div className="h-72 animate-pulse rounded-2xl bg-inset" />
      </div>
    )
  }

  if (error || !detail || !comparison) {
    return (
      <div className="rounded-2xl border border-rose-800 bg-rose-950 p-6 text-rose-200">
        <p className="font-bold">{error || 'Product not found'}</p>
        <Link to="/search" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold underline">
          <ArrowLeft className="h-4 w-4" /> Back to search
        </Link>
      </div>
    )
  }

  const allOffers = [
    ...(comparison.cheapest_offer ? [comparison.cheapest_offer] : []),
    ...comparison.other_offers,
  ]

  const highestOfferPrice = allOffers.reduce((acc, o) => {
    const val = o.final_price ?? o.price ?? 0
    return val > acc ? val : acc
  }, 0)

  const scoreColor =
    (dealScore?.score ?? 0) >= 75
      ? 'bg-brass text-white'
      : (dealScore?.score ?? 0) >= 58
        ? 'bg-teal-600 text-white'
        : (dealScore?.score ?? 0) >= 42
          ? 'bg-amber-500 text-white'
          : 'bg-rose-600 text-white'

  const mlObsCount = forecast?.observations_used ?? 0
  const mlPct = Math.min(100, Math.round((mlObsCount / 10) * 100))
  const recObsCount = recommendation?.observations_used ?? 0
  const recPct = Math.min(100, Math.round((recObsCount / 5) * 100))

  return (
    <div className="space-y-6 pb-16">
      <Link to="/search" className="inline-flex items-center gap-1.5 text-sm font-medium text-copy hover:text-paper">
        <ArrowLeft className="h-4 w-4" /> Back to search results
      </Link>

      {/* Product Header + Watchlist */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-line bg-panel p-6 shadow-sm lg:col-span-2">
          <div className="flex flex-col gap-5 sm:flex-row">
            <div className="flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-canvas p-2">
              {detail.image_url ? (
                <img src={detail.image_url} alt={detail.canonical_name} className="h-full w-full object-contain" />
              ) : (
                <span className="text-xs font-bold text-muted">NO IMAGE</span>
              )}
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {detail.brand && (
                  <span className="rounded-md bg-yellow-950 px-2 py-0.5 text-xs font-bold text-honey">
                    {detail.brand}
                  </span>
                )}
                {detail.category && (
                  <span className="rounded-md bg-inset px-2 py-0.5 text-xs font-medium text-copy">
                    {detail.category}
                  </span>
                )}
                {dealScore && (
                  <span className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-xs font-extrabold ${scoreColor}`}>
                    <Sparkles className="h-3 w-3" />
                    Deal Score: {dealScore.score}/100 ({dealScore.verdict})
                  </span>
                )}
              </div>
              <h1 className="mt-2 text-2xl font-extrabold text-paper">{detail.canonical_name}</h1>
              {detail.variant && <p className="mt-1 text-sm text-copy">Variant: {detail.variant}</p>}

              {comparison.cheapest_offer ? (
                <div className="mt-4 flex flex-wrap items-center gap-4 rounded-2xl border border-brass bg-yellow-950 p-4">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-honey">
                      Lowest Verified Price
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-honey">
                        {formatINR(comparison.cheapest_offer.price)}
                      </span>
                      {comparison.cheapest_offer.mrp &&
                        comparison.cheapest_offer.mrp > (comparison.cheapest_offer.price ?? 0) && (
                          <span className="text-sm text-muted line-through">
                            {formatINR(comparison.cheapest_offer.mrp)}
                          </span>
                        )}
                    </div>
                  </div>
                  <div className="text-sm text-honey">
                    on <span className="font-bold">{comparison.cheapest_offer.retailer_display_name}</span>
                    {comparison.price_spread !== null && comparison.price_spread > 0 && (
                      <div className="text-xs font-semibold text-honey">
                        Saves {formatINR(comparison.price_spread)} vs highest store!
                      </div>
                    )}
                  </div>
                  <div className="ml-auto flex flex-wrap items-center gap-2">
                    {user && (
                      <button
                        type="button"
                        onClick={handleLogPurchase}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-honey bg-panel px-3 py-2 text-xs font-bold text-honey hover:bg-yellow-950"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        Log to Spend Lens
                      </button>
                    )}
                    <a
                      href={comparison.cheapest_offer.product_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brass px-4 py-2 text-xs font-bold text-white hover:bg-yellow-800"
                    >
                      Buy on {comparison.cheapest_offer.retailer_display_name} <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted">No verified priced offers available yet.</p>
              )}
              {spendMsg && <p className="mt-2 text-xs font-semibold text-honey">{spendMsg}</p>}
            </div>
          </div>
        </div>

        {/* Watchlist & Target Price Card */}
        <div className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <BellPlus className="h-5 w-5 text-honey" />
            <h2 className="text-base font-bold text-paper">Watch Price & Drop Alerts</h2>
          </div>
          <p className="mt-1 text-xs text-muted">
            Get notified immediately when any tracked store hits or drops below your target price.
          </p>

          {user ? (
            <form onSubmit={handleAddWatchlist} className="mt-4 space-y-3">
              {comparison.cheapest_offer?.price && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTargetPrice(String(Math.round(comparison.cheapest_offer!.price! * 0.95)))}
                    className="rounded-lg bg-inset px-2 py-1 text-[11px] font-semibold text-copy hover:bg-inset"
                  >
                    -5% ({formatINR(Math.round(comparison.cheapest_offer.price * 0.95))})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetPrice(String(Math.round(comparison.cheapest_offer!.price! * 0.90)))}
                    className="rounded-lg bg-inset px-2 py-1 text-[11px] font-semibold text-copy hover:bg-inset"
                  >
                    -10% ({formatINR(Math.round(comparison.cheapest_offer.price * 0.90))})
                  </button>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-copy">Target Price (INR)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm focus:border-honey focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-brass py-2.5 text-sm font-bold text-white hover:bg-yellow-800"
              >
                Watch This Price
              </button>
              {watchlistMsg && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-honey">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {watchlistMsg}
                </p>
              )}
            </form>
          ) : (
            <div className="mt-4 rounded-xl bg-canvas p-4 text-xs text-copy">
              <Link to="/auth" className="font-bold text-honey underline">
                Sign in or create a free account
              </Link>{' '}
              to watch prices, receive drop alerts, and track expenses in Spend Lens.
            </div>
          )}
        </div>
      </div>

      {/* Smart Deal Score + Recommendation + ML Forecast */}
      <div className="grid gap-6 lg:grid-cols-3">
        {dealScore && (
          <div className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-paper">Smart Deal Score</h2>
              <span className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${scoreColor}`}>
                {dealScore.score} / 100
              </span>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-inset">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 via-teal-500 to-emerald-600 transition-all"
                style={{ width: `${dealScore.score}%` }}
              />
            </div>
            <div className="mt-2 text-xs font-bold uppercase tracking-wider text-copy">
              Verdict: {dealScore.verdict}
            </div>
            {dealScore.is_fake_discount_suspected && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-800 bg-rose-950 p-3 text-xs text-rose-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Fake Discount Alert: Claimed MRP discount is high, but price sits above historical average.</span>
              </div>
            )}
            <ul className="mt-3 space-y-1.5 text-xs text-copy">
              {dealScore.reasons.map((r, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-honey" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {recommendation && (
          <div className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-paper">AI Buy / Wait Verdict</h2>
              <DecisionBadge decision={recommendation.decision} />
            </div>
            <p className="mt-3 text-sm leading-relaxed text-copy">{recommendation.explanation}</p>
            {recommendation.decision === 'INSUFFICIENT DATA' && (
              <div className="mt-3 space-y-2 rounded-xl border border-line bg-canvas p-3 text-xs">
                <div className="flex items-center justify-between font-semibold text-copy">
                  <span>Verdict History Readiness</span>
                  <span>{recObsCount} / 5 obs</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-inset">
                  <div className="h-full rounded-full bg-brass" style={{ width: `${recPct}%` }} />
                </div>
                {dealScore && (dealScore.discount_vs_mrp_pct || dealScore.cross_store_savings) && (
                  <p className="pt-1 text-muted">
                    <strong className="text-copy">Current Snapshot Signal:</strong>{' '}
                    {dealScore.cross_store_savings
                      ? `Saves ${formatINR(dealScore.cross_store_savings)} across stores`
                      : `${dealScore.discount_vs_mrp_pct?.toFixed(1)}% off MRP`}
                    {` (Deal Score: ${dealScore.score}/100 — ${dealScore.verdict}).`}
                  </p>
                )}
              </div>
            )}
            <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-canvas p-3 text-xs">
              <div>
                <div className="text-muted">Observed Points</div>
                <div className="font-bold text-paper">{recommendation.observations_used}</div>
              </div>
              <div>
                <div className="text-muted">Lowest Recorded</div>
                <div className="font-bold text-paper">{formatINR(recommendation.lowest_observed_price)}</div>
              </div>
              <div>
                <div className="text-muted">Model Test MAE</div>
                <div className="font-bold text-paper">
                  {recommendation.model_mae !== null ? formatINR(recommendation.model_mae) : '—'}
                </div>
              </div>
            </div>
          </div>
        )}

        {forecast && (
          <div className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BrainCircuit className="h-5 w-5 text-honey" />
                <h2 className="text-base font-bold text-paper">ML Price Forecast</h2>
              </div>
              <button
                type="button"
                onClick={handleRetrain}
                disabled={retraining}
                className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs font-semibold text-copy hover:bg-canvas disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${retraining ? 'animate-spin' : ''}`} />
                Re-evaluate
              </button>
            </div>

            {forecast.status === 'INSUFFICIENT_DATA' ? (
              <div className="mt-4 space-y-3">
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-800 bg-amber-950 p-3.5 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">Honest ML Data Gate ({mlObsCount} / 10 observations)</p>
                    <p className="mt-1">{forecast.message}</p>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-semibold text-muted">
                    <span>ML Training Readiness</span>
                    <span>{mlPct}% ({mlObsCount}/10)</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-inset">
                    <div className="h-full rounded-full bg-brass" style={{ width: `${mlPct}%` }} />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {user ? (
                    <button
                      type="button"
                      onClick={() => setShowQuickObs((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg bg-brass px-3 py-1.5 text-xs font-bold text-white hover:bg-yellow-800"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      {showQuickObs ? 'Cancel' : 'Record Observed Price (+1)'}
                    </button>
                  ) : (
                    <Link
                      to="/auth"
                      className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-copy hover:bg-canvas"
                    >
                      Sign in to record observations
                    </Link>
                  )}
                  <Link to="/dashboard" className="text-xs font-semibold text-honey underline">
                    Import CSV History
                  </Link>
                </div>
                {showQuickObs && user && (
                  <form onSubmit={handleQuickObservation} className="space-y-2 rounded-xl border border-line bg-canvas p-3">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={obsRetailer}
                        onChange={(e) => setObsRetailer(e.target.value)}
                        className="rounded-lg border border-line bg-panel px-2 py-1.5 text-xs text-copy"
                      >
                        <option value="amazon">Amazon</option>
                        <option value="flipkart">Flipkart</option>
                        <option value="blinkit">Blinkit</option>
                        <option value="zepto">Zepto</option>
                        <option value="instamart">Instamart</option>
                        <option value="croma">Croma</option>
                      </select>
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        required
                        value={obsPrice}
                        onChange={(e) => setObsPrice(e.target.value)}
                        placeholder="Observed ₹"
                        className="rounded-lg border border-line bg-panel px-2 py-1.5 text-xs text-copy"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-lg bg-brass py-1.5 text-xs font-bold text-white hover:bg-yellow-800"
                    >
                      Save Real Observation
                    </button>
                    {obsMsg && <p className="text-[11px] font-semibold text-honey">{obsMsg}</p>}
                  </form>
                )}
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-yellow-950 p-4">
                  <div>
                    <div className="text-xs font-semibold text-honey">
                      Predicted ({forecast.selected_model})
                    </div>
                    <div className="text-2xl font-extrabold text-honey">{formatINR(forecast.predicted_price)}</div>
                  </div>
                  <div className="text-right text-xs text-honey">
                    <div>MAE: {formatINR(forecast.mae)} • RMSE: {formatINR(forecast.rmse)}</div>
                    <div>Baseline: {formatINR(forecast.baseline_mae)}</div>
                  </div>
                </div>
                <p className="text-xs text-copy">{forecast.message}</p>
                {forecast.model_evaluations.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-line text-muted">
                          <th className="py-1.5">Model</th>
                          <th className="py-1.5">MAE</th>
                          <th className="py-1.5">RMSE</th>
                          <th className="py-1.5">Train / Test</th>
                        </tr>
                      </thead>
                      <tbody>
                        {forecast.model_evaluations.map((ev) => (
                          <tr key={ev.model_name} className="border-b border-line">
                            <td className="py-1.5 font-medium text-paper">{ev.model_name}</td>
                            <td className="py-1.5 text-copy">{formatINR(ev.mae)}</td>
                            <td className="py-1.5 text-copy">{formatINR(ev.rmse)}</td>
                            <td className="py-1.5 text-muted">
                              {ev.train_samples} / {ev.test_samples}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Historical Time-Window Stats */}
      {analytics && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-line bg-panel p-3.5 shadow-sm">
            <div className="text-xs text-muted">7-Day Average</div>
            <div className="mt-1 text-base font-bold text-paper">{formatINR(analytics.avg_7d)}</div>
          </div>
          <div className="rounded-xl border border-line bg-panel p-3.5 shadow-sm">
            <div className="text-xs text-muted">30-Day Average</div>
            <div className="mt-1 text-base font-bold text-paper">{formatINR(analytics.avg_30d)}</div>
          </div>
          <div className="rounded-xl border border-line bg-panel p-3.5 shadow-sm">
            <div className="text-xs text-muted">90-Day Average</div>
            <div className="mt-1 text-base font-bold text-paper">{formatINR(analytics.avg_90d)}</div>
          </div>
          <div className="rounded-xl border border-line bg-panel p-3.5 shadow-sm">
            <div className="text-xs text-muted">Price Volatility (SD)</div>
            <div className="mt-1 text-base font-bold text-paper">
              {formatINR(analytics.volatility_std)}
              {analytics.volatility_pct ? ` (${analytics.volatility_pct.toFixed(1)}%)` : ''}
            </div>
          </div>
        </div>
      )}

      {/* Price History Graph */}
      {history && (
        <PriceHistoryChart
          points={history.points}
          retailers={history.retailers}
          lowestPrice={analytics?.lowest_price ?? null}
          highestPrice={analytics?.highest_price ?? null}
          averagePrice={analytics?.average_price ?? null}
          currentPrice={comparison.cheapest_offer?.price ?? null}
          selectedDays={days}
          onSelectDays={handleHistoryPeriod}
        />
      )}

      {/* Cross-Retailer Offer Comparison Table */}
      <div className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
        <h2 className="text-lg font-bold text-paper">Cross-Store Price & Delivery Comparison</h2>
        <p className="mt-1 text-xs text-muted">{comparison.coverage_note}</p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase text-muted">
                <th className="py-2.5">Store</th>
                <th className="py-2.5">Price</th>
                <th className="py-2.5">MRP & Discount</th>
                <th className="py-2.5">Delivery Speed</th>
                <th className="py-2.5">vs Highest Store</th>
                <th className="py-2.5">Availability</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {allOffers.map((offer, idx) => {
                const offerPrice = offer.final_price ?? offer.price
                const saveVsHigh =
                  offerPrice && highestOfferPrice > offerPrice ? highestOfferPrice - offerPrice : null
                const isQuickComm = QUICK_COMMERCE_RETAILERS.has(offer.retailer)
                return (
                  <tr key={offer.listing_id} className={`border-b border-line ${idx === 0 ? 'bg-inset/60' : ''}`}>
                    <td className="py-3 font-bold text-paper">
                      <div className="flex items-center gap-1.5">
                        {idx === 0 && <Crown className="h-4 w-4 text-amber-500" />}
                        <span>{offer.retailer_display_name}</span>
                      </div>
                      <div className="text-[11px] font-normal text-muted">
                        Checked {new Date(offer.last_checked_at).toLocaleString('en-IN')}
                      </div>
                    </td>
                    <td className="py-3 font-extrabold text-paper">{formatINR(offer.price)}</td>
                    <td className="py-3 text-muted">
                      {offer.mrp ? (
                        <span>
                          <span className="line-through">{formatINR(offer.mrp)}</span>
                          {offer.discount_pct ? (
                            <span className="ml-1.5 rounded bg-yellow-950 px-1.5 py-0.5 text-[11px] font-bold text-honey">
                              -{offer.discount_pct}%
                            </span>
                          ) : null}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 text-xs">
                      {isQuickComm ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-950 px-2.5 py-0.5 font-bold text-amber-200">
                          <Clock className="h-3 w-3" />
                          10–20 mins
                        </span>
                      ) : (
                        <span className="text-muted">Standard Delivery</span>
                      )}
                    </td>
                    <td className="py-3 text-xs font-bold text-honey">
                      {saveVsHigh ? `Save ${formatINR(saveVsHigh)}` : idx === 0 ? 'Best Offer' : '—'}
                    </td>
                    <td className="py-3 capitalize text-copy">{offer.availability.replace('_', ' ')}</td>
                    <td className="py-3 text-right">
                      <a
                        href={offer.product_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-yellow-800"
                      >
                        Buy Now <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {comparison.unavailable_retailers.length > 0 && (
          <div className="mt-5 border-t border-line pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
              Platforms Without Live Coverage for This Product
            </h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {comparison.unavailable_retailers.map((u) => (
                <div key={u.retailer} className="flex items-center justify-between rounded-lg bg-canvas px-3 py-2 text-xs">
                  <span className="font-medium text-copy">{u.display_name}</span>
                  <IntegrationBadge status={u.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Lookalike & Alternative Variants */}
      {alternatives.length > 0 && (
        <div className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Layers className="h-5 w-5 text-honey" />
            <div>
              <h2 className="text-lg font-bold text-paper">Lookalike & Similar Variants</h2>
              <p className="text-xs text-muted">
                Real alternatives & variant options from SQLite (0 API credits used).
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {alternatives.map((alt) => (
              <Link
                key={alt.product_id}
                to={`/products/${alt.product_id}`}
                className="group flex flex-col justify-between rounded-xl border border-line p-4 transition hover:border-honey hover:bg-canvas"
              >
                <div className="flex gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-inset">
                    {alt.image_url ? (
                      <img src={alt.image_url} alt={alt.canonical_name} className="h-full w-full object-contain" />
                    ) : (
                      <span className="text-[10px] font-bold text-muted">IMG</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 text-xs font-bold text-paper group-hover:text-honey">
                      {alt.canonical_name}
                    </h3>
                    <p className="mt-1 text-[11px] text-muted">{alt.similarity_reason}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-baseline justify-between border-t border-line pt-2">
                  <span className="text-sm font-extrabold text-honey">
                    {formatINR(alt.lowest_current_price)}
                  </span>
                  {alt.price_difference !== null && (
                    <span
                      className={`text-[11px] font-bold ${
                        alt.price_difference < 0 ? 'text-honey' : 'text-muted'
                      }`}
                    >
                      {alt.price_difference < 0
                        ? `${formatINR(Math.abs(alt.price_difference))} cheaper`
                        : `+${formatINR(alt.price_difference)}`}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
