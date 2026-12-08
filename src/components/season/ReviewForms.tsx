import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { emptyReview } from '../../state/season/defaults'
import { newId } from '../../lib/id'
import { isHttpUrl } from '../../lib/links'
import { useAppState } from '../../state/AppState'
import { isReviewableHelp, REVIEW_CATEGORIES, reviewHref } from '../../state/season/selectors'
import type { DesignReview, FeedbackField, ReviewCategory, ReviewForm, ReviewPost, ReviewStatus } from '../../state/season/types'
import type { HelpRequest } from '../../types'
import { Button, ButtonLink } from '../ui/Button'
import { SelectField, TextArea, TextField } from '../ui/Field'
import { Notice } from '../ui/Layout'
import { useToast } from '../ui/Toast'
import { Disclosure, LocalAttachments } from './Shared'
import { lines, timestamp } from './formValues'
import { FEEDBACK_FIELDS } from './reviewFields'

const fromHelp = (help: HelpRequest): Partial<ReviewForm> => ({
  title: help.title, category: help.category === 'programming' || help.category === 'cad' || help.category === 'electronics' ? help.category : 'reliability',
  question: help.title, goal: help.expected || help.description, approach: help.description,
  tests: help.tried, observations: help.actual ?? '', constraints: help.hardware ?? '',
  links: help.repoUrl ? [help.repoUrl] : [], language: help.language, season: help.season ?? '',
  versions: [help.environment, help.sdkVersion, help.libraries].filter(Boolean).join(' · '),
})

