import { VerifiedOnly } from '../teams/VerifiedOnly'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { newId } from '../../lib/id'
import { isHttpUrl } from '../../lib/links'
import { formatInZone } from '../../lib/time'
import { useAppState } from '../../state/AppState'
import { canSeeReview, reviewHref } from '../../state/season/selectors'
import { findTeam } from '../../state/selectors'
import type { BuildCircle, CircleEntryKind } from '../../state/season/types'
import { AttachmentList } from '../messages/AttachmentList'
import { Composer } from '../messages/Composer'
import { Button } from '../ui/Button'
import { SelectField, TextArea, TextField } from '../ui/Field'
import { Notice } from '../ui/Layout'
import { RichText } from '../ui/RichText'
import { useToast } from '../ui/Toast'
import { CircleMeetings } from './CircleMeetings'
import { Disclosure, ExternalLink, Panel } from './Shared'
import { timestamp } from './formValues'

const ENTRIES: Record<CircleEntryKind, string> = {
  resource: 'Shared resource', progress: 'Progress update', action: 'Action item', notes: 'Meeting notes',
  'check-in': 'Circle check-in', review: 'Link a design review', help: 'Link a help request',
}

export function CircleWorkspace({ circle }: { circle: BuildCircle }) {
  const { state, me, dispatch } = useAppState()
  const facilitator = me.id === circle.facilitator
  const notify = useToast()
  const [agenda, setAgenda] = useState<string>()
  return <div className="space-y-5">
    <Notice icon="lock">Group discussion, agenda and working notes are visible only to the circle’s member teams.</Notice>
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Team roster">
        <ul className="space-y-2">{circle.members.map((id) => <li key={id}><Link className="font-medium link" to={`/teams/${id}`}>{findTeam(state, id)?.name}</Link>{circle.facilitator === id && <span className="text-sm text-muted"> · facilitator</span>}</li>)}</ul>
        {!circle.archived && <Button size="sm" variant="secondary" aria-pressed={circle.publicMembers.includes(me.id)} onClick={() => {
          dispatch({ type: 'circlePublic', id: circle.id, at: timestamp() })
          notify(circle.publicMembers.includes(me.id) ? 'Circle participation hidden from your profile' : 'Circle participation shown on your profile')
        }}>{circle.publicMembers.includes(me.id) ? 'Hide my public participation' : 'Show my participation on my profile'}</Button>}
      </Panel>
      <Panel title="Shared agenda" actions={facilitator && !circle.archived && agenda === undefined && <Button size="sm" variant="secondary" onClick={() => setAgenda(circle.agenda)}>Edit agenda</Button>}>
        {agenda === undefined ? <ol className="ml-5 list-decimal space-y-1 text-sm text-ink-soft">{circle.agenda.split('\n').filter(Boolean).map((line, i) => <li key={i}>{line}</li>)}</ol> :
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault()
            if (!agenda.trim()) return
            dispatch({ type: 'circleAgenda', id: circle.id, agenda: agenda.trim(), at: timestamp() })
            notify('Agenda updated')
            setAgenda(undefined)
          }}>
            <TextArea label="Agenda items, one per line" required rows={5} maxLength={4000} value={agenda} onChange={(e) => setAgenda(e.target.value)} />
            <div className="flex flex-wrap gap-2"><Button type="submit" size="sm" disabled={!agenda.trim()}>Save agenda</Button><Button size="sm" variant="ghost" onClick={() => setAgenda(undefined)}>Cancel</Button></div>
          </form>}
      </Panel>
    </div>
    <CircleMeetings circle={circle} />
    <div id="discussion" className="scroll-mt-24"><Panel title="Group discussion">
      {circle.posts.length ? <ol className="space-y-2">{circle.posts.map((p) => <li className="rounded-xl border border-line bg-paper p-3" key={p.id}>
        <p className="mb-1 text-sm"><strong>{findTeam(state, p.teamId)?.name}</strong> · <span className="text-muted">{formatInZone(p.at, me.timeZone)}</span></p>
        <RichText body={p.body} />{Boolean(p.attachments?.length) && <AttachmentList items={p.attachments ?? []} />}
      </li>)}</ol> : <p className="text-sm text-muted">Start with a short introduction or a question for the group.</p>}
      {!circle.archived && <VerifiedOnly><Composer placeholder="Write to the circle’s member teams" submitLabel="Post to circle" onSend={(body, attachments) => {
        dispatch({ type: 'circlePost', id: circle.id, post: { id: newId('circle-message'), teamId: me.id, body, attachments, at: timestamp() } })
        notify('Message posted to the circle')
      }} /></VerifiedOnly>}
    </Panel></div>
    <Panel title="Resources, progress and next actions">
      {!circle.archived && <Disclosure title="Add a workspace update"><VerifiedOnly><EntryForm circle={circle} /></VerifiedOnly></Disclosure>}
      {!circle.entries.length && <p className="text-sm text-muted">Add a resource, meeting note or the next action your team will take.</p>}
      <ol className="space-y-3">{[...circle.entries].reverse().map((entry) => {
        const review = entry.kind === 'review' && state.season.reviews.find((r) => r.id === entry.link && canSeeReview(r, me.id))
        const help = entry.kind === 'help' && state.helpRequests.find((r) => r.id === entry.link)
        if (entry.kind === 'review' && !review) return null
        return <li className="space-y-1 rounded-xl border border-line bg-paper p-3" key={entry.id}>
          <p className="text-sm"><strong>{ENTRIES[entry.kind]}</strong> · {findTeam(state, entry.teamId)?.name} · {formatInZone(entry.at, me.timeZone)}</p>
          <RichText body={entry.body} />
          {review && <Link className="text-sm link" to={reviewHref(review.id)}>{review.title}</Link>}
          {help && <Link className="text-sm link" to={`/help/${help.id}`}>{help.title}</Link>}
          {entry.kind === 'resource' && entry.link && <ExternalLink url={entry.link} />}
          {entry.kind === 'action' && <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <span>{entry.done ? 'Completed' : 'Open'} · {findTeam(state, entry.ownerId ?? entry.teamId)?.name}</span>
            {!circle.archived && (facilitator || entry.teamId === me.id || entry.ownerId === me.id) && <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'circleActionDone', id: circle.id, entryId: entry.id, at: timestamp() })}>{entry.done ? 'Reopen action' : 'Mark action complete'}</Button>}
          </div>}
        </li>
      })}</ol>
    </Panel>
  </div>
}

