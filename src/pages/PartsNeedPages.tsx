import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BackLink, Fact, Panel } from '../components/season/Shared'
import { Button, ButtonLink } from '../components/ui/Button'
import { ChipGroup } from '../components/ui/Chips'
import { SelectField, TextArea, TextField } from '../components/ui/Field'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { communityApi, useCommunityCall } from '../live/communityApi'
import { fieldErrors, needSchema, statementSchema } from '../lib/communityValidation'
import { letterDate } from '../lib/letterDraft'
import { relativeTime } from '../lib/time'
import { useAppState } from '../state/AppState'
import { CATEGORY_HINTS, CATEGORY_LABELS, FUNDING_LABELS, needHref, offerHref, PARTS_ROOT, partsHold, statementFor } from '../state/community/selectors'
import type { Funding, PartsCategory } from '../state/community/types'
import { findTeam } from '../state/selectors'

const FUNDING_OPTIONS = (Object.keys(FUNDING_LABELS) as Funding[]).map((id) => ({ id, label: FUNDING_LABELS[id] }))
const today = () => new Date().toISOString().slice(0, 10)

export function NeedDetailPage() {
  const { id = '' } = useParams()
  const { state, me } = useAppState()
  const { run, busy } = useCommunityCall()
  const need = state.community.needs.find((n) => n.id === id)
  if (!need) return <EmptyState icon="search" title="This need is not available" body="It may have been met or closed." action={<ButtonLink to={`${PARTS_ROOT}?tab=needs`}>Teams are looking for</ButtonLink>} />
  const own = need.teamId === me.id && !state.organizerActive
  const team = findTeam(state, need.teamId)
  const answers = state.community.offers.filter((o) => o.forNeedId === need.id && o.status === 'listed')
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <BackLink to={`${PARTS_ROOT}?tab=needs`}>Teams are looking for</BackLink>
      <PageHeader eyebrow="Parts Bank · Need" title={`${need.quantity} × ${need.title}`} description={`Posted by ${own ? 'your team' : team?.name ?? 'a team'} · ${team?.city ?? ''} · ${relativeTime(need.createdAt)}`}
        actions={own && need.status === 'open' ? <>
          <ButtonLink variant="secondary" to={`${needHref(need.id)}/edit`}>Edit</ButtonLink>
          <Button variant="secondary" disabled={busy} onClick={() => void run(() => communityApi.closeNeed(need.id, true), 'Need marked as met')}>Mark as met</Button>
        </> : !own && need.status === 'open' && !partsHold(state, me) && <ButtonLink to={`${PARTS_ROOT}/contribute?need=${need.id}`}>Offer parts for this</ButtonLink>} />
      <Panel title="What the parts are for">
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-ink-soft">{need.purpose}</p>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Fact label="Category">{CATEGORY_LABELS[need.category]}</Fact>
          <Fact label="Quantity">{need.quantity}</Fact>
          <Fact label="Needed by">{need.neededBy ? letterDate(need.neededBy) : 'No date given'}</Fact>
        </dl>
        {need.status === 'open' && <p className="text-sm text-muted">Open · teams can offer parts for it. When parts are offered, request them and a coordinator approves.</p>}
        {need.status !== 'open' && <Notice tone="ok" icon="check">This need is {need.status === 'met' ? 'met' : 'closed'}.</Notice>}
      </Panel>
      {answers.length > 0 && (
        <Panel title={own ? 'Parts offered to your team' : 'Parts already offered'}>
          <ul className="space-y-2">{answers.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-paper px-4 py-3 text-sm">
              <span className="min-w-0 flex-1"><span className="font-medium">{o.available > 0 ? `${o.available} × ${o.name}` : o.name}</span>{o.available === 0 && <span className="text-muted"> · all allocated</span>}<span className="text-muted"> from {findTeam(state, o.teamId)?.name ?? 'a team'}</span></span>
              <ButtonLink size="sm" variant={own && o.available > 0 ? 'primary' : 'secondary'} to={offerHref(o.id)}>{own && o.available > 0 ? 'Request parts' : 'View'}</ButtonLink>
            </li>
          ))}</ul>
        </Panel>
      )}
    </div>
  )
}

