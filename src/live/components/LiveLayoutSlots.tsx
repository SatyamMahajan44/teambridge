import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LayoutSlotsContext } from '../../components/layout/LayoutSlots'
import type { LayoutSlots } from '../../components/layout/LayoutSlots'
import { SITE } from '../../config/site'
import { STUDENT_MODE } from '../../config/studentMode'
import { useAppState } from '../../state/AppState'
import { findTeam } from '../../state/selectors'
import { useLiveSession } from '../LiveProvider'
import { LiveAccountMenu } from './LiveAccountMenu'

function StagingBar() {
  return (
    <div role="note" className="bg-warn-soft text-[13px] text-ink">
      <p className="mx-auto max-w-7xl px-4 py-1.5 sm:px-6"><strong>Staging test site.</strong> Student test mode is on. Everything here is test data and may be deleted.</p>
    </div>
  )
}

function SafetyBar() {
  return (
    <>
    {STUDENT_MODE && <StagingBar />}
    <div className="bg-chrome text-[13px] text-white/85">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-1.5 sm:px-6">
        <p>Community-built for FTC teams · not affiliated with FIRST®</p>
        <Link to="/safety" className="rounded px-2 py-0.5 font-medium text-white hover:bg-white/10">Report a concern</Link>
      </div>
    </div>
    </>
  )
}

function PendingBanner({ name }: { readonly name: string }) {
  return (
    <div role="status" className="border-b border-warn/25 bg-warn-soft">
      <p className="mx-auto max-w-7xl px-4 py-2.5 text-sm text-ink sm:px-6">
        <strong>{name} is waiting for verification.</strong> A TeamBridge moderator will confirm your team with your coach. Until then your team is hidden from the directory and cannot contact other teams. You can finish your profile and invite your team’s adults.
      </p>
    </div>
  )
}

function SuspendedBanner({ name }: { readonly name: string }) {
  return (
    <div role="alert" className="border-b border-danger/25 bg-danger/10">
      <p className="mx-auto max-w-7xl px-4 py-2.5 text-sm text-ink sm:px-6"><strong>{name} is suspended.</strong> It is hidden and cannot contact other teams. See the <Link to="/safety" className="font-medium underline">Safety page</Link> to get in touch.</p>
    </div>
  )
}

/** Navigation for a signed-in team. */
// eslint-disable-next-line react-refresh/only-export-components
export const READY_NAV: LayoutSlots['nav'] = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/teams', label: 'Discover' },
  { to: '/collaborate', label: 'Collaborate' },
  { to: '/learn', label: 'Learn' },
  { to: '/help', label: 'Help Board' },
  { to: '/messages', label: 'Messages' },
]

const FOOTER_NOTE = (
  <div className="space-y-2">
    <p className="font-medium text-ink">How TeamBridge works</p>
    <p>{STUDENT_MODE ? 'Staging test site: student test accounts are switched on. On the real TeamBridge, accounts are for coaches and adult mentors (18+).' : 'Accounts are for coaches and adult mentors (18+). Students take part through their team, never through private messages.'}</p>
    <p>Every conversation is between two teams and readable by every adult on both teams. New teams are verified by a moderator first.</p>
    <p>{SITE.trademark}</p>
  </div>
)

/** Supplies the navigation, account menu and banners to the shared layout. */
export function LiveLayoutSlots({ children }: { readonly children: ReactNode }) {
  const live = useLiveSession()
  const { state } = useAppState()
  const phase = live?.phase ?? 'loading'
  const team = findTeam(state, state.activeTeamId)

  const slots = useMemo<LayoutSlots>(() => {
    const ready = phase === 'ready'
    const banner = ready && team && !state.organizerActive
      ? team.verification === 'pending' ? <PendingBanner name={team.name} /> : team.verification === 'suspended' ? <SuspendedBanner name={team.name} /> : undefined
      : undefined
    return {
      nav: ready
        ? READY_NAV
        : [{ to: '/', label: 'Home', end: true }, { to: '/safety', label: 'Safety' }],
      account: <LiveAccountMenu />,
      topBar: <SafetyBar />,
      banner,
      footerNote: FOOTER_NOTE,
      showRegister: phase === 'needs-team',
    }
  }, [phase, team, state.organizerActive])

  return <LayoutSlotsContext.Provider value={slots}>{children}</LayoutSlotsContext.Provider>
}
