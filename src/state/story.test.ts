import { describe, expect, it } from 'vitest'
import { loadState, saveState } from '../data/storage'
import { createSeedState } from '../data/seed'
import { UFORCE, UFORCE_ID } from '../data/teams'
import { applyFilters, applyIntentFilters } from './storyHelpers'
import { recommend, rankTeams } from '../lib/matching'
import { baseForSearch, parseSearch } from '../lib/nlSearch'
import { defaultFiltersFor, freeFirst } from '../lib/filters'
import { zonedToUtc } from '../lib/time'
import { attentionFor } from './attention'
import { buildDigest } from './digest'
import { connectionsFor, conversationId, discoverableTeams, findEvent, messagesIn, notificationsFor, registrationFor, unreadCount, upcomingConfirmedMeetings } from './selectors'
import { ROOKIE_ID, connection, hours, meeting, message, NOW, ownerOf, rookieTeam, run, seed } from './testUtils'
import type { DemoState } from '../types'

/**
 * The presentation journey, driven through the same reducer and selectors the UI uses.
 * Every numbered step corresponds to a step in the demo walkthrough.
 */
describe('end-to-end demonstration story', () => {
  const store = new Map<string, string>()
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }
  const convo = conversationId(ROOKIE_ID, UFORCE_ID)

  it('runs from registration to reset', () => {
    // 1. A rookie team registers and saves preferences.
    let s: DemoState = run(seed(), { type: 'registerTeam', team: rookieTeam(), owner: ownerOf(ROOKIE_ID) })
    const prefs = { notifications: { requests: true, messages: true, meetings: true, events: true, helpBoard: true }, digest: { enabled: true, frequency: 'daily' as const, deliveryTime: '08:30', timeZone: 'Asia/Dubai', recipientEmail: 'rookie@example.org', categories: ['requests' as const, 'messages' as const, 'mentorship' as const, 'workshops' as const, 'changes' as const] }, display: { timeFormat: '24h' as const, compactLists: false } }
    s = run(s, { type: 'savePrefs', teamId: ROOKIE_ID, prefs })
    expect(s.prefs[ROOKIE_ID].digest.frequency).toBe('daily')

    // 2. Recommendations carry real availability overlap.
    const me = s.teams.find((t) => t.id === ROOKIE_ID)!
    const recs = recommend(me, discoverableTeams(s), 3, NOW)
    const mentor = [...recs.nearby, ...recs.international].find((r) => r.team.id === UFORCE_ID)
    expect(mentor?.overlap.hasOverlap).toBe(true)
    expect(mentor?.reasons.find((r) => r.kind === 'availability')?.text).toMatch(/Available together Saturday 15:00–18:00 in both Abu Dhabi and Dubai/)

    // 3. Natural-language search refines results.
    const intent = parseSearch('English-speaking team that can review our Java autonomous code this weekend', { team: me, now: NOW })
    const filters = applyIntentFilters(baseForSearch(defaultFiltersFor(me)), intent)
    const results = applyFilters(rankTeams(me, discoverableTeams(s), NOW), filters, me, NOW)
    expect(results.map((r) => r.team.id)).toContain(UFORCE_ID)
    expect(results.map((r) => r.team.id)).toContain('pacific-pulse') // busy teams are never hidden…
    const ordered = freeFirst(results, filters, me).map((r) => r.team.id)
    expect(ordered.indexOf(UFORCE_ID)).toBeLessThan(ordered.indexOf('pacific-pulse')) // …they just come after the free ones

    // 4. Request a connection.
    s = run(s, { type: 'requestConnection', connection: connection({ id: 'conn-story', fromTeamId: ROOKIE_ID, toTeamId: UFORCE_ID, supportType: 'one-time', createdAt: hours(1) }) })
    expect(connectionsFor(s, ROOKIE_ID).outgoing.map((c) => c.id)).toContain('conn-story')

    // 5. The mentor team accepts using the account switcher.
    s = run(s, { type: 'switchAccount', teamId: UFORCE_ID })
    expect(connectionsFor(s, UFORCE_ID).incoming.map((c) => c.id)).toContain('conn-story')
    s = run(s, { type: 'acceptConnection', id: 'conn-story', sharedGoal: 'Structure our first autonomous OpMode', nextStep: 'Share the draft code', at: hours(2) })
    expect(connectionsFor(s, ROOKIE_ID).active.map((c) => c.id)).toContain('conn-story')

    // 6. Both teams exchange messages, including a code snippet.
    s = run(s, { type: 'sendMessage', message: message({ id: 'st-1', conversationId: convo, senderTeamId: UFORCE_ID, senderRole: 'student-admin', body: 'Welcome! Could you paste your OpMode skeleton?', createdAt: hours(3) }) })
    expect(unreadCount(s, s.conversations.find((c) => c.id === convo)!, ROOKIE_ID)).toBe(1)
    s = run(s, { type: 'switchAccount', teamId: ROOKIE_ID }, { type: 'markRead', conversationId: convo, teamId: ROOKIE_ID, at: hours(4) })
    s = run(s, { type: 'sendMessage', message: message({ id: 'st-2', conversationId: convo, senderTeamId: ROOKIE_ID, body: 'Here it is:\n\n```java\n@Autonomous\npublic class Auto extends LinearOpMode {}\n```', createdAt: hours(5) }) })
    expect(messagesIn(s, convo).filter((m) => m.kind === 'text').map((m) => m.id)).toContain('st-2')
    expect(unreadCount(s, s.conversations.find((c) => c.id === convo)!, UFORCE_ID)).toBe(1)

    // 7. One team proposes a meeting; the other accepts. Nothing is confirmed in between.
    const slot = zonedToUtc('2026-11-14', '16:00', 'Asia/Dubai')
    s = run(s, { type: 'proposeMeeting', meeting: meeting({ id: 'mtg-story', connectionId: 'conn-story', proposedByTeamId: ROOKIE_ID, startsAt: slot, createdAt: hours(6) }) })
    expect(upcomingConfirmedMeetings(s, ROOKIE_ID, NOW).some((m) => m.id === 'mtg-story')).toBe(false)
    s = run(s, { type: 'switchAccount', teamId: UFORCE_ID }, { type: 'respondMeeting', id: 'mtg-story', response: 'accept', byTeamId: UFORCE_ID, at: hours(7) })

    // 8. The confirmed session appears in both dashboards and the digest.
    for (const team of [ROOKIE_ID, UFORCE_ID]) {
      expect(upcomingConfirmedMeetings(s, team, NOW).some((m) => m.id === 'mtg-story')).toBe(true)
      const digest = buildDigest(s, team, new Date(hours(8)))
      expect(digest.sections.find((x) => x.category === 'mentorship')!.items.some((i) => i.status === 'confirmed' && i.href.includes('conn-story'))).toBe(true)
    }

    // 9. A team RSVPs to a workshop.
    s = run(s, { type: 'registerForEvent', id: 'reg-story', eventId: 'ev-uforce-demo', teamId: ROOKIE_ID, at: hours(9) })
    expect(registrationFor(s, 'ev-uforce-demo', ROOKIE_ID)?.status).toBe('going')

    // 10. The host reschedules it, and the attendee sees the change.
    const before = findEvent(s, 'ev-uforce-demo')!
    s = run(s, { type: 'rescheduleEvent', id: before.id, startsAt: new Date(new Date(before.startsAt).getTime() + 86_400_000).toISOString(), timeZone: before.timeZone, note: 'Moved by one day', at: hours(10) })
    expect(notificationsFor(s, ROOKIE_ID).some((n) => n.kind === 'event-change' && n.href === '/events/ev-uforce-demo')).toBe(true)
    expect(attentionFor(s, ROOKIE_ID, new Date(hours(11))).some((a) => a.kind === 'workshop-change')).toBe(true)

    // 11. The teams log a session outcome.
    const afterSession = new Date(new Date(slot).getTime() + 2 * 3_600_000)
    expect(attentionFor(s, UFORCE_ID, afterSession).some((a) => a.id === 'ci-conn-story')).toBe(true)
    s = run(s, { type: 'addCheckIn', connectionId: 'conn-story', checkIn: { id: 'ci-story', happened: 'yes', workedOn: 'Reviewed OpMode structure', nextStep: 'Add a state machine', decision: 'continue', createdAt: afterSession.toISOString(), byTeamId: UFORCE_ID } })
    expect(attentionFor(s, UFORCE_ID, afterSession).some((a) => a.id === 'ci-conn-story')).toBe(false)

    // 12. A public help request is resolved with a solution summary.
    s = run(s, { type: 'createHelpRequest', request: { id: 'hr-story', teamId: ROOKIE_ID, title: 'OpMode will not start', category: 'programming', description: 'Our first OpMode does not appear on the Driver Hub.', expected: 'It lists under Autonomous.', actual: 'Nothing is listed.', tried: 'Rebuilt the project.', supportType: 'one-time', context: '', language: 'English', mode: 'remote', createdAt: hours(12), status: 'open' } })
    s = run(s, { type: 'addHelpReply', response: { id: 'resp-story', requestId: 'hr-story', teamId: UFORCE_ID, kind: 'reply', message: 'Add the @Autonomous annotation and rebuild.', createdAt: hours(13) } })
    s = run(s, { type: 'resolveHelp', requestId: 'hr-story', responseId: 'resp-story', summary: 'The OpMode needed the @Autonomous annotation before it appeared in the list.', publish: true })
    expect(s.helpRequests.find((r) => r.id === 'hr-story')).toMatchObject({ status: 'resolved', solutionPublished: true })

    // 13. Refreshing retains the state.
    expect(saveState(s, storage)).toBe(true)
    const reloaded = loadState(storage, NOW)
    expect(reloaded).toEqual(s)
    expect(reloaded.teams.some((t) => t.id === ROOKIE_ID)).toBe(true)

    // 14. Reset restores the starting scenario.
    const reset = run(reloaded, { type: 'reset', state: createSeedState(NOW) })
    expect(reset).toEqual(createSeedState(NOW))
    expect(reset.teams.some((t) => t.id === ROOKIE_ID)).toBe(false)
    expect(reset.activeTeamId).toBe(UFORCE.id)
  })

  it('shows organizer approval of a workshop and a clear rematching path', () => {
    let s = seed()
    s = run(s, { type: 'setOrganizer', active: true }, { type: 'reviewEvent', id: 'ev-wiring-proposal', action: 'approve', note: 'Approved (simulated review)', at: hours(1) })
    expect(findEvent(s, 'ev-wiring-proposal')?.status).toBe('approved')

    // The unanswered request expires; the requester is told and can look for another team.
    s = run(s, { type: 'switchAccount', teamId: UFORCE_ID }, { type: 'tick', now: new Date(NOW.getTime() + 3 * 86_400_000).toISOString() })
    const expired = s.connections.find((c) => c.id === 'conn-lonestar-unanswered')!
    expect(expired.status).toBe('expired')
    const note = notificationsFor(s, UFORCE_ID).find((n) => n.title.includes('Lone Star Linkage') && n.title.includes('expired'))!
    expect(note.href).toBe('/teams?need=cad')
    // A new request to a different team is now allowed.
    const next = run(s, { type: 'requestConnection', connection: connection({ id: 'conn-rematch', fromTeamId: UFORCE_ID, toTeamId: 'falcon-forge', topic: 'cad', supportType: 'recurring', createdAt: hours(80) }) })
    expect(next.connections.find((c) => c.id === 'conn-rematch')?.status).toBe('pending')
  })
})
