import axios from 'axios'

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 15000,
})

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('pricelens_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export type IntegrationState = 'ACTIVE' | 'PENDING_APPROVAL' | 'UNAVAILABLE' | 'ERROR'

export interface IntegrationStatusInfo {
  retailer: string
  display_name: string
  platform_type: string
  status: IntegrationState
  access_mechanism: string
  source_name: string
  required_credentials: string[]
  reason: string
  last_successful_sync: string | null
  error_message: string | null
}

export interface UserOut {
  id: number
  name: string
  email: string
  created_at: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
  user: UserOut
}

export interface OfferItem {
  listing_id: number
  retailer: string
  retailer_display_name: string
  title: string
  product_url: string
  image_url: string | null
  price: number | null
  mrp: number | null
  discount_pct: number | null
  delivery_charge: number | null
  final_price: number | null
  availability: string
  location: string | null
  source: string
  last_checked_at: string
}

export interface ProductSummary {
  id: number
  canonical_name: string
  brand: string | null
  model: string | null
  variant: string | null
  category: string | null
  attributes: Record<string, unknown>
  lowest_current_price: number | null
  cheapest_retailer: string | null
  offer_count: number
  observation_count: number
  image_url: string | null
  created_at: string
}

export interface ProductDetail extends ProductSummary {
  offers: OfferItem[]
}

export interface OffersComparison {
  product_id: number
  canonical_name: string
  cheapest_offer: OfferItem | null
  other_offers: OfferItem[]
  price_spread: number | null
  available_retailers: string[]
  unavailable_retailers: IntegrationStatusInfo[]
  coverage_note: string
}

export interface SearchResponse {
  query: string
  results: ProductSummary[]
  retailer_statuses: IntegrationStatusInfo[]
  live_connector_errors: Array<{ retailer: string; status: string; error: string }>
  message: string
}

export interface HistoryPoint {
  observation_id: number
  listing_id: number
  retailer: string
  price: number
  mrp: number | null
  availability: string
  source: string
  collected_at: string
}

export interface ProductHistory {
  product_id: number
  days: number | null
  total_points: number
  retailers: string[]
  points: HistoryPoint[]
}

export interface ProductAnalytics {
  product_id: number
  observation_count: number
  lowest_price: number | null
  lowest_price_retailer: string | null
  lowest_price_at: string | null
  highest_price: number | null
  average_price: number | null
  avg_7d: number | null
  avg_30d: number | null
  avg_90d: number | null
  volatility_std: number | null
  volatility_pct: number | null
  recent_change_amount: number | null
  recent_change_pct: number | null
  data_sufficiency: string
  message: string
}

export interface ForecastOut {
  product_id: number
  status: string
  predicted_price: number | null
  horizon_days: number
  selected_model: string | null
  mae: number | null
  rmse: number | null
  baseline_mae: number | null
  baseline_rmse: number | null
  observations_used: number
  anomaly_count: number
  uncertainty_pct: number | null
  retrained: boolean
  model_evaluations: Array<{
    model_name: string
    mae: number
    rmse: number
    train_samples: number
    test_samples: number
  }>
  message: string
}

export interface RecommendationOut {
  product_id: number
  decision: 'BUY NOW' | 'WAIT' | 'INSUFFICIENT DATA'
  current_price: number | null
  predicted_price: number | null
  lowest_observed_price: number | null
  average_price: number | null
  observations_used: number
  model_name: string | null
  model_mae: number | null
  model_rmse: number | null
  uncertainty_pct: number | null
  explanation: string
}

export interface WatchlistItem {
  id: number
  product_id: number
  canonical_name: string
  brand: string | null
  target_price: number
  current_lowest_price: number | null
  cheapest_retailer: string | null
  target_met: boolean
  created_at: string
}

export interface AlertItem {
  id: number
  product_id: number
  product_name: string | null
  retailer: string
  triggered_price: number
  target_price: number
  message: string
  is_read: boolean
  created_at: string
}

export interface ObservationCreatePayload {
  retailer: string
  product_title: string
  brand?: string
  model?: string
  variant?: string
  category?: string
  price: number
  mrp?: number
  delivery_charge?: number
  availability: string
  location?: string
  product_url: string
  image_url?: string
}

export interface UrlLookupResponse {
  retailer: string
  product_id: number | null
  listing_id: number
  observation_id: number | null
  product_name: string
  price: number | null
  mrp: number | null
  availability: string
  product_url: string
  source: string
}

export const api = {
  health: () => apiClient.get<{ status: string }>('/health').then((r) => r.data),
  getIntegrations: () => apiClient.get<IntegrationStatusInfo[]>('/integrations').then((r) => r.data),
  getCredits: () =>
    apiClient.get<{ configured: boolean; credits: Record<string, unknown> | null; message?: string }>('/integrations/credits').then((r) => r.data),
  lookupUrl: (url: string, lat?: number, lon?: number, pincode?: string) =>
    apiClient
      .post<UrlLookupResponse>('/integrations/lookup-url', {
        url,
        ...(lat !== undefined ? { lat } : {}),
        ...(lon !== undefined ? { lon } : {}),
        ...(pincode ? { pincode } : {}),
      })
      .then((r) => r.data),
  getCategories: () =>
    apiClient.get<Array<{ category: string; product_count: number }>>('/categories').then((r) => r.data),
  searchProducts: (
    q: string,
    retailer?: string,
    category?: string,
    options?: { live?: boolean; lat?: number; lon?: number; pincode?: string }
  ) =>
    apiClient
      .get<SearchResponse>('/search', {
        // Live searches can take up to 25 seconds in the backend HTTP client.
        // Leave enough time for the backend to finish and return partial results.
        timeout: options?.live ? 35_000 : 15_000,
        params: {
          q,
          live: options?.live ?? false,
          ...(retailer ? { retailer } : {}),
          ...(category ? { category } : {}),
          ...(options?.lat !== undefined ? { lat: options.lat } : {}),
          ...(options?.lon !== undefined ? { lon: options.lon } : {}),
          ...(options?.pincode ? { pincode: options.pincode } : {}),
        },
      })
      .then((r) => r.data),
  getProductDetail: (id: number) => apiClient.get<ProductDetail>(`/products/${id}`).then((r) => r.data),
  getProductOffers: (id: number) =>
    apiClient.get<OffersComparison>(`/products/${id}/offers`).then((r) => r.data),
  getProductHistory: (id: number, days?: number) =>
    apiClient
      .get<ProductHistory>(`/products/${id}/history`, { params: days ? { days } : {} })
      .then((r) => r.data),
  getProductAnalytics: (id: number) =>
    apiClient.get<ProductAnalytics>(`/products/${id}/analytics`).then((r) => r.data),
  getProductPrediction: (id: number, retrain = false) =>
    apiClient
      .get<ForecastOut>(`/products/${id}/prediction`, { params: { retrain } })
      .then((r) => r.data),
  getProductRecommendation: (id: number) =>
    apiClient.get<RecommendationOut>(`/products/${id}/recommendation`).then((r) => r.data),
  submitObservation: (payload: ObservationCreatePayload) =>
    apiClient.post('/observations', payload).then((r) => r.data),
  importObservationsCsv: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return apiClient.post('/observations/import-csv', formData).then((r) => r.data)
  },
  register: (name: string, email: string, password: string) =>
    apiClient.post<TokenResponse>('/auth/register', { name, email, password }).then((r) => r.data),
  login: (email: string, password: string) =>
    apiClient.post<TokenResponse>('/auth/login', { email, password }).then((r) => r.data),
  getProfile: () => apiClient.get<UserOut>('/user/profile').then((r) => r.data),
  getWatchlist: () => apiClient.get<WatchlistItem[]>('/watchlist').then((r) => r.data),
  addToWatchlist: (product_id: number, target_price: number) =>
    apiClient.post<WatchlistItem>('/watchlist', { product_id, target_price }).then((r) => r.data),
  updateWatchlist: (id: number, target_price: number) =>
    apiClient.patch<WatchlistItem>(`/watchlist/${id}`, { target_price }).then((r) => r.data),
  removeFromWatchlist: (id: number) => apiClient.delete(`/watchlist/${id}`),
  getAlerts: (unreadOnly = false) =>
    apiClient.get<AlertItem[]>('/alerts', { params: { unread_only: unreadOnly } }).then((r) => r.data),
  markAlertRead: (id: number, isRead = true) =>
    apiClient.patch<AlertItem>(`/alerts/${id}/read`, null, { params: { is_read: isRead } }).then((r) => r.data),
}
