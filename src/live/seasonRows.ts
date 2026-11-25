import type { BuildCircle, CircleEntry, CircleSlot, DesignReview, Followup, Journey, ReviewPost, TeamPost, TopicRequest } from '../state/season/types'
import type { CommunityEvent, Meeting, Registration } from '../types'
import { arr, iso, optIso, optStr, str, undef } from './rows'
import type { Row } from './rows'

/**
 * Mappers for the season tables (supabase/migrations/20261125000000_season.sql). Owner-written
 * fields travel in a `details` document; each team's contributions live in their own rows.
 */
type Doc = Record<string, unknown>
const doc = (v: unknown): Doc => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Doc) : {})
const pickKeys = <T extends object>(source: T, keys: readonly (keyof T)[]): Doc => {
  const out: Doc = {}
  for (const k of keys) if (source[k] !== undefined) out[k as string] = source[k]
  return out
}

// ───────────────────────── Events ─────────────────────────

const EVENT_DETAIL_KEYS = ['description', 'language', 'difficulty', 'durationMinutes', 'format', 'locationNote', 'prerequisites', 'equipment', 'joining', 'materials', 'skill'] as const

export const eventOwner = (e: CommunityEvent): string => e.hostTeamId ?? e.external?.submittedByTeamId ?? ''

export function eventToRow(e: CommunityEvent): Row {
  const details = pickKeys(e, EVENT_DETAIL_KEYS)
  // The submitting team is the row's owner column, so it is not repeated in the document.
  if (e.external) details.external = Object.fromEntries(Object.entries(e.external).filter(([k]) => k !== 'submittedByTeamId'))
  return {
    id: e.id, kind: e.kind, status: e.status, owner_team_id: eventOwner(e), topic_request_id: undef(e.topicRequestId), topic: e.topic,
    starts_at: e.startsAt, time_zone: e.timeZone, capacity: e.capacity, capacity_unit: e.capacityUnit, details, changes: e.changes, review_notes: e.reviewNotes,
  }
}

/** `placesElsewhere` is attendance the viewer cannot see row by row (other teams' registrations). */
export function eventFromRow(r: Row, joinInfo: string | undefined, placesElsewhere: number): CommunityEvent {
  const d = doc(r.details)
  const owner = str(r.owner_team_id)
  const kind = r.kind === 'external' ? 'external' : 'hosted'
  const external = d.external ? { ...(doc(d.external) as unknown as NonNullable<CommunityEvent['external']>), submittedByTeamId: owner } : undefined
  return {
    id: str(r.id),
    topicRequestId: optStr(r.topic_request_id),
    kind,
    status: r.status as CommunityEvent['status'],
    topic: str(r.topic),
    description: str(d.description),
    hostTeamId: kind === 'hosted' ? owner : undefined,
    language: str(d.language) || 'English',
    difficulty: (d.difficulty as CommunityEvent['difficulty']) ?? 'beginner',
    startsAt: iso(r.starts_at),
    timeZone: str(r.time_zone),
    durationMinutes: Number(d.durationMinutes ?? 60),
    format: d.format === 'in-person' ? 'in-person' : 'online',
    locationNote: optStr(d.locationNote),
    prerequisites: str(d.prerequisites),
    equipment: str(d.equipment),
    capacity: Number(r.capacity),
    capacityUnit: r.capacity_unit === 'people' ? 'people' : 'teams',
    baseAttendees: Math.max(0, placesElsewhere),
    joining: (d.joining as CommunityEvent['joining']) ?? 'to-be-announced',
    joinInfo: joinInfo ?? '',
    materials: arr(d.materials),
    skill: d.skill as CommunityEvent['skill'],
    external,
    changes: arr(r.changes),
    reviewNotes: arr(r.review_notes),
    createdAt: iso(r.created_at),
  }
}

export const registrationFromRow = (r: Row): Registration => ({
  id: str(r.id), eventId: str(r.event_id), teamId: str(r.team_id), status: r.status as Registration['status'],
  participants: r.participants === null || r.participants === undefined ? undefined : Number(r.participants), createdAt: iso(r.created_at),
})

export const registrationToRow = (r: Registration): Row => ({ id: r.id, event_id: r.eventId, team_id: r.teamId, status: 'going', participants: undef(r.participants) })

// ───────────────────────── Workshop topics ─────────────────────────

export const topicToRow = (t: TopicRequest): Row => ({
  id: t.id, team_id: t.teamId, title: t.title, details: { goal: t.goal, difficulty: t.difficulty, languages: t.languages, times: t.times, setup: t.setup },
})

export function topicFromRow(r: Row, interest: readonly Row[]): TopicRequest {
  const d = doc(r.details)
  return {
    id: str(r.id), teamId: str(r.team_id), title: str(r.title), goal: str(d.goal), difficulty: (d.difficulty as TopicRequest['difficulty']) ?? 'beginner',
    languages: arr(d.languages), times: str(d.times), setup: str(d.setup), at: iso(r.created_at),
    interest: interest.filter((i) => i.topic_id === r.id).map((i) => ({ teamId: str(i.team_id), language: str(i.language), timeZone: str(i.time_zone), times: str(i.times), host: Boolean(i.host) })),
  }
}

