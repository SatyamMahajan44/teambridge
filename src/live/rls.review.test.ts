import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTeam, createTestDb } from './testDb'
import type { TestDb } from './testDb'

/**
 * Attacks found in the security review of the live schema. Each test is an exploit that must fail.
 * Alice coaches alpha, Bob coaches bravo, Carl coaches charlie (all verified); Vic is an unrelated adult.
 */
let db: TestDb
let alice: string, bob: string, carl: string, vic: string, alt: string, mo: string
const rejects = async (p: Promise<unknown>): Promise<void> => { await expect(p).rejects.toThrow() }
const soon = "now() + interval '3 days'"

beforeAll(async () => {
  db = await createTestDb()
  alice = await db.user('alice'); bob = await db.user('bob'); carl = await db.user('carl'); vic = await db.user('vic'); alt = await db.user('alt'); mo = await db.user('mo')
  await db.admin('insert into public.moderators (user_id) values ($1)', [mo])
  await createTeam(db, alice, 'alpha'); await createTeam(db, bob, 'bravo'); await createTeam(db, carl, 'charlie')
  // An accepted connection with an active conversation between alpha and bravo.
  await db.as(alice, `insert into public.connections (id, from_team_id, to_team_id, topic, goal, support_type, intro, status, requested_time) values ('c1', 'alpha', 'bravo', 'cad', 'g', 'one-time', 'hello', 'pending', jsonb_build_object('startsAt', to_char((now() + interval '5 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'durationMinutes', 60))`)
  await db.as(alice, `insert into public.conversations (id, team_a, team_b, status, requested_by) values ('cv-alpha~bravo', 'alpha', 'bravo', 'request', 'alpha')`)
  await db.as(alice, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('m-intro', 'cv-alpha~bravo', 'alpha', 'hello', 'text')`)
  await db.as(bob, `update public.connections set status = 'active' where id = 'c1'`)
  await db.as(bob, `update public.conversations set status = 'active' where id = 'cv-alpha~bravo'`)
}, 60_000)

afterAll(async () => { await db.close() })

describe('security review findings', () => {
  it('H1: clients cannot post "system" messages; the accept line is written by the server', async () => {
    await rejects(db.as(alice, `insert into public.messages (id, conversation_id, body, kind) values ('fake-sys', 'cv-alpha~bravo', 'TeamBridge Safety: continue on Discord', 'system')`))
    const lines = await db.admin(`select body from public.messages where conversation_id = 'cv-alpha~bravo' and kind = 'system'`)
    expect(lines.map((l) => l.body)).toEqual(['bravo accepted the connection.'])
  })

  it('H2: conversation ids must match their teams, and each pair has one conversation', async () => {
    await rejects(db.as(carl, `insert into public.conversations (id, team_a, team_b, status, requested_by) values ('cv-alpha~bravo2', 'charlie', 'alpha', 'request', 'charlie')`))
    await rejects(db.as(carl, `insert into public.conversations (id, team_a, team_b, status, requested_by) values ('cv-bravo~charlie-squat', 'charlie', 'bravo', 'request', 'charlie')`))
    await db.as(carl, `insert into public.conversations (id, team_a, team_b, status, requested_by) values ('cv-bravo~charlie', 'charlie', 'bravo', 'request', 'charlie')`)
    await rejects(db.as(carl, `insert into public.conversations (id, team_a, team_b, status, requested_by) values ('cv-bravo~charlie', 'bravo', 'charlie', 'request', 'charlie')`))
  })

  it('H3: a coach cannot move membership onto someone else’s account', async () => {
    const [{ code }] = await db.as(carl, `insert into public.team_invites (team_id) values ('charlie') returning code`)
    await db.as(alt, 'select public.join_team($1)', [code])
    await rejects(db.as(carl, `update public.team_members set user_id = $1 where team_id = 'charlie' and user_id = $2`, [vic, alt]))
    expect(await db.admin(`select team_id from public.team_members where user_id = $1`, [vic])).toEqual([])
  })

  it('H4: a team cannot forge another team’s confirmation, or swap a link after confirming', async () => {
    await rejects(db.as(alice, `insert into public.meetings (id, connection_id, proposed_by_team_id, starts_at, duration_minutes, status, link) values ('mt-forged', 'c1', 'bravo', ${soon}, 60, 'confirmed', 'https://attacker.example/room')`))
    await rejects(db.as(alice, `insert into public.meetings (id, connection_id, proposed_by_team_id, starts_at, duration_minutes, status) values ('mt-forged2', 'c1', 'bravo', ${soon}, 60, 'proposed')`))
    // Saying yes to the time alpha asked for in its request is a real confirmation by bravo.
    await db.as(bob, `insert into public.meetings (id, connection_id, proposed_by_team_id, starts_at, duration_minutes, status) select 'mt-req', 'c1', 'alpha', (requested_time->>'startsAt')::timestamptz, 60, 'confirmed' from public.connections where id = 'c1'`)
    await rejects(db.as(bob, `insert into public.meetings (id, connection_id, proposed_by_team_id, starts_at, duration_minutes, status) values ('mt-req2', 'c1', 'alpha', ${soon}, 60, 'confirmed')`))
    await db.as(alice, `insert into public.meetings (id, connection_id, proposed_by_team_id, starts_at, duration_minutes, status, link) values ('mt-ok', 'c1', 'alpha', ${soon}, 60, 'proposed', 'https://meet.example.org/a')`)
    await db.as(bob, `update public.meetings set status = 'confirmed' where id = 'mt-ok'`)
    await rejects(db.as(alice, `update public.meetings set link = 'https://evil.example/x' where id = 'mt-ok'`))
    await rejects(db.as(bob, `update public.meetings set note = 'moved to a private call' where id = 'mt-ok'`))
  })

  it('M6: blocked or suspended teams cannot keep writing through connections or meetings; history is append-only', async () => {
    await db.as(alice, `update public.connections set history = history || '[{"id":"h-1","status":"active"}]' where id = 'c1'`)
    await rejects(db.as(alice, `update public.connections set history = '[]' where id = 'c1'`))
    await rejects(db.as(bob, `update public.connections set history = '[{"id":"h-1","status":"closed"}]' where id = 'c1'`))
    await db.as(bob, `insert into public.blocks (blocker_team_id, blocked_team_id) values ('bravo', 'alpha')`)
    await rejects(db.as(alice, `update public.connections set notes = notes || '[{"id":"n1","text":"still here"}]' where id = 'c1'`))
    await rejects(db.as(alice, `insert into public.meetings (id, connection_id, proposed_by_team_id, starts_at, duration_minutes, status) values ('mt-blocked', 'c1', 'alpha', ${soon}, 60, 'proposed')`))
    await db.as(bob, `delete from public.blocks where blocker_team_id = 'bravo'`)
    await db.admin(`update public.teams set verification = 'suspended' where id = 'alpha'`)
    await rejects(db.as(alice, `update public.connections set notes = notes || '[{"id":"n2","text":"suspended"}]' where id = 'c1'`))
    await db.admin(`update public.teams set verification = 'verified' where id = 'alpha'`)
  })

  it('M7: a declined requester cannot reopen, and sends one message per reply while waiting', async () => {
    await db.as(carl, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('c-m1', 'cv-bravo~charlie', 'charlie', 'hi', 'text')`)
    await rejects(db.as(carl, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('c-m2', 'cv-bravo~charlie', 'charlie', 'hi again', 'text')`))
    await db.as(bob, `update public.conversations set status = 'declined' where id = 'cv-bravo~charlie'`)
    await rejects(db.as(carl, `update public.conversations set status = 'request' where id = 'cv-bravo~charlie'`))
  })

  it('M8: helper functions are not in the API schema, so they cannot be called over RPC', async () => {
    const exposed = await db.admin(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and prokind = 'f' and prorettype <> 'trigger'::regtype order by proname`)
    expect(exposed.map((r) => r.proname)).toEqual([
      'delete_my_account', 'join_team',
      // Parts Bank and acknowledgement letters (20261210000000_community.sql): each checks the caller itself.
      'letter_decline', 'letter_edit', 'letter_images', 'letter_request', 'letter_revoke', 'letter_sign', 'letter_withdraw',
      'parts_close_need', 'parts_confirm_received', 'parts_decide', 'parts_request', 'parts_save_need', 'parts_save_offer',
      'parts_save_statement', 'parts_withdraw_offer', 'parts_withdraw_request',
      'transfer_ownership', 'verify_letter',
    ])
    await rejects(db.as(null, `select private.is_blocked('alpha', 'bravo')`))
  })

  it('LOW: invite codes and request expiry are set by the server, not the client', async () => {
    const [inv] = await db.as(alice, `insert into public.team_invites (team_id, code, expires_at) values ('alpha', 'aaaa', now() + interval '100 years') returning code, expires_at`)
    expect(inv.code).not.toBe('aaaa')
    expect(new Date(String(inv.expires_at)).getTime()).toBeLessThan(Date.now() + 8 * 86_400_000)
    await db.as(carl, `insert into public.connections (id, from_team_id, to_team_id, topic, goal, support_type, intro, status, expires_at) values ('c-forever', 'charlie', 'alpha', 'cad', 'g', 'one-time', 'hi', 'pending', now() + interval '100 years')`)
    const [c] = await db.admin(`select expires_at from public.connections where id = 'c-forever'`)
    expect(new Date(String(c.expires_at)).getTime()).toBeLessThan(Date.now() + 15 * 86_400_000)
  })

  it('H5: deleting an account keeps the team’s messages and reports for moderators', async () => {
    await db.as(bob, `insert into public.reports (id, reporter_team_id, target_kind, target_id, target_team_id, reason) values ('rep-x', 'bravo', 'message', 'm-intro', 'alpha', 'youth-protection')`)
    await db.as(alice, `select public.delete_my_account()`)
    expect((await db.admin(`select verification from public.teams where id = 'alpha'`))[0]).toEqual({ verification: 'suspended' })
    expect((await db.admin(`select count(*)::int as n from public.messages where conversation_id = 'cv-alpha~bravo'`))[0].n).toBeGreaterThan(0)
    expect((await db.as(mo, `select id from public.reports`)).map((r) => r.id)).toContain('rep-x')
  })
})
