import type { LiveGameData, LivePlayer } from '@shared/types'

/**
 * Estimación de recompensas (shutdown) y del oro de cada asesinato con las reglas actuales de
 * Riot (parche 26). El juego no da estos números en su API pública y leerlos de la memoria
 * sería baneable por Vanguard, así que se recalculan a partir de los sucesos y el farmeo:
 *
 * - Oro base por asesinato: 300 hasta nivel 6, +10 por nivel después (420 a nivel 18).
 * - Primera sangre: +100.
 * - La recompensa crece 1 de cada 3 de oro ganado con asesinatos y asistencias y ~1 de cada
 *   20 de oro de súbditos y monstruos (1 de cada 7 si estás en negativo).
 * - Los primeros 100 son un colchón: el shutdown es lo que pasa de ahí, hasta 700 por muerte
 *   (lo que sobra se queda para la siguiente vida).
 * - Al morir sin shutdown, tu valor baja 1 por cada 3,5 de oro que das (mínimo 100 por muerte).
 * - Asistencias: la mitad del oro del asesinato (máx. la mitad del base), repartida.
 *
 * No se tiene en cuenta la reducción por equipo que va perdiendo ni la de asistencias al
 * principio, así que los números son aproximados.
 */

const BUFFER = 100
const MAX_SHUTDOWN = 700
const MIN_KILL = 100
/** oro medio por súbdito o monstruo */
const CS_GOLD = 21
/** los primeros súbditos llegan a las líneas hacia el minuto 1:30 */
const FIRST_WAVE = 90

export interface KillGold {
  /** oro que se llevó quien mató */
  gold: number
  /** parte de ese oro que era shutdown */
  shutdown: number
  firstBlood: boolean
  /** oro de cada asistente */
  assist: number
}

export interface Bounties {
  /** shutdown actual de cada jugador (clave: summonerName) */
  shutdown: Map<string, number>
  /** oro de cada asesinato (clave: EventID) */
  kills: Map<number, KillGold>
}

export const baseGold = (level: number): number => 300 + Math.max(0, Math.min(18, level) - 6) * 10

/** Redondea como el marcador del juego (a 50). */
export const roundBounty = (n: number): number => Math.round(n / 50) * 50

/**
 * Lleva la cuenta durante la partida. Con cada lectura de la API (cada segundo) suma el farmeo
 * real de cada jugador y procesa los asesinatos nuevos, así el oro de cada asesinato queda
 * fijo. Si se abre a mitad de partida, lo anterior se reparte de forma aproximada.
 */
export class BountyTracker {
  private value = new Map<string, number>()
  private cs = new Map<string, number>()
  private kills = new Map<number, KillGold>()
  private lastEvent = -1
  private lastTime = FIRST_WAVE
  private firstBlood = true

  private reset(): void {
    this.value.clear()
    this.cs.clear()
    this.kills.clear()
    this.lastEvent = -1
    this.lastTime = FIRST_WAVE
    this.firstBlood = true
  }

  update(live: LiveGameData): Bounties {
    const now = live.gameData.gameTime
    const players = live.allPlayers
    if (now + 5 < this.lastTime && this.lastEvent >= 0) this.reset()
    const find = (name?: string): LivePlayer | undefined =>
      name
        ? players.find(
            (p) =>
              p.riotIdGameName === name ||
              p.riotIdGameName === name.split('#')[0] ||
              p.summonerName === name ||
              p.summonerName.split('#')[0] === name
          )
        : undefined
    const from = this.lastTime
    const span = Math.max(1, now - from)
    /** CS en el segundo t, repartiendo lo farmeado desde la última lectura. */
    const csAt = (p: LivePlayer, t: number): number => {
      const before = this.cs.get(p.summonerName) ?? 0
      const k = Math.min(1, Math.max(0, (t - from) / span))
      return before + (p.scores.creepScore - before) * k
    }
    const farmed = new Map<string, number>()
    const farm = (t: number): void => {
      for (const p of players) {
        const cs = csAt(p, t)
        const prev = farmed.get(p.summonerName) ?? this.cs.get(p.summonerName) ?? 0
        if (cs <= prev) continue
        farmed.set(p.summonerName, cs)
        const v = this.value.get(p.summonerName) ?? 0
        this.value.set(p.summonerName, v + ((cs - prev) * CS_GOLD) / (v < 0 ? 7 : 20))
      }
    }
    const get = (p: LivePlayer): number => this.value.get(p.summonerName) ?? 0
    const put = (p: LivePlayer, v: number): void => void this.value.set(p.summonerName, v)
    const levelAt = (p: LivePlayer, t: number): number =>
      Math.max(1, Math.round(1 + (p.level - 1) * Math.min(1, now ? t / now : 1)))

    const fresh = live.events.Events.filter(
      (e) => e.EventID > this.lastEvent && e.EventName === 'ChampionKill'
    ).sort((a, b) => a.EventTime - b.EventTime)
    for (const e of fresh) {
      const victim = find(e.VictimName)
      const killer = find(e.KillerName)
      // Rematado por torre o súbditos sin ningún campeón: no da oro ni cambia la recompensa.
      if (!victim || !killer || killer.team === victim.team) continue
      farm(e.EventTime)
      // nivel: el de ahora si el asesinato es reciente; si no, aproximado
      const level = now - e.EventTime < 5 ? victim.level : levelAt(victim, e.EventTime)
      const base = baseGold(level)
      const v = get(victim)
      const shutdown = Math.min(Math.max(0, v - BUFFER), MAX_SHUTDOWN)
      const gold = Math.round(
        shutdown > 0 ? base + shutdown : v < 0 ? Math.max(MIN_KILL, base + v) : base
      )
      const fb = this.firstBlood
      this.firstBlood = false
      const assisters = (e.Assisters ?? [])
        .map(find)
        .filter((p): p is LivePlayer => !!p && p.team === killer.team && p !== killer)
      const assistPool = assisters.length ? Math.min(gold / 2, base / 2) : 0
      const assist = assisters.length ? Math.round(assistPool / assisters.length) : 0

      // Quien muere: pierde el shutdown (lo que pase de 700 se queda) o se deprecia.
      if (shutdown > 0) {
        const extra = v - BUFFER - shutdown
        put(victim, extra > 0 ? BUFFER + extra : 0)
      } else {
        put(victim, v - (gold + assistPool) / 3.5)
      }
      // Quien mata: el shutdown cobrado estando en positivo no suma recompensa.
      const kv = get(killer)
      put(killer, kv + (gold + (fb ? 100 : 0) - (kv > 0 ? shutdown : 0)) / 3)
      for (const a of assisters) put(a, get(a) + assist / 3)

      this.kills.set(e.EventID, {
        gold: gold + (fb ? 100 : 0),
        shutdown: Math.round(shutdown),
        firstBlood: fb,
        assist
      })
    }
    farm(now)
    for (const p of players) this.cs.set(p.summonerName, p.scores.creepScore)
    this.lastTime = Math.max(this.lastTime, now)
    this.lastEvent = Math.max(this.lastEvent, ...live.events.Events.map((e) => e.EventID))

    const shutdown = new Map<string, number>()
    for (const p of players)
      shutdown.set(p.summonerName, Math.min(Math.max(0, get(p) - BUFFER), MAX_SHUTDOWN))
    return { shutdown, kills: new Map(this.kills) }
  }
}
