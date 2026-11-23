import type { AvailabilityException, AvailabilityWindow, Day, Schedule } from '../types'
import {
  addDaysToDate,
  dateInputValue,
  formatTimeInZone,
  isValidTimeZone,
  minutesOfTime,
  offsetMinutes,
  weekdayIndex,
  weekdayNameInZone,
  zonedToUtc,
} from './time'

/**
 * Real availability maths.
 *
 * Each team stores recurring weekly windows ("Saturday 17:00–19:00") in its own IANA time zone,
 * plus optional date-specific exceptions. To compare two teams we expand both into concrete UTC
 * intervals for a date range (so daylight-saving changes, half-hour and quarter-hour offsets,
 * windows that cross midnight and different local dates are all handled by the platform's
 * time-zone database through Intl) and intersect them. Sharing a weekday is never enough.
 */

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

export interface ScheduleOwner {
  readonly timeZone: string
  readonly schedule: Schedule
}

export interface NamedOwner extends ScheduleOwner {
  /** Short label used in sentences, e.g. a team's city. */
  readonly city: string
}

/** A half-open UTC interval in epoch milliseconds. */
export interface Interval {
  readonly start: number
  readonly end: number
}

export const MIN_OVERLAP_MINUTES = 30
const DAY_INDEX: Readonly<Record<Day, number>> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
export const isTime = (value: string | undefined): value is string => value !== undefined && TIME_RE.test(value)

/** Length of a window in minutes. An end that is not after the start crosses midnight. */
export function windowMinutes(start: string, end: string): number {
  const diff = minutesOfTime(end) - minutesOfTime(start)
  return diff > 0 ? diff : diff + 24 * 60
}

export function validateWindow(w: Pick<AvailabilityWindow, 'start' | 'end'>): string | null {
  if (!isTime(w.start) || !isTime(w.end)) return 'Enter a start and end time.'
  if (w.start === w.end) return 'Start and end cannot be the same time.'
  return null
}

function intervalFor(date: string, start: string, end: string, timeZone: string): Interval {
  const endDate = minutesOfTime(end) > minutesOfTime(start) ? date : addDaysToDate(date, 1)
  return {
    start: new Date(zonedToUtc(date, start, timeZone)).getTime(),
    end: new Date(zonedToUtc(endDate, end, timeZone)).getTime(),
  }
}

export function mergeIntervals(items: readonly Interval[]): Interval[] {
  const sorted = [...items].filter((i) => i.end > i.start).sort((a, b) => a.start - b.start)
  const out: Interval[] = []
  for (const item of sorted) {
    const last = out[out.length - 1]
    if (last && item.start <= last.end) out[out.length - 1] = { start: last.start, end: Math.max(last.end, item.end) }
    else out.push(item)
  }
  return out
}

const exceptionsOn = (list: readonly AvailabilityException[], date: string, kind: AvailabilityException['kind']) =>
  list.filter((e) => e.date === date && e.kind === kind)

/** Expands a recurring schedule into UTC intervals that intersect [from, to]. */
export function expandSchedule(owner: ScheduleOwner, from: Date, to: Date): Interval[] {
  if (!isValidTimeZone(owner.timeZone)) return []
  const { windows, exceptions } = owner.schedule
  if (windows.length === 0 && exceptions.every((e) => e.kind !== 'available')) return []
  const first = addDaysToDate(dateInputValue(from, owner.timeZone), -1) // catches windows that began the evening before
  const last = addDaysToDate(dateInputValue(to, owner.timeZone), 1)
  const found: Interval[] = []
  for (let date = first; date <= last; date = addDaysToDate(date, 1)) {
    const weekday = weekdayIndex(date)
    if (exceptionsOn(exceptions, date, 'unavailable').length === 0) {
      for (const w of windows) {
        if (DAY_INDEX[w.day] === weekday && validateWindow(w) === null) found.push(intervalFor(date, w.start, w.end, owner.timeZone))
      }
    }
    for (const e of exceptionsOn(exceptions, date, 'available')) {
      if (isTime(e.start) && isTime(e.end) && e.start !== e.end) found.push(intervalFor(date, e.start, e.end, owner.timeZone))
    }
  }
  return mergeIntervals(found).filter((i) => i.end > from.getTime() && i.start < to.getTime())
}

