import { VerifiedOnly } from '../components/teams/VerifiedOnly'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CircleWorkspace } from '../components/season/CircleWorkspace'
import { BackLink, Fact, Panel, SummaryCard } from '../components/season/Shared'
import { commaList, timestamp } from '../components/season/formValues'
import { Button, ButtonLink } from '../components/ui/Button'
import { Tag } from '../components/ui/Chips'
import { SelectField, TextArea, TextField } from '../components/ui/Field'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { Modal } from '../components/ui/Modal'
import { SearchSelect } from '../components/ui/SearchSelect'
import { useToast } from '../components/ui/Toast'
import { DEFAULT_AGENDA, emptyCircle } from '../state/season/defaults'
import { allTimeZones } from '../data/places'
import { newId } from '../lib/id'
import { relativeTime } from '../lib/time'
import { useAppState } from '../state/AppState'
import { canSeeCircleWorkspace, circleHref, circleSize, matchesWords, typicalCircleTime } from '../state/season/selectors'
import type { BuildCircle, CircleForm, CircleType } from '../state/season/types'
import { findTeam, isBlockedBetween } from '../state/selectors'
import type { Day, Experience } from '../types'

const ROOT = '/collaborate/circles'
const TYPES: Record<CircleType, string> = { rookie: 'Rookie teams', programming: 'Programming and autonomous', mechanical: 'Mechanical design', outreach: 'Outreach and team organization', mixed: 'Mixed skills' }
const DAYS: Record<Day, string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }
const ZONES = allTimeZones()
const EXPERIENCE: Record<Experience, string> = { rookie: 'Rookie', developing: 'Developing', veteran: 'Veteran' }

export function CircleListPage() {
  const { state, me } = useAppState()
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const circles = state.season.circles.filter((c) => (!c.archived || c.members.includes(me.id) || state.organizerActive) && (!type || c.type === type) && matchesWords(query, [c.name, c.purpose, c.topics, c.region, ...c.languages]))
  return <div className="space-y-5">
    <BackLink to="/collaborate">Collaborate</BackLink>
    <PageHeader eyebrow="Collaborate" title="Build Circles" description="Small groups of teams that meet regularly, share tests and help one another move forward."
      actions={!state.organizerActive && <ButtonLink to={`${ROOT}/new`}>Create a Build Circle</ButtonLink>} />
    <div className="grid gap-3 sm:grid-cols-2"><TextField label="Search circles" value={query} onChange={(e) => setQuery(e.target.value)} />
      <SelectField label="Circle type" value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option>{Object.entries(TYPES).map(([id, value]) => <option key={id} value={id}>{value}</option>)}</SelectField>
    </div>
    {circles.length ? <div className="grid gap-3 md:grid-cols-2">{circles.map((c) => <SummaryCard key={c.id} href={circleHref(c.id)} title={c.name} action="See circle">
      <div className="flex flex-wrap gap-2"><Tag>{TYPES[c.type]}</Tag><Tag>{c.archived ? 'Archived' : `${c.capacity - circleSize(c)} spaces`}</Tag><Tag>{membershipLabel(c, me.id)}</Tag></div>
      <p>{c.purpose}</p><p>{c.languages.join(', ')} · {c.experience.map((e) => EXPERIENCE[e]).join(', ')}</p>
      <p>{typicalCircleTime(c, me.timeZone, new Date())} your time · Active {relativeTime(c.at)}</p>
      {c.publicMembers.length > 0 && <p>Public participants · {c.publicMembers.map((id) => findTeam(state, id)?.name).join(', ')}</p>}
    </SummaryCard>)}</div> : <EmptyState title="No circles match" body="Clear the search or choose a different circle type." />}
  </div>
}

