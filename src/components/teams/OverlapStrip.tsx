import type { Interval } from '../../lib/availability'
import { formatTimeInZone, minutesOfTime, timeInputValue, weekdayNameInZone } from '../../lib/time'

const DAY_MINUTES = 24 * 60
const TICKS = [6, 12, 18] as const

/**
 * The product's signature detail: one day as a 24-hour track in the viewer's time zone,
 * with the next slot both teams have free marked on it.
 */
export function OverlapStrip({ slot, timeZone, className = '' }: { readonly slot: Interval; readonly timeZone: string; readonly className?: string }) {
  const start = new Date(slot.start)
  const end = new Date(slot.end)
  const from = minutesOfTime(timeInputValue(start, timeZone))
  const length = Math.max(30, Math.round((slot.end - slot.start) / 60_000))
  const to = Math.min(DAY_MINUTES, from + length)
  const label = `${weekdayNameInZone(start, timeZone)} ${formatTimeInZone(start, timeZone)}–${formatTimeInZone(end, timeZone)}`
  return (
    <div className={className}>
      <div className="relative h-1.5 rounded-sm bg-sand" role="img" aria-label={`Next time both teams are free: ${label}, your time`}>
        {TICKS.map((h) => <span key={h} className="absolute inset-y-0 w-px bg-line-strong" style={{ left: `${(h / 24) * 100}%` }} aria-hidden="true" />)}
        <span className="absolute inset-y-0 rounded-sm bg-accent" style={{ left: `${(from / DAY_MINUTES) * 100}%`, width: `${((to - from) / DAY_MINUTES) * 100}%` }} aria-hidden="true" />
      </div>
      <p className="mt-1.5 flex justify-between font-mono text-[11px] text-muted tabular-nums" aria-hidden="true">
        <span>{label}</span>
        <span>your time</span>
      </p>
    </div>
  )
}
