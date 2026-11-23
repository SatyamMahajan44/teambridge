import type { Attachment } from '../types'
import { MAX_ATTACHMENT_PREVIEW_BYTES } from './links'
import { newId } from './id'

export const MAX_ATTACHMENT_FILES = 4
export const MAX_ATTACHMENT_BYTES = 5_000_000

export async function localAttachment(file: File): Promise<Attachment> {
  const mime = file.type || 'application/octet-stream'
  const previewUrl = /^image\/(png|jpeg|gif|webp|avif)$/.test(mime) && file.size <= MAX_ATTACHMENT_PREVIEW_BYTES
    ? await new Promise<string | undefined>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined)
      reader.onerror = () => resolve(undefined)
      reader.readAsDataURL(file)
    }) : undefined
  return { id: newId('att'), name: file.name.slice(0, 80), size: file.size, mime, previewUrl }
}
