import { createElement, type PropsWithChildren } from 'react'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteAttachment, fetchAttachments, fetchTaskImagePreviews, renameAttachment, signTaskAttachment, useAttachments, useRenameAttachment, useTaskImagePreviews, useUploadAttachment } from './attachmentsApi'

const mocks = vi.hoisted(() => {
  const query = { select: vi.fn(), in: vi.fn(), eq: vi.fn(), ilike: vi.fn(), order: vi.fn(), range: vi.fn(), update: vi.fn(), delete: vi.fn(), maybeSingle: vi.fn(), insert: vi.fn(), single: vi.fn() }
  const storageBucket = { createSignedUrl: vi.fn(), remove: vi.fn(), upload: vi.fn(), getPublicUrl: vi.fn() }
  return {
    query,
    storageBucket,
    createTaskThumbnail: vi.fn(),
    supabase: {
      from: vi.fn(),
      storage: { from: vi.fn() },
    },
  }
})

vi.mock('@/lib/supabase', () => ({ supabase: mocks.supabase }))
vi.mock('./taskThumbnail', () => ({ createTaskThumbnail: mocks.createTaskThumbnail }))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.supabase.from.mockReturnValue(mocks.query)
  mocks.query.select.mockReturnValue(mocks.query)
  mocks.query.in.mockReturnValue(mocks.query)
  mocks.query.eq.mockReturnValue(mocks.query)
  mocks.query.ilike.mockReturnValue(mocks.query)
  mocks.query.order.mockReturnValue(mocks.query)
  mocks.query.range.mockResolvedValue({
    data: [
      {
        id: 'image-1', task_id: 'task-1', file_name: 'imagen uno.png',
        file_url: 'https://project.example/storage/v1/object/public/task-attachments/imagen%20uno.png',
        task_attachment_thumbnails: { attachment_id: 'image-1' },
      },
      {
        id: 'image-2', task_id: 'task-2', file_name: 'foto.jpg',
        file_url: 'https://project.example/storage/v1/object/public/task-attachments/foto.jpg',
        task_attachment_thumbnails: null,
      },
      {
        id: 'image-3', task_id: 'task-2', file_name: 'ruta-no-valida.png',
        file_url: 'https://project.example/otro-bucket/ruta-no-valida.png',
        mime_type: 'image/png',
      },
    ],
    error: null,
  })
  mocks.query.update.mockReturnValue(mocks.query)
  mocks.query.delete.mockReturnValue(mocks.query)
  mocks.query.maybeSingle.mockResolvedValue({ data: { id: 'attachment-1' }, error: null })
  mocks.supabase.storage.from.mockReturnValue(mocks.storageBucket)
  mocks.storageBucket.remove.mockResolvedValue({ data: [], error: null })
  mocks.storageBucket.upload.mockResolvedValue({ error: null })
  mocks.storageBucket.getPublicUrl.mockReturnValue({ data: { publicUrl: 'https://project.example/task-attachments/task-1/a.png' } })
  mocks.query.insert.mockReturnValue(mocks.query)
  mocks.query.single.mockResolvedValue({ data: { id: 'stored' }, error: null })
  mocks.createTaskThumbnail.mockResolvedValue(null)
})

afterEach(cleanup)

function createWrapper(client: QueryClient) {
  return function Wrapper({ children }: PropsWithChildren) {
    return createElement(QueryClientProvider, { client }, children)
  }
}

describe('renameAttachment', () => {
  it('guarda únicamente el nombre visible recortado y verifica que la fila exista', async () => {
    await renameAttachment('attachment-1', '  informe final.pdf  ')

    expect(mocks.supabase.from).toHaveBeenCalledWith('task_attachments')
    expect(mocks.query.update).toHaveBeenCalledWith({ file_name: 'informe final.pdf' })
    expect(mocks.query.eq).toHaveBeenCalledWith('id', 'attachment-1')
    expect(mocks.query.select).toHaveBeenCalledWith('id')
    expect(mocks.query.maybeSingle).toHaveBeenCalledOnce()
  })

  it('rechaza nombres vacíos sin enviar una mutación', async () => {
    await expect(renameAttachment('attachment-1', '   ')).rejects.toThrow('no puede estar vacío')
    expect(mocks.supabase.from).not.toHaveBeenCalled()
  })

  it('detecta cuando RLS no devuelve una fila actualizada', async () => {
    mocks.query.maybeSingle.mockResolvedValueOnce({ data: null, error: null })
    await expect(renameAttachment('attachment-1', 'nuevo.pdf')).rejects.toThrow('sin permisos')
  })

  it('invalida la lista de adjuntos y sus miniaturas tras guardar', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    client.setQueryData(['attachments', 'task-1'], [])
    client.setQueryData(['task-image-previews', ['task-1']], {})
    const hook = renderHook(() => useRenameAttachment(), { wrapper: createWrapper(client) })

    await act(async () => {
      await hook.result.current.mutateAsync({ attachmentId: 'attachment-1', fileName: 'renombrado.pdf' })
    })

    expect(client.getQueryState(['attachments', 'task-1'])?.isInvalidated).toBe(true)
    expect(client.getQueryState(['task-image-previews', ['task-1']])?.isInvalidated).toBe(true)
    hook.unmount()
    client.clear()
  })
})

