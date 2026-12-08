import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Tag } from '../../components/ui/Chips'
import { Card, EmptyState, Notice } from '../../components/ui/Layout'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { useAppState } from '../../state/AppState'
import { membersOf } from '../../state/selectors'
import { useLiveSession } from '../LiveProvider'
import { supabase } from '../supabase'
import { downloadDataExport } from '../dataExport'
import { STUDENT_MODE } from '../../config/studentMode'

const ROLE_LABELS = { coach: 'Coach', mentor: 'Adult mentor', student: 'Student (staging test account)' } as const

/** Live team members: invite codes, removal and ownership transfer. Every call is checked by the database. */
export function LiveMembers() {
  const { state, me } = useAppState()
  const live = useLiveSession()
  const notify = useToast()
  const [invite, setInvite] = useState<{ code: string; role: string } | null>(null)
  const myRole = state.viewer?.roles[me.id]
  const isAdmin = myRole === 'owner' || myRole === 'coach'
  const members = membersOf(state, me.id)

  // Staging student mode: a student teammate joins with the ordinary member role (stored as 'mentor').
  const createInvite = async (role: 'coach' | 'mentor', label: string = role) => {
    const { data, error } = await supabase().from('team_invites').insert({ team_id: me.id, role }).select('code').single()
    if (error || !data) return notify('Invite not created', 'Only the team owner or a coach can invite people.')
    setInvite({ code: String(data.code), role: label })
  }
  const remove = async (userId: string) => {
    const { error } = await supabase().from('team_members').delete().match({ team_id: me.id, user_id: userId })
    if (error) notify('Not removed', 'Only the owner or a coach can remove members, and the owner cannot be removed.')
    await live?.reload()
  }
  const transfer = async (userId: string) => {
    const { error } = await supabase().rpc('transfer_ownership', { team: me.id, new_owner: userId })
    notify(error ? 'Ownership not transferred' : 'Ownership transferred', error ? 'Only the current owner can do this.' : 'You are now a coach on this team.')
    await live?.reload()
  }

  return (
    <div className="max-w-3xl space-y-4">
      <Notice icon="users">Every member can read all of this team’s conversations, so adults can always see what is said. {STUDENT_MODE ? 'On this staging test site, students can have accounts too.' : 'Members must be adults (18+) with their own account.'}</Notice>
      <Card className="divide-y divide-line">
        {members.map((m) => (
          <div key={m.id} className="flex flex-wrap items-center gap-3 p-4">
            <span className="min-w-0 flex-1 font-medium">{m.displayName}{m.id === state.viewer?.userId && <span className="text-muted"> (you)</span>}</span>
            <Tag tone={m.role === 'owner' ? 'accent' : 'neutral'}>{m.role === 'member' ? (STUDENT_MODE ? 'member' : 'mentor') : m.role}</Tag>
            {isAdmin && m.role !== 'owner' && m.id !== state.viewer?.userId && <Button size="sm" variant="ghost" onClick={() => void remove(m.id)}>Remove</Button>}
            {myRole === 'owner' && m.role !== 'owner' && <Button size="sm" variant="ghost" onClick={() => void transfer(m.id)}>Make owner</Button>}
            {m.id === state.viewer?.userId && m.role !== 'owner' && <Button size="sm" variant="ghost" onClick={() => void remove(m.id)}>Leave team</Button>}
          </div>
        ))}
      </Card>
      {isAdmin && (
        <div className="flex flex-wrap gap-2">
          {STUDENT_MODE && <Button variant="secondary" onClick={() => void createInvite('mentor', 'student teammate')}>Invite a student teammate</Button>}
          <Button variant="secondary" onClick={() => void createInvite('mentor')}>Invite a mentor</Button>
          <Button variant="secondary" onClick={() => void createInvite('coach')}>Invite a coach</Button>
        </div>
      )}
      <Modal open={invite !== null} onClose={() => setInvite(null)} title="Invite code" description={`Share this code with the ${invite?.role ?? 'person'} you want to add. It works once and expires in 7 days.`} footer={<Button onClick={() => setInvite(null)}>Done</Button>}>
        <p className="rounded-lg bg-sand px-4 py-3 text-center font-mono text-xl select-all">{invite?.code}</p>
        <p className="mt-3 text-sm text-muted">They sign in at TeamBridge, then choose “Join with an invite code”.</p>
      </Modal>
    </div>
  )
}

