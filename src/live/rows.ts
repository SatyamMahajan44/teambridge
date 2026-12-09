import type { Connection, ConnectionTask, Conversation, HelpRequest, HelpResponse, Meeting, MemberRole, Message, Report, Team, TeamMember } from '../types'
import * as json from './jsonFields'
import { isValidTimeZone } from '../lib/time'

/**
 * Pure mappers between database rows (supabase/migrations) and the app's data model. Columns that
 * the database sets itself (created_by, verification, sender_user_id, reporter_user_id...) are never
 * sent from here: triggers and row-level security decide them.
 */
export type Row = Record<string, unknown>

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const optStr = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined)
// PostgreSQL text[] may contain null elements; never let them reach string operations in the UI.
const arr = <T extends string>(v: unknown): T[] => (Array.isArray(v) ? v.filter((item): item is T => typeof item === 'string') : [])
/** Timestamps arrive as ISO strings from the Supabase API (and as Date objects from a direct Postgres driver). */
const optIso = (v: unknown): string | undefined => {
  if (typeof v !== 'string' && !(v instanceof Date)) return undefined
  const date = new Date(v)
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined
}
const iso = (v: unknown): string => optIso(v) ?? new Date(0).toISOString()
const undef = <T>(v: T | undefined): T | null => (v === undefined ? null : v)

// ───────────────────────── Teams ─────────────────────────

export function teamFromRow(r: Row, priv?: Row): Team {
  return {
    id: str(r.id),
    name: str(r.name),
    number: optStr(r.number),
    kind: 'user',
    country: str(r.country),
    city: str(r.city),
    timeZone: isValidTimeZone(str(r.time_zone)) ? str(r.time_zone) : 'UTC',
    languages: arr(r.languages),
    seasonsActive: Number(r.seasons_active ?? 0),
    experience: r.experience as Team['experience'],
    about: str(r.about),
    offers: arr(r.offers),
    needs: arr(r.needs),
    hardware: arr(r.hardware),
    programming: r.programming as Team['programming'],
    tools: arr(r.tools),
    sdkVersion: optStr(r.sdk_version),
    libraryVersions: json.parseJson(json.stringMap, r.library_versions, {}),
    mode: r.mode as Team['mode'],
    schedule: json.parseJson(json.schedule, r.schedule, { windows: [], exceptions: [] }),
    capacity: Number(r.capacity ?? 0),
    oneTimeHelp: Boolean(r.one_time_help),
    mentoringPaused: Boolean(r.mentoring_paused),
    supportTypes: arr(r.support_types),
    workshopInterests: json.parseJson(json.interests, r.workshop_interests, { topics: [], levels: [] }) as Team['workshopInterests'],
    lookingFor: json.parseJson(json.lookingFor.optional(), r.looking_for, undefined),
    resources: json.parseItems(json.resource, r.resources),
    acceptingRequests: Boolean(r.accepting_requests),
    contactEmail: priv ? str(priv.contact_email) : undefined,
    coachConfirmed: priv ? Boolean(priv.coach_confirmed) : undefined,
    placeholderProfile: false,
    lastActiveAt: optIso(r.last_active_at),
    availabilityConfirmedAt: optIso(r.availability_confirmed_at),
    capacityUpdatedAt: optIso(r.capacity_updated_at),
    verification: (r.verification as Team['verification']) ?? 'pending',
  }
}

export function teamToRow(t: Team): Row {
  return {
    id: t.id,
    name: t.name,
    number: t.number && /^\d{1,6}$/.test(t.number) ? t.number : null,
    country: t.country,
    city: t.city,
    time_zone: t.timeZone,
    languages: t.languages,
    seasons_active: t.seasonsActive,
    experience: t.experience,
    about: t.about,
    offers: t.offers,
    needs: t.needs,
    hardware: t.hardware,
    programming: t.programming,
    tools: t.tools,
    sdk_version: undef(t.sdkVersion),
    library_versions: t.libraryVersions,
    mode: t.mode,
    schedule: t.schedule,
    capacity: t.capacity,
    one_time_help: t.oneTimeHelp,
    mentoring_paused: t.mentoringPaused,
    support_types: t.supportTypes,
    workshop_interests: t.workshopInterests,
    looking_for: undef(t.lookingFor),
    resources: t.resources,
    accepting_requests: t.acceptingRequests,
    last_active_at: undef(t.lastActiveAt),
    availability_confirmed_at: undef(t.availabilityConfirmedAt),
    capacity_updated_at: undef(t.capacityUpdatedAt),
  }
}

export const teamPrivateToRow = (t: Team): Row => ({ team_id: t.id, contact_email: t.contactEmail ?? '', coach_confirmed: Boolean(t.coachConfirmed) })

const MEMBER_ROLE: Record<string, MemberRole> = { owner: 'owner', coach: 'coach', mentor: 'member' }

