import { describe, expect, it } from 'vitest'
import type { Schedule } from '../types'
import { describeOverlap, describeWindows, expandSchedule, fitsAvailability, intersectIntervals, mergeIntervals, noOverlapMessage, overlapBetween, summarizeOverlap, windowsFor } from './availability'

const sched = (...w: [Parameters<typeof windowsFor>[0], string, string][]): Schedule => ({ windows: w.flatMap(([d, s, e]) => windowsFor(d, s, e)), exceptions: [] })
const iso = (ms: number) => new Date(ms).toISOString()
const range = (from: string, to: string) => ({ from: new Date(from), to: new Date(to) })

const dubai = { timeZone: 'Asia/Dubai', city: 'Dubai', schedule: sched([['sat'], '16:00', '19:00']) }
const montreal = { timeZone: 'America/Toronto', city: 'Montréal', schedule: sched([['sat'], '06:00', '10:00']) }

describe('overlap between time zones', () => {
  it('finds the concrete shared slot and words it for both teams', () => {
    const slots = overlapBetween(dubai, montreal, range('2026-11-09T00:00:00Z', '2026-11-23T00:00:00Z'))
    expect(slots.map((s) => [iso(s.start), iso(s.end)])).toEqual([
      ['2026-11-14T12:00:00.000Z', '2026-11-14T15:00:00.000Z'],
      ['2026-11-21T12:00:00.000Z', '2026-11-21T15:00:00.000Z'],
    ])
    expect(describeOverlap(slots[0], dubai, montreal)).toBe('Saturday 16:00–19:00 Dubai / 07:00–10:00 Montréal')
  })

  it('does not treat sharing a weekday as availability', () => {
    const auckland = { timeZone: 'Pacific/Auckland', city: 'Auckland', schedule: sched([['sat'], '09:00', '12:00']) }
    const slots = overlapBetween({ ...dubai, schedule: sched([['sat'], '14:00', '19:00']) }, auckland, range('2026-11-09T00:00:00Z', '2026-12-07T00:00:00Z'))
    expect(slots).toHaveLength(0)
    const summary = summarizeOverlap({ ...dubai, schedule: sched([['sat'], '14:00', '19:00']) }, auckland, range('2026-11-09T00:00:00Z', '2026-12-07T00:00:00Z'))
    expect(summary.hasOverlap).toBe(false)
    expect(summary.reason).toBe('no-overlap')
    expect(noOverlapMessage(summary, 'Pacific Pulse')).toMatch(/asynchronous help.*propose another time/)
  })

  it('handles daylight saving: the same weekly window overlaps less after the clocks change', () => {
    // America/Toronto moves to daylight time on 14 March 2027.
    const slots = overlapBetween(dubai, montreal, range('2027-03-10T00:00:00Z', '2027-03-25T00:00:00Z'))
    expect(slots.map((s) => [iso(s.start), iso(s.end)])).toEqual([
      ['2027-03-13T12:00:00.000Z', '2027-03-13T15:00:00.000Z'],
      ['2027-03-20T12:00:00.000Z', '2027-03-20T14:00:00.000Z'],
    ])
    const summary = summarizeOverlap(dubai, montreal, range('2027-03-10T00:00:00Z', '2027-03-25T00:00:00Z'))
    expect(summary.dstShift).toBe(true)
  })

  it('handles half-hour offsets (India)', () => {
    const pune = { timeZone: 'Asia/Kolkata', city: 'Pune', schedule: sched([['sat'], '18:00', '22:00']) }
    const [slot] = overlapBetween(dubai, pune, range('2026-11-09T00:00:00Z', '2026-11-16T00:00:00Z'))
    expect(iso(slot.start)).toBe('2026-11-14T12:30:00.000Z')
    expect(iso(slot.end)).toBe('2026-11-14T15:00:00.000Z')
    expect(describeOverlap(slot, dubai, pune)).toBe('Saturday 16:30–19:00 Dubai / 18:00–20:30 Pune')
  })

  it('handles quarter-hour offsets (Nepal)', () => {
    const kathmandu = { timeZone: 'Asia/Kathmandu', city: 'Kathmandu', schedule: sched([['sat'], '17:45', '19:00']) }
    const [slot] = overlapBetween(dubai, kathmandu, range('2026-11-09T00:00:00Z', '2026-11-16T00:00:00Z'))
    expect(iso(slot.start)).toBe('2026-11-14T12:00:00.000Z')
    expect(iso(slot.end)).toBe('2026-11-14T13:15:00.000Z')
  })

  it('handles meetings that cross midnight and land on different local dates', () => {
    const night = { timeZone: 'Asia/Dubai', city: 'Dubai', schedule: sched([['fri'], '22:00', '02:00']) }
    const toronto = { timeZone: 'America/Toronto', city: 'Toronto', schedule: sched([['fri'], '13:00', '18:00']) }
    const [slot] = overlapBetween(night, toronto, range('2026-11-09T00:00:00Z', '2026-11-16T00:00:00Z'))
    expect(iso(slot.start)).toBe('2026-11-13T18:00:00.000Z')
    expect(iso(slot.end)).toBe('2026-11-13T22:00:00.000Z')
    expect(describeOverlap(slot, night, toronto)).toBe('Friday 22:00 – Saturday 02:00 Dubai / 13:00–17:00 Toronto')
  })

  it('catches a window that began the evening before the range starts', () => {
    const night = { timeZone: 'Asia/Dubai', schedule: sched([['fri'], '22:00', '02:00']) }
    const blocks = expandSchedule(night, new Date('2026-11-13T21:00:00Z'), new Date('2026-11-14T00:00:00Z'))
    expect(iso(blocks[0].end)).toBe('2026-11-13T22:00:00.000Z')
  })

  it('respects date-specific exceptions', () => {
    const withDayOff: typeof dubai = { ...dubai, schedule: { ...dubai.schedule, exceptions: [{ id: 'x', date: '2026-11-14', kind: 'unavailable' }] } }
    const slots = overlapBetween(withDayOff, montreal, range('2026-11-09T00:00:00Z', '2026-11-23T00:00:00Z'))
    expect(slots.map((s) => iso(s.start))).toEqual(['2026-11-21T12:00:00.000Z'])
    const extra: typeof dubai = { ...dubai, schedule: { windows: [], exceptions: [{ id: 'y', date: '2026-11-14', kind: 'available', start: '16:00', end: '18:00' }] } }
    expect(overlapBetween(extra, montreal, range('2026-11-09T00:00:00Z', '2026-11-23T00:00:00Z'))).toHaveLength(1)
  })

  it('ignores overlaps shorter than the minimum', () => {
    const short = { timeZone: 'Asia/Dubai', city: 'Dubai', schedule: sched([['sat'], '18:45', '20:00']) }
    expect(overlapBetween(dubai, short, range('2026-11-09T00:00:00Z', '2026-11-16T00:00:00Z'))).toHaveLength(0)
  })

  it('says when a team has not listed availability', () => {
    const empty = { timeZone: 'Asia/Dubai', city: 'Dubai', schedule: { windows: [], exceptions: [] } }
    expect(summarizeOverlap(dubai, empty, range('2026-11-09T00:00:00Z', '2026-11-23T00:00:00Z')).reason).toBe('no-schedule-them')
    expect(summarizeOverlap(empty, dubai, range('2026-11-09T00:00:00Z', '2026-11-23T00:00:00Z')).reason).toBe('no-schedule-you')
  })

  it('does not repeat identical times for teams in the same zone', () => {
    const sharjah = { timeZone: 'Asia/Dubai', city: 'Sharjah', schedule: sched([['sat'], '15:00', '18:00']) }
    const [slot] = overlapBetween(dubai, sharjah, range('2026-11-09T00:00:00Z', '2026-11-16T00:00:00Z'))
    expect(describeOverlap(slot, dubai, sharjah)).toBe('Saturday 16:00–18:00 in both Dubai and Sharjah')
  })

  it('produces the sentence shown to users', () => {
    const summary = summarizeOverlap(dubai, montreal, range('2026-11-09T00:00:00Z', '2026-11-23T00:00:00Z'))
    expect(summary.lines[0]).toBe('Available together Saturday 16:00–19:00 Dubai / 07:00–10:00 Montréal.')
    expect(summary.totalMinutes).toBe(360)
  })
})

describe('interval helpers', () => {
  it('merges and intersects', () => {
    expect(mergeIntervals([{ start: 5, end: 8 }, { start: 1, end: 3 }, { start: 2, end: 6 }])).toEqual([{ start: 1, end: 8 }])
    expect(intersectIntervals([{ start: 0, end: 10 }], [{ start: 5, end: 15 }, { start: 20, end: 30 }])).toEqual([{ start: 5, end: 10 }])
  })

  it('checks whether a proposed meeting fits inside availability', () => {
    expect(fitsAvailability(dubai, '2026-11-14T12:30:00Z', 60)).toBe(true)
    expect(fitsAvailability(dubai, '2026-11-14T14:30:00Z', 60)).toBe(false)
    expect(fitsAvailability(dubai, '2026-11-15T12:30:00Z', 60)).toBe(false)
  })

  it('describes windows in the owner’s own time', () => {
    expect(describeWindows(sched([['sun'], '10:00', '12:00'], [['sat'], '17:00', '19:00']))).toBe('Sat 17:00–19:00, Sun 10:00–12:00')
    expect(describeWindows({ windows: [], exceptions: [] })).toBe('No availability listed')
  })
})
