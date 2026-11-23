import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { EventCard } from '../components/events/EventBits'
import { NewEventModal } from '../components/events/EventForms'
import { Button, ButtonLink } from '../components/ui/Button'
import { ChipGroup, Tag } from '../components/ui/Chips'
import { Checkbox, SelectField } from '../components/ui/Field'
import { Icon } from '../components/ui/Icon'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { LEVELS, SKILLS } from '../data/options'
import { activeEventFilterCount, applyEventFilters, EMPTY_EVENT_FILTERS } from '../lib/eventFilters'
import type { EventFilters } from '../lib/eventFilters'
import { isUpcomingEvent } from '../lib/events'
import type { SearchIntent } from '../lib/nlSearch'
import { addDaysToDate, dateInputValue } from '../lib/time'
import { useDemo } from '../state/DemoProvider'
import { visibleEvents } from '../state/selectors'

const FORMATS = [{ id: 'online', label: 'Online' }, { id: 'in-person', label: 'In person' }] as const

function fromIntent(intent: SearchIntent | undefined, tz: string): EventFilters {
  if (!intent || intent.target !== 'workshops') return EMPTY_EVENT_FILTERS
  return {
    ...EMPTY_EVENT_FILTERS,
    topics: intent.skills,
    language: intent.languages[0] ?? '',
    difficulty: intent.difficulty ? [intent.difficulty] : [],
    from: intent.when ? dateInputValue(new Date(intent.when.from), tz) : '',
    to: intent.when ? addDaysToDate(dateInputValue(new Date(intent.when.to), tz), -1) : '',
    formats: intent.modes.includes('in-person') ? ['in-person'] : intent.modes.includes('remote') ? ['online'] : [],
  }
}

