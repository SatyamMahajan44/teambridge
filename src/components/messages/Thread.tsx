import { copy, IS_LIVE } from '../../live/mode'
import { AttachmentList } from './AttachmentList'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { MEMBER_ROLES, labelOf } from '../../data/options'
import { newId } from '../../lib/id'
import { formatInZone, formatWithZone } from '../../lib/time'
import { useDemo } from '../../state/DemoProvider'
import { findTeam, isBlockedBetween, membersOf, messagesIn, nextMeetingFor, otherTeam, partnerId, readByOther, unreadCount } from '../../state/selectors'
import type { Attachment, Connection, Conversation, Message, Team } from '../../types'
import { MeetingModal } from '../connections/MeetingModal'
import { TeamMonogram } from '../layout/AccountSwitcher'
import { ConnectionRequestModal } from '../teams/ConnectionRequestModal'
import { ReportModal } from '../teams/ReportModal'
import { Button } from '../ui/Button'
import { Tag } from '../ui/Chips'
import { Icon } from '../ui/Icon'
import { Card, Notice } from '../ui/Layout'
import { RichText } from '../ui/RichText'
import { ConnectionTag, ConversationTag } from '../ui/StatusTag'
import { ZonedTimes } from '../ui/Times'
import { useToast } from '../ui/Toast'
import { Composer } from './Composer'

function Bubble({ m, c, mine, name, role, partnerName }: { readonly m: Message; readonly c: Conversation; readonly mine: boolean; readonly name: string; readonly role?: string; readonly partnerName: string }) {
  const { me } = useDemo()
  const [reporting, setReporting] = useState(false)
  if (m.kind === 'system') return <li className="my-3 text-center text-[12.5px] text-muted">{m.body} · {formatInZone(m.createdAt, me.timeZone)}</li>
  const read = mine && readByOther(c, m)
  return (
    <li className={`group flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[min(42rem,92%)] rounded-2xl px-4 py-2.5 ${mine ? 'rounded-br-md bg-inverse text-on-inverse shadow-card' : 'rounded-bl-md border border-line bg-card shadow-card'}`}>
        <p className={`flex flex-wrap items-center gap-x-2 text-[12px] ${mine ? 'text-on-inverse/70' : 'text-muted'}`}>
          <span className={`font-semibold ${mine ? 'text-on-inverse' : 'text-ink'}`}>{name}</span>
          {role && <span>{role}</span>}
          <time dateTime={m.createdAt} title={formatWithZone(m.createdAt, me.timeZone)}>{formatInZone(m.createdAt, me.timeZone)}</time>
          {m.simulated && <span className="rounded bg-warn-soft px-1.5 font-medium text-warn">Simulated reply · demo tool</span>}
        </p>
        <RichText body={m.body} />
        {m.attachments && m.attachments.length > 0 && <AttachmentList items={m.attachments} />}
        <div className={`mt-1 flex items-center justify-end gap-3 text-[11.5px] ${mine ? 'text-on-inverse/65' : 'text-muted'}`}>
          {mine && <span>{read ? `Read by ${partnerName}` : 'Sent · not read yet'}</span>}
          {!mine && <button type="button" onClick={() => setReporting(true)} className="transition-opacity duration-150 hover:text-danger hover:underline pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100">Report message</button>}
        </div>
      </div>
      <ReportModal target={{ kind: 'message', id: m.id, teamId: m.senderTeamId, label: 'this message' }} open={reporting} onClose={() => setReporting(false)} />
    </li>
  )
}

