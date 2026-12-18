import { IntegrationState } from '../services/api'

export function IntegrationBadge({ status }: { status: IntegrationState }) {
  const styles: Record<IntegrationState, string> = {
    ACTIVE: 'bg-sage-soft text-sage border-sage-line',
    PENDING_APPROVAL: 'bg-[#F5E6D3] text-coffee border-champagne',
    UNAVAILABLE: 'bg-inset text-muted border-line',
    ERROR: 'bg-[#F8E2DC] text-[#7D2B1D] border-[#DFB5AA]',
  }
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[status]}`}>
      {status.replace('_', ' ')}
    </span>
  )
}

export function DecisionBadge({ decision }: { decision: 'BUY NOW' | 'WAIT' | 'INSUFFICIENT DATA' }) {
  const styles = {
    'BUY NOW': 'bg-sage text-cream border border-sage',
    WAIT: 'bg-champagne/45 text-espresso border border-champagne',
    'INSUFFICIENT DATA': 'bg-inset text-muted border border-line',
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
