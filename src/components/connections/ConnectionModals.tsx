import { copy } from '../../live/mode'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { skillLabel } from '../../data/options'
import { newId } from '../../lib/id'
import { addDaysToDate, dateInputValue, zonedToUtc } from '../../lib/time'
import type { FieldErrors } from '../../lib/validation'
import { acceptSchema, checkInSchema, meetingSchema, validate } from '../../lib/validation'
import { useDemo } from '../../state/DemoProvider'
import type { Connection, Meeting, Team } from '../../types'
import { fitsAvailability } from '../../lib/availability'
import { OverlapPanel } from '../schedule/OverlapPanel'
import { ZonedTimes } from '../ui/Times'
import { Button } from '../ui/Button'
import { ChipGroup } from '../ui/Chips'
import { Checkbox, TextArea, TextField } from '../ui/Field'
import { Notice } from '../ui/Layout'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/Toast'

const inDays = (days: number, tz: string) => addDaysToDate(dateInputValue(new Date(), tz), days)

interface ModalProps {
  readonly connection: Connection | null
  readonly partner?: Team
  readonly onClose: () => void
}

function MeetingFields({ form, set, errors, tz }: { readonly form: { date: string; time: string; durationMinutes: number }; readonly set: (k: 'date' | 'time' | 'durationMinutes', v: string | number) => void; readonly errors: FieldErrors; readonly tz: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <TextField label="Date" type="date" value={form.date} onChange={(e) => set('date', e.target.value)} error={errors.date} />
      <TextField label={`Start (${tz.split('/').pop()?.replace('_', ' ')})`} type="time" value={form.time} onChange={(e) => set('time', e.target.value)} error={errors.time} />
      <TextField label="Minutes" type="number" min={15} max={180} step={15} value={form.durationMinutes} onChange={(e) => set('durationMinutes', Number(e.target.value))} error={errors.durationMinutes} />
    </div>
  )
}

function buildProposal(connection: Connection, me: Team, form: { date: string; time: string; durationMinutes: number }): Meeting | FieldErrors {
  const r = validate(meetingSchema, { ...form, link: '', note: '' })
  if (!r.ok) return r.errors
  const startsAt = zonedToUtc(form.date, form.time, me.timeZone)
  if (new Date(startsAt).getTime() <= Date.now()) return { date: 'Choose a time in the future.' }
  return { id: newId('mtg'), connectionId: connection.id, proposedByTeamId: me.id, startsAt, durationMinutes: r.data.durationMinutes, status: 'proposed', createdAt: new Date().toISOString() }
}

const isMeeting = (v: Meeting | FieldErrors): v is Meeting => 'connectionId' in v

