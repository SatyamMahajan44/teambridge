import { describe, expect, it } from 'vitest'
import { buildLetterPdf } from './letterPdf'
import type { LetterPdfInput } from './letterPdf'
import { jpegSize, PdfDocument, textWidth, winAnsi, wrapText } from './pdf'

/** A JPEG header with just a frame marker: enough for the writer, which embeds the bytes untouched. */
const jpeg = (width: number, height: number) => {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9])
  return { bytes, width, height }
}

const text = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join('')

const INPUT: LetterPdfInput = {
  title: 'Acknowledgement of mentorship',
  body: 'On behalf of Desert Gears, we are pleased to acknowledge the mentorship our team received from UFORCE.\n\nThey met us six times (that is, “weekly”).',
  kindLabel: 'Mentorship',
  periodStart: '2026-09-01',
  periodEnd: '2026-11-30',
  recipient: { name: 'Desert Gears', number: '23456', place: 'Sharjah, AE', logo: jpeg(120, 120) },
  requester: { name: 'UFORCE', number: '12345', logo: jpeg(200, 100) },
  signer: { name: 'Layla Haddad', role: 'Head coach', signedAt: '2026-12-01T09:30:00Z', image: jpeg(600, 200) },
  linked: true,
  verifyCode: 'TB-1A2B-3C4D-5E6F-7A8B',
  verifyUrl: 'https://example.org/verify/TB-1A2B-3C4D-5E6F-7A8B',
  contentHash: 'a'.repeat(64),
}

describe('PDF text helpers', () => {
  it('encodes typographic characters in WinAnsi and replaces what the standard fonts cannot draw', () => {
    expect(winAnsi('“ok” – ×')).toEqual([0x93, 0x6f, 0x6b, 0x94, 0x20, 0x96, 0x20, 0xd7])
    expect(winAnsi('فريق')).toEqual([0x3f, 0x3f, 0x3f, 0x3f])
  })

  it('measures with Helvetica metrics and wraps within the width', () => {
    expect(textWidth('Hello', 'regular', 10)).toBeCloseTo(22.78, 1)
    expect(textWidth('Hello', 'bold', 10)).toBeGreaterThan(textWidth('Hello', 'regular', 10))
    const lines = wrapText('The quick brown fox jumps over the lazy dog '.repeat(6), 'regular', 11, 200)
    expect(lines.length).toBeGreaterThan(3)
    for (const line of lines) expect(textWidth(line, 'regular', 11)).toBeLessThanOrEqual(200)
    expect(wrapText('A'.repeat(80), 'regular', 11, 100).every((l) => textWidth(l, 'regular', 11) <= 100)).toBe(true)
  })

  it('reads JPEG dimensions from the frame header', () => {
    expect(jpegSize(jpeg(640, 480).bytes)).toEqual({ width: 640, height: 480 })
    expect(() => jpegSize(new Uint8Array([0x89, 0x50]))).toThrow(/Not a JPEG/)
  })
})

describe('PdfDocument', () => {
  it('writes a valid cross-reference table', () => {
    const doc = new PdfDocument('Test (with parens)')
    doc.text('Hello', 10, 10)
    const out = text(doc.bytes())
    expect(out.startsWith('%PDF-1.4')).toBe(true)
    expect(out.trimEnd().endsWith('%%EOF')).toBe(true)
    const startxref = Number(out.match(/startxref\n(\d+)/)![1])
    expect(out.slice(startxref, startxref + 4)).toBe('xref')
    const offsets = [...out.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]))
    offsets.forEach((offset, i) => expect(out.slice(offset, offset + 10)).toMatch(new RegExp(`^${i + 1} 0 obj`)))
    expect(out).toContain('(Test \\(with parens\\))')
  })
})

describe('signed letter PDF', () => {
  it('prints both teams, the signer, the verification link and the disclaimer', () => {
    const out = text(buildLetterPdf(INPUT))
    for (const expected of ['(Desert Gears)', '(UFORCE · FTC #12345)', '(Layla Haddad)', '(Head coach, Desert Gears · FTC #23456)', 'TB-1A2B-3C4D-5E6F-7A8B', '/URI (https://example.org/verify/TB-1A2B-3C4D-5E6F-7A8B)', 'not a certification or endorsement by FIRST']) {
      expect(out).toContain(expected.replace('·', '\xb7'))
    }
    expect(out.match(/\/Subtype \/Image/g)).toHaveLength(3)
    expect(out).toContain('/Count 1')
  })

  it('continues long letters on further pages, each with the verification footer', () => {
    const body = Array.from({ length: 14 }, (_, i) => `Paragraph ${i + 1}. ${'Our team learned a great deal from these sessions. '.repeat(6)}`).join('\n\n')
    const out = text(buildLetterPdf({ ...INPUT, body, recipient: { ...INPUT.recipient, logo: undefined }, requester: { ...INPUT.requester, logo: undefined } }))
    const pages = Number(out.match(/\/Count (\d+)/)![1])
    expect(pages).toBeGreaterThan(1)
    expect(out.match(/Verify this letter at/g)).toHaveLength(pages)
    expect(out.match(/\/Subtype \/Image/g)).toHaveLength(1)
  })
})
