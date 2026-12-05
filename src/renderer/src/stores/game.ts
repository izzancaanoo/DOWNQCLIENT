import { create } from 'zustand'
import type { EogStats, GameflowSession, LiveGameData, RankedQueueStats } from '@shared/types'
import { lcu, lcuGet, onLcuEvent } from '@renderer/lib/lcu'
import { toastError } from './toast'
import { useProfile } from './profile'
import { useGameData } from './gameData'
import { BountyTracker, type Bounties } from '@renderer/screens/game/bounty'

/** Estado de un jugador en un momento de la partida (para las gráficas del final). */
export interface TimelineStat {
  /** oro en objetos (la API de Riot no da el oro total de los demás) */
  gold: number
  cs: number
  level: number
  kills: number
  deaths: number
  assists: number
}

export interface GameTimeline {
  players: { key: string; name: string; champion: string; team: 'ORDER' | 'CHAOS' }[]
  /** jugador local */
  local: string | null
  points: { t: number; stats: Record<string, TimelineStat> }[]
}

const playerKey = (p: LiveGameData['allPlayers'][number]): string =>
  (p.riotIdGameName ?? p.summonerName.split('#')[0]).toLowerCase()

/** Apunta cómo va la partida cada 30 s de juego. */
function record(prev: GameTimeline | null, live: LiveGameData): GameTimeline {
  const t = live.gameData.gameTime
  const last = prev?.points[prev.points.length - 1]
  // Partida nueva (el tiempo vuelve a empezar): se empieza de cero.
  const base = prev && last && t >= last.t ? prev : null
  if (base && last && t - last.t < 30) return base
  const itemById = useGameData.getState().itemById
  const localName = (live.activePlayer.riotId ?? live.activePlayer.summonerName ?? '')
    .split('#')[0]
    .toLowerCase()
  const stats: Record<string, TimelineStat> = {}
  for (const p of live.allPlayers) {
    stats[playerKey(p)] = {
      gold: p.items.reduce(
        (n, it) =>
          n + ((itemById.get(it.itemID)?.priceTotal ?? 0) || it.price || 0) * (it.count || 1),
        0
      ),
      cs: p.scores.creepScore,
      level: p.level,
      kills: p.scores.kills,
      deaths: p.scores.deaths,
      assists: p.scores.assists
    }
  }
  return {
    players: live.allPlayers.map((p) => ({
      key: playerKey(p),
      name: p.riotIdGameName ?? p.summonerName.split('#')[0],
      champion: p.championName,
      team: p.team
    })),
    local: live.allPlayers.some((p) => playerKey(p) === localName) ? localName : null,
    points: [...(base?.points ?? []), { t, stats }]
  }
}

interface GameStore {
  session: GameflowSession | null
  live: LiveGameData | null
  eog: EogStats | null
  /** evolución de la última partida, para las gráficas */
  timeline: GameTimeline | null
  /** shutdown de cada jugador y oro de cada asesinato (estimados) */
  bounties: Bounties | null
  /** rango antes de la partida, para animar la diferencia de LP */
  rankBefore: RankedQueueStats | null
  init(): void
  onPhase(phase: string): void
  playAgain(): Promise<void>
  dismiss(): Promise<void>
}

let initialised = false
let poll: ReturnType<typeof setInterval> | null = null
let tracker = new BountyTracker()

export const useGame = create<GameStore>((set, get) => ({
  session: null,
  live: null,
  eog: null,
  timeline: null,
  bounties: null,
  rankBefore: null,

  init() {
    if (initialised) return
    initialised = true
    onLcuEvent<GameflowSession>('/lol-gameflow/v1/session', (e) => {
      if (e.eventType !== 'Delete') set({ session: e.data })
    })
    onLcuEvent<EogStats>('/lol-end-of-game/v1/eog-stats-block', (e) => {
      if (e.eventType !== 'Delete') set({ eog: e.data })
    })
  },

  onPhase(phase) {
    if (phase === 'ChampSelect') {
      const ranked = useProfile.getState().ranked
      const queueId = get().session?.gameData.queue.id
      const key = queueId === 440 ? 'RANKED_FLEX_SR' : 'RANKED_SOLO_5x5'
      set({
        rankBefore: ranked?.queueMap[key] ? { ...ranked.queueMap[key] } : null,
        eog: null,
        timeline: null,
        bounties: null
      })
      tracker = new BountyTracker()
    }
    if (['GameStart', 'InProgress', 'ChampSelect', 'EndOfGame'].includes(phase)) {
      void lcuGet<GameflowSession>('/lol-gameflow/v1/session').then(
        (session) => set({ session }),
        () => {}
      )
    }
    if (phase === 'InProgress' && !poll) {
      const tick = (): void => {
        lcuGet<LiveGameData>('/liveclientdata/allgamedata').then(
          (live) =>
            set({
              live,
              timeline: record(get().timeline, live),
              bounties: tracker.update(live)
            }),
          () => {}
        )
      }
      tick()
      poll = setInterval(tick, 1000)
    } else if (phase !== 'InProgress' && poll) {
      clearInterval(poll)
      poll = null
    }
    if (phase === 'EndOfGame') {
      void lcuGet<EogStats>('/lol-end-of-game/v1/eog-stats-block').then(
        (eog) => set({ eog }),
        () => {}
      )
      void useProfile.getState().load()
    }
    if (phase === 'None' || phase === 'Lobby') set({ live: null })
  },

  playAgain: () => lcu('POST', '/lol-lobby/v2/play-again').then(() => undefined, toastError),
  dismiss: () =>
    lcu('POST', '/lol-end-of-game/v1/state/dismiss-stats').then(() => undefined, toastError)
}))
