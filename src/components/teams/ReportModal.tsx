import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FIRST_YPP } from '../../config/site'
import { newId } from '../../lib/id'
import { useAppState } from '../../state/AppState'
import type { ReportTargetKind } from '../../types'
import { Button } from '../ui/Button'
import { ChipGroup } from '../ui/Chips'
import { TextArea } from '../ui/Field'
import { Notice } from '../ui/Layout'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/Toast'

const REASONS = [
  { id: 'youth-protection', label: 'Youth protection concern (adult–student contact)' },
  { id: 'inaccurate', label: 'Inaccurate or misleading profile' },
  { id: 'inappropriate', label: 'Inappropriate content' },
  { id: 'private-info', label: 'Shares private personal information' },
  { id: 'unsafe', label: 'Safety concern' },
  { id: 'spam', label: 'Spam or not an FTC team' },
] as const

export interface ReportTarget {
  readonly kind: ReportTargetKind
  readonly id: string
  /** The team responsible for the reported record. */
  readonly teamId: string
  readonly label: string
}

export function ReportModal({ target, open, onClose }: { readonly target: ReportTarget; readonly open: boolean; readonly onClose: () => void }) {
  const { me, dispatch } = useAppState()
  const notify = useToast()
  const [reason, setReason] = useState<string>('')
  const [details, setDetails] = useState('')
  const [error, setError] = useState<string>()

  const submit = () => {
    if (!reason) return setError('Choose a reason so moderators know what to look at.')
    dispatch({
      type: 'report',
      report: { id: newId('rep'), reporterTeamId: me.id, targetKind: target.kind, targetId: target.id, targetTeamId: target.teamId, reason, details: details.trim(), createdAt: new Date().toISOString(), status: 'open' },
    })
    notify('Report sent', 'TeamBridge moderators will review it. The reported team is not told who reported them.')
    setReason('')
    setDetails('')
    setError(undefined)
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Report ${target.label}`}
      description={'Reports go to TeamBridge moderators, never to the reported team.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="danger" onClick={submit}>{'Send report'}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <ChipGroup label="Reason" options={REASONS} value={reason ? [reason] : []} single size="sm" onChange={([v]) => { setReason(v); setError(undefined) }} error={error} />
        <TextArea label="Details" optional rows={3} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="What should a moderator know?" />
        <Notice>
          If anyone is in immediate danger, contact local emergency services first, then a parent, guardian or coach.{' Moderators are volunteers and may not respond immediately.'}{' '}
          {reason === 'youth-protection' && <>Concerns about FIRST program activities can also go to FIRST Youth Protection ({FIRST_YPP.email}). </>}
          <Link to="/safety" className="font-medium underline" onClick={onClose}>Safety &amp; reporting</Link>
        </Notice>
      </div>
    </Modal>
  )
}
