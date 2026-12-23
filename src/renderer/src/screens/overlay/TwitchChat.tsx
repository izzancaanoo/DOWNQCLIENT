import {
  cleanChannel,
  useTournamentChannel,
  useTwitchChat,
  type TwitchMessage
} from '@renderer/lib/twitchChat'
import { useSettings } from '@renderer/stores/settings'

const text = (t: string): TwitchMessage['parts'] => [{ text: t }]
const line = (id: string, name: string, color: string, t: string): TwitchMessage => ({
  id,
  user: name,
  name,
  color,
  action: false,
  parts: text(t)
})
const SAMPLE: TwitchMessage[] = [
  line('1', 'Espectador1', '#ff7f50', '¡Vamos! Esta la ganas seguro'),
  line('2', 'Espectador2', '#5fd4e6', 'qué jugada'),
  line('3', 'Espectador3', '#9acd32', 'aquí saldrá el chat de tu directo')
]

/** Chat de Twitch del jugador, por encima de la partida. */
export function TwitchChatWidget({ editing }: { editing: boolean }): React.JSX.Element {
  const chosen = cleanChannel(useSettings((s) => s.twitchChannel))
  const mine = useTournamentChannel()
  const channel = chosen || mine
  const { messages, status } = useTwitchChat(channel)
  const list = messages.length ? messages : editing ? SAMPLE : []
  return (
    <div className="flex w-80 flex-col rounded-xl border border-[#9146ff]/45 bg-[#070a12]/80 font-ui text-fg shadow-[0_6px_24px_rgb(0_0_0/0.5)]">
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-1.5 text-[11px]">
        <span
          className={`h-1.5 w-1.5 rounded-full ${!channel || status === 'offline' ? 'bg-loss' : status === 'connected' ? 'bg-win' : 'bg-gold'}`}
        />
        <b className="text-[#bf94ff]">Twitch</b>
        <span className="truncate text-muted">
          {!channel
            ? 'pon tu canal en Ajustes → Overlay'
            : status === 'connected'
              ? channel
              : `conectando con ${channel}…`}
        </span>
      </div>
      {/* Altura fija y pegado abajo: lo nuevo empuja hacia arriba a lo viejo. */}
      <div className="flex h-56 flex-col justify-end gap-1 overflow-hidden px-3 py-2 [mask-image:linear-gradient(transparent,black_18%)]">
        {list.map((m) => (
          <div key={m.id} className="shrink-0 text-[13px] leading-snug [overflow-wrap:anywhere]">
            <b style={{ color: m.color, filter: 'brightness(1.25)' }}>{m.name}</b>
            {m.action ? ' ' : ': '}
            <span style={m.action ? { color: m.color } : undefined}>
              {m.parts.map((p, i) =>
                'text' in p ? (
                  <span key={i}>{p.text}</span>
                ) : (
                  <img
                    key={i}
                    src={`https://static-cdn.jtvnw.net/emoticons/v2/${p.emote}/default/dark/2.0`}
                    alt={p.name}
                    className="mx-0.5 inline-block h-5 align-middle"
                  />
                )
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
