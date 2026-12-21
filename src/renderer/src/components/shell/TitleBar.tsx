import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { api } from '@renderer/lib/lcu'
import { sfx } from '@renderer/lib/sfx'
import { useSettings } from '@renderer/stores/settings'
import { SettingsModal } from './SettingsModal'
import { MediaPlayer } from './MediaPlayer'
import { clock, queueName } from '@renderer/lib/queues'
import { useLcu } from '@renderer/stores/lcu'
import { useLobby } from '@renderer/stores/lobby'
import { useUi } from '@renderer/stores/ui'
import { Crest } from '../brand/Crest'
import { IconClose, IconMinus } from '../icons'

function StatusPill(): React.JSX.Element {
  const status = useLcu((s) => s.status)
  const connected = status.state === 'connected'
  const label = connected ? (status.mock ? 'Modo demo' : 'Conectado') : 'Buscando cliente'
  const color = connected
    ? status.mock
      ? 'var(--color-arc)'
      : 'var(--color-win)'
    : 'var(--color-gold)'
  return (
    <div className="flex items-center gap-2 rounded-full border border-line-soft bg-ink-2/70 px-3 py-1">
      <span className="relative flex h-2 w-2">
        <motion.span
          className="absolute inset-0 rounded-full"
          style={{ background: color }}
          animate={{ scale: [1, 2.6], opacity: [0.7, 0] }}
          transition={{ duration: 1.8, repeat: Infinity }}
        />
        <span className="relative h-2 w-2 rounded-full" style={{ background: color }} />
      </span>
      <span className="ui-label text-[10px] text-muted">{label}</span>
    </div>
  )
}

/** Indicador de cola en la barra de título, visible desde cualquier página. */
function QueueWidget(): React.JSX.Element | null {
  const { search, lobby, cancelSearch } = useLobby()
  const phase = useLcu((s) => s.phase)
  const go = useUi((s) => s.go)
  const show = phase === 'Matchmaking' && search?.searchState === 'Searching'
  return (
    <div className="pointer-events-none absolute inset-x-0 top-1 flex justify-center">
      <AnimatePresence>
        {show && search && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.9 }}
            className="no-drag hex-border pointer-events-auto flex items-center gap-3 rounded-full bg-ink-2/95 py-1 pl-2 pr-1.5"
          >
            <motion.span
              className="h-4 w-4 rounded-full border-2 border-arc border-t-transparent"
              animate={{ rotate: 360 }}
              transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
            />
            <button
              onClick={() => go('play')}
              className="flex items-center gap-2 font-ui text-[11px]"
            >
              <span className="font-semibold uppercase tracking-[0.14em] text-gold-hi">
                En cola
              </span>
              <span className="tabular-nums text-fg">{clock(search.timeInQueue)}</span>
              <span className="text-muted">/ {clock(search.estimatedQueueTime)}</span>
              <span className="hidden text-muted lg:inline">
                · {queueName(lobby?.gameConfig.queueId)}
              </span>
            </button>
            <button
              onClick={() => void cancelSearch()}
              className="flex h-5 w-5 items-center justify-center rounded-full text-muted transition-colors hover:bg-loss/20 hover:text-loss"
              aria-label="Salir de la cola"
            >
              <IconClose className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function SoundToggle(): React.JSX.Element {
  const on = useSettings((s) => s.sfxOn)
  const set = useSettings((s) => s.set)
  return (
    <button
      className="no-drag flex h-7 w-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/5 hover:text-gold-hi"
      onClick={() => {
        set({ sfxOn: !on })
        if (!on) setTimeout(() => sfx.select(), 0)
      }}
      title={on ? 'Silenciar efectos de sonido' : 'Activar efectos de sonido'}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      >
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" fillOpacity=".15" />
        {!on ? (
          <path d="m17 9 5 6m0-6-5 6" />
        ) : (
          <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
        )}
      </svg>
    </button>
  )
}

function MusicToggle(): React.JSX.Element {
  const on = useSettings((s) => s.musicOn)
  const set = useSettings((s) => s.set)
  return (
    <button
      className={`no-drag flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:bg-white/5 hover:text-gold-hi ${on ? 'text-muted' : 'text-muted/40'}`}
      onClick={() => set({ musicOn: !on })}
      title={on ? 'Quitar la música' : 'Poner música'}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      >
        <path d="M9 18V6l10-2v12" />
        <circle cx="6.5" cy="18" r="2.5" fill="currentColor" fillOpacity=".15" />
        <circle cx="16.5" cy="16" r="2.5" fill="currentColor" fillOpacity=".15" />
        {!on && <path d="M3 3l18 18" />}
      </svg>
    </button>
  )
}

function SettingsButton(): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <>
      <motion.button
        whileHover={{ rotate: 60 }}
        className="no-drag flex h-7 w-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/5 hover:text-gold-hi"
        onClick={() => setOpen(true)}
        title="Ajustes"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </svg>
      </motion.button>
      <AnimatePresence>{open && <SettingsModal onClose={() => setOpen(false)} />}</AnimatePresence>
    </>
  )
}

