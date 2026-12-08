import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTeam, createTestDb } from './testDb'
import type { TestDb } from './testDb'

/**
 * Row-level security for the season features (supabase/migrations/20261125000000_season.sql), run
 * against real Postgres. Alice coaches "alpha", Bob "bravo", Carol "charlie"; Mallory coaches a
 * verified team that should never see into anyone else's private work; Mo is a moderator.
 */
let db: TestDb
let alice: string, bob: string, carol: string, mallory: string, mo: string

const rejects = async (p: Promise<unknown>): Promise<void> => { await expect(p).rejects.toThrow() }
const future = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString()
const ids = (rows: Record<string, unknown>[], key = 'id'): unknown[] => rows.map((r) => r[key])

beforeAll(async () => {
  db = await createTestDb()
  alice = await db.user('alice')
  bob = await db.user('bob')
  carol = await db.user('carol')
  mallory = await db.user('mallory')
  mo = await db.user('mo')
  await db.admin('insert into public.moderators (user_id) values ($1)', [mo])
  await createTeam(db, alice, 'alpha')
  await createTeam(db, bob, 'bravo')
  await createTeam(db, carol, 'charlie')
  await createTeam(db, mallory, 'mallory')
}, 60_000)

afterAll(async () => { await db.close() })

describe('anonymous visitors', () => {
  it('cannot read any season table', async () => {
    for (const table of ['events', 'event_registrations', 'event_join_info', 'event_attendance', 'design_reviews', 'review_posts', 'circles', 'circle_members', 'circle_posts', 'journeys', 'followups', 'workshop_topics']) {
      await rejects(db.as(null, `select * from public.${table}`))
    }
  })
})

describe('workshops and events', () => {
  const submit = (user: string, id: string, team: string, capacity = 2, unit = 'teams') =>
    db.as(user, `insert into public.events (id, kind, status, owner_team_id, topic, starts_at, time_zone, capacity, capacity_unit, details) values ($1, 'hosted', 'approved', $2, 'Intro to odometry', $3, 'Asia/Dubai', $4, $5, '{}')`, [id, team, future(7), capacity, unit])

  it('starts every submission pending, hidden from other teams, and only moderators approve it', async () => {
    await submit(alice, 'ev-1', 'alpha')
    expect(await db.admin(`select status from public.events where id = 'ev-1'`)).toEqual([{ status: 'pending-review' }])
    expect(await db.as(bob, `select id from public.events where id = 'ev-1'`)).toEqual([])
    await rejects(db.as(alice, `update public.events set status = 'approved' where id = 'ev-1'`))
    await rejects(submit(alice, 'ev-forged', 'bravo'))
    await db.as(mo, `update public.events set status = 'approved' where id = 'ev-1'`)
    expect(await db.as(bob, `select id from public.events where id = 'ev-1'`)).toEqual([{ id: 'ev-1' }])
  })

  it('keeps joining details from teams without a confirmed place', async () => {
    await db.as(alice, `insert into public.event_join_info (event_id, join_info) values ('ev-1', 'https://meet.example.org/secret')`)
    await rejects(db.as(bob, `insert into public.event_join_info (event_id, join_info) values ('ev-1', 'x') on conflict (event_id) do update set join_info = 'phishing'`))
    expect(await db.as(bob, `select * from public.event_join_info`)).toEqual([])
    await db.as(bob, `insert into public.event_registrations (id, event_id, team_id, status) values ('reg-b', 'ev-1', 'bravo', 'going')`)
    expect(await db.as(bob, `select join_info from public.event_join_info`)).toEqual([{ join_info: 'https://meet.example.org/secret' }])
  })

  it('decides places on the server, keeps registrations private and promotes the waitlist in order', async () => {
    await rejects(db.as(mallory, `insert into public.event_registrations (id, event_id, team_id, status) values ('reg-x', 'ev-1', 'bravo', 'going')`))
    await db.as(carol, `insert into public.event_registrations (id, event_id, team_id, status) values ('reg-c', 'ev-1', 'charlie', 'going')`)
    await db.as(mallory, `insert into public.event_registrations (id, event_id, team_id, status) values ('reg-m', 'ev-1', 'mallory', 'going')`)
    expect(await db.admin(`select id, status from public.event_registrations order by id`)).toEqual([
      { id: 'reg-b', status: 'going' }, { id: 'reg-c', status: 'going' }, { id: 'reg-m', status: 'waitlist' },
    ])
    expect(ids(await db.as(mallory, 'select id from public.event_registrations'))).toEqual(['reg-m'])
    expect(ids(await db.as(alice, 'select id from public.event_registrations order by id'))).toEqual(['reg-b', 'reg-c', 'reg-m'])
    expect(await db.as(mallory, `select places from public.event_attendance where event_id = 'ev-1'`)).toEqual([{ places: 2 }])
    await rejects(db.as(mallory, `update public.event_registrations set status = 'going' where id = 'reg-m'`))
    await db.as(mallory, `update public.event_registrations set status = 'cancelled' where id = 'reg-c'`).then((rows) => expect(rows).toEqual([]))
    await db.as(carol, `update public.event_registrations set status = 'cancelled' where id = 'reg-c'`)
    expect(await db.admin(`select status from public.event_registrations where id = 'reg-m'`)).toEqual([{ status: 'going' }])
  })

  it('lets the host reschedule an approved event but not quietly rewrite it', async () => {
    await db.as(alice, `update public.events set starts_at = $1 where id = 'ev-1'`, [future(9)])
    await rejects(db.as(alice, `update public.events set topic = 'Something else entirely' where id = 'ev-1'`))
    await db.as(mo, `update public.events set review_notes = '[{"id":"rv-1","action":"approved"}]' where id = 'ev-1'`)
    await rejects(db.as(alice, `update public.events set review_notes = '[]' where id = 'ev-1'`))
    await db.as(bob, `update public.events set status = 'cancelled' where id = 'ev-1'`).then((rows) => expect(rows).toEqual([]))
    expect(await db.admin(`select status from public.events where id = 'ev-1'`)).toEqual([{ status: 'approved' }])
  })
})

