import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTeam, createTestDb } from './testDb'
import type { TestDb } from './testDb'

/**
 * Row-level security, tested against real Postgres with the production migration.
 * Alice coaches team "alpha", Bob coaches "bravo", Mallory coaches "mallory" (a verified team
 * that should never see into alpha/bravo), Pat coaches a still-pending team, and Mo is a moderator.
 */
let db: TestDb
let alice: string, bob: string, mallory: string, pat: string, mo: string, mentor: string

const rejects = async (p: Promise<unknown>): Promise<void> => { await expect(p).rejects.toThrow() }

beforeAll(async () => {
  db = await createTestDb()
  alice = await db.user('alice')
  bob = await db.user('bob')
  mallory = await db.user('mallory')
  pat = await db.user('pat')
  mo = await db.user('mo')
  mentor = await db.user('mentor', 'mentor')
  await db.admin('insert into public.moderators (user_id) values ($1)', [mo])
  await createTeam(db, alice, 'alpha')
  await createTeam(db, bob, 'bravo')
  await createTeam(db, mallory, 'mallory')
  await createTeam(db, pat, 'pending-team', false)
}, 60_000)

afterAll(async () => { await db.close() })

describe('accounts', () => {
  it('gives anonymous visitors no access to any table', async () => {
    for (const table of ['teams', 'team_private', 'profiles', 'messages', 'conversations', 'connections', 'help_requests', 'reports']) {
      await rejects(db.as(null, `select * from public.${table}`))
    }
  })

  it('requires an adult, youth-protection-attested profile, for yourself only', async () => {
    await db.admin(`insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000ff')`)
    const kid = '00000000-0000-4000-8000-0000000000ff'
    await rejects(db.as(kid, `insert into public.profiles (id, display_name, role_kind, adult_attested, ypp_attested, policies_version) values ($1, 'Kid', 'mentor', false, true, 'v')`, [kid]))
    await rejects(db.as(kid, `insert into public.profiles (id, display_name, role_kind, adult_attested, ypp_attested, policies_version) values ($1, 'Kid', 'mentor', true, false, 'v')`, [kid]))
    await rejects(db.as(kid, `insert into public.profiles (id, display_name, role_kind, adult_attested, ypp_attested, policies_version) values ($1, 'Fake', 'coach', true, true, 'v')`, [alice]))
    await rejects(db.as(kid, `insert into public.teams (id, name, country, city, time_zone, experience, programming, mode) values ('kid-team', 'Kid', 'AE', 'Dubai', 'Asia/Dubai', 'rookie', 'blocks', 'remote')`))
  })

  it('does not let anyone read another person’s profile or make themselves a moderator', async () => {
    expect(await db.as(mallory, 'select id from public.profiles where id = $1', [alice])).toEqual([])
    await rejects(db.as(mallory, 'insert into public.moderators (user_id) values ($1)', [mallory]))
    expect(await db.as(mallory, 'select * from public.moderators')).toEqual([])
  })
})

