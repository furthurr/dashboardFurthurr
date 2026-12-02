/** Minimal headers accepted by `image-dimensions`; not decodable images. */
export function pngFile(width = 1600, height = 800, { apng = false } = {}) {
  const bytes: number[] = []
  const u32 = (value: number) => bytes.push((value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255)
  const ascii = (text: string) => [...text].forEach((character) => bytes.push(character.charCodeAt(0)))
  bytes.push(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
  u32(13); ascii('IHDR'); u32(width); u32(height); bytes.push(8, 6, 0, 0, 0); u32(0)
  if (apng) { u32(8); ascii('acTL'); u32(1); u32(0); u32(0) }
  u32(0); ascii('IDAT'); u32(0)
  return new File([new Uint8Array(bytes)], apng ? 'animada.png' : 'captura.png', { type: 'image/png' })
}

export function jpegFile(width = 1600, height = 800) {
  const bytes = [
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08,
    (height >>> 8) & 255, height & 255, (width >>> 8) & 255, width & 255,
    0x03, ...Array<number>(9).fill(0),
  ]
  return new File([new Uint8Array(bytes)], 'foto.jpg', { type: 'image/jpeg' })
}

export function webpFile(width = 1600, height = 800, { animated = false } = {}) {
  const bytes: number[] = []
  const u32 = (value: number) => bytes.push(value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255)
  const ascii = (text: string) => [...text].forEach((character) => bytes.push(character.charCodeAt(0)))
  ascii('RIFF'); u32(22); ascii('WEBP'); ascii('VP8X'); u32(10)
  bytes.push(animated ? 0x02 : 0, 0, 0, 0)
  bytes.push((width - 1) & 255, ((width - 1) >>> 8) & 255, ((width - 1) >>> 16) & 255)
  bytes.push((height - 1) & 255, ((height - 1) >>> 8) & 255, ((height - 1) >>> 16) & 255)
  return new File([new Uint8Array(bytes)], animated ? 'animada.webp' : 'foto.webp', { type: 'image/webp' })
}
