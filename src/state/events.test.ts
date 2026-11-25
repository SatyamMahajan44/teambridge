import { describe, expect, it } from 'vitest'
import { UFORCE_ID } from '../test/fixtures/teams'
import { findDuplicateEvents, placesLeft, placesTaken, waitlistOf } from '../lib/events'
import type { CommunityEvent } from '../types'
import { attentionFor } from './attention'
import { buildDigest } from './digest'
import { eventPlacesLeft, findEvent, notificationsFor, registrationFor, visibleEvents } from './selectors'
import { ROOKIE_ID, days, hours, minutes, NOW, ownerOf, rookieTeam, run, seed, withRookie } from './testUtils'

const reg = (id: string, eventId: string, teamId: string, at = hours(1), participants?: number) => ({ type: 'registerForEvent' as const, id, eventId, teamId, at, participants })

describe('registration, capacity and waitlists', () => {
  it('counts capacity in teams or in people', () => {
    const s = seed()
    const teams = findEvent(s, 'ev-practice-cluj')!
    expect(teams.capacityUnit).toBe('teams')
    expect(placesTaken(teams, s.registrations)).toBe(5)
    const people = findEvent(s, 'ev-java-es')!
    const next = run(s, reg('r1', 'ev-java-es', 'savanna-circuit', hours(1), 6))
    expect(placesTaken(people, next.registrations)).toBe(28 + 6)
    expect(eventPlacesLeft(next, people)).toBe(40 - 34)
  })

  it('registers when there is room and waitlists when full, then promotes in order on cancellation', () => {
    let s = run(seed(), reg('a', 'ev-practice-cluj', 'savanna-circuit'), reg('b', 'ev-practice-cluj', 'jade-axis'), reg('c', 'ev-practice-cluj', 'falcon-forge'))
    const event = findEvent(s, 'ev-practice-cluj')!
    expect(placesLeft(event, s.registrations)).toBe(0)
    s = run(s, reg('d', 'ev-practice-cluj', 'nile-gearworks', hours(2)), reg('e', 'ev-practice-cluj', 'paulista-pistons', hours(3)))
    expect(registrationFor(s, event.id, 'nile-gearworks')?.status).toBe('waitlist')
    expect(waitlistOf(event, s.registrations).map((r) => r.teamId)).toEqual(['nile-gearworks', 'paulista-pistons'])
    s = run(s, { type: 'cancelRegistration', eventId: event.id, teamId: 'jade-axis', at: hours(4) })
    expect(registrationFor(s, event.id, 'jade-axis')).toBeUndefined()
    expect(registrationFor(s, event.id, 'nile-gearworks')?.status).toBe('going')
    expect(registrationFor(s, event.id, 'paulista-pistons')?.status).toBe('waitlist')
    expect(notificationsFor(s, 'nile-gearworks').some((n) => n.title.startsWith('You are in'))).toBe(true)
  })

  it('refuses double registration, hosting teams, unapproved, external and past events', () => {
    const s = seed()
    const once = run(s, reg('a', 'ev-first-auto', 'jade-axis'))
    expect(run(once, reg('b', 'ev-first-auto', 'jade-axis')).registrations).toHaveLength(once.registrations.length)
    expect(run(s, reg('c', 'ev-first-auto', 'savanna-circuit')).registrations).toHaveLength(s.registrations.length)
    expect(run(s, reg('d', 'ev-wiring-proposal', 'jade-axis')).registrations).toHaveLength(s.registrations.length)
    expect(run(s, reg('e', 'ev-ext-meetup', 'jade-axis')).registrations).toHaveLength(s.registrations.length)
    expect(run(s, reg('f', 'ev-first-auto', 'jade-axis', days(30))).registrations).toHaveLength(s.registrations.length)
  })

  it('collects expected participants only for per-person events', () => {
    const s = seed()
    const perTeam = run(s, reg('t', 'ev-first-auto', 'jade-axis', hours(1), 5))
    expect(perTeam.registrations.at(-1)?.participants).toBe(5)
    expect(placesTaken(findEvent(perTeam, 'ev-first-auto')!, perTeam.registrations)).toBe(12)
    const perPerson = run(s, reg('p', 'ev-java-es', 'jade-axis', hours(1), 500))
    expect(perPerson.registrations.at(-1)?.participants).toBe(50)
  })
})

