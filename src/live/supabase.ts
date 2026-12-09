import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { SyncOp } from './diff'
import { LIVE_CONFIG } from './mode'
import type { Row } from './rows'
import type { Backend } from './sync'
import { timedFetch } from './timedFetch'

let client: SupabaseClient | null = null

/** The browser's Supabase client. Only the public anon key is ever used here. */
export function supabase(): SupabaseClient {
  if (!LIVE_CONFIG) throw new Error('Live mode is not configured')
  client ??= createClient(LIVE_CONFIG.url, LIVE_CONFIG.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    global: { fetch: timedFetch() },
  })
  return client
}

const PAGE = 1000

/** Supabase implementation of the sync Backend. Row-level security filters and checks every call. */
export function supabaseBackend(): Backend {
  const db = supabase()
  return {
    async select(table, columns = '*') {
      const rows: Row[] = []
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await db.from(table).select(columns).range(from, from + PAGE - 1)
        if (error) throw new Error(error.message)
        rows.push(...(data as unknown as Row[]))
        if (!data || data.length < PAGE) return rows
      }
    },
    async apply(op: SyncOp) {
      const table = db.from(op.table)
      const result =
        op.kind === 'insert' ? await table.insert(op.row)
        : op.kind === 'upsert' ? await table.upsert(op.row, { onConflict: op.onConflict })
        : op.kind === 'delete' ? await table.delete().match(op.match)
        : await table.update(op.row, { count: 'exact' }).match(op.match)
      if (result.error) throw new Error(result.error.message)
      // An update that row-level security filtered out changes zero rows without an error.
      if (op.kind === 'update' && result.count === 0) throw new Error(`row-level security: update on ${op.table} matched no rows`)
    },
  }
}
