import { phaseDeadline } from '../../shared/timer'
import { isSystemChat } from '../../shared/chat'
import { EventEmitter } from 'node:events'
import http from 'node:http'
import { randomInt, randomUUID } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { WebSocketServer, WebSocket } from 'ws'
import { isPlayableChampion } from '../../shared/champions'
import { normalizeSkins } from '../../shared/skins'
import { makeItemSet, withItemSet, type ItemSetsDoc } from '../../shared/itemSet'
import type {
  BuildsResult,
  CarouselSkin,
  ChampionBuild,
  ChampionSummary,
  ChampSelectSession,
  ChatMessage,
  Conversation,
  HttpMethod,
  Item,
  LcuEvent,
  Perk,
  PerkStyle,
  RemoteActivity,
  RemoteClient,
  RemoteInfo,
  RunePage,
  SummonerSpell
} from '../../shared/types'
import type { BuildsService } from '../builds'
import { findMyAction, type ChampSelectService } from '../champselect'
import type { LcuService } from '../lcu/service'
import { log } from '../log'
import { REMOTE_PAGE } from './page'

export const REMOTE_PORT = 47800
const MAX_FAILS = 8
const BLOCK_MS = 5 * 60_000
const ASSET_PREFIX = '/lol-game-data/assets/'
const GD = '/lol-game-data/assets/v1'
const FLASH = 4
const PAGE_PREFIX = 'DownQ · '

interface Conn {
  info: RemoteClient
  socket: WebSocket
}

interface TeamMember {
  cellId: number
  name: string
  position: string
  championId: number
  locked: boolean
}

/** Estado de la selección que se envía al móvil. */
interface SelectState {
  phase: string
  timeLeftMs: number
  totalMs: number
  myAction: { type: string; championId: number; isInProgress: boolean } | null
  localCellId: number
  me: {
    championId: number
    locked: boolean
    position: string
    spell1Id: number
    spell2Id: number
    skinId: number
  } | null
  myTeam: TeamMember[]
  theirTeam: TeamMember[]
  bans: { ally: number[]; enemy: number[] }
  unavailable: number[]
  /** campeones que puedes elegir / banear (vacío = sin datos todavía) */
  pickable: number[]
  bannable: number[]
}

/** Todo lo que ve el móvil. */
interface RemoteState {
  /** fase del cliente: None, Lobby, Matchmaking, ReadyCheck, ChampSelect, InProgress… */
  flow: string
  queue: { time: number; estimate: number } | null
  readyCheck: { secondsLeft: number; response: string } | null
  select: SelectState | null
}

interface ChatLine {
  id: string
  author: string
  body: string
  mine: boolean
}

interface GameTables {
  spells: { id: number; name: string; icon: string; modes: string[]; level: number }[]
  perks: Record<number, { name: string; icon: string }>
  styles: Record<number, { name: string; icon: string }>
  items: Map<number, Item>
}

