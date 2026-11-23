import { topicHref } from '../state/season/selectors'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CapacityText, ExternalBadge, SaveEventButton, durationLabel } from '../components/events/EventBits'
import { CancelEventModal, RescheduleModal, ResubmitModal } from '../components/events/EventForms'
import { TeamMonogram } from '../components/layout/AccountSwitcher'
import { ReportModal } from '../components/teams/ReportModal'
import { locationLabel } from '../components/teams/TeamBits'
import { Button, ButtonLink } from '../components/ui/Button'
import { Tag } from '../components/ui/Chips'
import { TextField } from '../components/ui/Field'
import { Icon } from '../components/ui/Icon'
import { Card, EmptyState, Notice } from '../components/ui/Layout'
import { EventTag } from '../components/ui/StatusTag'
import { ZonedTimes } from '../components/ui/Times'
import { useToast } from '../components/ui/Toast'
import { CAPACITY_UNITS, JOINING, LEVELS, labelOf } from '../data/options'
import { buildIcs, downloadIcs } from '../lib/ics'
import { isHttpUrl } from '../lib/links'
import { formatInZone, relativeTime } from '../lib/time'
import { newId } from '../lib/id'
import { isUpcomingEvent, waitlistOf } from '../lib/events'
import { useDemo } from '../state/DemoProvider'
import { eventPlacesLeft, findEvent, findTeam, registrationFor } from '../state/selectors'
import type { CommunityEvent } from '../types'

function HostPanel({ event }: { readonly event: CommunityEvent }) {
  const { state } = useDemo()
  const [rescheduling, setRescheduling] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [editing, setEditing] = useState(false)
  const going = state.registrations.filter((r) => r.eventId === event.id && r.status === 'going')
  const waiting = waitlistOf(event, state.registrations)
  const note = event.reviewNotes.at(-1)
  return (
    <Card className="space-y-3 p-5">
      <p className="font-semibold">You are the host</p>
      <p className="flex items-center gap-2 text-sm"><EventTag status={event.status} /></p>
      {note?.note && <p className="rounded-lg bg-paper p-2.5 text-sm text-ink-soft"><span className="font-medium">Organizer note:</span> {note.note}</p>}
      {event.status === 'approved' && <p className="text-sm text-muted">{going.length} {going.length === 1 ? 'team' : 'teams'} registered in this browser · {waiting.length} on the waitlist.</p>}
      <div className="flex flex-wrap gap-2">
        {event.status === 'approved' && isUpcomingEvent(event) && <Button variant="secondary" onClick={() => setRescheduling(true)}><Icon name="clock" /> Reschedule</Button>}
        {event.status === 'approved' && isUpcomingEvent(event) && <Button variant="danger" onClick={() => setCancelling(true)}>Cancel event</Button>}
        {event.status === 'changes-requested' && <Button onClick={() => setEditing(true)}><Icon name="edit" /> Update and resubmit</Button>}
      </div>
      <RescheduleModal event={event} open={rescheduling} onClose={() => setRescheduling(false)} />
      <CancelEventModal event={event} open={cancelling} onClose={() => setCancelling(false)} />
      <ResubmitModal event={event} open={editing} onClose={() => setEditing(false)} />
    </Card>
  )
}

