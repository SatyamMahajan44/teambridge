import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AttachmentList } from '../components/messages/AttachmentList'
import { BackLink, ExternalLink, Fact, LocalAttachments, Panel, SummaryCard } from '../components/season/Shared'
import { timestamp } from '../components/season/formValues'
import { Button, ButtonLink } from '../components/ui/Button'
import { Tag } from '../components/ui/Chips'
import { Checkbox, SelectField, TextArea, TextField } from '../components/ui/Field'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { useToast } from '../components/ui/Toast'
import { newId } from '../lib/id'
import { isHttpUrl } from '../lib/links'
import { useDemo } from '../state/DemoProvider'
import { canSeeReview, canSeeSource, followupHref, publicSource, reviewHref, sourceReview } from '../state/season/selectors'
import type { Followup, FollowupSource } from '../state/season/types'
import { findTeam } from '../state/selectors'

const ROOT = '/collaborate/follow-ups'

export function FollowupsPage() {
  const { state, me } = useDemo()
  const records = state.season.followups.filter((f) => (f.published && publicSource(state, f.source)) || (!state.organizerActive && f.teamId === me.id && canSeeSource(state, f.source, me.id)))
  return <div className="space-y-5">
    <BackLink to="/collaborate">Collaborate</BackLink>
    <PageHeader eyebrow="Collaborate" title="We tried your idea" description="See what another team changed, how it tested the idea and where it still had limitations."
      actions={!state.organizerActive && <ButtonLink to={`${ROOT}/new`}>Share a follow-up</ButtonLink>} />
    {records.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{records.map((f) => <SummaryCard key={f.id} title={f.adapted} href={followupHref(f.id)} action="Read follow-up">
      <Tag>{f.published && publicSource(state, f.source) ? 'Published' : 'Team only'}</Tag><p>{f.results}</p><p>{findTeam(state, f.teamId)?.name} · Based on work by {findTeam(state, f.source.teamId)?.name}</p>
    </SummaryCard>)}</div> : <EmptyState title="No follow-ups yet" body="Share one when your team has tried an idea and can describe what happened." />}
  </div>
}

function SourceLink({ source }: { source: FollowupSource }) {
  const { state } = useDemo()
  const review = sourceReview(state, source)
  const title = source.kind === 'resource' ? source.title : source.kind === 'feedback' ? `Feedback on ${review?.title}` : review?.title
  const href = source.kind === 'resource' ? `/teams/${source.teamId}#resource-${encodeURIComponent(source.title)}` : `${reviewHref(review?.id ?? source.id)}${source.kind === 'feedback' ? `#${source.id}` : ''}`
  return <Link className="font-medium text-accent hover:underline" to={href}>{title ?? 'Original source'}</Link>
}

export function FollowupDetailPage() {
  const { id } = useParams()
  const { state, me } = useDemo()
  const f = state.season.followups.find((x) => x.id === id)
  const own = Boolean(f && f.teamId === me.id && !state.organizerActive)
  if (!f || !(f.published && publicSource(state, f.source)) && !(own && canSeeSource(state, f.source, me.id))) return <MissingFollowup />
  return <div className="mx-auto max-w-4xl space-y-5">
    <BackLink to={ROOT}>All follow-ups</BackLink>
    <PageHeader eyebrow="We tried your idea" title={f.adapted} description={`Shared by ${findTeam(state, f.teamId)?.name ?? 'Team'} · Original work by ${findTeam(state, f.source.teamId)?.name ?? 'Team'}`}
      actions={own && <ButtonLink variant="secondary" to={`${followupHref(f.id)}/edit`}>Edit follow-up</ButtonLink>} />
    <Tag>{f.published && publicSource(state, f.source) ? 'Published' : 'Team only'}</Tag>
    <Panel title="Test follow-up">
      <p className="text-sm">Original source · <SourceLink source={f.source} /></p>
      <dl className="space-y-4"><Fact label="What we adapted">{f.adapted}</Fact><Fact label="Why we adapted it">{f.why}</Fact><Fact label="What we tested">{f.tested}</Fact><Fact label="Results">{f.results}</Fact><Fact label="Remaining limitations">{f.limits}</Fact></dl>
      {f.link && <ExternalLink url={f.link}>Related evidence</ExternalLink>}{f.attachments.length > 0 && <AttachmentList items={f.attachments} />}
    </Panel>
  </div>
}

function MissingFollowup() {
  return <EmptyState title="Follow-up unavailable" body="Open a published follow-up or a draft from your team." action={<ButtonLink to={ROOT}>All follow-ups</ButtonLink>} />
}

