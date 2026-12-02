import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { getStorageObjectPath } from '@/lib/storage'
import { type TaskAttachment } from '@/types'
import { createTaskThumbnail, thumbnailDataUrl } from './taskThumbnail'

export interface TaskImagePreview {
  id: string
  fileName: string
  fileUrl: string
  hasThumbnail: boolean
}

export async function fetchAttachments(taskId: string): Promise<TaskAttachment[]> {
  const { data, error } = await supabase
    .from('task_attachments')
    .select('*')
    .eq('task_id', taskId)
    .order('created_at', { ascending: true })

  if (error) throw error
  return (data || []) as TaskAttachment[]
}

export async function signTaskAttachment(fileUrl: string): Promise<string> {
  const path = getStorageObjectPath(fileUrl)
  if (!path) throw new Error('Ruta de adjunto no válida')
  const { data, error } = await supabase.storage.from('task-attachments').createSignedUrl(path, 60)
  if (error) throw error
  if (!data?.signedUrl) throw new Error('No se pudo abrir el adjunto')
  return data.signedUrl
}

export function useAttachmentSignedUrl(fileUrl: string) {
  return useQuery({
    queryKey: ['attachment-signed-url', fileUrl],
    queryFn: () => signTaskAttachment(fileUrl),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
  })
}

export function useAttachments(taskId: string | null) {
  return useQuery({
    queryKey: ['attachments', taskId],
    queryFn: () => (taskId ? fetchAttachments(taskId) : Promise.resolve([])),
    enabled: !!taskId,
    staleTime: 60_000,
  })
}

export async function renameAttachment(attachmentId: string, fileName: string): Promise<void> {
  const normalizedName = fileName.trim()
  if (!normalizedName) throw new Error('El nombre del adjunto no puede estar vacío')

  const { data, error } = await supabase
    .from('task_attachments')
    .update({ file_name: normalizedName })
    .eq('id', attachmentId)
    .select('id')
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Adjunto no disponible o sin permisos')
}

export async function deleteAttachment(attachmentId: string, fileUrl: string): Promise<void> {
  const fileName = getStorageObjectPath(fileUrl)
  if (fileName) {
    const { error } = await supabase.storage.from('task-attachments').remove([fileName])
    if (error) throw error
  }

  const { data, error } = await supabase
    .from('task_attachments')
    .delete()
    .eq('id', attachmentId)
    .select('id')
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Adjunto no disponible o sin permisos')
}

export async function fetchTaskImagePreviews(taskIds: string[]): Promise<Record<string, TaskImagePreview[]>> {
  type ImageRow = {
    id: string
    task_id: string
    file_name: string
    file_url: string
    task_attachment_thumbnails?: { attachment_id: string } | { attachment_id: string }[] | null
  }
  const pageSize = 200
  let includeThumbnail = true

  const previewsByTask: Record<string, TaskImagePreview[]> = {}
  for (let batch = 0; batch < taskIds.length; batch += 100) {
    const ids = taskIds.slice(batch, batch + 100)
    for (let offset = 0; ; offset += pageSize) {
      const load = (withThumbnail: boolean) => {
        const table = supabase.from('task_attachments')
        return (withThumbnail
          ? table.select('id, task_id, file_name, file_url, task_attachment_thumbnails(attachment_id)')
          : table.select('id, task_id, file_name, file_url'))
          .in('task_id', ids)
          .ilike('mime_type', 'image/%')
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .range(offset, offset + pageSize - 1)
      }
      let result = await load(includeThumbnail)
      if (includeThumbnail && result.error?.code === 'PGRST200') {
        // Allow a staggered SPA/SQL rollout: markers still open the original on demand.
        includeThumbnail = false
        result = await load(false)
      }
      if (result.error) throw result.error
      const rows = (result.data ?? []) as ImageRow[]
      for (const row of rows) {
        if (!getStorageObjectPath(row.file_url)) continue
        const thumbnail = row.task_attachment_thumbnails
        const previews = previewsByTask[row.task_id] ??= []
        previews.push({
          id: row.id, fileName: row.file_name, fileUrl: row.file_url,
          hasThumbnail: Array.isArray(thumbnail) ? thumbnail.length > 0 : Boolean(thumbnail),
        })
      }
      if (rows.length < pageSize) break
    }
  }
  return previewsByTask
}

export function useTaskImagePreviews(taskIds: string[]) {
  const normalizedTaskIds = [...new Set(taskIds)].sort()

  return useQuery({
    queryKey: ['task-image-previews', normalizedTaskIds],
    queryFn: () => fetchTaskImagePreviews(normalizedTaskIds),
    enabled: normalizedTaskIds.length > 0,
    staleTime: 60_000,
  })
}

export function useTaskThumbnail(attachmentId: string | null) {
  return useQuery({
    queryKey: ['task-thumbnail', attachmentId],
    queryFn: async () => {
      if (!attachmentId) return null
      const { data, error } = await supabase.from('task_attachment_thumbnails')
        .select('webp_base64').eq('attachment_id', attachmentId).maybeSingle()
      if (error) throw error
      return thumbnailDataUrl(data?.webp_base64)
    },
    enabled: attachmentId !== null,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}

export function useUploadAttachment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      taskId,
      uploadedBy,
      file,
    }: {
      taskId: string
      uploadedBy: string
      file: File
    }) => {
      const fileExt = file.name.split('.').pop()
      const fileName = `${taskId}/${crypto.randomUUID()}.${fileExt?.replace(/[^a-zA-Z0-9]/g, '') || 'bin'}`

      const { error: uploadError } = await supabase.storage
        .from('task-attachments')
        .upload(fileName, file, {
          cacheControl: '3600',
          upsert: false,
        })

      if (uploadError) throw uploadError

      const { data: urlData } = supabase.storage
        .from('task-attachments')
        .getPublicUrl(fileName)

      const { data, error } = await supabase
        .from('task_attachments')
        .insert({
          task_id: taskId,
          uploaded_by: uploadedBy,
          file_name: file.name,
          file_url: urlData.publicUrl,
          file_size: file.size,
          mime_type: file.type,
        })
        .select()
        .single()

      if (error) throw error

      const thumbnail = await createTaskThumbnail(file)
      if (thumbnail) {
        try {
          // The original is already committed; a missing derivative only changes its preview.
          await supabase.from('task_attachment_thumbnails').insert({ attachment_id: data.id, webp_base64: thumbnail })
        } catch {
          // Offline or interrupted optional write: the original remains usable.
        }
      }
      return data
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['attachments', variables.taskId] })
      queryClient.invalidateQueries({ queryKey: ['task-image-previews'] })
    },
  })
}

export function useRenameAttachment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ attachmentId, fileName }: { attachmentId: string; fileName: string }) =>
      renameAttachment(attachmentId, fileName),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attachments'] })
      queryClient.invalidateQueries({ queryKey: ['task-image-previews'] })
    },
  })
}

export function useDeleteAttachment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ attachmentId, fileUrl }: { attachmentId: string; fileUrl: string }) =>
      deleteAttachment(attachmentId, fileUrl),
    onSuccess: (_data, { attachmentId, fileUrl }) => {
      queryClient.removeQueries({ queryKey: ['task-thumbnail', attachmentId], exact: true })
      queryClient.removeQueries({ queryKey: ['attachment-signed-url', fileUrl], exact: true })
      queryClient.invalidateQueries({ queryKey: ['attachments'] })
      queryClient.invalidateQueries({ queryKey: ['task-image-previews'] })
    },
  })
}
