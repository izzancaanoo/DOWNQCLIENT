import { AnimatePresence, motion } from 'framer-motion'
import { playerName } from '@shared/aliases'
import type { ChampSelectSession } from '@shared/types'
import {
  activeSide,
  bansHidden,
  flatActions,
  isRankedDraft,
  myAction,
  nextActors,
  teamBans,
  type BanSlot
} from '@renderer/lib/champSelect'
import { champIcon } from '@renderer/lib/lcu'
import { EASE } from '@renderer/components/fx/variants'
import { useCountdown } from './useCountdown'

function phaseText(s: ChampSelectSession): { title: string; sub: string } {
  const phase = s.timer.phase
  if (phase === 'PLANNING')
    return { title: 'Declara tu campeón', sub: 'Tus aliados verán lo que eliges' }
  if (phase === 'FINALIZATION')
    return { title: 'Preparación final', sub: 'Runas, hechizos, aspecto e intercambios' }
  if (phase === 'GAME_STARTING')
    return { title: 'Que empiece la batalla', sub: 'Cargando la partida…' }
  if (flatActions(s).some((a) => a.type === 'ten_bans_reveal' && a.isInProgress))
    return { title: 'Revelando baneos', sub: 'Ambos equipos han baneado' }
  const action = myAction(s)
  const side = activeSide(s)
  if (side === 'me' && action) {
    return action.type === 'ban'
      ? {
          title: 'Banea un campeón',
          sub: isRankedDraft(s) ? 'Todos banean a la vez' : 'Es tu turno'
        }
      : { title: 'Elige tu campeón', sub: 'Es tu turno' }
  }
  const next = nextActors(s)
  const meNext = next.cells.has(s.localPlayerCellId)
  const verb = flatActions(s).some((a) => a.isInProgress && a.type === 'ban')
    ? 'baneando'
    : 'eligiendo'
  if (side === 'ally') {
    const names = flatActions(s)
      .filter((a) => a.isInProgress && a.isAllyAction)
      .map((a) =>
        playerName(
          s,
          s.myTeam.find((p) => p.cellId === a.actorCellId)
        )
      )
      .filter(Boolean)
    return {
      title: 'Turno aliado',
      sub: meNext
        ? `¡Vas después! · ${verb}: ${names.join(', ') || 'tu equipo'}`
        : `${names.join(', ') || 'Tu equipo'} · ${verb}`
    }
  }
  if (side === 'enemy')
    return {
      title: 'Turno rival',
      sub: meNext ? `¡Vas después! · el enemigo está ${verb}` : `El equipo enemigo está ${verb}`
    }
  return { title: 'Selección de campeones', sub: '' }
}

function Timer({
  left,
  total,
  urgent,
  mine
}: {
  left: number
  total: number
  urgent: boolean
  mine: boolean
}): React.JSX.Element {
  const seconds = Math.ceil(left / 1000)
  const R = 42
  const C = 2 * Math.PI * R
  const progress = total > 0 ? left / total : 0
  const color = urgent ? 'var(--color-loss)' : mine ? 'var(--color-arc)' : 'var(--color-gold)'
  return (
    <div className="relative flex h-[104px] w-[104px] items-center justify-center">
      <motion.div
        className="absolute inset-2 rounded-full"
        style={{
          background: `radial-gradient(circle, ${urgent ? 'rgb(255 93 108 / 0.35)' : 'rgb(226 182 92 / 0.2)'}, transparent 70%)`
        }}
        animate={urgent ? { scale: [1, 1.25, 1] } : { scale: 1 }}
        transition={{ duration: 1, repeat: Infinity }}
      />
      <motion.svg
        viewBox="0 0 100 100"
        className="absolute inset-0"
        animate={{ rotate: 360 }}
        transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
      >
        <circle
          cx="50"
          cy="50"
          r="49"
          fill="none"
          stroke="rgb(226 182 92 / 0.3)"
          strokeWidth="0.5"
          strokeDasharray="1 4"
        />
      </motion.svg>
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle
          cx="50"
          cy="50"
          r={R}
          fill="none"
          stroke="rgb(255 255 255 / 0.06)"
          strokeWidth="3.5"
        />
        <circle
          cx="50"
          cy="50"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - progress)}
          style={{
            transition: 'stroke-dashoffset 120ms linear, stroke 300ms',
            filter: `drop-shadow(0 0 6px ${color})`
          }}
        />
      </svg>
      <AnimatePresence mode="popLayout">
        <motion.span
          key={seconds}
          initial={{ y: -14, opacity: 0, scale: urgent ? 1.4 : 1 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 14, opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="relative font-display text-4xl font-bold tabular-nums"
          style={{ color: urgent ? 'var(--color-loss)' : 'var(--color-gold-hi)' }}
        >
          {total > 0 ? seconds : '∞'}
        </motion.span>
      </AnimatePresence>
    </div>
  )
}

