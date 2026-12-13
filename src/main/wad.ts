import { open, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync, zstdDecompressSync } from 'node:zlib'
import { leagueInstallDir } from './lcu/credentials'
import { log } from './log'

/**
 * Lectura (solo lectura) de los archivos .wad.client de la instalación de LoL, para sacar de
 * ellos lo que CommunityDragon no publica: los esqueletos (.skl) de cada aspecto.
 *
 * Es leer ficheros del disco igual que haría cualquier programa: no toca el proceso del juego
 * ni su memoria, así que no tiene nada que ver con Vanguard.
 */

// ───────────────────────── xxHash64 (clave de cada archivo del .wad) ─────────────────────────

const MASK = (1n << 64n) - 1n
const P1 = 0x9e3779b185ebca87n
const P2 = 0xc2b2ae3d27d4eb4fn
const P3 = 0x165667b19e3779f9n
const P4 = 0x85ebca77c2b2ae63n
const P5 = 0x27d4eb2f165667c5n
const rotl = (x: bigint, r: bigint): bigint => ((x << r) | (x >> (64n - r))) & MASK
const round = (acc: bigint, input: bigint): bigint =>
  (rotl((acc + input * P2) & MASK, 31n) * P1) & MASK
const merge = (acc: bigint, val: bigint): bigint => ((acc ^ round(0n, val)) * P1 + P4) & MASK

export function xxh64(data: Uint8Array, seed = 0n): bigint {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const len = data.length
  let p = 0
  let h: bigint
  if (len >= 32) {
    let v1 = (seed + P1 + P2) & MASK
    let v2 = (seed + P2) & MASK
    let v3 = seed
    let v4 = (seed - P1) & MASK
    for (; p <= len - 32; p += 32) {
      v1 = round(v1, v.getBigUint64(p, true))
      v2 = round(v2, v.getBigUint64(p + 8, true))
      v3 = round(v3, v.getBigUint64(p + 16, true))
      v4 = round(v4, v.getBigUint64(p + 24, true))
    }
    h = (rotl(v1, 1n) + rotl(v2, 7n) + rotl(v3, 12n) + rotl(v4, 18n)) & MASK
    h = merge(merge(merge(merge(h, v1), v2), v3), v4)
  } else h = (seed + P5) & MASK
  h = (h + BigInt(len)) & MASK
  for (; p + 8 <= len; p += 8) {
    h ^= round(0n, v.getBigUint64(p, true))
    h = (rotl(h, 27n) * P1 + P4) & MASK
  }
  if (p + 4 <= len) {
    h ^= (BigInt(v.getUint32(p, true)) * P1) & MASK
    h = (rotl(h, 23n) * P2 + P3) & MASK
    p += 4
  }
  for (; p < len; p++) {
    h ^= (BigInt(data[p]) * P5) & MASK
    h = (rotl(h, 11n) * P1) & MASK
  }
  h ^= h >> 33n
  h = (h * P2) & MASK
  h ^= h >> 29n
  h = (h * P3) & MASK
  h ^= h >> 32n
  return h
}

export const pathHash = (path: string): bigint =>
  xxh64(new TextEncoder().encode(path.toLowerCase()))

// ───────────────────────── .wad.client ─────────────────────────

interface Entry {
  offset: number
  compressed: number
  size: number
  type: number
}

interface Toc {
  mtime: number
  entries: Map<bigint, Entry>
}

const tocs = new Map<string, Toc>()

