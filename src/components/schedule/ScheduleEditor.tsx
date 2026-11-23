import { DAYS } from '../../data/options'
import { isTime, windowMinutes, windowsFor } from '../../lib/availability'
import { newId } from '../../lib/id'
import { zoneOffsetLabel } from '../../lib/time'
import type { AvailabilityException, AvailabilityWindow, Day, Schedule } from '../../types'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'

interface Props {
  readonly schedule: Schedule
  readonly timeZone: string
  readonly onChange: (next: Schedule) => void
  readonly error?: string
  /** Hides the heading and intro when this editor sits inside another labelled section. */
  readonly hideHeading?: boolean
}

const fieldClass = 'h-10 rounded-lg border border-line-strong bg-card px-2 text-sm focus:border-ink focus:outline-none'

const PRESETS: readonly { readonly label: string; readonly days: readonly Day[]; readonly start: string; readonly end: string }[] = [
  { label: 'Weekday evenings', days: ['mon', 'tue', 'wed', 'thu'], start: '18:00', end: '20:00' },
  { label: 'Weekend afternoons', days: ['sat', 'sun'], start: '14:00', end: '17:00' },
]

function crossesMidnight(w: AvailabilityWindow): boolean {
  return isTime(w.start) && isTime(w.end) && w.start !== w.end && windowMinutes(w.start, w.end) > 0 && w.end <= w.start
}

/** Recurring weekly windows with start and end times, plus date-specific exceptions, all in the team's own time zone. */
export function ScheduleEditor({ schedule, timeZone, onChange, error, hideHeading = false }: Props) {
  const setWindows = (windows: readonly AvailabilityWindow[]) => onChange({ ...schedule, windows })
  const setExceptions = (exceptions: readonly AvailabilityException[]) => onChange({ ...schedule, exceptions })
  const patchWindow = (id: string, patch: Partial<AvailabilityWindow>) => setWindows(schedule.windows.map((w) => (w.id === id ? { ...w, ...patch } : w)))
  const patchException = (id: string, patch: Partial<AvailabilityException>) => setExceptions(schedule.exceptions.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  const offset = timeZone ? zoneOffsetLabel(timeZone) : ''

  return (
    <fieldset className="min-w-0" aria-describedby={error ? 'schedule-error' : undefined}>
      <legend className={hideHeading ? 'sr-only' : 'mb-1 text-sm font-medium text-ink'}>Weekly availability</legend>
      <p className={`mb-3 text-[13px] text-muted ${hideHeading ? 'hidden' : ''}`}>
        {timeZone ? <>Times are in <strong className="font-medium text-ink-soft">{timeZone.replace(/_/g, ' ')}</strong> ({offset}). Other teams see them converted to their own time. A window that ends before it starts continues past midnight.</> : 'Choose your time zone first so these times mean something to other teams.'}
      </p>
      <ul className="space-y-2">
        {schedule.windows.map((w) => (
          <li key={w.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper p-2.5">
            <select aria-label="Day of week" value={w.day} onChange={(e) => patchWindow(w.id, { day: e.target.value as Day })} className={fieldClass}>
              {DAYS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select>
            <input aria-label="Start time" type="time" value={w.start} onChange={(e) => patchWindow(w.id, { start: e.target.value })} className={fieldClass} />
            <span aria-hidden="true" className="text-muted">to</span>
            <input aria-label="End time" type="time" value={w.end} onChange={(e) => patchWindow(w.id, { end: e.target.value })} className={fieldClass} />
            {crossesMidnight(w) && <span className="text-[12px] text-muted">ends next day</span>}
            <button type="button" onClick={() => setWindows(schedule.windows.filter((x) => x.id !== w.id))} className="ml-auto grid size-9 place-items-center rounded-lg text-muted hover:bg-sand hover:text-danger" aria-label={`Remove ${w.day} window`}>
              <Icon name="trash" className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      {schedule.windows.length === 0 && <p className="rounded-xl border border-dashed border-line-strong p-3 text-sm text-muted">No windows yet. Add at least one so teams can find real overlap.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => setWindows([...schedule.windows, { id: newId('w'), day: 'sat', start: '16:00', end: '18:00' }])}>
          <Icon name="plus" /> Add window
        </Button>
        {PRESETS.map((p) => (
          <Button key={p.label} variant="ghost" size="sm" onClick={() => setWindows([...schedule.windows, ...windowsFor(p.days, p.start, p.end, newId('w'))])}>
            + {p.label}
          </Button>
        ))}
      </div>
      {error && <p id="schedule-error" className="mt-2 text-[13px] font-medium text-danger" role="alert">{error}</p>}

      <details className="mt-5 rounded-xl border border-line bg-card px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium text-ink-soft">Date-specific exceptions ({schedule.exceptions.length})</summary>
        <p className="mt-2 text-[13px] text-muted">A day off (exam week, a holiday) or an extra one-off window on a particular date.</p>
        <ul className="mt-3 space-y-2">
          {schedule.exceptions.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-paper p-2">
              <input aria-label="Exception date" type="date" value={x.date} onChange={(e) => patchException(x.id, { date: e.target.value })} className={fieldClass} />
              <select aria-label="Exception type" value={x.kind} onChange={(e) => patchException(x.id, { kind: e.target.value as AvailabilityException['kind'] })} className={fieldClass}>
                <option value="unavailable">Not available</option>
                <option value="available">Extra window</option>
              </select>
              {x.kind === 'available' && (
                <>
                  <input aria-label="Extra window start" type="time" value={x.start ?? ''} onChange={(e) => patchException(x.id, { start: e.target.value })} className={fieldClass} />
                  <input aria-label="Extra window end" type="time" value={x.end ?? ''} onChange={(e) => patchException(x.id, { end: e.target.value })} className={fieldClass} />
                </>
              )}
              <button type="button" onClick={() => setExceptions(schedule.exceptions.filter((e) => e.id !== x.id))} className="ml-auto grid size-9 place-items-center rounded-lg text-muted hover:bg-sand hover:text-danger" aria-label="Remove exception">
                <Icon name="trash" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => setExceptions([...schedule.exceptions, { id: newId('x'), date: new Date().toISOString().slice(0, 10), kind: 'unavailable' }])}>
          <Icon name="plus" /> Add exception
        </Button>
      </details>
    </fieldset>
  )
}
