import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Action } from '../state/actions'
import { reducer } from '../state/reducer'
import { connection, message, rookieTeam } from '../state/testUtils'
import type { AppState } from '../types'
import { planSync } from './diff'
import { buildLiveState } from './snapshot'
import { loadSnapshot, pushOps } from './sync'
import { createTeam, createTestDb, pgBackend } from './testDb'
import type { TestDb } from './testDb'

/**
 * Live mode end to end: the app's own reducer, the sync planner and the production migration with
 * row-level security, as real signed-in people. Nothing is mocked except Supabase's HTTP layer.
 */
let db: TestDb
let alice: string, bob: string, mentor: string, carol: string, mo: string
const now = () => new Date().toISOString()
const soon = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()

async function view(user: string, activeTeamId?: string): Promise<AppState> {
  return buildLiveState(await loadSnapshot(pgBackend(db, user), user), { activeTeamId })
}

async function act(user: string, activeTeamId: string, ...actions: Action[]) {
  const before = await view(user, activeTeamId)
  const after = actions.reduce(reducer, before)
  const ops = planSync(before, after)
  const result = await pushOps(pgBackend(db, user), ops)
  return { ops, failed: result.failed.map((f) => `${f.op.kind} ${f.op.table}: ${f.message}`) }
}

beforeAll(async () => {
  db = await createTestDb()
  alice = await db.user('alice')
  bob = await db.user('bob')
  mentor = await db.user('mentor', 'mentor')
  carol = await db.user('carol')
  mo = await db.user('mo')
  await db.admin('insert into public.moderators (user_id) values ($1)', [mo])
  await createTeam(db, alice, 'alpha')
  await createTeam(db, bob, 'bravo')
  const [{ code }] = await db.as(alice, `insert into public.team_invites (team_id) values ('alpha') returning code`)
  await db.as(mentor, 'select public.join_team($1)', [code])
}, 60_000)

afterAll(async () => { await db.close() })