describe('design reviews', () => {
  const create = (user: string, id: string, team: string, visibility: string) =>
    db.as(user, `insert into public.design_reviews (id, team_id, title, status, visibility, details) values ($1, $2, 'Intake geometry', 'open', $3, '{}')`, [id, team, visibility])

  it('hides a private review from everyone except the team and the teams it invites', async () => {
    await create(alice, 'rv-private', 'alpha', 'private')
    expect(await db.as(bob, `select id from public.design_reviews where id = 'rv-private'`)).toEqual([])
    await db.as(alice, `update public.design_reviews set invited = $1 where id = 'rv-private'`, [JSON.stringify([{ teamId: 'bravo', mode: 'async', at: new Date().toISOString() }])])
    expect(await db.as(bob, `select id from public.design_reviews where id = 'rv-private'`)).toEqual([{ id: 'rv-private' }])
    expect(await db.as(mallory, `select id from public.design_reviews where id = 'rv-private'`)).toEqual([])
    await rejects(db.as(mallory, `insert into public.review_posts (id, review_id, team_id, kind, body) values ('p-m', 'rv-private', 'mallory', 'feedback', 'hi')`))
  })

  it('does not let other teams edit a review, nor its team review itself', async () => {
    await db.as(bob, `update public.design_reviews set title = 'hijacked' where id = 'rv-private'`).then((rows) => expect(rows).toEqual([]))
    await rejects(db.as(alice, `insert into public.review_posts (id, review_id, team_id, kind, body) values ('p-self', 'rv-private', 'alpha', 'feedback', 'great')`))
  })

  it('moves to reviewing on outside feedback; only the reviewing team marks it helpful; posts never change', async () => {
    await db.as(bob, `insert into public.review_posts (id, review_id, team_id, kind, body) values ('p-b', 'rv-private', 'bravo', 'feedback', 'Try a wider roller')`)
    expect(await db.admin(`select status from public.design_reviews where id = 'rv-private'`)).toEqual([{ status: 'reviewing' }])
    await db.as(bob, `update public.review_posts set helpful = true where id = 'p-b'`).then((rows) => expect(rows).toEqual([]))
    await db.as(alice, `update public.review_posts set helpful = true where id = 'p-b'`)
    await rejects(db.as(alice, `update public.review_posts set body = 'They said it was perfect' where id = 'p-b'`))
    await db.as(bob, `insert into public.review_posts (id, review_id, team_id, kind, body, helpful) values ('p-b2', 'rv-private', 'bravo', 'feedback', 'x', true)`)
    expect(await db.admin(`select helpful from public.review_posts where id = 'p-b2'`)).toEqual([{ helpful: false }])
  })

  it('never turns a private review with outside feedback public, and refuses invitations to blocked teams', async () => {
    await rejects(db.as(alice, `update public.design_reviews set visibility = 'public' where id = 'rv-private'`))
    await db.as(carol, `insert into public.blocks (blocker_team_id, blocked_team_id) values ('charlie', 'alpha')`)
    await rejects(db.as(alice, `update public.design_reviews set invited = invited || $1 where id = 'rv-private'`, [JSON.stringify([{ teamId: 'charlie', mode: 'async', at: new Date().toISOString() }])]))
    await create(alice, 'rv-public', 'alpha', 'public')
    await rejects(db.as(carol, `insert into public.review_posts (id, review_id, team_id, kind, body) values ('p-c', 'rv-public', 'charlie', 'question', 'hello')`))
    await db.as(carol, `delete from public.blocks where blocker_team_id = 'charlie'`)
  })
})