describe('teams and private data', () => {
  it('starts every new team as pending, owned by its creator, and invisible to others', async () => {
    const [t] = await db.admin(`select verification, created_by from public.teams where id = 'pending-team'`)
    expect(t).toEqual({ verification: 'pending', created_by: pat })
    expect(await db.as(alice, `select id from public.teams where id = 'pending-team'`)).toEqual([])
    expect(await db.as(pat, `select role from public.team_members where team_id = 'pending-team'`)).toEqual([{ role: 'owner' }])
  })

  it('does not let a team verify itself; moderators can', async () => {
    await rejects(db.as(pat, `update public.teams set verification = 'verified' where id = 'pending-team'`))
    await db.as(mo, `update public.teams set verification = 'verified' where id = 'pending-team'`)
    expect((await db.admin(`select verification from public.teams where id = 'pending-team'`))[0]).toEqual({ verification: 'verified' })
    await db.as(mo, `update public.teams set verification = 'pending' where id = 'pending-team'`)
  })

  it('never exposes contact emails outside the team (scraping the directory returns nothing)', async () => {
    expect((await db.as(mallory, 'select id from public.teams order by id')).map((r) => r.id)).toEqual(['alpha', 'bravo', 'mallory'])
    expect(await db.as(mallory, `select * from public.team_private where team_id <> 'mallory'`)).toEqual([])
    expect(await db.as(alice, `select contact_email from public.team_private where team_id = 'alpha'`)).toEqual([{ contact_email: 'alpha@example.org' }])
    expect(await db.as(mo, `select contact_email from public.team_private where team_id = 'pending-team'`)).toEqual([{ contact_email: 'pending-team@example.org' }])
    await db.as(mo, `update public.team_private set contact_email = 'mod@example.org' where team_id = 'alpha'`)
    expect((await db.admin(`select contact_email from public.team_private where team_id = 'alpha'`))[0]).toEqual({ contact_email: 'alpha@example.org' })
  })

  it('does not let anyone edit another team’s profile', async () => {
    await db.as(mallory, `update public.teams set about = 'hijacked' where id = 'alpha'`)
    expect((await db.admin(`select about from public.teams where id = 'alpha'`))[0]).toEqual({ about: '' })
    await rejects(db.as(alice, `update public.teams set created_by = $1 where id = 'alpha'`, [mallory]))
  })

  it('lets team admins invite, and the invitee join; nobody else can mint invites or remove the owner', async () => {
    await rejects(db.as(mallory, `insert into public.team_invites (team_id, code) values ('alpha', 'evilcode1234')`))
    const [{ code }] = await db.as(alice, `insert into public.team_invites (team_id, role) values ('alpha', 'mentor') returning code`)
    expect(await db.as(mentor, 'select public.join_team($1) as team', [code])).toEqual([{ team: 'alpha' }])
    await rejects(db.as(mentor, 'select public.join_team($1)', [code]))
    await db.as(mentor, `delete from public.team_members where team_id = 'alpha' and user_id = $1`, [alice])
    await db.as(mentor, `update public.team_members set role = 'owner' where team_id = 'alpha' and user_id = $1`, [mentor])
    expect((await db.admin(`select user_id, role from public.team_members where team_id = 'alpha' order by role desc`)).map((r) => r.role)).toEqual(['owner', 'mentor'])
  })
})