function SharedGoalPanel({ connection, partner, onPropose, onRequest }: { readonly connection?: Connection; readonly partner: Team; readonly onPropose: () => void; readonly onRequest: () => void }) {
  const { state, me } = useDemo()
  const next = connection ? nextMeetingFor(state, connection.id) : undefined
  const awaiting = connection ? state.meetings.find((m) => m.connectionId === connection.id && m.status === 'proposed') : undefined
  return (
    <aside aria-label="Shared goal and meetings" className="space-y-4">
      <Card className="p-4">
        <p className="text-[12px] font-semibold tracking-wide text-muted uppercase">Shared goal</p>
        {connection && connection.status !== 'pending' ? (
          <>
            <p className="mt-1 text-[15px] font-medium">{connection.sharedGoal ?? connection.goal}</p>
            {connection.nextStep && <p className="mt-2 text-sm text-ink-soft"><span className="text-muted">Next step:</span> {connection.nextStep}</p>}
            <div className="mt-2"><ConnectionTag status={connection.status} /></div>
          </>
        ) : connection ? (
          <p className="mt-1 text-sm text-muted">A request is pending. A shared goal is agreed when it is accepted.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">No connection yet. You can chat, and request a connection to agree a goal and schedule sessions.</p>
            <Button size="sm" className="mt-3" onClick={onRequest}>Request a connection</Button>
          </>
        )}
      </Card>
      {connection && connection.status === 'active' && (
        <Card className="p-4">
          <p className="text-[12px] font-semibold tracking-wide text-muted uppercase">Next meeting</p>
          {next ? (
            <div className="mt-2">
              <Tag tone="ok"><Icon name="check" className="size-3" /> Confirmed by both teams</Tag>
              <div className="mt-2"><ZonedTimes startsAt={next.startsAt} minutes={next.durationMinutes} viewerZone={me.timeZone} otherZone={partner.timeZone} otherLabel={partner.name} /></div>
            </div>
          ) : awaiting ? (
            <div className="mt-2">
              <Tag tone="warn">Proposed · not confirmed</Tag>
              <div className="mt-2"><ZonedTimes startsAt={awaiting.startsAt} minutes={awaiting.durationMinutes} viewerZone={me.timeZone} otherZone={partner.timeZone} otherLabel={partner.name} /></div>
              <Link to={`/dashboard?tab=connections#${connection.id}`} className="mt-2 inline-block text-sm font-medium text-accent hover:underline">{awaiting.proposedByTeamId === me.id ? 'Waiting for their answer' : 'Respond in dashboard'}</Link>
            </div>
          ) : <p className="mt-1 text-sm text-muted">Nothing scheduled.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={onPropose}><Icon name="calendar" /> Propose a meeting</Button>
            <Link to={`/dashboard?tab=connections#${connection.id}`} className="inline-flex h-8 items-center px-2 text-sm font-medium text-accent hover:underline">All meetings</Link>
          </div>
        </Card>
      )}
    </aside>
  )
}

export function Thread({ conversation }: { readonly conversation: Conversation }) {
  const { state, me, dispatch } = useDemo()
  const notify = useToast()
  const partner = findTeam(state, otherTeam(conversation, me.id))
  const connection = conversation.connectionId ? state.connections.find((c) => c.id === conversation.connectionId) : undefined
  const messages = messagesIn(state, conversation.id)
  const bottom = useRef<HTMLDivElement>(null)
  const [reporting, setReporting] = useState(false)
  const [proposing, setProposing] = useState(false)
  const [requesting, setRequesting] = useState(false)
  const [simulated, setSimulated] = useState('')
  const unread = unreadCount(state, conversation, me.id)
  const muted = conversation.mutedBy.includes(me.id)
  const blockedByMe = (state.blocked[me.id] ?? []).includes(partner?.id ?? '')
  const blocked = partner ? isBlockedBetween(state, me.id, partner.id) : false
  const senderRole = membersOf(state, me.id).find((m) => m.role === 'student-admin')?.role ?? 'owner'
  const roleFor = (m: Message): string | undefined => (m.senderRole ? labelOf(MEMBER_ROLES, m.senderRole) : undefined)

  useEffect(() => {
    if (unread > 0 && (conversation.status === 'active' || conversation.status === 'request')) dispatch({ type: 'markRead', conversationId: conversation.id, teamId: me.id, at: new Date().toISOString() })
  }, [unread, conversation.id, conversation.status, me.id, dispatch])

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, conversation.id])

  if (!partner) return <Notice>{copy('This team no longer exists in the demo.', 'This team is no longer on TeamBridge.')}</Notice>

  const send = (body: string, attachments: readonly Attachment[]) => {
    dispatch({ type: 'sendMessage', message: { id: newId('msg'), conversationId: conversation.id, senderTeamId: me.id, senderRole, body, createdAt: new Date().toISOString(), kind: 'text', attachments: attachments.length ? attachments : undefined } })
  }

  const simulate = () => {
    const text = simulated.trim()
    if (!text) return
    dispatch({ type: 'simulateReply', message: { id: newId('msg'), conversationId: conversation.id, senderTeamId: partner.id, body: text, createdAt: new Date().toISOString(), kind: 'text' } })
    setSimulated('')
    notify('Simulated reply added', 'It is labelled as a demo-tool message. Switch accounts to see how it looks to them.')
  }

  const incomingRequest = conversation.status === 'request' && conversation.requestedBy !== me.id
  const waiting = conversation.status === 'request' && conversation.requestedBy === me.id
  const reason = blocked ? 'Messaging is switched off because one of the teams blocked the other.' : incomingRequest ? `Accept ${partner.name}’s request to start replying.` : waiting ? `Waiting for ${partner.name} to accept your conversation request. You can send more once they accept.` : conversation.status === 'declined' ? 'This conversation request was declined. No further messages can be sent.' : undefined
  const canSend = conversation.status === 'active' && !blocked

  return (
    <div className="grid min-h-0 gap-4 2xl:grid-cols-[1fr_19rem]">
      <section aria-label={`Conversation with ${partner.name}`} className="flex h-[min(46rem,calc(100dvh-9rem))] min-h-[30rem] min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-card">
        <header className="border-b border-line bg-card px-4 py-3">
          <div className="flex items-center gap-3">
            <TeamMonogram name={partner.name} className="size-10 text-sm" />
            <div className="min-w-0 flex-1">
              <h2 className="flex flex-wrap items-center gap-x-2 text-lg font-semibold"><Link to={`/teams/${partner.id}`} className="hover:text-accent">{partner.name}</Link><ConversationTag status={conversation.status} /></h2>
              <p className="text-[12.5px] text-muted">Between the workspaces of <strong className="font-medium text-ink-soft">{me.name}</strong> and <strong className="font-medium text-ink-soft">{partner.name}</strong></p>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1">
            <Button variant="ghost" size="sm" aria-pressed={muted} onClick={() => dispatch({ type: 'toggleMute', conversationId: conversation.id, teamId: me.id })} title={muted ? 'Notifications for this conversation are off' : 'Notifications for this conversation are on'}>
              <Icon name="bell" /> {muted ? 'Muted' : 'Notifications on'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setReporting(true)}><Icon name="flag" /> Report</Button>
            <Button variant="ghost" size="sm" onClick={() => { dispatch({ type: 'toggleBlock', teamId: partner.id, at: new Date().toISOString() }); notify(blockedByMe ? `${partner.name} unblocked` : `${partner.name} blocked${copy(' (demo)', '')}`, blockedByMe ? undefined : 'No new messages or requests can be sent between you.') }}><Icon name="ban" /> {blockedByMe ? 'Unblock' : 'Block'}</Button>
          </div>
        </header>

        {incomingRequest && (
          <div className="flex flex-wrap items-center gap-3 border-b border-warn/25 bg-warn-soft px-4 py-3" role="status">
            <p className="min-w-0 flex-1 text-sm text-ink"><strong>{partner.name}</strong> sent a conversation request. They cannot send more until you accept.</p>
            <Button size="sm" onClick={() => { dispatch({ type: 'respondConversation', id: conversation.id, accept: true, byTeamId: me.id, at: new Date().toISOString() }); notify('Conversation accepted', 'You can now exchange messages.') }}><Icon name="check" /> Accept</Button>
            <Button size="sm" variant="secondary" onClick={() => { dispatch({ type: 'respondConversation', id: conversation.id, accept: false, byTeamId: me.id, at: new Date().toISOString() }); notify('Conversation declined') }}>Decline</Button>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" role="log" aria-live="polite" aria-label="Messages">
          <ul className="space-y-3">
            {messages.map((m) => (
              <Bubble key={m.id} m={m} c={conversation} mine={m.senderTeamId === me.id} name={m.senderTeamId === me.id ? me.name : findTeam(state, m.senderTeamId)?.name ?? 'Team'} role={roleFor(m)} partnerName={partner.name} />
            ))}
          </ul>
          <div ref={bottom} />
        </div>

        <Composer disabled={!canSend} disabledReason={reason} onSend={send} />
      </section>

      <div className="space-y-4">
        <SharedGoalPanel connection={connection} partner={partner} onPropose={() => setProposing(true)} onRequest={() => setRequesting(true)} />
        {canSend && !IS_LIVE && (
          <details className="rounded-2xl border border-dashed border-line-strong bg-card p-3.5 text-sm">
            <summary className="cursor-pointer font-medium text-ink-soft">Demo tool: write a reply as {partner.name}</summary>
            <p className="mt-2 text-[12.5px] text-muted">Demo teams never reply on their own. This adds a message that is clearly labelled “Simulated reply”. You can also switch accounts and reply as them.</p>
            <label className="sr-only" htmlFor="sim-reply">Simulated reply text</label>
            <textarea id="sim-reply" rows={3} value={simulated} onChange={(e) => setSimulated(e.target.value)} className="mt-2 block w-full rounded-lg border border-line-strong bg-card px-3 py-2 text-sm focus:border-ink focus:outline-none" placeholder={`What would ${partner.name} say?`} />
            <Button size="sm" variant="secondary" className="mt-2" onClick={simulate} disabled={!simulated.trim()}>Add simulated reply</Button>
          </details>
        )}
        <Notice icon="lock">Messages are visible to the {me.name} and {partner.name} workspaces, and to moderators if a message is reported. Never share personal contact details, home addresses or student information in messages.</Notice>
        <Notice icon="shield" tone="accent">
          <strong>Youth protection:</strong> keep a coach or another adult able to see every conversation between adults and students, and include at least two adults on video calls with students. No private one-to-one contact, no moving to private apps.{' '}
          <Link to="/code-of-conduct#youth-safety" className="font-medium underline">Code of Conduct</Link> · <Link to="/safety" className="font-medium underline">Report a concern</Link>
        </Notice>
      </div>

      <ReportModal target={{ kind: 'team', id: partner.id, teamId: partner.id, label: partner.name }} open={reporting} onClose={() => setReporting(false)} />
      {connection && connection.status === 'active' && <MeetingModal open={proposing} connection={connection} partner={findTeam(state, partnerId(connection, me.id)) ?? partner} mode="propose" onClose={() => setProposing(false)} />}
      <ConnectionRequestModal teamId={requesting ? partner.id : null} onClose={() => setRequesting(false)} />
    </div>
  )
}
