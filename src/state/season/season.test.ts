import { describe, expect, it } from 'vitest'
import { createSeedState } from '../../data/seed'
import { loadState, saveState, clearState, STORAGE_KEY } from '../../data/storage'
import { attentionFor } from '../attention'
import { buildDigest } from '../digest'
import { reducer } from '../reducer'
import { attendanceFor, canSeeReview, circleDiscussion, journeyProgress, publicSource, reviewMeetingContexts, suggestedCircleSlots } from './selectors'

const now = new Date('2026-11-20T12:00:00Z')
const at = now.toISOString()
const seed = () => createSeedState(now)
const as = (state: ReturnType<typeof seed>, teamId: string) => reducer(state, { type: 'switchAccount', teamId })

describe('season collaboration', () => {
  it('keeps private reviews out of unrelated and organizer accounts', () => {
    const state = seed()
    const review = state.season.reviews.find((r) => r.visibility === 'private')!
    expect(canSeeReview(review, review.teamId)).toBe(true)
    expect(canSeeReview(review, review.invited[0].teamId)).toBe(true)
    expect(canSeeReview(review, 'sierra-madre-steel')).toBe(false)
    expect(attentionFor(state, 'sierra-madre-steel', now).some((item) => item.href.endsWith(review.id))).toBe(false)
    expect(JSON.stringify(buildDigest(state, 'sierra-madre-steel', now))).not.toContain(review.id)
  })

  it('enforces ownership and transitions through testing, completion and reopening', () => {
    const state = seed()
    const review = state.season.reviews.find((r) => r.status === 'testing')!
    const complete = { type: 'reviewStatus', id: review.id, status: 'completed', at } as const
    expect(reducer(as(state, 'sierra-madre-steel'), complete).season.reviews).toEqual(state.season.reviews)
    const closed = reducer(as(state, review.teamId), complete)
    expect(closed.season.reviews.find((r) => r.id === review.id)?.status).toBe('completed')
    expect(reducer(closed, { ...complete, status: 'open' }).season.reviews.find((r) => r.id === review.id)?.status).toBe('open')
  })

  it('tracks a private live proposal without creating a mentorship and rejects an unrelated accept', () => {
    const state = seed()
    const review = state.season.reviews.find((r) => r.visibility === 'private')!
    const reviewer = review.invited[0].teamId
    const context = reviewMeetingContexts(state, review, review.teamId)[0]
    const proposed = reducer(as(state, review.teamId), { type: 'proposeMeeting', meeting: {
      id: 'live-review', connectionId: context.id, proposedByTeamId: review.teamId, startsAt: '2026-11-21T12:00:00Z',
      status: 'proposed', durationMinutes: 60, createdAt: at,
    } })
    expect(proposed.connections).toEqual(state.connections)
    expect(attentionFor(proposed, reviewer, now).some((item) => item.href === context.href && item.needsAction)).toBe(true)
    expect(JSON.stringify(buildDigest(proposed, 'jade-axis', now))).not.toContain(context.href)
    const reply = { type: 'respondMeeting', id: 'live-review', response: 'accept', byTeamId: reviewer, at } as const
    expect(reducer(as(proposed, 'jade-axis'), reply).meetings.find((m) => m.id === 'live-review')?.status).toBe('proposed')
    const accepted = reducer(as(proposed, reviewer), reply)
    expect(accepted.meetings.find((m) => m.id === 'live-review')?.status).toBe('confirmed')
    const organizer = reducer(accepted, { type: 'setOrganizer', active: true })
    expect(JSON.stringify(buildDigest(organizer, reviewer, now))).not.toContain(context.href)
  })

  it('rejects a public adaptation of a private review and enforces source attribution', () => {
    const state = seed()
    const review = state.season.reviews.find((r) => r.visibility === 'private')!
    const byTeam = as(state, review.invited[0].teamId)
    const f = { ...state.season.followups[0], id: 'private-result', teamId: byTeam.activeTeamId, source: { kind: 'review', id: review.id, teamId: review.teamId } } as const
    expect(reducer(byTeam, { type: 'followupSave', followup: f }).season.followups).toEqual(state.season.followups)
    const draft = reducer(byTeam, { type: 'followupSave', followup: { ...f, published: false } })
    expect(draft.season.followups[0].id).toBe('private-result')
    expect(publicSource(draft, f.source)).toBe(false)
    expect(reducer(byTeam, { type: 'followupSave', followup: { ...f, source: { ...f.source, teamId: 'jade-axis' } } }).season.followups).toEqual(state.season.followups)
  })

  it('opens discussion only after approval and removes access on leaving', () => {
    const state = seed()
    const circle = state.season.circles[0]
    const teamId = circle.requests.find((r) => r.status === 'pending')!.teamId
    expect(circleDiscussion(circle, teamId)).toBeNull()
    const message = { type: 'circlePost', id: circle.id, post: { id: 'member-post', teamId, body: 'We tested a small change.', at } } as const
    expect(reducer(as(state, teamId), message).season.circles[0].posts).toEqual(circle.posts)
    const accepted = reducer(as(state, circle.facilitator), { type: 'circleDecide', id: circle.id, teamId, accept: true, at })
    expect(circleDiscussion(accepted.season.circles[0], teamId)).not.toBeNull()
    const posted = reducer(as(accepted, teamId), message)
    expect(circleDiscussion(posted.season.circles[0], teamId)?.some((p) => p.id === 'member-post')).toBe(true)
    const left = reducer(posted, { type: 'circleLeave', id: circle.id, at })
    expect(circleDiscussion(left.season.circles[0], teamId)).toBeNull()
  })

  it('distinguishes listed overlap from explicit attendance', () => {
    const state = seed()
    const circle = state.season.circles[1]
    const slot = circle.slots[0]
    const attendance = attendanceFor(state, circle, slot)
    expect(attendance.available.length).toBeGreaterThan(0)
    expect(attendance.available.length).toBeLessThan(circle.members.length)
    expect(attendance.yes.length).toBeLessThan(circle.members.length)
    expect(attendance.yes.length + attendance.no.length + attendance.pending.length).toBe(circle.members.length)
  })

  it('lets a facilitator confirm partial attendance, name a session lead, and notify unavailable members', () => {
    const state = seed()
    const circle = state.season.circles[1]
    const first = circle.slots[0]
    const missing = attendanceFor(state, circle, first).no[0]
    const decision = { type: 'circleMeeting', id: circle.id, slot: first.id, status: 'confirmed', facilitatorId: 'savanna-circuit', at } as const
    expect(reducer(as(state, missing), decision).season.circles[1].slots).toEqual(circle.slots)
    const confirmed = reducer(as(state, circle.facilitator), decision)
    expect(confirmed.season.circles[1].slots[0]).toMatchObject({ status: 'confirmed', facilitatorId: 'savanna-circuit' })
    expect(confirmed.season.circles[1].slots[1].status).toBe('superseded')
    expect(confirmed.notifications.some((n) => n.teamId === missing && n.title === 'Circle meeting confirmed')).toBe(true)
    expect(JSON.stringify(buildDigest(confirmed, missing, now))).toContain('You indicated unavailable')
    const future = suggestedCircleSlots(state.teams.filter((t) => circle.members.includes(t.id)), now)
    expect(future.length).toBeGreaterThan(0)
    expect(future.every((s) => s.available > 0 && s.available <= circle.members.length && Date.parse(s.startsAt) >= +now)).toBe(true)
  })

  it('counts only selected journey milestones and permits reopening', () => {
    const state = seed()
    const journey = state.season.journeys[0]
    const done = journey.milestones.find((m) => m.status === 'completed')!
    const next = reducer(as(state, journey.teamId), { type: 'journeySave', journey: { ...journey, milestones: journey.milestones.map((m) => m.id === done.id ? { ...m, status: 'in-progress' } : { ...m, status: 'skipped' }) } })
    expect(journeyProgress(next.season.journeys[0])).toEqual({ completed: 0, selected: 1 })
  })

  it('upserts interest without RSVP and notifies only interested teams upon approval', () => {
    const state = seed()
    const topic = state.season.topics[0]
    const teamId = 'sierra-madre-steel'
    const input = { type: 'topicInterest', id: topic.id, interest: { language: 'Spanish', timeZone: 'America/Mexico_City', times: 'Friday', host: false }, at } as const
    const first = reducer(as(state, teamId), input)
    const edited = reducer(first, { ...input, interest: { ...input.interest, times: 'Saturday' } })
    expect(edited.season.topics[0].interest.filter((r) => r.teamId === teamId)).toHaveLength(1)
    expect(edited.registrations).toEqual(state.registrations)
    const event = { ...state.events.find((e) => e.kind === 'hosted')!, id: 'test-demand-event', hostTeamId: 'jade-axis', topicRequestId: topic.id }
    const pending = reducer(as(edited, 'jade-axis'), { type: 'submitEvent', event })
    const decision = { type: 'reviewEvent', id: event.id, action: 'approve', note: '', at } as const
    expect(reducer(pending, decision).events.find((e) => e.id === event.id)?.status).toBe('pending-review')
    const approved = reducer(reducer(pending, { type: 'setOrganizer', active: true }), decision)
    expect(approved.notifications.some((n) => n.teamId === teamId && n.href === '/events/test-demand-event')).toBe(true)
    expect(JSON.stringify(buildDigest(approved, teamId, now))).toContain('/events/test-demand-event')
    expect(approved.registrations).toEqual(state.registrations)
    expect(approved.notifications.some((n) => n.teamId === 'coral-coast-robotics' && n.href === '/events/test-demand-event')).toBe(false)
    const withdrawn = reducer(as(approved, teamId), { ...input, interest: null })
    expect(withdrawn.season.topics[0].interest.some((i) => i.teamId === teamId)).toBe(false)
  })

  it('migrates v2 without dropping existing data, persists new records and resets', () => {
    const { season, ...previous } = seed()
    const data = new Map([[STORAGE_KEY, JSON.stringify({ ...previous, version: 2, savedEvents: { uforce: ['existing'] } })]])
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v) }, removeItem: (k: string) => { data.delete(k) } }
    const migrated = loadState(storage, now)
    expect(migrated.savedEvents.uforce).toEqual(['existing'])
    expect(migrated.season.reviews).toHaveLength(season.reviews.length)
    expect(saveState({ ...migrated, season: { ...migrated.season, reviews: [] } }, storage)).toBe(true)
    expect(loadState(storage, now).season.reviews).toEqual([])
    clearState(storage)
    expect(loadState(storage, now).season.reviews).toEqual(season.reviews)
  })
})
