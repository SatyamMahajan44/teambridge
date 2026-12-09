import { letterDate, letterPeriod, paragraphs } from './letterDraft'
import { A4, PdfDocument, textWidth, wrapText } from './pdf'
import type { PdfJpeg } from './pdf'

/**
 * Lays out a signed acknowledgement letter as an A4 PDF: the signing team's letterhead, the letter,
 * the signature and a footer with the verification link, code and fingerprint on every page.
 */
export interface LetterPdfInput {
  readonly title: string
  readonly body: string
  readonly kindLabel: string
  readonly periodStart: string
  readonly periodEnd: string
  readonly recipient: { readonly name: string; readonly number?: string; readonly place: string; readonly logo?: PdfJpeg }
  readonly requester: { readonly name: string; readonly number?: string; readonly logo?: PdfJpeg }
  /** False for activity not recorded on TeamBridge (outreach); the letter then says so. */
  readonly linked: boolean
  readonly signer: { readonly name: string; readonly role: string; readonly signedAt: string; readonly image: PdfJpeg }
  readonly verifyCode: string
  readonly verifyUrl: string
  readonly contentHash: string
}

const MARGIN = 56
const WIDTH = A4.width - MARGIN * 2
const FOOTER_TOP = A4.height - 92
const INK = [0.11, 0.11, 0.1] as const
const MUTED = [0.42, 0.41, 0.38] as const
const ACCENT = [0.741, 0.141, 0.165] as const
const LINE = [0.86, 0.85, 0.82] as const

export const LETTER_DISCLAIMER = 'This letter is an acknowledgement written and signed by the team named above. It is not a certification or endorsement by FIRST® or by TeamBridge.'

const numbered = (name: string, number?: string): string => (number ? `${name} · FTC #${number}` : name)

/** Fits an image in a box, keeping its proportions. */
function fit(img: PdfJpeg, maxW: number, maxH: number): { w: number; h: number } {
  const scale = Math.min(maxW / img.width, maxH / img.height)
  return { w: img.width * scale, h: img.height * scale }
}

function footer(pdf: PdfDocument, input: LetterPdfInput, page: number): void {
  pdf.line(MARGIN, FOOTER_TOP, A4.width - MARGIN, FOOTER_TOP, { color: LINE })
  const verify = `Verify this letter at ${input.verifyUrl}`
  pdf.text(verify, MARGIN, FOOTER_TOP + 10, { size: 8.5, color: INK })
  pdf.link(input.verifyUrl, MARGIN, FOOTER_TOP + 9, textWidth(verify, 'regular', 8.5), 11)
  pdf.text(`Verification code ${input.verifyCode} · Fingerprint ${input.contentHash.slice(0, 32)}`, MARGIN, FOOTER_TOP + 23, { size: 8, color: MUTED })
  wrapText(LETTER_DISCLAIMER, 'regular', 7.5, WIDTH - 40).forEach((l, i) => pdf.text(l, MARGIN, FOOTER_TOP + 37 + i * 10, { size: 7.5, color: MUTED }))
  const label = `Page ${page}`
  pdf.text(label, A4.width - MARGIN - textWidth(label, 'regular', 7.5), FOOTER_TOP + 37, { size: 7.5, color: MUTED })
}

function letterhead(pdf: PdfDocument, input: LetterPdfInput): number {
  pdf.rect(0, 0, A4.width, 6, ACCENT)
  let x = MARGIN
  if (input.recipient.logo) {
    const { w, h } = fit(input.recipient.logo, 64, 64)
    pdf.image(pdf.addImage(input.recipient.logo), MARGIN, 44 + (64 - h) / 2, w, h)
    x = MARGIN + w + 16
  }
  pdf.text(input.recipient.name, x, 52, { font: 'bold', size: 17, color: INK })
  pdf.text([input.recipient.number ? `FIRST Tech Challenge team #${input.recipient.number}` : 'FIRST Tech Challenge team', input.recipient.place].filter(Boolean).join(' · '), x, 75, { size: 9.5, color: MUTED })
  const date = letterDate(input.signer.signedAt)
  pdf.text(date, A4.width - MARGIN - textWidth(date, 'regular', 10), 52, { size: 10, color: MUTED })
  pdf.line(MARGIN, 124, A4.width - MARGIN, 124, { color: LINE })
  return 144
}

