import { AnimatePresence, motion } from 'framer-motion'
import { useToasts } from '@renderer/stores/toast'

const COLORS = {
  info: 'border-arc/40 text-fg',
  success: 'border-win/50 text-win',
  error: 'border-loss/60 text-loss'
}
const DOTS = { info: 'bg-arc', success: 'bg-win', error: 'bg-loss' }

export function Toasts(): React.JSX.Element {
  const { toasts, dismiss } = useToasts()
  return (
    <div className="pointer-events-none fixed bottom-6 right-6 z-[60] flex w-[340px] flex-col items-end gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            layout
            onClick={() => {
              t.onClick?.()
              dismiss(t.id)
            }}
            initial={{ opacity: 0, x: 60, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className={`shine glass pointer-events-auto flex max-w-full items-start gap-3 rounded-xl border px-4 py-3 text-left font-ui text-sm shadow-2xl ${COLORS[t.kind]}`}
          >
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOTS[t.kind]}`} />
            <span className="line-clamp-2">{t.text}</span>
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  )
}
