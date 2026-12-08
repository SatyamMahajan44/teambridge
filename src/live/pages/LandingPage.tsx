import { ButtonLink } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import type { IconName } from '../../components/ui/Icon'
import { STUDENT_MODE } from '../../config/studentMode'

const POINTS: readonly { readonly icon: IconName; readonly title: string; readonly body: string }[] = [
  { icon: 'search', title: 'Find the right team', body: 'Match on skills such as Java, Blocks, CAD, engineering portfolio and outreach, shared languages and real overlapping availability across time zones.' },
  { icon: 'message', title: 'Team-to-team, never one-to-one', body: 'Conversations are between teams and visible to every adult on both teams. There are no private messages between adults and students.' },
  { icon: 'shield', title: 'Verified teams only', body: 'A moderator checks each new team before it appears in the directory or can contact anyone. Every profile and message can be reported.' },
  { icon: 'book', title: 'Ask the community', body: 'Post a structured question on the Help Board and get answers from experienced teams, with solutions you can publish for others.' },
  { icon: 'users', title: 'Review designs and build together', body: 'Ask other teams to review a design decision, join a small Build Circle that meets regularly, and credit the ideas you tried.' },
  { icon: 'calendar', title: 'Learn through the season', body: 'Plan your season with FTC starter milestones, request workshop topics, and join workshops hosted by other teams.' },
]

/** Public home page in live mode, for visitors who are not signed in. */
export function LandingPage() {
  return (
    <div className="space-y-24 sm:space-y-32">
      <section className="grid items-center gap-12 lg:min-h-[calc(100dvh-12rem)] lg:grid-cols-[1fr_1.1fr] lg:gap-16">
        <div className="animate-fade-up">
          <h1 className="text-[40px] leading-[1.06] font-medium sm:text-5xl lg:text-[60px] lg:tracking-[-0.03em]">Connect your FTC team with teams that can help</h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">TeamBridge lets FIRST Tech Challenge coaches find other teams for mentoring and technical help. A moderator checks every team before it is listed.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/signin" size="lg">{STUDENT_MODE ? 'Sign in' : 'Sign in as a coach'}</ButtonLink>
            <ButtonLink to="/safety" variant="secondary" size="lg">How we keep students safe</ButtonLink>
          </div>
          <p className="mt-6 max-w-md text-sm text-muted">{STUDENT_MODE ? 'Staging test site: students, coaches and mentors can all sign in here.' : 'Students: ask your coach. Accounts are for adults (18+), and you take part through your team.'}</p>
        </div>
        <img
          src="/photos/partner-teams.jpg"
          srcSet="/photos/partner-teams-960.jpg 960w, /photos/partner-teams.jpg 1600w"
          sizes="(min-width: 1024px) 50vw, 100vw"
          width={1600}
          height={1067}
          alt="UFORCE and a partner team from Vietnam with their mentor, holding drive controllers beside the field"
          className="aspect-[4/3] w-full animate-fade-up rounded-2xl object-cover object-[55%_40%]"
        />
      </section>
      <section aria-labelledby="how-h" className="grid gap-10 lg:grid-cols-[5fr_7fr] lg:gap-16">
        <div>
          <h2 id="how-h" className="text-3xl font-medium sm:text-4xl">How TeamBridge works</h2>
          <img src="/photos/match-auditorium.jpg" width={1200} height={857} loading="lazy" decoding="async" alt="Drive teams and a referee watch four robots compete for balls on an FTC field in a packed auditorium" className="mt-8 aspect-square w-full rounded-2xl object-cover max-lg:hidden" />
        </div>
        <ul className="divide-y divide-line border-y border-line">
          {POINTS.map((p) => (
            <li key={p.title} className="grid grid-cols-[1.5rem_1fr] gap-x-4 py-6">
              <Icon name={p.icon} className="mt-1 size-5 text-muted" />
              <div>
                <h3 className="text-lg font-medium">{p.title}</h3>
                <p className="mt-1 leading-relaxed text-ink-soft">{p.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export function LiveLoading({ label = 'Loading TeamBridge' }: { readonly label?: string }) {
  return (
    <div className="space-y-4 py-6" role="status" aria-live="polite" aria-label={label}>
      <div className="h-9 w-2/3 max-w-md animate-pulse rounded-lg bg-sand" />
      <div className="h-48 animate-pulse rounded-2xl bg-sand/70" />
    </div>
  )
}