describe('rescheduling and cancelling', () => {
  it('notifies registrants, updates dashboards and appears in the digest', () => {
    let s = withRookie()
    s = run(s, reg('r', 'ev-uforce-demo', ROOKIE_ID, hours(1)), { type: 'toggleSavedEvent', eventId: 'ev-uforce-demo' })
    const before = findEvent(s, 'ev-uforce-demo')!
    const newStart = new Date(new Date(before.startsAt).getTime() + 2 * 86_400_000).toISOString()
    s = run(s, { type: 'rescheduleEvent', id: before.id, startsAt: newStart, timeZone: before.timeZone, note: 'Moved by two days', at: hours(2) })
    const after = findEvent(s, before.id)!
    expect(after.startsAt).toBe(newStart)
    expect(after.changes.at(-1)).toMatchObject({ type: 'rescheduled', previousStartsAt: before.startsAt, note: 'Moved by two days' })
    expect(notificationsFor(s, ROOKIE_ID).filter((n) => n.kind === 'event-change')).toHaveLength(1)
    expect(notificationsFor(s, UFORCE_ID).some((n) => n.title.startsWith('Rescheduled: Intro to autonomous'))).toBe(false)

    const attention = attentionFor(s, ROOKIE_ID, new Date(hours(3)))
    expect(attention.some((a) => a.kind === 'workshop-change' && a.title.includes('Rescheduled'))).toBe(true)
    const digest = buildDigest(s, ROOKIE_ID, new Date(hours(3)))
    const changes = digest.sections.find((x) => x.category === 'changes')!.items
    expect(changes.some((i) => i.status === 'change' && i.href === `/events/${before.id}`)).toBe(true)
    expect(digest.sections.find((x) => x.category === 'workshops')!.items[0].text).toContain('Intro to autonomous paths')
  })

  it('ignores a reschedule that changes nothing or targets an event that is not approved', () => {
    const s = seed()
    const e = findEvent(s, 'ev-first-auto')!
    expect(run(s, { type: 'rescheduleEvent', id: e.id, startsAt: e.startsAt, timeZone: e.timeZone, note: '', at: hours(1) })).toBe(s)
    expect(run(s, { type: 'rescheduleEvent', id: 'ev-wiring-proposal', startsAt: days(30), timeZone: 'Africa/Cairo', note: '', at: hours(1) })).toBe(s)
  })

  it('cancelling notifies everyone affected and keeps the record', () => {
    let s = run(seed(), reg('r', 'ev-first-auto', 'jade-axis', hours(1)))
    s = run(s, { type: 'cancelEvent', id: 'ev-first-auto', note: 'Host unwell', at: hours(2) })
    expect(findEvent(s, 'ev-first-auto')?.status).toBe('cancelled')
    expect(notificationsFor(s, 'jade-axis').some((n) => n.kind === 'event-cancelled' && n.body === 'Host unwell')).toBe(true)
    expect(run(s, { type: 'cancelEvent', id: 'ev-first-auto', note: '', at: hours(3) })).toBe(s)
    const seeded = buildDigest(seed(), UFORCE_ID, NOW)
    expect(seeded.sections.find((x) => x.category === 'changes')!.items.map((i) => i.text).join(' ')).toMatch(/Cancelled: Printing intake parts clinic/)
  })
})

