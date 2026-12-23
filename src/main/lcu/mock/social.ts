import type {
  ChatMe,
  ChatMessage,
  Conversation,
  Friend,
  FriendGroup,
  FriendRequest,
  GameflowPhase
} from '../../../shared/types'
import type { World } from './world'
import {
  chance,
  fail,
  fakePlayer,
  noContent,
  ok,
  pick,
  rand,
  randInt,
  route,
  uid,
  type Route
} from './util'

const TIERS = ['SILVER', 'GOLD', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND']
const DIVS = ['IV', 'III', 'II', 'I']
const STATUS_MSGS = [
  '',
  '',
  'Camino a diamante 💎',
  'DownQChallenge 🏆',
  'solo duo',
  'no me hables si pierdo',
  'main jungla',
  'GG WP'
]

/** Lo que escriben los aliados en el chat de la selección. */
const TEAM_LINES = [
  'mid o feed',
  'voy jungla',
  'si me dejáis voy top',
  'buenas equipo, gl hf',
  'no baneéis a mi main porfa',
  'cambio de rol alguien?',
  'jugad seguro las primeras',
  'gg ez ya',
  'vamos a por la victoria 💪',
  'yo soy el pick de confianza'
]

const REPLIES = {
  greet: ['¡Buenas! ¿Qué tal?', 'Eyy, ¿qué pasa?', 'Holaa', '¡Qué pasa máquina!'],
  play: [
    'Venga, invítame',
    'Dame 5 min y entro',
    'Hoy no puedo, mañana sí',
    'Va, ¿clasificatoria?',
    'Si vas mid yo voy jungla'
  ],
  question: [
    'Pues no sé, la verdad',
    'Yo creo que sí',
    'Ni idea jaja',
    'Depende del parche',
    'Sí, totalmente'
  ],
  generic: ['Jajaja', 'Literal', 'Buah', 'Tremendo', 'Ya ves', 'Eso es así', 'xD', 'Confirmo'],
  ingame: ['Estoy en partida, ahora te digo', 'En game, luego hablamos'],
  random: [
    '¿Jugamos una?',
    '¿Has visto el nuevo parche?',
    'Me han baneado a mi main otra vez 😭',
    '¿Duo para el torneo?',
    'Esta noche hay partido del DownQChallenge'
  ]
}

interface GroupMember {
  summonerId: number
  puuid: string
  name: string
  /** en ranked, en lugar de los ids reales */
  obfuscatedPuuid?: string
}

/** Amigos, presencia y chat del invocador simulado. */
export class SocialModule {
  private friends: Friend[] = []
  // Carpetas como las del cliente real (la 0 es la general).
  private groups: FriendGroup[] = [
    { id: 0, name: '**Default', priority: 0, collapsed: false, isMetaGroup: false },
    { id: 1, name: 'DownQChallenge', priority: 2, collapsed: false, isMetaGroup: false },
    { id: 2, name: 'Clash', priority: 1, collapsed: false, isMetaGroup: false }
  ]
  private conversations = new Map<string, ChatMessage[]>()
  /** chats de grupo (selección de campeones): id → aliados */
  private groupChats = new Map<string, GroupMember[]>()
  /** tipo de cada chat de grupo («championSelect», «customGame»…) */
  private groupTypes = new Map<string, string>()
  private me: ChatMe

  constructor(private readonly w: World) {
    const m = w.me
    this.me = {
      id: `${m.puuid}@eu1.pvp.net`,
      puuid: m.puuid,
      summonerId: m.summonerId,
      gameName: m.gameName,
      gameTag: m.tagLine,
      availability: 'chat',
      statusMessage: 'DownQChallenge 🏆',
      icon: m.profileIconId,
      lol: { gameStatus: 'outOfGame', rankedLeagueTier: 'GOLD', rankedLeagueDivision: 'II' }
    }
    for (let i = 0; i < 16; i++) this.friends.push(this.makeFriend())
    this.friends.forEach((f, i) => {
      const g = this.groups[i % 5 === 0 ? 2 : i % 3 === 0 ? 0 : 1]
      Object.assign(f, {
        groupId: g.id,
        groupName: g.name,
        displayGroupId: g.id,
        displayGroupName: g.name
      })
    })
    this.seedConversations()
  }

  /** Arranca la simulación de presencia y mensajes espontáneos. */
  private requests: FriendRequest[] = []

  /** Solicitud de amistad entrante (en el demo, al rato de abrir y de vez en cuando). */
  private incomingRequest(): void {
    const p = fakePlayer()
    const r: FriendRequest = {
      puuid: p.puuid,
      pid: `${p.puuid}@eu1.pvp.net`,
      id: `${p.puuid}@eu1.pvp.net`,
      summonerId: p.summonerId,
      gameName: p.gameName,
      gameTag: p.tagLine,
      icon: p.icon,
      direction: 'in'
    }
    this.requests.push(r)
    this.w.emit(`/lol-chat/v2/friend-requests/${r.puuid}`, r, 'Create')
    this.w.emit('/lol-chat/v2/friend-requests', this.requests, 'Update')
  }

  start(): void {
    this.w.later(20_000, () => this.incomingRequest())
    this.w.every(240_000, () => chance(0.5) && this.incomingRequest())
    this.w.every(9000, () => this.drift())
    const spontaneous = (): void => {
      this.w.later(rand(60_000, 110_000), () => {
        const f = pick(this.online())
        if (f) this.receive(f, pick(REPLIES.random))
        spontaneous()
      })
    }
    this.w.later(25_000, () => {
      const f = pick(this.online())
      if (f) this.receive(f, pick(REPLIES.random))
      spontaneous()
    })
  }

  routes(): Route[] {
    return [
      route('GET', '/lol-chat/v1/me', () => ok(this.me)),
      route('PUT', '/lol-chat/v1/me', ({ body }) => {
        const b = body as Partial<ChatMe>
        if (b.availability) this.me.availability = b.availability
        if (typeof b.statusMessage === 'string')
          this.me.statusMessage = b.statusMessage.slice(0, 100)
        this.w.emit('/lol-chat/v1/me', this.me)
        return ok(this.me)
      }),
      route('GET', '/lol-chat/v1/friends', () => ok(this.friends)),
      route('GET', '/lol-chat/v1/friend-groups', () => ok(this.groups)),
      route('DELETE', '/lol-chat/v1/friends/:id', ({ params }) => {
        const f = this.friends.find((x) => x.id === params[0])
        if (!f) return fail(404, 'Amigo no encontrado')
        this.friends = this.friends.filter((x) => x !== f)
        this.w.emit(`/lol-chat/v1/friends/${f.id}`, null, 'Delete')
        return noContent()
      }),
      route('GET', '/lol-chat/v2/friend-requests', () => ok(this.requests)),
      route('PUT', '/lol-chat/v2/friend-requests/:id', ({ params }) => {
        const r = this.requests.find((x) => x.puuid === params[0])
        if (!r) return fail(404, 'Solicitud no encontrada')
        this.requests = this.requests.filter((x) => x !== r)
        const f = this.makeFriend(r.gameName, r.gameTag)
        f.availability = 'chat'
        f.lol.gameStatus = 'outOfGame'
        this.friends.push(f)
        this.w.emit(`/lol-chat/v2/friend-requests/${r.puuid}`, null, 'Delete')
        this.w.emit(`/lol-chat/v1/friends/${f.id}`, f, 'Create')
        return noContent()
      }),
      route('DELETE', '/lol-chat/v2/friend-requests/:id', ({ params }) => {
        this.requests = this.requests.filter((x) => x.puuid !== params[0])
        this.w.emit(`/lol-chat/v2/friend-requests/${params[0]}`, null, 'Delete')
        return noContent()
      }),
      route('POST', '/lol-chat/v2/friend-requests', ({ body }) => {
        const b = body as { gameName?: string; tagLine?: string }
        if (!b.gameName?.trim()) return fail(400, 'Escribe un Riot ID')
        this.w.later(rand(2500, 4500), () => {
          const f = this.makeFriend(
            b.gameName!.trim().slice(0, 16),
            (b.tagLine || 'EUW').slice(0, 5)
          )
          f.availability = 'chat'
          f.lol.gameStatus = 'outOfGame'
          this.friends.push(f)
          this.w.emit(`/lol-chat/v1/friends/${f.id}`, f, 'Create')
          this.w.later(1500, () => this.receive(f, '¡Gracias por la solicitud! ¿Jugamos?'))
        })
        return noContent()
      }),
      route('GET', '/lol-chat/v1/conversations', () => ok(this.conversationList())),
      route('GET', '/lol-chat/v1/conversations/:id/messages', ({ params }) =>
        ok(this.conversations.get(params[0]) ?? [])
      ),
      route('POST', '/lol-chat/v1/conversations/:id/messages', ({ params, body }) => {
        const text = String((body as { body?: string })?.body ?? '')
          .trim()
          .slice(0, 500)
        if (!text) return fail(400, 'Mensaje vacío')
        const team = this.groupChats.get(params[0])
        if (team) {
          const msg = this.add(
            params[0],
            this.me.id,
            text,
            false,
            Date.now(),
            'groupchat',
            this.me.summonerId
          )
          if (team.length && chance(0.6))
            this.w.later(rand(1500, 4000), () => {
              const m = pick(team)
              if (this.groupChats.has(params[0]))
                this.add(
                  params[0],
                  `${m.puuid || m.obfuscatedPuuid}@eu1.pvp.net`,
                  pick(['ok', 'va', 'vale', 'jaja', 'perfecto', 'dale']),
                  false,
                  Date.now(),
                  'groupchat',
                  m.summonerId,
                  m.obfuscatedPuuid
                )
            })
          return ok(msg)
        }
        const f = this.friends.find((x) => x.id === params[0])
        if (!f) return fail(404, 'Conversación no encontrada')
        const msg = this.add(f.id, this.me.id, text)
        this.replyTo(f, text)
        return ok(msg)
      })
    ]
  }

  /** Abre el chat de equipo de la selección; los aliados escriben de vez en cuando. */
  openGroupChat(id: string, team: GroupMember[], type = 'championSelect'): void {
    this.groupChats.set(id, team)
    this.groupTypes.set(id, type)
    this.conversations.set(id, [])
    this.w.emit(`/lol-chat/v1/conversations/${id}`, { id, type }, 'Create')
    const talk = (n: number): void => {
      if (!n || !team.length) return
      this.w.later(rand(5000, 14000), () => {
        if (!this.groupChats.has(id)) return
        const m = pick(team)
        this.add(
          id,
          `${m.puuid || m.obfuscatedPuuid}@eu1.pvp.net`,
          pick(TEAM_LINES),
          false,
          Date.now(),
          'groupchat',
          m.summonerId,
          m.obfuscatedPuuid
        )
        talk(n - 1)
      })
    }
    talk(randInt(2, 4))
  }

  /** Actualiza quién está en un chat de grupo (gente que entra o sale de la sala). */
  setGroupMembers(id: string, team: GroupMember[]): void {
    if (this.groupChats.has(id)) this.groupChats.set(id, team)
  }

  /** Un mensaje de otro jugador en un chat de grupo. */
  sayInGroup(id: string, from: { summonerId: number; puuid: string }, body: string): void {
    if (!this.groupChats.has(id)) return
    this.add(id, `${from.puuid}@eu1.pvp.net`, body, false, Date.now(), 'groupchat', from.summonerId)
  }

  closeGroupChat(id: string): void {
    this.groupTypes.delete(id)
    if (!this.groupChats.delete(id)) return
    this.conversations.delete(id)
    this.w.emit(`/lol-chat/v1/conversations/${id}`, null, 'Delete')
  }

  findBySummonerId(id: number): Friend | undefined {
    return this.friends.find((f) => f.summonerId === id)
  }

  /** Un amigo conectado y libre al azar (para invitaciones del modo demo). */
  randomFreeFriend(): Friend | undefined {
    const free = this.friends.filter((f) => this.isFree(f))
    return free[Math.floor(Math.random() * free.length)]
  }

  /** ¿Puede este amigo unirse a una sala ahora mismo? */
  isFree(f: Friend): boolean {
    return f.availability === 'chat' && (f.lol.gameStatus ?? 'outOfGame') === 'outOfGame'
  }

  setFriendStatus(f: Friend, gameStatus: string): void {
    f.lol.gameStatus = gameStatus
    f.availability = gameStatus === 'outOfGame' ? 'chat' : 'dnd'
    this.w.emit(`/lol-chat/v1/friends/${f.id}`, f)
  }

  onPhase(phase: GameflowPhase): void {
    const status: Record<string, string> = {
      Lobby: 'hosting_RANKED_SOLO_5x5',
      Matchmaking: 'inQueue',
      ReadyCheck: 'inQueue',
      ChampSelect: 'championSelect',
      GameStart: 'inGame',
      InProgress: 'inGame'
    }
    this.me.lol = { ...this.me.lol, gameStatus: status[phase] ?? 'outOfGame' }
    this.me.availability = [
      'Matchmaking',
      'ReadyCheck',
      'ChampSelect',
      'GameStart',
      'InProgress'
    ].includes(phase)
      ? 'dnd'
      : 'chat'
    this.w.emit('/lol-chat/v1/me', this.me)
  }

  // ───────────────────────── interno ─────────────────────────

  private makeFriend(name?: string, tag?: string): Friend {
    const p = fakePlayer()
    const r = Math.random()
    const availability =
      r < 0.35 ? 'chat' : r < 0.45 ? 'away' : r < 0.6 ? 'dnd' : r < 0.67 ? 'mobile' : 'offline'
    const gameStatus =
      availability === 'dnd' ? pick(['inGame', 'inGame', 'championSelect', 'inQueue']) : 'outOfGame'
    return {
      id: `${p.puuid}@eu1.pvp.net`,
      puuid: p.puuid,
      summonerId: p.summonerId,
      gameName: name ?? p.gameName,
      gameTag: tag ?? p.tagLine,
      availability,
      icon: p.icon,
      statusMessage: pick(STATUS_MSGS),
      lol: {
        gameStatus,
        level: String(p.level),
        championId: gameStatus === 'inGame' ? String(randInt(1, 160)) : '',
        rankedLeagueTier: pick(TIERS),
        rankedLeagueDivision: pick(DIVS),
        timeStamp: String(Date.now() - randInt(1, 30) * 60_000),
        gameQueueType: 'RANKED_SOLO_5x5'
      }
    }
  }

  private online(): Friend[] {
    return this.friends.filter((f) => f.availability === 'chat' || f.availability === 'away')
  }

  /** Cambios de estado espontáneos (alguien entra en partida, se conecta…). */
  private drift(): void {
    const f = pick(this.friends)
    if (!f) return
    const transitions: Record<string, () => void> = {
      offline: () => {
        f.availability = 'chat'
        f.lol.gameStatus = 'outOfGame'
      },
      chat: () => {
        if (chance(0.5)) {
          f.availability = 'dnd'
          f.lol.gameStatus = 'inQueue'
        } else f.availability = pick(['away', 'offline'])
      },
      away: () => (f.availability = pick(['chat', 'offline'])),
      mobile: () => (f.availability = pick(['offline', 'chat'])),
      dnd: () => {
        const next: Record<string, string> = {
          inQueue: 'championSelect',
          championSelect: 'inGame',
          inGame: 'outOfGame'
        }
        f.lol.gameStatus = next[f.lol.gameStatus ?? 'inGame'] ?? 'outOfGame'
        if (f.lol.gameStatus === 'inGame') {
          f.lol.championId = String(randInt(1, 160))
          f.lol.timeStamp = String(Date.now())
        }
        if (f.lol.gameStatus === 'outOfGame') f.availability = 'chat'
      }
    }
    transitions[f.availability]?.()
    this.w.emit(`/lol-chat/v1/friends/${f.id}`, f)
  }

  private add(
    conversationId: string,
    fromId: string,
    body: string,
    historical = false,
    at = Date.now(),
    type = 'chat',
    fromSummonerId?: number,
    fromObfuscatedPuuid?: string
  ): ChatMessage {
    const msg: ChatMessage = {
      id: uid('m'),
      body,
      fromId,
      fromSummonerId,
      fromObfuscatedPuuid,
      isHistorical: historical,
      timestamp: new Date(at).toISOString(),
      type
    }
    const list = this.conversations.get(conversationId) ?? []
    list.push(msg)
    this.conversations.set(conversationId, list)
    if (!historical)
      this.w.emit(`/lol-chat/v1/conversations/${conversationId}/messages/${msg.id}`, msg, 'Create')
    return msg
  }

  private receive(f: Friend, text: string): void {
    this.add(f.id, f.id, text)
  }

  private replyTo(f: Friend, text: string): void {
    if (f.availability === 'offline' || f.availability === 'mobile') return
    const t = text.toLowerCase()
    let pool = REPLIES.generic
    if (f.availability === 'dnd') pool = REPLIES.ingame
    else if (/^(hola|buenas|ey|hey|que tal|qué tal)/.test(t)) pool = REPLIES.greet
    else if (/(juga|partida|duo|dúo|ranked|clasif|lol|game)/.test(t)) pool = REPLIES.play
    else if (t.includes('?')) pool = REPLIES.question
    this.w.later(rand(1400, 3600), () => this.receive(f, pick(pool)))
  }

  private seedConversations(): void {
    const withFriends = this.friends.slice(0, 3)
    const scripts = [
      ['¿Te vienes al DownQChallenge este finde?', 'Claro, ¿a qué hora?', 'Sábado a las 18:00'],
      ['GG la de ayer', 'Buah, qué remontada'],
      ['¿Me pasas tus runas de Ahri?', 'Electrocutar con Dominación, de secundaria Brujería']
    ]
    withFriends.forEach((f, i) => {
      let at = Date.now() - (i + 1) * 3_600_000
      scripts[i].forEach((line, j) => {
        this.add(f.id, j % 2 === 0 ? f.id : this.me.id, line, true, at)
        at += 60_000 * (j + 1)
      })
    })
  }

  private conversationList(): Conversation[] {
    return [...this.conversations.entries()].map(([id, msgs]) => ({
      id,
      type: this.groupTypes.get(id) ?? 'chat',
      unreadMessageCount: 0,
      lastMessage: msgs[msgs.length - 1] ?? null
    }))
  }
}
