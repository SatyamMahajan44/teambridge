import { dataUrlBytes, jpegSize } from './pdf'
import type { PdfJpeg } from './pdf'

/**
 * Browser image helpers for letters: team logos are shrunk to small JPEGs before they are stored, and
 * PNGs are re-encoded as JPEG for the PDF. A white background replaces transparency.
 */

export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp']
export const MAX_LOGO_FILE_BYTES = 5_000_000

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('This image could not be read.'))
    img.src = src
  })
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('This file could not be read.'))
    reader.readAsDataURL(file)
  })
}

/** Draws an image onto white and returns a JPEG data URL no larger than `max` pixels on its longer side. */
export async function toJpegDataUrl(src: string, max = 400, quality = 0.86): Promise<string> {
  const img = await loadImage(src)
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser cannot prepare images.')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', quality)
}

/** A chosen logo file as a small JPEG data URL, or an error message. */
export async function logoFromFile(file: File): Promise<{ ok: true; value: string } | { ok: false; error: string }> {
  if (!LOGO_TYPES.includes(file.type)) return { ok: false, error: 'Choose a PNG, JPEG or WebP image.' }
  if (file.size > MAX_LOGO_FILE_BYTES) return { ok: false, error: 'Choose an image under 5 MB.' }
  try {
    let value = await toJpegDataUrl(await readFile(file))
    if (value.length > 190_000) value = await toJpegDataUrl(value, 280, 0.8)
    return { ok: true, value }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'This image could not be read.' }
  }
}

/** A stored logo or signature as a JPEG the PDF writer can embed. */
export async function pdfJpeg(dataUrl: string): Promise<PdfJpeg> {
  // Always re-encode: a stored JPEG could be greyscale or CMYK, and the PDF declares RGB.
  const jpeg = await toJpegDataUrl(dataUrl, 900, 0.92)
  const bytes = dataUrlBytes(jpeg)
  return { bytes, ...jpegSize(bytes) }
}
