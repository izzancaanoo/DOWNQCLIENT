import { useState, type MouseEvent } from 'react'
import { AnimatePresence, motion, type HTMLMotionProps } from 'framer-motion'
import { sfx } from '@renderer/lib/sfx'

type Variant = 'gold' | 'ghost' | 'danger' | 'arc' | 'hextech'

const STYLES: Record<Variant, string> = {
  gold: 'border-gold text-[#1a1205] bg-[linear-gradient(180deg,#f3d48e,#e2b65c_50%,#b88d3c)] shadow-[0_0_0_1px_rgb(255_226_163/0.25)_inset,0_8px_28px_-8px_rgb(226_182_92/0.7)]',
  ghost: 'border-gold/45 text-gold-hi bg-gold/[0.04] hover:bg-gold/[0.1] hover:border-gold/80',
  danger:
    'border-loss text-[#1a0508] bg-[linear-gradient(180deg,#ff97a1,#ff5d6c_55%,#b83442)] shadow-[0_8px_28px_-8px_rgb(255_93_108/0.7)]',
  arc: 'border-arc/50 text-arc bg-arc/[0.06] hover:bg-arc/[0.14] hover:border-arc',
  hextech:
    'hex-border border-transparent text-gold-hi bg-[linear-gradient(180deg,#16233d,#0b1222)] shadow-[0_0_30px_-6px_rgb(95_212_230/0.5)] hover:shadow-[0_0_42px_-4px_rgb(95_212_230/0.7)]'
}

const SIZES = {
  sm: 'px-3.5 py-1.5 text-[11px]',
  md: 'px-5 py-2.5 text-xs',
  lg: 'px-10 py-3.5 text-sm',
  xl: 'px-14 py-4 text-base'
}

interface ButtonProps extends HTMLMotionProps<'button'> {
  variant?: Variant
  size?: keyof typeof SIZES
  silent?: boolean
}

/** Botón píldora con onda al pulsar, brillo al pasar y sonido. */
export function Button({
  variant = 'gold',
  size = 'md',
  className = '',
  disabled,
  silent,
  onClick,
  children,
  ...rest
}: ButtonProps): React.JSX.Element {
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([])

  const handle = (e: MouseEvent<HTMLButtonElement>): void => {
    const r = e.currentTarget.getBoundingClientRect()
    const id = Date.now() + Math.random()
    setRipples((list) => [...list, { id, x: e.clientX - r.left, y: e.clientY - r.top }])
    setTimeout(() => setRipples((list) => list.filter((x) => x.id !== id)), 650)
    if (!silent) sfx.click()
    onClick?.(e)
  }

  return (
    <motion.button
      whileHover={disabled ? undefined : { y: -2, scale: 1.03 }}
      whileTap={disabled ? undefined : { scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 500, damping: 28 }}
      disabled={disabled}
      onMouseEnter={() => !disabled && sfx.hover()}
      onClick={handle}
      className={`shine relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-full border font-ui font-bold uppercase tracking-[0.18em] transition-[background,border-color,box-shadow,opacity,filter] disabled:opacity-35 disabled:saturate-50 ${SIZES[size]} ${STYLES[variant]} ${className}`}
      {...rest}
    >
      <AnimatePresence>
        {ripples.map((r) => (
          <motion.span
            key={r.id}
            className="pointer-events-none absolute rounded-full bg-white/40"
            style={{ left: r.x, top: r.y, width: 12, height: 12, marginLeft: -6, marginTop: -6 }}
            initial={{ scale: 0, opacity: 0.6 }}
            animate={{ scale: 28, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.65, ease: 'easeOut' }}
          />
        ))}
      </AnimatePresence>
      <span className="relative z-[3] inline-flex items-center gap-2">
        {children as React.ReactNode}
      </span>
    </motion.button>
  )
}
