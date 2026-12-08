import { defaultPrefs } from '../data/defaults'
import { supportAvailability } from '../lib/matching'
import { isUpcomingEvent, placesLeft, placesTaken } from '../lib/events'
import type {
  AppNotification,
  CommunityEvent,
  Connection,
  Conversation,
  AppState,
  IndividualPrefs,
  Meeting,
  Message,
  Registration,
  Report,
  SupportType,
  Team,
  TeamMember,
} from '../types'

export const activeTeam = (s: AppState): Team => s.teams.find((t) => t.id === s.activeTeamId) ?? s.teams[0]
export const findTeam = (s: AppState, id: string): Team | undefined => s.teams.find((t) => t.id === id)
export const listFor = (map: AppState['savedTeams'], account: string): readonly string[] => map[account] ?? []
export const blockedIds = (s: AppState): readonly string[] => listFor(s.blocked, s.activeTeamId)

/** True when either team has blocked the other. */
export const isBlockedBetween = (s: AppState, a: string, b: string): boolean => listFor(s.blocked, a).includes(b) || listFor(s.blocked, b).includes(a)

/** Teams visible in discovery for the active account: excludes itself and blocked teams. */
export const discoverableTeams = (s: AppState): readonly Team[] => {
  const blocked = blockedIds(s)
  return s.teams.filter((t) => t.id !== s.activeTeamId && !blocked.includes(t.id))
}

// ───────────────────────── Connections ─────────────────────────

export const OPEN_STATUSES: readonly Connection['status'][] = ['pending', 'active', 'paused']

export interface AccountConnections {
  readonly incoming: readonly Connection[]
  readonly outgoing: readonly Connection[]
  readonly active: readonly Connection[]
  readonly past: readonly Connection[]
}

export function connectionsFor(s: AppState, account: string = s.activeTeamId): AccountConnections {
  const mine = s.connections.filter((c) => c.fromTeamId === account || c.toTeamId === account)
  return {
    incoming: mine.filter((c) => c.status === 'pending' && c.toTeamId === account),
    outgoing: mine.filter((c) => c.status === 'pending' && c.fromTeamId === account),
    active: mine.filter((c) => c.status === 'active' || c.status === 'paused'),
    past: mine.filter((c) => ['declined', 'withdrawn', 'expired', 'completed', 'closed'].includes(c.status)),
  }
}

export const partnerId = (c: Pick<Connection, 'fromTeamId' | 'toTeamId'>, account: string): string => (c.fromTeamId === account ? c.toTeamId : c.fromTeamId)

const between = (c: Pick<Connection, 'fromTeamId' | 'toTeamId'>, a: string, b: string) => (c.fromTeamId === a && c.toTeamId === b) || (c.fromTeamId === b && c.toTeamId === a)

/** An open (pending, active or paused) connection between two teams, if any. */
export function openConnectionBetween(s: AppState, a: string, b: string): Connection | undefined {
  return s.connections.find((c) => OPEN_STATUSES.includes(c.status) && between(c, a, b))
}

export const openConnectionWith = (s: AppState, teamId: string): Connection | undefined => openConnectionBetween(s, s.activeTeamId, teamId)

export interface RequestCheck {
  readonly ok: boolean
  readonly reason?: string
}

/** Single place that decides whether a connection request may be sent. Used by the UI and enforced by the reducer. */
/** Why a team may not start contact yet. The database refuses the same teams, so the app must not claim success. */
export function contactHold(s: AppState, teamId: string): string | undefined {
  const verification = findTeam(s, teamId)?.verification
  if (verification === 'pending') return 'Your team is waiting for verification. You can contact other teams once a moderator confirms it.'
  if (verification === 'suspended') return 'Your team is suspended and cannot contact other teams.'
  return undefined
}

/** Why the active team may not post yet. Moderators acting as organizers are not held. */
export function postingHold(s: AppState): string | undefined {
  if (s.organizerActive) return undefined
  const verification = findTeam(s, s.activeTeamId)?.verification
  if (verification === 'pending') return 'Your team is waiting for verification. You can post once a moderator confirms it.'
  if (verification === 'suspended') return 'Your team is suspended and cannot post.'
  return undefined
}

export function canRequest(s: AppState, fromId: string, toId: string, support: SupportType): RequestCheck {
  const to = findTeam(s, toId)
  if (!to || fromId === toId) return { ok: false, reason: 'Choose another team.' }
  const hold = contactHold(s, fromId)
  if (hold) return { ok: false, reason: hold }
  if (isBlockedBetween(s, fromId, toId)) return { ok: false, reason: 'Requests are not possible between these teams.' }
  if (openConnectionBetween(s, fromId, toId)) return { ok: false, reason: `You already have an open request or connection with ${to.name}.` }
  const available = supportAvailability(to, support)
  return available.ok ? { ok: true } : { ok: false, reason: available.reason }
}

export const nextMeetingFor = (s: AppState, connectionId: string, now: Date = new Date()): Meeting | undefined =>
  s.meetings
    .filter((m) => m.connectionId === connectionId && m.status === 'confirmed' && new Date(m.startsAt).getTime() + m.durationMinutes * 60_000 > now.getTime())
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0]

// ───────────────────────── Meetings ─────────────────────────

export const meetingsOf = (s: AppState, connectionId: string): readonly Meeting[] =>
  s.meetings.filter((m) => m.connectionId === connectionId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))

const meetingParticipants = (s: AppState, m: Meeting): Connection | undefined => s.connections.find((c) => c.id === m.connectionId)

export function meetingsForAccount(s: AppState, account: string): readonly Meeting[] {
  return s.meetings.filter((m) => {
    const c = meetingParticipants(s, m)
    return c !== undefined && (c.fromTeamId === account || c.toTeamId === account)
  })
}

