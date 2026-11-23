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
  readonly icon: IconName
  /** Highlights the tile when a non-zero value is waiting on this team. */
  readonly urgent?: boolean
}

function Stat({ label, value, to, icon, urgent = false }: StatProps) {
  const hot = urgent && value > 0
  return (
    <Link to={to} className={`group flex flex-col justify-between gap-4 rounded-2xl border p-4 shadow-card transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-lift sm:p-5 ${hot ? 'border-accent-line bg-accent-soft/60 hover:border-accent' : 'border-line bg-card hover:border-line-strong'}`}>
      <div className="flex items-center justify-between">
        <span className={`grid size-9 place-items-center rounded-xl ${hot ? 'bg-accent text-on-accent' : 'bg-sand text-ink-soft'}`}><Icon name={icon} className="size-4.5" /></span>
        <Icon name="arrowRight" className="size-4 text-muted opacity-0 transition-[opacity,transform] duration-200 group-hover:translate-x-0.5 group-hover:opacity-100" />
      </div>
      <div>
        <p className={`font-display text-3xl leading-none font-bold tabular-nums ${hot ? 'text-accent-strong' : 'text-ink'}`}>{value}</p>
        <p className="mt-1.5 text-[13px] leading-snug text-ink-soft">{label}</p>
      </div>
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
      {stale !== undefined && stale > 90 && <Notice icon="clock" tone="accent">Your availability was last confirmed {stale} days ago. <Link to="/settings?tab=availability" className="font-semibold underline">Re-confirm it</Link> so matches stay accurate.</Notice>}

      <section aria-labelledby="overview-h">
        <h2 id="overview-h" className="sr-only">Overview</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Requests awaiting you" value={conns.incoming.length} to="/dashboard?tab=requests" icon="inbox" urgent />
          <Stat label="Active connections" value={conns.active.length} to="/dashboard?tab=connections" icon="users" />
          <Stat label="Unread messages" value={totalUnread(state, me.id)} to="/messages" icon="message" urgent />
          <Stat label="Confirmed sessions & workshops" value={sessions.length + events.length} to="/dashboard?tab=workshops" icon="calendar" />
        </div>
      </section>

      <section aria-labelledby="attention-h">
        <h2 id="attention-h" className="mb-4 flex items-center gap-2 text-xl font-semibold">Needs your attention {attention.length > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-[13px] font-semibold text-on-accent">{attention.length}</span>}</h2>
        {attention.length === 0 ? (
          <EmptyState icon="check" title="You are all caught up" body="Nothing is waiting on you. Find a team, post a help request or browse workshops to keep things moving." action={<ButtonLink to="/teams" size="sm">Find teams</ButtonLink>} />
        ) : (
          <>
          <ul id="attention-list" className="space-y-2.5">
            {(showAll ? attention : attention.slice(0, ATTENTION_PREVIEW)).map((a) => (
              <li key={a.id} className={`flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-card transition-colors ${a.needsAction ? 'border-l-[3px] border-line border-l-accent' : 'border-line'}`}>
                <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${a.needsAction ? 'bg-accent-soft text-accent' : 'bg-sand text-ink-soft'}`}><Icon name={KIND_ICON[a.kind]} className="size-4.5" /></span>
                <div className="min-w-0 flex-1"><p className="font-medium text-ink">{a.title}</p><p className="text-sm text-muted">{a.detail}</p></div>
                <ButtonLink to={a.href} onClick={() => { if (a.kind === 'season') for (const n of state.notifications) if (n.teamId === me.id && n.href === a.href && !n.readAt) dispatch({ type: 'markNotificationRead', id: n.id, at: new Date().toISOString() }) }} size="sm" variant={a.needsAction ? 'primary' : 'secondary'}>{a.action}</ButtonLink>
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
          <h2 id="upcoming-h" className="mb-4 text-xl font-semibold">Upcoming confirmed sessions</h2>
          {sessions.length === 0 ? <EmptyState icon="calendar" title="No confirmed sessions" body="A session is confirmed only after both teams accept a proposed time." /> : (
            <ul className="space-y-2.5">
              {sessions.slice(0, 4).map((m) => {
                const c = state.connections.find((x) => x.id === m.connectionId)
                const partner = c ? findTeam(state, partnerId(c, me.id)) : undefined
                return <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-ok/30 bg-ok-soft/40 px-4 py-3"><Icon name="check" className="size-4 text-ok" /><div className="min-w-0 flex-1"><p className="font-medium">With {partner?.name ?? 'a partner'}</p><p className="text-sm text-muted">{formatInZone(m.startsAt, me.timeZone)} your time · confirmed by both teams</p></div><Link to={`/dashboard?tab=connections#${m.connectionId}`} className="text-sm font-medium text-accent hover:underline">Open</Link></li>
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="digest-h">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 id="digest-h" className="text-xl font-semibold">Digest preview</h2><Link to="/digest" className="text-sm font-medium text-accent hover:underline">Full digest</Link></div>
          <div className="rounded-2xl border border-line bg-card px-4 py-2 shadow-card">
            {digestItems.length === 0 ? <p className="py-3 text-sm text-muted">Nothing to report yet.</p> : <ul className="divide-y divide-line">{digestItems.map((i) => <DigestItemRow key={i.id} item={i} />)}</ul>}
          </div>
          <p className="mt-2 text-[12.5px] text-muted">Updated {relativeTime(digest.generatedAt)}. Built from your records only. Suggestions are marked and are not commitments.</p>
        </section>
      </div>

      <section aria-labelledby="profile-h">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 id="profile-h" className="text-xl font-semibold">My profile</h2><ButtonLink to="/preferences?tab=team" variant="secondary" size="sm">Edit defaults</ButtonLink></div>
        <ProfilePreview team={me} showPrivate />
      </section>
    </div>
  )
}
