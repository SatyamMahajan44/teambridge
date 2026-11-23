import { describe, expect, it } from 'vitest'
import { matchTeam } from '../lib/matching'
import { UFORCE_ID } from '../data/teams'
import { loadState, saveState, STORAGE_KEY } from '../data/storage'
import { createSeedState } from '../data/seed'
import { MAX_MESSAGE_LENGTH } from './reducers/messaging'
import { blockedIds, canRequest, connectionsFor, conversationBetween, conversationId, conversationsFor, isBlockedBetween, lastMessage, messagesIn, meetingsOf, nextMeetingFor, notificationsFor, openConnectionWith, proposalsAwaiting, readByOther, totalUnread, unreadCount, upcomingConfirmedMeetings } from './selectors'
import { ROOKIE_ID, connection, days, hours, meeting, message, minutes, NOW, ownerOf, rookieTeam, run, seed, withRookie } from './testUtils'

const MONT = 'mont-royal-mecanique'
const mont = conversationId(UFORCE_ID, MONT)

describe('seed data tells the whole story', () => {
  const s = seed()

  it('has international teams, including the hard cases', () => {
    expect(s.teams.filter((t) => t.kind === 'demo')).toHaveLength(14)
    expect(s.teams.filter((t) => t.kind === 'demo').every((t) => t.number?.startsWith('D-'))).toBe(true)
    const uforce = s.teams.find((t) => t.id === UFORCE_ID)!
    const noOverlap = s.teams.filter((t) => t.id !== UFORCE_ID && !matchTeam(uforce, t, NOW).overlap.hasOverlap)
    const noLanguage = s.teams.filter((t) => t.id !== UFORCE_ID && matchTeam(uforce, t, NOW).sharedLanguages.length === 0)
    expect(noOverlap.map((t) => t.id)).toContain('pacific-pulse')
    expect(noLanguage.map((t) => t.id)).toContain('kansai-kinematics')
    expect(s.teams.some((t) => t.capacity === 0 && t.oneTimeHelp)).toBe(true)
    expect(s.teams.some((t) => t.seasonsActive >= 5 && t.experience === 'rookie')).toBe(true)
  })

  it('covers requests, conversations, meetings, events and help in every state', () => {
    const c = connectionsFor(s)
    expect(c.incoming).toHaveLength(2)
    expect(c.outgoing.map((x) => x.id)).toEqual(expect.arrayContaining(['conn-jade-outgoing', 'conn-lonestar-unanswered']))
    expect(c.active).toHaveLength(1)
    expect(c.past.map((x) => x.status).sort()).toEqual(['completed', 'declined', 'expired', 'withdrawn'])
    expect(s.meetings.map((m) => m.status)).toEqual(expect.arrayContaining(['confirmed', 'proposed']))
    expect(s.conversations.some((x) => x.status === 'request' && !x.connectionId)).toBe(true)
    expect(s.events.map((e) => e.status)).toEqual(expect.arrayContaining(['pending-review', 'changes-requested', 'approved', 'cancelled']))
    expect(s.events.some((e) => e.kind === 'external')).toBe(true)
    expect(s.events.some((e) => e.changes.some((ch) => ch.type === 'rescheduled'))).toBe(true)
    expect(s.helpRequests.some((r) => r.status === 'resolved' && r.solutionPublished)).toBe(true)
    expect(s.helpRequests.some((r) => r.status === 'resolved' && !r.solutionPublished)).toBe(true)
    expect(s.helpRequests.some((r) => r.category === 'rules')).toBe(true)
  })

  it('uses relative dates so nothing is stale', () => {
    expect(s.events.filter((e) => e.status === 'approved').every((e) => new Date(e.startsAt) > NOW)).toBe(true)
    const later = createSeedState(new Date('2027-05-01T00:00:00Z'))
    expect(later.events.filter((e) => e.status === 'approved').every((e) => new Date(e.startsAt) > new Date('2027-05-01T00:00:00Z'))).toBe(true)
  })

  it('has an unanswered request that is close to expiry', () => {
    const lone = s.connections.find((c) => c.id === 'conn-lonestar-unanswered')!
    expect((NOW.getTime() - new Date(lone.createdAt).getTime()) / 86_400_000).toBeGreaterThanOrEqual(7)
    expect(new Date(lone.expiresAt!).getTime()).toBeGreaterThan(NOW.getTime())
  })
})

