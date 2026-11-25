import type { ReactNode } from 'react'
import { SUPPORT_TYPES, labelOf } from '../../data/options'
import { timeZoneLabel } from '../../data/places'
import { describeWindows } from '../../lib/availability'
import { zoneOffsetLabel } from '../../lib/time'
import type { Team } from '../../types'
import { TeamMonogram } from '../ui/TeamMonogram'
import { CapacityPill, SkillTags, experienceLabel, locationLabel, programmingLabel, seasonsLabel } from '../teams/TeamBits'
import { Icon } from '../ui/Icon'
import { TeamBadge } from '../ui/Layout'

function Row({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-[13px] font-medium text-muted">{label}</dt>
      <dd className="text-sm text-ink">{children}</dd>
    </div>
  )
}

export function ProfilePreview({ team, showPrivate = false }: { readonly team: Team; readonly showPrivate?: boolean }) {
  const versions = Object.entries(team.libraryVersions)
  return (
    <div className="rounded-2xl border border-line bg-card p-5 shadow-card">
      <div className="flex items-start gap-3 border-b border-line pb-4">
        <TeamMonogram name={team.name || 'New team'} className="size-11 text-sm" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-display text-xl font-medium">{team.name || 'Your team name'}</p>
            <TeamBadge kind={team.kind} verification={team.verification} />
          </div>
          <p className="text-sm text-muted">
            {team.number ? `Team #${team.number}` : 'Team number not listed'} · {team.city ? locationLabel(team) : 'Location not set'}
          </p>
        </div>
      </div>
      <p className="mt-3 text-sm text-ink-soft">{team.about}</p>
      <dl className="mt-2 divide-y divide-line">
        <Row label="Team age">{seasonsLabel(team)}</Row>
        <Row label="Current members">{experienceLabel(team)}</Row>
        <Row label="Languages">{team.languages.join(', ') || '—'}</Row>
        <Row label="Time zone">{team.timeZone ? `${timeZoneLabel(team.timeZone)} (${zoneOffsetLabel(team.timeZone)})` : '—'}</Row>
        <Row label="Can help with"><SkillTags skills={team.offers} /></Row>
        <Row label="Needs help with"><SkillTags skills={team.needs} tone="outline" /></Row>
        <Row label="Technical setup">
          {programmingLabel(team)}
          {team.hardware.length > 0 && ` · ${team.hardware.join(', ')}`}
          {team.sdkVersion && ` · SDK ${team.sdkVersion}`}
          {team.tools.length > 0 && <span className="text-muted"> · {team.tools.map((t) => (team.libraryVersions[t] ? `${t} ${team.libraryVersions[t]}` : t)).join(', ')}</span>}
          {versions.length === 0 && team.tools.length === 0 && ''}
        </Row>
        <Row label="Availability">{describeWindows(team.schedule)} <span className="text-muted">({team.timeZone || 'no zone'}) · {team.mode === 'either' ? 'remote or in person' : team.mode === 'remote' ? 'remote' : 'in person'}</span></Row>
        <Row label="Mentoring"><CapacityPill team={team} /></Row>
        <Row label="Prefers">{team.supportTypes.map((s) => labelOf(SUPPORT_TYPES, s)).join(', ')}</Row>
        {showPrivate && (
          <Row label="Private contact">
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
              <Icon name="lock" className="size-3.5 text-muted" />
              <span className="break-all">{team.contactEmail || '—'}</span>
              <span className="text-muted">(never shown publicly)</span>
            </span>
          </Row>
        )}
      </dl>
    </div>
  )
}
