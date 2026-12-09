import { Navigate, Route } from 'react-router-dom'
import { NotFound, PerAccount, named } from './components/layout/RouteBits'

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
const PartsBankPage = named(() => import('./pages/PartsBankPage'), 'PartsBankPage')
const OfferDetailPage = named(() => import('./pages/PartsOfferPages'), 'OfferDetailPage')
const ContributePage = named(() => import('./pages/PartsOfferPages'), 'ContributePage')
const NeedDetailPage = named(() => import('./pages/PartsNeedPages'), 'NeedDetailPage')
const NeedEditPage = named(() => import('./pages/PartsNeedPages'), 'NeedEditPage')
const StatementPage = named(() => import('./pages/PartsNeedPages'), 'StatementPage')
const LettersPage = named(() => import('./pages/LettersPage'), 'LettersPage')
const NewLetterPage = named(() => import('./pages/LetterRequestPage'), 'NewLetterPage')
const LetterDetailPage = named(() => import('./pages/LetterDetailPage'), 'LetterDetailPage')
const VerifyLetterPage = named(() => import('./pages/VerifyLetterPage'), 'VerifyLetterPage')

const PrivacyPage = named(() => import('./pages/policy/PrivacyPage'), 'PrivacyPage')
const ConductPage = named(() => import('./pages/policy/ConductPage'), 'ConductPage')
const SafetyPage = named(() => import('./pages/policy/SafetyPage'), 'SafetyPage')
const TermsPage = named(() => import('./pages/policy/TermsPage'), 'TermsPage')

/** Policy pages and letter verification, open to everyone including visitors who are not signed in. */
export function policyRoutes() {
  return [
    <Route key="privacy" path="privacy" element={<PrivacyPage />} />,
    <Route key="terms" path="terms" element={<TermsPage />} />,
    <Route key="conduct" path="code-of-conduct" element={<ConductPage />} />,
    <Route key="safety" path="safety" element={<SafetyPage />} />,
    <Route key="verify" path="verify" element={<VerifyLetterPage />} />,
    <Route key="verify-code" path="verify/:code" element={<VerifyLetterPage />} />,
  ]
}

/** Every page of a signed-in team, inside the shared layout. */
export function signedInRoutes() {
  return (
    <>
      <Route index element={<Navigate to="/dashboard" replace />} />
      <Route path="signin" element={<Navigate to="/dashboard" replace />} />
      <Route path="register" element={<RegisterPage />} />
      <Route path="dashboard" element={<PerAccount page={DashboardPage} />} />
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
      <Route path="collaborate/parts" element={<PerAccount page={PartsBankPage} />} />
      <Route path="collaborate/parts/contribute" element={<PerAccount page={ContributePage} />} />
      <Route path="collaborate/parts/offers/:id" element={<PerAccount page={OfferDetailPage} />} />
      <Route path="collaborate/parts/offers/:id/edit" element={<PerAccount page={ContributePage} />} />
      <Route path="collaborate/parts/needs/new" element={<PerAccount page={NeedEditPage} />} />
      <Route path="collaborate/parts/needs/:id" element={<PerAccount page={NeedDetailPage} />} />
      <Route path="collaborate/parts/needs/:id/edit" element={<PerAccount page={NeedEditPage} />} />
      <Route path="collaborate/parts/situation" element={<PerAccount page={StatementPage} />} />
      <Route path="collaborate/letters" element={<PerAccount page={LettersPage} />} />
      <Route path="collaborate/letters/new" element={<PerAccount page={NewLetterPage} />} />
      <Route path="collaborate/letters/:id" element={<PerAccount page={LetterDetailPage} />} />
      <Route path="learn" element={<PerAccount page={LearnPage} />} />
      <Route path="learn/journey" element={<PerAccount page={JourneyPage} />} />
      <Route path="learn/topics" element={<PerAccount page={WorkshopTopicsPage} />} />
      <Route path="learn/topics/new" element={<PerAccount page={CreateWorkshopTopicPage} />} />
      <Route path="learn/topics/:id" element={<PerAccount page={WorkshopTopicDetailPage} />} />
      <Route path="help" element={<PerAccount page={HelpBoardPage} />} />
      <Route path="help/:id" element={<HelpDetailPage />} />
      <Route path="workshops" element={<PerAccount page={EventsPage} />} />
      <Route path="events/:id" element={<EventDetailPage />} />
      <Route path="digest" element={<PerAccount page={DigestPage} />} />
      <Route path="preferences" element={<PerAccount page={PreferencesPage} />} />
      <Route path="settings" element={<PerAccount page={SettingsPage} />} />
      <Route path="organizer" element={<PerAccount page={OrganizerPage} />} />
      {policyRoutes()}
      <Route path="*" element={<NotFound />} />
    </>
  )
}
