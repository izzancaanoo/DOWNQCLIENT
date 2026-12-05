import type { MatchGame, MatchParticipant } from '../../../shared/types'
import type { GameData } from './gamedata'
import { pick, randInt, shuffle, type Pos } from './util'

/** Objetos completos habituales por posición (se filtran contra items.json). */
export const ITEM_POOLS: Record<Pos, number[]> = {
  top: [3071, 3053, 6333, 3075, 3065, 3748, 6631, 3181, 6610, 3742],
  jungle: [3071, 6333, 3742, 3156, 3814, 6692, 6698, 3161, 6610, 3074],
  middle: [6655, 3157, 3089, 3135, 3165, 4645, 3102, 4646, 3118, 3116],
  bottom: [3031, 6672, 3094, 3046, 3072, 3036, 3085, 6675, 3153, 3033],
  utility: [3190, 3107, 3504, 3222, 6617, 3109, 3050, 2065, 6620, 4005]
}
export const BOOTS: Record<Pos, number[]> = {
  top: [3047, 3111],
  jungle: [3047, 3111, 3158],
  middle: [3020, 3158],
  bottom: [3006],
  utility: [3158, 3117, 3047]
}
const TRINKET: Record<Pos, number> = {
  top: 3340,
  jungle: 3364,
  middle: 3340,
  bottom: 3363,
  utility: 3364
}

export const KEYSTONES: Record<Pos, number[]> = {
  top: [8010, 8437, 8230],
  jungle: [8010, 8112, 8128],
  middle: [8112, 8229, 8214, 8010],
  bottom: [8008, 8005, 8369],
  utility: [8214, 8439, 8465]
}
export const KEYSTONE_STYLE: Record<number, number> = {
  8005: 8000,
  8008: 8000,
  8010: 8000,
  8112: 8100,
  8128: 8100,
  8214: 8200,
  8229: 8200,
  8230: 8200,
  8437: 8400,
  8439: 8400,
  8465: 8400,
  8369: 8300
}
const SUB_STYLE: Record<number, number> = {
  8000: 8400,
  8100: 8300,
  8200: 8300,
  8300: 8000,
  8400: 8000
}

export const LANE: Record<Pos, [string, string]> = {
  top: ['TOP', 'SOLO'],
  jungle: ['JUNGLE', 'NONE'],
  middle: ['MIDDLE', 'SOLO'],
  bottom: ['BOTTOM', 'DUO_CARRY'],
  utility: ['BOTTOM', 'DUO_SUPPORT']
}

let validPools: Promise<Record<Pos, number[]>> | null = null

/** Pools filtrados por los objetos que existen en el parche actual. */
export function itemPools(gd: GameData): Promise<Record<Pos, number[]>> {
  if (!validPools) {
    validPools = gd
      .items()
      .then((items) => {
        const out = {} as Record<Pos, number[]>
        for (const pos of Object.keys(ITEM_POOLS) as Pos[]) {
          const list = ITEM_POOLS[pos].filter((id) => items.has(id))
          out[pos] = list.length >= 4 ? list : ITEM_POOLS[pos]
        }
        return out
      })
      .catch(() => ITEM_POOLS)
  }
  return validPools
}

/** Build final de un jugador: botas + N objetos + baratija en el hueco 6. */
export function buildItems(pools: Record<Pos, number[]>, pos: Pos, count: number): number[] {
  const core = shuffle(pools[pos]).slice(0, Math.max(0, count - 1))
  const items = [pick(BOOTS[pos]), ...core].slice(0, Math.max(1, count))
  while (items.length < 6) items.push(0)
  return [...items.slice(0, 6), TRINKET[pos]]
}

export interface LineInput {
  player: { gameName: string; tagLine: string; puuid: string; icon: number }
  championId: number
  position: Pos | null
  teamId: number
  spells: [number, number]
  kills: number
  deaths: number
  assists: number
  cs: number
  jungleCs: number
  gold: number
  damage: number
  vision: number
  level: number
  items: number[]
  keystone: number
}

