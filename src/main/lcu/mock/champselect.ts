import type {
  ChampionSummary,
  ChampSelectAction,
  ChampSelectPlayer,
  ChampSelectSession,
  ChampSelectTimerPhase,
  TradeState
} from '../../../shared/types'
import type { World } from './world'
import {
  chance,
  fail,
  noContent,
  ok,
  pick,
  POSITION_ROLES,
  POSITION_SPELLS,
  rand,
  randInt,
  route,
  type Pos,
  type Res,
  type Route
} from './util'

export interface DraftParticipant {
  summonerId: number
  puuid: string
  gameName: string
  tagLine: string
  icon: number
  position: Pos
  isLocal: boolean
  isBot: boolean
  botChampionId?: number
}

export interface DraftStart {
  /**
   * ranked = clasificatoria/reclutamiento · tournament = draft de torneo · blind = a ciegas ·
   * random = todo aleatorio (campeón asignado, con banquillo)
   */
  mode: 'ranked' | 'tournament' | 'blind' | 'random'
  queueId: number
  isCustom: boolean
  allies: DraftParticipant[]
  enemies: DraftParticipant[]
  side: 'blue' | 'red'
}

interface Cell extends DraftParticipant {
  cellId: number
  ally: boolean
  championId: number
  intent: number
  spell1: number
  spell2: number
  skinId: number
}

interface Act extends ChampSelectAction {
  group: number
  hoverAt?: number
  lockAt?: number
}

/** Duraciones del modo demo (algo más cortas que en el cliente real). */
const MS = {
  planning: 15_000,
  ban: 27_000,
  reveal: 4_000,
  pick: 27_000,
  blind: 40_000,
  final: 30_000,
  starting: 5_000
}

/** Draft de torneo: [tipo, celda]. Azul 0-4, rojo 5-9. */
const TOURNAMENT: ['ban' | 'pick', number][] = [
  ['ban', 0],
  ['ban', 5],
  ['ban', 1],
  ['ban', 6],
  ['ban', 2],
  ['ban', 7],
  ['pick', 0],
  ['pick', 5],
  ['pick', 6],
  ['pick', 1],
  ['pick', 2],
  ['pick', 7],
  ['ban', 8],
  ['ban', 3],
  ['ban', 9],
  ['ban', 4],
  ['pick', 8],
  ['pick', 3],
  ['pick', 4],
  ['pick', 9]
]
/** Clasificatoria: picks en serpiente 1-2-2-2-2-1. */
const SNAKE = [[0], [5, 6], [1, 2], [7, 8], [3, 4], [9]]

const tradeId = (cellId: number): number => 1000 + cellId

type SwapKind = 'position' | 'pickOrder'
const SWAP_BASE: Record<SwapKind, number> = { position: 2000, pickOrder: 3000 }
const SWAP_PATH: Record<SwapKind, string> = {
  position: 'position-swaps',
  pickOrder: 'pick-order-swaps'
}

/** Selección de campeones simulada desde la perspectiva del jugador local. */
export class ChampSelectModule {
  /** id oculto de un jugador en ranked (distinto en cada partida) */
  private obfuscated(c: Cell): string {
    return `oculto-${this.gameId}-${c.summonerId}`
  }

  private active = false
  private cfg: DraftStart | null = null
  private cells: Cell[] = []
  private acts: Act[] = []
  private groupCount = 0
  private group = -1
  private phase: ChampSelectTimerPhase = 'PLANNING'
  private phaseStart = 0
  private phaseLength = 0
  private revealed = false
  private champList: ChampionSummary[] = []
  private trades = new Map<number, TradeState>()
  /** estados pasajeros (SENT, RECEIVED, DECLINED); el resto se calcula */
  private swaps: Record<SwapKind, Map<number, TradeState>> = {
    position: new Map(),
    pickOrder: new Map()
  }
  private swapAskAt = 0
  private incomingAt = 0
  private loop: NodeJS.Timeout | null = null
  private gameId = 0

  constructor(private readonly w: World) {}

  // ───────────────────────── API ─────────────────────────