describe('organizer review', () => {
  it('approves, declines or requests changes, and tells the host team', () => {
    const s = seed()
    const approved = run(s, { type: 'reviewEvent', id: 'ev-wiring-proposal', action: 'approve', note: 'Looks good', at: hours(1) })
    expect(findEvent(approved, 'ev-wiring-proposal')?.status).toBe('approved')
    expect(findEvent(approved, 'ev-wiring-proposal')?.reviewNotes.at(-1)).toMatchObject({ action: 'approved', note: 'Looks good' })
    expect(notificationsFor(approved, 'nile-gearworks').some((n) => n.kind === 'event-review')).toBe(true)
    expect(findEvent(run(s, { type: 'reviewEvent', id: 'ev-wiring-proposal', action: 'decline', note: 'Duplicate', at: hours(1) }), 'ev-wiring-proposal')?.status).toBe('declined')
    const changes = run(s, { type: 'reviewEvent', id: 'ev-wiring-proposal', action: 'request-changes', note: 'Add equipment list', at: hours(1) })
    expect(findEvent(changes, 'ev-wiring-proposal')?.status).toBe('changes-requested')
    const edited = run(s, { type: 'reviewEvent', id: 'ev-wiring-proposal', action: 'edit', note: 'Trimmed title', at: hours(1), edits: { topic: 'Wiring clinic' } })
    expect(findEvent(edited, 'ev-wiring-proposal')).toMatchObject({ topic: 'Wiring clinic', status: 'pending-review' })
  })

  it('lets a host resubmit after changes were requested', () => {
    const s = seed()
    const done = run(s, { type: 'resubmitEvent', id: 'ev-vision-changes', at: hours(1), edits: { prerequisites: 'Odometry working', equipment: 'Laptop and webcam', capacity: 20 } })
    expect(findEvent(done, 'ev-vision-changes')).toMatchObject({ status: 'pending-review', capacity: 20 })
    expect(run(s, { type: 'resubmitEvent', id: 'ev-first-auto', at: hours(1), edits: {} })).toBe(s)
  })

  it('hides proposals from the public list but shows them to their host and to organizers', () => {
    const s = seed()
    const publicIds = visibleEvents(run(s, { type: 'switchAccount', teamId: UFORCE_ID })).map((e) => e.id)
    expect(publicIds).not.toContain('ev-wiring-proposal')
    expect(publicIds).toContain('ev-jade-cancelled')
    expect(visibleEvents(run(s, { type: 'setOrganizer', active: true })).map((e) => e.id)).toContain('ev-wiring-proposal')
  })

  it('submits a new proposal into review, whatever status it claims', () => {
    const s = seed()
    const e = { ...findEvent(s, 'ev-first-auto')!, id: 'ev-new', status: 'approved' as const, hostTeamId: UFORCE_ID, changes: [{ id: 'x', at: '', type: 'edited' as const }] }
    const next = run(s, { type: 'submitEvent', event: e })
    expect(findEvent(next, 'ev-new')).toMatchObject({ status: 'pending-review', changes: [] })
    expect(visibleEvents(next).some((v) => v.id === 'ev-new')).toBe(true)
  })
})

describe('external listings', () => {
  it('flags likely duplicates by source link or by title and time', () => {
    const s = seed()
    const dup = findEvent(s, 'ev-ext-dup')!
    const hits = findDuplicateEvents(dup, s.events)
    expect(hits.map((h) => h.event.id)).toEqual(['ev-ext-meetup'])
    expect(hits[0].reason).toMatch(/Same source/)
    const similar: Pick<CommunityEvent, 'id' | 'topic' | 'startsAt' | 'external'> = { id: 'n', topic: 'Onshape CAD for drivetrains workshop', startsAt: findEvent(s, 'ev-onshape')!.startsAt }
    expect(findDuplicateEvents(similar, s.events).some((h) => h.event.id === 'ev-onshape')).toBe(true)
    expect(findDuplicateEvents({ id: 'z', topic: 'Totally different thing', startsAt: days(40) }, s.events)).toHaveLength(0)
  })

  it('keeps attribution and never allows registration through the platform', () => {
    const e = findEvent(seed(), 'ev-ext-meetup')!
    expect(e.external?.organizer).toMatch(/fictional/)
    expect(e.external?.lastChecked).toBeTruthy()
    expect(e.hostTeamId).toBeUndefined()
  })
})

