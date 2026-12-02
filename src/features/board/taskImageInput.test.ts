import { expect, it } from 'vitest'
import { inspectStaticTaskImage, isTaskImageCandidate } from './taskImageInput'
import { jpegFile, pngFile, webpFile } from '@/test/imageFixtures'

const maxPixels = 25_000_000

it('acepta imágenes estáticas cuyo formato real coincide con el declarado', async () => {
  await expect(inspectStaticTaskImage(jpegFile(), maxPixels)).resolves.toEqual({ width: 1600, height: 800, type: 'jpeg' })
  await expect(inspectStaticTaskImage(pngFile(), maxPixels)).resolves.toEqual({ width: 1600, height: 800, type: 'png' })
  await expect(inspectStaticTaskImage(webpFile(), maxPixels)).resolves.toEqual({ width: 1600, height: 800, type: 'webp' })
})

it('rechaza animaciones aunque el MIME esté permitido', async () => {
  await expect(inspectStaticTaskImage(pngFile(1600, 800, { apng: true }), maxPixels)).resolves.toBeNull()
  await expect(inspectStaticTaskImage(webpFile(1600, 800, { animated: true }), maxPixels)).resolves.toBeNull()
})

it('rechaza formatos no candidatos, extensiones engañosas y presupuestos excedidos', async () => {
  const disguised = new File([await jpegFile().arrayBuffer()], 'foto.png', { type: 'image/png' })
  await expect(inspectStaticTaskImage(disguised, maxPixels)).resolves.toBeNull()
  await expect(inspectStaticTaskImage(new File(['GIF89a'], 'animada.gif', { type: 'image/gif' }), maxPixels)).resolves.toBeNull()
  await expect(inspectStaticTaskImage(pngFile(6000, 5000), 1_000_000)).resolves.toBeNull()
  expect(isTaskImageCandidate(disguised)).toBe(true)
  expect(isTaskImageCandidate(new File(['x'], 'nota.txt', { type: 'text/plain' }))).toBe(false)
})

it('rechaza PNG de alta profundidad y archivos por encima del límite de subida', async () => {
  const deep = pngFile()
  const bytes = new Uint8Array(await deep.arrayBuffer())
  bytes[24] = 16
  const highDepth = new File([bytes], 'profundo.png', { type: 'image/png' })
  await expect(inspectStaticTaskImage(highDepth, maxPixels)).resolves.toBeNull()

  const large = pngFile()
  Object.defineProperty(large, 'size', { value: 5 * 1024 * 1024 + 1 })
  await expect(inspectStaticTaskImage(large, maxPixels)).resolves.toBeNull()
})
