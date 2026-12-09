import { useEffect, useState } from 'react'
import { communityApi } from '../../live/communityApi'
import { buildLetterPdf } from '../../lib/letterPdf'
import { pdfJpeg } from '../../lib/images'
import { LETTER_KIND_LABELS, letterParties, verifyHref } from '../../state/community/selectors'
import type { AckLetter, LetterImages } from '../../state/community/types'
import type { AppState } from '../../types'
import type { LetterPreviewProps } from './LetterPreview'

/** The letter with its logos and signature, which are loaded when it is opened rather than on every refresh. */
export function useLetterWithImages(letter: AckLetter | undefined): { readonly letter: AckLetter | undefined; readonly loading: boolean; readonly failed: boolean } {
  const [images, setImages] = useState<{ key: string; value?: LetterImages }>()
  const key = letter ? `${letter.id}@${letter.updatedAt}` : ''
  useEffect(() => {
    if (!key) return
    let live = true
    communityApi.letterImages(key.split('@')[0])
      .then((value) => { if (live) setImages({ key, value }) })
      .catch(() => { if (live) setImages({ key }) })
    return () => { live = false }
  }, [key])
  if (!letter) return { letter, loading: false, failed: false }
  const settled = images?.key === key
  const value = settled ? images.value : undefined
  return {
    loading: !settled,
    failed: settled && !value,
    letter: value ? {
      ...letter,
      requesterLogo: value.requesterLogo ?? letter.requesterLogo,
      recipientLogo: value.recipientLogo ?? letter.recipientLogo,
      signature: letter.signature && { ...letter.signature, image: value.signature ?? letter.signature.image },
    } : letter,
  }
}

/** Everything the preview needs for a stored letter, with any unsaved edits applied. */
export function previewProps(state: AppState, letter: AckLetter, edits?: Partial<Pick<AckLetter, 'title' | 'body' | 'periodStart' | 'periodEnd' | 'requesterLogo' | 'recipientLogo'>>): LetterPreviewProps {
  const l = { ...letter, ...edits }
  const parties = letterParties(state, letter)
  return {
    kindLabel: LETTER_KIND_LABELS[l.kind],
    title: l.title,
    body: l.body,
    periodStart: l.periodStart,
    periodEnd: l.periodEnd,
    recipient: { name: parties.recipientName, number: parties.recipientNumber, place: parties.recipientPlace, logo: l.recipientLogo },
    requester: { name: parties.requesterName, number: parties.requesterNumber, logo: l.requesterLogo },
    signer: l.signature,
    verifyCode: l.verifyCode,
  }
}

export const verifyUrl = (code: string): string => `${window.location.origin}${verifyHref(code)}`

/** Builds the signed letter's PDF in the browser and saves it. */
export async function downloadLetterPdf(state: AppState, letter: AckLetter): Promise<void> {
  if (!letter.signature?.image || !letter.verifyCode || !letter.contentHash) throw new Error('Only signed letters can be downloaded.')
  const parties = letterParties(state, letter)
  const [signature, recipientLogo, requesterLogo] = await Promise.all([
    pdfJpeg(letter.signature.image),
    letter.recipientLogo ? pdfJpeg(letter.recipientLogo) : undefined,
    letter.requesterLogo ? pdfJpeg(letter.requesterLogo) : undefined,
  ])
  const bytes = buildLetterPdf({
    title: letter.title,
    body: letter.body,
    kindLabel: LETTER_KIND_LABELS[letter.kind],
    periodStart: letter.periodStart,
    periodEnd: letter.periodEnd,
    recipient: { name: parties.recipientName, number: parties.recipientNumber, place: parties.recipientPlace, logo: recipientLogo },
    requester: { name: parties.requesterName, number: parties.requesterNumber, logo: requesterLogo },
    linked: Boolean(letter.source),
    signer: { name: letter.signature.name, role: letter.signature.role, signedAt: letter.signature.at, image: signature },
    verifyCode: letter.verifyCode,
    verifyUrl: verifyUrl(letter.verifyCode),
    contentHash: letter.contentHash,
  })
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `TeamBridge-letter-${parties.requesterName.replace(/[^A-Za-z0-9]+/g, '-')}-${letter.verifyCode}.pdf`
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
