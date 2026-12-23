import { useEffect, useRef, useState } from 'react'
import { chatSender, playerName } from '@shared/aliases'
import { isSystemChat } from '@shared/chat'
import { AnimatePresence, motion } from 'framer-motion'
import type { ChampSelectSession, ChatMessage, Conversation } from '@shared/types'
import { lcu, lcuGet, onLcuEvent } from '@renderer/lib/lcu'
import { sfx } from '@renderer/lib/sfx'
import { useGameData } from '@renderer/stores/gameData'
import { useSocial } from '@renderer/stores/social'
import { toastError } from '@renderer/stores/toast'

const enc = encodeURIComponent

/** Busca la conversación de grupo de la selección (tarda un poco en crearse al entrar). */
function useTeamConversation(): string | null {
  const [id, setId] = useState<string | null>(null)
  useEffect(() => {
    if (id) return
    let alive = true
    const look = (): void => {
      lcuGet<Conversation[]>('/lol-chat/v1/conversations').then(
        (list) => {
          const c = Array.isArray(list) ? list.find((x) => x.type === 'championSelect') : undefined
          if (alive && c) setId(c.id)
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
  }, [id])
  return id
}

/** Chat de equipo de la selección de campeones (como el del cliente, abajo a la izquierda). */
export function TeamChat({ session }: { session: ChampSelectSession }): React.JSX.Element {
  const cid = useTeamConversation()
  const me = useSocial((s) => s.me)
  const championById = useGameData((s) => s.championById)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const [preview, setPreview] = useState<ChatMessage | null>(null)
  const [text, setText] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const openRef = useRef(open)
  useEffect(() => {
    openRef.current = open
  }, [open])

  useEffect(() => {
    if (!cid) return
    let alive = true
    lcuGet<ChatMessage[]>(`/lol-chat/v1/conversations/${enc(cid)}/messages`).then(
      (list) => alive && Array.isArray(list) && setMessages(list),
      () => {}
    )
    const off = onLcuEvent<ChatMessage>('/lol-chat/v1/conversations/', (e) => {
      const m = /^\/lol-chat\/v1\/conversations\/([^/]+)\/messages\/[^/]+$/.exec(e.uri)
      if (!m || decodeURIComponent(m[1]) !== cid || e.eventType !== 'Create' || !e.data) return
      const msg = e.data
      setMessages((list) => (list.some((x) => x.id === msg.id) ? list : [...list, msg]))
      const mine = msg.fromId === useSocial.getState().me?.id
      const system = isSystemChat(msg)
      if (!mine && !system && !openRef.current) {
        sfx.message()
        setUnread((n) => n + 1)
        setPreview(msg)
      }
    })
    return () => {
      alive = false
      off()
    }
  }, [cid])

  useEffect(() => {
    if (!preview) return
    const t = setTimeout(() => setPreview(null), 4500)
    return () => clearTimeout(t)
  }, [preview])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages.length, open])

  // Sin avisos del sistema («X se ha unido/ha salido del grupo»).
  const visible = messages.filter((m) => !isSystemChat(m))

  const author = (m: ChatMessage): { name: string; mine: boolean } => {
    const p = chatSender(session, m)
    const mine =
      m.fromId === me?.id ||
      (!!me?.summonerId && m.fromSummonerId === me.summonerId) ||
      (!!p && p.cellId === session.localPlayerCellId)
    if (mine) return { name: 'Tú', mine }
    const champ = p ? championById.get(p.championId || p.championPickIntent)?.name : undefined
    const name = playerName(session, p)
    return { name: champ ? `${name} (${champ})` : name, mine }
  }

  // Para diagnosticar si algún mensaje se queda sin autor (solo qué campos trae, no el texto).
  const orphan = visible.find((m) => m.fromId !== me?.id && !chatSender(session, m))
  const orphanFields = orphan
    ? Object.entries(orphan)
        .filter(([k, v]) => k.startsWith('from') && v)
        .map(([k]) => k)
        .join(',')
    : ''
  useEffect(() => {
    if (orphanFields) window.downq.win.log('chat de selección: mensaje sin autor', orphanFields)
  }, [orphanFields])

  const send = async (): Promise<void> => {
    const body = text.trim()
    if (!body || !cid) return
    setText('')
    try {
      await lcu('POST', `/lol-chat/v1/conversations/${enc(cid)}/messages`, {
        body,
        type: 'groupchat'
      })
    } catch (err) {
      toastError(err)
      setText(body)
    }
  }

  return (
    <div className="relative">
      <button
        onClick={() => {
          setOpen((v) => !v)
          setUnread(0)
          setPreview(null)
        }}
        className={`relative flex h-10 items-center gap-2 rounded-full border px-4 font-ui text-xs font-bold uppercase tracking-wider transition-colors ${open ? 'border-gold bg-gold/15 text-gold-hi' : 'border-line text-muted hover:border-gold/60 hover:text-gold-hi'}`}
        title="Chat con tu equipo"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <path d="M4 5h16v11H9l-5 4z" strokeLinejoin="round" />
        </svg>
        Chat
        {unread > 0 && (
          <motion.span
            key={unread}
            initial={{ scale: 1.6 }}
            animate={{ scale: 1 }}
            className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-loss px-1 text-[10px] text-white"
          >
            {unread}
          </motion.span>
        )}
      </button>

      <AnimatePresence>
        {preview && !open && (
          <motion.button
            key={preview.id}
            onClick={() => {
              setOpen(true)
              setUnread(0)
              setPreview(null)
            }}
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6 }}
            className="absolute bottom-12 left-0 z-30 w-72 rounded-xl border border-arc/40 bg-ink/95 px-3 py-2 text-left text-xs shadow-2xl backdrop-blur-xl"
          >
            <span className="font-semibold text-arc">{author(preview).name}: </span>
            <span className="text-fg/90">{preview.body}</span>
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="hex-border absolute bottom-12 left-0 z-30 flex h-72 w-80 flex-col rounded-2xl border border-line bg-ink/95 p-3 shadow-2xl backdrop-blur-xl"
          >
            <div className="ui-label mb-2 text-[10px] text-arc">Chat de equipo</div>
            <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1">
              {!cid && <p className="m-auto text-xs text-muted">Conectando al chat…</p>}
              {cid && !visible.length && (
                <p className="m-auto text-xs text-muted">Nadie ha escrito todavía. ¡Saluda!</p>
              )}
              {visible.map((m) => (
                <div key={m.id} className="text-xs leading-snug">
                  <span className={`font-semibold ${author(m).mine ? 'text-gold-hi' : 'text-arc'}`}>
                    {author(m).name}:
                  </span>{' '}
                  <span className="text-fg/90">{m.body}</span>
                </div>
              ))}
            </div>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                void send()
              }}
            >
              <input
                autoFocus
                value={text}
                onChange={(e) => setText(e.target.value)}
                disabled={!cid}
                placeholder="Escribe a tu equipo…"
                maxLength={200}
                className="min-w-0 flex-1 rounded-full border border-line bg-ink/70 px-3 py-1.5 font-ui text-xs focus:border-gold/70 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!text.trim() || !cid}
                className="rounded-full bg-gold px-3 font-ui text-[11px] font-bold uppercase text-ink disabled:opacity-40"
              >
                Enviar
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