  routes(): Route[] {
    const S = '/lol-champ-select/v1'
    return [
      route('GET', `${S}/session`, () =>
        this.active ? ok(this.session()) : fail(404, 'No hay selección activa')
      ),
      route('GET', `${S}/pickable-champion-ids`, () => ok(this.available('pick'))),
      route('GET', `${S}/bannable-champion-ids`, () => ok(this.available('ban'))),
      route('GET', `${S}/skin-carousel-skins`, async () => ok(await this.carousel())),
      route('PATCH', `${S}/session/my-selection`, ({ body }) =>
        this.mySelection(body as Partial<ChampSelectPlayer>)
      ),
      route('PATCH', `${S}/session/actions/:id`, ({ params, body }) =>
        this.patch(Number(params[0]), body as Partial<ChampSelectAction>)
      ),
      route('POST', `${S}/session/actions/:id/complete`, ({ params }) =>
        this.patch(Number(params[0]), { completed: true })
      ),
      route('POST', `${S}/session/bench/swap/:id`, ({ params }) =>
        this.benchSwap(Number(params[0]))
      ),
      route('POST', `${S}/session/my-selection/reroll`, () => this.reroll()),
      route('GET', `${S}/session/trades`, () => ok(this.tradeList())),
      route('POST', `${S}/session/trades/:id/request`, ({ params }) =>
        this.requestTrade(Number(params[0]))
      ),
      route('POST', `${S}/session/trades/:id/accept`, ({ params }) =>
        this.answerTrade(Number(params[0]), true)
      ),
      route('POST', `${S}/session/trades/:id/decline`, ({ params }) =>
        this.answerTrade(Number(params[0]), false)
      ),
      ...(['position', 'pickOrder'] as SwapKind[]).flatMap((kind) => {
        const P = `${S}/session/${SWAP_PATH[kind]}`
        return [
          route('GET', P, () => ok(this.swapList(kind))),
          route('POST', `${P}/:id/request`, ({ params }) =>
            this.requestSwap(kind, Number(params[0]))
          ),
          route('POST', `${P}/:id/cancel`, ({ params }) =>
            this.cancelSwap(kind, Number(params[0]))
          ),
          route('POST', `${P}/:id/accept`, ({ params }) =>
            this.answerSwap(kind, Number(params[0]), true)
          ),
          route('POST', `${P}/:id/decline`, ({ params }) =>
            this.answerSwap(kind, Number(params[0]), false)
          )
        ]
      })
    ]
  }

  async start(cfg: DraftStart): Promise<void> {
    this.stop()
    this.cfg = cfg
    this.champList = await this.w.gd.champions()
    await this.w.profile.ensure()
    this.gameId = 7_100_000_000 + randInt(0, 9_999_999)
    const blueAllies = cfg.side === 'blue'
    const toCells = (list: DraftParticipant[], offset: number, ally: boolean): Cell[] =>
      list.slice(0, 5).map((p, i) => {
        const [spell1, spell2] = POSITION_SPELLS[p.position]
        return {
          ...p,
          cellId: offset + i,
          ally,
          championId: 0,
          intent: 0,
          spell1,
          spell2,
          skinId: 0
        }
      })
    this.cells = [
      ...toCells(blueAllies ? cfg.allies : cfg.enemies, 0, blueAllies),
      ...toCells(blueAllies ? cfg.enemies : cfg.allies, 5, !blueAllies)
    ].sort((a, b) => a.cellId - b.cellId)
    if (cfg.mode === 'blind') for (const c of this.cells) [c.spell1, c.spell2] = [4, 32]

    this.bench = []
    this.rerolls = cfg.mode === 'random' ? 2 : 0
    if (cfg.mode === 'random') {
      // Todo aleatorio: cada uno recibe un campeón al azar y hay un banquillo compartido.
      for (const c of this.cells) {
        c.championId = this.randomFree()
        c.skinId = c.championId * 1000
      }
      for (let i = 0; i < 4; i++) this.bench.push(this.randomFree())
    }
    this.buildActions(cfg.mode)
    this.revealed = cfg.mode !== 'ranked'
    this.trades.clear()
    this.swaps.position.clear()
    this.swaps.pickOrder.clear()
    // A veces un aliado te pide cambiar el rol o el turno, como en el cliente real.
    this.swapAskAt = cfg.mode === 'ranked' && chance(0.6) ? Date.now() + rand(5000, 13000) : 0
    this.active = true

    // Los aliados declaran su campeón durante la planificación.
    for (const c of this.cells) {
      if (c.ally && !c.isLocal && cfg.mode === 'ranked') c.intent = this.choose(c, 'pick')
    }
    this.chatId = `c1~${this.gameId}@champ-select.eu1.pvp.net`
    this.w.social.openGroupChat(
      this.chatId,
      this.cells
        .filter((c) => c.ally && !c.isLocal && !c.isBot)
        .map((c) =>
          // Como el cliente real: en Solo/Dúo los mensajes no dicen quién es, solo su id oculto.
          cfg.queueId === 420
            ? { summonerId: 0, puuid: '', name: '', obfuscatedPuuid: this.obfuscated(c) }
            : { summonerId: c.summonerId, puuid: c.puuid, name: c.gameName }
        )
    )
    this.w.setPhase('ChampSelect')
    if (cfg.mode === 'ranked') {
      this.enter('PLANNING', MS.planning)
      // Como el cliente real: durante la planificación los baneos ya salen «en curso».
      for (const a of this.acts) if (a.group === 0 && a.type === 'ban') a.isInProgress = true
    } else if (cfg.mode === 'random') this.startFinalization()
    else this.startGroup(0)
    this.emit('Create')
    this.loop = this.w.every(200, () => this.step())
  }

