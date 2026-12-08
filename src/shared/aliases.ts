import type { ChampSelectPlayer, ChampSelectSession } from './types'

/**
 * Nombres que pone el cliente de LoL cuando oculta a los jugadores en la selección (ranked):
 * campamentos de la jungla, de arriba abajo. Nunca se intenta averiguar el nombre real
 * (saltarse la ocultación está prohibido por Riot).
 */
export const HIDDEN_ALIASES = ['Gromp', 'Lobo', 'Picuchillo', 'Krug', 'Cangrejo escurridizo']

/** Nombre visible de un jugador de la selección: su Riot ID o, si está oculto, su alias. */
export function playerName(session: ChampSelectSession, p: ChampSelectPlayer | undefined): string {
  if (!p) return 'Aliado'
  if (p.gameName) return p.gameName
  const team = session.myTeam.some((x) => x.cellId === p.cellId)
    ? session.myTeam
    : session.theirTeam
  const i = Math.max(
    0,
    team.findIndex((x) => x.cellId === p.cellId)
  )
  return HIDDEN_ALIASES[i % HIDDEN_ALIASES.length]
}
