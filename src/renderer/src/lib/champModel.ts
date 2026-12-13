import type { Material, Mesh, Object3D, Texture } from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

/** Momento (s) en que el campeón recibe el baneo y empieza a caer. */
export const BAN_HIT = 1.5
/** Duración total de la animación de baneo en 3D (s). */
export const BAN_3D_DURATION = 4.2

/** Lee el modelo .glb (bytes) y lo devuelve listo para la escena. */
function parseModel(data: Uint8Array): Promise<GLTF> {
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  return new Promise((resolve, reject) =>
    new GLTFLoader().parse(buffer as ArrayBuffer, '', resolve, reject)
  )
}

const hiddenCache = new Map<string, Promise<Set<string>>>()

/**
 * Piezas que el juego oculta en el aspecto base («initialSubmeshToHide»): accesorios de la
 * vuelta a base, armas de la definitiva, etc. El .glb las trae todas visibles.
 */
function baseHidden(alias: string): Promise<Set<string>> {
  const key = alias.toLowerCase()
  let job = hiddenCache.get(key)
  if (!job) {
    job = (async () => {
      const data = await window.downq?.models?.file(`data/characters/${key}/skins/skin0.bin.json`)
      if (!data) throw new Error('sin datos')
      const bin = JSON.parse(new TextDecoder().decode(data)) as Record<string, unknown>
      const entry = Object.values(bin).find(
        (x) => (x as { skinMeshProperties?: unknown } | null)?.skinMeshProperties
      ) as { skinMeshProperties: { initialSubmeshToHide?: string } } | undefined
      return new Set(
        String(entry?.skinMeshProperties.initialSubmeshToHide ?? '')
          .split(/[\s,]+/)
          .filter(Boolean)
          .map((x) => x.toLowerCase())
      )
    })()
    hiddenCache.set(key, job)
    // Si falló (sin conexión…), se reintenta la próxima vez.
    job.catch(() => hiddenCache.delete(key))
  }
  return job
}

/** Quita del modelo las piezas ocultas (en el .glb cada pieza lleva el nombre en su material). */
function removeHidden(gltf: GLTF, hidden: Set<string>): void {
  if (!hidden.size) return
  const drop: Mesh[] = []
  gltf.scene.traverse((o: Object3D) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    if (mats.some((m) => hidden.has((m?.name ?? '').toLowerCase()))) drop.push(mesh)
  })
  for (const mesh of drop) {
    mesh.removeFromParent()
    mesh.geometry.dispose()
    for (const m of (Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material]) as Material[]) {
      for (const v of Object.values(m))
        if ((v as Texture | null)?.isTexture) (v as Texture).dispose()
      m.dispose()
    }
  }
}

let webgl: boolean | null = null

/**
 * ¿Se puede pintar en 3D? Algunos equipos tienen WebGL desactivado (controladores antiguos,
 * escritorio remoto…) y crear la escena lanzaría un error: entonces se usa la versión plana.
 */
export function hasWebGL(): boolean {
  if (webgl !== null) return webgl
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2') ?? c.getContext('webgl')
    webgl = !!gl
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    webgl = false
  }
  if (!webgl) window.downq?.win.log('gpu', 'WebGL no disponible: animaciones 3D desactivadas')
  return webgl
}

/**
 * La animación de reposo «de verdad» (Idle1, Idle1_Base…), no las de entrada o salida del
 * reposo (Idle_In, Idle_to_Run…) ni las de un hechizo, que quedan raras en bucle.
 */
export function pickIdle<T extends { name: string }>(clips: T[]): T | undefined {
  const bad =
    /(^|_)(in|out)\d*($|_)|idlein|to_?idle|toidle|2idle|_to_|turn|haste|spell|attack|crit|rlauncher/i
  const clean = clips.filter((c) => /idle/i.test(c.name) && !bad.test(c.name))
  return (
    clean.find((c) => /^idle_?1(_base|_raw)?$/i.test(c.name)) ??
    clean.find((c) => /^idle_?\d?(_base|_raw)?$/i.test(c.name)) ??
    clean.find((c) => /idle_?1/i.test(c.name)) ??
    clean[0] ??
    clips.find((c) => /idle/i.test(c.name))
  )
}

/**
 * El modelo 3D del campeón, o null si no llega a tiempo (sin red, primera vez con un
 * campeón grande…): entonces se usa la animación plana.
 */
export async function loadChampModel(alias: string, timeoutMs: number): Promise<GLTF | null> {
  const api = window.downq?.models
  if (!api || !alias || !hasWebGL()) return null
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))
  // Las piezas ocultas no deben retrasar el modelo: si tardan, se queda tal cual.
  const hidden = Promise.race([
    baseHidden(alias).catch(() => new Set<string>()),
    new Promise<Set<string>>((r) => setTimeout(() => r(new Set()), Math.min(4000, timeoutMs)))
  ])
  const work = api
    .get(alias)
    .then(async (data) => {
      if (!data) return null
      const [gltf, hide] = await Promise.all([parseModel(data), hidden])
      removeHidden(gltf, hide)
      return gltf
    })
    .catch((err: unknown) => {
      window.downq?.win.log('modelos', 'no se pudo cargar', alias, String(err))
      return null
    })
  return Promise.race([work, timeout])
}

/** Descarga el modelo en segundo plano (al marcar un campeón para banear). */
export function prefetchChampModel(alias: string): void {
  if (alias) window.downq?.models?.prefetch(alias)
}
