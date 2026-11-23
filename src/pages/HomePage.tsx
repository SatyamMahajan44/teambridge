import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { HelpRequestCard } from '../components/help/HelpBits'
import { TeamMonogram } from '../components/layout/AccountSwitcher'
import { OverlapStrip } from '../components/teams/OverlapStrip'
import { MatchReasons, locationLabel } from '../components/teams/TeamBits'
import { ButtonLink } from '../components/ui/Button'
import { Tag } from '../components/ui/Chips'
import { Icon } from '../components/ui/Icon'
import { skillLabel } from '../data/options'
import { rankTeams, topReasons } from '../lib/matching'
import { useDemo } from '../state/DemoProvider'
import { discoverableTeams } from '../state/selectors'

const STEPS: readonly { readonly title: string; readonly body: string }[] = [
  { title: 'Create a team profile', body: 'Where you are, which languages you speak, how you build and code, and what you can offer or need.' },
  { title: 'Find the right connection', body: 'Search nearby or across the world. Every suggestion shows real overlap between your availability and theirs, in both time zones, and explains why it might fit.' },
  { title: 'Work together', body: 'Message each other, agree a goal, propose and confirm meeting times, log short check-ins, and decide whether to continue.' },
]

function DiscoveryPreview({ className = '' }: { readonly className?: string }) {
  const { state, me } = useDemo()
  const matches = useMemo(() => rankTeams(me, discoverableTeams(state)).slice(0, 2), [me, state])
  const needs = me.needs.slice(0, 2)
  return (
    <div className={`rounded-2xl border border-line bg-card p-3 shadow-lift sm:p-4 ${className}`}>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2 text-sm">
        <Icon name="search" className="size-4 text-muted" />
        <span className="text-muted">Suggestions for</span>
        <span className="font-medium text-ink">{me.name}</span>
        {needs.map((n) => <Tag key={n} tone="outline">Needs {skillLabel(n)}</Tag>)}
      </div>
      <ul className="mt-2 divide-y divide-line">
        {matches.map((m) => (
          <li key={m.team.id}>
            <Link to={`/teams/${m.team.id}`} className="flex gap-3 rounded-lg p-3 transition-colors hover:bg-paper">
              <TeamMonogram name={m.team.name} className="size-9 text-xs" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 font-medium text-ink">
                  {m.team.name}
                  <span className="text-xs font-normal text-muted">{locationLabel(m.team)}</span>
                </p>
                <div className="mt-1"><MatchReasons reasons={topReasons(m, 1)} compact /></div>
                {m.overlap.next && <OverlapStrip slot={m.overlap.next} timeZone={me.timeZone} className="mt-2.5" />}
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/teams" className="mt-1 flex items-center justify-center gap-1 rounded-lg py-2 text-sm font-medium text-ink-soft hover:bg-sand hover:text-ink">
        See all teams <Icon name="arrowRight" className="size-3.5" />
      </Link>
    </div>
  )
}

export function HomePage() {
  const { state } = useDemo()
  const openRequests = state.helpRequests.filter((r) => r.status === 'open').slice(0, 3)

  return (
    <div className="space-y-24 sm:space-y-32">
      <section className="grid items-center gap-12 lg:min-h-[calc(100dvh-12rem)] lg:grid-cols-[1fr_1.1fr] lg:gap-16">
        <div className="animate-fade-up">
          <h1 className="text-[40px] leading-[1.06] font-medium text-ink sm:text-5xl lg:text-[60px] lg:tracking-[-0.03em]">
            Find the FTC team that can help yours
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">
            Search FIRST Tech Challenge teams nearby or worldwide by skill, language and schedule. Each suggestion shows the hours you are both free, in each team’s time zone.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/teams" size="lg">Find a team <Icon name="arrowRight" /></ButtonLink>
            <ButtonLink to="/help" size="lg" variant="secondary">Offer help</ButtonLink>
          </div>
        </div>
        <div className="relative animate-fade-up pb-0 lg:pb-16">
          <img
            src="/photos/robot-on-field.jpg"
            srcSet="/photos/robot-on-field-960.jpg 960w, /photos/robot-on-field.jpg 1280w"
            sizes="(min-width: 1024px) 50vw, 100vw"
            width={1280}
            height={853}
            alt="A student-built competition robot with an aluminium lift and omni wheels, parked on a practice field"
            className="aspect-[4/3] w-full rounded-2xl object-cover object-[30%_40%] lg:w-[88%]"
            data-source="stand-in"
          />
          <DiscoveryPreview className="relative mx-3 -mt-20 sm:mx-8 lg:absolute lg:right-0 lg:bottom-0 lg:mx-0 lg:mt-0 lg:w-[64%]" />
        </div>
      </section>

      <section aria-labelledby="how-heading" className="grid items-center gap-10 lg:grid-cols-[5fr_7fr] lg:gap-16">
        <img
          src="/photos/build-table.jpg"
          width={1000}
          height={1000}
          loading="lazy"
          decoding="async"
          alt="A robot chassis half built on a workbench, seen from above, with omni wheels, a drill, hex keys and an open parts tray"
          className="aspect-square w-full rounded-2xl object-cover max-lg:max-h-96"
          data-source="stand-in"
        />
        <div>
          <h2 id="how-heading" className="text-3xl font-medium sm:text-4xl">How a connection works</h2>
          <p className="mt-3 max-w-xl text-ink-soft">More structure than a busy group chat: searchable profiles, clear requests, and follow-through after the first message.</p>
          <ol className="mt-8 divide-y divide-line border-y border-line">
            {STEPS.map((s, i) => (
              <li key={s.title} className="grid grid-cols-[2.5rem_1fr] gap-x-4 py-5">
                <span className="pt-0.5 font-mono text-sm text-muted tabular-nums">0{i + 1}</span>
                <div>
                  <h3 className="text-lg font-medium">{s.title}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/register">Register your team</ButtonLink>
            <ButtonLink to="/workshops" variant="secondary">Browse workshops</ButtonLink>
          </div>
        </div>
      </section>

      <section aria-labelledby="requests-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="requests-heading" className="text-3xl font-medium sm:text-4xl">Teams asking for help right now</h2>
            <p className="mt-2 text-muted">Example requests from fictional demo teams</p>
          </div>
          <Link to="/help" className="inline-flex items-center gap-1 text-sm font-medium link">
            Open the Help Board <Icon name="arrowRight" className="size-3.5" />
          </Link>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {openRequests.map((r) => <HelpRequestCard key={r.id} request={r} />)}
        </div>
      </section>

      <section className="grid gap-8 border-t border-line pt-12 md:grid-cols-3" aria-labelledby="trust-heading">
        <div>
          <h2 id="trust-heading" className="text-2xl font-medium">Built for student teams</h2>
          <p className="mt-2 text-sm text-muted">Safety and privacy are part of the design, not an afterthought.</p>
        </div>
        <ul className="grid gap-x-8 gap-y-5 text-[15px] text-ink-soft sm:grid-cols-2 md:col-span-2">
          <li className="flex gap-3"><Icon name="users" className="mt-1 shrink-0 text-muted" /> Team-to-team connections, with coaches involved in arranging mentorship.</li>
          <li className="flex gap-3"><Icon name="pin" className="mt-1 shrink-0 text-muted" /> Only approximate, city-level locations are shown publicly.</li>
          <li className="flex gap-3"><Icon name="lock" className="mt-1 shrink-0 text-muted" /> Team contact addresses are never shown to other teams. Messages stay between the two team workspaces.</li>
          <li className="flex gap-3"><Icon name="flag" className="mt-1 shrink-0 text-muted" /> Every profile can be reported or blocked. No identity verification is implied.</li>
        </ul>
      </section>
    </div>
  )
}
