import { useEffect, useState } from 'react'
import type { LobbyMember } from '@shared/types'
import { useLcu } from '@renderer/stores/lcu'
import { useSocial } from '@renderer/stores/social'
import { lcuGet } from './lcu'

export interface RiotName {
  name: string
  tag: string
}

/**
 * Riot ID de los miembros de una sala. El cliente de LoL a veces manda el nombre vacío (desde
 * el cambio a Riot ID «summonerName» viene en blanco), así que si falta se busca: primero entre
 * tus amigos y si no, al propio cliente por su puuid o id de invocador.
 */
const cache = new Map<string, RiotName>()
const pending = new Map<string, Promise<RiotName | null>>()

const fromMember = (m: Partial<LobbyMember> & { gameTag?: string }): RiotName | null => {
  const name = m.gameName?.trim() || m.summonerName?.split('#')[0]?.trim()
  return name ? { name, tag: m.tagLine || m.gameTag || '' } : null
}

function lookup(m: LobbyMember): Promise<RiotName | null> {
  const key = m.puuid || String(m.summonerId)
  let p = pending.get(key)
  if (!p) {
    p = (async () => {
      const tries = [
        m.puuid && `/lol-summoner/v2/summoners/puuid/${m.puuid}`,
        m.summonerId && `/lol-summoner/v1/summoners/${m.summonerId}`
      ].filter(Boolean) as string[]
      for (const path of tries) {
        const s = await lcuGet<{ gameName?: string; tagLine?: string; displayName?: string }>(
          path
        ).catch(() => null)
        const name = s?.gameName?.trim() || s?.displayName?.split('#')[0]?.trim()
        if (name) {
          const found = { name, tag: s?.tagLine ?? '' }
          cache.set(key, found)
          return found
        }
      }
      return null
    })()
    pending.set(key, p)
  }
  return p
}

/** Nombre y tag de un miembro de la sala (busca el nombre si el cliente no lo manda). */
export function useMemberName(m: LobbyMember | undefined): RiotName {
  const me = useLcu((s) => s.summoner)
  const friends = useSocial((s) => s.friends)
  const key = m ? m.puuid || String(m.summonerId) : ''
  const direct = m ? fromMember(m) : null
  const isMe = !!m && !!me && (m.summonerId === me.summonerId || m.puuid === me.puuid)
  const friend = m
    ? friends.find((f) => f.puuid === m.puuid || f.summonerId === m.summonerId)
    : undefined
  const known =
    direct ??
    (isMe && me?.gameName ? { name: me.gameName, tag: me.tagLine ?? '' } : null) ??
    (friend ? { name: friend.gameName, tag: friend.gameTag } : null) ??
    (key ? (cache.get(key) ?? null) : null)
  const [, setFound] = useState(0)
  const missing = !known && !!m && !m.isBot
  useEffect(() => {
    if (!missing || !m) return
    let alive = true
    void lookup(m).then((r) => alive && r && setFound((n) => n + 1))
    return () => {
      alive = false
    }
  }, [missing, m])
  if (known) return known
  if (m?.isBot) return { name: 'Bot', tag: '' }
  return { name: 'Invocador', tag: '' }
}
