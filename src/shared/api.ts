import type {
  BuildsResult,
  ChampionPositionsResult,
  DdqResult,
  HttpMethod,
  LcuEvent,
  LcuResponse,
  LcuStatus,
  RemoteInfo,
  SerfLaunchResult,
  SerfState,
  UpdateStatus
} from './types'

/** API que el preload expone en `window.downq`. */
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
  update: {
    status(): Promise<UpdateStatus>
    /** Cierra la app, instala la actualización descargada y la vuelve a abrir. */
    install(): void
    onStatus(cb: (s: UpdateStatus) => void): () => void
  }
  win: {
    minimize(): void
    toggleMaximize(): void
    close(): void
    /** Muestra el archivo de registro en el explorador. */
    openLog(): void
    /** Apunta una línea en downq.log (errores y diagnóstico de la interfaz). */
    log(...parts: unknown[]): void
  }
}
