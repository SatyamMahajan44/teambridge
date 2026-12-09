import { STATE_VERSION } from '../data/seed'
import type { AppNotification, ConnectionTask, DemoState, IndividualPrefs, LiveViewer, PerAccount } from '../types'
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
import { parseItems, task } from './jsonFields'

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
}

/** Per-person settings kept in this browser: the team being viewed, preferences and saved items. */
export interface LocalSettings {
  readonly activeTeamId?: string
  readonly organizerActive?: boolean
  readonly prefs?: Readonly<Record<string, IndividualPrefs>>
  readonly savedTeams?: PerAccount
  readonly savedRequests?: PerAccount
}

export const EMPTY_SNAPSHOT = (userId: string): Snapshot => ({
  userId, profile: null, isModerator: false, memberships: [], teams: [], privates: [], members: [], profiles: [], connections: [],
  privateTasks: [], meetings: [], conversations: [], reads: [], messages: [], helpRequests: [], helpResponses: [], reports: [], blocks: [],
})

export function viewerFrom(snap: Snapshot): LiveViewer | undefined {
  if (!snap.profile) return undefined
  const roles: Record<string, 'owner' | 'coach' | 'mentor'> = {}
  for (const m of snap.memberships) if (m.user_id === snap.userId) roles[String(m.team_id)] = m.role as 'owner' | 'coach' | 'mentor'
  return {
    userId: snap.userId,
    displayName: String(snap.profile.display_name ?? ''),
    roleKind: snap.profile.role_kind === 'mentor' ? 'mentor' : 'coach',
    isModerator: snap.isModerator,
    roles,
  }
}

/** Notifications are derived from what is waiting, so every member of a team sees the same list. */
function deriveNotifications(state: Omit<DemoState, 'notifications'>, active: string): AppNotification[] {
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
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function buildLiveState(snap: Snapshot, local: LocalSettings = {}, now: Date = new Date()): DemoState {
  const viewer = viewerFrom(snap)
  const myTeams = Object.keys(viewer?.roles ?? {})
  const activeTeamId = local.activeTeamId && myTeams.includes(local.activeTeamId) ? local.activeTeamId : (myTeams[0] ?? '')
  const privById = new Map(snap.privates.map((p) => [String(p.team_id), p]))
  const nameById = new Map(snap.profiles.map((p) => [String(p.id), String(p.display_name ?? '')]))
  const privateTasksFor = (connectionId: string): ConnectionTask[] =>
    snap.privateTasks.filter((t) => t.connection_id === connectionId && myTeams.includes(String(t.team_id))).flatMap((t) =>
      parseItems(task, [t.task]).map((value) => ({ ...value, id: String(t.id), private: true })))

  const blocked: Record<string, string[]> = {}
  for (const b of snap.blocks) (blocked[String(b.blocker_team_id)] ??= []).push(String(b.blocked_team_id))

  const base: Omit<DemoState, 'notifications'> = {
    viewer,
    version: STATE_VERSION,
    seededAt: now.toISOString(),
    activeTeamId,
    accountIds: myTeams,
    organizerActive: Boolean(viewer?.isModerator && local.organizerActive),
    teams: snap.teams.map((t) => teamFromRow(t, privById.get(String(t.id)))),
    members: snap.members.map((m) => memberFromRow(m, nameById.get(String(m.user_id)) ?? '')),
    connections: snap.connections.map((c) => connectionFromRow(c, privateTasksFor(String(c.id)))),
    meetings: snap.meetings.map(meetingFromRow),
    conversations: snap.conversations.map((c) => conversationFromRow(c, snap.reads)),
    messages: snap.messages.map(messageFromRow).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    helpRequests: snap.helpRequests.map(helpRequestFromRow).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    helpResponses: snap.helpResponses.map(helpResponseFromRow),
    events: [],
    registrations: [],
    savedTeams: local.savedTeams ?? {},
    savedRequests: local.savedRequests ?? {},
    savedEvents: {},
    blocked,
    reports: snap.reports.map(reportFromRow),
    prefs: local.prefs ?? {},
    digestLog: [],
    season: { reviews: [], circles: [], journeys: [], topics: [], followups: [] },
  }
  return { ...base, notifications: activeTeamId ? deriveNotifications(base, activeTeamId) : [] }
}
