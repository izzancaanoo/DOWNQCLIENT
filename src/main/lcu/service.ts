import { EventEmitter } from 'node:events'
import type { HttpMethod, LcuEvent, LcuResponse, LcuStatus } from '../../shared/types'
import type { LcuBackend } from './backend'
import type { RawResponse } from './http'
import { MockBackend } from './mock/index'
import { RealBackend } from './real'
import { GameData } from './mock/gamedata'
import { log } from '../log'

/**
 * Fachada única sobre la LCU. El resto de la app (IPC, selección de campeones,
 * pick a distancia) usa este servicio sin saber si el backend es real o demo.
 *
 * Eventos: `status` (LcuStatus), `event` (LcuEvent).
 */
export class LcuService extends EventEmitter {
  private backend: LcuBackend
  private assetCache = new Map<string, RawResponse>()
  /** CommunityDragon: respaldo cuando el cliente no sirve una imagen */
  private cdragon = new GameData()
  private loggedAssets = new Set<string>()

  constructor(mock: boolean) {
    super()
    this.setMaxListeners(50)
    this.backend = this.attach(mock ? new MockBackend() : new RealBackend())
  }

  start(): void {
    this.backend.start()
  }

  get status(): LcuStatus {
    return this.backend.getStatus()
  }

  get connected(): boolean {
    return this.status.state === 'connected'
  }

  setMock(enabled: boolean): LcuStatus {
    if ((this.backend.kind === 'mock') === enabled) return this.status
    this.backend.stop()
    this.backend.removeAllListeners()
    this.assetCache.clear()
    this.backend = this.attach(enabled ? new MockBackend() : new RealBackend())
    this.backend.start()
    this.emit('status', this.status)
    return this.status
  }

  request<T = unknown>(method: HttpMethod, path: string, body?: unknown): Promise<LcuResponse<T>> {
    return this.backend.request<T>(method, path, body)
  }

  /** GET que lanza error si la respuesta no es 2xx. */
  async get<T>(path: string): Promise<T> {
    const res = await this.request<T>('GET', path)
    if (!res.ok) throw new Error(`LCU ${res.status} en ${path}`)
    return res.data
  }

  /** Descarga binaria (imágenes de /lol-game-data/assets) con caché en memoria. */
  async asset(path: string): Promise<RawResponse> {
    const hit = this.assetCache.get(path)
    if (hit) return hit
    let res = await this.fetchAsset(path)
    if (res.status !== 200) {
      // Puede que el cliente aún esté cargando sus datos: un reintento corto.
      await new Promise((r) => setTimeout(r, 400))
      res = await this.fetchAsset(path)
    }
    if (res.status !== 200) {
      const resolved = await this.resolveSkinArt(path, (p) => this.get(p))
      if (resolved && resolved !== path) res = await this.fetchAsset(resolved)
    }
    if (res.status !== 200 && this.backend.kind !== 'mock') {
      const first = res
      res = await this.fromCDragon(path)
      if (!this.loggedAssets.has(path)) {
        this.loggedAssets.add(path)
        log(
          'imagen',
          path,
          `cliente=${first.status}`,
          first.contentType,
          first.body.subarray(0, 160).toString('utf8').replace(/\s+/g, ' '),
          `communitydragon=${res.status}`
        )
      }
    }
    if (res.status === 200) {
      if (this.assetCache.size > 800) {
        const oldest = this.assetCache.keys().next().value
        if (oldest) this.assetCache.delete(oldest)
      }
      this.assetCache.set(path, res)
    }
    return res
  }

  private async fetchAsset(path: string): Promise<RawResponse> {
    try {
      return await this.backend.raw(path)
    } catch (err) {
      return { status: 0, contentType: 'text/plain', body: Buffer.from(String(err)) }
    }
  }

  /** La misma imagen desde CommunityDragon (resolviendo las rutas de aspectos). */
  private async fromCDragon(path: string): Promise<RawResponse> {
    try {
      const art = await this.resolveSkinArt(path, (p) => this.cdragon.json(p))
      return await this.cdragon.raw(art ?? path)
    } catch (err) {
      return { status: 0, contentType: 'text/plain', body: Buffer.from(String(err)) }
    }
  }

  /**
   * Respaldo para `v1/champion-splashes/{champ}/{skin}.jpg` y `v1/champion-tiles/...`:
   * si la ruta dinámica no existe (p. ej. en CommunityDragon), busca la ruta real del
   * arte en `champions/{champ}.json`. Los cromas usan el arte de su aspecto base.
   */
  private async resolveSkinArt(
    path: string,
    getJson: <T>(p: string) => Promise<T>
  ): Promise<string | null> {
    const m = /^\/lol-game-data\/assets\/v1\/champion-(splashes|tiles)\/(\d+)\/(\d+)\.jpg$/.exec(
      path
    )
    if (!m) return null
    const [, kind, champId, skinId] = m
    type Skin = { id: number; splashPath?: string; tilePath?: string; chromas?: { id: number }[] }
    try {
      const champ = await getJson<{ skins: Skin[] }>(
        `/lol-game-data/assets/v1/champions/${champId}.json`
      )
      const id = Number(skinId)
      const skin =
        champ.skins.find((s) => s.id === id) ??
        champ.skins.find((s) => s.chromas?.some((c) => c.id === id)) ??
        champ.skins[0]
      return (kind === 'splashes' ? skin?.splashPath : skin?.tilePath) ?? null
    } catch {
      return null
    }
  }

  private attach(backend: LcuBackend): LcuBackend {
    backend.on('status', (s: LcuStatus) => this.emit('status', s))
    backend.on('event', (e: LcuEvent) => this.emit('event', e))
    return backend
  }
}
