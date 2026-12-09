/**
 * A small PDF writer for signed acknowledgement letters: A4 pages, the three standard Helvetica faces
 * (no font files to embed) and JPEG images. It covers exactly what a letter needs and nothing more,
 * so the app does not ship a PDF library.
 */

export type PdfFont = 'regular' | 'bold' | 'italic'

export interface PdfJpeg {
  readonly bytes: Uint8Array
  readonly width: number
  readonly height: number
}

export const A4 = { width: 595.28, height: 841.89 } as const

const FONT_NAMES: Readonly<Record<PdfFont, string>> = { regular: 'Helvetica', bold: 'Helvetica-Bold', italic: 'Helvetica-Oblique' }
const FONT_KEYS: Readonly<Record<PdfFont, string>> = { regular: 'F1', bold: 'F2', italic: 'F3' }

/* Advance widths (1/1000 em) for ASCII 32–126 from the Adobe Helvetica and Helvetica-Bold metrics. */
const REGULAR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584]
const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584]
const EXTRA: Readonly<Record<number, readonly [number, number]>> = {
  0x91: [222, 278], 0x92: [222, 278], 0x93: [333, 500], 0x94: [333, 500], 0x95: [350, 350], 0x96: [556, 556], 0x97: [1000, 1000], 0x85: [1000, 1000], 0xd7: [584, 584], 0xa9: [737, 737], 0xae: [737, 737], 0xb7: [278, 278],
}

/* Unicode characters outside Latin-1 that WinAnsiEncoding still has. */
const WIN_ANSI: Readonly<Record<string, number>> = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
  '−': 0x2d, '‐': 0x2d, '‑': 0x2d, ' ': 0x20, ' ': 0x20,
}

/**
 * Text in the single-byte encoding the standard fonts use. Characters these fonts cannot draw (for
 * example Arabic script) become "?"; the verification page always shows the exact text.
 */
export function winAnsi(text: string): number[] {
  const out: number[] = []
  for (const ch of text.normalize('NFC')) {
    const code = ch.codePointAt(0) ?? 63
    if (WIN_ANSI[ch] !== undefined) out.push(WIN_ANSI[ch])
    else if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) out.push(code)
    else if (ch === '\t') out.push(0x20)
    else out.push(0x3f)
  }
  return out
}

/** Width of `text` in points at `size`. */
export function textWidth(text: string, font: PdfFont, size: number): number {
  const table = font === 'bold' ? BOLD : REGULAR
  const units = winAnsi(text).reduce((sum, b) => sum + (b >= 32 && b <= 126 ? table[b - 32] : EXTRA[b]?.[font === 'bold' ? 1 : 0] ?? 556), 0)
  return (units * size) / 1000
}

/** Splits text into lines no wider than `width`, breaking at spaces (or inside a word that is too long). */
export function wrapText(text: string, font: PdfFont, size: number, width: number): string[] {
  const lines: string[] = []
  for (const raw of text.split('\n')) {
    let line = ''
    for (const word of raw.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word
      if (textWidth(candidate, font, size) <= width) {
        line = candidate
        continue
      }
      if (line) lines.push(line)
      let rest = word
      while (textWidth(rest, font, size) > width) {
        let cut = rest.length - 1
        while (cut > 1 && textWidth(rest.slice(0, cut), font, size) > width) cut -= 1
        lines.push(rest.slice(0, cut))
        rest = rest.slice(cut)
      }
      line = rest
    }
    lines.push(line)
  }
  return lines
}

/** Width and height of a baseline or progressive JPEG, read from its frame header. */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('Not a JPEG image.')
  let i = 2
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) { i += 1; continue }
    const marker = bytes[i + 1]
    const length = (bytes[i + 2] << 8) | bytes[i + 3]
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8] }
    }
    i += 2 + length
  }
  throw new Error('JPEG size not found.')
}

const num = (n: number): string => (Math.round(n * 100) / 100).toString()

function pdfString(text: string): string {
  return `(${winAnsi(text).map((b) => (b === 0x28 || b === 0x29 || b === 0x5c ? `\\${String.fromCharCode(b)}` : String.fromCharCode(b))).join('')})`
}

interface Page {
  readonly ops: string[]
  readonly images: Set<number>
  readonly links: { x: number; y: number; w: number; h: number; url: string }[]
}

/** Builds a document page by page. Coordinates are in points from the top-left corner. */
export class PdfDocument {
  private readonly pages: Page[] = []
  private readonly images: PdfJpeg[] = []

  private readonly title: string

  constructor(title: string) {
    this.title = title
    this.addPage()
  }

  get pageCount(): number {
    return this.pages.length
  }

  addPage(): void {
    this.pages.push({ ops: [], images: new Set(), links: [] })
  }

