import { phaseDeadline } from '../../shared/timer'
import { EventEmitter } from 'node:events'
import http from 'node:http'
import { randomInt, randomUUID } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { WebSocketServer, WebSocket } from 'ws'
import { isPlayableChampion } from '../../shared/champions'
import type {
  ChampionSummary,
  ChampSelectSession,
  RemoteActivity,
  RemoteClient,
  RemoteInfo
} from '../../shared/types'
import { findMyAction, type ChampSelectService } from '../champselect'
import type { LcuService } from '../lcu/service'
import { REMOTE_PAGE } from './page'

export const REMOTE_PORT = 47800
const MAX_FAILS = 8
const BLOCK_MS = 5 * 60_000
const ASSET_PREFIX = '/lol-game-data/assets/'

interface Conn {
  info: RemoteClient
  socket: WebSocket
}

/** Estado reducido de la selección que se envía a los dispositivos remotos. */
interface RemoteState {
  phase: string
  timeLeftMs: number
  totalMs: number
  myAction: { type: string; championId: number; isInProgress: boolean } | null
  localCellId: number
  myTeam: { cellId: number; name: string; position: string; championId: number; locked: boolean }[]
  theirTeam: {
    cellId: number
    name: string
    position: string
    championId: number
    locked: boolean
  }[]
  bans: { ally: number[]; enemy: number[] }
  unavailable: number[]
}

/**
 * Servidor HTTP + WebSocket en la red local para que el capitán o el
 * organizador elija campeones desde el móvil. Protegido por un PIN de 6 cifras.
 */
export class RemotePickServer extends EventEmitter {
  private server: http.Server | null = null
  private wss: WebSocketServer | null = null
  private conns = new Map<string, Conn>()
  private fails = new Map<string, { count: number; until: number }>()
  private activity: RemoteActivity[] = []
  private pin = newPin()
  private error: string | undefined
  private champions: Pick<ChampionSummary, 'id' | 'name' | 'alias'>[] = []

  constructor(
    private readonly lcu: LcuService,
    private readonly champSelect: ChampSelectService
  ) {
    super()
    champSelect.on('session', () => this.broadcastState())
    lcu.on('status', () => {
      this.champions = []
      if (this.running) void this.loadChampions()
    })
  }

  get running(): boolean {
    return this.server !== null
  }

  info(): RemoteInfo {
    return {
      running: this.running,
      port: REMOTE_PORT,
      pin: this.pin,
      urls: this.running ? lanUrls() : [],
      clients: [...this.conns.values()].map((c) => c.info),
      activity: this.activity,
      error: this.error
    }
  }

