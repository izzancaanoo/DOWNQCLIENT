import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { MediaCommand, MediaState, MusicLink } from '@shared/types'
import { setExternalPlaying } from '@renderer/lib/music'
import { MUSIC_SERVICES } from '@renderer/lib/musicServices'
import { useSettings } from '@renderer/stores/settings'

export function ServiceLogo({
  service,
  className = 'h-4 w-4'
}: {
  service: MusicLink
  className?: string
}): React.JSX.Element {
  if (service === 'spotify')
    return (
      <svg viewBox="0 0 24 24" className={className}>
        <circle cx="12" cy="12" r="11" fill="#1ed760" />
        <g fill="none" stroke="#000" strokeLinecap="round">
          <path d="M6.5 9.2c3.8-1.1 8-.8 11.2 1" strokeWidth="1.9" />
          <path d="M7.1 12.5c3.1-.9 6.5-.6 9.2.9" strokeWidth="1.6" />
          <path d="M7.6 15.6c2.5-.7 5-.5 7.2.7" strokeWidth="1.3" />
        </g>
      </svg>
    )
  return (
    <svg viewBox="0 0 24 24" className={className}>
      <circle cx="12" cy="12" r="11" fill="#ff0033" />
      <circle cx="12" cy="12" r="5.6" fill="none" stroke="#fff" strokeWidth="1.3" />
      <path d="M10.4 9.6v4.8l4-2.4z" fill="#fff" />
    </svg>
  )
}

/** Lo que suena, con la posición avanzando sola entre lecturas. */
function useMedia(link: MusicLink | null): { state: MediaState | null; position: number } {
  const [state, setState] = useState<MediaState | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    window.downq.media.link(link)
    if (!link) return
    void window.downq.media.state().then(setState)
    const off = window.downq.media.onState(setState)
    return () => {
      off()
      setState(null)
    }
  }, [link])

  useEffect(() => {
    setExternalPlaying(!!state?.active && state.playing)
  }, [state])

  useEffect(() => {
    if (!state?.playing) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [state?.playing])

  if (!state) return { state, position: 0 }
  const elapsed = state.playing && state.updatedAt > 0 ? (now - state.updatedAt) / 1000 : 0
  const position = Math.max(
    0,
    Math.min(state.duration || Infinity, state.position + Math.max(0, elapsed))
  )
  return { state, position }
}

const mmss = (s: number): string => {
  const t = Math.max(0, Math.floor(s))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

function Equalizer({ color }: { color: string }): React.JSX.Element {
  return (
    <span className="flex h-2.5 items-end gap-px">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="w-[2px] rounded-full"
          style={{ background: color }}
          animate={{ height: ['30%', '100%', '45%', '80%', '30%'] }}
          transition={{ duration: 0.9 + i * 0.2, repeat: Infinity, delay: i * 0.15 }}
        />
      ))}
    </span>
  )
}

const ctrl =
  'flex items-center justify-center rounded-full text-fg/80 transition-colors hover:text-fg disabled:opacity-30'

/** Botón de Spotify / YouTube Music en la barra de arriba, con su reproductor. */
export function MediaPlayer(): React.JSX.Element | null {
  const link = useSettings((s) => s.musicLink)
  const { state, position } = useMedia(link)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent): void => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open])

  if (!link) return null
  const svc = MUSIC_SERVICES[link]
  const active = !!state?.active && !!state.title
  const send = (cmd: MediaCommand): void => window.downq.media.command(cmd)
  const progress = active && state.duration > 0 ? position / state.duration : 0

  return (
    <div ref={ref} className="no-drag relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={`flex h-7 items-center gap-1.5 rounded-full px-1.5 transition-colors hover:bg-white/5 ${open ? 'bg-white/10' : ''}`}
        title={active ? `${state.title} · ${state.artist}` : svc.name}
      >
        <ServiceLogo service={link} />
        {active && state.playing && <Equalizer color={svc.color} />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="absolute right-0 top-9 z-50 w-[340px] overflow-hidden rounded-2xl border border-line bg-ink/95 shadow-2xl backdrop-blur-xl"
          >
            {/* fondo con la carátula difuminada */}
            {active && state.artwork && (
              <img
                src={state.artwork}
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-25 blur-2xl"
              />
            )}
            <div className="relative p-4">
              <div className="mb-3 flex items-center gap-2">
                <ServiceLogo service={link} className="h-3.5 w-3.5" />
                <span className="ui-label text-[10px]" style={{ color: svc.color }}>
                  {svc.name}
                </span>
                <button
                  onClick={() => window.downq.media.open(link)}
                  className="ml-auto font-ui text-[10px] text-muted hover:text-fg"
                >
                  Abrir {svc.name} ↗
                </button>
              </div>

              {active ? (
                <>
                  <div className="flex items-center gap-3">
                    {state.artwork ? (
                      <img
                        src={state.artwork}
                        alt=""
                        className="h-16 w-16 shrink-0 rounded-lg object-cover shadow-lg"
                      />
                    ) : (
                      <div
                        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg"
                        style={{ background: `linear-gradient(135deg, ${svc.color}55, #0b1222)` }}
                      >
                        <ServiceLogo service={link} className="h-7 w-7 opacity-80" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-ui text-sm font-semibold text-fg">
                        {state.title}
                      </div>
                      <div className="truncate font-ui text-xs text-muted">
                        {state.artist}
                        {state.album && ` · ${state.album}`}
                      </div>
                    </div>
                  </div>

                  {state.duration > 0 && (
                    <div className="mt-3">
                      <div className="h-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full transition-[width] duration-500 ease-linear"
                          style={{ width: `${progress * 100}%`, background: svc.color }}
                        />
                      </div>
                      <div className="mt-1 flex justify-between font-ui text-[10px] tabular-nums text-muted">
                        <span>{mmss(position)}</span>
                        <span>{mmss(state.duration)}</span>
                      </div>
                    </div>
                  )}

                  <div className="mt-2 flex items-center justify-center gap-5">
                    <button
                      onClick={() => send('prev')}
                      className={`${ctrl} h-8 w-8`}
                      title="Anterior"
                    >
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                        <path d="M6 5h2v14H6zM20 5v14L9 12z" />
                      </svg>
                    </button>
                    <motion.button
                      whileTap={{ scale: 0.9 }}
                      onClick={() => send('toggle')}
                      className="flex h-11 w-11 items-center justify-center rounded-full bg-fg text-ink shadow-lg"
                      title={state.playing ? 'Pausa' : 'Reproducir'}
                    >
                      {state.playing ? (
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                          <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5" fill="currentColor">
                          <path d="M7 4.5v15L19.5 12z" />
                        </svg>
                      )}
                    </motion.button>
                    <button
                      onClick={() => send('next')}
                      className={`${ctrl} h-8 w-8`}
                      title="Siguiente"
                    >
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                        <path d="M16 5h2v14h-2zM4 5v14l11-7z" />
                      </svg>
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center gap-3 py-3 text-center">
                  <p className="font-ui text-xs leading-relaxed text-muted">
                    {link === 'spotify'
                      ? 'Abre la aplicación de Spotify y pon algo de música.'
                      : 'Abre YouTube Music (en el navegador o su app) y pon algo de música.'}
                    <br />
                    Aparecerá aquí al momento.
                  </p>
                  <button
                    onClick={() => window.downq.media.open(link)}
                    className="rounded-full px-4 py-1.5 font-ui text-xs font-bold uppercase tracking-wider text-ink"
                    style={{ background: svc.color }}
                  >
                    Abrir {svc.name}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