function Attendance({ event }: { readonly event: CommunityEvent }) {
  const { state, me, dispatch } = useDemo()
  const notify = useToast()
  const reg = registrationFor(state, event.id)
  const [participants, setParticipants] = useState('')
  const [error, setError] = useState<string>()
  const upcoming = isUpcomingEvent(event)
  const full = eventPlacesLeft(state, event) === 0
  const people = event.capacityUnit === 'people'
  const position = reg?.status === 'waitlist' ? waitlistOf(event, state.registrations).findIndex((r) => r.id === reg.id) + 1 : 0

  if (event.status !== 'approved' || !upcoming) return <Notice>{event.status === 'cancelled' ? 'This event was cancelled. Registration is closed.' : !upcoming ? 'This event has ended.' : 'Registration opens once an organizer approves this event.'}</Notice>

  const register = () => {
    const n = participants.trim() === '' ? undefined : Number(participants)
    if (people && (n === undefined || !Number.isInteger(n) || n < 1 || n > 50)) return setError('Enter how many people will join (1–50).')
    if (!people && n !== undefined && (!Number.isInteger(n) || n < 1 || n > 50)) return setError('Enter a number between 1 and 50, or leave it blank.')
    dispatch({ type: 'registerForEvent', id: newId('reg'), eventId: event.id, teamId: me.id, participants: n, at: new Date().toISOString() })
    notify(full ? 'Added to the waitlist (demo)' : `Registered as ${me.name} (demo)`, full ? 'You move up automatically if a place opens.' : 'It appears in your dashboard and digest. The host was not emailed.')
  }

  if (reg) {
    return (
      <Card className="space-y-3 p-5">
        <p className="flex items-center gap-2 font-semibold"><Icon name="check" className="size-5 text-ok" />{reg.status === 'going' ? 'You are registered' : `You are on the waitlist${position > 0 ? ` (position ${position})` : ''}`}</p>
        {reg.participants && <p className="text-sm text-muted">Expected participants: {reg.participants}</p>}
        <Button variant="secondary" onClick={() => { dispatch({ type: 'cancelRegistration', eventId: event.id, teamId: me.id, at: new Date().toISOString() }); notify(reg.status === 'going' ? 'Registration cancelled' : 'Left the waitlist') }}>{reg.status === 'going' ? 'Cancel registration' : 'Leave waitlist'}</Button>
      </Card>
    )
  }
  return (
    <Card className="space-y-3 p-5">
      <p className="font-semibold">{full ? 'Join the waitlist' : 'Register your team'}</p>
      <CapacityText event={event} />
      <TextField label={people ? 'People joining from your team' : 'Expected participants'} optional={!people} type="number" min={1} max={50} value={participants} onChange={(e) => { setParticipants(e.target.value); setError(undefined) }} error={error} hint={people ? 'This event counts places per person.' : 'Optional. Places are counted per team, so this is only for the host’s planning.'} />
      <Button onClick={register} className="w-full">{full ? 'Join waitlist' : 'RSVP'}</Button>
    </Card>
  )
}

