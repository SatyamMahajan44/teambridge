import type { AppState } from '../types'
import {
  CONNECTION_MUTABLE,
  connectionToRow,
  conversationReadToRow,
  conversationToRow,
  helpRequestToRow,
  helpResponseToRow,
  meetingToRow,
  messageToRow,
  reportToRow,
  teamPrivateToRow,
  teamToRow,
} from './rows'
import type { Row } from './rows'
import { planSeasonSync } from './seasonDiff'

/** One database write. The server's row-level security has the final say on each. */
export type SyncOp =
  | { readonly table: string; readonly kind: 'insert'; readonly row: Row }
  | { readonly table: string; readonly kind: 'update'; readonly match: Row; readonly row: Row }
  | { readonly table: string; readonly kind: 'upsert'; readonly row: Row; readonly onConflict: string }
  | { readonly table: string; readonly kind: 'delete'; readonly match: Row }

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const byId = <T extends { readonly id: string }>(list: readonly T[]): Map<string, T> => new Map(list.map((x) => [x.id, x]))
const pick = (row: Row, keys: readonly string[]): Row => Object.fromEntries(keys.map((k) => [k, row[k]]))

/**
 * Works out the writes that turn `prev` into `next`, for records the signed-in person's teams own
 * or take part in. Changes to other teams' records (for example a help post moved to "in progress"
 * when its request is accepted) are left for that team; the next refresh shows the server's truth.
 * Writes are ordered so parents exist before children: teams, blocks, connections, conversations,
 * meetings, messages, Help Board, reports.
 */