describe('digest', () => {
  it('separates confirmed commitments from recommendations and links every item to its source', () => {
    const s = seed()
    const digest = buildDigest(s, UFORCE_ID, NOW)
    const items = digest.sections.flatMap((x) => x.items)
    expect(items.length).toBeGreaterThan(5)
    expect(items.every((i) => i.href.startsWith('/'))).toBe(true)
    const confirmed = digest.sections.find((x) => x.category === 'mentorship')!.items
    expect(confirmed.some((i) => i.status === 'confirmed' && /Confirmed by both teams/.test(i.detail ?? ''))).toBe(true)
    expect(confirmed.some((i) => i.status === 'pending' && /not confirmed/i.test(i.detail ?? ''))).toBe(true)
    const opportunities = digest.sections.find((x) => x.category === 'opportunities')!.items
    expect(opportunities.length).toBeGreaterThan(0)
    expect(opportunities.every((i) => i.status === 'recommendation')).toBe(true)
    expect(digest.sections.find((x) => x.category === 'requests')!.items.every((i) => i.status === 'pending')).toBe(true)
  })

  it('honours category choices and reports only existing records', () => {
    const s = seed()
    const limited = buildDigest(s, UFORCE_ID, NOW, ['requests'])
    expect(limited.sections.map((x) => x.category)).toEqual(['requests'])
    const empty = buildDigest(withRookie(), ROOKIE_ID, new Date(minutes(5)))
    expect(empty.sections.find((x) => x.category === 'requests')!.items).toHaveLength(0)
    expect(empty.sections.find((x) => x.category === 'mentorship')!.items).toHaveLength(0)
    expect(empty.sections.find((x) => x.category === 'changes')!.items).toHaveLength(0)
    expect(empty.subject).toMatch(/Desert Sparks/)
  })

  it('suggests re-confirming stale availability', () => {
    const s = run(seed(), { type: 'switchAccount', teamId: UFORCE_ID })
    const stale = { ...s, teams: s.teams.map((t) => (t.id === UFORCE_ID ? { ...t, availabilityConfirmedAt: '2026-01-01T00:00:00Z' } : t)) }
    expect(buildDigest(stale, UFORCE_ID, NOW).sections.find((x) => x.category === 'next-actions')!.items.some((i) => i.id === 'na-confirm')).toBe(true)
    expect(ownerOf(UFORCE_ID).role).toBe('owner')
    expect(rookieTeam().timeZone).toBe('Asia/Dubai')
  })
})

describe('dashboard attention', () => {
  it('surfaces requests, proposals, unread messages, changes and sessions in priority order', () => {
    const items = attentionFor(seed(), UFORCE_ID, NOW)
    const kinds = items.map((i) => i.kind)
    expect(kinds).toEqual(expect.arrayContaining(['request', 'meeting-proposal', 'unread', 'conversation-request', 'workshop-change', 'no-reply', 'upcoming']))
    expect(items[0].needsAction).toBe(true)
    const firstInformational = items.findIndex((i) => !i.needsAction)
    expect(items.slice(firstInformational).every((i) => !i.needsAction)).toBe(true)
    expect(items.every((i) => i.href.startsWith('/'))).toBe(true)
  })

  it('asks for a check-in once a confirmed session has ended and none was logged', () => {
    const s = seed()
    const later = new Date(days(10))
    const pending = attentionFor(s, UFORCE_ID, later).filter((i) => i.kind === 'check-in')
    expect(pending).toHaveLength(1)
    const logged = run(s, { type: 'addCheckIn', connectionId: 'conn-montroyal-active', checkIn: { id: 'ci-x', happened: 'yes', workedOn: 'Reviewed video', nextStep: 'Decide', decision: 'continue', createdAt: days(10), byTeamId: UFORCE_ID } })
    expect(attentionFor(logged, UFORCE_ID, later).filter((i) => i.kind === 'check-in')).toHaveLength(0)
  })
})
