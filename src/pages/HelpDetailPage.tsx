import { VerifiedOnly } from '../components/teams/VerifiedOnly'
import { canSeeReview, isReviewableHelp, reviewHref } from '../state/season/selectors'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SaveRequestButton, StatusBadge } from '../components/help/HelpBits'
import { TeamMonogram } from '../components/ui/TeamMonogram'
import { ReportModal } from '../components/teams/ReportModal'
import { locationLabel } from '../components/teams/TeamBits'
import { Button, ButtonLink } from '../components/ui/Button'
import { ChipGroup, Tag } from '../components/ui/Chips'
import { Checkbox, TextArea } from '../components/ui/Field'
import { Icon } from '../components/ui/Icon'
import { Card, EmptyState, Notice } from '../components/ui/Layout'
import { Modal } from '../components/ui/Modal'
import { CodeBlock, RichText } from '../components/ui/RichText'
import { useToast } from '../components/ui/Toast'
import { CATEGORY_SKILLS, HELP_CATEGORIES, MODES, OFFICIAL_SOURCES, SUPPORT_TYPES, labelOf } from '../data/options'
import { newId } from '../lib/id'
import { relativeTime } from '../lib/time'
import { offerSchema, resolutionSchema, validate } from '../lib/validation'
import { useAppState } from '../state/AppState'
import { LETTERS_ROOT } from '../state/community/selectors'
import { canRequest, discoverableTeams, findTeam } from '../state/selectors'
import type { HelpRequest, HelpResponse, SupportType } from '../types'

function Field({ label, children }: { readonly label: string; readonly children: React.ReactNode }) {
  return <section><h2 className="mb-1.5 text-[13px] font-medium text-muted">{label}</h2>{children}</section>
}

function ResolveModal({ request, responses, open, onClose }: { readonly request: HelpRequest; readonly responses: readonly HelpResponse[]; readonly open: boolean; readonly onClose: () => void }) {
  const { state, dispatch } = useAppState()
  const notify = useToast()
  const helpful = responses.filter((r) => r.kind === 'reply')
  const [chosen, setChosen] = useState<string>(helpful[0]?.id ?? '')
  const [summary, setSummary] = useState(request.resolutionSummary ?? '')
  const [publish, setPublish] = useState(false)
  const [error, setError] = useState<string>()
  const submit = () => {
    const r = validate(resolutionSchema, { summary })
    if (!r.ok) return setError(r.errors.summary)
    dispatch({ type: 'resolveHelp', requestId: request.id, responseId: chosen || undefined, summary: r.data.summary, publish })
    notify('Marked as resolved', publish ? 'Your solved summary is now public. Private messages and notes were not included.' : 'The summary stays on this request. You can publish it later.')
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title="Resolve this request" description="Choose the reply that solved it and write a short, reusable summary." footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit}><Icon name="check" /> Mark resolved</Button></>}>
      <div className="space-y-5">
        {helpful.length > 0 && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Which reply solved it?</legend>
            <div className="space-y-1.5">
              {helpful.map((r) => (
                <label key={r.id} className="flex cursor-pointer gap-2.5 rounded-lg border border-line-strong p-2.5 text-sm has-[:checked]:border-ink has-[:checked]:bg-sand/60">
                  <input type="radio" name="solution" checked={chosen === r.id} onChange={() => setChosen(r.id)} className="mt-1 accent-[var(--color-accent)]" />
                  <span><span className="font-medium">{findTeam(state, r.teamId)?.name}</span><span className="line-clamp-2 block text-muted">{r.message}</span></span>
                </label>
              ))}
              <label className="flex cursor-pointer gap-2.5 rounded-lg border border-line-strong p-2.5 text-sm has-[:checked]:border-ink has-[:checked]:bg-sand/60"><input type="radio" name="solution" checked={chosen === ''} onChange={() => setChosen('')} className="mt-0.5 accent-[var(--color-accent)]" /> We solved it another way</label>
            </div>
          </fieldset>
        )}
        <TextArea label="Resolution summary" rows={4} value={summary} onChange={(e) => { setSummary(e.target.value); setError(undefined) }} error={error} hint="What was wrong and what fixed it, in a few sentences. Use ``` for code." />
        <Checkbox checked={publish} onChange={setPublish} label="Publish this summary as a reusable public solution" description="Only this summary is published. Private messages and connection notes are never exposed." />
      </div>
    </Modal>
  )
}

