import { copy } from '../live/mode'
import { circleHref, followupHref, publicReview, publicSource, reviewAcceptsFeedback, reviewHref } from '../state/season/selectors'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { TeamMonogram } from '../components/layout/AccountSwitcher'
import { ConnectionRequestModal } from '../components/teams/ConnectionRequestModal'
import { OverlapPanel } from '../components/schedule/OverlapPanel'
import { ReportModal } from '../components/teams/ReportModal'
import { MessageLink, RequestButton, SaveTeamButton } from '../components/teams/TeamCard'
import { CapacityPill, MatchReasons, SkillTags, availabilityLabel, experienceLabel, locationLabel, programmingLabel, seasonsLabel } from '../components/teams/TeamBits'
import { Button, ButtonLink } from '../components/ui/Button'
import { Tag } from '../components/ui/Chips'
import { Icon } from '../components/ui/Icon'
import { Card, DemoLabel, EmptyState, Notice } from '../components/ui/Layout'
import { useToast } from '../components/ui/Toast'
import { SUPPORT_TYPES, labelOf } from '../data/options'
import { timeZoneLabel } from '../data/places'
import { matchTeam } from '../lib/matching'
import { formatHours, formatTimeInZone, hoursApart, relativeTime, zoneOffsetLabel } from '../lib/time'
import { useDemo } from '../state/DemoProvider'
import { blockedIds, findTeam } from '../state/selectors'
import type { Team } from '../types'

function Section({ title, children, id }: { readonly id?: string; readonly title: string; readonly children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line py-5 first:border-t-0 first:pt-0">
      <h2 className="mb-2.5 text-[13px] font-semibold tracking-wide text-muted uppercase">{title}</h2>
      {children}
    </section>
  )
}

function TimeFacts({ team, me }: { readonly team: Team; readonly me: Team }) {
  const now = new Date()
  const diff = hoursApart(team.timeZone, me.timeZone, now)
  return (
    <ul className="space-y-1 text-sm text-ink-soft">
      <li>{timeZoneLabel(team.timeZone)} ({zoneOffsetLabel(team.timeZone, now)}) · local time now {formatTimeInZone(now, team.timeZone)}</li>
      <li className="text-muted">{team.id === me.id ? 'This is your team.' : diff === 0 ? 'Same time zone as you.' : `${formatHours(diff)} from ${me.name}.`}</li>
    </ul>
  )
}

function Sidebar({ team, me, onRequest, onReport }: { readonly team: Team; readonly me: Team; readonly onRequest: () => void; readonly onReport: () => void }) {
  const { state, dispatch } = useDemo()
  const notify = useToast()
  const blocked = blockedIds(state).includes(team.id)
  const match = matchTeam(me, team)
  const isMe = team.id === me.id

  const toggleBlock = () => {
    dispatch({ type: 'toggleBlock', teamId: team.id, at: new Date().toISOString() })
    notify(blocked ? `${team.name} unblocked` : `${team.name} blocked${copy(' (demo)', '')}`, blocked ? undefined : copy('They are hidden from your searches and cannot be requested. Nothing was sent to them.', 'They are hidden from your searches and cannot contact your team. They are not told.'))
  }

  return (
    <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
      {!isMe && (
        <Card className="p-5">
          <CapacityPill team={team} />
          <div className="mt-4 grid grid-cols-2 gap-2 *:w-full *:justify-center *:first:col-span-2">
            {blocked ? (
              <Button variant="secondary" disabled title="Unblock this team to send a request">Request connection</Button>
            ) : (
              <RequestButton teamId={team.id} onRequest={onRequest} size="md" />
            )}
            <SaveTeamButton teamId={team.id} size="md" />
            <MessageLink teamId={team.id} size="md" />
          </div>
          {blocked && <p className="mt-2 text-[13px] text-muted">You blocked this team. Unblock to send a request.</p>}
          <div className="mt-4"><OverlapPanel me={me} them={team} /></div>
          <div className="mt-5 border-t border-line pt-4">
            <p className="mb-2 text-[13px] font-semibold text-ink">Why {team.name} for {me.name}</p>
            <MatchReasons reasons={match.reasons} cautions={match.cautions} compact />
          </div>
        </Card>
      )}
      <Notice icon="lock">
        Contact details are shared only after both teams agree to connect. Coaches are expected to be involved in arranging any mentorship. Profiles are self-reported; no identity verification has taken place.
      </Notice>
      {!isMe && (
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={onReport}><Icon name="flag" /> Report profile</Button>
          <Button variant="ghost" size="sm" onClick={toggleBlock}><Icon name="ban" /> {blocked ? 'Unblock team' : 'Block team'}</Button>
        </div>
      )}
    </aside>
  )
}

