import type { BuildCircle, DesignReview } from '../state/season/types'
import type { AppState } from '../types'
import type { SyncOp } from './diff'
import type { Row } from './rows'
import {
  circlePostToRow,
  circleSlotToRow,
  circleToRow,
  eventOwner,
  eventToRow,
  followupToRow,
  journeyToRow,
  registrationToRow,
  reviewMeetingParts,
  reviewMeetingToRow,
  reviewPostToRow,
  reviewToRow,
  topicToRow,
} from './seasonRows'

/**
 * Writes for the season features. Like planSync, each team only sends its own changes; changes the
 * reducer made on other teams' behalf (a promoted waitlist place, a review moved to "reviewing")
 * are made by the database itself and arrive on the next refresh.
 */
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const byId = <T extends { readonly id: string }>(list: readonly T[]): Map<string, T> => new Map(list.map((x) => [x.id, x]))
const without = (row: Row, ...keys: string[]): Row => Object.fromEntries(Object.entries(row).filter(([k]) => !keys.includes(k)))

interface Context {
  readonly ops: SyncOp[]
  readonly mine: ReadonlySet<string>
  readonly actor: string
  readonly moderator: boolean
}

function topics(prev: AppState, next: AppState, { ops, mine }: Context): void {
  const before = byId(prev.season.topics)
  for (const t of next.season.topics) {
    const old = before.get(t.id)
    if (!old && mine.has(t.teamId)) ops.push({ table: 'workshop_topics', kind: 'insert', row: topicToRow(t) })
    for (const team of mine) {
      const was = old?.interest.find((i) => i.teamId === team)
      const now = t.interest.find((i) => i.teamId === team)
      if (now && !same(was, now)) ops.push({ table: 'topic_interest', kind: 'upsert', row: { topic_id: t.id, team_id: team, language: now.language, time_zone: now.timeZone, times: now.times, host: now.host }, onConflict: 'topic_id,team_id' })
      if (was && !now) ops.push({ table: 'topic_interest', kind: 'delete', match: { topic_id: t.id, team_id: team } })
    }
  }
}

function events(prev: AppState, next: AppState, { ops, mine, moderator }: Context): void {
  const before = byId(prev.events)
  for (const e of next.events) {
    const old = before.get(e.id)
    const owned = mine.has(eventOwner(e))
    if (!old) {
      if (!owned) continue
      ops.push({ table: 'events', kind: 'insert', row: eventToRow(e) })
      if (e.joinInfo) ops.push({ table: 'event_join_info', kind: 'insert', row: { event_id: e.id, join_info: e.joinInfo } })
      continue
    }
    if (!owned && !moderator) continue
    const row = eventToRow(e)
    if (!same(eventToRow(old), row)) ops.push({ table: 'events', kind: 'update', match: { id: e.id }, row: without(row, 'id', 'kind', 'owner_team_id', 'topic_request_id') })
    if (old.joinInfo !== e.joinInfo) ops.push({ table: 'event_join_info', kind: 'upsert', row: { event_id: e.id, join_info: e.joinInfo }, onConflict: 'event_id' })
  }
  const registrations = byId(prev.registrations)
  for (const r of next.registrations) {
    if (!mine.has(r.teamId)) continue
    const old = registrations.get(r.id)
    if (!old) ops.push({ table: 'event_registrations', kind: 'insert', row: registrationToRow(r) })
    else if (old.status !== 'cancelled' && r.status === 'cancelled') ops.push({ table: 'event_registrations', kind: 'update', match: { id: r.id }, row: { status: 'cancelled' } })
  }
}

function reviewMarks(old: DesignReview | undefined, r: DesignReview, ops: SyncOp[], mine: ReadonlySet<string>): void {
  for (const [key, kind] of [['saved', 'saved'], ['followers', 'follow']] as const) {
    for (const team of mine) {
      const was = old?.[key].includes(team) ?? false
      const now = r[key].includes(team)
      if (now && !was) ops.push({ table: 'review_marks', kind: 'insert', row: { review_id: r.id, team_id: team, kind } })
      if (was && !now) ops.push({ table: 'review_marks', kind: 'delete', match: { review_id: r.id, team_id: team, kind } })
    }
  }
}