// ───────────────────────── Design reviews ─────────────────────────

const REVIEW_DETAIL_KEYS = ['category', 'question', 'goal', 'approach', 'constraints', 'alternatives', 'tests', 'observations', 'season', 'versions', 'links', 'attachments', 'due', 'language', 'helpId'] as const

export const reviewToRow = (r: DesignReview): Row => ({
  id: r.id, team_id: r.teamId, title: r.title, status: r.status, visibility: r.visibility, invited: r.invited, details: pickKeys(r, REVIEW_DETAIL_KEYS), results: r.results,
})

export const reviewPostToRow = (reviewId: string, p: ReviewPost): Row => ({
  id: p.id, review_id: reviewId, team_id: p.teamId, kind: p.kind, body: p.body, structure: undef(p.structure), reply_to: undef(p.replyTo), attachments: undef(p.attachments), helpful: false,
})

const reviewPostFromRow = (r: Row): ReviewPost => ({
  id: str(r.id), teamId: str(r.team_id), body: str(r.body), at: iso(r.created_at), kind: r.kind as ReviewPost['kind'],
  structure: (r.structure as ReviewPost['structure']) ?? undefined, replyTo: optStr(r.reply_to), attachments: (r.attachments as ReviewPost['attachments']) ?? undefined, helpful: Boolean(r.helpful),
})

export interface ReviewRows {
  readonly posts: readonly Row[]
  readonly offers: readonly Row[]
  readonly marks: readonly Row[]
}

export function reviewFromRow(r: Row, rows: ReviewRows): DesignReview {
  const d = doc(r.details)
  const of = (list: readonly Row[]) => list.filter((x) => x.review_id === r.id)
  const marks = (kind: string) => of(rows.marks).filter((m) => m.kind === kind).map((m) => str(m.team_id))
  return {
    id: str(r.id), teamId: str(r.team_id), title: str(r.title), status: r.status as DesignReview['status'], visibility: r.visibility === 'private' ? 'private' : 'public',
    category: (d.category as DesignReview['category']) ?? 'mechanical', question: str(d.question), goal: str(d.goal), approach: str(d.approach),
    constraints: str(d.constraints), alternatives: str(d.alternatives), tests: str(d.tests), observations: str(d.observations), season: str(d.season),
    versions: str(d.versions), links: arr(d.links), attachments: arr(d.attachments), due: str(d.due), language: str(d.language) || 'English', helpId: optStr(d.helpId),
    at: iso(r.created_at), invited: arr(r.invited), results: arr(r.results),
    offers: of(rows.offers).map((o) => str(o.team_id)),
    feedback: of(rows.posts).map(reviewPostFromRow).sort((a, b) => a.at.localeCompare(b.at)),
    saved: marks('saved'),
    followers: marks('follow'),
  }
}

/** Review sessions share the meeting screens, under a `review-session:<review>:<peer>` connection id. */
export const REVIEW_SESSION = 'review-session:'

export function reviewMeetingParts(m: Meeting): { readonly reviewId: string; readonly peerTeamId: string } | null {
  const [namespace, reviewId, peerTeamId] = m.connectionId.split(':')
  return `${namespace}:` === REVIEW_SESSION && reviewId && peerTeamId ? { reviewId, peerTeamId } : null
}

export function reviewMeetingToRow(m: Meeting, reviewId: string, peerTeamId: string): Row {
  return {
    id: m.id, review_id: reviewId, peer_team_id: peerTeamId, proposed_by_team_id: m.proposedByTeamId, starts_at: m.startsAt, duration_minutes: m.durationMinutes,
    link: m.link && /^https:\/\//.test(m.link) ? m.link : null, note: undef(m.note), status: m.status, responded_at: undef(m.respondedAt), superseded_by: undef(m.supersededBy), replaces: undef(m.replaces),
  }
}

export const reviewMeetingFromRow = (r: Row): Meeting => ({
  id: str(r.id), connectionId: `${REVIEW_SESSION}${str(r.review_id)}:${str(r.peer_team_id)}`, proposedByTeamId: str(r.proposed_by_team_id), startsAt: iso(r.starts_at),
  durationMinutes: Number(r.duration_minutes), link: optStr(r.link), note: optStr(r.note), status: r.status as Meeting['status'], createdAt: iso(r.created_at),
  respondedAt: optIso(r.responded_at), supersededBy: optStr(r.superseded_by), replaces: optStr(r.replaces),
})

// ───────────────────────── Build Circles ─────────────────────────

const CIRCLE_DETAIL_KEYS = ['purpose', 'type', 'topics', 'languages', 'rhythm', 'format', 'region', 'experience', 'commitment', 'agenda'] as const

