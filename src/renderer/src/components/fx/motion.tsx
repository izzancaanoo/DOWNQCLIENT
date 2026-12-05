import { useEffect, useRef, type ReactNode } from 'react'
import {
  animate,
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform
} from 'framer-motion'
import { sfx } from '@renderer/lib/sfx'
import { EASE } from './variants'

/** Número que cuenta hasta su valor al aparecer en pantalla. */
export function AnimatedNumber({
  value,
  decimals = 0,
  duration = 1.2,
  suffix = '',
  className
}: {
  value: number
  decimals?: number
  duration?: number
  suffix?: string
  className?: string
}): React.JSX.Element {
  const ref = useRef<HTMLSpanElement>(null)
  const from = useRef(0)
  const inView = useInView(ref, { once: true })
  useEffect(() => {
    if (!inView || !ref.current) return
    const controls = animate(from.current, value, {
      duration,
      ease: EASE,
      onUpdate: (v) => {
        if (ref.current)
          ref.current.textContent =
            v.toLocaleString('es-ES', {
              maximumFractionDigits: decimals,
              minimumFractionDigits: decimals
            }) + suffix
      }
    })
    from.current = value
    return () => controls.stop()
  }, [value, inView, decimals, duration, suffix])
  return (
    <span ref={ref} className={className}>
      0{suffix}
    </span>
  )
}

/** Tarjeta con inclinación 3D y reflejo que siguen al ratón. */
export function TiltCard({
  children,
  className = '',
  max = 10,
  onClick,
  glare = true
}: {
  children: ReactNode
  className?: string
  max?: number
  onClick?: () => void
  glare?: boolean
}): React.JSX.Element {
  const x = useMotionValue(0.5)
  const y = useMotionValue(0.5)
  const rx = useSpring(useTransform(y, [0, 1], [max, -max]), { stiffness: 220, damping: 18 })
  const ry = useSpring(useTransform(x, [0, 1], [-max, max]), { stiffness: 220, damping: 18 })
  const gx = useTransform(x, (v) => `${v * 100}%`)
  const gy = useTransform(y, (v) => `${v * 100}%`)
  const glareBg = useMotionTemplate`radial-gradient(circle at ${gx} ${gy}, rgb(255 236 190 / 0.22), transparent 55%)`

  return (
    <motion.div
      className={`relative [transform-style:preserve-3d] ${className}`}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900 }}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        x.set((e.clientX - r.left) / r.width)
        y.set((e.clientY - r.top) / r.height)
      }}
      onMouseEnter={() => sfx.hover()}
      onMouseLeave={() => {
        x.set(0.5)
        y.set(0.5)
      }}
      whileHover={{ scale: 1.025 }}
      whileTap={onClick ? { scale: 0.98 } : undefined}
      onClick={onClick}
    >
      {children}
      {glare && (
        <motion.div
          className="pointer-events-none absolute inset-0 z-10 rounded-[inherit]"
          style={{ background: glareBg }}
        />
      )}
    </motion.div>
  )
}

/** Título de página: antetítulo, letras que se revelan y línea dorada. */
export function PageHeader({
  eyebrow,
  title,
  children
}: {
  eyebrow: string
  title: string
  children?: ReactNode
}): React.JSX.Element {
  return (
    <div className="flex items-end justify-between gap-6">
      <div>
        <motion.div
          className="ui-label text-arc"
          initial={{ opacity: 0, x: -12, letterSpacing: '0.5em' }}
          animate={{ opacity: 1, x: 0, letterSpacing: '0.22em' }}
          transition={{ duration: 0.6, ease: EASE }}
        >
          {eyebrow}
        </motion.div>
        <h1 className="flex overflow-hidden font-display text-[40px] font-bold leading-tight tracking-wide">
          {title.split('').map((ch, i) => (
            <motion.span
              key={i}
              className="text-gold-gradient"
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: '0%', opacity: 1 }}
              transition={{ duration: 0.55, delay: 0.05 + i * 0.025, ease: EASE }}
            >
              {ch === ' ' ? ' ' : ch}
            </motion.span>
          ))}
        </h1>
        <motion.div
          className="mt-1 h-px w-48 origin-left bg-gradient-to-r from-gold via-gold/40 to-transparent"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.9, delay: 0.25, ease: EASE }}
        />
      </div>
      {children && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          {children}
        </motion.div>
      )}
    </div>
  )
}

/** Anillos concéntricos girando (cargas, búsqueda de partida). */
export function Rings({
  size = 120,
  active = true
}: {
  size?: number
  active?: boolean
}): React.JSX.Element {
  return (
    <div
      className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      style={{ width: size, height: size }}
    >
      {[0, 1, 2].map((i) => (
        <motion.svg
          key={i}
          viewBox="0 0 100 100"
          className="absolute inset-0"
          style={{ scale: 1 - i * 0.18 }}
          animate={active ? { rotate: i % 2 ? -360 : 360 } : {}}
          transition={{ duration: 6 + i * 3, repeat: Infinity, ease: 'linear' }}
        >
          <circle
            cx="50"
            cy="50"
            r="48"
            fill="none"
            stroke={i === 1 ? 'rgb(95 212 230 / 0.6)' : 'rgb(226 182 92 / 0.55)'}
            strokeWidth={i === 1 ? 1.2 : 0.8}
            strokeDasharray={i === 0 ? '2 6' : i === 1 ? '30 12 4 12' : '1 4'}
          />
        </motion.svg>
      ))}
    </div>
  )
}