describe('deleteAttachment', () => {
  it('elimina primero el objeto privado y luego su metadata', async () => {
    await deleteAttachment('attachment-1', 'https://project.example/storage/v1/object/public/task-attachments/task-1/report.pdf')

    expect(mocks.storageBucket.remove).toHaveBeenCalledWith(['task-1/report.pdf'])
    expect(mocks.query.delete).toHaveBeenCalledOnce()
    expect(mocks.query.eq).toHaveBeenCalledWith('id', 'attachment-1')
    expect(mocks.query.select).toHaveBeenCalledWith('id')
  })

  it('conserva la metadata si Storage rechaza la eliminación', async () => {
    mocks.storageBucket.remove.mockResolvedValueOnce({ data: null, error: new Error('Sin acceso') })
    await expect(deleteAttachment('attachment-1', 'https://project.example/task-attachments/task-1/report.pdf')).rejects.toThrow('Sin acceso')
    expect(mocks.query.delete).not.toHaveBeenCalled()
  })
})

describe('metadatos y firma bajo demanda', () => {
  it('no firma el documento al listar y firma solo su ruta al abrirlo', async () => {
    const fileUrl = 'https://project.example/storage/v1/object/public/task-attachments/task-1/documento.pdf'
    mocks.query.order.mockResolvedValueOnce({ data: [{ id: 'doc', file_url: fileUrl }], error: null })
    mocks.storageBucket.createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed.example/doc' }, error: null })
    expect(await fetchAttachments('task-1')).toEqual([{ id: 'doc', file_url: fileUrl }])
    expect(mocks.query.eq).toHaveBeenCalledWith('task_id', 'task-1')
    expect(mocks.storageBucket.createSignedUrl).not.toHaveBeenCalled()
    await expect(signTaskAttachment(fileUrl)).resolves.toBe('https://signed.example/doc')
    expect(mocks.storageBucket.createSignedUrl).toHaveBeenCalledWith('task-1/documento.pdf', 60)
  })
  it('propaga la denegación de Storage en vez de usar una URL pública como alternativa', async () => {
    mocks.storageBucket.createSignedUrl.mockResolvedValue({ data: null, error: new Error('Sin acceso') })
    await expect(signTaskAttachment('https://project.example/task-attachments/legacy.pdf')).rejects.toThrow('Sin acceso')
  })
  it('agrupa solo metadatos de imágenes con y sin derivada, sin firmar', async () => {
    const result = await fetchTaskImagePreviews(['task-1', 'task-2'])

    expect(mocks.supabase.from).toHaveBeenCalledWith('task_attachments')
    expect(mocks.query.select).toHaveBeenCalledWith('id, task_id, file_name, file_url, task_attachment_thumbnails(attachment_id)')
    expect(mocks.query.in).toHaveBeenCalledWith('task_id', ['task-1', 'task-2'])
    expect(mocks.query.ilike).toHaveBeenCalledWith('mime_type', 'image/%')
    expect(mocks.storageBucket.createSignedUrl).not.toHaveBeenCalled()
    expect(result).toEqual({
      'task-1': [{ id: 'image-1', fileName: 'imagen uno.png', fileUrl: 'https://project.example/storage/v1/object/public/task-attachments/imagen%20uno.png', hasThumbnail: true }],
      'task-2': [{ id: 'image-2', fileName: 'foto.jpg', fileUrl: 'https://project.example/storage/v1/object/public/task-attachments/foto.jpg', hasThumbnail: false }],
    })
  })

  it('usa marcadores si la migración todavía no es visible para PostgREST', async () => {
    mocks.query.range
      .mockResolvedValueOnce({ data: null, error: { code: 'PGRST200' } })
      .mockResolvedValueOnce({ data: [{ id: 'legacy', task_id: 'task-1', file_name: 'legacy.png', file_url: 'https://project.example/task-attachments/legacy.png' }], error: null })
    const result = await fetchTaskImagePreviews(['task-1'])
    expect(result['task-1']).toEqual([expect.objectContaining({ id: 'legacy', hasThumbnail: false })])
    expect(mocks.query.select).toHaveBeenLastCalledWith('id, task_id, file_name, file_url')
    expect(mocks.storageBucket.createSignedUrl).not.toHaveBeenCalled()
  })

  it('no realiza consultas si no hay tareas', async () => {
    await expect(fetchTaskImagePreviews([])).resolves.toEqual({})
    expect(mocks.supabase.from).not.toHaveBeenCalled()
    expect(mocks.storageBucket.createSignedUrl).not.toHaveBeenCalled()
  })

  it('no repite la lista del Kanban ni del detalle cada 45 s', async () => {
    const client = new QueryClient()
    const wrapper = createWrapper(client)
    mocks.query.order.mockResolvedValueOnce({ data: [], error: null })
    const hooks = renderHook(() => ({
      detail: useAttachments('task-1'),
      board: useTaskImagePreviews(['task-1', 'task-2']),
    }), { wrapper })
    await waitFor(() => expect(hooks.result.current.detail.isSuccess && hooks.result.current.board.isSuccess).toBe(true))
    vi.useFakeTimers()
    try {
      await act(() => vi.advanceTimersByTimeAsync(180_000))
      expect(mocks.query.range).toHaveBeenCalledOnce()
      expect(mocks.query.eq).toHaveBeenCalledOnce()
      expect(mocks.storageBucket.createSignedUrl).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
      hooks.unmount()
      client.clear()
    }
  })
})

