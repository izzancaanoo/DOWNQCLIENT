import type { ChampSelectPlayer, ChampSelectSession, ChatMessage } from './types'

/**
 * Apodos que pone el cliente de LoL cuando oculta a los jugadores en la selección (ranked), con el
 * mismo orden y los mismos textos que el oficial (MY_TEAM_HIDDEN_NAME_KEYS de su
 * rcp-fe-lol-champ-select): así todo el equipo ve los mismos nombres. Nunca se intenta averiguar
 * el nombre real (saltarse la ocultación está prohibido por Riot).
 */
export const HIDDEN_ALIASES = ['Gromp', 'Krug', 'Lóbrego', 'Picuchillo', 'Cangrejo escurridizo']

const playerKey = (p: ChampSelectPlayer): string => p.obfuscatedPuuid || p.puuid || ''

/**
 * Hueco que tenía cada aliado al empezar la selección. El apodo va con él: si dos jugadores se
 * cambian el turno, cambian de sitio pero conservan el apodo.
 */
let slots = new Map<string, number>()
let slotsGame: number | undefined

function originalSlot(session: ChampSelectSession, p: ChampSelectPlayer): number {
  const keys = session.myTeam.map(playerKey)
  // Otra selección: otra partida, o nadie de los que se recordaban.
  if (session.gameId !== slotsGame || !keys.some((k) => k && slots.has(k))) {
    slots = new Map()
    slotsGame = session.gameId
  }
  keys.forEach((k, i) => {
    if (k && !slots.has(k)) slots.set(k, i)
  })
  const now = session.myTeam.findIndex((x) => x.cellId === p.cellId)
  return slots.get(playerKey(p)) ?? Math.max(0, now)
}

/** Nombre visible de un jugador de la selección: su Riot ID o, si está oculto, su apodo. */
export function playerName(session: ChampSelectSession, p: ChampSelectPlayer | undefined): string {
  if (!p) return 'Invocador'
  const hidden = p.nameVisibilityType === 'HIDDEN'
  if (!session.myTeam.some((x) => x.cellId === p.cellId)) {
    if (p.gameName && !hidden) return p.gameName
    return `Enemigo ${
      Math.max(
        0,
        session.theirTeam.findIndex((x) => x.cellId === p.cellId)
      ) + 1
    }`
  }
  const alias = HIDDEN_ALIASES[originalSlot(session, p) % HIDDEN_ALIASES.length]
  if (!p.gameName || hidden) return alias
  // Tú (y tu dúo) en ranked: el nombre y el apodo con el que te ven los demás.
  return p.nameVisibilityType === 'UNHIDDEN' ? `${p.gameName} (${alias})` : p.gameName
}

/**
 * Qué aliado ha escrito un mensaje del chat de la selección. En ranked los mensajes no llevan el
 * jugador real, sino los mismos identificadores ocultos que la sesión.
 */
export function chatSender(
  session: ChampSelectSession | null | undefined,
  m: ChatMessage
): ChampSelectPlayer | undefined {
  const same = (a?: string | number, b?: string | number): boolean => !!a && !!b && a === b
  const from = (m.fromId ?? '').split('@')[0]
  return session?.myTeam.find(
    (p) =>
      same(m.fromPuuid, p.puuid) ||
      same(m.fromObfuscatedPuuid, p.obfuscatedPuuid) ||
      same(m.fromSummonerId, p.summonerId) ||
      same(m.fromObfuscatedSummonerId, p.obfuscatedSummonerId) ||
      same(from, p.puuid) ||
      same(from, p.obfuscatedPuuid)
  )
}