export function EventDetailPage() {
  const { id = '' } = useParams()
  const { state, me } = useDemo()
  const notify = useToast()
  const [reporting, setReporting] = useState(false)
  const event = findEvent(state, id)
  const hostMissing = <EmptyState icon="calendar" title="Event not found" body="It may have been removed when the demo was reset, or it is not public yet." action={<ButtonLink to="/workshops">Back to events</ButtonLink>} />
  if (!event) return hostMissing
  const submitter = event.external?.submittedByTeamId
  const canSee = state.organizerActive || event.status === 'approved' || event.status === 'cancelled' || event.hostTeamId === me.id || submitter === me.id
  if (!canSee) return hostMissing

  const host = event.hostTeamId ? findTeam(state, event.hostTeamId) : undefined
  const hosting = event.hostTeamId === me.id
  const reg = registrationFor(state, event.id)
  const upcoming = isUpcomingEvent(event)
  const showJoin = hosting || reg?.status === 'going'
  const cancelled = event.status === 'cancelled'
  const duplicateNote = event.reviewNotes.length > 0

  const exportCalendar = () => {
    downloadIcs(`teambridge-${event.id}`, buildIcs([{ uid: event.id, title: event.topic, startsAt: event.startsAt, durationMinutes: event.durationMinutes, description: `${event.description}${event.kind === 'external' ? `\nExternal event run by ${event.external?.organizer}. Details: ${event.external?.sourceUrl}` : ''}`, location: event.format === 'in-person' ? event.locationNote : showJoin ? undefined : undefined, url: event.external?.registrationUrl }]))
    notify('Calendar file downloaded', 'An .ics file was created on your device. No calendar account was accessed.')
  }

  return (
    <div>
      <Link to="/workshops" className="mb-5 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><Icon name="chevron" className="size-3.5 rotate-180" /> Workshops & events</Link>
      <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
        <article>
          <div className="flex flex-wrap items-center gap-2">
            {event.kind === 'external' ? <ExternalBadge /> : <Tag tone="accent">Hosted by a team</Tag>}
            <EventTag status={event.status} />
            <Tag tone={event.difficulty === 'beginner' ? 'ok' : event.difficulty === 'advanced' ? 'warn' : 'neutral'}>{labelOf(LEVELS, event.difficulty)}</Tag>
            <Tag tone="outline"><Icon name="globe" className="size-3" /> {event.language}</Tag>
            <Tag tone="outline">{event.format === 'online' ? 'Online' : 'In person'}</Tag>
            <Tag tone="outline"><Icon name="clock" className="size-3" /> {durationLabel(event.durationMinutes)}</Tag>
          </div>
          <h1 className="mt-3 text-3xl font-semibold">{event.topic}</h1>

          {cancelled && <div className="mt-4"><Notice icon="info" tone="accent"><strong>Cancelled.</strong> {event.changes.at(-1)?.note ?? 'The host cancelled this event.'}</Notice></div>}

          <div className="mt-5 rounded-2xl border border-line bg-card p-5 shadow-card">
            <p className="mb-3 text-[12px] font-semibold tracking-wide text-muted uppercase">When</p>
            <div className="flex items-start gap-3.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><Icon name="calendar" className="size-5" /></span>
              <ZonedTimes startsAt={event.startsAt} minutes={event.durationMinutes} viewerZone={me.timeZone} otherZone={event.timeZone} otherLabel="Host time" size="lg" />
            </div>
            {event.locationNote && <p className="mt-2 text-sm text-ink-soft"><Icon name="pin" className="mr-1 inline size-4 align-[-3px]" />{event.locationNote}</p>}
            {event.changes.length > 0 && (
              <div className="mt-4 border-t border-line pt-3">
                <p className="mb-1.5 text-[12px] font-semibold tracking-wide text-muted uppercase">Schedule changes</p>
                <ul className="space-y-1 text-sm text-ink-soft">
                  {event.changes.map((c) => <li key={c.id}><strong className="font-medium capitalize">{c.type}</strong> {relativeTime(c.at)}{c.previousStartsAt ? ` · was ${formatInZone(c.previousStartsAt, me.timeZone)}` : ''}{c.note ? ` · ${c.note}` : ''}</li>)}
                </ul>
              </div>
            )}
          </div>

          <section className="mt-6"><h2 className="mb-1.5 text-[13px] font-semibold tracking-wide text-muted uppercase">About</h2><p className="max-w-2xl leading-relaxed text-ink-soft">{event.description}</p></section>

          {event.topicRequestId && <div className="mb-4"><ButtonLink to={topicHref(event.topicRequestId)} variant="secondary" size="sm">Open original topic request</ButtonLink></div>}
          {event.kind === 'hosted' && (
            <>
              <section className="mt-6 grid gap-5 sm:grid-cols-2">
                <div><h2 className="mb-1.5 text-[13px] font-semibold tracking-wide text-muted uppercase">Prerequisites</h2><p className="text-ink-soft">{event.prerequisites || '—'}</p></div>
                <div><h2 className="mb-1.5 text-[13px] font-semibold tracking-wide text-muted uppercase">Equipment and preparation</h2><p className="text-ink-soft">{event.equipment || '—'}</p></div>
              </section>
              <section className="mt-6">
                <h2 className="mb-1.5 text-[13px] font-semibold tracking-wide text-muted uppercase">Preparation materials</h2>
                {event.materials.length === 0 ? <p className="text-sm text-muted">The host has not added materials yet.</p> : <ul className="space-y-2">{event.materials.map((m) => <li key={m.title} className="flex items-center gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5 text-sm"><Icon name="book" className="text-muted" /><span className="flex-1 font-medium">{m.title}</span><span className="text-[12.5px] text-muted">{m.note}</span></li>)}</ul>}
              </section>
              <section className="mt-6">
                <h2 className="mb-1.5 text-[13px] font-semibold tracking-wide text-muted uppercase">How to join</h2>
                {showJoin ? <Notice icon="check" tone="ok">{event.joinInfo}</Notice> : <Notice icon="lock">{labelOf(JOINING, event.joining)}. Joining details are shown here after your team registers.</Notice>}
              </section>
            </>
          )}

          {event.kind === 'external' && event.external && (
            <section className="mt-6 rounded-2xl border border-line bg-card p-5 shadow-card">
              <h2 className="mb-2 text-[13px] font-semibold tracking-wide text-muted uppercase">Original organizer and source</h2>
              <dl className="space-y-2 text-sm">
                <div className="flex flex-wrap gap-x-2"><dt className="text-muted">Organizer:</dt><dd className="font-medium">{event.external.organizer}</dd></div>
                <div className="flex flex-wrap gap-x-2"><dt className="text-muted">Last checked:</dt><dd>{event.external.lastChecked.slice(0, 10)} ({relativeTime(event.external.lastChecked)})</dd></div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {isHttpUrl(event.external.sourceUrl) && <a href={event.external.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 rounded-lg border border-line-strong px-3 py-1.5 font-medium hover:bg-sand">Source page <Icon name="external" className="size-3.5" /></a>}
                  {isHttpUrl(event.external.registrationUrl) && <a href={event.external.registrationUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 font-medium text-on-accent hover:bg-accent-strong">Register on the organizer’s site <Icon name="external" className="size-3.5" /></a>}
                </div>
              </dl>
              <p className="mt-3 text-[13px] text-muted">This is an external listing. TeamBridge is not the organizer, does not take registrations for it, and has no partnership with them. Details may have changed: check the source.</p>
            </section>
          )}
          {duplicateNote && state.organizerActive && <p className="mt-4 text-[13px] text-muted">{event.reviewNotes.length} review {event.reviewNotes.length === 1 ? 'note' : 'notes'} recorded.</p>}
        </article>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {hosting ? <HostPanel event={event} /> : event.kind === 'hosted' ? <Attendance event={event} /> : null}
          <div className="flex flex-wrap gap-2">
            <SaveEventButton eventId={event.id} size="md" />
            {!cancelled && upcoming && <Button variant="secondary" onClick={exportCalendar}><Icon name="download" /> Add to calendar (.ics)</Button>}
          </div>
          {host && (
            <Card className="p-5">
              <p className="mb-2 text-[12px] font-semibold tracking-wide text-muted uppercase">Host team</p>
              <Link to={`/teams/${host.id}`} className="flex items-center gap-3 hover:text-accent"><TeamMonogram name={host.name} className="size-10 text-sm" /><span><span className="block font-semibold">{host.name}</span><span className="block text-[13px] text-muted">{locationLabel(host)}{host.kind === 'demo' ? ' · demo team' : ''}</span></span></Link>
            </Card>
          )}
          <Card className="space-y-1.5 p-5 text-sm">
            <p className="text-[12px] font-semibold tracking-wide text-muted uppercase">Capacity</p>
            <CapacityText event={event} bar />
            {event.kind === 'hosted' && event.capacity > 0 && <p className="text-[12.5px] text-muted">Counted in {labelOf(CAPACITY_UNITS, event.capacityUnit).toLowerCase()}. Attendance numbers include fictional demo teams.</p>}
          </Card>
          {!hosting && <Button variant="ghost" size="sm" onClick={() => setReporting(true)}><Icon name="flag" /> Report this listing</Button>}
        </aside>
      </div>
      <ReportModal target={{ kind: 'event', id: event.id, teamId: event.hostTeamId ?? event.external?.submittedByTeamId ?? '', label: event.topic }} open={reporting} onClose={() => setReporting(false)} />
    </div>
  )
}
