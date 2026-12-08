import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import * as z from 'zod'
import { Button, ButtonLink } from '../../components/ui/Button'
import { ChipGroup } from '../../components/ui/Chips'
import { Checkbox, TextField } from '../../components/ui/Field'
import { Card, Notice, PageHeader } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { SITE } from '../../config/site'
import { STUDENT_MODE } from '../../config/studentMode'
import { pageNameFor } from '../../lib/pageTitle'
import { validate } from '../../lib/validation'
import type { FieldErrors } from '../../lib/validation'
import { useLiveSession } from '../LiveProvider'
import { supabase } from '../supabase'

type RoleKind = 'coach' | 'mentor' | 'student'

const commonFields = {
  displayName: z.string().trim().min(2, 'Enter your name as teams should see it.').max(60, 'Use at most 60 characters.'),
  policies: z.literal(true, { error: 'Accept the Terms of Use, Code of Conduct and Privacy Policy to continue.' }),
}

const adultSchema = z.object({
  ...commonFields,
  roleKind: z.enum(['coach', 'mentor'], { error: 'Choose your role.' }),
  adult: z.literal(true, { error: 'TeamBridge accounts are for adults (18 or older).' }),
  ypp: z.literal(true, { error: 'Confirm that you are screened and follow youth protection rules.' }),
})

/** Staging student test mode only (src/config/studentMode.ts). */
const studentSchema = z.object({
  ...commonFields,
  roleKind: z.literal('student'),
  adult: z.boolean(),
  ypp: z.literal(true, { error: 'Confirm that you will follow your team’s safety rules.' }),
})

const ADULT_ROLES = [
  { id: 'coach', label: 'Coach or adult team lead', hint: 'You lead or co-lead an FTC team.' },
  { id: 'mentor', label: 'Adult mentor', hint: 'You support a team with technical or outreach skills.' },
] as const

const STUDENT_ROLE = { id: 'student', label: 'Student on an FTC team', hint: 'Staging test accounts only.' } as const

const ROLES = STUDENT_MODE ? [...ADULT_ROLES, STUDENT_ROLE] : ADULT_ROLES

const POLICY_LABEL = 'I accept the Terms of Use, Code of Conduct and Privacy Policy.'

/** Kept outside the checkbox label, so a tap on the label ticks the box instead of opening a page. */
function PolicyLinks() {
  return <p className="-mt-3 text-[13px] text-muted">Read the <Link to="/terms" target="_blank" className="font-medium link">Terms of Use</Link>, <Link to="/code-of-conduct" target="_blank" className="font-medium link">Code of Conduct</Link> and <Link to="/privacy" target="_blank" className="font-medium link">Privacy Policy</Link> (each opens in a new tab).</p>
}

/** Shown once after the policies change, before the person continues. */
export function PolicyUpdatePage() {
  const live = useLiveSession()
  const notify = useToast()
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const accept = async (e: FormEvent) => {
    e.preventDefault()
    if (!accepted) return setError('Accept the updated policies to continue.')
    setBusy(true)
    const { data } = await supabase().auth.getUser()
    const { error: failed } = await supabase().from('profiles').update({ policies_version: SITE.policyVersion, policies_accepted_at: new Date().toISOString() }).eq('id', data.user?.id)
    setBusy(false)
    if (failed) return notify('Not saved', 'Please try again.')
    await live?.reload()
  }

  const deleteAccount = async () => {
    if (!window.confirm('Delete your TeamBridge account? This cannot be undone.')) return
    const { error: failed } = await supabase().rpc('delete_my_account')
    if (failed) return notify('Account not deleted', /Transfer ownership/i.test(failed.message) ? 'Make another member the owner of your team first.' : 'Please try again.')
    await live?.signOut()
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Policy update" title="We have updated our policies" description={`The Terms of Use, Code of Conduct and Privacy Policy changed on ${SITE.policyEffectiveDate}. Please read them and accept to keep using TeamBridge.`} />
      <Card className="mt-6 p-6">
        <form onSubmit={accept} className="space-y-5" noValidate>
          <Checkbox checked={accepted} onChange={(v) => { setAccepted(v); setError(undefined) }} error={error} label={POLICY_LABEL} />
          <PolicyLinks />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Accept and continue'}</Button>
            <Button type="button" variant="ghost" onClick={() => void live?.signOut()}>Sign out</Button>
          </div>
        </form>
      </Card>
      <p className="mt-4 text-sm text-muted">
        Do not want to accept? You can{' '}
        <button type="button" className="font-medium link" onClick={() => void deleteAccount()}>delete your account</button>
        {' '}instead. A team owner with other members must hand over ownership first.
      </p>
    </div>
  )
}

