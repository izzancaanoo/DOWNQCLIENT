import { useEffect, useRef } from 'react'

interface Props {
  /** partículas por cada 100.000 px² */
  density?: number
  className?: string
  /** proporción de chispas cian frente a ascuas doradas */
  arc?: number
}

interface P {
  x: number
  y: number
  r: number
  vx: number
  vy: number
  life: number
  max: number
  cyan: boolean
  tw: number
}

/** Ascuas doradas y chispas hextech que flotan hacia arriba (canvas). */
export function Particles({ density = 4, className = '', arc = 0.25 }: Props): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const g = canvas.getContext('2d')
    if (!g) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let w = 0
    let h = 0
    let raf = 0
    let parts: P[] = []
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const spawn = (anywhere: boolean): P => ({
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : h + 10,
      r: 0.6 + Math.random() * 1.8,
      vx: (Math.random() - 0.5) * 0.15,
      vy: -(0.12 + Math.random() * 0.45),
      life: 0,
      max: 400 + Math.random() * 700,
      cyan: Math.random() < arc,
      tw: Math.random() * Math.PI * 2
    })

    const resize = (): void => {
      const rect = canvas.getBoundingClientRect()
      w = rect.width
      h = rect.height
      canvas.width = w * dpr
      canvas.height = h * dpr
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      const count = Math.round(((w * h) / 100_000) * density)
      parts = Array.from({ length: count }, () => spawn(true))
    }

    const frame = (): void => {
      g.clearRect(0, 0, w, h)
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i]
        p.life++
        p.tw += 0.05
        p.x += p.vx + Math.sin(p.tw * 0.3) * 0.12
        p.y += p.vy
        const t = p.life / p.max
        const alpha = Math.sin(Math.PI * Math.min(1, t)) * (0.55 + Math.sin(p.tw) * 0.25)
        if (t >= 1 || p.y < -10) {
          parts[i] = spawn(false)
          continue
        }
        const color = p.cyan ? '95,212,230' : '255,214,140'
        const grad = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4)
        grad.addColorStop(0, `rgba(${color},${alpha})`)
        grad.addColorStop(1, `rgba(${color},0)`)
        g.fillStyle = grad
        g.beginPath()
        g.arc(p.x, p.y, p.r * 4, 0, Math.PI * 2)
        g.fill()
      }
      raf = requestAnimationFrame(frame)
    }

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    if (!reduce) raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [density, arc])

  return (
    <canvas
      ref={ref}
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      aria-hidden
    />
  )
}
