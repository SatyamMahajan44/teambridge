import { copy } from '../live/mode'
import { circleHref } from '../state/season/selectors'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Composer } from '../components/messages/Composer'
import { ConversationList } from '../components/messages/ConversationList'
import { Thread } from '../components/messages/Thread'
import { TeamMonogram } from '../components/layout/AccountSwitcher'
import { ButtonLink } from '../components/ui/Button'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { useToast } from '../components/ui/Toast'
import { newId } from '../lib/id'
import { useDemo } from '../state/DemoProvider'
import { conversationBetween, conversationId, findTeam, isBlockedBetween, membersOf, totalUnread } from '../state/selectors'

function NewConversation({ teamId }: { readonly teamId: string }) {
  const { state, me, dispatch } = useDemo()
  const navigate = useNavigate()
  const notify = useToast()
  const [sent, setSent] = useState(false)
  const team = findTeam(state, teamId)
  const existing = conversationBetween(state, me.id, teamId)
  if (existing && existing.status !== 'declined' && !sent) return <Navigate to={`/messages/${existing.id}`} replace />
  if (!team || team.id === me.id) return <EmptyState icon="message" title="Team not found" action={<ButtonLink to="/messages">Back to messages</ButtonLink>} />
  if (isBlockedBetween(state, me.id, team.id)) return <EmptyState icon="message" title="Messaging is not available" body="One of the teams blocked the other, so new conversations cannot be started." action={<ButtonLink to="/messages">Back to messages</ButtonLink>} />
  if (existing?.status === 'declined') return <EmptyState icon="message" title={`${team.name} declined an earlier request`} body="No further messages can be sent to a team that declined." action={<ButtonLink to="/messages">Back to messages</ButtonLink>} />

  const role = membersOf(state, me.id).find((m) => m.role === 'student-admin')?.role ?? 'owner'
  return (
    <div className="max-w-2xl rounded-2xl border border-line bg-card shadow-card">
      <div className="flex items-center gap-3 border-b border-line p-4">
        <TeamMonogram name={team.name} className="size-10 text-sm" />
        <div>
          <h2 className="text-lg font-semibold">Start a conversation with {team.name}</h2>
          <p className="text-[13px] text-muted">{me.name} → {team.name}</p>
        </div>
      </div>
      <div className="p-4"><Notice icon="info">{team.name} does not know you yet. This sends a <strong>conversation request</strong> with your first message. They can accept or decline, and cannot receive more from you until they accept.{copy(' Nothing leaves this browser.', ' Every adult on both teams can read the conversation.')}</Notice></div>
      <Composer
        submitLabel="Send request"
        placeholder={`Introduce your team and say what you would like to talk about.`}
        onSend={(body, attachments) => {
          const id = conversationId(me.id, team.id)
          const now = new Date().toISOString()
          dispatch({ type: 'startConversation', conversation: { id, teamIds: [me.id, team.id], status: 'request', requestedBy: me.id, createdAt: now, lastReadAt: {}, mutedBy: [] }, message: { id: newId('msg'), conversationId: id, senderTeamId: me.id, senderRole: role, body, createdAt: now, kind: 'text', attachments: attachments.length ? attachments : undefined } })
          setSent(true)
          notify(copy('Conversation request sent (demo)', 'Conversation request sent'), `${team.name} can accept or decline it from their account.`)
          navigate(`/messages/${id}`, { replace: true })
        }}
      />
    </div>
  )
}

export function MessagesPage() {
  const { id, teamId } = useParams()
  const { state, me } = useDemo()
  const conversation = id ? state.conversations.find((c) => c.id === id && c.teamIds.includes(me.id)) : undefined
  const unread = totalUnread(state, me.id)
  const selected = Boolean(id || teamId)
  const circles = state.season.circles.filter((c) => !c.archived && c.members.includes(me.id) && !state.organizerActive)

  return (
    <div>
      <PageHeader eyebrow="Messages" title="Team conversations" description={`Messages belong to team workspaces, not to individuals. ${unread > 0 ? `${unread} unread.` : 'You are all caught up.'} ${copy('Demo teams do not reply by themselves: switch accounts to answer as them.', 'Every adult on both teams can read each conversation.')}`} actions={<ButtonLink to="/teams" variant="secondary">Find a team to message</ButtonLink>} />
      {circles.length > 0 && <section className="mt-5" aria-label="Build Circle discussions"><p className="mb-2 text-sm font-semibold">Your Build Circle discussions</p><div className="flex flex-wrap gap-2">{circles.map((c) => <ButtonLink variant="secondary" size="sm" to={`${circleHref(c.id)}#discussion`} key={c.id}>{c.name}</ButtonLink>)}</div></section>}
      <div className="mt-6 grid gap-5 lg:grid-cols-[22rem_1fr]">
        <div className={selected ? 'hidden lg:block' : ''}><ConversationList activeId={conversation?.id} /></div>
        <div className={`min-w-0 ${selected ? '' : 'hidden lg:block'}`}>
          {selected && <Link to="/messages" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink lg:hidden"><span className="rotate-180">›</span> All conversations</Link>}
          {teamId ? <NewConversation key={teamId + me.id} teamId={teamId} /> : id ? (
            conversation ? <Thread key={conversation.id + me.id} conversation={conversation} /> : <EmptyState icon="message" title="Conversation not found" body={copy('It may belong to another demo account. Use the account menu to switch.', 'It may belong to another of your teams. Use the account menu to switch teams.')} action={<ButtonLink to="/messages">Back to messages</ButtonLink>} />
          ) : (
            <EmptyState icon="message" title="Choose a conversation" body="Pick a conversation on the left, or open a team profile and choose Message." />
          )}
        </div>
      </div>
    </div>
  )
}