export function ReviewEditor({ review, help, defaultGoal = '', defaultCategory }: { review?: DesignReview; help?: HelpRequest; defaultGoal?: string; defaultCategory?: ReviewCategory }) {
  const { me, state, dispatch } = useAppState()
  const navigate = useNavigate()
  const notify = useToast()
  const [form, setForm] = useState<ReviewForm>(() => review ?? {
    ...emptyReview(me.languages[0] ?? 'English'), goal: defaultGoal, category: defaultCategory ?? 'mechanical', ...(help ? fromHelp(help) : {}),
  })
  const [helpId, setHelpId] = useState(review?.helpId ?? help?.id ?? '')
  const helpChoices = state.helpRequests.filter((h) => h.teamId === me.id && isReviewableHelp(h) && !state.season.reviews.some((r) => r.id !== review?.id && r.helpId === h.id))
  const [rawLinks, setRawLinks] = useState(form.links.join('\n'))
  const [errors, setErrors] = useState<Partial<Record<keyof ReviewForm, string>>>({})
  const versionsMatter = ['programming', 'autonomous', 'electronics'].includes(form.category)
  const visibilityLocked = Boolean(review?.visibility === 'private' && (review.invited.length || review.feedback.length || review.results.length))
  const update = <K extends keyof ReviewForm>(key: K, value: ReviewForm[K]) => {
    setForm((old) => ({ ...old, [key]: value }))
    setErrors((old) => ({ ...old, [key]: undefined }))
  }

  function save(status: ReviewStatus) {
    const next = { ...form, title: form.title.trim(), question: form.question.trim(), goal: form.goal.trim(), approach: form.approach.trim(),
      language: form.language.trim(), links: lines(rawLinks), versions: versionsMatter ? form.versions : '' }
    const problems: typeof errors = {}
    if (!next.title) problems.title = 'Enter a title.'
    if (next.links.some((l) => !isHttpUrl(l))) problems.links = 'Enter a complete http or https address on each line.'
    if (status !== 'draft') {
      if (!next.question) problems.question = 'Enter the question or decision you want reviewed.'
      if (!next.goal) problems.goal = 'Describe what your team is trying to achieve.'
      if (!next.approach) problems.approach = 'Describe the current design or approach.'
      if (!next.language) problems.language = 'Enter a preferred language.'
    }
    setErrors(problems)
    if (Object.keys(problems).length) return
    const id = review?.id ?? newId('review')
    if (review) {
      const fields: ReviewForm = {
        title: next.title, category: next.category, question: next.question, goal: next.goal, approach: next.approach, constraints: next.constraints,
        alternatives: next.alternatives, tests: next.tests, observations: next.observations, season: next.season, versions: next.versions,
        links: next.links, attachments: next.attachments, due: next.due, language: next.language, visibility: next.visibility,
      }
      dispatch({ type: 'reviewEdit', id, fields })
      if (review.helpId !== (helpId || undefined)) dispatch({ type: 'reviewLinkHelp', id, helpId: helpId || undefined })
      if (review.status === 'draft' && status === 'open') dispatch({ type: 'reviewStatus', id, status, at: timestamp() })
    } else {
      dispatch({ type: 'reviewCreate', review: { ...next, id, teamId: me.id, status, helpId: helpId || undefined, at: timestamp(), invited: [], offers: [], feedback: [], results: [], saved: [], followers: [] } })
    }
    notify(status === 'draft' ? 'Design review draft saved' : review?.status && review.status !== 'draft' ? 'Review updated' : 'Design review opened')
    navigate(reviewHref(id))
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    save(review && review.status !== 'draft' ? review.status : 'open')
  }

  return <form className="space-y-4" onSubmit={submit}>
    {help && <Notice>Filled from “{help.title}”. Check the details and choose who can see the review.</Notice>}
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField label="Title" value={form.title} error={errors.title} onChange={(e) => update('title', e.target.value)} maxLength={120} />
      <SelectField label="Review category" value={form.category} onChange={(e) => update('category', e.target.value as ReviewCategory)}>{Object.entries(REVIEW_CATEGORIES).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</SelectField>
    </div>
    <TextArea label="Specific question or decision" rows={2} value={form.question} error={errors.question} onChange={(e) => update('question', e.target.value)} maxLength={2000} />
    <TextArea label="What are you trying to achieve?" rows={2} value={form.goal} error={errors.goal} onChange={(e) => update('goal', e.target.value)} maxLength={2000} />
    <TextArea label="Current design or approach" value={form.approach} error={errors.approach} onChange={(e) => update('approach', e.target.value)} maxLength={4000} />
    <Disclosure title="Constraints, alternatives and tests">
      <TextArea label="Constraints" optional rows={2} value={form.constraints} onChange={(e) => update('constraints', e.target.value)} maxLength={2000} />
      <TextArea label="Alternatives considered" optional rows={2} value={form.alternatives} onChange={(e) => update('alternatives', e.target.value)} maxLength={2000} />
      <TextArea label="What has already been tested?" optional rows={2} value={form.tests} onChange={(e) => update('tests', e.target.value)} maxLength={2000} />
      <TextArea label="Test results or observations" optional rows={2} value={form.observations} onChange={(e) => update('observations', e.target.value)} maxLength={2000} />
      <TextField label="Relevant season" optional value={form.season} onChange={(e) => update('season', e.target.value)} maxLength={80} />
      {versionsMatter && <TextField label="Software and library versions" optional value={form.versions} onChange={(e) => update('versions', e.target.value)} maxLength={300} />}
    </Disclosure>
    <TextArea label="CAD, code, documentation or video links" optional rows={2} value={rawLinks} maxLength={2000} error={errors.links} hint="One URL per line. Check sharing permissions at the source." onChange={(e) => { setRawLinks(e.target.value); setErrors((old) => ({ ...old, links: undefined })) }} />
    {!help && helpChoices.length > 0 && <SelectField label="Link a Help Board request" optional value={helpId} onChange={(e) => setHelpId(e.target.value)}>
      <option value="">No linked request</option>{helpChoices.map((h) => <option key={h.id} value={h.id}>{h.title}</option>)}
    </SelectField>}
    <Disclosure title="Attach local previews"><LocalAttachments value={form.attachments} onChange={(v) => update('attachments', v)} /></Disclosure>
    <div className="grid gap-4 sm:grid-cols-3">
      <TextField label="Feedback requested by" type="date" optional value={form.due} onChange={(e) => update('due', e.target.value)} />
      <TextField label="Preferred language" value={form.language} error={errors.language} onChange={(e) => update('language', e.target.value)} maxLength={80} />
      <SelectField label="Visibility" value={form.visibility} disabled={visibilityLocked} hint={visibilityLocked ? 'Visibility is locked to protect existing private contributions.' : undefined} onChange={(e) => update('visibility', e.target.value as ReviewForm['visibility'])}><option value="public">Public to the community</option><option value="private">Private · invited teams only</option></SelectField>
    </div>
    <div className="flex flex-wrap gap-2 border-t border-line pt-4">
      <Button type="submit">{!review || review.status === 'draft' ? 'Open for feedback' : 'Save changes'}</Button>
      {(!review || review.status === 'draft') && <Button variant="secondary" onClick={() => save('draft')}>Save draft</Button>}
      <ButtonLink variant="ghost" to={review ? reviewHref(review.id) : help ? `/help/${help.id}` : '/collaborate/reviews'}>Cancel</ButtonLink>
    </div>
  </form>
}


export function ReviewPostForm({ review, replyTo, onDone }: { review: DesignReview; replyTo?: ReviewPost; onDone: () => void }) {
  const { me, dispatch } = useAppState()
  const notify = useToast()
  const [kind, setKind] = useState<ReviewPost['kind']>(replyTo ? 'reply' : review.teamId === me.id ? 'question' : 'feedback')
  const [body, setBody] = useState('')
  const [structure, setStructure] = useState<ReviewPost['structure']>({})
  const [error, setError] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const fields = kind === 'feedback' ? structure : undefined
    if (!body.trim() && !Object.values(fields ?? {}).some((v) => v.trim())) return setError('Enter a response or fill in at least one feedback field.')
    dispatch({ type: 'reviewPost', id: review.id, post: { id: newId('feedback'), teamId: me.id, kind, body: body.trim(), structure: fields, replyTo: replyTo?.id, at: timestamp() } })
    notify(kind === 'feedback' ? 'Feedback posted' : kind === 'question' ? 'Question posted' : 'Reply posted')
    onDone()
  }

  return <form className="space-y-3" onSubmit={submit}>
    {!replyTo && review.teamId !== me.id && <SelectField label="Response type" value={kind} onChange={(e) => setKind(e.target.value as ReviewPost['kind'])}><option value="feedback">Review feedback</option><option value="question">Clarifying question</option></SelectField>}
    <TextArea label={kind === 'feedback' ? 'Concise feedback' : kind === 'question' ? 'Your question' : 'Your reply'} value={body} error={error} maxLength={4000} onChange={(e) => { setBody(e.target.value); setError('') }} />
    {kind === 'feedback' && <Disclosure title="Use the structured feedback template">{Object.entries(FEEDBACK_FIELDS).map(([id, label]) =>
      <TextArea label={label} key={id} optional rows={2} maxLength={2000} value={structure?.[id as FeedbackField] ?? ''} onChange={(e) => { setStructure((s) => ({ ...s, [id]: e.target.value })); setError('') }} />
    )}</Disclosure>}
    <div className="flex gap-2"><Button type="submit">{kind === 'feedback' ? 'Post feedback' : kind === 'question' ? 'Post question' : 'Post reply'}</Button><Button variant="ghost" onClick={onDone}>Cancel</Button></div>
  </form>
}

export function ReviewResultForm({ review, onDone }: { review: DesignReview; onDone: () => void }) {
  const { dispatch } = useAppState()
  const notify = useToast()
  const [change, setChange] = useState('')
  const [suggestions, setSuggestions] = useState('')
  const [result, setResult] = useState('')
  return <form className="space-y-3" onSubmit={(e) => {
    e.preventDefault()
    if (!change.trim() || !result.trim()) return
    dispatch({ type: 'reviewResult', id: review.id, result: { id: newId('test'), change: change.trim(), suggestions: suggestions.trim(), result: result.trim(), at: timestamp() } })
    notify('Test result recorded')
    onDone()
  }}>
    <TextArea label="What did you decide to change?" required value={change} onChange={(e) => setChange(e.target.value)} maxLength={2000} />
    <TextArea label="Which suggestions did you use?" optional value={suggestions} onChange={(e) => setSuggestions(e.target.value)} maxLength={2000} />
    <TextArea label="Test result or observation" required value={result} onChange={(e) => setResult(e.target.value)} maxLength={3000} />
    <Button type="submit" disabled={!change.trim() || !result.trim()}>Publish result to this review</Button>
  </form>
}
