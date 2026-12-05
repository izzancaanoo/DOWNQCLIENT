import { motion } from 'framer-motion'
import type { ChampSelectSession } from '@shared/types'
import { champSplash, lcu } from '@renderer/lib/lcu'
import {
  allyPickOrder,
  incomingSwap,
  localPlayer,
  SWAP_PATH,
  type SwapKind
} from '@renderer/lib/champSelect'
import { sfx } from '@renderer/lib/sfx'
import { useGameData } from '@renderer/stores/gameData'
import { toastError } from '@renderer/stores/toast'
import { Button } from '@renderer/components/ui/Button'
import { ChampIcon } from '@renderer/components/ui/GameIcons'
import { RoleIcon } from '@renderer/components/ui/RoleIcon'
import { ROLE_LABEL, roleKey } from '@renderer/components/ui/constants'
import { EASE } from '@renderer/components/fx/variants'

/** Explosión a pantalla completa al fijar (dorado) o banear (rojo). */
export function LockBurst({
  kind,
  championId
}: {
  kind: 'lock' | 'ban'
  championId: number
}): React.JSX.Element {
  const name = useGameData((s) => s.championById.get(championId)?.name ?? '')
  const lock = kind === 'lock'
  const color = lock ? 'rgb(226 182 92' : 'rgb(255 93 108'
  return (
    <motion.div
      className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center overflow-hidden"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.5 } }}
    >
      <motion.div
        className="absolute inset-0"
        style={{ background: `${color} / 0.35)` }}
        initial={{ opacity: 0.9 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 0.5 }}
      />
      {lock && (
        <motion.img
          src={champSplash(championId)}
          alt=""
          className="absolute h-full w-full object-cover object-[50%_25%]"
          initial={{ opacity: 0.85, scale: 1.25 }}
          animate={{ opacity: 0, scale: 1 }}
          transition={{ duration: 1.4, ease: EASE }}
        />
      )}
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="absolute rounded-full border-2"
          style={{ borderColor: `${color} / 0.8)`, width: 200, height: 200 }}
          initial={{ scale: 0.2, opacity: 1 }}
          animate={{ scale: 6 + i * 2, opacity: 0 }}
          transition={{ duration: 1.1, delay: i * 0.12, ease: 'easeOut' }}
        />
      ))}
      {!lock && (
        <motion.span
          className="absolute h-2 w-[140vw] rotate-[-20deg] bg-loss shadow-[0_0_40px_var(--color-loss)]"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: [0, 1, 1], opacity: [1, 1, 0] }}
          transition={{ duration: 0.9, times: [0, 0.3, 1] }}
        />
      )}
      <motion.div
        className="relative text-center"
        initial={{ scale: 2.4, opacity: 0, letterSpacing: '0.6em' }}
        animate={{ scale: 1, opacity: [0, 1, 1, 0], letterSpacing: '0.14em' }}
        transition={{ duration: 1.6, times: [0, 0.15, 0.75, 1], ease: EASE }}
      >
        <div
          className={`font-display text-7xl font-bold ${lock ? 'text-shimmer' : 'text-loss'}`}
          style={{ textShadow: `0 0 40px ${color} / 0.7)` }}
        >
          {name.toUpperCase()}
        </div>
        <div className="mt-2 font-ui text-sm font-bold uppercase tracking-[0.5em] text-fg/80">
          {lock ? 'Fijado' : 'Baneado'}
        </div>
      </motion.div>
    </motion.div>
  )
}

const PROMPT_TITLE: Record<SwapKind, string> = {
  trade: 'Petición de intercambio',
  position: 'Petición de cambio de rol',
  pickOrder: 'Petición de cambio de turno'
}

function Badge({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <span className="flex h-14 w-14 flex-col items-center justify-center rounded-xl border border-gold/50 bg-gold/10 text-gold-hi">
      {children}
    </span>
  )
}

/** Petición entrante de un aliado: cambiar campeón, rol o turno de selección. */
export function SwapPrompt({ session }: { session: ChampSelectSession }): React.JSX.Element | null {
  const incoming = incomingSwap(session)
  const from = incoming ? session.myTeam.find((p) => p.cellId === incoming.swap.cellId) : undefined
  const me = localPlayer(session)
  if (!incoming || !from || !me) return null
  const { kind, swap } = incoming
  const order = allyPickOrder(session)
  const answer = (accept: boolean): void => {
    if (accept) sfx.confirm()
    void lcu(
      'POST',
      `/lol-champ-select/v1/session/${SWAP_PATH[kind]}/${swap.id}/${accept ? 'accept' : 'decline'}`
    ).catch(toastError)
  }
  const theirRole = roleKey(from.assignedPosition)
  const myRole = roleKey(me.assignedPosition)
  const side = (who: typeof me): React.JSX.Element =>
    kind === 'trade' ? (
      <ChampIcon id={who.championId} className="h-14 w-14 rounded-xl" />
    ) : kind === 'position' ? (
      <Badge>
        <RoleIcon role={roleKey(who.assignedPosition)} className="h-6 w-6" />
        <span className="font-ui text-[9px] font-bold uppercase tracking-wider">
          {ROLE_LABEL[roleKey(who.assignedPosition)]}
        </span>
      </Badge>
    ) : (
      <Badge>
        <span className="font-display text-xl font-bold leading-none">
          {order.get(who.cellId) ?? '?'}.º
        </span>
        <span className="font-ui text-[9px] font-bold uppercase tracking-wider">turno</span>
      </Badge>
    )
  const text =
    kind === 'trade' ? (
      <>quiere cambiarte su campeón</>
    ) : kind === 'position' ? (
      <>
        quiere tu rol: tú pasarías de <b>{ROLE_LABEL[myRole]}</b> a{' '}
        <b className="text-gold-hi">{ROLE_LABEL[theirRole]}</b>
      </>
    ) : (
      <>
        quiere tu turno: elegirías <b className="text-gold-hi">{order.get(from.cellId)}.º</b> en vez
        de {order.get(me.cellId)}.º
      </>
    )
  return (
    <motion.div
      key={`${kind}:${swap.id}`}
      className="glass hex-border fixed bottom-24 left-1/2 z-40 flex -translate-x-1/2 items-center gap-5 rounded-2xl px-6 py-4 shadow-2xl"
      initial={{ y: 80, opacity: 0, scale: 0.9 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: 60, opacity: 0, scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
    >
      {side(from)}
      <div className="max-w-[300px] text-center">
        <div className="ui-label text-arc">{PROMPT_TITLE[kind]}</div>
        <div className="font-ui text-sm">
          <b className="text-gold-hi">{from.gameName}</b> {text}
        </div>
        <motion.div
          className="font-display text-2xl text-gold"
          animate={{ x: [-4, 4, -4] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        >
          ⇄
        </motion.div>
      </div>
      {side(me)}
      <div className="flex flex-col gap-2">
        <Button size="sm" onClick={() => answer(true)}>
          Aceptar
        </Button>
        <Button size="sm" variant="ghost" onClick={() => answer(false)}>
          Rechazar
        </Button>
      </div>
    </motion.div>
  )
}
