import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAppState } from '../../state/AppState'
import { connectionsFor, totalUnread } from '../../state/selectors'
import { ButtonLink } from '../ui/Button'
import { Icon } from '../ui/Icon'
import logoLightUrl from '../../assets/logo-light.svg'
import logoDarkUrl from '../../assets/logo-dark.svg'
import { POLICY_LINKS, SITE } from '../../config/site'
import { titleFor } from '../../lib/pageTitle'
import { useLayoutSlots } from './LayoutSlots'
import type { LayoutSlots } from './LayoutSlots'
import { ThemeToggle } from './ThemeToggle'

/** Before the app supplies its slots (only in isolated renders): no navigation, no account menu. */
const NO_SLOTS: LayoutSlots = { nav: [], account: null, topBar: null, footerNote: null, showRegister: false }

function Header() {
  const { state } = useAppState()
  const slots = useLayoutSlots() ?? NO_SLOTS
  const incoming = connectionsFor(state).incoming.length
  const unread = totalUnread(state, state.activeTeamId)
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()

  useEffect(() => setMenuOpen(false), [location.pathname])

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `relative flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'text-ink bg-sand' : 'text-ink-soft hover:text-ink hover:bg-sand/60'}`

  const links = slots.nav.map((n) => (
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
        <Link to="/" className="flex shrink-0 items-center gap-2 rounded-lg pr-2" aria-label="TeamBridge by UFORCE, home">
          <img src={logoLightUrl} alt="" className="logo-light h-12 w-auto" />
          <img src={logoDarkUrl} alt="" className="logo-dark h-12 w-auto" />
        </Link>
        <nav aria-label="Main" className="ml-2 hidden items-center gap-0 xl:ml-4 xl:gap-0.5 lg:flex">
          {links}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {slots.account}
          {slots.showRegister && <ButtonLink to="/register" size="md" className="max-sm:hidden">Register your team</ButtonLink>}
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
          {slots.showRegister && <ButtonLink to="/register" className="mt-3 w-full sm:hidden">Register your team</ButtonLink>}
        </nav>
      )}
    </header>
  )
}

function Footer() {
  const slots = useLayoutSlots() ?? NO_SLOTS
  return (
    <footer className="mt-20 border-t border-line bg-sand/50">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 pt-10 pb-24 text-sm text-muted sm:px-6 md:grid-cols-[1.4fr_1fr]">
        <div className="space-y-2">
          <p className="font-display text-base font-medium text-ink">Founded by UFORCE, Dubai. Built for teams everywhere.</p>
          <p className="font-medium text-ink-soft">{SITE.disclaimer}</p>
          <nav aria-label="Policies and safety" className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
            {POLICY_LINKS.map((l) => <Link key={l.to} to={l.to} className="font-medium link">{l.label}</Link>)}
          </nav>
          <p className="text-[13px]">© {new Date().getFullYear()} {SITE.name}</p>
        </div>
        {slots.footerNote}
      </div>
    </footer>
  )
}

export function AppLayout() {
  const { pathname, hash } = useLocation()
  const slots = useLayoutSlots() ?? NO_SLOTS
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
      {slots.topBar}
      <Header />
      {slots.banner}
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
    </div>
  )
}
