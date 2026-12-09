import type { SyncOp } from './diff'
import type { Row } from './rows'
import type { Snapshot } from './snapshot'

/**
 * The few operations live mode needs from a database. Supabase implements it in the browser
 * (supabaseBackend.ts); tests implement it with PGlite to run the real migration.
 */
export interface Backend {
  /** Every row of a table the signed-in user may read (row-level security filters it). */
  select(table: string): Promise<Row[]>
  apply(op: SyncOp): Promise<void>
}

export async function loadSnapshot(backend: Backend, userId: string): Promise<Snapshot> {
  const tables = ['profiles', 'moderators', 'team_members', 'teams', 'team_private', 'connections', 'private_tasks', 'meetings', 'conversations', 'conversation_reads', 'messages', 'help_requests', 'help_responses', 'reports', 'blocks'] as const
  const results = await Promise.all(tables.map((t) => backend.select(t)))
  const get = (t: (typeof tables)[number]): Row[] => results[tables.indexOf(t)]
  const members = get('team_members')
  return {
    userId,
    profile: get('profiles').find((p) => p.id === userId) ?? null,
    isModerator: get('moderators').some((m) => m.user_id === userId),
    memberships: members.filter((m) => m.user_id === userId),
    teams: get('teams'),
    privates: get('team_private'),
    members,
    profiles: get('profiles'),
    connections: get('connections'),
    privateTasks: get('private_tasks'),
    meetings: get('meetings'),
    conversations: get('conversations'),
    reads: get('conversation_reads'),
    messages: get('messages'),
    helpRequests: get('help_requests'),
    helpResponses: get('help_responses'),
    reports: get('reports'),
    blocks: get('blocks'),
  }
}

export interface PushResult {
  readonly failed: readonly { readonly op: SyncOp; readonly message: string }[]
}

/** Applies writes in order. A failed write does not stop the rest; the caller reloads afterwards. */
export async function pushOps(backend: Backend, ops: readonly SyncOp[], isCurrent: () => boolean = () => true): Promise<PushResult> {
  const failed: { op: SyncOp; message: string }[] = []
  for (const op of ops) {
    if (!isCurrent()) break
    try {
      await backend.apply(op)
    } catch (error) {
      failed.push({ op, message: error instanceof Error ? error.message : String(error) })
    }
  }
  return { failed }
}

/** Turns a database refusal into a sentence a coach can act on. */
export function friendlyError(message: string): string {
  if (/Too many messages/i.test(message)) return 'You are sending messages too quickly. Please wait a minute and try again.'
  if (/row-level security|permission denied|violates row-level/i.test(message)) return 'That change is not allowed for your team. If your team is still waiting for verification, contacting other teams opens once it is verified.'
  if (/Team limit/i.test(message)) return 'You have reached the limit of three teams per account.'
  if (/fetch|network|Failed to fetch/i.test(message)) return 'TeamBridge could not reach the server. Check your connection; your last change may not have been saved.'
  return 'Some changes could not be saved. The page has been refreshed with the latest information.'
}