  private get page(): Page {
    return this.pages[this.pages.length - 1]
  }

  /** Registers a JPEG once; draw it with `image()`. */
  addImage(jpeg: PdfJpeg): number {
    this.images.push(jpeg)
    return this.images.length - 1
  }

  text(text: string, x: number, top: number, { font = 'regular', size = 11, color = [0.1, 0.1, 0.1] }: { font?: PdfFont; size?: number; color?: readonly [number, number, number] } = {}): void {
    const y = A4.height - top - size * 0.8
    this.page.ops.push(`BT /${FONT_KEYS[font]} ${num(size)} Tf ${color.map(num).join(' ')} rg ${num(x)} ${num(y)} Td ${pdfString(text)} Tj ET`)
  }

  line(x1: number, top1: number, x2: number, top2: number, { width = 0.6, color = [0.8, 0.79, 0.76] }: { width?: number; color?: readonly [number, number, number] } = {}): void {
    this.page.ops.push(`${color.map(num).join(' ')} RG ${num(width)} w ${num(x1)} ${num(A4.height - top1)} m ${num(x2)} ${num(A4.height - top2)} l S`)
  }

  rect(x: number, top: number, w: number, h: number, color: readonly [number, number, number]): void {
    this.page.ops.push(`${color.map(num).join(' ')} rg ${num(x)} ${num(A4.height - top - h)} ${num(w)} ${num(h)} re f`)
  }

  image(index: number, x: number, top: number, w: number, h: number): void {
    this.page.images.add(index)
    this.page.ops.push(`q ${num(w)} 0 0 ${num(h)} ${num(x)} ${num(A4.height - top - h)} cm /Im${index} Do Q`)
  }

  link(url: string, x: number, top: number, w: number, h: number): void {
    this.page.links.push({ x, y: A4.height - top - h, w, h, url })
  }

  /** The finished file. */
  bytes(): Uint8Array {
    const chunks: Uint8Array[] = []
    const offsets: number[] = []
    let length = 0
    const push = (part: string | Uint8Array) => {
      const bytes = typeof part === 'string' ? latin1(part) : part
      chunks.push(bytes)
      length += bytes.length
    }
    const fontBase = 3
    const imageBase = fontBase + 3
    const pageBase = imageBase + this.images.length
    const infoId = pageBase + this.pages.length * 2
    const objects: (string | Uint8Array)[][] = []
    const kids = this.pages.map((_, i) => `${pageBase + i * 2} 0 R`).join(' ')
    objects.push(['<< /Type /Catalog /Pages 2 0 R >>'])
    objects.push([`<< /Type /Pages /Kids [${kids}] /Count ${this.pages.length} >>`])
    for (const font of ['regular', 'bold', 'italic'] as const) {
      objects.push([`<< /Type /Font /Subtype /Type1 /BaseFont /${FONT_NAMES[font]} /Encoding /WinAnsiEncoding >>`])
    }
    for (const img of this.images) {
      objects.push([`<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n`, img.bytes, '\nendstream'])
    }
    this.pages.forEach((page, i) => {
      const xobjects = [...page.images].map((n) => `/Im${n} ${imageBase + n} 0 R`).join(' ')
      const annots = page.links.map((l) => `<< /Type /Annot /Subtype /Link /Rect [${num(l.x)} ${num(l.y)} ${num(l.x + l.w)} ${num(l.y + l.h)}] /Border [0 0 0] /A << /S /URI /URI ${pdfString(l.url)} >> >>`).join(' ')
      objects.push([`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(A4.width)} ${num(A4.height)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >>${xobjects ? ` /XObject << ${xobjects} >>` : ''} >> /Contents ${pageBase + i * 2 + 1} 0 R${annots ? ` /Annots [${annots}]` : ''} >>`])
      const content = page.ops.join('\n')
      objects.push([`<< /Length ${latin1(content).length} >>\nstream\n`, content, '\nendstream'])
    })
    objects.push([`<< /Title ${pdfString(this.title)} /Producer (TeamBridge) /Creator (TeamBridge) >>`])
    if (objects.length !== infoId) throw new Error('PDF object count mismatch.')

    push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')
    objects.forEach((parts, i) => {
      offsets.push(length)
      push(`${i + 1} 0 obj\n`)
      parts.forEach(push)
      push('\nendobj\n')
    })
    const xref = length
    push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`)
    push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
    const out = new Uint8Array(length)
    let at = 0
    for (const c of chunks) {
      out.set(c, at)
      at += c.length
    }
    return out
  }
}

function latin1(text: string): Uint8Array {
  const out = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i) & 0xff
  return out
}

/** Bytes of a base64 data URL. */
export function dataUrlBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const binary = atob(base64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i)
  return out
}
