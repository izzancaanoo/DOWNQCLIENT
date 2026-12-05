import { create } from 'zustand'
import type {
  Lobby,
  LobbySearchState,
  MatchmakingSearch,
  ReadyCheck,
  ReceivedInvitation
} from '@shared/types'
import { lcu, lcuGet, onLcuEvent } from '@renderer/lib/lcu'
import { toastError } from './toast'

interface LobbyStore {
  lobby: Lobby | null
  search: MatchmakingSearch | null
  /** errores para buscar (retrasos de cola) y cuándo se recibieron, para la cuenta atrás */
  searchState: LobbySearchState | null
  searchStateAt: number
  /** invitaciones a salas de otros jugadores, pendientes de respuesta */
  invitations: ReceivedInvitation[]
  init(): void
  answerInvitation(id: string, accept: boolean): Promise<void>
  refresh(): Promise<void>
  create(queueId: number): Promise<void>
  createCustom(name: string, password: string): Promise<void>
  /** Herramienta de práctica (personalizada de un jugador en la Grieta). */
  createPractice(): Promise<void>
  leave(): Promise<void>
  setPositions(first: string, second: string): Promise<void>
  startSearch(): Promise<void>
  cancelSearch(): Promise<void>
  accept(): Promise<void>
  decline(): Promise<void>
  invite(summonerId: number): Promise<void>
}

let initialised = false
const run = (p: Promise<unknown>): Promise<void> => p.then(() => undefined).catch(toastError)

export const useLobby = create<LobbyStore>((set, get) => ({
  lobby: null,
  search: null,
  searchState: null,
  searchStateAt: 0,
  invitations: [],

  init() {
    if (initialised) return
    initialised = true
    onLcuEvent<Lobby>('/lol-lobby/v2/lobby', (e) => {
      if (e.uri !== '/lol-lobby/v2/lobby') return
      set({ lobby: e.eventType === 'Delete' ? null : e.data })
    })
    onLcuEvent<MatchmakingSearch>('/lol-matchmaking/v1/search', (e) => {
      if (e.uri !== '/lol-matchmaking/v1/search') return
      set({ search: e.eventType === 'Delete' ? null : e.data })
    })
    onLcuEvent<LobbySearchState>('/lol-lobby/v2/lobby/matchmaking/search-state', (e) =>
      set({
        searchState: e.eventType === 'Delete' ? null : e.data,
        searchStateAt: Date.now()
      })
    )
    const pending = (list: unknown): ReceivedInvitation[] =>
      Array.isArray(list)
        ? (list as ReceivedInvitation[]).filter((i) => i?.invitationId && i.state === 'Pending')
        : []
    onLcuEvent<ReceivedInvitation[]>('/lol-lobby/v2/received-invitations', (e) =>
      set({ invitations: e.eventType === 'Delete' ? [] : pending(e.data) })
    )
    void lcuGet<ReceivedInvitation[]>('/lol-lobby/v2/received-invitations')
      .then((list) => set({ invitations: pending(list) }))
      .catch(() => {})
    onLcuEvent<ReadyCheck>('/lol-matchmaking/v1/ready-check', (e) => {
      const s = get().search
      if (e.eventType === 'Delete' || !s) return
      set({ search: { ...s, readyCheck: e.data } })
    })
  },

  async refresh() {
    const [lobby, search, state] = await Promise.allSettled([
      lcuGet<Lobby>('/lol-lobby/v2/lobby'),
      lcuGet<MatchmakingSearch>('/lol-matchmaking/v1/search'),
      lcuGet<LobbySearchState>('/lol-lobby/v2/lobby/matchmaking/search-state')
    ])
    set({
      searchState: state.status === 'fulfilled' ? state.value : null,
      searchStateAt: Date.now(),
      lobby: lobby.status === 'fulfilled' ? lobby.value : null,
      search:
        search.status === 'fulfilled' && search.value?.searchState !== 'Invalid'
          ? search.value
          : null
    })
  },

  async answerInvitation(id, accept) {
    // Se quita ya de la lista; el evento del cliente confirmará el estado real.
    set({ invitations: get().invitations.filter((i) => i.invitationId !== id) })
    await run(
      lcu(
        'POST',
        `/lol-lobby/v2/received-invitations/${encodeURIComponent(id)}/${accept ? 'accept' : 'decline'}`
      )
    )
  },

  create: (queueId) => run(lcu('POST', '/lol-lobby/v2/lobby', { queueId })),
  createCustom: (name, password) =>
    run(
      lcu('POST', '/lol-lobby/v2/lobby', {
        isCustom: true,
        customGameLobby: {
          lobbyName: name,
          lobbyPassword: password,
          // mutator 6 = draft de torneo
          configuration: {
            gameMode: 'CLASSIC',
            mapId: 11,
            mutators: { id: 6 },
            teamSize: 5,
            spectatorPolicy: 'AllAllowed'
          }
        }
      })
    ),
  createPractice: () =>
    run(
      lcu('POST', '/lol-lobby/v2/lobby', {
        isCustom: true,
        customGameLobby: {
          lobbyName: 'Herramienta de práctica',
          lobbyPassword: '',
          configuration: {
            gameMode: 'PRACTICETOOL',
            gameMutator: '',
            gameServerRegion: '',
            mapId: 11,
            mutators: { id: 1 },
            spectatorPolicy: 'AllAllowed',
            // Hasta 5 jugadores: puedes invitar a tus amigos a entrenar contigo.
            teamSize: 5
          }
        }
      })
    ),
  leave: () => run(lcu('DELETE', '/lol-lobby/v2/lobby')),
  setPositions: (first, second) =>
    run(
      lcu('PUT', '/lol-lobby/v2/lobby/members/localMember/position-preferences', {
        firstPreference: first,
        secondPreference: second
      })
    ),
  startSearch: () => run(lcu('POST', '/lol-lobby/v2/lobby/matchmaking/search')),
  cancelSearch: () => run(lcu('DELETE', '/lol-lobby/v2/lobby/matchmaking/search')),
  accept: () => run(lcu('POST', '/lol-matchmaking/v1/ready-check/accept')),
  decline: () => run(lcu('POST', '/lol-matchmaking/v1/ready-check/decline')),
  invite: (summonerId) =>
    run(lcu('POST', '/lol-lobby/v2/lobby/invitations', [{ toSummonerId: summonerId }]))
}))
