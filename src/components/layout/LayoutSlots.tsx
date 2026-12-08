import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

export interface NavItem {
  readonly to: string
  readonly label: string
  readonly end?: boolean
}

/**
 * The parts of the shared layout that depend on who is signed in (navigation, account menu, top bar,
 * banner and footer note), supplied by the app so the layout does not import sign-in code.
 */
export interface LayoutSlots {
  readonly nav: readonly NavItem[]
  readonly account: ReactNode
  readonly topBar: ReactNode
  readonly banner?: ReactNode
  readonly footerNote: ReactNode
  readonly showRegister: boolean
}

export const LayoutSlotsContext = createContext<LayoutSlots | null>(null)

export const useLayoutSlots = (): LayoutSlots | null => useContext(LayoutSlotsContext)
