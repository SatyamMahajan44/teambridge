import { PGlite } from '@electric-sql/pglite'
import initMigration from '../../supabase/migrations/20261123000000_init.sql?raw'
import seasonMigration from '../../supabase/migrations/20261125000000_season.sql?raw'
import retentionMigration from '../../supabase/migrations/20261125000100_retention.sql?raw'
import communityMigration from '../../supabase/migrations/20261210000000_community.sql?raw'
import { SITE } from '../config/site'
import type { SyncOp } from './diff'
import type { Backend } from './sync'

/**
 * A real Postgres (PGlite) with the production migration applied, plus stand-ins for the parts of
 * Supabase the migration relies on: the anon/authenticated roles, auth.users and auth.uid().
 * Used only by tests, to check the row-level security rules as an attacker would hit them.
 */
const SUPABASE_STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`

/** Applied in order, exactly as `supabase db push` would. */
const MIGRATIONS: readonly string[] = [initMigration, seasonMigration, retentionMigration, communityMigration]

export type Row = Record<string, unknown>

export interface TestDb {
  /** Runs SQL as a signed-in user (or anonymously when userId is null), inside a transaction. */
  as(userId: string | null, sql: string, params?: unknown[]): Promise<Row[]>
  /** Runs SQL as the database owner (the operator's SQL editor). */
  admin(sql: string, params?: unknown[]): Promise<Row[]>
  /** Creates an auth user with an adult coach or mentor profile. */
  user(name: string, role?: 'coach' | 'mentor'): Promise<string>
  close(): Promise<void>
}

let counter = 0
const uuid = (): string => {
  counter += 1
  return `00000000-0000-4000-8000-${counter.toString(16).padStart(12, '0')}`
}

export async function createTestDb(): Promise<TestDb> {
  const db = new PGlite()
  await db.exec(SUPABASE_STUBS)
  for (const sql of MIGRATIONS) await db.exec(sql)

  const as = async (userId: string | null, sql: string, params: unknown[] = []): Promise<Row[]> =>
    db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? ''])
      await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
      return (await tx.query<Row>(sql, params)).rows
    })

  const admin = async (sql: string, params: unknown[] = []): Promise<Row[]> => (await db.query<Row>(sql, params)).rows

  const user = async (name: string, role: 'coach' | 'mentor' = 'coach'): Promise<string> => {
    const id = uuid()
    await admin('insert into auth.users (id, email) values ($1, $2)', [id, `${name}@example.org`])
    await as(id, `insert into public.profiles (id, display_name, role_kind, adult_attested, ypp_attested, policies_version) values ($1, $2, $3, true, true, $4)`, [id, name, role, SITE.policyVersion])
    return id
  }

  return { as, admin, user, close: () => db.close() }
}

/** Inserts a team the way the client does. The trigger makes the creator its owner. */
export async function createTeam(db: TestDb, owner: string, id: string, verify = true): Promise<void> {
  await db.as(owner, `insert into public.teams (id, name, country, city, time_zone, experience, programming, mode) values ($1, $1, 'AE', 'Dubai', 'Asia/Dubai', 'rookie', 'blocks', 'remote')`, [id])
  await db.as(owner, `insert into public.team_private (team_id, contact_email, coach_confirmed) values ($1, $2, true)`, [id, `${id}@example.org`])
  if (verify) await db.admin(`update public.teams set verification = 'verified' where id = $1`, [id])
}

const ident = (name: string): string => {
  if (!/^[a-z_]+$/.test(name)) throw new Error(`Unexpected identifier ${name}`)
  return name
}
/** jsonb values arrive as JS objects (or arrays of objects) and are sent as JSON text; text[] stays an array. */
const value = (v: unknown): unknown => (v !== null && typeof v === 'object' && (!Array.isArray(v) || v.some((x) => typeof x === 'object')) ? JSON.stringify(v) : v)

/** The same Backend the browser uses, but talking to PGlite as one signed-in user. */
export function pgBackend(db: TestDb, userId: string): Backend {
  return {
    select: (table, columns = '*') => {
      if (!/^(\*|[a-z_]+(,[a-z_]+)*)$/.test(columns)) throw new Error(`Unexpected columns ${columns}`)
      return db.as(userId, `select ${columns} from public.${ident(table)}`)
    },
    apply: async (op: SyncOp) => {
      if (op.kind === 'delete') {
        const keys = Object.keys(op.match)
        const where = keys.map((k, i) => `${ident(k)} = $${i + 1}`).join(' and ')
        await db.as(userId, `delete from public.${ident(op.table)} where ${where}`, keys.map((k) => op.match[k]))
        return
      }
      const keys = Object.keys(op.row)
      const params = keys.map((k) => value(op.row[k]))
      if (op.kind === 'insert' || op.kind === 'upsert') {
        const conflict = op.kind === 'upsert' ? ` on conflict (${op.onConflict.split(',').map(ident).join(', ')}) do update set ${keys.map((k) => `${ident(k)} = excluded.${ident(k)}`).join(', ')}` : ''
        await db.as(userId, `insert into public.${ident(op.table)} (${keys.map(ident).join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')})${conflict}`, params)
        return
      }
      const matchKeys = Object.keys(op.match)
      const set = keys.map((k, i) => `${ident(k)} = $${i + 1}`).join(', ')
      const where = matchKeys.map((k, i) => `${ident(k)} = $${keys.length + i + 1}`).join(' and ')
      const rows = await db.as(userId, `update public.${ident(op.table)} set ${set} where ${where} returning 1`, [...params, ...matchKeys.map((k) => op.match[k])])
      // An update that row-level security filtered out touches zero rows; the browser backend treats it as a refusal too.
      if (rows.length === 0) throw new Error(`row-level security: update on ${op.table} matched no rows`)
    },
  }
}
