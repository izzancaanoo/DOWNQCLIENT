import { create } from 'zustand'
import type { GameflowPhase, LcuStatus, Summoner } from '@shared/types'
import { api, lcuGet, onLcuEvent } from '@renderer/lib/lcu'

interface LcuStore {
  status: LcuStatus
  phase: GameflowPhase
  summoner: Summoner | null
  init(): void
  setMock(enabled: boolean): Promise<void>
}

let initialised = false

export const useLcu = create<LcuStore>((set) => {
  const refresh = async (): Promise<void> => {
    const [phase, summoner] = await Promise.allSettled([
      lcuGet<GameflowPhase>('/lol-gameflow/v1/gameflow-phase'),
      lcuGet<Summoner>('/lol-summoner/v1/current-summoner')
    ])
    set({
      phase: phase.status === 'fulfilled' ? phase.value : 'None',
      summoner: summoner.status === 'fulfilled' ? summoner.value : null
    })
  }

  const applyStatus = (status: LcuStatus): void => {
    set({ status })
    if (status.state === 'connected') void refresh()
    else set({ phase: 'None', summoner: null })
  }

  return {
    status: { state: 'searching', mock: false },
    phase: 'None',
    summoner: null,

    init() {
      if (initialised) return
      initialised = true
      api.lcu.onStatus(applyStatus)
      void api.lcu.status().then(applyStatus)
      onLcuEvent<GameflowPhase>('/lol-gameflow/v1/gameflow-phase', (e) =>
        set({ phase: e.data ?? 'None' })
      )
      onLcuEvent<Summoner>('/lol-summoner/v1/current-summoner', (e) => {
        if (e.eventType !== 'Delete') set({ summoner: e.data })
      })
    },

    async setMock(enabled) {
      applyStatus(await api.lcu.setMock(enabled))
    }
  }
})