describe('requests and connections', () => {
  it('prevents duplicate active requests', () => {
    const s = seed()
    expect(canRequest(s, UFORCE_ID, 'jade-axis', 'exchange')).toMatchObject({ ok: false })
    const again = run(s, { type: 'requestConnection', connection: connection({ id: 'dup', fromTeamId: UFORCE_ID, toTeamId: 'jade-axis' }) })
    expect(again.connections).toHaveLength(s.connections.length)
  })

  it('checks capacity per kind of support', () => {
    const s = seed()
    expect(canRequest(s, UFORCE_ID, 'nile-gearworks', 'recurring').ok).toBe(false)
    expect(canRequest(s, UFORCE_ID, 'nile-gearworks', 'one-time').ok).toBe(true)
  })

  it('opens a request with a conversation, an expiry and a notification', () => {
    const s = withRookie()
    const next = run(s, { type: 'requestConnection', connection: connection({ id: 'c1', fromTeamId: ROOKIE_ID, toTeamId: UFORCE_ID, createdAt: minutes(5) }) })
    const c = next.connections.find((x) => x.id === 'c1')!
    expect(c.status).toBe('pending')
    expect(c.expiresAt).toBe(new Date(new Date(c.createdAt).getTime() + 14 * 86_400_000).toISOString())
    expect(c.history[0].status).toBe('pending')
    expect(conversationBetween(next, ROOKIE_ID, UFORCE_ID)?.status).toBe('request')
    expect(messagesIn(next, conversationId(ROOKIE_ID, UFORCE_ID))[0].body).toBe(c.intro)
    expect(notificationsFor(next, UFORCE_ID).some((n) => n.kind === 'request' && n.href.includes('c1'))).toBe(true)
  })

  it('accepting activates the connection, opens messages and moves the help post to in-progress', () => {
    const s = seed()
    const next = run(s, { type: 'acceptConnection', id: 'conn-coral-incoming', sharedGoal: 'Finish within 5 cm', nextStep: 'Share code', at: hours(1) })
    const c = next.connections.find((x) => x.id === 'conn-coral-incoming')!
    expect(c.status).toBe('active')
    expect(c.expiresAt).toBeUndefined()
    expect(conversationBetween(next, UFORCE_ID, 'coral-coast-robotics')?.status).toBe('active')
    expect(next.helpRequests.find((r) => r.id === 'hr-autonomous-drift')?.status).toBe('in-progress')
    expect(c.history.map((h) => h.status)).toEqual(['pending', 'active'])
    expect(connectionsFor(next).active).toHaveLength(2)
  })

  it('records declined, withdrawn, expired and completed outcomes in history', () => {
    const s = seed()
    const declined = run(s, { type: 'declineConnection', id: 'conn-turia-incoming', at: hours(1) })
    expect(declined.connections.find((c) => c.id === 'conn-turia-incoming')?.status).toBe('declined')
    expect(conversationBetween(declined, UFORCE_ID, 'turia-robotics')?.status).toBe('declined')
    const withdrawn = run(s, { type: 'withdrawConnection', id: 'conn-jade-outgoing', at: hours(1) })
    expect(withdrawn.connections.find((c) => c.id === 'conn-jade-outgoing')?.history.at(-1)?.status).toBe('withdrawn')
    const completed = run(s, { type: 'completeConnection', id: 'conn-montroyal-active', note: 'Done', at: hours(1) })
    expect(connectionsFor(completed).past.map((c) => c.status)).toContain('completed')
    expect(run(s, { type: 'declineConnection', id: 'conn-montroyal-active', at: hours(1) })).toBe(s)
  })

  it('expires unanswered requests, tells the requester, and leaves answered ones alone', () => {
    const s = seed()
    const early = run(s, { type: 'tick', now: days(1) })
    expect(early.connections.find((c) => c.id === 'conn-lonestar-unanswered')?.status).toBe('pending')
    const late = run(s, { type: 'tick', now: days(3) })
    const lone = late.connections.find((c) => c.id === 'conn-lonestar-unanswered')!
    expect(lone.status).toBe('expired')
    expect(lone.history.at(-1)?.note).toMatch(/expired/)
    expect(conversationBetween(late, UFORCE_ID, 'lone-star-linkage')?.status).toBe('declined')
    expect(notificationsFor(late, UFORCE_ID).some((n) => n.title.includes('Lone Star Linkage') && n.title.includes('expired'))).toBe(true)
    expect(late.connections.find((c) => c.id === 'conn-montroyal-active')?.status).toBe('active')
    expect(openConnectionWith(late, 'lone-star-linkage')).toBeUndefined()
  })

  it('sends reminders at most every three days, and only the requester may', () => {
    const s = seed()
    const once = run(s, { type: 'sendReminder', id: 'conn-lonestar-unanswered', byTeamId: UFORCE_ID, at: hours(1) })
    expect(once.connections.find((c) => c.id === 'conn-lonestar-unanswered')?.reminders).toHaveLength(1)
    expect(lastMessage(once, conversationId(UFORCE_ID, 'lone-star-linkage'))?.kind).toBe('system')
    const twice = run(once, { type: 'sendReminder', id: 'conn-lonestar-unanswered', byTeamId: UFORCE_ID, at: hours(5) })
    expect(twice.connections.find((c) => c.id === 'conn-lonestar-unanswered')?.reminders).toHaveLength(1)
    const wrong = run(s, { type: 'sendReminder', id: 'conn-lonestar-unanswered', byTeamId: 'lone-star-linkage', at: hours(1) })
    expect(wrong).toBe(s)
    const later = run(once, { type: 'sendReminder', id: 'conn-lonestar-unanswered', byTeamId: UFORCE_ID, at: days(4) })
    expect(later.connections.find((c) => c.id === 'conn-lonestar-unanswered')?.reminders).toHaveLength(2)
  })

  it('pauses and resumes mentoring, and closes for a rematch', () => {
    const s = seed()
    const paused = run(s, { type: 'pauseConnection', id: 'conn-montroyal-active', at: hours(1) })
    expect(paused.connections.find((c) => c.id === 'conn-montroyal-active')?.status).toBe('paused')
    expect(connectionsFor(paused).active).toHaveLength(1)
    expect(run(paused, { type: 'resumeConnection', id: 'conn-montroyal-active', at: hours(2) }).connections.find((c) => c.id === 'conn-montroyal-active')?.status).toBe('active')
    const rematch = run(s, { type: 'requestRematch', id: 'conn-montroyal-active', note: 'Needs a CAD mentor', at: hours(1) })
    expect(rematch.connections.find((c) => c.id === 'conn-montroyal-active')?.status).toBe('closed')
  })

  it('keeps agreed actions apart from suggestions and private actions private', () => {
    const s = seed()
    const c = s.connections.find((x) => x.id === 'conn-montroyal-active')!
    expect(c.tasks.filter((t) => t.state === 'suggested')).toHaveLength(1)
    expect(c.tasks.find((t) => t.private)?.createdByTeamId).toBe(UFORCE_ID)
    const agreed = run(s, { type: 'setTaskState', connectionId: c.id, taskId: 'task-2', state: 'agreed' })
    expect(agreed.connections.find((x) => x.id === c.id)?.tasks.find((t) => t.id === 'task-2')?.state).toBe('agreed')
  })
})

