import { named } from '../components/layout/RouteBits'
import { Link, useSearchParams } from 'react-router-dom'
import { MEMBER_ROLES, CAPACITY_OPTIONS, labelOf } from '../data/options'
import { ChipGroup } from '../components/ui/Chips'
import { Button, ButtonLink } from '../components/ui/Button'
import { Checkbox } from '../components/ui/Field'
import { Icon } from '../components/ui/Icon'
import { Card, Notice, PageHeader } from '../components/ui/Layout'
import { Panel, Tabs } from '../components/ui/Tabs'
import { Tag } from '../components/ui/Chips'
import { useToast } from '../components/ui/Toast'
import { relativeTime } from '../lib/time'
import { useAppState } from '../state/AppState'
import { membersOf } from '../state/selectors'

type Tab = 'members' | 'availability' | 'review' | 'privacy' | 'account'

const LiveMembers = named(() => import('../live/components/LiveTeamAdmin'), 'LiveMembers')
const AccountPanel = named(() => import('../live/components/LiveTeamAdmin'), 'AccountPanel')

function Availability() {
  const { me, dispatch } = useAppState()
  const notify = useToast()
  const stamp = (iso?: string) => (iso ? `${relativeTime(iso)} (${iso.slice(0, 10)})` : 'never')
  const set = (patch: Partial<typeof me>, message: string) => { dispatch({ type: 'updateTeam', team: { ...me, ...patch, capacityUpdatedAt: new Date().toISOString() } }); notify(message) }
  return (
    <div className="max-w-3xl space-y-6">
      <Card className="p-5">
        <h2 className="mb-1 text-lg font-medium">Mentoring capacity</h2>
        <p className="mb-4 text-sm text-muted">Ongoing mentorship and one-time help are separate. A team that cannot take a season-long mentee may still answer a question.</p>
        <div className="space-y-5">
          <ChipGroup label="Ongoing mentoring spots" options={CAPACITY_OPTIONS} value={[String(me.capacity)]} single size="sm" onChange={([v]) => set({ capacity: Number(v) }, 'Capacity updated')} />
          <Checkbox checked={me.oneTimeHelp} onChange={(v) => set({ oneTimeHelp: v }, v ? 'Open to one-time questions' : 'No longer taking one-time questions')} label="Open to one-time questions" description="Independent of ongoing capacity." />
          <Checkbox checked={me.mentoringPaused} onChange={(v) => set({ mentoringPaused: v }, v ? 'Ongoing mentoring paused' : 'Ongoing mentoring resumed')} label="Pause ongoing mentoring" description="Teams see that new ongoing mentoring is paused. Existing connections and one-time help are unaffected." />
          <Checkbox checked={me.acceptingRequests} onChange={(v) => set({ acceptingRequests: v }, v ? 'Accepting requests' : 'Not accepting any requests')} label="Accept requests at all" description="Switch off to stop every new request, including one-time questions." />
        </div>
      </Card>
      <Card className="p-5">
        <h2 className="mb-3 text-lg font-medium">Freshness</h2>
        <dl className="space-y-1.5 text-sm"><div className="flex justify-between gap-3"><dt className="text-muted">Availability last confirmed</dt><dd className="font-medium">{stamp(me.availabilityConfirmedAt)}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Capacity last updated</dt><dd className="font-medium">{stamp(me.capacityUpdatedAt)}</dd></div><div className="flex justify-between gap-3"><dt className="text-muted">Last active</dt><dd className="font-medium">{stamp(me.lastActiveAt)}</dd></div></dl>
        <div className="mt-4 flex flex-wrap gap-2"><Button onClick={() => { dispatch({ type: 'confirmAvailability', teamId: me.id, at: new Date().toISOString() }); notify('Availability confirmed', 'Other teams now see it as freshly confirmed.') }}><Icon name="check" /> Confirm availability is still correct</Button><ButtonLink to="/preferences?tab=team#help" variant="secondary">Edit availability windows</ButtonLink></div>
        <p className="mt-2 text-[13px] text-muted">Other teams see when you last confirmed. Stale availability is flagged on your profile, never hidden.</p>
      </Card>
    </div>
  )
}

