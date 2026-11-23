import { named } from '../components/layout/RouteBits'
import { IS_LIVE, copy } from '../live/mode'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MEMBER_ROLES, CAPACITY_OPTIONS, labelOf } from '../data/options'
import { ChipGroup } from '../components/ui/Chips'
import { Button, ButtonLink } from '../components/ui/Button'
import { Checkbox, SelectField, TextField } from '../components/ui/Field'
import { Icon } from '../components/ui/Icon'
import { Card, Notice, PageHeader } from '../components/ui/Layout'
import { Modal } from '../components/ui/Modal'
import { Panel, Tabs } from '../components/ui/Tabs'
import { Tag } from '../components/ui/Chips'
import { useToast } from '../components/ui/Toast'
import { newId } from '../lib/id'
import { relativeTime } from '../lib/time'
import type { FieldErrors } from '../lib/validation'
import { inviteSchema, validate } from '../lib/validation'
import { useDemo } from '../state/DemoProvider'
import { membersOf } from '../state/selectors'
import type { MemberRole } from '../types'

type Tab = 'members' | 'availability' | 'review' | 'privacy' | 'account'

const LiveMembers = named(() => import('../live/components/LiveTeamAdmin'), 'LiveMembers')
const AccountPanel = named(() => import('../live/components/LiveTeamAdmin'), 'AccountPanel')

