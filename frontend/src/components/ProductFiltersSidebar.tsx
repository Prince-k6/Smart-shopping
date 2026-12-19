import { ChevronDown, ChevronLeft, ChevronUp, Search, SlidersHorizontal, X } from 'lucide-react'
import React, { useMemo, useState } from 'react'
import { formatINR } from './StatusBadge'
import { ProductSummary } from '../services/api'

export interface ProductFilterState {
  brands: string[]
  connectivity: string[]
  colors: string[]
  storage: string[]
  retailers: string[]
  priceMin: number | null
  priceMax: number | null
}

export const EMPTY_PRODUCT_FILTERS: ProductFilterState = {
  brands: [],
  connectivity: [],
  colors: [],
  storage: [],
  retailers: [],
  priceMin: null,
  priceMax: null,
}

interface FacetOption {
  value: string
  label: string
  count: number
}

interface ProductFiltersSidebarProps {
  products: ProductSummary[]
  categoryFilter: string
  categoryOptions: string[]
  onCategoryChange: (category: string) => void
  filters: ProductFilterState
  onFiltersChange: (next: ProductFilterState) => void
  onClearAll: () => void
}

function titleCase(val: string): string {
  return val
    .trim()
    .split(/\s+/)
    .map((part) => (part.length <= 2 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1).toLowerCase()))
    .join(' ')
}

function getAttrString(product: ProductSummary, key: string): string | null {
  const raw = product.attributes?.[key]
  if (raw === null || raw === undefined) return null
  const str = String(raw).trim()
  return str || null
}

function buildFacet(values: Array<string | null | undefined>, formatLabel?: (v: string) => string): FacetOption[] {
  const counts = new Map<string, { label: string; count: number }>()
  for (const raw of values) {
    if (!raw) continue
    const trimmed = raw.trim()
    if (!trimmed) continue
    const norm = trimmed.toLowerCase()
    const existing = counts.get(norm)
    if (existing) {
      existing.count += 1
    } else {
      counts.set(norm, { label: formatLabel ? formatLabel(trimmed) : trimmed, count: 1 })
    }
  }
  return Array.from(counts.entries())
    .map(([value, meta]) => ({ value, label: meta.label, count: meta.count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

function CollapsibleSection({
  title,
  open,
  onToggle,
  children,
}: {
  title: string
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <div className="border-t border-line/80 px-4 py-3.5">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between text-left text-[11px] font-bold uppercase tracking-[0.08em] text-paper"
      >
        <span>{title}</span>
        {open ? <ChevronUp className="h-4 w-4 text-muted" /> : <ChevronDown className="h-4 w-4 text-muted" />}
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  )
}

function CheckboxFacetList({
  options,
  selected,
  onToggle,
  maxVisible = 6,
  searchable = false,
  searchPlaceholder = 'Search',
}: {
  options: FacetOption[]
  selected: string[]
  onToggle: (value: string) => void
  maxVisible?: number
  searchable?: boolean
  searchPlaceholder?: string
}) {
  const [searchTerm, setSearchTerm] = useState('')
  const [expanded, setExpanded] = useState(false)

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.value.includes(q))
  }, [options, searchTerm])

  const shown = expanded || searchTerm.trim() ? filtered : filtered.slice(0, maxVisible)
  const hiddenCount = Math.max(0, filtered.length - shown.length)

  return (
    <div className="space-y-2.5">
      {searchable && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full border-b border-line bg-transparent py-1.5 pl-5 pr-2 text-xs text-paper placeholder:text-muted focus:border-honey focus:outline-none"
          />
        </div>
      )}

      {shown.length === 0 ? (
        <p className="text-xs text-muted">No matching options</p>
      ) : (
        <div className="space-y-2">
          {shown.map((opt) => {
            const isChecked = selected.includes(opt.value)
            return (
              <label
                key={opt.value}
                className="flex cursor-pointer items-center gap-2.5 text-xs text-copy transition hover:text-espresso"
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => onToggle(opt.value)}
                  className="h-3.5 w-3.5 rounded border-line accent-espresso"
                />
                <span className={`flex-1 truncate ${isChecked ? 'font-semibold text-espresso' : ''}`}>
                  {opt.label}
                </span>
                <span className="text-[11px] text-muted">{opt.count}</span>
              </label>
            )
          })}
        </div>
      )}

      {!searchTerm.trim() && filtered.length > maxVisible && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="pt-0.5 text-[11px] font-bold uppercase tracking-wide text-honey hover:text-coffee"
        >
          {expanded ? 'Show less' : `${hiddenCount} more`}
        </button>
      )}
    </div>
  )
}

