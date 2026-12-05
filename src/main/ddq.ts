import { net } from 'electron'
import type { DdqResult, DdqTournament } from '../shared/types'

const URL = 'https://downqchallenge.up.railway.app/api/torneo'
const CACHE_MS = 30_000

let cache: { at: number; data: DdqTournament } | null = null

/** Descarga el ranking del DownQChallenge desde la web del torneo (con caché corta). */
export async function fetchTournament(): Promise<DdqResult> {
  if (cache && Date.now() - cache.at < CACHE_MS) return { ok: true, data: cache.data }
  try {
    const res = await net.fetch(URL, { headers: { Accept: 'application/json' }, cache: 'no-store' })
    if (!res.ok) return { ok: false, error: `La web del torneo respondió ${res.status}` }
    const data = (await res.json()) as DdqTournament
    if (!data || !Array.isArray(data.jugadores) || !data.config)
      return { ok: false, error: 'Respuesta inesperada de la web del torneo' }
    cache = { at: Date.now(), data }
    return { ok: true, data }
  } catch (err) {
    if (cache) return { ok: true, data: cache.data }
    return {
      ok: false,
      error: `No se pudo conectar con la web del torneo: ${(err as Error).message}`
    }
  }
}
