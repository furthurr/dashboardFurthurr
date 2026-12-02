import { afterEach, expect, it, vi } from 'vitest'
import { createTaskThumbnail, thumbnailDataUrl } from './taskThumbnail'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('genera una derivada acotada sin modificar el archivo de entrada', async () => {
  const file = new File(['original'], 'captura.png', { type: 'image/png' })
  const bitmap = { width: 1600, height: 800, close: vi.fn() }
  const decode = vi.fn().mockResolvedValue(bitmap)
  vi.stubGlobal('createImageBitmap', decode)
  const drawImage = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
  const webp = new TextEncoder().encode('RIFF0000WEBP012345')
  const encode = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
    .mockImplementationOnce((callback) => callback(new Blob([new Uint8Array(61 * 1024)], { type: 'image/webp' })))
    .mockImplementationOnce((callback) => callback(new Blob([webp], { type: 'image/webp' })))
  const result = await createTaskThumbnail(file)
  expect(decode).toHaveBeenCalledExactlyOnceWith(file)
  expect(drawImage).toHaveBeenCalledExactlyOnceWith(bitmap, 0, 0, 320, 160)
  expect(encode.mock.calls.map(([, type, quality]) => [type, quality])).toEqual([['image/webp', 0.8], ['image/webp', 0.65]])
  expect(result).toBe(btoa('RIFF0000WEBP012345'))
  expect(await file.text()).toBe('original')
  expect(bitmap.close).toHaveBeenCalledOnce()
})

it('omite formatos no compatibles y entradas que fallan al decodificar', async () => {
  const decode = vi.fn().mockRejectedValue(new Error('Invalid image'))
  vi.stubGlobal('createImageBitmap', decode)
  await expect(createTaskThumbnail(new File(['gif'], 'animada.gif', { type: 'image/gif' }))).resolves.toBeNull()
  expect(decode).not.toHaveBeenCalled()
  await expect(createTaskThumbnail(new File(['jpeg'], 'mal.jpg', { type: 'image/jpeg' }))).resolves.toBeNull()
  expect(decode).toHaveBeenCalledOnce()
})

it('solo crea una URL de datos WebP con payload acotado', () => {
  expect(thumbnailDataUrl('https://example.test/a.webp')).toBeNull()
  expect(thumbnailDataUrl('A'.repeat(81921))).toBeNull()
  expect(thumbnailDataUrl(btoa('RIFF0000WEBP012345'))).toMatch(/^data:image\/webp;base64,/)
})
