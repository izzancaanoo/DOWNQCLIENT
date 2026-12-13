import { useEffect, useState } from 'react'
import type { ChatMessage, Conversation, LobbyMember } from '@shared/types'
import { parseRoleMessage, roleMessage, type CustomRole } from '@shared/lobbyRoles'
import { lcu, lcuGet, onLcuEvent } from '@renderer/lib/lcu'
import { useCustomRoles } from '@renderer/stores/customRoles'

const enc = encodeURIComponent
/** Tipos de conversación que usa el cliente para el chat de una sala. */
const LOBBY_TYPES = ['customGame', 'lobby']

export interface LobbyChat {
  cid: string | null
  messages: ChatMessage[]
  send(body: string): Promise<void>
  /** Elige tu rol: lo guarda, lo anuncia en el chat y lo manda como preferencia de posición. */
  chooseRole(role: CustomRole): Promise<void>
}

/** De quién es un mensaje (por summonerId o por el puuid de su id de chat). */
export function messageAuthor(m: ChatMessage, members: LobbyMember[]): LobbyMember | undefined {
  return members.find(
    (x) =>
      (m.fromSummonerId && x.summonerId === m.fromSummonerId) ||
      (!!x.puuid && !!m.fromId && m.fromId.startsWith(x.puuid))
  )
}

/** Chat de la sala personalizada; además lee los roles que anuncian los demás clientes DownQ. */
export function useLobbyChat(members: LobbyMember[], mySummonerId?: number): LobbyChat {
  const [cid, setCid] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])

  // La conversación tarda un poco en existir al entrar en la sala.
  useEffect(() => {
    if (cid) return
    let alive = true
    const look = (): void => {
      lcuGet<Conversation[]>('/lol-chat/v1/conversations').then(
        (list) => {
          if (!alive || !Array.isArray(list)) return
          const c =
            list.find((x) => x.type === LOBBY_TYPES[0]) ??
            list.find((x) => LOBBY_TYPES.includes(x.type))
          if (c) setCid(c.id)
        },
        () => {}
      )
    }
    look()
    const t = setInterval(look, 2000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [cid])

  useEffect(() => {
    if (!cid) return
    let alive = true
    lcuGet<ChatMessage[]>(`/lol-chat/v1/conversations/${enc(cid)}/messages`).then(
      (list) =>
        alive &&
        Array.isArray(list) &&
        setMessages(list.filter((x) => x && typeof x.id === 'string')),
      () => {}
    )
    const off = onLcuEvent<ChatMessage>('/lol-chat/v1/conversations/', (e) => {
      if (e.uri === `/lol-chat/v1/conversations/${cid}` && e.eventType === 'Delete') {
        setCid(null)
        setMessages([])
        return
      }
      const m = /^\/lol-chat\/v1\/conversations\/([^/]+)\/messages\/[^/]+$/.exec(e.uri)
      if (!m || decodeURIComponent(m[1]) !== cid || e.eventType !== 'Create' || !e.data?.id) return
      const msg = e.data
      setMessages((list) => (list.some((x) => x.id === msg.id) ? list : [...list, msg]))
    })
    return () => {
      alive = false
      off()
    }
  }, [cid])

  // Roles anunciados en el chat (el último de cada jugador manda).
  useEffect(() => {
    const store = useCustomRoles.getState()
    for (const msg of messages) {
      const role = parseRoleMessage(msg.body)
      if (!role) continue
      const who = msg.fromSummonerId || messageAuthor(msg, members)?.summonerId
      if (who && store.roles[who] !== role) store.set(who, role)
    }
  }, [messages, members])

  const send = async (body: string): Promise<void> => {
    if (!cid) throw new Error('El chat de la sala todavía no está listo')
    await lcu('POST', `/lol-chat/v1/conversations/${enc(cid)}/messages`, {
      body,
      type: 'groupchat'
    })
  }

  const chooseRole = async (role: CustomRole): Promise<void> => {
    if (mySummonerId) useCustomRoles.getState().set(mySummonerId, role)
    // Las personalizadas no tienen selector de posición; si el cliente lo acepta, mejor.
    void lcu('PUT', '/lol-lobby/v2/lobby/members/localMember/position-preferences', {
      firstPreference: role.toUpperCase(),
      secondPreference: 'FILL'
    }).catch(() => {})
    if (cid) await send(roleMessage(role))
  }

  return { cid, messages, send, chooseRole }
}