function LogButton(): React.JSX.Element {
  return (
    <button
      className="no-drag flex h-7 w-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/5 hover:text-gold-hi"
      onClick={() => window.downq.win.openLog()}
      title="Abrir el registro de diagnóstico (downq.log)"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5M9 13h6M9 17h4" />
      </svg>
    </button>
  )
}

const winBtn =
  'no-drag flex h-9 w-11 items-center justify-center text-muted transition-colors hover:bg-white/5 hover:text-fg'

/**
 * En Windows la ventana se arrastra a mano: sobre una zona de arrastre del sistema
 * (-webkit-app-region) Windows pone siempre su cursor y tapa el propio del cliente.
 * En Linux/Mac se deja la del sistema (en Wayland una app no puede mover su ventana).
 */
const manualDrag = navigator.userAgent.includes('Windows')
const INTERACTIVE = '.no-drag, button, a, input, select, textarea, [role="button"]'

const dragHandlers = manualDrag
  ? {
      onPointerDown: (e: React.PointerEvent<HTMLElement>): void => {
        if (e.button !== 0 || (e.target as Element).closest(INTERACTIVE)) return
        e.currentTarget.setPointerCapture(e.pointerId)
        window.downq.win.dragStart()
      },
      onPointerUp: (): void => window.downq.win.dragEnd(),
      onLostPointerCapture: (): void => window.downq.win.dragEnd()
    }
  : {}

export function TitleBar(): React.JSX.Element {
  return (
    <header
      {...dragHandlers}
      className={`${manualDrag ? '' : 'drag '}relative z-40 flex h-9 shrink-0 items-center justify-between border-b border-line-soft bg-ink/95 pl-3`}
    >
      <div className="flex items-center gap-2">
        <motion.div whileHover={{ rotate: [0, -8, 8, 0] }} transition={{ duration: 0.5 }}>
          <Crest size={16} compact />
        </motion.div>
        <span className="font-display text-[13px] font-bold tracking-[0.2em] text-shimmer">
          DOWNQ
        </span>
        <span className="ui-label text-[10px] text-muted">Client</span>
      </div>
      <QueueWidget />
      <div className="flex items-center gap-2">
        <MediaPlayer />
        <LogButton />
        <MusicToggle />
        <SoundToggle />
        <SettingsButton />
        <StatusPill />
        <div className="ml-1 flex">
          <button className={winBtn} onClick={api.win.minimize} aria-label="Minimizar">
            <IconMinus className="h-4 w-4" />
          </button>
          <button
            className={`${winBtn} hover:!bg-loss/80 hover:!text-white`}
            onClick={api.win.close}
            aria-label="Cerrar"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  )
}
