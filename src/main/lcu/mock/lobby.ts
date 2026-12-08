import type {
  CustomGame,
  Lobby,
  LobbyMember,
  MatchmakingSearch,
  ReceivedInvitation
} from '../../../shared/types'
import type { World } from './world'
import { CUSTOM_ROLES, roleMessage, type CustomRole } from '../../../shared/lobbyRoles'
import type { DraftParticipant, DraftStart } from './champselect'
import {
  chance,
  fail,
  fakePlayer,
  LOBBY_TO_POS,
  noContent,
  ok,
  pick,
  POSITIONS,
  rand,
  randInt,
  route,
  shuffle,
  uid,
  type FakePlayer,
  type Pos,
  type Res,
  type Route
} from './util'

interface QueueInfo {
  name: string
  gameMode: string
  mapId: number
  maxLobbySize: number
  positions: boolean
  ranked: boolean
}

const QUEUES: Record<number, QueueInfo> = {
  420: {
    name: 'Clasificatoria Solo/Dúo',
    gameMode: 'CLASSIC',
    mapId: 11,
    maxLobbySize: 2,
    positions: true,
    ranked: true
  },
  440: {
    name: 'Clasificatoria Flexible',
    gameMode: 'CLASSIC',
    mapId: 11,
    maxLobbySize: 5,
    positions: true,
    ranked: true
  },
  400: {
    name: 'Normal (reclutamiento)',
    gameMode: 'CLASSIC',
    mapId: 11,
    maxLobbySize: 5,
    positions: true,
    ranked: false
  },
  450: {
    name: 'ARAM',
    gameMode: 'ARAM',
    mapId: 12,
    maxLobbySize: 5,
    positions: false,
    ranked: false
  }
}
const CUSTOM_QUEUE = -1
const READY_SECONDS = 12

/** Sala, cola de emparejamiento, aceptar partida y partidas personalizadas. */
export class LobbyModule {
  lobby: Lobby | null = null
  private search: MatchmakingSearch | null = null
  /** retrasos de cola simulados: summonerId → tipo y hasta cuándo */
  private penalties = new Map<number, { type: string; until: number }>()
  private penaltyGiven = false
  private searchTimer: NodeJS.Timeout | null = null
  private customGames: CustomGame[] = []
  private customOwnerStart: NodeJS.Timeout | null = null
  private lastQueueId = 420
  private received: ReceivedInvitation[] = []
  private nextInviteAt = Date.now() + rand(20_000, 40_000)

  constructor(private readonly w: World) {
    this.customGames = Array.from({ length: 6 }, (_, i) => this.makeCustomGame(i))
    // De vez en cuando un amigo te invita a su sala, como en el cliente real.
    this.w.every(3000, () => this.maybeGetInvited())
  }

  queueName(id: number): string {
    return id === CUSTOM_QUEUE ? 'Partida personalizada' : (QUEUES[id]?.name ?? 'Partida')
  }

