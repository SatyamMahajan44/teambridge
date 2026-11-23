import { copy, IS_LIVE } from '../../live/mode'
import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { SKILLS, SUPPORT_TYPES } from '../../data/options'
import { timeZoneLabel } from '../../data/places'
import { fitsAvailability, overlapBetween, rangeFromNow } from '../../lib/availability'
import { newId } from '../../lib/id'
import { addDaysToDate, dateInputValue, formatHours, formatInZone, hoursApart, timeInputValue, zonedToUtc, zoneOffsetLabel } from '../../lib/time'
import type { FieldErrors } from '../../lib/validation'
import { connectionSchema, validate } from '../../lib/validation'
import { useDemo } from '../../state/DemoProvider'
import { canRequest, findTeam } from '../../state/selectors'
import type { Connection, SkillId, SupportType, Team } from '../../types'
import { TeamMonogram } from '../layout/AccountSwitcher'
import { OverlapPanel } from '../schedule/OverlapPanel'
import { Button, ButtonLink } from '../ui/Button'
import { ChipGroup } from '../ui/Chips'
import { SelectField, TextArea, TextField } from '../ui/Field'
import { Icon } from '../ui/Icon'
import { Notice } from '../ui/Layout'
import { ZonedTimes } from '../ui/Times'
import { Modal } from '../ui/Modal'
import { experienceLabel, locationLabel } from './TeamBits'

type InitialRequest = { goal: string; topic?: SkillId; supportType?: SupportType }

interface Props {
  readonly initial?: InitialRequest
  readonly teamId: string | null
  readonly onClose: () => void
  readonly helpRequestId?: string
}

function defaultTopic(me: Team, them: Team): SkillId {
  return them.offers.find((s) => me.needs.includes(s)) ?? them.offers[0] ?? 'basics'
}

function defaultSupport(me: Team, them: Team): SupportType {
  const prefer: SupportType[] = me.offers.some((s) => them.needs.includes(s)) && them.supportTypes.includes('exchange') ? ['exchange'] : me.experience === 'rookie' ? ['recurring', 'one-time'] : ['one-time', 'recurring']
  return prefer.find((t) => them.supportTypes.includes(t)) ?? 'one-time'
}

function SharedSummary({ me }: { readonly me: Team }) {
  return (
    <div className="rounded-xl border border-line bg-paper p-4 text-[13.5px]">
      <p className="mb-2 flex items-center gap-1.5 font-semibold text-ink"><Icon name="info" className="size-4" /> What the other team will see</p>
      <ul className="grid gap-1 text-ink-soft sm:grid-cols-2">
        <li>Team name: {me.name}</li>
        <li>Team number: {me.number || 'Not listed'}</li>
        <li>Location: {locationLabel(me)} (approximate)</li>
        <li>Members: {experienceLabel(me)}</li>
        <li>Languages: {me.languages.join(', ')}</li>
        <li>Time zone: {timeZoneLabel(me.timeZone)} ({zoneOffsetLabel(me.timeZone)})</li>
        <li className="sm:col-span-2">Your topic, goal, preferred times and introduction. They see times in their own time zone.</li>
      </ul>
      <p className="mt-2.5 flex items-start gap-1.5 text-muted"><Icon name="lock" className="mt-0.5 size-3.5" /> Visible to this team only. Your team contact email stays private until both teams agree to connect. Coaches should be included in any meeting.</p>
    </div>
  )
}

export function ConnectionRequestModal({ teamId, onClose, helpRequestId, initial }: Props) {
  const { state, me, dispatch } = useDemo()
  const them = teamId ? findTeam(state, teamId) : undefined
  return (
    <Modal open={Boolean(them)} onClose={onClose} title={them ? `Request a connection with ${them.name}` : ''} size="lg">
      {them && <RequestForm key={them.id + me.id} me={me} them={them} helpRequestId={helpRequestId} initial={initial} onClose={onClose} onSubmit={(c) => dispatch({ type: 'requestConnection', connection: c })} />}
    </Modal>
  )
}