describe('connections and messages', () => {
  beforeAll(async () => {
    await db.as(alice, `insert into public.connections (id, from_team_id, to_team_id, topic, goal, support_type, intro, status) values ('c1', 'alpha', 'bravo', 'cad', 'Review our intake', 'one-time', 'Hello from alpha', 'pending')`)
    await db.as(alice, `insert into public.conversations (id, team_a, team_b, status, requested_by) values ('cv-alpha~bravo', 'alpha', 'bravo', 'request', 'alpha')`)
    await db.as(alice, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('m1', 'cv-alpha~bravo', 'alpha', 'Hello from alpha', 'text')`)
  })

  it('refuses requests sent in another team’s name, from or to unverified teams', async () => {
    await rejects(db.as(mallory, `insert into public.connections (id, from_team_id, to_team_id, topic, goal, support_type, intro, status) values ('cx', 'alpha', 'mallory', 'cad', 'x', 'one-time', 'x', 'pending')`))
    await rejects(db.as(pat, `insert into public.connections (id, from_team_id, to_team_id, topic, goal, support_type, intro, status) values ('cy', 'pending-team', 'alpha', 'cad', 'x', 'one-time', 'x', 'pending')`))
    await rejects(db.as(alice, `insert into public.connections (id, from_team_id, to_team_id, topic, goal, support_type, intro, status) values ('cz', 'alpha', 'mallory', 'cad', 'x', 'one-time', 'x', 'active')`))
  })

  it('only the receiving team accepts; only the sender withdraws; outsiders see nothing', async () => {
    await rejects(db.as(alice, `update public.connections set status = 'active' where id = 'c1'`))
    expect(await db.as(mallory, `select * from public.connections`)).toEqual([])
    await db.as(mallory, `update public.connections set status = 'declined' where id = 'c1'`)
    await rejects(db.as(bob, `update public.connections set status = 'withdrawn' where id = 'c1'`))
    await rejects(db.as(bob, `update public.connections set from_team_id = 'mallory' where id = 'c1'`))
    await db.as(bob, `update public.connections set status = 'active', shared_goal = 'Intake review' where id = 'c1'`)
    expect((await db.admin(`select status from public.connections where id = 'c1'`))[0]).toEqual({ status: 'active' })
  })

  it('keeps the requester to one message until the other team accepts', async () => {
    await rejects(db.as(bob, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('m-early', 'cv-alpha~bravo', 'bravo', 'hi', 'text')`))
    await db.as(bob, `update public.conversations set status = 'active' where id = 'cv-alpha~bravo'`)
    await db.as(bob, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('m2', 'cv-alpha~bravo', 'bravo', 'Happy to help', 'text')`)
  })

  it('every member of both teams can read the conversation, so adults can always observe it', async () => {
    const seenByMentor = await db.as(mentor, `select id from public.messages where conversation_id = 'cv-alpha~bravo' and kind = 'text' order by id`)
    expect(seenByMentor.map((r) => r.id)).toEqual(['m1', 'm2'])
    expect(await db.as(mallory, `select * from public.messages`)).toEqual([])
    expect(await db.as(mallory, `select * from public.conversations`)).toEqual([])
  })

  it('stamps the real author and role, and refuses forged senders', async () => {
    await db.as(mentor, `insert into public.messages (id, conversation_id, sender_team_id, sender_user_id, sender_role, body, kind) values ('m3', 'cv-alpha~bravo', 'alpha', $1, 'owner', 'From the mentor', 'text')`, [alice])
    expect((await db.admin(`select sender_user_id, sender_role from public.messages where id = 'm3'`))[0]).toEqual({ sender_user_id: mentor, sender_role: 'mentor' })
    await rejects(db.as(alice, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('m-forged', 'cv-alpha~bravo', 'bravo', 'Pretending to be bravo', 'text')`))
    await rejects(db.as(mallory, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('m-intruder', 'cv-alpha~bravo', 'mallory', 'Let me in', 'text')`))
  })

  it('messages cannot be edited or deleted by anyone using the app', async () => {
    await rejects(db.as(alice, `update public.messages set body = 'rewritten' where id = 'm1'`))
    await rejects(db.as(alice, `delete from public.messages where id = 'm1'`))
  })

  it('rate-limits messages to 20 a minute per account', async () => {
    // Alice already sent m1, so 19 more reach the limit of 20.
    for (let i = 0; i < 19; i++) await db.as(alice, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ($1, 'cv-alpha~bravo', 'alpha', 'ping', 'text')`, [`rl-${i}`])
    await rejects(db.as(alice, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('rl-over', 'cv-alpha~bravo', 'alpha', 'one too many', 'text')`))
  })

  it('blocking stops messages in both directions', async () => {
    await db.as(bob, `insert into public.blocks (blocker_team_id, blocked_team_id) values ('bravo', 'alpha')`)
    await rejects(db.as(mentor, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('m-blocked', 'cv-alpha~bravo', 'alpha', 'still there?', 'text')`))
    await rejects(db.as(alice, `insert into public.blocks (blocker_team_id, blocked_team_id) values ('bravo', 'mallory')`))
    await db.as(bob, `delete from public.blocks where blocker_team_id = 'bravo'`)
  })

  it('keeps private actions with the team that wrote them', async () => {
    await db.as(alice, `insert into public.private_tasks (id, team_id, connection_id, task) values ('pt1', 'alpha', 'c1', '{"text":"Ask coach first"}')`)
    expect(await db.as(bob, `select * from public.private_tasks`)).toEqual([])
    await rejects(db.as(mallory, `insert into public.private_tasks (id, team_id, connection_id, task) values ('pt2', 'mallory', 'c1', '{}')`))
  })

  it('a meeting stays proposed until the other team confirms it', async () => {
    await rejects(db.as(alice, `insert into public.meetings (id, connection_id, proposed_by_team_id, starts_at, duration_minutes, status) values ('mt0', 'c1', 'alpha', now() + interval '2 days', 60, 'confirmed')`))
    await rejects(db.as(alice, `insert into public.meetings (id, connection_id, proposed_by_team_id, starts_at, duration_minutes, status, link) values ('mt-bad', 'c1', 'alpha', now() + interval '2 days', 60, 'proposed', 'javascript:alert(1)')`))
    await db.as(alice, `insert into public.meetings (id, connection_id, proposed_by_team_id, starts_at, duration_minutes, status, link) values ('mt1', 'c1', 'alpha', now() + interval '2 days', 60, 'proposed', 'https://meet.example.org/x')`)
    await rejects(db.as(alice, `update public.meetings set status = 'confirmed' where id = 'mt1'`))
    await db.as(bob, `update public.meetings set status = 'confirmed' where id = 'mt1'`)
  })
})

