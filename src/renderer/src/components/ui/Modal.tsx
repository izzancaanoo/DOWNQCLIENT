import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'

/** Ventana modal en un portal (evita contenedores con transform/backdrop-filter). Usar dentro de AnimatePresence. */
export function Modal({
  children,
  onClose,
  className = ''
}: {
  children: ReactNode
  onClose: () => void
  className?: string
}): React.JSX.Element {
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  return createPortal(
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        className={`relative overflow-hidden rounded-dq border border-line bg-ink-2 shadow-2xl ${className}`}
        initial={{ scale: 0.92, y: 24, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.96, y: 10, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
      >
        {children}
      </motion.div>
    </motion.div>,
    document.body
  )
}
