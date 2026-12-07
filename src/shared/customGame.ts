/** Opciones de las partidas personalizadas (las mismas que ofrece el cliente de LoL). */

export type CustomMap = 11 | 12
export type PickMutator = 1 | 2 | 4 | 6
export type SpectatorPolicy = 'AllAllowed' | 'LobbyAllowed' | 'FriendsAllowed' | 'NotAllowed'

export interface CustomConfig {
  name: string
  password: string
  mapId: CustomMap
  pick: PickMutator
  teamSize: number
  spectators: SpectatorPolicy
}

export const CUSTOM_MAPS: { id: CustomMap; gameMode: string; label: string; art: number }[] = [
  { id: 11, gameMode: 'CLASSIC', label: 'Grieta del Invocador', art: 202 },
  { id: 12, gameMode: 'ARAM', label: 'Abismo de los Lamentos', art: 99 }
]

/** `id` es el mutador que se manda al crear; `strategy`, el pickType que devuelve la sala. */
export const PICK_MODES: { id: PickMutator; strategy: string; label: string; hint: string }[] = [
  {
    id: 6,
    strategy: 'TournamentPickStrategy',
    label: 'Draft de torneo',
    hint: 'Baneos y picks alternos, sin repetir campeón. El de las scrims.'
  },
  {
    id: 2,
    strategy: 'DraftModeSinglePickStrategy',
    label: 'Reclutamiento',
    hint: 'Como las normales con baneos.'
  },
  {
    id: 1,
    strategy: 'SimulPickStrategy',
    label: 'A ciegas',
    hint: 'Todos eligen a la vez; se puede repetir campeón entre equipos.'
  },
  {
    id: 4,
    strategy: 'AllRandomPickStrategy',
    label: 'Todo aleatorio',
    hint: 'Campeón al azar, con banquillo y cambios.'
  }
]

export const SPECTATORS: { id: SpectatorPolicy; label: string }[] = [
  { id: 'AllAllowed', label: 'Todos' },
  { id: 'LobbyAllowed', label: 'Solo la sala' },
  { id: 'FriendsAllowed', label: 'Amigos' },
  { id: 'NotAllowed', label: 'Nadie' }
]

export function customBody(c: CustomConfig): unknown {
  const map = CUSTOM_MAPS.find((m) => m.id === c.mapId) ?? CUSTOM_MAPS[0]
  return {
    isCustom: true,
    customGameLobby: {
      lobbyName: c.name,
      lobbyPassword: c.password,
      configuration: {
        gameMode: map.gameMode,
        gameMutator: '',
        gameServerRegion: '',
        mapId: map.id,
        mutators: { id: c.pick },
        spectatorPolicy: c.spectators,
        teamSize: Math.max(1, Math.min(5, c.teamSize))
      }
    }
  }
}

/** Texto del modo de una sala ya creada. */
export function describeCustom(cfg: {
  mapId: number
  pickType?: string
  maxLobbySize: number
  gameMode?: string
}): { map: string; pick: string; size: string; teamSize: number } {
  const map = CUSTOM_MAPS.find((m) => m.id === cfg.mapId)?.label ?? 'Mapa personalizado'
  const pick = PICK_MODES.find((p) => p.strategy === cfg.pickType)?.label ?? 'Personalizada'
  const teamSize = Math.max(1, Math.min(5, Math.round((cfg.maxLobbySize || 10) / 2)))
  return { map, pick, size: `${teamSize}v${teamSize}`, teamSize }
}
