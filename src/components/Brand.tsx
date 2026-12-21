import { Play } from 'lucide-react'

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand" aria-label="Channel Match">
      <span className="brand-mark">
        <Play size={compact ? 15 : 18} fill="currentColor" strokeWidth={3} />
      </span>
      {!compact && (
        <span className="brand-name">
          Channel<span>Match</span>
        </span>
      )}
    </div>
  )
}
