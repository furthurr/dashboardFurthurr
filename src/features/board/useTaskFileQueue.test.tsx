import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useTaskFileQueue } from './useTaskFileQueue'
import { jpegFile, pngFile } from '@/test/imageFixtures'

const optimize = vi.hoisted(() => vi.fn())
vi.mock('./optimizeTaskImage', () => ({ optimizeTaskImage: optimize }))

beforeEach(() => {
  optimize.mockReset()
})

describe('cola de archivos de la tarea', () => {
  it('procesa solo imágenes, limita la concurrencia y usa el original mientras no hay resultado', async () => {
    const resolvers = new Map<string, (file: File | null) => void>()
    optimize.mockImplementation((file: File) => new Promise((resolve) => { resolvers.set(file.name, resolve) }))
    const { result } = renderHook(() => useTaskFileQueue())
    const pdf = new File(['pdf'], 'brief.pdf', { type: 'application/pdf' })
    const first = jpegFile()
    const second = pngFile()
    const third = jpegFile()

    act(() => result.current.addFiles([pdf, first, second, third]))
    await waitFor(() => expect(optimize).toHaveBeenCalledTimes(2))
    expect(result.current.items.map((item) => item.status)).toEqual(['plain', 'processing', 'processing', 'processing'])
    expect(result.current.files).toEqual([pdf, first, second, third])

    const optimizedFirst = new File(['webp'], 'foto.webp', { type: 'image/webp' })
    await act(async () => { resolvers.get(first.name)!(optimizedFirst) })
    await waitFor(() => expect(result.current.items[1].status).toBe('ready'))
    expect(result.current.files[1]).toBe(optimizedFirst)
    await waitFor(() => expect(optimize).toHaveBeenCalledTimes(3))

    act(() => result.current.setPreserveOriginal(result.current.items[1].id, true))
    expect(result.current.files[1]).toBe(first)
  })

  it('cancela el trabajo en curso al quitar un archivo', async () => {
    let signal: AbortSignal | undefined
    optimize.mockImplementation((_file: File, nextSignal: AbortSignal) => {
      signal = nextSignal
      return new Promise(() => undefined)
    })
    const { result } = renderHook(() => useTaskFileQueue())
    act(() => result.current.addFiles([jpegFile()]))
    await waitFor(() => expect(optimize).toHaveBeenCalledOnce())
    act(() => result.current.removeFile(result.current.items[0].id))
    expect(signal?.aborted).toBe(true)
    expect(result.current.items).toHaveLength(0)
  })

  it('mantiene el original si la optimización no está disponible', async () => {
    optimize.mockResolvedValue(null)
    const { result } = renderHook(() => useTaskFileQueue())
    const image = pngFile()
    act(() => result.current.addFiles([image]))
    await waitFor(() => expect(result.current.items[0].status).toBe('unavailable'))
    expect(result.current.files[0]).toBe(image)
  })
})