/** Intersection of two sorted, merged interval lists. */
export function intersectIntervals(a: readonly Interval[], b: readonly Interval[]): Interval[] {
  const out: Interval[] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    const start = Math.max(a[i].start, b[j].start)
    const end = Math.min(a[i].end, b[j].end)
    if (end > start) out.push({ start, end })
    if (a[i].end < b[j].end) i++
    else j++
  }
  return out
}

export interface Range {
  readonly from: Date
  readonly to: Date
}

export const rangeFromNow = (from: Date, days: number): Range => ({ from, to: new Date(from.getTime() + days * DAY) })

/** Actual overlapping availability between two teams in a date range. Overlaps shorter than `minMinutes` are ignored. */
export function overlapBetween(a: ScheduleOwner, b: ScheduleOwner, range: Range, minMinutes = MIN_OVERLAP_MINUTES): Interval[] {
  const mine = expandSchedule(a, range.from, range.to)
  const theirs = expandSchedule(b, range.from, range.to)
  return intersectIntervals(mine, theirs).filter((i) => i.end - i.start >= minMinutes * MINUTE)
}

/** True when `[startsAt, startsAt + minutes]` sits entirely inside the owner's listed availability. */
export function fitsAvailability(owner: ScheduleOwner, startsAt: string, minutes: number): boolean {
  const start = new Date(startsAt).getTime()
  const end = start + minutes * MINUTE
  const blocks = expandSchedule(owner, new Date(start - DAY), new Date(end + DAY))
  return blocks.some((i) => i.start <= start && i.end >= end)
}

// ───────────────────────── Human-readable descriptions ─────────────────────────

export function formatRangeInZone(startMs: number, endMs: number, timeZone: string): string {
  const start = new Date(startMs)
  const end = new Date(endMs)
  const sameDay = dateInputValue(start, timeZone) === dateInputValue(end, timeZone)
  const startText = formatTimeInZone(start, timeZone)
  const endText = formatTimeInZone(end, timeZone)
  return sameDay
    ? `${weekdayNameInZone(start, timeZone)} ${startText}–${endText}`
    : `${weekdayNameInZone(start, timeZone)} ${startText} – ${weekdayNameInZone(end, timeZone)} ${endText}`
}

/** "Saturday 17:00–18:00 Dubai / 08:00–09:00 Montréal". Adds weekday to the second zone only when the local day differs. */
export function describeOverlap(slot: Interval, a: Pick<NamedOwner, 'timeZone' | 'city'>, b: Pick<NamedOwner, 'timeZone' | 'city'>): string {
  const start = new Date(slot.start)
  const end = new Date(slot.end)
  const first = formatRangeInZone(slot.start, slot.end, a.timeZone)
  if (formatRangeInZone(slot.start, slot.end, b.timeZone) === first) return a.city === b.city ? `${first} in ${a.city}` : `${first} in both ${a.city} and ${b.city}`
  const sameDateAsFirst = dateInputValue(start, a.timeZone) === dateInputValue(start, b.timeZone)
  const singleDayForB = dateInputValue(start, b.timeZone) === dateInputValue(end, b.timeZone)
  const second =
    sameDateAsFirst && singleDayForB
      ? `${formatTimeInZone(start, b.timeZone)}–${formatTimeInZone(end, b.timeZone)}`
      : formatRangeInZone(slot.start, slot.end, b.timeZone)
  return `${first} ${a.city} / ${second} ${b.city}`
}