export function NeedEditPage() {
  const { id } = useParams()
  const { state, me } = useAppState()
  const navigate = useNavigate()
  const { run, busy } = useCommunityCall()
  const previous = id ? state.community.needs.find((n) => n.id === id && n.teamId === me.id && n.status === 'open') : undefined
  const [form, setForm] = useState({ title: previous?.title ?? '', category: (previous?.category ?? '') as PartsCategory | '', quantity: String(previous?.quantity ?? 1), purpose: previous?.purpose ?? '', neededBy: previous?.neededBy ?? '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }))
  if (id && !previous) return <EmptyState icon="search" title="This need can no longer be edited" action={<ButtonLink to={`${PARTS_ROOT}?tab=mine`}>Your team</ButtonLink>} />
  const hold = partsHold(state, me)
  const statement = statementFor(state, me.id)
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <BackLink to={previous ? needHref(previous.id) : PARTS_ROOT}>{previous ? 'Back to the need' : 'Parts Bank'}</BackLink>
      <PageHeader eyebrow="Parts Bank" title={previous ? 'Edit your need' : 'Post a need'} description="Tell teams in your country which part you cannot find or afford, and what it is for. They see what you need, never why." />
      {hold ? <Notice icon="lock">{hold}</Notice> : !statement ? (
        <Notice icon="lock">First, tell the coordinators about your team’s situation. Only your team and the Parts Bank coordinators can read it. <ButtonLink size="sm" variant="secondary" className="mt-2" to={`${PARTS_ROOT}/situation?next=${encodeURIComponent(`${PARTS_ROOT}/needs/new`)}`}>Add your situation</ButtonLink></Notice>
      ) : (
        <Panel title="What your team needs">
          <form className="space-y-5" noValidate onSubmit={async (e) => {
            e.preventDefault()
            const parsed = needSchema.safeParse({ ...form, quantity: Number(form.quantity) })
            if (!parsed.success) return setErrors(fieldErrors(parsed.error))
            setErrors({})
            const result = await run(() => communityApi.saveNeed(me.id, parsed.data, previous?.id), previous ? 'Changes saved' : 'Need posted', previous ? undefined : 'Teams with spare parts can offer them to you. A coordinator approves each request.')
            if (result.ok) navigate(needHref(result.value))
          }}>
            <TextField label="Part" value={form.title} maxLength={100} error={errors.title} placeholder="For example: mecanum wheels, 96 mm" onChange={(e) => set('title', e.target.value)} />
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px]">
              <SelectField label="Category" value={form.category} error={errors.category} hint={form.category ? CATEGORY_HINTS[form.category] : undefined} onChange={(e) => set('category', e.target.value as PartsCategory)}>
                <option value="">Choose a category</option>
                {(Object.keys(CATEGORY_LABELS) as PartsCategory[]).map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
              </SelectField>
              <TextField label="How many" type="number" inputMode="numeric" min={1} max={100} value={form.quantity} error={errors.quantity} onChange={(e) => set('quantity', e.target.value)} />
            </div>
            <TextArea label="What is it for?" rows={3} maxLength={600} value={form.purpose} error={errors.purpose} hint="Visible to other teams. Describe the build, not your finances." onChange={(e) => set('purpose', e.target.value)} />
            <TextField label="Needed by" optional type="date" min={today()} value={form.neededBy} error={errors.neededBy} hint="For example, your next qualifier." onChange={(e) => set('neededBy', e.target.value)} />
            <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : previous ? 'Save changes' : 'Post need'}</Button><ButtonLink variant="ghost" to={PARTS_ROOT}>Cancel</ButtonLink></div>
          </form>
        </Panel>
      )}
    </div>
  )
}

/** The team's private description of its circumstances, read only by the team and coordinators. */
export function StatementPage() {
  const [params] = useSearchParams()
  const { state, me } = useAppState()
  const navigate = useNavigate()
  const { run, busy } = useCommunityCall()
  const previous = statementFor(state, me.id)
  const [funding, setFunding] = useState<Funding | ''>(previous?.funding ?? '')
  const [details, setDetails] = useState(previous?.details ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const next = params.get('next')
  const back = next && next.startsWith(`${PARTS_ROOT}/`) ? next : `${PARTS_ROOT}?tab=mine`
  const hold = partsHold(state, me)
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <BackLink to={back}>Back</BackLink>
      <PageHeader eyebrow="Parts Bank · Private" title="Your team’s situation" description="Coordinators read this before approving requests, so parts go to the teams that need them most." />
      {hold ? <Notice icon="lock">{hold}</Notice> : (
        <Panel title="Tell the coordinators">
          <Notice icon="lock">Only your team and the Parts Bank coordinators can read this. Teams that contribute parts never see it, and it is never shown on your profile.</Notice>
          <form className="space-y-5" noValidate onSubmit={async (e) => {
            e.preventDefault()
            const parsed = statementSchema.safeParse({ funding, details })
            if (!parsed.success) return setErrors(fieldErrors(parsed.error))
            setErrors({})
            const result = await run(() => communityApi.saveStatement(me.id, parsed.data.funding, parsed.data.details), 'Saved privately')
            if (result.ok) navigate(back)
          }}>
            <ChipGroup label="Funding for parts this season" single options={FUNDING_OPTIONS} value={funding ? [funding] : []} error={errors.funding} onChange={(v) => setFunding(v[0])} />
            <TextArea label="Your situation" rows={5} maxLength={1500} value={details} error={errors.details}
              hint="For example: no sponsor this season, sharing one kit with another team, school covers registration only. Do not include personal details about students or families."
              onChange={(e) => setDetails(e.target.value)} />
            <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save privately'}</Button><ButtonLink variant="ghost" to={back}>Cancel</ButtonLink></div>
          </form>
        </Panel>
      )}
    </div>
  )
}
