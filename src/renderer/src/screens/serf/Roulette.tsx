import { useEffect, useRef, useState } from 'react'
import { animate, motion, useMotionValue, useMotionValueEvent, useTransform } from 'framer-motion'
import type { SerfCastigo } from '@shared/types'
import { sfx } from '@renderer/lib/sfx'
import { SerfShell } from '@renderer/components/brand/SerfShell'

export interface Spin {
  /** cambia en cada tirada */
  key: string
  index: number
}

const SIZE = 340
const R = SIZE / 2
const COLORS = ['#13203a', '#1c2a45']

function arc(i: number, n: number, r: number): string {
  const a0 = ((i / n) * 360 - 90) * (Math.PI / 180)
  const a1 = (((i + 1) / n) * 360 - 90) * (Math.PI / 180)
  const large = 360 / n > 180 ? 1 : 0
  return `M ${R} ${R} L ${R + r * Math.cos(a0)} ${R + r * Math.sin(a0)} A ${r} ${r} 0 ${large} 1 ${R + r * Math.cos(a1)} ${R + r * Math.sin(a1)} Z`
}

/** Ruleta de castigos: gira despacio en reposo y, con `spin`, frena justo en ese castigo. */
export function Roulette({
  castigos,
  spin,
  onDone
}: {
  castigos: SerfCastigo[]
  spin: Spin | null
  onDone?: (index: number) => void
}): React.JSX.Element {
  const n = Math.max(1, castigos.length)
  const rot = useMotionValue(0)
  const [winner, setWinner] = useState<number | null>(null)
  const [spinning, setSpinning] = useState(false)
  const lastSeg = useRef(-1)
  const onDoneRef = useRef(onDone)
  useEffect(() => {
    onDoneRef.current = onDone
  }, [onDone])

  // Segmento bajo la aguja → clic (solo mientras gira de verdad).
  useMotionValueEvent(rot, 'change', (v) => {
    const seg = Math.floor((((-v % 360) + 360) % 360) / (360 / n))
    if (seg !== lastSeg.current) {
      lastSeg.current = seg
      if (spinning) sfx.tick()
    }
  })

  // Giro lento en reposo.
  useEffect(() => {
    if (spinning) return
    const c = animate(rot, rot.get() + 360, { duration: 90, ease: 'linear', repeat: Infinity })
    return () => c.stop()
  }, [spinning, rot])

  useEffect(() => {
    if (!spin) return
    const seg = 360 / n
    const jitter = (Math.random() - 0.5) * seg * 0.6
    const want = -((spin.index + 0.5) * seg + jitter)
    const now = rot.get()
    const base = now - ((((now - want) % 360) + 360) % 360)
    const target = base - 360 * 6
    let alive = true
    // El estado cambia dentro de una promesa (fuera del cuerpo del efecto).
    void Promise.resolve().then(() => {
      if (!alive) return
      setWinner(null)
      setSpinning(true)
    })
    const c = animate(rot, target, { duration: 5.2, ease: [0.12, 0.8, 0.18, 1] })
    void c.then(() => {
      if (!alive) return
      setSpinning(false)
      setWinner(spin.index)
      sfx.punish()
      onDoneRef.current?.(spin.index)
    })
    return () => {
      alive = false
      c.stop()
    }
  }, [spin, n, rot])

  const glow = useTransform(rot, (v) => `rotate(${-v * 0.5}deg)`)

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: SIZE + 40, height: SIZE + 40 }}
    >
      {/* Halo */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{
          transform: glow,
          background:
            'conic-gradient(from 0deg, rgb(226 182 92 / 0.0), rgb(226 182 92 / 0.35), rgb(95 212 230 / 0.0), rgb(95 212 230 / 0.35), rgb(226 182 92 / 0.0))',
          filter: 'blur(18px)'
        }}
        animate={{ opacity: spinning ? 1 : 0.45 }}
      />
      {/* Rueda */}
      <motion.svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        style={{ rotate: rot }}
        className="relative drop-shadow-[0_10px_40px_rgb(0_0_0/0.6)]"
      >
        <circle cx={R} cy={R} r={R - 1} fill="#0a0f1b" stroke="#e2b65c" strokeWidth="3" />
        {castigos.map((c, i) => {
          const mid = ((i + 0.5) / n) * 360
          const on = winner === i
          return (
            <g key={c.nombre}>
              <path
                d={arc(i, n, R - 8)}
                fill={on ? '#e2b65c' : COLORS[i % 2]}
                stroke="#e2b65c"
                strokeOpacity="0.45"
                strokeWidth="1.2"
                style={{ transition: 'fill 0.4s' }}
              />
              <g transform={`rotate(${mid} ${R} ${R})`}>
                <text
                  x={R}
                  y={24}
                  transform={`rotate(90 ${R} 24)`}
                  textAnchor="start"
                  dominantBaseline="middle"
                  className="font-ui"
                  fontSize="10.5"
                  fontWeight="700"
                  letterSpacing="0.04em"
                  fill={on ? '#1a1205' : '#e8dcc0'}
                >
                  {c.nombre.length > 17 ? c.nombre.slice(0, 16) + '…' : c.nombre}
                </text>
              </g>
            </g>
          )
        })}
        {/* Remaches */}
        {castigos.map((_, i) => {
          const a = ((i / n) * 360 - 90) * (Math.PI / 180)
          return (
            <circle
              key={i}
              cx={R + (R - 8) * Math.cos(a)}
              cy={R + (R - 8) * Math.sin(a)}
              r="3.2"
              fill="#ffe2a3"
            />
          )
        })}
        <circle cx={R} cy={R} r="46" fill="#070a12" stroke="#e2b65c" strokeWidth="3" />
      </motion.svg>

      {/* Centro fijo: la concha */}
      <motion.div
        className="pointer-events-none absolute"
        animate={spinning ? { scale: [1, 1.12, 1] } : { scale: 1 }}
        transition={{ duration: 0.5, repeat: spinning ? Infinity : 0 }}
      >
        <SerfShell size={66} />
      </motion.div>

      {/* Aguja */}
      <motion.svg
        width="34"
        height="40"
        viewBox="0 0 34 40"
        className="absolute top-0 drop-shadow-[0_0_10px_rgb(226_182_92/0.9)]"
        animate={spinning ? { rotate: [0, -14, 0] } : { rotate: 0 }}
        transition={{ duration: 0.18, repeat: spinning ? Infinity : 0 }}
        style={{ originY: 0.2 }}
      >
        <path d="M17 38 L3 6 Q17 -2 31 6 Z" fill="#e2b65c" stroke="#fff3cf" strokeWidth="2" />
        <circle cx="17" cy="9" r="4" fill="#070a12" />
      </motion.svg>
    </div>
  )
}
