import { describe, expect, it } from 'vitest'
import { formatHours, formatOffset, hoursApart, offsetMinutes, relativeTime, zonedToUtc } from './time'
import { basicsSchema, connectionSchema, contactSchema, externalEventSchema, helpRequestSchema, helpSchema, meetingSchema, validate } from './validation'

describe('time helpers', () => {
  const at = new Date('2026-11-08T12:00:00Z')

  it('reads UTC offsets, including half-hour zones', () => {
    expect(offsetMinutes('Asia/Dubai', at)).toBe(240)
    expect(offsetMinutes('Asia/Kolkata', at)).toBe(330)
    expect(offsetMinutes('America/Chicago', at)).toBe(-360)
    expect(offsetMinutes('Not/AZone', at)).toBe(0)
  })

  it('formats offsets and differences', () => {
    expect(formatOffset(240)).toBe('UTC+4')
    expect(formatOffset(330)).toBe('UTC+5:30')
    expect(formatOffset(-360)).toBe('UTC−6')
    expect(formatOffset(0)).toBe('UTC')
    expect(hoursApart('Asia/Dubai', 'Asia/Kolkata', at)).toBe(1.5)
    expect(formatHours(1)).toBe('1 hour')
    expect(formatHours(0)).toBe('same time')
  })

  it('converts wall-clock time in a zone to UTC', () => {
    expect(zonedToUtc('2026-11-14', '17:00', 'Asia/Dubai')).toBe('2026-11-14T13:00:00.000Z')
    expect(zonedToUtc('2026-11-14', '18:00', 'America/Monterrey')).toBe('2026-11-15T00:00:00.000Z')
  })

  it('describes relative times', () => {
    expect(relativeTime('2026-11-07T12:00:00Z', at)).toBe('yesterday')
    expect(relativeTime('2026-11-05T12:00:00Z', at)).toBe('3 days ago')
    expect(relativeTime('2026-11-12T12:00:00Z', at)).toBe('in 4 days')
    expect(relativeTime('2026-11-08T09:00:00Z', at)).toBe('3h ago')
  })
})

