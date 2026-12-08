import { useAppState } from '../../state/AppState'
import { findTeam, partnerId } from '../../state/selectors'
import type { Connection } from '../../types'
import type { ConnectionAction } from './ConnectionCards'
import { AcceptModal, CheckInModal, CloseModal } from './ConnectionModals'

/** Renders whichever connection modal is requested, so pages only track one piece of state. */
export function ConnectionModals({ modal, onClose }: { readonly modal: { readonly action: ConnectionAction; readonly c: Connection } | null; readonly onClose: () => void }) {
  const { state, me } = useAppState()
  const partnerOf = (c: Connection | null) => (c ? findTeam(state, partnerId(c, me.id)) : undefined)
  const pick = (a: ConnectionAction) => (modal?.action === a ? modal.c : null)
  return (
    <>
      <AcceptModal connection={pick('accept')} partner={partnerOf(pick('accept'))} onClose={onClose} />
      <CheckInModal connection={pick('checkin')} partner={partnerOf(pick('checkin'))} onClose={onClose} />
      <CloseModal connection={pick('complete')} partner={partnerOf(pick('complete'))} mode="complete" onClose={onClose} />
      <CloseModal connection={pick('rematch')} partner={partnerOf(pick('rematch'))} mode="rematch" onClose={onClose} />
    </>
  )
}
