import type { HttpMethod, LcuEvent } from '@shared/types'

export const api = window.downq

export class LcuError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

function messageOf(data: unknown, fallback: string): string {
  if (data && typeof data === 'object' && 'message' in data && typeof data.message === 'string')
    return data.message
  return fallback
}

/** Petición a la LCU que lanza LcuError si la respuesta no es 2xx. */
export async function lcu<T = unknown>(
  method: HttpMethod,
  path: string,
  body?: unknown
): Promise<T> {
  const res = await api.lcu.request<T>(method, path, body)
  if (!res.ok) throw new LcuError(res.status, messageOf(res.data, `Error ${res.status} en ${path}`))
  return res.data
}

export const lcuGet = <T>(path: string): Promise<T> => lcu<T>('GET', path)

// ───────────── bus de eventos (un solo listener IPC para toda la app) ─────────────

type Listener = { prefix: string; cb: (e: LcuEvent) => void }
const listeners = new Set<Listener>()
let bound = false

export function onLcuEvent<T = unknown>(prefix: string, cb: (e: LcuEvent<T>) => void): () => void {
  if (!bound) {
    bound = true
    api.lcu.onEvent((e) => {
      for (const l of listeners) if (e.uri.startsWith(l.prefix)) l.cb(e)
    })
  }
  api.lcu.watch([prefix])
  const l: Listener = { prefix, cb: cb as Listener['cb'] }
  listeners.add(l)
  return () => listeners.delete(l)
}

// ───────────── recursos de juego (a través del protocolo lcu://) ─────────────

export const asset = (path?: string | null): string => (path ? `lcu://assets${path}` : '')

const GD = '/lol-game-data/assets/v1'
export const champIcon = (id: number): string => asset(`${GD}/champion-icons/${id}.png`)
export const champSplash = (champId: number, skinId?: number): string =>
  asset(`${GD}/champion-splashes/${champId}/${skinId || champId * 1000}.jpg`)
export const champTile = (champId: number, skinId?: number): string =>
  asset(`${GD}/champion-tiles/${champId}/${skinId || champId * 1000}.jpg`)
export const profileIcon = (id: number): string => asset(`${GD}/profile-icons/${id}.jpg`)
