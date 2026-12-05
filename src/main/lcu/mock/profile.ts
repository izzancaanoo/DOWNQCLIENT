import type { ChampionMastery, MatchGame, RankedQueueStats } from '../../../shared/types'
import type { World } from './world'
import { buildItems, buildMatch, itemPools, randomLine, type LineInput } from './history'
import {
  chance,
  fail,
  fakePlayer,
  ok,
  pick,
  POSITION_SPELLS,
  POSITIONS,
  randInt,
  route,
  shuffle,
  type Pos,
  type Route
} from './util'

const TIERS = [
  'IRON',
  'BRONZE',
  'SILVER',
  'GOLD',
  'PLATINUM',
  'EMERALD',
  'DIAMOND',
  'MASTER',
  'GRANDMASTER',
  'CHALLENGER'
]
const DIVS = ['IV', 'III', 'II', 'I']
const MAIN_POSITIONS: Pos[] = ['middle', 'middle', 'top', 'jungle', 'bottom', 'utility']

/** Invocador local: rango, maestrías, campeones y su historial. */
export class ProfileModule {
  readonly ranked: Record<string, RankedQueueStats> = {
    RANKED_SOLO_5x5: queue('RANKED_SOLO_5x5', 'GOLD', 'II', 54, 87, 79, 'PLATINUM'),
    RANKED_FLEX_SR: queue('RANKED_FLEX_SR', 'SILVER', 'I', 20, 23, 19, 'GOLD')
  }
  mastery: ChampionMastery[] = []
  history: MatchGame[] = []
  owned = new Set<number>()
  private itemSets: { accountId: number; itemSets: unknown[]; timestamp: number } = {
    accountId: 0,
    itemSets: [],
    timestamp: 0
  }
  private ready: Promise<void> | null = null

  constructor(private readonly w: World) {}

  /** Genera maestrías, campeones y 20 partidas la primera vez. */
  ensure(): Promise<void> {
    if (!this.ready) {
      this.ready = this.seed()
      this.ready.catch(() => (this.ready = null))
    }
    return this.ready
  }

  routes(): Route[] {
    const me = this.w.me
    return [
      route('GET', '/lol-summoner/v1/current-summoner', () => ok(me)),
      route('GET', '/lol-summoner/v1/current-summoner/summoner-profile', async () => {
        await this.ensure()
        const top = this.mastery[0]?.championId ?? 103
        return ok({ backgroundSkinId: top * 1000 })
      }),
      route('GET', '/lol-summoner/v1/summoners/:id', ({ params }) =>
        Number(params[0]) === me.summonerId ? ok(me) : fail(404, 'Invocador no encontrado')
      ),
      route('GET', '/lol-item-sets/v1/item-sets/:id/sets', () => ok(this.itemSets)),
      route('PUT', '/lol-item-sets/v1/item-sets/:id/sets', ({ body }) => {
        this.itemSets = { ...(body as typeof this.itemSets), timestamp: Date.now() }
        return ok(this.itemSets)
      }),
      route('GET', '/lol-ranked/v1/current-ranked-stats', () => ok({ queueMap: this.ranked })),
      route('GET', '/lol-champion-mastery/v1/local-player/champion-mastery', async () => {
        await this.ensure()
        return ok(this.mastery)
      }),
      route('GET', '/lol-champions/v1/owned-champions-minimal', async () => {
        await this.ensure()
        return ok([...this.owned].map((id) => ({ id, ownership: { owned: true } })))
      }),
      route('GET', '/lol-match-history/v1/products/lol/:puuid/matches', async ({ query }) => {
        await this.ensure()
        const beg = Number(query.get('begIndex') ?? 0)
        const end = Number(query.get('endIndex') ?? 19)
        // Como la LCU: en la lista solo aparece el jugador local de cada partida.
        const games = this.history.slice(beg, end + 1).map((g) => localOnly(g, me.puuid))
        return ok({ games: { gameCount: games.length, games } })
      }),
      route('GET', '/lol-match-history/v1/games/:id', async ({ params }) => {
        await this.ensure()
        const g = this.history.find((x) => x.gameId === Number(params[0]))
        return g ? ok(g) : fail(404, 'Partida no encontrada')
      })
    ]
  }

