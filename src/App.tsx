import { Suspense, lazy } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
import { GuideProvider } from './components/layout/DemoGuide'
import { NotFound, PerAccount, named } from './components/layout/RouteBits'
import { ToastProvider } from './components/ui/Toast'
import { HomePage } from './pages/HomePage'
import { IS_LIVE } from './live/mode'
import { DemoProvider } from './state/DemoProvider'
import { SearchProvider } from './state/SearchProvider'


const DashboardPage = named(() => import('./pages/DashboardPage'), 'DashboardPage')
const DigestPage = named(() => import('./pages/DigestPage'), 'DigestPage')
const EventDetailPage = named(() => import('./pages/EventDetailPage'), 'EventDetailPage')
const EventsPage = named(() => import('./pages/EventsPage'), 'EventsPage')
const FindTeamsPage = named(() => import('./pages/FindTeamsPage'), 'FindTeamsPage')
const HelpBoardPage = named(() => import('./pages/HelpBoardPage'), 'HelpBoardPage')
const HelpDetailPage = named(() => import('./pages/HelpDetailPage'), 'HelpDetailPage')
const MessagesPage = named(() => import('./pages/MessagesPage'), 'MessagesPage')
const OrganizerPage = named(() => import('./pages/OrganizerPage'), 'OrganizerPage')
const PreferencesPage = named(() => import('./pages/PreferencesPage'), 'PreferencesPage')
const RegisterPage = named(() => import('./pages/RegisterPage'), 'RegisterPage')
const SettingsPage = named(() => import('./pages/SettingsPage'), 'SettingsPage')
const TeamProfilePage = named(() => import('./pages/TeamProfilePage'), 'TeamProfilePage')

const CollaboratePage = named(() => import('./pages/SeasonHubs'), 'CollaboratePage')
const LearnPage = named(() => import('./pages/SeasonHubs'), 'LearnPage')
const ReviewListPage = named(() => import('./pages/ReviewsPage'), 'ReviewListPage')
const EditReviewPage = named(() => import('./pages/ReviewsPage'), 'EditReviewPage')
const ReviewDetailPage = named(() => import('./pages/ReviewsPage'), 'ReviewDetailPage')
const CircleListPage = named(() => import('./pages/CirclesPage'), 'CircleListPage')
const CreateCirclePage = named(() => import('./pages/CirclesPage'), 'CreateCirclePage')
const CircleDetailPage = named(() => import('./pages/CirclesPage'), 'CircleDetailPage')
const JourneyPage = named(() => import('./pages/JourneyPage'), 'JourneyPage')
const WorkshopTopicsPage = named(() => import('./pages/WorkshopTopicsPage'), 'WorkshopTopicsPage')
const CreateWorkshopTopicPage = named(() => import('./pages/WorkshopTopicsPage'), 'CreateWorkshopTopicPage')
const WorkshopTopicDetailPage = named(() => import('./pages/WorkshopTopicsPage'), 'WorkshopTopicDetailPage')
const FollowupsPage = named(() => import('./pages/FollowupsPage'), 'FollowupsPage')
const EditFollowupPage = named(() => import('./pages/FollowupsPage'), 'EditFollowupPage')
const FollowupDetailPage = named(() => import('./pages/FollowupsPage'), 'FollowupDetailPage')
const PrivacyPage = named(() => import('./pages/policy/PrivacyPage'), 'PrivacyPage')
const ConductPage = named(() => import('./pages/policy/ConductPage'), 'ConductPage')
const SafetyPage = named(() => import('./pages/policy/SafetyPage'), 'SafetyPage')

const LiveApp = lazy(() => import('./live/LiveApp'))

export default function App() {
  if (IS_LIVE) return <Suspense fallback={null}><LiveApp /></Suspense>
  return <DemoApp />
}

function DemoApp() {
  return (
    <DemoProvider>
      <SearchProvider>
        <ToastProvider>
          <BrowserRouter>
            <GuideProvider>
              <Routes>
                <Route element={<AppLayout />}>
                  <Route index element={<HomePage />} />
                  <Route path="register" element={<RegisterPage />} />
                  <Route path="teams" element={<PerAccount page={FindTeamsPage} />} />
                  <Route path="teams/:id" element={<TeamProfilePage />} />
                  <Route path="messages" element={<PerAccount page={MessagesPage} />} />
                  <Route path="messages/new/:teamId" element={<PerAccount page={MessagesPage} />} />
                  <Route path="messages/:id" element={<PerAccount page={MessagesPage} />} />
                  <Route path="collaborate" element={<PerAccount page={CollaboratePage} />} />
                  <Route path="collaborate/reviews" element={<PerAccount page={ReviewListPage} />} />
                  <Route path="collaborate/reviews/new" element={<PerAccount page={EditReviewPage} />} />
                  <Route path="collaborate/reviews/:id" element={<PerAccount page={ReviewDetailPage} />} />
                  <Route path="collaborate/reviews/:id/edit" element={<PerAccount page={EditReviewPage} />} />
                  <Route path="collaborate/circles" element={<PerAccount page={CircleListPage} />} />
                  <Route path="collaborate/circles/new" element={<PerAccount page={CreateCirclePage} />} />
                  <Route path="collaborate/circles/:id" element={<PerAccount page={CircleDetailPage} />} />
                  <Route path="collaborate/follow-ups" element={<PerAccount page={FollowupsPage} />} />
                  <Route path="collaborate/follow-ups/new" element={<PerAccount page={EditFollowupPage} />} />
                  <Route path="collaborate/follow-ups/:id" element={<PerAccount page={FollowupDetailPage} />} />
                  <Route path="collaborate/follow-ups/:id/edit" element={<PerAccount page={EditFollowupPage} />} />
                  <Route path="learn" element={<PerAccount page={LearnPage} />} />
                  <Route path="learn/journey" element={<PerAccount page={JourneyPage} />} />
                  <Route path="learn/topics" element={<PerAccount page={WorkshopTopicsPage} />} />
                  <Route path="learn/topics/new" element={<PerAccount page={CreateWorkshopTopicPage} />} />
                  <Route path="learn/topics/:id" element={<PerAccount page={WorkshopTopicDetailPage} />} />
                  <Route path="help" element={<PerAccount page={HelpBoardPage} />} />
                  <Route path="help/:id" element={<HelpDetailPage />} />
                  <Route path="workshops" element={<PerAccount page={EventsPage} />} />
                  <Route path="events/:id" element={<EventDetailPage />} />
                  <Route path="dashboard" element={<PerAccount page={DashboardPage} />} />
                  <Route path="digest" element={<PerAccount page={DigestPage} />} />
                  <Route path="preferences" element={<PerAccount page={PreferencesPage} />} />
                  <Route path="settings" element={<PerAccount page={SettingsPage} />} />
                  <Route path="organizer" element={<PerAccount page={OrganizerPage} />} />
                  <Route path="privacy" element={<PrivacyPage />} />
                  <Route path="code-of-conduct" element={<ConductPage />} />
                  <Route path="safety" element={<SafetyPage />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
            </GuideProvider>
          </BrowserRouter>
        </ToastProvider>
      </SearchProvider>
    </DemoProvider>
  )
}
