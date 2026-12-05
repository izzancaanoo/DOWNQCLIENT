import type { Friend } from '@shared/types'
import { useGameData } from '@renderer/stores/gameData'

const AVAIL: Record<string, string> = {
  chat: 'Conectado',
  away: 'Ausente',
  mobile: 'En el móvil',
  offline: 'Desconectado'
}

/** Texto de estado de un amigo: «En partida · Ahri · 12 min», «En cola», «Conectado»… */
export function friendStatusText(f: Friend): string {
  if (
    f.availability === 'dnd' ||
    (f.lol.gameStatus && f.lol.gameStatus !== 'outOfGame' && f.availability !== 'offline')
  ) {
    const status = f.lol.gameStatus ?? ''
    if (status === 'inGame') {
      const champ = useGameData.getState().championById.get(Number(f.lol.championId))?.name
      const mins = f.lol.timeStamp
        ? Math.max(1, Math.round((Date.now() - Number(f.lol.timeStamp)) / 60_000))
        : 0
      return ['En partida', champ, mins ? `${mins} min` : ''].filter(Boolean).join(' · ')
    }
    if (status === 'championSelect') return 'Seleccionando campeón'
    if (status === 'inQueue') return 'En cola'
    if (status.startsWith('hosting')) return 'En una sala'
    return 'Ocupado'
  }
  return f.statusMessage && f.availability !== 'offline'
    ? f.statusMessage
    : (AVAIL[f.availability] ?? 'Desconectado')
}

export function statusGroup(f: Friend): 'online' | 'ingame' | 'away' | 'offline' {
  if (f.availability === 'offline') return 'offline'
  if (f.availability === 'dnd' || (f.lol.gameStatus && f.lol.gameStatus !== 'outOfGame'))
    return 'ingame'
  if (f.availability === 'away' || f.availability === 'mobile') return 'away'
  return 'online'
}
