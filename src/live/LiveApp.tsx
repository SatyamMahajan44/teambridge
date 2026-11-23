import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '../components/layout/AppLayout'
import { GuideProvider } from '../components/layout/DemoGuide'
import { NotFound, PerAccount, named } from '../components/layout/RouteBits'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/Layout'
import { ToastProvider } from '../components/ui/Toast'
import { SearchProvider } from '../state/SearchProvider'
import { LiveProvider, useLiveSession } from './LiveProvider'
import { LiveLayoutSlots } from './components/LiveLayoutSlots'
import { LandingPage, LiveLoading, NotOpenYet } from './pages/LandingPage'

const DashboardPage = named(() => import('../pages/DashboardPage'), 'DashboardPage')
const FindTeamsPage = named(() => import('../pages/FindTeamsPage'), 'FindTeamsPage')
const HelpBoardPage = named(() => import('../pages/HelpBoardPage'), 'HelpBoardPage')
const HelpDetailPage = named(() => import('../pages/HelpDetailPage'), 'HelpDetailPage')
const MessagesPage = named(() => import('../pages/MessagesPage'), 'MessagesPage')
const OrganizerPage = named(() => import('../pages/OrganizerPage'), 'OrganizerPage')
const PreferencesPage = named(() => import('../pages/PreferencesPage'), 'PreferencesPage')
const RegisterPage = named(() => import('../pages/RegisterPage'), 'RegisterPage')
const SettingsPage = named(() => import('../pages/SettingsPage'), 'SettingsPage')
const TeamProfilePage = named(() => import('../pages/TeamProfilePage'), 'TeamProfilePage')
const PrivacyPage = named(() => import('../pages/policy/PrivacyPage'), 'PrivacyPage')
const ConductPage = named(() => import('../pages/policy/ConductPage'), 'ConductPage')
const SafetyPage = named(() => import('../pages/policy/SafetyPage'), 'SafetyPage')
const SignInPage = named(() => import('./pages/SignInPage'), 'SignInPage')
const ProfileSetupPage = named(() => import('./pages/OnboardingPages'), 'ProfileSetupPage')
const TeamSetupPage = named(() => import('./pages/OnboardingPages'), 'TeamSetupPage')

/** Features that are not part of the first live release. */
const NOT_OPEN = ['collaborate/*', 'learn/*', 'workshops', 'events/:id', 'digest']

function PhaseRoutes() {
  const live = useLiveSession()
  const phase = live?.phase ?? 'loading'
  const policies = [
    <Route key="privacy" path="privacy" element={<PrivacyPage />} />,
    <Route key="conduct" path="code-of-conduct" element={<ConductPage />} />,
    <Route key="safety" path="safety" element={<SafetyPage />} />,
  ]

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
  } else if (phase === 'needs-team') {
    routes = <>{policies}<Route path="register" element={<RegisterPage />} /><Route path="*" element={<TeamSetupPage />} /></>
  } else {
    routes = (
      <>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="signin" element={<Navigate to="/dashboard" replace />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="teams" element={<PerAccount page={FindTeamsPage} />} />
        <Route path="teams/:id" element={<TeamProfilePage />} />
        <Route path="messages" element={<PerAccount page={MessagesPage} />} />
        <Route path="messages/new/:teamId" element={<PerAccount page={MessagesPage} />} />
        <Route path="messages/:id" element={<PerAccount page={MessagesPage} />} />
        <Route path="help" element={<PerAccount page={HelpBoardPage} />} />
        <Route path="help/:id" element={<HelpDetailPage />} />
        <Route path="dashboard" element={<PerAccount page={DashboardPage} />} />
        <Route path="preferences" element={<PerAccount page={PreferencesPage} />} />
        <Route path="settings" element={<PerAccount page={SettingsPage} />} />
        <Route path="organizer" element={<PerAccount page={OrganizerPage} />} />
        {NOT_OPEN.map((p) => <Route key={p} path={p} element={<NotOpenYet />} />)}
        {policies}
        <Route path="*" element={<NotFound />} />
      </>
    )
  }
  return <Routes><Route element={<AppLayout />}>{routes}</Route></Routes>
}

export default function LiveApp() {
  return (
    <ToastProvider>
      <LiveProvider>
        <SearchProvider>
          <BrowserRouter>
            <GuideProvider>
              <LiveLayoutSlots>
                <PhaseRoutes />
              </LiveLayoutSlots>
            </GuideProvider>
          </BrowserRouter>
        </SearchProvider>
      </LiveProvider>
    </ToastProvider>
  )
}