export function AcceptModal({ connection, partner, onClose }: ModalProps) {
  const { me, dispatch } = useDemo()
  const notify = useToast()
  const blank = { sharedGoal: '', nextStep: '', propose: false, timeChoice: 'yes' as 'yes' | 'other' | 'later', date: inDays(3, me.timeZone), time: '16:00', durationMinutes: 60 }
  const [form, setForm] = useState(blank)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  if (connection && loadedFor !== connection.id) {
    setLoadedFor(connection.id)
    const rt = connection.requestedTime
    setForm({ ...blank, sharedGoal: connection.goal, timeChoice: rt && fitsAvailability(me, rt.startsAt, rt.durationMinutes) ? 'yes' : rt ? 'other' : 'later' })
    setErrors({})
  }

  const submit = () => {
    if (!connection) return
    const result = validate(acceptSchema, form)
    if (!result.ok) return setErrors(result.errors)
    let meeting: Meeting | undefined
    const asked = connection.requestedTime
    const wantsOther = asked ? form.timeChoice === 'other' : form.propose
    if (wantsOther) {
      const built = buildProposal(connection, me, form)
      if (!isMeeting(built)) return setErrors(built)
      meeting = built
    }
    const confirm = Boolean(asked && form.timeChoice === 'yes' && new Date(asked.startsAt).getTime() > Date.now())
    dispatch({ type: 'acceptConnection', id: connection.id, sharedGoal: result.data.sharedGoal, nextStep: result.data.nextStep, at: new Date().toISOString(), meeting, confirmRequestedTime: confirm })
    notify(`Connected with ${partner?.name ?? 'team'}${copy(' (demo)', '')}`, confirm ? 'The time they asked for is confirmed on both dashboards.' : meeting ? 'Messages are open. The first meeting is only a proposal until they accept.' : 'It is now an active connection and messages are open. Propose a meeting when you are ready.')
    onClose()
  }

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  return (
    <Modal open={Boolean(connection)} onClose={onClose} title={`Accept ${partner?.name ?? 'request'}`} description="Agree a shared goal and a first step so the connection starts with momentum." footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit}>Accept and create connection</Button></>}>
      <div className="space-y-4">
        {partner && <OverlapPanel me={me} them={partner} compact />}
        <TextArea label="Shared goal" rows={2} value={form.sharedGoal} onChange={(e) => set('sharedGoal', e.target.value)} error={errors.sharedGoal} hint="Prefilled from their request. Refine it together." />
        <TextField label="Agreed next step" value={form.nextStep} onChange={(e) => set('nextStep', e.target.value)} error={errors.nextStep} placeholder="e.g. They share their code before the first call" data-autofocus />
        {connection?.requestedTime ? (
          <fieldset className="rounded-xl border border-line bg-paper p-4">
            <legend className="px-1 text-sm font-medium text-ink">Can you do the time they asked for?</legend>
            <div className="mb-3 rounded-lg bg-card p-3"><ZonedTimes startsAt={connection.requestedTime.startsAt} minutes={connection.requestedTime.durationMinutes} viewerZone={me.timeZone} otherZone={partner?.timeZone} otherLabel={partner?.name} /></div>
            <div className="space-y-2" role="radiogroup" aria-label="Answer to the requested time">
              {([['yes', 'Yes, I can do that time', 'It is confirmed for both teams as soon as you accept.'], ['other', 'No, suggest another time', 'They are connected, and your time is a proposal until they accept it.'], ['later', 'Decide the time later', 'Connect now and agree a time in the conversation.']] as const).map(([id, label, hint]) => (
                <label key={id} className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm ${form.timeChoice === id ? 'border-ink bg-card' : 'border-line-strong bg-card hover:border-ink/50'}`}>
                  <input type="radio" name="time-choice" checked={form.timeChoice === id} onChange={() => set('timeChoice', id)} className="mt-1 accent-[var(--color-accent)]" />
                  <span><span className="block font-medium text-ink">{label}</span><span className="block text-[12.5px] text-muted">{hint}</span></span>
                </label>
              ))}
            </div>
            {form.timeChoice === 'other' && <div className="mt-4"><MeetingFields form={form} set={(k, v) => set(k, v as never)} errors={errors} tz={me.timeZone} /></div>}
          </fieldset>
        ) : (
          <>
            <Checkbox checked={form.propose} onChange={(v) => set('propose', v)} label="Also propose a first meeting" description="It stays a proposal until they accept. You can also do this later from the connection." />
            {form.propose && <MeetingFields form={form} set={(k, v) => set(k, v as never)} errors={errors} tz={me.timeZone} />}
          </>
        )}
        <Notice icon="users">{copy('Scheduling stays inside this prototype: no calendar or video service is used.', 'TeamBridge does not host calls: add your own video link.')} Coaches from both teams should be included, with at least two adults on any call with students.</Notice>
      </div>
    </Modal>
  )
}

export function CheckInModal({ connection, partner, onClose }: ModalProps) {
  const { me, dispatch } = useDemo()
  const notify = useToast()
  const blank = { happened: 'yes' as 'yes' | 'no' | 'rescheduled', workedOn: '', nextStep: '', decision: 'continue' as 'continue' | 'close', propose: false, date: inDays(7, me.timeZone), time: '16:00', durationMinutes: 60 }
  const [form, setForm] = useState(blank)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  if (connection && loadedFor !== connection.id) {
    setLoadedFor(connection.id)
    setForm(blank)
    setErrors({})
  }

  const submit = () => {
    if (!connection) return
    const result = validate(checkInSchema, form)
    if (!result.ok) return setErrors(result.errors)
    let meeting: Meeting | undefined
    if (result.data.decision === 'continue' && form.propose) {
      const built = buildProposal(connection, me, form)
      if (!isMeeting(built)) return setErrors(built)
      meeting = built
    }
    dispatch({ type: 'addCheckIn', connectionId: connection.id, checkIn: { ...result.data, id: newId('ci'), createdAt: new Date().toISOString(), byTeamId: me.id }, meeting })
    notify(result.data.decision === 'close' ? 'Connection closed' : 'Check-in saved', result.data.decision === 'close' ? 'Moved to history.' : meeting ? 'The next meeting is proposed, not confirmed.' : 'Next step updated.')
    onClose()
  }

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  return (
    <Modal open={Boolean(connection)} onClose={onClose} title="Session check-in" description={`A short, private record for you and ${partner?.name ?? 'your partner team'}.`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit}>Save check-in</Button></>}>
      <div className="space-y-5">
        <ChipGroup label="Did the session happen?" options={[{ id: 'yes', label: 'Yes' }, { id: 'rescheduled', label: 'Rescheduled' }, { id: 'no', label: 'No' }]} value={[form.happened]} single size="sm" onChange={([v]) => set('happened', v)} />
        <TextArea label="What did you work on?" rows={2} value={form.workedOn} onChange={(e) => set('workedOn', e.target.value)} error={errors.workedOn} data-autofocus />
        <TextField label="What is the next step?" value={form.nextStep} onChange={(e) => set('nextStep', e.target.value)} error={errors.nextStep} />
        <ChipGroup label="Continue or close the connection?" options={[{ id: 'continue', label: 'Continue' }, { id: 'close', label: 'Close: goal reached' }]} value={[form.decision]} single size="sm" onChange={([v]) => set('decision', v)} />
        {form.decision === 'continue' && (
          <>
            <Checkbox checked={form.propose} onChange={(v) => set('propose', v)} label="Propose the next meeting now" description="It stays a proposal until the other team accepts." />
            {form.propose && <MeetingFields form={form} set={(k, v) => set(k, v as never)} errors={errors} tz={me.timeZone} />}
          </>
        )}
      </div>
    </Modal>
  )
}

export function CloseModal({ connection, partner, mode, onClose }: ModalProps & { readonly mode: 'complete' | 'rematch' }) {
  const { dispatch } = useDemo()
  const notify = useToast()
  const navigate = useNavigate()
  const [note, setNote] = useState('')
  const rematch = mode === 'rematch'

  const submit = () => {
    if (!connection) return
    const text = note.trim() || (rematch ? 'Rematch requested.' : 'Completed.')
    const at = new Date().toISOString()
    if (rematch) {
      dispatch({ type: 'requestRematch', id: connection.id, note: text, at })
      notify(copy('Rematch requested (demo)', 'Rematch requested'), `Showing other teams that offer ${skillLabel(connection.topic)}.`)
      onClose()
      navigate(`/teams?need=${connection.topic}`)
    } else {
      dispatch({ type: 'completeConnection', id: connection.id, note: text, at })
      notify('Connection completed', 'Moved to history. Nice work.')
      onClose()
    }
    setNote('')
  }

  return (
    <Modal open={Boolean(connection)} onClose={onClose} title={rematch ? 'Request a rematch' : `Complete connection with ${partner?.name ?? 'team'}`} description={rematch ? 'Not the right fit? That is normal. This closes the connection politely and helps you find another team.' : 'Mark the shared goal as reached and close this connection.'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit}>{rematch ? 'Close and find other teams' : 'Mark complete'}</Button></>}>
      <TextArea label={rematch ? 'What would make a better match?' : 'Closing note'} optional rows={3} value={note} onChange={(e) => setNote(e.target.value)} hint={copy('Private to your team in this demo.', 'Visible to both teams in the connection history.')} />
    </Modal>
  )
}
