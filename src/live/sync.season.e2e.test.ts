import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Action } from '../state/actions'
import { reducer } from '../state/reducer'
import { emptyCircle, emptyJourney, emptyReview } from '../state/season/defaults'
import type { BuildCircle, DesignReview } from '../state/season/types'
import { createSeedState } from '../test/fixtures/seed'
import type { AppState, CommunityEvent } from '../types'
import { planSync } from './diff'
import { buildLiveState } from './snapshot'
import { loadSnapshot, pushOps } from './sync'
import { createTeam, createTestDb, pgBackend } from './testDb'
import type { TestDb } from './testDb'

/**
 * The season features end to end: the app's reducer, the sync planner, and the production migrations
 * with row-level security, as real signed-in people. What one team does must reach the other team
 * through the database alone.
 */
let db: TestDb
let alice: string, bob: string, carol: string, mo: string
const now = () => new Date().toISOString()
const soon = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()

async function view(user: string, activeTeamId?: string, organizerActive = false): Promise<AppState> {
  return buildLiveState(await loadSnapshot(pgBackend(db, user), user), { activeTeamId, organizerActive })
}

async function act(user: string, activeTeamId: string, ...actions: Action[]) {
  const before = await view(user, activeTeamId)
  const after = actions.reduce(reducer, before)
  const ops = planSync(before, after)
  const result = await pushOps(pgBackend(db, user), ops)
  return { ops, failed: result.failed.map((f) => `${f.op.kind} ${f.op.table}: ${f.message}`) }
}

const review = (over: Partial<DesignReview>): DesignReview => ({
  ...emptyReview('English'), id: 'rv-1', teamId: 'alpha', title: 'Intake double-feeds', question: 'Why do two samples enter at once?', goal: 'One sample at a time',
  approach: 'Compliant wheels with a stop', status: 'open', at: now(), invited: [], offers: [], feedback: [], results: [], saved: [], followers: [], ...over,
})

const circle = (over: Partial<BuildCircle>): BuildCircle => ({
  ...emptyCircle('Asia/Dubai', ['English']), id: 'ci-1', name: 'Rookie programmers', purpose: 'Get driving reliably', topics: 'Drive code', commitment: 'One call a fortnight',
  facilitator: 'alpha', members: [], publicMembers: [], requests: [], archived: false, at: now(), agenda: 'Wins, blockers', posts: [], entries: [], slots: [], ...over,
})

beforeAll(async () => {
  db = await createTestDb()
  alice = await db.user('alice')
  bob = await db.user('bob')
  carol = await db.user('carol')
  mo = await db.user('mo')
  await db.admin('insert into public.moderators (user_id) values ($1)', [mo])
  await createTeam(db, alice, 'alpha')
  await createTeam(db, bob, 'bravo')
  await createTeam(db, carol, 'charlie')
}, 60_000)

afterAll(async () => { await db.close() })

