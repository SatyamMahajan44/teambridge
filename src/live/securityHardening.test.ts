import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTeam, createTestDb } from './testDb'
import type { TestDb } from './testDb'

let db: TestDb
let alice: string, bob: string, carl: string
beforeAll(async () => {
  db = await createTestDb()
  alice = await db.user('Alice'); bob = await db.user('Bob'); carl = await db.user('Carl')
  await createTeam(db, alice, 'alpha'); await createTeam(db, bob, 'bravo'); await createTeam(db, carl, 'charlie')
  await db.as(alice, `insert into public.conversations (id, team_a, team_b, requested_by, status) values ('cv-alpha~bravo', 'alpha', 'bravo', 'alpha', 'request')`)
}, 60_000)
afterAll(async () => { await db.close() })

describe('database security hardening', () => {
  it('cannot send forged system lines through the private helper', async () => {
    await expect(db.as(alice, `select private.system_line('alpha', 'bravo', 'Forged safety instruction')`)).rejects.toThrow(/permission denied/)
  })

  it('cannot use another connection intro to bypass a conversation request limit', async () => {
    await db.as(alice, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('first', 'cv-alpha~bravo', 'alpha', 'Hello', 'text')`)
    await db.as(alice, `insert into public.connections (id, from_team_id, to_team_id, topic, goal, support_type, intro, status) values ('other', 'alpha', 'charlie', 'cad', 'Test', 'one-time', 'Hi', 'pending')`)
    await expect(db.as(alice, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('m-other-intro', 'cv-alpha~bravo', 'alpha', 'Bypass', 'text')`)).rejects.toThrow()
    // The exemption still works in its intended conversation.
    await db.as(alice, `insert into public.conversations (id, team_a, team_b, requested_by, status) values ('cv-alpha~charlie', 'alpha', 'charlie', 'alpha', 'request')`)
    await db.as(alice, `insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('m-other-intro', 'cv-alpha~charlie', 'alpha', 'Hi', 'text')`)
  })

  it('cannot attach an unrelated team to a conversation read receipt', async () => {
    const [{ code }] = await db.as(carl, `insert into public.team_invites (team_id) values ('charlie') returning code`)
    await db.as(alice, 'select public.join_team($1)', [code])
    await expect(db.as(alice, `insert into public.conversation_reads (conversation_id, team_id) values ('cv-alpha~bravo', 'charlie')`)).rejects.toThrow()
    await db.as(alice, `insert into public.conversation_reads (conversation_id, team_id) values ('cv-alpha~bravo', 'alpha')`)
  })

  it('consumes one-use invites and rejects a second person using the same code', async () => {
    const [{ code }] = await db.as(alice, `insert into public.team_invites (team_id, role) values ('alpha', 'coach') returning code`)
    await db.as(bob, 'select public.join_team($1)', [code])
    await expect(db.as(carl, 'select public.join_team($1)', [code])).rejects.toThrow(/not valid|expired/)
    expect(await db.admin(`select user_id from public.team_members where team_id = 'alpha' and user_id = $1`, [carl])).toEqual([])
  })
})