function Review() {
  const { me, state, dispatch } = useAppState()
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
        <h2 className="mb-1 text-lg font-medium">Annual profile and availability review</h2>
        <p className="mb-4 text-sm text-muted">Do this at the start of each season, or when leadership changes, so recommendations stay accurate. The workspace has {members.filter((m) => m.status === 'active').length} active {members.filter((m) => m.status === 'active').length === 1 ? 'member' : 'members'}.</p>
        <ol className="space-y-2">{steps.map((s, i) => <li key={s.label} className="flex items-center gap-3 rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm"><span className="grid size-6 place-items-center rounded-full bg-sand text-xs font-medium">{i + 1}</span><span className="flex-1">{s.label}</span><Link to={s.to} className="font-medium link">Open</Link></li>)}</ol>
        <Button className="mt-5" onClick={() => { dispatch({ type: 'completeAnnualReview', teamId: me.id, at: new Date().toISOString() }); notify('Annual review completed', 'Availability and capacity are now marked as freshly confirmed.') }}><Icon name="check" /> Complete the review</Button>
        <p className="mt-2 text-[13px] text-muted">Last confirmed {me.availabilityConfirmedAt ? relativeTime(me.availabilityConfirmedAt) : 'never'}.</p>
      </Card>
      <Notice icon="info">Team owner handover: transfer ownership under Members. Roles: {MEMBER_ROLES.map((r) => labelOf(MEMBER_ROLES, r.id)).join(', ')}.</Notice>
    </div>
  )
}

const VISIBILITY: readonly { readonly level: string; readonly tone: 'ok' | 'accent' | 'warn'; readonly items: readonly string[]; readonly note: string }[] = [
  { level: 'Public', tone: 'ok', items: ['Team profiles (city-level location only)', 'Help Board questions and replies', 'Approved public events and external listings', 'Resources and solved summaries a team chose to publish'], note: 'Visible to everyone using the platform. Check what you post: code, links and logs are public.' },
  { level: 'Between connected teams', tone: 'accent', items: ['Messages and attachments', 'Meeting details and links', 'Shared goals and agreed actions', 'Progress notes and check-ins'], note: 'Only the two teams in a connection or conversation. Organizers see a report only if someone files one.' },
  { level: 'Team only', tone: 'warn', items: ['Internal notes and private actions', 'The private team contact address', 'Workspace members, roles and administration', 'Notification and display preferences'], note: 'Never shown to other teams.' },
]

function Privacy() {
  return (
    <div className="max-w-3xl space-y-4">
      <Notice icon="lock">TeamBridge never publishes personal student contacts, precise home locations or private conversations by default. {'Moderators see a message only if someone reports it.'}</Notice>
      {VISIBILITY.map((v) => (
        <Card key={v.level} className="p-5">
          <h2 className="mb-2 flex items-center gap-2 text-lg font-medium">{v.level} <Tag tone={v.tone}>{v.level === 'Public' ? 'Anyone' : v.level === 'Team only' ? 'Your team' : 'Two teams'}</Tag></h2>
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
  const tab: Tab = raw === 'availability' || raw === 'review' || raw === 'privacy' || raw === 'account' ? raw : 'members'
  const tabs = [{ id: 'members', label: 'Members & roles' }, { id: 'availability', label: 'Availability & capacity' }, { id: 'review', label: 'Annual review' }, { id: 'privacy', label: 'Who sees what' }, { id: 'account', label: 'Your account' }] as { id: Tab; label: string }[]
  const members = <LiveMembers />
  return (
    <div>
      <PageHeader eyebrow="Team workspace" title="Members, capacity and handover" description={'Members, availability and your account. Messages and records belong to the team, and every member signs in with their own account.'} />
      <div className="mt-6">
        <Tabs label="Workspace settings" tabs={tabs} value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })} idPrefix="settings" />
        <Panel idPrefix="settings" id={tab}>{tab === 'members' ? members : tab === 'availability' ? <Availability /> : tab === 'privacy' ? <Privacy /> : tab === 'account' ? <AccountPanel /> : <Review />}</Panel>
      </div>
    </div>
  )
}
