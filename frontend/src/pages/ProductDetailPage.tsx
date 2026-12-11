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
  const [imgFailed, setImgFailed] = useState(false)

  // Quick inline observation logger so users can record real observed prices directly on the product page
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
    setImgFailed(false)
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
      setObsMsg('Observation saved! Refreshing analytics & ML readiness...')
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
        <div className="h-32 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-72 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    )
  }

  if (error || !detail || !comparison) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900">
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
      ? 'bg-emerald-600 text-white'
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
      <Link to="/search" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Back to search results
      </Link>

      {/* Product Header + Watchlist */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <div className="flex flex-col gap-5 sm:flex-row">
            <div className="flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-slate-50 p-2">
              {detail.image_url && !imgFailed ? (
                <img
                  src={detail.image_url}
                  alt={detail.canonical_name}
                  onError={() => setImgFailed(true)}
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-xs font-bold text-slate-400">NO IMAGE</span>
              )}
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {detail.brand && (
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                    {detail.brand}
                  </span>
                )}
                {detail.category && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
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
              <h1 className="mt-2 text-2xl font-extrabold text-slate-900">{detail.canonical_name}</h1>
              {detail.variant && <p className="mt-1 text-sm text-slate-600">Variant: {detail.variant}</p>}

              {comparison.cheapest_offer ? (
                <div className="mt-4 flex flex-wrap items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      Lowest Verified Price
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-emerald-800">
                        {formatINR(comparison.cheapest_offer.price)}
                      </span>
                      {comparison.cheapest_offer.mrp &&
                        comparison.cheapest_offer.mrp > (comparison.cheapest_offer.price ?? 0) && (
                          <span className="text-sm text-slate-500 line-through">
                            {formatINR(comparison.cheapest_offer.mrp)}
                          </span>
                        )}
                    </div>
                  </div>
                  <div className="text-sm text-emerald-900">
                    on <span className="font-bold">{comparison.cheapest_offer.retailer_display_name}</span>
                    {comparison.price_spread !== null && comparison.price_spread > 0 && (
                      <div className="text-xs font-semibold text-emerald-700">
                        Saves {formatINR(comparison.price_spread)} vs highest store!
                      </div>
                    )}
                  </div>
                  <div className="ml-auto flex flex-wrap items-center gap-2">
                    {user && (
                      <button
                        type="button"
                        onClick={handleLogPurchase}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 bg-white px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        Log to Spend Lens
                      </button>
                    )}
                    <a
                      href={comparison.cheapest_offer.product_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      Buy on {comparison.cheapest_offer.retailer_display_name} <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">No verified priced offers available yet.</p>
              )}
              {spendMsg && <p className="mt-2 text-xs font-semibold text-emerald-700">{spendMsg}</p>}
            </div>
          </div>
        </div>

        {/* Watchlist & Target Price Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <BellPlus className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">Watch Price & Drop Alerts</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Get notified immediately when any tracked store hits or drops below your target price.
          </p>

          {user ? (
            <form onSubmit={handleAddWatchlist} className="mt-4 space-y-3">
              {comparison.cheapest_offer?.price && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTargetPrice(String(Math.round(comparison.cheapest_offer!.price! * 0.95)))}
                    className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    -5% ({formatINR(Math.round(comparison.cheapest_offer.price * 0.95))})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetPrice(String(Math.round(comparison.cheapest_offer!.price! * 0.90)))}
                    className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    -10% ({formatINR(Math.round(comparison.cheapest_offer.price * 0.90))})
                  </button>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700">Target Price (INR)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
              >
                Watch This Price
              </button>
              {watchlistMsg && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {watchlistMsg}
                </p>
              )}
            </form>
          ) : (
            <div className="mt-4 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
              <Link to="/auth" className="font-bold text-emerald-700 underline">
                Sign in or create a free account
              </Link>{' '}
              to watch prices, receive drop alerts, and track expenses in Spend Lens.
            </div>
          )}
        </div>
      </div>

      {/* Smart Deal Score + AI Buy/Wait Verdict + ML Price Forecast */}
      <div className="grid gap-6 lg:grid-cols-3">
        {dealScore && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">Smart Deal Score</h2>
              <span className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${scoreColor}`}>
                {dealScore.score} / 100
              </span>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 via-teal-500 to-emerald-600 transition-all"
                style={{ width: `${dealScore.score}%` }}
              />
            </div>
            <div className="mt-2 text-xs font-bold uppercase tracking-wider text-slate-700">
              Verdict: {dealScore.verdict}
            </div>
            {dealScore.is_fake_discount_suspected && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Fake Discount Alert: Claimed MRP discount is high, but price sits above historical average.</span>
              </div>
            )}
            <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
              {dealScore.reasons.map((r, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {recommendation && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900">AI Buy / Wait Verdict</h2>
              <DecisionBadge decision={recommendation.decision} />
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-700">{recommendation.explanation}</p>

            {recommendation.decision === 'INSUFFICIENT DATA' && (
              <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="flex items-center justify-between font-semibold text-slate-700">
                  <span>Verdict History Readiness</span>
                  <span>{recObsCount} / 5 obs</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-emerald-600" style={{ width: `${recPct}%` }} />
                </div>
                {dealScore && (dealScore.discount_vs_mrp_pct || dealScore.cross_store_savings) && (
                  <p className="pt-1 text-slate-600">
                    <strong>Current Snapshot Signal:</strong>{' '}
                    {dealScore.cross_store_savings
                      ? `Saves ${formatINR(dealScore.cross_store_savings)} across stores`
                      : `${dealScore.discount_vs_mrp_pct?.toFixed(1)}% off MRP`}
                    {` (Deal Score: ${dealScore.score}/100 — ${dealScore.verdict}).`}
                  </p>
                )}
              </div>
            )}

            <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
              <div>
                <div className="text-slate-500">Observed Points</div>
                <div className="font-bold text-slate-900">{recommendation.observations_used}</div>
              </div>
              <div>
                <div className="text-slate-500">Lowest Recorded</div>
                <div className="font-bold text-slate-900">{formatINR(recommendation.lowest_observed_price)}</div>
              </div>
              <div>
                <div className="text-slate-500">Model Test MAE</div>
                <div className="font-bold text-slate-900">
                  {recommendation.model_mae !== null ? formatINR(recommendation.model_mae) : '—'}
                </div>
              </div>
            </div>
          </div>
        )}

        {forecast && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BrainCircuit className="h-5 w-5 text-emerald-600" />
                <h2 className="text-base font-bold text-slate-900">ML Price Forecast</h2>
              </div>
              <button
                type="button"
                onClick={handleRetrain}
                disabled={retraining}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${retraining ? 'animate-spin' : ''}`} />
                Re-evaluate
              </button>
            </div>

            {forecast.status === 'INSUFFICIENT_DATA' ? (
              <div className="mt-4 space-y-3">
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">Honest ML Data Gate ({mlObsCount} / 10 observations)</p>
                    <p className="mt-1">{forecast.message}</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                    <span>ML Training Readiness</span>
                    <span>{mlPct}% ({mlObsCount}/10)</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-amber-500" style={{ width: `${mlPct}%` }} />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {user ? (
                    <button
                      type="button"
                      onClick={() => setShowQuickObs((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      {showQuickObs ? 'Cancel' : 'Record Observed Price (+1)'}
                    </button>
                  ) : (
                    <Link
                      to="/auth"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Sign in to record observations
                    </Link>
                  )}
                  <Link
                    to="/dashboard"
                    className="text-xs font-semibold text-emerald-700 underline hover:text-emerald-800"
                  >
                    Import CSV History
                  </Link>
                </div>

                {showQuickObs && user && (
                  <form onSubmit={handleQuickObservation} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={obsRetailer}
                        onChange={(e) => setObsRetailer(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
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
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-lg bg-slate-900 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      Save Real Observation
                    </button>
                    {obsMsg && <p className="text-[11px] font-semibold text-emerald-700">{obsMsg}</p>}
                  </form>
                )}
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-emerald-50 p-4">
                  <div>
                    <div className="text-xs font-semibold text-emerald-700">
                      Predicted ({forecast.selected_model})
                    </div>
                    <div className="text-2xl font-extrabold text-emerald-900">{formatINR(forecast.predicted_price)}</div>
                  </div>
                  <div className="text-right text-xs text-emerald-800">
                    <div>MAE: {formatINR(forecast.mae)} • RMSE: {formatINR(forecast.rmse)}</div>
                    <div>Baseline MAE: {formatINR(forecast.baseline_mae)}</div>
                  </div>
                </div>
                <p className="text-xs text-slate-600">{forecast.message}</p>
                {forecast.model_evaluations.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-1.5">Model</th>
                          <th className="py-1.5">MAE</th>
                          <th className="py-1.5">RMSE</th>
                          <th className="py-1.5">Train / Test</th>
                        </tr>
                      </thead>
                      <tbody>
                        {forecast.model_evaluations.map((ev) => (
                          <tr key={ev.model_name} className="border-b border-slate-100">
                            <td className="py-1.5 font-medium text-slate-800">{ev.model_name}</td>
                            <td className="py-1.5">{formatINR(ev.mae)}</td>
                            <td className="py-1.5">{formatINR(ev.rmse)}</td>
                            <td className="py-1.5">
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
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">7-Day Average</div>
            <div className="mt-1 text-base font-bold text-slate-900">{formatINR(analytics.avg_7d)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">30-Day Average</div>
            <div className="mt-1 text-base font-bold text-slate-900">{formatINR(analytics.avg_30d)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">90-Day Average</div>
            <div className="mt-1 text-base font-bold text-slate-900">{formatINR(analytics.avg_90d)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-xs text-slate-500">Price Volatility (SD)</div>
            <div className="mt-1 text-base font-bold text-slate-900">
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
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Cross-Store Price & Delivery Comparison</h2>
        <p className="mt-1 text-xs text-slate-500">{comparison.coverage_note}</p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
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
                  <tr key={offer.listing_id} className={`border-b border-slate-100 ${idx === 0 ? 'bg-emerald-50/40' : ''}`}>
                    <td className="py-3 font-bold text-slate-900">
                      <div className="flex items-center gap-1.5">
                        {idx === 0 && <Crown className="h-4 w-4 text-amber-500" />}
                        <span>{offer.retailer_display_name}</span>
                      </div>
                      <div className="text-[11px] font-normal text-slate-400">
                        {offer.source} • {new Date(offer.last_checked_at).toLocaleString('en-IN')}
                      </div>
                    </td>
                    <td className="py-3 font-extrabold text-slate-900">{formatINR(offer.price)}</td>
                    <td className="py-3 text-slate-500">
                      {offer.mrp ? (
                        <span>
                          <span className="line-through">{formatINR(offer.mrp)}</span>
                          {offer.discount_pct ? (
                            <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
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
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-900">
                          <Clock className="h-3 w-3" />
                          10–20 mins
                        </span>
                      ) : (
                        <span className="text-slate-500">Standard Delivery</span>
                      )}
                    </td>
                    <td className="py-3 text-xs font-bold text-emerald-700">
                      {saveVsHigh ? `Save ${formatINR(saveVsHigh)}` : idx === 0 ? 'Best Offer' : '—'}
                    </td>
                    <td className="py-3 capitalize text-slate-700">{offer.availability.replace('_', ' ')}</td>
                    <td className="py-3 text-right">
                      <a
                        href={offer.product_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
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
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Platforms Without Live Coverage for This Product
            </h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {comparison.unavailable_retailers.map((u) => (
                <div key={u.retailer} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-medium text-slate-700">{u.display_name}</span>
                  <IntegrationBadge status={u.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Lookalike & Alternative Variants */}
      {alternatives.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Layers className="h-5 w-5 text-emerald-600" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">Lookalike & Similar Variants</h2>
              <p className="text-xs text-slate-500">
                Real alternatives & variant options from SQLite (0 API credits used).
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {alternatives.map((alt) => (
              <Link
                key={alt.product_id}
                to={`/products/${alt.product_id}`}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 p-4 transition hover:border-emerald-400 hover:bg-slate-50"
              >
                <div className="flex gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                    {alt.image_url ? (
                      <img src={alt.image_url} alt={alt.canonical_name} className="h-full w-full object-contain" />
                    ) : (
                      <span className="text-[10px] font-bold text-slate-400">IMG</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 text-xs font-bold text-slate-900 group-hover:text-emerald-700">
                      {alt.canonical_name}
                    </h3>
                    <p className="mt-1 text-[11px] text-slate-500">{alt.similarity_reason}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-baseline justify-between border-t border-slate-100 pt-2">
                  <span className="text-sm font-extrabold text-emerald-700">
                    {formatINR(alt.lowest_current_price)}
                  </span>
                  {alt.price_difference !== null && (
                    <span
                      className={`text-[11px] font-bold ${
                        alt.price_difference < 0 ? 'text-emerald-700' : 'text-slate-500'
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
