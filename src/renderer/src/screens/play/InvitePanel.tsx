import { motion } from 'framer-motion'
import { useSocial } from '@renderer/stores/social'
import { useLobby } from '@renderer/stores/lobby'
import { Avatar } from '@renderer/components/ui/Avatar'
import { Button } from '@renderer/components/ui/Button'
import { IconClose } from '@renderer/components/icons'
import { friendStatusText } from '../friends/status'

/** Cajón lateral para invitar amigos a la sala. */
export function InvitePanel({ onClose }: { onClose: () => void }): React.JSX.Element {
  const friends = useSocial((s) => s.friends)
  const { lobby, invite } = useLobby()
  const invited = new Set(lobby?.invitations.map((i) => i.toSummonerId))
  const inLobby = new Set(lobby?.members.map((m) => m.summonerId))
  const list = [...friends].sort((a, b) => rank(a.availability) - rank(b.availability))

  return (
    <motion.aside
      className="glass absolute bottom-6 right-6 top-6 z-30 flex w-[320px] flex-col rounded-[18px] p-4 shadow-2xl"
      initial={{ x: 360, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 360, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 32 }}
    >
      <div className="flex items-center justify-between">
        <span className="font-display text-lg font-bold text-gold-gradient">Invitar</span>
        <button onClick={onClose} className="text-muted hover:text-fg" aria-label="Cerrar">
          <IconClose className="h-5 w-5" />
        </button>
      </div>
      <ul className="mt-3 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {list.map((f, i) => {
          const free =
            f.availability === 'chat' && (f.lol.gameStatus ?? 'outOfGame') === 'outOfGame'
          const state = inLobby.has(f.summonerId)
            ? 'En la sala'
            : invited.has(f.summonerId)
              ? 'Invitado'
              : null
          return (
            <motion.li
              key={f.id}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.025 }}
              className={`flex shrink-0 items-center gap-3 rounded-xl px-2 py-2 ${free ? 'hover:bg-white/5' : 'opacity-50'}`}
            >
              <Avatar icon={f.icon} size={34} status={f.availability} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-ui text-sm font-semibold">{f.gameName}</div>
                <div className="truncate text-[11px] text-muted">{friendStatusText(f)}</div>
              </div>
              {state ? (
                <span className="font-ui text-[10px] uppercase tracking-wider text-arc">
                  {state}
                </span>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!free}
                  onClick={() => void invite(f.summonerId)}
                >
                  +
                </Button>
              )}
            </motion.li>
          )
        })}
      </ul>
    </motion.aside>
  )
}

function rank(a: string): number {
  return { chat: 0, away: 1, dnd: 2, mobile: 3, offline: 4 }[a] ?? 5
}