  private chatId = ''
  private bench: number[] = []
  private rerolls = 0

  /** Campeón al azar que no tenga nadie ni esté en el banquillo. */
  private randomFree(): number {
    const used = new Set([...this.cells.map((c) => c.championId), ...this.bench])
    const free = this.champList.filter((c) => c.id > 0 && !used.has(c.id))
    return pick(free).id
  }

  private benchSwap(championId: number): Res {
    const me = this.cells.find((c) => c.isLocal)
    const i = this.bench.indexOf(championId)
    if (!me || i < 0) return fail(400, 'Ese campeón no está en el banquillo')
    this.bench[i] = me.championId
    me.championId = championId
    me.skinId = championId * 1000
    this.emit()
    return noContent()
  }

  private reroll(): Res {
    const me = this.cells.find((c) => c.isLocal)
    if (!me || this.rerolls <= 0) return fail(400, 'No te quedan cambios')
    this.rerolls--
    this.bench.push(me.championId)
    if (this.bench.length > 10) this.bench.shift()
    me.championId = this.randomFree()
    me.skinId = me.championId * 1000
    this.emit()
    return noContent()
  }

  stop(): void {
    if (this.chatId) this.w.social.closeGroupChat(this.chatId)
    this.chatId = ''
    this.w.cancel(this.loop)
    this.loop = null
    if (this.active) {
      this.active = false
      this.w.emit('/lol-champ-select/v1/session', null, 'Delete')
    }
  }

  // ───────────────────────── draft ─────────────────────────

  private buildActions(mode: DraftStart['mode']): void {
    let id = 1
    const acts: Act[] = []
    const add = (type: string, cell: number, group: number): void => {
      acts.push({
        id: id++,
        actorCellId: cell,
        championId: 0,
        completed: false,
        isAllyAction: cell >= 0 ? this.cells[cell].ally : true,
        isInProgress: false,
        type,
        group
      })
    }
    if (mode === 'ranked') {
      for (let c = 0; c < 10; c++) add('ban', c, 0)
      add('ten_bans_reveal', -1, 1)
      SNAKE.forEach((cells, i) => cells.forEach((c) => add('pick', c, i + 2)))
      this.groupCount = SNAKE.length + 2
    } else if (mode === 'tournament') {
      TOURNAMENT.forEach(([type, c], i) => add(type, c, i))
      this.groupCount = TOURNAMENT.length
    } else if (mode === 'random') {
      // Todo aleatorio: sin turnos, el campeón ya viene asignado.
      this.groupCount = 0
    } else {
      for (let c = 0; c < this.cells.length; c++) add('pick', c, 0)
      this.groupCount = 1
    }
    this.acts = acts
  }

  private enter(phase: ChampSelectTimerPhase, ms: number): void {
    this.phase = phase
    this.phaseStart = Date.now()
    this.phaseLength = ms
  }