  routes(): Route[] {
    return [
      route('GET', '/lol-lobby/v2/lobby', () =>
        this.lobby ? ok(this.lobby) : fail(404, 'No estás en una sala')
      ),
      route('POST', '/lol-lobby/v2/lobby', ({ body }) => this.create(body as CreateBody)),
      route('DELETE', '/lol-lobby/v2/lobby', () => {
        this.leave()
        return noContent()
      }),
      route('PUT', '/lol-lobby/v2/lobby/members/localMember/position-preferences', ({ body }) => {
        if (!this.lobby) return fail(404, 'No estás en una sala')
        const b = body as { firstPreference?: string; secondPreference?: string }
        const me = this.local()!
        me.firstPositionPreference = b.firstPreference ?? me.firstPositionPreference
        me.secondPositionPreference = b.secondPreference ?? me.secondPositionPreference
        if (me.firstPositionPreference === 'FILL') me.secondPositionPreference = 'UNSELECTED'
        this.emitLobby()
        return noContent()
      }),
      route('POST', '/lol-lobby/v2/lobby/invitations', ({ body }) =>
        this.invite(body as { toSummonerId: number }[])
      ),
      route('GET', '/lol-lobby/v2/received-invitations', () => ok(this.received)),
      route('POST', '/lol-lobby/v2/received-invitations/:id/accept', ({ params }) =>
        this.answerInvitation(params[0], true)
      ),
      route('POST', '/lol-lobby/v2/received-invitations/:id/decline', ({ params }) =>
        this.answerInvitation(params[0], false)
      ),
      route('POST', '/lol-lobby/v2/lobby/members/:id/kick', ({ params }) => {
        if (!this.lobby) return fail(404, 'No estás en una sala')
        this.removeMember(Number(params[0]))
        return noContent()
      }),
      route('POST', '/lol-lobby/v2/lobby/matchmaking/search', () => this.startSearch()),
      route('DELETE', '/lol-lobby/v2/lobby/matchmaking/search', () => {
        this.cancelSearch()
        return noContent()
      }),
      route('GET', '/lol-matchmaking/v1/search', () =>
        this.search ? ok(this.search) : fail(404, 'Sin búsqueda')
      ),
      route('GET', '/lol-lobby/v2/lobby/matchmaking/search-state', () => ok(this.searchState())),
      route('GET', '/lol-matchmaking/v1/ready-check', () =>
        this.search ? ok(this.search.readyCheck) : fail(404, 'Sin comprobación')
      ),
      route('POST', '/lol-matchmaking/v1/ready-check/accept', () => this.respond('Accepted')),
      route('POST', '/lol-matchmaking/v1/ready-check/decline', () => this.respond('Declined')),
      route('POST', '/lol-lobby/v2/play-again', () => {
        this.create(
          this.lastQueueId === CUSTOM_QUEUE ? { isCustom: true } : { queueId: this.lastQueueId }
        )
        return noContent()
      }),
      // Personalizadas
      route('GET', '/lol-lobby/v1/custom-games', () => ok(this.customGames)),
      route('POST', '/lol-lobby/v1/custom-games/refresh', () => {
        this.customGames = this.customGames.map((g, i) =>
          chance(0.3) ? this.makeCustomGame(i) : g
        )
        this.w.emit('/lol-lobby/v1/custom-games', this.customGames)
        return noContent()
      }),
      route('POST', '/lol-lobby/v1/custom-games/:id/join', ({ params, body }) =>
        this.joinCustom(Number(params[0]), (body as { password?: string })?.password ?? '')
      ),
      route('POST', '/lol-lobby/v1/lobby/custom/bots', ({ body }) => this.addBot(body as BotBody)),
      route('POST', '/lol-lobby/v1/lobby/custom/switch-teams', () => this.switchTeams()),
      route('POST', '/lol-lobby/v2/lobby/team/:team', ({ params }) => this.moveMe(params[0])),
      route('POST', '/lol-lobby/v1/lobby/custom/start-champ-select', () => this.startCustom())
    ]
  }

  // ───────────────────────── sala ─────────────────────────

  private create(body: CreateBody): ReturnType<Route['handler']> {
    if (['ChampSelect', 'GameStart', 'InProgress'].includes(this.w.phase))
      return fail(409, 'No puedes crear una sala ahora')
    this.cancelSearch(false)
    const custom = !!body.customGameLobby || !!body.isCustom
    const queueId = custom ? CUSTOM_QUEUE : (body.queueId ?? 420)
    const q = QUEUES[queueId]
    if (!custom && !q) return fail(400, 'Cola no disponible')
    this.lastQueueId = queueId
    const me = this.member(this.w.me, true)
    const cfg = body.customGameLobby?.configuration
    this.lobby = {
      partyId: uid('party-'),
      canStartActivity: false,
      gameConfig: {
        queueId,
        isCustom: custom,
        maxLobbySize: custom
          ? cfg?.gameMode === 'PRACTICETOOL'
            ? 5
            : Math.max(1, Math.min(5, cfg?.teamSize ?? 5)) * 2
          : q.maxLobbySize,
        showPositionSelector: custom ? false : q.positions,
        gameMode: custom ? (cfg?.gameMode ?? 'CLASSIC') : q.gameMode,
        mapId: custom ? (cfg?.mapId ?? 11) : q.mapId,
        customLobbyName: custom
          ? (body.customGameLobby?.lobbyName ?? `Sala de ${this.w.me.gameName}`)
          : undefined,
        customTeam100: custom ? [{ ...me, teamId: 100 }] : [],
        customTeam200: [],
        customSpectators: [],
        pickType: custom
          ? cfg?.gameMode === 'PRACTICETOOL'
            ? 'SimulPickStrategy'
            : (PICK_STRATEGY[cfg?.mutators?.id ?? 6] ?? 'TournamentPickStrategy')
          : undefined
      },
      members: [me],
      localMember: me,
      invitations: []
    }
    this.refreshCanStart()
    this.w.setPhase('Lobby')
    this.emitLobby('Create')
    return ok(this.lobby)
  }

