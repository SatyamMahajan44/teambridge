import { copy } from '../../live/mode'
import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { SUPPORT_TYPES, labelOf, skillLabel } from '../../data/options'
import { newId } from '../../lib/id'
import { fitsAvailability } from '../../lib/availability'
import { rankTeams } from '../../lib/matching'
import { relativeTime } from '../../lib/time'
import { REMINDER_COOLDOWN_DAYS } from '../../state/helpers'
import { useDemo } from '../../state/DemoProvider'
import { canRequest, conversationBetween, discoverableTeams, findTeam, partnerId } from '../../state/selectors'
import type { Connection, Team } from '../../types'
import { TeamMonogram } from '../layout/AccountSwitcher'
import { OverlapPanel } from '../schedule/OverlapPanel'
import { locationLabel } from '../teams/TeamBits'
import { Button } from '../ui/Button'
import { Tag } from '../ui/Chips'
import { Icon } from '../ui/Icon'
import { ConnectionTag } from '../ui/StatusTag'
import { useToast } from '../ui/Toast'
import { ZonedTimes } from '../ui/Times'
import { MeetingPanel } from './MeetingPanel'
import { TaskList } from './TaskList'

export type ConnectionAction = 'accept' | 'checkin' | 'complete' | 'rematch'

const DAY = 86_400_000

function PartnerHeader({ team, meta }: { readonly team?: Team; readonly meta: string }) {
  return (
    <div className="flex items-center gap-3">
      <TeamMonogram name={team?.name ?? '?'} className="size-10 text-sm" />
      <div className="min-w-0">
        <p className="font-semibold">
          {team ? <Link to={`/teams/${team.id}`} className="hover:text-accent">{team.name}</Link> : 'Unknown team'}
          {team?.kind === 'demo' && <span className="ml-1.5 text-[12px] font-normal text-muted">demo team</span>}
        </p>
        <p className="text-[13px] text-muted">{team ? locationLabel(team) : ''} · {meta}</p>
      </div>
    </div>
  )
}

function RequestBody({ c }: { readonly c: Connection }) {
  return (
    <>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Tag tone="accent">{skillLabel(c.topic)}</Tag>
        <Tag tone="outline">{labelOf(SUPPORT_TYPES, c.supportType)}</Tag>
        {c.helpRequestId && <Link to={`/help/${c.helpRequestId}`} className="text-[12.5px] font-medium text-accent hover:underline">From Help Board</Link>}
      </div>
      <p className="mt-3 text-[15px] font-medium text-ink">{c.goal}</p>
      <p className="mt-1.5 text-sm text-ink-soft">“{c.intro}”</p>
      <p className="mt-2 flex items-center gap-1.5 text-[13px] text-muted"><Icon name="calendar" className="size-3.5" /> {c.preferredTimes}</p>
    </>
  )
}

/** The specific time a request asked for, shown in both teams' local times, with whether it fits the receiver's listed availability. */
export function RequestedTime({ c, receiver }: { readonly c: Connection; readonly receiver: boolean }) {
  const { state, me } = useDemo()
  if (!c.requestedTime) return null
  const partner = findTeam(state, partnerId(c, me.id))
  const fits = fitsAvailability(receiver ? me : (partner ?? me), c.requestedTime.startsAt, c.requestedTime.durationMinutes)
  const past = new Date(c.requestedTime.startsAt).getTime() < Date.now()
  return (
    <div className="mt-3 rounded-xl border border-line bg-paper p-3.5">
      <p className="mb-1.5 flex flex-wrap items-center gap-2 text-[12px] font-semibold tracking-wide text-muted uppercase"><Icon name="calendar" className="size-3.5" /> {receiver ? 'Time they asked for' : 'Time you asked for'}{past ? <Tag tone="outline">Passed</Tag> : fits ? <Tag tone="ok">Inside {receiver ? 'your' : 'their'} listed availability</Tag> : <Tag tone="warn">Outside {receiver ? 'your' : 'their'} listed availability</Tag>}</p>
      <ZonedTimes startsAt={c.requestedTime.startsAt} minutes={c.requestedTime.durationMinutes} viewerZone={me.timeZone} otherZone={partner?.timeZone} otherLabel={partner?.name} />
      <p className="mt-1.5 text-[12.5px] text-muted">{receiver ? 'You can say yes (it is confirmed), or accept and suggest another time.' : 'Not confirmed unless they say yes.'}</p>
    </div>
  )
}

