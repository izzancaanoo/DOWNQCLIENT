import { net } from 'electron'
import type { Pos } from '../lcu/mock/util'

/**
 * Objetos de la build completa según U.GG (sus estadísticas públicas, las mismas que usa su
 * web). OP.GG da bien los 3 objetos núcleo pero casi no tiene datos del 4.º en adelante, así
 * que estos completan la build y los situacionales.
 */
const BASE = 'https://stats2.u.gg/lol/1.5/overview'
const TIMEOUT_MS = 10_000
/** región mundial */
const WORLD = '12'
/** Esmeralda+, Platino+ y todos los rangos, por orden de preferencia */
const TIERS = ['17', '10', '8']
const MIN_GAMES = 1000
const ROLE: Record<Pos, string> = { jungle: '1', utility: '2', bottom: '3', top: '4', middle: '5' }

/** [objeto, victorias, partidas] */
type Option = [number, number, number]
type Overview = Record<string, Record<string, Record<string, [unknown[]]>>>

export interface UggItems {
  /** orden de compra (núcleo + mejores opciones de cada posición), botas incluidas */
  order: number[]
  /** el resto de opciones, de más a menos jugadas */
  situational: number[]
  games: number
}

let patches: Promise<string[]> | null = null

/** Parches a probar («16_24», «16_23»): el actual y el anterior por si aún no hay datos. */
function recentPatches(): Promise<string[]> {
  patches ??= net
    .fetch('https://ddragon.leagueoflegends.com/api/versions.json')
    .then((r) => r.json() as Promise<string[]>)
    .then((v) => {
      const list = [...new Set(v.map((x) => x.split('.').slice(0, 2).join('_')))]
      return list.slice(0, 2)
    })
    .catch((err) => {
      patches = null
      throw err
    })
  return patches
}

async function fetchJson(url: string): Promise<unknown> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = await net.fetch(url, { signal: ctrl.signal })
    if (!res.ok) throw new Error(`U.GG respondió ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(t)
  }
}

const cache = new Map<string, Promise<UggItems | null>>()

export function uggItems(championId: number, role: Pos): Promise<UggItems | null> {
  const key = `${championId}:${role}`
  let p = cache.get(key)
  if (!p) {
    p = load(championId, role).catch(() => null)
    cache.set(key, p)
    setTimeout(() => cache.delete(key), 3_600_000)
  }
  return p
}

async function load(championId: number, role: Pos): Promise<UggItems | null> {
  for (const patch of await recentPatches()) {
    let data: Overview
    try {
      data = (await fetchJson(
        `${BASE}/${patch}/ranked_solo_5x5/${championId}/1.5.0.json`
      )) as Overview
    } catch {
      continue
    }
    const tiers = data?.[WORLD]
    if (!tiers) continue
    for (const tier of TIERS) {
      const d = tiers[tier]?.[ROLE[role]]?.[0]
      const games = (d?.[6] as number[] | undefined)?.[1] ?? 0
      if (!d || games < MIN_GAMES) continue
      // Para los situacionales sirven también las opciones de los demás rangos.
      const extra = Object.values(tiers).flatMap((t) =>
        ((t?.[ROLE[role]]?.[0]?.[5] as Option[][] | undefined) ?? []).slice(0, 3).flat()
      )
      return parse(d, games, extra)
    }
  }
  return null
}

function parse(d: unknown[], games: number, extra: Option[] = []): UggItems {
  const core = ((d[3] as unknown[] | undefined)?.[2] as number[] | undefined) ?? []
  // Opciones del 4.º, 5.º y 6.º objeto (las siguientes listas son consumibles o vacías).
  const slots = ((d[5] as Option[][] | undefined) ?? []).slice(0, 3)
  const order = core.filter((id) => id > 0)
  for (const list of slots) {
    const best = [...list].sort((a, b) => b[2] - a[2]).find(([id]) => !order.includes(id))
    if (best) order.push(best[0])
  }
  const rest = new Map<number, number>()
  for (const [id, , n] of [...slots.flat(), ...extra])
    if (!order.includes(id)) rest.set(id, (rest.get(id) ?? 0) + n)
  const situational = [...rest].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  return { order, situational, games }
}
