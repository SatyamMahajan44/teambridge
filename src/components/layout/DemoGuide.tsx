import { createContext, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../ui/Icon'

interface GuideContextValue {
  readonly open: boolean
  readonly setOpen: (open: boolean) => void
}

const GuideContext = createContext<GuideContextValue | null>(null)

// eslint-disable-next-line react-refresh/only-export-components
export function useGuide(): GuideContextValue {
  const ctx = useContext(GuideContext)
  if (!ctx) throw new Error('useGuide must be used inside <GuideProvider>')
  return ctx
}

export function GuideProvider({ children }: { readonly children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const value = useMemo(() => ({ open, setOpen }), [open])
  return <GuideContext.Provider value={value}>{children}</GuideContext.Provider>
}

const SEASON_LINKS = [
  { title: 'Review and test a design', detail: 'Switch to Savanna Circuit. Open the seeded intake review or start your own.', to: '/collaborate/reviews' },
  { title: 'Join a Build Circle', detail: 'As Jade Axis, apply to Rookies Across Time Zones. Switch to Savanna Circuit to approve it.', to: '/collaborate/circles' },
  { title: 'Unblock a rookie milestone', detail: 'Switch to Nile Gearworks and open “Get our robot driving reliably”.', to: '/learn/journey' },
  { title: 'Turn workshop interest into an event', detail: 'Request a topic, register team interest and have the organizer approve a proposal.', to: '/learn/topics' },
]

const STEPS: readonly { readonly title: string; readonly detail: string; readonly to: string }[] = [
  { title: 'Register a rookie team', detail: 'Search a country, confirm a time zone, add availability windows and languages.', to: '/register' },
  { title: 'Review recommendations', detail: 'Each shows the real overlap, e.g. “Saturday 16:00–19:00 Dubai / 07:00–10:00 Montréal”.', to: '/register' },
  { title: 'Refine with natural-language search', detail: 'Try “English-speaking team to review our Java autonomous code this weekend”.', to: '/teams' },
  { title: 'Request a connection', detail: 'See what the other team sees, then send.', to: '/teams' },
  { title: 'Switch to UFORCE and accept', detail: 'Use the demo account menu. Accept from Dashboard → Requests.', to: '/dashboard?tab=requests' },
  { title: 'Exchange messages and a code snippet', detail: 'Messages → the conversation. Wrap code in ``` java.', to: '/messages' },
  { title: 'Propose a meeting, accept it as the other team', detail: 'Proposed stays “not confirmed” until accepted. Export an .ics.', to: '/dashboard?tab=connections' },
  { title: 'Check the dashboard and digest', detail: 'The confirmed session appears in both accounts and in the digest.', to: '/digest' },
  { title: 'RSVP to a workshop, then reschedule it as host', detail: 'The “Intro to autonomous paths (demo event)” is hosted by UFORCE.', to: '/workshops' },
  { title: 'Log a session outcome', detail: 'Dashboard → Connections → Log session check-in.', to: '/dashboard?tab=connections' },
  { title: 'Resolve a public help request', detail: 'Post one, reply as the other team, then choose the solution and publish a summary.', to: '/help' },
  { title: 'Organizer approval and rematching', detail: 'Switch to the organizer role to approve a proposal. Lone Star request needs a rematch.', to: '/organizer' },
  { title: 'Refresh, then Reset demo', detail: 'State is kept in this browser. Reset restores the starting scenario.', to: '/dashboard' },
]

export function DemoGuide() {
  const { open, setOpen } = useGuide()
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="demo-guide"
        className="fixed right-4 bottom-4 z-40 flex h-11 items-center gap-2 rounded-full bg-chrome pr-4 pl-3 text-sm font-medium text-white shadow-lift transition-transform hover:-translate-y-0.5 sm:right-6 sm:bottom-6"
      >
        <Icon name="compass" className="size-5" />
        {open ? 'Close guide' : 'Demo guide'}
      </button>
      {open && (
        <aside
          id="demo-guide"
          aria-label="Presentation walkthrough"
          className="fixed right-4 bottom-18 z-40 max-h-[70vh] w-[min(22rem,calc(100vw-2rem))] animate-fade-up overflow-y-auto rounded-2xl border border-line bg-card p-4 shadow-lift sm:right-6 sm:bottom-20"
        >
          <p className="font-display text-lg font-semibold">Presentation walkthrough</p>
          <p className="mt-1 mb-2 text-sm font-semibold">Season collaboration</p>
          <ul className="mb-3 space-y-1">{SEASON_LINKS.map((step) => <li key={step.to}>
            <Link to={step.to} onClick={() => setOpen(false)} className="block rounded-lg px-2 py-2 hover:bg-sand/70">
              <span className="block text-sm font-medium">{step.title}</span><span className="block text-[12.5px] text-muted">{step.detail}</span>
            </Link>
          </li>)}</ul>
          <p className="mb-2 border-t border-line pt-3 text-sm font-semibold">Onboarding and mentorship</p>
          <ol className="space-y-1">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <Link to={s.to} className="group flex gap-3 rounded-lg px-2 py-2 hover:bg-sand/70">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-sand text-[12px] font-semibold text-ink-soft group-hover:bg-accent group-hover:text-on-accent">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">{s.title}</span>
                    <span className="block text-[12.5px] text-muted">{s.detail}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          <p className="mt-3 border-t border-line pt-3 text-[12.5px] text-muted">Use “Reset demo” in the top bar to start again.</p>
        </aside>
      )}
    </>
  )
}
