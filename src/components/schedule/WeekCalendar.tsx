import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { DAY_NAMES } from '../../data/options'
import { describeWindows } from '../../lib/availability'
import { cellKey, cellsToWindows, neededRange, slotLabel, totalHours, WEEK_DAYS, windowsToCells } from '../../lib/weekGrid'
import type { AvailabilityWindow, Day } from '../../types'
import { Button } from '../ui/Button'

interface Props {
  readonly windows: readonly AvailabilityWindow[]
  readonly onChange: (next: AvailabilityWindow[]) => void
}

const PRESETS: readonly { readonly label: string; readonly days: readonly Day[]; readonly from: number; readonly to: number }[] = [
  { label: 'Weekday evenings', days: ['mon', 'tue', 'wed', 'thu'], from: 36, to: 40 },
  { label: 'Weekend afternoons', days: ['sat', 'sun'], from: 28, to: 34 },
]

const DEFAULT_RANGE: readonly [number, number] = [6, 24]

/**
 * Weekly availability as a calendar. Drag across cells with a mouse to paint, tap or press Space to toggle one cell,
 * use the arrow keys to move, or use the presets. Every action works without dragging.
 */
export function WeekCalendar({ windows, onChange }: Props) {
  const cells = useMemo(() => windowsToCells(windows), [windows])
  const [showAll, setShowAll] = useState(false)
  const [focus, setFocus] = useState<{ day: Day; slot: number }>({ day: 'sat', slot: 32 })
  const painting = useRef<{ on: boolean; next: Set<string> } | null>(null)
  const handledByPointer = useRef(false)
  const refs = useRef(new Map<string, HTMLButtonElement>())
  const latest = useRef(cells)
  latest.current = cells

  const [lo, hi] = showAll ? ([0, 24] as const) : neededRange(cells, DEFAULT_RANGE)
  const slots = Array.from({ length: (hi - lo) * 2 }, (_, i) => lo * 2 + i)

  const commit = (next: Set<string>) => onChange(cellsToWindows(next))

  useEffect(() => {
    const stop = () => {
      // The click that follows a mouse press fires right after pointerup; clear the flag once it has had its chance.
      window.setTimeout(() => {
        handledByPointer.current = false
      }, 0)
      if (painting.current) {
        commit(painting.current.next)
        painting.current = null
      }
    }
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    return () => {
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
    }
    // commit only forwards to the latest onChange; the listeners are intentionally attached once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onChange])

  const paint = (day: Day, slot: number) => {
    const p = painting.current
    if (!p) return
    const key = cellKey(day, slot)
    if (p.on) p.next.add(key)
    else p.next.delete(key)
    // Show the stroke immediately without waiting for pointerup.
    onChange(cellsToWindows(p.next))
  }

  const onPointerDown = (e: PointerEvent, day: Day, slot: number) => {
    if (e.pointerType === 'touch' || e.button !== 0) return // touch uses tap (click) so the page can still scroll
    handledByPointer.current = true
    const on = !cells.has(cellKey(day, slot))
    painting.current = { on, next: new Set(cells) }
    setFocus({ day, slot })
    paint(day, slot)
  }

  const onClick = (day: Day, slot: number) => {
    if (handledByPointer.current) {
      handledByPointer.current = false
      return
    }
    const next = new Set(cells)
    const key = cellKey(day, slot)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setFocus({ day, slot })
    commit(next)
  }

  const move = (e: KeyboardEvent, day: Day, slot: number) => {
    const di = WEEK_DAYS.indexOf(day)
    let nd = di
    let ns = slot
    if (e.key === 'ArrowRight') nd = Math.min(6, di + 1)
    else if (e.key === 'ArrowLeft') nd = Math.max(0, di - 1)
    else if (e.key === 'ArrowDown') ns = Math.min(hi * 2 - 1, slot + 1)
    else if (e.key === 'ArrowUp') ns = Math.max(lo * 2, slot - 1)
    else return
    e.preventDefault()
    const target = { day: WEEK_DAYS[nd], slot: ns }
    setFocus(target)
    refs.current.get(cellKey(target.day, target.slot))?.focus()
  }

  const toggleDay = (day: Day) => {
    const next = new Set(cells)
    const all = slots.every((s) => next.has(cellKey(day, s)))
    for (const s of slots) {
      if (all) next.delete(cellKey(day, s))
      else next.add(cellKey(day, s))
    }
    commit(next)
  }

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    const next = new Set(cells)
    for (const d of p.days) for (let s = p.from; s < p.to; s++) next.add(cellKey(d, s))
    commit(next)
  }

  const hours = totalHours(cells)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => <Button key={p.label} variant="secondary" size="sm" onClick={() => applyPreset(p)}>+ {p.label}</Button>)}
        <Button variant="ghost" size="sm" onClick={() => onChange([])} disabled={cells.size === 0}>Clear all</Button>
        <label className="ml-auto flex cursor-pointer items-center gap-2 text-[13px] text-ink-soft">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="size-4 accent-[var(--color-accent)]" />
          Show early morning and late night
        </label>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line-strong bg-card">
        <div className="max-h-[26rem] overflow-y-auto overscroll-contain">
          <div role="group" aria-label="Weekly availability calendar. Press Space to toggle a half-hour, use arrow keys to move." className="grid select-none grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] sm:grid-cols-[3.25rem_repeat(7,minmax(0,1fr))]">
            <div className="sticky top-0 z-10 border-b border-line bg-card" />
            {WEEK_DAYS.map((d) => (
              <button key={d} type="button" onClick={() => toggleDay(d)} aria-label={`Toggle all of ${DAY_NAMES[d]} in the visible hours`} className={`sticky top-0 z-10 h-10 border-b border-l border-line text-[13px] font-semibold hover:bg-sand ${d === 'sat' || d === 'sun' ? 'bg-sand/70' : 'bg-card'} text-ink-soft`}>
                {DAY_NAMES[d].slice(0, 3)}
              </button>
            ))}
            {slots.map((slot) => (
              <Row key={slot} slot={slot} cells={cells} focus={focus} refs={refs.current} onPointerDown={onPointerDown} onPointerEnter={paint} onClick={onClick} onKeyDown={move} />
            ))}
          </div>
        </div>
      </div>

      <p className="text-[13px] text-muted" aria-live="polite">
        {cells.size === 0 ? 'Nothing selected yet. Drag across the calendar, tap cells, or use a preset.' : <><strong className="font-medium text-ink-soft">{hours} {hours === 1 ? 'hour' : 'hours'} a week:</strong> {describeWindows({ windows: cellsToWindows(cells), exceptions: [] })}</>}
      </p>
    </div>
  )
}

