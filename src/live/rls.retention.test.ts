import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTeam, createTestDb } from './testDb'
import type { TestDb } from './testDb'

/** Retention periods from the Privacy Policy (supabase/migrations/20261125000100_retention.sql). */
let db: TestDb
let alice: string, solo: string

beforeAll(async () => {
  db = await createTestDb()
  alice = await db.user('alice')
  solo = await db.user('solo')
  await createTeam(db, alice, 'alpha')
  await createTeam(db, solo, 'solo-team')
}, 60_000)

afterAll(async () => { await db.close() })

describe('retention', () => {
  it('does not let a team close itself or anyone run the purge', async () => {
    await expect(db.as(alice, `update public.teams set closed_at = now() where id = 'alpha'`)).rejects.toThrow()
    await expect(db.as(alice, 'select private.purge_expired_data()')).rejects.toThrow()
    await expect(db.as(null, 'select private.purge_expired_data()')).rejects.toThrow()
  })

  it('closes a sole-member team on account deletion and deletes it only after 12 months', async () => {
    await db.as(solo, 'select public.delete_my_account()')
    const [closed] = await db.admin(`select verification, closed_at is not null as closed from public.teams where id = 'solo-team'`)
    expect(closed).toEqual({ verification: 'suspended', closed: true })
    await db.admin('select private.purge_expired_data()')
    expect(await db.admin(`select id from public.teams where id = 'solo-team'`)).toHaveLength(1)
    await db.admin(`update public.teams set closed_at = now() - interval '13 months' where id = 'solo-team'`)
    await db.admin('select private.purge_expired_data()')
    expect(await db.admin(`select id from public.teams where id = 'solo-team'`)).toEqual([])
    expect(await db.admin(`select id from public.teams where id = 'alpha'`)).toHaveLength(1)
  })
})