export function TeamProfilePage() {
  const { id = '' } = useParams()
  const { state, me } = useDemo()
  const team = findTeam(state, id)
  const [requesting, setRequesting] = useState(false)
  const [reporting, setReporting] = useState(false)

  if (!team) {
    return <EmptyState icon="search" title="Team not found" body={copy('This demo team may have been removed when the demo was reset.', 'This team is not in the directory. It may be waiting for verification or no longer on TeamBridge.')} action={<ButtonLink to="/teams">Back to Find Teams</ButtonLink>} />
  }

  const isMe = team.id === me.id
  const reviews = state.season.reviews.filter((r) => r.teamId === team.id && publicReview(r) && reviewAcceptsFeedback(r))
  const circles = state.season.circles.filter((c) => !c.archived && c.publicMembers.includes(team.id))
  const followups = state.season.followups.filter((f) => f.teamId === team.id && f.published && publicSource(state, f.source))
  return (
    <div>
      <Link to="/teams" className="mb-5 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <Icon name="chevron" className="size-3.5 rotate-180" /> All teams
      </Link>
      <header className="flex flex-col gap-5 border-b border-line pb-7 sm:flex-row sm:items-center">
        <TeamMonogram name={team.name} className="size-16 rounded-2xl text-xl" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-semibold sm:text-4xl">{team.name}</h1>
            <DemoLabel kind={team.kind} />
            {team.acceptingRequests && <Tag tone="ok">Accepting requests</Tag>}
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-muted">
            <span>{team.number ? `${team.kind === 'demo' ? 'Demo ' : ''}#${team.number}` : 'Team number not listed'}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1"><Icon name="pin" className="size-4" />{locationLabel(team)} (approximate)</span>
            <span aria-hidden="true">·</span>
            <span>{seasonsLabel(team)} · members: {experienceLabel(team).split(' · ')[0].toLowerCase()}</span>
          </p>
        </div>
        {isMe && <ButtonLink to="/preferences?tab=team" variant="secondary">Edit profile</ButtonLink>}
      </header>

      {team.placeholderProfile && (
        <div className="mt-5">
          <Notice tone="accent">This founding-team profile uses placeholder skills and availability for the demo. Edit it from the dashboard before presenting.</Notice>
        </div>
      )}

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_21rem]">
        <div>
          <Section title="Overview"><p className="max-w-2xl text-[15.5px] leading-relaxed text-ink-soft">{team.about}</p></Section>
          <Section title="Can help with"><SkillTags skills={team.offers} highlight={me.needs} /></Section>
          <Section title="Looking for help with"><SkillTags skills={team.needs} tone="outline" /></Section>
          <Section title="Technical setup">
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-muted">Programming</dt><dd className="mt-0.5 font-medium">{programmingLabel(team)}</dd></div>
              <div><dt className="text-muted">Hardware</dt><dd className="mt-0.5 font-medium">{team.hardware.join(', ') || '—'}</dd></div>
              <div><dt className="text-muted">Libraries & tools</dt><dd className="mt-0.5 font-medium">{team.tools.map((t) => (team.libraryVersions[t] ? `${t} ${team.libraryVersions[t]}` : t)).join(', ') || '—'}{team.sdkVersion ? ` · SDK ${team.sdkVersion}` : ''}</dd></div>
            </dl>
          </Section>
          <Section title="Languages & time zone">
            <p className="mb-1.5 text-sm text-ink"><Icon name="globe" className="mr-1 inline size-4 align-[-3px]" />{team.languages.join(', ')}</p>
            <TimeFacts team={team} me={me} />
          </Section>
          <Section title="Availability & capacity">
            <ul className="space-y-1.5 text-sm text-ink-soft">
              <li>Typically available: {availabilityLabel(team)} <span className="text-muted">({timeZoneLabel(team.timeZone)} time, {zoneOffsetLabel(team.timeZone)})</span></li>
              {team.schedule.exceptions.length > 0 && <li className="text-muted">{team.schedule.exceptions.length} date-specific {team.schedule.exceptions.length === 1 ? 'exception' : 'exceptions'} listed.</li>}
              <li className="text-muted">Availability last confirmed {team.availabilityConfirmedAt ? relativeTime(team.availabilityConfirmedAt) : 'never'} · last active {team.lastActiveAt ? relativeTime(team.lastActiveAt) : 'unknown'} · capacity updated {team.capacityUpdatedAt ? relativeTime(team.capacityUpdatedAt) : 'unknown'}</li>
              <li>Meeting format: {team.mode === 'either' ? 'Remote or in person' : team.mode === 'remote' ? 'Remote' : 'In person'}</li>
              <li><CapacityPill team={team} /></li>
            </ul>
          </Section>
          <Section title="Preferred collaboration">
            <div className="flex flex-wrap gap-1.5">{team.supportTypes.map((s) => <Tag key={s} tone="outline">{labelOf(SUPPORT_TYPES, s)}</Tag>)}</div>
          </Section>
          <Section id="public-resources" title="Public resources">
            {team.resources.length === 0 ? (
              <p className="text-sm text-muted">No public resources shared yet.</p>
            ) : (
              <ul className="space-y-2">
                {team.resources.map((r) => (
                  <li key={r.title} id={`resource-${encodeURIComponent(r.title)}`} className="flex scroll-mt-24 flex-wrap items-center gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5 text-sm">
                    <Icon name="book" className="text-muted" />
                    <span className="flex-1 font-medium">{r.title}</span>
                    <span className="text-[12.5px] text-muted">{r.kind}{copy(' · demo listing', '')}</span>
                    {!state.organizerActive && <ButtonLink size="sm" variant="ghost" to={`/collaborate/follow-ups/new?team=${team.id}&resource=${encodeURIComponent(r.title)}`}>Share a follow-up</ButtonLink>}
                    {state.season.followups.filter((f) => f.published && f.source.kind === 'resource' && f.source.teamId === team.id && f.source.title === r.title).map((f) => <Link key={f.id} to={followupHref(f.id)} className="w-full text-sm font-medium text-accent hover:underline">{f.adapted}</Link>)}
                  </li>
                ))}
              </ul>
            )}
          </Section>
          {reviews.length > 0 && <Section title="Open public design reviews"><ul className="space-y-2 text-sm">{reviews.map((r) => <li key={r.id}><Link to={reviewHref(r.id)} className="font-medium text-accent hover:underline">{r.title}</Link></li>)}</ul></Section>}
          {circles.length > 0 && <Section title="Public Build Circle participation"><ul className="space-y-2 text-sm">{circles.map((c) => <li key={c.id}><Link to={circleHref(c.id)} className="font-medium text-accent hover:underline">{c.name}</Link></li>)}</ul></Section>}
          {followups.length > 0 && <Section title="Published test follow-ups"><ul className="space-y-2 text-sm">{followups.map((f) => <li key={f.id}><Link to={followupHref(f.id)} className="font-medium text-accent hover:underline">{f.adapted}</Link></li>)}</ul></Section>}
        </div>
        <Sidebar team={team} me={me} onRequest={() => setRequesting(true)} onReport={() => setReporting(true)} />
      </div>

      <ConnectionRequestModal teamId={requesting ? team.id : null} onClose={() => setRequesting(false)} />
      <ReportModal target={{ kind: 'team', id: team.id, teamId: team.id, label: team.name }} open={reporting} onClose={() => setReporting(false)} />
    </div>
  )
}