describe('design reviews', () => {
  it('publishes a review, takes feedback from another team and lets only the owner mark it helpful', async () => {
    expect((await act(alice, 'alpha', { type: 'reviewCreate', review: review({}) })).failed).toEqual([])
    const bobView = await view(bob, 'bravo')
    expect(bobView.season.reviews.map((r) => r.id)).toEqual(['rv-1'])

    const post = { id: 'p-1', teamId: 'bravo', kind: 'feedback' as const, body: 'Add a hard stop above the wheels', at: now() }
    expect((await act(bob, 'bravo', { type: 'reviewPost', id: 'rv-1', post }, { type: 'reviewToggle', id: 'rv-1', key: 'followers' })).failed).toEqual([])
    const aliceView = await view(alice, 'alpha')
    const mine = aliceView.season.reviews[0]
    expect(mine).toMatchObject({ status: 'reviewing', followers: ['bravo'] })
    expect(mine.feedback.map((p) => [p.teamId, p.body])).toEqual([['bravo', 'Add a hard stop above the wheels']])

    expect((await act(alice, 'alpha', { type: 'reviewHelpful', id: 'rv-1', postId: 'p-1' })).failed).toEqual([])
    expect((await view(bob, 'bravo')).season.reviews[0].feedback[0].helpful).toBe(true)
  })

  it('keeps a private review between the team and the teams it invites, including live sessions', async () => {
    await act(alice, 'alpha', { type: 'reviewCreate', review: review({ id: 'rv-private', visibility: 'private' }) })
    expect((await view(bob, 'bravo')).season.reviews.some((r) => r.id === 'rv-private')).toBe(false)
    expect((await act(alice, 'alpha', { type: 'reviewInvite', id: 'rv-private', teamId: 'bravo', mode: 'live', at: now() })).failed).toEqual([])
    expect((await view(bob, 'bravo')).season.reviews.some((r) => r.id === 'rv-private')).toBe(true)
    expect((await view(carol, 'charlie')).season.reviews.some((r) => r.id === 'rv-private')).toBe(false)

    const meeting = { id: 'rs-1', connectionId: 'review-session:rv-private:bravo', proposedByTeamId: 'alpha', startsAt: soon(2), durationMinutes: 45, status: 'proposed' as const, createdAt: now() }
    expect((await act(alice, 'alpha', { type: 'proposeMeeting', meeting })).failed).toEqual([])
    expect((await act(bob, 'bravo', { type: 'respondMeeting', id: 'rs-1', response: 'accept', byTeamId: 'bravo', at: now() })).failed).toEqual([])
    expect((await view(alice, 'alpha')).meetings.find((m) => m.id === 'rs-1')).toMatchObject({ status: 'confirmed', connectionId: 'review-session:rv-private:bravo' })
  })
})

describe('Build Circles', () => {
  it('runs a circle from application to a confirmed meeting', async () => {
    expect((await act(alice, 'alpha', { type: 'circleCreate', circle: circle({}) })).failed).toEqual([])
    const outside = (await view(carol, 'charlie')).season.circles[0]
    expect(outside).toMatchObject({ id: 'ci-1', memberCount: 1, members: [] })

    expect((await act(bob, 'bravo', { type: 'circleApply', id: 'ci-1', at: now() })).failed).toEqual([])
    expect((await act(alice, 'alpha', { type: 'circleDecide', id: 'ci-1', teamId: 'bravo', accept: true, at: now() })).failed).toEqual([])
    const bobCircle = (await view(bob, 'bravo')).season.circles[0]
    expect(bobCircle.members.sort()).toEqual(['alpha', 'bravo'])

    const slot = { id: 'sl-1', startsAt: soon(3), durationMinutes: 60, responses: {}, status: 'proposed' as const, at: now() }
    const posted = await act(bob, 'bravo',
      { type: 'circlePost', id: 'ci-1', post: { id: 'cp-1', teamId: 'bravo', body: 'Our drive code is on GitHub', at: now() } },
      { type: 'circleSlot', id: 'ci-1', slot }, { type: 'circleVote', id: 'ci-1', slot: 'sl-1', response: 'yes', at: now() }, { type: 'circlePublic', id: 'ci-1', at: now() })
    expect(posted.failed).toEqual([])
    expect((await act(alice, 'alpha', { type: 'circleMeeting', id: 'ci-1', slot: 'sl-1', status: 'confirmed', at: now() })).failed).toEqual([])

    const final = (await view(alice, 'alpha')).season.circles[0]
    expect(final.posts.map((p) => p.body)).toEqual(['Our drive code is on GitHub'])
    expect(final.slots[0]).toMatchObject({ status: 'confirmed', responses: { bravo: 'yes' } })
    expect(final.publicMembers).toEqual(['bravo'])
    expect((await view(carol, 'charlie')).season.circles[0]).toMatchObject({ memberCount: 2, members: ['bravo'], posts: [] })
  })
})

