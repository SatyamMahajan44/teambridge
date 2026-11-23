import type { ConnectionStatus, ConversationStatus, EventStatus, HelpStatus, MeetingStatus } from '../../types'
import { Icon } from './Icon'
import { Tag } from './Chips'

type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'outline'

const CONNECTION: Readonly<Record<ConnectionStatus, [string, Tone]>> = {
  pending: ['Pending', 'warn'],
  active: ['Active', 'ok'],
  paused: ['Paused', 'neutral'],
  declined: ['Declined', 'neutral'],
  withdrawn: ['Withdrawn', 'neutral'],
  expired: ['Expired · no response', 'neutral'],
  completed: ['Completed', 'ok'],
  closed: ['Closed · rematch requested', 'neutral'],
}

const MEETING: Readonly<Record<MeetingStatus, [string, Tone]>> = {
  proposed: ['Proposed · not confirmed', 'warn'],
  confirmed: ['Confirmed by both teams', 'ok'],
  declined: ['Declined', 'neutral'],
  cancelled: ['Cancelled', 'neutral'],
  superseded: ['Replaced by a new time', 'neutral'],
}

const EVENT: Readonly<Record<EventStatus, [string, Tone]>> = {
  'pending-review': ['Awaiting organizer review', 'warn'],
  'changes-requested': ['Changes requested', 'warn'],
  approved: ['Approved', 'ok'],
  declined: ['Declined', 'neutral'],
  cancelled: ['Cancelled', 'neutral'],
}

const HELP: Readonly<Record<HelpStatus, [string, string]>> = {
  open: ['Open', 'bg-ok-soft text-ok'],
  'in-progress': ['In progress', 'bg-warn-soft text-warn'],
  resolved: ['Resolved', 'bg-sand text-ink-soft'],
  closed: ['Closed', 'bg-sand text-muted'],
}

const CONVERSATION: Readonly<Record<ConversationStatus, [string, Tone]>> = {
  request: ['Conversation request', 'warn'],
  active: ['Active', 'ok'],
  declined: ['Declined', 'neutral'],
  blocked: ['Blocked', 'neutral'],
}

export function ConnectionTag({ status }: { readonly status: ConnectionStatus }) {
  const [label, tone] = CONNECTION[status]
  return <Tag tone={tone}>{status === 'pending' && <Icon name="clock" className="size-3" />}{label}</Tag>
}

export function MeetingTag({ status }: { readonly status: MeetingStatus }) {
  const [label, tone] = MEETING[status]
  return <Tag tone={tone}>{status === 'confirmed' && <Icon name="check" className="size-3" />}{label}</Tag>
}

export function EventTag({ status }: { readonly status: EventStatus }) {
  const [label, tone] = EVENT[status]
  return <Tag tone={tone}>{label}</Tag>
}

export function ConversationTag({ status }: { readonly status: ConversationStatus }) {
  const [label, tone] = CONVERSATION[status]
  return <Tag tone={tone}>{label}</Tag>
}

export function HelpStatusBadge({ status }: { readonly status: HelpStatus }) {
  const [label, style] = HELP[status]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-semibold ${style}`}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  )
}
