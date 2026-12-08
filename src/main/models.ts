import { app, net } from 'electron'
import { mkdir, readdir, readFile, rename, stat, unlink, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { log } from './log'

/**
 * Modelos 3D de los campeones (glTF binario, con texturas y animaciones del juego) para la
 * animación de baneo. Vienen de un repositorio público que los exporta de los archivos del
 * juego; no se toca el cliente ni el juego. Se guardan en disco (≈8 MB cada uno) y se borran
 * los menos usados al pasar de MAX_BYTES.
 */
const BASE = 'https://raw.githubusercontent.com/LongpanZhou/league-of-legends-models/main/models/'
const MAX_BYTES = 600 * 1024 * 1024

const inflight = new Map<string, Promise<Uint8Array | null>>()
/** campeones que han fallado (no existen o sin red) en esta sesión: no se reintenta en bucle */
const failed = new Map<string, number>()

function dir(): string {
  return join(app.getPath('userData'), 'champion-models')
}

/** «MonkeyKing» → «monkeyking»; solo letras y números, nada de rutas. */
function fileName(alias: string): string | null {
  const name = alias.toLowerCase().replace(/[^a-z0-9]/g, '')
  return name ? `${name}.glb` : null
}

async function prune(): Promise<void> {
  try {
    const d = dir()
    const files = await Promise.all(
      (await readdir(d))
        .filter((f) => f.endsWith('.glb'))
        .map(async (f) => ({ f, s: await stat(join(d, f)) }))
    )
    files.sort((a, b) => b.s.mtimeMs - a.s.mtimeMs)
    let total = 0
    for (const { f, s } of files) {
      total += s.size
      if (total > MAX_BYTES) await unlink(join(d, f)).catch(() => {})
    }
  } catch {
    /* sin caché todavía */
  }
}

async function download(name: string): Promise<Uint8Array | null> {
  const last = failed.get(name)
  if (last && Date.now() - last < 10 * 60_000) return null
  const path = join(dir(), name)
  try {
    const buf = await readFile(path)
    const now = new Date()
    void utimes(path, now, now).catch(() => {})
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
  } catch {
    /* no está en caché */
  }
  const t0 = Date.now()
  try {
    const res = await net.fetch(BASE + 'champions/' + name)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = new Uint8Array(await res.arrayBuffer())
    // Cabecera glTF binaria: si no lo es, no se guarda.
    if (data.byteLength < 20 || String.fromCharCode(...data.subarray(0, 4)) !== 'glTF')
      throw new Error('no es un modelo glTF')
    await mkdir(dir(), { recursive: true })
    await writeFile(path + '.part', data)
    await rename(path + '.part', path)
    log('modelos:', name, `${(data.byteLength / 1e6).toFixed(1)} MB en ${Date.now() - t0} ms`)
    void prune()
    return data
  } catch (err) {
    failed.set(name, Date.now())
    log('modelos: no se pudo descargar', name, (err as Error).message)
    return null
  }
}

/** El modelo del campeón (alias de Riot, p. ej. «Ahri»), descargándolo si hace falta. */
export function championModel(alias: string): Promise<Uint8Array | null> {
  const name = fileName(alias)
  if (!name) return Promise.resolve(null)
  let p = inflight.get(name)
  if (!p) {
    p = download(name).finally(() => inflight.delete(name))
    inflight.set(name, p)
  }
  return p
}
