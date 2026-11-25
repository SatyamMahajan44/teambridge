import { describe, expect, it } from 'vitest'
import { UFORCE_ID } from '../test/fixtures/teams'
import type { AppState } from '../types'
import { isAuthorized } from './authz'
import { moderationQueue, prefsFor, reportedMessageFor } from './selectors'
import { ROOKIE_ID, connection, conversationId, message, minutes, runStrict as run, withRookie } from './testUtils'

/**
 * The reducer is the only authority in this prototype and the contract a backend must keep.
 * Every action must come from the account that is acting (state.activeTeamId), and moderation
 * must come from the organizer role. These tests try to act for another team and expect no change.
 */
const OTHER = 'mont-royal-mecanique'

const asRookie = (): AppState => withRookie() // registering switches to the new account
const as = (state: AppState, teamId: string): AppState => run(state, { type: 'switchAccount', teamId })

describe('access control: acting for another team is refused', () => {
  it('cannot edit another team’s profile, contact details or kind', () => {
    const s = asRookie()
    const victim = s.teams.find((t) => t.id === UFORCE_ID)!
    const after = run(s, { type: 'updateTeam', team: { ...victim, about: 'hijacked', contactEmail: 'attacker@example.org' } })
    expect(after.teams.find((t) => t.id === UFORCE_ID)).toEqual(victim)

    const mine = s.teams.find((t) => t.id === ROOKIE_ID)!
    const own = run(s, { type: 'updateTeam', team: { ...mine, about: 'Updated by us' } })
    expect(own.teams.find((t) => t.id === ROOKIE_ID)?.about).toBe('Updated by us')

    const promoted = run(s, { type: 'updateTeam', team: { ...mine, kind: 'founding' } })
    expect(promoted.teams.find((t) => t.id === ROOKIE_ID)?.kind).toBe('user')
  })

  it('cannot change another team’s preferences, availability confirmation or annual review', () => {
    const s = asRookie()
    const before = s.teams.find((t) => t.id === UFORCE_ID)
    const after = run(
      s,
      { type: 'savePrefs', teamId: UFORCE_ID, prefs: { ...prefsFor(s, UFORCE_ID), digest: { ...prefsFor(s, UFORCE_ID).digest, recipientEmail: 'attacker@example.org' } } },
      { type: 'confirmAvailability', teamId: UFORCE_ID, at: minutes(5) },
      { type: 'completeAnnualReview', teamId: UFORCE_ID, at: minutes(5) },
      { type: 'markAllNotificationsRead', teamId: UFORCE_ID, at: minutes(5) },
    )
    expect(after.prefs[UFORCE_ID]).toEqual(s.prefs[UFORCE_ID])
    expect(after.teams.find((t) => t.id === UFORCE_ID)).toEqual(before)
    expect(after.notifications).toEqual(s.notifications)
  })

  it('cannot invite, re-role, remove or take ownership of another team’s members', () => {
    const s = asRookie()
    const theirs = s.members.find((m) => m.teamId === UFORCE_ID && m.role !== 'owner')!
    const after = run(
      s,
      { type: 'inviteMember', member: { id: 'mem-x', teamId: UFORCE_ID, displayName: 'Intruder', role: 'coach', status: 'invited', addedAt: minutes(1) } },
      { type: 'changeRole', memberId: theirs.id, role: 'member' },
      { type: 'removeMember', memberId: theirs.id },
      { type: 'transferOwnership', teamId: UFORCE_ID, toMemberId: theirs.id },
    )
    expect(after.members).toEqual(s.members)
  })

  it('cannot send, start or answer a conversation as another team', () => {
    const s = asRookie()
    const convo = s.conversations.find((c) => c.status === 'active' && !c.teamIds.includes(ROOKIE_ID))!
    const [a] = convo.teamIds
    const forged = run(s, { type: 'sendMessage', message: message({ id: 'forged', conversationId: convo.id, senderTeamId: a, body: 'Pretending to be them' }) })
    expect(forged.messages.some((m) => m.id === 'forged')).toBe(false)

    const id = conversationId(UFORCE_ID, OTHER)
    const started = run(s, {
      type: 'startConversation',
      conversation: { id, teamIds: [UFORCE_ID, OTHER], status: 'request', requestedBy: UFORCE_ID, createdAt: minutes(1), lastReadAt: {}, mutedBy: [] },
      message: message({ id: 'forged-start', conversationId: id, senderTeamId: UFORCE_ID, body: 'Hi' }),
    })
    expect(started.messages.some((m) => m.id === 'forged-start')).toBe(false)

    const pending = s.conversations.find((c) => c.status === 'request')
    if (pending) {
      const answerer = pending.teamIds.find((t) => t !== pending.requestedBy)!
      const answered = run(s, { type: 'respondConversation', id: pending.id, accept: true, byTeamId: answerer, at: minutes(2) })
      expect(answered.conversations.find((c) => c.id === pending.id)?.status).toBe('request')
    }
  })

  it('cannot read, mute or mark as read a conversation for another team', () => {
    const s = asRookie()
    const convo = s.conversations.find((c) => !c.teamIds.includes(ROOKIE_ID))!
    const after = run(s, { type: 'markRead', conversationId: convo.id, teamId: convo.teamIds[0], at: minutes(9) }, { type: 'toggleMute', conversationId: convo.id, teamId: convo.teamIds[0] })
    expect(after.conversations).toEqual(s.conversations)
  })

  it('cannot accept, decline or withdraw a connection on behalf of the other side', () => {
    const base = as(withRookie(), ROOKIE_ID)
    const s = run(base, { type: 'requestConnection', connection: connection({ id: 'c-authz', fromTeamId: ROOKIE_ID, toTeamId: UFORCE_ID }) })
    expect(s.connections.find((c) => c.id === 'c-authz')?.status).toBe('pending')

    const accepted = run(s, { type: 'acceptConnection', id: 'c-authz', sharedGoal: 'g', nextStep: 'n', at: minutes(3) })
    const declined = run(s, { type: 'declineConnection', id: 'c-authz', at: minutes(3) })
    expect(accepted.connections.find((c) => c.id === 'c-authz')?.status).toBe('pending')
    expect(declined.connections.find((c) => c.id === 'c-authz')?.status).toBe('pending')

    const receiver = as(s, UFORCE_ID)
    expect(run(receiver, { type: 'withdrawConnection', id: 'c-authz', at: minutes(3) }).connections.find((c) => c.id === 'c-authz')?.status).toBe('pending')
    expect(run(receiver, { type: 'acceptConnection', id: 'c-authz', sharedGoal: 'g', nextStep: 'n', at: minutes(3) }).connections.find((c) => c.id === 'c-authz')?.status).toBe('active')

    const active = run(receiver, { type: 'acceptConnection', id: 'c-authz', sharedGoal: 'g', nextStep: 'n', at: minutes(3) })
    const outsider = as(active, OTHER)
    const tampered = run(
      outsider,
      { type: 'pauseConnection', id: 'c-authz', at: minutes(4) },
      { type: 'completeConnection', id: 'c-authz', note: 'Closed by a stranger', at: minutes(4) },
      { type: 'addTask', connectionId: 'c-authz', task: { id: 't-x', text: 'Injected', createdByTeamId: OTHER, state: 'agreed', private: false } },
    )
    expect(tampered.connections.find((c) => c.id === 'c-authz')).toEqual(active.connections.find((c) => c.id === 'c-authz'))

    const forgedRequest = run(s,{ type: 'requestConnection', connection: connection({ id: 'c-forged', fromTeamId: UFORCE_ID, toTeamId: OTHER }) })
    expect(forgedRequest.connections.some((c) => c.id === 'c-forged')).toBe(false)
  })

  it('cannot open, resolve, reopen, publish or mark helpful on another team’s help request', () => {
    const s = asRookie()
    const theirs = s.helpRequests.find((r) => r.teamId !== ROOKIE_ID && r.status === 'open')!
    const reply = s.helpResponses.find((r) => r.requestId === theirs.id)
    const after = run(
      s,
      { type: 'setHelpStatus', id: theirs.id, status: 'closed' },
      { type: 'resolveHelp', requestId: theirs.id, responseId: undefined, summary: 'Forged', publish: true },
      { type: 'setSolutionPublished', requestId: theirs.id, publish: true },
      ...(reply ? [{ type: 'markHelpful' as const, responseId: reply.id }] : []),
      { type: 'createHelpRequest', request: { ...theirs, id: 'help-forged' } },
    )
    expect(after.helpRequests).toEqual(s.helpRequests)
    expect(after.helpResponses).toEqual(s.helpResponses)
  })

  it('cannot file a report under another team’s name', () => {
    const s = asRookie()
    const after = run(s, { type: 'report', report: { id: 'rep-forged', reporterTeamId: UFORCE_ID, targetKind: 'team', targetId: OTHER, targetTeamId: OTHER, reason: 'spam', details: '', createdAt: minutes(1), status: 'open' } })
    expect(after.reports.some((r) => r.id === 'rep-forged')).toBe(false)
  })
})

