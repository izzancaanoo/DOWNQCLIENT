import { isPlayableChampion } from '@shared/champions'
import { create } from 'zustand'
import type { ChampionSummary, Item, Perk, PerkStyle, SummonerSpell } from '@shared/types'
import { api, lcuGet } from '@renderer/lib/lcu'

const GD = '/lol-game-data/assets/v1'

interface GameDataStore {
  ready: boolean
  loading: boolean
  error: string | null
  champions: ChampionSummary[]
  championById: Map<number, ChampionSummary>
  spells: SummonerSpell[]
  spellById: Map<number, SummonerSpell>
  perkById: Map<number, Perk>
  styles: PerkStyle[]
  styleById: Map<number, PerkStyle>
  itemById: Map<number, Item>
  /** alias interno ("MonkeyKing") → campeón */
  championByAlias: Map<string, ChampionSummary>
  /** campeones que se juegan en cada línea (top, jungle, middle, bottom, utility); null = sin datos */
  positions: Map<string, Set<number>> | null
  load(): Promise<void>
  loadPositions(): Promise<void>
}

/** Datos estáticos del juego (campeones, hechizos, runas) leídos de la LCU. */
export const useGameData = create<GameDataStore>((set, get) => ({
  ready: false,
  loading: false,
  error: null,
  champions: [],
  championById: new Map(),
  spells: [],
  spellById: new Map(),
  perkById: new Map(),
  styles: [],
  styleById: new Map(),
  itemById: new Map(),
  championByAlias: new Map(),
  positions: null,

  async load() {
    if (get().ready || get().loading) return
    set({ loading: true, error: null })
    try {
      const [champions, spells, perks, styles, items] = await Promise.all([
        lcuGet<ChampionSummary[]>(`${GD}/champion-summary.json`),
        lcuGet<SummonerSpell[]>(`${GD}/summoner-spells.json`),
        lcuGet<Perk[]>(`${GD}/perks.json`),
        lcuGet<{ styles: PerkStyle[] } | PerkStyle[]>(`${GD}/perkstyles.json`),
        lcuGet<Item[]>(`${GD}/items.json`).catch(() => [] as Item[])
      ])
      const champs = champions
        .filter((c) => isPlayableChampion(c.id))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      const styleList = Array.isArray(styles) ? styles : styles.styles
      set({
        ready: true,
        loading: false,
        champions: champs,
        championById: new Map(champs.map((c) => [c.id, c])),
        championByAlias: new Map(champs.map((c) => [c.alias.toLowerCase(), c])),
        itemById: new Map(items.map((i) => [i.id, i])),
        spells,
        spellById: new Map(spells.map((s) => [s.id, s])),
        perkById: new Map(perks.map((p) => [p.id, p])),
        styles: styleList,
        styleById: new Map(styleList.map((s) => [s.id, s]))
      })
      void get().loadPositions()
    } catch (err) {
      set({ loading: false, error: (err as Error).message })
    }
  },

  async loadPositions() {
    if (get().positions) return
    const r = await api.champions.positions().catch(() => null)
    if (!r?.ok) return
    set({
      positions: new Map(Object.entries(r.positions).map(([lane, ids]) => [lane, new Set(ids)]))
    })
  }
}))
