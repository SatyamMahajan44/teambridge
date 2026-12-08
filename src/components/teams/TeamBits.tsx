import { EXPERIENCE, PROGRAMMING, labelOf, skillLabel } from '../../data/options'
import { countryName } from '../../data/places'
import { describeWindows } from '../../lib/availability'
import { canHelpOnce, canMentorOngoing } from '../../lib/matching'
import type { MatchReason } from '../../lib/matching'
import type { SkillId, Team } from '../../types'
import { Tag } from '../ui/Chips'
import { Icon } from '../ui/Icon'

export const experienceLabel = (t: Pick<Team, 'experience'>): string => {
  const opt = EXPERIENCE.find((e) => e.id === t.experience)
  return opt ? `${opt.label} · ${opt.hint}` : t.experience
}

export const locationLabel = (t: Pick<Team, 'city' | 'country'>): string => `${t.city}, ${countryName(t.country)}`

export const programmingLabel = (t: Pick<Team, 'programming'>): string => labelOf(PROGRAMMING, t.programming)

/** A team's own windows, in its own time zone. Never compared across zones here: see OverlapPanel for that. */
export const availabilityLabel = (t: Pick<Team, 'schedule'>): string => describeWindows(t.schedule)

export const seasonsLabel = (t: Pick<Team, 'seasonsActive'>): string => (t.seasonsActive <= 0 ? 'First season' : t.seasonsActive >= 4 ? '5+ seasons' : `${t.seasonsActive + 1} seasons`)

/** Separate wording for ongoing mentoring and one-time help. */
export function capacityText(t: Pick<Team, 'capacity' | 'acceptingRequests' | 'mentoringPaused' | 'oneTimeHelp'>): string {
  if (!t.acceptingRequests) return 'Not accepting requests right now'
  const once = canHelpOnce(t) ? ' · open to one-time questions' : ''
  if (t.mentoringPaused) return `Ongoing mentoring paused${once}`
  if (t.capacity <= 0) return `Not offering ongoing mentoring${once || ' · not taking questions'}`
  return `${t.capacity === 1 ? '1 ongoing mentoring spot' : `${t.capacity}${t.capacity >= 3 ? '+' : ''} ongoing mentoring spots`}${once}`
}

export function CapacityPill({ team }: { readonly team: Pick<Team, 'capacity' | 'acceptingRequests' | 'mentoringPaused' | 'oneTimeHelp'> }) {
  const open = canMentorOngoing(team)
  return (
    <span className={`inline-flex items-start gap-1.5 text-[13px] font-medium [&>span:first-child]:mt-1.5 ${open ? 'text-ok' : 'text-muted'}`}>
      <span className={`size-2 shrink-0 rounded-full ${open ? 'bg-ok' : 'bg-line-strong'}`} aria-hidden="true" />
      {capacityText(team)}
    </span>
  )
}

export function SkillTags({ skills, tone = 'neutral', limit, highlight = [] }: { readonly skills: readonly SkillId[]; readonly tone?: 'neutral' | 'outline'; readonly limit?: number; readonly highlight?: readonly SkillId[] }) {
  if (skills.length === 0) return <span className="text-[13px] text-muted">None listed</span>
  const shown = limit ? skills.slice(0, limit) : skills
  const more = skills.length - shown.length
  return (
    <div className="flex flex-wrap gap-1">
      {shown.map((s) => (
        <Tag key={s} tone={highlight.includes(s) ? 'accent' : tone}>
          {skillLabel(s)}
        </Tag>
      ))}
      {more > 0 && <Tag tone="outline">+{more}</Tag>}
    </div>
  )
}

export function MatchReasons({ reasons, cautions = [], compact = false }: { readonly reasons: readonly MatchReason[]; readonly cautions?: readonly string[]; readonly compact?: boolean }) {
  if (reasons.length === 0 && cautions.length === 0) return null
  return (
    <ul className={`space-y-1 ${compact ? 'text-[13px]' : 'text-sm'}`} aria-label="Why this team was suggested">
      {reasons.map((r) => (
        <li key={r.text} className="flex items-start gap-2 text-ink-soft">
          <Icon name="check" className="mt-0.5 size-3.5 text-ok" />
          <span>{r.text}</span>
        </li>
      ))}
      {cautions.map((c) => (
        <li key={c} className="flex items-start gap-2 text-muted">
          <Icon name="info" className="mt-0.5 size-3.5" />
          <span>{c}</span>
        </li>
      ))}
    </ul>
  )
}
