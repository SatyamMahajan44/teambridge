import { copy } from '../../live/mode'
import { useState } from 'react'
import { buildIcs, downloadIcs } from '../../lib/ics'
import { isHttpUrl } from '../../lib/links'
import { useDemo } from '../../state/DemoProvider'
import { meetingsOf } from '../../state/selectors'
import type { Connection, Meeting, Team } from '../../types'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { MeetingTag } from '../ui/StatusTag'
import { useToast } from '../ui/Toast'
import { ZonedTimes } from '../ui/Times'
import { MeetingModal } from './MeetingModal'
import type { MeetingMode } from './MeetingModal'

function exportMeeting(m: Meeting, me: Team, partner: Team, c: Pick<Connection, 'sharedGoal' | 'goal'>): void {
  const ics = buildIcs([{ uid: m.id, title: `TeamBridge session: ${me.name} and ${partner.name}`, startsAt: m.startsAt, durationMinutes: m.durationMinutes, description: `Goal: ${c.sharedGoal ?? c.goal}${m.note ? `\n${m.note}` : ''}\nThis event was exported from TeamBridge.`, location: m.link, url: m.link }])
  downloadIcs(`teambridge-session-${m.startsAt.slice(0, 10)}`, ics)
}

function MeetingRow({ m, connection, partner, onModal }: { readonly m: Meeting; readonly connection: Pick<Connection, 'id' | 'status' | 'sharedGoal' | 'goal'>; readonly partner: Team; readonly onModal: (mode: MeetingMode, base: Meeting) => void }) {
  const { me, state, dispatch } = useDemo()
  const notify = useToast()
  const at = () => new Date().toISOString()
  const mineProposal = m.proposedByTeamId === me.id
  const replaced = m.replaces ? state.meetings.find((x) => x.id === m.replaces) : undefined
  const past = new Date(m.startsAt).getTime() + m.durationMinutes * 60_000 < Date.now()
  const respond = (response: 'accept' | 'decline') => {
    dispatch({ type: 'respondMeeting', id: m.id, response, byTeamId: me.id, at: at() })
    notify(response === 'accept' ? 'Meeting confirmed' : 'Meeting declined', response === 'accept' ? `Confirmed by both teams.${copy(` ${partner.name} was notified (demo).`, '')}` : 'You can suggest another time.')
  }
  return (
    <li className={`rounded-xl border p-3.5 ${m.status === 'confirmed' ? 'border-ok/30 bg-ok-soft/40' : m.status === 'proposed' ? 'border-warn/30 bg-warn-soft/40' : 'border-line bg-paper'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MeetingTag status={m.status} />
        <span className="text-[12px] text-muted">{mineProposal ? 'Proposed by you' : `Proposed by ${partner.name}`}</span>
      </div>
      <div className="mt-2"><ZonedTimes startsAt={m.startsAt} minutes={m.durationMinutes} viewerZone={me.timeZone} otherZone={partner.timeZone} otherLabel={partner.name} /></div>
      {m.note && <p className="mt-1.5 text-sm text-ink-soft">{m.note}</p>}
      {m.link && isHttpUrl(m.link) && <a href={m.link} target="_blank" rel="noopener noreferrer nofollow" className="mt-1.5 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"><Icon name="link" className="size-3.5" /> Meeting link <Icon name="external" className="size-3" /></a>}
      {replaced && m.status === 'proposed' && <p className="mt-1.5 text-[12.5px] text-muted">Would replace the confirmed meeting that is still in place.</p>}

      <div className="mt-3 flex flex-wrap gap-2">
        {m.status === 'proposed' && !mineProposal && (
          <>
            <Button size="sm" onClick={() => respond('accept')}><Icon name="check" /> Accept</Button>
            <Button size="sm" variant="secondary" onClick={() => respond('decline')}>Decline</Button>
            <Button size="sm" variant="ghost" onClick={() => onModal('counter', m)}>Suggest another time</Button>
          </>
        )}
        {m.status === 'proposed' && mineProposal && (
          <>
            <p className="self-center text-[13px] text-muted">Waiting for {partner.name}. Not confirmed.</p>
            <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'cancelMeeting', id: m.id, byTeamId: me.id, at: at() })}>Withdraw</Button>
          </>
        )}
        {m.status === 'confirmed' && !past && (
          <>
            <Button size="sm" variant="secondary" onClick={() => { exportMeeting(m, me, partner, connection); notify('Calendar file downloaded', 'An .ics file was created on your device. No calendar account was accessed.') }}><Icon name="download" /> Add to calendar (.ics)</Button>
            <Button size="sm" variant="ghost" onClick={() => onModal('reschedule', m)}>Reschedule</Button>
            <Button size="sm" variant="ghost" onClick={() => { dispatch({ type: 'cancelMeeting', id: m.id, byTeamId: me.id, at: at() }); notify('Meeting cancelled', copy(`${partner.name} was notified (demo).`, `${partner.name} will see it on their dashboard.`)) }}>Cancel</Button>
          </>
        )}
      </div>
    </li>
  )
}

/** Proposed versus confirmed meetings for one connection, with both teams' local times. */
export function MeetingPanel({ connection, partner }: { readonly connection: Pick<Connection, 'id' | 'status' | 'sharedGoal' | 'goal'>; readonly partner: Team }) {
  const { state } = useDemo()
  const [modal, setModal] = useState<{ readonly mode: MeetingMode; readonly base?: Meeting } | null>(null)
  const all = meetingsOf(state, connection.id)
  const live = all.filter((m) => m.status === 'proposed' || (m.status === 'confirmed' && new Date(m.startsAt).getTime() + m.durationMinutes * 60_000 >= Date.now()))
  const history = all.filter((m) => !live.includes(m))
  const canPropose = connection.status === 'active'
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] font-semibold tracking-wide text-muted uppercase">Meetings</p>
        {canPropose && <Button size="sm" variant="secondary" onClick={() => setModal({ mode: 'propose' })}><Icon name="calendar" /> Propose a meeting</Button>}
      </div>
      {live.length === 0 ? <p className="text-sm text-muted">No meeting proposed or confirmed. {canPropose ? 'Propose a time to get started.' : ''}</p> : <ul className="space-y-2.5">{live.map((m) => <MeetingRow key={m.id} m={m} connection={connection} partner={partner} onModal={(mode, base) => setModal({ mode, base })} />)}</ul>}
      {history.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-[13px] text-muted">Earlier meetings and proposals ({history.length})</summary>
          <ul className="mt-2 space-y-2.5">{history.map((m) => <MeetingRow key={m.id} m={m} connection={connection} partner={partner} onModal={(mode, base) => setModal({ mode, base })} />)}</ul>
        </details>
      )}
      <MeetingModal open={modal !== null} connection={connection} partner={partner} mode={modal?.mode ?? 'propose'} base={modal?.base} onClose={() => setModal(null)} />
    </div>
  )
}
