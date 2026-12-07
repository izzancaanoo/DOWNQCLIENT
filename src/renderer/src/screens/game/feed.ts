import type { LiveEvent, LivePlayer } from '@shared/types'
import type { KillGold } from './bounty'

export type Side = 'ORDER' | 'CHAOS'

export interface FeedItem {
  id: string
  time: number
  icon: string
  text: string
  side: Side | null
  /** true si es de tu equipo, false si es del enemigo (null: de nadie) */
  mine: boolean | null
  /** anuncio grande (multiasesinato, racha, ace…) */
  big?: boolean
  /** oro estimado que dio un asesinato (y cuánto era shutdown) */
  gold?: { total: number; shutdown: number; assist: number }
}

const DRAGON: Record<string, string> = {
  Fire: 'infernal',
  Earth: 'de montaña',
  Water: 'del océano',
  Air: 'de nubes',
  Hextech: 'hextech',
  Chemtech: 'quimtech',
  Elder: 'ancestral'
}

const MULTI: Record<number, string> = {
  2: '¡Doble asesinato!',
  3: '¡Triple asesinato!',
  4: '¡Cuádruple asesinato!',
  5: '¡PENTAKILL!'
}

/** Rachas como las anuncia el juego (asesinatos seguidos sin morir). */
const SPREE: Record<number, [string, string]> = {
  3: ['está en racha', 'Estás en racha'],
  4: ['está arrasando', 'Estás arrasando'],
  5: ['es imparable', 'Eres imparable'],
  6: ['está dominando', 'Estás dominando'],
  7: ['es divino', 'Eres divino'],
  8: ['es legendario', 'Eres legendario']
}

/** Construye los sucesos en orden cronológico, con rachas y nombres «Jugador (Campeón)». */
export function buildFeed(
  events: LiveEvent[],
  players: LivePlayer[],
  localName: string | undefined,
  kills: Map<number, KillGold> = new Map()
): FeedItem[] {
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
  const local = find(localName)
  const label = (name?: string): string => {
    const p = find(name)
    if (p) return `${p.riotIdGameName ?? p.summonerName.split('#')[0]} (${p.championName})`
    if (!name) return 'Alguien'
    if (/turret/i.test(name)) return 'una torre'
    if (/minion/i.test(name)) return 'los súbditos'
    if (/^SRU_|baron|dragon|herald/i.test(name)) return 'un monstruo'
    return name
  }
  const sideOf = (name?: string): Side | null => find(name)?.team ?? null
  const teamName = (s: Side | null): string =>
    !s
      ? 'un equipo'
      : (local ? s === local.team : s === 'ORDER')
        ? 'tu equipo'
        : 'el equipo enemigo'
  /** «Tu compañero» / «Un enemigo» / «Tú» respecto al jugador local. */
  const who = (p: LivePlayer): 'me' | 'ally' | 'enemy' =>
    local && p === local ? 'me' : local && p.team === local.team ? 'ally' : 'enemy'

  const streak = new Map<string, number>()
  const out: FeedItem[] = []
  const push = (e: LiveEvent, item: Omit<FeedItem, 'id' | 'time' | 'mine'>, n = 0): void => {
    const mine = item.side ? (local ? item.side === local.team : item.side === 'ORDER') : null
    out.push({ id: `${e.EventID}:${n}`, time: e.EventTime, mine, ...item })
  }

  for (const e of events) {
    const side = sideOf(e.KillerName)
    switch (e.EventName) {
      case 'GameStart':
        push(e, { icon: '✦', text: '¡Bienvenidos a la Grieta del Invocador!', side: null })
        break
      case 'MinionsSpawning':
        push(e, { icon: '⚑', text: 'Los súbditos han aparecido', side: null })
        break
      case 'FirstBlood': {
        // La API pone el nombre en «Recipient»; si no viene, se busca el primer asesinato.
        const name =
          e.Recipient ??
          e.KillerName ??
          events.find((x) => x.EventName === 'ChampionKill' && find(x.KillerName))?.KillerName
        push(e, {
          icon: '🩸',
          text: `¡Primera sangre para ${label(name)}!`,
          side: sideOf(name),
          big: true
        })
        break
      }
      case 'ChampionKill': {
        const k = kills.get(e.EventID)
        push(e, {
          icon: k && k.shutdown >= 50 ? '💰' : '⚔',
          text: `${label(e.KillerName)} ha eliminado a ${label(e.VictimName)}`,
          side,
          gold: k ? { total: k.gold, shutdown: k.shutdown, assist: k.assist } : undefined
        })
        const victim = find(e.VictimName)
        const killer = find(e.KillerName)
        if (victim) {
          const was = streak.get(victim.summonerName) ?? 0
          if (was >= 3)
            push(
              e,
              {
                icon: '🛑',
                text: `${label(e.KillerName)} corta la racha de ${label(e.VictimName)}`,
                side,
                big: true
              },
              1
            )
          streak.set(victim.summonerName, 0)
        }
        if (killer) {
          const n = (streak.get(killer.summonerName) ?? 0) + 1
          streak.set(killer.summonerName, n)
          const msg = SPREE[n]
          if (msg) {
            const w = who(killer)
            const text =
              w === 'me'
                ? `¡${msg[1]}!`
                : `${w === 'ally' ? 'Tu compañero' : 'Un enemigo'} ${msg[0]}: ${label(e.KillerName)}`
            push(e, { icon: n >= 5 ? '🔥' : '⚡', text, side, big: true }, 2)
          }
        }
        break
      }
      case 'Multikill': {
        const title = MULTI[e.KillStreak ?? 0]
        if (title)
          push(e, {
            icon: e.KillStreak === 5 ? '👑' : '💥',
            text: `${title} ${label(e.KillerName)}`,
            side,
            big: true
          })
        break
      }
      case 'Ace':
        push(e, {
          icon: '💀',
          text: `¡ACE! ${label(e.Acer)} remata la pelea`,
          side: sideOf(e.Acer),
          big: true
        })
        break
      case 'DragonKill':
        push(e, {
          icon: '🐉',
          text: `Dragón ${DRAGON[e.DragonType ?? ''] ?? ''} para ${teamName(side)}`,
          side
        })
        break
      case 'HeraldKill':
        push(e, { icon: '🦀', text: `Heraldo de la Grieta para ${teamName(side)}`, side })
        break
      case 'HordeKill':
        push(e, { icon: '🪲', text: `Larvas del Vacío para ${teamName(side)}`, side })
        break
      case 'BaronKill':
        push(e, { icon: '👁', text: `¡Barón Nashor para ${teamName(side)}!`, side, big: true })
        break
      case 'FirstBrick':
        push(e, { icon: '🧱', text: `Primera torre para ${teamName(side)}`, side })
        break
      case 'TurretKilled':
        push(e, { icon: '🏰', text: `Torre destruida por ${label(e.KillerName)}`, side })
        break
      case 'InhibKilled':
        push(e, {
          icon: '💠',
          text: `Inhibidor destruido por ${label(e.KillerName)}`,
          side,
          big: true
        })
        break
      case 'GameEnd':
        push(e, { icon: '🏁', text: 'Fin de la partida', side: null })
        break
    }
  }
  return out
}
