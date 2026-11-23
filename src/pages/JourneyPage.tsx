import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { NewHelpRequestModal } from '../components/help/NewHelpRequestModal'
import { JourneySetup, MilestoneEditor } from '../components/season/JourneyForms'
import { timestamp } from '../components/season/formValues'
import { BackLink, ExternalLink, Fact, Panel } from '../components/season/Shared'
import { ConnectionRequestModal } from '../components/teams/ConnectionRequestModal'
import { Button, ButtonLink } from '../components/ui/Button'
import { Tag } from '../components/ui/Chips'
import { SelectField, TextArea } from '../components/ui/Field'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { Modal } from '../components/ui/Modal'
import { useToast } from '../components/ui/Toast'
import { emptyJourney } from '../data/season'
import { CATEGORY_SKILLS } from '../data/options'
import { formatInZone } from '../lib/time'
import { useDemo } from '../state/DemoProvider'
import { journeyHref, journeyProgress, relevantTeams, REVIEW_SKILLS } from '../state/season/selectors'
import { canRequest, membersOf, openConnectionBetween } from '../state/selectors'
import type { Journey, Milestone, MilestoneStatus, ReviewCategory } from '../state/season/types'
import type { HelpCategory, SkillId } from '../types'

const STATUS: Record<MilestoneStatus, string> = { 'not-started': 'Not started', 'in-progress': 'In progress', blocked: 'Blocked', completed: 'Completed', skipped: 'Skipped · not relevant' }

export function JourneyPage() {
  const { state, me, dispatch } = useDemo()
  const notify = useToast()
  const [mode, setMode] = useState<'starter' | 'custom'>(me.experience === 'rookie' ? 'starter' : 'custom')
  const journey = state.season.journeys.find((j) => j.teamId === me.id)
  const save = (j: Journey) => dispatch({ type: 'journeySave', journey: j })
  if (state.organizerActive) return <EmptyState title="Switch to a demo team to open its journey" action={<ButtonLink to="/learn">Back to Learn</ButtonLink>} />
  if (!journey) return <div className="mx-auto max-w-4xl space-y-5">
    <BackLink to="/learn">Learn</BackLink>
    <PageHeader eyebrow="Learn" title={me.experience === 'rookie' ? 'Rookie Journey Companion' : 'Team Journey'} description="Choose the milestones and dates that suit your team’s season." />
    <Notice>This planning aid tracks your team’s chosen milestones. Competition readiness and awards depend on official competition processes.</Notice>
    <Panel title="Start your journey">
      <SelectField label="Starting checklist" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}><option value="starter">Use editable FTC starter milestones</option><option value="custom">Start with my own milestones</option></SelectField>
      <JourneySetup journey={emptyJourney(me.id, mode === 'starter')} team={me} onSave={(form) => {
        save({ ...form, milestones: emptyJourney(me.id, mode === 'starter').milestones })
        notify('Journey started')
      }} />
    </Panel>
  </div>
  return <JourneyWorkspace journey={journey} save={save} />
}

