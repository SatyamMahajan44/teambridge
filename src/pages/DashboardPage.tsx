import { useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { ConnectionModals } from '../components/connections/ConnectionModalHost'
import type { ConnectionAction } from '../components/connections/ConnectionCards'
import { ConnectionsTab, HistoryTab, MessagesTab, RequestsTab, SavedTab, WorkshopsTab } from '../components/dashboard/DashboardTabs'
import { Overview } from '../components/dashboard/Overview'
import { NewEventModal } from '../components/events/EventForms'
import { TeamMonogram } from '../components/ui/TeamMonogram'
import { locationLabel } from '../components/teams/TeamBits'
import { ButtonLink } from '../components/ui/Button'
import { Icon } from '../components/ui/Icon'
import { Panel, Tabs } from '../components/ui/Tabs'
import { isUpcomingEvent } from '../lib/events'
import { attentionFor } from '../state/attention'
import { useAppState } from '../state/AppState'
import { connectionsFor, listFor, savedEventIds, totalUnread } from '../state/selectors'
import type { Connection } from '../types'

type Tab = 'overview' | 'requests' | 'connections' | 'messages' | 'workshops' | 'saved' | 'history'
const TAB_IDS: readonly Tab[] = ['overview', 'requests', 'connections', 'messages', 'workshops', 'saved', 'history']
const LEGACY_HASH: Readonly<Record<string, Tab>> = { incoming: 'requests', outgoing: 'requests', active: 'connections', past: 'history', workshops: 'workshops', saved: 'saved', help: 'saved', profile: 'overview' }

export function DashboardPage() {
  const { state, me } = useAppState()
  const [params, setParams] = useSearchParams()
  const { hash } = useLocation()
  const [modal, setModal] = useState<{ readonly action: ConnectionAction; readonly c: Connection } | null>(null)
  const [proposing, setProposing] = useState(false)
  const conns = connectionsFor(state, me.id)
  const attention = attentionFor(state, me.id, new Date())

  const hashKey = hash.replace('#', '')
  const hashed = state.connections.find((c) => c.id === hashKey)
  const fromHash: Tab | undefined = hashed ? (hashed.status === 'pending' ? 'requests' : hashed.status === 'active' || hashed.status === 'paused' ? 'connections' : 'history') : LEGACY_HASH[hashKey]
  const raw = params.get('tab')
  const tab: Tab = TAB_IDS.includes(raw as Tab) ? (raw as Tab) : (fromHash ?? 'overview')

  // Deep links such as /dashboard?tab=connections#conn-id scroll to the record once its tab is showing.
  useEffect(() => {
    if (!hashKey) return
    const el = document.getElementById(hashKey)
    if (el) el.scrollIntoView({ block: 'start' })
  }, [hashKey, tab])

  const rsvps = state.events.filter((e) => isUpcomingEvent(e) && (e.hostTeamId === me.id || state.registrations.some((r) => r.eventId === e.id && r.teamId === me.id && r.status !== 'cancelled'))).length
  const tabs = [
    { id: 'overview', label: 'Overview', count: attention.length, attention: true },
    { id: 'requests', label: 'Requests', count: conns.incoming.length + conns.outgoing.length, attention: conns.incoming.length > 0 },
    { id: 'connections', label: 'Connections', count: conns.active.length },
    { id: 'messages', label: 'Messages', count: totalUnread(state, me.id), attention: true },
    { id: 'workshops', label: 'Workshops', count: rsvps },
    { id: 'saved', label: 'Saved', count: listFor(state.savedTeams, me.id).length + listFor(state.savedRequests, me.id).length + savedEventIds(state, me.id).length },
    { id: 'history', label: 'History', count: conns.past.length },
  ] as const

  const onAction = (action: ConnectionAction, c: Connection) => setModal({ action, c })
  // Owners and coaches add their own team; the invite lives under Team settings, which people did not find.
  const myRole = state.viewer?.roles[me.id]
  const canInvite = myRole === 'owner' || myRole === 'coach'

  return (
    <div>
      <div className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-center">
        <TeamMonogram name={me.name} className="size-14 rounded-2xl text-lg" />
        <div className="flex-1">
          <p className="text-sm text-muted">{'My dashboard'}</p>
          <h1 className="text-3xl font-medium">{me.name}</h1>
          <p className="text-sm text-muted">{locationLabel(me)}</p>
        </div>
        <div className="flex flex-wrap gap-2">{canInvite && <ButtonLink to="/settings?tab=members"><Icon name="users" /> Invite teammates</ButtonLink>}<ButtonLink to="/preferences" variant="secondary"><Icon name="settings" /> Preferences</ButtonLink><ButtonLink to="/teams" variant="secondary"><Icon name="search" /> Find teams</ButtonLink></div>
      </div>

      <div className="mt-6">
        <Tabs label="Dashboard sections" tabs={tabs} value={tab} onChange={(t) => setParams(t === 'overview' ? {} : { tab: t }, { replace: true })} idPrefix="dash" />
        <Panel idPrefix="dash" id={tab}>
          {tab === 'overview' && <Overview />}
          {tab === 'requests' && <RequestsTab onAction={onAction} />}
          {tab === 'connections' && <ConnectionsTab onAction={onAction} />}
          {tab === 'messages' && <MessagesTab />}
          {tab === 'workshops' && <WorkshopsTab onPropose={() => setProposing(true)} />}
          {tab === 'saved' && <SavedTab />}
          {tab === 'history' && <HistoryTab />}
        </Panel>
      </div>

      <ConnectionModals modal={modal} onClose={() => setModal(null)} />
      <NewEventModal open={proposing} onClose={() => setProposing(false)} />
    </div>
  )
}
