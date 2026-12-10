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
  const work = api
    .get(alias)
    .then((data) => (data ? parseModel(data) : null))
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
