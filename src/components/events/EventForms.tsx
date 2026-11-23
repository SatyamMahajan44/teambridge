import type { TopicRequest } from '../../state/season/types'
import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { CAPACITY_UNITS, JOINING, LEVELS, SKILLS } from '../../data/options'
import { allTimeZones } from '../../data/places'
import { findDuplicateEvents } from '../../lib/events'
import { newId } from '../../lib/id'
import { addDaysToDate, dateInputValue, zonedToUtc, zoneOffsetLabel } from '../../lib/time'
import type { FieldErrors } from '../../lib/validation'
import { externalEventSchema, rescheduleSchema, validate, workshopSchema } from '../../lib/validation'
import { useDemo } from '../../state/DemoProvider'
import type { CommunityEvent, Team } from '../../types'
import { Button } from '../ui/Button'
import { ChipGroup } from '../ui/Chips'
import { SelectField, TextArea, TextField } from '../ui/Field'
import { Notice } from '../ui/Layout'
import { Modal } from '../ui/Modal'
import { SearchSelect } from '../ui/SearchSelect'
import { Tabs } from '../ui/Tabs'
import { useToast } from '../ui/Toast'

const FORMATS = [{ id: 'online', label: 'Online' }, { id: 'in-person', label: 'In person' }] as const

function useZones() {
  return useMemo(() => allTimeZones().map((z) => ({ id: z.id, label: `${z.label} · ${z.id}`, hint: zoneOffsetLabel(z.id), keywords: zoneOffsetLabel(z.id) })), [])
}

type Kind = 'hosted' | 'external'

export function NewEventModal({ open, onClose, initialKind = 'hosted', topic }: { readonly topic?: TopicRequest; readonly open: boolean; readonly onClose: () => void; readonly initialKind?: Kind }) {
  const { me } = useDemo()
  return (
    <Modal open={open} onClose={onClose} title={topic ? 'Propose a workshop for this topic' : 'Add an event'} description={`Submitting as ${me.name}. Every submission goes to a simulated organizer review before it is public.`} size="lg">
      {open && (topic ? <HostedForm key={me.id + topic.id} me={me} onClose={onClose} topic={topic} /> : <EventFlow key={me.id + initialKind} me={me} initialKind={initialKind} onClose={onClose} />)}
    </Modal>
  )
}

function EventFlow({ me, initialKind, onClose }: { readonly me: Team; readonly initialKind: Kind; readonly onClose: () => void }) {
  const [kind, setKind] = useState<Kind>(initialKind)
  return (
    <div className="space-y-5">
      <Tabs label="Event type" tabs={[{ id: 'hosted', label: 'Host a workshop' }, { id: 'external', label: 'List an external event' }]} value={kind} onChange={setKind} idPrefix="newevent" />
      {kind === 'hosted' ? <HostedForm me={me} onClose={onClose} /> : <ExternalForm me={me} onClose={onClose} />}
    </div>
  )
}

const baseState = (me: Team) => ({
  topic: '',
  description: '',
  date: addDaysToDate(dateInputValue(new Date(), me.timeZone), 10),
  time: '17:00',
  timeZone: me.timeZone,
  durationMinutes: 60,
  language: me.languages[0] ?? 'English',
  difficulty: 'beginner' as 'beginner' | 'intermediate' | 'advanced',
  format: 'online' as 'online' | 'in-person',
  locationNote: '',
})