export interface OverlapSummary {
  readonly hasOverlap: boolean
  /** Number of distinct overlapping slots in the range. */
  readonly slotCount: number
  readonly totalMinutes: number
  readonly next?: Interval
  /** The first slot for each distinct weekly pattern, soonest first. */
  readonly examples: readonly Interval[]
  /** Concrete explanations, e.g. "Available together Saturday 17:00–18:00 Dubai / 08:00–09:00 Montréal." */
  readonly lines: readonly string[]
  /** True when either team's UTC offset changes inside the range, so weekly times may shift. */
  readonly dstShift: boolean
  readonly reason?: 'no-schedule-you' | 'no-schedule-them' | 'no-overlap'
}

const WEEKLY_SPAN_DAYS = 14

function offsetShifts(timeZone: string, range: Range): boolean {
  return offsetMinutes(timeZone, range.from) !== offsetMinutes(timeZone, range.to)
}

export function summarizeOverlap(a: NamedOwner, b: NamedOwner, range: Range, maxLines = 3): OverlapSummary {
  const dstShift = offsetShifts(a.timeZone, range) || offsetShifts(b.timeZone, range)
  if (a.schedule.windows.length === 0) return { hasOverlap: false, slotCount: 0, totalMinutes: 0, examples: [], lines: [], dstShift, reason: 'no-schedule-you' }
  if (b.schedule.windows.length === 0) return { hasOverlap: false, slotCount: 0, totalMinutes: 0, examples: [], lines: [], dstShift, reason: 'no-schedule-them' }
  const slots = overlapBetween(a, b, range)
  if (slots.length === 0) return { hasOverlap: false, slotCount: 0, totalMinutes: 0, examples: [], lines: [], dstShift, reason: 'no-overlap' }

  const weeklyLimit = range.from.getTime() + WEEKLY_SPAN_DAYS * DAY
  const seen = new Set<string>()
  const examples: Interval[] = []
  for (const slot of slots) {
    if (slot.start > weeklyLimit && examples.length > 0) break
    const key = `${formatRangeInZone(slot.start, slot.end, a.timeZone)}|${formatRangeInZone(slot.start, slot.end, b.timeZone)}`
    if (!seen.has(key)) {
      seen.add(key)
      examples.push(slot)
    }
  }
  const shown = examples.slice(0, maxLines)
  return {
    hasOverlap: true,
    slotCount: slots.length,
    totalMinutes: Math.round(slots.reduce((sum, s) => sum + (s.end - s.start), 0) / MINUTE),
    next: slots[0],
    examples: shown,
    lines: shown.map((s) => `Available together ${describeOverlap(s, a, b)}.`),
    dstShift,
  }
}

export function noOverlapMessage(summary: OverlapSummary, them: string): string {
  if (summary.reason === 'no-schedule-you') return 'Add your availability windows to see when you can meet.'
  if (summary.reason === 'no-schedule-them') return `${them} has not listed availability windows yet. Ask in a message, or use asynchronous help.`
  return `No overlapping availability with ${them} in the next four weeks. Try asynchronous help, or propose another time.`
}

/** Human summary of a team's own windows, in its own time zone, e.g. "Sat 17:00–19:00, Sun 10:00–12:00". */
export function describeWindows(schedule: Schedule): string {
  if (schedule.windows.length === 0) return 'No availability listed'
  const order: Day[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
  const names: Record<Day, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' }
  return [...schedule.windows]
    .sort((x, y) => order.indexOf(x.day) - order.indexOf(y.day) || x.start.localeCompare(y.start))
    .map((w) => `${names[w.day]} ${w.start}–${w.end}`)
    .join(', ')
}

/** Convenience: build windows for several days sharing a time range. */
export function windowsFor(days: readonly Day[], start: string, end: string, idPrefix = 'w'): AvailabilityWindow[] {
  return days.map((day) => ({ id: `${idPrefix}-${day}-${start.replace(':', '')}`, day, start, end }))
}
