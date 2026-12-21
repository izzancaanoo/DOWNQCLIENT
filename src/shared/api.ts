import type { WindowSizeId, WindowSizeInfo } from './windowSizes'
import type {
  BuildsResult,
  ChampionPositionsResult,
  DdqResult,
  HttpMethod,
  LcuEvent,
  LcuResponse,
  LcuStatus,
  MediaCommand,
  MediaState,
  MusicLink,
  RemoteInfo,
  SerfLaunchResult,
  SerfState,
  UpdateStatus
} from './types'

/** Aviso de clip para el overlay: qué jugada se está clipeando. */
export interface OverlayClip {
  kind: 'PENTAKILL' | 'QUADRAKILL' | 'TRIPLEKILL' | 'STEAL' | 'ACE' | 'FIRST_BLOOD' | 'DEATH_STREAK'
  objective?: string
  count?: number
}

/** API que el preload expone en `window.downq`. */
export interface PreloadState {
  done: number
  total: number
  running: boolean
  paused: boolean
  finished: boolean
}

export interface DownqApi {
  lcu: {
    status(): Promise<LcuStatus>
    request<T = unknown>(method: HttpMethod, path: string, body?: unknown): Promise<LcuResponse<T>>
    /** Pide al main que reenvíe los eventos cuyo uri empiece por estos prefijos. */
    watch(prefixes: string[]): void
    setMock(enabled: boolean): Promise<LcuStatus>
    onStatus(cb: (status: LcuStatus) => void): () => void
    onEvent(cb: (event: LcuEvent) => void): () => void
  }
  champSelect: {
    /** Previsualiza (o declara en planificación) un campeón en tu acción actual. */
    hover(championId: number): Promise<void>
    /** Fija el campeón/baneo de tu acción actual. */
    lock(championId: number): Promise<void>
  }
  remote: {
    info(): Promise<RemoteInfo>
    start(): Promise<RemoteInfo>
    stop(): Promise<RemoteInfo>
    regeneratePin(): Promise<RemoteInfo>
    onInfo(cb: (info: RemoteInfo) => void): () => void
  }
  /** Ranking del DownQChallenge (API de la web del torneo). */
  ddq: {
    tournament(): Promise<DdqResult>
  }
  /** Builds populares por campeón y posición. */
  builds: {
    get(championId: number, role: string): Promise<BuildsResult>
  }
  /** Campeones que se juegan en cada línea (para el filtro de la selección). */
  champions: {
    positions(): Promise<ChampionPositionsResult>
  }
  /** SERF SHELLS del torneo (en modo demo, simuladas). */
  serf: {
    state(): Promise<SerfState>
    /** Entra con el enlace personal que da la organización. */
    login(link: string): Promise<SerfState>
    logout(): Promise<SerfState>
    launch(intento: string, objetivo: string, audio: string | null): Promise<SerfLaunchResult>
    /** Envía una prueba a tu OBS. */
    test(): Promise<{ ok: boolean; error?: string }>
  }
  overlay: {
    /** Mostrar el overlay (hay partida y está activado en Ajustes). */
    setGame(visible: boolean): void
    /** Modo para mover los elementos del overlay. */
    edit(on: boolean): void
    mode(): Promise<'play' | 'edit'>
    onMode(cb: (mode: 'play' | 'edit') => void): () => void
    /** DownQClipper ha aceptado una jugada y está haciendo el clip. */
    onClip(cb: (clip: OverlayClip) => void): () => void
  }
  /** Spotify, YouTube Music o cualquier reproductor (control multimedia de Windows / MPRIS en Linux). */
  media: {
    /** Qué servicio seguir (null para desvincular). */
    link(source: MusicLink | null): void
    command(cmd: MediaCommand): void
    /** Volumen de la app de música (0–1), en el mezclador de Windows. */
    setVolume(level: number): void
    /** Abre la app o la web del servicio. */
    open(source: MusicLink): void
    state(): Promise<MediaState | null>
    onState(cb: (s: MediaState | null) => void): () => void
  }
  /** Modelos 3D de los campeones (animación de baneo), guardados en disco. */
  models: {
    /** El modelo .glb del campeón por su alias («Ahri»), o null si no se puede conseguir. */
    get(alias: string): Promise<Uint8Array | null>
    /** Lo descarga en segundo plano para tenerlo listo. */
    prefetch(alias: string): void
    /** Archivo del juego publicado por CommunityDragon (datos del aspecto base). */
    file(path: string): Promise<Uint8Array | null>
    /** Descarga por adelantado de todos los modelos (primera instalación). */
    preload(on: boolean): void
    preloadState(): Promise<PreloadState>
    onPreload(cb: (s: PreloadState) => void): () => void
  }
  update: {
    status(): Promise<UpdateStatus>
    /** Cierra la app, instala la actualización descargada y la vuelve a abrir. */
    install(): void
    onStatus(cb: (s: UpdateStatus) => void): () => void
  }
  win: {
    minimize(): void
    /** Tamaño de la ventana (uno de tres fijos) y los que caben en la pantalla. */
    size(): Promise<WindowSizeInfo>
    setSize(id: WindowSizeId): Promise<WindowSizeInfo>
    close(): void
    /** Cuánto amplía Windows los cursores (Accesibilidad → Puntero del mouse); 1 = normal. */
    cursorScale(): Promise<number>
    /** Muestra el archivo de registro en el explorador. */
    openLog(): void
    /** Saca la ventana al frente y la hace parpadear en la barra de tareas. */
    attention(): void
    /** Apunta una línea en downq.log (errores y diagnóstico de la interfaz). */
    log(...parts: unknown[]): void
    /**
     * Mover la ventana arrastrando la barra de título (en Windows, en vez de la zona de arrastre
     * del sistema, que pone el cursor de Windows encima del propio).
     */
    dragStart(): void
    dragEnd(): void
  }
}