export function ProductFiltersSidebar({
  products,
  categoryFilter,
  categoryOptions,
  onCategoryChange,
  filters,
  onFiltersChange,
  onClearAll,
}: ProductFiltersSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    categories: true,
    brand: true,
    connectivity: false,
    color: false,
    storage: false,
    retailer: false,
    price: true,
  })

  const toggleSection = (key: string) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }))

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (const p of products) {
      if (!p.category) continue
      map.set(p.category, (map.get(p.category) || 0) + 1)
    }
    return map
  }, [products])

  const displayedCategories = useMemo(() => {
    const withCounts = Array.from(categoryCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name]) => name)
    if (withCounts.length > 0) {
      if (categoryFilter && !withCounts.includes(categoryFilter)) {
        return [categoryFilter, ...withCounts]
      }
      return withCounts
    }
    return categoryOptions
  }, [categoryCounts, categoryOptions, categoryFilter])

  const brandOptions = useMemo(
    () => buildFacet(products.map((p) => p.brand), titleCase),
    [products]
  )
  const connectivityOptions = useMemo(
    () => buildFacet(products.map((p) => getAttrString(p, 'connectivity')), (v) => v.toUpperCase()),
    [products]
  )
  const colorOptions = useMemo(
    () => buildFacet(products.map((p) => getAttrString(p, 'color')), titleCase),
    [products]
  )
  const storageOptions = useMemo(
    () =>
      buildFacet(
        products.map((p) => {
          const val = p.attributes?.storage_gb
          return val !== null && val !== undefined && String(val).trim() ? `${val}GB` : null
        }),
        (v) => v.toUpperCase()
      ).sort((a, b) => {
        const numA = parseInt(a.value, 10) || 0
        const numB = parseInt(b.value, 10) || 0
        return numA - numB
      }),
    [products]
  )
  const retailerOptions = useMemo(
    () => buildFacet(products.map((p) => p.cheapest_retailer), titleCase),
    [products]
  )

  const priceBounds = useMemo(() => {
    const prices = products
      .map((p) => p.lowest_current_price)
      .filter((p): p is number => typeof p === 'number' && Number.isFinite(p) && p >= 0)
    if (prices.length === 0) return null
    const min = Math.floor(Math.min(...prices))
    const max = Math.ceil(Math.max(...prices))
    const buckets = 12
    const span = Math.max(1, max - min)
    const histogram = new Array<number>(buckets).fill(0)
    for (const price of prices) {
      const idx = Math.min(buckets - 1, Math.floor(((price - min) / span) * buckets))
      histogram[idx] += 1
    }
    const peak = Math.max(1, ...histogram)
    return { min, max, span, histogram: histogram.map((count) => Math.round((count / peak) * 100)) }
  }, [products])

  const effectiveMin = priceBounds ? Math.max(priceBounds.min, filters.priceMin ?? priceBounds.min) : 0
  const effectiveMax = priceBounds ? Math.min(priceBounds.max, filters.priceMax ?? priceBounds.max) : 0
  const safeStep = priceBounds ? Math.max(1, Math.round(priceBounds.span / 100)) : 1

  const toggleFacet = (key: 'brands' | 'connectivity' | 'colors' | 'storage' | 'retailers', value: string) => {
    const current = filters[key]
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value]
    onFiltersChange({ ...filters, [key]: next })
  }

  const activeCount =
    (categoryFilter ? 1 : 0) +
    filters.brands.length +
    filters.connectivity.length +
    filters.colors.length +
    filters.storage.length +
    filters.retailers.length +
    (filters.priceMin !== null ? 1 : 0) +
    (filters.priceMax !== null ? 1 : 0)

  const minPercent = priceBounds && priceBounds.max > priceBounds.min
    ? ((effectiveMin - priceBounds.min) / priceBounds.span) * 100
    : 0
  const maxPercent = priceBounds && priceBounds.max > priceBounds.min
    ? ((effectiveMax - priceBounds.min) / priceBounds.span) * 100
    : 100

  const panelBody = (
    <div className="overflow-hidden rounded-2xl border border-line bg-panel shadow-[0_6px_18px_rgba(72,37,19,0.06)]">
      <div className="flex items-center justify-between px-4 py-3.5">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-paper">Filters</h2>
          {activeCount > 0 && (
            <span className="rounded-full bg-espresso px-2 py-0.5 text-[10px] font-bold text-cream">
              {activeCount}
            </span>
          )}
        </div>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="text-[11px] font-bold uppercase tracking-wide text-honey hover:text-coffee"
          >
            Clear all
          </button>
        )}
      </div>

      {activeCount > 0 && (
        <div className="flex flex-wrap gap-1.5 px-4 pb-3">
          {categoryFilter && (
            <button
              type="button"
              onClick={() => onCategoryChange('')}
              className="inline-flex items-center gap-1 rounded-md border border-champagne bg-inset px-2 py-0.5 text-[11px] font-medium text-espresso"
            >
              {categoryFilter}
              <X className="h-3 w-3" />
            </button>
          )}
          {(['brands', 'connectivity', 'colors', 'storage', 'retailers'] as const).flatMap((key) =>
            filters[key].map((val) => (
              <button
                key={`${key}-${val}`}
                type="button"
                onClick={() => toggleFacet(key, val)}
                className="inline-flex items-center gap-1 rounded-md border border-champagne bg-inset px-2 py-0.5 text-[11px] font-medium text-espresso"
              >
                {key === 'connectivity' || key === 'storage' ? val.toUpperCase() : titleCase(val)}
                <X className="h-3 w-3" />
              </button>
            ))
          )}
          {(filters.priceMin !== null || filters.priceMax !== null) && (
            <button
              type="button"
              onClick={() => onFiltersChange({ ...filters, priceMin: null, priceMax: null })}
              className="inline-flex items-center gap-1 rounded-md border border-champagne bg-inset px-2 py-0.5 text-[11px] font-medium text-espresso"
            >
              {filters.priceMin !== null ? formatINR(filters.priceMin) : 'Min'} –{' '}
              {filters.priceMax !== null ? formatINR(filters.priceMax) : 'Max'}
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      {/* Categories */}
      <CollapsibleSection
        title="Categories"
        open={openSections.categories}
        onToggle={() => toggleSection('categories')}
      >
        <div className="space-y-1">
          {categoryFilter && (
            <button
              type="button"
              onClick={() => onCategoryChange('')}
              className="mb-1 flex items-center gap-1 text-xs font-medium text-muted hover:text-espresso"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              All Categories
            </button>
          )}
          <div className={categoryFilter ? 'space-y-1 pl-3' : 'space-y-1'}>
            {displayedCategories.slice(0, 10).map((cat) => {
              const isActive = categoryFilter === cat
              const count = categoryCounts.get(cat)
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onCategoryChange(isActive ? '' : cat)}
                  className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs transition ${
                    isActive
                      ? 'bg-inset font-bold text-espresso'
                      : 'text-copy hover:bg-canvas hover:text-espresso'
                  }`}
                >
                  <span className="truncate">{cat}</span>
                  {count !== undefined && <span className="ml-2 text-[11px] text-muted">{count}</span>}
                </button>
              )
            })}
          </div>
        </div>
      </CollapsibleSection>

      {/* Brand */}
      {brandOptions.length > 0 && (
        <CollapsibleSection
          title="Brand"
          open={openSections.brand}
          onToggle={() => toggleSection('brand')}
        >
          <CheckboxFacetList
            options={brandOptions}
            selected={filters.brands}
            onToggle={(v) => toggleFacet('brands', v)}
            searchable
            searchPlaceholder="Search Brand"
          />
        </CollapsibleSection>
      )}

      {/* Connectivity */}
      {connectivityOptions.length > 0 && (
        <CollapsibleSection
          title="Connectivity"
          open={openSections.connectivity}
          onToggle={() => toggleSection('connectivity')}
        >
          <CheckboxFacetList
            options={connectivityOptions}
            selected={filters.connectivity}
            onToggle={(v) => toggleFacet('connectivity', v)}
          />
        </CollapsibleSection>
      )}

      {/* Color */}
      {colorOptions.length > 0 && (
        <CollapsibleSection
          title="Color"
          open={openSections.color}
          onToggle={() => toggleSection('color')}
        >
          <CheckboxFacetList
            options={colorOptions}
            selected={filters.colors}
            onToggle={(v) => toggleFacet('colors', v)}
          />
        </CollapsibleSection>
      )}

      {/* Storage */}
      {storageOptions.length > 0 && (
        <CollapsibleSection
          title="Storage"
          open={openSections.storage}
          onToggle={() => toggleSection('storage')}
        >
          <CheckboxFacetList
            options={storageOptions}
            selected={filters.storage}
            onToggle={(v) => toggleFacet('storage', v)}
          />
        </CollapsibleSection>
      )}

      {/* Store / Retailer */}
      {retailerOptions.length > 0 && (
        <CollapsibleSection
          title="Store"
          open={openSections.retailer}
          onToggle={() => toggleSection('retailer')}
        >
          <CheckboxFacetList
            options={retailerOptions}
            selected={filters.retailers}
            onToggle={(v) => toggleFacet('retailers', v)}
          />
        </CollapsibleSection>
      )}

      {/* Price */}
      {priceBounds && priceBounds.max > priceBounds.min && (
        <CollapsibleSection
          title="Price"
          open={openSections.price}
          onToggle={() => toggleSection('price')}
        >
          <div className="space-y-3">
            {/* Mini distribution histogram */}
            <div className="flex h-10 items-end gap-0.5 px-1" aria-hidden="true">
              {priceBounds.histogram.map((heightPct, idx) => {
                const barStart = (idx / priceBounds.histogram.length) * 100
                const barEnd = ((idx + 1) / priceBounds.histogram.length) * 100
                const inRange = barEnd >= minPercent && barStart <= maxPercent
                return (
                  <div
                    key={idx}
                    className={`flex-1 rounded-t-sm transition-colors ${
                      inRange ? 'bg-champagne' : 'bg-inset'
                    }`}
                    style={{ height: `${Math.max(heightPct, heightPct > 0 ? 12 : 4)}%` }}
                  />
                )
              })}
            </div>

            {/* Dual range slider */}
            <div className="relative h-5">
              <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-inset" />
              <div
                className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-espresso"
                style={{ left: `${minPercent}%`, right: `${100 - maxPercent}%` }}
              />
              <input
                type="range"
                aria-label="Minimum price"
                min={priceBounds.min}
                max={priceBounds.max}
                step={safeStep}
                value={effectiveMin}
                onChange={(e) => {
                  const val = Math.min(Number(e.target.value), effectiveMax)
                  onFiltersChange({
                    ...filters,
                    priceMin: val <= priceBounds.min ? null : val,
                  })
                }}
                className="pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-espresso [&::-webkit-slider-thumb]:bg-panel [&::-webkit-slider-thumb]:shadow [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-espresso [&::-moz-range-thumb]:bg-panel"
              />
              <input
                type="range"
                aria-label="Maximum price"
                min={priceBounds.min}
                max={priceBounds.max}
                step={safeStep}
                value={effectiveMax}
                onChange={(e) => {
                  const val = Math.max(Number(e.target.value), effectiveMin)
                  onFiltersChange({
                    ...filters,
                    priceMax: val >= priceBounds.max ? null : val,
                  })
                }}
                className="pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-espresso [&::-webkit-slider-thumb]:bg-panel [&::-webkit-slider-thumb]:shadow [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-espresso [&::-moz-range-thumb]:bg-panel"
              />
            </div>

            {/* Min / Max numeric inputs */}
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <label className="sr-only">Min price in INR</label>
                <input
                  type="number"
                  min={priceBounds.min}
                  max={effectiveMax}
                  value={filters.priceMin ?? ''}
                  placeholder={`₹${priceBounds.min}`}
                  onChange={(e) => {
                    const raw = e.target.value
                    onFiltersChange({
                      ...filters,
                      priceMin: raw === '' ? null : Number(raw),
                    })
                  }}
                  className="w-full rounded-lg border border-line bg-canvas px-2 py-1.5 text-xs text-paper focus:border-honey focus:outline-none"
                />
              </div>
              <span className="text-[11px] font-medium text-muted">to</span>
              <div className="flex-1">
                <label className="sr-only">Max price in INR</label>
                <input
                  type="number"
                  min={effectiveMin}
                  max={priceBounds.max}
                  value={filters.priceMax ?? ''}
                  placeholder={`₹${priceBounds.max}`}
                  onChange={(e) => {
                    const raw = e.target.value
                    onFiltersChange({
                      ...filters,
                      priceMax: raw === '' ? null : Number(raw),
                    })
                  }}
                  className="w-full rounded-lg border border-line bg-canvas px-2 py-1.5 text-xs text-paper focus:border-honey focus:outline-none"
                />
              </div>
            </div>
          </div>
        </CollapsibleSection>
      )}
    </div>
  )

  return (
    <aside className="lg:sticky lg:top-24 lg:self-start" aria-label="Product filters">
      <div className="mb-3 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-panel px-4 py-2.5 text-xs font-bold text-espresso shadow-sm"
        >
          <SlidersHorizontal className="h-4 w-4" />
          {mobileOpen ? 'Hide Filters' : 'Filters'}
          {activeCount > 0 && (
            <span className="rounded-full bg-espresso px-2 py-0.5 text-[10px] font-bold text-cream">
              {activeCount}
            </span>
          )}
        </button>
      </div>
      <div className={`${mobileOpen ? 'block' : 'hidden'} lg:block`}>{panelBody}</div>
    </aside>
  )
}
