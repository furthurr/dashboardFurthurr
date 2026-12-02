import { useId, useRef, useState } from 'react'
import { Dialog } from '@/shared/ui/Dialog'
import { type TaskStatus, type TaskPriority } from '@/types'
import { BOARD_COLUMNS } from './constants'
import { PRIORITY_COLORS } from './constants'
import { AssigneePicker, type AssigneeOptions } from './AssigneePicker'
import { getClipboardImages } from './clipboardImages'
import { maxAttachmentBytes } from './taskImageInput'
import { useTaskFileQueue } from './useTaskFileQueue'

function formatFileSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

interface CreateTaskModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (data: {
    title: string
    description?: string
    status: TaskStatus
    priority: TaskPriority
    files: File[]
    assigneeIds: string[]
  }) => void
  isLoading: boolean
  errorMessage?: string | null
  assigneeOptions?: AssigneeOptions
  initialAssigneeIds?: string[]
}

export function CreateTaskModal({ isOpen, onClose, onSubmit, isLoading, errorMessage, assigneeOptions, initialAssigneeIds = [] }: CreateTaskModalProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<TaskStatus>('backlog')
  const [priority, setPriority] = useState<TaskPriority>('normal')
  const fileQueue = useTaskFileQueue()
  const [assigneeIds, setAssigneeIds] = useState<string[]>(() => [...initialAssigneeIds])
  const [fileError, setFileError] = useState<string | null>(null)
  const formId = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)

  if (!isOpen) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (isLoading || !title.trim()) return
    onSubmit({ title: title.trim(), description: description.trim() || undefined, status, priority, files: fileQueue.files, assigneeIds })
  }

  const addFiles = (selectedFiles: File[]) => {
    if (selectedFiles.length === 0) return

    const validFiles = selectedFiles.filter((file) => file.size <= maxAttachmentBytes)
    const oversizedFiles = selectedFiles.filter((file) => file.size > maxAttachmentBytes)

    if (validFiles.length > 0) fileQueue.addFiles(validFiles)
    setFileError(oversizedFiles.length > 0
      ? `No se añadieron archivos superiores a 5 MB: ${oversizedFiles.map((file) => file.name).join(', ')}.`
      : null)
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    addFiles(Array.from(event.currentTarget.files ?? []))
    // Permite volver a elegir el mismo archivo si se quitó de la lista.
    event.currentTarget.value = ''
  }

  const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    if (isLoading) return
    const images = getClipboardImages(event.clipboardData)
    if (images.length === 0) return

    event.preventDefault()
    addFiles(images)
  }

  return (
    <Dialog title="Nueva tarea" onClose={onClose} busy={isLoading} className="max-w-lg" onPaste={handlePaste}>
      <form id={formId} onSubmit={handleSubmit} className="dialog-body space-y-4">
        {errorMessage && (
          <div role="alert" className="ui-feedback ui-feedback--error">
            <p>{errorMessage}</p>
          </div>
        )}
        <div className="space-y-2">
          <label htmlFor={`${formId}-title`} className="ui-label">
            Título *
          </label>
          <input
            id={`${formId}-title`}
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            disabled={isLoading}
            className="ui-field"
            placeholder="Título de la tarea"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor={`${formId}-description`} className="ui-label">
            Descripción
          </label>
          <textarea
            id={`${formId}-description`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            disabled={isLoading}
            className="ui-field resize-none"
            placeholder="Descripción opcional"
          />
        </div>

        <AssigneePicker {...assigneeOptions} value={assigneeIds} onChange={setAssigneeIds} disabled={isLoading} />

        <div className="space-y-3">
          <p id={`${formId}-files-hint`} className="ui-label">Archivos adjuntos · máximo 5 MB por archivo</p>
          <p className="text-sm text-[var(--color-text-muted)]">También puedes pegar imágenes con Ctrl+V / ⌘+V.</p>
          <input
            ref={fileInputRef}
            id={`${formId}-files`}
            type="file"
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            disabled={isLoading}
            onChange={handleFileChange}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="ui-button ui-button--secondary"
              aria-describedby={`${formId}-files-hint`}
              disabled={isLoading}
              onClick={() => fileInputRef.current?.click()}
            >
              Seleccionar archivos
            </button>
            {fileQueue.items.length === 0 && <span className="text-sm text-[var(--color-text-muted)]">Ningún archivo seleccionado</span>}
          </div>
          {fileError && <p id={`${formId}-files-error`} role="alert" className="ui-feedback ui-feedback--error">{fileError}</p>}
          {fileQueue.items.length > 0 && (
            <ul aria-label="Archivos seleccionados para adjuntar" className="space-y-2">
              {fileQueue.items.map((item) => {
                const saving = item.optimized && item.original.size > 0
                  ? Math.round((1 - item.optimized.size / item.original.size) * 100)
                  : 0
                return <li key={item.id} className="ui-list-card flex flex-wrap items-center gap-3 p-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="break-all text-sm text-[var(--color-text)]">{item.original.name}</p>
                    <p className="text-xs text-[var(--color-text-muted)]" aria-live="polite">
                      {item.status === 'processing'
                        ? `Optimizando imagen… (original: ${formatFileSize(item.original.size)})`
                        : item.status === 'ready'
                          ? item.preserveOriginal
                            ? `Original: ${formatFileSize(item.original.size)}.`
                            : `Optimizada: ${formatFileSize(item.optimized!.size)} (${saving}% menos que ${formatFileSize(item.original.size)}).`
                          : item.status === 'unavailable'
                            ? `Original: ${formatFileSize(item.original.size)} · No se pudo reducir de forma segura.`
                            : formatFileSize(item.original.size)}
                    </p>
                  </div>
                  {item.status === 'ready' && (
                    <button
                      type="button"
                      className="ui-button ui-button--secondary ui-button--sm"
                      aria-pressed={item.preserveOriginal}
                      disabled={isLoading}
                      onClick={() => fileQueue.setPreserveOriginal(item.id, !item.preserveOriginal)}
                    >
                      {item.preserveOriginal ? `Usar optimizada (${formatFileSize(item.optimized?.size ?? item.original.size)})` : 'Conservar original'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="ui-button ui-button--danger ui-button--sm"
                    aria-label={`Quitar ${item.original.name}`}
                    disabled={isLoading}
                    onClick={() => {
                      fileQueue.removeFile(item.id)
                      setFileError(null)
                    }}
                  >
                    Quitar
                  </button>
                </li>
              })}
            </ul>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <label htmlFor={`${formId}-status`} className="ui-label">
              Estado
            </label>
            <select
              id={`${formId}-status`}
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              disabled={isLoading}
              className="ui-field"
            >
              {BOARD_COLUMNS.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor={`${formId}-priority`} className="ui-label">
              Prioridad
            </label>
            <select
              id={`${formId}-priority`}
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              disabled={isLoading}
              className="ui-field"
            >
              {Object.entries(PRIORITY_COLORS).map(([key]) => (
                <option key={key} value={key}>
                  {key.charAt(0).toUpperCase() + key.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </form>
      <footer className="dialog-footer">
        <button
          type="button"
          form={formId}
          disabled={isLoading}
          onClick={() => { if (!isLoading) onClose() }}
          className="ui-button ui-button--secondary"
        >
          Cancelar
        </button>
        <button
          type="submit"
          form={formId}
          disabled={isLoading || !title.trim()}
          className="ui-button ui-button--primary"
        >
          {isLoading ? 'Creando tarea y adjuntos…' : 'Crear Tarea'}
        </button>
      </footer>
    </Dialog>
  )
}
