import { timeZoneLabel } from '../../data/places'
import { formatRangeWithZone, zoneOffsetLabel } from '../../lib/time'

const cityOf = (tz: string): string => timeZoneLabel(tz).split(' / ')[0]

/**
 * Shows a time the way this prototype always does: the viewer's own time first, then the other party's
 * local time, each with an explicit zone. Nothing here is a hard-coded UTC offset: both come from Intl.
 */
export function ZonedTimes({ startsAt, minutes, viewerZone, otherZone, otherLabel, viewerLabel = 'Your time', size = 'sm' }: { readonly startsAt: string; readonly minutes: number; readonly viewerZone: string; readonly otherZone?: string; readonly otherLabel?: string; readonly viewerLabel?: string; readonly size?: 'sm' | 'lg' }) {
  const start = new Date(startsAt)
  const same = otherZone === undefined || zoneOffsetLabel(otherZone, start) === zoneOffsetLabel(viewerZone, start)
  const lg = size === 'lg'
  return (
    <div className="text-sm">
      <p className={lg ? 'font-display text-lg font-semibold text-ink' : 'font-medium text-ink'}>
        <span className={lg ? 'block font-sans text-[12.5px] font-medium text-muted' : 'text-muted'}>{viewerLabel}{lg ? '' : ': '}</span>
        {formatRangeWithZone(startsAt, minutes, viewerZone)}
      </p>
      {!same && otherZone && (
        <p className={`text-muted ${lg ? 'mt-1' : ''}`}>
          {otherLabel ?? cityOf(otherZone)}: {formatRangeWithZone(startsAt, minutes, otherZone)}
        </p>
      )}
    </div>
  )
}

export const zoneCity = cityOf
