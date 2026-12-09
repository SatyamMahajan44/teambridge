import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { LetterFields } from '../components/letters/LetterFields'
import type { LetterDraftForm } from '../components/letters/LetterFields'
import { LetterPreview } from '../components/letters/LetterPreview'
import { LogoField } from '../components/letters/LogoField'
import { BackLink, Panel } from '../components/season/Shared'
import { Button, ButtonLink } from '../components/ui/Button'
import { TextArea } from '../components/ui/Field'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { SearchSelect } from '../components/ui/SearchSelect'
import { SelectField } from '../components/ui/Field'
import { communityApi, useCommunityCall } from '../live/communityApi'
import { fieldErrors, letterSchema } from '../lib/communityValidation'
import { draftLetter } from '../lib/letterDraft'
import { useAppState } from '../state/AppState'
import { draftFor, letterSources } from '../state/community/letterSources'
import { LETTER_KIND_LABELS, LETTERS_ROOT, letterHold, letterHref } from '../state/community/selectors'
import { findTeam } from '../state/selectors'

const OUTREACH = 'outreach'
const today = () => new Date().toISOString().slice(0, 10)
const EMPTY: LetterDraftForm = { title: '', body: '', periodStart: '', periodEnd: '' }

/** Ask a team you helped for an acknowledgement letter, starting from a TeamBridge record. */
export function NewLetterPage() {
  const { state, me } = useAppState()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { run, busy } = useCommunityCall()
  const sources = useMemo(() => letterSources(state, me.id), [state, me.id])
  const asked = state.community.letters.some((l) => l.requesterTeamId === me.id && l.source && (l.status === 'requested' || l.status === 'signed'))
  const initial = sources.find((s) => s.key === params.get('source'))
  const [choice, setChoice] = useState(initial?.key ?? '')
  const [outreachTeam, setOutreachTeam] = useState('')
  const [form, setForm] = useState<LetterDraftForm>(() => (initial ? { ...draftFor(state, me.id, initial), periodStart: initial.periodStart, periodEnd: initial.periodEnd } : EMPTY))
  const [note, setNote] = useState('')
  const [logo, setLogo] = useState<string>()
  const [errors, setErrors] = useState<Record<string, string>>({})

  const hold = letterHold(state.organizerActive, me.verification)
  const option = sources.find((s) => s.key === choice)
  const recipientId = choice === OUTREACH ? outreachTeam : option?.recipientTeamId ?? ''
  const recipient = findTeam(state, recipientId)
  const kind = choice === OUTREACH ? 'outreach' : option?.kind
  const teams = state.teams.filter((t) => t.id !== me.id && t.verification !== 'pending' && t.verification !== 'suspended')
    .map((t) => ({ id: t.id, label: t.name, hint: [t.number && `#${t.number}`, t.city, t.country].filter(Boolean).join(' · '), keywords: t.number }))

  const choose = (key: string) => {
    setChoice(key)
    setErrors({})
    const next = sources.find((s) => s.key === key)
    if (next) setForm({ ...draftFor(state, me.id, next), periodStart: next.periodStart, periodEnd: next.periodEnd })
    else if (key === OUTREACH) draftOutreach(outreachTeam)
    else setForm(EMPTY)
  }
  const draftOutreach = (teamId: string) => {
    const d = draftLetter({ helper: me.name, helped: findTeam(state, teamId)?.name ?? 'our team', periodStart: today(), periodEnd: today(), facts: { kind: 'outreach' } })
    setForm({ title: d.title, body: d.body, periodStart: today(), periodEnd: today() })
  }

  if (hold) return <div className="mx-auto max-w-3xl space-y-5"><BackLink to={LETTERS_ROOT}>Acknowledgement letters</BackLink><Notice icon="lock">{hold}</Notice></div>

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const problems: Record<string, string> = {}
    if (!kind) problems.source = 'Choose what the letter is about.'
    if (choice === OUTREACH && !outreachTeam) problems.team = 'Choose the team you worked with.'
    const parsed = letterSchema.safeParse(form)
    if (!parsed.success) Object.assign(problems, fieldErrors(parsed.error))
    if (Object.keys(problems).length > 0 || !parsed.success || !kind) return setErrors(problems)
    setErrors({})
    const result = await run(() => communityApi.requestLetter({
      requester: me.id, recipient: recipientId, kind, ...parsed.data, sourceKind: option?.source.kind, sourceId: option?.source.id, note, logo,
    }), 'Letter request sent', `${recipient?.name ?? 'The team'} can now review, edit and sign it.`)
    if (result.ok) navigate(letterHref(result.value))
  }

  return (
    <div className="space-y-5">
      <BackLink to={LETTERS_ROOT}>Acknowledgement letters</BackLink>
      <PageHeader eyebrow="Acknowledgement letters" title="Ask for a letter"
        description="Choose how your team helped. TeamBridge drafts the letter from that record; the team you helped checks it, adds their own words and signs it." />
      <form noValidate onSubmit={submit} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Panel title="What the letter is about">
            {sources.length === 0 && <Notice icon="info">{asked
              ? <>Every recorded activity of your team already has a letter, waiting or signed. See them under <Link className="font-medium link" to={`${LETTERS_ROOT}?tab=asked`}>Requested by your team</Link>. </>
              : 'There is no finished mentorship, helpful answer, workshop, design review feedback or Parts Bank donation from your team to another verified team yet. '}
              You can still ask for a letter about an outreach activity you ran together.</Notice>}
            <SelectField label="Activity" value={choice} error={errors.source} onChange={(e) => choose(e.target.value)}
              hint={option ? `${LETTER_KIND_LABELS[option.kind]} for ${findTeam(state, option.recipientTeamId)?.name ?? 'a team'}` : 'Only activity recorded on TeamBridge can be chosen, so the letter stays factual.'}>
              <option value="">Choose an activity</option>
              {sources.length > 0 && <optgroup label="Recorded on TeamBridge">{sources.map((s) => <option key={s.key} value={s.key}>{s.label} · {findTeam(state, s.recipientTeamId)?.name ?? 'a team'}</option>)}</optgroup>}
              <optgroup label="Not recorded on TeamBridge"><option value={OUTREACH}>An outreach activity with another team</option></optgroup>
            </SelectField>
            {choice === OUTREACH && (
              <SearchSelect label="Team you worked with" options={teams} value={outreachTeam} error={errors.team} placeholder="Search by team name or number"
                hint="The letter will say it is not linked to a TeamBridge record."
                onChange={(id) => { setOutreachTeam(id); draftOutreach(id) }} />
            )}
          </Panel>
          {kind && (
            <Panel title="Draft">
              <LetterFields form={form} errors={errors} voice="requester" onChange={setForm} />
              <LogoField label="Your team’s logo" value={logo} onChange={setLogo} />
              <TextArea label={`Note to ${recipient?.name ?? 'the team'}`} optional rows={3} maxLength={600} value={note}
                hint="For example, what the letter is for and when you need it." onChange={(e) => setNote(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={busy || !recipientId}>{busy ? 'Sending…' : 'Send request'}</Button>
                <ButtonLink variant="ghost" to={LETTERS_ROOT}>Cancel</ButtonLink>
              </div>
            </Panel>
          )}
        </div>
        {kind && recipient ? (
          <div className="space-y-2 lg:sticky lg:top-20">
            <p className="text-sm text-muted">Preview · what {recipient.name} will review</p>
            <LetterPreview kindLabel={LETTER_KIND_LABELS[kind]} {...form}
              recipient={{ name: recipient.name, number: recipient.number, place: `${recipient.city}, ${recipient.country}` }}
              requester={{ name: me.name, number: me.number, logo }} />
          </div>
        ) : (
          <EmptyState icon="edit" title="Your letter will appear here" body="Choose an activity to see the first draft." />
        )}
      </form>
    </div>
  )
}
