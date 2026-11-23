/** Safe link and message-body parsing. Only http(s) links and internal help-request paths are ever turned into links. */

export type LinkKind = 'repository' | 'cad' | 'documentation' | 'help-request' | 'link'

export function isHttpUrl(value: string | undefined): boolean {
  if (!value || /\s/.test(value.trim())) return false
  try {
    const u = new URL(value.trim())
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

export function classifyLink(url: string): LinkKind {
  if (url.startsWith('/help/')) return 'help-request'
  let host = ''
  let path = ''
  try {
    const u = new URL(url)
    host = u.hostname.toLowerCase()
    path = u.pathname.toLowerCase()
  } catch {
    return 'link'
  }
  if (/(github|gitlab|bitbucket)\./.test(host) || /\/(repo|repos|repository)\b/.test(path)) return 'repository'
  if (/(onshape|autodesk|grabcad|solidworks|cadhub)/.test(host) || /\/(cad|model|onshape|step)\b/.test(path) || /slide-model|-model\b/.test(path)) return 'cad'
  if (/(docs\.|readthedocs|gm0\.org|firstinspires\.org)/.test(host) || /\/(docs?|guide|manual)\b/.test(path)) return 'documentation'
  return 'link'
}

export const LINK_KIND_LABEL: Readonly<Record<LinkKind, string>> = {
  repository: 'Repository',
  cad: 'CAD model',
  documentation: 'Documentation',
  'help-request': 'Help request',
  link: 'Link',
}

export type BodyPart =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'link'; readonly url: string; readonly kind: LinkKind }
  | { readonly type: 'code'; readonly language: string; readonly code: string }

const FENCE = /```([A-Za-z0-9+#_-]*)[^\S\n]*\n([\s\S]*?)```/g
const LINK = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?]|\/help\/[A-Za-z0-9_-]+)/g

/** Splits a message into text, links and fenced code blocks (with optional language labels). */
export function parseBody(body: string): BodyPart[] {
  const parts: BodyPart[] = []
  let cursor = 0
  const pushText = (text: string) => {
    let last = 0
    for (const m of text.matchAll(LINK)) {
      const index = m.index ?? 0
      if (index > last) parts.push({ type: 'text', text: text.slice(last, index) })
      parts.push({ type: 'link', url: m[0], kind: classifyLink(m[0]) })
      last = index + m[0].length
    }
    if (last < text.length) parts.push({ type: 'text', text: text.slice(last) })
  }
  for (const m of body.matchAll(FENCE)) {
    const index = m.index ?? 0
    if (index > cursor) pushText(body.slice(cursor, index))
    parts.push({ type: 'code', language: m[1] || 'text', code: m[2].replace(/\n$/, '') })
    cursor = index + m[0].length
  }
  if (cursor < body.length) pushText(body.slice(cursor))
  return parts.filter((p) => p.type !== 'text' || p.text.length > 0)
}

export const MAX_ATTACHMENT_PREVIEW_BYTES = 150_000
