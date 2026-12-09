import { vi } from 'vitest'
import { pgBackend } from '../live/testDb'
import type { TestDb } from '../live/testDb'
import type { Backend } from '../live/sync'

/**
 * A stand-in for the browser's Supabase client that talks to PGlite with the production migration
 * and row-level security, as whichever user is "signed in". Only the calls the live screens make exist.
 */
export interface FakeAuthUser {
  readonly id: string
  readonly email: string
}

type Result<T> = { data: T | null; error: { message: string } | null }
type Listener = (event: string, session: { user: FakeAuthUser } | null) => void

const IDENT = /^[a-z_]+$/

function ident(name: string): string {
  if (!IDENT.test(name)) throw new Error(`Unexpected identifier ${name}`)
  return name
}

async function wrap<T>(run: () => Promise<T>): Promise<Result<T>> {
  try {
    return { data: await run(), error: null }
  } catch (e) {
    return { data: null, error: { message: e instanceof Error ? e.message : String(e) } }
  }
}

export function createFakeSupabase(db: () => TestDb) {
  let user: FakeAuthUser | null = null
  const listeners = new Set<Listener>()
  const session = () => (user ? { user } : null)
  const uid = () => {
    if (!user) throw new Error('not signed in')
    return user.id
  }

  const insert = (table: string, row: Record<string, unknown>, returning?: string) => {
    const keys = Object.keys(row).map(ident)
    const sql = `insert into public.${ident(table)} (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')})${returning ? ` returning ${returning.split(',').map((c) => ident(c.trim())).join(', ')}` : ''}`
    return db().as(uid(), sql, Object.values(row))
  }

  const from = (table: string) => ({
    insert: (row: Record<string, unknown>) => ({
      select: (columns: string) => ({ single: () => wrap(async () => (await insert(table, row, columns))[0]) }),
      then: <R>(resolve: (r: Result<unknown>) => R, reject?: (e: unknown) => R) => wrap(() => insert(table, row)).then(resolve, reject),
    }),
    delete: () => ({
      match: (match: Record<string, unknown>) => wrap(() => {
        const keys = Object.keys(match).map(ident)
        return db().as(uid(), `delete from public.${ident(table)} where ${keys.map((k, i) => `${k} = $${i + 1}`).join(' and ')}`, Object.values(match))
      }),
    }),
    update: (row: Record<string, unknown>) => ({
      eq: (column: string, value: unknown) => wrap(async () => {
        const keys = Object.keys(row).map(ident)
        const rows = await db().as(uid(), `update public.${ident(table)} set ${keys.map((k, i) => `${k} = $${i + 1}`).join(', ')} where ${ident(column)} = $${keys.length + 1} returning 1`, [...Object.values(row), value])
        if (rows.length === 0) throw new Error('row-level security: no rows updated')
        return rows
      }),
    }),
  })

  const client = {
    auth: {
      getSession: async () => ({ data: { session: session() } }),
      getUser: async () => ({ data: { user } }),
      onAuthStateChange: (listener: Listener) => {
        listeners.add(listener)
        return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } }
      },
      signInWithOtp: vi.fn(async () => ({ error: null })),
      signOut: async () => {
        user = null
        for (const l of listeners) l('SIGNED_OUT', null)
        return { error: null }
      },
    },
    // Like PostgREST, a function's single return value comes back as `data` itself (null for void), and
    // signed-out visitors call functions as the anon role.
    rpc: (fn: string, args: Record<string, unknown> = {}) => wrap(async () => {
      const keys = Object.keys(args).map(ident)
      const rows = await db().as(user ? user.id : null, `select public.${ident(fn)}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as result`, Object.values(args))
      return rows[0]?.result ?? null
    }),
    from,
  }

  /** A backend that follows whoever is signed in, as the provider builds it once at mount. */
  const backend: Backend = {
    select: (table, columns) => pgBackend(db(), uid()).select(table, columns),
    apply: (op) => pgBackend(db(), uid()).apply(op),
  }

  return {
    client,
    backend,
    signIn: (next: FakeAuthUser | null) => {
      user = next
    },
    /** Fires an auth event with a fresh session object, as Supabase does on token refresh or tab focus. */
    emitAuth: (event: string) => {
      for (const l of listeners) l(event, session())
    },
  }
}
