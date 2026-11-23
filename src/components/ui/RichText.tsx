import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LINK_KIND_LABEL, parseBody } from '../../lib/links'
import type { LinkKind } from '../../lib/links'
import { Icon } from './Icon'
import type { IconName } from './Icon'

const KIND_ICON: Readonly<Record<LinkKind, IconName>> = { repository: 'code', cad: 'book', documentation: 'book', 'help-request': 'message', link: 'link' }

export function CodeBlock({ language, code }: { readonly language: string; readonly code: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }
  return (
    <figure className="my-2 overflow-hidden rounded-xl border border-white/10 bg-chrome text-white">
      <figcaption className="flex items-center justify-between gap-3 border-b border-white/10 px-3 py-1.5 text-[12px]">
        <span className="font-mono tracking-wide text-white/70 uppercase">{language}</span>
        <button type="button" onClick={copy} className="flex items-center gap-1.5 rounded px-1.5 py-0.5 text-white/80 hover:bg-white/10 hover:text-white" aria-label={`Copy ${language} code`}>
          <Icon name={copied ? 'check' : 'copy'} className="size-3.5" />
          {copied ? 'Copied' : 'Copy'}
        </button>
      </figcaption>
      <pre className="overflow-x-auto p-3 text-[13px] leading-relaxed"><code>{code}</code></pre>
    </figure>
  )
}

/** Renders text with fenced code blocks (language-labelled, with copy) and safe, typed links. */
export function RichText({ body, className = '' }: { readonly body: string; readonly className?: string }) {
  const parts = parseBody(body)
  return (
    <div className={`text-[15px] leading-relaxed break-words ${className}`}>
      {parts.map((p, i) => {
        if (p.type === 'code') return <CodeBlock key={i} language={p.language} code={p.code} />
        if (p.type === 'text') return <span key={i} className="whitespace-pre-wrap">{p.text}</span>
        const label = LINK_KIND_LABEL[p.kind]
        const chip = 'mx-0.5 inline-flex max-w-full items-center gap-1 rounded-md border border-line-strong bg-card px-1.5 py-0.5 align-baseline text-[13px] font-medium text-accent-strong hover:bg-accent-soft'
        return p.url.startsWith('/') ? (
          <Link key={i} to={p.url} className={chip}><Icon name={KIND_ICON[p.kind]} className="size-3.5" />{label}</Link>
        ) : (
          <a key={i} href={p.url} target="_blank" rel="noopener noreferrer nofollow" className={chip} title={p.url}>
            <Icon name={KIND_ICON[p.kind]} className="size-3.5" />{label}<span className="max-w-48 truncate font-normal text-muted">{p.url.replace(/^https?:\/\//, '')}</span><Icon name="external" className="size-3" />
          </a>
        )
      })}
    </div>
  )
}
