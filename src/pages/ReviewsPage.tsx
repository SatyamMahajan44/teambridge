import { VerifiedOnly } from '../components/teams/VerifiedOnly'
import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { AttachmentList } from '../components/messages/AttachmentList'
import { MeetingPanel } from '../components/connections/MeetingPanel'
import { ReviewEditor, ReviewPostForm, ReviewResultForm } from '../components/season/ReviewForms'
import { BackLink, ExternalLink, Fact, Panel, SummaryCard } from '../components/season/Shared'
import { FEEDBACK_FIELDS } from '../components/season/reviewFields'
import { timestamp } from '../components/season/formValues'
import { Button, ButtonLink } from '../components/ui/Button'
import { Tag } from '../components/ui/Chips'
import { SelectField, TextField } from '../components/ui/Field'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { Modal } from '../components/ui/Modal'
import { RichText } from '../components/ui/RichText'
import { useToast } from '../components/ui/Toast'
import { formatInZone } from '../lib/time'
import { useAppState } from '../state/AppState'
import { canSeeReview, isReviewableHelp, matchesWords, publicReview, relevantTeams, REVIEW_CATEGORIES, REVIEW_SKILLS, REVIEW_STATUS, REVIEW_TRANSITIONS, reviewAcceptsFeedback, reviewHref, reviewMeetingContexts, followupHref } from '../state/season/selectors'
import { findTeam, isBlockedBetween, postingHold } from '../state/selectors'
import type { DesignReview, FeedbackField, ReviewCategory, ReviewPost } from '../state/season/types'

const ROOT = '/collaborate/reviews'