function Members() {
  const { state, me, dispatch } = useDemo()
  const notify = useToast()
  const members = membersOf(state, me.id)
  const [form, setForm] = useState<{ displayName: string; role: Exclude<MemberRole, 'owner'> }>({ displayName: '', role: 'member' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [transferTo, setTransferTo] = useState<string | null>(null)
  const owner = members.find((m) => m.role === 'owner')
  const target = members.find((m) => m.id === transferTo)

  const invite = () => {
    const r = validate(inviteSchema, form)
    if (!r.ok) return setErrors(r.errors)
    if (members.some((m) => m.displayName.toLowerCase() === r.data.displayName.toLowerCase())) return setErrors({ displayName: 'Someone with this name is already in the workspace.' })
    dispatch({ type: 'inviteMember', member: { id: newId('mem'), teamId: me.id, displayName: r.data.displayName, role: r.data.role, status: 'invited', addedAt: new Date().toISOString() } })
    setForm({ displayName: '', role: 'member' })
    notify('Fictional member invited (demo)', 'No invitation, email or account was created.')
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Notice icon="shield" tone="accent"><strong>Prototype demonstration, not production security.</strong> These controls show how a team workspace could hand over between students and coaches. There is no authentication, no real invitation and no enforcement. A real pilot would give each person an individual account that belongs to a team workspace.</Notice>
      <Card className="p-5">
        <h2 className="mb-3 text-lg font-semibold">Workspace members</h2>
        <ul className="divide-y divide-line">
          {members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="grid size-9 place-items-center rounded-lg bg-sand text-ink-soft"><Icon name="user" className="size-4.5" /></span>
              <div className="min-w-0 flex-1"><p className="font-medium">{m.displayName}</p><p className="text-[12.5px] text-muted">Added {relativeTime(m.addedAt)}</p></div>
              {m.status === 'invited' && <Tag tone="warn">Invited (demo)</Tag>}
              {m.role === 'owner' ? <Tag tone="accent">Team owner</Tag> : (
                <>
                  <label className="sr-only" htmlFor={`role-${m.id}`}>Role for {m.displayName}</label>
                  <select id={`role-${m.id}`} value={m.role} onChange={(e) => dispatch({ type: 'changeRole', memberId: m.id, role: e.target.value as Exclude<MemberRole, 'owner'> })} className="h-9 rounded-lg border border-line-strong bg-card px-2 text-sm">
                    {MEMBER_ROLES.filter((r) => r.id !== 'owner').map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                  </select>
                  {m.status === 'invited' && <Button size="sm" variant="secondary" onClick={() => dispatch({ type: 'activateMember', memberId: m.id })}>Simulate: accepts</Button>}
                  {m.status === 'active' && <Button size="sm" variant="secondary" onClick={() => setTransferTo(m.id)}>Make owner</Button>}
                  <Button size="sm" variant="ghost" onClick={() => { dispatch({ type: 'removeMember', memberId: m.id }); notify('Member removed (demo)') }} aria-label={`Remove ${m.displayName}`}><Icon name="trash" /> Remove</Button>
                </>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[12.5px] text-muted">Roles: {MEMBER_ROLES.map((r) => `${r.label} (${r.hint?.toLowerCase().replace(/\.$/, '')})`).join('; ')}.</p>
      </Card>
      <Card className="p-5">
        <h2 className="mb-3 text-lg font-semibold">Invite a fictional member</h2>
        <div className="grid gap-4 sm:grid-cols-[1fr_14rem_auto] sm:items-end">
          <TextField label="Name or label" value={form.displayName} onChange={(e) => { setForm({ ...form, displayName: e.target.value }); setErrors({}) }} error={errors.displayName} placeholder="e.g. New student A" hint="Use a role label or nickname, not a real student name." />
          <SelectField label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as typeof form.role })}>{MEMBER_ROLES.filter((r) => r.id !== 'owner').map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</SelectField>
          <Button onClick={invite} className="mb-0.5"><Icon name="plus" /> Invite</Button>
        </div>
        <p className="mt-2 text-[12.5px] text-muted">No email address is collected. Nothing is sent.</p>
      </Card>
      <Modal open={Boolean(target)} onClose={() => setTransferTo(null)} title="Transfer ownership?" description={`${target?.displayName ?? ''} becomes the team owner. ${owner?.displayName ?? 'The current owner'} becomes a coach.`} footer={<><Button variant="secondary" onClick={() => setTransferTo(null)}>Cancel</Button><Button onClick={() => { if (target) dispatch({ type: 'transferOwnership', teamId: me.id, toMemberId: target.id }); setTransferTo(null); notify('Ownership transferred (demo)') }}>Transfer ownership</Button></>}>
        <p className="text-sm text-ink-soft">Use this at the end of a season, or when the lead student graduates. In a real pilot the new owner would confirm from their own account.</p>
      </Modal>
    </div>
  )
}

function Availability() {
  const { me, dispatch } = useDemo()
  const notify = useToast()
  const stamp = (iso?: string) => (iso ? `${relativeTime(iso)} (${iso.slice(0, 10)})` : 'never')
  const set = (patch: Partial<typeof me>, message: string) => { dispatch({ type: 'updateTeam', team: { ...me, ...patch, capacityUpdatedAt: new Date().toISOString() } }); notify(message) }
  return (
    <div className="max-w-3xl space-y-6">
      <Card className="p-5">
        <h2 className="mb-1 text-lg font-semibold">Mentoring capacity</h2>
        <p className="mb-4 text-sm text-muted">Ongoing mentorship and one-time help are separate. A team that cannot take a season-long mentee may still answer a question.</p>
        <div className="space-y-5">
          <ChipGroup label="Ongoing mentoring spots" options={CAPACITY_OPTIONS} value={[String(me.capacity)]} single size="sm" onChange={([v]) => set({ capacity: Number(v) }, 'Capacity updated')} />
          <Checkbox checked={me.oneTimeHelp} onChange={(v) => set({ oneTimeHelp: v }, v ? 'Open to one-time questions' : 'No longer taking one-time questions')} label="Open to one-time questions" description="Independent of ongoing capacity." />
          <Checkbox checked={me.mentoringPaused} onChange={(v) => set({ mentoringPaused: v }, v ? 'Ongoing mentoring paused' : 'Ongoing mentoring resumed')} label="Pause ongoing mentoring" description="Teams see that new ongoing mentoring is paused. Existing connections and one-time help are unaffected." />
          <Checkbox checked={me.acceptingRequests} onChange={(v) => set({ acceptingRequests: v }, v ? 'Accepting requests' : 'Not accepting any requests')} label="Accept requests at all" description="Switch off to stop every new request, including one-time questions." />
        </div>
      </Card>
      <Card className="p-5">
        <h2 className="mb-3 text-lg font-semibold">Freshness</h2>
        <dl className="space-y-1.5 text-sm"><div className="flex justify-between gap-3"><dt className="text-muted">Availability last confirmed</dt><dd className="font-medium">{stamp(me.availabilityConfirmedAt)}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Capacity last updated</dt><dd className="font-medium">{stamp(me.capacityUpdatedAt)}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Last active</dt><dd className="font-medium">{stamp(me.lastActiveAt)}</dd></div></dl>
        <div className="mt-4 flex flex-wrap gap-2"><Button onClick={() => { dispatch({ type: 'confirmAvailability', teamId: me.id, at: new Date().toISOString() }); notify('Availability confirmed', 'Other teams now see it as freshly confirmed.') }}><Icon name="check" /> Confirm availability is still correct</Button><ButtonLink to="/preferences?tab=team#help" variant="secondary">Edit availability windows</ButtonLink></div>
        <p className="mt-2 text-[12.5px] text-muted">Other teams see when you last confirmed. Stale availability is flagged on your profile, never hidden.</p>
      </Card>
    </div>
  )
}

function Review() {
  const { me, state, dispatch } = useDemo()
  const notify = useToast()
  const members = membersOf(state, me.id)
  const steps = [
    { label: 'Check your team profile and skills', to: '/preferences?tab=team' },
    { label: 'Review availability windows and exceptions', to: '/preferences?tab=team#help' },
    { label: 'Review who is in the workspace', to: '/settings?tab=members' },
    { label: 'Confirm the private team contact address', to: '/preferences?tab=team#contact' },
  ]
  return (
    <div className="max-w-3xl space-y-6">
      <Card className="p-5">
        <h2 className="mb-1 text-lg font-semibold">Annual profile and availability review</h2>
        <p className="mb-4 text-sm text-muted">Do this at the start of each season, or when leadership changes, so recommendations stay accurate. The workspace has {members.filter((m) => m.status === 'active').length} active {members.filter((m) => m.status === 'active').length === 1 ? 'member' : 'members'}.</p>
        <ol className="space-y-2">{steps.map((s, i) => <li key={s.label} className="flex items-center gap-3 rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm"><span className="grid size-6 place-items-center rounded-full bg-sand text-[12px] font-semibold">{i + 1}</span><span className="flex-1">{s.label}</span><Link to={s.to} className="font-medium text-accent hover:underline">Open</Link></li>)}</ol>
        <Button className="mt-5" onClick={() => { dispatch({ type: 'completeAnnualReview', teamId: me.id, at: new Date().toISOString() }); notify('Annual review completed', 'Availability and capacity are now marked as freshly confirmed.') }}><Icon name="check" /> Complete the review</Button>
        <p className="mt-2 text-[12.5px] text-muted">Last confirmed {me.availabilityConfirmedAt ? relativeTime(me.availabilityConfirmedAt) : 'never'}.</p>
      </Card>
      <Notice icon="info">Team owner handover: transfer ownership under Members. Roles in this prototype: {MEMBER_ROLES.map((r) => labelOf(MEMBER_ROLES, r.id)).join(', ')}.</Notice>
    </div>
  )
}

const VISIBILITY: readonly { readonly level: string; readonly tone: 'ok' | 'accent' | 'warn'; readonly items: readonly string[]; readonly note: string }[] = [
  { level: 'Public', tone: 'ok', items: ['Team profiles (city-level location only)', 'Help Board questions and replies', 'Approved public events and external listings', 'Resources and solved summaries a team chose to publish'], note: 'Visible to everyone using the platform. Check what you post: code, links and logs are public.' },
  { level: 'Between connected teams', tone: 'accent', items: ['Messages and attachments', 'Meeting details and links', 'Shared goals and agreed actions', 'Progress notes and check-ins'], note: 'Only the two teams in a connection or conversation. Organizers see a report only if someone files one.' },
  { level: 'Team only', tone: 'warn', items: ['Internal notes and private actions', 'The private team contact address', 'Workspace members, roles and administration', 'Digest settings and notification preferences'], note: 'Never shown to other teams.' },
]

function Privacy() {
  return (
    <div className="max-w-3xl space-y-4">
      <Notice icon="lock">TeamBridge never publishes personal student contacts, precise home locations or private conversations by default. {copy('This prototype stores everything in your browser only.', 'Moderators see a message only if someone reports it.')}</Notice>
      {VISIBILITY.map((v) => (
        <Card key={v.level} className="p-5">
          <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold">{v.level} <Tag tone={v.tone}>{v.level === 'Public' ? 'Anyone' : v.level === 'Team only' ? 'Your team' : 'Two teams'}</Tag></h2>
          <ul className="list-inside list-disc space-y-1 text-sm text-ink-soft">{v.items.map((i) => <li key={i}>{i}</li>)}</ul>
          <p className="mt-2 text-[13px] text-muted">{v.note}</p>
        </Card>
      ))}
      <p className="text-[13px] text-muted">The form you are filling in always says which of these applies before you post.</p>
    </div>
  )
}

export function SettingsPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: Tab = raw === 'availability' || raw === 'review' || raw === 'privacy' || (IS_LIVE && raw === 'account') ? raw : 'members'
  const tabs = [{ id: 'members', label: 'Members & roles' }, { id: 'availability', label: 'Availability & capacity' }, { id: 'review', label: 'Annual review' }, { id: 'privacy', label: 'Who sees what' }, ...(IS_LIVE ? [{ id: 'account', label: 'Your account' }] : [])] as { id: Tab; label: string }[]
  const members = IS_LIVE ? <LiveMembers /> : <Members />
  return (
    <div>
      <PageHeader eyebrow="Team workspace" title="Members, capacity and handover" description={copy('Lightweight, simulated workspace controls. Messages and records belong to the team workspace, not to a shared password.', 'Members, availability and your account. Messages and records belong to the team, and every member signs in with their own account.')} />
      <div className="mt-6">
        <Tabs label="Workspace settings" tabs={tabs} value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })} idPrefix="settings" />
        <Panel idPrefix="settings" id={tab}>{tab === 'members' ? members : tab === 'availability' ? <Availability /> : tab === 'privacy' ? <Privacy /> : tab === 'account' ? <AccountPanel /> : <Review />}</Panel>
      </div>
    </div>
  )
}
