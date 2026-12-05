import type {
  EogPlayer,
  EogStats,
  GameflowPlayer,
  Item,
  LiveEvent,
  LiveGameData,
  LivePlayer
} from '../../../shared/types'
import type { World } from './world'
import { buildMatch, itemPools, KEYSTONES } from './history'
import {
  chance,
  fail,
  noContent,
  ok,
  pick,
  rand,
  randInt,
  route,
  type Pos,
  type Route
} from './util'

export interface GamePlayer {
  summonerId: number
  puuid: string
  gameName: string
  tagLine: string
  icon: number
  team: 'ORDER' | 'CHAOS'
  ally: boolean
  isLocal: boolean
  championId: number
  position: Pos
  spells: [number, number]
  skinId: number
}

interface Sim extends GamePlayer {
  champName: string
  alias: string
  kills: number
  deaths: number
  assists: number
  cs: number
  jungleCs: number
  gold: number
  spent: number
  items: number[]
  level: number
  deadUntil: number
  damage: number
  wards: number
  /** para los multiasesinatos */
  lastKill?: number
  multi?: number
}

const GAME_SECONDS_PER_TICK = 30
const DRAGONS = ['Fire', 'Earth', 'Water', 'Air', 'Hextech', 'Chemtech']
const CS_RATE: Record<Pos, number> = { top: 7.2, jungle: 1.1, middle: 7.8, bottom: 8.4, utility: 1 }
const CARRY_WEIGHT: Record<Pos, number> = {
  top: 1.1,
  jungle: 1.2,
  middle: 1.4,
  bottom: 1.5,
  utility: 0.5
}

/** Partida en curso (Live Client Data API simulada) y pantalla de fin de partida. */
export class GameModule {
  gameId: number | null = null
  queueId: number | null = null
  private isCustom = false
  private sims: Sim[] = []
  private time = 0
  private endAt = 0
  private events: LiveEvent[] = []
  private eventId = 0
  private loop: NodeJS.Timeout | null = null
  private eog: EogStats | null = null
  private items = new Map<number, Item>()
  private pools: Record<Pos, number[]> | null = null
  private towers = { ORDER: 0, CHAOS: 0 }
  private dragons = { ORDER: 0, CHAOS: 0 }
  private barons = { ORDER: 0, CHAOS: 0 }
  private nextDragon = 300
  private nextBaron = 1200

  constructor(private readonly w: World) {}

  routes(): Route[] {
    return [
      route('GET', '/liveclientdata/allgamedata', () =>
        this.w.phase === 'InProgress' ? ok(this.liveData()) : fail(404, 'No hay partida en curso')
      ),
      route('GET', '/lol-end-of-game/v1/eog-stats-block', () =>
        this.eog ? ok(this.eog) : fail(404, 'Sin estadísticas')
      ),
      route('POST', '/lol-end-of-game/v1/state/dismiss-stats', () => {
        this.eog = null
        this.w.lobby.leave()
        this.w.setPhase('None')
        return noContent()
      })
    ]
  }

  roster(team: 'ORDER' | 'CHAOS'): GameflowPlayer[] {
    return this.sims
      .filter((s) => s.team === team)
      .map((s) => ({
        championId: s.championId,
        summonerId: s.summonerId,
        puuid: s.puuid,
        summonerName: s.gameName,
        gameName: s.gameName,
        selectedPosition: s.position.toUpperCase(),
        team: team === 'ORDER' ? 1 : 2
      }))
  }

  async start(info: {
    gameId: number
    queueId: number
    isCustom: boolean
    players: GamePlayer[]
  }): Promise<void> {
    this.w.cancel(this.loop)
    this.gameId = info.gameId
    this.queueId = info.queueId
    this.isCustom = info.isCustom
    this.time = 0
    this.events = []
    this.eventId = 0
    this.eog = null
    this.towers = { ORDER: 0, CHAOS: 0 }
    this.dragons = { ORDER: 0, CHAOS: 0 }
    this.barons = { ORDER: 0, CHAOS: 0 }
    this.nextDragon = 300
    this.nextBaron = 1200
    this.endAt = randInt(24, 34) * 60
    const champs = await this.w.gd.champions()
    try {
      this.items = await this.w.gd.items()
    } catch {
      this.items = new Map()
    }
    this.pools = await itemPools(this.w.gd)
    this.sims = info.players.map((p) => {
      const c = champs.find((x) => x.id === p.championId)
      return {
        ...p,
        champName: c?.name ?? 'Campeón',
        alias: c?.alias ?? 'Unknown',
        kills: 0,
        deaths: 0,
        assists: 0,
        cs: 0,
        jungleCs: 0,
        gold: 500,
        spent: 0,
        items: [],
        level: 1,
        deadUntil: 0,
        damage: 0,
        wards: 0
      }
    })
    this.w.setPhase('GameStart')
    this.w.later(3500, () => {
      this.w.setPhase('InProgress')
      this.event('GameStart')
      this.loop = this.w.every(1000, () => this.tick())
    })
  }