export function memberFromRow(r: Row, displayName: string): TeamMember {
  return { id: str(r.user_id), teamId: str(r.team_id), displayName: displayName || 'Team member', role: MEMBER_ROLE[str(r.role)] ?? 'member', status: 'active', addedAt: iso(r.added_at) }
}

// ───────────────────────── Connections and meetings ─────────────────────────

export function connectionFromRow(r: Row, privateTasks: readonly ConnectionTask[] = []): Connection {
  return {
    id: str(r.id),
    fromTeamId: str(r.from_team_id),
    toTeamId: str(r.to_team_id),
    topic: r.topic as Connection['topic'],
    goal: str(r.goal),
    supportType: r.support_type as Connection['supportType'],
    preferredTimes: str(r.preferred_times),
    requestedTime: json.parseJson(json.requestedTime.optional(), r.requested_time, undefined),
    intro: str(r.intro),
    createdAt: iso(r.created_at),
    status: r.status as Connection['status'],
    expiresAt: optIso(r.expires_at),
    helpRequestId: optStr(r.help_request_id),
    sharedGoal: optStr(r.shared_goal),
    nextStep: optStr(r.next_step),
    notes: json.parseItems(json.note, r.notes),
    checkIns: json.parseItems(json.checkIn, r.check_ins),
    tasks: [...json.parseItems(json.task, r.tasks), ...privateTasks],
    reminders: json.parseItems(json.reminder, r.reminders),
    history: json.parseItems(json.history, r.history),
    closedNote: optStr(r.closed_note),
  }
}

/** Shared columns only. Private tasks go to their own table and never into the shared row. */
export function connectionToRow(c: Connection): Row {
  return {
    id: c.id,
    from_team_id: c.fromTeamId,
    to_team_id: c.toTeamId,
    topic: c.topic,
    goal: c.goal,
    support_type: c.supportType,
    preferred_times: c.preferredTimes,
    requested_time: undef(c.requestedTime),
    intro: c.intro,
    status: c.status,
    expires_at: undef(c.expiresAt),
    help_request_id: undef(c.helpRequestId),
    shared_goal: undef(c.sharedGoal),
    next_step: undef(c.nextStep),
    notes: c.notes,
    check_ins: c.checkIns,
    tasks: c.tasks.filter((t) => !t.private),
    reminders: c.reminders,
    history: c.history,
    closed_note: undef(c.closedNote),
  }
}

/** Columns either team may change after the request was sent. */
/** Expiry, requested time and linked help request are fixed when the request is sent (the server sets the expiry). */
export const CONNECTION_MUTABLE = ['status', 'shared_goal', 'next_step', 'notes', 'check_ins', 'tasks', 'reminders', 'history', 'closed_note'] as const

export function meetingFromRow(r: Row): Meeting {
  return {
    id: str(r.id),
    connectionId: str(r.connection_id),
    proposedByTeamId: str(r.proposed_by_team_id),
    startsAt: iso(r.starts_at),
    durationMinutes: Number(r.duration_minutes),
    link: optStr(r.link),
    note: optStr(r.note),
    status: r.status as Meeting['status'],
    createdAt: iso(r.created_at),
    respondedAt: optIso(r.responded_at),
    supersededBy: optStr(r.superseded_by),
    replaces: optStr(r.replaces),
  }
}

export function meetingToRow(m: Meeting): Row {
  return {
    id: m.id,
    connection_id: m.connectionId,
    proposed_by_team_id: m.proposedByTeamId,
    starts_at: m.startsAt,
    duration_minutes: m.durationMinutes,
    link: m.link && /^https:\/\//.test(m.link) ? m.link : null,
    note: undef(m.note),
    status: m.status,
    responded_at: undef(m.respondedAt),
    superseded_by: undef(m.supersededBy),
    replaces: undef(m.replaces),
  }
}

// ───────────────────────── Conversations and messages ─────────────────────────

export function conversationFromRow(r: Row, reads: readonly Row[]): Conversation {
  const mine = reads.filter((x) => x.conversation_id === r.id)
  const lastReadAt: Record<string, string> = {}
  for (const x of mine) {
    const at = optIso(x.last_read_at)
    if (at) lastReadAt[str(x.team_id)] = at
  }
  return {
    id: str(r.id),
    teamIds: [str(r.team_a), str(r.team_b)],
    status: r.status as Conversation['status'],
    requestedBy: str(r.requested_by),
    connectionId: optStr(r.connection_id),
    createdAt: iso(r.created_at),
    statusBeforeBlock: (optStr(r.status_before_block) as Conversation['statusBeforeBlock']) ?? undefined,
    lastReadAt,
    mutedBy: mine.filter((x) => x.muted === true).map((x) => str(x.team_id)),
  }
}