export function EventsPage() {
  const { state, me } = useDemo()
  const location = useLocation()
  const intent = (location.state as { intent?: SearchIntent } | null)?.intent
  const [filters, setFilters] = useState<EventFilters>(() => fromIntent(intent, me.timeZone))
  const [creating, setCreating] = useState<'hosted' | 'external' | null>(null)
  const [showPast, setShowPast] = useState(false)
  const set = <K extends keyof EventFilters>(k: K, v: EventFilters[K]) => setFilters((f) => ({ ...f, [k]: v }))

  const all = useMemo(() => visibleEvents(state), [state])
  const languages = useMemo(() => [...new Set(all.flatMap((e) => e.language.split(/\s*&\s*|,\s*/)))].sort(), [all])
  const now = useMemo(() => new Date(), [])
  const results = useMemo(
    () => applyEventFilters(all, filters, { team: me, registrations: state.registrations }).filter((e) => showPast || isUpcomingEvent(e, now)).sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [all, filters, me, state.registrations, showPast, now],
  )
  const mine = all.filter((e) => (e.hostTeamId === me.id || e.external?.submittedByTeamId === me.id) && (e.status === 'pending-review' || e.status === 'changes-requested' || e.status === 'declined'))
  const count = activeEventFilterCount(filters)

  return (
    <div>
      <PageHeader
        eyebrow="Workshops & events"
        title="Learn alongside other teams"
        description={`Times are shown in your team’s time zone (${me.timeZone.replace(/_/g, ' ')}) first, then the host’s. Workshops are proposed by teams and approved by an organizer. External listings are run by other organizers and only linked here.`}
        actions={<><ButtonLink variant="secondary" to="/learn/topics">Workshop topic requests</ButtonLink><Button variant="secondary" size="lg" onClick={() => setCreating('external')}><Icon name="external" /> List an external event</Button><Button size="lg" onClick={() => setCreating('hosted')}><Icon name="plus" /> Host a workshop</Button></>}
      />

      {intent?.target === 'workshops' && (
        <div className="mt-5"><Notice icon="sparkle" tone="accent">Filters below came from your search “{intent.input}”. Change or clear them; your saved defaults are unchanged.</Notice></div>
      )}

      {mine.length > 0 && (
        <section className="mt-6" aria-labelledby="mine-h">
          <h2 id="mine-h" className="mb-2 text-[15px] font-semibold">Your submissions</h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {mine.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card px-4 py-3 text-sm">
                <span className="min-w-0 flex-1 font-medium">{e.topic}</span>
                <Tag tone={e.status === 'declined' ? 'neutral' : 'warn'}>{e.status === 'pending-review' ? 'Awaiting organizer review' : e.status === 'changes-requested' ? 'Changes requested' : 'Declined'}</Tag>
                <a href={`/events/${e.id}`} className="font-medium text-accent hover:underline">Open</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6 rounded-2xl border border-line bg-card p-4 shadow-card" aria-label="Filters">
        <div className="mb-3 flex items-center justify-between"><p className="flex items-center gap-2 font-semibold"><Icon name="filter" className="size-4" /> Filters {count > 0 && <span className="rounded-full bg-sand px-2 text-[12px]">{count}</span>}</p>{count > 0 && <button type="button" onClick={() => setFilters(EMPTY_EVENT_FILTERS)} className="text-sm font-medium text-accent hover:text-accent-strong">Clear all</button>}</div>
        <div className="grid gap-5 lg:grid-cols-2">
          <ChipGroup label="Topic" options={SKILLS} value={[...filters.topics]} onChange={(v) => set('topics', v)} size="sm" />
          <div className="space-y-4">
            <ChipGroup label="Difficulty" options={LEVELS} value={[...filters.difficulty]} onChange={(v) => set('difficulty', v)} size="sm" />
            <ChipGroup label="Format" options={FORMATS} value={[...filters.formats]} onChange={(v) => set('formats', v)} size="sm" />
          </div>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField label="Language" value={filters.language} onChange={(e) => set('language', e.target.value)}><option value="">Any language</option>{languages.map((l) => <option key={l} value={l}>{l}</option>)}</SelectField>
          <label className="block text-sm font-medium">From<input type="date" value={filters.from} onChange={(e) => set('from', e.target.value)} className="mt-1.5 block h-10 w-full rounded-lg border border-line-strong bg-card px-3 text-[15px] font-normal" /></label>
          <label className="block text-sm font-medium">To<input type="date" value={filters.to} onChange={(e) => set('to', e.target.value)} className="mt-1.5 block h-10 w-full rounded-lg border border-line-strong bg-card px-3 text-[15px] font-normal" /></label>
          <SelectField label="Listing type" value={filters.kind} onChange={(e) => set('kind', e.target.value as EventFilters['kind'])}><option value="all">Workshops and external listings</option><option value="hosted">Team-hosted workshops</option><option value="external">External listings</option></SelectField>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Checkbox checked={filters.fitsMySchedule} onChange={(v) => set('fitsMySchedule', v)} label="Fits my team’s availability" description="Inside your listed weekly windows, in your time zone." />
          <Checkbox checked={filters.placesAvailable} onChange={(v) => set('placesAvailable', v)} label="Places available" description="Hide workshops that are full." />
          <Checkbox checked={showPast} onChange={setShowPast} label="Include past events" />
        </div>
      </section>

      <p className="mt-6 mb-3 text-sm text-muted" aria-live="polite">{results.length} {results.length === 1 ? 'event' : 'events'}</p>
      <div className="space-y-4">
        {results.length === 0 ? (
          <EmptyState icon="calendar" title="No events match" body="Nothing in the demonstration records fits all of these filters. Clear a filter, or host a workshop yourself." action={<div className="flex flex-wrap justify-center gap-2"><Button variant="secondary" onClick={() => setFilters(EMPTY_EVENT_FILTERS)}>Clear filters</Button><Button onClick={() => setCreating('hosted')}>Host a workshop</Button></div>} />
        ) : results.map((e) => <EventCard key={e.id} event={e} />)}
      </div>
      <p className="mt-6 text-[13px] text-muted">All events, hosts and attendance numbers are fictional. RSVPs are stored in this browser only. External listings are attributed to their original organizers and do not imply a partnership.</p>
      <NewEventModal open={creating !== null} initialKind={creating ?? 'hosted'} onClose={() => setCreating(null)} />
    </div>
  )
}