describe('a specific time asked for in a request', () => {
  const asked = (offsetDays: number) => ({ startsAt: days(offsetDays), durationMinutes: 60 })
  const base = (requestedTime: { startsAt: string; durationMinutes: number }) => {
    const s = seed()
    return { ...s, connections: s.connections.map((c) => (c.id === 'conn-turia-incoming' ? { ...c, requestedTime } : c)) }
  }

  it('is confirmed for both teams when the receiver says yes', () => {
    const next = run(base(asked(5)), { type: 'acceptConnection', id: 'conn-turia-incoming', sharedGoal: 'Get driving', nextStep: 'Share photos', at: hours(1), confirmRequestedTime: true })
    const m = next.meetings.find((x) => x.connectionId === 'conn-turia-incoming')!
    expect(m).toMatchObject({ status: 'confirmed', proposedByTeamId: 'turia-robotics', startsAt: days(5) })
    expect(upcomingConfirmedMeetings(next, 'turia-robotics', NOW).map((x) => x.id)).toContain(m.id)
    expect(notificationsFor(next, 'turia-robotics').some((n) => n.body.includes('confirmed'))).toBe(true)
  })

  it('stays unconfirmed when the receiver suggests another time instead', () => {
    const counter = meeting({ id: 'm-other', connectionId: 'conn-turia-incoming', proposedByTeamId: UFORCE_ID, startsAt: days(6), createdAt: hours(1) })
    const next = run(base(asked(5)), { type: 'acceptConnection', id: 'conn-turia-incoming', sharedGoal: 'Get driving', nextStep: 'Share photos', at: hours(1), meeting: counter })
    expect(next.meetings.filter((x) => x.connectionId === 'conn-turia-incoming').map((x) => x.status)).toEqual(['proposed'])
    expect(upcomingConfirmedMeetings(next, 'turia-robotics', NOW).some((x) => x.connectionId === 'conn-turia-incoming')).toBe(false)
  })

  it('never confirms a requested time that has already passed, and a plain accept confirms nothing', () => {
    const past = run(base(asked(-1)), { type: 'acceptConnection', id: 'conn-turia-incoming', sharedGoal: 'Get driving', nextStep: 'x y z w', at: hours(1), confirmRequestedTime: true })
    expect(past.meetings.some((x) => x.connectionId === 'conn-turia-incoming')).toBe(false)
    const plain = run(base(asked(5)), { type: 'acceptConnection', id: 'conn-turia-incoming', sharedGoal: 'Get driving', nextStep: 'Share photos', at: hours(1) })
    expect(plain.meetings.some((x) => x.connectionId === 'conn-turia-incoming')).toBe(false)
  })

  it('is seeded on incoming requests so the demo shows both a fitting and a non-fitting time', () => {
    const s = seed()
    expect(s.connections.find((c) => c.id === 'conn-coral-incoming')?.requestedTime).toBeDefined()
    expect(s.connections.find((c) => c.id === 'conn-turia-incoming')?.requestedTime).toBeDefined()
  })
})