export function planSync(prev: AppState, next: AppState): SyncOp[] {
  const ops: SyncOp[] = []
  const mine = new Set(next.accountIds)
  const actor = next.activeTeamId

  // Teams and their private contact.
  const prevTeams = byId(prev.teams)
  for (const t of next.teams) {
    if (!mine.has(t.id)) continue
    const before = prevTeams.get(t.id)
    const row = teamToRow(t)
    if (!before) ops.push({ table: 'teams', kind: 'insert', row })
    else if (!same(teamToRow(before), row)) {
      const { id, ...changes } = row
      ops.push({ table: 'teams', kind: 'update', match: { id }, row: changes })
    }
    if (t.contactEmail && (!before || before.contactEmail !== t.contactEmail || before.coachConfirmed !== t.coachConfirmed)) {
      ops.push({ table: 'team_private', kind: 'upsert', row: teamPrivateToRow(t), onConflict: 'team_id' })
    }
  }

  // Blocks made by the acting team.
  const blockedBefore = new Set(prev.blocked[actor] ?? [])
  const blockedAfter = new Set(next.blocked[actor] ?? [])
  for (const id of blockedAfter) if (!blockedBefore.has(id)) ops.push({ table: 'blocks', kind: 'insert', row: { blocker_team_id: actor, blocked_team_id: id } })
  for (const id of blockedBefore) if (!blockedAfter.has(id)) ops.push({ table: 'blocks', kind: 'delete', match: { blocker_team_id: actor, blocked_team_id: id } })

  // Connections, with private actions kept apart.
  const prevConnections = byId(prev.connections)
  for (const c of next.connections) {
    if (!mine.has(c.fromTeamId) && !mine.has(c.toTeamId)) continue
    const before = prevConnections.get(c.id)
    const row = connectionToRow(c)
    if (!before) ops.push({ table: 'connections', kind: 'insert', row })
    else if (!same(connectionToRow(before), row)) ops.push({ table: 'connections', kind: 'update', match: { id: c.id }, row: pick(row, CONNECTION_MUTABLE) })
    const privateBefore = byId((before?.tasks ?? []).filter((t) => t.private && mine.has(t.createdByTeamId)))
    const privateAfter = c.tasks.filter((t) => t.private && mine.has(t.createdByTeamId))
    for (const t of privateAfter) {
      if (!same(privateBefore.get(t.id), t)) ops.push({ table: 'private_tasks', kind: 'upsert', row: { id: t.id, team_id: t.createdByTeamId, connection_id: c.id, task: t }, onConflict: 'id' })
    }
    for (const id of privateBefore.keys()) if (!privateAfter.some((t) => t.id === id)) ops.push({ table: 'private_tasks', kind: 'delete', match: { id } })
  }

  // Conversations, then each team's own read position and mute.
  const prevConversations = byId(prev.conversations)
  for (const c of next.conversations) {
    const ours = c.teamIds.filter((t) => mine.has(t))
    if (ours.length === 0) continue
    const before = prevConversations.get(c.id)
    const row = conversationToRow(c)
    if (!before) ops.push({ table: 'conversations', kind: 'insert', row })
    else if (!same(conversationToRow(before), row)) ops.push({ table: 'conversations', kind: 'update', match: { id: c.id }, row: pick(row, ['status', 'status_before_block', 'requested_by', 'connection_id']) })
    for (const team of ours) {
      const changed = !before || before.lastReadAt[team] !== c.lastReadAt[team] || before.mutedBy.includes(team) !== c.mutedBy.includes(team)
      if (changed && (c.lastReadAt[team] || c.mutedBy.includes(team))) ops.push({ table: 'conversation_reads', kind: 'upsert', row: conversationReadToRow(c, team), onConflict: 'conversation_id,team_id' })
    }
  }

  // Meetings.
  const prevMeetings = byId(prev.meetings)
  const connectionTeams = new Map(next.connections.map((c) => [c.id, [c.fromTeamId, c.toTeamId]]))
  for (const m of next.meetings) {
    if (!(connectionTeams.get(m.connectionId) ?? []).some((t) => mine.has(t))) continue
    const before = prevMeetings.get(m.id)
    const row = meetingToRow(m)
    if (!before) ops.push({ table: 'meetings', kind: 'insert', row })
    else if (!same(meetingToRow(before), row)) ops.push({ table: 'meetings', kind: 'update', match: { id: m.id }, row: pick(row, ['status', 'responded_at', 'superseded_by', 'link', 'note']) })
  }

  // New messages written by our teams. System lines ("X accepted the connection") are written by the
  // database itself, so they are never sent.
  const prevMessageIds = new Set(prev.messages.map((m) => m.id))
  for (const m of next.messages) {
    if (prevMessageIds.has(m.id) || m.kind === 'system') continue
    if (mine.has(m.senderTeamId)) ops.push({ table: 'messages', kind: 'insert', row: messageToRow(m) })
  }

  // Help Board.
  const prevHelp = byId(prev.helpRequests)
  for (const h of next.helpRequests) {
    if (!mine.has(h.teamId)) continue
    const before = prevHelp.get(h.id)
    const row = helpRequestToRow(h)
    if (!before) ops.push({ table: 'help_requests', kind: 'insert', row })
    else if (!same(helpRequestToRow(before), row)) {
      ops.push({ table: 'help_requests', kind: 'update', match: { id: h.id }, row: pick(row, Object.keys(row).filter((k) => k !== 'id' && k !== 'team_id')) })
    }
  }
  const prevResponses = byId(prev.helpResponses)
  const ownerOf = new Map(next.helpRequests.map((h) => [h.id, h.teamId]))
  for (const r of next.helpResponses) {
    const before = prevResponses.get(r.id)
    if (!before && mine.has(r.teamId)) ops.push({ table: 'help_responses', kind: 'insert', row: helpResponseToRow(r) })
    else if (before && Boolean(before.helpful) !== Boolean(r.helpful) && mine.has(ownerOf.get(r.requestId) ?? '')) {
      ops.push({ table: 'help_responses', kind: 'update', match: { id: r.id }, row: { helpful: Boolean(r.helpful) } })
    }
  }

  // Reports: filed by our teams; reviewed only by moderators.
  const prevReports = byId(prev.reports)
  for (const r of next.reports) {
    const before = prevReports.get(r.id)
    if (!before && mine.has(r.reporterTeamId)) ops.push({ table: 'reports', kind: 'insert', row: reportToRow(r) })
    else if (before && before.status !== r.status && next.viewer?.isModerator) ops.push({ table: 'reports', kind: 'update', match: { id: r.id }, row: { status: r.status, review_note: r.reviewNote ?? null } })
  }

  return [...ops, ...planSeasonSync(prev, next)]
}
