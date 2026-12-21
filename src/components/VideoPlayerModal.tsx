import { ExternalLink, X } from 'lucide-react'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { openExternal } from '../lib/browser'
import type { VideoPreview } from '../types/youtube'

interface VideoPlayerModalProps {
  video: VideoPreview
  onClose: () => void
}

const playerIdentity = 'https://alaklipbgkpfihidbcnoknhijjloacek.chromiumapp.org'

export function VideoPlayerModal({ video, onClose }: VideoPlayerModalProps) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  return createPortal(
    <div className="video-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="video-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Playing ${video.title}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="video-modal-header">
          <h2>{video.title}</h2>
          <div>
            <button type="button" className="video-modal-external" onClick={() => openExternal(video.url)}>
              <ExternalLink size={16} />
              <span>Open on YouTube</span>
            </button>
            <button type="button" className="video-modal-close" onClick={onClose} aria-label="Close video">
              <X size={20} />
            </button>
          </div>
        </header>
        <div className="video-frame-wrap">
          <iframe
            src={`https://www.youtube.com/embed/${encodeURIComponent(video.id)}?autoplay=1&rel=0&origin=${encodeURIComponent(playerIdentity)}&widget_referrer=${encodeURIComponent(playerIdentity)}`}
            title={video.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      </section>
    </div>,
    document.body,
  )
}
