import { app, net } from 'electron'
import { EventEmitter } from 'node:events'
import { mkdir, readdir, readFile, rename, stat, unlink, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { log } from './log'

/**
 * Modelos 3D de los campeones (glTF binario, con texturas y animaciones del juego) para la
 * animación de baneo, y los datos de su aspecto base (qué piezas van ocultas). Vienen de un
 * repositorio público y de CommunityDragon, que los extraen de los archivos del juego; no se
 * toca el cliente ni el juego. Todo se guarda en disco.
 */
const REPO = 'https://raw.githubusercontent.com/LongpanZhou/league-of-legends-models/main/'
const CDRAGON = 'https://raw.communitydragon.org/latest/game/'
/** caben todos los campeones (≈1,4 GB) */
const MODELS_MAX = 2500 * 1024 * 1024
const FILES_MAX = 800 * 1024 * 1024

const inflight = new Map<string, Promise<Uint8Array | null>>()
/** lo que ha fallado (no existe o sin red) en esta sesión: no se reintenta en bucle */
const failed = new Map<string, number>()

const modelsDir = (): string => join(app.getPath('userData'), 'champion-models')
const filesDir = (): string => join(app.getPath('userData'), 'skin-files')

/** «MonkeyKing» → «monkeyking.glb»; solo letras y números, nada de rutas. */
function modelName(alias: string): string | null {
  const name = alias.toLowerCase().replace(/[^a-z0-9]/g, '')
  return name ? `${name}.glb` : null
}

async function prune(dir: string, max: number): Promise<void> {
  try {
    const files = await Promise.all(
      (await readdir(dir))
        .filter((f) => !f.endsWith('.part'))
        .map(async (f) => ({ f, s: await stat(join(dir, f)) }))
    )
    files.sort((a, b) => b.s.mtimeMs - a.s.mtimeMs)
    let total = 0
    for (const { f, s } of files) {
      total += s.size
      if (total > max) await unlink(join(dir, f)).catch(() => {})
    }
  } catch {
    /* sin caché todavía */
  }
}

async function cached(path: string): Promise<Uint8Array | null> {
  try {
    const buf = await readFile(path)
    const now = new Date()
    void utimes(path, now, now).catch(() => {})
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
  } catch {
    return null
  }
}

/** Descarga (una sola vez a la vez por archivo) y guarda en disco. */
function fetchCached(
  key: string,
  url: string,
  dir: string,
  file: string,
  max: number,
  check?: (data: Uint8Array) => boolean
): Promise<Uint8Array | null> {
  let p = inflight.get(key)
  if (p) return p
  p = (async () => {
    const path = join(dir, file)
    const hit = await cached(path)
    if (hit) return hit
    const last = failed.get(key)
    if (last && Date.now() - last < 10 * 60_000) return null
    const t0 = Date.now()
    try {
      const res = await net.fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = new Uint8Array(await res.arrayBuffer())
      if (check && !check(data)) throw new Error('archivo no válido')
      await mkdir(dir, { recursive: true })
      await writeFile(path + '.part', data)
      await rename(path + '.part', path)
      if (data.byteLength > 2e6)
        log('modelos:', file, `${(data.byteLength / 1e6).toFixed(1)} MB en ${Date.now() - t0} ms`)
      void prune(dir, max)
      return data
    } catch (err) {
      failed.set(key, Date.now())
      log(
        'modelos: no se pudo descargar',
        url.replace(/^https:\/\/[^/]+\//, ''),
        (err as Error).message
      )
      return null
    }
  })().finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

const isGlb = (d: Uint8Array): boolean =>
  d.byteLength > 20 && String.fromCharCode(...d.subarray(0, 4)) === 'glTF'

/** El modelo animado del campeón (alias de Riot, p. ej. «Ahri»), descargándolo si hace falta. */
export function championModel(alias: string): Promise<Uint8Array | null> {
  const name = modelName(alias)
  if (!name) return Promise.resolve(null)
  return fetchCached(
    `m:${name}`,
    `${REPO}models/champions/${name}`,
    modelsDir(),
    name,
    MODELS_MAX,
    isGlb
  )
}

/**
 * Un archivo del juego publicado por CommunityDragon («data/characters/ahri/skins/skin0.bin.json»).
 * Solo rutas de personajes, sin «..».
 */
export function gameFile(path: string): Promise<Uint8Array | null> {
  const p = path.toLowerCase()
  if (!/^(assets|data)\/characters\/[a-z0-9_./-]+$/.test(p) || p.includes('..'))
    return Promise.resolve(null)
  return fetchCached(`f:${p}`, CDRAGON + p, filesDir(), p.replace(/\//g, '__'), FILES_MAX)
}

/**
 * Borra lo que dejaron las versiones con aspectos en 3D (mallas, texturas y datos de cada
 * aspecto). Solo se conservan los datos del aspecto base, que usa la animación de baneo.
 */
export async function pruneOldSkinFiles(): Promise<void> {
  const dir = filesDir()
  const old = (await readdir(dir).catch(() => [] as string[])).filter(
    (f) => !/^data__characters__[a-z0-9_]+__skins__skin0\.bin\.json$/.test(f)
  )
  if (!old.length) return
  await Promise.all(old.map((f) => unlink(join(dir, f)).catch(() => {})))
  log('modelos:', `borrados ${old.length} archivos de aspectos que ya no se usan`)
}

// ───────────────────────── precarga ─────────────────────────

export interface PreloadState {
  done: number
  total: number
  running: boolean
  /** en pausa mientras juegas, para no restar rendimiento a la partida */
  paused: boolean
  finished: boolean
}

/**
 * Descarga en segundo plano todos los modelos la primera vez que se instala el cliente, para
 * que luego todo cargue al instante. De dos en dos, y parado mientras estás en partida.
 */
export class ModelPreloader extends EventEmitter {
  state: PreloadState = { done: 0, total: 0, running: false, paused: false, finished: false }
  private stopped = false

  constructor(private readonly inGame: () => Promise<boolean>) {
    super()
  }

  private set(patch: Partial<PreloadState>): void {
    this.state = { ...this.state, ...patch }
    this.emit('state', this.state)
  }

  stop(): void {
    this.stopped = true
    this.set({ running: false, paused: false })
  }

  async start(): Promise<void> {
    if (this.state.running || this.state.finished) return
    this.stopped = false
    this.set({ running: true })
    let names: string[]
    try {
      const res = await net.fetch(`${REPO}models.json`)
      const index = (await res.json()) as { models: { path: string }[] }
      names = index.models
        .map((m) => m.path)
        .filter((p) => p.startsWith('champions/') && p.endsWith('.glb'))
        .map((p) => p.slice('champions/'.length))
    } catch (err) {
      log('precarga: sin índice de modelos', (err as Error).message)
      this.set({ running: false })
      return
    }
    const have = new Set(await readdir(modelsDir()).catch(() => [] as string[]))
    const missing = names.filter((n) => !have.has(n))
    this.set({ total: names.length, done: names.length - missing.length })
    log('precarga:', `${missing.length} modelos por descargar de ${names.length}`)

    const worker = async (): Promise<void> => {
      while (missing.length && !this.stopped) {
        while (!this.stopped && (await this.inGame())) {
          if (!this.state.paused) this.set({ paused: true })
          await new Promise((r) => setTimeout(r, 30_000))
        }
        if (this.state.paused) this.set({ paused: false })
        const name = missing.shift()
        if (!name || this.stopped) break
        await championModel(name.replace(/\.glb$/, ''))
        this.set({ done: this.state.done + 1 })
      }
    }
    await Promise.all([worker(), worker()])
    if (!this.stopped) {
      this.set({ running: false, finished: true })
      log('precarga: terminada')
    }
  }
}
