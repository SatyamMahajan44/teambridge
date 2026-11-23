import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDemo } from '../../state/DemoProvider'
import { connectionsFor, totalUnread } from '../../state/selectors'
import { useClearTemporarySearch } from '../../state/SearchProvider'
import { Button, ButtonLink } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/Toast'
import logoUrl from '../../assets/logo.svg'
import { POLICY_LINKS, SITE } from '../../config/site'
import { titleFor } from '../../lib/pageTitle'
import { AccountSwitcher } from './AccountSwitcher'
import { useLayoutSlots } from './LayoutSlots'
import { DemoGuide, useGuide } from './DemoGuide'
import { ThemeToggle } from './ThemeToggle'

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/teams', label: 'Discover' },
  { to: '/collaborate', label: 'Collaborate' },
  { to: '/learn', label: 'Learn' },
  { to: '/messages', label: 'Messages' },
  { to: '/dashboard', label: 'Dashboard' },
] as const

function PrototypeBar() {
  const { resetDemo, persisted } = useDemo()
  const { setOpen } = useGuide()
  const notify = useToast()
  const navigate = useNavigate()
  const clearSearch = useClearTemporarySearch()
  const [confirming, setConfirming] = useState(false)

  const doReset = () => {
    resetDemo()
    clearSearch()
    setConfirming(false)
    navigate('/')
    notify('Demo reset', 'All fictional data is back to its starting point.')
  }

  return (
    <div className="bg-chrome text-[13px] text-white/85">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-1.5 sm:px-6">
        <p className="flex items-center gap-2">
          <span className="inline-block size-1.5 rounded-full bg-orange-400" aria-hidden="true" />
          Interactive prototype — fictional teams and simulated activity.
          {!persisted && <span className="text-white/60">(Changes will not survive a refresh in this browser.)</span>}
        </p>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setOpen(true)} className="rounded px-2 py-0.5 text-white/85 hover:bg-white/10 hover:text-white">
            Demo guide
          </button>
          <button type="button" onClick={() => setConfirming(true)} className="flex items-center gap-1 rounded px-2 py-0.5 text-white/85 hover:bg-white/10 hover:text-white">
            <Icon name="refresh" className="size-3.5" /> Reset demo
          </button>
        </div>
      </div>
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Reset the demo?"
        description="Registered demo teams, requests, messages, meetings, reviews, circles, journeys, workshop interest, RSVPs, preferences and saved items will be cleared from this browser."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>Cancel</Button>
            <Button onClick={doReset}>Reset demo</Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">Nothing is stored anywhere except this browser, so resetting cannot affect anyone else.</p>
      </Modal>
    </div>
  )
}

function Header() {
  const { state } = useDemo()
  const slots = useLayoutSlots()
  const incoming = connectionsFor(state).incoming.length
  const unread = totalUnread(state, state.activeTeamId)
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()

  useEffect(() => setMenuOpen(false), [location.pathname])

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `relative flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'text-ink bg-sand' : 'text-ink-soft hover:text-ink hover:bg-sand/60'}`

  const links = (slots?.nav ?? NAV).map((n) => (
    <NavLink key={n.to} to={n.to} end={'end' in n && Boolean(n.end)} className={navClass}>
      {n.label}
      {n.to === '/dashboard' && incoming > 0 && (
        <span className="min-w-4 text-[13px] font-medium text-accent-strong tabular-nums" aria-label={`${incoming} incoming requests`}>
          {incoming}
        </span>
      )}
      {n.to === '/messages' && unread > 0 && (
        <span className="min-w-4 text-[13px] font-medium text-accent-strong tabular-nums" aria-label={`${unread} unread messages`}>
          {unread}
        </span>
      )}
    </NavLink>
  ))

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 rounded-lg pr-2" aria-label="TeamBridge home">
          <img src={logoUrl} alt="" className="size-8 rounded-lg ring-1 ring-line" />
          <span className="leading-none">
            <span className="block font-display text-lg font-semibold tracking-tight">TeamBridge</span>
            <span className="block text-[11px] text-muted">{slots ? 'beta' : 'working name'}</span>
          </span>
        </Link>
        <nav aria-label="Main" className="ml-2 hidden items-center gap-0 xl:ml-4 xl:gap-0.5 lg:flex">
          {links}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {slots ? slots.account : <AccountSwitcher compact />}
          {(slots?.showRegister ?? true) && <ButtonLink to="/register" size="md" className="max-sm:hidden">Register your team</ButtonLink>}
          <button
            type="button"
            className="grid size-10 place-items-center rounded-lg border border-line-strong bg-card lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <Icon name={menuOpen ? 'x' : 'menu'} className="size-5" />
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav id="mobile-nav" aria-label="Main mobile" className="animate-fade-in border-t border-line bg-paper px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-0.5">{links}</div>
          {(slots?.showRegister ?? true) && <ButtonLink to="/register" className="mt-3 w-full sm:hidden">Register your team</ButtonLink>}
        </nav>
      )}
    </header>
  )
}

