import { describe, expect, it } from 'vitest'
import { buildIcs, escapeText, foldLine, icsDate } from './ics'

describe('ics export', () => {
  const now = new Date('2026-11-09T08:00:00Z')
  const calendar = buildIcs([{ uid: 'mtg-1', title: 'Slide review, with Mont-Royal', startsAt: '2026-11-14T13:00:00.000Z', durationMinutes: 60, description: 'Agenda; bring video\nSecond line', location: 'https://example.org/meet', url: 'https://example.org/meet' }], now)

  it('writes a valid, UTC-based calendar file with CRLF line endings', () => {
    expect(calendar.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(calendar.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(calendar).toContain('DTSTART:20261114T130000Z')
    expect(calendar).toContain('DTEND:20261114T140000Z')
    expect(calendar).toContain('UID:mtg-1@teambridge.prototype')
    expect(calendar).toContain('STATUS:CONFIRMED')
  })

  it('escapes text and keeps lines within 75 octets', () => {
    expect(escapeText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne')
    expect(calendar).toContain('SUMMARY:Slide review\\, with Mont-Royal')
    const long = foldLine(`DESCRIPTION:${'é'.repeat(100)}`)
    for (const line of long.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  })

  it('never lets a value start a new calendar line', () => {
    const hostile = buildIcs([{ uid: 'x\r\nBEGIN:VEVENT', title: 'T', startsAt: '2026-11-14T13:00:00.000Z', durationMinutes: 30, url: 'https://example.org/a\r\nATTENDEE:evil' }], now)
    expect(hostile.split('\r\n').some((l) => l.startsWith('ATTENDEE'))).toBe(false)
    expect(hostile.split('\r\n').filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(1)
  })

  it('marks cancelled events', () => {
    expect(buildIcs([{ uid: 'x', title: 'T', startsAt: '2026-11-14T13:00:00.000Z', durationMinutes: 30, cancelled: true }], now)).toContain('STATUS:CANCELLED')
    expect(icsDate(new Date('2026-01-02T03:04:05Z'))).toBe('20260102T030405Z')
  })
})
