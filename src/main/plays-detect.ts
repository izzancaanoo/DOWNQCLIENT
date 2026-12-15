import type { LiveEvent, LiveGameData, LivePlayer } from '../shared/types'

/**
 * Detector de jugadas para DownQClipper (el bot de Twitch del torneo).
 *
 * Lee lo mismo que el overlay: la Live Client Data API oficial de Riot (/liveclientdata/allgamedata),
 * que el propio juego sirve en este PC. Solo mira los eventos de la partida; no lee memoria ni
 * toca el juego. Sin dependencias de Electron para poder probarlo aparte.
 *
 * Jugadas que merecen clip (del jugador que usa el cliente):
 *  - Triple, quadra y pentakill.
 *  - Robo de Barón, dragón, Heraldo, larvas o Atakhan.
 *  - Ace de su equipo en el que ha participado (kill o asistencia en los 15 s anteriores).
 *  - Primera sangre.
 *  - Racha de muertes: 3 o más en 5 minutos de partida (los fails también se clipean).
 */

export type PlayKind =
  'PENTAKILL' | 'QUADRAKILL' | 'TRIPLEKILL' | 'STEAL' | 'ACE' | 'FIRST_BLOOD' | 'DEATH_STREAK'

export interface DetectedPlay {
  kind: PlayKind
  gameId: string
  eventId: number
  gameTime: number
  champion?: string
  objective?: string
  count?: number
}

/** Los campos que la Live Client Data API manda y el tipo LiveEvent no recoge. */
type RawEvent = LiveEvent & { Stolen?: string | boolean; AcingTeam?: string }

const MULTIKILL: Record<number, PlayKind> = { 3: 'TRIPLEKILL', 4: 'QUADRAKILL', 5: 'PENTAKILL' }
const OBJECTIVES: Record<string, string> = {
  BaronKill: 'Baron',
  DragonKill: 'Dragon',
  HeraldKill: 'Herald',
  HordeKill: 'Horde',
  AtakhanKill: 'Atakhan'
}
const DEATH_WINDOW_S = 300
const DEATH_STREAK_MIN = 3
const ACE_PARTICIPATION_S = 15

/** Nombres de la API: según la versión vienen como «Nombre#TAG», «Nombre» o el nombre de invocador. */
function norm(name: string | undefined): string {
  return String(name ?? '')
    .trim()
    .toLowerCase()
}
function baseName(name: string | undefined): string {
  return norm(name).split('#')[0]
}

export class PlayDetector {
  private gameKey: string | null = null
  private gameId = ''
  private lastEventId = -1
  private deaths: number[] = []
  private lastStreakAt = -Infinity
  private participations: number[] = []

  /**
   * Recibe una lectura de allgamedata y devuelve las jugadas nuevas.
   * La primera lectura de cada partida solo aprende: si el cliente se abre a mitad de partida,
   * no clipea lo que ya pasó.
   */
  feed(data: LiveGameData, gameId?: string): DetectedPlay[] {
    const events = (data.events?.Events ?? []) as RawEvent[]
    const me = this.identify(data)
    if (!me) return []

    // Partida nueva: cambia el id, o los eventos vuelven a empezar.
    // Si una lectura no trae el id (fallo puntual de la LCU), se sigue con la partida actual.
    const key = gameId ?? this.gameKey ?? ''
    const maxId = events.reduce((m, e) => Math.max(m, e.EventID), -1)
    if (this.gameKey === null || key !== this.gameKey || maxId < this.lastEventId) {
      this.reset(key || `local-${Date.now().toString(36)}`, key)
      this.lastEventId = maxId
      return []
    }

    const out: DetectedPlay[] = []
    const names = new Set(
      [
        norm(me.player.riotIdGameName),
        norm(me.player.summonerName),
        norm(me.riotId),
        baseName(me.riotId)
      ].filter(Boolean)
    )
    const isMe = (n?: string): boolean => names.has(norm(n)) || names.has(baseName(n))
    const champion = me.player.championName || undefined

    for (const e of events) {
      if (e.EventID <= this.lastEventId) continue
      const t = e.EventTime
      const base = { gameId: this.gameId, eventId: e.EventID, gameTime: Math.round(t), champion }

      switch (e.EventName) {
        case 'Multikill': {
          const kind = MULTIKILL[Math.min(5, e.KillStreak ?? 0)]
          if (kind && isMe(e.KillerName)) out.push({ kind, ...base })
          break
        }
        case 'ChampionKill':
          if (isMe(e.KillerName) || (e.Assisters ?? []).some(isMe)) this.participations.push(t)
          if (isMe(e.VictimName)) {
            this.deaths = [...this.deaths.filter((d) => t - d <= DEATH_WINDOW_S), t]
            if (this.deaths.length >= DEATH_STREAK_MIN && t - this.lastStreakAt > DEATH_WINDOW_S) {
              this.lastStreakAt = t
              out.push({ kind: 'DEATH_STREAK', count: this.deaths.length, ...base })
            }
          }
          break
        case 'FirstBlood':
          if (isMe(e.Recipient)) out.push({ kind: 'FIRST_BLOOD', ...base })
          break
        case 'Ace': {
          const myTeam = me.player.team
          const ours = e.AcingTeam ? e.AcingTeam === myTeam : isMe(e.Acer)
          const took = this.participations.some((p) => t - p <= ACE_PARTICIPATION_S && p <= t)
          if (ours && took) out.push({ kind: 'ACE', ...base })
          break
        }
        default: {
          const objective = OBJECTIVES[e.EventName]
          const stolen = e.Stolen === true || String(e.Stolen).toLowerCase() === 'true'
          if (objective && stolen && isMe(e.KillerName)) {
            out.push({
              kind: 'STEAL',
              objective: e.DragonType === 'Elder' ? 'Elder' : objective,
              ...base
            })
          }
        }
      }
    }
    this.lastEventId = Math.max(this.lastEventId, maxId)
    return out
  }

  private reset(gameId: string, key: string): void {
    this.gameKey = key
    this.gameId = gameId
    this.lastEventId = -1
    this.deaths = []
    this.lastStreakAt = -Infinity
    this.participations = []
  }

  private identify(data: LiveGameData): { player: LivePlayer; riotId: string } | null {
    const riotId = data.activePlayer?.riotId || data.activePlayer?.summonerName || ''
    if (!riotId) return null
    const player = data.allPlayers?.find(
      (p) =>
        norm(p.summonerName) === norm(riotId) ||
        baseName(p.summonerName) === baseName(riotId) ||
        norm(p.riotIdGameName) === baseName(riotId)
    )
    return player ? { player, riotId } : null
  }
}
