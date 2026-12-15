import { app, net, safeStorage } from 'electron'
import { readFileSync, writeFileSync, rmSync } from 'fs'
import { join } from 'path'
import type {
  SerfCastigo,
  SerfEstado,
  SerfLanzamiento,
  SerfLaunchResult,
  SerfState,
  SerfYo
} from '../shared/types'
import type { LcuService } from './lcu/service'

/**
 * SERF SHELLS: lo mismo que https://downqchallenge.up.railway.app/serf-shells.html.
 * La clave personal se guarda en el proceso principal (cifrada si el sistema lo permite)
 * y nunca llega a la interfaz. En modo demo todo se simula y no se toca la web real.
 */
const BASE = 'https://downqchallenge.up.railway.app/'
const TIMEOUT_MS = 15_000

/** Igual que la web: la clave va tras `#k=` o se pega sola. */
export function readSerfKey(text: string): string {
  const m = /(?:[#&]k=|^)([A-Za-z0-9_-]{32,})$/.exec(String(text || '').trim())
  return m ? m[1] : ''
}

class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

interface Backend {
  state(): Promise<SerfState>
  login(link: string): Promise<SerfState>
  logout(): Promise<SerfState>
  launch(intento: string, objetivo: string, audio: string | null): Promise<SerfLaunchResult>
  test(): Promise<{ ok: boolean; error?: string }>
}

// ───────────────────────── web real ─────────────────────────

class KeyStore {
  private readonly file = join(app.getPath('userData'), 'serf.json')
  private cached: string | null = null

  get(): string {
    if (this.cached !== null) return this.cached
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8')) as { enc?: string; key?: string }
      this.cached =
        raw.enc && safeStorage.isEncryptionAvailable()
          ? safeStorage.decryptString(Buffer.from(raw.enc, 'base64'))
          : (raw.key ?? '')
    } catch {
      this.cached = ''
    }
    return this.cached
  }

  set(key: string): void {
    this.cached = key
    try {
      if (!key) return rmSync(this.file, { force: true })
      const data = safeStorage.isEncryptionAvailable()
        ? { enc: safeStorage.encryptString(key).toString('base64') }
        : { key }
      writeFileSync(this.file, JSON.stringify(data), { mode: 0o600 })
    } catch {
      /* sin disco: la clave dura lo que la sesión */
    }
  }
}

type YoRaw = SerfYo & { claveObs?: string }

class RealSerf implements Backend {
  private readonly keys = new KeyStore()

  /** Clave personal guardada (la usan también los clips automáticos de jugadas). */
  key(): string {
    return this.keys.get()
  }

  private async api<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
    const key = this.keys.get()
    try {
      const res = await net.fetch(BASE + path, {
        method,
        signal: ctrl.signal,
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          ...(key ? { Authorization: `Bearer ${key}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        body: body ? JSON.stringify(body) : undefined
      })
      const data = (await res.json().catch(() => ({}))) as T & { error?: string }
      if (!res.ok) throw new HttpError(data.error || `Error ${res.status}`, res.status)
      return data
    } catch (err) {
      if (err instanceof HttpError) throw err
      throw new Error('No se puede conectar con el servidor del torneo.', { cause: err })
    } finally {
      clearTimeout(t)
    }
  }

  private shape(estado: SerfEstado, raw: YoRaw | null): SerfState {
    if (!raw) return { ok: true, demo: false, estado, yo: null }
    const { claveObs, ...yo } = raw
    return {
      ok: true,
      demo: false,
      estado,
      yo,
      obsUrl: claveObs ? `${BASE}obs.html#k=${claveObs}` : undefined
    }
  }

  async state(): Promise<SerfState> {
    try {
      const [estado, yo] = await Promise.all([
        this.api<SerfEstado>('GET', 'api/serf/estado'),
        this.keys.get() ? this.api<YoRaw>('GET', 'api/serf/yo') : Promise.resolve(null)
      ])
      return this.shape(estado, yo)
    } catch (err) {
      if (err instanceof HttpError && err.status === 401) {
        this.keys.set('')
        const estado = await this.api<SerfEstado>('GET', 'api/serf/estado').catch(() => undefined)
        return { ok: !!estado, demo: false, estado, yo: null, error: err.message }
      }
      return { ok: false, demo: false, yo: null, error: (err as Error).message }
    }
  }

  async login(link: string): Promise<SerfState> {
    const key = readSerfKey(link)
    if (!key)
      return {
        ok: false,
        demo: false,
        yo: null,
        error: 'Ese enlace no parece correcto. Cópialo entero y vuelve a pegarlo.'
      }
    this.keys.set(key)
    return this.state()
  }

  async logout(): Promise<SerfState> {
    this.keys.set('')
    return this.state()
  }

  async launch(intento: string, objetivo: string, audio: string | null): Promise<SerfLaunchResult> {
    try {
      const r = await this.api<{ yo: YoRaw }>('POST', 'api/serf/lanzar', {
        intento,
        objetivo,
        audio
      })
      const { claveObs: _omit, ...yo } = r.yo
      void _omit
      return { ok: true, yo }
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 0
      if (status >= 400 && status < 500)
        return { ok: false, rejected: true, error: (err as Error).message }
      return {
        ok: false,
        error:
          'No hubo respuesta del servidor. Vuelve a pulsar: si ya se había lanzado, no gastarás otra.'
      }
    }
  }

  async test(): Promise<{ ok: boolean; error?: string }> {
    try {
      await this.api('POST', 'api/serf/probar', {})
      return { ok: true }
    } catch (err) {
      return { ok: false, error: (err as Error).message }
    }
  }
}

// ───────────────────────── modo demo ─────────────────────────

/** Los castigos de la ruleta de la web (copia para el modo demo). */
const CASTIGOS: SerfCastigo[] = [
  { nombre: 'Modo susurro', detalle: 'Habla susurrando durante toda la partida.' },
  { nombre: 'Solo en rima', detalle: 'Todo lo que digas durante la partida tiene que rimar.' },
  { nombre: 'Comentarista', detalle: 'Narra tu partida como si fuera la final de los Worlds.' },
  {
    nombre: 'Acento obligatorio',
    detalle: 'Elige un acento y mantenlo hasta que acabe la partida.'
  },
  { nombre: 'Piropo al rival', detalle: 'Cada vez que te maten, felicita al rival en voz alta.' },
  { nombre: 'Karaoke', detalle: 'Canta un estribillo durante la pantalla de carga.' },
  { nombre: 'Sentadillas', detalle: 'Al acabar, haz 3 sentadillas por cada muerte tuya.' },
  { nombre: 'Skin básica', detalle: 'Juega con el aspecto básico del campeón.' },
  { nombre: 'Sombrero puesto', detalle: 'Juega toda la partida con algo ridículo en la cabeza.' },
  {
    nombre: 'De usted',
    detalle: 'Trata de usted al chat, con muchísima educación, toda la partida.'
  }
]

const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)]
const ROULETTE_MS = 7_000
const ACTIVE_MS = 4 * 60_000

class DemoSerf implements Backend {
  private loggedIn = true
  private readonly me: SerfYo = {
    id: 'demo-yo',
    nombre: 'DownQ Tester',
    riotId: 'DownQ Tester#DQC',
    shells: 3,
    obsConectados: 1,
    activos: []
  }
  private readonly jugadores = [
    { id: 'demo-yo', nombre: 'DownQ Tester', tag: '#DQC' },
    ...Array.from({ length: 8 }, (_, i) => ({
      id: `demo-${i + 1}`,
      nombre: `Jugador ${i + 1}`,
      tag: '#EUW'
    }))
  ]
  private readonly feed: (SerfLanzamiento & { fin?: number })[] = []
  private readonly intentos = new Set<string>()
  private timer: NodeJS.Timeout | null = null

  constructor() {
    const now = Date.now()
    // Un poco de historial para que la página no salga vacía.
    for (let i = 0; i < 4; i++) {
      const [de, a] = this.pair()
      this.feed.push({
        de,
        a,
        castigo: pick(CASTIGOS).nombre,
        activo: i === 0,
        fecha: now - (i + 1) * 23 * 60_000,
        fin: i === 0 ? now + ACTIVE_MS : undefined
      })
    }
  }

  private pair(): [string, string] {
    const others = this.jugadores.filter((j) => j.id !== this.me.id)
    const de = pick(others)
    const a = pick(others.filter((j) => j !== de))
    return [de.nombre, a.nombre]
  }

  /** Mientras alguien mira la página, el resto de jugadores también lanza. */
  private ensureTimer(): void {
    if (this.timer) return
    this.timer = setInterval(() => this.tick(), 1_000)
    this.timer.unref?.()
  }

  private nextAmbient = Date.now() + 25_000
  private nextShell = Date.now() + 120_000

  private tick(): void {
    const now = Date.now()
    for (const l of this.feed) {
      if (!l.castigo && now - Number(l.fecha) >= ROULETTE_MS) {
        const c = pick(CASTIGOS)
        l.castigo = c.nombre
        l.activo = true
        l.fin = now + ACTIVE_MS
        if (l.a === this.me.nombre) this.me.activos.push({ nombre: c.nombre, detalle: c.detalle })
      }
      if (l.activo && l.fin && now >= l.fin) {
        l.activo = false
        if (l.a === this.me.nombre) {
          const i = this.me.activos.findIndex((a) => a.nombre === l.castigo)
          if (i >= 0) this.me.activos.splice(i, 1)
        }
      }
    }
    if (now >= this.nextAmbient) {
      this.nextAmbient = now + 35_000 + Math.random() * 35_000
      const [de, a] = Math.random() < 0.3 ? [this.pair()[0], this.me.nombre] : this.pair()
      this.feed.unshift({ de, a, castigo: null, fecha: now })
    }
    // Para que la demo no se quede sin conchas.
    if (now >= this.nextShell) {
      this.nextShell = now + 120_000
      if (this.me.shells < 3) this.me.shells++
    }
    this.feed.splice(20)
  }

  private estado(): SerfEstado {
    return {
      activo: true,
      audio: true,
      segundos: 10,
      frecuencia: 24000,
      castigos: CASTIGOS,
      jugadores: this.jugadores,
      lanzamientos: this.feed.map(({ fin: _fin, ...l }) => (void _fin, l))
    }
  }

  private snapshot(): SerfState {
    this.ensureTimer()
    return {
      ok: true,
      demo: true,
      estado: this.estado(),
      yo: this.loggedIn ? { ...this.me, activos: [...this.me.activos] } : null,
      obsUrl: this.loggedIn ? `${BASE}obs.html#k=demo` : undefined
    }
  }

  async state(): Promise<SerfState> {
    return this.snapshot()
  }

  async login(link: string): Promise<SerfState> {
    if (!readSerfKey(link) && link.trim().toLowerCase() !== 'demo')
      return {
        ...this.snapshot(),
        error: 'Ese enlace no parece correcto. En el modo demo vale cualquier enlace (o «demo»).'
      }
    this.loggedIn = true
    return this.snapshot()
  }

  async logout(): Promise<SerfState> {
    this.loggedIn = false
    return this.snapshot()
  }

  async launch(intento: string, objetivo: string, audio: string | null): Promise<SerfLaunchResult> {
    void audio
    if (!this.loggedIn) return { ok: false, rejected: true, error: 'Entra con tu enlace primero.' }
    if (this.intentos.has(intento)) return { ok: true, yo: { ...this.me } }
    const target = this.jugadores.find((j) => j.id === objetivo && j.id !== this.me.id)
    if (!target) return { ok: false, rejected: true, error: 'Ese jugador no existe.' }
    if (this.me.shells < 1) return { ok: false, rejected: true, error: 'No te quedan SERF SHELLS.' }
    await new Promise((r) => setTimeout(r, 600))
    this.intentos.add(intento)
    this.me.shells--
    this.feed.unshift({ de: this.me.nombre, a: target.nombre, castigo: null, fecha: Date.now() })
    return { ok: true, yo: { ...this.me, activos: [...this.me.activos] } }
  }

  async test(): Promise<{ ok: boolean; error?: string }> {
    return { ok: true }
  }
}

// ───────────────────────── fachada ─────────────────────────

/** Usa la web real con el cliente conectado y la simulación en modo demo. */
export class SerfService implements Backend {
  private readonly real = new RealSerf()
  private demo: DemoSerf | null = null

  constructor(private readonly lcu: LcuService) {}

  private get b(): Backend {
    if (!this.lcu.status.mock) return this.real
    return (this.demo ??= new DemoSerf())
  }

  state(): Promise<SerfState> {
    return this.b.state()
  }
  login(link: string): Promise<SerfState> {
    return this.b.login(String(link ?? ''))
  }
  logout(): Promise<SerfState> {
    return this.b.logout()
  }
  launch(intento: string, objetivo: string, audio: string | null): Promise<SerfLaunchResult> {
    const id = String(intento ?? '')
    if (!/^[a-f0-9]{8,64}$/i.test(id))
      return Promise.resolve({ ok: false, rejected: true, error: 'Intento no válido' })
    // Un WAV de 10 s a 24 kHz ocupa ~640 KB en base64; se corta lo absurdo.
    const clip = typeof audio === 'string' && audio.length < 2_000_000 ? audio : null
    return this.b.launch(id, String(objetivo ?? ''), clip)
  }
  test(): Promise<{ ok: boolean; error?: string }> {
    return this.b.test()
  }
  /** Clave personal del jugador; vacía en modo demo o sin iniciar sesión. */
  playerKey(): string {
    return this.lcu.status.mock ? '' : this.real.key()
  }
}