describe('useUploadAttachment', () => {
  it('guarda la miniatura nueva ligada al ID real del adjunto, sin subir una segunda copia a Storage', async () => {
    const insertThumbnail = vi.fn().mockResolvedValue({ error: null })
    mocks.supabase.from.mockImplementation((table: string) => table === 'task_attachment_thumbnails' ? { insert: insertThumbnail } : mocks.query)
    mocks.createTaskThumbnail.mockResolvedValueOnce('encoded-thumbnail')
    const file = new File(['original'], 'foto.jpg', { type: 'image/jpeg' })
    const client = new QueryClient()
    const hook = renderHook(useUploadAttachment, { wrapper: createWrapper(client) })
    await act(async () => {
      await hook.result.current.mutateAsync({ taskId: 'task-1', uploadedBy: 'actor', file })
    })
    expect(mocks.storageBucket.upload).toHaveBeenCalledTimes(1)
    expect(mocks.query.insert).toHaveBeenCalledWith(expect.objectContaining({ task_id: 'task-1', uploaded_by: 'actor', file_name: file.name }))
    expect(mocks.createTaskThumbnail).toHaveBeenCalledExactlyOnceWith(file)
    expect(insertThumbnail).toHaveBeenCalledExactlyOnceWith({ attachment_id: 'stored', webp_base64: 'encoded-thumbnail' })
    hook.unmount()
    client.clear()
  })

  it('envía el File original intacto y conserva el adjunto si falla la miniatura', async () => {
    const insertThumbnail = vi.fn().mockRejectedValue(new Error('Sin conexión'))
    mocks.supabase.from.mockImplementation((table: string) => table === 'task_attachment_thumbnails' ? { insert: insertThumbnail } : mocks.query)
    mocks.createTaskThumbnail.mockResolvedValueOnce('encoded-thumbnail')
    const file = new File(['original bytes'], 'imagen.png', { type: 'image/png' })
    const client = new QueryClient()
    const hook = renderHook(useUploadAttachment, { wrapper: createWrapper(client) })
    await act(async () => {
      await expect(hook.result.current.mutateAsync({ taskId: 'task-1', uploadedBy: 'actor', file })).resolves.toEqual({ id: 'stored' })
    })
    expect(mocks.storageBucket.upload.mock.calls[0][1]).toBe(file)
    expect(mocks.query.insert).toHaveBeenCalledWith(expect.objectContaining({ file_name: 'imagen.png', file_size: file.size, mime_type: 'image/png' }))
    expect(insertThumbnail).toHaveBeenCalledWith({ attachment_id: 'stored', webp_base64: 'encoded-thumbnail' })
    client.clear()
  })
})