describe('live mode, end to end', () => {
  it('registers a team through the app: pending, private contact stored, invisible to others', async () => {
    const team = rookieTeam({ id: 'carol-team', name: 'Carol Robotics', contactEmail: 'coach@carol.example.org' })
    const r = await act(carol, '', { type: 'registerTeam', team, owner: { id: 'x', teamId: team.id, displayName: 'Carol', role: 'owner', status: 'active', addedAt: now() } })
    expect(r.failed).toEqual([])
    const mine = await view(carol)
    expect(mine.accountIds).toEqual(['carol-team'])
    expect(mine.teams.find((t) => t.id === 'carol-team')).toMatchObject({ verification: 'pending', contactEmail: 'coach@carol.example.org', languages: team.languages })
    expect((await view(alice, 'alpha')).teams.map((t) => t.id).sort()).toEqual(['alpha', 'bravo'])
  })

  it('an unverified team cannot reach anyone', async () => {
    const r = await act(carol, 'carol-team', { type: 'requestConnection', connection: connection({ id: 'c-carol', fromTeamId: 'carol-team', toTeamId: 'alpha', createdAt: now() }) })
    // The app refuses first, so nothing is sent; the database refuses the same write if one gets through.
    expect(r.ops.filter((o) => o.table === 'connections')).toEqual([])
    await expect(db.as(carol, `insert into public.connections (id, from_team_id, to_team_id, topic, goal, support_type, intro, status) values ('c-carol-raw', 'carol-team', 'alpha', 'cad', 'g', 'one-time', 'hi', 'pending')`)).rejects.toThrow()
    expect((await view(alice, 'alpha')).connections).toEqual([])
  })

  it('request, accept and message between two teams; every adult on both teams can read it', async () => {
    const sent = await act(alice, 'alpha', { type: 'requestConnection', connection: connection({ id: 'c1', fromTeamId: 'alpha', toTeamId: 'bravo', createdAt: now() }) })
    expect(sent.failed).toEqual([])

    const bobView = await view(bob, 'bravo')
    expect(bobView.connections.find((c) => c.id === 'c1')?.status).toBe('pending')
    expect(bobView.notifications.some((n) => n.kind === 'request')).toBe(true)

    const accepted = await act(bob, 'bravo', { type: 'acceptConnection', id: 'c1', sharedGoal: 'Fix our intake', nextStep: 'Share a video', at: now() })
    expect(accepted.failed).toEqual([])

    const aliceView = await view(alice, 'alpha')
    const convo = aliceView.conversations.find((c) => c.teamIds.includes('bravo'))!
    expect(convo.status).toBe('active')
    const said = await act(alice, 'alpha', { type: 'sendMessage', message: message({ id: 'msg-1', conversationId: convo.id, senderTeamId: 'alpha', body: 'Thanks! Our coach will join the call.', createdAt: now() }) })
    expect(said.failed).toEqual([])

    for (const [user, team] of [[bob, 'bravo'], [mentor, 'alpha']] as const) {
      const v = await view(user, team)
      expect(v.messages.map((m) => m.body)).toContain('Thanks! Our coach will join the call.')
    }
    const read = await act(bob, 'bravo', { type: 'markRead', conversationId: convo.id, teamId: 'bravo', at: now() })
    expect(read.failed).toEqual([])
    expect((await view(alice, 'alpha')).conversations.find((c) => c.id === convo.id)?.lastReadAt.bravo).toBeDefined()
  })

  it('a meeting is proposed by one team and confirmed by the other', async () => {
    const proposed = await act(alice, 'alpha', { type: 'proposeMeeting', meeting: { id: 'mt-1', connectionId: 'c1', proposedByTeamId: 'alpha', startsAt: soon(3), durationMinutes: 60, status: 'proposed', createdAt: now(), link: 'https://meet.example.org/abc' } })
    expect(proposed.failed).toEqual([])
    const confirmed = await act(bob, 'bravo', { type: 'respondMeeting', id: 'mt-1', response: 'accept', byTeamId: 'bravo', at: now() })
    expect(confirmed.failed).toEqual([])
    expect((await view(alice, 'alpha')).meetings.find((m) => m.id === 'mt-1')?.status).toBe('confirmed')
  })

  it('Help Board: post, reply, mark helpful and resolve', async () => {
    const posted = await act(alice, 'alpha', { type: 'createHelpRequest', request: { id: 'h-1', teamId: 'alpha', title: 'Intake double-feeds samples', category: 'cad', description: 'Two samples enter at once during auto.', tried: 'Added a flap', supportType: 'any', context: '', language: 'English', mode: 'remote', createdAt: now(), status: 'open' } })
    expect(posted.failed).toEqual([])
    const replied = await act(bob, 'bravo', { type: 'addHelpReply', response: { id: 'r-1', requestId: 'h-1', teamId: 'bravo', message: 'Add a compliant stop before the roller.', createdAt: now(), kind: 'reply' } })
    expect(replied.failed).toEqual([])
    const resolved = await act(alice, 'alpha', { type: 'resolveHelp', requestId: 'h-1', responseId: 'r-1', summary: 'A compliant stop fixed it.', publish: true })
    expect(resolved.failed).toEqual([])
    const seen = await view(bob, 'bravo')
    expect(seen.helpRequests.find((h) => h.id === 'h-1')).toMatchObject({ status: 'resolved', resolutionSummary: 'A compliant stop fixed it.' })
    expect(seen.helpResponses.find((r) => r.id === 'r-1')?.helpful).toBe(true)
  })

  it('a report reaches moderators with only the reported message, and blocking stops messages', async () => {
    const reported = await act(bob, 'bravo', { type: 'report', report: { id: 'rep-1', reporterTeamId: 'bravo', targetKind: 'message', targetId: 'msg-1', targetTeamId: 'alpha', reason: 'youth-protection', details: 'Checking the flow', createdAt: now(), status: 'open' } })
    expect(reported.failed).toEqual([])
    const modView = await view(mo)
    expect(modView.viewer?.isModerator).toBe(true)
    expect(modView.reports.map((r) => r.id)).toEqual(['rep-1'])
    expect(modView.messages.map((m) => m.id)).toEqual(['msg-1'])

    const blocked = await act(bob, 'bravo', { type: 'toggleBlock', teamId: 'alpha', at: now() })
    expect(blocked.failed).toEqual([])
    const aliceView = await view(alice, 'alpha')
    const convo = aliceView.conversations.find((c) => c.teamIds.includes('bravo'))!
    expect(convo.status).toBe('blocked')
    const attempt = await act(alice, 'alpha', { type: 'sendMessage', message: message({ id: 'msg-2', conversationId: convo.id, senderTeamId: 'alpha', body: 'Hello?', createdAt: now() }) })
    expect(attempt.ops).toEqual([])
    const forced = await pushOps(pgBackend(db, alice), [{ table: 'messages', kind: 'insert', row: { id: 'msg-2', conversation_id: convo.id, sender_team_id: 'alpha', body: 'Hello?', kind: 'text', attachments: null } }])
    expect(forced.failed.length).toBe(1)
  })
})
