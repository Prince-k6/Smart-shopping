import { useLayoutEffect, useRef } from 'react'
import { BrowserRouter, Outlet, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import { IntroPage } from './intro/IntroPage'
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

function ShoppingLayout() {
  return <div className="app-shell"><Navbar /><main className="page-frame"><Outlet /></main></div>
}

function PageScroll() {
  const { pathname } = useLocation()
  const action = useNavigationType()
  const previous = useRef(pathname)
  useLayoutEffect(() => {
    if (previous.current !== pathname && action !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' })
    previous.current = pathname
  }, [pathname, action])
  return null
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <PageScroll />
        <Routes>
          <Route path="/" element={<IntroPage />} />
          <Route element={<ShoppingLayout />}>
            <Route path="/home" element={<HomePage />} />
            <Route path="/deals" element={<HotDealsPage />} />
            <Route path="/search" element={<SearchResultsPage />} />
            <Route path="/products/:id" element={<ProductDetailPage />} />
            <Route path="/spend-lens" element={<SpendLensPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/integrations" element={<IntegrationsPage />} />
            <Route path="/methodology" element={<MethodologyPage />} />
            <Route path="/auth" element={<AuthPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
