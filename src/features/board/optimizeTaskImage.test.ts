import { afterEach, expect, it, vi } from 'vitest'
import { optimizeTaskImage } from './optimizeTaskImage'
import { jpegFile } from '@/test/imageFixtures'

class FakeWorker {
  static instances: FakeWorker[] = []
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  onmessageerror: (() => void) | null = null
  posted: File[] = []
  terminated = false
  url: URL
  options: WorkerOptions
  constructor(url: URL, options: WorkerOptions) {
    this.url = url
    this.options = options
    FakeWorker.instances.push(this)
  }
  postMessage(file: File) { this.posted.push(file) }
  terminate() { this.terminated = true }
  emit(data: unknown) { this.onmessage?.({ data } as MessageEvent) }
}

afterEach(() => {
  vi.unstubAllGlobals()
  FakeWorker.instances = []
})

it('propone un WebP solo cuando el worker devuelve una variante sensiblemente menor', async () => {
  vi.stubGlobal('Worker', FakeWorker)
  const file = jpegFile()
  const result = optimizeTaskImage(file, new AbortController().signal)
  const worker = FakeWorker.instances[0]
  expect(worker.posted).toEqual([file])
  worker.emit(new Blob([new Uint8Array(10)], { type: 'image/webp' }))
  const optimized = await result
  expect(optimized?.name).toBe('foto.webp')
  expect(optimized?.type).toBe('image/webp')
  expect(optimized?.size).toBe(10)
  expect(worker.terminated).toBe(true)
})

it('conserva el original ante resultados inválidos, aborto o fallo del worker', async () => {
  vi.stubGlobal('Worker', FakeWorker)
  const file = jpegFile()
  const signal = new AbortController()
  const result = optimizeTaskImage(file, signal.signal)
  FakeWorker.instances[0].emit(new Blob([new Uint8Array(file.size)], { type: 'image/webp' }))
  await expect(result).resolves.toBeNull()
  expect(FakeWorker.instances[0].terminated).toBe(true)

  const aborted = new AbortController()
  const pending = optimizeTaskImage(file, aborted.signal)
  aborted.abort()
  await expect(pending).resolves.toBeNull()
  expect(FakeWorker.instances[1].terminated).toBe(true)
})

it('no crea workers para archivos que no son candidatos', async () => {
  vi.stubGlobal('Worker', FakeWorker)
  await expect(optimizeTaskImage(new File(['pdf'], 'brief.pdf', { type: 'application/pdf' }), new AbortController().signal)).resolves.toBeNull()
  expect(FakeWorker.instances).toHaveLength(0)
})
