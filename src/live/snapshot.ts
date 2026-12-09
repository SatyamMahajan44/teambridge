import { STATE_VERSION } from '../data/defaults'
import type { AppNotification, ConnectionTask, AppState, IndividualPrefs, LiveViewer, PerAccount } from '../types'
import {
  connectionFromRow,
  conversationFromRow,
  helpRequestFromRow,
  helpResponseFromRow,
  meetingFromRow,
  memberFromRow,
  messageFromRow,
  reportFromRow,
  teamFromRow,
} from './rows'
import type { Row } from './rows'
import { circleFromRow, eventFromRow, followupFromRow, journeyFromRow, registrationFromRow, reviewFromRow, reviewMeetingFromRow, topicFromRow } from './seasonRows'
import type { CircleRows, ReviewRows } from './seasonRows'
import type { SeasonState } from '../state/season/types'
import { placesNeeded } from '../lib/events'
import { communityState, EMPTY_COMMUNITY_SNAPSHOT } from './communityRows'
import type { CommunitySnapshot } from './communityRows'
import { circleHref, reviewAcceptsFeedback, reviewHref } from '../state/season/selectors'

/** Everything the signed-in user may read, exactly as row-level security returned it. */
export interface Snapshot {
  readonly userId: string
  readonly profile: Row | null
  readonly isModerator: boolean
  readonly memberships: readonly Row[]
  readonly teams: readonly Row[]
  readonly privates: readonly Row[]
  readonly members: readonly Row[]
  readonly profiles: readonly Row[]
  readonly connections: readonly Row[]
  readonly privateTasks: readonly Row[]
  readonly meetings: readonly Row[]
  readonly conversations: readonly Row[]
  readonly reads: readonly Row[]
  readonly messages: readonly Row[]
  readonly helpRequests: readonly Row[]
  readonly helpResponses: readonly Row[]
  readonly reports: readonly Row[]
  readonly blocks: readonly Row[]
  readonly season: SeasonSnapshot
  readonly community: CommunitySnapshot
}

/** Rows for workshops, events, design reviews, Build Circles, journeys and follow-ups. */
export interface SeasonSnapshot {
  readonly topics: readonly Row[]
  readonly interest: readonly Row[]
  readonly events: readonly Row[]
  readonly joinInfo: readonly Row[]
  readonly registrations: readonly Row[]
  readonly attendance: readonly Row[]
  readonly reviews: readonly Row[]
  readonly reviewPosts: readonly Row[]
  readonly reviewOffers: readonly Row[]
  readonly reviewMarks: readonly Row[]
  readonly reviewMeetings: readonly Row[]
  readonly circles: readonly Row[]
  readonly circleMembers: readonly Row[]
  readonly circleRequests: readonly Row[]
  readonly circlePosts: readonly Row[]
  readonly circleSlots: readonly Row[]
  readonly circleResponses: readonly Row[]
  readonly journeys: readonly Row[]
  readonly followups: readonly Row[]
}

export const EMPTY_SEASON: SeasonSnapshot = {
  topics: [], interest: [], events: [], joinInfo: [], registrations: [], attendance: [], reviews: [], reviewPosts: [], reviewOffers: [], reviewMarks: [],
  reviewMeetings: [], circles: [], circleMembers: [], circleRequests: [], circlePosts: [], circleSlots: [], circleResponses: [], journeys: [], followups: [],
}

/** Per-person settings kept on this device: the team being viewed, preferences and saved items. */
export interface LocalSettings {
  readonly activeTeamId?: string
  readonly organizerActive?: boolean
  readonly prefs?: Readonly<Record<string, IndividualPrefs>>
  readonly savedTeams?: PerAccount
  readonly savedRequests?: PerAccount
  readonly savedEvents?: PerAccount
}

export const EMPTY_SNAPSHOT = (userId: string): Snapshot => ({
  userId, profile: null, isModerator: false, memberships: [], teams: [], privates: [], members: [], profiles: [], connections: [],
  privateTasks: [], meetings: [], conversations: [], reads: [], messages: [], helpRequests: [], helpResponses: [], reports: [], blocks: [], season: EMPTY_SEASON,
  community: EMPTY_COMMUNITY_SNAPSHOT,
})