/** Stand-in photographs on the home and landing pages; replace with the founding team's own. */
function PhotoCredits() {
  return (
    <p className="pt-2 text-xs">
      Photos: <a className="link text-muted" href="https://commons.wikimedia.org/wiki/File:VEX_Robotics_Competition_Robot_with_Cap.jpg" rel="noreferrer" target="_blank">Noah Wulf</a> and{' '}
      <a className="link text-muted" href="https://commons.wikimedia.org/wiki/File:Vex_Robotics_Construction.jpg" rel="noreferrer" target="_blank">NaturalSoundsYEAH!</a>, CC BY-SA 4.0, via Wikimedia Commons
    </p>
  )
}

function Footer() {
  const slots = useLayoutSlots()
  return (
    <footer className="mt-20 border-t border-line bg-sand/50">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 pt-10 pb-24 text-sm text-muted sm:px-6 md:grid-cols-[1.4fr_1fr]">
        <div className="space-y-2">
          <p className="font-display text-base font-medium text-ink">Founded by UFORCE, Dubai. Built for teams everywhere.</p>
          <p className="font-medium text-ink-soft">{SITE.disclaimer}</p>
          <p className="text-[13px]">{SITE.trademark}</p>
          <p>“TeamBridge” is a working name, not a registered brand.</p>
          <nav aria-label="Policies and safety" className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
            {POLICY_LINKS.map((l) => <Link key={l.to} to={l.to} className="font-medium link">{l.label}</Link>)}
          </nav>
          <PhotoCredits />
        </div>
        {slots ? slots.footerNote : (
          <div className="space-y-2">
            <p className="font-medium text-ink">How this prototype works</p>
            <p>All teams, requests and workshops are fictional demonstration data stored only in your browser. Nothing is sent to any real team or service.</p>
            <p>Connections are team-to-team. Coaches are expected to be involved whenever mentorship is arranged.</p>
            <p>No email is sent, no calendar or inbox is connected, and no AI service is used. Digests, meetings and messages are simulated locally.</p>
          </div>
        )}
      </div>
    </footer>
  )
}

export function AppLayout() {
  const { pathname, hash } = useLocation()
  const slots = useLayoutSlots()
  useEffect(() => {
    document.title = titleFor(pathname)
  }, [pathname])
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1))
      if (el) {
        el.scrollIntoView({ block: 'start' })
        return
      }
    }
    window.scrollTo(0, 0)
  }, [pathname, hash])

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2 focus:shadow-lift">
        Skip to content
      </a>
      {slots ? slots.topBar : <PrototypeBar />}
      <Header />
      {slots?.banner}
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pt-8 sm:px-6 sm:pt-10">
        <Suspense
          fallback={
            <div className="space-y-4 py-6" role="status" aria-live="polite" aria-label="Loading page">
              <div className="h-9 w-2/3 max-w-md animate-pulse rounded-lg bg-sand" />
              <div className="h-4 w-full max-w-xl animate-pulse rounded bg-sand" />
              <div className="h-48 animate-pulse rounded-2xl bg-sand/70" />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      {!slots && <DemoGuide />}
    </div>
  )
}
