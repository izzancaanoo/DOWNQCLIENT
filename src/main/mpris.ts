import { execFile, execFileSync } from 'child_process'
import { readFile } from 'fs/promises'
import { fileURLToPath } from 'url'
import { app, net } from 'electron'
import type { MediaCommand, MediaState, MusicLink } from '../shared/types'
import { log } from './log'

/**
 * Lo que suena en Linux, por MPRIS (D-Bus): lo implementan Spotify, sus clientes alternativos
 * (Spotube, ncspot, spotify-player, psst…), los navegadores, VLC, mpv, Strawberry, Elisa…
 * Se habla con D-Bus con `busctl` (viene con systemd), sin dependencias nuevas.
 */
const PREFIX = 'org.mpris.MediaPlayer2.'
const PATH = '/org/mpris/MediaPlayer2'
const PLAYER = 'org.mpris.MediaPlayer2.Player'
const POLL_MS = 1_000
const ART_MAX = 3 * 1024 * 1024

let available: boolean | null = null
export function mprisAvailable(): boolean {
  if (available === null) {
    try {
      execFileSync('busctl', ['--version'], { stdio: 'ignore', timeout: 2_000 })
      available = true
    } catch {
      available = false
    }
  }
  return available
}

function busctl(args: string[]): Promise<string> {
  return new Promise((resolve, reject) =>
    execFile('busctl', ['--user', ...args], { timeout: 2_000 }, (err, out) =>
      err ? reject(err) : resolve(out)
    )
  )
}

type Variant = { type: string; data: unknown }
type Props = Record<string, Variant>

async function getAll(name: string, iface: string): Promise<Props | null> {
  try {
    const out = await busctl([
      '--json=short',
      'call',
      name,
      PATH,
      'org.freedesktop.DBus.Properties',
      'GetAll',
      's',
      iface
    ])
    const d = JSON.parse(out) as { data?: Props[] }
    return d.data?.[0] ?? null
  } catch {
    return null
  }
}

const str = (v: Variant | undefined): string =>
  Array.isArray(v?.data)
    ? (v.data as unknown[]).filter(Boolean).join(', ')
    : typeof v?.data === 'string'
      ? v.data
      : ''
const num = (v: Variant | undefined): number => (typeof v?.data === 'number' ? v.data : 0)

/** Navegadores y apps de YouTube Music (para la opción «YouTube Music»). */
const YT_RE = /youtube|ytmusic|chrom|firefox|brave|vivaldi|opera|edge/i

interface Player {
  name: string
  identity: string
  props: Props
}

export class Mpris {
  private timer: NodeJS.Timeout
  private busy = false
  private stopped = false
  private current = ''
  private identities = new Map<string, string>()
  private last: MediaState | null = null
  private artUrl = ''
  private art: string | null = null
  private warned = false

  constructor(
    private readonly source: MusicLink,
    private readonly emit: (s: MediaState) => void
  ) {
    this.timer = setInterval(() => void this.poll(), POLL_MS)
    void this.poll()
  }

  stop(): void {
    this.stopped = true
    clearInterval(this.timer)
  }

  command(cmd: MediaCommand): void {
    if (!this.current) return
    const method = cmd === 'toggle' ? 'PlayPause' : cmd === 'next' ? 'Next' : 'Previous'
    busctl(['call', this.current, PATH, PLAYER, method])
      .catch(() => {})
      .finally(() => setTimeout(() => void this.poll(), 150))
  }

  setVolume(v: number): void {
    if (!this.current) return
    void busctl(['set-property', this.current, PATH, PLAYER, 'Volume', 'd', v.toFixed(2)]).catch(
      () => {}
    )
    if (this.last) this.push({ ...this.last, volume: v }, true)
  }

  /** Los procesos del propio cliente (su música no cuenta). */
  private ownPids(): Set<number> {
    try {
      return new Set([process.pid, ...app.getAppMetrics().map((m) => m.pid)])
    } catch {
      return new Set([process.pid])
    }
  }

  private async players(): Promise<Player[]> {
    const out = await busctl(['--json=short', 'list'])
    const own = this.ownPids()
    const names = (JSON.parse(out) as { name: string; pid: number | null }[])
      .filter((b) => b.name.startsWith(PREFIX) && !(b.pid && own.has(b.pid)))
      .map((b) => b.name)
    const list = await Promise.all(
      names.map(async (name) => {
        const props = await getAll(name, PLAYER)
        if (!props) return null
        let identity = this.identities.get(name)
        if (identity === undefined) {
          identity = str((await getAll(name, 'org.mpris.MediaPlayer2'))?.['Identity'])
          this.identities.set(name, identity)
        }
        return { name, identity, props }
      })
    )
    return list.filter((p): p is Player => {
      if (!p) return false
      const id = `${p.name} ${p.identity}`
      if (this.source === 'spotify') return /spotify/i.test(id)
      if (this.source === 'ytmusic') return YT_RE.test(id)
      return true
    })
  }

