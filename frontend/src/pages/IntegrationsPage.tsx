import { Coins, RefreshCw, Server } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { IntegrationBadge } from '../components/StatusBadge'
import { api, IntegrationStatusInfo } from '../services/api'

export function IntegrationsPage() {
  const [statuses, setStatuses] = useState<IntegrationStatusInfo[]>([])
  const [creditsInfo, setCreditsInfo] = useState<{
    configured: boolean
    credits: Record<string, unknown> | null
    cache_stats?: { cached_queries: number; cached_credits_tracked: number; cache_ttl_hours: number }
  } | null>(null)
  const [loading, setLoading] = useState(true)

  const [message, setMessage] = useState('')
  const load = useCallback(async (refresh = false) => {
    setMessage('')
    setLoading(true)
    try {
      const [data, creds] = await Promise.all([api.getIntegrations(), api.getCredits()])
      setStatuses(data)
      setCreditsInfo(creds)
      if (refresh) setMessage('Retailer status updated.')
    } catch {
      setMessage('Could not refresh retailer status. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    const refresh = () => load(false)
    window.addEventListener('pricelens:credits-changed', refresh)
    return () => window.removeEventListener('pricelens:credits-changed', refresh)
  }, [load])

  const availableCredits =
    (creditsInfo?.credits?.summary as { total_available?: number } | undefined)?.total_available ??
    (creditsInfo?.credits as { total_available?: number } | null)?.total_available

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-paper">Retailer Integration Status</h1>
          <p className="mt-1 text-sm text-copy">
            Live integration status across all six target Indian e-commerce and quick-commerce platforms.
          </p>
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel px-4 py-2 text-sm font-semibold text-copy shadow-sm hover:bg-canvas"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Status
        </button>
      </div>

      {message && <p role="status">{message}</p>}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-panel p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ember text-honey">
            <Coins className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-paper">QuickCommerceAPI Gateway</h2>
            <p className="text-xs text-muted">
              {creditsInfo?.configured
                ? 'QUICKCOMMERCE_API_KEY is configured in .env. SQLite SearchCache prevents duplicate credit burns.'
                : 'Add QUICKCOMMERCE_API_KEY in .env (100 free credits on quickcommerceapi.com, no card required).'}
            </p>
            {creditsInfo?.cache_stats && (
              <p className="mt-1 text-[11px] font-medium text-honey">
                SQLite Cache: {creditsInfo.cache_stats.cached_queries} cached query group(s) •{' '}
                {creditsInfo.cache_stats.cache_ttl_hours}h TTL protection
              </p>
            )}
          </div>
        </div>
        {creditsInfo?.configured && availableCredits !== undefined && (
          <div className="rounded-xl bg-ember px-4 py-2 text-right">
            <div className="text-[11px] font-semibold uppercase text-honey">Available Credits</div>
            <div className="text-lg font-extrabold text-honey">{availableCredits}</div>
          </div>
        )}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {statuses.map((s) => (
          <div key={s.retailer} className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-inset text-copy">
                  <Server className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-paper">{s.display_name}</h2>
                  <p className="text-xs uppercase tracking-wider text-muted">
                    {s.platform_type} • key: {s.retailer}
                  </p>
                </div>
              </div>
              <IntegrationBadge status={s.status} />
            </div>

            <div className="mt-4 space-y-2 text-xs text-copy">
              <div>
                <span className="font-semibold text-paper">Access Mechanism:</span> {s.access_mechanism}
              </div>
              <div>
                <span className="font-semibold text-paper">Last Successful Sync:</span>{' '}
                {s.last_successful_sync
                  ? new Date(s.last_successful_sync).toLocaleString('en-IN')
                  : 'Never synced'}
              </div>
              {s.required_credentials.length > 0 && (
                <div>
                  <span className="font-semibold text-paper">Required Env Vars:</span>{' '}
                  {s.required_credentials.map((c) => (
                    <code key={c} className="mr-1.5 rounded bg-inset px-1.5 py-0.5 text-[11px]">
                      {c}
                    </code>
                  ))}
                </div>
              )}
              <p className="rounded-xl bg-canvas p-3 leading-relaxed text-copy">{s.reason}</p>
              {s.error_message && s.status === 'ERROR' && (
                <p className="rounded-xl border border-[#DFB5AA] bg-[#F8E2DC] p-3 text-[#7D2B1D]">Error: {s.error_message}</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
