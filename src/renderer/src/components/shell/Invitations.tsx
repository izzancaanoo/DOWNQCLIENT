import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { ReceivedInvitation } from '@shared/types'
import { profileIcon } from '@renderer/lib/lcu'
import { queueName } from '@renderer/lib/queues'
import { sfx } from '@renderer/lib/sfx'
import { useLobby } from '@renderer/stores/lobby'
import { useSocial } from '@renderer/stores/social'
import { useUi } from '@renderer/stores/ui'
import { Button } from '../ui/Button'

function Invite({ inv }: { inv: ReceivedInvitation }): React.JSX.Element {
  const answer = useLobby((s) => s.answerInvitation)
  const go = useUi((s) => s.go)
  const friend = useSocial((s) => s.friends.find((f) => f.summonerId === inv.fromSummonerId))
  const name = friend?.gameName || inv.fromSummonerName || 'Un amigo'
  const queue = inv.gameConfig?.queueId ? queueName(inv.gameConfig.queueId) : 'una partida'
  const disabled = inv.canAcceptInvitation === false

  return (
    <motion.div
      layout
      initial={{ x: 380, opacity: 0, scale: 0.9 }}
      animate={{ x: 0, opacity: 1, scale: 1 }}
      exit={{ x: 380, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      className="glass hex-border pointer-events-auto relative w-[340px] overflow-hidden rounded-2xl p-4 shadow-2xl"
    >
      <motion.div
        className="absolute inset-0 bg-[linear-gradient(100deg,transparent,rgb(226_182_92/0.12),transparent)]"
        animate={{ x: ['-100%', '100%'] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
      />
      <div className="relative flex items-center gap-3">
        <div className="relative">
          {friend?.icon ? (
            <img
              src={profileIcon(friend.icon)}
              alt=""
              className="h-12 w-12 rounded-full border-2 border-gold/60 object-cover"
            />
          ) : (
            <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-gold/60 bg-gold/10 font-display text-lg font-bold text-gold-hi">
              {name.charAt(0).toUpperCase()}
            </span>
          )}
          <motion.span
            className="absolute -inset-1 rounded-full border-2 border-gold"
            animate={{ scale: [1, 1.25], opacity: [0.8, 0] }}
            transition={{ duration: 1.4, repeat: Infinity }}
          />
        </div>
        <div className="min-w-0">
          <div className="ui-label text-[10px] text-arc">Invitación a sala</div>
          <div className="truncate font-ui text-sm">
            <b className="text-gold-hi">{name}</b> te invita
          </div>
          <div className="truncate font-ui text-xs text-muted">{queue}</div>
        </div>
      </div>
      <div className="relative mt-3 flex gap-2">
        <Button
          size="sm"
          className="flex-1"
          disabled={disabled}
          onClick={() => {
            sfx.confirm()
            void answer(inv.invitationId, true).then(() => go('play'))
          }}
        >
          Aceptar
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="flex-1"
          onClick={() => void answer(inv.invitationId, false)}
        >
          Rechazar
        </Button>
      </div>
    </motion.div>
  )
}

/** Invitaciones recibidas: aviso flotante con sonido, visible en cualquier pantalla. */
export function Invitations(): React.JSX.Element {
  const invitations = useLobby((s) => s.invitations)
  const seen = useRef(new Set<string>())
  useEffect(() => {
    for (const i of invitations)
      if (!seen.current.has(i.invitationId)) {
        seen.current.add(i.invitationId)
        sfx.matchFound()
      }
  }, [invitations])
  return (
    <div className="pointer-events-none fixed right-5 top-14 z-[60] flex flex-col gap-3">
      <AnimatePresence>
        {invitations.map((inv) => (
          <Invite key={inv.invitationId} inv={inv} />
        ))}
      </AnimatePresence>
    </div>
  )
}