function OwnerPanel({ request, responses }: { readonly request: HelpRequest; readonly responses: readonly HelpResponse[] }) {
  const { state, dispatch } = useAppState()
  const notify = useToast()
  const [resolving, setResolving] = useState(false)
  const skills = CATEGORY_SKILLS[request.category]
  const helpers = discoverableTeams(state).filter((t) => t.offers.some((s) => skills.includes(s))).slice(0, 3)
  const setStatus = (status: HelpRequest['status'], message: string) => { dispatch({ type: 'setHelpStatus', id: request.id, status }); notify(message) }
  return (
    <Card className="space-y-4 p-5">
      <p className="font-medium">This is your request</p>
      <div className="flex flex-wrap gap-2">
        {(request.status === 'open' || request.status === 'in-progress') && <Button onClick={() => setResolving(true)}><Icon name="check" /> Mark resolved</Button>}
        {request.status === 'open' && <Button variant="secondary" onClick={() => setStatus('in-progress', 'Marked as in progress')}>Mark in progress</Button>}
        {(request.status === 'open' || request.status === 'in-progress') && <Button variant="ghost" onClick={() => setStatus('closed', 'Request closed')}>Close without a solution</Button>}
        {(request.status === 'resolved' || request.status === 'closed' || request.status === 'in-progress') && <Button variant="secondary" onClick={() => setStatus('open', 'Request reopened')}>Reopen</Button>}
      </div>
      {request.status === 'resolved' && request.resolutionSummary && (
        <Checkbox checked={Boolean(request.solutionPublished)} onChange={(v) => { dispatch({ type: 'setSolutionPublished', requestId: request.id, publish: v }); notify(v ? 'Solution published' : 'Solution unpublished') }} label="Publish the solved summary publicly" description="Reusable by other teams. Never includes private messages or notes." />
      )}
      {helpers.length > 0 && (
        <div className="border-t border-line pt-4">
          <p className="mb-2 text-[13px] font-medium text-muted">Teams that list this skill</p>
          <ul className="space-y-1.5">{helpers.map((t) => <li key={t.id}><Link to={`/teams/${t.id}`} className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-sm hover:bg-sand"><TeamMonogram name={t.name} className="size-6 text-[11px]" /><span className="font-medium">{t.name}</span><span className="text-muted">· {locationLabel(t)}</span></Link></li>)}</ul>
        </div>
      )}
      <ResolveModal key={request.id + responses.length} request={request} responses={responses} open={resolving} onClose={() => setResolving(false)} />
    </Card>
  )
}

function ReplyPanel({ request }: { readonly request: HelpRequest }) {
  const { state, me, dispatch } = useAppState()
  const notify = useToast()
  const owner = findTeam(state, request.teamId)
  const [message, setMessage] = useState('')
  const [kind, setKind] = useState<'reply' | 'question'>('reply')
  const [supportType, setSupportType] = useState<SupportType>('one-time')
  const [connect, setConnect] = useState(false)
  const [error, setError] = useState<string>()
  const connectCheck = canRequest(state, me.id, request.teamId, supportType)

  if (request.status === 'closed') return <Notice>This request is closed. You can still save it for reference.</Notice>
  if (request.status === 'resolved') return <Notice>This request is resolved. You can still save it for reference.</Notice>

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const result = validate(offerSchema, { message })
    if (!result.ok) return setError(result.errors.message)
    const now = new Date().toISOString()
    const response: HelpResponse = { id: newId('resp'), requestId: request.id, teamId: me.id, kind, message: result.data.message, createdAt: now }
    if (kind === 'reply' && connect && connectCheck.ok) {
      dispatch({ type: 'offerHelp', response, connection: { id: newId('conn'), fromTeamId: me.id, toTeamId: request.teamId, topic: CATEGORY_SKILLS[request.category][0], goal: request.title, supportType, preferredTimes: 'To be agreed', intro: result.data.message.slice(0, 600), createdAt: now, status: 'pending', helpRequestId: request.id, notes: [], checkIns: [], tasks: [], reminders: [], history: [] } })
      notify('Reply posted', `Your reply is posted and a connection request to ${owner?.name ?? 'the team'} is in your dashboard.`)
    } else {
      dispatch({ type: 'addHelpReply', response })
      notify(kind === 'question' ? 'Clarifying question posted' : 'Reply posted', 'Teams that can see this request can read it.')
    }
    setMessage('')
    setError(undefined)
  }

  return (
    <VerifiedOnly>
    <Card className="p-5">
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="font-medium">Reply as {me.name}</p>
        <ChipGroup label="Type of reply" options={[{ id: 'reply', label: 'Helpful reply' }, { id: 'question', label: 'Clarifying question' }]} value={[kind]} single size="sm" onChange={([v]) => setKind(v)} />
        <TextArea label={kind === 'question' ? 'Your question' : 'Your reply'} rows={5} value={message} onChange={(e) => { setMessage(e.target.value); setError(undefined) }} error={error} placeholder={kind === 'question' ? 'What would you need to know to help?' : 'What have you seen work? Use ``` to share code.'} hint="Public. Community advice, not an official ruling." />
        {kind === 'reply' && (
          <div className="space-y-2">
            <Checkbox checked={connect && connectCheck.ok} onChange={setConnect} label={`Also offer a connection to ${owner?.name ?? 'this team'}`} description={connectCheck.ok ? 'Adds a pending request to both dashboards so you can arrange a call.' : connectCheck.reason} />
            {connect && connectCheck.ok && <ChipGroup label="What you can offer" options={SUPPORT_TYPES} value={[supportType]} single size="sm" onChange={([v]) => setSupportType(v)} />}
          </div>
        )}
        <Button type="submit" className="w-full">{kind === 'question' ? 'Post question' : 'Post reply'}</Button>
      </form>
    </Card>
    </VerifiedOnly>
  )
}

export function HelpDetailPage() {
  const { id = '' } = useParams()
  const { state, me, dispatch } = useAppState()
  const [reporting, setReporting] = useState(false)
  const request = state.helpRequests.find((r) => r.id === id)
  if (!request) return <EmptyState icon="message" title="Request not found" body={'It may have been removed, or its team may be waiting for verification.'} action={<ButtonLink to="/help">Back to Help Board</ButtonLink>} />

  const team = findTeam(state, request.teamId)
  const responses = state.helpResponses.filter((r) => r.requestId === request.id)
  const mine = request.teamId === me.id
  const rules = request.category === 'rules'
  const linked = state.season.reviews.find((r) => r.helpId === request.id && canSeeReview(r, state.organizerActive ? '' : me.id))
  const canConvert = mine && !state.organizerActive && isReviewableHelp(request)

  return (
    <div>
      <Link to="/help" className="mb-5 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><Icon name="chevron" className="size-3.5 rotate-180" /> Help Board</Link>
      <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
        <article>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={request.status} />
            <Tag>{labelOf(HELP_CATEGORIES, request.category)}</Tag>
            {request.season && <Tag tone="outline">Season {request.season}</Tag>}
            <span className="ml-auto"><SaveRequestButton requestId={request.id} /></span>
          </div>
          <h1 className="mt-3 text-3xl font-medium">{request.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
            {team && <Link to={`/teams/${team.id}`} className="font-medium text-ink-soft hover:text-accent">{team.name}</Link>}
            <span aria-hidden="true">·</span><span>Posted {relativeTime(request.createdAt)}</span>
            <span aria-hidden="true">·</span><span>{request.language}{team ? ` · ${team.timeZone.split('/').pop()?.replace('_', ' ')} time` : ''}</span>
            <span aria-hidden="true">·</span><span>{labelOf(MODES, request.mode)}</span>
            {request.supportType !== 'any' && <><span aria-hidden="true">·</span><span>Wants: {labelOf(SUPPORT_TYPES, request.supportType).toLowerCase()}</span></>}
          </p>

          {(linked || canConvert) && <div className="mt-4">
            <ButtonLink variant="secondary" size="sm" to={linked ? reviewHref(linked.id) : `/collaborate/reviews/new?help=${request.id}`}>{linked ? 'Open linked design review' : 'Turn into a design review'}</ButtonLink>
          </div>}

          {rules && (
            <div className="mt-5"><Notice icon="info" tone="accent">
              <strong>Community advice, not an official ruling.</strong> This question is about the {request.season ?? 'unspecified'} season. Replies are other teams’ opinions. Check the official source for that season before relying on any answer.
              <span className="mt-1 flex flex-wrap gap-x-4">{OFFICIAL_SOURCES.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="font-medium underline">{s.label}</a>)}</span>
            </Notice></div>
          )}

          {request.status === 'resolved' && request.resolutionSummary && (
            <section className="mt-6 rounded-2xl border border-ok/30 bg-ok-soft/50 p-5" aria-labelledby="resolution-h">
              <h2 id="resolution-h" className="flex items-center gap-2 font-medium text-ok"><Icon name="check" className="size-5" /> Resolved: summary</h2>
              <RichText body={request.resolutionSummary} className="mt-2 text-ink" />
              <p className="mt-2 text-[13px] text-muted">{request.solutionPublished ? 'Published as a reusable solution with the requester’s permission. Community advice, not an official ruling.' : 'Not published as a reusable solution. Only visible on this request.'}</p>
            </section>
          )}

          <div className="mt-6 space-y-6 rounded-2xl border border-line bg-card p-6 shadow-card">
            <Field label="Background"><p className="leading-relaxed text-ink">{request.description}</p></Field>
            {request.expected && <Field label="Expected behaviour"><p className="leading-relaxed text-ink-soft">{request.expected}</p></Field>}
            {request.actual && <Field label="Actual behaviour"><p className="leading-relaxed text-ink-soft">{request.actual}</p></Field>}
            <Field label="Already tried"><p className="leading-relaxed text-ink-soft">{request.tried}</p></Field>
            {request.repoUrl && <Field label="Code or file link"><RichText body={request.repoUrl} /></Field>}
            {request.errorOutput && <Field label="Error output"><CodeBlock language="text" code={request.errorOutput} /></Field>}
            {(request.hardware || request.environment || request.sdkVersion || request.libraries) ? (
              <Field label="Setup">
                <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                  {request.hardware && <div><dt className="text-muted">Hardware</dt><dd className="font-medium">{request.hardware}</dd></div>}
                  {request.environment && <div><dt className="text-muted">Environment</dt><dd className="font-medium">{request.environment}</dd></div>}
                  {request.sdkVersion && <div><dt className="text-muted">SDK version</dt><dd className="font-medium">{request.sdkVersion}</dd></div>}
                  {request.libraries && <div><dt className="text-muted">Libraries</dt><dd className="font-medium">{request.libraries}</dd></div>}
                </dl>
              </Field>
            ) : request.context ? <Field label="Technical context"><p className="font-mono text-sm text-ink-soft">{request.context}</p></Field> : null}
            {request.availabilityNote && <Field label="Availability for a call"><p className="text-ink-soft">{request.availabilityNote}</p></Field>}
          </div>

          <section className="mt-8" aria-labelledby="responses-heading">
            <h2 id="responses-heading" className="text-lg font-medium">Replies and questions from teams</h2>
            {responses.length === 0 ? (
              <div className="mt-3"><EmptyState icon="message" title="No replies yet" body={mine ? 'Teams that list this skill are shown on the right.' : 'Be the first to help: use the reply form on this page.'} /></div>
            ) : (
              <ul className="mt-3 space-y-3">
                {responses.map((r) => {
                  const by = findTeam(state, r.teamId)
                  const isSolution = request.acceptedResponseId === r.id
                  return (
                    <li key={r.id} className={`flex gap-3 rounded-xl border p-4 ${isSolution ? 'border-ok/40 bg-ok-soft/40' : 'border-line bg-card'}`}>
                      <TeamMonogram name={by?.name ?? '?'} className="size-8 text-[11px]" />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"><span className="font-medium">{by?.name}</span><span className="text-muted">· {relativeTime(r.createdAt)}{by?.id === me.id ? ' · you' : ''}</span>
                          {r.kind === 'question' && <Tag tone="warn">Clarifying question</Tag>}
                          {isSolution && <Tag tone="ok"><Icon name="check" className="size-3" /> Selected solution</Tag>}
                          {r.helpful && !isSolution && <Tag tone="ok">Marked helpful</Tag>}
                        </p>
                        <RichText body={r.message} className="mt-1 text-ink-soft" />
                        {!mine && !state.organizerActive && r.teamId === me.id && r.kind === 'reply' && (r.helpful || isSolution) && (
                          <Link to={`${LETTERS_ROOT}/new?source=help:${request.id}`} className="mt-1.5 mr-3 inline-block text-[13px] font-medium link">Ask {team?.name ?? 'this team'} for an acknowledgement letter</Link>
                        )}
                        {mine && r.kind === 'reply' && r.teamId !== me.id && request.status !== 'closed' && (
                          <button type="button" onClick={() => dispatch({ type: 'markHelpful', responseId: r.id })} className="mt-1.5 text-[13px] font-medium link">{r.helpful ? 'Remove helpful mark' : 'Mark as helpful'}</button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </article>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {mine ? <OwnerPanel request={request} responses={responses} /> : <ReplyPanel request={request} />}
          {mine && request.status !== 'closed' && request.status !== 'resolved' && <ReplyPanel request={request} />}
          <Notice icon="users">Keep answers on the platform or in coach-approved channels. Never share personal contact details in replies.</Notice>
          {!mine && <Button variant="ghost" size="sm" onClick={() => setReporting(true)}><Icon name="flag" /> Report this request</Button>}
        </aside>
      </div>
      <ReportModal target={{ kind: 'help-request', id: request.id, teamId: request.teamId, label: 'this request' }} open={reporting} onClose={() => setReporting(false)} />
    </div>
  )
}
