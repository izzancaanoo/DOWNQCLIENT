import { useEffect } from 'react'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'framer-motion'
import { Particles } from './Particles'

interface Props {
  /** splash de fondo opcional (se difumina y hace Ken Burns) */
  image?: string
  imageOpacity?: number
  rays?: boolean
  particles?: number
  tint?: 'gold' | 'arc' | 'loss' | 'win'
}

const TINTS = {
  gold: ['rgb(226 182 92 / 0.45)', 'rgb(95 212 230 / 0.25)'],
  arc: ['rgb(95 212 230 / 0.4)', 'rgb(226 182 92 / 0.25)'],
  loss: ['rgb(255 93 108 / 0.35)', 'rgb(226 182 92 / 0.18)'],
  win: ['rgb(58 209 158 / 0.32)', 'rgb(226 182 92 / 0.3)']
}

/**
 * Fondo vivo de la app: auroras que se desplazan, rayos dorados, rejilla,
 * partículas y (opcional) el splash de un campeón con parallax según el ratón.
 */
export function Ambient({
  image,
  imageOpacity = 0.35,
  rays = true,
  particles = 4,
  tint = 'gold'
}: Props): React.JSX.Element {
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const sx = useSpring(mx, { stiffness: 40, damping: 20 })
  const sy = useSpring(my, { stiffness: 40, damping: 20 })
  const px = useTransform(sx, (v) => v * -18)
  const py = useTransform(sy, (v) => v * -12)

  useEffect(() => {
    const move = (e: MouseEvent): void => {
      mx.set(e.clientX / window.innerWidth - 0.5)
      my.set(e.clientY / window.innerHeight - 0.5)
    }
    window.addEventListener('mousemove', move)
    return () => window.removeEventListener('mousemove', move)
  }, [mx, my])

  const [a, b] = TINTS[tint]
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-ink" aria-hidden>
      <AnimatePresence>
        {image && (
          <motion.div
            key={image}
            className="absolute -inset-8"
            style={{ x: px, y: py }}
            initial={{ opacity: 0 }}
            animate={{ opacity: imageOpacity }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2 }}
          >
            <img
              src={image}
              alt=""
              className="kenburns h-full w-full object-cover object-[50%_20%]"
            />
          </motion.div>
        )}
      </AnimatePresence>
      <div
        className="dq-aurora"
        style={{
          width: '55vw',
          height: '55vw',
          left: '-10vw',
          top: '-25vw',
          background: `radial-gradient(closest-side, ${a} 40%, transparent 100%)`,
          animation: 'dq-aurora-a 22s ease-in-out infinite'
        }}
      />
      <div
        className="dq-aurora"
        style={{
          width: '45vw',
          height: '45vw',
          right: '-12vw',
          bottom: '-20vw',
          background: `radial-gradient(closest-side, ${b} 40%, transparent 100%)`,
          animation: 'dq-aurora-b 26s ease-in-out infinite'
        }}
      />
      {rays && <div className="dq-rays" style={{ top: '-5%', opacity: image ? 0.5 : 1 }} />}
      <div className="dq-grid" style={{ opacity: 0.6 }} />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgb(7_10_18/0.85)_100%)]" />
      {particles > 0 && <Particles density={particles} />}
    </div>
  )
}