function RequestForm({ me, them, helpRequestId, initial, onClose, onSubmit }: { readonly initial?: InitialRequest; readonly me: Team; readonly them: Team; readonly helpRequestId?: string; readonly onClose: () => void; readonly onSubmit: (c: Connection) => void }) {
  const { state } = useDemo()
  const [form, setForm] = useState({
    topic: (initial?.topic ?? defaultTopic(me, them)) as string,
    goal: initial?.goal ?? '',
    supportType: initial?.supportType ?? defaultSupport(me, them),
    preferredTimes: '',
    intro: `Hi ${them.name}! We're ${me.name} from ${me.city}. `,
  })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [done, setDone] = useState(false)
  const [when, setWhen] = useState<{ date: string; time: string; durationMinutes: number } | null>(null)
  const [timeError, setTimeError] = useState<string>()
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }))
  const diff = hoursApart(me.timeZone, them.timeZone)
  const check = canRequest(state, me.id, them.id, form.supportType)
  const oneTime = canRequest(state, me.id, them.id, 'one-time')

  const slots = useMemo(() => overlapBetween(me, them, rangeFromNow(new Date(Date.now() + 3_600_000), 21)).slice(0, 6), [me, them])
  const requestedStart = when && /^\d{4}-\d{2}-\d{2}$/.test(when.date) && /^\d{2}:\d{2}$/.test(when.time) ? zonedToUtc(when.date, when.time, me.timeZone) : null
  const requestedFuture = requestedStart !== null && new Date(requestedStart).getTime() > Date.now()
  const fitsMine = requestedFuture && when ? fitsAvailability(me, requestedStart as string, when.durationMinutes) : true
  const fitsTheirs = requestedFuture && when ? fitsAvailability(them, requestedStart as string, when.durationMinutes) : true

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!check.ok) return
    const result = validate(connectionSchema, form)
    if (!result.ok) return setErrors(result.errors)
    if (when && !requestedFuture) return setTimeError('Choose a time in the future, or remove the proposed time.')
    const requestedTime = when && requestedStart ? { startsAt: requestedStart, durationMinutes: Math.min(Math.max(when.durationMinutes, 15), 180) } : undefined
    onSubmit({
      id: newId('conn'),
      fromTeamId: me.id,
      toTeamId: them.id,
      topic: result.data.topic as SkillId,
      goal: result.data.goal,
      supportType: result.data.supportType,
      preferredTimes: result.data.preferredTimes || (requestedTime ? `${formatInZone(requestedTime.startsAt, me.timeZone)} your time` : 'Flexible'),
      requestedTime,
      intro: result.data.intro,
      createdAt: new Date().toISOString(),
      status: 'pending',
      helpRequestId,
      notes: [],
      checkIns: [],
      tasks: [],
      reminders: [],
      history: [],
    })
    setDone(true)
  }

  if (done) {
    return (
      <div className="py-4 text-center">
        <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-ok-soft text-ok"><Icon name="check" className="size-6" /></span>
        <p className="font-display text-xl font-semibold">{copy('Request saved in your demo dashboard', 'Request sent')}</p>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
          It now appears under <strong className="text-ink">Requests</strong> as pending, with a conversation request alongside. It expires in 14 days if unanswered. {IS_LIVE ? `${them.name} can accept or decline it. Every adult on both teams can see the conversation.` : <>This is a prototype: no message was sent to {them.name} or anyone else. Switch accounts to answer it as them.</>}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <ButtonLink to="/dashboard?tab=requests" onClick={onClose}>View in dashboard</ButtonLink>
          <Button variant="secondary" onClick={onClose}>Keep browsing</Button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="flex items-center gap-3 rounded-xl border border-line p-3">
        <TeamMonogram name={them.name} className="size-10 text-sm" />
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-ink">{them.name} <span className="font-normal text-muted">· {them.kind === 'demo' ? 'Demo team' : them.kind === 'founding' ? 'Founding team' : 'Verified team'}</span></p>
          <p className="text-muted">{locationLabel(them)} · {them.languages.join(', ')} · {diff === 0 ? 'same time zone' : `${formatHours(diff)} from you`}</p>
        </div>
      </div>

      <OverlapPanel me={me} them={them} />

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Topic" value={form.topic} onChange={(e) => set('topic', e.target.value)} error={errors.topic}>
          {SKILLS.map((s) => <option key={s.id} value={s.id}>{s.label}{them.offers.includes(s.id) ? ' — they offer this' : ''}</option>)}
        </SelectField>
        <ChipGroup label="Type of support" options={SUPPORT_TYPES} value={[form.supportType]} single onChange={([v]) => set('supportType', v)} size="sm" />
      </div>

      {!check.ok && (
        <Notice icon="info" tone="accent">
          {check.reason}{' '}
          {oneTime.ok && form.supportType !== 'one-time' && <button type="button" className="font-semibold underline" onClick={() => set('supportType', 'one-time')}>Ask for one-time help instead</button>}
        </Notice>
      )}

      <TextArea label="Specific goal or problem" placeholder="e.g. Our autonomous routine drifts after the first turn. We'd like someone to review our approach." value={form.goal} onChange={(e) => set('goal', e.target.value)} error={errors.goal} hint="Specific requests get better answers. What would success look like?" data-autofocus />

      <fieldset className="rounded-xl border border-line bg-paper p-4">
        <legend className="px-1 text-sm font-medium text-ink">Propose a time <span className="text-[12px] font-normal text-muted">Optional</span></legend>
        <p className="mb-3 text-[13px] text-muted">Ask for a specific time. {them.name} answers yes or no, and can suggest another time. It is only confirmed if they say yes.</p>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={when === null} onClick={() => { setWhen(null); setTimeError(undefined) }} className={`rounded-full border px-3 py-1 text-[13px] ${when === null ? 'border-inverse bg-inverse text-on-inverse' : 'border-line-strong bg-card text-ink-soft hover:border-ink/50'}`}>No specific time yet</button>
          {slots.map((sl) => {
            const start = new Date(sl.start)
            const date = dateInputValue(start, me.timeZone)
            const time = timeInputValue(start, me.timeZone)
            const on = when?.date === date && when.time === time
            return <button key={sl.start} type="button" aria-pressed={on} onClick={() => { setWhen({ date, time, durationMinutes: 60 }); setTimeError(undefined) }} className={`rounded-full border px-3 py-1 text-[13px] ${on ? 'border-inverse bg-inverse text-on-inverse' : 'border-line-strong bg-card text-ink-soft hover:border-ink/50'}`}>{formatInZone(start.toISOString(), me.timeZone)}</button>
          })}
          <button type="button" aria-pressed={Boolean(when) && !slots.some((sl) => when && when.date === dateInputValue(new Date(sl.start), me.timeZone) && when.time === timeInputValue(new Date(sl.start), me.timeZone))} onClick={() => setWhen(when ?? { date: addDaysToDate(dateInputValue(new Date(), me.timeZone), 3), time: '16:00', durationMinutes: 60 })} className="rounded-full border border-line-strong bg-card px-3 py-1 text-[13px] text-ink-soft hover:border-ink/50">Pick my own time</button>
        </div>
        {slots.length === 0 && <p className="mt-2 text-[13px] text-muted">No shared free time found in the next three weeks. You can still propose any time: {them.name} may be able to make it work.</p>}
        {when && (
          <div className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <TextField label="Date" type="date" value={when.date} onChange={(e) => { setWhen({ ...when, date: e.target.value }); setTimeError(undefined) }} />
              <TextField label={`Start (${me.timeZone.split('/').pop()?.replace('_', ' ')})`} type="time" value={when.time} onChange={(e) => { setWhen({ ...when, time: e.target.value }); setTimeError(undefined) }} />
              <TextField label="Minutes" type="number" min={15} max={180} step={15} value={when.durationMinutes} onChange={(e) => setWhen({ ...when, durationMinutes: Number(e.target.value) })} />
            </div>
            {requestedFuture && requestedStart && (
              <div className="rounded-lg bg-card p-3">
                <ZonedTimes startsAt={requestedStart} minutes={when.durationMinutes} viewerZone={me.timeZone} otherZone={them.timeZone} otherLabel={them.name} />
                {(!fitsMine || !fitsTheirs) && <p className="mt-1.5 text-[13px] text-warn">{!fitsMine && !fitsTheirs ? 'Outside both teams’ listed availability.' : !fitsMine ? 'Outside your listed availability.' : `Outside ${them.name}’s listed availability.`} They can still say yes, no, or suggest another time.</p>}
              </div>
            )}
            {timeError && <p className="text-[13px] font-medium text-danger" role="alert">{timeError}</p>}
          </div>
        )}
      </fieldset>
      <TextField label="Anything else about timing?" optional placeholder="e.g. Saturday afternoons are best, coach joins from 15:00" value={form.preferredTimes} onChange={(e) => set('preferredTimes', e.target.value)} error={errors.preferredTimes} />

      <TextArea label="Short introduction" rows={3} value={form.intro} onChange={(e) => set('intro', e.target.value)} error={errors.intro} hint="Mention who will join (your coach should be included)." />

      <SharedSummary me={me} />

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
        <Link to={`/messages/new/${them.id}`} onClick={onClose} className="mr-auto text-sm font-medium text-accent hover:underline">Just send a message instead</Link>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={!check.ok}>{copy('Send demo request', 'Send request')}</Button>
      </div>
    </form>
  )
}