export function conversationToRow(c: Conversation): Row {
  return { id: c.id, team_a: c.teamIds[0], team_b: c.teamIds[1], status: c.status, status_before_block: undef(c.statusBeforeBlock), requested_by: c.requestedBy, connection_id: undef(c.connectionId) }
}

export const conversationReadToRow = (c: Conversation, teamId: string): Row => ({
  conversation_id: c.id,
  team_id: teamId,
  last_read_at: undef(c.lastReadAt[teamId]),
  muted: c.mutedBy.includes(teamId),
})

const ROLE_FROM_DB: Record<string, MemberRole> = { owner: 'owner', coach: 'coach', mentor: 'member' }

export function messageFromRow(r: Row): Message {
  return {
    id: str(r.id),
    conversationId: str(r.conversation_id),
    senderTeamId: r.sender_team_id === null || r.sender_team_id === undefined ? 'system' : str(r.sender_team_id),
    senderRole: typeof r.sender_role === 'string' ? ROLE_FROM_DB[r.sender_role] : undefined,
    body: str(r.body),
    createdAt: iso(r.created_at),
    kind: r.kind === 'system' ? 'system' : 'text',
    attachments: r.attachments == null ? undefined : json.parseItems(json.attachment, r.attachments),
  }
}

/** The database stamps the author, role and time. Simulated replies never exist in live mode. */
export function messageToRow(m: Message): Row {
  const system = m.kind === 'system' || m.senderTeamId === 'system'
  return { id: m.id, conversation_id: m.conversationId, sender_team_id: system ? null : m.senderTeamId, body: m.body, kind: system ? 'system' : 'text', attachments: undef(m.attachments) }
}

// ───────────────────────── Help Board ─────────────────────────

const HELP_DETAIL_KEYS = ['description', 'expected', 'actual', 'tried', 'repoUrl', 'errorOutput', 'hardware', 'environment', 'sdkVersion', 'libraries', 'season', 'supportType', 'context', 'language', 'availabilityNote', 'mode'] as const

export function helpRequestFromRow(r: Row): HelpRequest {
  const d = (r.details as Record<string, unknown>) ?? {}
  return {
    id: str(r.id),
    teamId: str(r.team_id),
    title: str(r.title),
    category: r.category as HelpRequest['category'],
    description: str(d.description),
    expected: optStr(d.expected),
    actual: optStr(d.actual),
    tried: str(d.tried),
    repoUrl: optStr(d.repoUrl),
    errorOutput: optStr(d.errorOutput),
    hardware: optStr(d.hardware),
    environment: optStr(d.environment),
    sdkVersion: optStr(d.sdkVersion),
    libraries: optStr(d.libraries),
    season: optStr(d.season),
    supportType: (d.supportType as HelpRequest['supportType']) ?? 'any',
    context: str(d.context),
    language: str(d.language) || 'English',
    availabilityNote: optStr(d.availabilityNote),
    mode: (d.mode as HelpRequest['mode']) ?? 'remote',
    createdAt: iso(r.created_at),
    status: r.status as HelpRequest['status'],
    acceptedResponseId: optStr(r.accepted_response_id),
    resolutionSummary: optStr(r.resolution_summary),
    solutionPublished: Boolean(r.solution_published),
  }
}

export function helpRequestToRow(h: HelpRequest): Row {
  const details: Record<string, unknown> = {}
  for (const k of HELP_DETAIL_KEYS) if (h[k] !== undefined) details[k] = h[k]
  return { id: h.id, team_id: h.teamId, title: h.title, category: h.category, details, status: h.status, accepted_response_id: undef(h.acceptedResponseId), resolution_summary: undef(h.resolutionSummary), solution_published: Boolean(h.solutionPublished) }
}

export const helpResponseFromRow = (r: Row): HelpResponse => ({ id: str(r.id), requestId: str(r.request_id), teamId: str(r.team_id), message: str(r.message), createdAt: iso(r.created_at), kind: r.kind === 'question' ? 'question' : 'reply', helpful: Boolean(r.helpful) })

export const helpResponseToRow = (h: HelpResponse): Row => ({ id: h.id, request_id: h.requestId, team_id: h.teamId, message: h.message, kind: h.kind, helpful: false })

// ───────────────────────── Reports ─────────────────────────

export const reportFromRow = (r: Row): Report => ({
  id: str(r.id),
  reporterTeamId: str(r.reporter_team_id),
  targetKind: r.target_kind as Report['targetKind'],
  targetId: str(r.target_id),
  targetTeamId: str(r.target_team_id),
  reason: str(r.reason),
  details: str(r.details),
  createdAt: iso(r.created_at),
  status: r.status as Report['status'],
  reviewNote: optStr(r.review_note),
})

export const reportToRow = (r: Report): Row => ({ id: r.id, reporter_team_id: r.reporterTeamId, target_kind: r.targetKind, target_id: r.targetId, target_team_id: r.targetTeamId, reason: r.reason, details: r.details })
