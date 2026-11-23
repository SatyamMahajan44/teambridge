import { copy, IS_LIVE } from '../../live/mode'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DIGEST_CATEGORIES } from '../../data/options'
import { allTimeZones } from '../../data/places'
import { zoneOffsetLabel } from '../../lib/time'
import type { FieldErrors } from '../../lib/validation'
import { digestSettingsSchema, validate } from '../../lib/validation'
import { useDemo } from '../../state/DemoProvider'
import type { DigestCategory, IndividualPrefs } from '../../types'
import { Button } from '../ui/Button'
import { ChipGroup } from '../ui/Chips'
import { Checkbox, TextField } from '../ui/Field'
import { Notice } from '../ui/Layout'
import { SearchSelect } from '../ui/SearchSelect'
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

/** Layer B of preferences: personal notification, digest and display settings. Kept apart from team defaults. */
export function PersonalPrefs() {
  const { me, prefs, dispatch } = useDemo()
  const notify = useToast()
  const [draft, setDraft] = useState<IndividualPrefs>(prefs)
  const [errors, setErrors] = useState<FieldErrors>({})
  const zones = useMemo(() => allTimeZones().map((z) => ({ id: z.id, label: `${z.label} · ${z.id}`, hint: zoneOffsetLabel(z.id), keywords: zoneOffsetLabel(z.id) })), [])
  const dirty = JSON.stringify(draft) !== JSON.stringify(prefs)

  const digest = (patch: Partial<IndividualPrefs['digest']>) => {
    setDraft((d) => ({ ...d, digest: { ...d.digest, ...patch } }))
    setErrors({})
  }

  const save = () => {
    const r = validate(digestSettingsSchema, draft.digest)
    if (!r.ok) return setErrors(r.errors)
    dispatch({ type: 'savePrefs', teamId: me.id, prefs: draft })
    notify('Preferences saved', copy('These apply to the demo account you are viewing as. No email is ever sent from this prototype.', 'Saved for you on this device.'))
  }

  return (
    <div className="max-w-3xl space-y-8">
      <Notice icon="info">These settings belong to the person using this account, separate from your team defaults. {copy('In this prototype each demo account stands in for one person; a real pilot would store them per individual account inside the team workspace.', 'They are kept on this device.')}</Notice>

      <section className="rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6" aria-labelledby="notif-h">
        <h2 id="notif-h" className="text-lg font-semibold">Notifications</h2>
        <p className="mt-1 mb-4 text-sm text-muted">Choose what appears in your in-app notifications and digest.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {NOTIFICATIONS.map((n) => (
            <Checkbox key={n.key} checked={draft.notifications[n.key] ?? true} onChange={(v) => setDraft((d) => ({ ...d, notifications: { ...d.notifications, [n.key]: v } }))} label={n.label} description={n.hint} />
          ))}
        </div>
      </section>

      {!IS_LIVE && (
      <section className="rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6" aria-labelledby="digest-h">
        <h2 id="digest-h" className="text-lg font-semibold">Digest</h2>
        <p className="mt-1 mb-4 text-sm text-muted">A summary of your own records. The prototype can preview it and simulate delivery. It never connects to an inbox and never sends email. <Link to="/digest" className="font-medium text-accent">Open the digest</Link></p>
        <div className="space-y-5">
          <Checkbox checked={draft.digest.enabled} onChange={(v) => digest({ enabled: v })} label="Enable the digest" />
          <div className="grid gap-4 sm:grid-cols-2">
            <ChipGroup label="Frequency" options={[{ id: 'daily', label: 'Daily' }, { id: 'weekly', label: 'Weekly' }]} value={[draft.digest.frequency]} single size="sm" onChange={([v]) => digest({ frequency: v })} />
            <TextField label="Preferred delivery time" type="time" value={draft.digest.deliveryTime} onChange={(e) => digest({ deliveryTime: e.target.value })} error={errors.deliveryTime} />
          </div>
          <SearchSelect label="Delivery time zone" options={zones} value={draft.digest.timeZone} onChange={(timeZone) => digest({ timeZone })} error={errors.timeZone} />
          <TextField label="Recipient team email" type="email" value={draft.digest.recipientEmail} onChange={(e) => digest({ recipientEmail: e.target.value })} error={errors.recipientEmail} hint="Use a team or coach-managed address. Receiving a digest never requires inbox access. Nothing is sent in this prototype." />
          <ChipGroup label="Included categories" options={DIGEST_CATEGORIES} value={[...draft.digest.categories] as DigestCategory[]} onChange={(categories) => digest({ categories })} size="sm" error={errors.categories} />
        </div>
      </section>
      )}

      <section className="rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6" aria-labelledby="display-h">
        <h2 id="display-h" className="text-lg font-semibold">Display</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <ChipGroup label="Clock" options={[{ id: '24h', label: '24-hour' }, { id: '12h', label: '12-hour' }]} value={[draft.display.timeFormat]} single size="sm" onChange={([v]) => setDraft((d) => ({ ...d, display: { ...d.display, timeFormat: v } }))} />
          <Checkbox checked={draft.display.compactLists} onChange={(v) => setDraft((d) => ({ ...d, display: { ...d.display, compactLists: v } }))} label="Compact lists" description="Show less detail on dashboard lists." />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={save} disabled={!dirty}>Save my preferences</Button>
        <Button variant="ghost" onClick={() => { setDraft(prefs); setErrors({}) }} disabled={!dirty}>Discard changes</Button>
      </div>
    </div>
  )
}