export const circleToRow = (c: BuildCircle): Row => ({
  id: c.id, facilitator_team_id: c.facilitator, name: c.name, capacity: c.capacity, joining: c.joining, archived: c.archived, details: pickKeys(c, CIRCLE_DETAIL_KEYS),
})

export const circlePostToRow = (circleId: string, p: TeamPost | CircleEntry): Row => {
  const entry = 'kind' in p ? p : undefined
  return {
    id: p.id, circle_id: circleId, team_id: p.teamId, kind: entry?.kind ?? 'discussion', body: p.body, link: undef(entry?.link),
    owner_team_id: undef(entry?.ownerId), attachments: undef(p.attachments),
  }
}

export const circleSlotToRow = (circleId: string, s: CircleSlot, proposer: string): Row => ({
  id: s.id, circle_id: circleId, proposed_by_team_id: proposer, starts_at: s.startsAt, duration_minutes: s.durationMinutes, status: 'proposed', replaces: undef(s.replaces),
})

export interface CircleRows {
  readonly members: readonly Row[]
  readonly requests: readonly Row[]
  readonly posts: readonly Row[]
  readonly slots: readonly Row[]
  readonly responses: readonly Row[]
}

export function circleFromRow(r: Row, rows: CircleRows): BuildCircle {
  const d = doc(r.details)
  const id = str(r.id)
  const members = rows.members.filter((m) => m.circle_id === id)
  const posts = rows.posts.filter((p) => p.circle_id === id).sort((a, b) => iso(a.created_at).localeCompare(iso(b.created_at)))
  const post = (p: Row): TeamPost => ({ id: str(p.id), teamId: str(p.team_id), body: str(p.body), at: iso(p.created_at), attachments: (p.attachments as TeamPost['attachments']) ?? undefined })
  const slots = rows.slots.filter((s) => s.circle_id === id).map((s): CircleSlot => ({
    id: str(s.id), startsAt: iso(s.starts_at), durationMinutes: Number(s.duration_minutes), status: s.status as CircleSlot['status'], at: iso(s.created_at),
    facilitatorId: optStr(s.facilitator_team_id), replaces: optStr(s.replaces),
    responses: Object.fromEntries(rows.responses.filter((x) => x.slot_id === s.id).map((x) => [str(x.team_id), x.response === 'no' ? 'no' : 'yes'])),
  }))
  return {
    id, facilitator: str(r.facilitator_team_id), name: str(r.name), capacity: Number(r.capacity), joining: r.joining === 'invite' ? 'invite' : 'open', archived: Boolean(r.archived),
    purpose: str(d.purpose), type: (d.type as BuildCircle['type']) ?? 'mixed', topics: str(d.topics), languages: arr(d.languages),
    rhythm: (d.rhythm as BuildCircle['rhythm']) ?? { day: 'sat', time: '16:00', zone: 'UTC' }, format: d.format === 'in-person' ? 'in-person' : 'remote',
    region: str(d.region), experience: arr(d.experience), commitment: str(d.commitment), agenda: str(d.agenda),
    at: iso(r.updated_at ?? r.created_at),
    memberCount: Number(r.member_count ?? members.length),
    members: members.map((m) => str(m.team_id)),
    publicMembers: members.filter((m) => m.public).map((m) => str(m.team_id)),
    requests: rows.requests.filter((q) => q.circle_id === id).map((q) => ({ teamId: str(q.team_id), kind: q.kind === 'invitation' ? 'invitation' : 'application', status: q.status as BuildCircle['requests'][number]['status'], at: iso(q.created_at) })),
    posts: posts.filter((p) => p.kind === 'discussion').map(post),
    entries: posts.filter((p) => p.kind !== 'discussion').map((p): CircleEntry => ({ ...post(p), kind: p.kind as CircleEntry['kind'], link: optStr(p.link), ownerId: optStr(p.owner_team_id), done: Boolean(p.done) })),
    slots,
  }
}

// ───────────────────────── Journeys and follow-ups ─────────────────────────

export const journeyToRow = (j: Journey): Row => {
  const { teamId, ...plan } = j
  return { team_id: teamId, plan }
}

export const journeyFromRow = (r: Row): Journey => ({ ...(doc(r.plan) as unknown as Omit<Journey, 'teamId'>), milestones: arr(doc(r.plan).milestones), teamId: str(r.team_id) })

const FOLLOWUP_DETAIL_KEYS = ['adapted', 'why', 'tested', 'results', 'limits', 'link', 'attachments'] as const

export const followupToRow = (f: Followup): Row => ({ id: f.id, team_id: f.teamId, source: f.source, published: f.published, details: pickKeys(f, FOLLOWUP_DETAIL_KEYS) })

export function followupFromRow(r: Row): Followup {
  const d = doc(r.details)
  return {
    id: str(r.id), teamId: str(r.team_id), source: r.source as Followup['source'], published: Boolean(r.published), at: iso(r.updated_at ?? r.created_at),
    adapted: str(d.adapted), why: str(d.why), tested: str(d.tested), results: str(d.results), limits: str(d.limits), link: str(d.link), attachments: arr(d.attachments),
  }
}
