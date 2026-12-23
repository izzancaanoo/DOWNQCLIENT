// Tipos compartidos entre el proceso main, el preload y el renderer.

// ───────────────────────── LCU ─────────────────────────

export type LcuState = 'searching' | 'connected'

export interface LcuStatus {
  state: LcuState
  /** true cuando la app usa el backend simulado (modo demo) */
  mock: boolean
  port?: number
  /** texto informativo sobre el estado de la conexión */
  detail?: string
}

export type LcuEventType = 'Create' | 'Update' | 'Delete'

export interface LcuEvent<T = unknown> {
  uri: string
  eventType: LcuEventType
  data: T
}

export interface LcuResponse<T = unknown> {
  ok: boolean
  status: number
  data: T
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export type GameflowPhase =
  | 'None'
  | 'Lobby'
  | 'Matchmaking'
  | 'ReadyCheck'
  | 'ChampSelect'
  | 'GameStart'
  | 'InProgress'
  | 'Reconnect'
  | 'WaitingForStats'
  | 'PreEndOfGame'
  | 'EndOfGame'
  | string

export interface Summoner {
  summonerId: number
  puuid: string
  gameName: string
  tagLine: string
  displayName?: string
  profileIconId: number
  summonerLevel: number
  percentCompleteForNextLevel?: number
}

// ─────────────────── Selección de campeones ───────────────────

export type ChampSelectActionType = 'pick' | 'ban' | 'ten_bans_reveal' | (string & {})

export interface ChampSelectAction {
  id: number
  actorCellId: number
  championId: number
  completed: boolean
  isAllyAction: boolean
  isInProgress: boolean
  type: ChampSelectActionType
}

export type Position = 'top' | 'jungle' | 'middle' | 'bottom' | 'utility' | ''

export interface ChampSelectPlayer {
  cellId: number
  championId: number
  championPickIntent: number
  summonerId: number
  puuid?: string
  /** identificadores que sustituyen a los reales cuando el jugador está oculto (ranked) */
  obfuscatedSummonerId?: number
  obfuscatedPuuid?: string
  gameName?: string
  tagLine?: string
  assignedPosition: Position | string
  spell1Id: number
  spell2Id: number
  selectedSkinId: number
  team: number
  /** en ranked: 'HIDDEN' (solo su apodo) o 'UNHIDDEN' (tú y tu dúo: nombre y apodo) */
  nameVisibilityType?: string
}

export type ChampSelectTimerPhase =
  'PLANNING' | 'BAN_PICK' | 'FINALIZATION' | 'GAME_STARTING' | (string & {})

export interface ChampSelectTimer {
  adjustedTimeLeftInPhase: number
  totalTimeInPhase: number
  phase: ChampSelectTimerPhase
  internalNowInEpochMs: number
  isInfinite: boolean
}

export interface ChampSelectSession {
  gameId?: number
  localPlayerCellId: number
  isSpectating?: boolean
  actions: ChampSelectAction[][]
  myTeam: ChampSelectPlayer[]
  theirTeam: ChampSelectPlayer[]
  bans: { myTeamBans: number[]; theirTeamBans: number[]; numBans: number }
  timer: ChampSelectTimer
  benchEnabled?: boolean
  benchChampions?: { championId: number; isPriority?: boolean }[]
  /** cambios de campeón que te quedan (todo aleatorio / ARAM) */
  rerollsRemaining?: number
  trades?: ChampSelectTrade[]
  /** intercambios de posición (rol) con aliados */
  positionSwaps?: ChampSelectTrade[]
  /** intercambios de turno de selección con aliados */
  pickOrderSwaps?: ChampSelectTrade[]
  /** true en partidas personalizadas */
  isCustomGame?: boolean
}

export type TradeState =
  | 'AVAILABLE'
  | 'BUSY'
  | 'INVALID'
  | 'RECEIVED'
  | 'SENT'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'CANCELLED'
  | (string & {})

export interface ChampSelectTrade {
  id: number
  cellId: number
  state: TradeState
}

export interface CarouselChroma {
  id: number
  name: string
  chromaPreviewPath?: string | null
  unlocked: boolean
  colors?: string[]
}

export interface CarouselSkin {
  id: number
  championId: number
  name: string
  unlocked: boolean
  disabled?: boolean
  /** ruta de la imagen en la LCU (el cliente real la manda; el demo no) */
  splashPath?: string
  chromas: CarouselChroma[]
}

// ───────────────────────── Datos de juego ─────────────────────────

export interface ChampionSummary {
  id: number
  name: string
  alias: string
  squarePortraitPath: string
  roles: string[]
}

export interface SummonerSpell {
  id: number
  name: string
  description: string
  summonerLevel: number
  cooldown: number
  gameModes: string[]
  iconPath: string
}

export interface Perk {
  id: number
  name: string
  shortDesc: string
  longDesc?: string
  iconPath: string
}

export interface PerkStyleSlot {
  type: 'kKeyStone' | 'kMixedRegularSplashable' | 'kStatMod' | (string & {})
  slotLabel?: string
  perks: number[]
}

export interface PerkStyle {
  id: number
  name: string
  tooltip?: string
  iconPath: string
  slots: PerkStyleSlot[]
  allowedSubStyles: number[]
}

export interface RunePage {
  id: number
  name: string
  isEditable: boolean
  isDeletable?: boolean
  current: boolean
  primaryStyleId: number
  subStyleId: number
  selectedPerkIds: number[]
}

// ───────────────────────── Pick a distancia ─────────────────────────

export interface RemoteClient {
  id: string
  name: string
  address: string
  connectedAt: number
}

export interface RemoteActivity {
  at: number
  client: string
  kind: 'hover' | 'lock'
  championId: number
  ok: boolean
  error?: string
}

export interface RemoteInfo {
  running: boolean
  port: number
  pin: string
  urls: string[]
  clients: RemoteClient[]
  activity: RemoteActivity[]
  error?: string
}

export type ChampSelectIntent = 'hover' | 'lock'

// ───────────────────────── Salas y cola ─────────────────────────

export interface LobbyMember {
  summonerId: number
  puuid: string
  gameName?: string
  tagLine?: string
  summonerName?: string
  summonerIconId: number
  summonerLevel: number
  isLeader: boolean
  isBot: boolean
  botChampionId?: number
  firstPositionPreference: string
  secondPositionPreference: string
  teamId?: number
  ready?: boolean
}

export interface LobbyInvitation {
  toSummonerId: number
  toSummonerName: string
  state: 'Pending' | 'Accepted' | 'Declined' | (string & {})
}

export interface Lobby {
  partyId: string
  canStartActivity: boolean
  gameConfig: {
    queueId: number
    isCustom: boolean
    maxLobbySize: number
    showPositionSelector: boolean
    gameMode: string
    mapId: number
    customLobbyName?: string
    customTeam100: LobbyMember[]
    customTeam200: LobbyMember[]
    customSpectators: LobbyMember[]
    pickType?: string
  }
  members: LobbyMember[]
  localMember: LobbyMember
  invitations: LobbyInvitation[]
}

export interface ReadyCheck {
  state:
    | 'Invalid'
    | 'InProgress'
    | 'EveryoneReady'
    | 'StrangerNotReady'
    | 'PartyNotReady'
    | (string & {})
  playerResponse: 'None' | 'Accepted' | 'Declined' | (string & {})
  /** segundos transcurridos (de 12) */
  timer: number
  declinerIds: number[]
}

export interface MatchmakingSearch {
  searchState: 'Invalid' | 'Searching' | 'Found' | 'Error' | (string & {})
  timeInQueue: number
  estimatedQueueTime: number
  isCurrentlyInQueue: boolean
  readyCheck: ReadyCheck
  errors?: SearchError[]
  /** cola de baja prioridad (LeaverBuster): espera antes de entrar en cola */
  lowPriorityData?: LowPriorityData
}

/** Algo que impide buscar partida: p. ej. un miembro con retraso por esquivar. */
export interface SearchError {
  /** QUEUE_DODGER (esquivó una selección), LEAVER_BUSTED (abandonó partidas)… */
  errorType: string
  id?: number
  message?: string
  penalizedSummonerId: number
  /** segundos */
  penaltyTimeRemaining: number
}

export interface LowPriorityData {
  penalizedSummonerIds: number[]
  /** segundos */
  penaltyTime: number
  penaltyTimeRemaining: number
  reason?: string
}

/** `/lol-lobby/v2/lobby/matchmaking/search-state` */
export interface LobbySearchState {
  searchState: string
  errors: SearchError[]
  lowPriorityData?: LowPriorityData
}

export interface CustomGame {
  id: number
  lobbyName: string
  ownerDisplayName: string
  filledPlayerSlots: number
  maxPlayerSlots: number
  filledSpectatorSlots: number
  maxSpectatorSlots: number
  hasPassword: boolean
  mapId: number
  gameType: string
  pickType?: string
}

export interface GameflowPlayer {
  championId: number
  summonerId?: number
  puuid?: string
  summonerName?: string
  gameName?: string
  selectedPosition?: string
  selectedSkinIndex?: number
  team?: number
}

export interface GameflowSession {
  phase: GameflowPhase
  gameData: {
    gameId: number
    isCustomGame: boolean
    queue: { id: number; gameMode: string; description: string; type?: string }
    teamOne: GameflowPlayer[]
    teamTwo: GameflowPlayer[]
  }
}

// ───────────────────────── Social ─────────────────────────

export interface FriendLolStatus {
  gameStatus?: string
  level?: string
  championId?: string
  rankedLeagueTier?: string
  rankedLeagueDivision?: string
  timeStamp?: string
  gameQueueType?: string
}

export interface Friend {
  id: string
  puuid: string
  summonerId: number
  gameName: string
  gameTag: string
  availability: string
  icon: number
  statusMessage: string
  lol: FriendLolStatus
  /** carpeta del cliente de LoL («**Default» = General) */
  groupId?: number
  groupName?: string
  displayGroupId?: number
  displayGroupName?: string
}

/** Solicitud de amistad (`/lol-chat/v2/friend-requests`). */
export interface FriendRequest {
  puuid: string
  pid?: string
  id?: string
  summonerId?: number
  gameName: string
  gameTag: string
  icon?: number
  /** 'in': te la han enviado · 'out': la has enviado tú */
  direction: string
}

export interface FriendGroup {
  id: number
  name: string
  priority: number
  collapsed?: boolean
  isMetaGroup?: boolean
}

export interface ChatMe {
  id: string
  puuid: string
  summonerId: number
  gameName: string
  gameTag: string
  availability: string
  statusMessage: string
  icon: number
  lol?: FriendLolStatus
}

export interface ChatMessage {
  id: string
  body: string
  fromId: string
  fromSummonerId?: number
  fromPuuid?: string
  /** en la selección de ranked, en lugar de los reales */
  fromObfuscatedSummonerId?: number
  fromObfuscatedPuuid?: string
  isHistorical: boolean
  timestamp: string
  type: 'chat' | 'system' | 'groupchat' | (string & {})
}

export interface Conversation {
  id: string
  type: string
  unreadMessageCount: number
  lastMessage: ChatMessage | null
}

// ───────────────────────── Perfil ─────────────────────────

export interface RankedQueueStats {
  queueType: string
  tier: string
  division: string
  leaguePoints: number
  wins: number
  losses: number
  isProvisional: boolean
  highestTier?: string
  previousSeasonEndTier?: string
}

export interface RankedStats {
  queueMap: Record<string, RankedQueueStats>
}

export interface ChampionMastery {
  championId: number
  championLevel: number
  championPoints: number
  lastPlayTime: number
}

export interface SummonerProfile {
  backgroundSkinId: number
}

// ───────────────────────── Historial ─────────────────────────

export interface MatchStats {
  win: boolean
  kills: number
  deaths: number
  assists: number
  champLevel: number
  totalMinionsKilled: number
  neutralMinionsKilled: number
  goldEarned: number
  totalDamageDealtToChampions: number
  visionScore: number
  item0: number
  item1: number
  item2: number
  item3: number
  item4: number
  item5: number
  item6: number
  perk0: number
  perkPrimaryStyle: number
  perkSubStyle: number
}

export interface MatchParticipant {
  participantId: number
  teamId: number
  championId: number
  spell1Id: number
  spell2Id: number
  stats: MatchStats
  timeline: { lane: string; role: string }
}

export interface MatchIdentity {
  participantId: number
  player: {
    gameName?: string
    tagLine?: string
    summonerName?: string
    puuid: string
    profileIcon: number
  }
}

export interface MatchGame {
  gameId: number
  gameCreation: number
  gameDuration: number
  queueId: number
  gameMode: string
  mapId: number
  participants: MatchParticipant[]
  participantIdentities: MatchIdentity[]
}

export interface MatchHistory {
  games: { gameCount: number; games: MatchGame[] }
}

// ───────────────────────── Partida en curso y fin ─────────────────────────

export interface LivePlayer {
  championName: string
  rawChampionName: string
  riotIdGameName?: string
  summonerName: string
  team: 'ORDER' | 'CHAOS'
  level: number
  isDead: boolean
  respawnTimer: number
  position: string
  scores: { kills: number; deaths: number; assists: number; creepScore: number; wardScore: number }
  items: { itemID: number; displayName: string; slot: number; price?: number; count?: number }[]
}

export interface LiveEvent {
  EventID: number
  EventName: string
  EventTime: number
  KillerName?: string
  VictimName?: string
  DragonType?: string
  Acer?: string
  /** Multikill: 2 doble … 5 penta */
  KillStreak?: number
  Assisters?: string[]
  /** FirstBlood: quien la consigue */
  Recipient?: string
  TurretKilled?: string
  InhibKilled?: string
}

export interface LiveGameData {
  activePlayer: { summonerName: string; riotId?: string; level: number; currentGold: number }
  allPlayers: LivePlayer[]
  events: { Events: LiveEvent[] }
  gameData: { gameMode: string; gameTime: number; mapName: string }
}

export interface EogPlayer {
  summonerName: string
  gameName?: string
  puuid: string
  championId: number
  spell1Id: number
  spell2Id: number
  items: number[]
  teamId: number
  isLocalPlayer?: boolean
  detectedTeamPosition?: string
  stats: Record<string, number>
}

export interface EogTeam {
  teamId: number
  isWinningTeam: boolean
  isPlayerTeam: boolean
  stats: Record<string, number>
  players: EogPlayer[]
}

export interface EogStats {
  gameId: number
  gameLength: number
  gameMode: string
  queueType?: string
  teams: EogTeam[]
  localPlayer: EogPlayer
}

export interface Item {
  id: number
  name: string
  iconPath: string
  price?: number
  priceTotal?: number
  /** componentes con los que se fabrica */
  from?: number[]
}

// ───────────────────────── DownQChallenge ─────────────────────────

export interface DdqPlayer {
  nombre: string
  tag?: string
  /** Riot ID completo; `nombre` puede ser el apodo que le puso el organizador */
  riotId?: string
  /** formato antiguo, solo con V y D: convierte placements y AEGIS en varias «V». No sirve para contar */
  partidas: string
  /** historial de verdad, una letra por partida (ver ddqRules.ts) */
  historial?: string
  /** puestos ganados (+) o perdidos (-) desde la última actualización */
  cambio?: number
  descalificado?: boolean
  /** su canal de Twitch, si lo tiene puesto en la web */
  twitch?: { canal: string } | null
}

export interface DdqTournament {
  config: {
    inicio: string
    fin: string
    puntos: {
      victoria: number
      derrota: number
      porDivision: number
      derrotasParaBajar: number
      alBajar: number
      premio?: number
      placements?: number
      victoriaPlacement?: number
    }
  }
  sincronizado?: string
  cadaMinutos?: number
  jugadores: DdqPlayer[]
}

export interface DdqResult {
  ok: boolean
  data?: DdqTournament
  error?: string
}

// ───────────────────────── Builds recomendadas ─────────────────────────

export interface ChampionBuild {
  /** de dónde salen los datos (p. ej. «Mobalytics», «Ejemplo») */
  source: string
  /** true cuando los datos son inventados (modo demo) */
  sample: boolean
  championId: number
  role: string
  title: string
  /** página de la fuente con más detalle */
  url?: string
  winRate?: number
  pickRate?: number
  games?: number
  runes: { primaryStyleId: number; subStyleId: number; selectedPerkIds: number[] }
  spells: [number, number]
  items: { starter: number[]; core: number[]; boots: number; situational: number[] }
  skillOrder?: string[]
}

export interface BuildsResult {
  ok: boolean
  builds: ChampionBuild[]
  /** explicación cuando no hay fuente disponible */
  error?: string
}

// ───────────────────────── SERF SHELLS ─────────────────────────

export interface SerfCastigo {
  nombre: string
  detalle: string
}
export interface SerfJugador {
  id: string
  nombre: string
  tag: string
}
export interface SerfLanzamiento {
  de: string
  a: string
  /** castigo que eligió la ruleta (null mientras no ha salido) */
  castigo?: string | null
  activo?: boolean
  fecha: number | string
}
/** `GET /api/serf/estado` de la web del torneo. */
export interface SerfEstado {
  /** false = lanzamientos pausados por la organización */
  activo: boolean
  /** se permiten mensajes de voz */
  audio: boolean
  /** duración máxima del audio */
  segundos: number
  /** frecuencia de muestreo del audio que se envía */
  frecuencia: number
  castigos: SerfCastigo[]
  jugadores: SerfJugador[]
  lanzamientos: SerfLanzamiento[]
}
/** `GET /api/serf/yo`: el jugador que ha entrado con su enlace personal. */
export interface SerfYo {
  id: string
  nombre: string
  riotId: string
  shells: number
  obsConectados: number
  activos: { nombre: string; detalle?: string }[]
}
export interface SerfState {
  ok: boolean
  error?: string
  /** datos simulados (modo demo): nada sale a la web real */
  demo: boolean
  estado?: SerfEstado
  /** null = no has entrado con tu enlace */
  yo: SerfYo | null
  /** enlace para la fuente de navegador de OBS */
  obsUrl?: string
}
export interface SerfLaunchResult {
  ok: boolean
  error?: string
  /** true si es seguro reintentar con otro identificador (el servidor lo rechazó) */
  rejected?: boolean
  yo?: SerfYo
}

// ───────────────────────── Posiciones de campeones ─────────────────────────

/** Campeones que se juegan en cada línea (claves: top, jungle, middle, bottom, utility). */
export interface ChampionPositionsResult {
  ok: boolean
  positions: Record<string, number[]>
  error?: string
}

// ───────────────────────── Invitaciones recibidas ─────────────────────────

/** `GET /lol-lobby/v2/received-invitations` */
export interface UpdateStatus {
  state: 'idle' | 'checking' | 'none' | 'downloading' | 'ready' | 'error'
  /** versión instalada */
  current: string
  /** versión nueva */
  version?: string
  percent?: number
}

export interface ReceivedInvitation {
  invitationId: string
  fromSummonerId: number
  /** vacío en clientes recientes: el nombre sale de la lista de amigos */
  fromSummonerName?: string
  state: 'Pending' | 'Accepted' | 'Declined' | 'Kicked' | 'Error' | (string & {})
  canAcceptInvitation?: boolean
  invitationType?: string
  timestamp?: string
  gameConfig?: { queueId?: number; gameMode?: string; mapId?: number }
}

/** Servicio de música vinculado en Ajustes ('any': cualquier reproductor que suene). */
export type MusicLink = 'spotify' | 'ytmusic' | 'any'

export const MUSIC_LINKS: readonly MusicLink[] = ['any', 'spotify', 'ytmusic']

export type MediaCommand = 'toggle' | 'next' | 'prev'

/** Lo que suena en Spotify / YouTube Music (control multimedia de Windows). */
export interface MediaState {
  /** false: la app no está abierta o no está reproduciendo nada */
  active: boolean
  playing: boolean
  title: string
  artist: string
  album: string
  /** carátula como data URL */
  artwork: string | null
  /** segundos */
  position: number
  duration: number
  /** cuándo se midió la posición (epoch ms), para ir avanzándola */
  updatedAt: number
  /** volumen de la app de música en Windows (0–1); null si no se puede leer */
  volume?: number | null
  /** nombre de la app que suena (p. ej. «Spotube», «Firefox») */
  app?: string
}