const daysLeft = (iso: string | undefined): number | undefined => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / DAY)) : undefined)

export function IncomingCard({ c, onAction }: { readonly c: Connection; readonly onAction: (a: ConnectionAction, c: Connection) => void }) {
  const { state, me, dispatch } = useDemo()
  const notify = useToast()
  const from = findTeam(state, c.fromTeamId)
  const left = daysLeft(c.expiresAt)
  return (
    <article id={c.id} className="scroll-mt-28 rounded-2xl border border-accent-line bg-card p-5 shadow-card">
      <PartnerHeader team={from} meta={`received ${relativeTime(c.createdAt)}`} />
      <RequestBody c={c} />
      <RequestedTime c={c} receiver />
      {from && !c.requestedTime && <div className="mt-3"><OverlapPanel me={me} them={from} compact /></div>}
      {left !== undefined && <p className="mt-2 text-[12.5px] text-muted">Expires in {left} {left === 1 ? 'day' : 'days'} if unanswered.</p>}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        <Button onClick={() => onAction('accept', c)}><Icon name="check" /> Accept</Button>
        <Button variant="secondary" onClick={() => { dispatch({ type: 'declineConnection', id: c.id, at: new Date().toISOString() }); notify('Request declined', copy(`${from?.name ?? 'The team'} would see a polite “not available right now” in a real pilot. Nothing was sent.`, `${from?.name ?? 'The team'} will see that you are not available right now.`)) }}>Decline</Button>
        {from && <Link to={`/messages/${conversationBetween(state, me.id, from.id)?.id ?? `new/${from.id}`}`} className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-accent hover:bg-accent-soft"><Icon name="message" /> Read intro in Messages</Link>}
      </div>
    </article>
  )
}

function RematchSuggestions({ c }: { readonly c: Connection }) {
  const { state, me } = useDemo()
  const options = useMemo(
    () => rankTeams(me, discoverableTeams(state).filter((t) => t.id !== c.toTeamId)).filter((r) => r.team.offers.includes(c.topic) && canRequest(state, me.id, r.team.id, c.supportType).ok).slice(0, 3),
    [me, state, c],
  )
  return (
    <div className="mt-3 rounded-xl border border-line bg-paper p-3.5">
      <p className="mb-2 text-[13px] font-semibold text-ink">Other teams that offer {skillLabel(c.topic)}</p>
      {options.length === 0 ? <p className="text-sm text-muted">{copy('No other demo team currently fits.', 'No other team currently fits.')} Try the Help Board for asynchronous help.</p> : (
        <ul className="space-y-2">
          {options.map((r) => (
            <li key={r.team.id} className="flex flex-wrap items-center gap-2 text-sm">
              <TeamMonogram name={r.team.name} className="size-7 text-[10px]" />
              <Link to={`/teams/${r.team.id}`} className="font-medium hover:text-accent">{r.team.name}</Link>
              <span className="min-w-0 flex-1 text-[12.5px] text-muted">{r.overlap.hasOverlap ? r.overlap.lines[0] : 'No schedule overlap; asynchronous only'}</span>
            </li>
          ))}
        </ul>
      )}
      <Link to={`/teams?need=${c.topic}`} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">See all matches <Icon name="arrowRight" className="size-3.5" /></Link>
    </div>
  )
}

export function OutgoingCard({ c }: { readonly c: Connection }) {
  const { state, dispatch, me } = useDemo()
  const notify = useToast()
  const to = findTeam(state, c.toTeamId)
  const age = Math.floor((Date.now() - new Date(c.createdAt).getTime()) / DAY)
  const left = daysLeft(c.expiresAt)
  const last = c.reminders[c.reminders.length - 1]
  const cooling = last ? Date.now() - new Date(last.at).getTime() < REMINDER_COOLDOWN_DAYS * DAY : false
  const stale = age >= 7
  const [showAlt, setShowAlt] = useState(false)
  return (
    <article id={c.id} className="scroll-mt-28 rounded-2xl border border-line bg-card p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <PartnerHeader team={to} meta={`sent ${relativeTime(c.createdAt)}`} />
        <ConnectionTag status="pending" />
      </div>
      <RequestBody c={c} />
      <RequestedTime c={c} receiver={false} />
      {to && !c.requestedTime && <div className="mt-3"><OverlapPanel me={me} them={to} compact /></div>}
      <p className={`mt-3 text-[13px] ${stale ? 'font-medium text-warn' : 'text-muted'}`}>
        {stale ? `No response in ${age} days.` : 'Waiting for a response.'}{left !== undefined && ` It expires in ${left} ${left === 1 ? 'day' : 'days'}.`}{copy(' Demo teams never reply on their own: switch accounts to answer as them.', '')}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <Button variant="secondary" size="sm" disabled={cooling} title={cooling ? `A reminder was sent ${relativeTime(last.at)}. You can send another after ${REMINDER_COOLDOWN_DAYS} days.` : undefined} onClick={() => { dispatch({ type: 'sendReminder', id: c.id, byTeamId: me.id, at: new Date().toISOString() }); notify(copy('Reminder sent (demo)', 'Reminder sent'), copy('Added to the conversation. No email or message left your browser.', 'A reminder was added to your conversation with them.')) }}>
          <Icon name="bell" /> {cooling ? 'Reminder sent' : 'Send a reminder'}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setShowAlt((v) => !v)} aria-expanded={showAlt}><Icon name="swap" /> {stale ? 'Find another team' : 'See alternatives'}</Button>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={() => { dispatch({ type: 'withdrawConnection', id: c.id, at: new Date().toISOString() }); notify('Request withdrawn') }}>Withdraw</Button>
      </div>
      {(showAlt || stale) && <RematchSuggestions c={c} />}
    </article>
  )
}

