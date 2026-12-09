import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { MessageTeamLink, RequestTag } from '../components/parts/PartsBits'
import { BackLink, Fact, Panel } from '../components/season/Shared'
import { Button, ButtonLink } from '../components/ui/Button'
import { ChipGroup } from '../components/ui/Chips'
import { SelectField, TextArea, TextField } from '../components/ui/Field'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { communityApi, useCommunityCall } from '../live/communityApi'
import { fieldErrors, offerSchema, requestSchema } from '../lib/communityValidation'
import { useAppState } from '../state/AppState'
import {
  CATEGORY_HINTS, CATEGORY_LABELS, CONDITION_LABELS, HANDOVER_LABELS, LETTERS_ROOT, needHref, offerFor, offerHref, openRequestFor, PARTS_ROOT, partsHold, statementFor,
} from '../state/community/selectors'
import type { PartsCategory, PartsCondition, PartsHandover, PartsOffer } from '../state/community/types'
import { findTeam } from '../state/selectors'
import { PartsGate } from './PartsBankPage'

const options = <T extends string>(labels: Readonly<Record<T, string>>) => (Object.keys(labels) as T[]).map((id) => ({ id, label: labels[id] }))

function Missing() {
  return <EmptyState icon="inbox" title="These parts are not available" body="They may have been withdrawn, or the Parts Bank is not open for your team." action={<ButtonLink to={PARTS_ROOT}>Parts Bank</ButtonLink>} />
}

