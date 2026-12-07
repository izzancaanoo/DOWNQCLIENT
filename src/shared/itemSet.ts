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

interface ItemInfo {
  priceTotal?: number
  from?: number[]
}

/**
 * Build adaptada a lo que llevas: los objetos terminados que ya has comprado van primero (en el
 * orden de tu inventario, aunque no sean los de la build) y después lo que te falta de la build
 * recomendada, hasta 6. Si has comprado otras botas, las recomendadas se quitan.
 */
export function adaptBuild(
  build: ChampionBuild,
  inventory: number[],
  items: Map<number, ItemInfo>
): { order: number[]; next: number | undefined; extra: number[] } {
  const full = fullBuild(build)
  const components = new Set<number>()
  for (const it of items.values()) for (const c of it.from ?? []) components.add(c)
  const isBoots = (id: number): boolean => (items.get(id)?.from ?? []).includes(1001)
  const finished = (id: number): boolean =>
    !components.has(id) && ((items.get(id)?.priceTotal ?? 0) >= 500 || isBoots(id))
  const bought = inventory.filter((id, i) => finished(id) && inventory.indexOf(id) === i)
  const hasBoots = bought.some(isBoots)
  const rest = full.filter((id) => !bought.includes(id) && !(hasBoots && isBoots(id)))
  const order = [...bought, ...rest].slice(0, Math.max(6, bought.length))
  return {
    order,
    next: order.find((id) => !bought.includes(id)),
    extra: bought.filter((id) => !full.includes(id))
  }
}