  // ───────────────────────── simulación ─────────────────────────

  private tick(): void {
    const dt = GAME_SECONDS_PER_TICK
    this.time += dt
    const t = this.time
    if (t >= 65 && !this.events.some((e) => e.EventName === 'MinionsSpawning'))
      this.event('MinionsSpawning')

    for (const s of this.sims) {
      const rate = CS_RATE[s.position] * (t < 90 ? 0 : 1)
      const csGain = Math.round(((rate * dt) / 60) * (0.8 + Math.random() * 0.4))
      if (s.position === 'jungle') s.jungleCs += Math.round(((5.6 * dt) / 60) * (t < 90 ? 0 : 1))
      else s.cs += csGain
      s.gold += Math.round(dt * 2.1 + csGain * 21 + (s.position === 'utility' ? dt * 0.9 : 0))
      s.wards += s.position === 'utility' ? (chance(0.6) ? 1 : 0) : chance(0.15) ? 1 : 0
      s.level = Math.min(18, Math.max(s.level, Math.floor(1 + t / 100 + s.kills * 0.25)))
      this.shop(s)
    }

    // Peleas: más frecuentes según avanza la partida.
    const fights = t < 180 ? (chance(0.25) ? 1 : 0) : randInt(0, t > 1200 ? 3 : 2)
    for (let i = 0; i < fights; i++) this.skirmish()

    if (t >= this.nextDragon) {
      this.nextDragon += 300
      const team = this.favoured()
      this.dragons[team]++
      this.event('DragonKill', {
        KillerName: this.pickPlayer(team, 'jungle').gameName,
        DragonType: pick(DRAGONS)
      })
    }
    if (t >= 720 && chance(0.28)) {
      const team = this.favoured()
      this.towers[team]++
      this.event('TurretKilled', { KillerName: this.pickPlayer(team).gameName })
    }
    if (t >= this.nextBaron && chance(0.35)) {
      this.nextBaron = t + 360
      const team = this.favoured()
      this.barons[team]++
      this.event('BaronKill', { KillerName: this.pickPlayer(team, 'jungle').gameName })
    }

    if (t >= this.endAt) this.end()
  }

  private strength(team: 'ORDER' | 'CHAOS'): number {
    const kills = this.sims.filter((s) => s.team === team).reduce((n, s) => n + s.kills, 0)
    return (
      1 +
      kills * 0.12 +
      this.towers[team] * 0.25 +
      this.dragons[team] * 0.2 +
      this.barons[team] * 0.6
    )
  }

  private favoured(): 'ORDER' | 'CHAOS' {
    const o = this.strength('ORDER')
    const c = this.strength('CHAOS')
    return Math.random() < o / (o + c) ? 'ORDER' : 'CHAOS'
  }

  private pickPlayer(team: 'ORDER' | 'CHAOS', prefer?: Pos): Sim {
    const list = this.sims.filter((s) => s.team === team)
    if (prefer && chance(0.7)) return list.find((s) => s.position === prefer) ?? pick(list)
    return pick(list)
  }

  private skirmish(): void {
    const team = this.favoured()
    const enemy = team === 'ORDER' ? 'CHAOS' : 'ORDER'
    const alive = (tm: string): Sim[] =>
      this.sims.filter((s) => s.team === tm && s.deadUntil <= this.time)
    const killers = alive(team)
    const victims = alive(enemy)
    if (!killers.length || !victims.length) return
    const killer = weighted(killers)
    this.kill(killer, pick(victims), team, enemy, alive)
    // A veces el mismo jugador encadena varias muertes (doble, triple…).
    while (chance(0.3) && alive(enemy).length && (killer.multi ?? 0) < 5)
      this.kill(killer, pick(alive(enemy)), team, enemy, alive)
  }

  private kill(
    killer: Sim,
    victim: Sim,
    team: string,
    enemy: string,
    alive: (tm: string) => Sim[]
  ): void {
    const killers = alive(team)
    const helpers = killers.filter((s) => s !== killer && chance(0.45)).slice(0, 3)
    const first = !this.events.some((e) => e.EventName === 'ChampionKill')
    killer.kills++
    killer.gold += first ? 400 : 300
    killer.damage += randInt(900, 2600)
    victim.deaths++
    victim.deadUntil = this.time + 8 + victim.level * 2.2
    for (const h of helpers) {
      h.assists++
      h.gold += 150
      h.damage += randInt(300, 1200)
    }
    if (first) this.event('FirstBlood', { KillerName: killer.gameName })
    this.event('ChampionKill', {
      KillerName: killer.gameName,
      VictimName: victim.gameName,
      Assisters: helpers.map((h) => h.gameName)
    })
    killer.multi = this.time - (killer.lastKill ?? -99) <= 10 ? (killer.multi ?? 0) + 1 : 1
    killer.lastKill = this.time
    if (killer.multi >= 2)
      this.event('Multikill', { KillerName: killer.gameName, KillStreak: killer.multi })
    if (alive(enemy).length === 0) this.event('Ace', { Acer: killer.gameName })
    for (const s of this.sims) s.damage += randInt(80, 420)
  }

