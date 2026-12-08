import { VerifiedOnly } from '../components/teams/VerifiedOnly'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { NewEventModal } from '../components/events/EventForms'
import { BackLink, Fact, Panel, SummaryCard } from '../components/season/Shared'
import { commaList, timestamp } from '../components/season/formValues'
import { Button, ButtonLink } from '../components/ui/Button'
import { Tag } from '../components/ui/Chips'
import { Checkbox, SelectField, TextArea, TextField } from '../components/ui/Field'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { SearchSelect } from '../components/ui/SearchSelect'
import { useToast } from '../components/ui/Toast'
import { LEVELS } from '../data/options'
import { allTimeZones } from '../data/places'
import { newId } from '../lib/id'
import { formatInZone } from '../lib/time'
import { useAppState } from '../state/AppState'
import { matchesWords, topicHref } from '../state/season/selectors'
import type { TopicRequest } from '../state/season/types'
import { findTeam } from '../state/selectors'
import type { Difficulty } from '../types'

const ROOT = '/learn/topics'
const ZONES = allTimeZones()

export function WorkshopTopicsPage() {
  const { state } = useAppState()
  const [query, setQuery] = useState('')
  const found = state.season.topics.filter((t) => matchesWords(query, [t.title, t.goal, t.difficulty, t.setup, ...t.languages]))
  return <div className="space-y-5">
    <BackLink to="/learn">Learn</BackLink>
    <PageHeader eyebrow="Learn" title="Workshop topic requests" description="Tell teams what you would attend and help prospective hosts choose topics, languages and times."
      actions={!state.organizerActive && <ButtonLink to={`${ROOT}/new`}>Request a workshop topic</ButtonLink>} />
    <div className="max-w-xl"><TextField label="Search workshop topics" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
    {found.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{found.map((t) => {
      const scheduled = state.events.some((e) => e.topicRequestId === t.id && e.status === 'approved' && Date.parse(e.startsAt) > Date.now())
      const proposed = state.events.some((e) => e.topicRequestId === t.id && ['pending-review', 'changes-requested'].includes(e.status))
      return <SummaryCard key={t.id} href={topicHref(t.id)} title={t.title} action="See topic request">
        <div className="flex flex-wrap gap-2"><Tag>{t.difficulty}</Tag><Tag>{scheduled ? 'Scheduled workshop' : proposed ? 'Workshop proposed' : 'Gathering interest'}</Tag></div>
        <p>{t.goal}</p><p>{t.languages.join(', ')} · {t.interest.length} interested {t.interest.length === 1 ? 'team' : 'teams'}</p>
      </SummaryCard>
    })}</div> : <EmptyState title="No matching topic requests" body="Change your search or request the workshop your team wants to attend." />}
  </div>
}