function RequestForm({ offer }: { readonly offer: PartsOffer }) {
  const { state, me } = useAppState()
  const { run, busy } = useCommunityCall()
  const [quantity, setQuantity] = useState(String(Math.min(1, offer.available)))
  const [purpose, setPurpose] = useState('')
  const myNeeds = state.community.needs.filter((n) => n.teamId === me.id && n.status === 'open')
  const [need, setNeed] = useState(offer.forNeedId ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const statement = statementFor(state, me.id)
  if (!statement) {
    return <Notice icon="lock">Before you request parts, tell the coordinators about your team’s situation. Only they can read it. <Link className="font-medium link" to={`${PARTS_ROOT}/situation?next=${encodeURIComponent(offerHref(offer.id))}`}>Add your situation</Link></Notice>
  }
  return (
    <form className="space-y-4" noValidate onSubmit={async (e) => {
      e.preventDefault()
      const parsed = requestSchema(offer.available).safeParse({ quantity: Number(quantity), purpose })
      if (!parsed.success) return setErrors(fieldErrors(parsed.error))
      setErrors({})
      const result = await run(() => communityApi.request(offer.id, me.id, parsed.data.quantity, parsed.data.purpose, need || undefined), 'Request sent', 'A coordinator will review it. The contributing team only sees approved handovers.')
      if (result.ok) setPurpose('')
    }}>
      <div className="grid gap-4 sm:grid-cols-[140px_minmax(0,1fr)]">
        <TextField label="How many" type="number" inputMode="numeric" min={1} max={offer.available} value={quantity} error={errors.quantity} onChange={(e) => setQuantity(e.target.value)} />
        {myNeeds.length > 0 && !offer.forNeedId && (
          <SelectField label="For one of your posted needs" optional value={need} onChange={(e) => setNeed(e.target.value)}>
            <option value="">Not linked</option>
            {myNeeds.map((n) => <option key={n.id} value={n.id}>{n.quantity} × {n.title}</option>)}
          </SelectField>
        )}
      </div>
      <TextArea label="What will your team use them for?" rows={3} maxLength={600} value={purpose} error={errors.purpose} hint="Only Parts Bank coordinators read this, alongside your situation. The contributing team never sees it. Be specific, for example “our only drivetrain motor failed”." onChange={(e) => setPurpose(e.target.value)} />
      <Button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Request these parts'}</Button>
    </form>
  )
}

export function OfferDetailPage() {
  const { id = '' } = useParams()
  const { state, me } = useAppState()
  const navigate = useNavigate()
  const { run, busy } = useCommunityCall()
  const offer = offerFor(state, id)
  if (!offer) return <Missing />
  const team = findTeam(state, offer.teamId)
  const own = offer.teamId === me.id && !state.organizerActive
  const mine = openRequestFor(state, offer.id, me.id)
  const need = offer.forNeedId ? state.community.needs.find((n) => n.id === offer.forNeedId) : undefined
  const handovers = state.community.requests.filter((r) => r.offerId === offer.id && (r.status === 'approved' || r.status === 'received'))
  const forOtherTeam = Boolean(need && need.status === 'open' && need.teamId !== me.id && !own)
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <BackLink to={PARTS_ROOT}>Parts Bank</BackLink>
      <PageHeader eyebrow="Parts Bank" title={offer.name} description={`${own ? 'Contributed by your team' : `Contributed by ${team?.name ?? 'a team'}`} · ${offer.area}`}
        actions={own && offer.status === 'listed' && <>
          <ButtonLink variant="secondary" to={`${offerHref(offer.id)}/edit`}>Edit</ButtonLink>
          <Button variant="ghost" disabled={busy} onClick={async () => { if ((await run(() => communityApi.withdrawOffer(offer.id), 'Parts withdrawn', 'Requests still waiting were declined. Approved handovers go ahead.')).ok) navigate(`${PARTS_ROOT}?tab=mine`) }}>Withdraw</Button>
        </>} />
      <Panel title="Details">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Category">{CATEGORY_LABELS[offer.category]}</Fact>
          <Fact label="Condition">{CONDITION_LABELS[offer.condition]}</Fact>
          <Fact label="Available">{offer.status === 'withdrawn' ? 'Withdrawn' : `${offer.available} of ${offer.quantity}`}</Fact>
          <Fact label="Handover">{HANDOVER_LABELS[offer.handover]}</Fact>
        </dl>
        {offer.details && <dl><Fact label="Notes from the team">{offer.details}</Fact></dl>}
        {need && <p className="text-sm text-ink-soft">Offered for the need <Link className="font-medium link" to={needHref(need.id)}>{need.quantity} × {need.title}</Link>{need.teamId === me.id ? ', posted by your team.' : '.'}</p>}
      </Panel>
      {own ? (
        <Panel title="Handovers">
          {handovers.length ? <ul className="space-y-2">{handovers.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-paper px-4 py-3 text-sm">
              <span className="min-w-0 flex-1 font-medium">{r.quantity} to {findTeam(state, r.teamId)?.name ?? 'a team'}</span>
              <RequestTag status={r.status} />
              {r.status === 'approved' && <MessageTeamLink teamId={r.teamId} label="Arrange handover" />}
              {r.status === 'received' && <ButtonLink size="sm" variant="secondary" to={`${LETTERS_ROOT}/new?source=${encodeURIComponent(`parts:${r.id}`)}`}>Ask for a letter</ButtonLink>}
            </li>
          ))}</ul> : <p className="text-sm text-muted">Coordinators review every request. Approved handovers appear here with the receiving team, and a conversation opens so you can arrange it.</p>}
        </Panel>
      ) : !state.organizerActive && (
        <Panel title="Request these parts">
          <PartsGate>
            {mine ? <div className="flex flex-wrap items-center gap-3 text-sm"><RequestTag status={mine.status} /><span className="text-ink-soft">You asked for {mine.quantity}. </span><Link className="font-medium link" to={`${PARTS_ROOT}?tab=mine#${mine.id}`}>See your request</Link>{mine.status === 'requested' && <p className="w-full text-muted">A coordinator compares requests by need. If yours is approved, a conversation with the contributing team opens so you can arrange the handover.</p>}</div>
              : forOtherTeam ? <Notice icon="lock">These parts were offered to the team that posted the need.</Notice>
              : offer.status !== 'listed' || offer.available === 0 ? <Notice>All of these parts have been allocated.</Notice>
              : <RequestForm offer={offer} />}
          </PartsGate>
        </Panel>
      )}
    </div>
  )
}

