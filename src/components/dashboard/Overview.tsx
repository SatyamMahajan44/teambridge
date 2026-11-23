import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { buildDigest } from '../../state/digest'
import { attentionFor } from '../../state/attention'
import type { AttentionItem } from '../../state/attention'
import { useDemo } from '../../state/DemoProvider'
import { connectionsFor, findTeam, partnerId, totalUnread, upcomingConfirmedMeetings } from '../../state/selectors'
import { formatInZone, relativeTime } from '../../lib/time'
import { isUpcomingEvent } from '../../lib/events'
import { DigestItemRow } from '../digest/DigestView'
import { ProfilePreview } from '../register/ProfilePreview'
import { Button, ButtonLink } from '../ui/Button'
import { Icon } from '../ui/Icon'
import type { IconName } from '../ui/Icon'
import { EmptyState, Notice } from '../ui/Layout'

const KIND_ICON: Readonly<Record<AttentionItem['kind'], IconName>> = {
  request: 'users',
  'meeting-proposal': 'calendar',
  unread: 'message',
  'conversation-request': 'message',
  'workshop-change': 'bell',
  'check-in': 'check',
  'no-reply': 'clock',
  upcoming: 'calendar',
  season: 'users',
}

const ATTENTION_PREVIEW = 5

interface StatProps {
  readonly label: string
  readonly value: number
  readonly to: string
  /** The one figure on the screen that may carry the accent, when something is waiting on this team. */
  readonly lead?: boolean
}

function Stat({ label, value, to, lead = false }: StatProps) {
  const hot = lead && value > 0
  return (
    <Link to={to} className="group flex flex-col justify-between gap-6 rounded-2xl border border-line bg-card p-5 shadow-card transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift">
      <p className="flex items-center justify-between gap-2 text-sm text-ink-soft">
        {label}
        <Icon name="arrowRight" className="size-4 text-muted opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
      </p>
      <p className={`font-display text-[32px] leading-none font-medium tabular-nums ${hot ? 'text-accent-strong' : 'text-ink'}`}>{value}</p>
    </Link>
  )
}

