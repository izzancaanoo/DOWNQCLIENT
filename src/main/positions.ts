import type { ChampionPositionsResult, ChampionSummary } from '../shared/types'
import type { LcuService } from './lcu/service'
import { OpggProvider } from './builds/opgg'
import { parseCompact } from './builds/compact'

/**
 * Qué campeones se juegan en cada línea, como el filtro por posición del cliente de LoL.
 * Sale del meta de OP.GG: un campeón cuenta en una línea si al menos el 10 % de sus
 * partidas son en ella y OP.GG no lo marca como inviable ahí.
 */
const MIN_ROLE_RATE = 0.1
const TTL_MS = 6 * 60 * 60_000
const LANES: [opgg: string, key: string][] = [
  ['top', 'top'],
  ['jungle', 'jungle'],
  ['mid', 'middle'],
  ['adc', 'bottom'],
  ['support', 'utility']
]
/** Nombres de OP.GG que no se parecen al alias de la LCU. */
const SPECIAL: Record<string, string> = { wukong: 'monkeyking' }

const key = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '')

interface Entry {
  champion?: string
  is_rip?: boolean
  role_rate?: number
}

export class ChampionPositions {
  private readonly opgg: OpggProvider
  private cache: { at: number; data: Record<string, number[]> } | null = null
  private pending: Promise<ChampionPositionsResult> | null = null

  constructor(private readonly lcu: LcuService) {
    this.opgg = new OpggProvider(lcu)
  }

  get(): Promise<ChampionPositionsResult> {
    if (this.cache && Date.now() - this.cache.at < TTL_MS)
      return Promise.resolve({ ok: true, positions: this.cache.data })
    return (this.pending ??= this.load().finally(() => (this.pending = null)))
  }

  private async load(): Promise<ChampionPositionsResult> {
    try {
      const [champs, { text }] = await Promise.all([
        this.lcu.get<ChampionSummary[]>('/lol-game-data/assets/v1/champion-summary.json'),
        this.opgg.callTool('lol_list_lane_meta_champions', {
          position: 'all',
          client_app: 'DownQClient/1.0',
          desired_output_fields: LANES.map(
            ([p]) => `data.positions.${p}[].{champion,is_rip,role_rate}`
          )
        })
      ])
      const byAlias = new Map<string, number>()
      const byName = new Map<string, number>()
      for (const c of champs) {
        if (c.id <= 0) continue
        byAlias.set(key(c.alias), c.id)
        byName.set(key(c.name), c.id)
      }
      const resolve = (name: string): number | undefined => {
        const k = SPECIAL[key(name)] ?? key(name)
        const exact = byAlias.get(k) ?? byName.get(k)
        if (exact) return exact
        // «Nunu & Willump» → Nunu, «Renata Glasc» → Renata
        for (const [alias, id] of byAlias) if (alias.length > 3 && k.startsWith(alias)) return id
        return undefined
      }

      const parsed = parseCompact(text) as { data?: { positions?: Record<string, Entry[]> } }
      const lanes = parsed.data?.positions ?? {}
      const positions: Record<string, number[]> = {}
      for (const [opgg, lane] of LANES) {
        const ids = (lanes[opgg] ?? [])
          .filter((e) => e.champion && !e.is_rip && (e.role_rate ?? 0) >= MIN_ROLE_RATE)
          .map((e) => resolve(e.champion!))
          .filter((id): id is number => !!id)
        positions[lane] = [...new Set(ids)]
      }
      if (!Object.values(positions).some((l) => l.length))
        throw new Error('OP.GG no devolvió posiciones')
      this.cache = { at: Date.now(), data: positions }
      return { ok: true, positions }
    } catch (err) {
      if (this.cache) return { ok: true, positions: this.cache.data }
      return { ok: false, positions: {}, error: (err as Error).message }
    }
  }
}