describe('access control: moderation needs the organizer role', () => {
  it('a team cannot dismiss or action reports, or approve workshops', () => {
    const s0 = asRookie()
    const s = run(s0, { type: 'report', report: { id: 'rep-1', reporterTeamId: ROOKIE_ID, targetKind: 'team', targetId: OTHER, targetTeamId: OTHER, reason: 'unsafe', details: 'x', createdAt: minutes(1), status: 'open' } })
    expect(run(s, { type: 'reviewReport', id: 'rep-1', status: 'dismissed', note: 'Covering it up' }).reports.find((r) => r.id === 'rep-1')?.status).toBe('open')

    const pending = s.events.find((e) => e.status === 'pending-review')!
    expect(run(s, { type: 'reviewEvent', id: pending.id, action: 'approve', note: '', at: minutes(2) }).events.find((e) => e.id === pending.id)?.status).toBe('pending-review')

    const organizer = run(s, { type: 'setOrganizer', active: true })
    expect(run(organizer, { type: 'reviewReport', id: 'rep-1', status: 'actioned', note: 'ok' }).reports.find((r) => r.id === 'rep-1')?.status).toBe('actioned')
  })

  it('a report cannot be filed already closed', () => {
    const s = asRookie()
    const after = run(s, { type: 'report', report: { id: 'rep-2', reporterTeamId: ROOKIE_ID, targetKind: 'team', targetId: OTHER, targetTeamId: OTHER, reason: 'unsafe', details: '', createdAt: minutes(1), status: 'dismissed' } })
    expect(after.reports.find((r) => r.id === 'rep-2')?.status).toBe('open')
  })
})

