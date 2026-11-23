import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { HelpRequestCard } from '../components/help/HelpBits'
import { TeamMonogram } from '../components/layout/AccountSwitcher'
import { useGuide } from '../components/layout/DemoGuide'
import { MatchReasons, locationLabel } from '../components/teams/TeamBits'
import { Button, ButtonLink } from '../components/ui/Button'
import { Tag } from '../components/ui/Chips'
import { Icon } from '../components/ui/Icon'
import type { IconName } from '../components/ui/Icon'
import { skillLabel } from '../data/options'
import { rankTeams, topReasons } from '../lib/matching'
import { useDemo } from '../state/DemoProvider'
import { discoverableTeams } from '../state/selectors'

const STEPS: readonly { readonly icon: IconName; readonly title: string; readonly body: string }[] = [
  { icon: 'users', title: 'Create a team profile', body: 'Where you are, which languages you speak, how you build and code, and what you can offer or need.' },
  { icon: 'search', title: 'Find the right connection', body: 'Search nearby or across the world. Every suggestion shows real overlap between your availability and theirs, in both time zones, and explains why it might be a good fit.' },
  { icon: 'bolt', title: 'Work together', body: 'Message each other, agree a goal, propose and confirm meeting times, log short check-ins, and decide whether to continue.' },
]

function DiscoveryPreview() {
  const { state, me } = useDemo()
  const matches = useMemo(() => rankTeams(me, discoverableTeams(state)).slice(0, 3), [me, state])
  const needs = me.needs.slice(0, 2)
  return (
    <div className="relative rounded-3xl border border-line bg-card p-4 shadow-lift sm:p-5">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2.5 text-sm">
        <Icon name="search" className="size-4 text-muted" />
        <span className="text-muted">Suggestions for</span>
        <span className="font-semibold text-ink">{me.name}</span>
        {needs.map((n) => <Tag key={n} tone="accent">Needs {skillLabel(n)}</Tag>)}
      </div>
      <ul className="mt-3 space-y-2.5">
        {matches.map((m) => (
          <li key={m.team.id}>
            <Link to={`/teams/${m.team.id}`} className="flex gap-3 rounded-xl border border-transparent p-3 transition-colors hover:border-line hover:bg-paper">
              <TeamMonogram name={m.team.name} className="size-9 text-xs" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 font-semibold text-ink">
                  {m.team.name}
                  <span className="text-[12px] font-normal text-muted">{locationLabel(m.team)} · demo</span>
                </p>
                <div className="mt-1"><MatchReasons reasons={topReasons(m, 2)} compact /></div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/teams" className="mt-2 flex items-center justify-center gap-1 rounded-xl py-2 text-sm font-medium text-accent hover:bg-accent-soft">
        See all teams <Icon name="arrowRight" className="size-3.5" />
      </Link>
    </div>
  )
}

export function HomePage() {
  const { state } = useDemo()
  const { setOpen } = useGuide()
  const openRequests = state.helpRequests.filter((r) => r.status === 'open').slice(0, 3)

  return (
    <div className="space-y-20 sm:space-y-24">
      <section className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        <div className="animate-fade-up">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1 text-[13px] text-ink-soft">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
            For FIRST Tech Challenge (FTC) teams, everywhere
          </p>
          <h1 className="text-4xl leading-[1.05] font-bold text-ink sm:text-5xl lg:text-[3.6rem]">
            Your next breakthrough could start with <span className="text-accent">another team.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">
            Find FTC teams nearby or across the world for mentorship, technical help, and collaboration.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <ButtonLink to="/teams" size="lg">Find a Team <Icon name="arrowRight" /></ButtonLink>
            <ButtonLink to="/help" size="lg" variant="secondary">Offer Help</ButtonLink>
            <Button size="lg" variant="ghost" onClick={() => setOpen(true)}>
              <Icon name="compass" className="size-5" /> Explore Demo
            </Button>
          </div>
          <p className="mt-6 text-sm text-muted">
            Find the right team. Solve the next problem. Grow together.
          </p>
        </div>
        <DiscoveryPreview />
      </section>

      <section aria-labelledby="how-heading">
        <h2 id="how-heading" className="text-2xl font-semibold sm:text-3xl">How it works</h2>
        <p className="mt-1.5 max-w-2xl text-muted">More structure than a busy group chat: searchable profiles, clear requests, and follow-through after the first message.</p>
        <ol className="mt-7 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-line bg-card p-6 shadow-card">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent"><Icon name={s.icon} className="size-5" /></span>
                <span className="font-display text-sm font-semibold text-muted">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">{s.body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink to="/register">Register Your Team</ButtonLink>
          <ButtonLink to="/workshops" variant="secondary">Browse workshops</ButtonLink>
        </div>
      </section>

      <section aria-labelledby="requests-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="requests-heading" className="text-2xl font-semibold sm:text-3xl">Teams asking for help right now</h2>
            <p className="mt-1.5 text-muted">Example requests from fictional demo teams.</p>
          </div>
          <Link to="/help" className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:text-accent-strong">
            Open the Help Board <Icon name="arrowRight" className="size-3.5" />
          </Link>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {openRequests.map((r) => <HelpRequestCard key={r.id} request={r} />)}
        </div>
      </section>

      <section className="grid gap-6 rounded-3xl border border-line bg-sand/60 p-6 sm:p-8 md:grid-cols-3" aria-labelledby="trust-heading">
        <div>
          <h2 id="trust-heading" className="text-xl font-semibold">Built for student teams</h2>
          <p className="mt-1.5 text-sm text-muted">Safety and privacy are part of the design, not an afterthought.</p>
        </div>
        <ul className="space-y-3 text-[15px] text-ink-soft md:col-span-2 md:grid md:grid-cols-2 md:gap-4 md:space-y-0">
          <li className="flex gap-2.5"><Icon name="users" className="mt-1 text-accent" /> Team-to-team connections, with coaches involved in arranging mentorship.</li>
          <li className="flex gap-2.5"><Icon name="pin" className="mt-1 text-accent" /> Only approximate, city-level locations are shown publicly.</li>
          <li className="flex gap-2.5"><Icon name="lock" className="mt-1 text-accent" /> Team contact addresses are never shown to other teams. Messages stay between the two team workspaces.</li>
          <li className="flex gap-2.5"><Icon name="flag" className="mt-1 text-accent" /> Every profile can be reported or blocked. No identity verification is implied.</li>
        </ul>
      </section>

      <p className="text-center text-sm text-muted">
        Founded by UFORCE, Dubai. Built for teams everywhere.
      </p>
    </div>
  )
}
