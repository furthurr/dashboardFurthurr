import { useEffect, useRef, useState } from 'react'
import { useAttachmentSignedUrl, useTaskThumbnail, type TaskImagePreview } from './attachmentsApi'

export function TaskImageTile({ image, onOpen }: { image: TaskImagePreview; onOpen: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const [nearViewport, setNearViewport] = useState(false)
  const [failed, setFailed] = useState(false)
  const thumbnail = useTaskThumbnail(image.hasThumbnail && nearViewport ? image.id : null)

  useEffect(() => {
    if (nearViewport || !image.hasThumbnail || !button.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      setNearViewport(true)
    }, { rootMargin: '160px' })
    observer.observe(button.current)
    return () => observer.disconnect()
  }, [image.hasThumbnail, nearViewport])

  return (
    <button
      ref={button}
      type="button"
      onClick={(event) => { event.stopPropagation(); onOpen() }}
      aria-label={`Ver imagen completa: ${image.fileName}`}
      title={`Ver imagen completa: ${image.fileName}`}
      className="h-24 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-border)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
    >
      {thumbnail.data && !failed
        ? <img src={thumbnail.data} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} className="h-full w-full object-cover" />
        : <span className="block min-w-0 px-2 text-xs text-[var(--color-text-muted)]">
          <span className="block truncate">{image.fileName}</span>
          <span className="mt-1 block text-[var(--color-link)]">Ver imagen completa</span>
        </span>}
    </button>
  )
}

export function FullTaskImage({ image }: { image: TaskImagePreview }) {
  const signed = useAttachmentSignedUrl(image.fileUrl)
  const [failed, setFailed] = useState(false)

  if (signed.isFetching) return <p role="status" className="p-4">Cargando imagen…</p>

  if (signed.isError || failed || !signed.data) {
    return <div className="space-y-2 p-4 text-center">
      <p role="alert">No se pudo cargar la imagen completa.</p>
      <button type="button" className="ui-button ui-button--secondary" onClick={() => {
        setFailed(false)
        void signed.refetch()
      }}>Reintentar</button>
    </div>
  }

  return <img src={signed.data} alt={image.fileName} decoding="async" onError={() => setFailed(true)} className="max-h-[65dvh] max-w-full object-contain" />
}