  leave(): void {
    this.cancelSearch(false)
    this.w.cancel(this.customOwnerStart)
    if (!this.lobby) return
    this.lobby = null
    this.closeLobbyChat()
    this.w.emit('/lol-lobby/v2/lobby', null, 'Delete')
    if (this.w.phase === 'Lobby' || this.w.phase === 'Matchmaking') this.w.setPhase('None')
  }

  private local(): LobbyMember | undefined {
    return this.lobby?.members.find((m) => m.summonerId === this.w.me.summonerId)
  }

  private member(
    p: {
      summonerId: number
      puuid: string
      gameName: string
      tagLine: string
      profileIconId?: number
      icon?: number
      summonerLevel?: number
      level?: number
    },
    leader: boolean
  ): LobbyMember {
    return {
      summonerId: p.summonerId,
      puuid: p.puuid,
      gameName: p.gameName,
      tagLine: p.tagLine,
      summonerName: p.gameName,
      summonerIconId: p.profileIconId ?? p.icon ?? 1,
      summonerLevel: p.summonerLevel ?? p.level ?? 30,
      isLeader: leader,
      isBot: false,
      firstPositionPreference: 'UNSELECTED',
      secondPositionPreference: 'UNSELECTED',
      ready: true
    }
  }

  private refreshCanStart(): void {
    const l = this.lobby
    if (!l) return
    if (l.gameConfig.isCustom) {
      l.canStartActivity = this.local()?.isLeader ?? false
      return
    }
    l.canStartActivity =
      !l.gameConfig.showPositionSelector ||
      l.members.every(
        (m) =>
          m.firstPositionPreference === 'FILL' ||
          (m.firstPositionPreference !== 'UNSELECTED' &&
            m.secondPositionPreference !== 'UNSELECTED')
      )
  }

  private emitLobby(type: 'Create' | 'Update' = 'Update'): void {
    if (!this.lobby) return
    this.refreshCanStart()
    const me = this.local()
    if (me) this.lobby.localMember = me
    this.syncLobbyChat()
    this.w.emit('/lol-lobby/v2/lobby', this.lobby, type)
    this.w.emit('/lol-lobby/v2/lobby/matchmaking/search-state', this.searchState())
  }

  /** Como el cliente real: los retrasos de cola de los miembros salen como errores. */
  private searchState(): {
    searchState: string
    errors: {
      errorType: string
      id: number
      message: string
      penalizedSummonerId: number
      penaltyTimeRemaining: number
    }[]
  } {
    const now = Date.now()
    const errors = (this.lobby?.members ?? []).flatMap((m, i) => {
      const p = this.penalties.get(m.summonerId)
      if (!p || p.until <= now) return []
      return [
        {
          errorType: p.type,
          id: i + 1,
          message: 'QUEUE_DODGER',
          penalizedSummonerId: m.summonerId,
          penaltyTimeRemaining: Math.round((p.until - now) / 1000)
        }
      ]
    })
    return {
      searchState: this.search?.searchState ?? (errors.length ? 'Error' : 'Invalid'),
      errors
    }
  }