describe('meeting proposals', () => {
  const conn = 'conn-montroyal-active'

  it('is proposed, never confirmed, until the other team accepts', () => {
    const s = seed()
    const proposed = meeting({ id: 'm-new', connectionId: conn, proposedByTeamId: UFORCE_ID, startsAt: days(8), createdAt: hours(1) })
    const next = run(s, { type: 'proposeMeeting', meeting: { ...proposed, status: 'confirmed' } })
    expect(next.meetings.find((m) => m.id === 'm-new')?.status).toBe('proposed')
    expect(upcomingConfirmedMeetings(next, UFORCE_ID, NOW).some((m) => m.id === 'm-new')).toBe(false)
    const selfAccept = run(next, { type: 'respondMeeting', id: 'm-new', response: 'accept', byTeamId: UFORCE_ID, at: hours(2) })
    expect(selfAccept.meetings.find((m) => m.id === 'm-new')?.status).toBe('proposed')
    const accepted = run(next, { type: 'respondMeeting', id: 'm-new', response: 'accept', byTeamId: MONT, at: hours(2) })
    expect(accepted.meetings.find((m) => m.id === 'm-new')?.status).toBe('confirmed')
    expect(upcomingConfirmedMeetings(accepted, MONT, NOW).some((m) => m.id === 'm-new')).toBe(true)
  })

  it('lets the other team accept, decline or counter, and notifies the proposer', () => {
    const s = seed()
    expect(proposalsAwaiting(s, UFORCE_ID).map((m) => m.id)).toEqual(['mtg-montroyal-3'])
    const accepted = run(s, { type: 'respondMeeting', id: 'mtg-montroyal-3', response: 'accept', byTeamId: UFORCE_ID, at: hours(1) })
    expect(accepted.meetings.find((m) => m.id === 'mtg-montroyal-3')?.status).toBe('confirmed')
    expect(notificationsFor(accepted, MONT).some((n) => n.kind === 'meeting' && n.title.includes('confirmed'))).toBe(true)
    const declined = run(s, { type: 'respondMeeting', id: 'mtg-montroyal-3', response: 'decline', byTeamId: UFORCE_ID, at: hours(1) })
    expect(declined.meetings.find((m) => m.id === 'mtg-montroyal-3')?.status).toBe('declined')
    const counter = run(s, { type: 'counterMeeting', id: 'mtg-montroyal-3', byTeamId: UFORCE_ID, at: hours(1), meeting: meeting({ id: 'm-counter', connectionId: conn, proposedByTeamId: UFORCE_ID, startsAt: days(12), createdAt: hours(1) }) })
    expect(counter.meetings.find((m) => m.id === 'mtg-montroyal-3')).toMatchObject({ status: 'superseded', supersededBy: 'm-counter' })
    expect(counter.meetings.find((m) => m.id === 'm-counter')?.status).toBe('proposed')
    expect(proposalsAwaiting(counter, MONT).map((m) => m.id)).toEqual(['m-counter'])
  })

  it('reschedules: the old time stays confirmed until the new one is accepted', () => {
    const s = seed()
    const old = s.meetings.find((m) => m.id === 'mtg-montroyal-2')!
    const proposal = meeting({ id: 'm-resched', connectionId: conn, proposedByTeamId: UFORCE_ID, replaces: old.id, startsAt: days(9), createdAt: hours(1) })
    const proposed = run(s, { type: 'proposeMeeting', meeting: proposal })
    expect(proposed.meetings.find((m) => m.id === old.id)?.status).toBe('confirmed')
    const done = run(proposed, { type: 'respondMeeting', id: 'm-resched', response: 'accept', byTeamId: MONT, at: hours(2) })
    expect(done.meetings.find((m) => m.id === old.id)).toMatchObject({ status: 'superseded', supersededBy: 'm-resched' })
    expect(nextMeetingFor(done, conn, NOW)?.id).not.toBe(old.id)
  })

  it('cancels confirmed meetings and tells the other team', () => {
    const s = seed()
    const next = run(s, { type: 'cancelMeeting', id: 'mtg-montroyal-2', byTeamId: UFORCE_ID, at: hours(1) })
    expect(next.meetings.find((m) => m.id === 'mtg-montroyal-2')?.status).toBe('cancelled')
    expect(notificationsFor(next, MONT).some((n) => n.title.includes('cancelled'))).toBe(true)
    expect(run(next, { type: 'cancelMeeting', id: 'mtg-montroyal-2', byTeamId: UFORCE_ID, at: hours(2) })).toBe(next)
  })

  it('ignores proposals in the past, outside a connection, or on pending requests', () => {
    const s = seed()
    expect(run(s, { type: 'proposeMeeting', meeting: meeting({ id: 'past', connectionId: conn, proposedByTeamId: UFORCE_ID, startsAt: hours(-3), createdAt: hours(1) }) }).meetings).toHaveLength(s.meetings.length)
    expect(run(s, { type: 'proposeMeeting', meeting: meeting({ id: 'pending', connectionId: 'conn-jade-outgoing', proposedByTeamId: UFORCE_ID }) }).meetings).toHaveLength(s.meetings.length)
    expect(run(s, { type: 'proposeMeeting', meeting: meeting({ id: 'stranger', connectionId: conn, proposedByTeamId: 'jade-axis' }) }).meetings).toHaveLength(s.meetings.length)
    expect(meetingsOf(s, conn)).toHaveLength(3)
  })
})

