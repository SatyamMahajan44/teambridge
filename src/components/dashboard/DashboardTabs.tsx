import { copy } from '../../live/mode'
import { canSeeReview, REVIEW_STATUS, reviewHref } from '../../state/season/selectors'
import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { HelpRequestCard } from '../help/HelpBits'
import { TeamMonogram } from '../layout/AccountSwitcher'
import { ConversationList } from '../messages/ConversationList'
import { locationLabel } from '../teams/TeamBits'
import { EventRow } from '../events/EventBits'
import { ActiveConnectionCard, IncomingCard, OutgoingCard, PastRow } from '../connections/ConnectionCards'
import type { ConnectionAction } from '../connections/ConnectionCards'
import { Button, ButtonLink } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { EmptyState } from '../ui/Layout'
import { isUpcomingEvent } from '../../lib/events'
import { useDemo } from '../../state/DemoProvider'
import { connectionsFor, findTeam, listFor, savedEventIds } from '../../state/selectors'
import type { Connection } from '../../types'

type OnAction = (action: ConnectionAction, c: Connection) => void

function Block({ title, count, children, action }: { readonly title: string; readonly count?: number; readonly children: ReactNode; readonly action?: ReactNode }) {
  return (
    <section className="mb-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-xl font-semibold">{title}{count !== undefined && <span className="rounded-full bg-sand px-2 py-0.5 text-[13px] font-semibold text-ink-soft">{count}</span>}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function RequestsTab({ onAction }: { readonly onAction: OnAction }) {
  const { state, me } = useDemo()
  const conns = connectionsFor(state, me.id)
  return (
    <>
      <Block title="Awaiting your response" count={conns.incoming.length}>
        {conns.incoming.length === 0 ? <EmptyState icon="message" title="No requests waiting" body={me.kind === 'founding' ? 'When teams ask you for help, their requests appear here.' : copy('Switch to the UFORCE demo account to see incoming requests and accept one.', 'When teams ask you for help, their requests appear here.')} /> : <div className="grid gap-4 xl:grid-cols-2">{conns.incoming.map((c) => <IncomingCard key={c.id} c={c} onAction={onAction} />)}</div>}
      </Block>
      <Block title="Waiting for others" count={conns.outgoing.length}>
        {conns.outgoing.length === 0 ? <EmptyState icon="arrowRight" title="No outgoing requests" body="Request a connection from any team profile, or offer help on the Help Board." action={<ButtonLink to="/teams" size="sm">Find teams</ButtonLink>} /> : <div className="grid gap-4 xl:grid-cols-2">{conns.outgoing.map((c) => <OutgoingCard key={c.id} c={c} />)}</div>}
      </Block>
    </>
  )
}

export function ConnectionsTab({ onAction }: { readonly onAction: OnAction }) {
  const { state, me } = useDemo()
  const conns = connectionsFor(state, me.id)
  return (
    <Block title="Active connections" count={conns.active.length}>
      {conns.active.length === 0 ? <EmptyState icon="users" title="No active connections yet" body="Accept an incoming request, or wait for a team to accept yours." action={<ButtonLink to="/dashboard?tab=requests" size="sm">Open requests</ButtonLink>} /> : <div className="space-y-4">{conns.active.map((c) => <ActiveConnectionCard key={c.id} c={c} onAction={onAction} />)}</div>}
    </Block>
  )
}

export function MessagesTab() {
  return (
    <Block title="Conversations" action={<ButtonLink to="/messages" size="sm" variant="secondary">Open Messages</ButtonLink>}>
      <div className="max-w-xl"><ConversationList /></div>
    </Block>
  )
}

export function WorkshopsTab({ onPropose }: { readonly onPropose: () => void }) {
  const { state, me } = useDemo()
  const now = new Date()
  const involved = state.events
    .filter((e) => e.hostTeamId === me.id || state.registrations.some((r) => r.eventId === e.id && r.teamId === me.id && r.status !== 'cancelled'))
    .filter((e) => isUpcomingEvent(e, now) || e.status !== 'approved')
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const savedEvents = state.events.filter((e) => savedEventIds(state, me.id).includes(e.id) && !involved.includes(e))
  return (
    <>
      <Block title="Registered and hosting" count={involved.length} action={<div className="flex gap-2"><Button size="sm" variant="secondary" onClick={onPropose}><Icon name="plus" /> Propose a workshop</Button></div>}>
        {involved.length === 0 ? <EmptyState icon="calendar" title="No workshops yet" body="RSVP to a community workshop, or host your own." action={<ButtonLink to="/workshops" size="sm">Browse workshops</ButtonLink>} /> : <ul className="space-y-3">{involved.map((e) => <EventRow key={e.id} event={e} />)}</ul>}
      </Block>
      {savedEvents.length > 0 && <Block title="Saved events" count={savedEvents.length}><ul className="space-y-3">{savedEvents.map((e) => <EventRow key={e.id} event={e} />)}</ul></Block>}
    </>
  )
}

export function SavedTab() {
  const { state, me } = useDemo()
  const teams = listFor(state.savedTeams, me.id).map((id) => findTeam(state, id)).filter((t) => t !== undefined)
  const requests = state.helpRequests.filter((r) => listFor(state.savedRequests, me.id).includes(r.id))
  const events = state.events.filter((e) => savedEventIds(state, me.id).includes(e.id))
  const mine = state.helpRequests.filter((r) => r.teamId === me.id)
  const reviews = state.organizerActive ? [] : state.season.reviews.filter((r) => r.saved.includes(me.id) && canSeeReview(r, me.id))
  if (teams.length + requests.length + events.length + reviews.length === 0 && mine.length === 0) return <EmptyState icon="bookmark" title="Nothing saved yet" body="Save teams, reviews, help requests and events to come back to them later." />
  return (
    <div className="space-y-10">
      {teams.length > 0 && (
        <Block title="Saved teams" count={teams.length}>
          <ul className="flex flex-wrap gap-2">{teams.map((t) => <li key={t.id}><Link to={`/teams/${t.id}`} className="flex items-center gap-2 rounded-xl border border-line bg-card py-1.5 pr-3 pl-1.5 text-sm hover:border-line-strong"><TeamMonogram name={t.name} className="size-7 text-[10px]" /> <span className="font-medium">{t.name}</span> <span className="text-muted">{locationLabel(t)}</span></Link></li>)}</ul>
        </Block>
      )}
      {requests.length > 0 && <Block title="Saved help requests" count={requests.length}><div className="grid gap-3 xl:grid-cols-2">{requests.map((r) => <HelpRequestCard key={r.id} request={r} compact />)}</div></Block>}
      {events.length > 0 && <Block title="Saved events" count={events.length}><ul className="space-y-3">{events.map((e) => <EventRow key={e.id} event={e} />)}</ul></Block>}
      {reviews.length > 0 && <Block title="Saved design reviews" count={reviews.length}><ul className="space-y-2">
        {reviews.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card px-4 py-3 text-sm"><Link className="font-semibold text-accent hover:underline" to={reviewHref(r.id)}>{r.title}</Link><span className="text-muted">{REVIEW_STATUS[r.status]} · {r.visibility}</span></li>)}
      </ul></Block>}
      <Block title="My help requests" count={mine.length} action={<ButtonLink to="/help?new=1" size="sm" variant="secondary"><Icon name="plus" /> Post a request</ButtonLink>}>
        {mine.length === 0 ? <p className="text-sm text-muted">You have not posted any requests.</p> : <div className="grid gap-4 xl:grid-cols-2">{mine.map((r) => <HelpRequestCard key={r.id} request={r} />)}</div>}
      </Block>
    </div>
  )
}

export function HistoryTab() {
  const { state, me, dispatch } = useDemo()
  const conns = connectionsFor(state, me.id)
  const blocked = listFor(state.blocked, me.id).map((id) => findTeam(state, id)).filter((t) => t !== undefined)
  return (
    <>
      <Block title="Completed, declined, withdrawn and expired" count={conns.past.length}>
        {conns.past.length === 0 ? <p className="text-sm text-muted">Finished connections and requests will appear here, each with its history.</p> : <ul className="space-y-2">{conns.past.map((c) => <PastRow key={c.id} c={c} />)}</ul>}
      </Block>
      {blocked.length > 0 && (
        <Block title="Blocked teams" count={blocked.length}>
          <ul className="flex flex-wrap gap-2">{blocked.map((t) => <li key={t.id} className="flex items-center gap-2 rounded-xl border border-line bg-card py-1.5 pr-1.5 pl-3 text-sm">{t.name}<Button variant="ghost" size="sm" onClick={() => dispatch({ type: 'toggleBlock', teamId: t.id, at: new Date().toISOString() })}>Unblock</Button></li>)}</ul>
        </Block>
      )}
    </>
  )
}