function reviews(prev: AppState, next: AppState, { ops, mine }: Context): void {
  const before = byId(prev.season.reviews)
  for (const r of next.season.reviews) {
    const old = before.get(r.id)
    const owned = mine.has(r.teamId)
    if (!old && owned) ops.push({ table: 'design_reviews', kind: 'insert', row: { ...reviewToRow(r), invited: [], results: [] } })
    if (owned && !same(old ? reviewToRow(old) : { ...reviewToRow(r), invited: [], results: [] }, reviewToRow(r))) {
      ops.push({ table: 'design_reviews', kind: 'update', match: { id: r.id }, row: without(reviewToRow(r), 'id', 'team_id') })
    }
    const posts = byId(old?.feedback ?? [])
    for (const p of r.feedback) {
      const was = posts.get(p.id)
      if (!was && mine.has(p.teamId)) ops.push({ table: 'review_posts', kind: 'insert', row: reviewPostToRow(r.id, p) })
      else if (was && owned && Boolean(was.helpful) !== Boolean(p.helpful)) ops.push({ table: 'review_posts', kind: 'update', match: { id: p.id }, row: { helpful: Boolean(p.helpful) } })
    }
    for (const team of r.offers) if (mine.has(team) && !old?.offers.includes(team)) ops.push({ table: 'review_offers', kind: 'insert', row: { review_id: r.id, team_id: team } })
    reviewMarks(old, r, ops, mine)
  }

  // Live review sessions, between the reviewing team and one invited team.
  const reviewTeams = new Map(next.season.reviews.map((r) => [r.id, r.teamId]))
  const meetings = byId(prev.meetings)
  for (const m of next.meetings) {
    const parts = reviewMeetingParts(m)
    if (!parts || !(mine.has(parts.peerTeamId) || mine.has(reviewTeams.get(parts.reviewId) ?? ''))) continue
    const old = meetings.get(m.id)
    const row = reviewMeetingToRow(m, parts.reviewId, parts.peerTeamId)
    if (!old) ops.push({ table: 'review_meetings', kind: 'insert', row })
    else if (!same(reviewMeetingToRow(old, parts.reviewId, parts.peerTeamId), row)) {
      ops.push({ table: 'review_meetings', kind: 'update', match: { id: m.id }, row: { status: row.status, responded_at: row.responded_at, superseded_by: row.superseded_by, link: row.link, note: row.note } })
    }
  }
}

function circleMembership(old: BuildCircle, c: BuildCircle, { ops, mine }: Context): void {
  for (const team of mine) {
    if (old.members.includes(team) && !c.members.includes(team)) ops.push({ table: 'circle_members', kind: 'delete', match: { circle_id: c.id, team_id: team } })
    else if (c.members.includes(team) && old.publicMembers.includes(team) !== c.publicMembers.includes(team)) {
      ops.push({ table: 'circle_members', kind: 'update', match: { circle_id: c.id, team_id: team }, row: { public: c.publicMembers.includes(team) } })
    }
  }
  const key = (q: BuildCircle['requests'][number]) => `${q.teamId}|${q.kind}|${q.at}`
  const requests = new Map(old.requests.map((q) => [key(q), q]))
  const facilitating = mine.has(old.facilitator)
  for (const q of c.requests) {
    const was = requests.get(key(q))
    if (!was && ((q.kind === 'application' && mine.has(q.teamId)) || (q.kind === 'invitation' && facilitating))) {
      ops.push({ table: 'circle_requests', kind: 'insert', row: { circle_id: c.id, team_id: q.teamId, kind: q.kind, status: 'pending' } })
    } else if (was && was.status === 'pending' && q.status !== 'pending' && (facilitating || mine.has(q.teamId))) {
      ops.push({ table: 'circle_requests', kind: 'update', match: { circle_id: c.id, team_id: q.teamId, status: 'pending' }, row: { status: q.status } })
    }
  }
}