/** Contribute new parts, or edit listed ones. `?need=` offers them to one posted need. */
export function ContributePage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { state, me } = useAppState()
  const navigate = useNavigate()
  const { run, busy } = useCommunityCall()
  const previous = id ? state.community.offers.find((o) => o.id === id && o.teamId === me.id && o.status === 'listed') : undefined
  const need = !previous && params.get('need') ? state.community.needs.find((n) => n.id === params.get('need') && n.status === 'open' && n.teamId !== me.id) : undefined
  const [form, setForm] = useState({
    name: previous?.name ?? need?.title ?? '', category: (previous?.category ?? need?.category ?? '') as PartsCategory | '', condition: (previous?.condition ?? '') as PartsCondition | '',
    quantity: String(previous?.quantity ?? need?.quantity ?? 1), details: previous?.details ?? '', handover: (previous?.handover ?? 'either') as PartsHandover,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }))
  if (id && !previous) return <Missing />
  const hold = partsHold(state, me)
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <BackLink to={previous ? offerHref(previous.id) : need ? needHref(need.id) : PARTS_ROOT}>{previous ? 'Back to parts' : need ? 'Back to the need' : 'Parts Bank'}</BackLink>
      <PageHeader eyebrow="Parts Bank" title={previous ? 'Edit your parts' : 'Contribute parts'} description="List parts your team can give away. A coordinator matches them with teams that need them; you hand them over in person." />
      {hold ? <Notice icon="lock">{hold}</Notice> : (
        <Panel title="What you can give">
          {need && <Notice icon="info">You are offering parts to {findTeam(state, need.teamId)?.name ?? 'a team'} for “{need.quantity} × {need.title}”. Only that team can request them.</Notice>}
          <form className="space-y-5" noValidate onSubmit={async (e) => {
            e.preventDefault()
            const parsed = offerSchema.safeParse({ ...form, quantity: Number(form.quantity) })
            if (!parsed.success) return setErrors(fieldErrors(parsed.error))
            setErrors({})
            const result = await run(() => communityApi.saveOffer(me.id, parsed.data, need?.id, previous?.id), previous ? 'Changes saved' : 'Parts listed', previous ? undefined : 'Teams in your country can now request them.')
            if (result.ok) navigate(offerHref(result.value))
          }}>
            <TextField label="Part" value={form.name} maxLength={100} error={errors.name} placeholder="For example: goBILDA 5203 motor, 312 RPM" onChange={(e) => set('name', e.target.value)} />
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px]">
              <SelectField label="Category" value={form.category} error={errors.category} hint={form.category ? CATEGORY_HINTS[form.category] : undefined} onChange={(e) => set('category', e.target.value as PartsCategory)}>
                <option value="">Choose a category</option>
                {options(CATEGORY_LABELS).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </SelectField>
              <TextField label="How many" type="number" inputMode="numeric" min={1} max={500} value={form.quantity} error={errors.quantity} onChange={(e) => set('quantity', e.target.value)} />
            </div>
            <ChipGroup label="Condition" single options={options(CONDITION_LABELS)} value={form.condition ? [form.condition] : []} error={errors.condition} onChange={(v) => set('condition', v[0])} />
            <ChipGroup label="Handover" single options={options(HANDOVER_LABELS)} value={[form.handover]} error={errors.handover} hint={`Parts stay with your team in ${me.city} until a coordinator approves a request. Never share a home address.`} onChange={(v) => set('handover', v[0])} />
            <TextArea label="Notes" optional rows={3} maxLength={1000} value={form.details} error={errors.details} hint="Anything a team should know: what is included, known issues, compatible parts." onChange={(e) => set('details', e.target.value)} />
            <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : previous ? 'Save changes' : 'List parts'}</Button><ButtonLink variant="ghost" to={previous ? offerHref(previous.id) : PARTS_ROOT}>Cancel</ButtonLink></div>
          </form>
        </Panel>
      )}
    </div>
  )
}
