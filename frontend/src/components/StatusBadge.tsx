import { IntegrationState } from '../services/api'

export function IntegrationBadge({ status }: { status: IntegrationState }) {
  const styles: Record<IntegrationState, string> = {
    ACTIVE: 'bg-emerald-950 text-emerald-200 border-emerald-800',
    PENDING_APPROVAL: 'bg-amber-950 text-amber-200 border-amber-800',
    UNAVAILABLE: 'bg-inset text-copy border-line',
    ERROR: 'bg-rose-950 text-rose-200 border-rose-800',
  }
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[status]}`}>
      {status.replace('_', ' ')}
    </span>
  )
}

export function DecisionBadge({ decision }: { decision: 'BUY NOW' | 'WAIT' | 'INSUFFICIENT DATA' }) {
  const styles = {
    'BUY NOW': 'bg-emerald-800 text-white',
    WAIT: 'bg-amber-950 text-amber-200',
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
