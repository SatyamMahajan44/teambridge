import { useState } from 'react'
import { useAppState } from '../../state/AppState'
import type { IndividualPrefs } from '../../types'
import { Button } from '../ui/Button'
import { ChipGroup } from '../ui/Chips'
import { Checkbox } from '../ui/Field'
import { Notice } from '../ui/Layout'
import { useToast } from '../ui/Toast'

const NOTIFICATIONS: readonly { readonly key: keyof IndividualPrefs['notifications']; readonly label: string; readonly hint: string }[] = [
  { key: 'requests', label: 'Requests and connections', hint: 'New requests, answers, expiries.' },
  { key: 'messages', label: 'Messages', hint: 'Conversations and conversation requests.' },
  { key: 'meetings', label: 'Meeting proposals', hint: 'Proposed, confirmed, declined or cancelled times.' },
  { key: 'events', label: 'Workshops and events', hint: 'Reschedules, cancellations, waitlist changes, organizer review.' },
  { key: 'reviews', label: 'Design reviews', hint: 'Review requests, questions, feedback and followed test results.' },
  { key: 'circles', label: 'Build Circles', hint: 'Membership updates and meeting confirmations or changes.' },
  { key: 'helpBoard', label: 'Help Board', hint: 'Replies and clarifying questions on your requests.' },
]

/** Layer B of preferences: personal notification and display settings. Kept apart from team defaults. */
export function PersonalPrefs() {
  const { me, prefs, dispatch } = useAppState()
  const notify = useToast()
  const [draft, setDraft] = useState<IndividualPrefs>(prefs)
  const dirty = JSON.stringify(draft) !== JSON.stringify(prefs)

  const save = () => {
    dispatch({ type: 'savePrefs', teamId: me.id, prefs: draft })
    notify('Preferences saved', 'Saved for you on this device.')
  }

  return (
    <div className="max-w-3xl space-y-8">
      <Notice icon="info">These settings belong to the person using this account, separate from your team defaults. They are kept on this device.</Notice>

      <section className="rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6" aria-labelledby="notif-h">
        <h2 id="notif-h" className="text-lg font-medium">Notifications</h2>
        <p className="mt-1 mb-4 text-sm text-muted">Choose what appears in your notifications.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {NOTIFICATIONS.map((n) => (
            <Checkbox key={n.key} checked={draft.notifications[n.key] ?? true} onChange={(v) => setDraft((d) => ({ ...d, notifications: { ...d.notifications, [n.key]: v } }))} label={n.label} description={n.hint} />
          ))}
        </div>
      </section>


      <section className="rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6" aria-labelledby="display-h">
        <h2 id="display-h" className="text-lg font-medium">Display</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <ChipGroup label="Clock" options={[{ id: '24h', label: '24-hour' }, { id: '12h', label: '12-hour' }]} value={[draft.display.timeFormat]} single size="sm" onChange={([v]) => setDraft((d) => ({ ...d, display: { ...d.display, timeFormat: v } }))} />
          <Checkbox checked={draft.display.compactLists} onChange={(v) => setDraft((d) => ({ ...d, display: { ...d.display, compactLists: v } }))} label="Compact lists" description="Show less detail on dashboard lists." />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={save} disabled={!dirty}>Save my preferences</Button>
        <Button variant="ghost" onClick={() => setDraft(prefs)} disabled={!dirty}>Discard changes</Button>
      </div>
    </div>
  )
}