  private startGroup(g: number): void {
    this.group = g
    const acts = this.acts.filter((a) => a.group === g)
    const type = acts[0]?.type
    const ms =
      type === 'ten_bans_reveal'
        ? MS.reveal
        : type === 'ban'
          ? MS.ban
          : this.cfg?.mode === 'blind'
            ? MS.blind
            : MS.pick
    this.enter('BAN_PICK', ms)
    const now = Date.now()
    for (const a of acts) {
      a.isInProgress = true
      if (a.type === 'ten_bans_reveal') continue
      const cell = this.cells[a.actorCellId]
      if (a.type === 'pick' && cell.intent && this.isFree(cell.intent)) a.championId = cell.intent
      if (!cell.isLocal) {
        const slow = a.type === 'ban' ? 1.6 : 1
        a.hoverAt = now + rand(900, 3200) * slow
        a.lockAt = a.hoverAt + rand(1500, 5200) * slow
      }
    }
  }

  private step(): void {
    if (!this.active) return
    const now = Date.now()
    const elapsed = now - this.phaseStart
    const timeUp = elapsed >= this.phaseLength
    let changed = false

    if (this.swapAskAt && now >= this.swapAskAt) {
      this.swapAskAt = 0
      if (this.botRequestsSwap()) changed = true
    }

    if (this.phase === 'PLANNING') {
      if (timeUp) {
        this.startGroup(0)
        changed = true
      }
    } else if (this.phase === 'BAN_PICK') {
      const acts = this.acts.filter((a) => a.group === this.group)
      for (const a of acts) {
        if (a.completed) continue
        if (a.type === 'ten_bans_reveal') {
          if (timeUp) {
            a.completed = true
            a.isInProgress = false
            this.revealed = true
            changed = true
          }
          continue
        }
        const cell = this.cells[a.actorCellId]
        if (!cell.isLocal) {
          if (a.hoverAt && now >= a.hoverAt && !a.championId) {
            a.championId =
              cell.botChampionId ?? this.choose(cell, a.type === 'ban' ? 'ban' : 'pick')
            changed = true
          }
          if ((a.lockAt && now >= a.lockAt) || timeUp) {
            this.complete(a)
            changed = true
          }
        } else if (timeUp) {
          this.complete(a)
          changed = true
        }
      }
      if (acts.every((a) => a.completed)) {
        if (this.group + 1 < this.groupCount) this.startGroup(this.group + 1)
        else this.startFinalization()
        changed = true
      }
    } else if (this.phase === 'FINALIZATION') {
      if (this.incomingAt && now >= this.incomingAt) {
        this.incomingAt = 0
        this.botRequestsTrade()
        changed = true
      }
      if (timeUp) {
        this.enter('GAME_STARTING', MS.starting)
        for (const [id, s] of this.trades) if (s !== 'AVAILABLE') this.trades.set(id, 'INVALID')
        changed = true
      }
    } else if (this.phase === 'GAME_STARTING' && timeUp) {
      this.finish()
      return
    }
    if (changed) this.emit()
  }

  private complete(a: Act): void {
    const cell = this.cells[a.actorCellId]
    if (a.type === 'pick') {
      if (!a.championId || !this.isFree(a.championId, a)) a.championId = this.choose(cell, 'pick')
      cell.championId = a.championId
      cell.intent = 0
      cell.skinId = a.championId * 1000
      if (!cell.isLocal) void this.randomSkin(cell)
    } else if (a.type === 'ban' && a.championId && this.isBanned(a.championId, a)) {
      a.championId = 0
    }
    a.completed = true
    a.isInProgress = false
  }

  private startFinalization(): void {
    this.enter('FINALIZATION', MS.final)
    if (this.cfg?.mode === 'ranked') {
      for (const c of this.cells)
        if (c.ally && !c.isLocal) this.trades.set(tradeId(c.cellId), 'AVAILABLE')
      this.incomingAt = chance(0.5) ? Date.now() + rand(4000, 9000) : 0
    }
  }

  private finish(): void {
    const cfg = this.cfg!
    this.stop()
    this.w.game.start({
      gameId: this.gameId,
      queueId: cfg.queueId,
      isCustom: cfg.isCustom,
      players: this.cells.map((c) => ({
        summonerId: c.summonerId,
        puuid: c.puuid,
        gameName: c.gameName,
        tagLine: c.tagLine,
        icon: c.icon,
        team: c.cellId < 5 ? 'ORDER' : 'CHAOS',
        ally: c.ally,
        isLocal: c.isLocal,
        championId: c.championId,
        position: c.position,
        spells: [c.spell1, c.spell2],
        skinId: c.skinId
      }))
    })
  }

