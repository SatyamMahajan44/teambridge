import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import * as z from 'zod'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'
import { Card, Notice, PageHeader } from '../../components/ui/Layout'
import { SITE } from '../../config/site'
import { STUDENT_MODE } from '../../config/studentMode'
import { supabase } from '../supabase'

const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address.').max(254)

/** Email magic-link sign-in. No passwords are stored; the same link creates an account on first use. */
export function SignInPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string>()
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const parsed = emailSchema.safeParse(email)
    if (!parsed.success) return setError(parsed.error.issues[0]?.message)
    setBusy(true)
    setError(undefined)
    const { error: authError } = await supabase().auth.signInWithOtp({ email: parsed.data, options: { emailRedirectTo: window.location.origin, shouldCreateUser: true } })
    setBusy(false)
    if (authError) return setError(/rate|seconds/i.test(authError.message) ? 'Too many sign-in emails. Please wait a minute and try again.' : 'We could not send the sign-in email. Check the address and try again.')
    setSent(true)
  }

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader eyebrow={STUDENT_MODE ? 'Students, coaches and mentors' : 'Coaches and adult mentors'} title="Sign in to TeamBridge" description="We email you a one-time sign-in link. No password needed." />
      <Card className="mt-6 p-6">
        {sent ? (
          <div role="status" className="space-y-2">
            <p className="font-display text-xl font-medium">Check your email</p>
            <p className="text-sm text-ink-soft">We sent a sign-in link to <strong>{email.trim()}</strong>. It works once, expires soon, and must be opened in this same browser. If it does not arrive within a few minutes, check spam or try again.</p>
            <Button variant="secondary" size="sm" onClick={() => setSent(false)}>Use a different email</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} placeholder={STUDENT_MODE ? 'you@example.org' : 'coach@example.org'} />
            <Button type="submit" disabled={busy} className="w-full">{busy ? 'Sending…' : 'Email me a sign-in link'}</Button>
          </form>
        )}
      </Card>
      <div className="mt-4 space-y-3">
        <Notice icon="shield">
          {STUDENT_MODE
            ? <>This is a <strong>staging test site</strong>. Students on an FTC team, coaches and mentors can all sign in here with a test account.</>
            : <>Accounts are for <strong>coaches and adult mentors (18 or older)</strong>. Students take part through their team: ask your coach to connect you with another team, and meet with adults from your team present.</>}
        </Notice>
        <p className="text-[13px] text-muted">
          By signing in you agree to the <Link to="/terms" className="font-medium link">Terms of Use</Link>, <Link to="/code-of-conduct" className="font-medium link">Code of Conduct</Link> and <Link to="/privacy" className="font-medium link">Privacy Policy</Link>. {SITE.disclaimer}
        </p>
      </div>
    </div>
  )
}
