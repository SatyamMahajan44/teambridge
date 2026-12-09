import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { LetterFields } from '../components/letters/LetterFields'
import type { LetterDraftForm } from '../components/letters/LetterFields'
import { LetterPreview } from '../components/letters/LetterPreview'
import { downloadLetterPdf, previewProps, useLetterWithImages } from '../components/letters/letterView'
import { LogoField } from '../components/letters/LogoField'
import { SignaturePad } from '../components/letters/SignaturePad'
import { MessageTeamLink } from '../components/parts/PartsBits'
import { BackLink, Panel } from '../components/season/Shared'
import { Button, ButtonLink } from '../components/ui/Button'
import { Checkbox, TextArea, TextField } from '../components/ui/Field'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { Modal } from '../components/ui/Modal'
import { useToast } from '../components/ui/Toast'
import { communityApi, useCommunityCall } from '../live/communityApi'
import { fieldErrors, letterSchema, signSchema } from '../lib/communityValidation'
import { letterDate } from '../lib/letterDraft'
import { useAppState } from '../state/AppState'
import { canSign, LETTER_KIND_LABELS, LETTERS_ROOT, placeholders, verifyHref } from '../state/community/selectors'
import type { AckLetter } from '../state/community/types'
import { findTeam } from '../state/selectors'
import { LetterTag } from './LettersPage'

type Dialog = 'sign' | 'decline' | 'withdraw' | 'revoke' | undefined

function NoteDialog({ open, title, description, label, action, danger, onClose, onConfirm, busy, required }: {
  readonly open: boolean; readonly title: string; readonly description: string; readonly label: string; readonly action: string; readonly danger?: boolean
  readonly onClose: () => void; readonly onConfirm: (note: string) => void; readonly busy: boolean; readonly required: boolean
}) {
  const [note, setNote] = useState('')
  const [error, setError] = useState<string>()
  return (
    <Modal open={open} onClose={onClose} title={title} description={description}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} disabled={busy} onClick={() => {
        if (required && note.trim().length < 3) return setError('Add a short reason.')
        onConfirm(note.trim())
      }}>{busy ? 'Saving…' : action}</Button></>}>
      {required && <TextArea label={label} rows={3} maxLength={600} value={note} error={error} data-autofocus onChange={(e) => setNote(e.target.value)} />}
    </Modal>
  )
}

function SignDialog({ letter, open, onClose }: { readonly letter: AckLetter; readonly open: boolean; readonly onClose: () => void }) {
  const { state } = useAppState()
  const { run, busy } = useCommunityCall()
  const team = findTeam(state, letter.recipientTeamId)
  const role = state.viewer?.roles[letter.recipientTeamId]
  // A signature reads as a full name, so drop a leading title such as “Mr.”.
  const [name, setName] = useState((state.viewer?.displayName ?? '').replace(/^(mr|mrs|ms|miss|mx|dr|prof)\.?\s+/i, ''))
  const [title, setTitle] = useState(role === 'coach' ? 'Coach' : '')
  const [signature, setSignature] = useState<string>()
  const [logo, setLogo] = useState<string | undefined>(letter.recipientLogo)
  const [authorised, setAuthorised] = useState(false)
  // The version on screen when the dialog opened; the server refuses to sign if the letter changed since.
  const [seenAt] = useState(letter.updatedAt)
  const changedSinceOpen = letter.updatedAt !== seenAt
  const [errors, setErrors] = useState<Record<string, string>>({})
  /** An error goes as soon as its field changes, so fixed fields stop showing it. */
  const changed = <T,>(key: string, set: (v: T) => void) => (v: T) => {
    set(v)
    setErrors((e) => (key in e ? Object.fromEntries(Object.entries(e).filter(([k]) => k !== key)) : e))
  }
  const submit = async () => {
    const parsed = signSchema.safeParse({ name, role: title, signature: signature ?? '', authorised })
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    setErrors({})
    const result = await run(() => communityApi.signLetter(letter.id, { name: parsed.data.name, role: parsed.data.role, signature: parsed.data.signature, seenAt, logo: logo !== letter.recipientLogo ? logo : undefined }),
      'Letter signed', `${findTeam(state, letter.requesterTeamId)?.name ?? 'The team'} can now download it.`)
    if (result.ok) onClose()
  }
  return (
    <Modal open={open} onClose={onClose} size="lg" title="Sign the letter" description={`You are signing on behalf of ${team?.name ?? 'your team'}. Once signed, the text cannot be changed, and anyone with the verification code can read all of it, so leave out anything private such as your team’s finances.`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy || changedSinceOpen} onClick={() => void submit()}>{busy ? 'Signing…' : 'Sign letter'}</Button></>}>
      <div className="space-y-5">
        {changedSinceOpen && <Notice icon="info">The letter was changed while this was open. Close this and read it again before signing.</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Your full name" value={name} maxLength={80} error={errors.name} autoComplete="name" data-autofocus onChange={(e) => changed('name', setName)(e.target.value)} />
          <TextField label="Your role" value={title} maxLength={80} error={errors.role} placeholder="For example: Head coach" onChange={(e) => changed('role', setTitle)(e.target.value)} />
        </div>
        <SignaturePad typedName={name} error={errors.signature} onChange={changed('signature', setSignature)} />
        <LogoField label="Your team’s logo" value={logo} removable={!letter.recipientLogo} onChange={setLogo} />
        <Checkbox checked={authorised} error={errors.authorised} onChange={changed('authorised', setAuthorised)}
          label={`I am an adult owner or coach of ${team?.name ?? 'this team'} and may sign for it.`}
          description="The letter is accurate as far as our team knows, and is our own acknowledgement, not a certification by FIRST or TeamBridge." />
      </div>
    </Modal>
  )
}

