import { useEffect, useState } from 'react'
import { api, lcuGet } from '@renderer/lib/lcu'

/**
 * Chat de un canal de Twitch, solo para leerlo (overlay de partida). Se entra como espectador
 * anónimo al chat público, así que no hace falta iniciar sesión ni guardar ninguna clave.
 */
export interface TwitchMessage {
  id: string
  user: string
  name: string
  color: string
  /** «/me»: el texto va del color del nombre */
  action: boolean
  parts: ({ text: string } | { emote: string; name: string })[]
}

export type TwitchStatus = 'connecting' | 'connected' | 'offline'

const URL = 'wss://irc-ws.chat.twitch.tv:443'
const KEEP = 30
const COLORS = ['#ff7f50', '#5fd4e6', '#9acd32', '#ff69b4', '#daa520', '#b18cff', '#4fc3a1']

/** Canal a partir de lo que escriba el usuario: nombre, @nombre o enlace. '' si no vale. */
export function cleanChannel(v: string): string {
  const s = v
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^(www\.|m\.)?twitch\.tv\/(popout\/)?/, '')
    .replace(/^[@#]/, '')
    .replace(/[/?#].*$/, '')
  return /^[a-z0-9_]{3,25}$/.test(s) ? s : ''
}

interface IrcLine {
  tags: Record<string, string>
  nick: string
  command: string
  params: string[]
}

export function parseIrc(line: string): IrcLine | null {
  const m = /^(?:@(\S+) )?(?::(\S+) )?(\S+)(?: (.*))?$/.exec(line)
  if (!m) return null
  const tags: Record<string, string> = {}
  for (const t of (m[1] ?? '').split(';')) {
    const i = t.indexOf('=')
    if (i > 0)
      tags[t.slice(0, i)] = t
        .slice(i + 1)
        .replace(/\\(.)/g, (_, c: string) => ({ s: ' ', ':': ';', n: ' ', r: ' ' })[c] ?? c)
  }
  const rest = m[4] ?? ''
  const at = rest.startsWith(':') ? 0 : rest.indexOf(' :')
  const middle = at < 0 ? rest : rest.slice(0, at)
  const params = middle.split(' ').filter(Boolean)
  if (at >= 0) params.push(rest.slice(at + (at === 0 && rest.startsWith(':') ? 1 : 2)))
  return { tags, nick: (m[2] ?? '').split('!')[0], command: m[3], params }
}

/** Separa el texto y los emotes (Twitch da sus posiciones contando caracteres, no UTF-16). */
export function splitEmotes(text: string, emotes = ''): TwitchMessage['parts'] {
  const chars = Array.from(text)
  const spots = emotes
    .split('/')
    .flatMap((e) => {
      const [id, ranges] = e.split(':')
      return (ranges ?? '').split(',').map((r) => {
        const [from, to] = r.split('-').map(Number)
        return { id, from, to }
      })
    })
    .filter((s) => /^\w+$/.test(s.id) && s.to >= s.from && s.to < chars.length)
    .sort((a, b) => a.from - b.from)
  const out: TwitchMessage['parts'] = []
  let pos = 0
  for (const s of spots) {
    if (s.from < pos) continue
    if (s.from > pos) out.push({ text: chars.slice(pos, s.from).join('') })
    out.push({ emote: s.id, name: chars.slice(s.from, s.to + 1).join('') })
    pos = s.to + 1
  }
  if (pos < chars.length) out.push({ text: chars.slice(pos).join('') })
  return out
}

function toMessage(l: IrcLine): TwitchMessage {
  let text = l.params[1] ?? ''
  const action = text.startsWith('\u0001ACTION ')
  if (action) text = text.slice(8).split('\u0001')[0]
  const sum = Array.from(l.nick).reduce((n, c) => n + c.charCodeAt(0), 0)
  return {
    id: l.tags.id || crypto.randomUUID(),
    user: l.nick,
    name: l.tags['display-name'] || l.nick,
    color: /^#[0-9a-f]{6}$/i.test(l.tags.color ?? '') ? l.tags.color : COLORS[sum % COLORS.length],
    action,
    parts: splitEmotes(text, l.tags.emotes)
  }
}

/** Mensajes del canal en directo; se reconecta solo. Con `channel` vacío no se conecta. */
export function useTwitchChat(channel: string): {
  messages: TwitchMessage[]
  status: TwitchStatus
} {
  const [messages, setMessages] = useState<TwitchMessage[]>([])
  const [status, setStatus] = useState<TwitchStatus>('connecting')

  useEffect(() => {
    if (!channel) return
    let ws: WebSocket | null = null
    let alive = true
    let retry: ReturnType<typeof setTimeout> | undefined
    let wait = 1000
    let lastSeen = Date.now()

    const connect = (): void => {
      if (!alive) return
      setStatus('connecting')
      lastSeen = Date.now()
      const sock = new WebSocket(URL)
      ws = sock
      sock.onopen = () => {
        sock.send('CAP REQ :twitch.tv/tags twitch.tv/commands')
        sock.send(`NICK justinfan${10000 + Math.floor(Math.random() * 80000)}`)
        sock.send(`JOIN #${channel}`)
      }
      sock.onmessage = (e) => {
        if (!alive || ws !== sock) return
        lastSeen = Date.now()
        for (const raw of String(e.data).split('\r\n')) {
          const l = raw ? parseIrc(raw) : null
          if (!l) continue
          if (l.command === 'PING') sock.send(`PONG :${l.params[0] ?? 'tmi.twitch.tv'}`)
          else if (l.command === 'RECONNECT') sock.close()
          else if (l.command === 'ROOMSTATE') {
            wait = 1000
            setStatus('connected')
          } else if (l.command === 'PRIVMSG') {
            const m = toMessage(l)
            setMessages((list) => [...list, m].slice(-KEEP))
          } else if (l.command === 'CLEARMSG') {
            // Lo que borran los moderadores también desaparece aquí.
            setMessages((list) => list.filter((m) => m.id !== l.tags['target-msg-id']))
          } else if (l.command === 'CLEARCHAT') {
            const user = l.params[1]
            setMessages((list) => (user ? list.filter((m) => m.user !== user) : []))
          }
        }
      }
      sock.onclose = () => {
        if (!alive || ws !== sock) return
        setStatus('offline')
        retry = setTimeout(connect, wait)
        wait = Math.min(wait * 2, 30_000)
      }
    }
    connect()
    // Twitch manda un PING cada ~5 min: si no llega nada en 7, la conexión está muerta.
    const watchdog = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN && Date.now() - lastSeen > 420_000) ws.close()
    }, 30_000)
    return () => {
      alive = false
      clearTimeout(retry)
      clearInterval(watchdog)
      ws?.close()
      setMessages([])
    }
  }, [channel])

  return { messages, status }
}

/** El canal que tiene puesto en la web del torneo el jugador que usa el cliente ('' si no tiene). */
export function useTournamentChannel(): string {
  const [channel, setChannel] = useState('')
  useEffect(() => {
    let alive = true
    const look = async (): Promise<void> => {
      const me = await lcuGet<{ gameName?: string; tagLine?: string }>(
        '/lol-summoner/v1/current-summoner'
      )
      const res = await api.ddq.tournament()
      const id = `${me?.gameName}#${me?.tagLine}`.toLowerCase()
      const p = res.data?.jugadores.find((j) => j.riotId?.toLowerCase() === id)
      if (alive) setChannel(cleanChannel(p?.twitch?.canal ?? ''))
    }
    const run = (): void => void look().catch(() => {})
    run()
    const t = setInterval(run, 60_000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])
  return channel
}
