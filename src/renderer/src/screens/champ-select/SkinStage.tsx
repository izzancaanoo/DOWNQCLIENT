import { AnimatePresence, motion } from 'framer-motion'

/** El splash art del aspecto, con un fundido al cambiar de uno a otro. */
export function SkinStage({
  splash,
  locked
}: {
  splash: string
  /** no lo tienes: se ve en gris */
  locked: boolean
}): React.JSX.Element {
  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl bg-ink">
      <AnimatePresence initial={false}>
        <motion.img
          key={splash}
          src={splash}
          alt=""
          draggable={false}
          className={`absolute inset-0 h-full w-full object-cover object-[50%_20%] ${locked ? 'grayscale' : ''}`}
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
        />
      </AnimatePresence>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-ink/70 to-transparent" />
    </div>
  )
}
