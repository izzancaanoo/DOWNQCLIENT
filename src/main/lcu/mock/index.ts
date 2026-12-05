import { EventEmitter } from 'node:events'
import type { HttpMethod, LcuEventType, LcuResponse, LcuStatus } from '../../../shared/types'
import type { LcuBackend } from '../backend'
import type { RawResponse } from '../http'
import { GAME_DATA } from './gamedata'
import { fail, ok, type Route } from './util'
import { World } from './world'

/**
 * Backend simulado: un cliente de LoL completo en memoria que responde a las mismas
 * rutas y emite los mismos eventos que la LCU real (sala, cola, selección
 * clasificatoria, partida, fin de partida, amigos, chat, perfil e historial).
 */
export class MockBackend extends EventEmitter implements LcuBackend {
  readonly kind = 'mock' as const
  private status: LcuStatus = { state: 'searching', mock: true, detail: 'Iniciando modo demo…' }
  private world: World | null = null
  private routes: Route[] = []

  start(): void {
    this.world = new World((uri, data, type: LcuEventType = 'Update') =>
      this.emit('event', { uri, eventType: type, data })
    )
    this.routes = this.world.routes()
    const w = this.world
    // Precarga datos para que la primera pantalla aparezca completa.
    void w.gd.champions().catch(() => {})
    void w.profile.ensure().catch(() => {})
    w.later(900, () => {
      w.social.start()
      this.setStatus({ state: 'connected', mock: true, detail: 'Modo demo' })
    })
  }

  stop(): void {
    this.world?.dispose()
    this.world = null
    this.setStatus({ state: 'searching', mock: true })
  }

  getStatus(): LcuStatus {
    return this.status
  }

  private setStatus(s: LcuStatus): void {
    this.status = s
    this.emit('status', s)
  }

  async raw(path: string): Promise<RawResponse> {
    if (!this.world) return { status: 503, contentType: 'text/plain', body: Buffer.alloc(0) }
    return this.world.gd.raw(path)
  }

  async request<T>(method: HttpMethod, fullPath: string, body?: unknown): Promise<LcuResponse<T>> {
    const w = this.world
    if (!w) return fail(503, 'Modo demo detenido') as LcuResponse<T>
    const [path, qs = ''] = fullPath.split('?')
    try {
      if (method === 'GET' && path.startsWith(GAME_DATA))
        return ok(await w.gd.json(path)) as LcuResponse<T>
      for (const r of this.routes) {
        if (r.method !== method) continue
        const m = r.pattern.exec(path)
        if (!m) continue
        const params = m.slice(1).map((p) => decodeURIComponent(p))
        return (await r.handler({ params, body, query: new URLSearchParams(qs) })) as LcuResponse<T>
      }
      return fail(404, `Ruta no simulada: ${method} ${path}`) as LcuResponse<T>
    } catch (err) {
      return fail(500, (err as Error).message) as LcuResponse<T>
    }
  }
}
