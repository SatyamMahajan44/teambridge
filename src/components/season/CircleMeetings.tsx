import { VerifiedOnly } from '../teams/VerifiedOnly'
import { useMemo, useState } from 'react'
import { buildIcs, downloadIcs } from '../../lib/ics'
import { newId } from '../../lib/id'
import { addDaysToDate, dateInputValue, formatInZone, timeInputValue, zonedToUtc } from '../../lib/time'
import { useAppState } from '../../state/AppState'
import { attendanceFor, suggestedCircleSlots } from '../../state/season/selectors'
import { findTeam } from '../../state/selectors'
import type { BuildCircle, CircleSlot } from '../../state/season/types'
import { Button } from '../ui/Button'
import { Tag } from '../ui/Chips'
import { SelectField, TextField } from '../ui/Field'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/Toast'
import { Panel } from './Shared'
import { timestamp } from './formValues'

export function CircleMeetings({ circle }: { circle: BuildCircle }) {
  const { state, me, dispatch } = useAppState()
  const notify = useToast()
  const facilitator = circle.facilitator === me.id
  const [propose, setPropose] = useState<CircleSlot | 'new' | null>(null)
  const [decision, setDecision] = useState<{ slot: CircleSlot; status: 'confirmed' | 'cancelled' } | null>(null)
  const [meetingFacilitator, setMeetingFacilitator] = useState(circle.facilitator)
  const confirmSlot = (slot: CircleSlot) => {
    setMeetingFacilitator(slot.replaces ? circle.slots.find((s) => s.id === slot.replaces)?.facilitatorId ?? circle.facilitator : circle.facilitator)
    setDecision({ slot, status: 'confirmed' })
  }
  const now = timestamp()
  const slots = [...circle.slots].sort((a, b) => {
    const active = (s: CircleSlot) => s.startsAt > now && (s.status === 'confirmed' || s.status === 'proposed')
    return Number(active(b)) - Number(active(a)) || a.startsAt.localeCompare(b.startsAt)
  })
  const showNames = (ids: string[]) => ids.map((id) => findTeam(state, id)?.name ?? 'Team').join(', ') || 'None'
  return <Panel title="Meeting times" actions={!circle.archived && <Button size="sm" onClick={() => setPropose('new')}>Propose a time</Button>}>
    {!slots.length && <p className="text-sm text-muted">No meeting times yet. Propose one so teams can indicate whether they can attend.</p>}
    <ul className="space-y-3">{slots.map((slot) => {
      const attendance = attendanceFor(state, circle, slot)
      const upcoming = slot.startsAt > now
      const voting = upcoming && !circle.archived && ['proposed', 'confirmed'].includes(slot.status)
      const replacing = circle.slots.find((s) => s.id === slot.replaces)
      return <li className="space-y-2 rounded-xl border border-line bg-paper p-4" key={slot.id}>
        <div className="flex flex-wrap items-center gap-2"><p className="font-medium">{formatInZone(slot.startsAt, me.timeZone)} · {slot.durationMinutes} min</p><Tag>{slot.status === 'superseded' ? 'Replaced' : slot.status}</Tag></div>
        {slot.facilitatorId && <p className="text-sm text-muted">Session facilitator · {findTeam(state, slot.facilitatorId)?.name ?? 'Team'}</p>}
        {replacing && slot.status === 'proposed' && <p className="text-sm text-muted">Proposed replacement for {formatInZone(replacing.startsAt, me.timeZone)}. The original time stays confirmed until this one is selected.</p>}
        <p className="text-sm text-muted">{attendance.available.length} of {circle.members.length} teams fit their listed availability. {attendance.yes.length} said they can attend.</p>
        <dl className="grid gap-1 text-sm sm:grid-cols-2">
          <div><dt className="inline font-medium">Can attend · </dt><dd className="inline">{showNames(attendance.yes)}</dd></div>
          <div><dt className="inline font-medium">Unavailable · </dt><dd className="inline">{showNames(attendance.no)}</dd></div>
          <div><dt className="inline font-medium">Awaiting response · </dt><dd className="inline">{showNames(attendance.pending)}</dd></div>
          <div><dt className="inline font-medium">Listed overlap · </dt><dd className="inline">{showNames(attendance.available)}</dd></div>
        </dl>
        <div className="flex flex-wrap gap-2 pt-1">
          {voting && <>{(['yes', 'no'] as const).map((response) => <Button size="sm" key={response} variant={slot.responses[me.id] === response ? 'primary' : 'secondary'} aria-pressed={slot.responses[me.id] === response} onClick={() => dispatch({ type: 'circleVote', id: circle.id, slot: slot.id, response, at: timestamp() })}>{response === 'yes' ? 'I can attend' : 'I’m unavailable'}</Button>)}</>}
          {voting && facilitator && slot.status === 'proposed' && <Button size="sm" disabled={Boolean(slot.replaces && replacing?.status !== 'confirmed')} onClick={() => confirmSlot(slot)}>Confirm this slot</Button>}
          {upcoming && slot.status === 'confirmed' && <Button size="sm" variant="ghost" onClick={() => {
            downloadIcs(`teambridge-${circle.id}`, buildIcs([{ uid: slot.id, title: `TeamBridge · ${circle.name}`, startsAt: slot.startsAt, durationMinutes: slot.durationMinutes, description: circle.agenda }]))
            notify('Calendar file downloaded')
          }}>Add to calendar (.ics)</Button>}
          {voting && facilitator && slot.status === 'confirmed' && <Button size="sm" variant="ghost" onClick={() => setPropose(slot)}>Reschedule</Button>}
          {voting && facilitator && <Button size="sm" variant="ghost" onClick={() => setDecision({ slot, status: 'cancelled' })}>{slot.status === 'confirmed' ? 'Cancel meeting' : 'Withdraw slot'}</Button>}
        </div>
      </li>
    })}</ul>
    <Modal open={Boolean(propose)} onClose={() => setPropose(null)} title={propose && propose !== 'new' ? 'Propose a replacement time' : 'Propose a circle meeting time'}>
      {propose && <VerifiedOnly><SlotForm circle={circle} replaces={propose === 'new' ? undefined : propose} onClose={() => setPropose(null)} /></VerifiedOnly>}
    </Modal>
    <Modal open={Boolean(decision)} onClose={() => setDecision(null)} title={decision?.status === 'confirmed' ? 'Confirm this meeting?' : 'Cancel this time?'} footer={<>
      <Button variant="ghost" onClick={() => setDecision(null)}>Go back</Button>
      <Button onClick={() => {
        if (!decision) return
        dispatch({ type: 'circleMeeting', id: circle.id, slot: decision.slot.id, status: decision.status, facilitatorId: meetingFacilitator, at: timestamp() })
        notify(decision.status === 'confirmed' ? 'Circle meeting confirmed' : 'Circle time cancelled', 'Member teams see the update on their dashboards.')
        setDecision(null)
      }}>{decision?.status === 'confirmed' ? 'Confirm meeting' : 'Cancel this time'}</Button>
    </>}>
      {decision && <p className="text-sm text-muted">{formatInZone(decision.slot.startsAt, me.timeZone)} · {attendanceFor(state, circle, decision.slot).yes.length} of {circle.members.length} teams said they can attend.</p>}
      {decision?.status === 'confirmed' && <div className="mt-3"><SelectField label="Session facilitator" value={meetingFacilitator} onChange={(e) => setMeetingFacilitator(e.target.value)}>
        {circle.members.map((id) => <option key={id} value={id}>{findTeam(state, id)?.name}</option>)}
      </SelectField></div>}
    </Modal>
  </Panel>
}