  async start(): Promise<RemoteInfo> {
    if (this.running) return this.info()
    this.error = undefined
    const server = http.createServer((req, res) => void this.handleHttp(req, res))
    const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 })
    server.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url ?? '/', 'http://x')
      if (url.pathname !== '/ws' || !this.checkPin(req, url.searchParams.get('pin'))) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n')
        socket.destroy()
        return
      }
      wss.handleUpgrade(req, socket, head, (ws) => this.onConnection(ws, req, url))
    })

    try {
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(REMOTE_PORT, '0.0.0.0', () => resolve())
      })
    } catch (err) {
      this.error = `No se pudo abrir el puerto ${REMOTE_PORT}: ${(err as Error).message}`
      this.notify()
      return this.info()
    }
    this.server = server
    this.wss = wss
    void this.loadChampions()
    this.notify()
    return this.info()
  }

  async stop(): Promise<RemoteInfo> {
    for (const c of this.conns.values()) c.socket.close(1001, 'Servidor detenido')
    this.conns.clear()
    this.wss?.close()
    await new Promise<void>((r) => (this.server ? this.server.close(() => r()) : r()))
    this.server = null
    this.wss = null
    this.notify()
    return this.info()
  }

  regeneratePin(): RemoteInfo {
    this.pin = newPin()
    for (const c of this.conns.values()) c.socket.close(4001, 'PIN cambiado')
    this.conns.clear()
    this.notify()
    return this.info()
  }

  // ───────────────────────── HTTP ─────────────────────────

  private async handleHttp(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://x')

    if (url.pathname === '/' || url.pathname === '/index.html') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      })
      return void res.end(REMOTE_PAGE)
    }

    // Proxy de imágenes de la LCU, limitado a los recursos de juego.
    if (url.pathname === '/asset') {
      const path = url.searchParams.get('path') ?? ''
      if (
        !this.checkPin(req, url.searchParams.get('pin')) ||
        !path.startsWith(ASSET_PREFIX) ||
        path.includes('..')
      ) {
        res.writeHead(403)
        return void res.end()
      }
      try {
        const asset = await this.lcu.asset(path)
        res.writeHead(asset.status, {
          'Content-Type': asset.contentType || 'application/octet-stream',
          'Cache-Control': 'private, max-age=86400'
        })
        return void res.end(asset.body)
      } catch {
        res.writeHead(502)
        return void res.end()
      }
    }

    res.writeHead(404)
    res.end()
  }

  private checkPin(req: http.IncomingMessage, pin: string | null): boolean {
    const ip = req.socket.remoteAddress ?? '?'
    const entry = this.fails.get(ip)
    if (entry && entry.until > Date.now()) return false
    if (pin === this.pin) {
      this.fails.delete(ip)
      return true
    }
    const count = (entry?.count ?? 0) + 1
    this.fails.set(ip, { count, until: count >= MAX_FAILS ? Date.now() + BLOCK_MS : 0 })
    return false
  }

  // ───────────────────────── WebSocket ─────────────────────────

  private onConnection(socket: WebSocket, req: http.IncomingMessage, url: URL): void {
    const name = (url.searchParams.get('name') ?? '').trim().slice(0, 24) || 'Remoto'
    const conn: Conn = {
      socket,
      info: {
        id: randomUUID(),
        name,
        address: (req.socket.remoteAddress ?? '').replace('::ffff:', ''),
        connectedAt: Date.now()
      }
    }
    this.conns.set(conn.info.id, conn)
    this.notify()

    send(socket, { type: 'hello', champions: this.champions })
    send(socket, { type: 'state', state: this.buildState(this.champSelect.session) })

    socket.on('message', (raw) => void this.onMessage(conn, raw.toString()))
    socket.on('close', () => {
      this.conns.delete(conn.info.id)
      this.notify()
    })
    socket.on('error', () => socket.terminate())
  }

  private async onMessage(conn: Conn, text: string): Promise<void> {
    let msg: { type?: string; championId?: unknown }
    try {
      msg = JSON.parse(text)
    } catch {
      return
    }
    if (msg.type !== 'hover' && msg.type !== 'lock') return
    const championId = Number(msg.championId)
    if (!Number.isInteger(championId) || championId <= 0) return

    const entry: RemoteActivity = {
      at: Date.now(),
      client: conn.info.name,
      kind: msg.type,
      championId,
      ok: true
    }
    try {
      await this.champSelect.act(msg.type, championId)
    } catch (err) {
      entry.ok = false
      entry.error = (err as Error).message
    }
    send(conn.socket, { type: 'result', intent: msg.type, ok: entry.ok, error: entry.error })
    // Las previsualizaciones correctas no se registran para no llenar el historial.
    if (msg.type === 'lock' || !entry.ok) {
      this.activity = [entry, ...this.activity].slice(0, 20)
      this.notify()
      this.emit('activity', entry)
    }
  }

  private broadcastState(): void {
    if (!this.conns.size) return
    const state = this.buildState(this.champSelect.session)
    for (const c of this.conns.values()) send(c.socket, { type: 'state', state })
  }

  private buildState(session: ChampSelectSession | null): RemoteState | null {
    if (!session) return null
    const actions = session.actions.flat()
    const lockedCells = new Set(
      actions.filter((a) => a.type === 'pick' && a.completed).map((a) => a.actorCellId)
    )
    const team = (players: ChampSelectSession['myTeam']): RemoteState['myTeam'] =>
      players.map((p) => ({
        cellId: p.cellId,
        name: p.gameName ? `${p.gameName}` : `Invocador ${p.cellId + 1}`,
        position: p.assignedPosition,
        championId: p.championId || p.championPickIntent,
        locked: lockedCells.has(p.cellId)
      }))
    const my = findMyAction(session)
    const bans = (ally: boolean): number[] =>
      actions
        .filter(
          (a) => a.type === 'ban' && a.completed && a.isAllyAction === ally && a.championId > 0
        )
        .map((a) => a.championId)
    const timer = session.timer
    return {
      phase: timer.phase,
      timeLeftMs: timer.isInfinite
        ? -1
        : Math.max(0, phaseDeadline(timer, Date.now()) - Date.now()),
      totalMs: timer.totalTimeInPhase,
      myAction: my
        ? { type: my.type, championId: my.championId, isInProgress: my.isInProgress }
        : null,
      localCellId: session.localPlayerCellId,
      myTeam: team(session.myTeam),
      theirTeam: team(session.theirTeam),
      bans: { ally: bans(true), enemy: bans(false) },
      unavailable: actions.filter((a) => a.completed && a.championId > 0).map((a) => a.championId)
    }
  }

  private async loadChampions(): Promise<void> {
    if (!this.lcu.connected || this.champions.length) return
    try {
      const list = await this.lcu.get<ChampionSummary[]>(
        '/lol-game-data/assets/v1/champion-summary.json'
      )
      this.champions = list
        .filter((c) => isPlayableChampion(c.id))
        .map(({ id, name, alias }) => ({ id, name, alias }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      for (const c of this.conns.values())
        send(c.socket, { type: 'hello', champions: this.champions })
    } catch {
      /* se reintentará en el próximo cambio de estado */
    }
  }

  private notify(): void {
    this.emit('info', this.info())
  }
}

function send(socket: WebSocket, payload: unknown): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload))
}

function newPin(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}

function lanUrls(): string[] {
  const urls: string[] = []
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) urls.push(`http://${net.address}:${REMOTE_PORT}`)
    }
  }
  return urls
}
