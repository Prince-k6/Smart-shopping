import { IntegrationState } from '../services/api'

export function IntegrationBadge({ status }: { status: IntegrationState }) {
  const styles: Record<IntegrationState, string> = {
    ACTIVE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    PENDING_APPROVAL: 'bg-amber-100 text-amber-800 border-amber-200',
    UNAVAILABLE: 'bg-slate-100 text-slate-700 border-slate-200',
    ERROR: 'bg-rose-100 text-rose-800 border-rose-200',
  }
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[status]}`}>
      {status.replace('_', ' ')}
    </span>
  )
}

export function DecisionBadge({ decision }: { decision: 'BUY NOW' | 'WAIT' | 'INSUFFICIENT DATA' }) {
  const styles = {
    'BUY NOW': 'bg-emerald-600 text-white',
    WAIT: 'bg-amber-500 text-white',
    'INSUFFICIENT DATA': 'bg-slate-600 text-white',
  }
  return (
    <span className={`inline-flex items-center rounded-lg px-3 py-1 text-sm font-bold tracking-wide ${styles[decision]}`}>
      {decision}
    </span>
  )
}

export function formatINR(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}
