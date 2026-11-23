import { describe, expect, it } from 'vitest'
import { classifyLink, isHttpUrl, parseBody } from './links'

describe('message bodies', () => {
  it('extracts fenced code with a language label and classifies links', () => {
    const parts = parseBody('See https://example.org/demo/repo/autonomous and /help/hr-1.\n\n```java\nint x = 1;\n```\nThanks')
    expect(parts.find((p) => p.type === 'code')).toEqual({ type: 'code', language: 'java', code: 'int x = 1;' })
    const links = parts.filter((p) => p.type === 'link')
    expect(links.map((l) => l.type === 'link' && l.kind)).toEqual(['repository', 'help-request'])
  })

  it('only links http(s) addresses', () => {
    expect(isHttpUrl('javascript:alert(1)')).toBe(false)
    expect(isHttpUrl('https://example.org')).toBe(true)
    expect(isHttpUrl('https://example.org/a\nb')).toBe(false)
    expect(parseBody('click javascript:alert(1) now').some((p) => p.type === 'link')).toBe(false)
  })

  it('classifies CAD and documentation links', () => {
    expect(classifyLink('https://cad.onshape.com/documents/abc')).toBe('cad')
    expect(classifyLink('https://example.org/demo/slide-model')).toBe('cad')
    expect(classifyLink('https://example.org/docs/intro')).toBe('documentation')
  })
})
