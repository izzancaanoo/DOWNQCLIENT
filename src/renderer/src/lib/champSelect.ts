import type {
  ChampSelectAction,
  ChampSelectPlayer,
  ChampSelectSession,
  ChampSelectTrade
} from '@shared/types'

export const POSITION_LABEL: Record<string, string> = {
  top: 'Top',
  jungle: 'Jungla',
  middle: 'Mid',
  bottom: 'ADC',
  utility: 'Support'
}

/** Valor de «selected» para banear a nadie (en la LCU se fija la acción con championId 0). */
export const NO_BAN = -1

export const flatActions = (s: ChampSelectSession): ChampSelectAction[] => s.actions.flat()

/** Misma regla que el main: acción en curso del jugador local, o su pick si estamos en planificación. */
export function myAction(s: ChampSelectSession): ChampSelectAction | null {
  const mine = flatActions(s).filter((a) => a.actorCellId === s.localPlayerCellId && !a.completed)
  // En planificación el cliente de LoL marca el baneo como «en curso», pero solo se declara el pick.
  if (s.timer.phase === 'PLANNING') return mine.find((a) => a.type === 'pick') ?? null
  return mine.find((a) => a.isInProgress) ?? null
}

export function localPlayer(s: ChampSelectSession): ChampSelectPlayer | undefined {
  return s.myTeam.find((p) => p.cellId === s.localPlayerCellId)
}

export type CellState = 'idle' | 'banning' | 'picking' | 'hovering' | 'locked'

export interface CellView {
  player: ChampSelectPlayer
  championId: number
  state: CellState
  isLocal: boolean
}

/** Estado visual de cada jugador. */
export function cellView(s: ChampSelectSession, player: ChampSelectPlayer): CellView {
  const actions = flatActions(s).filter((a) => a.actorCellId === player.cellId)
  const locked = actions.some((a) => a.type === 'pick' && a.completed)
  const active = s.timer.phase === 'PLANNING' ? undefined : actions.find((a) => a.isInProgress)
  let state: CellState = 'idle'
  if (locked) state = 'locked'
  else if (active?.type === 'ban') state = 'banning'
  else if (active?.type === 'pick') state = 'picking'
  else if (player.championPickIntent) state = 'hovering'
  const hover = active?.type === 'pick' ? active.championId : 0
  return {
    player,
    championId: player.championId || hover || player.championPickIntent,
    state,
    isLocal: player.cellId === s.localPlayerCellId
  }
}

export interface BanSlot {
  championId: number
  pending: boolean
  /** baneo rival ya hecho pero aún sin revelar (clasificatoria) */
  hidden: boolean
}

/** ¿Hay una revelación de baneos pendiente? (clasificatoria: los 10 banean a la vez) */
export function bansHidden(s: ChampSelectSession): boolean {
  const reveal = flatActions(s).find((a) => a.type === 'ten_bans_reveal')
  return !!reveal && !reveal.completed
}

/** Baneos por equipo a partir de las acciones (sirve para draft normal, clasificatoria y torneo). */
export function teamBans(s: ChampSelectSession, ally: boolean): BanSlot[] {
  const hiddenPhase = bansHidden(s)
  const bans = flatActions(s).filter((a) => a.type === 'ban' && a.isAllyAction === ally)
  if (!bans.length) {
    const list = ally ? s.bans.myTeamBans : s.bans.theirTeamBans
    return list.map((championId) => ({ championId, pending: false, hidden: false }))
  }
  return bans.map((a) => ({
    championId: a.completed || (ally && a.isInProgress) ? a.championId : 0,
    pending: !a.completed,
    hidden: a.completed && !ally && hiddenPhase
  }))
}

/** ¿Es una selección de clasificatoria/reclutamiento (baneos simultáneos)? */
export function isRankedDraft(s: ChampSelectSession): boolean {
  return flatActions(s).some((a) => a.type === 'ten_bans_reveal')
}

/** Campeones ya fijados o baneados (no seleccionables). */
export function takenChampions(s: ChampSelectSession): Set<number> {
  return new Set(
    flatActions(s)
      .filter((a) => a.completed && a.championId > 0)
      .map((a) => a.championId)
  )
}

/** ¿Quién está actuando ahora? Para el texto del encabezado. */
export function activeSide(s: ChampSelectSession): 'me' | 'ally' | 'enemy' | null {
  const active = flatActions(s).filter((a) => a.isInProgress)
  if (!active.length) return null
  if (active.every((a) => a.type === 'ten_bans_reveal')) return null
  if (active.some((a) => a.actorCellId === s.localPlayerCellId)) return 'me'
  return active.some((a) => a.isAllyAction) ? 'ally' : 'enemy'
}

/**
 * Quién va después del turno actual: los jugadores del siguiente grupo de acciones (pick o
 * baneo) que aún no ha empezado.
 */
export function nextActors(s: ChampSelectSession): { cells: Set<number>; type: string | null } {
  const groups = s.actions.filter((g) => g.some((a) => a.type === 'pick' || a.type === 'ban'))
  const current = groups.findIndex((g) => g.some((a) => a.isInProgress))
  const next = groups.slice(current + 1).find((g) => g.some((a) => !a.completed && !a.isInProgress))
  if (current < 0 || !next) return { cells: new Set(), type: null }
  return {
    cells: new Set(next.filter((a) => !a.completed).map((a) => a.actorCellId)),
    type: next[0]?.type ?? null
  }
}

export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Turno de selección (1.º, 2.º…) de cada aliado, según el orden de las acciones de pick. */
export function allyPickOrder(s: ChampSelectSession): Map<number, number> {
  const allies = new Set(s.myTeam.map((p) => p.cellId))
  const order = new Map<number, number>()
  for (const a of flatActions(s))
    if (a.type === 'pick' && allies.has(a.actorCellId) && !order.has(a.actorCellId))
      order.set(a.actorCellId, order.size + 1)
  return order
}

export type SwapKind = 'trade' | 'position' | 'pickOrder'
export const SWAP_PATH: Record<SwapKind, string> = {
  trade: 'trades',
  position: 'position-swaps',
  pickOrder: 'pick-order-swaps'
}
export const swapList = (s: ChampSelectSession, kind: SwapKind): ChampSelectTrade[] =>
  (kind === 'trade' ? s.trades : kind === 'position' ? s.positionSwaps : s.pickOrderSwaps) ?? []

/** Primera petición entrante (de campeón, rol o turno) pendiente de respuesta. */
export function incomingSwap(
  s: ChampSelectSession
): { kind: SwapKind; swap: ChampSelectTrade } | null {
  for (const kind of ['trade', 'position', 'pickOrder'] as SwapKind[]) {
    const swap = swapList(s, kind).find((t) => t.state === 'RECEIVED')
    if (swap) return { kind, swap }
  }
  return null
}

/**
 * Lista de campeones permitidos (pickable/bannable) solo si parece fiable: si casi no
 * coincide con los campeones conocidos, se ignora y decide el cliente de LoL al confirmar.
 */
export function trustedIds(ids: Set<number>, known: { id: number }[]): Set<number> {
  if (!ids.size) return ids
  let hits = 0
  for (const c of known) if (ids.has(c.id)) hits++
  return hits >= Math.min(10, known.length) ? ids : new Set()
}