  private invite(list: { toSummonerId: number }[]): ReturnType<Route['handler']> {
    const l = this.lobby
    if (!l) return fail(404, 'No estás en una sala')
    for (const { toSummonerId } of list ?? []) {
      const f = this.w.social.findBySummonerId(toSummonerId)
      if (!f || l.invitations.some((i) => i.toSummonerId === toSummonerId && i.state === 'Pending'))
        continue
      const inv = { toSummonerId, toSummonerName: f.gameName, state: 'Pending' }
      l.invitations.push(inv)
      this.w.later(rand(1800, 4200), () => {
        if (this.lobby !== l) return
        const practice = l.gameConfig.gameMode === 'PRACTICETOOL'
        const full = practice
          ? l.gameConfig.customTeam100.length >= 5
          : l.gameConfig.isCustom
            ? l.gameConfig.customTeam100.length + l.gameConfig.customTeam200.length >= 10
            : l.members.length >= l.gameConfig.maxLobbySize
        if (!this.w.social.isFree(f) || full || chance(0.12)) {
          inv.state = 'Declined'
        } else {
          inv.state = 'Accepted'
          const m = this.member(
            { ...f, tagLine: f.gameTag, icon: f.icon, level: Number(f.lol.level) || 100 },
            false
          )
          if (l.gameConfig.showPositionSelector) {
            const taken = new Set(l.members.map((x) => x.firstPositionPreference))
            const free = shuffle(Object.keys(LOBBY_TO_POS).filter((p) => !taken.has(p)))
            m.firstPositionPreference = free[0] ?? 'FILL'
            m.secondPositionPreference = free[1] ?? 'UNSELECTED'
          }
          l.members.push(m)
          // Demo: el primer amigo que entra trae retraso por esquivar; los demás, a veces.
          if (!l.gameConfig.isCustom && (!this.penaltyGiven || chance(0.15))) {
            this.penaltyGiven = true
            this.penalties.set(m.summonerId, {
              type: 'QUEUE_DODGER',
              until: Date.now() + randInt(150, 300) * 1000
            })
          }
          if (l.gameConfig.isCustom) {
            const team =
              practice || l.gameConfig.customTeam100.length <= l.gameConfig.customTeam200.length
                ? 100
                : 200
            ;(team === 100 ? l.gameConfig.customTeam100 : l.gameConfig.customTeam200).push({
              ...m,
              teamId: team
            })
          }
          this.w.social.setFriendStatus(f, 'outOfGame')
        }
        this.emitLobby()
      })
    }
    this.emitLobby()
    return noContent()
  }

  // ───────────────────────── invitaciones recibidas ─────────────────────────

  private emitReceived(): void {
    this.w.emit('/lol-lobby/v2/received-invitations', this.received)
  }

  private maybeGetInvited(): void {
    if (Date.now() < this.nextInviteAt) return
    this.nextInviteAt = Date.now() + rand(70_000, 140_000)
    if (this.lobby || this.w.phase !== 'None' || this.received.length) return
    const f = this.w.social.randomFreeFriend()
    if (!f) return
    const queueId = pick([420, 420, 440, 400, 450])
    const inv: ReceivedInvitation = {
      invitationId: uid('inv-'),
      fromSummonerId: f.summonerId,
      fromSummonerName: f.gameName,
      state: 'Pending',
      canAcceptInvitation: true,
      invitationType: 'lobby',
      timestamp: new Date().toISOString(),
      gameConfig: { queueId, gameMode: QUEUES[queueId].gameMode, mapId: QUEUES[queueId].mapId }
    }
    this.received = [inv]
    this.emitReceived()
    this.w.later(30_000, () => {
      if (!this.received.includes(inv)) return
      this.received = []
      this.emitReceived()
    })
  }

  private answerInvitation(id: string, accept: boolean): ReturnType<Route['handler']> {
    const inv = this.received.find((i) => i.invitationId === id)
    if (!inv) return fail(404, 'La invitación ya no existe')
    this.received = this.received.filter((i) => i !== inv)
    this.emitReceived()
    if (!accept) return noContent()
    const f = this.w.social.findBySummonerId(inv.fromSummonerId)
    const res = this.create({ queueId: inv.gameConfig?.queueId ?? 420 })
    const l = this.lobby
    if (!l || !f) return res
    // La sala es del amigo: él es el líder y tú entras como miembro.
    const me = this.local()!
    me.isLeader = false
    const host = this.member({ ...f, tagLine: f.gameTag, icon: f.icon, level: 100 }, true)
    if (l.gameConfig.showPositionSelector) {
      host.firstPositionPreference = pick(Object.keys(LOBBY_TO_POS))
      host.secondPositionPreference = 'FILL'
    }
    l.members.unshift(host)
    this.w.social.setFriendStatus(f, 'outOfGame')
    this.emitLobby()
    return noContent()
  }

