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

/** Mensajes del cliente de LoL (en inglés o códigos internos) traducidos para el jugador. */
const KNOWN: [RegExp, string][] = [
  [
    /GATEKEEPER_RESTRICTED/i,
    'Tienes una restricción de cola (por abandonar o esquivar partidas): espera a que termine para buscar'
  ],
  [/QUEUE_DODGER|LEAVER_BUSTED/i, 'Tienes una penalización de cola activa: espera a que termine'],
  [
    /INVALID_LOBBY/i,
    'El cliente de LoL no ha dejado crear esa sala. Prueba de nuevo en unos segundos'
  ],
  [/LOBBY_NOT_FOUND/i, 'Ya no estás en ninguna sala'],
  [/LOBBY_FULL/i, 'La sala está llena'],
  [
    /Max pages reached/i,
    'Has llegado al máximo de páginas de runas: borra alguna en el cliente de LoL'
  ],
  [/friendrequests/i, 'No se pudo enviar la solicitud de amistad: revisa el nombre y el #tag'],
  [
    /not connected to RC chat|chat.*not (yet )?connected/i,
    'El chat todavía se está conectando: prueba en unos segundos'
  ],
  [/No active delegate/i, 'La selección de campeones ya ha terminado'],
  [/No matchmaking search/i, 'No hay ninguna búsqueda en curso'],
  [/INVALID_PERMISSIONS|not (the )?(party )?leader/i, 'Solo el líder de la sala puede hacer eso'],
  [
    /(timed? ?out|ETIMEDOUT|ECONNRESET|ECONNREFUSED)/i,
    'El cliente de LoL no responde: prueba de nuevo'
  ]
]

export function friendlyLcuMessage(raw: string, status?: number): string {
  for (const [re, text] of KNOWN) if (re.test(raw)) return text
  // Mensajes técnicos en inglés (códigos en mayúsculas, rutas, «Error response for…»): uno genérico.
  if (
    /^[A-Z0-9_]{4,}$|Error response|RPC_ERROR|Invalid URI|^\/|Failed to|Internal Server/i.test(raw)
  )
    return status && status >= 500
      ? 'El cliente de LoL ha tenido un problema: prueba de nuevo en unos segundos'
      : 'El cliente de LoL no ha permitido esa acción'
  return raw
}

function messageOf(data: unknown, fallback: string, status: number, path: string): string {
  const raw =
    data && typeof data === 'object' && 'message' in data && typeof data.message === 'string'
      ? data.message
      : fallback
  const text = friendlyLcuMessage(raw, status)
  if (text !== raw) api.win.log('lcu traducido', status, path, raw)
  return text
}

/** Petición a la LCU que lanza LcuError si la respuesta no es 2xx. */
export async function lcu<T = unknown>(
  method: HttpMethod,
  path: string,
  body?: unknown
): Promise<T> {
  const res = await api.lcu.request<T>(method, path, body)
  if (!res.ok)
    throw new LcuError(
      res.status,
      messageOf(res.data, `Error ${res.status} en ${path}`, res.status, path)
    )
  return res.data
}

export const lcuGet = <T>(path: string): Promise<T> => lcu<T>('GET', path)

// ───────────── bus de eventos (un solo listener IPC para toda la app) ─────────────

type Listener = { prefix: string; cb: (e: LcuEvent) => void }

/**
 * Una ruta que acaba en «/» escucha todo lo que cuelga de ella; si no, solo esa ruta exacta.
 * El cliente real también emite sub-rutas (p. ej. `/lol-lobby/v2/lobby/members` o
 * `/lol-summoner/v1/current-summoner/jwt`) con otros datos, que no deben pisar el recurso.
 */
const matches = (uri: string, path: string): boolean =>
  path.endsWith('/') ? uri.startsWith(path) : uri === path
const listeners = new Set<Listener>()
let bound = false

/** Escucha eventos de la LCU de una ruta exacta, o de todo lo que cuelga de ella si acaba en «/». */
export function onLcuEvent<T = unknown>(prefix: string, cb: (e: LcuEvent<T>) => void): () => void {
  if (!bound) {
    bound = true
    api.lcu.onEvent((e) => {
      for (const l of listeners) if (matches(e.uri, l.prefix)) l.cb(e)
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
