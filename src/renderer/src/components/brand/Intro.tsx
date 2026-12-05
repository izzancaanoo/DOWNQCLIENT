import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { Crest } from './Crest'
import { Ambient } from '../fx/Ambient'

const RINGS = [
  { size: 260, dash: '2 10', duration: 14, dir: 1, color: 'rgb(226 182 92 / 0.55)' },
  { size: 340, dash: '40 14 4 14', duration: 22, dir: -1, color: 'rgb(95 212 230 / 0.45)' },
  { size: 440, dash: '1 6', duration: 30, dir: 1, color: 'rgb(226 182 92 / 0.3)' }
]

const TITLE = 'DOWNQ'
const DURATION_MS = 3200

/** Intro: anillos girando, escudo que aparece y título que se revela. Clic para saltar. */
export function Intro({ onDone }: { onDone: () => void }): React.JSX.Element {
  useEffect(() => {
    const t = setTimeout(onDone, DURATION_MS)
    return () => clearTimeout(t)
  }, [onDone])

  return (
    <motion.div
      className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center overflow-hidden bg-ink"
      onClick={onDone}
      exit={{ opacity: 0, scale: 1.04, filter: 'blur(6px)' }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.2, delay: 0.3 }}
      >
        <Ambient particles={6} />
      </motion.div>

      {RINGS.map((r, i) => (
        <motion.svg
          key={i}
          className="absolute"
          width={r.size}
          height={r.size}
          viewBox="0 0 100 100"
          initial={{ opacity: 0, scale: 0.6, rotate: 0 }}
          animate={{ opacity: 1, scale: 1, rotate: 360 * r.dir }}
          transition={{
            opacity: { duration: 0.8, delay: 0.1 + i * 0.15 },
            scale: { duration: 1.1, delay: 0.1 + i * 0.15, ease: [0.22, 1, 0.36, 1] },
            rotate: { duration: r.duration, repeat: Infinity, ease: 'linear' }
          }}
        >
          <circle
            cx="50"
            cy="50"
            r="49"
            fill="none"
            stroke={r.color}
            strokeWidth="0.6"
            strokeDasharray={r.dash}
          />
        </motion.svg>
      ))}

      {/* Destello */}
      <motion.div
        className="absolute h-[520px] w-[520px] rounded-full"
        style={{ background: 'radial-gradient(circle, rgb(226 182 92 / 0.35), transparent 60%)' }}
        initial={{ opacity: 0, scale: 0.3 }}
        animate={{ opacity: [0, 1, 0.45], scale: [0.3, 1.1, 1] }}
        transition={{ duration: 1.4, delay: 0.5, times: [0, 0.4, 1] }}
      />

      <div className="relative flex flex-col items-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.4, y: 10, filter: 'blur(10px)' }}
          animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.9, delay: 0.45, ease: [0.34, 1.56, 0.64, 1] }}
          style={{ filter: 'drop-shadow(0 0 24px rgb(226 182 92 / 0.45))' }}
        >
          <Crest size={150} />
        </motion.div>

        <div className="mt-6 flex overflow-hidden font-display text-6xl font-bold tracking-[0.18em]">
          {TITLE.split('').map((ch, i) => (
            <motion.span
              key={i}
              className="text-gold-gradient"
              initial={{ y: '110%', opacity: 0 }}
              animate={{ y: '0%', opacity: 1 }}
              transition={{ duration: 0.6, delay: 1.05 + i * 0.08, ease: [0.22, 1, 0.36, 1] }}
            >
              {ch}
            </motion.span>
          ))}
        </div>

        <motion.div
          className="mt-1 font-ui text-sm tracking-[0.6em] text-arc"
          initial={{ opacity: 0, letterSpacing: '1.2em' }}
          animate={{ opacity: 1, letterSpacing: '0.6em' }}
          transition={{ duration: 0.9, delay: 1.6 }}
        >
          CLIENT
        </motion.div>

        <motion.div
          className="mt-8 font-ui text-xs tracking-[0.35em] text-muted"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 2.0 }}
        >
          SUBE <span className="text-gold">◆</span> RESISTE <span className="text-gold">◆</span>{' '}
          CORONA LA ESCALERA
        </motion.div>
      </div>
    </motion.div>
  )
}