function Editor({ letter, voice, onDone }: { readonly letter: AckLetter; readonly voice: 'requester' | 'recipient'; readonly onDone: () => void }) {
  const { run, busy } = useCommunityCall()
  const [form, setForm] = useState<LetterDraftForm>({ title: letter.title, body: letter.body, periodStart: letter.periodStart, periodEnd: letter.periodEnd })
  const stored = voice === 'recipient' ? letter.recipientLogo : letter.requesterLogo
  const [logo, setLogo] = useState<string | undefined>(stored)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { state } = useAppState()
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Panel title="Edit the letter">
        {voice === 'requester' && <Notice icon="info">You can change the draft until the receiving team edits it. After that the wording is theirs.</Notice>}
        <form noValidate className="space-y-5" onSubmit={async (e) => {
          e.preventDefault()
          const parsed = letterSchema.safeParse(form)
          if (!parsed.success) return setErrors(fieldErrors(parsed.error))
          setErrors({})
          const result = await run(() => communityApi.editLetter(letter.id, { ...parsed.data, logo: logo !== stored ? logo : undefined }), 'Changes saved')
          if (result.ok) onDone()
        }}>
          <LetterFields form={form} errors={errors} voice={voice} onChange={setForm} />
          <LogoField label="Your team’s logo" value={logo} removable={!stored} onChange={setLogo} />
          <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button><Button type="button" variant="ghost" onClick={onDone}>Cancel</Button></div>
        </form>
      </Panel>
      <div className="lg:sticky lg:top-20"><LetterPreview {...previewProps(state, letter, { ...form, [voice === 'recipient' ? 'recipientLogo' : 'requesterLogo']: logo })} /></div>
    </div>
  )
}

function StatusNotice({ letter, side, other }: { readonly letter: AckLetter; readonly side: 'requester' | 'recipient' | 'viewer'; readonly other: string }) {
  const { state } = useAppState()
  const gaps = placeholders(letter.body).length
  switch (letter.status) {
    case 'requested':
      if (side === 'recipient') {
        return canSign(state, letter)
          ? <Notice tone="accent" icon="edit">Read the letter carefully and change anything that is not accurate{gaps > 0 ? ', including the parts in [[double brackets]]' : ''}. Then sign it, or decline if your team cannot acknowledge this help.</Notice>
          : <Notice icon="lock">Only an owner or coach of your team can sign or decline. You can still edit the wording for them.</Notice>
      }
      return <Notice icon="clock">Waiting for {other} to review and sign.{letter.editedByRecipient ? ' They have edited the letter, so the wording is now theirs. Message them to suggest changes.' : ''}</Notice>
    case 'signed':
      return <Notice tone="ok" icon="check">Signed by {letter.signature?.name} ({letter.signature?.role}) on {letterDate(letter.signature?.at ?? letter.updatedAt)}. Verification code <Link className="link font-mono" to={verifyHref(letter.verifyCode ?? '')}>{letter.verifyCode}</Link>.</Notice>
    case 'declined':
      return <Notice icon="info">{side === 'recipient' ? 'Your team declined this letter.' : `${other} declined this letter.`}{letter.declineNote ? ` Their note: “${letter.declineNote}”` : ''}</Notice>
    case 'withdrawn':
      return <Notice icon="info">{side === 'requester' ? 'Your team withdrew this request.' : `${other} withdrew this request.`}</Notice>
    case 'revoked':
      return <Notice icon="ban">The signature was withdrawn on {letterDate(letter.revokedAt ?? letter.updatedAt)}. The verification page now shows this letter as no longer valid.{letter.revokeNote ? ` Reason: “${letter.revokeNote}”` : ''}</Notice>
  }
}

