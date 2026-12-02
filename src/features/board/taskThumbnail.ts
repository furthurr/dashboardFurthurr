import { inspectStaticTaskImage } from './taskImageInput'

const maxSide = 320
const maxBytes = 60 * 1024
const maxPixels = 24_000_000
const qualities = [0.8, 0.65, 0.5]

export function thumbnailDataUrl(base64: unknown): string | null {
  return typeof base64 === 'string' && base64.length >= 24 && base64.length <= maxBytes * 4 / 3
    && /^[A-Za-z0-9+/]+={0,2}$/.test(base64) ? `data:image/webp;base64,${base64}` : null
}

export async function createTaskThumbnail(file: File): Promise<string | null> {
  if (typeof createImageBitmap !== 'function') return null
  try {
    if (!await inspectStaticTaskImage(file, maxPixels)) return null
    const bitmap = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    try {
      if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > maxPixels) return null
      const ratio = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
      const context = canvas.getContext('2d')
      if (!context) return null
      context.imageSmoothingQuality = 'high'
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      for (const quality of qualities) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
        if (!blob || blob.type !== 'image/webp' || !blob.size) return null
        if (blob.size <= maxBytes) {
          const bytes = new Uint8Array(await blob.arrayBuffer())
          return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
        }
      }
      return null
    } finally {
      bitmap.close()
      canvas.width = canvas.height = 0
    }
  } catch {
    return null
  }
}
