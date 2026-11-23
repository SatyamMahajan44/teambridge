import { useMemo } from 'react'
import { noOverlapMessage, rangeFromNow, summarizeOverlap } from '../../lib/availability'
import type { Team } from '../../types'
import { Icon } from '../ui/Icon'
import { OverlapStrip } from '../teams/OverlapStrip'

/** Real overlap between two teams' availability, worded for both zones, with honest fallbacks. */
export function OverlapPanel({ me, them, compact = false }: { readonly me: Team; readonly them: Team; readonly compact?: boolean }) {
  const summary = useMemo(() => summarizeOverlap(me, them, rangeFromNow(new Date(), 28)), [me, them])
  if (!summary.hasOverlap) {
    return (
      <div className="rounded-xl border border-warn/25 bg-warn-soft px-3.5 py-3 text-sm text-warn" role="status">
        <p className="flex items-start gap-2"><Icon name="clock" className="mt-0.5 size-4" />{noOverlapMessage(summary, them.name)}</p>
        {!compact && <p className="mt-1.5 pl-6 text-ink-soft">You can still send a message, ask for asynchronous help on the Help Board, or propose a time outside the listed windows.</p>}
      </div>
    )
  }
  return (
    <div className="rounded-xl border border-line bg-paper px-3.5 py-3 text-sm text-ink" role="status">
      {summary.next && !compact && <OverlapStrip slot={summary.next} timeZone={me.timeZone} className="mb-3" />}
      <ul className="space-y-1">
        {summary.lines.map((line) => (
          <li key={line} className="flex items-start gap-2"><Icon name="check" className="mt-0.5 size-4 text-ok" />{line}</li>
        ))}
      </ul>
      {!compact && <p className="mt-2 pl-6 text-[13px] text-muted">{summary.slotCount} shared {summary.slotCount === 1 ? 'slot' : 'slots'} in the next four weeks.{summary.dstShift ? ' Clock changes inside this period will shift these times, so re-check before each session.' : ''}</p>}
    </div>
  )
}
