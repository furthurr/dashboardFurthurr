import { useCallback, useEffect, useRef, useState } from 'react'
import { isTaskImageCandidate } from './taskImageInput'
import { optimizeTaskImage } from './optimizeTaskImage'

export type TaskFileStatus = 'plain' | 'processing' | 'ready' | 'unavailable'

export interface TaskFileItem {
  id: string
  original: File
  status: TaskFileStatus
  optimized: File | null
  preserveOriginal: boolean
}

const maxConcurrent = 2

/**
 * Owns the files selected for a task. Image candidates are optimized in the
 * background; if they are not ready when the user submits, their original
 * bytes are used. Plain files are never processed.
 */
export function useTaskFileQueue() {
  const [items, setItems] = useState<TaskFileItem[]>([])
  const controllers = useRef(new Map<string, AbortController>())
  const counter = useRef(0)

  useEffect(() => {
    const available = maxConcurrent - controllers.current.size
    if (available <= 0) return
    for (const item of items.filter((entry) => entry.status === 'processing' && !controllers.current.has(entry.id)).slice(0, available)) {
      const controller = new AbortController()
      controllers.current.set(item.id, controller)
      void optimizeTaskImage(item.original, controller.signal).then((optimized) => {
        controllers.current.delete(item.id)
        setItems((current) => current.map((entry) => entry.id === item.id
          ? { ...entry, status: optimized ? 'ready' : 'unavailable', optimized }
          : entry))
      })
    }
  }, [items])

  useEffect(() => () => {
    for (const controller of controllers.current.values()) controller.abort()
    controllers.current.clear()
  }, [])

  const addFiles = useCallback((files: File[]) => {
    if (files.length === 0) return
    setItems((current) => [...current, ...files.map((original) => ({
      id: `file-${++counter.current}`,
      original,
      status: isTaskImageCandidate(original) ? 'processing' : 'plain' as TaskFileStatus,
      optimized: null,
      preserveOriginal: false,
    }))])
  }, [])

  const removeFile = useCallback((id: string) => {
    controllers.current.get(id)?.abort()
    controllers.current.delete(id)
    setItems((current) => current.filter((item) => item.id !== id))
  }, [])

  const setPreserveOriginal = useCallback((id: string, preserveOriginal: boolean) => {
    setItems((current) => current.map((item) => item.id === id ? { ...item, preserveOriginal } : item))
  }, [])

  const files = items.map((item) => !item.preserveOriginal && item.optimized ? item.optimized : item.original)

  return { items, files, addFiles, removeFile, setPreserveOriginal }
}