function HostedForm({ me, onClose, topic }: { readonly topic?: TopicRequest; readonly me: Team; readonly onClose: () => void }) {
  const { dispatch } = useDemo()
  const notify = useToast()
  const zones = useZones()
  const [form, setForm] = useState({ ...baseState(me), topic: topic?.title ?? '', description: topic?.goal ?? '', language: topic?.languages[0] ?? baseState(me).language, difficulty: topic?.difficulty ?? 'beginner', prerequisites: '', equipment: topic?.setup ?? '', capacity: 20, capacityUnit: 'teams' as 'teams' | 'people', joining: 'link-after-registration' as 'link-after-registration' | 'in-person-venue' | 'to-be-announced', joinInfo: '', skill: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => key !== k)))
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const result = validate(workshopSchema, form)
    if (!result.ok) return setErrors(result.errors)
    const startsAt = zonedToUtc(result.data.date, result.data.time, result.data.timeZone)
    if (new Date(startsAt) <= new Date()) return setErrors({ date: 'Choose a date and time in the future.' })
    const now = new Date().toISOString()
    const event: CommunityEvent = {
      id: newId('ev'),
      kind: 'hosted',
      topicRequestId: topic?.id,
      status: 'pending-review',
      topic: result.data.topic,
      description: result.data.description,
      hostTeamId: me.id,
      language: result.data.language,
      difficulty: result.data.difficulty,
      startsAt,
      timeZone: result.data.timeZone,
      durationMinutes: result.data.durationMinutes,
      format: result.data.format,
      locationNote: result.data.format === 'in-person' ? result.data.locationNote || `${me.city} area (venue shared with registered coaches)` : undefined,
      prerequisites: result.data.prerequisites,
      equipment: result.data.equipment,
      capacity: result.data.capacity,
      capacityUnit: result.data.capacityUnit,
      baseAttendees: 0,
      joining: result.data.joining,
      joinInfo: result.data.joinInfo || (result.data.joining === 'link-after-registration' ? 'The host will share the joining link with registered teams.' : 'Details are shared with registered coaches.'),
      materials: [],
      skill: form.skill ? (form.skill as CommunityEvent['skill']) : undefined,
      changes: [],
      reviewNotes: [],
      createdAt: now,
    }
    dispatch({ type: 'submitEvent', event })
    notify('Workshop proposal submitted (demo)', 'It is waiting for the simulated organizer review. Switch to the organizer demo role to approve it.')
    onClose()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {topic && <Notice>Requested time ranges · {topic.times || 'Flexible'}. Choose an actual date and time for your proposal.</Notice>}
      <Notice icon="info">Workshop proposals are public once approved: topic, description, host team, time, prerequisites and capacity. Joining details are only shown to registered teams.</Notice>
      <TextField label="Topic" value={form.topic} onChange={(e) => set('topic', e.target.value)} error={errors.topic} placeholder="e.g. Intro to Java OpModes" data-autofocus />
      <TextArea label="Description" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} error={errors.description} placeholder="What will teams learn?" />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Date" type="date" value={form.date} onChange={(e) => set('date', e.target.value)} error={errors.date} />
        <TextField label="Start time" type="time" value={form.time} onChange={(e) => set('time', e.target.value)} error={errors.time} />
        <TextField label="Duration (minutes)" type="number" min={15} max={480} step={15} value={form.durationMinutes} onChange={(e) => set('durationMinutes', Number(e.target.value))} error={errors.durationMinutes} />
      </div>
      <SearchSelect label="Time zone" options={zones} value={form.timeZone} onChange={(z) => set('timeZone', z)} error={errors.timeZone} hint="Attendees see the time converted to their own zone, with yours shown as host time." />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Language" value={form.language} onChange={(e) => set('language', e.target.value)} error={errors.language} />
        <SelectField label="Topic area" optional value={form.skill} onChange={(e) => set('skill', e.target.value)}><option value="">Not specified</option>{SKILLS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</SelectField>
        <ChipGroup label="Difficulty" options={LEVELS} value={[form.difficulty]} single size="sm" onChange={([v]) => set('difficulty', v)} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <ChipGroup label="Format" options={FORMATS} value={[form.format]} single size="sm" onChange={([v]) => set('format', v)} />
        {form.format === 'in-person' && <TextField label="Approximate location" optional value={form.locationNote} onChange={(e) => set('locationNote', e.target.value)} error={errors.locationNote} placeholder={`${me.city} area`} hint="A city or district only. Exact venues go to registered coaches." />}
      </div>
      <TextArea label="Prerequisites" rows={2} value={form.prerequisites} onChange={(e) => set('prerequisites', e.target.value)} error={errors.prerequisites} placeholder="What should attendees already know? Write “None” if nothing." />
      <TextArea label="Required equipment or preparation" rows={2} value={form.equipment} onChange={(e) => set('equipment', e.target.value)} error={errors.equipment} placeholder="e.g. Laptop with Android Studio installed" />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Capacity" type="number" min={1} max={500} value={form.capacity} onChange={(e) => set('capacity', Number(e.target.value))} error={errors.capacity} />
        <ChipGroup label="Capacity counts" options={CAPACITY_UNITS} value={[form.capacityUnit]} single size="sm" onChange={([v]) => set('capacityUnit', v)} showHints />
      </div>
      <SelectField label="How people join" value={form.joining} onChange={(e) => set('joining', e.target.value as typeof form.joining)}>{JOINING.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}</SelectField>
      <TextField label="Joining details" optional value={form.joinInfo} onChange={(e) => set('joinInfo', e.target.value)} error={errors.joinInfo} hint="Shown only after a team registers. Do not include private contact details." />
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">Submit for organizer review</Button></div>
    </form>
  )
}