  private removeMember(summonerId: number): void {
    const l = this.lobby!
    l.members = l.members.filter((m) => m.summonerId !== summonerId)
    l.gameConfig.customTeam100 = l.gameConfig.customTeam100.filter(
      (m) => m.summonerId !== summonerId
    )
    l.gameConfig.customTeam200 = l.gameConfig.customTeam200.filter(
      (m) => m.summonerId !== summonerId
    )
    this.emitLobby()
  }

  // ───────────────────────── cola ─────────────────────────

  private startSearch(): ReturnType<Route['handler']> {
    const l = this.lobby
    if (!l || l.gameConfig.isCustom) return fail(400, 'No hay cola para esta sala')
    this.refreshCanStart()
    if (!l.canStartActivity) return fail(400, 'Elige tus posiciones antes de buscar')
    if (this.searchState().errors.length) return fail(400, 'Un miembro tiene retraso de cola')
    if (this.search) return noContent()
    const estimated = randInt(60, 140)
    const foundAt = rand(6, 11)
    const started = Date.now()
    this.search = {
      searchState: 'Searching',
      timeInQueue: 0,
      estimatedQueueTime: estimated,
      isCurrentlyInQueue: true,
      readyCheck: { state: 'Invalid', playerResponse: 'None', timer: 0, declinerIds: [] }
    }
    this.w.setPhase('Matchmaking')
    this.emitSearch()
    this.searchTimer = this.w.every(500, () => {
      const s = this.search
      if (!s) return
      s.timeInQueue = (Date.now() - started) / 1000
      if (s.searchState === 'Searching' && s.timeInQueue >= foundAt) this.found()
      else if (s.searchState === 'Found') this.tickReadyCheck()
      this.emitSearch()
    })
    return noContent()
  }

  private cancelSearch(toLobby = true): void {
    this.w.cancel(this.searchTimer)
    this.searchTimer = null
    if (!this.search) return
    this.search = null
    this.w.emit('/lol-matchmaking/v1/search', null, 'Delete')
    this.w.emit('/lol-matchmaking/v1/ready-check', null, 'Delete')
    if (toLobby && this.lobby) this.w.setPhase('Lobby')
  }

  private readyStart = 0
  private everyoneReadyAt = 0

  private found(): void {
    const s = this.search!
    s.searchState = 'Found'
    s.readyCheck = { state: 'InProgress', playerResponse: 'None', timer: 0, declinerIds: [] }
    this.readyStart = Date.now()
    this.everyoneReadyAt = 0
    this.w.setPhase('ReadyCheck')
  }

  private tickReadyCheck(): void {
    const s = this.search!
    const rc = s.readyCheck
    rc.timer = Math.min(READY_SECONDS, (Date.now() - this.readyStart) / 1000)
    if (rc.state === 'EveryoneReady') {
      if (Date.now() >= this.everyoneReadyAt + 1200) void this.beginDraft()
      return
    }
    if (rc.playerResponse === 'Accepted' && rc.timer >= 2.5 && !this.everyoneReadyAt) {
      rc.state = 'EveryoneReady'
      this.everyoneReadyAt = Date.now()
    } else if (rc.timer >= READY_SECONDS && rc.playerResponse !== 'Accepted') {
      // No aceptaste a tiempo: fuera de la cola, de vuelta a la sala.
      this.cancelSearch()
    }
    this.w.emit('/lol-matchmaking/v1/ready-check', rc)
  }

  private respond(answer: 'Accepted' | 'Declined'): ReturnType<Route['handler']> {
    const s = this.search
    if (!s || s.searchState !== 'Found') return fail(409, 'No hay partida que aceptar')
    s.readyCheck.playerResponse = answer
    if (answer === 'Declined') {
      s.readyCheck.declinerIds = [this.w.me.summonerId]
      this.emitSearch()
      this.w.later(800, () => this.cancelSearch())
    } else {
      this.emitSearch()
    }
    return noContent()
  }

  private emitSearch(): void {
    if (!this.search) return
    this.w.emit('/lol-matchmaking/v1/search', this.search)
  }

