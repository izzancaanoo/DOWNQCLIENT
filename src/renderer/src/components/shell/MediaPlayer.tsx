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
  if (service === 'any')
    return (
      <svg viewBox="0 0 24 24" className={className}>
        <circle cx="12" cy="12" r="11" fill="#e2b65c" />
        <path
          d="M10 16.2V8.4l6-1.6v7.6M10 16.2a1.8 1.8 0 1 1-1.8-1.8 1.8 1.8 0 0 1 1.8 1.8zm6-1.8a1.8 1.8 0 1 1-1.8-1.8 1.8 1.8 0 0 1 1.8 1.8z"
          fill="none"
          stroke="#0b1222"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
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

/** Volumen de la app de música (mezclador de Windows). Arrastrar lo cambia al momento. */
function Volume({ value, color }: { value: number; color: string }): React.JSX.Element {
  const [local, setLocal] = useState<number | null>(null)
  const [beforeMute, setBeforeMute] = useState(0.6)
  const last = useRef(0)
  const v = local ?? value
  const send = (level: number, force = false): void => {
    const now = Date.now()
    if (!force && now - last.current < 70) return
    last.current = now
    window.downq.media.setVolume(level)
  }
  const pct = Math.round(v * 100)
  return (
    <div className="mt-3 flex items-center gap-2.5">
      <button
        onClick={() => {
          if (v > 0) {
            setBeforeMute(v)
            send(0, true)
            setLocal(0)
          } else {
            send(beforeMute || 0.5, true)
            setLocal(beforeMute || 0.5)
          }
          setTimeout(() => setLocal(null), 2500)
        }}
        className={`${ctrl} h-7 w-7`}
        title={v > 0 ? 'Silenciar' : 'Quitar silencio'}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-[18px] w-[18px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none" />
          {v === 0 ? (
            <path d="M17 9l5 6M22 9l-5 6" />
          ) : (
            <>
              <path d="M16.5 9.5a3.5 3.5 0 0 1 0 5" />
              {v > 0.5 && <path d="M19 7a7 7 0 0 1 0 10" />}
            </>
          )}
        </svg>
      </button>
      <div className="relative flex h-5 flex-1 items-center">
        <div className="absolute inset-x-0 h-1.5 rounded-full bg-white/12" />
        <div
          className="absolute left-0 h-1.5 rounded-full"
          style={{ width: `${pct}%`, background: color }}
        />
        <input
          type="range"
          min={0}
          max={100}
          value={pct}
          onChange={(e) => {
            const level = Number(e.target.value) / 100
            setLocal(level)
            send(level)
          }}
          onPointerUp={(e) => {
            const level = Number((e.target as HTMLInputElement).value) / 100
            send(level, true)
            setTimeout(() => setLocal(null), 2500)
          }}
          className="dq-volume absolute inset-0 w-full cursor-pointer appearance-none bg-transparent"
          style={{ ['--thumb' as string]: color }}
          title="Volumen de la música"
        />
      </div>
      <span className="w-8 text-right font-ui text-[10px] tabular-nums text-muted">{pct}%</span>
    </div>
  )
}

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
  const base = MUSIC_SERVICES[link]
  // Con «cualquier reproductor» se muestra el nombre de la app que suena (Spotube, Firefox…).
  const svc = link === 'any' && state?.active && state.app ? { ...base, name: state.app } : base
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
        {active && state.artwork ? (
          <span className="relative">
            <img src={state.artwork} alt="" className="h-5 w-5 rounded object-cover" />
            <ServiceLogo
              service={link}
              className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full ring-1 ring-ink"
            />
          </span>
        ) : (
          <ServiceLogo service={link} />
        )}
        {active && state.playing && <Equalizer color={svc.color} />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="absolute right-0 top-9 z-50 w-[360px] overflow-hidden rounded-3xl border border-white/10 bg-ink/95 shadow-[0_24px_60px_-12px_rgb(0_0_0/0.8)] backdrop-blur-xl"
          >
            {/* fondo con la carátula difuminada */}
            <AnimatePresence>
              {active && state.artwork && (
                <motion.img
                  key={state.artwork.slice(-40)}
                  src={state.artwork}
                  alt=""
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.55 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.8 }}
                  className="pointer-events-none absolute inset-0 h-full w-full scale-150 object-cover blur-3xl saturate-150"
                />
              )}
            </AnimatePresence>
            <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(7_10_18/0.35),rgb(7_10_18/0.88)_70%)]" />
            <div className="relative p-5">
              <div className="mb-4 flex items-center gap-2">
                <ServiceLogo service={link} className="h-4 w-4" />
                <span className="ui-label text-[10px]" style={{ color: svc.color }}>
                  {svc.name}
                </span>
                {link !== 'any' && (
                  <button
                    onClick={() => window.downq.media.open(link)}
                    className="ml-auto rounded-full bg-white/5 px-2.5 py-1 font-ui text-[10px] text-fg/70 transition-colors hover:bg-white/10 hover:text-fg"
                  >
                    Abrir {svc.name} ↗
                  </button>
                )}
              </div>

              {active ? (
                <>
                  <div className="flex flex-col items-center text-center">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={`${state.title}|${state.artist}`}
                        initial={{ opacity: 0, scale: 0.9, rotate: -3 }}
                        animate={{ opacity: 1, scale: state.playing ? 1 : 0.94, rotate: 0 }}
                        exit={{ opacity: 0, scale: 0.9, rotate: 3 }}
                        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                        className="relative"
                      >
                        {state.artwork ? (
                          <img
                            src={state.artwork}
                            alt=""
                            className="h-44 w-44 rounded-2xl object-cover shadow-[0_18px_40px_-8px_rgb(0_0_0/0.75)] ring-1 ring-white/10"
                          />
                        ) : (
                          <div
                            className="flex h-44 w-44 items-center justify-center rounded-2xl shadow-[0_18px_40px_-8px_rgb(0_0_0/0.75)]"
                            style={{
                              background: `linear-gradient(135deg, ${svc.color}66, #0b1222)`
                            }}
                          >
                            <ServiceLogo service={link} className="h-14 w-14 opacity-80" />
                          </div>
                        )}
                      </motion.div>
                    </AnimatePresence>
                    <div className="mt-4 w-full min-w-0">
                      <div className="truncate font-ui text-base font-bold text-fg">
                        {state.title}
                      </div>
                      <div className="truncate font-ui text-xs text-fg/60">
                        {state.artist}
                        {state.album && ` · ${state.album}`}
                      </div>
                    </div>
                  </div>

                  {state.duration > 0 && (
                    <div className="mt-4">
                      <div className="h-1 overflow-hidden rounded-full bg-white/12">
                        <div
                          className="h-full rounded-full transition-[width] duration-500 ease-linear"
                          style={{ width: `${progress * 100}%`, background: svc.color }}
                        />
                      </div>
                      <div className="mt-1 flex justify-between font-ui text-[10px] tabular-nums text-fg/50">
                        <span>{mmss(position)}</span>
                        <span>{mmss(state.duration)}</span>
                      </div>
                    </div>
                  )}

                  <div className="mt-1 flex items-center justify-center gap-6">
                    <button
                      onClick={() => send('prev')}
                      className={`${ctrl} h-9 w-9`}
                      title="Anterior"
                    >
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
                        <path d="M6 5h2v14H6zM20 5v14L9 12z" />
                      </svg>
                    </button>
                    <motion.button
                      whileTap={{ scale: 0.9 }}
                      whileHover={{ scale: 1.06 }}
                      onClick={() => send('toggle')}
                      className="flex h-14 w-14 items-center justify-center rounded-full text-ink shadow-[0_8px_24px_-6px_rgb(0_0_0/0.7)]"
                      style={{ background: svc.color }}
                      title={state.playing ? 'Pausa' : 'Reproducir'}
                    >
                      {state.playing ? (
                        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
                          <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" className="ml-0.5 h-6 w-6" fill="currentColor">
                          <path d="M7 4.5v15L19.5 12z" />
                        </svg>
                      )}
                    </motion.button>
                    <button
                      onClick={() => send('next')}
                      className={`${ctrl} h-9 w-9`}
                      title="Siguiente"
                    >
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
                        <path d="M16 5h2v14h-2zM4 5v14l11-7z" />
                      </svg>
                    </button>
                  </div>

                  {typeof state.volume === 'number' ? (
                    <Volume value={state.volume} color={svc.color} />
                  ) : (
                    <div className="mt-3 text-center font-ui text-[10px] text-muted">
                      El volumen aparece en cuanto el sistema detecta el sonido de la app.
                    </div>
                  )}
                  {link === 'ytmusic' && typeof state.volume === 'number' && (
                    <div className="mt-1 text-center font-ui text-[9px] text-muted">
                      En el navegador, el volumen afecta a todo el navegador.
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center gap-3 py-4 text-center">
                  <div
                    className="flex h-24 w-24 items-center justify-center rounded-2xl"
                    style={{ background: `linear-gradient(135deg, ${svc.color}44, #0b1222)` }}
                  >
                    <ServiceLogo service={link} className="h-10 w-10 opacity-80" />
                  </div>
                  <p className="font-ui text-xs leading-relaxed text-muted">
                    {link === 'spotify'
                      ? 'Abre la aplicación de Spotify y pon algo de música.'
                      : link === 'any'
                        ? 'Pon música en cualquier app: Spotify o un cliente alternativo, el navegador, un reproductor…'
                        : 'Abre YouTube Music (en el navegador o su app) y pon algo de música.'}
                    <br />
                    Aparecerá aquí al momento.
                  </p>
                  {link !== 'any' && (
                    <button
                      onClick={() => window.downq.media.open(link)}
                      className="rounded-full px-4 py-1.5 font-ui text-xs font-bold uppercase tracking-wider text-ink"
                      style={{ background: svc.color }}
                    >
                      Abrir {svc.name}
                    </button>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