/** Índice del .wad (versión 3): ruta (hash) → posición, tamaños y compresión. */
async function readToc(file: string): Promise<Toc> {
  const st = await stat(file)
  const cached = tocs.get(file)
  if (cached && cached.mtime === st.mtimeMs) return cached
  const fh = await open(file, 'r')
  try {
    const head = Buffer.alloc(272)
    await fh.read(head, 0, 272, 0)
    if (head.toString('latin1', 0, 2) !== 'RW') throw new Error('no es un .wad')
    const major = head[2]
    if (major !== 3) throw new Error(`.wad versión ${major}`)
    const count = head.readUInt32LE(268)
    const raw = Buffer.alloc(count * 32)
    await fh.read(raw, 0, raw.length, 272)
    const entries = new Map<bigint, Entry>()
    for (let i = 0; i < count; i++) {
      const o = i * 32
      entries.set(raw.readBigUInt64LE(o), {
        offset: raw.readUInt32LE(o + 8),
        compressed: raw.readUInt32LE(o + 12),
        size: raw.readUInt32LE(o + 16),
        type: raw[o + 20] & 0x0f
      })
    }
    const toc = { mtime: st.mtimeMs, entries }
    tocs.set(file, toc)
    return toc
  } finally {
    await fh.close()
  }
}

const ZSTD_MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])

function unpack(data: Buffer, e: Entry): Buffer | null {
  switch (e.type) {
    case 0:
      return data
    case 1:
      return gunzipSync(data)
    case 3:
      return zstdDecompressSync(data)
    case 4: {
      // Troceado: puede empezar con trozos sin comprimir y seguir con zstd.
      const at = data.indexOf(ZSTD_MAGIC)
      if (at < 0) return data
      return Buffer.concat([data.subarray(0, at), zstdDecompressSync(data.subarray(at))])
    }
    default:
      return null // 2: enlace a otro .wad
  }
}

async function readEntry(file: string, path: string): Promise<Buffer | null> {
  const toc = await readToc(file)
  const e = toc.entries.get(pathHash(path))
  if (!e) return null
  const fh = await open(file, 'r')
  try {
    const data = Buffer.alloc(e.compressed)
    await fh.read(data, 0, e.compressed, e.offset)
    const out = unpack(data, e)
    return out && (e.size === 0 || out.length === e.size) ? out : null
  } finally {
    await fh.close()
  }
}

/** Carpeta de los .wad de campeones; se recuerda el nombre real de cada uno (mayúsculas). */
let champDir: { dir: string; files: Map<string, string> } | null = null

async function championWads(): Promise<{ dir: string; files: Map<string, string> } | null> {
  const install = leagueInstallDir()
  if (!install) return null
  const dir = join(install, 'Game', 'DATA', 'FINAL', 'Champions')
  if (champDir?.dir === dir) return champDir
  const list = await readdir(dir).catch(() => null)
  if (!list) return null
  champDir = { dir, files: new Map(list.map((f) => [f.toLowerCase(), f])) }
  return champDir
}

const cache = new Map<string, Promise<Uint8Array | null>>()
let warned = false

/**
 * Esqueleto (.skl) de un aspecto, sacado del .wad del campeón de tu instalación de LoL.
 * `path` es el que da el .bin del aspecto («ASSETS/Characters/Ashe/Skins/Skin05/Ashe_Skin05.skl»).
 */
export function gameSkeleton(alias: string, path: string): Promise<Uint8Array | null> {
  const p = path.toLowerCase()
  if (!/^assets\/characters\/[a-z0-9_./-]+\.skl$/.test(p) || p.includes('..'))
    return Promise.resolve(null)
  let job = cache.get(p)
  if (job) return job
  job = (async () => {
    const wads = await championWads()
    if (!wads) {
      if (!warned) log('esqueletos: no se encuentra la carpeta del juego')
      warned = true
      return null
    }
    // El .wad del personaje de la ruta y, si no, el del campeón.
    const owners = [p.split('/')[2], alias.toLowerCase()]
    for (const owner of [...new Set(owners)]) {
      const name = wads.files.get(`${owner}.wad.client`)
      if (!name) continue
      try {
        const data = await readEntry(join(wads.dir, name), p)
        if (data) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      } catch (err) {
        log('esqueletos:', name, (err as Error).message)
      }
    }
    log('esqueletos: no está', p)
    return null
  })()
  cache.set(p, job)
  // Si no salió (juego no encontrado todavía…), se reintenta la próxima vez.
  void job.then((d) => d || cache.delete(p))
  return job
}