describe('Build Circles', () => {
  it('lets anyone find a circle but keeps its workspace to member teams', async () => {
    await db.as(alice, `insert into public.circles (id, facilitator_team_id, name, capacity, joining, details) values ('ci-1', 'alpha', 'Rookie programmers', 2, 'open', '{}')`)
    expect(await db.as(mallory, `select member_count from public.circles where id = 'ci-1'`)).toEqual([{ member_count: 1 }])
    await db.as(alice, `insert into public.circle_posts (id, circle_id, team_id, kind, body) values ('cp-1', 'ci-1', 'alpha', 'discussion', 'Welcome')`)
    expect(await db.as(mallory, 'select * from public.circle_posts')).toEqual([])
    expect(await db.as(mallory, 'select * from public.circle_members')).toEqual([])
    await rejects(db.as(mallory, `insert into public.circle_posts (id, circle_id, team_id, kind, body) values ('cp-m', 'ci-1', 'mallory', 'discussion', 'spam')`))
    await rejects(db.as(alice, `update public.circles set member_count = 12 where id = 'ci-1'`))
  })

  it('admits a team only when the facilitator accepts its application, up to capacity', async () => {
    await db.as(bob, `insert into public.circle_requests (circle_id, team_id, kind, status) values ('ci-1', 'bravo', 'application', 'accepted')`)
    expect(await db.admin(`select status from public.circle_requests where team_id = 'bravo'`)).toEqual([{ status: 'pending' }])
    await db.as(bob, `update public.circle_requests set status = 'accepted' where team_id = 'bravo'`).catch(() => undefined)
    expect(await db.admin(`select team_id from public.circle_members where circle_id = 'ci-1' and team_id = 'bravo'`)).toEqual([])
    await db.as(carol, `insert into public.circle_requests (circle_id, team_id, kind, status) values ('ci-1', 'charlie', 'application', 'pending')`)
    await db.as(alice, `update public.circle_requests set status = 'accepted' where team_id = 'bravo' and status = 'pending'`)
    expect(await db.admin(`select member_count from public.circles where id = 'ci-1'`)).toEqual([{ member_count: 2 }])
    await rejects(db.as(alice, `update public.circle_requests set status = 'accepted' where team_id = 'charlie' and status = 'pending'`))
    expect(ids(await db.as(bob, 'select id from public.circle_posts'))).toEqual(['cp-1'])
  })

  it('does not let the facilitator walk out, nor members rewrite each other’s posts', async () => {
    await db.as(alice, `delete from public.circle_members where circle_id = 'ci-1' and team_id = 'alpha'`).then((rows) => expect(rows).toEqual([]))
    expect(await db.admin(`select count(*)::int as n from public.circle_members where circle_id = 'ci-1'`)).toEqual([{ n: 2 }])
    await rejects(db.as(bob, `update public.circle_posts set body = 'edited' where id = 'cp-1'`))
    await db.as(bob, `insert into public.circle_slots (id, circle_id, proposed_by_team_id, starts_at, duration_minutes, status) values ('sl-1', 'ci-1', 'bravo', $1, 60, 'confirmed')`, [future(3)])
    expect(await db.admin(`select status from public.circle_slots where id = 'sl-1'`)).toEqual([{ status: 'proposed' }])
    await db.as(bob, `update public.circle_slots set status = 'confirmed' where id = 'sl-1'`).then((rows) => expect(rows).toEqual([]))
    await db.as(alice, `update public.circle_slots set status = 'confirmed' where id = 'sl-1'`)
    await rejects(db.as(mallory, `insert into public.circle_slot_responses (slot_id, team_id, response) values ('sl-1', 'mallory', 'yes')`))
    await db.as(bob, `delete from public.circle_members where circle_id = 'ci-1' and team_id = 'bravo'`)
    expect(await db.admin(`select member_count from public.circles where id = 'ci-1'`)).toEqual([{ member_count: 1 }])
  })
})

describe('journeys, topics and follow-ups', () => {
  it('keeps a journey to its own team', async () => {
    await db.as(alice, `insert into public.journeys (team_id, plan) values ('alpha', '{"goal":"Qualify"}')`)
    expect(await db.as(bob, 'select * from public.journeys')).toEqual([])
    await rejects(db.as(bob, `insert into public.journeys (team_id, plan) values ('alpha', '{}')`))
  })

  it('records topic interest only for your own team', async () => {
    await db.as(alice, `insert into public.workshop_topics (id, team_id, title, details) values ('tp-1', 'alpha', 'Road Runner basics', '{}')`)
    await rejects(db.as(mallory, `insert into public.topic_interest (topic_id, team_id, language, time_zone) values ('tp-1', 'bravo', 'English', 'UTC')`))
    await db.as(bob, `insert into public.topic_interest (topic_id, team_id, language, time_zone) values ('tp-1', 'bravo', 'English', 'UTC')`)
    expect(ids(await db.as(carol, 'select team_id from public.topic_interest'), 'team_id')).toEqual(['bravo'])
  })

  it('publishes a follow-up only about public work, and hides drafts', async () => {
    const source = JSON.stringify({ kind: 'review', id: 'rv-private', teamId: 'alpha' })
    await rejects(db.as(bob, `insert into public.followups (id, team_id, source, published, details) values ('fu-1', 'bravo', $1, true, '{}')`, [source]))
    await db.as(bob, `insert into public.followups (id, team_id, source, published, details) values ('fu-1', 'bravo', $1, false, '{}')`, [source])
    expect(await db.as(carol, 'select id from public.followups')).toEqual([])
  })
})
