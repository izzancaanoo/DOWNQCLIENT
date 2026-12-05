import { net } from 'electron'
import type { ChampionSummary, Item } from '../../../shared/types'
import { isPlayableChampion } from '../../../shared/champions'
import type { RawResponse } from '../http'
import { pick, POSITION_ROLES, type Pos } from './util'

const CDRAGON = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default'
export const GAME_DATA = '/lol-game-data/assets/'

interface SkinInfo {
  id: number
  name: string
  chromas?: { id: number; name: string; chromaPath?: string; colors?: string[] }[]
}

/**
 * Datos del juego desde CommunityDragon, que replica las rutas `/lol-game-data/assets/*`
 * de la LCU. Todo se cachea en memoria.
 */
export class GameData {
  private cache = new Map<string, Promise<unknown>>()
  private champs: Promise<ChampionSummary[]> | null = null

  url(path: string): string {
    return `${CDRAGON}/${path.slice(GAME_DATA.length).toLowerCase()}`
  }

  json<T>(path: string): Promise<T> {
    let p = this.cache.get(path)
    if (!p) {
      p = net.fetch(this.url(path)).then((r) => {
        if (!r.ok) throw new Error(`CommunityDragon ${r.status} en ${path}`)
        return r.json()
      })
      p.catch(() => this.cache.delete(path))
      this.cache.set(path, p)
    }
    return p as Promise<T>
  }

  async raw(path: string): Promise<RawResponse> {
    if (!path.startsWith(GAME_DATA))
      return { status: 404, contentType: 'text/plain', body: Buffer.alloc(0) }
    const res = await net.fetch(this.url(path))
    return {
      status: res.status,
      contentType: res.headers.get('content-type') ?? 'application/octet-stream',
      body: Buffer.from(await res.arrayBuffer())
    }
  }

  champions(): Promise<ChampionSummary[]> {
    if (!this.champs) {
      this.champs = this.json<ChampionSummary[]>(`${GAME_DATA}v1/champion-summary.json`).then(
        (list) => list.filter((c) => isPlayableChampion(c.id))
      )
      this.champs.catch(() => (this.champs = null))
    }
    return this.champs
  }

  async champion(id: number): Promise<ChampionSummary | undefined> {
    return (await this.champions()).find((c) => c.id === id)
  }

  /** Campeón al azar adecuado para una posición, evitando los de `exclude`. */
  async championFor(pos: Pos | null, exclude: Set<number>, allowed?: Set<number>): Promise<number> {
    const all = (await this.champions()).filter(
      (c) => !exclude.has(c.id) && (!allowed || allowed.has(c.id))
    )
    const roles = pos ? POSITION_ROLES[pos] : null
    const fit = roles ? all.filter((c) => c.roles.some((r) => roles.includes(r))) : all
    return pick(fit.length ? fit : all)?.id ?? 1
  }

  async skins(championId: number): Promise<SkinInfo[]> {
    try {
      const data = await this.json<{ skins: SkinInfo[] }>(
        `${GAME_DATA}v1/champions/${championId}.json`
      )
      return data.skins
    } catch {
      return [{ id: championId * 1000, name: 'Predeterminado' }]
    }
  }

  async items(): Promise<Map<number, Item>> {
    const list = await this.json<Item[]>(`${GAME_DATA}v1/items.json`)
    return new Map(list.map((i) => [i.id, i]))
  }
}
