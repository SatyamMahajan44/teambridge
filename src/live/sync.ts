import type { SyncOp } from './diff'
import type { Row } from './rows'
import type { Snapshot } from './snapshot'

/**
 * The few operations live mode needs from a database. Supabase implements it in the browser
 * (supabaseBackend.ts); tests implement it with PGlite to run the real migration.
 */
export interface Backend {
  /** Every row of a table the signed-in user may read (row-level security filters it). */
  select(table: string, columns?: string): Promise<Row[]>
  apply(op: SyncOp): Promise<void>
}

const TABLES = [
  'profiles', 'moderators', 'team_members', 'teams', 'team_private', 'connections', 'private_tasks', 'meetings', 'conversations', 'conversation_reads', 'messages',
  'help_requests', 'help_responses', 'reports', 'blocks',
  'workshop_topics', 'topic_interest', 'events', 'event_join_info', 'event_registrations', 'event_attendance',
  'design_reviews', 'review_posts', 'review_offers', 'review_marks', 'review_meetings',
  'circles', 'circle_members', 'circle_requests', 'circle_posts', 'circle_slots', 'circle_slot_responses', 'journeys', 'followups',
  'parts_bank_regions', 'parts_offers', 'parts_needs', 'parts_requests', 'parts_handovers', 'parts_need_statements', 'ack_letters',
] as const

/**
 * Columns loaded on every refresh, where not all of them. Letter logos and signatures are images of up
 * to a few hundred KB each; they are fetched only when a letter is opened (communityApi.letterImages).
 */
const COLUMNS: Partial<Record<(typeof TABLES)[number], string>> = {
  ack_letters: 'id,requester_team_id,recipient_team_id,kind,source_kind,source_id,title,body,period_start,period_end,request_note,status,edited_by_recipient,decline_note,'
    + 'requester_name,requester_number,recipient_name,recipient_number,recipient_place,signer_name,signer_role,signed_at,verify_code,content_hash,revoked_at,revoke_note,created_at,updated_at',
}
export type SnapshotTable = (typeof TABLES)[number]

export async function loadSnapshot(backend: Backend, userId: string): Promise<Snapshot> {
  const results = await Promise.all(TABLES.map((t) => backend.select(t, COLUMNS[t])))
  const get = (t: SnapshotTable): Row[] => results[TABLES.indexOf(t)]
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
    season: {
      topics: get('workshop_topics'), interest: get('topic_interest'),
      events: get('events'), joinInfo: get('event_join_info'), registrations: get('event_registrations'), attendance: get('event_attendance'),
      reviews: get('design_reviews'), reviewPosts: get('review_posts'), reviewOffers: get('review_offers'), reviewMarks: get('review_marks'), reviewMeetings: get('review_meetings'),
      circles: get('circles'), circleMembers: get('circle_members'), circleRequests: get('circle_requests'), circlePosts: get('circle_posts'),
      circleSlots: get('circle_slots'), circleResponses: get('circle_slot_responses'), journeys: get('journeys'), followups: get('followups'),
    },
    community: {
      regions: get('parts_bank_regions'), offers: get('parts_offers'), needs: get('parts_needs'), requests: get('parts_requests'), handovers: get('parts_handovers'),
      statements: get('parts_need_statements'), letters: get('ack_letters'),
    },
  }
}

export interface PushResult {
  readonly failed: readonly { readonly op: SyncOp; readonly message: string }[]
}

/** Applies writes in order. A failed write does not stop the rest; the caller reloads afterwards. */
export async function pushOps(backend: Backend, ops: readonly SyncOp[]): Promise<PushResult> {
  const failed: { op: SyncOp; message: string }[] = []
  for (const op of ops) {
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
  if (/fetch|network|timeouterror|aborterror|took too long/i.test(message)) return 'TeamBridge could not reach the server. Check your connection; your last change may not have been saved.'
  return 'Some changes could not be saved. The page has been refreshed with the latest information.'
}
