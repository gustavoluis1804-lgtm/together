import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { AppProvider, Toaster, useApp } from './contexts/AppContext'
import Layout, { Logo } from './components/Layout'
import AuthPage from './pages/AuthPage'
import OnboardingPage from './pages/OnboardingPage'
import DashboardPage from './pages/DashboardPage'
import CalendarPage from './pages/CalendarPage'
import TripsPage from './pages/TripsPage'
import TripDetailPage from './pages/TripDetailPage'
import OutingsPage from './pages/OutingsPage'
import OutingDetailPage from './pages/OutingDetailPage'
import FinancePage from './pages/FinancePage'
import PlacesPage from './pages/PlacesPage'
import WeatherPage from './pages/WeatherPage'
import WishlistPage from './pages/WishlistPage'
import SpecialDatesPage from './pages/SpecialDatesPage'
import SurprisesPage from './pages/SurprisesPage'
import MemoriesPage from './pages/MemoriesPage'
import NotificationsPage from './pages/NotificationsPage'
import SettingsPage from './pages/SettingsPage'

function Splash() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bg">
      <div className="animate-pulse">
        <Logo compact />
      </div>
      <p className="text-sm font-medium text-mut">Preparando o espaço de vocês…</p>
    </div>
  )
}

/** Exige login; quando já logado, manda para o destino certo. */
function AuthGate({ children }: { children: ReactNode }) {
  const { user, couple, authLoading } = useApp()
  const location = useLocation()
  if (authLoading) return <Splash />
  if (user) {
    // Preserva ?convite=CODIGO para o onboarding pré-preencher o aceite.
    const target = couple ? '/' : `/bem-vindo${location.search}`
    return <Navigate to={target} replace />
  }
  return <>{children}</>
}

function AuthRequired({ children }: { children: ReactNode }) {
  const { user, authLoading } = useApp()
  if (authLoading) return <Splash />
  if (!user) return <Navigate to="/entrar" replace />
  return <>{children}</>
}

/** Exige login + espaço compartilhado (a maior parte do app). */
function CoupleGate({ children }: { children: ReactNode }) {
  const { couple, authLoading } = useApp()
  if (authLoading) return <Splash />
  if (!couple) return <Navigate to="/bem-vindo" replace />
  return <>{children}</>
}

function OnboardingGate({ children }: { children: ReactNode }) {
  const { user, couple, authLoading } = useApp()
  if (authLoading) return <Splash />
  if (!user) return <Navigate to="/entrar" replace />
  if (couple) return <Navigate to="/" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/entrar" element={<AuthGate><AuthPage /></AuthGate>} />
          <Route
            path="/bem-vindo"
            element={<OnboardingGate><OnboardingPage /></OnboardingGate>}
          />
          <Route
            element={
              <AuthRequired>
                <CoupleGate>
                  <Layout />
                </CoupleGate>
              </AuthRequired>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="calendario" element={<CalendarPage />} />
            <Route path="viagens" element={<TripsPage />} />
            <Route path="viagens/:id" element={<TripDetailPage />} />
            <Route path="passeios" element={<OutingsPage />} />
            <Route path="passeios/:id" element={<OutingDetailPage />} />
            <Route path="financas" element={<FinancePage />} />
            <Route path="destinos" element={<PlacesPage />} />
            <Route path="clima" element={<WeatherPage />} />
            <Route path="desejos" element={<WishlistPage />} />
            <Route path="datas-especiais" element={<SpecialDatesPage />} />
            <Route path="surpresas" element={<SurprisesPage />} />
            <Route path="memorias" element={<MemoriesPage />} />
            <Route path="notificacoes" element={<NotificationsPage />} />
            <Route path="configuracoes" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toaster />
      </BrowserRouter>
    </AppProvider>
  )
}
