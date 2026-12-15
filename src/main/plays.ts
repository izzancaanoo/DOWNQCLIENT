import { net } from 'electron'
import type { LiveGameData } from '../shared/types'
import type { LcuService } from './lcu/service'
import { log } from './log'
import { PlayDetector, type DetectedPlay } from './plays-detect'

/**
 * Clips automáticos: avisa al bot DownQClipper de las jugadas del jugador para que cree el clip
 * en su directo de Twitch (ver plays-detect.ts para qué cuenta como jugada).
 *
 * - Solo con el cliente real (en modo demo no se envía nada).
 * - Se identifica con la clave personal de SERF SHELLS que el jugador ya pegó en el cliente:
 *   el bot le pregunta a la web de quién es y cuál es su canal. Sin esa clave no se envía nada.
 * - Si el jugador no está en directo o no ha dado de alta el bot, el bot simplemente lo ignora.
 */
const BOT_URL = 'https://clipper.downqchallenge.com/api/plays'
const IN_GAME_MS = 2_000
const IDLE_MS = 10_000
const TIMEOUT_MS = 10_000

export class PlaysWatcher {
  private readonly detector = new PlayDetector()
  private timer: NodeJS.Timeout | null = null
  private stopped = false

  constructor(
    private readonly lcu: LcuService,
    private readonly playerKey: () => string,
    /** el bot ha aceptado la jugada y está haciendo el clip */
    private readonly onClip: (play: DetectedPlay) => void = () => {}
  ) {}

  start(): void {
    this.stopped = false
    this.schedule(IDLE_MS)
  }

  stop(): void {
    this.stopped = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private schedule(ms: number): void {
    if (this.stopped) return
    this.timer = setTimeout(() => {
      this.tick().then(
        (inGame) => this.schedule(inGame ? IN_GAME_MS : IDLE_MS),
        () => this.schedule(IDLE_MS)
      )
    }, ms)
  }

  /** Devuelve si hay partida en curso (para mirar más a menudo). */
  private async tick(): Promise<boolean> {
    if (this.lcu.status.mock || !this.lcu.connected) return false
    const phase = await this.lcu.get<string>('/lol-gameflow/v1/gameflow-phase').catch(() => '')
    if (phase !== 'InProgress') return false
    const res = await this.lcu.request<LiveGameData>('GET', '/liveclientdata/allgamedata')
    if (!res.ok || !res.data?.events) return true // el juego aún está cargando
    const gameId = await this.lcu
      .get<{ gameData?: { gameId?: number } }>('/lol-gameflow/v1/session')
      .then((s) => (s.gameData?.gameId ? String(s.gameData.gameId) : undefined))
      .catch(() => undefined)
    for (const play of this.detector.feed(res.data, gameId)) void this.send(play)
    return true
  }

  private async send(play: DetectedPlay, retry = true): Promise<void> {
    const key = this.playerKey()
    if (!key) {
      log('jugadas', `${play.kind} sin enviar: no hay clave de SERF SHELLS en el cliente`)
      return
    }
    try {
      const res = await net.fetch(BOT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify(play),
        signal: AbortSignal.timeout(TIMEOUT_MS)
      })
      const data = (await res.json().catch(() => ({}))) as { status?: string; error?: string }
      log('jugadas', `${play.kind} → ${res.status} ${data.status ?? data.error ?? ''}`)
      if (data.status === 'queued') this.onClip(play)
      if (res.status >= 500 && retry) setTimeout(() => void this.send(play, false), 3_000)
    } catch (err) {
      log('jugadas', `${play.kind} no se pudo enviar`, err)
      if (retry) setTimeout(() => void this.send(play, false), 3_000)
    }
  }
}