  private shop(s: Sim): void {
    if (!this.pools) return
    if (s.items.length >= 6) return
    const pool = this.pools[s.position].filter((id) => !s.items.includes(id))
    const boots = { top: 3047, jungle: 3111, middle: 3020, bottom: 3006, utility: 3158 }[s.position]
    const next = s.items.length === 1 && !s.items.includes(boots) ? boots : pool[0]
    if (!next) return
    const price = this.items.get(next)?.priceTotal ?? 3000
    if (s.gold - s.spent >= price) {
      s.items.push(next)
      s.spent += price
    }
  }

  private event(name: string, extra: Partial<LiveEvent> = {}): void {
    this.events.push({ EventID: this.eventId++, EventName: name, EventTime: this.time, ...extra })
  }

  private end(): void {
    this.w.cancel(this.loop)
    this.loop = null
    const winner = this.strength('ORDER') >= this.strength('CHAOS') ? 'ORDER' : 'CHAOS'
    this.event('GameEnd', {})
    const minutes = this.time / 60
    const local = this.sims.find((s) => s.isLocal)!
    const toTeamId = (t: string): number => (t === 'ORDER' ? 100 : 200)

    const eogPlayer = (s: Sim): EogPlayer => ({
      summonerName: s.gameName,
      gameName: s.gameName,
      puuid: s.puuid,
      championId: s.championId,
      spell1Id: s.spells[0],
      spell2Id: s.spells[1],
      items: [
        ...s.items,
        ...Array(6 - s.items.length).fill(0),
        s.position === 'utility' || s.position === 'jungle' ? 3364 : 3340
      ],
      teamId: toTeamId(s.team),
      isLocalPlayer: s.isLocal,
      detectedTeamPosition: s.position.toUpperCase(),
      stats: {
        CHAMPIONS_KILLED: s.kills,
        NUM_DEATHS: s.deaths,
        ASSISTS: s.assists,
        MINIONS_KILLED: s.cs,
        NEUTRAL_MINIONS_KILLED: s.jungleCs,
        GOLD_EARNED: s.gold,
        TOTAL_DAMAGE_DEALT_TO_CHAMPIONS: s.damage,
        VISION_SCORE: Math.round(s.wards * 1.6 + minutes * 0.4),
        LEVEL: s.level,
        WIN: s.team === winner ? 1 : 0,
        ...extraStats(s, minutes)
      }
    })
    const teams = (['ORDER', 'CHAOS'] as const).map((team) => {
      const players = this.sims.filter((s) => s.team === team).map(eogPlayer)
      return {
        teamId: toTeamId(team),
        isWinningTeam: team === winner,
        isPlayerTeam: team === local.team,
        stats: {
          CHAMPIONS_KILLED: players.reduce((n, p) => n + p.stats.CHAMPIONS_KILLED, 0),
          GOLD_EARNED: players.reduce((n, p) => n + p.stats.GOLD_EARNED, 0),
          TURRETS_KILLED: this.towers[team],
          DRAGONS_KILLED: this.dragons[team],
          BARONS_KILLED: this.barons[team]
        },
        players
      }
    })
    this.eog = {
      gameId: this.gameId ?? 0,
      gameLength: this.time,
      gameMode: 'CLASSIC',
      queueType:
        this.queueId === 420
          ? 'RANKED_SOLO_5x5'
          : this.queueId === 440
            ? 'RANKED_FLEX_SR'
            : 'NORMAL',
      teams,
      localPlayer: eogPlayer(local)
    }

    const ordered = [...this.sims].sort((a, b) =>
      a.team === b.team ? 0 : a.team === 'ORDER' ? -1 : 1
    )
    const match = buildMatch({
      gameId: this.gameId ?? 0,
      creation: Date.now() - this.time * 1000,
      durationSec: this.time,
      queueId: this.isCustom ? 0 : (this.queueId ?? 420),
      mapId: 11,
      winner: toTeamId(winner),
      lines: ordered.map((s) => ({
        player: { gameName: s.gameName, tagLine: s.tagLine, puuid: s.puuid, icon: s.icon },
        championId: s.championId,
        position: s.position,
        teamId: toTeamId(s.team),
        spells: s.spells,
        kills: s.kills,
        deaths: s.deaths,
        assists: s.assists,
        cs: s.cs,
        jungleCs: s.jungleCs,
        gold: s.gold,
        damage: s.damage,
        vision: Math.round(s.wards * 1.6 + minutes * 0.4),
        level: s.level,
        items: eogPlayer(s).items,
        keystone: pick(KEYSTONES[s.position])
      }))
    })
    this.w.profile.applyResult(match, this.queueId ?? 0, local.team === winner, local.championId)

    this.w.setPhase('WaitingForStats')
    this.w.later(2500, () => {
      this.w.setPhase('EndOfGame')
      this.w.emit('/lol-end-of-game/v1/eog-stats-block', this.eog)
    })
  }

