/**
 * Minimal RFC 5545 calendar export. The file is generated and downloaded locally; no calendar
 * account is accessed, nothing is uploaded, and nothing is sent to the other team.
 */

export interface IcsEvent {
  /** Stable identifier so re-importing updates rather than duplicates. */
  readonly uid: string
  readonly title: string
  /** UTC ISO instant. */
  readonly startsAt: string
  readonly durationMinutes: number
  readonly description?: string
  readonly location?: string
  readonly url?: string
  readonly cancelled?: boolean
}

const pad = (n: number) => String(n).padStart(2, '0')

/** 20261114T130000Z */
export function icsDate(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
}

/** Removes line breaks so a value can never start a new iCalendar line. */
export const singleLine = (value: string): string => value.replace(/[\r\n]+/g, '')

export function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Folds a content line to at most 75 octets per physical line, as the specification requires. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder()
  const parts: string[] = []
  let current = ''
  let bytes = 0
  for (const char of line) {
    const size = encoder.encode(char).length
    const limit = parts.length === 0 ? 75 : 74
    if (bytes + size > limit) {
      parts.push(current)
      current = ''
      bytes = 0
    }
    current += char
    bytes += size
  }
  parts.push(current)
  return parts.join('\r\n ')
}

export function buildIcs(events: readonly IcsEvent[], now: Date = new Date()): string {
  const lines: string[] = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TeamBridge prototype//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  for (const e of events) {
    const start = new Date(e.startsAt)
    const end = new Date(start.getTime() + e.durationMinutes * 60_000)
    lines.push(
      'BEGIN:VEVENT',
      `UID:${singleLine(e.uid)}@teambridge.prototype`,
      `DTSTAMP:${icsDate(now)}`,
      `DTSTART:${icsDate(start)}`,
      `DTEND:${icsDate(end)}`,
      `SUMMARY:${escapeText(e.title)}`,
      `STATUS:${e.cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    )
    if (e.description) lines.push(`DESCRIPTION:${escapeText(e.description)}`)
    if (e.location) lines.push(`LOCATION:${escapeText(e.location)}`)
    if (e.url) lines.push(`URL:${singleLine(e.url)}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return `${lines.map(foldLine).join('\r\n')}\r\n`
}

/** Triggers a local file download in the browser. */
export function downloadIcs(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.ics') ? filename : `${filename}.ics`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
