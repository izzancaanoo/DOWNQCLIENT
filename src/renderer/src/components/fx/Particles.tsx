import { useEffect, useRef } from 'react'
import { useSettings } from '@renderer/stores/settings'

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
export function Particles({
  density = 4,
  className = '',
  arc = 0.25
}: Props): React.JSX.Element | null {
  const ref = useRef<HTMLCanvasElement>(null)
  const on = useSettings((st) => st.animations)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !on) return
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

    // Un sprite por color (el degradado se dibuja una vez, no por partícula y fotograma).
    const SPRITE = 32
    const sprite = (color: string): HTMLCanvasElement => {
      const c = document.createElement('canvas')
      c.width = c.height = SPRITE
      const sg = c.getContext('2d')!
      const grad = sg.createRadialGradient(
        SPRITE / 2,
        SPRITE / 2,
        0,
        SPRITE / 2,
        SPRITE / 2,
        SPRITE / 2
      )
      grad.addColorStop(0, `rgba(${color},1)`)
      grad.addColorStop(1, `rgba(${color},0)`)
      sg.fillStyle = grad
      sg.fillRect(0, 0, SPRITE, SPRITE)
      return c
    }
    const cyanSprite = sprite('95,212,230')
    const goldSprite = sprite('255,214,140')

    // A 30 fps: se mueven tan despacio que no se nota, y deja la mitad de trabajo libre.
    const STEP = 1000 / 30
    let lastDraw = 0
    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame)
      if (now - lastDraw < STEP - 2) return
      // Avanza lo mismo que antes a 60 fps (dos pasos por dibujo).
      const steps = lastDraw ? Math.min(4, Math.round((now - lastDraw) / (1000 / 60))) : 2
      lastDraw = now
      g.clearRect(0, 0, w, h)
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i]
        for (let k = 0; k < steps; k++) {
          p.life++
          p.tw += 0.05
          p.x += p.vx + Math.sin(p.tw * 0.3) * 0.12
          p.y += p.vy
        }
        const t = p.life / p.max
        if (t >= 1 || p.y < -10) {
          parts[i] = spawn(false)
          continue
        }
        const alpha = Math.sin(Math.PI * Math.min(1, t)) * (0.55 + Math.sin(p.tw) * 0.25)
        if (alpha <= 0.01) continue
        const size = p.r * 8
        g.globalAlpha = alpha
        g.drawImage(p.cyan ? cyanSprite : goldSprite, p.x - size / 2, p.y - size / 2, size, size)
      }
      g.globalAlpha = 1
    }

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    if (!reduce) raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [density, arc, on])

  if (!on) return null
  return (
    <canvas
      ref={ref}
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      aria-hidden
    />
  )
}