  // ───────────────────────── reglas ─────────────────────────

  private picked(except?: Act): Set<number> {
    return new Set(
      this.acts
        .filter((a) => a !== except && a.type === 'pick' && a.completed && a.championId)
        .map((a) => a.championId)
    )
  }

  private isBanned(id: number, except?: Act): boolean {
    return this.acts.some(
      (a) => a !== except && a.type === 'ban' && a.completed && a.championId === id
    )
  }

  private isFree(id: number, except?: Act): boolean {
    return !this.picked(except).has(id) && !this.isBanned(id)
  }

  /** Campeón para un bot según su posición, evitando baneados, elegidos y lo que tantean los aliados. */
  private choose(cell: Cell, kind: 'pick' | 'ban'): number {
    const excluded = this.picked()
    for (const a of this.acts) if (a.type === 'ban' && a.championId) excluded.add(a.championId)
    for (const c of this.cells)
      if (c.ally === cell.ally && c !== cell && c.intent) excluded.add(c.intent)
    for (const a of this.acts) {
      if (
        a.isInProgress &&
        a.type === 'pick' &&
        a.championId &&
        this.cells[a.actorCellId]?.ally === cell.ally
      )
        excluded.add(a.championId)
    }
    const pool = this.champList.filter((c) => !excluded.has(c.id))
    if (kind === 'ban') return pick(pool)?.id ?? 0
    const roles = POSITION_ROLES[cell.position]
    const fit =
      this.cfg?.mode === 'blind' ? pool : pool.filter((c) => c.roles.some((r) => roles.includes(r)))
    return pick(fit.length ? fit : pool)?.id ?? 1
  }

  private available(kind: 'pick' | 'ban'): number[] {
    if (!this.active) return []
    const owned = this.w.profile.owned
    return this.champList
      .map((c) => c.id)
      .filter(
        (id) =>
          !this.picked().has(id) &&
          !this.isBanned(id) &&
          (kind === 'ban' || this.cfg?.isCustom || owned.has(id))
      )
  }

  private localCell(): Cell | undefined {
    return this.cells.find((c) => c.isLocal)
  }

  private patch(actionId: number, body: Partial<ChampSelectAction>): Res {
    const a = this.acts.find((x) => x.id === actionId)
    const me = this.localCell()
    if (!this.active || !a || !me) return fail(404, 'Acción no encontrada')
    if (a.actorCellId !== me.cellId) return fail(403, 'No es tu acción')
    if (a.completed) return fail(409, 'La acción ya está completada')

    if (typeof body.championId === 'number' && body.championId > 0) {
      const id = body.championId
      if (a.type === 'pick' && !this.available('pick').includes(id))
        return fail(409, 'Ese campeón no está disponible')
      if (a.type === 'ban' && this.isBanned(id)) return fail(409, 'Ese campeón ya está baneado')
      if (this.phase === 'PLANNING') {
        if (a.type !== 'pick') return fail(409, 'Solo puedes declarar tu campeón')
        me.intent = id
      } else {
        a.championId = id
      }
    }
    // Baneo «Ninguno»: championId 0 quita el campeón marcado.
    if (body.championId === 0 && a.type === 'ban') a.championId = 0
    if (body.completed) {
      if (!a.isInProgress) return fail(409, 'Todavía no es tu turno')
      if (a.type === 'pick' && !a.championId) return fail(400, 'Elige un campeón primero')
      this.complete(a)
    }
    this.emit()
    return noContent()
  }

  private mySelection(body: Partial<ChampSelectPlayer>): Res {
    const me = this.localCell()
    if (!this.active || !me) return fail(404, 'No hay selección activa')
    if (body.spell1Id !== undefined) me.spell1 = body.spell1Id
    if (body.spell2Id !== undefined) me.spell2 = body.spell2Id
    if (body.selectedSkinId !== undefined) me.skinId = body.selectedSkinId
    this.emit()
    return noContent()
  }

