import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Navbar } from './components/Navbar'
import { AuthProvider } from './context/AuthContext'
import { AuthPage } from './pages/AuthPage'
import { DashboardPage } from './pages/DashboardPage'
import { HomePage } from './pages/HomePage'
import { HotDealsPage } from './pages/HotDealsPage'
import { IntegrationsPage } from './pages/IntegrationsPage'
import { MethodologyPage } from './pages/MethodologyPage'
import { ProductDetailPage } from './pages/ProductDetailPage'
import { SearchResultsPage } from './pages/SearchResultsPage'
import { SpendLensPage } from './pages/SpendLensPage'

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <Navbar />
          <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/deals" element={<HotDealsPage />} />
              <Route path="/search" element={<SearchResultsPage />} />
              <Route path="/products/:id" element={<ProductDetailPage />} />
              <Route path="/spend-lens" element={<SpendLensPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/integrations" element={<IntegrationsPage />} />
              <Route path="/methodology" element={<MethodologyPage />} />
              <Route path="/auth" element={<AuthPage />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