function JourneyWorkspace({ journey, save }: { journey: Journey; save: (j: Journey) => void }) {
  const { me, state } = useDemo()
  const notify = useToast()
  const location = useLocation()
  const navigate = useNavigate()
  const [setup, setSetup] = useState(false)
  const [editing, setEditing] = useState<Milestone | 'new' | null>(null)
  const [selectedId, setSelectedId] = useState(journey.focus || journey.milestones[0]?.id)
  const hash = location.hash.slice(1)
  const selected = journey.milestones.find((m) => m.id === (hash || selectedId)) ?? journey.milestones[0]
  const current = journey.milestones.find((m) => m.id === journey.focus)
  const progress = journeyProgress(journey)
  const blockers = journey.milestones.filter((m) => m.status === 'blocked')
  const skills = current?.skills ?? selected?.skills ?? me.needs
  const sessions = state.events.filter((e) => e.status === 'approved' && Date.parse(e.startsAt) > Date.now() && e.skill && skills.includes(e.skill)
    && (me.experience !== 'rookie' || e.difficulty === 'beginner')).sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const select = (id: string) => {
    setSelectedId(id)
    navigate(journeyHref(id), { replace: true, preventScrollReset: true })
  }
  const focus = (m: Milestone) => {
    if (m.status === 'skipped' || m.status === 'completed') return
    save({ ...journey, focus: m.id, goal: m.title, milestones: journey.milestones.map((x) => x.id === m.id && x.status === 'not-started' ? { ...x, status: 'in-progress', updatedAt: timestamp() } : x) })
    select(m.id)
    notify('Current goal updated')
  }
  const update = (m: Milestone) => {
    const exists = journey.milestones.some((x) => x.id === m.id)
    const updated = { ...m, updatedAt: timestamp() }
    const milestones = exists ? journey.milestones.map((x) => x.id === m.id ? updated : x) : [...journey.milestones, updated]
    const finished = journey.focus === m.id && (m.status === 'completed' || m.status === 'skipped')
    save({ ...journey, milestones, focus: finished ? '' : journey.focus, goal: finished ? '' : journey.focus === m.id ? m.title : journey.goal })
  }
  useEffect(() => {
    if (hash && selected && document.getElementById(selected.id)) {
      document.getElementById(selected.id)?.scrollIntoView({ block: 'nearest' })
    }
  }, [hash, selected])
  return <div className="space-y-5">
    <BackLink to="/learn">Learn</BackLink>
    <PageHeader eyebrow="Learn" title={me.experience === 'rookie' ? 'Rookie Journey Companion' : 'Team Journey'} description={`A flexible season plan for ${me.name}. Work through milestones in the order that fits your team.`}
      actions={<><Button variant="secondary" onClick={() => setSetup(true)}>Edit journey plan</Button><Button onClick={() => setEditing('new')}>Add custom milestone</Button></>} />
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Current plan">
        <dl className="grid gap-3 sm:grid-cols-2">
          <Fact label="Current goal">{current?.title || journey.goal || 'Choose a goal from your milestones.'}</Fact>
          <Fact label="Blocker">{journey.blocker || (blockers.length ? `${blockers.length} blocked ${blockers.length === 1 ? 'milestone' : 'milestones'}` : 'None recorded')}</Fact>
          <Fact label="What we’ve achieved">{journey.achieved}</Fact><Fact label="Competition date">{journey.eventDate}</Fact>
        </dl>
        <p className="text-sm text-muted">{progress.completed} of {progress.selected} milestones completed on your selected checklist.</p>
        <p className="text-sm text-muted">This checklist is a team planning aid.</p>
      </Panel>
      <Panel title="Next actions and upcoming workshops">
        <p className="text-sm text-ink-soft">{current?.tasks[0] || 'Choose your next milestone, then use its suggested tasks to plan your work.'}</p>
        {blockers.length > 0 && <ul className="space-y-1">{blockers.map((m) => <li key={m.id}><button type="button" className="text-left text-sm font-medium text-accent hover:underline" onClick={() => select(m.id)}>Blocked · {m.title}</button></li>)}</ul>}
        <EventLinks events={sessions.slice(0, 3)} zone={me.timeZone} />
      </Panel>
    </div>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(16rem,1fr)_2fr]">
      <Panel title="Milestones">
        {!journey.milestones.length && <p className="text-sm text-muted">Add a custom milestone to start your checklist.</p>}
        <ol className="space-y-2">{journey.milestones.map((m, index) => <li key={m.id} className={`rounded-lg border p-2.5 ${selected?.id === m.id ? 'border-accent-line bg-accent-soft' : 'border-line'}`}>
          <button type="button" aria-current={selected?.id === m.id ? 'true' : undefined} className="w-full text-left text-sm font-semibold" onClick={() => select(m.id)}>{m.title}</button>
          <div className="flex flex-wrap items-center justify-between gap-x-1">
            <span className="text-xs text-muted">{STATUS[m.status]}{journey.focus === m.id ? ' · current goal' : ''}</span>
            <div>{([-1, 1] as const).map((delta) => <Button key={delta} size="sm" variant="ghost" className="px-2" aria-label={`Move ${m.title} ${delta < 0 ? 'up' : 'down'}`} disabled={index + delta < 0 || index + delta >= journey.milestones.length} onClick={() => {
              const milestones = [...journey.milestones]
              const next = index + delta
              milestones[index] = milestones[next]
              milestones[next] = m
              save({ ...journey, milestones })
            }}>{delta < 0 ? '↑' : '↓'}</Button>)}</div>
          </div>
        </li>)}</ol>
      </Panel>
      {selected && <div id={selected.id} className="min-w-0 scroll-mt-24"><MilestonePanel key={selected.id} milestone={selected} current={journey.focus === selected.id} focus={() => focus(selected)} update={update} onEdit={() => setEditing(selected)} /></div>}
    </div>
    <Modal open={setup} onClose={() => setSetup(false)} title="Update your journey plan" size="lg">
      {setup && <JourneySetup journey={journey} team={me} onSave={(j) => { save(j); setSetup(false); notify('Journey plan updated') }} />}
    </Modal>
    <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add custom milestone' : 'Edit milestone'} size="lg">
      {editing && <MilestoneEditor milestone={editing === 'new' ? undefined : editing} members={membersOf(state, me.id).map((m) => ({ id: m.id, name: m.displayName }))} onSave={(m) => {
        update(m); select(m.id); setEditing(null); notify('Milestone saved')
      }} />}
    </Modal>
  </div>
}

