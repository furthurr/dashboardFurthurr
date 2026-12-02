import createEncoder from '@jsquash/webp/codec/enc/webp_enc.js'
import wasmUrl from '@jsquash/webp/codec/enc/webp_enc.wasm?url'
import { defaultOptions } from '@jsquash/webp/meta.js'
import { inspectStaticTaskImage } from './taskImageInput'

// Allow a 4032 × 3024 photo, but never resize a larger one to fit the budget.
const maxPixels = 12_500_000

// Screenshots saved as JPEG often have large flat regions. Err on the side of
// retaining the source rather than introducing more ringing around text.
function hasFlatBackground({ data, width, height }: ImageData) {
  let flat = 0
  let samples = 0
  const step = Math.max(1, Math.floor(Math.min(width, height) / 32))
  for (let y = 0; y + 1 < height; y += step) {
    for (let x = 0; x + 1 < width; x += step) {
      const i = 4 * (y * width + x)
      if ([0, 1, 2].every(c => data[i + c] === data[i + 4 + c] && data[i + c] === data[i + width * 4 + c])) flat++
      samples++
    }
  }
  return samples > 0 && flat / samples >= 0.5
}

async function compress(file: File): Promise<Blob | null> {
  const info = await inspectStaticTaskImage(file, maxPixels)
  if (!info || Math.max(info.width, info.height) > 8192) return null
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const canvas = new OffscreenCanvas(1, 1)
  try {
    if (bitmap.width * bitmap.height !== info.width * info.height) return null
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(bitmap, 0, 0)
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const lossless = file.type !== 'image/jpeg' || hasFlatBackground(pixels)
    // Use Squoosh's single-thread libwebp encoder. Only this worker loads
    // the same-origin WASM asset; Pages needs neither COOP/COEP nor a CDN.
    const encoder = await createEncoder({ locateFile: () => wasmUrl })
    const bytes = encoder.encode(pixels.data, pixels.width, pixels.height, {
      ...defaultOptions, quality: lossless ? 70 : 84, method: lossless ? 3 : 4,
      lossless: Number(lossless), exact: 1, use_sharp_yuv: 1,
    })
    if (!bytes?.length || bytes.length > file.size * 0.95) return null
    return new Blob([new Uint8Array(bytes)], { type: 'image/webp' })
  } finally {
    bitmap.close()
    canvas.width = canvas.height = 0
  }
}

interface WorkerScope {
  onmessage: ((event: MessageEvent<File>) => void) | null
  postMessage(message: Blob | null): void
}

const scope = self as unknown as WorkerScope

scope.onmessage = async ({ data }) => {
  let result: Blob | null = null
  try {
    result = await compress(data)
  } catch {
    // A bad file, missing browser API or failed codec must not prevent upload.
  }
  scope.postMessage(result)
}