function SlotForm({ circle, replaces, onClose }: { circle: BuildCircle; replaces?: CircleSlot; onClose: () => void }) {
  const { me, state, dispatch } = useAppState()
  const notify = useToast()
  const [date, setDate] = useState(addDaysToDate(dateInputValue(new Date(), me.timeZone), 1))
  const [time, setTime] = useState('16:00')
  const [minutes, setMinutes] = useState(replaces?.durationMinutes ?? 60)
  const [error, setError] = useState('')
  const slots = useMemo(() => suggestedCircleSlots(state.teams.filter((t) => circle.members.includes(t.id)), new Date(Date.now() + 3_600_000), minutes), [state.teams, circle.members, minutes])
  return <form onSubmit={(e) => {
    e.preventDefault()
    const at = timestamp()
    const startsAt = zonedToUtc(date, time, me.timeZone)
    if (!(Date.parse(startsAt) > Date.parse(at))) return setError('Choose a local date and time in the future.')
    if (circle.slots.some((s) => s.startsAt === startsAt && ['confirmed', 'proposed'].includes(s.status))) return setError('This start time is already listed. Choose a different time.')
    dispatch({ type: 'circleSlot', id: circle.id, slot: { id: newId('circle-slot'), startsAt, durationMinutes: minutes, responses: {}, status: 'proposed', at, replaces: replaces?.id } })
    notify('Circle time proposed')
    onClose()
  }} className="space-y-4">
    <div>
      <p className="mb-2 text-sm font-medium">Suggested from listed schedules</p>
      {slots.length ? <div className="flex flex-col items-start gap-2">{slots.map((s) => <Button key={s.startsAt} size="sm" variant="secondary" className="h-auto min-h-8 whitespace-normal text-left" onClick={() => {
        const start = new Date(s.startsAt)
        setDate(dateInputValue(start, me.timeZone))
        setTime(timeInputValue(start, me.timeZone))
        setError('')
      }}>{formatInZone(s.startsAt, me.timeZone)} · {s.available}/{circle.members.length} overlap</Button>)}</div> : <p className="text-sm text-muted">No listed windows fit this duration. You can propose a custom time.</p>}
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField label="Date" required type="date" value={date} error={error} onChange={(e) => { setDate(e.target.value); setError('') }} />
      <TextField label={`Time (${me.timeZone})`} required type="time" value={time} onChange={(e) => { setTime(e.target.value); setError('') }} />
    </div>
    <TextField label="Duration in minutes" required type="number" min={15} max={180} value={minutes || ''} onChange={(e) => setMinutes(Number(e.target.value))} />
    <Button type="submit">Propose time</Button>
  </form>
}
