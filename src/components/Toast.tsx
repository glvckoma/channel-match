import { X } from 'lucide-react'
import type { ToastMessage } from '../types/youtube'

export function Toast({ toast, onClose }: { toast: ToastMessage; onClose: () => void }) {
  return (
    <div className="toast" role="status">
      <span>{toast.message}</span>
      {toast.actionLabel && toast.onAction && (
        <button type="button" onClick={toast.onAction}>{toast.actionLabel}</button>
      )}
      <button type="button" className="toast-close" onClick={onClose} aria-label="Dismiss">
        <X size={15} />
      </button>
    </div>
  )
}