export function upcomingConfirmedMeetings(s: AppState, account: string, now: Date = new Date()): readonly Meeting[] {
  return meetingsForAccount(s, account)
    .filter((m) => m.status === 'confirmed' && new Date(m.startsAt).getTime() + m.durationMinutes * 60_000 > now.getTime())
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
}

/** Proposals waiting for this account's answer. */
export function proposalsAwaiting(s: AppState, account: string): readonly Meeting[] {
  return meetingsForAccount(s, account).filter((m) => m.status === 'proposed' && m.proposedByTeamId !== account)
}

export function proposalsSentBy(s: AppState, account: string): readonly Meeting[] {
  return meetingsForAccount(s, account).filter((m) => m.status === 'proposed' && m.proposedByTeamId === account)
}

// ───────────────────────── Messaging ─────────────────────────

export const conversationId = (a: string, b: string): string => `cv-${[a, b].sort().join('~')}`

export const conversationBetween = (s: AppState, a: string, b: string): Conversation | undefined => s.conversations.find((c) => c.id === conversationId(a, b))

export const otherTeam = (c: Conversation, account: string): string => (c.teamIds[0] === account ? c.teamIds[1] : c.teamIds[0])

export const messagesIn = (s: AppState, conversationIdValue: string): readonly Message[] =>
  s.messages.filter((m) => m.conversationId === conversationIdValue).sort((a, b) => a.createdAt.localeCompare(b.createdAt))

export const lastMessage = (s: AppState, conversationIdValue: string): Message | undefined => {
  const items = messagesIn(s, conversationIdValue)
  return items[items.length - 1]
}

/** Messages from the other team that this account has not opened yet. System notes never count. */
export function unreadCount(s: AppState, c: Conversation, account: string): number {
  const seen = c.lastReadAt[account]
  return s.messages.filter((m) => m.conversationId === c.id && m.kind === 'text' && m.senderTeamId !== account && (!seen || m.createdAt > seen)).length
}

/** Conversations this account can see, newest activity first. Declined ones are hidden. */
export function conversationsFor(s: AppState, account: string): readonly Conversation[] {
  const activity = (c: Conversation) => lastMessage(s, c.id)?.createdAt ?? c.createdAt
  return s.conversations
    .filter((c) => c.teamIds.includes(account) && c.status !== 'declined')
    .sort((a, b) => activity(b).localeCompare(activity(a)))
}

export const totalUnread = (s: AppState, account: string): number => conversationsFor(s, account).reduce((sum, c) => sum + (c.status === 'blocked' ? 0 : unreadCount(s, c, account)), 0)

/** A message counts as read only when the other team has actually opened the conversation after it was sent. */
export function readByOther(c: Conversation, m: Message): boolean {
  const other = c.teamIds.find((t) => t !== m.senderTeamId)
  const seen = other ? c.lastReadAt[other] : undefined
  return Boolean(seen && seen >= m.createdAt)
}

// ───────────────────────── Events ─────────────────────────

export const registrationFor = (s: AppState, eventId: string, teamId: string = s.activeTeamId): Registration | undefined =>
  s.registrations.find((r) => r.eventId === eventId && r.teamId === teamId && r.status !== 'cancelled')

export const findEvent = (s: AppState, id: string): CommunityEvent | undefined => s.events.find((e) => e.id === id)

/** Public listing: approved and cancelled events, plus anything the active team submitted. Organizers see everything. */
export function visibleEvents(s: AppState): readonly CommunityEvent[] {
  return s.events.filter((e) => s.organizerActive || e.status === 'approved' || e.status === 'cancelled' || e.hostTeamId === s.activeTeamId || e.external?.submittedByTeamId === s.activeTeamId)
}

export const eventPlacesTaken = (s: AppState, e: CommunityEvent): number => placesTaken(e, s.registrations)
export const eventPlacesLeft = (s: AppState, e: CommunityEvent): number => placesLeft(e, s.registrations)

export const isUpcoming = (e: CommunityEvent, now: Date = new Date()): boolean => isUpcomingEvent(e, now)

export const savedEventIds = (s: AppState, account: string = s.activeTeamId): readonly string[] => listFor(s.savedEvents, account)

// ───────────────────────── Notifications, preferences, members ─────────────────────────

export const notificationsFor = (s: AppState, account: string): readonly AppNotification[] =>
  s.notifications.filter((n) => n.teamId === account).sort((a, b) => b.createdAt.localeCompare(a.createdAt))

export const prefsFor = (s: AppState, account: string): IndividualPrefs => {
  const team = findTeam(s, account)
  return s.prefs[account] ?? defaultPrefs(team ?? { timeZone: 'UTC', contactEmail: '' })
}

export const membersOf = (s: AppState, teamId: string): readonly TeamMember[] => s.members.filter((m) => m.teamId === teamId)

/**
 * What a moderator may read for a report: the single reported message (never the rest of the
 * conversation), so an unsafe exchange can be seen and interrupted. Only in the moderation view.
 */
export function reportedMessageFor(s: AppState, report: Report): Message | undefined {
  if (!s.organizerActive || report.targetKind !== 'message') return undefined
  return s.messages.find((m) => m.id === report.targetId && m.senderTeamId === report.targetTeamId)
}

/** Youth-protection and safety reports are reviewed first, then oldest first. */
export const URGENT_REPORT_REASONS: readonly string[] = ['youth-protection', 'unsafe']
export function moderationQueue(s: AppState): readonly Report[] {
  const urgent = (r: Report): number => (URGENT_REPORT_REASONS.includes(r.reason) ? 0 : 1)
  return s.reports.filter((r) => r.status === 'open').sort((a, b) => urgent(a) - urgent(b) || a.createdAt.localeCompare(b.createdAt))
}
