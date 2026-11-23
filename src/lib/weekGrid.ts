import type { AvailabilityWindow, Day } from '../types'
import { isTime, validateWindow } from './availability'
import { minutesOfTime } from './time'

/**
 * Converts between weekly availability windows and a paintable week grid of 30-minute cells.
 * Cells are keyed "day:slot" (slot 0 = 00:00, slot 47 = 23:30). A window that crosses midnight
 * fills the end of one day and the start of the next, and cells merge back into one window.
 */

export const SLOT_MINUTES = 30
export const SLOTS_PER_DAY = 24 * 60 / SLOT_MINUTES
export const WEEK_DAYS: readonly Day[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

export const cellKey = (day: Day, slot: number): string => `${day}:${slot}`
const nextDay = (day: Day): Day => WEEK_DAYS[(WEEK_DAYS.indexOf(day) + 1) % 7]

export const slotLabel = (slot: number): string => `${String(Math.floor(slot / 2)).padStart(2, '0')}:${slot % 2 ? '30' : '00'}`

export function windowsToCells(windows: readonly Pick<AvailabilityWindow, 'day' | 'start' | 'end'>[]): Set<string> {
  const cells = new Set<string>()
  for (const w of windows) {
    if (validateWindow(w) !== null) continue
    const start = Math.floor(minutesOfTime(w.start) / SLOT_MINUTES)
    const end = Math.ceil(minutesOfTime(w.end) / SLOT_MINUTES)
    if (end > start) {
      for (let s = start; s < end; s++) cells.add(cellKey(w.day, s))
    } else {
      for (let s = start; s < SLOTS_PER_DAY; s++) cells.add(cellKey(w.day, s))
      for (let s = 0; s < end; s++) cells.add(cellKey(nextDay(w.day), s))
    }
  }
  return cells
}

interface Run {
  day: Day
  from: number
  to: number // exclusive
}

function runsFor(cells: ReadonlySet<string>): Run[] {
  const runs: Run[] = []
  for (const day of WEEK_DAYS) {
    let from = -1
    for (let s = 0; s <= SLOTS_PER_DAY; s++) {
      const on = s < SLOTS_PER_DAY && cells.has(cellKey(day, s))
      if (on && from < 0) from = s
      if (!on && from >= 0) {
        runs.push({ day, from, to: s })
        from = -1
      }
    }
  }
  return runs
}

const timeOf = (slot: number): string => (slot >= SLOTS_PER_DAY ? '00:00' : slotLabel(slot))

export function cellsToWindows(cells: ReadonlySet<string>, idPrefix = 'w'): AvailabilityWindow[] {
  const runs = runsFor(cells)
  const full = (r: Run) => r.from === 0 && r.to === SLOTS_PER_DAY
  // Pair each run that reaches midnight with the next day's run that starts at 00:00 (Sunday wraps to Monday).
  const follower = new Map<Run, Run>()
  const taken = new Set<Run>()
  for (const r of runs) {
    if (r.to !== SLOTS_PER_DAY || full(r)) continue
    const next = runs.find((x) => x.day === nextDay(r.day) && x.from === 0 && !full(x) && !taken.has(x))
    if (next) {
      follower.set(r, next)
      taken.add(next)
    }
  }
  const out: AvailabilityWindow[] = []
  for (const r of runs) {
    if (taken.has(r)) continue
    const next = follower.get(r)
    const start = slotLabel(r.from)
    const end = full(r) ? '23:59' : timeOf(next ? next.to : r.to)
    out.push({ id: `${idPrefix}-${r.day}-${start.replace(':', '')}`, day: r.day, start, end })
  }
  return out
}

export const totalHours = (cells: ReadonlySet<string>): number => (cells.size * SLOT_MINUTES) / 60

/** Hour range (start inclusive, end exclusive) that must be visible to show every selected cell. */
export function neededRange(cells: ReadonlySet<string>, base: readonly [number, number]): readonly [number, number] {
  let [lo, hi] = base
  for (const key of cells) {
    const slot = Number(key.split(':')[1])
    lo = Math.min(lo, Math.floor(slot / 2))
    hi = Math.max(hi, Math.floor(slot / 2) + 1)
  }
  return [lo, hi]
}

export { isTime }
