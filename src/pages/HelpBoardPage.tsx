import { useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { HelpRequestCard } from '../components/help/HelpBits'
import { NewHelpRequestModal } from '../components/help/NewHelpRequestModal'
import { Button } from '../components/ui/Button'
import { ChipGroup, Tag } from '../components/ui/Chips'
import { Icon } from '../components/ui/Icon'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { RichText } from '../components/ui/RichText'
import { Tabs } from '../components/ui/Tabs'
import { CATEGORY_SKILLS, HELP_CATEGORIES, HELP_STATUSES, MODES, OFFICIAL_SOURCES, labelOf } from '../data/options'
import type { Option } from '../data/options'
import type { SearchIntent } from '../lib/nlSearch'
import { relativeTime } from '../lib/time'
import { useDemo } from '../state/DemoProvider'
import { blockedIds, findTeam, listFor } from '../state/selectors'
import type { HelpCategory, HelpStatus, MeetingMode } from '../types'

type StatusFilter = HelpStatus | 'all' | 'saved' | 'mine'

const STATUS_FILTERS: readonly Option<StatusFilter>[] = [
  { id: 'open', label: 'Open' },
  ...HELP_STATUSES.filter((s) => s.id !== 'open'),
  { id: 'all', label: 'All' },
  { id: 'saved', label: 'Saved' },
  { id: 'mine', label: 'My requests' },
]

function Solutions() {
  const { state } = useDemo()
  const solved = state.helpRequests.filter((r) => r.status === 'resolved' && r.solutionPublished && r.resolutionSummary && !blockedIds(state).includes(r.teamId))
  return (
    <div className="space-y-4">
      <Notice icon="info">Published solutions are short summaries that teams chose to share. They never include private messages or connection notes. They are <strong>community advice, not official rulings</strong>. For rules, use the official source for the right season: {OFFICIAL_SOURCES.map((s, i) => <span key={s.url}>{i > 0 && ' · '}<a href={s.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline">{s.label}</a></span>)}</Notice>
      {solved.length === 0 ? <EmptyState icon="book" title="No published solutions yet" body="When a team resolves a request and chooses to publish a summary, it appears here." /> : (
        <ul className="grid gap-4 md:grid-cols-2">
          {solved.map((r) => (
            <li key={r.id} className="rounded-2xl border border-line bg-card p-5 shadow-card">
              <div className="flex flex-wrap items-center gap-2"><Tag tone="ok"><Icon name="check" className="size-3" /> Solved</Tag><Tag>{labelOf(HELP_CATEGORIES, r.category)}</Tag>{r.season && <Tag tone="outline">Season {r.season}</Tag>}</div>
              <h3 className="mt-2 text-[17px] font-semibold"><Link to={`/help/${r.id}`} className="hover:text-accent">{r.title}</Link></h3>
              <RichText body={r.resolutionSummary ?? ''} className="mt-2 text-ink-soft" />
              <p className="mt-3 text-[13px] text-muted">Shared by {findTeam(state, r.teamId)?.name}{findTeam(state, r.teamId)?.kind === 'demo' ? ' (demo team)' : ''} · {relativeTime(r.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function categoriesFromIntent(intent: SearchIntent | undefined): HelpCategory[] {
  if (!intent || intent.target !== 'help') return []
  return (Object.keys(CATEGORY_SKILLS) as HelpCategory[]).filter((c) => CATEGORY_SKILLS[c].some((s) => intent.skills.includes(s)))
}

export function HelpBoardPage() {
  const { state, me } = useDemo()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const intent = (location.state as { intent?: SearchIntent } | null)?.intent
  const view = params.get('view') === 'solutions' ? 'solutions' : 'requests'
  const [query, setQuery] = useState('')
  const [categories, setCategories] = useState<HelpCategory[]>(() => categoriesFromIntent(intent))
  const [status, setStatus] = useState<StatusFilter>(intent?.target === 'help' ? 'open' : 'open')
  const [modes, setModes] = useState<MeetingMode[]>([])
  const [language, setLanguage] = useState(() => (intent?.target === 'help' ? intent.languages[0] ?? '' : ''))
  const [posting, setPosting] = useState(params.get('new') === '1')

  const saved = listFor(state.savedRequests, me.id)
  const blocked = blockedIds(state)
  const languages = useMemo(() => [...new Set(state.helpRequests.map((r) => r.language))].sort(), [state.helpRequests])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    return state.helpRequests
      .filter((r) => !blocked.includes(r.teamId))
      .filter((r) => (status === 'saved' ? saved.includes(r.id) : status === 'mine' ? r.teamId === me.id : status === 'all' || r.status === status))
      .filter((r) => categories.length === 0 || categories.includes(r.category))
      .filter((r) => modes.length === 0 || r.mode === 'either' || modes.includes(r.mode))
      .filter((r) => !language || r.language === language)
      .filter((r) => !q || `${r.title} ${r.description} ${r.context} ${r.actual ?? ''} ${r.environment ?? ''}`.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [state.helpRequests, blocked, status, saved, me.id, categories, modes, language, query])

  const clear = () => {
    setQuery('')
    setCategories([])
    setModes([])
    setLanguage('')
    setStatus('all')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Help Board"
        title="Ask a specific question. Offer a specific answer."
        description="Teams post concrete problems with what they expected, what happened and what they tried. Everything here is public. Replies are community advice, not official rulings."
        actions={<Button size="lg" onClick={() => setPosting(true)}><Icon name="plus" /> Post a request</Button>}
      />
      <div className="mt-6">
        <Tabs label="Help Board views" tabs={[{ id: 'requests', label: 'Requests' }, { id: 'solutions', label: 'Solved & shared' }]} value={view} onChange={(v) => setParams(v === 'solutions' ? { view: 'solutions' } : {}, { replace: true })} idPrefix="helpview" />
      </div>

      {view === 'solutions' ? <div className="mt-6"><Solutions /></div> : (
        <>
          {intent?.target === 'help' && <div className="mt-5"><Notice icon="sparkle" tone="accent">Filters came from your search “{intent.input}”. Change or clear them any time.</Notice></div>}
          <div className="mt-6 space-y-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <label className="relative flex-1">
                <span className="sr-only">Search help requests</span>
                <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search requests, e.g. odometry, slide, sponsor" className="h-10 w-full rounded-lg border border-line-strong bg-card pr-3 pl-9 text-[15px] focus:border-ink focus:outline-none" />
              </label>
              <div className="flex gap-2">
                <select aria-label="Filter by language" value={language} onChange={(e) => setLanguage(e.target.value)} className="h-10 rounded-lg border border-line-strong bg-card px-2 text-sm"><option value="">Any language</option>{languages.map((l) => <option key={l} value={l}>{l}</option>)}</select>
                <select aria-label="Filter by meeting format" value={modes[0] ?? ''} onChange={(e) => setModes(e.target.value ? [e.target.value as MeetingMode] : [])} className="h-10 rounded-lg border border-line-strong bg-card px-2 text-sm"><option value="">Remote or in person</option>{MODES.filter((m) => m.id !== 'either').map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
              </div>
            </div>
            <ChipGroup label="Status" hideLabel options={STATUS_FILTERS} value={[status]} single size="sm" onChange={([v]) => setStatus(v)} />
            <ChipGroup label="Category" hideLabel options={HELP_CATEGORIES} value={categories} size="sm" onChange={setCategories} />
          </div>

          <p className="mt-6 mb-3 text-sm text-muted" aria-live="polite">{results.length} {results.length === 1 ? 'request' : 'requests'}</p>
          {results.length === 0 ? (
            <EmptyState icon="message" title={status === 'mine' ? 'You have not posted any requests yet' : status === 'saved' ? 'No saved requests yet' : 'No requests match'} body={status === 'mine' ? 'Post a specific question and other teams can offer help.' : 'Try another status or clear filters.'} action={status === 'mine' ? <Button onClick={() => setPosting(true)}>Post a request</Button> : <Button variant="secondary" onClick={clear}>Clear filters</Button>} />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">{results.map((r) => <HelpRequestCard key={r.id} request={r} />)}</div>
          )}
        </>
      )}
      <NewHelpRequestModal open={posting} onClose={() => setPosting(false)} />
    </div>
  )
}
