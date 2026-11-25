import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '../components/layout/AppLayout'
import { named } from '../components/layout/RouteBits'
import { policyRoutes, signedInRoutes } from '../AppRoutes'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/Layout'
import { ToastProvider } from '../components/ui/Toast'
import { SearchProvider } from '../state/SearchProvider'
import { LiveProvider, useLiveSession } from './LiveProvider'
import { LiveLayoutSlots } from './components/LiveLayoutSlots'
import { LandingPage, LiveLoading } from './pages/LandingPage'

const SignInPage = named(() => import('./pages/SignInPage'), 'SignInPage')
const ProfileSetupPage = named(() => import('./pages/OnboardingPages'), 'ProfileSetupPage')
const TeamSetupPage = named(() => import('./pages/OnboardingPages'), 'TeamSetupPage')
const PolicyUpdatePage = named(() => import('./pages/OnboardingPages'), 'PolicyUpdatePage')
const RegisterPage = named(() => import('../pages/RegisterPage'), 'RegisterPage')

function PhaseRoutes() {
  const live = useLiveSession()
  const phase = live?.phase ?? 'loading'
  const policies = policyRoutes()

  let routes
  if (phase === 'loading') routes = <Route path="*" element={<LiveLoading />} />
  else if (phase === 'error') {
    routes = <Route path="*" element={<EmptyState icon="refresh" title="TeamBridge could not load" body={live?.error ?? 'Please check your connection.'} action={<Button onClick={() => void live?.reload()}>Try again</Button>} />} />
  } else if (phase === 'signed-out') {
    routes = (
      <>
        <Route index element={<LandingPage />} />
        <Route path="signin" element={<SignInPage />} />
        {policies}
        <Route path="*" element={<Navigate to="/signin" replace />} />
      </>
    )
  } else if (phase === 'needs-profile') {
    routes = <>{policies}<Route path="*" element={<ProfileSetupPage />} /></>
  } else if (phase === 'needs-policies') {
    routes = <>{policies}<Route path="*" element={<PolicyUpdatePage />} /></>
  } else if (phase === 'needs-team') {
    routes = <>{policies}<Route path="register" element={<RegisterPage />} /><Route path="*" element={<TeamSetupPage />} /></>
  } else {
    routes = signedInRoutes()
  }
  return <Routes><Route element={<AppLayout />}>{routes}</Route></Routes>
}

export default function LiveApp() {
  return (
    <ToastProvider>
      <LiveProvider>
        <SearchProvider>
          <BrowserRouter>
            <LiveLayoutSlots>
              <PhaseRoutes />
            </LiveLayoutSlots>
          </BrowserRouter>
        </SearchProvider>
      </LiveProvider>
    </ToastProvider>
  )
}
