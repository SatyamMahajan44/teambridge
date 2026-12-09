import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { SyncOp } from './diff'
import { LIVE_CONFIG } from './mode'
import type { Row } from './rows'
import type { Backend } from './sync'

let client: SupabaseClient | null = null

/** The browser's Supabase client. Only the public anon key is ever used here. */
export function supabase(): SupabaseClient {
  if (!LIVE_CONFIG) throw new Error('Live mode is not configured')
  client ??= createClient(LIVE_CONFIG.url, LIVE_CONFIG.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
  })
  return client
}

const PAGE = 1000
const COMPOSITE_KEYS: Readonly<Record<string, readonly string[]>> = {
  moderators: ['user_id'],
  team_members: ['team_id', 'user_id'],
  team_private: ['team_id'],
  conversation_reads: ['conversation_id', 'team_id'],
  blocks: ['blocker_team_id', 'blocked_team_id'],
}

/** Supabase implementation of the sync Backend. Row-level security filters and checks every call. */
export function supabaseBackend(): Backend {
  const db = supabase()
  return {
    async select(table) {
      const rows: Row[] = []
      for (let from = 0; ; from += PAGE) {
        let query = db.from(table).select('*')
        // Offset pages need a unique ordering; query plans need not return rows in insertion order.
        for (const key of COMPOSITE_KEYS[table] ?? ['id']) query = query.order(key, { ascending: true })
        const { data, error } = await query.range(from, from + PAGE - 1)
        if (error) throw new Error(error.message)
        rows.push(...(data as Row[]))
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
