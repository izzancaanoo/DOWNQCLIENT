import type {
  BuildsResult,
  ChampionBuild,
  ChampionSummary,
  Item,
  PerkStyle
} from '../../shared/types'
import type { LcuService } from '../lcu/service'
import { BOOTS, ITEM_POOLS, KEYSTONE_STYLE, KEYSTONES } from '../lcu/mock/history'
import { POSITION_SPELLS, type Pos } from '../lcu/mock/util'
import { OpggProvider } from './opgg'
import { buildSize } from '../../shared/itemSet'

/**
 * Fuente de builds populares. El cliente solo depende de esta interfaz, así que
 * añadir otra fuente (Mobalytics u otra) no toca la interfaz de usuario.
 */
export interface BuildProvider {
  readonly name: string
  builds(championId: number, role: Pos): Promise<ChampionBuild[]>
}

const ROLES: Pos[] = ['top', 'jungle', 'middle', 'bottom', 'utility']
const GD = '/lol-game-data/assets/v1'

export function normalizeRole(role: string): Pos | null {
  const r = role.toLowerCase()
  if (r === 'mid') return 'middle'
  if (r === 'support' || r === 'supp') return 'utility'
  if (r === 'adc' || r === 'bot') return 'bottom'
  return (ROLES as string[]).includes(r) ? (r as Pos) : null
}

/** Generador pseudoaleatorio con semilla: la misma build para el mismo campeón y rol. */
function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

/**
 * Builds de ejemplo para el modo demo: páginas de runas válidas y objetos reales del
 * parche, generados de forma determinista. Siempre van marcadas como «Ejemplo».
 */
export class SampleProvider implements BuildProvider {
  readonly name = 'Ejemplo'

  constructor(private readonly lcu: LcuService) {}

  async builds(championId: number, role: Pos): Promise<ChampionBuild[]> {
    const [stylesRaw, items, champs] = await Promise.all([
      this.lcu.get<{ styles: PerkStyle[] } | PerkStyle[]>(`${GD}/perkstyles.json`),
      this.lcu.get<Item[]>(`${GD}/items.json`),
      this.lcu.get<ChampionSummary[]>(`${GD}/champion-summary.json`)
    ])
    const styles = Array.isArray(stylesRaw) ? stylesRaw : stylesRaw.styles
    const itemIds = new Set(items.map((i) => i.id))
    const name = champs.find((c) => c.id === championId)?.name ?? 'Campeón'
    return KEYSTONES[role].slice(0, 2).map((keystone, variant) => {
      const rnd = seeded(championId * 31 + ROLES.indexOf(role) * 7 + variant * 101)
      const pick = <T>(list: T[]): T => list[Math.floor(rnd() * list.length)]
      const primary = styles.find((s) => s.id === KEYSTONE_STYLE[keystone]) ?? styles[0]
      const sub =
        styles.find(
          (s) => s.id === pick(primary.allowedSubStyles.filter((id) => id !== primary.id))
        ) ?? styles[1]
      const rows = primary.slots.filter((s) => s.type !== 'kStatMod')
      const primaryPerks = [keystone, ...rows.slice(1).map((r) => pick(r.perks))]
      const subRows = sub.slots.filter((s) => s.type === 'kMixedRegularSplashable')
      const [r1, r2] = [...subRows.keys()].sort(() => rnd() - 0.5)
      const subPerks = [pick(subRows[r1].perks), pick(subRows[r2].perks)]
      const shards = primary.slots.filter((s) => s.type === 'kStatMod').map((s) => pick(s.perks))
      const pool = ITEM_POOLS[role].filter((id) => itemIds.has(id)).sort(() => rnd() - 0.5)
      const games = Math.round(4000 + rnd() * 40000)
      return {
        source: this.name,
        sample: true,
        championId,
        role,
        title: `${name} · ${variant === 0 ? 'Más popular' : 'Alternativa'}`,
        winRate: 0.48 + rnd() * 0.06,
        pickRate: variant === 0 ? 0.4 + rnd() * 0.3 : 0.1 + rnd() * 0.2,
        games,
        runes: {
          primaryStyleId: primary.id,
          subStyleId: sub.id,
          selectedPerkIds: [...primaryPerks, ...subPerks, ...shards]
        },
        spells: POSITION_SPELLS[role],
        items: {
          starter: [role === 'jungle' ? 1103 : role === 'utility' ? 3865 : 1055, 2003].filter(
            (id) => itemIds.has(id)
          ),
          core: pool.slice(0, buildSize(role)),
          boots: BOOTS[role].find((id) => itemIds.has(id)) ?? 3006,
          situational: pool.slice(buildSize(role), buildSize(role) + 4)
        },
        skillOrder: role === 'jungle' || role === 'top' ? ['Q', 'E', 'W'] : ['Q', 'W', 'E']
      }
    })
  }
}

/**
 * Servicio de builds con caché. Usa OP.GG (datos reales) con el cliente real y en el
 * modo demo; en el demo, si OP.GG no responde, cae a builds de ejemplo marcadas como tales.
 */
export class BuildsService {
  private cache = new Map<string, Promise<ChampionBuild[]>>()
  private sample: SampleProvider
  private provider: BuildProvider

  constructor(private readonly lcu: LcuService) {
    this.sample = new SampleProvider(lcu)
    this.provider = new OpggProvider(lcu)
  }

  private load(provider: BuildProvider, championId: number, role: Pos): Promise<ChampionBuild[]> {
    const key = `${provider.name}:${championId}:${role}`
    let p = this.cache.get(key)
    if (!p) {
      p = provider.builds(championId, role)
      p.catch(() => this.cache.delete(key))
      this.cache.set(key, p)
      // Las estadísticas cambian con el parche: no se guardan más de una hora.
      setTimeout(() => this.cache.delete(key), 3_600_000)
    }
    return p
  }

  async get(championId: number, roleRaw: string): Promise<BuildsResult> {
    const role = normalizeRole(roleRaw) ?? 'middle'
    try {
      return { ok: true, builds: await this.load(this.provider, championId, role) }
    } catch (err) {
      if (this.lcu.status.mock) {
        try {
          return { ok: true, builds: await this.load(this.sample, championId, role) }
        } catch {
          /* sin datos de ejemplo */
        }
      }
      return {
        ok: false,
        builds: [],
        error: `No se pudieron cargar las builds de OP.GG: ${(err as Error).message}`
      }
    }
  }
}
