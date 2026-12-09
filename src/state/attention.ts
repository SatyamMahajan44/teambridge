import { seasonAttention } from './season/activity'
import { communityAttention } from './community/attention'
import { skillLabel } from '../data/options'
import { formatInZone } from '../lib/time'
import type { AppState } from '../types'
import { connectionsFor, conversationsFor, findTeam, otherTeam, partnerId, proposalsAwaiting, unreadCount, upcomingConfirmedMeetings } from './selectors'
import { DAY_MS } from './helpers'

export type AttentionKind = 'request' | 'meeting-proposal' | 'unread' | 'conversation-request' | 'workshop-change' | 'check-in' | 'no-reply' | 'upcoming' | 'season' | 'parts' | 'letter'

export interface AttentionItem {
  readonly id: string
  readonly kind: AttentionKind
  readonly title: string
  readonly detail: string
  readonly href: string
  readonly action: string
  /** True for things that block someone else until you act. */
  readonly needsAction: boolean
}

const NO_REPLY_DAYS = 7
const UPCOMING_DAYS = 7

/** What needs this team's attention right now. Built only from existing records; nothing is invented. */
export function attentionFor(state: AppState, account: string, now: Date): AttentionItem[] {
  const items: AttentionItem[] = []
  const name = (id: string) => findTeam(state, id)?.name ?? 'A team'
  const me = findTeam(state, account)
  const conns = connectionsFor(state, account)

  for (const c of conns.incoming) {
    items.push({ id: `req-${c.id}`, kind: 'request', title: `${name(c.fromTeamId)} asked for ${c.supportType === 'one-time' ? 'one-time help' : c.supportType === 'recurring' ? 'ongoing mentorship' : 'a skill exchange'}`, detail: `${skillLabel(c.topic)}: ${c.goal}`, href: '/dashboard?tab=requests', action: 'Review request', needsAction: true })
  }
  for (const m of proposalsAwaiting(state, account)) {
    const c = state.connections.find((x) => x.id === m.connectionId)
    const tz = me?.timeZone ?? 'UTC'
    items.push({ id: `mtg-${m.id}`, kind: 'meeting-proposal', title: `${name(m.proposedByTeamId)} proposed a meeting`, detail: `${formatInZone(m.startsAt, tz)} your time. Not confirmed until you accept.`, href: `/dashboard?tab=connections#${c?.id ?? ''}`, action: 'Respond', needsAction: true })
  }
  for (const c of conversationsFor(state, account)) {
    const unread = unreadCount(state, c, account)
    if (c.status === 'request' && c.requestedBy !== account) {
      items.push({ id: `cvr-${c.id}`, kind: 'conversation-request', title: `${name(otherTeam(c, account))} wants to start a conversation`, detail: 'Accept or decline the conversation request.', href: `/messages/${c.id}`, action: 'Open request', needsAction: true })
    } else if (c.status === 'active' && unread > 0) {
      items.push({ id: `unread-${c.id}`, kind: 'unread', title: `${unread} unread ${unread === 1 ? 'message' : 'messages'} from ${name(otherTeam(c, account))}`, detail: 'Open the conversation to read and reply.', href: `/messages/${c.id}`, action: 'Read', needsAction: false })
    }
  }
  for (const n of state.notifications.filter((x) => x.teamId === account && !x.readAt && (x.kind === 'event-change' || x.kind === 'event-cancelled'))) {
    items.push({ id: `chg-${n.id}`, kind: 'workshop-change', title: n.title, detail: n.body, href: n.href, action: 'See change', needsAction: false })
  }
  for (const c of conns.active) {
    const meetings = state.meetings.filter((m) => m.connectionId === c.id && m.status === 'confirmed')
    const lastEnded = meetings.map((m) => new Date(m.startsAt).getTime() + m.durationMinutes * 60_000).filter((end) => end < now.getTime()).sort((a, b) => b - a)[0]
    const lastCheckIn = c.checkIns[c.checkIns.length - 1]
    if (c.status === 'active' && lastEnded && (!lastCheckIn || new Date(lastCheckIn.createdAt).getTime() < lastEnded)) {
      items.push({ id: `ci-${c.id}`, kind: 'check-in', title: `Log the outcome of your session with ${name(partnerId(c, account))}`, detail: 'A session ended and no check-in has been recorded since.', href: `/dashboard?tab=connections#${c.id}`, action: 'Log check-in', needsAction: false })
    }
  }
  for (const c of conns.outgoing) {
    const age = (now.getTime() - new Date(c.createdAt).getTime()) / DAY_MS
    if (age >= NO_REPLY_DAYS) {
      items.push({ id: `nr-${c.id}`, kind: 'no-reply', title: `No reply from ${name(c.toTeamId)} after ${Math.floor(age)} days`, detail: c.expiresAt ? `The request expires ${formatInZone(c.expiresAt, me?.timeZone ?? 'UTC', false)}. Send a reminder or find another team.` : 'Send a reminder or find another team.', href: `/dashboard?tab=requests#${c.id}`, action: 'Choose next step', needsAction: false })
    }
  }
  for (const m of upcomingConfirmedMeetings(state, account, now)) {
    if (new Date(m.startsAt).getTime() - now.getTime() > UPCOMING_DAYS * DAY_MS) continue
    const c = state.connections.find((x) => x.id === m.connectionId)
    const partner = c ? name(partnerId(c, account)) : 'your partner'
    items.push({ id: `up-${m.id}`, kind: 'upcoming', title: `Confirmed session with ${partner}`, detail: `${formatInZone(m.startsAt, me?.timeZone ?? 'UTC')} your time. Confirmed by both teams.`, href: `/dashboard?tab=connections#${c?.id ?? ''}`, action: 'Open', needsAction: false })
  }
  items.push(...seasonAttention(state, account, now))
  items.push(...communityAttention(state, account, now))
  const order: Record<AttentionKind, number> = { request: 0, 'meeting-proposal': 1, 'conversation-request': 2, unread: 3, 'workshop-change': 4, 'check-in': 5, 'no-reply': 6, upcoming: 7, season: 4, letter: 2, parts: 3 }
  return items.sort((a, b) => Number(b.needsAction) - Number(a.needsAction) || order[a.kind] - order[b.kind])
}
