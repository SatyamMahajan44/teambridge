import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { EventTag } from '../components/ui/StatusTag'
import { ZonedTimes } from '../components/ui/Times'
import { Button, ButtonLink } from '../components/ui/Button'
import { Tag } from '../components/ui/Chips'
import { TextArea, TextField } from '../components/ui/Field'
import { Icon } from '../components/ui/Icon'
import { Card, EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { Modal } from '../components/ui/Modal'
import { Panel, Tabs } from '../components/ui/Tabs'
import { useToast } from '../components/ui/Toast'
import { findDuplicateEvents } from '../lib/events'
import { relativeTime } from '../lib/time'
import { useDemo } from '../state/DemoProvider'
import { findTeam, moderationQueue, reportedMessageFor } from '../state/selectors'
import { named } from '../components/layout/RouteBits'
import { IS_LIVE, copy } from '../live/mode'
import type { CommunityEvent, Report } from '../types'

type Tab = 'events' | 'moderation' | 'verification'
type Review = { readonly event: CommunityEvent; readonly action: 'approve' | 'decline' | 'request-changes' | 'edit' }

const TITLES: Readonly<Record<Review['action'], string>> = { approve: 'Approve this event', decline: 'Decline this event', 'request-changes': 'Request changes', edit: 'Edit before approving' }

function ReviewModal({ review, onClose }: { readonly review: Review | null; readonly onClose: () => void }) {
  const { dispatch } = useDemo()
  const notify = useToast()
  const [note, setNote] = useState('')
  const [topic, setTopic] = useState('')
  const [description, setDescription] = useState('')
  const [loaded, setLoaded] = useState<string | null>(null)
  if (review && loaded !== `${review.event.id}${review.action}`) {
    setLoaded(`${review.event.id}${review.action}`)
    setNote('')
    setTopic(review.event.topic)
    setDescription(review.event.description)
  }
  if (!review) return null
  const needsNote = review.action === 'decline' || review.action === 'request-changes'
  const submit = () => {
    if (needsNote && note.trim().length < 5) return notify('Add a short note', 'The host will see it.')
    dispatch({ type: 'reviewEvent', id: review.event.id, action: review.action, note: note.trim(), at: new Date().toISOString(), edits: review.action === 'edit' ? { topic: topic.trim() || review.event.topic, description: description.trim() || review.event.description } : undefined })
    notify(`${TITLES[review.action]} (simulated)`, 'The host team was notified in their dashboard.')
    onClose()
  }
  return (
    <Modal open onClose={onClose} title={TITLES[review.action]} description={review.event.topic} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit}>{review.action === 'approve' ? 'Approve' : review.action === 'decline' ? 'Decline' : review.action === 'edit' ? 'Save edits' : 'Send request'}</Button></>}>
      <div className="space-y-4">
        {review.action === 'edit' && (<><TextField label="Title" value={topic} onChange={(e) => setTopic(e.target.value)} /><TextArea label="Description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></>)}
        <TextArea label={needsNote ? 'Note to the host (required)' : 'Note to the host'} optional={!needsNote} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        <Notice icon="info">This is a simulated review. The host is notified inside this prototype only.</Notice>
      </div>
    </Modal>
  )
}

function EventsReview() {
  const { state } = useDemo()
  const [review, setReview] = useState<Review | null>(null)
  const queue = useMemo(() => state.events.filter((e) => e.status === 'pending-review' || e.status === 'changes-requested').sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [state.events])
  const recent = state.events.filter((e) => e.reviewNotes.length > 0 && e.status !== 'pending-review' && e.status !== 'changes-requested')
  return (
    <>
      {queue.length === 0 ? <EmptyState icon="check" title="The review queue is empty" body="Proposals and external listings from teams will appear here." /> : (
        <ul className="space-y-4">
          {queue.map((e) => {
            const dups = findDuplicateEvents(e, state.events)
            const host = e.hostTeamId ?? e.external?.submittedByTeamId
            return (
              <li key={e.id}><Card className="p-5">
                <div className="flex flex-wrap items-center gap-2"><Tag tone={e.kind === 'external' ? 'outline' : 'accent'}>{e.kind === 'external' ? 'External listing' : 'Workshop proposal'}</Tag><EventTag status={e.status} />{dups.length > 0 && <Tag tone="warn"><Icon name="flag" className="size-3" /> Likely duplicate</Tag>}</div>
                <h3 className="mt-2 text-lg font-semibold"><Link to={`/events/${e.id}`} className="hover:text-accent">{e.topic}</Link></h3>
                <p className="mt-1 text-sm text-ink-soft">{e.description}</p>
                <p className="mt-2 text-[13px] text-muted">{e.kind === 'external' ? <>Original organizer: {e.external?.organizer}. Submitted by {host ? findTeam(state, host)?.name : 'a team'}.</> : <>Proposed by {host ? findTeam(state, host)?.name : 'a team'}.</>} Submitted {relativeTime(e.createdAt)}.</p>
                <div className="mt-2"><ZonedTimes startsAt={e.startsAt} minutes={e.durationMinutes} viewerZone={e.timeZone} viewerLabel="Event time" /></div>
                {e.kind === 'hosted' && <p className="mt-2 text-sm text-ink-soft">Prerequisites: {e.prerequisites || <em className="text-danger">missing</em>} · Equipment: {e.equipment || <em className="text-danger">missing</em>} · Capacity: {e.capacity > 0 ? `${e.capacity} (${e.capacityUnit})` : <em className="text-danger">not set</em>}</p>}
                {dups.length > 0 && <Notice icon="info" tone="accent"><strong>Possible duplicate of</strong> {dups.map((d) => <span key={d.event.id}><Link to={`/events/${d.event.id}`} className="font-semibold underline">{d.event.topic}</Link> ({d.reason.toLowerCase()})</span>)}</Notice>}
                {e.reviewNotes.length > 0 && <p className="mt-2 text-[13px] text-muted">Latest note: {e.reviewNotes.at(-1)?.note ?? '—'}</p>}
                <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                  <Button size="sm" onClick={() => setReview({ event: e, action: 'approve' })} disabled={e.status === 'changes-requested'}><Icon name="check" /> Approve</Button>
                  <Button size="sm" variant="secondary" onClick={() => setReview({ event: e, action: 'edit' })}><Icon name="edit" /> Edit</Button>
                  <Button size="sm" variant="secondary" onClick={() => setReview({ event: e, action: 'request-changes' })} disabled={e.status === 'changes-requested'}>Request changes</Button>
                  <Button size="sm" variant="danger" onClick={() => setReview({ event: e, action: 'decline' })}>Decline</Button>
                </div>
              </Card></li>
            )
          })}
        </ul>
      )}
      {recent.length > 0 && <div className="mt-8"><h3 className="mb-2 text-[15px] font-semibold">Recently reviewed</h3><ul className="space-y-2">{recent.map((e) => <li key={e.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card px-4 py-2.5 text-sm"><span className="min-w-0 flex-1 font-medium">{e.topic}</span><EventTag status={e.status} /></li>)}</ul></div>}
      <ReviewModal review={review} onClose={() => setReview(null)} />
    </>
  )
}

function ReportCard({ r }: { readonly r: Report }) {
  const { state, dispatch } = useDemo()
  const notify = useToast()
  const [note, setNote] = useState('')
  const reporter = findTeam(state, r.reporterTeamId)?.name ?? 'A team'
  const target = findTeam(state, r.targetTeamId)?.name
  const reported = reportedMessageFor(state, r)
  let where: { readonly label: string; readonly to?: string } = { label: 'Unknown record' }
  if (r.targetKind === 'team') where = { label: `Team profile: ${target ?? r.targetId}`, to: `/teams/${r.targetId}` }
  if (r.targetKind === 'help-request') where = { label: `Help request: ${state.helpRequests.find((h) => h.id === r.targetId)?.title ?? r.targetId}`, to: `/help/${r.targetId}` }
  if (r.targetKind === 'event') where = { label: `Event: ${state.events.find((e) => e.id === r.targetId)?.topic ?? r.targetId}`, to: `/events/${r.targetId}` }
  if (r.targetKind === 'message') where = { label: `A private message sent by ${target ?? 'a team'}` }
  const resolve = (status: 'dismissed' | 'actioned') => {
    dispatch({ type: 'reviewReport', id: r.id, status, note: note.trim() || (status === 'dismissed' ? 'No action needed.' : copy('Action taken (simulated).', 'Action taken.')) })
    notify(status === 'dismissed' ? copy('Report dismissed (simulated)', 'Report dismissed') : copy('Action recorded (simulated)', 'Action recorded'), copy('Nothing is removed or sent in this prototype.', 'Suspend the team under Team verification if needed, and contact its coach.'))
  }
  return (
    <li><Card className="p-5">
      <div className="flex flex-wrap items-center gap-2"><Tag tone={r.status === 'open' ? 'warn' : 'neutral'}>{r.status === 'open' ? 'Open' : r.status === 'dismissed' ? 'Dismissed' : 'Action recorded'}</Tag><Tag tone="outline">{r.reason}</Tag>{r.reason === 'youth-protection' && r.status === 'open' && <Tag tone="warn">Review first</Tag>}</div>
      <p className="mt-2 font-medium">{where.to ? <Link to={where.to} className="hover:text-accent">{where.label}</Link> : where.label}</p>
      <p className="mt-1 text-sm text-muted">Reported by {reporter} {relativeTime(r.createdAt)}{r.details ? `: “${r.details}”` : ''}</p>
      {r.targetKind === 'message' && (
        reported ? (
          <blockquote className="mt-2 rounded-lg border-l-4 border-warn bg-warn-soft px-3 py-2 text-sm text-ink">
            <span className="mb-1 block text-[12px] font-semibold text-muted">Reported message (only this message is shown to moderators)</span>
            <span className="whitespace-pre-wrap break-words">{reported.body}</span>
          </blockquote>
        ) : <p className="mt-1 text-[12.5px] text-muted">The reported message is no longer available.</p>
      )}
      {r.status === 'open' ? (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <TextField label="Review note" optional value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => resolve('dismissed')}>Dismiss</Button><Button size="sm" onClick={() => resolve('actioned')}>Record action</Button></div>
        </div>
      ) : <p className="mt-2 text-[13px] text-ink-soft">Review note: {r.reviewNote}</p>}
    </Card></li>
  )
}

function Moderation() {
  const { state } = useDemo()
  const open = moderationQueue(state)
  const closed = state.reports.filter((r) => r.status !== 'open')
  return (
    <div className="space-y-8">
      <div>
        <h3 className="mb-3 text-[15px] font-semibold">Open reports ({open.length})</h3>
        {open.length === 0 ? <EmptyState icon="shield" title="No open reports" body="Reports from teams about profiles, requests, messages and events appear here." /> : <ul className="space-y-4">{open.map((r) => <ReportCard key={r.id} r={r} />)}</ul>}
      </div>
      {closed.length > 0 && <div><h3 className="mb-3 text-[15px] font-semibold">Reviewed ({closed.length})</h3><ul className="space-y-3">{closed.map((r) => <ReportCard key={r.id} r={r} />)}</ul></div>}
    </div>
  )
}

const VerificationQueue = named(() => import('../live/components/LiveTeamAdmin'), 'VerificationQueue')

export function OrganizerPage() {
  const { state, dispatch } = useDemo()
  const [tab, setTab] = useState<Tab>(IS_LIVE ? 'verification' : 'events')
  if (IS_LIVE && !state.viewer?.isModerator) {
    return <EmptyState icon="shield" title="Moderators only" body="This area is for TeamBridge moderators. To raise a concern, use Report on any team, message or post, or see the Safety page." action={<ButtonLink to="/safety">Safety &amp; reporting</ButtonLink>} />
  }
  if (IS_LIVE && !state.organizerActive) {
    return <EmptyState icon="shield" title="Moderation" body="Review new teams and reports." action={<Button onClick={() => dispatch({ type: 'setOrganizer', active: true })}>Open moderation</Button>} />
  }
  if (IS_LIVE) {
    const waiting = state.teams.filter((t) => t.verification !== 'verified').length
    const reports = moderationQueue(state).length
    return (
      <div>
        <PageHeader eyebrow="Moderators" title="Review and moderation" description="Verify new teams and review reports. Every action is recorded with your account." actions={<Button variant="secondary" onClick={() => dispatch({ type: 'setOrganizer', active: false })}>Back to my team</Button>} />
        <div className="mt-6">
          <Tabs label="Moderation sections" tabs={[{ id: 'verification', label: 'Team verification', count: waiting, attention: true }, { id: 'moderation', label: 'Reports', count: reports, attention: true }]} value={tab} onChange={setTab} idPrefix="org" />
          <Panel idPrefix="org" id={tab}>{tab === 'verification' ? <VerificationQueue /> : <Moderation />}</Panel>
        </div>
      </div>
    )
  }
  if (!state.organizerActive) {
    return (
      <EmptyState icon="shield" title="Organizer view is a demo role" body="Organizers approve workshops and review reports. Switch to the organizer demo role to try it. There is no sign-in." action={<Button onClick={() => dispatch({ type: 'setOrganizer', active: true })}>Switch to organizer demo role</Button>} />
    )
  }
  const queue = state.events.filter((e) => e.status === 'pending-review' || e.status === 'changes-requested').length
  const reports = state.reports.filter((r) => r.status === 'open').length
  return (
    <div>
      <PageHeader eyebrow="Organizer demo role" title="Review and moderation" description="Approve, edit, decline or send back workshop proposals and external listings, and review reports. All actions are simulated and local to this browser." actions={<><ButtonLink to="/collaborate/circles" variant="secondary">Manage Build Circles</ButtonLink><Button variant="secondary" onClick={() => dispatch({ type: 'setOrganizer', active: false })}>Leave organizer role</Button></>} />
      <div className="mt-6">
        <Tabs label="Organizer sections" tabs={[{ id: 'events', label: 'Event review', count: queue, attention: true }, { id: 'moderation', label: 'Moderation queue', count: reports, attention: true }]} value={tab} onChange={setTab} idPrefix="org" />
        <Panel idPrefix="org" id={tab}>{tab === 'events' ? <EventsReview /> : <Moderation />}</Panel>
      </div>
    </div>
  )
}
