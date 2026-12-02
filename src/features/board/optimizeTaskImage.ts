import { isTaskImageCandidate, maxAttachmentBytes } from './taskImageInput'

/** Returns an alternative, never mutates the source. Termination also frees the WASM heap. */
export function optimizeTaskImage(file: File, signal: AbortSignal): Promise<File | null> {
  if (!isTaskImageCandidate(file) || !file.size || file.size > maxAttachmentBytes || signal.aborted || typeof Worker !== 'function') {
    return Promise.resolve(null)
  }
  return new Promise(resolve => {
    let worker: Worker | undefined
    const timer = setTimeout(() => finish(null), 20_000)
    const abort = () => finish(null)
    function finish(result: File | null) {
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
      worker?.terminate()
      resolve(result)
    }
    try {
      worker = new Worker(new URL('./taskImageCompression.worker.ts', import.meta.url), { type: 'module' })
      signal.addEventListener('abort', abort, { once: true })
      worker.onerror = worker.onmessageerror = abort
      worker.onmessage = ({ data }: MessageEvent<Blob | null>) => {
        if (!(data instanceof Blob) || data.type !== 'image/webp' || !data.size || data.size > file.size * 0.95) return finish(null)
        const stem = file.name.replace(/\.[^.]+$/, '') || 'imagen'
        finish(new File([data], `${stem}.webp`, { type: data.type, lastModified: file.lastModified }))
      }
      worker.postMessage(file)
    } catch {
      finish(null)
    }
  })
}