  private async randomSkin(cell: Cell): Promise<void> {
    if (chance(0.35)) return
    const skins = await this.w.gd.skins(cell.championId)
    const s = pick(skins)
    if (s && this.active) {
      cell.skinId = s.id
      this.emit()
    }
  }

  private async carousel(): Promise<unknown[]> {
    const me = this.localCell()
    if (
      !me?.championId ||
      !this.acts.some((a) => a.actorCellId === me.cellId && a.type === 'pick' && a.completed)
    )
      return []
    const skins = await this.w.gd.skins(me.championId)
    return skins.map((s, i) => {
      const unlocked = i === 0 || s.id % 10 < 4
      // Mismo formato que el cliente real: cromas en `childSkins` y propiedad en `ownership`.
      return {
        id: s.id,
        championId: me.championId,
        name: s.name,
        isBase: i === 0,
        disabled: false,
        unlocked,
        ownership: { owned: unlocked },
        splashPath: `/lol-game-data/assets/v1/champion-splashes/${me.championId}/${s.id}.jpg`,
        childSkins: (s.chromas ?? []).map((c) => {
          const owned = unlocked && c.id % 3 !== 0
          return {
            id: c.id,
            championId: me.championId,
            parentSkinId: s.id,
            name: c.name,
            chromaPreviewPath: c.chromaPath ?? null,
            disabled: false,
            unlocked: owned,
            ownership: { owned },
            colors: c.colors ?? []
          }
        })
      }
    })
  }

  // ───────────────────────── intercambios ─────────────────────────

  private tradeList(): { id: number; cellId: number; state: TradeState }[] {
    return [...this.trades.entries()].map(([id, state]) => ({ id, cellId: id - 1000, state }))
  }

  private swapWith(cellId: number): void {
    const me = this.localCell()!
    const other = this.cells[cellId]
    ;[me.championId, other.championId] = [other.championId, me.championId]
    me.skinId = me.championId * 1000
    other.skinId = other.championId * 1000
    for (const a of this.acts) {
      if (a.type !== 'pick') continue
      if (a.actorCellId === me.cellId) a.championId = me.championId
      else if (a.actorCellId === other.cellId) a.championId = other.championId
    }
    for (const id of this.trades.keys()) this.trades.set(id, 'AVAILABLE')
    this.w.emit('/lol-champ-select/v1/skin-carousel-skins', [])
  }

  private requestTrade(id: number): Res {
    if (this.trades.get(id) !== 'AVAILABLE') return fail(409, 'Intercambio no disponible')
    this.trades.set(id, 'SENT')
    this.emit()
    this.w.later(rand(1800, 4000), () => {
      if (!this.active || this.trades.get(id) !== 'SENT') return
      if (chance(0.65)) {
        this.swapWith(id - 1000)
      } else {
        this.trades.set(id, 'DECLINED')
        this.w.later(1800, () => {
          if (this.active && this.trades.get(id) === 'DECLINED') {
            this.trades.set(id, 'AVAILABLE')
            this.emit()
          }
        })
      }
      this.emit()
    })
    return noContent()
  }

  private answerTrade(id: number, accept: boolean): Res {
    if (this.trades.get(id) !== 'RECEIVED') return fail(409, 'No hay petición de intercambio')
    if (accept) this.swapWith(id - 1000)
    else this.trades.set(id, 'AVAILABLE')
    this.emit()
    return noContent()
  }

  private botRequestsTrade(): void {
    const options = [...this.trades.entries()].filter(([, s]) => s === 'AVAILABLE')
    const choice = options.length ? pick(options) : null
    if (!choice) return
    const [id] = choice
    this.trades.set(id, 'RECEIVED')
    this.w.later(12_000, () => {
      if (this.active && this.trades.get(id) === 'RECEIVED') {
        this.trades.set(id, 'AVAILABLE')
        this.emit()
      }
    })
  }

  // ───────────────────── cambios de rol y de turno ─────────────────────

