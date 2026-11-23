import { describe, expect, it } from 'vitest'
import { UFORCE_ID } from '../data/teams'
import type { DemoState } from '../types'
import { connection, conversationId, message, minutes, runStrict, seed } from '../state/testUtils'
import { planSync } from './diff'

/** Seed state viewed by a person who belongs to UFORCE only. */
const live = (): DemoState => ({ ...seed(), accountIds: [UFORCE_ID], activeTeamId: UFORCE_ID })
const tables = (ops: ReturnType<typeof planSync>) => ops.map((o) => `${o.kind} ${o.table}`)

describe('live sync plan', () => {
  it('sends a new message once, as a plain insert the database will stamp', () => {
    const s = live()
    const convo = s.conversations.find((c) => c.status === 'active' && c.teamIds.includes(UFORCE_ID))!
    const next = runStrict(s, { type: 'sendMessage', message: message({ id: 'msg-new', conversationId: convo.id, senderTeamId: UFORCE_ID, body: 'Hello' }) })
    const ops = planSync(s, next)
    const inserts = ops.filter((o) => o.table === 'messages')
    expect(inserts).toEqual([{ table: 'messages', kind: 'insert', row: { id: 'msg-new', conversation_id: convo.id, sender_team_id: UFORCE_ID, body: 'Hello', kind: 'text', attachments: null } }])
    expect(planSync(next, next)).toEqual([])
  })

  it('never sends simulated replies or other teams’ records', () => {
    const s = live()
    const convo = s.conversations.find((c) => c.status === 'active' && c.teamIds.includes(UFORCE_ID))!
    const partner = convo.teamIds.find((t) => t !== UFORCE_ID)!
    const next = runStrict(s, { type: 'simulateReply', message: message({ id: 'sim', conversationId: convo.id, senderTeamId: partner, body: 'fake' }) })
    expect(planSync(s, next).filter((o) => o.table === 'messages')).toEqual([])
    const otherTeam = s.teams.find((t) => t.id === partner)!
    const tampered: DemoState = { ...s, teams: s.teams.map((t) => (t.id === partner ? { ...otherTeam, about: 'changed' } : t)) }
    expect(planSync(s, tampered)).toEqual([])
  })

  it('creates the connection, its request conversation and intro message, in that order', () => {
    const s = live()
    const stranger = s.teams.find((t) => t.id !== UFORCE_ID && !s.conversations.some((c) => c.teamIds.includes(t.id) && c.teamIds.includes(UFORCE_ID)) && !s.connections.some((c) => [c.fromTeamId, c.toTeamId].includes(t.id) && [c.fromTeamId, c.toTeamId].includes(UFORCE_ID)))!
    const next = runStrict(s, { type: 'requestConnection', connection: connection({ id: 'c-new', fromTeamId: UFORCE_ID, toTeamId: stranger.id, supportType: 'one-time' }) })
    expect(next.connections.some((c) => c.id === 'c-new')).toBe(true)
    const ops = tables(planSync(s, next))
    expect(ops.indexOf('insert connections')).toBeLessThan(ops.indexOf('insert conversations'))
    expect(ops.indexOf('insert conversations')).toBeLessThan(ops.indexOf('insert messages'))
  })

  it('keeps private actions out of the shared connection row', () => {
    const s0 = live()
    const s = runStrict(s0, { type: 'requestConnection', connection: connection({ id: 'c-priv', fromTeamId: UFORCE_ID, toTeamId: 'savanna-circuit' }) })
    const next = runStrict(s, { type: 'addTask', connectionId: 'c-priv', task: { id: 't-private', text: 'Ask our coach first', createdByTeamId: UFORCE_ID, state: 'agreed', private: true } })
    const ops = planSync(s, next)
    expect(ops.find((o) => o.table === 'connections')).toBeUndefined()
    expect(ops).toContainEqual(expect.objectContaining({ table: 'private_tasks', kind: 'upsert', row: expect.objectContaining({ id: 't-private', team_id: UFORCE_ID, connection_id: 'c-priv' }) }))
  })

  it('updates only our own read position, never the other team’s', () => {
    const s = live()
    const convo = s.conversations.find((c) => c.teamIds.includes(UFORCE_ID))!
    const next = runStrict(s, { type: 'markRead', conversationId: convo.id, teamId: UFORCE_ID, at: minutes(30) })
    expect(planSync(s, next)).toEqual([{ table: 'conversation_reads', kind: 'upsert', row: { conversation_id: convo.id, team_id: UFORCE_ID, last_read_at: minutes(30), muted: convo.mutedBy.includes(UFORCE_ID) }, onConflict: 'conversation_id,team_id' }])
  })

  it('writes a block before the conversation it freezes', () => {
    const s = live()
    const convo = s.conversations.find((c) => c.status === 'active' && c.teamIds.includes(UFORCE_ID))!
    const partner = convo.teamIds.find((t) => t !== UFORCE_ID)!
    const next = runStrict(s, { type: 'toggleBlock', teamId: partner, at: minutes(5) })
    const ops = tables(planSync(s, next))
    expect(ops[0]).toBe('insert blocks')
    expect(ops).toContain('update conversations')
    expect(conversationId(UFORCE_ID, partner)).toBe(convo.id)
  })

  it('sends report reviews only for moderators', () => {
    const s = { ...live(), organizerActive: true }
    const report = s.reports[0]!
    const next = runStrict(s, { type: 'reviewReport', id: report.id, status: 'dismissed', note: 'ok' })
    expect(planSync(s, next)).toEqual([])
    const asModerator = { ...next, viewer: { userId: 'u', displayName: 'Mo', roleKind: 'coach' as const, isModerator: true, roles: {} } }
    expect(planSync(s, asModerator)).toEqual([{ table: 'reports', kind: 'update', match: { id: report.id }, row: { status: 'dismissed', review_note: 'ok' } }])
  })
})