/** Builds the PDF bytes for a signed letter. */
export function buildLetterPdf(input: LetterPdfInput): Uint8Array {
  const pdf = new PdfDocument(`${input.title} · ${input.recipient.name}`)
  let page = 1
  let top = letterhead(pdf, input)
  const room = (h: number) => {
    if (top + h <= FOOTER_TOP - 16) return
    footer(pdf, input, page)
    pdf.addPage()
    page += 1
    pdf.rect(0, 0, A4.width, 6, ACCENT)
    top = 56
  }

  pdf.text(input.kindLabel, MARGIN, top, { size: 9.5, color: ACCENT, font: 'bold' })
  top += 18
  for (const line of wrapText(input.title, 'bold', 18, WIDTH)) {
    pdf.text(line, MARGIN, top, { font: 'bold', size: 18, color: INK })
    top += 24
  }
  top += 4

  // Who is acknowledged, with their logo, so the reader sees both teams at a glance.
  const boxH = input.requester.logo ? 58 : 46
  pdf.rect(MARGIN, top, WIDTH, boxH, [0.965, 0.957, 0.937])
  let bx = MARGIN + 14
  if (input.requester.logo) {
    const { w, h } = fit(input.requester.logo, 40, 40)
    pdf.image(pdf.addImage(input.requester.logo), bx, top + (boxH - h) / 2, w, h)
    bx += w + 12
  }
  pdf.text('Acknowledging', bx, top + (boxH - 30) / 2, { size: 8.5, color: MUTED })
  pdf.text(numbered(input.requester.name, input.requester.number), bx, top + (boxH - 30) / 2 + 12, { font: 'bold', size: 11.5, color: INK })
  const period = letterPeriod(input.periodStart, input.periodEnd)
  const periodText = `${period[0].toUpperCase()}${period.slice(1)}${input.linked ? '' : ' · not linked to a TeamBridge record'}`
  pdf.text(periodText, A4.width - MARGIN - 14 - textWidth(periodText, 'regular', 9), top + (boxH - 30) / 2 + 14, { size: 9, color: MUTED })
  top += boxH + 24

  const size = 11
  const leading = 16.5
  for (const para of paragraphs(input.body)) {
    for (const line of wrapText(para, 'regular', size, WIDTH)) {
      room(leading)
      pdf.text(line, MARGIN, top, { size, color: INK })
      top += leading
    }
    top += 8
  }

  room(150)
  top += 10
  pdf.text('Signed on behalf of the team,', MARGIN, top, { size: 10.5, color: MUTED })
  top += 18
  const sig = fit(input.signer.image, 190, 64)
  pdf.image(pdf.addImage(input.signer.image), MARGIN, top, sig.w, sig.h)
  top += sig.h + 6
  pdf.line(MARGIN, top, MARGIN + 220, top, { color: [0.55, 0.54, 0.5], width: 0.7 })
  top += 8
  pdf.text(input.signer.name, MARGIN, top, { font: 'bold', size: 11, color: INK })
  top += 15
  pdf.text(`${input.signer.role}, ${numbered(input.recipient.name, input.recipient.number)}`, MARGIN, top, { size: 10, color: MUTED })
  top += 14
  pdf.text(`Signed electronically on TeamBridge on ${letterDate(input.signer.signedAt)}`, MARGIN, top, { size: 9, font: 'italic', color: MUTED })

  footer(pdf, input, page)
  return pdf.bytes()
}