  /** ¿Se puede cambiar ahora el rol / el turno con este aliado? (solo clasificatoria) */
  private swapOpen(kind: SwapKind, other: Cell): boolean {
    const me = this.localCell()
    if (this.cfg?.mode !== 'ranked' || !me || !other.ally || other.isLocal) return false
    if (this.phase !== 'PLANNING' && this.phase !== 'BAN_PICK') return false
    const busy = (c: Cell): boolean =>
      this.acts.some(
        (a) =>
          a.actorCellId === c.cellId &&
          a.type === 'pick' &&
          (a.completed || (kind === 'pickOrder' && a.isInProgress))
      )
    if (busy(me) || busy(other)) return false
    // Durante los baneos no se cambia el turno (cada hueco tiene su baneo en curso).
    if (kind === 'pickOrder' && this.acts.some((a) => a.isInProgress && a.type === 'ban'))
      return false
    return true
  }

  private swapList(kind: SwapKind): { id: number; cellId: number; state: TradeState }[] {
    return this.cells
      .filter((c) => c.ally && !c.isLocal)
      .map((c) => {
        const id = SWAP_BASE[kind] + c.cellId
        if (!this.swapOpen(kind, c)) {
          this.swaps[kind].delete(id)
          return { id, cellId: c.cellId, state: 'INVALID' }
        }
        return { id, cellId: c.cellId, state: this.swaps[kind].get(id) ?? 'AVAILABLE' }
      })
  }

  private swapCell(kind: SwapKind, id: number): Cell | undefined {
    const cell = this.cells[id - SWAP_BASE[kind]]
    return cell && this.swapOpen(kind, cell) ? cell : undefined
  }

  private requestSwap(kind: SwapKind, id: number): Res {
    const other = this.swapCell(kind, id)
    if (!other || this.swaps[kind].has(id)) return fail(409, 'Cambio no disponible')
    this.swaps[kind].set(id, 'SENT')
    this.emit()
    this.w.later(rand(1800, 4000), () => {
      if (!this.active || this.swaps[kind].get(id) !== 'SENT') return
      if (!this.swapCell(kind, id)) {
        this.swaps[kind].delete(id)
      } else if (chance(0.65)) {
        this.doSwap(kind, other)
      } else {
        this.swaps[kind].set(id, 'DECLINED')
        this.w.later(1800, () => {
          if (this.active && this.swaps[kind].get(id) === 'DECLINED') {
            this.swaps[kind].delete(id)
            this.emit()
          }
        })
      }
      this.emit()
    })
    return noContent()
  }

  private cancelSwap(kind: SwapKind, id: number): Res {
    if (this.swaps[kind].get(id) !== 'SENT') return fail(409, 'No hay petición enviada')
    this.swaps[kind].delete(id)
    this.emit()
    return noContent()
  }

  private answerSwap(kind: SwapKind, id: number, accept: boolean): Res {
    if (this.swaps[kind].get(id) !== 'RECEIVED') return fail(409, 'No hay petición de cambio')
    this.swaps[kind].delete(id)
    const other = this.swapCell(kind, id)
    if (accept && other) this.doSwap(kind, other)
    this.emit()
    return noContent()
  }

  private doSwap(kind: SwapKind, other: Cell): void {
    const me = this.localCell()!
    if (kind === 'position') {
      ;[me.position, other.position] = [other.position, me.position]
      ;[other.spell1, other.spell2] = POSITION_SPELLS[other.position]
      // El aliado busca un campeón para su nuevo rol.
      if (!other.botChampionId) other.intent = this.choose(other, 'pick')
    } else {
      // Cambiar de turno = cambiar de hueco: los jugadores se mueven, las acciones se quedan.
      const a = { ...me }
      const b = { ...other }
      Object.assign(me, b, { cellId: me.cellId, ally: me.ally })
      Object.assign(other, a, { cellId: other.cellId, ally: other.ally })
    }
    this.swaps.position.clear()
    this.swaps.pickOrder.clear()
  }

  /** Un aliado te pide cambiar el rol o el turno; caduca a los 12 s. */
  private botRequestsSwap(): boolean {
    const kinds = (['position', 'pickOrder'] as SwapKind[]).filter((k) =>
      this.cells.some((c) => this.swapOpen(k, c) && !this.swaps[k].has(SWAP_BASE[k] + c.cellId))
    )
    if (!kinds.length) return false
    const kind = pick(kinds)
    const cell = pick(this.cells.filter((c) => this.swapOpen(kind, c)))
    const id = SWAP_BASE[kind] + cell.cellId
    this.swaps[kind].set(id, 'RECEIVED')
    this.w.later(12_000, () => {
      if (this.active && this.swaps[kind].get(id) === 'RECEIVED') {
        this.swaps[kind].delete(id)
        this.emit()
      }
    })
    return true
  }