export function EditFollowupPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { state, me } = useDemo()
  const previous = state.season.followups.find((f) => f.id === id && f.teamId === me.id && canSeeSource(state, f.source, me.id))
  const reviews: FollowupSource[] = state.season.reviews.filter((r) => r.status !== 'draft' && canSeeReview(r, me.id)).flatMap((r) => [
    { kind: 'review', id: r.id, teamId: r.teamId },
    ...r.feedback.filter((p) => p.kind === 'feedback').map((p) => ({ kind: 'feedback' as const, id: p.id, teamId: p.teamId, reviewId: r.id })),
  ])
  const resources: FollowupSource[] = state.teams.flatMap((t) => t.resources.map((r) => ({ kind: 'resource', id: r.title, teamId: t.id, title: r.title })))
  const sources = [...reviews, ...resources]
  const resource = params.get('resource')
  const team = params.get('team')
  const reviewId = params.get('review')
  const feedbackId = params.get('feedback')
  const source = previous?.source ?? sources.find((s) => (s.kind === 'review' && s.id === reviewId && !feedbackId) || (s.kind === 'feedback' && s.id === feedbackId && s.reviewId === reviewId) || (s.kind === 'resource' && s.teamId === team && s.title === resource))
  if (state.organizerActive || (id && !previous) || ((reviewId || resource) && !source)) return <MissingFollowup />
  return <div className="mx-auto max-w-4xl space-y-5">
    <BackLink to={previous ? followupHref(previous.id) : source && source.kind !== 'resource' ? reviewHref(source.kind === 'review' ? source.id : source.reviewId) : ROOT}>{previous ? 'Back to follow-up' : source && source.kind !== 'resource' ? 'Back to design review' : 'All follow-ups'}</BackLink>
    <PageHeader eyebrow="We tried your idea" title={previous ? 'Edit follow-up' : 'Share a follow-up'} description="Credit the original team and explain what happened when you tried the idea in your own build." />
    <Panel title="Adaptation and test results"><FollowupEditor key={id ?? feedbackId ?? reviewId ?? resource ?? 'new'} sources={sources} initial={source} previous={previous} /></Panel>
  </div>
}

const keyFor = (s: FollowupSource) => JSON.stringify([s.kind, s.teamId, s.id])

function FollowupEditor({ sources, initial, previous }: { sources: FollowupSource[]; initial?: FollowupSource; previous?: Followup }) {
  const { state, me, dispatch } = useDemo()
  const navigate = useNavigate()
  const notify = useToast()
  const [selected, setSelected] = useState(initial ? keyFor(initial) : '')
  const [form, set] = useState({
    adapted: previous?.adapted ?? '', why: previous?.why ?? '', tested: previous?.tested ?? '', results: previous?.results ?? '',
    limits: previous?.limits ?? '', link: previous?.link ?? '', attachments: previous?.attachments ?? [],
  })
  const [publish, setPublish] = useState(false)
  const [error, setError] = useState('')
  const source = sources.find((s) => keyFor(s) === selected)
  const canPublish = Boolean(source && publicSource(state, source))
  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => set((old) => ({ ...old, [key]: value }))
  const fieldLabels = { adapted: 'What did you adapt?', why: 'Why did you adapt it?', tested: 'What did you test?', results: 'What happened?', limits: 'What limitations remain?' }
  return <form className="space-y-4" onSubmit={(e) => {
    e.preventDefault()
    if (!source) return setError('Choose an original resource or review.')
    if (Object.keys(fieldLabels).some((k) => !form[k as keyof typeof fieldLabels].trim())) return setError('Describe your adaptation, test, results and remaining limitations.')
    if (form.link && !isHttpUrl(form.link)) return setError('Enter a complete http or https evidence URL.')
    const id = previous?.id ?? newId('adaptation')
    const published = publish && canPublish
    dispatch({ type: 'followupSave', followup: { ...form, id, source, teamId: me.id, at: previous?.at ?? timestamp(), published } })
    notify(published ? 'Follow-up published' : 'Team-only follow-up saved')
    navigate(followupHref(id))
  }}>
    {initial ? <p className="text-sm">Original source · <SourceLink source={initial} /> · {findTeam(state, initial.teamId)?.name}</p> :
      <SelectField label="Original resource or review" required value={selected} onChange={(e) => { setSelected(e.target.value); setPublish(false) }}>
        <option value="">Choose a source</option>{sources.map((s, i) => {
          const title = s.kind === 'resource' ? s.title : `${s.kind === 'feedback' ? 'Feedback on ' : ''}${sourceReview(state, s)?.title}`
          return <option key={i} value={keyFor(s)}>{title} · {findTeam(state, s.teamId)?.name}</option>
        })}
      </SelectField>}
    {(Object.keys(fieldLabels) as (keyof typeof fieldLabels)[]).map((key) => <TextArea label={fieldLabels[key]} key={key} required value={form[key]} maxLength={2000} onChange={(e) => update(key, e.target.value)} />)}
    <TextField label="Evidence link" optional value={form.link} maxLength={500} onChange={(e) => update('link', e.target.value)} />
    <LocalAttachments value={form.attachments} onChange={(v) => update('attachments', v)} />
    {source && !canPublish && <Notice icon="lock">This source is team-only. Save your follow-up for your team.</Notice>}
    {canPublish && <Checkbox checked={publish} onChange={setPublish} label="Publish publicly with attribution" description="The source, adapting team and test results will be visible to the community." />}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <Button type="submit">{publish && canPublish ? 'Publish follow-up' : 'Save team-only draft'}</Button>
  </form>
}
