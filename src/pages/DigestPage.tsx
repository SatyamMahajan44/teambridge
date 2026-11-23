import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DigestView, EmailPreview } from '../components/digest/DigestView'
import { Button, ButtonLink } from '../components/ui/Button'
import { Icon } from '../components/ui/Icon'
import { Notice, PageHeader } from '../components/ui/Layout'
import { Tabs } from '../components/ui/Tabs'
import { useToast } from '../components/ui/Toast'
import { newId } from '../lib/id'
import { formatWithZone, relativeTime } from '../lib/time'
import { buildDigest } from '../state/digest'
import { useDemo } from '../state/DemoProvider'

type View = 'page' | 'email'

export function DigestPage() {
  const { state, me, prefs, dispatch } = useDemo()
  const notify = useToast()
  const [view, setView] = useState<View>('page')
  const [now, setNow] = useState(() => new Date())
  const digest = useMemo(() => buildDigest(state, me.id, now), [state, me.id, now])
  const log = state.digestLog.filter((d) => d.teamId === me.id)
  const d = prefs.digest

  const simulate = () => {
    const at = new Date()
    setNow(at)
    const fresh = buildDigest(state, me.id, at)
    dispatch({ type: 'recordDigestDelivery', delivery: { id: newId('dg'), teamId: me.id, at: at.toISOString(), subject: fresh.subject, itemCount: fresh.itemCount, simulated: true } })
    notify('Delivery simulated', d.recipientEmail ? `A digest for ${d.recipientEmail} was generated locally. No email was sent.` : 'Generated locally. Set a recipient email in preferences. No email is ever sent.')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Digest"
        title="Your personalized digest"
        description="A summary built only from your own records. Every item links to its source. Confirmed commitments are kept apart from suggestions."
        actions={<><ButtonLink to="/preferences?tab=mine" variant="secondary"><Icon name="settings" /> Digest settings</ButtonLink><Button variant="secondary" onClick={() => { setNow(new Date()); notify('Digest refreshed', 'Rebuilt from your current records.') }}><Icon name="refresh" /> Preview Digest</Button><Button onClick={simulate}><Icon name="send" /> Simulate Delivery</Button></>}
      />
      <div className="mt-5"><Notice icon="lock">Prototype: this does not connect to Gmail or Outlook, does not read email and does not send email. “Simulate delivery” only records that a digest would have been generated. Summaries are deterministic and need no AI service.</Notice></div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div>
          <Tabs label="Digest views" tabs={[{ id: 'page', label: 'Digest page' }, { id: 'email', label: 'Email-style preview' }]} value={view} onChange={setView} idPrefix="digest" />
          <div className="mt-5">
            {!d.enabled && <div className="mb-4"><Notice icon="info" tone="accent">The digest is switched off, so nothing would be delivered. You can still preview it here. <Link to="/preferences?tab=mine" className="font-semibold underline">Turn it on</Link></Notice></div>}
            {view === 'page' ? (
              <div className="rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6">
                <p className="mb-1 font-display text-xl font-semibold">{digest.subject}</p>
                <p className="mb-5 text-[13px] text-muted">Generated {formatWithZone(digest.generatedAt, digest.timeZone)} · {digest.frequency}</p>
                <DigestView digest={digest} />
              </div>
            ) : (
              <EmailPreview digest={digest} to={d.recipientEmail} from="TeamBridge prototype <no-reply@example.invalid>" sentAt={formatWithZone(digest.generatedAt, digest.timeZone)} />
            )}
          </div>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line bg-card p-5 shadow-card">
            <p className="font-semibold">Delivery settings</p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted">Status</dt><dd className="font-medium">{d.enabled ? 'Enabled' : 'Disabled'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Frequency</dt><dd className="font-medium capitalize">{d.frequency}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Delivery time</dt><dd className="font-medium">{d.deliveryTime} {d.timeZone.split('/').pop()?.replace('_', ' ')}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Recipient</dt><dd className="min-w-0 break-all font-medium">{d.recipientEmail || 'Not set'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Categories</dt><dd className="font-medium">{d.categories.length} of 8</dd></div>
            </dl>
          </div>
          <div className="rounded-2xl border border-line bg-card p-5 shadow-card" aria-labelledby="log-h">
            <p id="log-h" className="font-semibold">Simulated deliveries</p>
            {log.length === 0 ? <p className="mt-2 text-sm text-muted">None yet. Use “Simulate Delivery”.</p> : <ul className="mt-2 space-y-2 text-sm">{log.slice(0, 5).map((l) => <li key={l.id} className="rounded-lg bg-paper px-3 py-2"><p className="font-medium">{l.itemCount} {l.itemCount === 1 ? 'item' : 'items'}</p><p className="text-[12.5px] text-muted">{relativeTime(l.at)} · simulated, not sent</p></li>)}</ul>}
          </div>
        </aside>
      </div>
    </div>
  )
}
