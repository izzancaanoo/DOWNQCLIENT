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

/**
 * Baneo: el campeón aparece en grande, un tajo rojo lo cruza y el retrato se parte en dos y
 * cae en gris, con el sello «BANEADO».
 */
function BanBurst({ championId, name }: { championId: number; name: string }): React.JSX.Element {
  const art = champSplash(championId)
  const half = (top: boolean): React.JSX.Element => (
    <motion.div
      className="absolute inset-0 overflow-hidden rounded-3xl"
      style={{
        clipPath: top
          ? 'polygon(0 0,100% 0,100% 38%,0 62%)'
          : 'polygon(0 62%,100% 38%,100% 100%,0 100%)'
      }}
      initial={{ x: 0, y: 0, rotate: 0, filter: 'grayscale(0) brightness(1)' }}
      animate={{
        x: top ? [0, 0, -46] : [0, 0, 46],
        y: top ? [0, 0, -30] : [0, 0, 60],
        rotate: top ? [0, 0, -7] : [0, 0, 6],
        filter: [
          'grayscale(0) brightness(1)',
          'grayscale(0.6) brightness(0.8)',
          'grayscale(1) brightness(0.45)'
        ],
        opacity: [1, 1, 0]
      }}
      transition={{ duration: 1.7, times: [0, 0.35, 1], ease: 'easeIn' }}
    >
      <img src={art} alt="" className="h-full w-full object-cover object-[50%_22%]" />
      <div className="absolute inset-0 bg-loss/25 mix-blend-multiply" />
    </motion.div>
  )
  return (
    <motion.div
      className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center overflow-hidden"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4 } }}
    >
      {/* Viñeta roja */}
      <motion.div
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(circle, rgb(255 93 108 / 0.35), rgb(7 10 18 / 0.85) 70%)'
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 1, 0] }}
        transition={{ duration: 1.9, times: [0, 0.1, 0.75, 1] }}
      />
      {/* Retrato que se parte */}
      <motion.div
        className="relative h-[46vh] w-[34vh] max-w-[340px]"
        initial={{ scale: 1.5, opacity: 0, rotate: -4 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 18 }}
      >
        <div className="absolute -inset-1 rounded-[26px] bg-loss/60 blur-xl" />
        {half(true)}
        {half(false)}
        {/* Tajo */}
        <motion.span
          className="absolute left-1/2 top-1/2 h-1.5 w-[160%] -translate-x-1/2 -translate-y-1/2 rotate-[-24deg] rounded-full bg-white shadow-[0_0_30px_8px_var(--color-loss)]"
          initial={{ scaleX: 0, opacity: 1 }}
          animate={{ scaleX: [0, 1, 1], opacity: [1, 1, 0] }}
          transition={{ duration: 0.9, delay: 0.35, times: [0, 0.3, 1] }}
        />
        {/* Chispas */}
        {Array.from({ length: 14 }, (_, i) => {
          const angle = (i / 14) * Math.PI * 2
          return (
            <motion.span
              key={i}
              className="absolute left-1/2 top-1/2 h-1 w-1 rounded-full bg-loss shadow-[0_0_8px_var(--color-loss)]"
              initial={{ x: 0, y: 0, opacity: 0 }}
              animate={{
                x: Math.cos(angle) * (120 + (i % 3) * 50),
                y: Math.sin(angle) * (120 + (i % 3) * 50),
                opacity: [0, 1, 0]
              }}
              transition={{ duration: 0.8, delay: 0.42 }}
            />
          )
        })}
      </motion.div>
      {/* Sello */}
      <motion.div
        className="absolute bottom-[16vh] text-center"
        initial={{ scale: 2.6, opacity: 0, rotate: -12 }}
        animate={{ scale: [2.6, 1, 1], opacity: [0, 1, 0], rotate: -6 }}
        transition={{ duration: 1.8, delay: 0.45, times: [0, 0.15, 1] }}
      >
        <div className="rounded-xl border-4 border-loss px-6 py-1 font-display text-5xl font-black tracking-[0.2em] text-loss shadow-[0_0_30px_rgb(255_93_108/0.6)]">
          BANEADO
        </div>
        <div className="mt-2 font-display text-2xl font-bold tracking-[0.18em] text-fg/90">
          {name.toUpperCase()}
        </div>
      </motion.div>
    </motion.div>
  )
}

/** Explosión a pantalla completa al fijar (dorado) o banear (rojo). */
export function LockBurst({
  kind,
  championId
}: {
  kind: 'lock' | 'ban'
  championId: number
}): React.JSX.Element {
  const name = useGameData((s) => s.championById.get(championId)?.name ?? '')
  if (kind === 'ban') return <BanBurst championId={championId} name={name} />
  const color = 'rgb(226 182 92'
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
      <motion.img
        src={champSplash(championId)}
        alt=""
        className="absolute h-full w-full object-cover object-[50%_25%]"
        initial={{ opacity: 0.85, scale: 1.25 }}
        animate={{ opacity: 0, scale: 1 }}
        transition={{ duration: 1.4, ease: EASE }}
      />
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
      <motion.div
        className="relative text-center"
        initial={{ scale: 2.4, opacity: 0, letterSpacing: '0.6em' }}
        animate={{ scale: 1, opacity: [0, 1, 1, 0], letterSpacing: '0.14em' }}
        transition={{ duration: 1.6, times: [0, 0.15, 0.75, 1], ease: EASE }}
      >
        <div
          className="font-display text-7xl font-bold text-shimmer"
          style={{ textShadow: `0 0 40px ${color} / 0.7)` }}
        >
          {name.toUpperCase()}
        </div>
        <div className="mt-2 font-ui text-sm font-bold uppercase tracking-[0.5em] text-fg/80">
          Fijado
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
