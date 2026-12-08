import type { ReactNode } from 'react'
import { useAppState } from '../../state/AppState'
import { postingHold } from '../../state/selectors'
import { Notice } from '../ui/Layout'

/** Shows why an unverified team cannot post, in place of the form or button that would post. */
export function VerifiedOnly({ children }: { readonly children: ReactNode }) {
  const { state } = useAppState()
  const hold = postingHold(state)
  return hold ? <Notice icon="lock">{hold}</Notice> : <>{children}</>
}