  private async beginDraft(): Promise<void> {
    const l = this.lobby
    if (!l || this.w.phase === 'ChampSelect') return
    this.cancelSearch(false)
    const q = QUEUES[l.gameConfig.queueId]
    const used = new Set<Pos>()
    const allies: DraftParticipant[] = []
    for (const m of l.members) {
      const pos = assignPosition(m, used, q.ranked)
      used.add(pos)
      allies.push(participant(m, pos, m.summonerId === this.w.me.summonerId))
    }
    for (const pos of POSITIONS.filter((p) => !used.has(p)))
      allies.push(fromFake(fakePlayer(), pos))
    const enemies = POSITIONS.map((pos) => fromFake(fakePlayer(), pos))
    await this.w.champSelect.start({
      mode: l.gameConfig.queueId === 450 ? 'blind' : 'ranked',
      queueId: l.gameConfig.queueId,
      isCustom: false,
      allies: shuffle(allies),
      enemies: shuffle(enemies),
      side: chance(0.5) ? 'blue' : 'red'
    })
  }

  // ───────────────────────── personalizadas ─────────────────────────

  private makeCustomGame(i: number): CustomGame {
    const names = [
      'DownQChallenge · Jornada 4 · Grupo A',
      'DownQChallenge · Jornada 4 · Grupo B',
      'Scrim Los Lobos vs Fénix',
      'Inhouse DownQ 5v5',
      'Torneo relámpago · Cuartos',
      'Práctica draft · Equipo Ónix'
    ]
    const filled = randInt(3, 9)
    return {
      id: 9000 + i * 13 + randInt(0, 12),
      lobbyName: names[i % names.length],
      ownerDisplayName: fakePlayer().gameName,
      filledPlayerSlots: filled,
      maxPlayerSlots: 10,
      filledSpectatorSlots: randInt(0, 2),
      maxSpectatorSlots: 4,
      hasPassword: i % 3 === 0,
      mapId: 11,
      gameType: 'PRACTICETOOL',
      pickType: 'TournamentPickStrategy'
    }
  }

  private joinCustom(id: number, password: string): ReturnType<Route['handler']> {
    const g = this.customGames.find((x) => x.id === id)
    if (!g) return fail(404, 'La sala ya no existe')
    if (g.hasPassword && password !== 'downq')
      return fail(403, 'Contraseña incorrecta (en demo es «downq»)')
    if (g.filledPlayerSlots >= g.maxPlayerSlots) return fail(409, 'La sala está llena')
    this.create({ isCustom: true, customGameLobby: { lobbyName: g.lobbyName } })
    const l = this.lobby!
    const me = this.local()!
    me.isLeader = false
    const owner = this.member({ ...fakePlayer(), gameName: g.ownerDisplayName }, true)
    const others = Array.from({ length: g.filledPlayerSlots - 1 }, () =>
      this.member(fakePlayer(), false)
    )
    const everyone = [owner, ...others]
    l.gameConfig.customTeam100 = everyone.slice(0, 5).map((m) => ({ ...m, teamId: 100 }))
    l.gameConfig.customTeam200 = everyone.slice(5).map((m) => ({ ...m, teamId: 200 }))
    const myTeam =
      l.gameConfig.customTeam100.length < 5
        ? l.gameConfig.customTeam100
        : l.gameConfig.customTeam200
    myTeam.push({ ...me, teamId: myTeam === l.gameConfig.customTeam100 ? 100 : 200 })
    l.members = [...everyone, me]
    g.filledPlayerSlots++
    this.emitLobby()
    // El organizador inicia la selección al cabo de un rato.
    this.customOwnerStart = this.w.later(rand(12_000, 18_000), () => void this.startCustom(true))
    return noContent()
  }

  private addBot(body: BotBody): ReturnType<Route['handler']> {
    const l = this.lobby
    if (!l?.gameConfig.isCustom) return fail(400, 'Solo en personalizadas')
    const teamId = Number(body.teamId) === 200 ? 200 : 100
    const team = teamId === 100 ? l.gameConfig.customTeam100 : l.gameConfig.customTeam200
    if (team.length >= 5) return fail(409, 'Ese equipo está completo')
    const p = fakePlayer()
    const bot: LobbyMember = {
      ...this.member(
        { ...p, gameName: `Bot ${body.botDifficulty === 'HARD' ? 'difícil' : 'intermedio'}` },
        false
      ),
      isBot: true,
      botChampionId: body.championId,
      teamId
    }
    team.push(bot)
    this.emitLobby()
    return noContent()
  }

