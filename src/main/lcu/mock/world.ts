import type { GameflowPhase, GameflowSession, LcuEventType, Summoner } from '../../../shared/types'
import { GameData } from './gamedata'
import { ChampSelectModule } from './champselect'
import { GameModule } from './game'
import { LobbyModule } from './lobby'
import { PerksModule } from './perks'
import { ProfileModule } from './profile'
import { SocialModule } from './social'
import { ok, route, type Route } from './util'

export type Emit = (uri: string, data: unknown, type?: LcuEventType) => void

/**
 * Estado compartido del cliente simulado. Cada módulo (sala, selección, partida,
 * social, perfil, runas) recibe el mundo y se comunica con los demás a través de él.
 */
export class World {
  phase: GameflowPhase = 'None'
  readonly gd = new GameData()
  readonly me: Summoner = {
    summonerId: 1001,
    puuid: 'mock-puuid-local',
    gameName: 'DownQ Tester',
    tagLine: 'DQC',
    profileIconId: 4568,
    summonerLevel: 187,
    percentCompleteForNextLevel: 62
  }

  readonly profile: ProfileModule
  readonly perks: PerksModule
  readonly social: SocialModule
  readonly lobby: LobbyModule
  readonly champSelect: ChampSelectModule
  readonly game: GameModule

  private timers = new Set<NodeJS.Timeout>()
  private intervals = new Set<NodeJS.Timeout>()

  constructor(private readonly push: Emit) {
    this.profile = new ProfileModule(this)
    this.perks = new PerksModule(this)
    this.social = new SocialModule(this)
    this.lobby = new LobbyModule(this)
    this.champSelect = new ChampSelectModule(this)
    this.game = new GameModule(this)
  }

  emit(uri: string, data: unknown, type: LcuEventType = 'Update'): void {
    this.push(uri, data, type)
  }

  setPhase(phase: GameflowPhase): void {
    if (phase === this.phase) return
    this.phase = phase
    this.emit('/lol-gameflow/v1/gameflow-phase', phase)
    this.emit('/lol-gameflow/v1/session', this.gameflowSession())
    this.social.onPhase(phase)
  }

  gameflowSession(): GameflowSession {
    const lobby = this.lobby.lobby
    const queueId = this.game.queueId ?? lobby?.gameConfig.queueId ?? -1
    return {
      phase: this.phase,
      gameData: {
        gameId: this.game.gameId ?? 0,
        isCustomGame: lobby?.gameConfig.isCustom ?? false,
        queue: {
          id: queueId,
          gameMode: lobby?.gameConfig.gameMode ?? 'CLASSIC',
          description: this.lobby.queueName(queueId)
        },
        teamOne: this.game.roster('ORDER'),
        teamTwo: this.game.roster('CHAOS')
      }
    }
  }

  routes(): Route[] {
    return [
      route('GET', '/lol-gameflow/v1/gameflow-phase', () => ok(this.phase)),
      route('GET', '/lol-gameflow/v1/session', () => ok(this.gameflowSession())),
      ...this.profile.routes(),
      ...this.perks.routes(),
      ...this.social.routes(),
      ...this.lobby.routes(),
      ...this.champSelect.routes(),
      ...this.game.routes()
    ]
  }

  /** setTimeout que se cancela al detener el modo demo. */
  later(ms: number, fn: () => void): NodeJS.Timeout {
    const t = setTimeout(() => {
      this.timers.delete(t)
      fn()
    }, ms)
    this.timers.add(t)
    return t
  }

  cancel(t: NodeJS.Timeout | null | undefined): void {
    if (!t) return
    clearTimeout(t)
    clearInterval(t)
    this.timers.delete(t)
    this.intervals.delete(t)
  }

  every(ms: number, fn: () => void): NodeJS.Timeout {
    const t = setInterval(fn, ms)
    this.intervals.add(t)
    return t
  }

  dispose(): void {
    for (const t of this.timers) clearTimeout(t)
    for (const t of this.intervals) clearInterval(t)
    this.timers.clear()
    this.intervals.clear()
  }
}
