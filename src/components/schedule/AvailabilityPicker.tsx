import type { Schedule } from '../../types'
import { Notice } from '../ui/Layout'
import { ScheduleEditor } from './ScheduleEditor'
import { WeekCalendar } from './WeekCalendar'
import { zoneOffsetLabel } from '../../lib/time'

interface Props {
  readonly schedule: Schedule
  readonly timeZone: string
  readonly onChange: (next: Schedule) => void
  readonly error?: string
}

/** Weekly availability: a paintable calendar first, with exact times and date exceptions tucked behind "Fine-tune". */
export function AvailabilityPicker({ schedule, timeZone, onChange, error }: Props) {
  return (
    <fieldset className="min-w-0" aria-describedby={error ? 'schedule-error' : undefined}>
      <legend className="mb-1 text-sm font-medium text-ink">When can your team meet?</legend>
      <p className="mb-3 text-[13px] text-muted">
        {timeZone ? <>Mark the half-hours you are usually free, in <strong className="font-medium text-ink-soft">{timeZone.replace(/_/g, ' ')}</strong> ({zoneOffsetLabel(timeZone)}). Other teams see them converted to their own time.</> : <>Choose your time zone first so these times mean something to other teams.</>}
      </p>
      <WeekCalendar windows={schedule.windows} onChange={(windows) => onChange({ ...schedule, windows })} />
      {error && <p id="schedule-error" className="mt-2 text-[13px] font-medium text-danger" role="alert">{error}</p>}
      <details className="mt-4 rounded-xl border border-line bg-card px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium text-ink-soft">Fine-tune exact times and date exceptions</summary>
        <div className="mt-3"><Notice icon="info">Use this for times that do not fall on the half-hour, or for a day off or one-off extra window on a specific date.</Notice></div>
        <div className="mt-4"><ScheduleEditor schedule={schedule} timeZone={timeZone} onChange={onChange} hideHeading /></div>
      </details>
    </fieldset>
  )
}