function ExternalForm({ me, onClose }: { readonly me: Team; readonly onClose: () => void }) {
  const { state, dispatch } = useDemo()
  const notify = useToast()
  const zones = useZones()
  const [form, setForm] = useState({ ...baseState(me), organizer: '', sourceUrl: '', registrationUrl: '', lastChecked: dateInputValue(new Date(), me.timeZone) })
  const [errors, setErrors] = useState<FieldErrors>({})
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => key !== k)))
  }
  const candidateStart = /^\d{4}-\d{2}-\d{2}$/.test(form.date) && /^\d{2}:\d{2}$/.test(form.time) && form.timeZone ? zonedToUtc(form.date, form.time, form.timeZone) : new Date().toISOString()
  const duplicates = findDuplicateEvents({ id: 'new', topic: form.topic, startsAt: candidateStart, external: { organizer: form.organizer, sourceUrl: form.sourceUrl, registrationUrl: form.registrationUrl, lastChecked: form.lastChecked } }, state.events)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const result = validate(externalEventSchema, form)
    if (!result.ok) return setErrors(result.errors)
    const now = new Date().toISOString()
    dispatch({
      type: 'submitEvent',
      event: {
        id: newId('ev'),
        kind: 'external',
        status: 'pending-review',
        topic: result.data.topic,
        description: result.data.description,
        language: result.data.language,
        difficulty: result.data.difficulty,
        startsAt: zonedToUtc(result.data.date, result.data.time, result.data.timeZone),
        timeZone: result.data.timeZone,
        durationMinutes: result.data.durationMinutes,
        format: result.data.format,
        locationNote: result.data.locationNote || undefined,
        prerequisites: 'See the organizer’s page.',
        equipment: 'See the organizer’s page.',
        capacity: 0,
        capacityUnit: 'teams',
        baseAttendees: 0,
        joining: 'to-be-announced',
        joinInfo: 'Registration happens on the organizer’s own site.',
        materials: [],
        external: { organizer: result.data.organizer, sourceUrl: result.data.sourceUrl, registrationUrl: result.data.registrationUrl, lastChecked: result.data.lastChecked, submittedByTeamId: me.id },
        changes: [],
        reviewNotes: [],
        createdAt: now,
      },
    })
    notify('External listing submitted (demo)', duplicates.length > 0 ? 'It was flagged as a likely duplicate for the organizer.' : 'It is waiting for the simulated organizer review.')
    onClose()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Notice icon="info">External listings point to someone else’s event. TeamBridge shows the original organizer and source, does not take registrations for it, and does not imply a partnership.</Notice>
      <TextField label="Event name" value={form.topic} onChange={(e) => set('topic', e.target.value)} error={errors.topic} data-autofocus />
      <TextField label="Original organizer" value={form.organizer} onChange={(e) => set('organizer', e.target.value)} error={errors.organizer} placeholder="Who runs this event?" />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Source link" value={form.sourceUrl} onChange={(e) => set('sourceUrl', e.target.value)} error={errors.sourceUrl} placeholder="https://…" hint="Where you found the details." />
        <TextField label="Registration link" value={form.registrationUrl} onChange={(e) => set('registrationUrl', e.target.value)} error={errors.registrationUrl} placeholder="https://…" />
      </div>
      <TextArea label="Short description" rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} error={errors.description} />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Date" type="date" value={form.date} onChange={(e) => set('date', e.target.value)} error={errors.date} />
        <TextField label="Start time" type="time" value={form.time} onChange={(e) => set('time', e.target.value)} error={errors.time} />
        <TextField label="Duration (minutes)" type="number" min={15} max={480} step={15} value={form.durationMinutes} onChange={(e) => set('durationMinutes', Number(e.target.value))} error={errors.durationMinutes} />
      </div>
      <SearchSelect label="Time zone of the event" options={zones} value={form.timeZone} onChange={(z) => set('timeZone', z)} error={errors.timeZone} />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Language" value={form.language} onChange={(e) => set('language', e.target.value)} error={errors.language} />
        <ChipGroup label="Difficulty" options={LEVELS} value={[form.difficulty]} single size="sm" onChange={([v]) => set('difficulty', v)} />
        <ChipGroup label="Format" options={FORMATS} value={[form.format]} single size="sm" onChange={([v]) => set('format', v)} />
      </div>
      <TextField label="Last checked" type="date" value={form.lastChecked} onChange={(e) => set('lastChecked', e.target.value)} error={errors.lastChecked} hint="When you last confirmed these details on the source." />
      {duplicates.length > 0 && (
        <Notice icon="info" tone="accent">
          <strong>Likely duplicate.</strong> {duplicates.map((d) => `“${d.event.topic}” (${d.reason.toLowerCase()})`).join('; ')}. You can still submit; the organizer will see the flag.
        </Notice>
      )}
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">Submit listing for review</Button></div>
    </form>
  )
}