describe('team-to-team messages across demo accounts', () => {
  it('shows a message sent by one account to the receiving account, as unread, until it is opened', () => {
    const s = seed()
    expect(unreadCount(s, s.conversations.find((c) => c.id === mont)!, UFORCE_ID)).toBe(1)
    const sent = run(s, { type: 'sendMessage', message: message({ id: 'm-x', conversationId: mont, senderTeamId: UFORCE_ID, senderRole: 'student-admin', body: 'Great, how about Saturday?', createdAt: hours(1) }) })
    const convo = sent.conversations.find((c) => c.id === mont)!
    expect(messagesIn(sent, mont).at(-1)?.body).toBe('Great, how about Saturday?')
    expect(unreadCount(sent, convo, MONT)).toBe(1)
    expect(notificationsFor(sent, MONT).some((n) => n.kind === 'message')).toBe(true)
    const m = messagesIn(sent, mont).at(-1)!
    expect(readByOther(convo, m)).toBe(false)
    const read = run(sent, { type: 'markRead', conversationId: mont, teamId: MONT, at: hours(2) })
    const readConvo = read.conversations.find((c) => c.id === mont)!
    expect(readByOther(readConvo, m)).toBe(true)
    expect(unreadCount(read, readConvo, MONT)).toBe(0)
  })

  it('does not fake replies or read receipts', () => {
    const s = seed()
    const sent = run(s, { type: 'sendMessage', message: message({ id: 'm-y', conversationId: mont, senderTeamId: UFORCE_ID, body: 'Hello', createdAt: hours(1) }) })
    expect(messagesIn(sent, mont).filter((m) => m.createdAt > hours(1))).toHaveLength(0)
    const simulated = run(sent, { type: 'simulateReply', message: message({ id: 'm-sim', conversationId: mont, senderTeamId: MONT, body: 'Sounds good (simulated)', createdAt: hours(2) }) })
    expect(messagesIn(simulated, mont).at(-1)?.simulated).toBe(true)
    expect(messagesIn(simulated, mont).find((m) => m.id === 'm-y')?.simulated).toBeUndefined()
    const spoof = run(sent, { type: 'sendMessage', message: message({ id: 'm-spoof', conversationId: mont, senderTeamId: MONT, body: 'x', createdAt: hours(3), simulated: true }) })
    expect(messagesIn(spoof, mont).find((m) => m.id === 'm-spoof')?.simulated).toBeUndefined()
  })

  it('rejects empty, oversized and out-of-conversation messages', () => {
    const s = seed()
    expect(run(s, { type: 'sendMessage', message: message({ id: 'e', conversationId: mont, senderTeamId: UFORCE_ID, body: '   ' }) })).toBe(s)
    expect(run(s, { type: 'sendMessage', message: message({ id: 'big', conversationId: mont, senderTeamId: UFORCE_ID, body: 'x'.repeat(MAX_MESSAGE_LENGTH + 1) }) })).toBe(s)
    expect(run(s, { type: 'sendMessage', message: message({ id: 'out', conversationId: mont, senderTeamId: 'jade-axis', body: 'hi' }) })).toBe(s)
  })

  it('holds a conversation request until it is accepted, and declining stops all messages', () => {
    const s = seed()
    const savanna = conversationId(UFORCE_ID, 'savanna-circuit')
    const blocked = run(s, { type: 'sendMessage', message: message({ id: 'early', conversationId: savanna, senderTeamId: UFORCE_ID, body: 'Hi' }) })
    expect(blocked).toBe(s)
    const accepted = run(s, { type: 'respondConversation', id: savanna, accept: true, byTeamId: UFORCE_ID, at: hours(1) })
    expect(accepted.conversations.find((c) => c.id === savanna)?.status).toBe('active')
    const reply = run(accepted, { type: 'sendMessage', message: message({ id: 'ok', conversationId: savanna, senderTeamId: UFORCE_ID, body: 'Happy to chat', createdAt: hours(2) }) })
    expect(messagesIn(reply, savanna).at(-1)?.body).toBe('Happy to chat')
    const declined = run(s, { type: 'respondConversation', id: savanna, accept: false, byTeamId: UFORCE_ID, at: hours(1) })
    expect(declined.conversations.find((c) => c.id === savanna)?.status).toBe('declined')
    expect(run(declined, { type: 'sendMessage', message: message({ id: 'no', conversationId: savanna, senderTeamId: 'savanna-circuit', body: 'Please?' }) })).toBe(declined)
    expect(conversationsFor(declined, UFORCE_ID).some((c) => c.id === savanna)).toBe(false)
    expect(run(s, { type: 'respondConversation', id: savanna, accept: true, byTeamId: 'savanna-circuit', at: hours(1) })).toBe(s)
  })

  it('lets a team message an unknown team by sending a conversation request', () => {
    const s = withRookie()
    const id = conversationId(ROOKIE_ID, 'kansai-kinematics')
    const started = run(s, { type: 'startConversation', conversation: { id, teamIds: [ROOKIE_ID, 'kansai-kinematics'], status: 'request', requestedBy: ROOKIE_ID, createdAt: hours(1), lastReadAt: {}, mutedBy: [] }, message: message({ id: 'first', conversationId: id, senderTeamId: ROOKIE_ID, body: 'Hello, may we chat?', createdAt: hours(1) }) })
    const convo = started.conversations.find((c) => c.id === id)!
    expect(convo.status).toBe('request')
    expect(unreadCount(started, convo, 'kansai-kinematics')).toBe(1)
    expect(run(started, { type: 'sendMessage', message: message({ id: 'second', conversationId: id, senderTeamId: ROOKIE_ID, body: 'Again?' }) })).toBe(started)
    expect(run(started, { type: 'respondConversation', id, accept: true, byTeamId: 'kansai-kinematics', at: hours(2) }).conversations.find((c) => c.id === id)?.status).toBe('active')
  })

  it('blocking stops new messages and requests in both directions, and unblocking restores the thread', () => {
    const s = seed()
    const blocked = run(s, { type: 'toggleBlock', teamId: MONT, at: hours(1) })
    expect(blockedIds(blocked)).toContain(MONT)
    expect(isBlockedBetween(blocked, MONT, UFORCE_ID)).toBe(true)
    expect(blocked.conversations.find((c) => c.id === mont)?.status).toBe('blocked')
    expect(run(blocked, { type: 'sendMessage', message: message({ id: 'b1', conversationId: mont, senderTeamId: UFORCE_ID, body: 'hello' }) })).toBe(blocked)
    expect(run(blocked, { type: 'sendMessage', message: message({ id: 'b2', conversationId: mont, senderTeamId: MONT, body: 'hello' }) })).toBe(blocked)
    expect(totalUnread(blocked, UFORCE_ID)).toBe(totalUnread(s, UFORCE_ID) - 1)
    expect(canRequest(blocked, MONT, UFORCE_ID, 'one-time').ok).toBe(false)
    const unblocked = run(blocked, { type: 'toggleBlock', teamId: MONT, at: hours(2) })
    expect(unblocked.conversations.find((c) => c.id === mont)?.status).toBe('active')
  })

  it('withdraws pending requests when a team is blocked', () => {
    const blocked = run(seed(), { type: 'toggleBlock', teamId: 'jade-axis', at: hours(1) })
    expect(blocked.connections.find((c) => c.id === 'conn-jade-outgoing')?.status).toBe('withdrawn')
    expect(conversationBetween(blocked, UFORCE_ID, 'jade-axis')?.status).toBe('blocked')
  })

  it('mutes notifications without hiding the unread count', () => {
    const s = run(seed(), { type: 'toggleMute', conversationId: mont, teamId: MONT })
    const sent = run(s, { type: 'sendMessage', message: message({ id: 'q', conversationId: mont, senderTeamId: UFORCE_ID, body: 'Quiet message', createdAt: hours(1) }) })
    expect(notificationsFor(sent, MONT).some((n) => n.kind === 'message')).toBe(false)
    expect(unreadCount(sent, sent.conversations.find((c) => c.id === mont)!, MONT)).toBe(1)
  })
})