export function viewerFrom(snap: Snapshot): LiveViewer | undefined {
  if (!snap.profile) return undefined
  const roles: Record<string, 'owner' | 'coach' | 'mentor'> = {}
  for (const m of snap.memberships) if (m.user_id === snap.userId) roles[String(m.team_id)] = m.role as 'owner' | 'coach' | 'mentor'
  return {
    userId: snap.userId,
    displayName: String(snap.profile.display_name ?? ''),
    roleKind: snap.profile.role_kind === 'mentor' || snap.profile.role_kind === 'student' ? snap.profile.role_kind : 'coach',
    isModerator: snap.isModerator,
    roles,
  }
}

/** Events with attendance that the viewer cannot see row by row folded into each event's count. */
function seasonEvents(season: SeasonSnapshot) {
  const registrations = season.registrations.map(registrationFromRow)
  const joinInfo = new Map(season.joinInfo.map((j) => [String(j.event_id), String(j.join_info ?? '')]))
  const places = new Map(season.attendance.map((a) => [String(a.event_id), Number(a.places ?? 0)]))
  const events = season.events.map((r) => {
    const id = String(r.id)
    const unit = { capacityUnit: r.capacity_unit === 'people' ? 'people' as const : 'teams' as const }
    const visible = registrations.filter((x) => x.eventId === id && x.status === 'going').reduce((sum, x) => sum + placesNeeded(unit, x), 0)
    return eventFromRow(r, joinInfo.get(id), (places.get(id) ?? visible) - visible)
  })
  return { events: events.sort((a, b) => a.startsAt.localeCompare(b.startsAt)), registrations }
}

function seasonState(season: SeasonSnapshot): SeasonState {
  const reviewRows: ReviewRows = { posts: season.reviewPosts, offers: season.reviewOffers, marks: season.reviewMarks }
  const circleRows: CircleRows = { members: season.circleMembers, requests: season.circleRequests, posts: season.circlePosts, slots: season.circleSlots, responses: season.circleResponses }
  const newest = <T extends { readonly at: string }>(list: T[]) => list.sort((a, b) => b.at.localeCompare(a.at))
  return {
    reviews: newest(season.reviews.map((r) => reviewFromRow(r, reviewRows))),
    circles: newest(season.circles.map((c) => circleFromRow(c, circleRows))),
    journeys: season.journeys.map(journeyFromRow),
    topics: newest(season.topics.map((t) => topicFromRow(t, season.interest))),
    followups: newest(season.followups.map(followupFromRow)),
  }
}

