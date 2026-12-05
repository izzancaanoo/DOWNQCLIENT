import { create } from 'zustand'
import type {
  ChampionMastery,
  MatchGame,
  MatchHistory,
  RankedStats,
  SummonerProfile
} from '@shared/types'
import { lcuGet, onLcuEvent } from '@renderer/lib/lcu'
import { useLcu } from './lcu'

interface ProfileStore {
  ranked: RankedStats | null
  mastery: ChampionMastery[]
  history: MatchGame[]
  historyLoaded: boolean
  summonerProfile: SummonerProfile | null
  details: Record<number, MatchGame>
  init(): void
  load(): Promise<void>
  loadHistory(): Promise<void>
  loadDetail(gameId: number): Promise<void>
}

let initialised = false

export const useProfile = create<ProfileStore>((set, get) => ({
  ranked: null,
  mastery: [],
  history: [],
  historyLoaded: false,
  summonerProfile: null,
  details: {},

  init() {
    if (initialised) return
    initialised = true
    onLcuEvent<RankedStats>('/lol-ranked/v1/current-ranked-stats', (e) => {
      if (e.eventType !== 'Delete') set({ ranked: e.data })
    })
  },

  async load() {
    const [ranked, mastery, profile] = await Promise.allSettled([
      lcuGet<RankedStats>('/lol-ranked/v1/current-ranked-stats'),
      lcuGet<ChampionMastery[]>('/lol-champion-mastery/v1/local-player/champion-mastery'),
      lcuGet<SummonerProfile>('/lol-summoner/v1/current-summoner/summoner-profile')
    ])
    set({
      ranked: ranked.status === 'fulfilled' ? ranked.value : null,
      mastery:
        mastery.status === 'fulfilled'
          ? [...mastery.value].sort((a, b) => b.championPoints - a.championPoints)
          : [],
      summonerProfile: profile.status === 'fulfilled' ? profile.value : null
    })
    void get().loadHistory()
  },

  async loadHistory() {
    const puuid = useLcu.getState().summoner?.puuid
    if (!puuid) return
    try {
      const data = await lcuGet<MatchHistory>(
        `/lol-match-history/v1/products/lol/${puuid}/matches?begIndex=0&endIndex=19`
      )
      set({ history: data.games.games, historyLoaded: true })
    } catch {
      set({ historyLoaded: true })
    }
  },

  async loadDetail(gameId) {
    if (get().details[gameId]) return
    try {
      const game = await lcuGet<MatchGame>(`/lol-match-history/v1/games/${gameId}`)
      set({ details: { ...get().details, [gameId]: game } })
    } catch {
      /* sin detalle */
    }
  }
}))