  /** Chat de la sala personalizada: se abre con la sala y los demás anuncian su rol. */
  private lobbyChat = ''
  private announced = new Set<number>()

  private syncLobbyChat(): void {
    const l = this.lobby
    if (!l?.gameConfig.isCustom || l.gameConfig.gameMode === 'PRACTICETOOL') return
    const g = l.gameConfig
    const others = [...g.customTeam100, ...g.customTeam200, ...(g.customSpectators ?? [])]
      .filter((m) => !m.isBot && m.summonerId !== this.w.me.summonerId)
      .map((m) => ({ summonerId: m.summonerId, puuid: m.puuid, name: m.gameName ?? '' }))
    if (!this.lobbyChat) {
      this.lobbyChat = `${l.partyId}@lol-custom-game.eu1.pvp.net`
      this.announced.clear()
      this.w.social.openGroupChat(this.lobbyChat, others, 'customGame')
    } else this.w.social.setGroupMembers(this.lobbyChat, others)
    // Los jugadores (con DownQ) eligen rol al poco de entrar, sin repetir si se puede.
    const playing = [...g.customTeam100, ...g.customTeam200].filter(
      (m) => !m.isBot && m.summonerId !== this.w.me.summonerId
    )
    for (const m of playing) {
      if (this.announced.has(m.summonerId)) continue
      this.announced.add(m.summonerId)
      const chat = this.lobbyChat
      this.w.later(rand(1500, 7000), () => {
        if (this.lobbyChat !== chat) return
        const team = g.customTeam100.includes(m) ? g.customTeam100 : g.customTeam200
        const taken = new Set(team.map((x) => this.roles.get(x.summonerId)))
        const role = pick(CUSTOM_ROLES.filter((r) => !taken.has(r))) ?? pick([...CUSTOM_ROLES])
        this.roles.set(m.summonerId, role)
        this.w.social.sayInGroup(chat, m, roleMessage(role))
      })
    }
  }

  private roles = new Map<number, CustomRole>()

  private closeLobbyChat(): void {
    if (!this.lobbyChat) return
    this.w.social.closeGroupChat(this.lobbyChat)
    this.lobbyChat = ''
    this.roles.clear()
  }

  /** Cambiar de equipo o pasar a espectador (POST /lol-lobby/v2/lobby/team/{one|two|spectator}). */
  private moveMe(team: string): ReturnType<Route['handler']> {
    const l = this.lobby
    if (!l?.gameConfig.isCustom) return fail(400, 'Solo en personalizadas')
    const g = l.gameConfig
    g.customSpectators ??= []
    const target =
      team === 'one'
        ? g.customTeam100
        : team === 'two'
          ? g.customTeam200
          : team === 'spectator'
            ? g.customSpectators
            : null
    if (!target) return fail(400, `Equipo desconocido: ${team}`)
    const id = this.w.me.summonerId
    if (target.some((m) => m.summonerId === id)) return noContent()
    const limit = target === g.customSpectators ? 10 : Math.max(1, g.maxLobbySize / 2)
    if (target.length >= limit) return fail(409, 'Ese equipo está completo')
    let me: LobbyMember | undefined
    for (const list of [g.customTeam100, g.customTeam200, g.customSpectators]) {
      const i = list.findIndex((m) => m.summonerId === id)
      if (i >= 0) me = list.splice(i, 1)[0]
    }
    if (!me) return fail(404, 'No estás en la sala')
    target.push({ ...me, teamId: team === 'one' ? 100 : team === 'two' ? 200 : 0 })
    this.emitLobby()
    return noContent()
  }

  private switchTeams(): ReturnType<Route['handler']> {
    const l = this.lobby
    if (!l?.gameConfig.isCustom) return fail(400, 'Solo en personalizadas')
    const id = this.w.me.summonerId
    const in100 = l.gameConfig.customTeam100.find((m) => m.summonerId === id)
    const from = in100 ? l.gameConfig.customTeam100 : l.gameConfig.customTeam200
    const to = in100 ? l.gameConfig.customTeam200 : l.gameConfig.customTeam100
    if (to.length >= 5) return fail(409, 'El otro equipo está completo')
    const idx = from.findIndex((m) => m.summonerId === id)
    if (idx < 0) return fail(409, 'Eres espectador: únete primero a un equipo')
    const [me] = from.splice(idx, 1)
    to.push({ ...me, teamId: in100 ? 200 : 100 })
    this.emitLobby()
    return noContent()
  }

