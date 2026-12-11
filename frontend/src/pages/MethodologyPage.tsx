import {
  BarChart3,
  CheckCircle2,
  Clock3,
  Database,
  Search,
  ShoppingCart,
  Store,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'

export function MethodologyPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <div className="rounded-2xl border border-line bg-panel p-7 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-honey">How PriceLens works</p>
        <h1 className="mt-2 text-3xl font-extrabold text-paper">Simple, transparent shopping intelligence</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-copy">
          PriceLens does not guess prices or create made-up deals. It compares real listings, saves verified
          price observations, and shows clear guidance only when enough reliable information is available.
        </p>
      </div>

      <section className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
        <h2 className="text-lg font-bold text-paper">What happens when you search?</h2>
        <div className="mt-5 grid gap-3 md:grid-cols-4">
          {[
            { icon: Search, title: 'Search', text: 'Enter a product name or paste a store link.', tone: 'text-honey' },
            { icon: Database, title: 'Check catalog', text: 'Find matching products already recorded here.', tone: 'text-blue-300' },
            { icon: Store, title: 'Check stores', text: 'Request fresh prices from selected retailers.', tone: 'text-emerald-300' },
            { icon: ShoppingCart, title: 'Compare', text: 'View the lowest price and buying guidance.', tone: 'text-violet-300' },
          ].map(({ icon: Icon, title, text, tone }, index) => (
            <div key={title} className="relative rounded-xl border border-line bg-canvas p-4">
              {index < 3 && (
                <span className="absolute -right-[13px] top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-panel text-xs text-honey md:flex">
                  →
                </span>
              )}
              <div className="flex items-center justify-between">
                <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-panel ${tone}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="text-xs font-bold text-muted">0{index + 1}</span>
              </div>
              <h3 className="mt-3 font-bold text-paper">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-copy">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
          <span className="rounded-full bg-emerald-950 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
            Accurate matching
          </span>
          <h2 className="mt-4 text-lg font-bold text-paper">How we connect similar products</h2>
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-canvas p-3">
            <div className="min-w-0 flex-1 rounded-lg border border-line bg-panel px-3 py-2 text-xs font-semibold text-copy">
              iPhone 15 · 256 GB
            </div>
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            <div className="min-w-0 flex-1 rounded-lg border border-line bg-panel px-3 py-2 text-xs font-semibold text-copy">
              Apple iPhone 15 · 256GB
            </div>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-copy">
            We normalize names such as “iPhone 15 256 GB” and “Apple iPhone 15 256GB”, then compare brand,
            model, storage, RAM, color, pack size, and variant.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-copy">
            If important details conflict, we keep the products separate instead of showing a misleading
            comparison.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
          <span className="rounded-full bg-blue-950 px-2.5 py-1 text-[11px] font-bold text-blue-300">
            Price history
          </span>
          <h2 className="mt-4 text-lg font-bold text-paper">How charts are built</h2>
          <div className="mt-4 rounded-xl border border-line bg-canvas p-3">
            <div className="flex h-24 items-end justify-between gap-2 px-1">
              {[56, 48, 63, 44, 38, 47, 34].map((height, index) => (
                <div key={index} className="group flex h-full flex-1 items-end">
                  <div
                    className="w-full rounded-t-md bg-gradient-to-t from-blue-600 to-blue-300 transition group-hover:from-honey group-hover:to-amber-300"
                    style={{ height: `${height}%` }}
                    title={`Recorded price ${index + 1}`}
                  />
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-muted">
              <span>Older prices</span>
              <span>Today</span>
            </div>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-copy">
            Every verified price is saved as a timestamped observation with its store, availability, and source.
            Old observations are kept rather than deleted or replaced.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-copy">
            A price chart therefore shows real recorded prices over time. It does not invent missing days.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
          <span className="rounded-full bg-violet-950 px-2.5 py-1 text-[11px] font-bold text-violet-300">
            Price prediction
          </span>
          <h2 className="mt-4 text-lg font-bold text-paper">How our forecast is used</h2>
          <div className="mt-4 flex items-center justify-between rounded-xl border border-line bg-canvas p-4">
            <div className="text-center">
              <TrendingUp className="mx-auto h-7 w-7 text-emerald-400" />
              <span className="mt-1 block text-xs font-bold text-copy">Recent trend</span>
            </div>
            <div className="mx-3 h-px flex-1 bg-gradient-to-r from-emerald-500 via-honey to-violet-400" />
            <div className="text-center">
              <BarChart3 className="mx-auto h-7 w-7 text-violet-300" />
              <span className="mt-1 block text-xs font-bold text-copy">Possible move</span>
            </div>
            <div className="mx-3 h-px flex-1 bg-gradient-to-r from-violet-400 to-emerald-500" />
            <div className="text-center">
              <Clock3 className="mx-auto h-7 w-7 text-honey" />
              <span className="mt-1 block text-xs font-bold text-copy">Short term</span>
            </div>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-copy">
            When enough price history exists, PriceLens looks at recent prices and trends to estimate whether
            the price may rise or fall in the short term.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-copy">
            A forecast is an estimate, not a guarantee. If there is too little history or the estimate is
            unreliable, the app says “Not enough data” instead of guessing.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
          <span className="rounded-full bg-amber-950 px-2.5 py-1 text-[11px] font-bold text-amber-300">
            Buying guidance
          </span>
          <h2 className="mt-4 text-lg font-bold text-paper">What the labels mean</h2>
          <div className="mt-3 space-y-3 text-sm">
            <div className="rounded-xl border border-emerald-900/60 bg-emerald-950/30 p-3">
              <div className="flex items-center gap-2">
                <TrendingDown className="h-5 w-5 text-emerald-300" />
                <strong className="text-emerald-300">Buy Now</strong>
              </div>
              <p className="mt-1 pl-7 text-copy">The verified price is low compared with its usual history.</p>
            </div>
            <div className="rounded-xl border border-amber-900/60 bg-amber-950/30 p-3">
              <div className="flex items-center gap-2">
                <Clock3 className="h-5 w-5 text-amber-300" />
                <strong className="text-amber-300">Wait</strong>
              </div>
              <p className="mt-1 pl-7 text-copy">The price is high or may drop in the near term.</p>
            </div>
            <div className="rounded-xl border border-line bg-canvas p-3">
              <div className="flex items-center gap-2">
                <Database className="h-5 w-5 text-muted" />
                <strong className="text-paper">Not enough data</strong>
              </div>
              <p className="mt-1 pl-7 text-copy">Keep checking. PriceLens needs more verified observations before advising.</p>
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-line bg-panel p-6 shadow-sm">
        <h2 className="text-lg font-bold text-paper">Credits and data safety</h2>
        <div className="mt-3 grid gap-4 text-sm text-copy md:grid-cols-3">
          <div className="rounded-xl border border-line bg-canvas p-4">
            <Database className="h-6 w-6 text-honey" />
            <p className="mt-3"><strong className="text-paper">Saved searches cost less.</strong><br />Recent verified results are reused when available.</p>
          </div>
          <div className="rounded-xl border border-line bg-canvas p-4">
            <CheckCircle2 className="h-6 w-6 text-emerald-400" />
            <p className="mt-3"><strong className="text-paper">We never fabricate listings.</strong><br />Missing or unavailable stores are shown honestly.</p>
          </div>
          <div className="rounded-xl border border-line bg-canvas p-4">
            <Store className="h-6 w-6 text-blue-300" />
            <p className="mt-3"><strong className="text-paper">No location pin needed.</strong><br />Comparison logic is designed across India, not around one city.</p>
          </div>
        </div>
      </section>
    </div>
  )
}
