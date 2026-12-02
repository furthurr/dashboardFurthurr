import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { TaskWithAssignees } from '@/types'
import type { TaskImagePreview } from './attachmentsApi'
import { TaskCard } from './TaskCard'

const mocks = vi.hoisted(() => ({ from: vi.fn(), select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn(), sign: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: { from: mocks.from, storage: { from: () => ({ createSignedUrl: mocks.sign }) } },
}))
const task: TaskWithAssignees = {
  id: 'task', board_id: 'board', title: 'Tarea', description: '', status: 'backlog', priority: 'normal',
  special_notes: null, created_by: 'user', position: 0, created_at: '', updated_at: '', assignees: [],
}
const images: TaskImagePreview[] = [
  { id: 'a', fileName: 'actual.png', fileUrl: 'https://example.test/task-attachments/task/actual.png', hasThumbnail: true },
  { id: 'b', fileName: 'antigua.png', fileUrl: 'https://example.test/task-attachments/task/antigua.png', hasThumbnail: false },
]
const thumbnail = btoa('RIFF0000WEBP012345')
const renderCard = () => render(
  <QueryClientProvider client={new QueryClient()}><TaskCard task={task} images={images} /></QueryClientProvider>,
)

beforeEach(() => {
  vi.clearAllMocks()
  mocks.from.mockReturnValue(mocks)
  mocks.select.mockReturnValue(mocks)
  mocks.eq.mockReturnValue(mocks)
  mocks.maybeSingle.mockResolvedValue({ data: { webp_base64: thumbnail }, error: null })
  mocks.sign.mockImplementation(async (path: string) => ({ data: { signedUrl: `https://signed.example/${path}` }, error: null }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('solo pide una miniatura al acercarse y no vuelve a pedirla por temporizador', async () => {
  const notify = vi.fn<(entries: Pick<IntersectionObserverEntry, 'isIntersecting'>[]) => void>()
  const observe = vi.fn()
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: typeof notify) { notify.mockImplementation(callback) }
    observe = observe
    disconnect = vi.fn()
  })
  renderCard()
  const tile = screen.getByRole('button', { name: 'Ver imagen completa: actual.png' })
  expect(observe).toHaveBeenCalledExactlyOnceWith(tile)
  expect(mocks.from).not.toHaveBeenCalled()
  expect(mocks.sign).not.toHaveBeenCalled()
  expect(tile.querySelector('img')).toBeNull()
  act(() => notify([{ isIntersecting: false }]))
  expect(mocks.from).not.toHaveBeenCalled()
  act(() => notify([{ isIntersecting: true }]))
  await waitFor(() => expect(tile.querySelector('img')).toHaveAttribute('src', `data:image/webp;base64,${thumbnail}`))
  vi.useFakeTimers()
  await act(() => vi.advanceTimersByTimeAsync(180_000))
  expect(mocks.from).toHaveBeenCalledExactlyOnceWith('task_attachment_thumbnails')
  expect(mocks.eq).toHaveBeenCalledExactlyOnceWith('attachment_id', 'a')
  expect(mocks.sign).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Ver imagen completa: antigua.png' }).querySelector('img')).toBeNull()
})

it('solo firma y carga la imagen elegida; no precarga la siguiente', async () => {
  const user = userEvent.setup()
  renderCard()
  const trigger = screen.getByRole('button', { name: 'Ver imagen completa: actual.png' })
  expect(mocks.sign).not.toHaveBeenCalled()
  await user.click(trigger)
  const dialog = screen.getByRole('dialog')
  expect(await within(dialog).findByRole('img', { name: 'actual.png' })).toHaveAttribute('src', 'https://signed.example/task/actual.png')
  expect(mocks.sign.mock.calls).toEqual([['task/actual.png', 60]])
  await user.click(within(dialog).getByRole('button', { name: 'Imagen siguiente de Tarea' }))
  expect(await within(dialog).findByRole('img', { name: 'antigua.png' })).toHaveAttribute('src', 'https://signed.example/task/antigua.png')
  expect(mocks.sign.mock.calls).toEqual([['task/actual.png', 60], ['task/antigua.png', 60]])
})

it('no presenta enlaces alternos tras un error; la firma se renueva solo al reintentar', async () => {
  const user = userEvent.setup()
  renderCard()
  await user.click(screen.getByRole('button', { name: 'Ver imagen completa: antigua.png' }))
  fireEvent.error(await screen.findByRole('img', { name: 'antigua.png' }))
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar')
  expect(mocks.sign).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: 'Reintentar' }))
  expect(await screen.findByRole('img', { name: 'antigua.png' })).toBeVisible()
  expect(mocks.sign).toHaveBeenCalledTimes(2)
})