describe('validation', () => {
  const base = {
    name: 'Desert Sparks',
    number: '',
    seasonsActive: 0,
    experience: 'rookie',
    country: 'AE',
    city: 'Abu Dhabi',
    timeZone: 'Asia/Dubai',
    timeZoneConfirmed: true,
    languages: ['English'],
  }

  it('allows a blank team number for forming teams but rejects letters', () => {
    expect(validate(basicsSchema, base).ok).toBe(true)
    const bad = validate(basicsSchema, { ...base, number: 'abc', languages: [] })
    expect(bad.ok).toBe(false)
    if (!bad.ok) {
      expect(bad.errors.number).toMatch(/digits only/)
      expect(bad.errors.languages).toMatch(/at least one language/)
    }
  })

  it('requires the time zone to be a real IANA zone and to be confirmed', () => {
    const unconfirmed = validate(basicsSchema, { ...base, timeZoneConfirmed: false })
    expect(unconfirmed.ok).toBe(false)
    if (!unconfirmed.ok) expect(unconfirmed.errors.timeZoneConfirmed).toMatch(/Confirm your time zone/)
    const invalid = validate(basicsSchema, { ...base, timeZone: 'Mars/Olympus' })
    expect(invalid.ok).toBe(false)
    if (!invalid.ok) expect(invalid.errors.timeZone).toMatch(/not a recognised/)
  })

  it('separates team age from member experience', () => {
    expect(validate(basicsSchema, { ...base, seasonsActive: 8, experience: 'rookie' }).ok).toBe(true)
    expect(validate(basicsSchema, { ...base, seasonsActive: -1 }).ok).toBe(false)
  })

  it('requires a help area and a valid availability window', () => {
    const r = validate(helpSchema, { offers: [], needs: [], supportTypes: ['one-time'], mode: 'remote', windows: [], capacity: 0 })
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errors.needs).toBeDefined()
      expect(r.errors.windows).toBeDefined()
    }
    const same = validate(helpSchema, { offers: ['java'], needs: [], supportTypes: ['one-time'], mode: 'remote', windows: [{ day: 'sat', start: '10:00', end: '10:00' }], capacity: 0 })
    expect(same.ok).toBe(false)
    expect(validate(helpSchema, { offers: ['java'], needs: [], supportTypes: ['one-time'], mode: 'remote', windows: [{ day: 'fri', start: '22:00', end: '02:00' }], capacity: 0 }).ok).toBe(true)
  })

  it('requires coach approval and a valid email', () => {
    const r = validate(contactSchema, { contactEmail: 'nope', coachConfirmed: false, policiesAccepted: false })
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errors.contactEmail).toBeDefined()
      expect(r.errors.coachConfirmed).toMatch(/coach/)
    }
    expect(validate(contactSchema, { contactEmail: 'team@example.org', coachConfirmed: true, policiesAccepted: false }).ok).toBe(false)
    expect(validate(contactSchema, { contactEmail: 'team@example.org', coachConfirmed: true, policiesAccepted: true }).ok).toBe(true)
  })

  it('validates connection requests', () => {
    const r = validate(connectionSchema, { topic: 'cad', goal: 'short', supportType: 'one-time', preferredTimes: 'Sat', intro: 'hi' })
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errors.goal).toMatch(/15/)
      expect(r.errors.intro).toMatch(/20/)
    }
  })

  it('shows only relevant help-request requirements per category', () => {
    const common = { title: 'A specific enough title', description: 'We are trying to do a particular thing here.', tried: 'Several things already', repoUrl: '', errorOutput: '', hardware: '', environment: '', sdkVersion: '', libraries: '', season: '', supportType: 'any', language: 'English', availabilityNote: '', mode: 'remote', expected: '', actual: '' }
    expect(validate(helpRequestSchema, { ...common, category: 'outreach' }).ok).toBe(true) // no SDK, error output or expected/actual needed
    const code = validate(helpRequestSchema, { ...common, category: 'programming' })
    expect(code.ok).toBe(false)
    if (!code.ok) expect(Object.keys(code.errors).sort()).toEqual(['actual', 'expected'])
    const rules = validate(helpRequestSchema, { ...common, category: 'rules' })
    expect(rules.ok).toBe(false)
    if (!rules.ok) expect(rules.errors.season).toMatch(/season/)
  })

  it('rejects non-web links', () => {
    const common = { title: 'A specific enough title', description: 'We are trying to do a particular thing here.', tried: 'Several things already', errorOutput: '', hardware: '', environment: '', sdkVersion: '', libraries: '', season: '', supportType: 'any', language: 'English', availabilityNote: '', mode: 'remote', expected: '', actual: '', category: 'cad' }
    const r = validate(helpRequestSchema, { ...common, expected: 'The slide holds', actual: 'It sags a lot', repoUrl: 'javascript:alert(1)' })
    expect(r.ok).toBe(false)
  })

  it('validates meeting proposals and external events', () => {
    expect(validate(meetingSchema, { date: '2026-11-14', time: '17:00', durationMinutes: 60, link: '', note: '' }).ok).toBe(true)
    expect(validate(meetingSchema, { date: '2026-11-14', time: '17:00', durationMinutes: 5, link: 'ftp://x', note: '' }).ok).toBe(false)
    const ext = { topic: 'Regional meetup', description: 'A community meetup run by an outside organizer.', date: '2026-12-01', time: '10:00', timeZone: 'Europe/London', durationMinutes: 120, language: 'English', difficulty: 'beginner', format: 'in-person', locationNote: '', organizer: 'Example Council', sourceUrl: 'https://example.org/a', registrationUrl: 'https://example.org/b', lastChecked: '2026-11-01' }
    expect(validate(externalEventSchema, ext).ok).toBe(true)
    expect(validate(externalEventSchema, { ...ext, registrationUrl: 'nope' }).ok).toBe(false)
  })
})