function membershipLabel(c: BuildCircle, teamId: string) {
  if (c.members.includes(teamId)) return c.facilitator === teamId ? 'Facilitator' : 'Member team'
  const recent = [...c.requests].reverse().find((r) => r.teamId === teamId)
  if (recent?.status === 'pending') return recent.kind === 'application' ? 'Application pending' : 'Invited'
  if (recent?.status === 'declined') return recent.kind === 'application' ? 'Application declined' : 'Invitation declined'
  return c.joining === 'open' ? 'Open applications' : 'Invitation only'
}

export function CreateCirclePage() {
  const { state, me, dispatch } = useAppState()
  const notify = useToast()
  const navigate = useNavigate()
  const [form, set] = useState<CircleForm>(() => emptyCircle(me.timeZone, me.languages))
  const [languages, setLanguages] = useState(form.languages.join(', '))
  const [min, setMin] = useState<Experience>('rookie')
  const [max, setMax] = useState<Experience>('veteran')
  const [error, setError] = useState('')
  const update = <K extends keyof CircleForm>(k: K, value: CircleForm[K]) => set((f) => ({ ...f, [k]: value }))
  if (state.organizerActive) return <EmptyState title="Switch to a team to create a circle" action={<ButtonLink to={ROOT}>All circles</ButtonLink>} />
  return <div className="mx-auto max-w-4xl space-y-5">
    <BackLink to={ROOT}>All Build Circles</BackLink>
    <PageHeader eyebrow="Build Circles" title="Create a Build Circle" description="Set an easy-to-understand purpose and tell teams what taking part looks like." />
    <Panel title="Circle details"><VerifiedOnly><form className="space-y-4" onSubmit={(e) => {
      e.preventDefault()
      const values = commaList(languages)
      const range = Object.keys(EXPERIENCE) as Experience[]
      const experience = range.slice(range.indexOf(min), range.indexOf(max) + 1)
      if (!form.name.trim() || !form.purpose.trim() || !form.commitment.trim() || !form.topics.trim() || !values.length || !experience.length) return setError('Enter the circle details and choose an experience range in order.')
      const id = newId('circle')
      dispatch({ type: 'circleCreate', circle: { ...form, name: form.name.trim(), purpose: form.purpose.trim(), languages: values, experience, id, facilitator: me.id, at: timestamp(), agenda: DEFAULT_AGENDA, archived: false, members: [me.id], publicMembers: [], posts: [], requests: [], slots: [], entries: [] } })
      notify('Build Circle created')
      navigate(circleHref(id))
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Name" required value={form.name} maxLength={100} onChange={(e) => update('name', e.target.value)} />
        <SelectField label="Circle type" value={form.type} onChange={(e) => update('type', e.target.value as CircleType)}>{Object.entries(TYPES).map(([id, value]) => <option key={id} value={id}>{value}</option>)}</SelectField>
      </div>
      <TextArea label="Purpose" required value={form.purpose} maxLength={1200} onChange={(e) => update('purpose', e.target.value)} />
      <TextField label="Topics" required value={form.topics} maxLength={250} onChange={(e) => update('topics', e.target.value)} />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Languages" required value={languages} maxLength={200} hint="Separate languages with commas." onChange={(e) => setLanguages(e.target.value)} />
        <TextField label="Region or meetup area" optional placeholder="Leave blank for international" value={form.region} maxLength={150} onChange={(e) => update('region', e.target.value)} />
        <SelectField label="Format" value={form.format} onChange={(e) => update('format', e.target.value as CircleForm['format'])}><option value="remote">Remote</option><option value="in-person">In person</option></SelectField>
        <TextField label="Team capacity" required type="number" min={2} max={12} value={form.capacity || ''} onChange={(e) => update('capacity', Number(e.target.value))} />
        <SelectField label="From experience level" value={min} onChange={(e) => setMin(e.target.value as Experience)}>{Object.entries(EXPERIENCE).map(([id, value]) => <option key={id} value={id}>{value}</option>)}</SelectField>
        <SelectField label="Through experience level" value={max} onChange={(e) => setMax(e.target.value as Experience)}>{Object.entries(EXPERIENCE).map(([id, value]) => <option key={id} value={id}>{value}</option>)}</SelectField>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField label="Preferred recurring day" value={form.rhythm.day} onChange={(e) => update('rhythm', { ...form.rhythm, day: e.target.value as Day })}>{Object.entries(DAYS).map(([id, value]) => <option key={id} value={id}>{value}</option>)}</SelectField>
        <TextField label="Typical start time" required type="time" value={form.rhythm.time} onChange={(e) => update('rhythm', { ...form.rhythm, time: e.target.value })} />
        <SearchSelect label="Time zone" options={ZONES} value={form.rhythm.zone} onChange={(zone) => update('rhythm', { ...form.rhythm, zone })} />
      </div>
      <TextField label="Expected commitment" required value={form.commitment} maxLength={300} onChange={(e) => update('commitment', e.target.value)} hint="For example, one meeting every two weeks and one short written update." />
      <SelectField label="Joining process" value={form.joining} onChange={(e) => update('joining', e.target.value as CircleForm['joining'])}><option value="open">Open applications</option><option value="invite">Invitation only</option></SelectField>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2"><Button type="submit">Create circle</Button><ButtonLink to={ROOT} variant="ghost">Cancel</ButtonLink></div>
    </form></VerifiedOnly></Panel>
  </div>
}

export function CircleDetailPage() {
  const { id } = useParams()
  const { state, me } = useAppState()
  const circle = state.season.circles.find((c) => c.id === id)
  if (!circle || (circle.archived && !canSeeCircleWorkspace(circle, me.id) && !state.organizerActive)) return <EmptyState title="Circle unavailable" action={<ButtonLink to={ROOT}>All Build Circles</ButtonLink>} />
  return <CircleDetail key={circle.id} circle={circle} />
}

function CircleDetail({ circle }: { circle: BuildCircle }) {
  const { state, me, dispatch } = useAppState()
  const notify = useToast()
  const member = canSeeCircleWorkspace(circle, me.id) && !state.organizerActive
  const facilitator = circle.facilitator === me.id && !state.organizerActive
  const capacity = circle.capacity - circleSize(circle)
  const pending = circle.requests.find((r) => r.teamId === me.id && r.status === 'pending')
  const facilitatorBlocked = isBlockedBetween(state, me.id, circle.facilitator)
  const eligible = !circle.archived && !state.organizerActive
  const [invite, setInvite] = useState('')
  const [transfer, setTransfer] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [confirm, setConfirm] = useState<'leave' | 'archive' | 'transfer' | null>(null)
  const decide = (teamId: string, accept: boolean) => {
    dispatch({ type: 'circleDecide', id: circle.id, teamId, accept, at: timestamp() })
    notify(accept ? 'Circle membership accepted' : 'Circle request updated')
  }
  return <div className="mx-auto max-w-5xl space-y-5">
    <BackLink to={ROOT}>All Build Circles</BackLink>
    <PageHeader eyebrow={TYPES[circle.type]} title={circle.name} description={circle.purpose} />
    <div className="flex flex-wrap gap-2"><Tag>{circle.archived ? 'Archived' : membershipLabel(circle, me.id)}</Tag><Tag>{capacity} of {circle.capacity} spaces open</Tag><Tag>{circle.region || 'International'}</Tag></div>
    <Panel title="About the circle" actions={eligible && facilitator && <Button size="sm" variant="secondary" onClick={() => setSettingsOpen(true)}>Edit circle settings</Button>}>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Fact label="Topics">{circle.topics}</Fact><Fact label="Languages">{circle.languages.join(', ')}</Fact><Fact label="Experience range">{circle.experience.map((e) => EXPERIENCE[e]).join(', ')}</Fact>
        <Fact label="Typical meeting in your time zone">{typicalCircleTime(circle, me.timeZone, new Date())}</Fact><Fact label="Format">{circle.format === 'remote' ? 'Remote' : 'In person'}</Fact><Fact label="Commitment">{circle.commitment}</Fact>
        <Fact label="Last activity">{relativeTime(circle.at)}</Fact><Fact label="Public participants">{circle.publicMembers.map((id) => findTeam(state, id)?.name).join(', ') || 'No teams have opted to list participation.'}</Fact>
      </dl>
      {eligible && !member && <VerifiedOnly><div className="flex flex-wrap items-center gap-2">
        {pending?.kind === 'invitation' ? <><Button disabled={!capacity || facilitatorBlocked} onClick={() => decide(me.id, true)}>Accept invitation</Button><Button variant="secondary" onClick={() => decide(me.id, false)}>Decline invitation</Button></>
          : pending?.kind === 'application' ? <Button variant="secondary" onClick={() => decide(me.id, false)}>Withdraw application</Button>
            : circle.joining === 'open' && <Button disabled={!capacity || facilitatorBlocked} onClick={() => { dispatch({ type: 'circleApply', id: circle.id, at: timestamp() }); notify('Application sent', 'The facilitator team will accept or decline it.') }}>Request to join</Button>}
        {!capacity && <p className="text-sm text-muted">This circle is full.</p>}
      </div></VerifiedOnly>}
    </Panel>
    {circle.archived && <Notice>This circle is archived. Members can read its activity history.</Notice>}
    {eligible && facilitator && <Panel title="Membership and facilitation">
      {circle.requests.some((r) => r.status === 'pending') ? <ul className="space-y-2">{circle.requests.filter((r) => r.status === 'pending').map((r) =>
        <li key={r.teamId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sand p-3">
          <p><strong>{findTeam(state, r.teamId)?.name}</strong> · {r.kind === 'application' ? 'Applied to join' : 'Invitation pending'}</p>
          {r.kind === 'application' && <div className="flex gap-2"><Button size="sm" disabled={!capacity || isBlockedBetween(state, me.id, r.teamId)} onClick={() => decide(r.teamId, true)}>Accept application</Button><Button size="sm" variant="secondary" onClick={() => decide(r.teamId, false)}>Decline</Button></div>}
        </li>)}</ul> : <p className="text-sm text-muted">No pending applications or invitations.</p>}
      <div className="grid items-end gap-2 sm:grid-cols-[1fr_auto]">
        <SelectField label="Team to invite" value={invite} onChange={(e) => setInvite(e.target.value)}><option value="">Choose a team</option>{state.teams.filter((t) => !circle.members.includes(t.id) && !circle.requests.some((r) => r.teamId === t.id && r.status === 'pending') && !isBlockedBetween(state, me.id, t.id)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</SelectField>
        <Button variant="secondary" disabled={!invite || !capacity} onClick={() => { dispatch({ type: 'circleInvite', id: circle.id, teamId: invite, at: timestamp() }); setInvite(''); notify('Circle invitation created') }}>Invite team</Button>
        <SelectField label="Next facilitator" value={transfer} onChange={(e) => setTransfer(e.target.value)}><option value="">Choose a member team</option>{circle.members.filter((id) => id !== me.id).map((id) => <option key={id} value={id}>{findTeam(state, id)?.name}</option>)}</SelectField>
        <Button variant="secondary" disabled={!transfer} onClick={() => setConfirm('transfer')}>Transfer facilitation</Button>
      </div>
    </Panel>}
    {member && <CircleWorkspace circle={circle} />}
    {member && !facilitator && eligible && <Button variant="danger" onClick={() => setConfirm('leave')}>Leave circle</Button>}
    {!circle.archived && (facilitator || state.organizerActive) && <Button variant="danger" onClick={() => setConfirm('archive')}>Archive circle</Button>}
    <Modal title="Edit circle settings" open={settingsOpen} onClose={() => setSettingsOpen(false)} size="lg">
      {settingsOpen && <CircleSettingsForm circle={circle} onDone={() => setSettingsOpen(false)} />}
    </Modal>
    <Modal title={confirm === 'transfer' ? 'Transfer facilitation?' : confirm === 'leave' ? 'Leave this circle?' : 'Archive this circle?'} open={Boolean(confirm)} onClose={() => setConfirm(null)} footer={<>
      <Button variant="ghost" onClick={() => setConfirm(null)}>Go back</Button><Button onClick={() => {
        const at = timestamp()
        if (confirm === 'transfer') dispatch({ type: 'circleTransfer', id: circle.id, teamId: transfer, at })
        if (confirm === 'leave') dispatch({ type: 'circleLeave', id: circle.id, at })
        if (confirm === 'archive') dispatch({ type: 'circleArchive', id: circle.id, at })
        notify(confirm === 'transfer' ? 'Facilitation transferred' : confirm === 'leave' ? 'Circle left' : 'Circle archived')
        setConfirm(null)
      }}>{confirm === 'transfer' ? 'Transfer' : confirm === 'leave' ? 'Leave circle' : 'Archive circle'}</Button>
    </>}>
      <p className="text-sm text-muted">{confirm === 'transfer' ? `${findTeam(state, transfer)?.name} will manage applications, invitations and meeting confirmations.` : confirm === 'leave' ? 'Access to the member workspace ends when your team leaves.' : 'Future proposals and meetings will be cancelled. Member teams keep access to past records.'}</p>
    </Modal>
  </div>
}

function CircleSettingsForm({ circle, onDone }: { circle: BuildCircle; onDone: () => void }) {
  const { dispatch } = useAppState()
  const notify = useToast()
  const [settings, set] = useState({ purpose: circle.purpose, topics: circle.topics, commitment: circle.commitment, capacity: circle.capacity, joining: circle.joining, rhythm: circle.rhythm })
  const update = <K extends keyof typeof settings>(key: K, value: (typeof settings)[K]) => set((current) => ({ ...current, [key]: value }))
  const valid = Boolean(settings.purpose.trim() && settings.topics.trim() && settings.commitment.trim())
  return <form className="space-y-4" onSubmit={(e) => {
    e.preventDefault()
    if (!valid) return
    dispatch({ type: 'circleEdit', id: circle.id, settings, at: timestamp() })
    notify('Circle settings updated')
    onDone()
  }}>
    <TextArea required label="Purpose" value={settings.purpose} maxLength={1200} onChange={(e) => update('purpose', e.target.value)} />
    <TextField required label="Topics" value={settings.topics} maxLength={250} onChange={(e) => update('topics', e.target.value)} />
    <TextField required label="Expected commitment" value={settings.commitment} maxLength={300} onChange={(e) => update('commitment', e.target.value)} />
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField required label="Team capacity" type="number" min={Math.max(2, circleSize(circle))} max={12} value={settings.capacity || ''} onChange={(e) => update('capacity', Number(e.target.value))} />
      <SelectField label="Joining process" value={settings.joining} onChange={(e) => update('joining', e.target.value as CircleForm['joining'])}><option value="open">Open applications</option><option value="invite">Invitation only</option></SelectField>
      <SelectField label="Preferred recurring day" value={settings.rhythm.day} onChange={(e) => update('rhythm', { ...settings.rhythm, day: e.target.value as Day })}>{Object.entries(DAYS).map(([id, value]) => <option key={id} value={id}>{value}</option>)}</SelectField>
      <TextField required label="Typical start time" type="time" value={settings.rhythm.time} onChange={(e) => update('rhythm', { ...settings.rhythm, time: e.target.value })} />
    </div>
    <SearchSelect label="Time zone" options={ZONES} value={settings.rhythm.zone} onChange={(zone) => update('rhythm', { ...settings.rhythm, zone })} />
    <Button type="submit" disabled={!valid}>Save circle settings</Button>
  </form>
}