describe('moderation visibility', () => {
  it('shows moderators only the reported message, and only in the organizer role', () => {
    const s = asRookie()
    const convo = s.conversations.find((c) => c.status === 'active' && c.teamIds.includes(UFORCE_ID))!
    const sender = convo.teamIds.find((t) => t !== UFORCE_ID)!
    const thread = s.messages.filter((m) => m.conversationId === convo.id && m.senderTeamId === sender)
    const target = thread[0]!
    const reported = run(as(s, UFORCE_ID), { type: 'report', report: { id: 'rep-msg', reporterTeamId: UFORCE_ID, targetKind: 'message', targetId: target.id, targetTeamId: sender, reason: 'youth-protection', details: '', createdAt: minutes(1), status: 'open' } })
    const report = reported.reports.find((r) => r.id === 'rep-msg')!

    expect(reportedMessageFor(reported, report)).toBeUndefined()
    const organizer = run(reported, { type: 'setOrganizer', active: true })
    expect(reportedMessageFor(organizer, report)?.id).toBe(target.id)
    // A forged report cannot be used to read a message from a different sender.
    expect(reportedMessageFor(organizer, { ...report, targetTeamId: UFORCE_ID })).toBeUndefined()
  })

  it('puts youth-protection and safety reports at the top of the queue', () => {
    const s = asRookie()
    const file = (id: string, reason: string, at: number) => ({ type: 'report' as const, report: { id, reporterTeamId: ROOKIE_ID, targetKind: 'team' as const, targetId: OTHER, targetTeamId: OTHER, reason, details: '', createdAt: minutes(at), status: 'open' as const } })
    const after = run(s, file('a', 'spam', 1), file('b', 'youth-protection', 3), file('c', 'unsafe', 2))
    expect(moderationQueue(after).filter((r) => ['a', 'b', 'c'].includes(r.id)).map((r) => r.id)).toEqual(['c', 'b', 'a'])
  })
})

describe('isAuthorized', () => {
  it('lets system actions and the labelled demo reply tool through', () => {
    const s = asRookie()
    expect(isAuthorized(s, { type: 'tick', now: minutes(1) })).toBe(true)
    expect(isAuthorized(s, { type: 'switchAccount', teamId: UFORCE_ID })).toBe(true)
  })
})
