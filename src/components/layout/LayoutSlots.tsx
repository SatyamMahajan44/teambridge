import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

export interface NavItem {
  readonly to: string
  readonly label: string
  readonly end?: boolean
}

/**
 * Lets live mode replace parts of the shared layout (navigation, account menu, top bar, banner and
 * footer note) without the layout importing live-only code. The demo provides nothing.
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
