import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'

const MARGIN = 8
const GAP = 10

/**
 * Menú flotante pegado a un elemento (`anchor`). Se dibuja fuera de la pantalla actual (portal)
 * y se recoloca para que quepa siempre entera en la ventana: si a la izquierda no hay sitio se
 * corre a la derecha, y si arriba no cabe se abre por debajo. Así nada queda tapado por la
 * barra lateral ni cortado por los bordes, sea cual sea el tamaño de ventana.
 */
export function Popover({
  anchor,
  onClose,
  children,
  className = ''
}: {
  anchor: RefObject<HTMLElement | null>
  onClose: () => void
  children: ReactNode
  className?: string
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; below: boolean } | null>(null)

  useLayoutEffect(() => {
    const place = (): void => {
      const a = anchor.current?.getBoundingClientRect()
      const el = ref.current
      if (!a || !el) return
      const w = el.offsetWidth
      const h = el.offsetHeight
      // Dentro de la zona de contenido (sin tapar la barra lateral ni la de título) si cabe.
      const area = anchor.current?.closest('main')?.getBoundingClientRect()
      const minX = (area?.left ?? 0) + MARGIN
      const maxX = (area?.right ?? window.innerWidth) - MARGIN
      const minY = (area?.top ?? 0) + MARGIN
      const maxY = (area?.bottom ?? window.innerHeight) - MARGIN
      const left = Math.min(Math.max(minX, a.left + a.width / 2 - w / 2), Math.max(minX, maxX - w))
      const above = a.top - GAP - h
      const below = above < minY && a.bottom + GAP + h <= maxY
      setPos({ left, top: below ? a.bottom + GAP : Math.max(minY, above), below })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [anchor])

  useEffect(() => {
    const down = (e: MouseEvent): void => {
      const t = e.target as Node
      // El clic en el propio botón lo gestiona él (abre/cierra); si no, se cerraría y reabriría.
      if (ref.current?.contains(t) || anchor.current?.contains(t)) return
      onClose()
    }
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('mousedown', down)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('mousedown', down)
      window.removeEventListener('keydown', key)
    }
  }, [anchor, onClose])

  return createPortal(
    <motion.div
      ref={ref}
      className={`fixed z-[80] ${className}`}
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
      initial={{ opacity: 0, y: pos?.below ? -8 : 8, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.96 }}
      transition={{ duration: 0.16 }}
    >
      {children}
    </motion.div>,
    document.body
  )
}