export function Overview() {
  const { state, me, dispatch } = useDemo()
  const now = useMemo(() => new Date(), [])
  const attention = useMemo(() => attentionFor(state, me.id, now), [state, me.id, now])
  const conns = connectionsFor(state, me.id)
  const sessions = upcomingConfirmedMeetings(state, me.id, now)
  const events = state.events.filter((e) => e.status === 'approved' && isUpcomingEvent(e, now) && (e.hostTeamId === me.id || state.registrations.some((r) => r.eventId === e.id && r.teamId === me.id && r.status === 'going')))
  const digest = useMemo(() => buildDigest(state, me.id, now), [state, me.id, now])
  const digestItems = digest.sections.flatMap((s) => s.items).slice(0, 4)
  const [showAll, setShowAll] = useState(false)
  const stale = me.availabilityConfirmedAt ? Math.floor((now.getTime() - new Date(me.availabilityConfirmedAt).getTime()) / 86_400_000) : undefined

  return (
    <div className="space-y-10">
      {me.placeholderProfile && <Notice tone="accent">UFORCE skills, availability and capacity are placeholders for this demo. Edit them under Preferences before presenting.</Notice>}
      {stale !== undefined && stale > 90 && <Notice icon="clock" tone="accent">Your availability was last confirmed {stale} days ago. <Link to="/settings?tab=availability" className="font-medium underline">Re-confirm it</Link> so matches stay accurate.</Notice>}

      <section aria-labelledby="overview-h">
        <h2 id="overview-h" className="sr-only">Overview</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat label="Requests awaiting you" value={conns.incoming.length} to="/dashboard?tab=requests" lead />
          <Stat label="Active connections" value={conns.active.length} to="/dashboard?tab=connections" />
          <Stat label="Unread messages" value={totalUnread(state, me.id)} to="/messages" />
          <Stat label="Confirmed sessions and workshops" value={sessions.length + events.length} to="/dashboard?tab=workshops" />
        </div>
      </section>

      <section aria-labelledby="attention-h">
        <h2 id="attention-h" className="mb-4 flex items-center gap-2 text-xl font-medium">Needs your attention {attention.length > 0 && <span className="text-base font-normal text-muted tabular-nums">{attention.length}</span>}</h2>
        {attention.length === 0 ? (
          <EmptyState icon="check" title="You are all caught up" body="Nothing is waiting on you. Find a team, post a help request or browse workshops to keep things moving." action={<ButtonLink to="/teams" size="sm">Find teams</ButtonLink>} />
        ) : (
          <>
          <ul id="attention-list" className="divide-y divide-line rounded-2xl border border-line bg-card shadow-card">
            {(showAll ? attention : attention.slice(0, ATTENTION_PREVIEW)).map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="relative grid size-9 shrink-0 place-items-center rounded-lg bg-sand text-ink-soft"><Icon name={KIND_ICON[a.kind]} className="size-4.5" />{a.needsAction && <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-accent ring-2 ring-card" aria-hidden="true" />}</span>
                <div className="min-w-0 flex-1"><p className="font-medium text-ink">{a.title}</p><p className="text-sm text-muted">{a.detail}</p></div>
                <ButtonLink to={a.href} onClick={() => { if (a.kind === 'season') for (const n of state.notifications) if (n.teamId === me.id && n.href === a.href && !n.readAt) dispatch({ type: 'markNotificationRead', id: n.id, at: new Date().toISOString() }) }} size="sm" variant="secondary">{a.action}</ButtonLink>
              </li>
            ))}
          </ul>
          {attention.length > ATTENTION_PREVIEW && (
            <Button variant="ghost" size="sm" className="mt-3" aria-expanded={showAll} aria-controls="attention-list" onClick={() => setShowAll((v) => !v)}>
              <Icon name="chevronDown" className={`size-4 transition-transform duration-200 ${showAll ? 'rotate-180' : ''}`} />
              {showAll ? 'Show fewer' : `Show ${attention.length - ATTENTION_PREVIEW} more`}
            </Button>
          )}
          </>
        )}
      </section>

      <div className="grid gap-10 xl:grid-cols-2">
        <section aria-labelledby="upcoming-h">
          <h2 id="upcoming-h" className="mb-4 text-xl font-medium">Upcoming confirmed sessions</h2>
          {sessions.length === 0 ? <EmptyState icon="calendar" title="No confirmed sessions" body="A session is confirmed only after both teams accept a proposed time." /> : (
            <ul className="divide-y divide-line rounded-2xl border border-line bg-card shadow-card">
              {sessions.slice(0, 4).map((m) => {
                const c = state.connections.find((x) => x.id === m.connectionId)
                const partner = c ? findTeam(state, partnerId(c, me.id)) : undefined
                return <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3"><Icon name="check" className="size-4 text-ok" /><div className="min-w-0 flex-1"><p className="font-medium">With {partner?.name ?? 'a partner'}</p><p className="text-sm text-muted">{formatInZone(m.startsAt, me.timeZone)} your time · confirmed by both teams</p></div><Link to={`/dashboard?tab=connections#${m.connectionId}`} className="text-sm font-medium link">Open</Link></li>
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="digest-h">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 id="digest-h" className="text-xl font-medium">Digest preview</h2><Link to="/digest" className="text-sm font-medium link">Full digest</Link></div>
          <div className="rounded-2xl border border-line bg-card px-4 py-2 shadow-card">
            {digestItems.length === 0 ? <p className="py-3 text-sm text-muted">Nothing to report yet.</p> : <ul className="divide-y divide-line">{digestItems.map((i) => <DigestItemRow key={i.id} item={i} />)}</ul>}
          </div>
          <p className="mt-2 text-[13px] text-muted">Updated {relativeTime(digest.generatedAt)}. Built from your records only. Suggestions are marked and are not commitments.</p>
        </section>
      </div>

      <section aria-labelledby="profile-h">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 id="profile-h" className="text-xl font-medium">My profile</h2><ButtonLink to="/preferences?tab=team" variant="secondary" size="sm">Edit defaults</ButtonLink></div>
        <ProfilePreview team={me} showPrivate />
      </section>
    </div>
  )
}
