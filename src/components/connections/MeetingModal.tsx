import { copy } from '../../live/mode'
import { useMemo, useState } from 'react'
import { fitsAvailability, overlapBetween, rangeFromNow } from '../../lib/availability'
import { newId } from '../../lib/id'
import { addDaysToDate, dateInputValue, formatInZone, timeInputValue, zonedToUtc } from '../../lib/time'
import type { FieldErrors } from '../../lib/validation'
import { meetingSchema, validate } from '../../lib/validation'
import { useDemo } from '../../state/DemoProvider'
import type { Connection, Meeting, Team } from '../../types'
import { Button } from '../ui/Button'
import { TextArea, TextField } from '../ui/Field'
import { Notice } from '../ui/Layout'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/Toast'
import { ZonedTimes } from '../ui/Times'

export type MeetingMode = 'propose' | 'counter' | 'reschedule'

interface Props {
  readonly open: boolean
  readonly connection: Pick<Connection, 'id'>
  readonly partner: Team
  readonly mode: MeetingMode
  /** The meeting being answered or rescheduled. */
  readonly base?: Meeting
  readonly onClose: () => void
}

const TITLES: Readonly<Record<MeetingMode, string>> = { propose: 'Propose a meeting', counter: 'Suggest another time', reschedule: 'Propose a new time' }

export function MeetingModal(props: Props) {
  const { open, onClose, mode, partner } = props
  return (
    <Modal open={open} onClose={onClose} title={`${TITLES[mode]} with ${partner.name}`} description="It stays a proposal until the other team accepts. Nothing is confirmed, sent or added to a calendar automatically." size="lg">
      {open && <MeetingForm {...props} />}
    </Modal>
  )
}

function MeetingForm({ connection, partner, mode, base, onClose }: Props) {
  const { me, dispatch } = useDemo()
  const notify = useToast()
  const tomorrow = addDaysToDate(dateInputValue(new Date(), me.timeZone), 1)
  const [form, setForm] = useState({ date: tomorrow, time: '16:00', durationMinutes: base?.durationMinutes ?? 60, link: base?.link ?? '', note: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors({})
  }

  const slots = useMemo(() => overlapBetween(me, partner, rangeFromNow(new Date(Date.now() + 3_600_000), 21)).slice(0, 6), [me, partner])
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(form.date) && /^\d{2}:\d{2}$/.test(form.time)
  const startsAt = valid ? zonedToUtc(form.date, form.time, me.timeZone) : ''
  const future = startsAt !== '' && new Date(startsAt).getTime() > Date.now()
  const mineFits = future && fitsAvailability(me, startsAt, form.durationMinutes)
  const theirsFit = future && fitsAvailability(partner, startsAt, form.durationMinutes)

  const submit = () => {
    const r = validate(meetingSchema, form)
    if (!r.ok) return setErrors(r.errors)
    if (!future) return setErrors({ date: 'Choose a time in the future.' })
    const now = new Date().toISOString()
    const meeting: Meeting = { id: newId('mtg'), connectionId: connection.id, proposedByTeamId: me.id, startsAt, durationMinutes: r.data.durationMinutes, link: r.data.link || undefined, note: r.data.note || undefined, status: 'proposed', createdAt: now, replaces: mode === 'reschedule' ? base?.id : undefined }
    if (mode === 'counter' && base) dispatch({ type: 'counterMeeting', id: base.id, byTeamId: me.id, meeting, at: now })
    else dispatch({ type: 'proposeMeeting', meeting })
    notify(copy('Meeting proposed (demo)', 'Meeting proposed'), `Waiting for ${partner.name} to respond. It is not confirmed yet.`)
    onClose()
  }

  return (
    <div className="space-y-5">
      {slots.length > 0 && (
        <div>
          <p className="mb-1.5 text-sm font-medium">Times inside both teams’ listed availability</p>
          <div className="flex flex-wrap gap-1.5">
            {slots.map((s) => {
              const start = new Date(s.start)
              return (
                <button key={s.start} type="button" onClick={() => { setForm((f) => ({ ...f, date: dateInputValue(start, me.timeZone), time: timeInputValue(start, me.timeZone) })); setErrors({}) }} className="rounded-full border border-line-strong px-2.5 py-0.5 text-[13px] text-ink-soft hover:border-ink/50 hover:text-ink">
                  {formatInZone(start.toISOString(), me.timeZone)}
                </button>
              )
            })}
          </div>
        </div>
      )}
      {slots.length === 0 && <Notice icon="clock">No overlapping availability in the next three weeks. You can still propose a time outside the listed windows, or keep working by message.</Notice>}

      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Date" type="date" value={form.date} onChange={(e) => set('date', e.target.value)} error={errors.date} data-autofocus />
        <TextField label={`Start time (${me.timeZone.split('/').pop()?.replace('_', ' ')})`} type="time" value={form.time} onChange={(e) => set('time', e.target.value)} error={errors.time} />
        <TextField label="Duration (minutes)" type="number" min={15} max={180} step={15} value={form.durationMinutes} onChange={(e) => set('durationMinutes', Number(e.target.value))} error={errors.durationMinutes} />
      </div>
      <TextField label="Meeting link" optional value={form.link} onChange={(e) => set('link', e.target.value)} error={errors.link} placeholder="https://…" hint="Your own video call link. TeamBridge does not host calls. If students take part, at least two adults should be on the call." />
      <TextArea label="Note" optional rows={2} value={form.note} onChange={(e) => set('note', e.target.value)} error={errors.note} placeholder="What will you cover?" />

      {future && (
        <div className="rounded-xl border border-line bg-paper p-3.5">
          <p className="mb-1.5 text-[13px] font-semibold text-muted">Both teams’ local times</p>
          <ZonedTimes startsAt={startsAt} minutes={form.durationMinutes} viewerZone={me.timeZone} otherZone={partner.timeZone} otherLabel={partner.name} />
          {(!mineFits || !theirsFit) && (
            <p className="mt-2 text-[13px] text-warn">
              {!mineFits && !theirsFit ? 'Outside both teams’ listed availability.' : !mineFits ? 'Outside your listed availability.' : `Outside ${partner.name}’s listed availability.`} They can still accept, decline or suggest another time.
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={submit}>{mode === 'counter' ? 'Send counter-proposal' : 'Send proposal'}</Button>
      </div>
    </div>
  )
}
