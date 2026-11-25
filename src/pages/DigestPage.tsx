import { useMemo, useState } from 'react'
import { DigestView } from '../components/digest/DigestView'
import { Button } from '../components/ui/Button'
import { Icon } from '../components/ui/Icon'
import { PageHeader } from '../components/ui/Layout'
import { formatWithZone } from '../lib/time'
import { buildDigest } from '../state/digest'
import { useAppState } from '../state/AppState'

/** A summary of what needs the team's attention, built only from its own records. */
export function DigestPage() {
  const { state, me } = useAppState()
  const [now, setNow] = useState(() => new Date())
  const digest = useMemo(() => buildDigest(state, me.id, now), [state, me.id, now])

  return (
    <div>
      <PageHeader
        eyebrow="Summary"
        title="Your team’s summary"
        description="Requests, messages, meetings, workshops and suggestions in one place. Every item links to its source, and confirmed plans are kept apart from suggestions."
        actions={<Button variant="secondary" onClick={() => setNow(new Date())}><Icon name="refresh" /> Refresh</Button>}
      />
      <div className="mt-6 max-w-3xl rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6">
        <p className="mb-1 font-display text-xl font-medium">{digest.subject}</p>
        <p className="mb-5 text-[13px] text-muted">Updated {formatWithZone(digest.generatedAt, digest.timeZone)}</p>
        <DigestView digest={digest} />
      </div>
    </div>
  )
}
