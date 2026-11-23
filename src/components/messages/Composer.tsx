import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { localAttachment, MAX_ATTACHMENT_BYTES, MAX_ATTACHMENT_FILES } from '../../lib/attachments'
import { MAX_MESSAGE_LENGTH } from '../../state/reducers/messaging'
import type { Attachment } from '../../types'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'

interface Props {
  readonly disabled?: boolean
  readonly disabledReason?: string
  readonly onSend: (body: string, attachments: readonly Attachment[]) => void
  readonly placeholder?: string
  readonly submitLabel?: string
}

/** Text composer with a code-block helper and optional local attachments (small images are previewed; nothing is uploaded). */
export function Composer({ disabled = false, disabledReason, onSend, placeholder = 'Write a message. Use ``` to share code, or paste a CAD, repository, documentation or help-request link.', submitLabel = 'Send' }: Props) {
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<readonly Attachment[]>([])
  const [problem, setProblem] = useState<string>()
  const area = useRef<HTMLTextAreaElement>(null)

  const insertCode = () => {
    const el = area.current
    const snippet = '```java\n\n```'
    const start = el?.selectionStart ?? body.length
    const end = el?.selectionEnd ?? body.length
    const next = `${body.slice(0, start)}${snippet}${body.slice(end)}`
    setBody(next)
    window.requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + 8, start + 8)
    })
  }

  const attach = async (list: FileList | null) => {
    if (!list) return
    setProblem(undefined)
    const added: Attachment[] = []
    for (const file of Array.from(list)) {
      if (files.length + added.length >= MAX_ATTACHMENT_FILES) return setProblem(`You can attach up to ${MAX_ATTACHMENT_FILES} files.`)
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setProblem(`${file.name} is larger than 5 MB.`)
        continue
      }
      added.push(await localAttachment(file))
    }
    setFiles((f) => [...f, ...added])
  }

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    const trimmed = body.trim()
    if (disabled || (!trimmed && files.length === 0)) return
    if (trimmed.length > MAX_MESSAGE_LENGTH) return setProblem(`Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`)
    onSend(trimmed || `Shared ${files.length} ${files.length === 1 ? 'attachment' : 'attachments'}.`, files)
    setBody('')
    setFiles([])
    setProblem(undefined)
  }

  return (
    <form onSubmit={submit} className="border-t border-line bg-card p-3">
      {disabled && disabledReason && <p className="mb-2 rounded-lg bg-sand px-3 py-2 text-[13px] text-ink-soft" role="status">{disabledReason}</p>}
      {files.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2" aria-label="Attachments">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-2 rounded-lg border border-line bg-paper py-1 pr-1 pl-1.5 text-[12.5px]">
              {f.previewUrl ? <img src={f.previewUrl} alt={`Preview of ${f.name}`} className="size-8 rounded object-cover" /> : <Icon name="paperclip" className="size-4 text-muted" />}
              <span className="max-w-40 truncate">{f.name}</span>
              <span className="text-muted">{Math.max(1, Math.round(f.size / 1024))} KB</span>
              <button type="button" onClick={() => setFiles((all) => all.filter((x) => x.id !== f.id))} className="grid size-6 place-items-center rounded text-muted hover:bg-sand hover:text-danger" aria-label={`Remove ${f.name}`}><Icon name="x" className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
      <label className="sr-only" htmlFor="composer">Message</label>
      <textarea
        id="composer"
        ref={area}
        rows={3}
        value={body}
        disabled={disabled}
        onChange={(e) => {
          setBody(e.target.value)
          setProblem(undefined)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit()
        }}
        placeholder={placeholder}
        aria-describedby="composer-hint"
        className="block w-full resize-y rounded-lg border border-line-strong bg-card px-3 py-2 text-[15px] focus:border-ink focus:outline-none disabled:bg-sand/60"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={insertCode} disabled={disabled}><Icon name="code" /> Code block</Button>
        <label className={`inline-flex h-8 items-center gap-2 rounded-lg px-3 text-sm font-medium text-ink-soft ${disabled ? 'opacity-50' : 'cursor-pointer hover:bg-sand hover:text-ink'}`}>
          <Icon name="paperclip" /> Attach
          <input type="file" multiple disabled={disabled} className="sr-only" onChange={(e) => { void attach(e.target.files); e.target.value = '' }} />
        </label>
        <p id="composer-hint" className="mr-auto text-[12px] text-muted">Ctrl or ⌘ + Enter sends. Attachments stay in this browser: small images are previewed, other files show their name only.</p>
        <Button type="submit" size="sm" disabled={disabled || (!body.trim() && files.length === 0)}><Icon name="send" /> {submitLabel}</Button>
      </div>
      {problem && <p className="mt-1.5 text-[13px] font-medium text-danger" role="alert">{problem}</p>}
    </form>
  )
}
