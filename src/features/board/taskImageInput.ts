import { imageDimensionsFromData } from 'image-dimensions'

export const maxAttachmentBytes = 5 * 1024 * 1024

export function isTaskImageCandidate(file: File) {
  return ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
}

// APNG's acTL precedes the first IDAT. Walk chunk boundaries: a substring
// search would also match arbitrary bytes inside image data.
function isStaticPng(bytes: Uint8Array, view: DataView) {
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const end = offset + 12 + view.getUint32(offset)
    if (end > bytes.length) return false
    const tag = view.getUint32(offset + 4)
    if (tag === 0x6163544c /* acTL */) return false
    if (tag === 0x49444154 /* IDAT */) return true
    offset = end
  }
  return false
}

/** Check the real format and pixel budget *before* allocating a decoded bitmap. */
export async function inspectStaticTaskImage(file: File, maxPixels: number) {
  if (!isTaskImageCandidate(file) || !file.size || file.size > maxAttachmentBytes) return null
  const bytes = new Uint8Array(await file.arrayBuffer())
  const dimensions = imageDimensionsFromData(bytes)
  if (!dimensions || `image/${dimensions.type}` !== file.type) return null
  const { width, height, type } = dimensions
  if (!width || !height || width * height > maxPixels) return null
  const view = new DataView(bytes.buffer)
  // Avoid reducing the precision of high bit-depth PNGs on an 8-bit canvas.
  if (type === 'png' && (bytes[24] > 8 || !isStaticPng(bytes, view))) return null
  // In extended WebP the animation feature bit is mandatory (VP8X flags).
  if (type === 'webp' && view.getUint32(12) === 0x56503858 && (bytes[20] & 0x02)) return null
  return dimensions
}
