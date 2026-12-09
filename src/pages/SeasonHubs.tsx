import { Link, useSearchParams } from 'react-router-dom'
import { SummaryCard } from '../components/season/Shared'
import { ButtonLink } from '../components/ui/Button'
import { TextField } from '../components/ui/Field'
import { Icon } from '../components/ui/Icon'
import type { IconName } from '../components/ui/Icon'
import { EmptyState, PageHeader } from '../components/ui/Layout'
import { useAppState } from '../state/AppState'
import { isAvailable, lettersFor, partsRegionFor } from '../state/community/selectors'
import type { AppState } from '../types'
import { canSeeReview, circleHref, journeyProgress, matchesWords, publicReview, REVIEW_CATEGORIES, reviewHref, topicHref } from '../state/season/selectors'

interface HubItem {
  readonly title: string
  readonly body: string
  readonly href: string
  readonly icon: IconName
}

const COLLABORATE: readonly HubItem[] = [
  { title: 'Design Reviews', body: 'Get structured feedback on an approach, then share what you tested.', href: '/collaborate/reviews', icon: 'edit' },
  { title: 'Build Circles', body: 'Work with a small group of teams across recurring meetings and shared actions.', href: '/collaborate/circles', icon: 'users' },
  { title: 'Help Board', body: 'Ask a specific question or help another team troubleshoot.', href: '/help', icon: 'message' },
  { title: 'We tried your idea', body: 'See what teams adapted, tested and learned.', href: '/collaborate/follow-ups', icon: 'refresh' },
  { title: 'Parts Bank', body: 'Give spare FTC parts to teams that need them, or ask for parts your team needs.', href: '/collaborate/parts', icon: 'inbox' },
  { title: 'Acknowledgement letters', body: 'Ask a team you helped for a signed letter for your portfolio and judging interviews.', href: '/collaborate/letters', icon: 'mail' },
]

const LEARN: readonly HubItem[] = [
  { title: 'Team Journey', body: 'Choose your next milestone, track blockers and find relevant help.', href: '/learn/journey', icon: 'compass' },
  { title: 'Workshops & events', body: 'Browse scheduled sessions and register your team.', href: '/workshops', icon: 'calendar' },
  { title: 'Workshop topic requests', body: 'Request a topic, express interest or propose a workshop.', href: '/learn/topics', icon: 'book' },
]

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function lettersMeta(state: AppState, team: string): string {
  const { asked, toSign } = lettersFor(state, team)
  const waiting = toSign.filter((l) => l.status === 'requested').length
  const signed = asked.filter((l) => l.status === 'signed').length + toSign.filter((l) => l.status === 'signed').length
  return waiting > 0 ? `${waiting} to review` : `${signed} signed`
}

export function CollaboratePage() {
  const [params, setParams] = useSearchParams()
  const { state, me } = useAppState()
  const query = params.get('q') ?? ''
  const search = query.trim()
  const reviews = state.season.reviews.filter((r) => canSeeReview(r, state.organizerActive ? '' : me.id) && (publicReview(r) || r.visibility === 'private' || r.teamId === me.id)
    && matchesWords(search, [r.title, r.question, r.goal, REVIEW_CATEGORIES[r.category], r.language]))
  const circles = state.season.circles.filter((c) => !c.archived && matchesWords(search, [c.name, c.purpose, c.topics, c.type, c.region, ...c.languages]))
  const topics = state.season.topics.filter((t) => matchesWords(search, [t.title, t.goal, t.difficulty, ...t.languages]))
  const meta: Record<string, string> = {
    '/collaborate/reviews': plural(state.season.reviews.filter(publicReview).length, 'public review', 'public reviews'),
    '/collaborate/circles': plural(state.season.circles.filter((c) => !c.archived).length, 'active circle', 'active circles'),
    '/help': plural(state.helpRequests.filter((h) => h.status === 'open').length, 'open request', 'open requests'),
    '/collaborate/follow-ups': plural(state.season.followups.filter((f) => f.published).length, 'published', 'published'),
    '/collaborate/parts': partsRegionFor(state, me) ? plural(state.community.offers.filter(isAvailable).length, 'listing', 'listings') : 'UAE teams',
    '/collaborate/letters': lettersMeta(state, me.id),
  }
  return <div className="space-y-8">
    <PageHeader eyebrow="Season collaboration" title="Collaborate" description="Find teams working through similar design decisions and build challenges." actions={<ButtonLink to="/collaborate/reviews">Browse design reviews</ButtonLink>} />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{COLLABORATE.map((item) => <SummaryCard key={item.href} {...item} meta={meta[item.href]} action="Browse">{item.body}</SummaryCard>)}</div>
    <section id="community-search" className="scroll-mt-24 space-y-4 rounded-2xl border border-line bg-sand/50 p-5 sm:p-6" aria-label="Search community records">
      <div className="max-w-xl"><TextField label="Search collaboration and workshop topics" value={query} placeholder="Try autonomous, intake or beginner" hint="Matches words across visible local records. Your team defaults stay in Preferences."
        onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })} /></div>
      {search && (reviews.length + circles.length + topics.length === 0 ? <EmptyState title="No matching records" body="Try a different skill, language or topic." /> :
        <ul className="space-y-2">{[
          ...reviews.map((r) => ({ to: reviewHref(r.id), title: r.title, kind: r.visibility === 'private' ? 'Private design review' : 'Design review' })),
          ...circles.map((c) => ({ to: circleHref(c.id), title: c.name, kind: 'Build Circle' })),
          ...topics.map((t) => ({ to: topicHref(t.id), title: t.title, kind: 'Workshop request' })),
        ].map((r) => <li key={r.to}><Link to={r.to} className="group flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-line bg-card px-4 py-3 transition-colors hover:border-accent-line hover:bg-accent-soft/40">
          <span className="font-medium text-ink group-hover:text-accent-strong">{r.title}</span>
          <span className="inline-flex items-center gap-1.5 text-sm text-muted">{r.kind}<Icon name="arrowRight" className="size-3.5" /></span>
        </Link></li>)}</ul>)}
    </section>
  </div>
}

export function LearnPage() {
  const { state, me } = useAppState()
  const journey = state.season.journeys.find((j) => j.teamId === me.id)
  const progress = journey ? journeyProgress(journey) : undefined
  const now = Date.now()
  const meta: Record<string, string> = {
    '/learn/journey': progress ? `${progress.completed} of ${progress.selected} done` : 'Not started',
    '/workshops': plural(state.events.filter((e) => e.status === 'approved' && Date.parse(e.startsAt) > now).length, 'upcoming', 'upcoming'),
    '/learn/topics': plural(state.season.topics.length, 'request', 'requests'),
  }
  return <div className="space-y-8">
    <PageHeader eyebrow="Season learning" title="Learn" description="Find a next step, work through it with your team or learn with other teams." actions={<ButtonLink to="/learn/journey">Open your journey</ButtonLink>} />
    <div className="grid gap-4 md:grid-cols-3">{LEARN.map((item) => <SummaryCard key={item.href} {...item} meta={meta[item.href]} title={item.href === '/learn/journey' && me.experience === 'rookie' ? 'Rookie Journey Companion' : item.title} action="Open">{item.body}</SummaryCard>)}</div>
  </div>
}