  private async startCustom(byOwner = false): Promise<Res> {
    const l = this.lobby
    if (!l?.gameConfig.isCustom) return fail(400, 'Solo en personalizadas')
    if (!byOwner && !this.local()?.isLeader) return fail(403, 'Solo el líder puede empezar')
    this.w.cancel(this.customOwnerStart)
    this.closeLobbyChat()
    const id = this.w.me.summonerId
    const myTeam = l.gameConfig.customTeam100.some((m) => m.summonerId === id)
      ? l.gameConfig.customTeam100
      : l.gameConfig.customTeam200
    const otherTeam =
      myTeam === l.gameConfig.customTeam100
        ? l.gameConfig.customTeam200
        : l.gameConfig.customTeam100
    const toTeam = (members: LobbyMember[]): DraftParticipant[] => {
      const list = members.map((m, i) => participant(m, POSITIONS[i % 5], m.summonerId === id))
      // Huecos vacíos: jugadores de relleno para que el draft 5v5 del demo esté completo.
      for (let i = list.length; i < 5; i++) list.push(fromFake(fakePlayer(), POSITIONS[i]))
      return list
    }
    if (l.gameConfig.gameMode === 'PRACTICETOOL') {
      // Herramienta de práctica: selección a ciegas con los que estéis en la sala.
      await this.w.champSelect.start({
        mode: 'blind',
        queueId: CUSTOM_QUEUE,
        isCustom: true,
        allies: l.gameConfig.customTeam100.map((m, i) =>
          participant(m, POSITIONS[i % 5], m.summonerId === id)
        ),
        enemies: [],
        side: 'blue'
      })
      return noContent()
    }
    await this.w.champSelect.start({
      mode: STRATEGY_MODE[l.gameConfig.pickType ?? ''] ?? 'tournament',
      queueId: CUSTOM_QUEUE,
      isCustom: true,
      allies: toTeam(myTeam),
      enemies: toTeam(otherTeam),
      side: myTeam === l.gameConfig.customTeam100 ? 'blue' : 'red'
    })
    return noContent()
  }
}

const PICK_STRATEGY: Record<number, string> = {
  1: 'SimulPickStrategy',
  2: 'DraftModeSinglePickStrategy',
  4: 'AllRandomPickStrategy',
  6: 'TournamentPickStrategy'
}
const STRATEGY_MODE: Record<string, DraftStart['mode']> = {
  SimulPickStrategy: 'blind',
  DraftModeSinglePickStrategy: 'ranked',
  AllRandomPickStrategy: 'random',
  TournamentPickStrategy: 'tournament'
}

interface CreateBody {
  queueId?: number
  isCustom?: boolean
  customGameLobby?: {
    lobbyName?: string
    lobbyPassword?: string
    configuration?: {
      gameMode?: string
      mapId?: number
      teamSize?: number
      mutators?: { id?: number }
    }
  }
}
interface BotBody {
  championId: number
  botDifficulty?: string
  teamId?: string | number
}

function assignPosition(m: LobbyMember, used: Set<Pos>, ranked: boolean): Pos {
  const first = LOBBY_TO_POS[m.firstPositionPreference]
  const second = LOBBY_TO_POS[m.secondPositionPreference]
  if (first && !used.has(first) && (!ranked || chance(0.8))) return first
  if (second && !used.has(second)) return second
  if (first && !used.has(first)) return first
  return pick(POSITIONS.filter((p) => !used.has(p)))
}

function participant(m: LobbyMember, position: Pos, isLocal: boolean): DraftParticipant {
  return {
    summonerId: m.summonerId,
    puuid: m.puuid,
    gameName: m.gameName ?? m.summonerName ?? 'Invocador',
    tagLine: m.tagLine ?? 'EUW',
    icon: m.summonerIconId,
    position,
    isLocal,
    isBot: m.isBot,
    botChampionId: m.botChampionId
  }
}

function fromFake(p: FakePlayer, position: Pos): DraftParticipant {
  return { ...p, position, isLocal: false, isBot: false }
}