/** Notifications are derived from what is waiting, so every member of a team sees the same list. */
function deriveNotifications(state: Omit<AppState, 'notifications'>, active: string): AppNotification[] {
  const name = (id: string) => state.teams.find((t) => t.id === id)?.name ?? 'A team'
  const out: AppNotification[] = []
  for (const c of state.connections) {
    if (c.status === 'pending' && c.toTeamId === active) out.push({ id: `n-req-${c.id}`, teamId: active, kind: 'request', title: `${name(c.fromTeamId)} sent a connection request`, body: c.goal, href: `/dashboard?tab=requests#${c.id}`, createdAt: c.createdAt })
  }
  for (const convo of state.conversations) {
    if (!convo.teamIds.includes(active)) continue
    const lastRead = convo.lastReadAt[active] ?? ''
    const unread = state.messages.filter((m) => m.conversationId === convo.id && m.senderTeamId !== active && m.createdAt > lastRead)
    const latest = unread[unread.length - 1]
    if (latest) out.push({ id: `n-msg-${convo.id}`, teamId: active, kind: 'message', title: `New message from ${name(convo.teamIds.find((t) => t !== active) ?? '')}`, body: latest.body.slice(0, 120), href: `/messages/${convo.id}`, createdAt: latest.createdAt })
  }
  for (const c of state.season.circles) {
    if (c.archived) continue
    for (const q of c.requests) {
      if (q.status !== 'pending') continue
      if (q.kind === 'invitation' && q.teamId === active) out.push({ id: `n-cir-${c.id}`, teamId: active, kind: 'circle', title: 'You were invited to a Build Circle', body: c.name, href: circleHref(c.id), createdAt: q.at })
      if (q.kind === 'application' && c.facilitator === active) out.push({ id: `n-cir-${c.id}-${q.teamId}`, teamId: active, kind: 'circle', title: `${name(q.teamId)} applied to join your circle`, body: c.name, href: circleHref(c.id), createdAt: q.at })
    }
  }
  for (const r of state.season.reviews) {
    const invite = r.invited.find((i) => i.teamId === active)
    if (invite && reviewAcceptsFeedback(r) && !r.feedback.some((p) => p.teamId === active)) {
      out.push({ id: `n-rev-${r.id}`, teamId: active, kind: 'review', title: `${name(r.teamId)} requested your design review`, body: r.title, href: reviewHref(r.id), createdAt: invite.at })
    }
  }
  for (const e of state.events) {
    const owner = e.hostTeamId ?? e.external?.submittedByTeamId
    const note = e.reviewNotes[e.reviewNotes.length - 1]
    if (owner === active && (e.status === 'changes-requested' || e.status === 'declined') && note) {
      out.push({ id: `n-ev-${e.id}`, teamId: active, kind: 'event-review', title: `Moderator review: “${e.topic}” ${e.status === 'declined' ? 'declined' : 'needs changes'}`, body: note.note ?? '', href: `/events/${e.id}`, createdAt: note.at })
    }
    const change = e.changes[e.changes.length - 1]
    if (owner !== active && change && state.registrations.some((x) => x.eventId === e.id && x.teamId === active && x.status !== 'cancelled')) {
      out.push({ id: `n-evc-${e.id}`, teamId: active, kind: change.type === 'cancelled' ? 'event-cancelled' : 'event-change', title: `${change.type === 'cancelled' ? 'Cancelled' : 'Changed'}: ${e.topic}`, body: change.note ?? '', href: `/events/${e.id}`, createdAt: change.at })
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function buildLiveState(snap: Snapshot, local: LocalSettings = {}, now: Date = new Date()): AppState {
  const viewer = viewerFrom(snap)
  const myTeams = Object.keys(viewer?.roles ?? {})
  const activeTeamId = local.activeTeamId && myTeams.includes(local.activeTeamId) ? local.activeTeamId : (myTeams[0] ?? '')
  const privById = new Map(snap.privates.map((p) => [String(p.team_id), p]))
  const nameById = new Map(snap.profiles.map((p) => [String(p.id), String(p.display_name ?? '')]))
  const privateTasksFor = (connectionId: string): ConnectionTask[] =>
    snap.privateTasks.filter((t) => t.connection_id === connectionId && myTeams.includes(String(t.team_id))).map((t) => ({ ...(t.task as ConnectionTask), id: String(t.id), private: true }))

  const { events, registrations } = seasonEvents(snap.season)
  const blocked: Record<string, string[]> = {}
  for (const b of snap.blocks) (blocked[String(b.blocker_team_id)] ??= []).push(String(b.blocked_team_id))

  const base: Omit<AppState, 'notifications'> = {
    viewer,
    version: STATE_VERSION,
    seededAt: now.toISOString(),
    activeTeamId,
    accountIds: myTeams,
    organizerActive: Boolean(viewer?.isModerator && local.organizerActive),
    teams: snap.teams.map((t) => teamFromRow(t, privById.get(String(t.id)))),
    members: snap.members.map((m) => memberFromRow(m, nameById.get(String(m.user_id)) ?? '')),
    connections: snap.connections.map((c) => connectionFromRow(c, privateTasksFor(String(c.id)))),
    meetings: [...snap.meetings.map(meetingFromRow), ...snap.season.reviewMeetings.map(reviewMeetingFromRow)],
    conversations: snap.conversations.map((c) => conversationFromRow(c, snap.reads)),
    messages: snap.messages.map(messageFromRow).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    helpRequests: snap.helpRequests.map(helpRequestFromRow).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    helpResponses: snap.helpResponses.map(helpResponseFromRow),
    events,
    registrations,
    savedTeams: local.savedTeams ?? {},
    savedRequests: local.savedRequests ?? {},
    savedEvents: local.savedEvents ?? {},
    blocked,
    reports: snap.reports.map(reportFromRow),
    prefs: local.prefs ?? {},
    season: seasonState(snap.season),
    community: communityState(snap.community),
  }
  return { ...base, notifications: activeTeamId ? deriveNotifications(base, activeTeamId) : [] }
}