describe('help board', () => {
  it('records a requester-selected solution, a short summary and permission to publish', () => {
    const s = seed()
    const resolved = run(s, { type: 'resolveHelp', requestId: 'hr-slide-sag', responseId: 'resp-1', summary: 'A constant-force spring plus a small hold power fixed the sag.', publish: true })
    const r = resolved.helpRequests.find((x) => x.id === 'hr-slide-sag')!
    expect(r).toMatchObject({ status: 'resolved', acceptedResponseId: 'resp-1', solutionPublished: true })
    expect(resolved.helpResponses.find((x) => x.id === 'resp-1')?.helpful).toBe(true)
    expect(run(s, { type: 'resolveHelp', requestId: 'hr-slide-sag', summary: '  ', publish: true })).toBe(s)
    const unpublished = run(resolved, { type: 'setSolutionPublished', requestId: 'hr-slide-sag', publish: false })
    expect(unpublished.helpRequests.find((x) => x.id === 'hr-slide-sag')?.solutionPublished).toBe(false)
  })

  it('reopening clears the resolution; closed is a separate state', () => {
    const reopened = run(seed(), { type: 'setHelpStatus', id: 'hr-portfolio', status: 'open' })
    expect(reopened.helpRequests.find((r) => r.id === 'hr-portfolio')).toMatchObject({ status: 'open', solutionPublished: false })
    expect(run(seed(), { type: 'setHelpStatus', id: 'hr-sponsors', status: 'closed' }).helpRequests.find((r) => r.id === 'hr-sponsors')?.status).toBe('closed')
  })

  it('offering help adds a reply, notifies the requester and avoids duplicate connections', () => {
    const s = seed()
    const reply = { id: 'resp-new', requestId: 'hr-sponsors', teamId: UFORCE_ID, kind: 'reply' as const, message: 'We can share a pitch outline.', createdAt: hours(1) }
    const c = connection({ id: 'c-offer', fromTeamId: UFORCE_ID, toTeamId: 'falcon-forge', topic: 'outreach', createdAt: hours(1) })
    const next = run(s, { type: 'offerHelp', response: reply, connection: c })
    expect(next.helpResponses.at(-1)?.id).toBe('resp-new')
    expect(next.connections.find((x) => x.id === 'c-offer')?.status).toBe('pending')
    expect(notificationsFor(next, 'falcon-forge').some((n) => n.kind === 'help')).toBe(true)
    const again = run(next, { type: 'offerHelp', response: { ...reply, id: 'resp-2' }, connection: { ...c, id: 'c-offer-2' } })
    expect(again.connections.filter((x) => x.fromTeamId === UFORCE_ID && x.toTeamId === 'falcon-forge' && x.status === 'pending')).toHaveLength(1)
  })

  it('stores clarifying questions as their own kind of reply', () => {
    const s = seed()
    const asked = run(s, { type: 'addHelpReply', response: { id: 'q1', requestId: 'hr-sponsors', teamId: UFORCE_ID, kind: 'question', message: 'Which city are you in?', createdAt: hours(1) } })
    expect(asked.helpResponses.at(-1)?.kind).toBe('question')
  })
})