describe('help board', () => {
  it('only the asking team resolves its request or marks replies helpful; replies cannot be edited', async () => {
    await db.as(alice, `insert into public.help_requests (id, team_id, title, category, details, status) values ('h1', 'alpha', 'Our intake jams', 'cad', '{}', 'open')`)
    await rejects(db.as(pat, `insert into public.help_requests (id, team_id, title, category, details, status) values ('h-pending', 'pending-team', 'Unverified post', 'cad', '{}', 'open')`))
    await db.as(bob, `insert into public.help_responses (id, request_id, team_id, message, kind) values ('r1', 'h1', 'bravo', 'Try a shim', 'reply')`)
    await db.as(mallory, `update public.help_requests set status = 'closed' where id = 'h1'`)
    await db.as(bob, `update public.help_responses set helpful = true where id = 'r1'`)
    expect((await db.admin(`select r.status, x.helpful from public.help_requests r join public.help_responses x on x.request_id = r.id where r.id = 'h1'`))[0]).toEqual({ status: 'open', helpful: false })
    await db.as(alice, `update public.help_responses set helpful = true where id = 'r1'`)
    await rejects(db.as(alice, `update public.help_responses set message = 'edited' where id = 'r1'`))
    expect((await db.admin(`select helpful from public.help_responses where id = 'r1'`))[0]).toEqual({ helpful: true })
  })
})

describe('reports and moderation', () => {
  it('files reports as open under the real reporter; teams cannot review them', async () => {
    await db.as(bob, `insert into public.reports (id, reporter_team_id, reporter_user_id, target_kind, target_id, target_team_id, reason, status) values ('rep1', 'bravo', $1, 'message', 'm1', 'alpha', 'youth-protection', 'dismissed')`, [alice])
    expect((await db.admin(`select status, reporter_user_id from public.reports where id = 'rep1'`))[0]).toEqual({ status: 'open', reporter_user_id: bob })
    await rejects(db.as(mallory, `insert into public.reports (id, reporter_team_id, target_kind, target_id, target_team_id, reason) values ('rep2', 'bravo', 'team', 'alpha', 'alpha', 'spam')`))
    await db.as(bob, `update public.reports set status = 'dismissed' where id = 'rep1'`)
    expect(await db.as(alice, `select * from public.reports`)).toEqual([])
    expect((await db.admin(`select status from public.reports where id = 'rep1'`))[0]).toEqual({ status: 'open' })
  })

  it('moderators read the reported message only, and their review is stamped', async () => {
    expect((await db.as(mo, `select id from public.messages order by id`)).map((r) => r.id)).toEqual(['m1'])
    await db.as(mo, `update public.reports set status = 'actioned', review_note = 'Spoke to coach' where id = 'rep1'`)
    expect((await db.admin(`select status, reviewed_by from public.reports where id = 'rep1'`))[0]).toEqual({ status: 'actioned', reviewed_by: mo })
  })
})

describe('account deletion', () => {
  it('refuses while you own a team with other members, then deletes you and keeps your messages anonymous', async () => {
    await rejects(db.as(alice, 'select public.delete_my_account()'))
    await rejects(db.as(mentor, 'select public.transfer_ownership($1, $2)', ['alpha', mentor]))
    await db.as(alice, 'select public.transfer_ownership($1, $2)', ['alpha', mentor])
    await db.as(alice, 'select public.delete_my_account()')
    expect(await db.admin('select id from auth.users where id = $1', [alice])).toEqual([])
    expect(await db.admin(`select role from public.team_members where team_id = 'alpha'`)).toEqual([{ role: 'owner' }])
    expect((await db.admin(`select sender_user_id from public.messages where id = 'm1'`))[0]).toEqual({ sender_user_id: null })
  })

  it('suspends (never deletes) a team you were the only member of, keeping its records', async () => {
    await db.as(pat, 'select public.delete_my_account()')
    expect(await db.admin(`select verification from public.teams where id = 'pending-team'`)).toEqual([{ verification: 'suspended' }])
  })
})

