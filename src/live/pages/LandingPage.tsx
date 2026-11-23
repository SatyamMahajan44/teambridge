import { ButtonLink } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import type { IconName } from '../../components/ui/Icon'
import { Card, EmptyState } from '../../components/ui/Layout'
import { SITE } from '../../config/site'

const POINTS: readonly { readonly icon: IconName; readonly title: string; readonly body: string }[] = [
  { icon: 'search', title: 'Find the right team', body: 'Match on skills such as Java, Blocks, CAD, engineering portfolio and outreach, shared languages and real overlapping availability across time zones.' },
  { icon: 'message', title: 'Team-to-team, never one-to-one', body: 'Conversations are between teams and visible to every adult on both teams. There are no private messages between adults and students.' },
  { icon: 'shield', title: 'Verified teams only', body: 'A moderator checks each new team before it appears in the directory or can contact anyone. Every profile and message can be reported.' },
  { icon: 'book', title: 'Ask the community', body: 'Post a structured question on the Help Board and get answers from experienced teams, with solutions you can publish for others.' },
]

/** Public home page in live mode, for visitors who are not signed in. */
export function LandingPage() {
  return (
    <div className="space-y-12">
      <section className="max-w-3xl">
        <p className="mb-2 text-[13px] font-semibold tracking-wide text-accent uppercase">For FIRST Tech Challenge teams, everywhere</p>
        <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">Your next breakthrough could start with another team.</h1>
        <p className="mt-4 text-lg text-ink-soft">TeamBridge helps FTC coaches connect their teams for mentoring, technical help and collaboration, with youth safety built in.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink to="/signin" size="lg">Coaches and mentors: sign in</ButtonLink>
          <ButtonLink to="/safety" variant="secondary" size="lg">How we keep students safe</ButtonLink>
        </div>
        <p className="mt-4 text-sm text-muted">Students: ask your coach. Accounts are for adults (18+), and you take part through your team.</p>
      </section>
      <section aria-label="How TeamBridge works" className="grid gap-4 md:grid-cols-2">
        {POINTS.map((p) => (
          <Card key={p.title} className="p-6">
            <Icon name={p.icon} className="size-6 text-accent" />
            <h2 className="mt-3 text-lg font-semibold">{p.title}</h2>
            <p className="mt-1 text-ink-soft">{p.body}</p>
          </Card>
        ))}
      </section>
      <p className="text-center text-sm text-muted">{SITE.disclaimer}</p>
    </div>
  )
}

export function NotOpenYet() {
  return <EmptyState icon="compass" title="Not open yet" body="Design reviews, Build Circles, team journeys, workshops and email digests are coming in a later release." action={<ButtonLink to="/dashboard">Go to your dashboard</ButtonLink>} />
}

export function LiveLoading({ label = 'Loading TeamBridge' }: { readonly label?: string }) {
  return (
    <div className="space-y-4 py-6" role="status" aria-live="polite" aria-label={label}>
      <div className="h-9 w-2/3 max-w-md animate-pulse rounded-lg bg-sand" />
      <div className="h-48 animate-pulse rounded-2xl bg-sand/70" />
    </div>
  )
}