export function CreateWorkshopTopicPage() {
  const { state, me, dispatch } = useAppState()
  const notify = useToast()
  const navigate = useNavigate()
  const [form, set] = useState({ title: '', goal: '', difficulty: 'beginner' as Difficulty, languages: me.languages.join(', '), times: '', setup: '' })
  const [error, setError] = useState('')
  const update = (k: keyof typeof form, v: string) => set((f) => ({ ...f, [k]: v }))
  if (state.organizerActive) return <EmptyState title="Switch to a team to request a workshop" action={<ButtonLink to={ROOT}>Workshop topics</ButtonLink>} />
  return <div className="mx-auto max-w-4xl space-y-5">
    <BackLink to={ROOT}>Workshop topic requests</BackLink>
    <PageHeader eyebrow="Learn" title="Request a workshop topic" description="Describe what a workshop would help your team learn or practise." />
    <Panel title="Topic details"><VerifiedOnly><form className="space-y-4" onSubmit={(e) => {
      e.preventDefault()
      const languages = commaList(form.languages)
      if (!form.title.trim() || !form.goal.trim() || !languages.length) return setError('Enter a topic, learning goal and at least one language.')
      const id = newId('topic')
      dispatch({ type: 'topicCreate', topic: { ...form, title: form.title.trim(), goal: form.goal.trim(), languages, id, teamId: me.id, at: timestamp(), interest: [] } })
      notify('Workshop topic requested', 'Your team can add an interest response when it wants to attend or host.')
      navigate(topicHref(id))
    }}>
      <TextField label="Topic" value={form.title} required maxLength={120} onChange={(e) => update('title', e.target.value)} />
      <TextArea label="Specific learning goal" value={form.goal} required maxLength={2000} onChange={(e) => update('goal', e.target.value)} />
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label="Difficulty" value={form.difficulty} onChange={(e) => update('difficulty', e.target.value)}>{LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</SelectField>
        <TextField label="Languages" value={form.languages} hint="Separate languages with commas." required maxLength={160} onChange={(e) => update('languages', e.target.value)} />
      </div>
      <TextField label="Preferred time ranges" optional value={form.times} hint="Include time zones or regions so hosts can compare requests." maxLength={300} onChange={(e) => update('times', e.target.value)} />
      <TextArea label="Relevant technical setup" optional value={form.setup} maxLength={1200} onChange={(e) => update('setup', e.target.value)} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2"><Button type="submit">Post topic request</Button><ButtonLink variant="ghost" to={ROOT}>Cancel</ButtonLink></div>
    </form></VerifiedOnly></Panel>
  </div>
}

export function WorkshopTopicDetailPage() {
  const { id } = useParams()
  const { state } = useAppState()
  const topic = state.season.topics.find((t) => t.id === id)
  return topic ? <TopicDetail key={topic.id} topic={topic} /> : <EmptyState title="Topic request unavailable" action={<ButtonLink to={ROOT}>Workshop topics</ButtonLink>} />
}

function counts(values: string[]) {
  const totals = new Map<string, number>()
  for (const value of values) totals.set(value, (totals.get(value) ?? 0) + 1)
  return [...totals].sort((a, b) => a[0].localeCompare(b[0])).map(([value, total]) => `${value} (${total})`).join(' · ')
}

function TopicDetail({ topic }: { topic: TopicRequest }) {
  const { state, me, dispatch } = useAppState()
  const notify = useToast()
  const mine = topic.interest.find((i) => i.teamId === me.id)
  const [editing, setEditing] = useState(false)
  const [proposing, setProposing] = useState(false)
  const linked = state.events.filter((e) => e.topicRequestId === topic.id)
  const scheduled = linked.filter((e) => e.status === 'approved').sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const pending = linked.filter((e) => e.status === 'pending-review' || e.status === 'changes-requested')
  const hosts = topic.interest.filter((i) => i.host)
  return <div className="mx-auto max-w-5xl space-y-5">
    <BackLink to={ROOT}>Workshop topic requests</BackLink>
    <PageHeader eyebrow="Workshop topic request" title={topic.title} description={<>Requested by <Link to={`/teams/${topic.teamId}`} className="font-medium link">{findTeam(state, topic.teamId)?.name ?? 'Team'}</Link></>}
      actions={!state.organizerActive && <Button onClick={() => setProposing(true)}>Propose a workshop</Button>} />
    <Panel title="What teams would learn">
      <dl className="grid gap-4 sm:grid-cols-2">
        <Fact label="Learning goal">{topic.goal}</Fact><Fact label="Difficulty">{topic.difficulty}</Fact><Fact label="Requested languages">{topic.languages.join(', ')}</Fact>
        <Fact label="Preferred time ranges">{topic.times}</Fact><Fact label="Technical setup">{topic.setup}</Fact>
      </dl>
    </Panel>
    <Panel title={`${topic.interest.length} interested ${topic.interest.length === 1 ? 'team' : 'teams'}`} actions={!state.organizerActive && !editing && <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>{mine ? 'Edit my interest' : 'Register interest'}</Button>}>
      <Notice>Interest helps hosts plan. Register separately on an approved workshop’s event page to reserve a place.</Notice>
      {topic.interest.length > 0 && <dl className="grid gap-4 sm:grid-cols-2">
        <Fact label="Language distribution">{counts(topic.interest.map((i) => i.language))}</Fact>
        <Fact label="Time-zone distribution">{counts(topic.interest.map((i) => i.timeZone))}</Fact>
        <Fact label="Preferred times">{counts(topic.interest.filter((i) => i.times).map((i) => `${i.times} · ${i.timeZone}`))}</Fact>
        <Fact label="Teams willing to host">{hosts.map((i) => findTeam(state, i.teamId)?.name).join(', ') || 'No teams have volunteered to host yet.'}</Fact>
      </dl>}
      {!state.organizerActive && editing && <VerifiedOnly><InterestForm topic={topic} onClose={() => setEditing(false)} /></VerifiedOnly>}
      {mine && !editing && !state.organizerActive && <Button size="sm" variant="ghost" onClick={() => {
        dispatch({ type: 'topicInterest', id: topic.id, interest: null, at: timestamp() })
        notify('Workshop interest withdrawn')
      }}>Withdraw my interest</Button>}
    </Panel>
    <Panel title="Workshops from this request">
      {!scheduled.length && !pending.length && <p className="text-sm text-muted">No workshop has been proposed yet.</p>}
      {pending.length > 0 && <p className="text-sm text-muted">{pending.length} {pending.length === 1 ? 'proposal is' : 'proposals are'} in the organizer review process.</p>}
      <ul className="space-y-2">{[...scheduled, ...pending.filter((e) => e.hostTeamId === me.id || state.organizerActive)].map((event) =>
        <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3" key={event.id}><div><p className="font-medium">{event.topic}</p><p className="text-sm text-muted">{formatInZone(event.startsAt, me.timeZone)} your time</p></div><ButtonLink size="sm" variant="secondary" to={`/events/${event.id}`}>{event.status === 'approved' ? 'Open workshop' : 'Open proposal'}</ButtonLink></li>)}</ul>
    </Panel>
    <NewEventModal open={proposing} topic={topic} onClose={() => setProposing(false)} />
  </div>
}

function InterestForm({ topic, onClose }: { topic: TopicRequest; onClose: () => void }) {
  const { me, dispatch } = useAppState()
  const notify = useToast()
  const existing = topic.interest.find((i) => i.teamId === me.id)
  const [form, set] = useState({ language: existing?.language ?? me.languages[0] ?? 'English', timeZone: existing?.timeZone ?? me.timeZone, times: existing?.times ?? '', host: existing?.host ?? false })
  const [error, setError] = useState('')
  return <form className="space-y-3" onSubmit={(e) => {
    e.preventDefault()
    if (!form.language.trim()) return setError('Enter the language your team prefers.')
    dispatch({ type: 'topicInterest', id: topic.id, interest: { ...form, language: form.language.trim(), times: form.times.trim() }, at: timestamp() })
    notify('Workshop interest saved')
    onClose()
  }}>
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField label="Preferred language" required value={form.language} error={error} maxLength={80} onChange={(e) => { set((f) => ({ ...f, language: e.target.value })); setError('') }} />
      <SearchSelect label="Time zone" options={ZONES} value={form.timeZone} onChange={(timeZone) => set((f) => ({ ...f, timeZone }))} />
    </div>
    <TextField label="Times that work for your team" optional value={form.times} maxLength={300} onChange={(e) => set((f) => ({ ...f, times: e.target.value }))} />
    <Checkbox label="Our team is willing to host" checked={form.host} onChange={(host) => set((f) => ({ ...f, host }))} />
    <div className="flex flex-wrap gap-2"><Button type="submit">Save interest</Button><Button variant="ghost" onClick={onClose}>Cancel</Button></div>
  </form>
}