function EventLinks({ events, zone }: { events: readonly { id: string; topic: string; startsAt: string; difficulty: string }[]; zone: string }) {
  return events.length ? <ul className="space-y-2">{events.map((e) => <li key={e.id} className="text-sm"><Link className="font-medium text-accent hover:underline" to={`/events/${e.id}`}>{e.topic}</Link><p className="text-muted">{formatInZone(e.startsAt, zone)} · {e.difficulty}</p></li>)}</ul>
    : <p className="text-sm text-muted">No upcoming workshops in the demo match these milestone skills.</p>
}

function MilestonePanel({ milestone: m, current, focus, update, onEdit }: { milestone: Milestone; current: boolean; focus: () => void; update: (m: Milestone) => void; onEdit: () => void }) {
  const { state, me } = useDemo()
  const notify = useToast()
  const [pending, setPending] = useState<{ id: string; topic?: SkillId } | null>(null)
  const [asking, setAsking] = useState(false)
  const [notes, setNotes] = useState<string>()
  const teams = useMemo(() => relevantTeams(state, me, m.skills), [state, me, m.skills])
  const workshops = state.events.filter((e) => e.status === 'approved' && Date.parse(e.startsAt) > Date.now() && e.skill && m.skills.includes(e.skill) &&
    (me.experience !== 'rookie' || e.difficulty === 'beginner')).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 3)
  const reviewCategory = (Object.keys(REVIEW_SKILLS) as ReviewCategory[]).find((c) => m.skills.some((s) => REVIEW_SKILLS[c].includes(s)))
  const helpCategory = (m.id === 'inspection' ? 'rules' : m.id === 'drive' ? 'troubleshooting' : (Object.keys(CATEGORY_SKILLS) as HelpCategory[]).find((c) => m.skills.some((s) => CATEGORY_SKILLS[c].includes(s)))) ?? 'troubleshooting'
  return <Panel title={m.title} actions={<div className="flex flex-wrap gap-2">
    {current && <Tag>Current goal</Tag>}{!current && !['completed', 'skipped'].includes(m.status) && <Button size="sm" onClick={focus}>Make current goal</Button>}
    <Button size="sm" variant="secondary" onClick={onEdit}>Edit milestone</Button>
  </div>}>
    <SelectField label="Milestone status" value={m.status} onChange={(e) => {
      const status = e.target.value as MilestoneStatus
      update({ ...m, notes: notes ?? m.notes, status })
      notify(status === 'completed' ? 'Milestone completed. Choose your next goal when ready.' : `Milestone updated · ${STATUS[status]}`)
    }}>{Object.entries(STATUS).map(([id, title]) => <option key={id} value={id}>{title}</option>)}</SelectField>
    <dl className="grid gap-3 sm:grid-cols-2">
      <Fact label="Why it matters">{m.why}</Fact><Fact label="What progress might look like">{m.progress}</Fact>
      <Fact label="Owner">{membersOf(state, me.id).find((member) => member.id === m.owner)?.displayName}</Fact><Fact label="Target date">{m.due}</Fact>
    </dl>
    <div className="space-y-2"><h3 className="font-semibold">Suggested tasks</h3>
      {m.tasks.length ? <ul className="space-y-2">{m.tasks.map((task) => <li key={task} className="rounded-lg border border-line p-2.5">
        <SelectField label={task} value={m.taskStatuses?.[task] ?? 'not-started'} onChange={(e) => {
          const status = e.target.value as MilestoneStatus
          const taskStatuses = { ...m.taskStatuses, [task]: status }
          const remainingBlocker = Object.values(taskStatuses).includes('blocked')
          const milestoneStatus = status === 'blocked' ? 'blocked' : m.status === 'blocked' && m.taskStatuses?.[task] === 'blocked' && !remainingBlocker ? 'in-progress' : m.status
          update({ ...m, taskStatuses, status: milestoneStatus, notes: notes ?? m.notes })
          notify(status === 'blocked' ? 'Task and milestone marked blocked' : 'Task progress updated')
        }}>
          {Object.entries(STATUS).filter(([id]) => id !== 'skipped').map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </SelectField>
      </li>)}</ul> : <p className="text-sm text-muted">Edit the milestone to add tasks.</p>}
    </div>
    <div><h3 className="font-semibold">Resources</h3>{m.resources.length ? <ul className="space-y-1 text-sm">{m.resources.map((r, i) => <li key={i}><ExternalLink url={r.url}>{r.title}</ExternalLink></li>)}</ul> : <p className="text-sm text-muted">No resources saved for this milestone.</p>}</div>
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); update({ ...m, notes: (notes ?? m.notes).trim() }); setNotes(undefined); notify('Progress notes saved') }}>
      <TextArea label={m.status === 'blocked' ? 'What is blocking you?' : 'Progress notes'} value={notes ?? m.notes} optional maxLength={4000} onChange={(e) => setNotes(e.target.value)} />
      {m.evidence && <p className="text-sm"><ExternalLink url={m.evidence}>Open evidence</ExternalLink></p>}
      <Button type="submit" variant="secondary" size="sm">Save progress</Button>
    </form>
    <div className="border-t border-line pt-3"><h3 className="mb-2 font-semibold">Teams offering help</h3>
      {teams.length ? <ul className="space-y-2">{teams.map((match) => {
        const connection = openConnectionBetween(state, me.id, match.team.id)
        return <li key={match.team.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sand p-2.5">
          <div><Link className="font-medium text-accent hover:underline" to={`/teams/${match.team.id}`}>{match.team.name}</Link><p className="text-sm text-muted">{match.reasons.find((r) => r.kind === 'help')?.text} · {match.sharedLanguages.join(', ') || 'No shared language listed'}</p></div>
          {connection ? <ButtonLink size="sm" variant="secondary" to={`/dashboard?tab=${connection.status === 'pending' ? 'requests' : 'connections'}#${connection.id}`}>Open existing help</ButtonLink> :
            <Button size="sm" variant="secondary" disabled={!canRequest(state, me.id, match.team.id, 'one-time').ok} onClick={() => setPending({ id: match.team.id, topic: match.team.offers.find((s) => m.skills.includes(s)) })}>Request help</Button>}
        </li>
      })}</ul> : <p className="text-sm text-muted">No teams in the demo offer one-time help for these skills.</p>}
    </div>
    <div className="border-t border-line pt-3"><h3 className="mb-2 font-semibold">Relevant workshops</h3><EventLinks events={workshops} zone={me.timeZone} /></div>
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => setAsking(true)}>Ask on the Help Board</Button>
      {reviewCategory && <ButtonLink variant="secondary" to={`/collaborate/reviews/new?category=${reviewCategory}&goal=${encodeURIComponent(m.title)}`}>Request a design review</ButtonLink>}
    </div>
    <ConnectionRequestModal teamId={pending?.id ?? null} initial={pending ? { goal: m.title, topic: pending.topic, supportType: 'one-time' } : undefined} onClose={() => setPending(null)} />
    <NewHelpRequestModal open={asking} onClose={() => setAsking(false)} defaultCategory={helpCategory} defaultDescription={m.title} />
  </Panel>
}
