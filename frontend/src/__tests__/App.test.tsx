import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { StrictMode } from 'react'
import App from '../App'
import { ProductGrid } from '../components/ProductGrid'
import { AuthProvider } from '../context/AuthContext'
import { HomePage } from '../pages/HomePage'
import { SearchResultsPage } from '../pages/SearchResultsPage'
import { api } from '../services/api'

vi.mock('../services/api', () => ({
  api: {
    getIntegrations: vi.fn(),
    getCategories: vi.fn(),
    getProfile: vi.fn(),
    getAlerts: vi.fn(),
    searchProducts: vi.fn(),
    lookupUrl: vi.fn(),
  },
}))

function Destination() {
  const { pathname, search } = useLocation()
  return <output>{pathname}{search}</output>
}

function renderHomeSearch() {
  return render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="*" element={<Destination />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('PriceLens India Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.getCategories).mockResolvedValue([])
  })

  it('opens the intro first and links its four features and gallery images to the shopping routes', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    vi.stubGlobal('scrollTo', vi.fn())
    try {
      render(<App />)
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('PriceLensIndia')
      for (const [label, route] of Object.entries({
        'Hot Deals': '/deals', 'Compare Deals': '/search', 'Spend Lens': '/spend-lens', 'Watchlist': '/dashboard',
      })) {
        expect(screen.getByRole('link', { name: 'Open ' + label })).toHaveAttribute('href', route)
        expect(screen.getByRole('heading', { name: label }).closest('a')).toHaveAttribute('href', route)
      }
      expect(api.searchProducts).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('link', { name: 'Enter site' }))
      expect(await screen.findByPlaceholderText(/Search by product name/i)).toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
      window.history.replaceState(null, '', '/')
    }
  })

  it('shows catalog search on the shopping homepage and links to retailer status through APIs', async () => {
    window.history.replaceState(null, '', '/home')
    render(<App />)
    expect(screen.getByPlaceholderText(/Search by product name/i)).toBeInTheDocument()
    expect(await screen.findByText(/No tracked categories in the database yet/i)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Retailer connections' })).not.toBeInTheDocument()
    const nav = within(screen.getByRole('navigation', { name: 'Main navigation' }))
    expect(nav.getByRole('link', { name: 'APIs' })).toHaveAttribute('href', '/integrations')
    expect(nav.getByRole('link', { name: 'Hot Deals' })).toHaveAttribute('href', '/deals')
    expect(nav.getByRole('link', { name: 'Compare' })).toHaveAttribute('href', '/search')
    expect(nav.getByRole('link', { name: 'Spend Lens' })).toHaveAttribute('href', '/spend-lens')
    expect(nav.getByRole('link', { name: 'Watchlist' })).toHaveAttribute('href', '/dashboard')
    expect(screen.queryByRole('navigation', { name: 'Your shopping toolkit' })).not.toBeInTheDocument()
    expect(api.getIntegrations).not.toHaveBeenCalled()
  })

  it('links each product and heart separately and shows the correct price for searches and deals', () => {
    const common = {
      brand: null, category: 'Audio', variant: null, image_url: null, offer_count: 2, observation_count: 4,
    }
    render(
      <AuthProvider>
        <MemoryRouter>
          <ProductGrid items={[
            { ...common, id: 7, canonical_name: 'Studio headphones', model: null, attributes: {}, created_at: '',
              cheapest_retailer: 'amazon', lowest_current_price: 1499 },
            { ...common, product_id: 8, canonical_name: 'Studio earbuds', best_price: 599, best_retailer: 'flipkart',
              best_retailer_display: 'Flipkart', mrp: 999, discount_pct: 40, highest_store_price: 699,
              cross_store_savings: 100, retailers: ['flipkart', 'amazon'], deal_score: 68, verdict: 'Good price', product_url: '' },
          ]} />
        </MemoryRouter>
      </AuthProvider>
    )
    const [search, deal] = screen.getAllByRole('article')
    expect(within(search).getByText('₹1,499').closest('a')).toHaveAttribute('href', '/products/7')
    expect(within(deal).getByText('₹599').closest('a')).toHaveAttribute('href', '/products/8')
    expect(within(deal).getByText('Save ₹100')).toBeInTheDocument()
    expect(within(search).getByRole('link', { name: /Add to watchlist/ })).toHaveAttribute('href', '/products/7#watch-price')
    expect(within(deal).getByRole('link', { name: /Add to watchlist/ })).toHaveAttribute('href', '/products/8#watch-price')
  })

  it('lets shoppers submit a catalog-only search', async () => {
    renderHomeSearch()
    fireEvent.change(screen.getByLabelText('Product name or model'), { target: { value: ' Pixel 11 ' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Search Amazon/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Search Prices' }))
    expect(await screen.findByText('/search?q=Pixel%2011')).toBeInTheDocument()
  })

  it('switches collections without making a search', async () => {
    renderHomeSearch()
    fireEvent.click(screen.getByRole('button', { name: 'Next collection' }))
    expect(screen.getByRole('link', { name: 'Compare cameras' })).toHaveAttribute('href', '/search?q=camera&live=auto')
    fireEvent.click(screen.getByRole('checkbox', { name: /Search Amazon/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous collection' }))
    expect(screen.getByRole('link', { name: 'Compare headphones' })).toHaveAttribute('href', '/search?q=headphones')
    expect(api.searchProducts).not.toHaveBeenCalled()
    await screen.findByText(/No tracked categories/)
  })

  it('selects and clears stores independently and disables live fetch when none are selected', async () => {
    vi.mocked(api.searchProducts).mockResolvedValueOnce({
      query: 'audio', results: [], retailer_statuses: [], live_connector_errors: [], message: 'Local results',
    })
    render(
      <MemoryRouter initialEntries={['/search?q=audio']}><SearchResultsPage /></MemoryRouter>
    )
    await screen.findAllByText('Local results')
    const commerce = within(screen.getByRole('group', { name: 'E-Commerce' }))
    const quick = within(screen.getByRole('group', { name: 'Quick Commerce' }))
    fireEvent.click(quick.getByText('Select All'))
    expect(commerce.getByText('Amazon')).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(commerce.getByText('Select All'))
    expect(quick.getByText('Zepto')).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(quick.getByText('Clear All'))
    expect(commerce.getByText('Flipkart')).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(commerce.getByText('Clear All'))
    expect(screen.getByRole('button', { name: 'Live Fetch' })).toBeDisabled()
    expect(api.searchProducts).toHaveBeenCalledTimes(1)
  })

  it('checks the catalog before making one single-store request, and keeps typing local', async () => {
    const search = vi.mocked(api.searchProducts)
    const empty = { query: 'camera', results: [], retailer_statuses: [], live_connector_errors: [], message: 'Empty catalog' }
    search.mockResolvedValueOnce(empty)
      .mockResolvedValueOnce({ ...empty, message: 'Checked Amazon' })
      .mockResolvedValueOnce({ ...empty, message: 'Checked local edits' })
    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/search?q=camera&live=auto']}><SearchResultsPage /></MemoryRouter>
      </StrictMode>
    )
    expect((await screen.findAllByText('Checked Amazon')).length).toBeGreaterThan(0)
    expect(search.mock.calls.map(call => call[3]?.live)).toEqual([false, true])
    expect(search.mock.calls[1][3]?.platforms).toEqual(['amazon'])
    fireEvent.change(screen.getByPlaceholderText('Search products, brands, models...'), { target: { value: 'lens' } })
    expect((await screen.findAllByText('Checked local edits')).length).toBeGreaterThan(0)
    expect(search.mock.calls.map(call => call[3]?.live)).toEqual([false, true, false])
  })

  it('opens the product returned by the store URL lookup', async () => {
    const url = 'https://www.croma.com/sample/p/123'
    vi.mocked(api.lookupUrl).mockResolvedValue({
      retailer: 'croma', product_id: 42, listing_id: 1, observation_id: null,
      product_name: 'Camera', price: null, mrp: null, availability: 'unknown',
      product_url: url, source: 'test',
    })
    renderHomeSearch()
    fireEvent.click(screen.getByRole('button', { name: 'Paste store URL' }))
    expect(screen.getByRole('button', { name: 'Track & Compare' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Store product URL'), { target: { value: url } })
    fireEvent.click(screen.getByRole('button', { name: 'Track & Compare' }))
    expect(await screen.findByText('/products/42')).toBeInTheDocument()
    expect(api.lookupUrl).toHaveBeenCalledWith(url)
  })
})