export function RescheduleModal({ event, open, onClose }: { readonly event: CommunityEvent; readonly open: boolean; readonly onClose: () => void }) {
  const { dispatch, state } = useDemo()
  const notify = useToast()
  const zones = useZones()
  const [form, setForm] = useState({ date: dateInputValue(new Date(event.startsAt), event.timeZone), time: new Intl.DateTimeFormat('en-GB', { timeZone: event.timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(event.startsAt)), timeZone: event.timeZone, note: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const affected = new Set(state.registrations.filter((r) => r.eventId === event.id && r.status !== 'cancelled').map((r) => r.teamId)).size
  const submit = () => {
    const r = validate(rescheduleSchema, form)
    if (!r.ok) return setErrors(r.errors)
    const startsAt = zonedToUtc(r.data.date, r.data.time, r.data.timeZone)
    if (new Date(startsAt) <= new Date()) return setErrors({ date: 'Choose a time in the future.' })
    if (startsAt === event.startsAt) return setErrors({ date: 'This is the current time. Choose a different one.' })
    dispatch({ type: 'rescheduleEvent', id: event.id, startsAt, timeZone: r.data.timeZone, note: r.data.note ?? '', at: new Date().toISOString() })
    notify('Event rescheduled (demo)', affected > 0 ? `${affected} registered ${affected === 1 ? 'team was' : 'teams were'} notified in their dashboards and digests.` : 'No teams were registered yet.')
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title="Reschedule this event" description="Registered and saved teams are notified in their dashboards and digests." footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit}>Reschedule</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2"><TextField label="New date" type="date" value={form.date} onChange={(e) => { setForm({ ...form, date: e.target.value }); setErrors({}) }} error={errors.date} data-autofocus /><TextField label="New start time" type="time" value={form.time} onChange={(e) => { setForm({ ...form, time: e.target.value }); setErrors({}) }} error={errors.time} /></div>
        <SearchSelect label="Time zone" options={zones} value={form.timeZone} onChange={(z) => setForm({ ...form, timeZone: z })} error={errors.timeZone} />
        <TextArea label="Reason shown to attendees" optional rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} error={errors.note} />
        <Notice icon="info">{affected} {affected === 1 ? 'team is' : 'teams are'} registered. Notifications are shown in this prototype only; no emails are sent.</Notice>
      </div>
    </Modal>
  )
}

export function CancelEventModal({ event, open, onClose }: { readonly event: CommunityEvent; readonly open: boolean; readonly onClose: () => void }) {
  const { dispatch } = useDemo()
  const notify = useToast()
  const [note, setNote] = useState('')
  return (
    <Modal open={open} onClose={onClose} title="Cancel this event?" description="Registered and saved teams will see the cancellation in their dashboards and digests." footer={<><Button variant="secondary" onClick={onClose}>Keep event</Button><Button variant="danger" onClick={() => { dispatch({ type: 'cancelEvent', id: event.id, note: note.trim(), at: new Date().toISOString() }); notify('Event cancelled (demo)', 'The record stays visible, marked as cancelled.'); onClose() }}>Cancel event</Button></>}>
      <TextArea label="Reason shown to attendees" optional rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
    </Modal>
  )
}

/** Host edits after the organizer asked for changes. */
export function ResubmitModal({ event, open, onClose }: { readonly event: CommunityEvent; readonly open: boolean; readonly onClose: () => void }) {
  const { dispatch } = useDemo()
  const notify = useToast()
  const [form, setForm] = useState({ prerequisites: event.prerequisites, equipment: event.equipment, capacity: event.capacity || 20, capacityUnit: event.capacityUnit })
  const [error, setError] = useState<string>()
  const submit = () => {
    if (form.prerequisites.trim().length < 3 || form.equipment.trim().length < 3) return setError('Add prerequisites and equipment (write “None” if nothing is needed).')
    if (form.capacity < 1) return setError('Capacity must be at least 1.')
    dispatch({ type: 'resubmitEvent', id: event.id, at: new Date().toISOString(), edits: { prerequisites: form.prerequisites.trim(), equipment: form.equipment.trim(), capacity: form.capacity, capacityUnit: form.capacityUnit } })
    notify('Resubmitted for review (demo)')
    onClose()
  }
  const note = event.reviewNotes.at(-1)
  return (
    <Modal open={open} onClose={onClose} title="Update and resubmit" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit}>Resubmit for review</Button></>}>
      <div className="space-y-4">
        {note?.note && <Notice icon="info" tone="accent"><strong>Organizer asked:</strong> {note.note}</Notice>}
        <TextArea label="Prerequisites" rows={2} value={form.prerequisites} onChange={(e) => { setForm({ ...form, prerequisites: e.target.value }); setError(undefined) }} />
        <TextArea label="Equipment or preparation" rows={2} value={form.equipment} onChange={(e) => { setForm({ ...form, equipment: e.target.value }); setError(undefined) }} />
        <div className="grid gap-4 sm:grid-cols-2"><TextField label="Capacity" type="number" min={1} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })} /><ChipGroup label="Capacity counts" options={CAPACITY_UNITS} value={[form.capacityUnit]} single size="sm" onChange={([v]) => setForm({ ...form, capacityUnit: v })} /></div>
        {error && <p className="text-[13px] font-medium text-danger" role="alert">{error}</p>}
      </div>
    </Modal>
  )
}