export function ReviewListPage() {
  const { state, me } = useAppState()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [view, setView] = useState('all')
  const viewer = state.organizerActive ? '' : me.id
  const reviews = state.season.reviews.filter((r) => canSeeReview(r, viewer)
    && (publicReview(r) || r.teamId === me.id || r.invited.some((i) => i.teamId === me.id))
    && (!category || category === r.category)
    && (view === 'all' || (view === 'mine' && r.teamId === me.id) || (view === 'saved' && r.saved.includes(me.id)) || (view === 'following' && r.followers.includes(me.id)))
    && matchesWords(search, [r.title, r.question, r.language, REVIEW_CATEGORIES[r.category]]))
  return <div className="space-y-5">
    <BackLink to="/collaborate">Collaborate</BackLink>
    <PageHeader eyebrow="Collaborate" title="Design Reviews" description="Share an existing design or experiment and ask other teams what to examine or test next."
      actions={!state.organizerActive && <ButtonLink to={`${ROOT}/new`}>Request a design review</ButtonLink>} />
    <div className="grid gap-3 sm:grid-cols-3">
      <TextField label="Search reviews" value={search} onChange={(e) => setSearch(e.target.value)} />
      <SelectField label="Category" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{Object.entries(REVIEW_CATEGORIES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</SelectField>
      <SelectField label="Show" value={view} onChange={(e) => setView(e.target.value)}><option value="all">All visible reviews</option><option value="mine">My team's reviews</option><option value="saved">Saved reviews</option><option value="following">Following</option></SelectField>
    </div>
    {reviews.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{reviews.map((r) => <SummaryCard key={r.id} href={reviewHref(r.id)} title={r.title} action="Open review">
      <div className="flex flex-wrap gap-1.5"><Tag>{REVIEW_STATUS[r.status]}</Tag><Tag>{r.visibility === 'private' ? 'Private' : 'Public'}</Tag></div>
      <p>{r.question}</p><p>{findTeam(state, r.teamId)?.name} · {REVIEW_CATEGORIES[r.category]} · {r.language}</p>
    </SummaryCard>)}</div> : <EmptyState title="No reviews match" body="Try another category or clear your search." />}
  </div>
}

export function EditReviewPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { state, me } = useAppState()
  const review = state.season.reviews.find((r) => r.id === id && r.teamId === me.id && r.status !== 'archived')
  const helpId = params.get('help')
  const help = state.helpRequests.find((r) => r.id === helpId && r.teamId === me.id && isReviewableHelp(r))
  const linked = help && state.season.reviews.find((r) => r.helpId === help.id)
  const category = params.get('category') as ReviewCategory | null
  if (state.organizerActive || (id && !review) || (helpId && !help)) return <MissingReview />
  if (linked && !id) return <EmptyState title="This Help Board request already has a review" action={<ButtonLink to={reviewHref(linked.id)}>Open linked review</ButtonLink>} />
  return <div className="mx-auto max-w-4xl space-y-5">
    <BackLink to={review ? reviewHref(review.id) : help ? `/help/${help.id}` : ROOT}>{review ? 'Back to review' : help ? 'Back to help request' : 'All design reviews'}</BackLink>
    <PageHeader eyebrow="Design Reviews" title={review ? 'Edit design review' : 'Request a design review'} description="Ask a specific question about an approach your team has already started exploring." />
    <Panel title="Review details"><ReviewEditor key={review?.id ?? help?.id ?? 'new'} review={review} help={help} defaultGoal={params.get('goal')?.slice(0, 2000)} defaultCategory={category && Object.hasOwn(REVIEW_CATEGORIES, category) ? category : undefined} /></Panel>
  </div>
}

function MissingReview() {
  return <EmptyState title="Review unavailable" body="You can open public reviews and any private review shared with your team." action={<ButtonLink to={ROOT}>Browse design reviews</ButtonLink>} />
}

export function ReviewDetailPage() {
  const { id } = useParams()
  const { state, me } = useAppState()
  const review = state.season.reviews.find((r) => r.id === id && canSeeReview(r, state.organizerActive ? '' : me.id))
  return review ? <ReviewWorkspace key={review.id} review={review} /> : <MissingReview />
}

function ReviewerPicker({ review }: { review: DesignReview }) {
  const { state, me, dispatch } = useAppState()
  const notify = useToast()
  const [target, setTarget] = useState('')
  const [mode, setMode] = useState<'async' | 'live'>('async')
  const { category, language } = review
  const matches = useMemo(() => relevantTeams(state, me, REVIEW_SKILLS[category], language), [state, me, category, language])
  const activeTarget = state.teams.find((t) => t.id === target)
  const pickerTeams = state.teams.filter((t) => t.id !== me.id && !isBlockedBetween(state, me.id, t.id))
    .sort((a, b) => Number(review.offers.includes(b.id)) - Number(review.offers.includes(a.id)) || a.name.localeCompare(b.name))
  return <Panel title="Find reviewers">
    {review.invited.length > 0 && <p className="text-sm text-muted">Invited teams · {review.invited.map((i) => `${findTeam(state, i.teamId)?.name} (${i.mode === 'live' ? 'live' : 'asynchronous'})`).join(', ')}</p>}
    {review.offers.length > 0 && <p className="text-sm text-muted">Offered feedback · {review.offers.map((id) => findTeam(state, id)?.name).join(', ')}</p>}
    <ul className="space-y-2">{matches.map((match) => <li key={match.team.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sand p-3">
      <div><Link to={`/teams/${match.team.id}`} className="font-medium link">{match.team.name}</Link><p className="text-sm text-muted">
        {match.reasons.find((r) => r.kind === 'help')?.text} · {match.sharedLanguages.join(', ') || 'No preferred language listed'} · {match.overlap.hasOverlap ? 'Listed live overlap' : 'Try asynchronous feedback'}
      </p></div>
      <Button size="sm" variant="secondary" onClick={() => setTarget(match.team.id)}>Select {match.team.name}</Button>
    </li>)}</ul>
    {!matches.length && <p className="text-sm text-muted">No teams with matching skills and one-time help capacity are listed.</p>}
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
      e.preventDefault()
      if (!activeTarget || review.invited.some((i) => i.teamId === target && (i.mode === mode || i.mode === 'live'))) return
      dispatch({ type: 'reviewInvite', id: review.id, teamId: target, mode, at: timestamp() })
      notify(`Review requested from ${activeTarget.name}`)
      setTarget('')
    }}>
      <SelectField label="Team to invite" required value={target} onChange={(e) => setTarget(e.target.value)}><option value="">Choose a team</option>{pickerTeams.map((t) => <option key={t.id} value={t.id}>{t.name}{review.offers.includes(t.id) ? ' · offered' : ''}</option>)}</SelectField>
      <SelectField label="Review format" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}><option value="async">Asynchronous feedback</option><option value="live">Live review session</option></SelectField>
      <Button className="justify-self-start" type="submit" disabled={!target || review.invited.some((i) => i.teamId === target && (i.mode === mode || i.mode === 'live'))}>Request feedback</Button>
    </form>
  </Panel>
}