describe('workspace: members, handover and preferences', () => {
  const owner = () => seed().members.find((m) => m.role === 'owner')!

  it('invites a fictional member, changes roles and removes members, but never creates a second owner', () => {
    const s = seed()
    const invited = run(s, { type: 'inviteMember', member: { id: 'mem-new', teamId: UFORCE_ID, displayName: 'New student', role: 'member', status: 'invited', addedAt: hours(1) } })
    expect(invited.members.find((m) => m.id === 'mem-new')?.status).toBe('invited')
    expect(run(invited, { type: 'inviteMember', member: { id: 'mem-dupe', teamId: UFORCE_ID, displayName: 'new student', role: 'member', status: 'invited', addedAt: hours(1) } }).members).toHaveLength(invited.members.length)
    expect(run(s, { type: 'inviteMember', member: { id: 'mem-owner2', teamId: UFORCE_ID, displayName: 'Second owner', role: 'owner', status: 'invited', addedAt: hours(1) } }).members).toHaveLength(s.members.length)
    const promoted = run(invited, { type: 'changeRole', memberId: 'mem-new', role: 'student-admin' })
    expect(promoted.members.find((m) => m.id === 'mem-new')?.role).toBe('student-admin')
    expect(run(promoted, { type: 'changeRole', memberId: owner().id, role: 'member' }).members.find((m) => m.id === owner().id)?.role).toBe('owner')
    expect(run(promoted, { type: 'removeMember', memberId: 'mem-new' }).members.some((m) => m.id === 'mem-new')).toBe(false)
    expect(run(promoted, { type: 'removeMember', memberId: owner().id }).members.some((m) => m.id === owner().id)).toBe(true)
  })

  it('transfers ownership to an active member, demoting the previous owner to coach', () => {
    const s = seed()
    const next = run(s, { type: 'transferOwnership', teamId: UFORCE_ID, toMemberId: 'mem-uforce-admin' })
    expect(next.members.filter((m) => m.role === 'owner').map((m) => m.id)).toEqual(['mem-uforce-admin'])
    expect(next.members.find((m) => m.id === owner().id)?.role).toBe('coach')
    const invited = run(s, { type: 'inviteMember', member: { id: 'mem-i', teamId: UFORCE_ID, displayName: 'Pending person', role: 'member', status: 'invited', addedAt: hours(1) } })
    expect(run(invited, { type: 'transferOwnership', teamId: UFORCE_ID, toMemberId: 'mem-i' })).toBe(invited)
  })

  it('completes the annual profile review', () => {
    const next = run(seed(), { type: 'completeAnnualReview', teamId: 'carpathian-bots', at: hours(1) })
    const t = next.teams.find((x) => x.id === 'carpathian-bots')!
    expect(t.availabilityConfirmedAt).toBe(hours(1))
    expect(t.capacityUpdatedAt).toBe(hours(1))
  })

  it('registers a team as a new demo account and switches to it; switching reaches registered and fictional demo accounts', () => {
    const s = withRookie()
    expect(s.activeTeamId).toBe(ROOKIE_ID)
    expect(s.accountIds).toEqual([UFORCE_ID, ROOKIE_ID])
    expect(s.members.some((m) => m.teamId === ROOKIE_ID && m.role === 'owner')).toBe(true)
    expect(run(s, { type: 'switchAccount', teamId: 'jade-axis' }).activeTeamId).toBe('jade-axis')
    expect(run(s, { type: 'switchAccount', teamId: 'unknown-team' }).activeTeamId).toBe(ROOKIE_ID)
    expect(run(s, { type: 'switchAccount', teamId: UFORCE_ID }).activeTeamId).toBe(UFORCE_ID)
  })

  it('switching to a team leaves organizer mode', () => {
    const org = run(seed(), { type: 'setOrganizer', active: true })
    expect(org.organizerActive).toBe(true)
    expect(run(org, { type: 'switchAccount', teamId: UFORCE_ID }).organizerActive).toBe(false)
  })

  it('suppresses notifications a team switched off', () => {
    const s = seed()
    const prefs = { notifications: { requests: false, messages: true, meetings: true, events: true, helpBoard: true }, digest: { enabled: true, frequency: 'weekly' as const, deliveryTime: '09:00', timeZone: 'Asia/Dubai', recipientEmail: 'a@b.co', categories: ['requests' as const] }, display: { timeFormat: '24h' as const, compactLists: false } }
    const quiet = run(s, { type: 'savePrefs', teamId: UFORCE_ID, prefs })
    const next = run(quiet, { type: 'requestConnection', connection: connection({ id: 'qc', fromTeamId: 'kansai-kinematics', toTeamId: UFORCE_ID, supportType: 'one-time', createdAt: hours(1) }) })
    expect(next.connections.some((c) => c.id === 'qc')).toBe(true)
    expect(notificationsFor(next, UFORCE_ID).some((n) => n.kind === 'request')).toBe(false)
  })

  it('tracks reports and organizer review', () => {
    const s = seed()
    const reported = run(s, { type: 'report', report: { id: 'rep-1', reporterTeamId: UFORCE_ID, targetKind: 'team', targetId: 'jade-axis', targetTeamId: 'jade-axis', reason: 'spam', details: '', createdAt: hours(1), status: 'actioned' } })
    expect(reported.reports.at(-1)?.status).toBe('open')
    const reviewed = run(reported, { type: 'reviewReport', id: 'rep-1', status: 'dismissed', note: 'No action needed.' })
    expect(reviewed.reports.at(-1)).toMatchObject({ status: 'dismissed', reviewNote: 'No action needed.' })
  })
})

