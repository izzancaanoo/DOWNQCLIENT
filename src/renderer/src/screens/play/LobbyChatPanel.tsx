import { useEffect, useRef, useState } from 'react'
import type { LobbyMember } from '@shared/types'
import { parseRoleMessage } from '@shared/lobbyRoles'
import { isSystemChat, systemChatText } from '@shared/chat'
import { messageAuthor, type LobbyChat } from '@renderer/lib/lobbyChat'
import { useMemberName } from '@renderer/lib/names'
import { ROLE_LABEL } from '@renderer/components/ui/constants'
import { toastError } from '@renderer/stores/toast'

function Author({ m, mine }: { m?: LobbyMember; mine: boolean }): React.JSX.Element {
  const { name } = useMemberName(m)
  return (
    <span className={`font-semibold ${mine ? 'text-gold-hi' : 'text-arc'}`}>
      {mine ? 'Tú' : m ? name : 'Jugador'}
    </span>
  )
}

/** Chat de la sala personalizada (todos: los dos equipos y los espectadores). */
export function LobbyChatPanel({
  chat,
  members,
  me
}: {
  chat: LobbyChat
  members: LobbyMember[]
  me?: number
}): React.JSX.Element {
  const [text, setText] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const { cid, messages } = chat

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length])

  const submit = async (): Promise<void> => {
    const body = text.trim()
    if (!body) return
    setText('')
    try {
      await chat.send(body)
    } catch (err) {
      toastError(err)
      setText(body)
    }
  }

  return (
    <div className="glass flex min-h-0 flex-1 flex-col rounded-[18px] p-3">
      <div className="ui-label mb-2 text-[10px] text-arc">Chat de la sala</div>
      <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1">
        {!cid && <p className="m-auto text-xs text-muted">Conectando al chat…</p>}
        {cid && !messages.length && (
          <p className="m-auto text-center text-xs text-muted">Nadie ha escrito todavía.</p>
        )}
        {messages.map((msg) => {
          const author = messageAuthor(msg, members)
          const mine = !!me && (msg.fromSummonerId === me || author?.summonerId === me)
          const role = parseRoleMessage(msg.body)
          if (role)
            return (
              <div key={msg.id} className="text-[11px] italic text-muted">
                <Author m={author} mine={mine} /> {mine ? 'vas' : 'va'} de{' '}
                <span className="font-semibold not-italic text-gold-hi">{ROLE_LABEL[role]}</span>
              </div>
            )
          if (isSystemChat(msg)) {
            const t = systemChatText(msg.body)
            if (!t) return null
            return (
              <div key={msg.id} className="text-[11px] italic text-muted">
                <Author m={author} mine={mine} /> {t}
              </div>
            )
          }
          return (
            <div key={msg.id} className="text-xs leading-snug">
              <Author m={author} mine={mine} />: <span className="text-fg/90">{msg.body}</span>
            </div>
          )
        })}
      </div>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={!cid}
          placeholder="Escribe a la sala…"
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
    </div>
  )
}