/** Sign out and delete your account. */
export function AccountPanel() {
  const { state } = useAppState()
  const live = useLiveSession()
  const notify = useToast()
  const [confirming, setConfirming] = useState(false)

  const deleteAccount = async () => {
    const { error } = await supabase().rpc('delete_my_account')
    if (error) {
      setConfirming(false)
      return notify('Account not deleted', /Transfer ownership/i.test(error.message) ? 'Make another member the owner of your team first.' : 'Please try again.')
    }
    await live?.signOut()
  }

  return (
    <div className="max-w-3xl space-y-4">
      <Card className="p-5">
        <h2 className="text-lg font-medium">Your account</h2>
        <p className="mt-1 text-sm text-ink-soft">{state.viewer?.displayName} · {live?.email} · {ROLE_LABELS[state.viewer?.roleKind ?? 'coach']}</p>
        <Button variant="secondary" className="mt-3" onClick={() => void live?.signOut()}>Sign out</Button>
      </Card>
      <Card className="p-5">
        <h2 className="text-lg font-medium">Download your data</h2>
        <p className="mt-1 text-sm text-ink-soft">A copy of your account details and your teams’ records (profile, members, connections, messages, posts, reviews, circles, workshops and preferences) as a JSON file.</p>
        <Button variant="secondary" className="mt-3" onClick={() => { downloadDataExport(state, live?.email); notify('Download started', 'Your data is saved as a JSON file.') }}>Download my data</Button>
      </Card>
      <Card className="p-5">
        <h2 className="text-lg font-medium">Delete your account</h2>
        <p className="mt-1 text-sm text-ink-soft">Removes your account and profile. A team where you are the only member is closed and hidden. Messages you sent stay in their conversations without your name, and any safety reports are kept for moderators, so the record stays accurate.</p>
        <Button variant="danger" className="mt-3" onClick={() => setConfirming(true)}>Delete my account</Button>
      </Card>
      <Modal open={confirming} onClose={() => setConfirming(false)} title="Delete your account?" description="This cannot be undone." footer={<><Button variant="secondary" onClick={() => setConfirming(false)}>Cancel</Button><Button variant="danger" onClick={() => void deleteAccount()}>Delete permanently</Button></>}>
        <p className="text-sm text-ink-soft">You will be signed out. To use TeamBridge again you would need to sign up and be invited to a team again.</p>
      </Modal>
    </div>
  )
}

/** Moderators: new teams waiting for verification, and suspended teams. */
export function VerificationQueue() {
  const { state } = useAppState()
  const live = useLiveSession()
  const notify = useToast()
  const waiting = state.teams.filter((t) => t.verification !== 'verified')

  const setStatus = async (id: string, verification: 'verified' | 'suspended' | 'pending') => {
    const { error } = await supabase().from('teams').update({ verification }).eq('id', id)
    notify(error ? 'Not changed' : verification === 'verified' ? 'Team verified' : verification === 'suspended' ? 'Team suspended' : 'Moved back to pending', error ? 'Only moderators can change verification.' : '')
    await live?.reload()
  }

  if (waiting.length === 0) return <EmptyState icon="check" title="No teams waiting" body="New teams appear here until a moderator verifies them." />
  return (
    <div className="space-y-3">
      <Notice icon="shield">Before verifying, check the team number against FIRST’s public team listings and confirm with the coach by email that they registered it.</Notice>
      {waiting.map((t) => (
        <Card key={t.id} className="flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t.name} {t.number ? `#${t.number}` : '(no number)'}</p>
            <p className="text-sm text-muted">{t.city}, {t.country} · contact {t.contactEmail ?? 'hidden'} · {t.verification}</p>
          </div>
          {t.verification !== 'verified' && <Button size="sm" onClick={() => void setStatus(t.id, 'verified')}>Verify</Button>}
          {t.verification !== 'suspended' && <Button size="sm" variant="danger" onClick={() => void setStatus(t.id, 'suspended')}>Suspend</Button>}
          {t.verification === 'suspended' && <Button size="sm" variant="secondary" onClick={() => void setStatus(t.id, 'pending')}>Back to pending</Button>}
        </Card>
      ))}
    </div>
  )
}
