import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AnimationMixer,
  Box3,
  Group,
  LoopRepeat,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type AnimationClip,
  type Material,
  type Mesh,
  type Object3D,
  type Texture
} from 'three'
import { hasWebGL, loadChampModel, pickIdle } from '@renderer/lib/champModel'
import { useSettings } from '@renderer/stores/settings'
import { loadSkinModel } from '@renderer/lib/skinModel'

type Loaded = { root: Object3D; mixer?: AnimationMixer }

/** Carga el aspecto: el base con su modelo; el resto, con su malla y texturas sobre los huesos del base. */
async function loadLook(alias: string, skinId: number): Promise<Loaded> {
  let root: Object3D
  let animations: AnimationClip[]
  if (skinId % 1000 === 0) {
    const gltf = await loadChampModel(alias, 20_000)
    if (!gltf) throw new Error('sin modelo base')
    root = gltf.scene
    animations = gltf.animations
  } else {
    ;({ root, animations } = await loadSkinModel(alias, skinId))
  }
  if (!animations.length) return { root }
  const mixer = new AnimationMixer(root)
  const idle = pickIdle(animations)
  if (idle) mixer.clipAction(idle).setLoop(LoopRepeat, Infinity).play()
  mixer.update(0)
  return { root, mixer }
}

function dispose(root: Object3D): void {
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    mesh.geometry?.dispose()
    const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Material[]
    for (const m of mats) {
      for (const v of Object.values(m))
        if ((v as Texture | null)?.isTexture) (v as Texture).dispose()
      m.dispose()
    }
  })
}

/**
 * El aspecto en 3D sobre un pedestal, girando despacio; se puede girar arrastrando.
 * Mientras carga (o si no se puede) se ve el splash.
 */
export function SkinStage({
  alias,
  skinId,
  splash,
  locked
}: {
  alias: string
  skinId: number
  splash: string
  /** no lo tienes: se ve en gris */
  locked: boolean
}): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<{ key: string; status: 'loading' | 'ready' | 'error' }>({
    key: '',
    status: 'loading'
  })
  const key = `${alias}:${skinId}`
  // Sin WebGL o con las animaciones desactivadas: el splash del aspecto, quieto.
  const animations = useSettings((st) => st.animations)
  const gl = hasWebGL() && animations
  const status = !gl ? 'error' : state.key === key ? state.status : 'loading'
  const drag = useRef({ active: false, x: 0, angle: 0, velocity: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !alias || !gl) return
    let alive = true
    let raf = 0
    let loaded: Loaded | null = null
    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
    } catch {
      queueMicrotask(() => setState({ key, status: 'error' }))
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    const scene = new Scene()
    const camera = new PerspectiveCamera(26, 1, 1, 20000)
    const holder = new Group()
    scene.add(holder)
    const resize = (): void => {
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      renderer.setSize(w, h, false)
      camera.aspect = w / Math.max(1, h)
      camera.updateProjectionMatrix()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    void loadLook(alias, skinId)
      .then((l) => {
        if (!alive) return dispose(l.root)
        loaded = l
        l.root.updateMatrixWorld(true)
        const box = new Box3().setFromObject(l.root, true)
        const size = box.getSize(new Vector3())
        const center = box.getCenter(new Vector3())
        l.root.position.set(-center.x, -box.min.y, -center.z)
        holder.add(l.root)
        const height = Math.max(size.y, size.x * 0.75, size.z * 0.75, 1)
        const fov = (camera.fov * Math.PI) / 180
        const dist = (height * 0.6) / Math.tan(fov / 2)
        camera.position.set(0, height * 0.6, dist)
        camera.lookAt(0, height * 0.48, 0)
        setState({ key, status: 'ready' })
        const t0 = performance.now()
        let last = t0
        const frame = (now: number): void => {
          raf = requestAnimationFrame(frame)
          const dt = Math.min(0.05, (now - last) / 1000)
          last = now
          l.mixer?.update(dt)
          const d = drag.current
          if (!d.active) {
            // Inercia al soltar y vuelta suave al frente.
            d.velocity *= 0.92
            d.angle += d.velocity
            // Por el camino más corto (sin deshacer vueltas completas).
            d.angle = Math.atan2(Math.sin(d.angle), Math.cos(d.angle))
            d.angle *= 1 - Math.min(1, dt * 0.8)
          }
          // Entrada: crece y gira un poco al aparecer; después, vaivén suave de frente.
          const enter = Math.min(1, (now - t0) / 600)
          const ease = 1 - Math.pow(1 - enter, 3)
          const sway = Math.sin(((now - t0) / 1000) * 0.6) * 0.45
          holder.rotation.y = d.angle + sway + (1 - ease) * -0.9
          holder.scale.setScalar(0.85 + ease * 0.15)
          renderer.render(scene, camera)
        }
        raf = requestAnimationFrame(frame)
      })
      .catch((err: unknown) => {
        window.downq?.win.log('aspectos', 'sin modelo 3D', key, String(err))
        if (alive) setState({ key, status: 'error' })
      })

    return () => {
      alive = false
      cancelAnimationFrame(raf)
      ro.disconnect()
      loaded?.mixer?.stopAllAction()
      if (loaded) dispose(loaded.root)
      renderer.dispose()
    }
  }, [alias, skinId, key, gl])

  return (
    <div
      className="relative h-full w-full cursor-grab active:cursor-grabbing"
      onPointerDown={(e) => {
        drag.current.active = true
        drag.current.x = e.clientX
        ;(e.target as Element).setPointerCapture?.(e.pointerId)
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d.active) return
        const dx = (e.clientX - d.x) / 120
        d.x = e.clientX
        d.angle += dx
        d.velocity = dx
      }}
      onPointerUp={() => (drag.current.active = false)}
      onPointerCancel={() => (drag.current.active = false)}
    >
      {/* Splash detrás mientras carga o si no hay modelo */}
      <AnimatePresence>
        {status !== 'ready' && (
          <motion.img
            key={splash}
            src={splash}
            alt=""
            draggable={false}
            className={`absolute inset-0 h-full w-full rounded-2xl object-cover object-[50%_20%] ${status === 'loading' ? 'opacity-40 blur-sm' : ''} ${locked ? 'grayscale' : ''}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: status === 'loading' ? 0.4 : 1 }}
            exit={{ opacity: 0 }}
          />
        )}
      </AnimatePresence>
      {status === 'loading' && (
        <span className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 animate-spin rounded-full border-2 border-gold border-t-transparent" />
      )}
      {/* Pedestal */}
      {status !== 'error' && (
        <div className="pointer-events-none absolute bottom-[6%] left-1/2 h-10 w-[46%] -translate-x-1/2 rounded-[50%] border border-gold/40 bg-[radial-gradient(closest-side,rgb(226_182_92/0.35),transparent)]" />
      )}
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${status === 'ready' ? 'opacity-100' : 'opacity-0'} ${locked ? 'grayscale' : ''}`}
      />
    </div>
  )
}
