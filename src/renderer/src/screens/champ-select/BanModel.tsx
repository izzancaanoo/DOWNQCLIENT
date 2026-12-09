import { useEffect, useRef } from 'react'
import {
  AmbientLight,
  AnimationMixer,
  Box3,
  DirectionalLight,
  LoopOnce,
  LoopRepeat,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type AnimationAction,
  type AnimationClip,
  type Material,
  type Mesh,
  type Object3D,
  type Texture
} from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { BAN_HIT } from '@renderer/lib/champModel'

const find = (clips: AnimationClip[], ...patterns: RegExp[]): AnimationClip | undefined => {
  for (const re of patterns) {
    const c = clips.find((x) => re.test(x.name))
    if (c) return c
  }
  return undefined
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

const easeOut = (t: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)

/**
 * El campeón en 3D, como en partida: entra en escena con su burla (o su pose de espera),
 * y al banearlo reproduce su animación de muerte mientras la cámara tiembla y se acerca.
 */
export function BanModel({ gltf }: { gltf: GLTF }): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
    } catch {
      return // sin WebGL: queda el fondo y los efectos 2D de la animación
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    const camera = new PerspectiveCamera(28, 1, 1, 10000)
    let dead = false
    const resize = (): void => {
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      renderer.setSize(w, h, false)
      camera.aspect = w / Math.max(1, h)
      camera.updateProjectionMatrix()
    }

    const scene = new Scene()
    scene.add(new AmbientLight(0xffffff, 2.2))
    const key = new DirectionalLight(0xffffff, 2)
    key.position.set(1, 2, 3)
    scene.add(key)
    const rim = new DirectionalLight(0xff5d6c, 3)
    rim.position.set(-2, 1, -2)
    scene.add(rim)

    resize()

    const model = gltf.scene
    const clips = gltf.animations
    const mixer = new AnimationMixer(model)
    const intro = find(clips, /^taunt/i, /^laugh/i, /^joke/i, /^dance_?in/i, /^idle1$/i, /^idle/i)
    const idle = find(clips, /^idle1$/i, /^idle/i)
    const death = find(clips, /^death$/i, /^death/i)
    let current: AnimationAction | null = null
    const play = (clip: AnimationClip | undefined, once: boolean, fade = 0.2): void => {
      if (!clip) return
      const next = mixer.clipAction(clip)
      next.reset()
      next.setLoop(once ? LoopOnce : LoopRepeat, Infinity)
      next.clampWhenFinished = once
      next.play()
      if (current && current !== next) current.crossFadeTo(next, fade, false)
      current = next
    }
    // Encadena la burla con la pose de espera si la burla es corta.
    mixer.addEventListener('finished', (e) => {
      if (e.action === current && current?.getClip() === intro && !dead) play(idle, false, 0.25)
    })
    play(intro ?? idle, !!intro && intro !== idle)
    mixer.update(0)

    // Encuadre: centra el modelo y ajusta la cámara a su altura.
    model.updateMatrixWorld(true)
    const box = new Box3().setFromObject(model, true)
    const size = box.getSize(new Vector3())
    const center = box.getCenter(new Vector3())
    model.position.set(-center.x, -box.min.y, -center.z)
    const height = Math.max(size.y, size.x * 0.8, 1)
    const fov = (camera.fov * Math.PI) / 180
    const dist = (height * 0.62) / Math.tan(fov / 2)
    const look = new Vector3(0, height * 0.5, 0)
    const holder = new Scene()
    holder.add(model)
    scene.add(holder)

    let raf = 0
    const t0 = performance.now()
    let last = t0
    const frame = (now: number): void => {
      const t = (now - t0) / 1000
      mixer.update(Math.min(0.05, (now - last) / 1000))
      last = now
      if (!dead && t >= BAN_HIT) {
        dead = true
        play(death, true, 0.12)
      }
      // Entrada: sube desde abajo y gira hacia la cámara; después, giro lento.
      const enter = easeOut(t / 0.7)
      holder.position.y = (1 - enter) * -height * 0.35
      holder.rotation.y = (1 - enter) * -1.1 + Math.sin(t * 0.6) * 0.12
      holder.scale.setScalar(0.75 + enter * 0.25)
      // Cámara: se acerca al recibir el golpe, con un temblor corto.
      const hit = Math.max(0, t - BAN_HIT)
      const push = easeOut(hit / 0.6) * 0.12
      const shake = hit > 0 && hit < 0.45 ? (1 - hit / 0.45) * height * 0.018 : 0
      camera.position.set(
        Math.sin(now * 0.09) * shake,
        height * 0.62 + Math.cos(now * 0.11) * shake,
        dist * (1 - push)
      )
      camera.lookAt(look)
      renderer.render(scene, camera)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    window.addEventListener('resize', resize)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      mixer.stopAllAction()
      dispose(model)
      renderer.dispose()
    }
  }, [gltf])

  return <canvas ref={canvasRef} className="h-full w-full" />
}
