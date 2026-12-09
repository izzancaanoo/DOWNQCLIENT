import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { phaseDeadline } from '@shared/timer'
import { flatActions } from '@renderer/lib/champSelect'
import { setMusicMood, type MusicMood } from '@renderer/lib/music'
import { sfx } from '@renderer/lib/sfx'
import { useChampSelect } from '@renderer/stores/champSelect'
import { useLcu } from '@renderer/stores/lcu'
import { settings } from '@renderer/stores/settings'

type Alert = { kind: 'ban' | 'pick' | 'hurry'; key: string }

const HURRY_MS = 10_000
const FINAL_MS = 30_000

/**
 * Vigila la cola y la selección de campeones:
 * - música según el momento (cola, selección, baneos, últimos 30 s),
 * - te saca la ventana y avisa con sonido y animación cuando te toca banear o elegir,
 *   y otra vez cuando te quedan 10 s para elegir.
 */
export function Director(): React.JSX.Element {
  const [alert, setAlert] = useState<Alert | null>(null)
  const done = useRef(new Set<string>())
  const overlayShown = useRef(false)

  useEffect(() => {
    const tick = (): void => {
      const phase = useLcu.getState().phase
      const { session, receivedAt } = useChampSelect.getState()
      let mood: MusicMood = 'off'
      if (phase === 'Matchmaking' || phase === 'ReadyCheck') mood = 'queue'
      if (phase === 'ChampSelect' && session) {
        const left = session.timer.isInfinite
          ? Infinity
          : phaseDeadline(session.timer, receivedAt) - Date.now()
        // En planificación el cliente de LoL marca los baneos como «en curso» aunque aún no toquen.
        const active =
          session.timer.phase === 'PLANNING'
            ? []
            : flatActions(session).filter((a) => a.isInProgress)
        mood =
          session.timer.phase === 'FINALIZATION' && left <= FINAL_MS
            ? 'final'
            : active.some((a) => a.type === 'ban')
              ? 'ban'
              : 'select'

        // Turnos del jugador local.
        const mine = active.find(
          (a) =>
            a.actorCellId === session.localPlayerCellId &&
            !a.completed &&
            a.type !== 'ten_bans_reveal'
        )
        // Si ya has fijado o baneado, el aviso sobra (y taparía la animación de fijar).
        const current = mine ? `${session.gameId ?? 0}:${mine.id}` : ''
        setAlert((a) => (a && !a.key.startsWith(current || '-') ? null : a))
        if (mine && (mine.type === 'ban' || mine.type === 'pick')) {
          const key = `${session.gameId ?? 0}:${mine.id}`
          if (!done.current.has(key)) {
            done.current.add(key)
            const cfg = settings()
            if (cfg.attention) window.downq.win.attention()
            sfx.yourTurn()
            if (cfg.turnBanner) setAlert({ kind: mine.type === 'ban' ? 'ban' : 'pick', key })
          } else if (
            settings().hurryAlarm &&
            mine.type === 'pick' &&
            left <= HURRY_MS &&
            left > 0 &&
            !done.current.has(key + ':hurry')
          ) {
            done.current.add(key + ':hurry')
            if (settings().attention) window.downq.win.attention()
            sfx.hurry()
            if (settings().turnBanner) setAlert({ kind: 'hurry', key: key + ':hurry' })
          }
        }
      } else if (phase !== 'ChampSelect') {
        done.current.clear()
        setAlert(null)
      }
      setMusicMood(mood)

      // Overlay: solo con la partida en curso y si está activado en Ajustes.
      const overlay = settings().overlayOn && phase === 'InProgress'
      if (overlay !== overlayShown.current) {
        overlayShown.current = overlay
        window.downq.overlay.setGame(overlay)
      }
    }
    const id = setInterval(tick, 400)
    return () => {
      clearInterval(id)
      setMusicMood('off')
      window.downq.overlay.setGame(false)
    }
  }, [])

  useEffect(() => {
    if (!alert) return
    const t = setTimeout(() => setAlert(null), alert.kind === 'hurry' ? 1800 : 2300)
    return () => clearTimeout(t)
  }, [alert])

  return (
    <AnimatePresence>{alert && <TurnBanner key={alert.key} kind={alert.kind} />}</AnimatePresence>
  )
}

const TEXT = {
  ban: { title: 'Tu turno', sub: 'Banea un campeón', color: 'rgb(255 93 108' },
  pick: { title: 'Tu turno', sub: 'Elige tu campeón', color: 'rgb(226 182 92' },
  hurry: { title: '¡10 segundos!', sub: 'Fija tu campeón ya', color: 'rgb(255 93 108' }
}

function TurnBanner({ kind }: { kind: Alert['kind'] }): React.JSX.Element {
  const t = TEXT[kind]
  return (
    <motion.div
      className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.35 } }}
    >
      {/* Oscurece todo lo de detrás para que el aviso se lea siempre */}
      <div className="absolute inset-0 bg-ink/70" />
      {/* Bordes que laten */}
      <motion.div
        className="absolute inset-0"
        style={{ boxShadow: `inset 0 0 160px 40px ${t.color} / 0.6)` }}
        animate={{ opacity: [0.5, 1, 0.5] }}
        transition={{ duration: 0.7, repeat: Infinity }}
      />
      {/* Franja */}
      <motion.div
        className="absolute inset-x-0 h-48 border-y"
        style={{
          borderColor: `${t.color} / 0.7)`,
          background: `linear-gradient(90deg, ${t.color} / 0.25), ${t.color} / 0.6) 12%, rgb(7 10 18 / 0.97) 32%, rgb(7 10 18 / 0.97) 68%, ${t.color} / 0.6) 88%, ${t.color} / 0.25))`,
          boxShadow: `0 0 60px ${t.color} / 0.45)`
        }}
        initial={{ scaleY: 0 }}
        animate={{ scaleY: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      />
      <motion.div
        className="absolute h-48 w-40 -skew-x-12"
        style={{
          background: `linear-gradient(90deg, transparent, ${t.color} / 0.55), transparent)`
        }}
        initial={{ x: '-80vw' }}
        animate={{ x: '80vw' }}
        transition={{ duration: 0.9, ease: 'easeInOut', delay: 0.1 }}
      />
      <div className="relative flex flex-col items-center text-center">
        <motion.div
          className="font-display text-7xl font-bold uppercase tracking-[0.12em] text-gold-gradient [filter:drop-shadow(0_3px_0_rgb(0_0_0/0.9))_drop-shadow(0_0_26px_rgb(0_0_0/0.9))]"
          initial={{ scale: 2.4, opacity: 0, letterSpacing: '0.6em' }}
          animate={{ scale: 1, opacity: 1, letterSpacing: '0.12em' }}
          transition={{ type: 'spring', stiffness: 260, damping: 20 }}
        >
          {t.title}
        </motion.div>
        <motion.div
          className="mt-3 rounded-full px-5 py-1.5 font-ui text-sm font-bold uppercase tracking-[0.35em] text-ink"
          style={{ background: `${t.color} / 0.95)` }}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
        >
          {t.sub}
        </motion.div>
      </div>
    </motion.div>
  )
}
