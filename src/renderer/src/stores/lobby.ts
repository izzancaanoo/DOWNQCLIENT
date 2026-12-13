import { create } from 'zustand'
import { customBody, type CustomConfig } from '@shared/customGame'
import type {
  Lobby,
  LobbySearchState,
  MatchmakingSearch,
  ReadyCheck,
  ReceivedInvitation
} from '@shared/types'
import { lcu, lcuGet, onLcuEvent } from '@renderer/lib/lcu'
import { toastError } from './toast'
import { useCustomRoles } from './customRoles'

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
  createCustom(config: CustomConfig): Promise<void>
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
/** última sala vista (para no arrastrar roles de una personalizada a otra) */
let lastPartyId = ''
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
      const next = e.eventType === 'Delete' ? null : e.data
      // Los roles de personalizada solo valen para su sala (siguen durante la selección).
      if (next && (!next.gameConfig?.isCustom || next.partyId !== lastPartyId))
        useCustomRoles.getState().clear()
      if (next) lastPartyId = next.partyId
      set({ lobby: next })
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
  async createCustom(config) {
    // Si ya estás en otra sala, se sale primero: el cliente no deja crear otra encima.
    if (get().lobby) await lcu('DELETE', '/lol-lobby/v2/lobby').catch(() => {})
    try {
      await lcu('POST', '/lol-lobby/v2/lobby', customBody(config))
    } catch (err) {
      window.downq?.win.log('personalizada', 'no se pudo crear:', (err as Error).message)
      toastError(err)
    }
  },
  async createPractice() {
    window.downq?.win.log('práctica', 'creando sala', get().lobby ? '(saliendo de la actual)' : '')
    // Si ya hay una sala (p. ej. de una cola), se sale primero: el cliente no deja crear otra.
    if (get().lobby) await lcu('DELETE', '/lol-lobby/v2/lobby').catch(() => {})
    const config = (teamSize: number, extra: Record<string, unknown> = {}): unknown => ({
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
          teamSize,
          ...extra
        }
      }
    })
    // Hasta 5 jugadores para entrenar con amigos; si el cliente no lo acepta, solo.
    const variants = [config(5), config(1), config(5, { gameTypeConfig: { id: 1 } })]
    let lastErr: unknown = null
    for (const [i, body] of variants.entries()) {
      try {
        const res = await lcu<{ gameConfig?: { gameMode?: string } } | null>(
          'POST',
          '/lol-lobby/v2/lobby',
          body
        )
        window.downq?.win.log(
          'práctica',
          `sala creada (variante ${i + 1})`,
          `modo=${res?.gameConfig?.gameMode ?? '?'}`
        )
        return
      } catch (err) {
        lastErr = err
        window.downq?.win.log('práctica', `variante ${i + 1} rechazada:`, (err as Error).message)
      }
    }
    toastError(lastErr)
  },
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
