import { useEffect, useState } from 'react'
import type { BuildsResult, ChampionBuild, RunePage } from '@shared/types'
import { useSettings } from '@renderer/stores/settings'
import { api, lcu, lcuGet } from './lcu'

export const PAGE_PREFIX = 'DownQ · '

/**
 * Importa las runas de una build. Reutiliza siempre la página «DownQ · …» para no
 * tocar tus páginas; si aún no existe y no queda hueco, avisa en vez de borrar nada.
 */
export async function applyRunes(build: ChampionBuild, championName: string): Promise<void> {
  const pages = await lcuGet<RunePage[]>('/lol-perks/v1/pages')
  const body = {
    name: `${PAGE_PREFIX}${championName}`,
    primaryStyleId: build.runes.primaryStyleId,
    subStyleId: build.runes.subStyleId,
    selectedPerkIds: build.runes.selectedPerkIds,
    current: true
  }
  const own = pages.find((p) => p.isEditable && p.name.startsWith(PAGE_PREFIX))
  if (own) {
    await lcu('PUT', `/lol-perks/v1/pages/${own.id}`, { ...own, ...body })
    await lcu('PUT', '/lol-perks/v1/currentpage', own.id)
    return
  }
  try {
    await lcu('POST', '/lol-perks/v1/pages', body)
  } catch {
    throw new Error(
      'No quedan páginas de runas libres. Borra una y DownQ la reutilizará a partir de ahora.'
    )
  }
}

const FLASH = 4
const FLASH_KEY = 'dq-flash-key'

/** Tecla en la que sueles llevar Destello: 'D' (spell1) o 'F' (spell2). */
function flashSlot(
  current: { spell1Id?: number; spell2Id?: number } | undefined
): 'D' | 'F' | null {
  let slot: 'D' | 'F' | null = null
  if (current?.spell1Id === FLASH) slot = 'D'
  else if (current?.spell2Id === FLASH) slot = 'F'
  try {
    if (slot) localStorage.setItem(FLASH_KEY, slot)
    else slot = (localStorage.getItem(FLASH_KEY) as 'D' | 'F' | null) ?? null
  } catch {
    /* sin almacenamiento */
  }
  return slot
}

/**
 * Pone los hechizos de la build respetando en qué tecla llevas Destello (la que tienes ahora
 * en la selección o, si no lo llevas, la última que usaste).
 */
export async function applySpells(build: ChampionBuild): Promise<unknown> {
  let [d, f] = build.spells
  const session = await lcuGet<{
    localPlayerCellId: number
    myTeam: { cellId: number; spell1Id?: number; spell2Id?: number }[]
  }>('/lol-champ-select/v1/session').catch(() => null)
  const me = session?.myTeam.find((p) => p.cellId === session.localPlayerCellId)
  const fixed = useSettings.getState().flashKey
  const slot = fixed === 'auto' ? flashSlot(me) : fixed
  if ((slot === 'F' && d === FLASH) || (slot === 'D' && f === FLASH)) [d, f] = [f, d]
  return lcu('PATCH', '/lol-champ-select/v1/session/my-selection', { spell1Id: d, spell2Id: f })
}

interface ItemSetsDoc {
  accountId: number
  itemSets: { uid?: string }[]
  timestamp: number
}

/** Guarda la build como conjunto de objetos: aparece en la tienda del juego. */
export async function sendItemSet(
  build: ChampionBuild,
  summonerId: number,
  championName: string
): Promise<void> {
  const path = `/lol-item-sets/v1/item-sets/${summonerId}/sets`
  const doc = await lcuGet<ItemSetsDoc>(path)
  const uid = `downq-${build.championId}-${build.role}`
  const block = (
    type: string,
    ids: number[]
  ): { type: string; items: { id: string; count: number }[] } => ({
    type,
    items: ids.filter(Boolean).map((id) => ({ id: String(id), count: 1 }))
  })
  const set = {
    uid,
    title: `${PAGE_PREFIX}${championName}`,
    associatedChampions: [build.championId],
    associatedMaps: [11],
    map: 'any',
    mode: 'any',
    type: 'custom',
    sortrank: 0,
    startedFrom: 'blank',
    preferredItemSlots: [],
    blocks: [
      block('Inicio', build.items.starter),
      block('Botas', [build.items.boots]),
      block('Núcleo', build.items.core),
      block('Situacionales', build.items.situational)
    ]
  }
  await lcu('PUT', path, {
    ...doc,
    itemSets: [...(doc.itemSets ?? []).filter((s) => s.uid !== uid), set],
    timestamp: Date.now()
  })
}

// ───────────── importación automática al fijar ─────────────

export function autoImportEnabled(): boolean {
  return useSettings.getState().autoImport
}

export function setAutoImport(on: boolean): void {
  useSettings.getState().set({ autoImport: on })
}

/** Builds de un campeón y posición (se recargan al cambiar cualquiera de los dos). */
export function useBuilds(
  championId: number,
  role: string
): { result: BuildsResult | null; loading: boolean } {
  const key = `${championId}:${role}`
  const [state, setState] = useState<{ key: string; result: BuildsResult | null }>({
    key: '',
    result: null
  })
  useEffect(() => {
    if (!championId) return
    let alive = true
    void api.builds.get(championId, role).then((result) => alive && setState({ key, result }))
    return () => {
      alive = false
    }
  }, [championId, role, key])
  const fresh = state.key === key
  return { result: fresh ? state.result : null, loading: !!championId && !fresh }
}