describe('workshops and events', () => {
  const template = createSeedState().events.find((e) => e.kind === 'hosted')!
  const workshop: CommunityEvent = { ...template, id: 'ev-1', hostTeamId: 'alpha', topicRequestId: undefined, external: undefined, startsAt: soon(10), capacity: 1, capacityUnit: 'teams', joinInfo: 'https://meet.example.org/abc', status: 'pending-review', changes: [], reviewNotes: [], createdAt: now() }

  it('goes through moderator review, fills its one place and keeps the link for the registered team', async () => {
    expect((await act(alice, 'alpha', { type: 'submitEvent', event: workshop })).failed).toEqual([])
    expect((await view(bob, 'bravo')).events).toEqual([])

    const before = await view(mo, '', true)
    const after = reducer(before, { type: 'reviewEvent', id: 'ev-1', action: 'approve', note: 'Looks good', at: now() })
    expect((await pushOps(pgBackend(db, mo), planSync(before, after))).failed).toEqual([])

    expect((await act(bob, 'bravo', { type: 'registerForEvent', id: 'reg-b', eventId: 'ev-1', teamId: 'bravo', at: now() })).failed).toEqual([])
    expect((await act(carol, 'charlie', { type: 'registerForEvent', id: 'reg-c', eventId: 'ev-1', teamId: 'charlie', at: now() })).failed).toEqual([])
    const bobView = await view(bob, 'bravo')
    expect(bobView.events[0]).toMatchObject({ status: 'approved', joinInfo: 'https://meet.example.org/abc', baseAttendees: 0 })
    expect(bobView.registrations).toEqual([expect.objectContaining({ teamId: 'bravo', status: 'going' })])
    const carolView = await view(carol, 'charlie')
    expect(carolView.events[0]).toMatchObject({ joinInfo: '', baseAttendees: 1 })
    expect(carolView.registrations[0].status).toBe('waitlist')

    expect((await act(bob, 'bravo', { type: 'cancelRegistration', eventId: 'ev-1', teamId: 'bravo', at: now() })).failed).toEqual([])
    expect((await view(carol, 'charlie')).registrations[0].status).toBe('going')
  })
})

describe('journeys, topics and follow-ups', () => {
  it('saves a journey for the team only and shares topic interest', async () => {
    const journey = { ...emptyJourney('alpha'), goal: 'Drive reliably by January' }
    expect((await act(alice, 'alpha', { type: 'journeySave', journey })).failed).toEqual([])
    expect((await view(alice, 'alpha')).season.journeys[0]).toMatchObject({ teamId: 'alpha', goal: 'Drive reliably by January' })
    expect((await view(bob, 'bravo')).season.journeys).toEqual([])

    const topic = { id: 'tp-1', teamId: 'bravo', title: 'Road Runner basics', goal: 'Tune a first path', difficulty: 'beginner' as const, languages: ['English'], times: 'Weekends', setup: '', at: now(), interest: [] }
    expect((await act(bob, 'bravo', { type: 'topicCreate', topic })).failed).toEqual([])
    expect((await act(alice, 'alpha', { type: 'topicInterest', id: 'tp-1', interest: { language: 'English', timeZone: 'Asia/Dubai', times: 'Saturdays', host: true }, at: now() })).failed).toEqual([])
    expect((await view(carol, 'charlie')).season.topics[0].interest).toEqual([{ teamId: 'alpha', language: 'English', timeZone: 'Asia/Dubai', times: 'Saturdays', host: true }])
  })

  it('publishes a follow-up that credits a public review', async () => {
    const followup = { id: 'fu-1', teamId: 'bravo', source: { kind: 'review' as const, id: 'rv-1', teamId: 'alpha' }, adapted: 'Hard stop', why: 'Double feeds', tested: '20 cycles', results: 'No double feeds', limits: 'Slower intake', link: '', attachments: [], published: true, at: now() }
    expect((await act(bob, 'bravo', { type: 'followupSave', followup })).failed).toEqual([])
    expect((await view(carol, 'charlie')).season.followups.map((f) => f.id)).toEqual(['fu-1'])
  })
})