  // ───────────────────────── sesión ─────────────────────────

  private emit(type: 'Create' | 'Update' = 'Update'): void {
    if (this.active) this.w.emit('/lol-champ-select/v1/session', this.session(), type)
  }

  private session(): ChampSelectSession {
    const me = this.localCell()!
    const ranked = this.cfg?.mode === 'ranked'
    const hidden = (a: Act): boolean => {
      if (a.isAllyAction || a.type === 'ten_bans_reveal') return false
      if (!a.completed) return true // los rivales no muestran lo que tantean
      return a.type === 'ban' && !this.revealed
    }
    const actions: ChampSelectAction[][] = []
    for (let g = 0; g < this.groupCount; g++) {
      actions.push(
        this.acts
          .filter((a) => a.group === g)
          .map((a) => ({
            id: a.id,
            actorCellId: a.actorCellId,
            championId: hidden(a) ? 0 : a.championId,
            completed: a.completed,
            isAllyAction: a.isAllyAction,
            isInProgress: a.isInProgress,
            type: a.type
          }))
      )
    }
    const player = (c: Cell): ChampSelectPlayer => {
      // En «todo aleatorio» no hay turnos: el campeón asignado cuenta como fijado.
      const locked =
        this.cfg?.mode === 'random' ||
        this.acts.some((a) => a.actorCellId === c.cellId && a.type === 'pick' && a.completed)
      const hover =
        this.acts.find((a) => a.actorCellId === c.cellId && a.type === 'pick' && a.isInProgress)
          ?.championId ?? 0
      // Como el cliente real: en Solo/Dúo los aliados también salen ocultos (menos tú).
      const showName = c.isLocal || (!ranked ? true : c.ally && this.cfg?.queueId !== 420)
      return {
        cellId: c.cellId,
        championId: locked ? c.championId : c.ally ? hover : 0,
        championPickIntent: c.ally && !locked ? c.intent : 0,
        summonerId: showName ? c.summonerId : 0,
        puuid: showName ? c.puuid : '',
        gameName: showName ? c.gameName : '',
        tagLine: showName ? c.tagLine : '',
        obfuscatedPuuid: this.cfg?.queueId === 420 && c.ally ? this.obfuscated(c) : '',
        nameVisibilityType: !showName
          ? 'HIDDEN'
          : this.cfg?.queueId === 420
            ? 'UNHIDDEN'
            : 'VISIBLE',
        assignedPosition: c.ally || !ranked ? c.position : '',
        spell1Id: c.ally || locked ? c.spell1 : 0,
        spell2Id: c.ally || locked ? c.spell2 : 0,
        selectedSkinId: locked ? c.skinId : 0,
        team: c.cellId < 5 ? 1 : 2
      }
    }
    const bans = (ally: boolean): number[] =>
      this.revealed
        ? this.acts
            .filter(
              (a) => a.type === 'ban' && a.completed && a.isAllyAction === ally && a.championId
            )
            .map((a) => a.championId)
        : []
    return {
      gameId: this.gameId,
      localPlayerCellId: me.cellId,
      isSpectating: false,
      isCustomGame: this.cfg?.isCustom ?? false,
      actions,
      myTeam: this.cells.filter((c) => c.ally).map(player),
      theirTeam: this.cells.filter((c) => !c.ally).map(player),
      bans: {
        myTeamBans: bans(true),
        theirTeamBans: bans(false),
        numBans: this.acts.filter((a) => a.type === 'ban').length
      },
      trades: this.tradeList(),
      positionSwaps: this.swapList('position'),
      pickOrderSwaps: this.swapList('pickOrder'),
      benchEnabled: this.cfg?.mode === 'random',
      benchChampions: this.bench.map((championId) => ({ championId, isPriority: false })),
      rerollsRemaining: this.rerolls,
      timer: {
        phase: this.phase,
        totalTimeInPhase: this.phaseLength,
        // Como el cliente real: el tiempo restante está calculado al empezar la fase, no ahora.
        adjustedTimeLeftInPhase: this.phaseLength,
        internalNowInEpochMs: this.phaseStart,
        isInfinite: false
      }
    }
  }
}