export function ProfileSetupPage() {
  const live = useLiveSession()
  const notify = useToast()
  const [form, setForm] = useState({ displayName: '', roleKind: '' as RoleKind | '', adult: false, ypp: false, policies: false })
  const isStudent = STUDENT_MODE && form.roleKind === 'student'
  const [errors, setErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const r = isStudent ? validate(studentSchema, form) : validate(adultSchema, form)
    if (!r.ok) return setErrors(r.errors)
    setBusy(true)
    const { data } = await supabase().auth.getUser()
    const { error } = await supabase().from('profiles').insert({
      id: data.user?.id, display_name: form.displayName.trim(), role_kind: form.roleKind, adult_attested: !isStudent, ypp_attested: true, policies_version: SITE.policyVersion,
    })
    setBusy(false)
    if (error) return notify('Profile not saved', 'Please check the form and try again.')
    await live?.reload()
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Step 1 of 2" title="About you" description="Teams see your name and role only inside conversations with your team. Your email is never shown." />
      <Card className="mt-6 p-6">
        <form onSubmit={submit} className="space-y-5" noValidate>
          <TextField label="Your name" autoComplete="name" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} error={errors.displayName} hint="For example “Coach Sara” or “Sara M.”" />
          <ChipGroup label="Your role" options={ROLES} value={form.roleKind ? [form.roleKind] : []} single error={errors.roleKind} onChange={([v]) => { setForm({ ...form, roleKind: v as RoleKind }); setErrors({}) }} />
          {!isStudent && <Checkbox checked={form.adult} onChange={(v) => setForm({ ...form, adult: v })} error={errors.adult} label="I am 18 or older." />}
          {isStudent ? (
            <Checkbox
              checked={form.ypp}
              onChange={(v) => setForm({ ...form, ypp: v })}
              error={errors.ypp}
              label="I follow my team’s safety rules: an adult from my team is present when I meet other teams, and I never move conversations to private chats."
            />
          ) : (
            <Checkbox
              checked={form.ypp}
              onChange={(v) => setForm({ ...form, ypp: v })}
              error={errors.ypp}
              label="I am screened under FIRST’s Youth Protection Program (or my program’s and organisation’s equivalent) and I follow its rules when working with students."
              description="This includes no private one-to-one contact with students and at least two adults on calls with students."
            />
          )}
          <Checkbox
            checked={form.policies}
            onChange={(v) => setForm({ ...form, policies: v })}
            error={errors.policies}
            label={POLICY_LABEL}
          />
          <PolicyLinks />
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Continue'}</Button>
        </form>
      </Card>
      <p className="mt-4 text-[13px] text-muted">{SITE.disclaimer}</p>
    </div>
  )
}

function lockedMessage(path: string): string {
  const name = pageNameFor(path)
  return name ? `${name} opens once you are on a team. Register your team or join it with an invite code below.` : `There is no page at ${path}. Register your team or join it with an invite code below.`
}

export function TeamSetupPage() {
  const live = useLiveSession()
  const lockedFrom = (useLocation().state as { lockedFrom?: string } | null)?.lockedFrom
  const notify = useToast()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const join = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = code.trim()
    if (!/^[a-f0-9]{8,32}$/i.test(trimmed)) return setError('Enter the invite code your team owner or coach shared with you.')
    setBusy(true)
    const { error: rpcError } = await supabase().rpc('join_team', { invite_code: trimmed.toLowerCase() })
    setBusy(false)
    if (rpcError) return setError('This invite code is not valid or has expired. Ask for a new one.')
    notify('Joined your team', 'You can now see and take part in its conversations.')
    await live?.reload()
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Step 2 of 2" title="Your team" description="Register your team, or join one that is already on TeamBridge." />
      {lockedFrom && <div className="mt-6"><Notice icon="info">{lockedMessage(lockedFrom)}</Notice></div>}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Card className="p-6">
          <h2 className="text-lg font-medium">Register a new team</h2>
          <p className="mt-1 text-sm text-ink-soft">For coaches. A moderator checks new teams before they appear in the directory or can contact other teams.</p>
          <ButtonLink to="/register" className="mt-4">Register your team</ButtonLink>
        </Card>
        <Card className="p-6">
          <h2 className="text-lg font-medium">Join with an invite code</h2>
          <p className="mt-1 text-sm text-ink-soft">Ask your team’s owner or coach for a one-time code. They create it under Team settings › Members.</p>
          <form onSubmit={join} className="mt-4 space-y-3" noValidate>
            <TextField label="Invite code" value={code} onChange={(e) => setCode(e.target.value)} error={error} autoComplete="off" />
            <Button type="submit" variant="secondary" disabled={busy}>{busy ? 'Joining…' : 'Join team'}</Button>
          </form>
        </Card>
      </div>
      <div className="mt-4"><Notice icon="info">Signed in as {live?.email}. <button type="button" className="font-medium link" onClick={() => void live?.signOut()}>Sign out</button></Notice></div>
    </div>
  )
}