function Bans({
  bans,
  align,
  enemy
}: {
  bans: BanSlot[]
  align: 'left' | 'right'
  enemy: boolean
}): React.JSX.Element {
  const slots = bans.length
    ? bans
    : Array.from({ length: 5 }, () => ({ championId: 0, pending: true, hidden: false }))
  return (
    <div
      className={`flex gap-1 [perspective:600px] ${align === 'right' ? 'flex-row-reverse' : ''}`}
    >
      {slots.map((b, i) => (
        <motion.div
          key={i}
          className={`relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border ${
            b.championId && !b.pending
              ? 'border-loss/60'
              : b.hidden
                ? 'border-loss/40 bg-loss/10'
                : 'border-line-soft bg-ink-2/80'
          }`}
          animate={
            b.championId > 0 && !b.pending
              ? { rotateY: 0, x: [0, -3, 3, -2, 2, 0], scale: [1, 1.18, 1] }
              : { rotateY: b.hidden ? [0, 180, 360] : 0 }
          }
          transition={{ duration: 0.7, delay: i * 0.1, ease: EASE }}
        >
          <AnimatePresence>
            {b.championId > 0 && (
              <motion.img
                key={b.championId}
                src={champIcon(b.championId)}
                alt=""
                initial={{ scale: 2, opacity: 0, rotate: enemy ? 15 : -15 }}
                animate={{ scale: 1, opacity: b.pending ? 0.5 : 1, rotate: 0 }}
                exit={{ opacity: 0 }}
                transition={{ delay: i * 0.1, type: 'spring', stiffness: 260, damping: 18 }}
                className={`h-full w-full object-cover ${b.pending ? '' : 'grayscale'}`}
              />
            )}
          </AnimatePresence>
          {b.hidden && (
            <span className="absolute inset-0 flex items-center justify-center font-display text-lg font-bold text-loss/80">
              ?
            </span>
          )}
          {b.championId > 0 && !b.pending && (
            <>
              <motion.span
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,transparent_45%,var(--color-loss)_46%,var(--color-loss)_54%,transparent_55%)]"
                initial={{ clipPath: 'inset(0 100% 0 0)' }}
                animate={{ clipPath: 'inset(0 0% 0 0)' }}
                transition={{ delay: 0.25 + i * 0.1, duration: 0.3 }}
              />
              {/* Destello rojo al caer el baneo */}
              <motion.span
                key={`flash-${b.championId}`}
                className="pointer-events-none absolute inset-0 bg-loss"
                initial={{ opacity: 0.8 }}
                animate={{ opacity: 0 }}
                transition={{ delay: 0.25 + i * 0.1, duration: 0.6 }}
              />
            </>
          )}
        </motion.div>
      ))}
    </div>
  )
}

/** Progreso del draft: un segmento por grupo de acciones. */
function DraftProgress({ session }: { session: ChampSelectSession }): React.JSX.Element | null {
  const groups = session.actions.filter((g) => g.some((a) => a.type === 'pick' || a.type === 'ban'))
  if (!groups.length) return null
  const done = groups.filter((g) => g.every((a) => a.completed)).length
  return (
    <div className="flex flex-col gap-1.5">
      <span className="ui-label text-muted">
        Turno {Math.min(done + 1, groups.length)} / {groups.length}
      </span>
      <div className="flex items-center gap-[3px]">
        {groups.map((g, i) => {
          const completed = g.every((a) => a.completed)
          const active = g.some((a) => a.isInProgress)
          const ally = g.some((a) => a.isAllyAction)
          const enemy = g.some((a) => !a.isAllyAction)
          const ban = g[0]?.type === 'ban'
          const bg = completed
            ? ally && enemy
              ? 'linear-gradient(90deg, var(--color-gold), var(--color-loss))'
              : ally
                ? 'var(--color-gold)'
                : 'var(--color-loss)'
            : active
              ? 'var(--color-arc)'
              : 'rgb(255 255 255 / 0.08)'
          return (
            <motion.span
              key={i}
              className="h-1.5 flex-1 rounded-full"
              style={{
                background: bg,
                boxShadow: active ? '0 0 10px var(--color-arc)' : undefined
              }}
              animate={{ opacity: ban && completed ? 0.55 : 1, scaleY: active ? 1.8 : 1 }}
            />
          )
        })}
      </div>
    </div>
  )
}

export function PhaseHeader({
  session,
  receivedAt
}: {
  session: ChampSelectSession
  receivedAt: number
}): React.JSX.Element {
  const { left, total } = useCountdown(session.timer, receivedAt)
  const { title, sub } = phaseText(session)
  const mine = activeSide(session) === 'me'
  const hidden = bansHidden(session)
  return (
    <div className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-5 px-6 pt-3">
      <div className="flex flex-col gap-1.5">
        <span className="ui-label text-arc">Tu equipo · Baneos</span>
        <Bans bans={teamBans(session, true)} align="left" enemy={false} />
      </div>

      <div className="flex items-center gap-4">
        <div className="w-[300px] text-right">
          <AnimatePresence mode="wait">
            <motion.div
              key={title}
              initial={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
              transition={{ duration: 0.35 }}
            >
              <h1
                className={`truncate font-display text-[20px] font-bold leading-tight tracking-[0.02em] ${mine ? 'text-shimmer' : 'text-fg'}`}
              >
                {title}
              </h1>
              <div
                className={`font-ui text-[11px] uppercase leading-snug tracking-[0.1em] ${mine ? 'text-arc' : 'text-muted'}`}
              >
                {sub}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
        <Timer left={left} total={total} urgent={left > 0 && left < 10_000} mine={mine} />
        <div className="w-[220px]">
          <DraftProgress session={session} />
        </div>
      </div>

      <div className="flex flex-col items-end gap-1.5">
        <span className="ui-label text-loss/90">
          Rivales · Baneos {hidden && <span className="text-muted">(ocultos)</span>}
        </span>
        <Bans bans={teamBans(session, false)} align="right" enemy />
      </div>
    </div>
  )
}
