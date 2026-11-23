import { useState } from 'react'
import type { FormEvent } from 'react'
import { newId } from '../../lib/id'
import { useDemo } from '../../state/DemoProvider'
import type { Connection, ConnectionTask, Team } from '../../types'
import { Button } from '../ui/Button'
import { Tag } from '../ui/Chips'
import { Icon } from '../ui/Icon'

/** Agreed actions and suggestions stay visibly distinct. Private actions are visible only to the team that wrote them. */
export function TaskList({ connection, partner }: { readonly connection: Connection; readonly partner: Team }) {
  const { me, dispatch } = useDemo()
  const [text, setText] = useState('')
  const [owner, setOwner] = useState<'me' | 'them' | 'none'>('none')
  const [due, setDue] = useState('')
  const [isPrivate, setIsPrivate] = useState(false)
  const visible = connection.tasks.filter((t) => !t.private || t.createdByTeamId === me.id)
  const agreed = visible.filter((t) => t.state !== 'suggested')
  const suggested = visible.filter((t) => t.state === 'suggested')
  const nameOf = (id?: string) => (id === me.id ? 'Us' : id === partner.id ? partner.name : 'Unassigned')

  const add = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = text.trim()
    if (trimmed.length < 3) return
    const task: ConnectionTask = {
      id: newId('task'),
      text: trimmed.slice(0, 200),
      createdByTeamId: me.id,
      ownerTeamId: owner === 'me' ? me.id : owner === 'them' ? partner.id : undefined,
      due: due || undefined,
      // Only a task kept private to this team is agreed by definition. Shared ones start as suggestions the other team can agree to.
      state: isPrivate ? 'agreed' : 'suggested',
      private: isPrivate,
    }
    dispatch({ type: 'addTask', connectionId: connection.id, task })
    setText('')
    setDue('')
  }

  const Row = ({ t }: { readonly t: ConnectionTask }) => (
    <li className="flex flex-wrap items-center gap-2 rounded-lg bg-paper px-3 py-2 text-sm">
      <button type="button" onClick={() => dispatch({ type: 'setTaskState', connectionId: connection.id, taskId: t.id, state: t.state === 'done' ? 'agreed' : 'done' })} disabled={t.state === 'suggested'} className={`grid size-5 place-items-center rounded border ${t.state === 'done' ? 'border-ok bg-ok text-on-accent' : 'border-line-strong bg-card'} disabled:opacity-40`} aria-label={t.state === 'done' ? `Mark not done: ${t.text}` : `Mark done: ${t.text}`}>
        {t.state === 'done' && <Icon name="check" className="size-3.5" />}
      </button>
      <span className={`min-w-0 flex-1 ${t.state === 'done' ? 'text-muted line-through' : ''}`}>{t.text}</span>
      {t.private && <Tag tone="outline"><Icon name="lock" className="size-3" /> Private</Tag>}
      {t.ownerTeamId && <Tag tone="neutral">{nameOf(t.ownerTeamId)}</Tag>}
      {t.due && <Tag tone="outline"><Icon name="calendar" className="size-3" /> {t.due}</Tag>}
      {t.state === 'suggested' && t.createdByTeamId !== me.id && <Button size="sm" variant="secondary" onClick={() => dispatch({ type: 'setTaskState', connectionId: connection.id, taskId: t.id, state: 'agreed' })}>Agree</Button>}
      {t.state === 'suggested' && t.createdByTeamId === me.id && <span className="text-[12px] text-muted">awaiting {partner.name}</span>}
      {t.createdByTeamId === me.id && <button type="button" onClick={() => dispatch({ type: 'removeTask', connectionId: connection.id, taskId: t.id })} className="text-muted hover:text-danger" aria-label={`Remove: ${t.text}`}><Icon name="x" className="size-4" /></button>}
    </li>
  )

  return (
    <div>
      <p className="mb-2 text-[12px] font-semibold tracking-wide text-muted uppercase">Next actions</p>
      {agreed.length > 0 && (<><p className="mb-1 text-[13px] font-medium text-ink">Agreed</p><ul className="mb-3 space-y-1.5">{agreed.map((t) => <Row key={t.id} t={t} />)}</ul></>)}
      {suggested.length > 0 && (<><p className="mb-1 text-[13px] font-medium text-ink">Suggestions <span className="font-normal text-muted">(not agreed yet)</span></p><ul className="mb-3 space-y-1.5">{suggested.map((t) => <Row key={t.id} t={t} />)}</ul></>)}
      {visible.length === 0 && <p className="mb-3 text-sm text-muted">No actions yet.</p>}
      <form onSubmit={add} className="space-y-2 rounded-xl border border-line p-3">
        <label className="sr-only" htmlFor={`task-${connection.id}`}>New next action</label>
        <input id={`task-${connection.id}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Add a next action" className="h-9 w-full rounded-lg border border-line-strong bg-card px-3 text-sm focus:border-ink focus:outline-none" />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-1.5"><span className="text-muted">Owner</span>
            <select value={owner} onChange={(e) => setOwner(e.target.value as typeof owner)} className="h-8 rounded-lg border border-line-strong bg-card px-1.5 text-sm"><option value="none">Unassigned</option><option value="me">Us</option><option value="them">{partner.name}</option></select>
          </label>
          <label className="flex items-center gap-1.5"><span className="text-muted">Due</span><input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="h-8 rounded-lg border border-line-strong bg-card px-1.5 text-sm" /></label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} className="size-4 accent-[var(--color-accent)]" /> Private to us</label>
          <Button type="submit" size="sm" variant="secondary" className="ml-auto" disabled={text.trim().length < 3}>Add</Button>
        </div>
        <p className="text-[12px] text-muted">{isPrivate ? 'Only your team can see this action.' : `Shared actions are suggestions until ${partner.name} agrees.`}</p>
      </form>
    </div>
  )
}