  private liveData(): LiveGameData {
    const local = this.sims.find((s) => s.isLocal)!
    const live = (s: Sim): LivePlayer => ({
      championName: s.champName,
      rawChampionName: `game_character_displayname_${s.alias}`,
      riotIdGameName: s.gameName,
      summonerName: `${s.gameName}#${s.tagLine}`,
      team: s.team,
      level: s.level,
      isDead: s.deadUntil > this.time,
      respawnTimer: Math.max(0, s.deadUntil - this.time),
      position: s.position.toUpperCase(),
      scores: {
        kills: s.kills,
        deaths: s.deaths,
        assists: s.assists,
        creepScore: s.cs + s.jungleCs,
        wardScore: s.wards
      },
      items: s.items.map((id, slot) => ({
        itemID: id,
        displayName: this.items.get(id)?.name ?? '',
        price: this.items.get(id)?.priceTotal ?? 0,
        count: 1,
        slot
      }))
    })
    return {
      activePlayer: {
        summonerName: `${local.gameName}#${local.tagLine}`,
        riotId: `${local.gameName}#${local.tagLine}`,
        level: local.level,
        currentGold: Math.max(0, local.gold - local.spent)
      },
      allPlayers: this.sims.map(live),
      events: { Events: this.events },
      gameData: { gameMode: 'CLASSIC', gameTime: this.time + rand(0, 0.9), mapName: 'Map11' }
    }
  }
}

function weighted(list: Sim[]): Sim {
  const total = list.reduce((n, s) => n + CARRY_WEIGHT[s.position], 0)
  let r = Math.random() * total
  for (const s of list) {
    r -= CARRY_WEIGHT[s.position]
    if (r <= 0) return s
  }
  return list[0]
}

/** Resto de estadísticas del final de partida (las mismas claves que el cliente real). */
function extraStats(
  s: {
    damage: number
    gold: number
    kills: number
    deaths: number
    wards: number
    position: string
  },
  minutes: number
): Record<string, number> {
  const r = (a: number, b: number): number => Math.round(a + Math.random() * (b - a))
  const tank = s.position === 'top' || s.position === 'jungle' || s.position === 'utility'
  const magic = r(10, 80) / 100
  const trueDmg = r(2, 12) / 100
  const taken = Math.round(minutes * r(tank ? 900 : 500, tank ? 1400 : 900))
  return {
    MAGIC_DAMAGE_DEALT_TO_CHAMPIONS: Math.round(s.damage * magic),
    TRUE_DAMAGE_DEALT_TO_CHAMPIONS: Math.round(s.damage * trueDmg),
    PHYSICAL_DAMAGE_DEALT_TO_CHAMPIONS: Math.round(s.damage * (1 - magic - trueDmg)),
    TOTAL_DAMAGE_DEALT: Math.round(s.damage * r(5, 9)),
    TOTAL_DAMAGE_TAKEN: taken,
    TOTAL_DAMAGE_SELF_MITIGATED: Math.round((taken * r(tank ? 70 : 25, tank ? 140 : 60)) / 100),
    TOTAL_HEAL: Math.round(minutes * r(60, s.position === 'utility' ? 600 : 260)),
    TOTAL_DAMAGE_DEALT_TO_BUILDINGS: r(0, 9000),
    TOTAL_DAMAGE_DEALT_TO_OBJECTIVES: r(2000, s.position === 'jungle' ? 40000 : 14000),
    TURRETS_KILLED: r(0, 3),
    TIME_CCING_OTHERS: r(4, tank ? 60 : 25),
    GOLD_SPENT: Math.round((s.gold * r(85, 98)) / 100),
    WARD_PLACED: Math.round(s.wards),
    WARD_KILLED: r(0, s.position === 'utility' ? 12 : 5),
    VISION_WARDS_BOUGHT_IN_GAME: r(0, s.position === 'utility' ? 8 : 3),
    LARGEST_KILLING_SPREE: Math.min(s.kills, r(0, 6)),
    LARGEST_MULTI_KILL: s.kills ? r(1, Math.min(3, s.kills)) : 0,
    LARGEST_CRITICAL_STRIKE: s.position === 'bottom' ? r(400, 1300) : r(0, 300)
  }
}