/** Línea de estadísticas creíble para una posición y duración. */
export function randomLine(
  pos: Pos,
  minutes: number,
  win: boolean
): Omit<LineInput, 'player' | 'championId' | 'position' | 'teamId' | 'spells' | 'items'> {
  const m = minutes
  const carry = pos !== 'utility'
  const kills =
    randInt(carry ? 1 : 0, carry ? Math.round(m / 2.6) : Math.round(m / 7)) +
    (win ? randInt(0, 3) : 0)
  const deaths = randInt(win ? 0 : 2, win ? Math.round(m / 6) : Math.round(m / 3.6))
  const assists = randInt(2, pos === 'utility' ? Math.round(m / 1.4) : Math.round(m / 2.2))
  const csPerMin = { top: 7, jungle: 1.2, middle: 7.6, bottom: 8.3, utility: 1.1 }[pos]
  const cs = Math.round(m * csPerMin * (0.8 + Math.random() * 0.3))
  const jungleCs =
    pos === 'jungle' ? Math.round(m * 5.6 * (0.85 + Math.random() * 0.3)) : randInt(0, 8)
  return {
    kills,
    deaths,
    assists,
    cs,
    jungleCs,
    gold: Math.round(m * (pos === 'utility' ? 300 : 410) + kills * 300 + assists * 110),
    damage: Math.round(m * (carry ? 820 : 360) * (0.7 + Math.random() * 0.6) + kills * 900),
    vision: Math.round(m * (pos === 'utility' ? 2.4 : pos === 'jungle' ? 1.3 : 0.75)),
    level: Math.min(18, Math.round(6 + m / 2.4 + (kills - deaths) / 3)),
    keystone: pick(KEYSTONES[pos])
  }
}

export function buildMatch(opts: {
  gameId: number
  creation: number
  durationSec: number
  queueId: number
  mapId: number
  winner: number
  lines: LineInput[]
}): MatchGame {
  const participants: MatchParticipant[] = opts.lines.map((l, i) => {
    const primary = KEYSTONE_STYLE[l.keystone] ?? 8000
    const [lane, role] = l.position ? LANE[l.position] : ['NONE', 'NONE']
    const it = l.items
    return {
      participantId: i + 1,
      teamId: l.teamId,
      championId: l.championId,
      spell1Id: l.spells[0],
      spell2Id: l.spells[1],
      timeline: { lane, role },
      stats: {
        win: l.teamId === opts.winner,
        kills: l.kills,
        deaths: l.deaths,
        assists: l.assists,
        champLevel: l.level,
        totalMinionsKilled: l.cs,
        neutralMinionsKilled: l.jungleCs,
        goldEarned: l.gold,
        totalDamageDealtToChampions: l.damage,
        visionScore: l.vision,
        item0: it[0] ?? 0,
        item1: it[1] ?? 0,
        item2: it[2] ?? 0,
        item3: it[3] ?? 0,
        item4: it[4] ?? 0,
        item5: it[5] ?? 0,
        item6: it[6] ?? 0,
        perk0: l.keystone,
        perkPrimaryStyle: primary,
        perkSubStyle: SUB_STYLE[primary] ?? 8300
      }
    }
  })
  return {
    gameId: opts.gameId,
    gameCreation: opts.creation,
    gameDuration: opts.durationSec,
    queueId: opts.queueId,
    gameMode: opts.mapId === 12 ? 'ARAM' : 'CLASSIC',
    mapId: opts.mapId,
    participants,
    participantIdentities: opts.lines.map((l, i) => ({
      participantId: i + 1,
      player: {
        gameName: l.player.gameName,
        tagLine: l.player.tagLine,
        summonerName: l.player.gameName,
        puuid: l.player.puuid,
        profileIcon: l.player.icon
      }
    }))
  }
}