  /** Añade la partida al historial y actualiza LP y maestría. */
  applyResult(game: MatchGame, queueId: number, win: boolean, championId: number): void {
    this.history.unshift(game)
    const key = queueId === 420 ? 'RANKED_SOLO_5x5' : queueId === 440 ? 'RANKED_FLEX_SR' : null
    if (key) {
      const q = this.ranked[key]
      if (win) q.wins++
      else q.losses++
      adjustLp(q, win ? randInt(19, 25) : -randInt(14, 18))
      this.w.emit('/lol-ranked/v1/current-ranked-stats', { queueMap: this.ranked })
    }
    const m = this.mastery.find((x) => x.championId === championId)
    const gained = win ? randInt(1100, 1700) : randInt(600, 950)
    if (m) {
      m.championPoints += gained
      m.lastPlayTime = Date.now()
    } else {
      this.mastery.push({
        championId,
        championLevel: 1,
        championPoints: gained,
        lastPlayTime: Date.now()
      })
    }
    this.mastery.sort((a, b) => b.championPoints - a.championPoints)
    this.w.me.percentCompleteForNextLevel =
      ((this.w.me.percentCompleteForNextLevel ?? 0) + randInt(18, 30)) % 100
  }

  private async seed(): Promise<void> {
    const champs = await this.w.gd.champions()
    const pools = await itemPools(this.w.gd)
    const ids = shuffle(champs.map((c) => c.id))
    this.owned = new Set(ids.slice(0, Math.round(ids.length * 0.82)))

    const favourites = ids.slice(0, 40)
    this.mastery = favourites.map((championId, i) => {
      const points = Math.round(420_000 / Math.pow(i + 1, 1.15) + randInt(0, 4000))
      return {
        championId,
        championLevel: Math.max(1, Math.min(40, Math.floor(points / 11_000) + 1)),
        championPoints: points,
        lastPlayTime: Date.now() - randInt(1, 60) * 86_400_000
      }
    })
    for (const m of this.mastery) this.owned.add(m.championId)

    const games: MatchGame[] = []
    let t = Date.now() - randInt(2, 6) * 3_600_000
    for (let i = 0; i < 20; i++) {
      const queueId = chance(0.7) ? 420 : pick([440, 400, 450])
      const aram = queueId === 450
      const minutes = aram ? randInt(16, 24) : randInt(21, 38)
      const win = chance(0.54)
      const myPos = pick(MAIN_POSITIONS)
      const myChamp =
        favourites[Math.min(favourites.length - 1, Math.floor(Math.pow(Math.random(), 2) * 12))]
      const used = new Set([myChamp])
      const lines: LineInput[] = []
      for (const teamId of [100, 200]) {
        for (const pos of POSITIONS) {
          const isMe = teamId === 100 && pos === myPos
          const championId = isMe ? myChamp : await this.w.gd.championFor(aram ? null : pos, used)
          used.add(championId)
          const p = isMe
            ? {
                gameName: this.w.me.gameName,
                tagLine: this.w.me.tagLine,
                puuid: this.w.me.puuid,
                icon: this.w.me.profileIconId
              }
            : (({ gameName, tagLine, puuid, icon }) => ({ gameName, tagLine, puuid, icon }))(
                fakePlayer()
              )
          const teamWin = (teamId === 100) === win
          const stats = randomLine(pos, minutes, teamWin)
          lines.push({
            ...stats,
            player: p,
            championId,
            position: aram ? null : pos,
            teamId,
            spells: aram ? [4, 32] : POSITION_SPELLS[pos],
            items: buildItems(pools, pos, Math.min(6, Math.round(minutes / 6.5)))
          })
        }
      }
      games.push(
        buildMatch({
          gameId: 7_000_000_000 + i * 977 + randInt(0, 900),
          creation: t,
          durationSec: minutes * 60 + randInt(0, 59),
          queueId,
          mapId: aram ? 12 : 11,
          winner: win ? 100 : 200,
          lines
        })
      )
      t -= minutes * 60_000 + randInt(10, 600) * 60_000
    }
    this.history = games
  }
}

function queue(
  queueType: string,
  tier: string,
  division: string,
  lp: number,
  wins: number,
  losses: number,
  highest: string
): RankedQueueStats {
  return {
    queueType,
    tier,
    division,
    leaguePoints: lp,
    wins,
    losses,
    isProvisional: false,
    highestTier: highest,
    previousSeasonEndTier: highest
  }
}

function adjustLp(q: RankedQueueStats, delta: number): void {
  let tier = TIERS.indexOf(q.tier)
  let div = DIVS.indexOf(q.division)
  let lp = q.leaguePoints + delta
  if (lp >= 100) {
    lp -= 100
    if (div < 3) div++
    else if (tier < TIERS.length - 1) {
      tier++
      div = 0
    }
  } else if (lp < 0) {
    if (div > 0) {
      div--
      lp = 75
    } else if (tier > 0) {
      tier--
      div = 3
      lp = 75
    } else lp = 0
  }
  q.tier = TIERS[tier]
  q.division = DIVS[div]
  q.leaguePoints = lp
}

function localOnly(g: MatchGame, puuid: string): MatchGame {
  const id = g.participantIdentities.find((p) => p.player.puuid === puuid)
  if (!id) return g
  return {
    ...g,
    participants: g.participants.filter((p) => p.participantId === id.participantId),
    participantIdentities: [id]
  }
}