  private async poll(): Promise<void> {
    if (this.busy || this.stopped) return
    this.busy = true
    try {
      const list = await this.players()
      const titled = list.filter((p) => str(metaOf(p)['xesam:title']))
      const pick =
        titled.find((p) => str(p.props['PlaybackStatus']) === 'Playing') ??
        titled.find((p) => p.name === this.current) ??
        titled.find((p) => str(p.props['PlaybackStatus']) === 'Paused') ??
        null
      if (this.stopped) return
      if (!pick) {
        this.current = ''
        this.push({ ...EMPTY_STATE })
        return
      }
      this.current = pick.name
      const m = metaOf(pick)
      const artUrl = str(m['mpris:artUrl'])
      if (artUrl !== this.artUrl) {
        this.artUrl = artUrl
        this.art = null
        if (artUrl) void this.loadArt(artUrl)
      }
      const vol = pick.props['Volume']
      this.push({
        active: true,
        playing: str(pick.props['PlaybackStatus']) === 'Playing',
        title: str(m['xesam:title']),
        artist: str(m['xesam:artist']),
        album: str(m['xesam:album']),
        artwork: this.art,
        position: num(pick.props['Position']) / 1e6,
        duration: num(m['mpris:length']) / 1e6,
        updatedAt: Date.now(),
        volume: vol ? Math.round(num(vol) * 100) / 100 : null,
        app: pick.identity || pick.name.slice(PREFIX.length).split('.')[0]
      })
      this.warned = false
    } catch (err) {
      if (!this.warned) log('música', 'no se pudo leer MPRIS', (err as Error).message)
      this.warned = true
    } finally {
      this.busy = false
    }
  }

  /** Solo avisa si algo cambia (la posición se da por buena si va al ritmo esperado). */
  private push(s: MediaState, force = false): void {
    const l = this.last
    if (!force && l) {
      const expected = l.position + (l.playing ? (Date.now() - l.updatedAt) / 1000 : 0)
      const same =
        l.active === s.active &&
        l.playing === s.playing &&
        l.title === s.title &&
        l.artist === s.artist &&
        l.album === s.album &&
        l.artwork === s.artwork &&
        l.duration === s.duration &&
        l.volume === s.volume &&
        l.app === s.app &&
        Math.abs(expected - s.position) < 1.5
      if (same) return
    }
    this.last = s
    this.emit(s)
  }

  private async loadArt(url: string): Promise<void> {
    try {
      let data: Buffer
      let type = ''
      if (url.startsWith('file://')) {
        data = await readFile(fileURLToPath(url))
      } else if (/^https?:\/\//.test(url)) {
        const res = await net.fetch(url, { signal: AbortSignal.timeout(8_000) })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        type = res.headers.get('content-type') ?? ''
        data = Buffer.from(await res.arrayBuffer())
      } else if (url.startsWith('data:image/')) {
        if (this.artUrl === url) this.setArt(url)
        return
      } else return
      if (!data.length || data.length > ART_MAX) return
      type = /^image\/(png|jpeg|webp|gif)/.test(type) ? type.split(';')[0] : sniff(data)
      if (this.artUrl === url) this.setArt(`data:${type};base64,${data.toString('base64')}`)
    } catch (err) {
      log('música', 'sin carátula', (err as Error).message)
    }
  }

  private setArt(art: string): void {
    this.art = art
    if (this.last?.active) this.push({ ...this.last, artwork: art }, true)
  }
}

const EMPTY_STATE: MediaState = {
  active: false,
  playing: false,
  title: '',
  artist: '',
  album: '',
  artwork: null,
  position: 0,
  duration: 0,
  updatedAt: 0,
  volume: null
}

function metaOf(p: Player): Props {
  return (p.props['Metadata']?.data as Props | undefined) ?? {}
}

function sniff(b: Buffer): string {
  if (b[0] === 0x89 && b[1] === 0x50) return 'image/png'
  if (b[0] === 0x47 && b[1] === 0x49) return 'image/gif'
  if (b.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp'
  return 'image/jpeg'
}
