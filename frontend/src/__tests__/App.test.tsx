import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { api } from '../services/api'

vi.mock('../services/api', () => ({
  api: {
    getIntegrations: vi.fn(),
    getCategories: vi.fn(),
    getProfile: vi.fn(),
    getAlerts: vi.fn(),
    searchProducts: vi.fn(),
  },
}))

describe('PriceLens India Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.getIntegrations).mockResolvedValue([
      {
        retailer: 'amazon',
        display_name: 'Amazon India',
        platform_type: 'e-commerce',
        status: 'PENDING_APPROVAL',
        access_mechanism: 'Official Amazon Creators API',
        source_name: 'amazon_creators_api',
        required_credentials: ['AMAZON_CLIENT_ID'],
        reason: 'Awaiting Creators API credentials.',
        last_successful_sync: null,
        error_message: null,
      },
      {
        retailer: 'croma',
        display_name: 'Croma',
        platform_type: 'e-commerce',
        status: 'UNAVAILABLE',
        access_mechanism: 'No public API',
        source_name: 'unavailable',
        required_credentials: [],
        reason: 'No public catalog API.',
        last_successful_sync: null,
        error_message: null,
      },
    ])
    vi.mocked(api.getCategories).mockResolvedValue([])
  })

  it('renders home page hero and live integration statuses without hardcoded products', async () => {
    render(<App />)
    expect(screen.getByPlaceholderText(/Search by product name/i)).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByText('Amazon India')).toBeInTheDocument()
      expect(screen.getByText('Croma')).toBeInTheDocument()
      expect(screen.getByText(/No tracked categories in the database yet/i)).toBeInTheDocument()
    })
  })
})
