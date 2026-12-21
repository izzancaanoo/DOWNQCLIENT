import { net } from 'electron'
import type { MediaState, MusicLink } from '../shared/types'
import { log } from './log'

/**
 * Widget de música de la web (obs-musica.html): manda a la web del DownQChallenge la canción que suena
 * en el reproductor del cliente (Spotify, YouTube Music o cualquier otro, ver media.ts) para que salga en el OBS del jugador.
 *
 * - Se identifica con la clave personal de SERF SHELLS que el jugador ya pegó en el cliente: no hay que
 *   vincular ninguna cuenta. Sin clave (o en modo demo) no se envía nada.
 * - Avisa al cambiar de canción, al pausar o reanudar, si salta en la canción y cada 5 s para seguir
 *   «conectado» (la web da el widget por apagado tras 20 s sin avisos).
 * - La carátula (data: URL) solo se sube cuando cambia.
 */
const URL = 'https://downqchallenge.up.railway.app/api/musica/estado'
const HEARTBEAT_MS = 5_000
const TIMEOUT_MS = 8_000
const ART_MAX = 380 * 1024
const SOURCE_LABEL: Record<Exclude<MusicLink, 'any'>, string> = {
  spotify: 'Spotify',
  ytmusic: 'YouTube Music'
}

/** Para «cualquier reproductor»: si es Spotify o YouTube Music la web pone su logo; si no, el nombre de la app. */
function sourceOf(link: MusicLink, app: string | undefined): { source: string; label: string } {
  if (link !== 'any') return { source: link, label: SOURCE_LABEL[link] }
  const name = (app ?? '').trim()
  if (/^spotify$/i.test(name)) return { source: 'spotify', label: 'Spotify' }
  if (/youtube music/i.test(name)) return { source: 'ytmusic', label: 'YouTube Music' }
  return { source: 'other', label: name.slice(0, 40) || 'Música' }
}

export class MusicWebPush {
  private state: MediaState | null = null
  private source: MusicLink | null = null
  private lastKey = ''
  private lastSent = 0
  private sentArt: string | null = null
  private sending = false
  private again = false
  private rejected = '' // clave que la web ha rechazado: no se insiste con ella
  private warned = false
  private readonly timer: NodeJS.Timeout

  constructor(private readonly playerKey: () => string) {
    this.timer = setInterval(() => this.flush(false), 1_000)
  }

  update(source: MusicLink | null, state: MediaState | null): void {
    if (source !== this.source) this.sentArt = null
    this.source = source
    this.state = state
    this.flush(false)
  }

  /** Al cerrar el cliente: el widget se oculta al momento en vez de esperar 20 s. */
  async close(): Promise<void> {
    clearInterval(this.timer)
    const key = this.playerKey()
    if (key && this.lastKey)
      await this.post(key, { track: null, origen: 'cliente' }).catch(() => {})
  }

  private position(s: MediaState): number {
    const extra = s.playing && s.updatedAt ? (Date.now() - s.updatedAt) / 1000 : 0
    const pos = Math.max(0, s.position + extra)
    return s.duration > 0 ? Math.min(pos, s.duration) : pos
  }

  private flush(force: boolean): void {
    const key = this.playerKey()
    if (!key || key === this.rejected) return
    if (this.sending) {
      this.again = true
      return
    }
    const s = this.state
    const on = !!(this.source && s && s.active && s.title)
    // Sin música y ya avisado: no hace falta repetirlo
    if (!on && this.lastKey === 'off') return
    const songKey = on
      ? [
          this.source,
          s!.app,
          s!.title,
          s!.artist,
          s!.playing,
          Math.round(s!.duration),
          s!.updatedAt
        ].join('|')
      : 'off'
    if (!force && songKey === this.lastKey && Date.now() - this.lastSent < HEARTBEAT_MS) return

    const body: Record<string, unknown> = on
      ? {
          source: sourceOf(this.source!, s!.app).source,
          sourceLabel: sourceOf(this.source!, s!.app).label,
          status: s!.playing ? 'Playing' : 'Paused',
          title: s!.title,
          artist: s!.artist,
          album: s!.album,
          length: s!.duration > 0 ? s!.duration : 0,
          position: this.position(s!),
          origen: 'cliente'
        }
      : { track: null, origen: 'cliente' }
    let art: string | null = null
    if (on && s!.artwork && /^data:image\/(png|jpeg|webp|gif);base64,/.test(s!.artwork)) {
      body.artLocal = true
      if (s!.artwork !== this.sentArt && s!.artwork.length <= ART_MAX) {
        body.artData = s!.artwork
        art = s!.artwork
      }
    }

    this.sending = true
    this.post(key, body)
      .then((status) => {
        if (status === 401) {
          this.rejected = key
          log(
            'música',
            'la web no acepta la clave de SERF SHELLS: el widget de música no se actualiza'
          )
          return
        }
        if (status >= 200 && status < 300) {
          this.lastKey = songKey
          if (art) this.sentArt = art
          this.warned = false
        }
      })
      .catch((err: unknown) => {
        if (!this.warned) log('música', 'no se pudo avisar a la web', (err as Error).message)
        this.warned = true
      })
      .finally(() => {
        this.lastSent = Date.now()
        this.sending = false
        if (this.again) {
          this.again = false
          this.flush(false)
        }
      })
  }

  private async post(key: string, body: Record<string, unknown>): Promise<number> {
    const res = await net.fetch(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })
    await res.arrayBuffer().catch(() => null)
    return res.status
  }
}