interface RowProps {
  readonly slot: number
  readonly cells: ReadonlySet<string>
  readonly focus: { day: Day; slot: number }
  readonly refs: Map<string, HTMLButtonElement>
  readonly onPointerDown: (e: PointerEvent, day: Day, slot: number) => void
  readonly onPointerEnter: (day: Day, slot: number) => void
  readonly onClick: (day: Day, slot: number) => void
  readonly onKeyDown: (e: KeyboardEvent, day: Day, slot: number) => void
}

function Row({ slot, cells, focus, refs, onPointerDown, onPointerEnter, onClick, onKeyDown }: RowProps) {
  const onHour = slot % 2 === 0
  return (
    <>
      <div className={`relative h-6 pointer-coarse:h-8 pr-2 text-right text-[11px] text-muted ${onHour ? 'border-t border-line' : ''}`}>
        {onHour && <span className="absolute -top-2 right-2 bg-card px-0.5">{slotLabel(slot)}</span>}
      </div>
      {WEEK_DAYS.map((day) => {
        const on = cells.has(cellKey(day, slot))
        const weekend = day === 'sat' || day === 'sun'
        return (
          <button
            key={day}
            type="button"
            ref={(el) => {
              if (el) refs.set(cellKey(day, slot), el)
              else refs.delete(cellKey(day, slot))
            }}
            tabIndex={focus.day === day && focus.slot === slot ? 0 : -1}
            aria-pressed={on}
            aria-label={`${DAY_NAMES[day]} ${slotLabel(slot)}`}
            onPointerDown={(e) => onPointerDown(e, day, slot)}
            onPointerEnter={() => onPointerEnter(day, slot)}
            onClick={() => onClick(day, slot)}
            onKeyDown={(e) => onKeyDown(e, day, slot)}
            className={`h-6 pointer-coarse:h-8 border-l border-line transition-colors duration-100 focus-visible:z-10 ${onHour ? 'border-t' : 'border-t border-t-line/40'} ${on ? 'bg-accent hover:bg-accent-strong' : weekend ? 'bg-sand/40 hover:bg-accent-soft' : 'bg-card hover:bg-accent-soft'}`}
          />
        )
      })}
    </>
  )
}
