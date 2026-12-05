import type { ChampionBuild } from './types'

export const ITEM_SET_PREFIX = 'DownQ · '
const CONTROL_WARD = 2055

interface Block {
  type: string
  items: { id: string; count: number }[]
}

export interface ItemSetsDoc {
  accountId: number
  itemSets: { uid?: string }[]
  timestamp: number
}

/** Orden de compra de la build completa: primer objeto, botas y el resto. */
export function fullBuild(build: ChampionBuild): number[] {
  const core = build.items.core.filter(Boolean)
  return [core[0], ...(build.items.boots ? [build.items.boots] : []), ...core.slice(1)].filter(
    (id): id is number => !!id
  )
}

/**
 * Conjunto de objetos de la tienda para una build. `valid` descarta objetos que no existen en
 * el parche actual (si una id no es válida, el juego puede ignorar el bloque entero).
 */
export function makeItemSet(
  build: ChampionBuild,
  championName: string,
  valid: (id: number) => boolean = () => true
): Record<string, unknown> {
  const block = (type: string, ids: number[]): Block | null => {
    const counts = new Map<number, number>()
    for (const id of ids) if (id > 0 && valid(id)) counts.set(id, (counts.get(id) ?? 0) + 1)
    const items = [...counts].map(([id, count]) => ({ id: String(id), count }))
    return items.length ? { type, items } : null
  }
  const full = fullBuild(build)
  const blocks = [
    block('Inicio', build.items.starter),
    block('Build completa (en orden)', full),
    block(
      'Situacionales',
      build.items.situational.filter((id) => !full.includes(id))
    ),
    block('Consumibles', [2003, CONTROL_WARD])
  ].filter((b): b is Block => !!b)
  return {
    uid: `downq-${build.championId}-${build.role}`,
    title: `${ITEM_SET_PREFIX}${championName}`,
    associatedChampions: [build.championId],
    associatedMaps: [11],
    map: 'any',
    mode: 'any',
    type: 'custom',
    sortrank: 0,
    startedFrom: 'blank',
    preferredItemSlots: [],
    blocks
  }
}

/** Documento de conjuntos con el de la build añadido (sustituye al de DownQ de ese campeón). */
export function withItemSet(doc: ItemSetsDoc, set: Record<string, unknown>): ItemSetsDoc {
  const champs = set.associatedChampions as number[]
  const others = (doc.itemSets ?? []).filter((s) => {
    const o = s as { uid?: string; title?: string; associatedChampions?: number[] }
    if (o.uid === set.uid) return false
    const sameChamp = o.associatedChampions?.some((c) => champs.includes(c))
    return !(sameChamp && o.title?.startsWith(ITEM_SET_PREFIX))
  })
  return { ...doc, itemSets: [...others, set], timestamp: Date.now() }
}
