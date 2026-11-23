import { Link } from 'react-router-dom'
import { CAPACITY_UNITS, LEVELS, labelOf } from '../../data/options'
import { formatDateParts } from '../../lib/time'
import { isUpcomingEvent } from '../../lib/events'
import { useDemo } from '../../state/DemoProvider'
import { eventPlacesLeft, findTeam, registrationFor, savedEventIds } from '../../state/selectors'
import type { CommunityEvent } from '../../types'
import { Tag } from '../ui/Chips'
import { Icon } from '../ui/Icon'
import { EventTag } from '../ui/StatusTag'
import { ZonedTimes } from '../ui/Times'
import { Button } from '../ui/Button'
import { useToast } from '../ui/Toast'

export const durationLabel = (min: number): string => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}`)

export function ExternalBadge() {
  return <Tag tone="outline"><Icon name="external" className="size-3" /> External listing · not run by TeamBridge</Tag>
}

/** `bar` adds a fill meter; the text stays the accessible source of truth. */
export function CapacityText({ event, bar = false }: { readonly event: CommunityEvent; readonly bar?: boolean }) {
  const { state } = useDemo()
  if (event.kind === 'external') return <span className="text-sm text-muted">Places are managed by the organizer.</span>
  if (event.capacity <= 0) return <span className="text-sm text-muted">Capacity not set yet.</span>
  const left = eventPlacesLeft(state, event)
  const unit = labelOf(CAPACITY_UNITS, event.capacityUnit).toLowerCase()
  const full = left === 0
  const filled = Math.min(100, Math.max(0, Math.round(((event.capacity - left) / event.capacity) * 100)))
  const meter = bar && (
    <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-sand" aria-hidden="true">
      <span className={`block h-full rounded-full transition-[width] duration-500 ${full ? 'bg-danger' : filled >= 80 ? 'bg-warn' : 'bg-ok'}`} style={{ width: `${filled}%` }} />
    </span>
  )
  return (
    <span className="block text-sm text-muted">
      <span className={`font-semibold ${full ? 'text-danger' : 'text-ink'}`}>{full ? 'Full' : left}</span>{full ? ' · waitlist open' : ` of ${event.capacity} ${event.capacityUnit === 'people' ? 'places (people)' : 'places (teams)'} left`}
      <span className="sr-only"> counted in {unit}</span>
      {meter}
    </span>
  )
}

export function SaveEventButton({ eventId, size = 'sm' }: { readonly eventId: string; readonly size?: 'sm' | 'md' }) {
  const { state, dispatch } = useDemo()
  const notify = useToast()
  const saved = savedEventIds(state).includes(eventId)
  return (
    <Button variant="secondary" size={size} aria-pressed={saved} onClick={() => { dispatch({ type: 'toggleSavedEvent', eventId }); notify(saved ? 'Removed from saved events' : 'Event saved', saved ? undefined : 'Saved events appear in your dashboard. Saving does not register you.') }}>
      <Icon name="bookmark" className={`size-4 ${saved ? 'fill-current text-accent' : ''}`} /> {saved ? 'Saved' : 'Save'}
    </Button>
  )
}

export function EventCard({ event }: { readonly event: CommunityEvent }) {
  const { state, me } = useDemo()
  const host = event.hostTeamId ? findTeam(state, event.hostTeamId) : undefined
  const reg = registrationFor(state, event.id)
  const date = formatDateParts(event.startsAt, me.timeZone)
  const rescheduled = event.changes.filter((c) => c.type === 'rescheduled').at(-1)
  const cancelled = event.status === 'cancelled'
  return (
    <article className={`relative flex flex-col gap-5 rounded-2xl border bg-card p-5 shadow-card transition-shadow hover:shadow-lift sm:flex-row ${cancelled ? 'border-line opacity-80' : 'border-line'}`}>
      <div className="flex shrink-0 flex-row items-center gap-3 sm:w-20 sm:flex-col sm:gap-0 sm:rounded-xl sm:bg-paper sm:py-3">
        <span className="text-[12px] font-semibold tracking-wide text-accent uppercase">{date.month}</span>
        <span className="font-display text-3xl leading-none font-bold">{date.day}</span>
        <span className="text-[12px] text-muted">{date.weekday}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap gap-1.5">
          {event.kind === 'external' ? <ExternalBadge /> : <Tag tone="accent">Hosted by a team</Tag>}
          {event.status !== 'approved' && <EventTag status={event.status} />}
          {rescheduled && !cancelled && <Tag tone="warn">Rescheduled</Tag>}
          <Tag tone={event.difficulty === 'beginner' ? 'ok' : event.difficulty === 'advanced' ? 'warn' : 'neutral'}>{labelOf(LEVELS, event.difficulty)}</Tag>
          <Tag tone="outline"><Icon name="globe" className="size-3" /> {event.language}</Tag>
          <Tag tone="outline">{event.format === 'online' ? 'Online' : 'In person'}</Tag>
          <Tag tone="outline"><Icon name="clock" className="size-3" /> {durationLabel(event.durationMinutes)}</Tag>
          {reg && <Tag tone={reg.status === 'going' ? 'ok' : 'warn'}>{reg.status === 'going' ? 'You are registered' : 'You are on the waitlist'}</Tag>}
        </div>
        <h3 className="mt-2.5 text-lg font-semibold">
          <Link to={`/events/${event.id}`} className="after:absolute after:inset-0 after:rounded-2xl hover:text-accent">{event.topic}</Link>
        </h3>
        <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{event.description}</p>
        <div className="mt-3 space-y-1.5">
          <ZonedTimes startsAt={event.startsAt} minutes={event.durationMinutes} viewerZone={me.timeZone} otherZone={event.timeZone} otherLabel="Host time" />
          <p className="text-sm text-muted">
            {event.kind === 'external' ? <>Organized by {event.external?.organizer}</> : <>Hosted by {host ? host.name : 'a team'}{host?.kind === 'demo' && ' (demo team)'}</>}
            {event.locationNote && <> · <Icon name="pin" className="inline size-3.5 align-[-2px]" /> {event.locationNote}</>}
          </p>
        </div>
      </div>
      <div className="relative z-10 flex shrink-0 flex-row items-center justify-between gap-3 border-t border-line pt-4 sm:w-44 sm:flex-col sm:items-stretch sm:justify-start sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
        <CapacityText event={event} />
        <SaveEventButton eventId={event.id} />
      </div>
    </article>
  )
}

/** Compact row for dashboards. */
export function EventRow({ event }: { readonly event: CommunityEvent }) {
  const { state, me } = useDemo()
  const reg = registrationFor(state, event.id)
  const hosting = event.hostTeamId === me.id
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-card px-4 py-3">
      <Icon name="calendar" className="size-5 text-accent" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          <Link to={`/events/${event.id}`} className="hover:text-accent">{event.topic}</Link>
          <span className="text-[13px] font-normal text-muted"> · {hosting ? 'You are hosting' : event.kind === 'external' ? 'External listing' : `hosted by ${event.hostTeamId ? findTeam(state, event.hostTeamId)?.name : 'a team'}`}</span>
        </p>
        <ZonedTimes startsAt={event.startsAt} minutes={event.durationMinutes} viewerZone={me.timeZone} otherZone={event.timeZone} otherLabel="Host time" />
        <div className="mt-1 flex flex-wrap gap-1.5">
          {event.status !== 'approved' && <EventTag status={event.status} />}
          {event.changes.some((c) => c.type === 'rescheduled') && event.status === 'approved' && <Tag tone="warn">Rescheduled</Tag>}
          {reg?.status === 'waitlist' && <Tag tone="warn">Waitlist</Tag>}
          {!isUpcomingEvent(event) && <Tag>Past</Tag>}
        </div>
      </div>
      <Link to={`/events/${event.id}`} className="text-sm font-medium text-accent hover:underline">Open</Link>
    </li>
  )
}
