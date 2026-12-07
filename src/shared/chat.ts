/**
 * Avisos internos que el cliente de LoL mete en los chats como si fueran mensajes
 * («joined_party», «left_room», «party_invite_accepted»…). Nunca se enseñan tal cual.
 */
const TEXT: Record<string, string> = {
  joined_party: 'se ha unido al grupo',
  left_party: 'ha salido del grupo',
  joined_lobby: 'se ha unido a la sala',
  left_lobby: 'ha salido de la sala',
  party_invite_accepted: 'ha aceptado la invitación',
  party_invite_declined: 'ha rechazado la invitación',
  kicked_from_party: 'ha sido expulsado del grupo',
  promoted_to_leader: 'ahora es el líder del grupo'
}

export function isSystemChat(m: { type?: string; body?: string }): boolean {
  const body = (m.body ?? '').trim()
  return m.type === 'system' || /^[a-z]+(_[a-z0-9]+)+$/i.test(body)
}

/** Texto en español del aviso, o null si no aporta nada (entrar o salir de una sala de chat). */
export function systemChatText(body: string): string | null {
  const key = body.trim().toLowerCase()
  if (/^(joined|left)_room$/.test(key)) return null
  return TEXT[key] ?? null
}
