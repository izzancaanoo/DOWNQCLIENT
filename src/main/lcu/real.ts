import { EventEmitter } from 'node:events'
import WebSocket from 'ws'
import type { HttpMethod, LcuEvent, LcuResponse, LcuStatus } from '../../shared/types'
import type { LcuBackend } from './backend'
import { findCredentials } from './credentials'
import { authHeader, lcuRaw, parseBody, type Credentials, type RawResponse } from './http'

const RETRY_MS = 3000

/** Conexión con el cliente real de League of Legends. */
export class RealBackend extends EventEmitter implements LcuBackend {
  readonly kind = 'real' as const
  private creds: Credentials | null = null
  private ws: WebSocket | null = null
  private timer: NodeJS.Timeout | null = null
  private stopped = true
  private status: LcuStatus = { state: 'searching', mock: false }

  start(): void {
    if (!this.stopped) return
    this.stopped = false
    this.schedule(0)
  }

  stop(): void {
    this.stopped = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (this.ws) {
      this.ws.removeAllListeners()
      this.ws.on('error', () => {})
      this.ws.terminate()
    }
    this.ws = null
    this.creds = null
    this.setStatus({ state: 'searching', mock: false })
  }

  getStatus(): LcuStatus {
    return this.status
  }

  async request<T>(method: HttpMethod, path: string, body?: unknown): Promise<LcuResponse<T>> {
    // La Live Client Data API la sirve el propio juego en el puerto 2999 (sin auth).
    const live = path.startsWith('/liveclientdata/')
    if (!this.creds && !live) {
      return { ok: false, status: 503, data: { message: 'Cliente de LoL no conectado' } as T }
    }
    try {
      const target = live ? { port: 2999, password: '' } : this.creds!
      const res = await lcuRaw(target, method, path, body, live ? 3000 : 15000)
      return {
        ok: res.status >= 200 && res.status < 300,
        status: res.status,
        data: parseBody(res.body) as T
      }
    } catch (err) {
      return { ok: false, status: 0, data: { message: (err as Error).message } as T }
    }
  }

  async raw(path: string): Promise<RawResponse> {
    if (!this.creds) return { status: 503, contentType: 'text/plain', body: Buffer.alloc(0) }
    return lcuRaw(this.creds, 'GET', path)
  }

  private setStatus(next: LcuStatus): void {
    const prev = this.status
    this.status = next
    if (prev.state !== next.state || prev.detail !== next.detail || prev.port !== next.port) {
      this.emit('status', next)
    }
  }

  private schedule(ms: number): void {
    if (this.stopped) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.probe(), ms)
  }

  private async probe(): Promise<void> {
    if (this.stopped || this.ws) return
    const creds = await findCredentials()
    if (this.stopped) return
    if (!creds) {
      this.setStatus({
        state: 'searching',
        mock: false,
        detail: 'Esperando a que abras el cliente de League of Legends…'
      })
      return this.schedule(RETRY_MS)
    }
    this.setStatus({
      state: 'searching',
      mock: false,
      port: creds.port,
      detail: 'Cliente encontrado, conectando…'
    })
    this.openSocket(creds)
  }

  private openSocket(creds: Credentials): void {
    const ws = new WebSocket(`wss://127.0.0.1:${creds.port}/`, {
      headers: { Authorization: authHeader(creds) },
      rejectUnauthorized: false
    })
    this.ws = ws

    ws.on('open', () => {
      this.creds = creds
      // 5 = SUBSCRIBE (WAMP). OnJsonApiEvent recibe todos los eventos de la API.
      ws.send(JSON.stringify([5, 'OnJsonApiEvent']))
      this.setStatus({ state: 'connected', mock: false, port: creds.port })
    })

    ws.on('message', (raw) => {
      const text = raw.toString()
      if (!text) return
      try {
        const msg = JSON.parse(text)
        // 8 = EVENT → [8, "OnJsonApiEvent", { uri, eventType, data }]
        if (Array.isArray(msg) && msg[0] === 8 && msg[2]) this.emit('event', msg[2] as LcuEvent)
      } catch {
        /* mensaje no JSON: se ignora */
      }
    })

    ws.on('error', () => {
      /* siempre va seguido de 'close' */
    })

    ws.on('close', () => {
      const wasConnected = this.creds !== null
      this.ws = null
      this.creds = null
      if (this.stopped) return
      this.setStatus({
        state: 'searching',
        mock: false,
        detail: wasConnected
          ? 'Se perdió la conexión con el cliente. Reintentando…'
          : 'El cliente aún está arrancando…'
      })
      this.schedule(RETRY_MS)
    })
  }
}