describe('persistence and reset', () => {
  const memory = () => {
    const store = new Map<string, string>()
    return { store, getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }
  }

  it('round-trips state through storage', () => {
    const storage = memory()
    const s = run(withRookie(), { type: 'toggleSavedTeam', teamId: 'savanna-circuit' })
    expect(saveState(s, storage)).toBe(true)
    expect(loadState(storage, NOW)).toEqual(s)
  })

  it('falls back to fresh demo data for corrupt, outdated or malformed saved data', () => {
    const fresh = createSeedState(NOW)
    for (const raw of ['{not json', 'null', '[]', JSON.stringify({ version: 1 }), JSON.stringify({ ...fresh, version: 99 }), JSON.stringify({ ...fresh, teams: 'oops' }), JSON.stringify({ ...fresh, activeTeamId: 'ghost' }), JSON.stringify({ ...fresh, prefs: null })]) {
      const storage = memory()
      storage.store.set(STORAGE_KEY, raw)
      expect(loadState(storage, NOW)).toEqual(fresh)
    }
  })

  it('works when storage is unavailable', () => {
    expect(loadState(null, NOW)).toEqual(createSeedState(NOW))
    expect(saveState(seed(), null)).toBe(false)
    const failing = { getItem: () => null, setItem: () => { throw new Error('quota') }, removeItem: () => undefined }
    expect(saveState(seed(), failing)).toBe(false)
  })

  it('resets to the starting scenario', () => {
    const changed = run(withRookie(), { type: 'toggleBlock', teamId: MONT, at: hours(1) })
    expect(changed).not.toEqual(createSeedState(NOW))
    expect(run(changed, { type: 'reset', state: createSeedState(NOW) })).toEqual(createSeedState(NOW))
    expect(ownerOf('x').role).toBe('owner')
    expect(rookieTeam().id).toBe(ROOKIE_ID)
  })
})