function ReviewWorkspace({ review }: { review: DesignReview }) {
  const { state, me, dispatch } = useAppState()
  const notify = useToast()
  const [post, setPost] = useState<ReviewPost | 'new' | null>(null)
  const [result, setResult] = useState(false)
  const team = findTeam(state, review.teamId)
  const owner = review.teamId === me.id
  const editable = reviewAcceptsFeedback(review) && !state.organizerActive
  const mayPost = editable && !isBlockedBetween(state, me.id, review.teamId)
  const invitation = review.invited.find((i) => i.teamId === me.id)
  const sessions = reviewMeetingContexts(state, review, me.id)
  const followups = state.season.followups.filter((f) => f.published && (f.source.kind === 'review' && f.source.id === review.id || f.source.kind === 'feedback' && f.source.reviewId === review.id) && review.visibility === 'public' && review.status !== 'draft')

  return <div className="mx-auto max-w-5xl space-y-5">
    <BackLink to={ROOT}>All design reviews</BackLink>
    <PageHeader eyebrow={REVIEW_CATEGORIES[review.category]} title={review.title} description={<>Requested by <Link className="font-medium link" to={`/teams/${review.teamId}`}>{team?.name ?? 'Team'}</Link> · {review.language}</>}
      actions={!state.organizerActive && <>{owner && review.status !== 'archived' && <ButtonLink variant="secondary" to={`${reviewHref(review.id)}/edit`}>Edit review</ButtonLink>}
        <Button variant="secondary" aria-pressed={review.saved.includes(me.id)} onClick={() => dispatch({ type: 'reviewToggle', id: review.id, key: 'saved' })}>{review.saved.includes(me.id) ? 'Saved' : 'Save review'}</Button>
        {!owner && <Button variant="secondary" aria-pressed={review.followers.includes(me.id)} onClick={() => dispatch({ type: 'reviewToggle', id: review.id, key: 'followers' })}>{review.followers.includes(me.id) ? 'Following updates' : 'Follow updates'}</Button>}
      </>} />
    <div className="flex flex-wrap gap-2"><Tag>{REVIEW_STATUS[review.status]}</Tag><Tag>{review.visibility === 'public' ? 'Public' : 'Private · invited teams only'}</Tag>{review.due && <Tag>Feedback by {review.due}</Tag>}</div>
    {review.visibility === 'private' && <Notice icon="lock">Private review: only your team and the teams you invite can see it.</Notice>}
    {invitation && <Notice tone="accent">Your team was invited to give {invitation.mode === 'live' ? 'feedback in a live review session' : 'asynchronous feedback'}.</Notice>}
    <Panel title="Design brief">
      <dl className="grid gap-4 sm:grid-cols-2">
        <Fact label="Question or decision">{review.question}</Fact><Fact label="Goal">{review.goal}</Fact><Fact label="Current approach">{review.approach}</Fact>
        <Fact label="Constraints">{review.constraints}</Fact><Fact label="Alternatives considered">{review.alternatives}</Fact><Fact label="Tests so far">{review.tests}</Fact>
        <Fact label="Observations">{review.observations}</Fact><Fact label="Season">{review.season}</Fact><Fact label="Software and library versions">{review.versions}</Fact>
      </dl>
      {review.links.length > 0 && <><ul className="space-y-1 text-sm">{review.links.map((url) => <li key={url}><ExternalLink url={url} /></li>)}</ul>
        <p className="text-sm text-muted">Check the original team’s permissions before copying or redistributing designs.</p></>}
      {review.attachments.length > 0 && <AttachmentList items={review.attachments} />}
      {review.helpId && <ButtonLink to={`/help/${review.helpId}`} variant="secondary" size="sm">Open linked Help Board request</ButtonLink>}
      {owner && !state.organizerActive && <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        {REVIEW_TRANSITIONS[review.status].filter((status) => status !== 'open' || Boolean(review.goal && review.approach && review.question)).map((status) =>
          <Button key={status} variant="secondary" size="sm" onClick={() => {
            dispatch({ type: 'reviewStatus', id: review.id, status, at: timestamp() })
            notify(`Review status updated · ${REVIEW_STATUS[status]}`)
          }}>{status === 'open' && review.status !== 'draft' ? 'Reopen review' : status === 'completed' ? 'Complete review' : status === 'archived' ? 'Archive review' : REVIEW_STATUS[status]}</Button>
        )}
      </div>}
    </Panel>
    {owner && editable && <ReviewerPicker review={review} />}
    {sessions.length > 0 && !state.organizerActive && <Panel title="Live review sessions">
      {sessions.map((c) => {
        const partner = findTeam(state, owner ? c.toTeamId : c.fromTeamId)
        return partner && <div key={c.id} className="space-y-2"><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{partner.name}</p><ButtonLink to={`/messages/new/${partner.id}`} size="sm" variant="ghost">Message team</ButtonLink></div><MeetingPanel connection={c} partner={partner} /></div>
      })}
    </Panel>}
    <Panel title="Feedback and questions" actions={mayPost && <div className="flex flex-wrap gap-2">
      {!owner && <Button size="sm" variant="secondary" disabled={review.offers.includes(me.id) || Boolean(postingHold(state))} onClick={() => { dispatch({ type: 'reviewOffer', id: review.id, at: timestamp() }); notify('Offered to review') }}>{review.offers.includes(me.id) ? 'Review offered' : 'Offer a review'}</Button>}
      <Button size="sm" onClick={() => setPost('new')}>{owner ? 'Ask a follow-up' : 'Give feedback or ask a question'}</Button>
    </div>}>
      {!review.feedback.length && <p className="text-sm text-muted">No responses yet.</p>}
      <ol className="space-y-3">{review.feedback.map((p) => {
        const parent = review.feedback.find((x) => x.id === p.replyTo)
        return <li key={p.id} id={p.id} className="scroll-mt-24 space-y-2 rounded-xl border border-line bg-paper p-4">
          <p className="text-sm"><strong>{findTeam(state, p.teamId)?.name}</strong> · <span className="text-muted">{p.kind === 'question' ? 'Question' : p.kind === 'feedback' ? 'Feedback' : 'Reply'} · {formatInZone(p.at, me.timeZone)}</span></p>
          {parent && <a className="text-sm link" href={`#${parent.id}`}>In reply to {findTeam(state, parent.teamId)?.name}</a>}
          {p.body && <RichText body={p.body} />}
          {p.structure && <dl className="space-y-2">{Object.entries(FEEDBACK_FIELDS).map(([k, label]) => <Fact key={k} label={label}>{p.structure?.[k as FeedbackField]}</Fact>)}</dl>}
          <div className="flex flex-wrap gap-2">
            {p.helpful && <Tag>Marked helpful</Tag>}
            {owner && !state.organizerActive && p.kind === 'feedback' && <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'reviewHelpful', id: review.id, postId: p.id })}>{p.helpful ? 'Remove helpful mark' : 'Mark helpful'}</Button>}
            {review.visibility === 'public' && review.status !== 'draft' && !state.organizerActive && p.kind === 'feedback' && p.teamId !== me.id && <ButtonLink size="sm" variant="ghost" to={`/collaborate/follow-ups/new?review=${review.id}&feedback=${p.id}`}>Share how you tried this</ButtonLink>}
            {mayPost && !isBlockedBetween(state, me.id, p.teamId) && <Button size="sm" variant="ghost" onClick={() => setPost(p)}>Reply</Button>}
          </div>
        </li>
      })}</ol>
    </Panel>
    <Panel title="Changes and test results" actions={owner && editable && <Button size="sm" variant="secondary" onClick={() => setResult(true)}>Record change and result</Button>}>
      {review.results.length === 0 && <p className="text-sm text-muted">The requesting team has yet to share a result.</p>}
      {review.results.map((r) => <div key={r.id} className="rounded-xl border border-line p-4"><p className="mb-2 text-sm text-muted">{team?.name} · {formatInZone(r.at, me.timeZone)}</p><dl className="space-y-2">
        <Fact label="Change">{r.change}</Fact><Fact label="Suggestions used">{r.suggestions}</Fact><Fact label="Test result">{r.result}</Fact>
      </dl></div>)}
    </Panel>
    {review.visibility === 'public' && review.status !== 'draft' && <Panel title="We tried your idea" actions={!state.organizerActive && <ButtonLink size="sm" variant="secondary" to={`/collaborate/follow-ups/new?review=${review.id}`}>Share a follow-up</ButtonLink>}>
      {followups.length ? <ul className="space-y-2">{followups.map((f) => <li key={f.id}><Link to={followupHref(f.id)} className="font-medium link">{f.adapted} · {findTeam(state, f.teamId)?.name}</Link></li>)}</ul> : <p className="text-sm text-muted">No published adaptations yet.</p>}
    </Panel>}
    <Modal open={Boolean(post)} onClose={() => setPost(null)} title={post && post !== 'new' ? 'Reply to this response' : owner ? 'Ask a follow-up' : 'Respond to the design review'} size="lg">
      {post && <VerifiedOnly><ReviewPostForm review={review} replyTo={post === 'new' ? undefined : post} onDone={() => setPost(null)} /></VerifiedOnly>}
    </Modal>
    <Modal open={result} onClose={() => setResult(false)} title="Record a design change and test result">
      {result && <ReviewResultForm review={review} onDone={() => setResult(false)} />}
    </Modal>
  </div>
}