function circleWork(old: BuildCircle | undefined, c: BuildCircle, { ops, mine, actor }: Context): void {
  const known = new Set([...(old?.posts ?? []), ...(old?.entries ?? [])].map((p) => p.id))
  for (const p of [...c.posts, ...c.entries]) if (!known.has(p.id) && mine.has(p.teamId)) ops.push({ table: 'circle_posts', kind: 'insert', row: circlePostToRow(c.id, p) })
  const entries = byId(old?.entries ?? [])
  for (const e of c.entries) {
    const was = entries.get(e.id)
    if (was && Boolean(was.done) !== Boolean(e.done)) ops.push({ table: 'circle_posts', kind: 'update', match: { id: e.id }, row: { done: Boolean(e.done) } })
  }
  const slots = byId(old?.slots ?? [])
  const facilitating = mine.has(old?.facilitator ?? c.facilitator)
  for (const s of c.slots) {
    const was = slots.get(s.id)
    if (!was) ops.push({ table: 'circle_slots', kind: 'insert', row: circleSlotToRow(c.id, s, actor) })
    else if (facilitating && (was.status !== s.status || was.facilitatorId !== s.facilitatorId)) {
      ops.push({ table: 'circle_slots', kind: 'update', match: { id: s.id }, row: { status: s.status, facilitator_team_id: s.facilitatorId ?? null } })
    }
    for (const team of mine) {
      const answer = s.responses[team]
      if (answer && answer !== was?.responses[team]) ops.push({ table: 'circle_slot_responses', kind: 'upsert', row: { slot_id: s.id, team_id: team, response: answer }, onConflict: 'slot_id,team_id' })
    }
  }
}

function circles(prev: AppState, next: AppState, ctx: Context): void {
  const before = byId(prev.season.circles)
  for (const c of next.season.circles) {
    const old = before.get(c.id)
    if (!old) {
      if (!ctx.mine.has(c.facilitator)) continue
      ctx.ops.push({ table: 'circles', kind: 'insert', row: circleToRow(c) })
      circleWork(undefined, c, ctx)
      continue
    }
    // Slots are written before the circle row, so archiving (which closes the circle) comes last.
    circleWork(old, c, ctx)
    circleMembership(old, c, ctx)
    const row = circleToRow(c)
    if ((ctx.mine.has(old.facilitator) || (ctx.moderator && c.archived)) && !same(circleToRow(old), row)) {
      ctx.ops.push({ table: 'circles', kind: 'update', match: { id: c.id }, row: without(row, 'id') })
    }
  }
}

function personal(prev: AppState, next: AppState, { ops, mine }: Context): void {
  for (const j of next.season.journeys) {
    if (!mine.has(j.teamId)) continue
    if (!same(prev.season.journeys.find((x) => x.teamId === j.teamId), j)) ops.push({ table: 'journeys', kind: 'upsert', row: journeyToRow(j), onConflict: 'team_id' })
  }
  const before = byId(prev.season.followups)
  for (const f of next.season.followups) {
    if (!mine.has(f.teamId)) continue
    const old = before.get(f.id)
    if (!old) ops.push({ table: 'followups', kind: 'insert', row: followupToRow(f) })
    else if (!same(followupToRow(old), followupToRow(f))) ops.push({ table: 'followups', kind: 'update', match: { id: f.id }, row: without(followupToRow(f), 'id', 'team_id') })
  }
}

export function planSeasonSync(prev: AppState, next: AppState): SyncOp[] {
  const ctx: Context = { ops: [], mine: new Set(next.accountIds), actor: next.activeTeamId, moderator: Boolean(next.viewer?.isModerator && next.organizerActive) }
  topics(prev, next, ctx)
  events(prev, next, ctx)
  reviews(prev, next, ctx)
  circles(prev, next, ctx)
  personal(prev, next, ctx)
  return ctx.ops
}
