import { create } from 'zustand'
import type { EogStats, GameflowSession, LiveGameData, RankedQueueStats } from '@shared/types'
import { lcu, lcuGet, onLcuEvent } from '@renderer/lib/lcu'
import { toastError } from './toast'
import { useProfile } from './profile'

interface GameStore {
  session: GameflowSession | null
  live: LiveGameData | null
  eog: EogStats | null
  /** rango antes de la partida, para animar la diferencia de LP */
  rankBefore: RankedQueueStats | null
  init(): void
  onPhase(phase: string): void
  playAgain(): Promise<void>
  dismiss(): Promise<void>
}

let initialised = false
let poll: ReturnType<typeof setInterval> | null = null

export const useGame = create<GameStore>((set, get) => ({
  session: null,
  live: null,
  eog: null,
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
      set({ rankBefore: ranked?.queueMap[key] ? { ...ranked.queueMap[key] } : null, eog: null })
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
          (live) => set({ live }),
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