function NotesThread({ c, me, partner }: { readonly c: Connection; readonly me: Team; readonly partner?: Team }) {
  const { state, dispatch } = useDemo()
  const [text, setText] = useState('')
  const add = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = text.trim()
    if (trimmed.length < 2) return
    dispatch({ type: 'addNote', connectionId: c.id, note: { id: newId('note'), authorTeamId: me.id, text: trimmed.slice(0, 500), createdAt: new Date().toISOString() } })
    setText('')
  }
  return (
    <div>
      <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-muted uppercase"><Icon name="lock" className="size-3.5" /> Progress notes · {me.name} and {partner?.name ?? 'partner'} only</p>
      {c.notes.length === 0 ? <p className="text-sm text-muted">No notes yet.</p> : (
        <ol className="space-y-2">
          {c.notes.map((n) => (
            <li key={n.id} className="rounded-lg bg-paper px-3 py-2 text-sm">
              <span className="font-medium">{findTeam(state, n.authorTeamId)?.name}</span><span className="text-muted"> · {relativeTime(n.createdAt)}</span>
              <p className="mt-0.5 text-ink-soft">{n.text}</p>
            </li>
          ))}
        </ol>
      )}
      <form onSubmit={add} className="mt-2 flex gap-2">
        <label className="sr-only" htmlFor={`note-${c.id}`}>Add a progress note</label>
        <input id={`note-${c.id}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Add a short progress note" className="h-9 min-w-0 flex-1 rounded-lg border border-line-strong bg-card px-3 text-sm focus:border-ink focus:outline-none" />
        <Button type="submit" variant="secondary" size="sm" className="h-9" disabled={text.trim().length < 2}>Add</Button>
      </form>
    </div>
  )
}

export function ActiveConnectionCard({ c, onAction }: { readonly c: Connection; readonly onAction: (a: ConnectionAction, c: Connection) => void }) {
  const { state, me, dispatch } = useDemo()
  const notify = useToast()
  const partner = findTeam(state, partnerId(c, me.id))
  const lastCheckIn = c.checkIns[c.checkIns.length - 1]
  const convo = partner ? conversationBetween(state, me.id, partner.id) : undefined
  const paused = c.status === 'paused'
  return (
    <article id={c.id} className="scroll-mt-28 overflow-hidden rounded-2xl border border-line bg-card shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-ok-soft/50 px-5 py-4">
        <PartnerHeader team={partner} meta={`${labelOf(SUPPORT_TYPES, c.supportType)} · ${skillLabel(c.topic)}`} />
        <ConnectionTag status={c.status} />
      </div>
      <div className="grid gap-6 p-5 lg:grid-cols-2">
        <div className="space-y-5">
          <dl className="space-y-3.5 text-sm">
            <div><dt className="text-[12px] font-semibold tracking-wide text-muted uppercase">Shared goal</dt><dd className="mt-0.5 text-[15px] font-medium">{c.sharedGoal ?? c.goal}</dd></div>
            <div><dt className="text-[12px] font-semibold tracking-wide text-muted uppercase">Agreed next step</dt><dd className="mt-0.5">{c.nextStep ?? '—'}</dd></div>
            {lastCheckIn && <div><dt className="text-[12px] font-semibold tracking-wide text-muted uppercase">Last check-in</dt><dd className="mt-0.5 text-ink-soft">{relativeTime(lastCheckIn.createdAt)}: {lastCheckIn.workedOn}</dd></div>}
          </dl>
          {partner && <MeetingPanel connection={c} partner={partner} />}
        </div>
        <div className="space-y-5">
          {partner && <TaskList connection={c} partner={partner} />}
          <NotesThread c={c} me={me} partner={partner} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3.5">
        {convo && <Link to={`/messages/${convo.id}`} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line-strong bg-card px-4 text-sm font-medium hover:border-ink/40 hover:bg-sand/60"><Icon name="message" /> Messages</Link>}
        <Button onClick={() => onAction('checkin', c)} disabled={paused}><Icon name="check" /> Log session check-in</Button>
        <Button variant="secondary" onClick={() => onAction('complete', c)}>Mark complete</Button>
        <Button variant="ghost" onClick={() => { dispatch({ type: paused ? 'resumeConnection' : 'pauseConnection', id: c.id, at: new Date().toISOString() }); notify(paused ? 'Connection resumed' : 'Connection paused', paused ? undefined : 'No new meetings can be proposed until you resume.') }}>{paused ? 'Resume' : 'Pause'}</Button>
        <Button variant="ghost" onClick={() => onAction('rematch', c)}><Icon name="swap" /> Request a rematch</Button>
      </div>
    </article>
  )
}

export function PastRow({ c }: { readonly c: Connection }) {
  const { state, me } = useDemo()
  const partner = findTeam(state, partnerId(c, me.id))
  return (
    <li className="rounded-xl border border-line bg-card px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <TeamMonogram name={partner?.name ?? '?'} className="size-7 text-[10px]" />
        <span className="font-medium">{partner?.name}</span>
        <span className="text-muted">{skillLabel(c.topic)} · {labelOf(SUPPORT_TYPES, c.supportType)}</span>
        <span className="ml-auto"><ConnectionTag status={c.status} /></span>
      </div>
      {c.closedNote && <p className="mt-1.5 text-[13px] text-muted">{c.closedNote}</p>}
      <details className="mt-1.5">
        <summary className="cursor-pointer text-[12.5px] text-muted">History ({c.history.length})</summary>
        <ol className="mt-1.5 space-y-1 border-l border-line pl-3 text-[12.5px] text-ink-soft">
          {c.history.map((h) => <li key={h.id}><span className="font-medium capitalize">{h.status}</span> · {relativeTime(h.at)}{h.byTeamId ? ` · ${findTeam(state, h.byTeamId)?.name ?? ''}` : ''}{h.note ? ` · ${h.note}` : ''}</li>)}
        </ol>
      </details>
    </li>
  )
}