function EntryForm({ circle }: { circle: BuildCircle }) {
  const { state, me, dispatch } = useAppState()
  const notify = useToast()
  const [kind, setKind] = useState<CircleEntryKind>('action')
  const [body, setBody] = useState('')
  const [link, setLink] = useState('')
  const [ownerId, setOwner] = useState(me.id)
  const [error, setError] = useState('')
  const bodyLabel = kind === 'action' ? 'Next action' : kind === 'check-in' ? 'Check-in responses' : 'Update'
  const helpText = kind === 'check-in' ? 'Is the circle active? Does the frequency work? Should topics change? Is it time to rotate the facilitator?' : undefined
  const reviews = state.season.reviews.filter((r) => canSeeReview(r, me.id) && r.visibility === 'public' && r.status !== 'draft')
  return <form className="space-y-3" onSubmit={(e) => {
    e.preventDefault()
    if (!body.trim()) return setError('Enter an update before posting.')
    if (kind === 'resource' && link && !isHttpUrl(link)) return setError('Enter a complete http or https URL.')
    dispatch({ type: 'circleEntry', id: circle.id, entry: { id: newId('circle-entry'), teamId: me.id, kind, body: body.trim(), link: link.trim() || undefined, ownerId: kind === 'action' ? ownerId : undefined, at: timestamp() } })
    setBody('')
    setLink('')
    setError('')
    notify(`${ENTRIES[kind]} added`)
  }}>
    <SelectField label="Update type" value={kind} onChange={(e) => { setKind(e.target.value as CircleEntryKind); setLink(''); setError('') }}>
      {Object.entries(ENTRIES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </SelectField>
    <TextArea label={bodyLabel} required value={body} maxLength={4000} hint={helpText} onChange={(e) => setBody(e.target.value)} />
    {kind === 'action' && <SelectField label="Responsible team" value={ownerId} onChange={(e) => setOwner(e.target.value)}>{circle.members.map((id) => <option key={id} value={id}>{findTeam(state, id)?.name}</option>)}</SelectField>}
    {kind === 'resource' && <TextField label="Resource URL" value={link} optional onChange={(e) => setLink(e.target.value)} />}
    {kind === 'review' && <SelectField label="Public design review" required value={link} onChange={(e) => setLink(e.target.value)}><option value="">Choose a review</option>{reviews.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</SelectField>}
    {kind === 'help' && <SelectField label="Help Board request" required value={link} onChange={(e) => setLink(e.target.value)}><option value="">Choose a request</option>{state.helpRequests.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</SelectField>}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <Button type="submit">Add to workspace</Button>
  </form>
}
