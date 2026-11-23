const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const offsetFormatters = new Map<string, Intl.DateTimeFormat | null>()

function offsetFormatter(timeZone: string): Intl.DateTimeFormat | null {
  if (offsetFormatters.has(timeZone)) return offsetFormatters.get(timeZone) ?? null
  let fmt: Intl.DateTimeFormat | null = null
  try {
    fmt = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
  } catch {
    fmt = null
  }
  offsetFormatters.set(timeZone, fmt)
  return fmt
}

/** True when the runtime recognises the IANA time zone identifier. */
export function isValidTimeZone(timeZone: string): boolean {
  return Boolean(timeZone) && offsetFormatter(timeZone) !== null
}

/** UTC offset of a time zone at a given instant, in minutes (e.g. Asia/Dubai → 240). */
export function offsetMinutes(timeZone: string, at: Date = new Date()): number {
  try {
    const fmt = offsetFormatter(timeZone)
    if (!fmt) return 0
    const parts = fmt.formatToParts(at)
    const label = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT'
    const match = /GMT([+-])(\d{1,2})(?::?(\d{2}))?/.exec(label)
    if (!match) return 0
    const sign = match[1] === '-' ? -1 : 1
    return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0))
  } catch {
    return 0
  }
}

export function formatOffset(minutes: number): string {
  if (minutes === 0) return 'UTC'
  const sign = minutes < 0 ? '−' : '+'
  const abs = Math.abs(minutes)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  return `UTC${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`
}

export function zoneOffsetLabel(timeZone: string, at: Date = new Date()): string {
  return formatOffset(offsetMinutes(timeZone, at))
}

/** Absolute difference between two time zones, in hours (may be fractional). */
export function hoursApart(a: string, b: string, at: Date = new Date()): number {
  return Math.abs(offsetMinutes(a, at) - offsetMinutes(b, at)) / 60
}

export function formatHours(hours: number): string {
  if (hours === 0) return 'same time'
  const rounded = Math.round(hours * 10) / 10
  return `${rounded} ${rounded === 1 ? 'hour' : 'hours'}`
}

let hourCycle: 'h23' | 'h12' = 'h23'

/** Display preference (24-hour or 12-hour clock). Set from the signed-in demo account's preferences. */
export function setDisplayHourCycle(next: 'h23' | 'h12'): void {
  hourCycle = next
}

export function formatInZone(iso: string, timeZone: string, withWeekday = true): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      weekday: withWeekday ? 'short' : undefined,
      day: 'numeric',
      month: 'short',
      hour: hourCycle === 'h12' ? 'numeric' : '2-digit',
      minute: '2-digit',
      hourCycle,
    }).format(new Date(iso))
  } catch {
    return new Date(iso).toUTCString()
  }
}

export function formatTimeInZone(at: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone, hour: hourCycle === 'h12' ? 'numeric' : '2-digit', minute: '2-digit', hourCycle }).format(at)
  } catch {
    return ''
  }
}

/** Long weekday name for an instant in a zone, e.g. "Saturday". */
export function weekdayNameInZone(at: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'long' }).format(at)
  } catch {
    return ''
  }
}

/** Date plus time with the zone name, e.g. "Sat 14 Nov, 17:00 GMT+4". */
export function formatWithZone(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: hourCycle === 'h12' ? 'numeric' : '2-digit',
      minute: '2-digit',
      hourCycle,
      timeZoneName: 'shortOffset',
    }).format(new Date(iso))
  } catch {
    return new Date(iso).toUTCString()
  }
}

// ───────────── Calendar-date helpers (pure, no zone involved) ─────────────

/** YYYY-MM-DD plus a number of days, using calendar arithmetic. */
export function addDaysToDate(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** 0 = Sunday … 6 = Saturday for a YYYY-MM-DD calendar date. */
export function weekdayIndex(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

export function minutesOfTime(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export function formatDateParts(iso: string, timeZone: string): { readonly month: string; readonly day: string; readonly weekday: string } {
  const at = new Date(iso)
  const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone, ...opts }).format(at)
  return { month: fmt({ month: 'short' }), day: fmt({ day: 'numeric' }), weekday: fmt({ weekday: 'short' }) }
}

/** Converts a wall-clock date and time in a time zone into a UTC ISO string. */
export function zonedToUtc(date: string, time: string, timeZone: string): string {
  const [y, mo, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  const first = guess - offsetMinutes(timeZone, new Date(guess)) * MINUTE
  const corrected = guess - offsetMinutes(timeZone, new Date(first)) * MINUTE
  return new Date(corrected).toISOString()
}

/** YYYY-MM-DD for an instant as seen in a time zone. */
export function dateInputValue(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}

export function relativeTime(iso: string, now: Date = new Date()): string {
  const diffDays = Math.round((new Date(iso).getTime() - now.getTime()) / DAY)
  if (diffDays === 0) {
    const diffHours = Math.round((new Date(iso).getTime() - now.getTime()) / (60 * MINUTE))
    if (diffHours === 0) return 'just now'
    return diffHours < 0 ? `${-diffHours}h ago` : `in ${diffHours}h`
  }
  if (diffDays === -1) return 'yesterday'
  if (diffDays === 1) return 'tomorrow'
  return diffDays < 0 ? `${-diffDays} days ago` : `in ${diffDays} days`
}

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export function daysFrom(base: Date, days: number, hourUtc = 12, minuteUtc = 0): string {
  const d = new Date(base.getTime() + days * DAY)
  d.setUTCHours(hourUtc, minuteUtc, 0, 0)
  return d.toISOString()
}

/** Unambiguous zone label such as "GMT+4" or "GMT+5:30" for an instant in a zone (abbreviations like "CST" are ambiguous, so they are avoided). */
export function shortZoneName(at: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'shortOffset' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? timeZone
  } catch {
    return timeZone
  }
}

/** "Sat 14 Nov, 17:00–18:00 GMT+4" (the end time carries a day name when it falls on another local date). */
export function formatRangeWithZone(startIso: string, minutes: number, timeZone: string): string {
  const start = new Date(startIso)
  const end = new Date(start.getTime() + minutes * 60_000)
  const sameDay = dateInputValue(start, timeZone) === dateInputValue(end, timeZone)
  const endText = sameDay ? formatTimeInZone(end, timeZone) : `${weekdayNameInZone(end, timeZone).slice(0, 3)} ${formatTimeInZone(end, timeZone)}`
  return `${formatInZone(startIso, timeZone)}–${endText} ${shortZoneName(start, timeZone)}`
}

/** HH:mm (24-hour) for an instant in a zone, for <input type="time"> values. Ignores the display clock preference. */
export function timeInputValue(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)
}
