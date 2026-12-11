import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { StrictMode } from 'react'
import App from '../App'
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
    expect(screen.getByRole('link', { name: 'APIs' })).toHaveAttribute('href', '/integrations')
    expect(api.getIntegrations).not.toHaveBeenCalled()
  })

  it('lets shoppers submit a catalog-only search', async () => {
    renderHomeSearch()
    fireEvent.change(screen.getByLabelText('Product name or model'), { target: { value: ' Pixel 11 ' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Search Amazon/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Search Prices' }))
    expect(await screen.findByText('/search?q=Pixel%2011')).toBeInTheDocument()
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