/**
 * Servidor HTTP + WebSocket en la red local para manejar la selección de campeones desde el
 * móvil: aceptar partida, banear, elegir, aspectos, hechizos, runas, builds y chat.
 * Protegido por un PIN de 6 cifras.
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
  private tables: GameTables | null = null

  private flow = 'None'
  private search: { timeInQueue?: number; estimatedQueueTime?: number } | null = null
  private ready: { timer?: number; playerResponse?: string; state?: string } | null = null

  private chatId: string | null = null
  private chatLines: ChatLine[] = []
  private chatLookAt = 0
  private me: { id?: string; summonerId?: number } = {}

  private pickable: number[] = []
  private bannable: number[] = []
  private availAt = 0
  private availPhase = ''
  /** campeón y si está fijado: el carrusel cambia al fijar */
  private skinsFor = ''
  private skinsAt = 0
  private skins: CarouselSkin[] = []
  private lastBuilds: { championId: number; role: string; builds: ChampionBuild[] } | null = null

  constructor(
    private readonly lcu: LcuService,
    private readonly champSelect: ChampSelectService,
    private readonly builds: BuildsService
  ) {
    super()
    champSelect.on('session', () => this.onSession())
    lcu.on('status', () => {
      this.champions = []
      this.tables = null
      if (this.running) {
        void this.loadData()
        void this.loadFlow()
      }
    })
    lcu.on('event', (e: LcuEvent) => this.onLcuEvent(e))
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
    void this.loadData()
    void this.loadFlow()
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
        !path.toLowerCase().startsWith(ASSET_PREFIX) ||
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

    this.sendHello(socket)
    send(socket, { type: 'state', state: this.buildState() })
    if (this.chatLines.length) send(socket, { type: 'chat', lines: this.chatLines })
    if (this.skins.length) send(socket, { type: 'skins', skins: this.skins })

    socket.on('message', (raw) => void this.onMessage(conn, raw.toString()))
    socket.on('close', () => {
      this.conns.delete(conn.info.id)
      this.notify()
    })
    socket.on('error', () => socket.terminate())
  }

  private sendHello(socket: WebSocket): void {
    send(socket, {
      type: 'hello',
      champions: this.champions,
      spells: this.tables?.spells ?? [],
      perks: this.tables?.perks ?? {},
      styles: this.tables?.styles ?? {}
    })
  }

  private async onMessage(conn: Conn, text: string): Promise<void> {
    let msg: Record<string, unknown>
    try {
      msg = JSON.parse(text)
    } catch {
      return
    }
    const reply = (intent: string, ok: boolean, error?: string): void =>
      send(conn.socket, { type: 'result', intent, ok, error })
    const attempt = async (intent: string, fn: () => Promise<unknown>): Promise<void> => {
      try {
        await fn()
        reply(intent, true)
      } catch (err) {
        reply(intent, false, (err as Error).message)
      }
    }

    switch (msg.type) {
      case 'hover':
      case 'lock':
        return this.onPick(conn, msg.type, Number(msg.championId))
      case 'accept':
      case 'decline':
        log('remoto', `${conn.info.name}: ${msg.type} partida`)
        return attempt(msg.type, () =>
          this.call('POST', `/lol-matchmaking/v1/ready-check/${msg.type}`)
        )
      case 'builds':
        return this.sendBuilds(conn.socket)
      case 'import': {
        const build = this.lastBuilds?.builds[Number(msg.index)]
        if (!build) return reply('import', false, 'Vuelve a cargar las builds')
        return attempt('import', () => this.importBuild(build))
      }
      case 'spells': {
        const a = Number(msg.spell1Id)
        const b = Number(msg.spell2Id)
        const valid = (id: number): boolean => !!this.tables?.spells.some((s) => s.id === id)
        if (!valid(a) || !valid(b) || a === b) return reply('spells', false, 'Hechizos no válidos')
        return attempt('spells', () =>
          this.call('PATCH', '/lol-champ-select/v1/session/my-selection', {
            spell1Id: a,
            spell2Id: b
          })
        )
      }
      case 'skin': {
        const id = Number(msg.skinId)
        const ok = this.skins.some(
          (s) => (s.id === id && s.unlocked) || s.chromas.some((c) => c.id === id && c.unlocked)
        )
        if (!ok) return reply('skin', false, 'No tienes ese aspecto')
        return attempt('skin', () =>
          this.call('PATCH', '/lol-champ-select/v1/session/my-selection', { selectedSkinId: id })
        )
      }
      case 'chat': {
        const body = typeof msg.body === 'string' ? msg.body.trim().slice(0, 200) : ''
        if (!body || !this.chatId) return reply('chat', false, 'El chat aún no está listo')
        return attempt('chat', () =>
          this.call(
            'POST',
            `/lol-chat/v1/conversations/${encodeURIComponent(this.chatId!)}/messages`,
            {
              body,
              type: 'groupchat'
            }
          )
        )
      }
    }
  }

  private async onPick(conn: Conn, kind: 'hover' | 'lock', championId: number): Promise<void> {
    const session = this.champSelect.session
    const action = session ? findMyAction(session) : null
    // championId 0 = no banear a nadie (solo al fijar un baneo).
    const noBan = kind === 'lock' && championId === 0 && action?.type === 'ban'
    if (!Number.isInteger(championId) || (championId <= 0 && !noBan)) return

    const entry: RemoteActivity = {
      at: Date.now(),
      client: conn.info.name,
      kind,
      championId,
      ok: true
    }
    try {
      await this.champSelect.act(kind, championId)
    } catch (err) {
      entry.ok = false
      entry.error = (err as Error).message
    }
    send(conn.socket, { type: 'result', intent: kind, ok: entry.ok, error: entry.error })
    // Las previsualizaciones correctas no se registran para no llenar el historial.
    if (kind === 'lock' || !entry.ok) {
      this.activity = [entry, ...this.activity].slice(0, 20)
      this.notify()
      this.emit('activity', entry)
    }
  }

  private broadcast(payload: unknown): void {
    for (const c of this.conns.values()) send(c.socket, payload)
  }

  private broadcastState(): void {
    if (this.conns.size) this.broadcast({ type: 'state', state: this.buildState() })
  }

  // ───────────────────────── cliente de LoL ─────────────────────────

  private async call(method: HttpMethod, path: string, body?: unknown): Promise<unknown> {
    const res = await this.lcu.request(method, path, body)
    if (!res.ok) {
      const data = res.data as { message?: string } | null
      throw new Error(data?.message || `El cliente respondió ${res.status}`)
    }
    return res.data
  }

  private async loadFlow(): Promise<void> {
    if (!this.lcu.connected) return
    const [flow, search, ready] = await Promise.all([
      this.lcu.request<string>('GET', '/lol-gameflow/v1/gameflow-phase'),
      this.lcu.request<RemotePickServer['search']>('GET', '/lol-matchmaking/v1/search'),
      this.lcu.request<RemotePickServer['ready']>('GET', '/lol-matchmaking/v1/ready-check')
    ]).catch(() => [null, null, null] as const)
    if (flow?.ok && typeof flow.data === 'string') this.flow = flow.data
    this.search = search?.ok ? search.data : null
    this.setReady(ready?.ok ? ready.data : null)
    this.broadcastState()
  }

  private setReady(rc: RemotePickServer['ready']): void {
    if (rc && !this.ready) log('remoto', 'partida encontrada: aviso al móvil')
    this.ready = rc
  }

  private onLcuEvent(e: LcuEvent): void {
    if (!this.running) return
    const gone = e.eventType === 'Delete'
    if (e.uri === '/lol-gameflow/v1/gameflow-phase') {
      this.flow = gone ? 'None' : String(e.data)
      if (this.flow !== 'ChampSelect') this.resetSelect()
      if (this.flow !== 'ReadyCheck') this.ready = null
      return this.broadcastState()
    }
    if (e.uri === '/lol-matchmaking/v1/ready-check') {
      this.setReady(gone ? null : (e.data as RemotePickServer['ready']))
      return this.broadcastState()
    }
    if (e.uri === '/lol-matchmaking/v1/search') {
      this.search = gone ? null : (e.data as RemotePickServer['search'])
      return this.broadcastState()
    }
    if (e.uri === '/lol-champ-select/v1/skin-carousel-skins') {
      this.skinsFor = ''
      return void this.loadSkins()
    }
    const m = /^\/lol-chat\/v1\/conversations\/([^/]+)\/messages\/[^/]+$/.exec(e.uri)
    if (m && this.chatId && decodeURIComponent(m[1]) === this.chatId && e.eventType === 'Create') {
      const line = this.chatLine(e.data as ChatMessage)
      if (line && !this.chatLines.some((l) => l.id === line.id)) {
        this.chatLines = [...this.chatLines, line].slice(-80)
        this.broadcast({ type: 'chatLine', line })
      }
    }
  }

  private resetSelect(): void {
    this.chatId = null
    this.chatLines = []
    this.skins = []
    this.skinsFor = ''
    this.lastBuilds = null
    this.pickable = []
    this.bannable = []
    this.availPhase = ''
  }

  private onSession(): void {
    const session = this.champSelect.session
    if (session && this.flow !== 'ChampSelect') this.flow = 'ChampSelect'
    this.broadcastState()
    if (!this.running || !session) return
    void this.findChat()
    void this.loadAvailability(session)
    const me = session.myTeam.find((p) => p.cellId === session.localPlayerCellId)
    const champ = me?.championId || me?.championPickIntent || 0
    const key = `${champ}:${me?.championId ? 1 : 0}`
    // Si el carrusel salió vacío o de otro campeón, se reintenta cada pocos segundos.
    if (
      champ &&
      (key !== this.skinsFor || (!this.skins.length && Date.now() - this.skinsAt > 2500))
    )
      void this.loadSkins()
  }

  /** Qué campeones puedes elegir y banear (cambia al avanzar el draft). */
  private async loadAvailability(session: ChampSelectSession): Promise<void> {
    const key = `${session.timer.phase}:${session.actions.flat().filter((a) => a.completed).length}`
    // Se vuelve a pedir al cambiar el draft, cada 15 s, o cada 2 s mientras siga vacía.
    const age = Date.now() - this.availAt
    if (key === this.availPhase && age < (this.pickable.length ? 15_000 : 2_000)) return
    this.availPhase = key
    this.availAt = Date.now()
    const [pick, ban] = await Promise.all([
      this.lcu.request<number[]>('GET', '/lol-champ-select/v1/pickable-champion-ids'),
      this.lcu.request<number[]>('GET', '/lol-champ-select/v1/bannable-champion-ids')
    ]).catch(() => [null, null] as const)
    this.pickable = pick?.ok && Array.isArray(pick.data) ? pick.data : []
    this.bannable = ban?.ok && Array.isArray(ban.data) ? ban.data : []
    if (!this.lcu.status.mock)
      log(
        'remoto',
        `campeones: ${this.pickable.length} elegibles (${pick?.status}), ${this.bannable.length} baneables (${ban?.status})`
      )
    this.broadcastState()
  }

  private async loadSkins(): Promise<void> {
    const session = this.champSelect.session
    const me = session?.myTeam.find((p) => p.cellId === session.localPlayerCellId)
    const champ = me?.championId || me?.championPickIntent || 0
    if (!champ) return
    this.skinsFor = `${champ}:${me?.championId ? 1 : 0}`
    this.skinsAt = Date.now()
    try {
      const all = normalizeSkins(await this.lcu.get('/lol-champ-select/v1/skin-carousel-skins'))
      this.skins = all.filter((k) => k.championId === champ)
      this.broadcast({ type: 'skins', skins: this.skins })
    } catch {
      /* el carrusel aún no está listo */
    }
  }

  private async findChat(): Promise<void> {
    if (this.chatId || Date.now() - this.chatLookAt < 2000) return
    this.chatLookAt = Date.now()
    try {
      if (!this.me.id) this.me = await this.lcu.get('/lol-chat/v1/me')
      const list = await this.lcu.get<Conversation[]>('/lol-chat/v1/conversations')
      const conv = Array.isArray(list) ? list.find((c) => c.type === 'championSelect') : undefined
      if (!conv) return
      this.chatId = conv.id
      const msgs = await this.lcu.get<ChatMessage[]>(
        `/lol-chat/v1/conversations/${encodeURIComponent(conv.id)}/messages`
      )
      this.chatLines = (Array.isArray(msgs) ? msgs : [])
        .map((x) => this.chatLine(x))
        .filter((x): x is ChatLine => !!x)
        .slice(-80)
      this.broadcast({ type: 'chat', lines: this.chatLines })
    } catch {
      /* se reintenta con la siguiente actualización de la sesión */
    }
  }

  private chatLine(m: ChatMessage | null): ChatLine | null {
    if (!m || typeof m.body !== 'string') return null
    if (isSystemChat(m)) return null
    const mine =
      m.fromId === this.me.id || (!!this.me.summonerId && m.fromSummonerId === this.me.summonerId)
    const session = this.champSelect.session
    const p = session?.myTeam.find(
      (x) =>
        (m.fromSummonerId && x.summonerId === m.fromSummonerId) ||
        (x.puuid && m.fromId.startsWith(x.puuid))
    )
    const champ = this.champions.find((c) => c.id === (p?.championId || p?.championPickIntent))
    const name = mine ? 'Tú' : p?.gameName || m.fromId.split('@')[0].slice(0, 10) || 'Aliado'
    return {
      id: m.id,
      author: champ && !mine ? `${name} (${champ.name})` : name,
      body: m.body,
      mine
    }
  }

  // ───────────────────────── builds ─────────────────────────

  private async sendBuilds(socket: WebSocket): Promise<void> {
    const session = this.champSelect.session
    const me = session?.myTeam.find((p) => p.cellId === session.localPlayerCellId)
    const championId = me?.championId || me?.championPickIntent || 0
    if (!championId) {
      return send(socket, { type: 'builds', championId: 0, result: null, items: {} })
    }
    const role = me?.assignedPosition || 'middle'
    let result: BuildsResult
    try {
      result = await this.builds.get(championId, role)
    } catch (err) {
      result = { ok: false, builds: [], error: (err as Error).message }
    }
    this.lastBuilds = { championId, role, builds: result.builds }
    // Nombres e iconos de los objetos que salen (y de sus componentes).
    const items: Record<number, { name: string; icon: string; price: number; from: number[] }> = {}
    const add = (id: number, deep: boolean): void => {
      const it = this.tables?.items.get(id)
      if (!it || items[id]) return
      items[id] = {
        name: it.name,
        icon: it.iconPath,
        price: it.priceTotal ?? 0,
        from: it.from ?? []
      }
      if (deep) for (const c of it.from ?? []) add(c, false)
    }
    for (const b of result.builds) {
      for (const id of [...b.items.starter, ...b.items.core, b.items.boots, ...b.items.situational])
        if (id) add(id, true)
    }
    send(socket, { type: 'builds', championId, role, result, items })
  }

  private async importBuild(build: ChampionBuild): Promise<void> {
    const session = this.champSelect.session
    const me = session?.myTeam.find((p) => p.cellId === session.localPlayerCellId)
    const champ = this.champions.find((c) => c.id === (me?.championId || me?.championPickIntent))

    // Runas: se reutiliza siempre la página «DownQ · …».
    const pages = await this.lcu.get<RunePage[]>('/lol-perks/v1/pages')
    const body = {
      name: `${PAGE_PREFIX}${champ?.name ?? 'Remoto'}`,
      primaryStyleId: build.runes.primaryStyleId,
      subStyleId: build.runes.subStyleId,
      selectedPerkIds: build.runes.selectedPerkIds,
      current: true
    }
    const own = pages.find((p) => p.isEditable && p.name.startsWith(PAGE_PREFIX))
    if (own) {
      await this.call('PUT', `/lol-perks/v1/pages/${own.id}`, { ...own, ...body })
      await this.call('PUT', '/lol-perks/v1/currentpage', own.id)
    } else {
      await this.call('POST', '/lol-perks/v1/pages', body).catch(() => {
        throw new Error('No quedan páginas de runas libres: borra una desde el cliente')
      })
    }

    // Hechizos, con Destello en la tecla en la que ya lo llevas.
    let [d, f] = build.spells
    const slot = me?.spell1Id === FLASH ? 'D' : me?.spell2Id === FLASH ? 'F' : null
    if ((slot === 'F' && d === FLASH) || (slot === 'D' && f === FLASH)) [d, f] = [f, d]
    await this.call('PATCH', '/lol-champ-select/v1/session/my-selection', {
      spell1Id: d,
      spell2Id: f
    })

    // Objetos a la tienda (se ven al empezar la partida).
    try {
      const me = await this.lcu.get<{ summonerId: number }>('/lol-summoner/v1/current-summoner')
      const path = `/lol-item-sets/v1/item-sets/${me.summonerId}/sets`
      const doc = await this.lcu.get<ItemSetsDoc>(path)
      const set = makeItemSet(
        build,
        champ?.name ?? 'Remoto',
        (id) => !this.tables?.items.size || this.tables.items.has(id)
      )
      await this.call('PUT', path, withItemSet(doc, set))
    } catch (err) {
      log('remoto', `no se pudo enviar la build a la tienda: ${(err as Error).message}`)
    }
  }

  // ───────────────────────── estado ─────────────────────────

  private buildState(): RemoteState {
    const s = this.search
    const rc = this.ready
    const readyLive = rc && rc.state !== 'Invalid' && rc.state !== 'Error'
    return {
      flow: this.flow,
      queue:
        this.flow === 'Matchmaking' && s
          ? { time: s.timeInQueue ?? 0, estimate: s.estimatedQueueTime ?? 0 }
          : null,
      readyCheck:
        this.flow === 'ReadyCheck' && readyLive
          ? {
              secondsLeft: Math.max(0, 12 - (rc.timer ?? 0)),
              response: rc.playerResponse ?? 'None'
            }
          : null,
      select: this.buildSelect(this.champSelect.session)
    }
  }

  private buildSelect(session: ChampSelectSession | null): SelectState | null {
    if (!session) return null
    const actions = session.actions.flat()
    const lockedCells = new Set(
      actions.filter((a) => a.type === 'pick' && a.completed).map((a) => a.actorCellId)
    )
    const team = (players: ChampSelectSession['myTeam']): TeamMember[] =>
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
    const me = session.myTeam.find((p) => p.cellId === session.localPlayerCellId)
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
      me: me
        ? {
            championId: me.championId || me.championPickIntent,
            locked: lockedCells.has(me.cellId),
            position: me.assignedPosition,
            spell1Id: me.spell1Id,
            spell2Id: me.spell2Id,
            skinId: me.selectedSkinId
          }
        : null,
      myTeam: team(session.myTeam),
      theirTeam: team(session.theirTeam),
      bans: { ally: bans(true), enemy: bans(false) },
      unavailable: actions.filter((a) => a.completed && a.championId > 0).map((a) => a.championId),
      pickable: this.pickable,
      bannable: this.bannable
    }
  }

  private async loadData(): Promise<void> {
    if (!this.lcu.connected || this.champions.length) return
    try {
      const [list, spells, perks, styles, items] = await Promise.all([
        this.lcu.get<ChampionSummary[]>(`${GD}/champion-summary.json`),
        this.lcu
          .get<SummonerSpell[]>(`${GD}/summoner-spells.json`)
          .catch(() => [] as SummonerSpell[]),
        this.lcu.get<Perk[]>(`${GD}/perks.json`).catch(() => [] as Perk[]),
        this.lcu
          .get<{ styles: PerkStyle[] } | PerkStyle[]>(`${GD}/perkstyles.json`)
          .catch(() => [] as PerkStyle[]),
        this.lcu.get<Item[]>(`${GD}/items.json`).catch(() => [] as Item[])
      ])
      this.champions = list
        .filter((c) => isPlayableChampion(c.id))
        .map(({ id, name, alias }) => ({ id, name, alias }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      const styleList = Array.isArray(styles) ? styles : styles.styles
      this.tables = {
        spells: spells
          .filter((s) => s.gameModes?.includes('CLASSIC'))
          .map((s) => ({
            id: s.id,
            name: s.name,
            icon: s.iconPath,
            modes: s.gameModes,
            level: s.summonerLevel
          })),
        perks: Object.fromEntries(perks.map((p) => [p.id, { name: p.name, icon: p.iconPath }])),
        styles: Object.fromEntries(
          styleList.map((s) => [s.id, { name: s.name, icon: s.iconPath }])
        ),
        items: new Map(items.map((i) => [i.id, i]))
      }
      for (const c of this.conns.values()) this.sendHello(c.socket)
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