export function LetterDetailPage() {
  const { id = '' } = useParams()
  const { state, me } = useAppState()
  const notify = useToast()
  const { run, busy } = useCommunityCall()
  const [dialog, setDialog] = useState<Dialog>()
  const [editing, setEditing] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const { letter, loading, failed } = useLetterWithImages(state.community.letters.find((l) => l.id === id))
  if (!letter) return <EmptyState icon="search" title="This letter is not available" body="It may belong to another team." action={<ButtonLink to={LETTERS_ROOT}>Acknowledgement letters</ButtonLink>} />

  const acting = !state.organizerActive
  const side = acting && letter.recipientTeamId === me.id ? 'recipient' : acting && letter.requesterTeamId === me.id ? 'requester' : 'viewer'
  const otherId = side === 'recipient' ? letter.requesterTeamId : letter.recipientTeamId
  const other = findTeam(state, otherId)?.name ?? 'the other team'
  const open = letter.status === 'requested'
  const role = state.viewer?.roles[letter.recipientTeamId]
  const signer = side === 'recipient' && (role === 'owner' || role === 'coach')
  const gaps = placeholders(letter.body).length
  const close = () => setDialog(undefined)

  const download = async () => {
    setDownloading(true)
    try {
      await downloadLetterPdf(state, letter)
    } catch (error) {
      notify('Could not create the PDF', error instanceof Error ? error.message : 'Please try again.')
    } finally {
      setDownloading(false)
    }
  }

  const actions = <>
    {letter.status === 'signed' && side !== 'viewer' && <Button disabled={downloading || loading || failed} onClick={() => void download()}>{downloading ? 'Preparing PDF…' : 'Download PDF'}</Button>}
    {open && side === 'recipient' && signer && <Button disabled={gaps > 0 || loading} onClick={() => setDialog('sign')}>Sign</Button>}
    {open && !editing && (side === 'recipient' || (side === 'requester' && !letter.editedByRecipient)) && <Button variant="secondary" disabled={loading} onClick={() => setEditing(true)}>Edit</Button>}
    {open && side === 'recipient' && signer && <Button variant="ghost" onClick={() => setDialog('decline')}>Decline</Button>}
    {open && side === 'requester' && <Button variant="ghost" onClick={() => setDialog('withdraw')}>Withdraw request</Button>}
    {letter.status === 'signed' && signer && <Button variant="ghost" onClick={() => setDialog('revoke')}>Withdraw signature</Button>}
  </>

  return (
    <div className="space-y-5">
      <BackLink to={`${LETTERS_ROOT}?tab=${side === 'requester' ? 'asked' : 'review'}`}>Acknowledgement letters</BackLink>
      <PageHeader eyebrow={`Acknowledgement letter · ${LETTER_KIND_LABELS[letter.kind]}`} title={letter.title}
        description={side === 'recipient' ? `${other} asked your team to acknowledge their help.` : side === 'requester' ? `Asked of ${other}.` : `From ${findTeam(state, letter.recipientTeamId)?.name ?? 'a team'} to ${findTeam(state, letter.requesterTeamId)?.name ?? 'a team'}.`}
        actions={actions} />
      <div className="flex flex-wrap items-center gap-3"><LetterTag status={letter.status} />{!letter.source && <span className="text-sm text-muted">Not linked to a TeamBridge record</span>}{side !== 'viewer' && <MessageTeamLink teamId={otherId} />}</div>
      <StatusNotice letter={letter} side={side} other={other} />
      {failed && <Notice icon="info">The logos and signature could not be loaded. Reload the page to try again.</Notice>}
      {open && side === 'recipient' && signer && gaps > 0 && !editing && <Notice icon="edit">Choose Edit and replace {gaps === 1 ? 'the part' : `the ${gaps} parts`} in [[double brackets]] before signing.</Notice>}
      {letter.requestNote && open && <Panel title={side === 'requester' ? `Your note to ${other}` : `Note from ${findTeam(state, letter.requesterTeamId)?.name ?? 'the team'}`}><p className="whitespace-pre-wrap text-[15px] text-ink-soft">{letter.requestNote}</p></Panel>}
      {editing && open && side !== 'viewer'
        ? <Editor letter={letter} voice={side} onDone={() => setEditing(false)} />
        : <div className="mx-auto max-w-3xl"><LetterPreview {...previewProps(state, letter)} /></div>}
      {letter.status === 'signed' && <p className="mx-auto max-w-3xl text-sm text-muted">Anyone with the code can check this letter on the <Link className="link" to={verifyHref(letter.verifyCode ?? '')}>verification page</Link>. The fingerprint printed on the PDF changes if a single character of the text, names or dates changes.</p>}

      {dialog === 'sign' && <SignDialog letter={letter} open onClose={close} />}
      <NoteDialog open={dialog === 'decline'} required busy={busy} title="Decline this letter" description={`${other} will see your reason. Consider messaging them first if only the wording needs to change.`} label="Reason" action="Decline letter"
        onClose={close} onConfirm={async (note) => { if ((await run(() => communityApi.declineLetter(letter.id, note), 'Letter declined')).ok) close() }} />
      <NoteDialog open={dialog === 'withdraw'} required={false} busy={busy} title="Withdraw this request?" description={`${other} will no longer be asked to sign it.`} label="" action="Withdraw request" danger
        onClose={close} onConfirm={async () => { if ((await run(() => communityApi.withdrawLetter(letter.id), 'Request withdrawn')).ok) close() }} />
      <NoteDialog open={dialog === 'revoke'} required busy={busy} danger title="Withdraw your team’s signature?" description="Use this only if the letter is no longer accurate. Anyone who checks the code will see that it is no longer valid. This cannot be undone." label="Reason, shown to the other team" action="Withdraw signature"
        onClose={close} onConfirm={async (note) => { if ((await run(() => communityApi.revokeLetter(letter.id, note), 'Signature withdrawn')).ok) close() }} />
    </div>
  )
}
