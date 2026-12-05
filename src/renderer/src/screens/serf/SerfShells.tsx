import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import type { SerfLanzamiento, SerfState, SerfYo } from '@shared/types'
import { api } from '@renderer/lib/lcu'
import { sfx } from '@renderer/lib/sfx'
import { normalize } from '@renderer/lib/champSelect'
import { newAttemptId, VOICE_EFFECTS } from '@renderer/lib/voz'
import { useBackdrop } from '@renderer/stores/ui'
import { toast } from '@renderer/stores/toast'
import { EASE, fadeUp, stagger } from '@renderer/components/fx/variants'
import { Button } from '@renderer/components/ui/Button'
import { Modal } from '@renderer/components/ui/Modal'
import { SerfShell } from '@renderer/components/brand/SerfShell'
import { IconSearch } from '@renderer/components/icons'
import { Recorder } from './Recorder'
import { Roulette, type Spin } from './Roulette'

const POLL_MS = 6_000
const feedKey = (l: SerfLanzamiento): string => `${l.de}|${l.a}|${l.fecha}`
const fmtDate = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit'
})

function ago(fecha: number | string): string {
  const t = new Date(fecha).getTime()
  const s = Math.max(0, (Date.now() - t) / 1000)
  if (s < 60) return 'hace un momento'
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`
  return fmtDate.format(new Date(t))
}

// ───────────────────────── piezas ─────────────────────────

/** Rayos dorados que giran detrás de la concha. */
function Rays({ size }: { size: number }): React.JSX.Element {
  return (
    <motion.div
      className="pointer-events-none absolute rounded-full"
      style={{
        width: size,
        height: size,
        background:
          'repeating-conic-gradient(from 0deg, rgb(226 182 92 / 0.28) 0deg 6deg, transparent 6deg 22deg)',
        maskImage: 'radial-gradient(circle, black 20%, transparent 68%)'
      }}
      animate={{ rotate: 360 }}
      transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}
    />
  )
}

/** Fila de conchas: llenas las que te quedan, apagadas las gastadas. */
function ShellCounter({ shells }: { shells: number }): React.JSX.Element {
  const slots = Math.max(3, shells)
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex items-end gap-1.5">
        {Array.from({ length: slots }, (_, i) => {
          const on = i < shells
          return (
            <motion.div
              key={i}
              initial={{ scale: 0, rotate: -40 }}
              animate={{
                scale: on ? 1 : 0.78,
                rotate: 0,
                y: on ? [0, -4, 0] : 0,
                opacity: on ? 1 : 0.55
              }}
              transition={{
                scale: { type: 'spring', stiffness: 300, damping: 14, delay: i * 0.08 },
                rotate: { type: 'spring', stiffness: 300, damping: 14, delay: i * 0.08 },
                y: { duration: 2.6, repeat: Infinity, delay: i * 0.3, ease: 'easeInOut' }
              }}
              className={on ? 'drop-shadow-[0_0_12px_rgb(95_212_230/0.55)]' : ''}
            >
              <SerfShell size={40} dim={!on} />
            </motion.div>
          )
        })}
      </div>
      <div className="flex items-baseline gap-2">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={shells}
            initial={{ y: -24, opacity: 0, scale: 1.4 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 20 }}
            className="font-display text-4xl font-bold tabular-nums text-gold-hi"
          >
            {shells}
          </motion.span>
        </AnimatePresence>
        <span className="ui-label text-[10px] text-muted">
          {shells === 1 ? 'SERF SHELL' : 'SERF SHELLS'}
        </span>
      </div>
    </div>
  )
}

function Initial({ name, active }: { name: string; active?: boolean }): React.JSX.Element {
  return (
    <span
      className={`flex h-10 w-10 shrink-0 items-center justify-center font-display text-base font-bold [clip-path:polygon(25%_3%,75%_3%,100%_50%,75%_97%,25%_97%,0_50%)] ${
        active ? 'bg-gold text-[#1a1205]' : 'bg-gold/15 text-gold-hi'
      }`}
    >
      {name.match(/(\d+)$/)?.[1] ?? name.charAt(0).toUpperCase()}
    </span>
  )
}

/** Retícula que aparece sobre el objetivo elegido. */
function Reticle(): React.JSX.Element {
  return (
    <motion.svg
      viewBox="0 0 40 40"
      className="pointer-events-none absolute right-2 top-2 h-7 w-7 text-loss"
      initial={{ scale: 2.2, opacity: 0, rotate: -90 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      exit={{ scale: 0, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 18 }}
    >
      <motion.g
        animate={{ rotate: 360 }}
        transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
        style={{ originX: '20px', originY: '20px' }}
      >
        <circle
          cx="20"
          cy="20"
          r="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeDasharray="10 5"
        />
      </motion.g>
      <path
        d="M20 2v9M20 29v9M2 20h9M29 20h9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="20" cy="20" r="2.5" fill="currentColor" />
    </motion.svg>
  )
}

// ───────────────────────── superposiciones ─────────────────────────

/** Animación al lanzar: la concha sale disparada con estela y estalla. */
function LaunchFx({ target, onDone }: { target: string; onDone: () => void }): React.JSX.Element {
  useEffect(() => {
    const t = setTimeout(onDone, 3200)
    return () => clearTimeout(t)
  }, [onDone])
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-ink/75 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onDone}
    >
      {/* Estela */}
      {Array.from({ length: 14 }, (_, i) => (
        <motion.span
          key={i}
          className="absolute h-2 w-2 rounded-full bg-arc"
          style={{ boxShadow: '0 0 14px #5fd4e6' }}
          initial={{ x: -520 + i * 8, y: 360 - i * 6, opacity: 0, scale: 1 }}
          animate={{ x: 0, y: -40, opacity: [0, 1, 0], scale: [1, 0.3] }}
          transition={{ duration: 0.75, delay: 0.03 * i, ease: [0.3, 0.6, 0.4, 1] }}
        />
      ))}
      {/* Onda expansiva */}
      {[0, 0.15, 0.3].map((d) => (
        <motion.span
          key={d}
          className="absolute rounded-full border-2 border-gold"
          initial={{ width: 40, height: 40, opacity: 0 }}
          animate={{ width: 720, height: 720, opacity: [0, 0.8, 0] }}
          transition={{ duration: 1.3, delay: 0.75 + d, ease: 'easeOut' }}
          style={{ y: -40 }}
        />
      ))}
      {/* Chispas */}
      {Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * Math.PI * 2
        return (
          <motion.span
            key={`s${i}`}
            className="absolute h-1.5 w-6 rounded-full bg-gold-hi"
            style={{ rotate: (a * 180) / Math.PI, y: -40 }}
            initial={{ x: 0, y: -40, opacity: 0 }}
            animate={{
              x: Math.cos(a) * 260,
              y: -40 + Math.sin(a) * 260,
              opacity: [0, 1, 0]
            }}
            transition={{ duration: 0.9, delay: 0.78, ease: 'easeOut' }}
          />
        )
      })}
      <div className="relative flex flex-col items-center">
        <motion.div
          initial={{ x: -560, y: 400, rotate: -200, scale: 0.3 }}
          animate={{ x: 0, y: 0, rotate: [-200, 0, 0], scale: [0.3, 1.35, 1] }}
          transition={{ duration: 0.95, ease: [0.2, 0.9, 0.3, 1] }}
          className="relative flex items-center justify-center drop-shadow-[0_0_40px_rgb(95_212_230/0.8)]"
        >
          <Rays size={520} />
          <motion.div
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 2, repeat: Infinity, delay: 1 }}
          >
            <SerfShell size={190} />
          </motion.div>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 30, letterSpacing: '0.6em' }}
          animate={{ opacity: 1, y: 0, letterSpacing: '0.08em' }}
          transition={{ delay: 0.9, duration: 0.7, ease: EASE }}
          className="mt-4 text-center font-display text-[40px] font-bold text-shimmer"
        >
          ¡SERF SHELL LANZADA!
        </motion.div>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2 }}
          className="font-ui text-base text-fg/85"
        >
          Directa a <b className="text-gold-hi">{target}</b>. Le saldrá en OBS y la ruleta hará el
          resto.
        </motion.div>
      </div>
    </motion.div>
  )
}

/** Aviso a pantalla completa cuando te cae un castigo. */
function IncomingFx({
  castigo,
  onDone
}: {
  castigo: { nombre: string; detalle?: string }
  onDone: () => void
}): React.JSX.Element {
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[radial-gradient(circle,rgb(255_93_108/0.25),rgb(7_10_18/0.9)_65%)] backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onDone}
    >
      <motion.div
        className="flex max-w-[560px] flex-col items-center text-center"
        initial={{ scale: 0.6, y: 40 }}
        animate={{ scale: 1, y: 0, x: [0, -14, 12, -8, 6, 0] }}
        transition={{
          type: 'spring',
          stiffness: 260,
          damping: 16,
          x: { duration: 0.5, delay: 0.2 }
        }}
      >
        <motion.div
          animate={{ rotate: [0, -8, 8, -4, 0] }}
          transition={{ duration: 0.8, repeat: Infinity, repeatDelay: 1.2 }}
        >
          <SerfShell size={130} />
        </motion.div>
        <div className="mt-3 ui-label text-loss">¡Te han lanzado una SERF SHELL!</div>
        <div className="mt-1 font-display text-[44px] font-bold leading-tight text-gold-gradient">
          {castigo.nombre}
        </div>
        {castigo.detalle && <p className="mt-2 font-ui text-base text-fg/85">{castigo.detalle}</p>}
        <p className="mt-4 font-ui text-xs text-muted">
          Tendrás que cumplirlo en tu siguiente partida.
        </p>
        <Button className="mt-5" onClick={onDone}>
          Aceptar mi destino
        </Button>
      </motion.div>
    </motion.div>
  )
}

// ───────────────────────── secciones ─────────────────────────

function Access({
  onLogin,
  demo
}: {
  onLogin: (link: string) => Promise<string | null>
  demo: boolean
}): React.JSX.Element {
  const [link, setLink] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async (): Promise<void> => {
    if (!link.trim()) return
    setBusy(true)
    const e = await onLogin(link)
    setBusy(false)
    if (e) {
      setErr(e)
      sfx.error()
    } else setLink('')
  }
  return (
    <motion.section variants={fadeUp} className="glass relative overflow-hidden rounded-[22px] p-7">
      <motion.div
        className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-arc/15 blur-3xl"
        animate={{ scale: [1, 1.2, 1] }}
        transition={{ duration: 6, repeat: Infinity }}
      />
      <div className="relative flex items-center gap-8">
        <div className="flex-1">
          <div className="ui-label text-arc">Acceso de jugador</div>
          <h2 className="font-display text-2xl font-bold text-gold-gradient">
            Entra con tu enlace
          </h2>
          <p className="mt-1 max-w-xl font-ui text-sm text-muted">
            Si juegas el torneo, pega aquí el enlace personal que te ha dado el organizador. Se
            guarda cifrado en este equipo, así que solo tendrás que hacerlo una vez.
            {demo && ' En el modo demo vale cualquier enlace (o escribe «demo»).'}
          </p>
          <form
            className="mt-4 flex gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              void submit()
            }}
          >
            <label className="flex h-11 flex-1 items-center gap-2 rounded-full border border-line bg-ink/70 px-4 focus-within:border-gold/70">
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 text-muted"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
              </svg>
              <input
                value={link}
                onChange={(e) => {
                  setLink(e.target.value)
                  setErr(null)
                }}
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder="https://downqchallenge.up.railway.app/serf-shells.html#k=…"
                className="w-full bg-transparent font-ui text-sm focus:outline-none"
              />
            </label>
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                void navigator.clipboard
                  .readText()
                  .then((t) => setLink(t.trim()))
                  .catch(() => setErr('No se pudo leer el portapapeles. Pégalo con Ctrl+V.'))
              }
            >
              Pegar
            </Button>
            <Button type="submit" disabled={busy || !link.trim()}>
              {busy ? 'Entrando…' : 'Entrar'}
            </Button>
          </form>
          <AnimatePresence>
            {err && (
              <motion.p
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-2 font-ui text-xs text-loss"
              >
                {err}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
        <motion.div
          animate={{ rotate: [0, 6, -6, 0], y: [0, -6, 0] }}
          transition={{ duration: 5, repeat: Infinity }}
          className="opacity-90"
        >
          <SerfShell size={120} />
        </motion.div>
      </div>
    </motion.section>
  )
}

function ObsCard({
  yo,
  obsUrl,
  demo,
  onLogout
}: {
  yo: SerfYo
  obsUrl?: string
  demo: boolean
  onLogout: () => void
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [tested, setTested] = useState(false)
  const on = yo.obsConectados > 0
  return (
    <motion.section variants={fadeUp} className="glass flex flex-col gap-3 rounded-[20px] p-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="ui-label text-arc">Directo</div>
          <div className="font-display text-xl font-bold text-gold-gradient">Tu OBS</div>
        </div>
        <span
          className={`flex items-center gap-2 rounded-full border px-3 py-1 font-ui text-[11px] font-bold ${
            on ? 'border-win/50 text-win' : 'border-line text-muted'
          }`}
        >
          <span className="relative flex h-2 w-2">
            {on && (
              <motion.span
                className="absolute inset-0 rounded-full bg-win"
                animate={{ scale: [1, 2.6], opacity: [0.7, 0] }}
                transition={{ duration: 1.4, repeat: Infinity }}
              />
            )}
            <span className={`relative h-2 w-2 rounded-full ${on ? 'bg-win' : 'bg-muted'}`} />
          </span>
          {!on
            ? 'Sin conectar'
            : yo.obsConectados === 1
              ? '1 OBS conectado'
              : `${yo.obsConectados} OBS conectados`}
        </span>
      </div>
      <p className="font-ui text-xs text-muted">
        Añade tu enlace de OBS para que los lanzamientos te salgan en el directo.
      </p>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="arc"
          className="flex-1"
          disabled={!obsUrl}
          onClick={() => {
            if (!obsUrl) return
            void navigator.clipboard.writeText(obsUrl).then(
              () => {
                setCopied(true)
                setTimeout(() => setCopied(false), 2200)
                if (demo) toast('Modo demo: el enlace de OBS es de ejemplo.')
              },
              () => toast('No se pudo copiar el enlace', 'error')
            )
          }}
        >
          {copied ? '✓ Copiado' : 'Copiar enlace de OBS'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!on}
          onClick={() =>
            void api.serf.test().then((r) => {
              if (!r.ok) return toast(r.error ?? 'No se pudo enviar la prueba', 'error')
              setTested(true)
              setTimeout(() => setTested(false), 2200)
            })
          }
        >
          {tested ? '✓ Enviada' : 'Probar'}
        </Button>
      </div>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 self-start font-ui text-[11px] font-semibold text-gold-hi/80 hover:text-gold-hi"
      >
        <motion.span animate={{ rotate: open ? 90 : 0 }}>›</motion.span>
        Cómo añadirlo a OBS
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ol
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="flex list-decimal flex-col gap-1.5 overflow-hidden pl-5 font-ui text-[11.5px] leading-relaxed text-fg/80 marker:text-gold"
          >
            <li>
              En OBS, añade una fuente <b>Navegador</b> y pega el enlace en <b>URL</b>.
            </li>
            <li>
              Pon <b>1920</b> de ancho y <b>1080</b> de alto.
            </li>
            <li>
              Activa <b>Controlar audio a través de OBS</b>. Para oírlo tú también, elige{' '}
              <b>Monitorización y salida</b> en las propiedades avanzadas de audio.
            </li>
            <li>
              Deja desactivadas las opciones de apagar la fuente cuando no sea visible y de
              actualizar el navegador al activarse la escena.
            </li>
            <li>
              Colócala encima de todo. Si usas más escenas, añade la misma fuente con «Añadir
              existente» para que el audio no suene dos veces.
            </li>
          </motion.ol>
        )}
      </AnimatePresence>
      <div className="rounded-xl border border-loss/25 bg-loss/[0.06] px-3 py-2 font-ui text-[11px] text-loss/90">
        Tus enlaces son solo tuyos: no se los pases a nadie ni los enseñes en directo.
      </div>
      <button
        onClick={onLogout}
        className="self-start font-ui text-[11px] text-muted underline-offset-2 hover:text-fg hover:underline"
      >
        Salir en este cliente
      </button>
    </motion.section>
  )
}

function Feed({ items, me }: { items: SerfLanzamiento[]; me?: string }): React.JSX.Element {
  return (
    <motion.section
      variants={fadeUp}
      className="glass flex min-h-0 flex-col gap-3 rounded-[20px] p-5"
    >
      <div>
        <div className="ui-label text-arc">En directo</div>
        <div className="font-display text-xl font-bold text-gold-gradient">
          Últimos lanzamientos
        </div>
      </div>
      <ul className="flex max-h-[420px] flex-col gap-2 overflow-y-auto pr-1">
        {!items.length && (
          <li className="py-6 text-center font-ui text-xs text-muted">
            Todavía no se ha lanzado ninguna.
          </li>
        )}
        <AnimatePresence initial={false}>
          {items.map((l) => {
            const mine = l.de === me
            const atMe = l.a === me
            return (
              <motion.li
                key={feedKey(l)}
                layout
                initial={{ opacity: 0, x: 40, scale: 0.9 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 300, damping: 26 }}
                className={`relative overflow-hidden rounded-xl border px-3 py-2.5 ${
                  atMe
                    ? 'border-loss/40 bg-loss/[0.07]'
                    : mine
                      ? 'border-gold/40 bg-gold/[0.07]'
                      : 'border-line-soft bg-white/[0.02]'
                }`}
              >
                <div className="flex items-center gap-2 font-ui text-[13px]">
                  <b className={mine ? 'text-gold-hi' : ''}>{mine ? 'Tú' : l.de}</b>
                  <motion.span
                    animate={{ x: [0, 3, 0] }}
                    transition={{ duration: 1.4, repeat: Infinity }}
                  >
                    <SerfShell size={16} />
                  </motion.span>
                  <b className={atMe ? 'text-loss' : ''}>{atMe ? 'a ti' : l.a}</b>
                  <span className="ml-auto font-ui text-[10px] text-muted">{ago(l.fecha)}</span>
                </div>
                <div className="mt-1 flex items-center gap-2 font-ui text-xs">
                  <AnimatePresence mode="wait" initial={false}>
                    {l.castigo ? (
                      <motion.span
                        key="c"
                        initial={{ opacity: 0, scale: 1.5, filter: 'blur(4px)' }}
                        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                        className="flex items-center gap-2"
                      >
                        <span className="font-semibold text-fg">{l.castigo}</span>
                        {l.activo ? (
                          <span className="rounded-full bg-loss/15 px-2 py-px text-[10px] font-bold uppercase tracking-wider text-loss">
                            Activo
                          </span>
                        ) : (
                          <span className="rounded-full bg-win/10 px-2 py-px text-[10px] font-bold uppercase tracking-wider text-win">
                            Terminado
                          </span>
                        )}
                      </motion.span>
                    ) : (
                      <motion.span
                        key="r"
                        exit={{ opacity: 0 }}
                        className="flex items-center gap-2 text-arc"
                      >
                        <motion.span
                          className="h-3 w-3 rounded-full border-2 border-arc border-t-transparent"
                          animate={{ rotate: 360 }}
                          transition={{ duration: 0.7, repeat: Infinity, ease: 'linear' }}
                        />
                        Ruleta por salir…
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
    </motion.section>
  )
}

// ───────────────────────── pantalla ─────────────────────────

export function SerfShells(): React.JSX.Element {
  useBackdrop(undefined, 0.3, 'arc')
  const [data, setData] = useState<SerfState | null>(null)
  const [target, setTarget] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [clip, setClip] = useState<{ base64: string | null; effect: string }>({
    base64: null,
    effect: 'normal'
  })
  const [audioBusy, setAudioBusy] = useState(false)
  const [sending, setSending] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)
  const [launched, setLaunched] = useState<string | null>(null)
  const [incoming, setIncoming] = useState<{ nombre: string; detalle?: string } | null>(null)
  const [spin, setSpin] = useState<Spin | null>(null)
  const [winner, setWinner] = useState<number | null>(null)
  const [recKey, setRecKey] = useState(0)
  const attempt = useRef<string | null>(null)
  const prev = useRef<SerfState | null>(null)

  /** Compara con el estado anterior: castigos que acaban de salir y castigos que te caen. */
  const apply = useCallback((next: SerfState) => {
    const before = prev.current
    prev.current = next
    setData(next)
    if (!before?.estado || !next.estado) return
    const old = new Map(before.estado.lanzamientos.map((l) => [feedKey(l), l]))
    const me = next.yo?.nombre
    const fresh = next.estado.lanzamientos.filter((l) => {
      const o = old.get(feedKey(l))
      return l.castigo && o && !o.castigo
    })
    const shown = fresh.find((l) => l.de === me || l.a === me) ?? fresh[0]
    if (shown?.castigo) {
      const index = next.estado.castigos.findIndex((c) => c.nombre === shown.castigo)
      if (index >= 0) setSpin({ key: feedKey(shown), index })
      if (shown.a !== me) toast(`La ruleta ha elegido «${shown.castigo}» para ${shown.a}`, 'info')
    }
    if (before.yo && next.yo && next.yo.activos.length > before.yo.activos.length) {
      const c = next.yo.activos[next.yo.activos.length - 1]
      setIncoming(c)
      sfx.punish()
    }
  }, [])

  const refresh = useCallback(() => api.serf.state().then(apply), [apply])
  const closeLaunch = useCallback(() => setLaunched(null), [])

  useEffect(() => {
    let alive = true
    const load = (): void => {
      if (alive && !document.hidden) void refresh()
    }
    load()
    const t = setInterval(load, POLL_MS)
    document.addEventListener('visibilitychange', load)
    return () => {
      alive = false
      clearInterval(t)
      document.removeEventListener('visibilitychange', load)
    }
  }, [refresh])

  const estado = data?.estado
  const yo = data?.yo ?? null
  const rivals = useMemo(
    () =>
      (estado?.jugadores ?? [])
        .filter((j) => j.id !== yo?.id)
        .filter((j) => !query || normalize(j.nombre + j.tag).includes(normalize(query))),
    [estado, yo, query]
  )
  const chosen = estado?.jugadores.find((j) => j.id === target) ?? null

  const blocked = sending || audioBusy || !estado?.activo || !yo || yo.shells < 1 || !chosen
  const sendLabel = sending
    ? 'Lanzando…'
    : audioBusy
      ? 'Termina primero el audio'
      : !estado?.activo
        ? 'Lanzamientos pausados'
        : yo && yo.shells < 1
          ? 'No te quedan SERF SHELLS'
          : chosen
            ? `Lanzar a ${chosen.nombre}`
            : 'Elige a quién'

  const launch = async (): Promise<void> => {
    if (!chosen) return
    setConfirming(false)
    attempt.current ??= newAttemptId()
    setSending(true)
    setMsg(null)
    const r = await api.serf.launch(attempt.current, chosen.id, clip.base64)
    setSending(false)
    if (r.ok) {
      attempt.current = null
      if (r.yo && data) {
        const next = { ...data, yo: r.yo }
        prev.current = next
        setData(next)
      }
      sfx.shell()
      setLaunched(chosen.nombre)
      setTarget(null)
      setRecKey((k) => k + 1)
      setClip({ base64: null, effect: 'normal' })
      setMsg({
        text: `¡SERF SHELL lanzada a ${chosen.nombre}! Le saldrá en OBS y la ruleta hará el resto.`
      })
    } else {
      if (r.rejected) attempt.current = null
      sfx.error()
      setMsg({ text: r.error ?? 'No se pudo lanzar', bad: true })
    }
    void refresh()
  }

  const effectName = VOICE_EFFECTS.find((e) => e.id === clip.effect)?.nombre ?? 'Normal'

  return (
    <motion.div
      className="mx-auto flex h-full max-w-6xl flex-col gap-6 overflow-y-auto px-10 py-8 [&>*]:shrink-0"
      variants={stagger(0.08)}
      initial="hidden"
      animate="show"
    >
      {/* Cabecera */}
      <motion.section
        variants={fadeUp}
        className="relative flex items-center gap-8 overflow-hidden rounded-[24px] border border-arc/30 bg-[linear-gradient(110deg,rgb(95_212_230/0.14),rgb(12_18_32/0.65)_45%,rgb(226_182_92/0.12))] px-10 py-7"
      >
        <div className="relative flex h-[150px] w-[150px] shrink-0 items-center justify-center">
          <Rays size={260} />
          <motion.div
            initial={{ scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 160, damping: 13 }}
            className="drop-shadow-[0_0_30px_rgb(95_212_230/0.6)]"
          >
            <motion.div
              animate={{ y: [0, -8, 0], rotate: [0, 4, -4, 0] }}
              transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            >
              <SerfShell size={128} />
            </motion.div>
          </motion.div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            <span className="rounded-full border border-gold/50 px-2.5 py-0.5 font-ui text-[10px] font-bold uppercase tracking-[0.2em] text-gold-hi">
              DownQChallenge
            </span>
            {data?.demo && (
              <span className="rounded-full border border-arc/50 px-2.5 py-0.5 font-ui text-[10px] font-bold uppercase tracking-[0.2em] text-arc">
                Modo demo · simulado
              </span>
            )}
            {estado && !estado.activo && (
              <span className="rounded-full border border-loss/50 px-2.5 py-0.5 font-ui text-[10px] font-bold uppercase tracking-[0.2em] text-loss">
                Pausado
              </span>
            )}
          </div>
          <h1 className="mt-1 flex overflow-hidden font-display text-[46px] font-bold leading-none tracking-wide">
            {'SERF SHELLS'.split('').map((ch, i) => (
              <motion.span
                key={i}
                className="text-shimmer"
                initial={{ y: '110%' }}
                animate={{ y: '0%' }}
                transition={{ delay: 0.1 + i * 0.035, duration: 0.55, ease: EASE }}
              >
                {ch === ' ' ? '\u00a0' : ch}
              </motion.span>
            ))}
          </h1>
          <p className="mt-2 max-w-xl font-ui text-sm text-fg/75">
            Lánzale una a otro jugador: le saldrá en directo en OBS y la ruleta elegirá el castigo
            que tendrá que cumplir en su siguiente partida.
          </p>
        </div>
        {yo && (
          <div className="flex flex-col items-center gap-1">
            <ShellCounter shells={yo.shells} />
            <span className="font-ui text-[11px] text-muted">
              {yo.nombre} · {yo.riotId}
            </span>
          </div>
        )}
      </motion.section>

      {/* Errores de conexión */}
      {data && !data.ok && !estado && (
        <motion.div
          variants={fadeUp}
          className="glass flex items-center justify-between rounded-2xl p-5"
        >
          <span className="font-ui text-sm text-loss">{data.error}</span>
          <Button size="sm" variant="ghost" onClick={() => void refresh()}>
            Reintentar
          </Button>
        </motion.div>
      )}
      {!data && (
        <motion.div variants={fadeUp} className="grid grid-cols-3 gap-5">
          <div className="skeleton col-span-2 h-[360px] rounded-[20px]" />
          <div className="skeleton h-[360px] rounded-[20px]" />
        </motion.div>
      )}

      {data && estado && !yo && (
        <Access
          demo={data.demo}
          onLogin={async (link) => {
            const r = await api.serf.login(link)
            if (r.yo) {
              apply(r)
              sfx.confirm()
              return null
            }
            return r.error ?? 'No se pudo entrar con ese enlace.'
          }}
        />
      )}
      {data?.error && estado && !yo && (
        <motion.div variants={fadeUp} className="font-ui text-xs text-loss">
          {data.error}
        </motion.div>
      )}

      {estado && yo && (
        <div className="grid grid-cols-[1fr_340px] gap-5">
          {/* Lanzar */}
          <motion.section
            variants={fadeUp}
            className="glass relative flex flex-col gap-5 overflow-hidden rounded-[20px] p-6"
          >
            <AnimatePresence>
              {yo.activos.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="relative overflow-hidden rounded-2xl border border-loss/40 bg-loss/[0.08] p-4">
                    <motion.div
                      className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgb(255_93_108/0.12),transparent)]"
                      animate={{ x: ['-100%', '100%'] }}
                      transition={{ duration: 2.4, repeat: Infinity, ease: 'linear' }}
                    />
                    <div className="relative ui-label text-[10px] text-loss">
                      Tus castigos activos
                    </div>
                    <ul className="relative mt-2 flex flex-wrap gap-2">
                      {yo.activos.map((a, i) => (
                        <motion.li
                          key={a.nombre + i}
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          className="rounded-xl border border-loss/40 bg-ink/60 px-3 py-2"
                          title={a.detalle}
                        >
                          <b className="font-ui text-sm text-fg">{a.nombre}</b>
                          {a.detalle && (
                            <p className="font-ui text-[11px] text-muted">{a.detalle}</p>
                          )}
                        </motion.li>
                      ))}
                    </ul>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div>
              <div className="mb-3 flex items-end justify-between gap-4">
                <div>
                  <div className="ui-label text-arc">Paso 1</div>
                  <div className="font-display text-xl font-bold text-gold-gradient">¿A quién?</div>
                </div>
                {(estado.jugadores.length > 9 || query) && (
                  <label className="flex h-9 w-56 items-center gap-2 rounded-full border border-line bg-ink/70 px-3 focus-within:border-gold/70">
                    <IconSearch className="h-3.5 w-3.5 text-muted" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Buscar jugador"
                      className="w-full bg-transparent font-ui text-xs focus:outline-none"
                    />
                  </label>
                )}
              </div>
              {rivals.length ? (
                <motion.div
                  className="grid grid-cols-3 gap-2"
                  variants={stagger(0.03)}
                  initial="hidden"
                  animate="show"
                >
                  {rivals.map((j) => {
                    const on = j.id === target
                    return (
                      <motion.button
                        key={j.id}
                        variants={fadeUp}
                        disabled={sending}
                        onClick={() => {
                          sfx.select()
                          attempt.current = null
                          setMsg(null)
                          setTarget(on ? null : j.id)
                        }}
                        onMouseEnter={() => sfx.hover()}
                        whileHover={{ y: -3 }}
                        whileTap={{ scale: 0.96 }}
                        className={`relative flex items-center gap-3 overflow-hidden rounded-xl border px-3 py-2.5 text-left transition-[border-color,background,box-shadow] ${
                          on
                            ? 'border-gold bg-gold/[0.12] shadow-[0_0_28px_-6px_rgb(226_182_92/0.6)]'
                            : 'border-line bg-white/[0.025] hover:border-gold/40'
                        }`}
                      >
                        <Initial name={j.nombre} active={on} />
                        <span className="min-w-0">
                          <span
                            className={`block truncate font-ui text-sm font-semibold ${on ? 'text-gold-hi' : ''}`}
                          >
                            {j.nombre}
                          </span>
                          <span className="block font-ui text-[11px] text-muted">{j.tag}</span>
                        </span>
                        <AnimatePresence>{on && <Reticle />}</AnimatePresence>
                      </motion.button>
                    )
                  })}
                </motion.div>
              ) : (
                <p className="py-4 text-center font-ui text-xs text-muted">
                  {query
                    ? 'Nadie coincide con esa búsqueda.'
                    : 'Todavía no hay más jugadores inscritos.'}
                </p>
              )}
            </div>

            {estado.audio && (
              <div>
                <div className="mb-3">
                  <div className="ui-label text-arc">Paso 2 · opcional</div>
                  <div className="font-display text-xl font-bold text-gold-gradient">
                    Mensaje de voz
                  </div>
                </div>
                <Recorder
                  key={recKey}
                  rate={estado.frecuencia}
                  seconds={estado.segundos}
                  locked={sending}
                  onBusy={setAudioBusy}
                  onClip={(base64, effect) => setClip({ base64, effect })}
                />
              </div>
            )}

            <div className="flex flex-col items-center gap-2 pt-1">
              <Button
                variant="hextech"
                size="xl"
                disabled={blocked}
                onClick={() => setConfirming(true)}
                className="min-w-[360px]"
              >
                <motion.span
                  animate={blocked ? {} : { rotate: [0, -15, 15, 0] }}
                  transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 0.8 }}
                >
                  <SerfShell size={24} />
                </motion.span>
                {sendLabel}
              </Button>
              <AnimatePresence>
                {msg && (
                  <motion.p
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={`text-center font-ui text-xs ${msg.bad ? 'text-loss' : 'text-win'}`}
                  >
                    {msg.text}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </motion.section>

          <div className="flex flex-col gap-5">
            <ObsCard
              yo={yo}
              obsUrl={data?.obsUrl}
              demo={!!data?.demo}
              onLogout={() => {
                setTarget(null)
                void api.serf.logout().then(apply)
              }}
            />
            <Feed items={estado.lanzamientos} me={yo.nombre} />
          </div>
        </div>
      )}

      {estado && !yo && <Feed items={estado.lanzamientos} />}

      {/* Ruleta */}
      {estado && (
        <motion.section
          variants={fadeUp}
          className="glass relative overflow-hidden rounded-[20px] p-6"
        >
          <div className="flex items-center gap-10">
            <Roulette castigos={estado.castigos} spin={spin} onDone={(i) => setWinner(i)} />
            <div className="min-w-0 flex-1">
              <div className="ui-label text-arc">La ruleta decide</div>
              <div className="font-display text-2xl font-bold text-gold-gradient">
                Castigos de la ruleta
              </div>
              <p className="mb-3 font-ui text-xs text-muted">
                Cuando una concha llega a su objetivo, la ruleta gira en su directo y elige uno de
                estos.
              </p>
              <ol className="grid grid-cols-2 gap-2">
                {estado.castigos.map((c, i) => {
                  const on = winner === i
                  return (
                    <motion.li
                      key={c.nombre}
                      layout
                      animate={on ? { scale: [1, 1.06, 1] } : { scale: 1 }}
                      className={`rounded-xl border px-3 py-2 transition-colors ${
                        on ? 'border-gold bg-gold/[0.14]' : 'border-line-soft bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-display text-xs font-bold text-gold/70">{i + 1}</span>
                        <b className={`font-ui text-sm ${on ? 'text-gold-hi' : 'text-fg'}`}>
                          {c.nombre}
                        </b>
                      </div>
                      <p className="font-ui text-[11px] leading-snug text-muted">{c.detalle}</p>
                    </motion.li>
                  )
                })}
              </ol>
            </div>
          </div>
        </motion.section>
      )}

      {/* Confirmación */}
      <AnimatePresence>
        {confirming && chosen && (
          <Modal onClose={() => setConfirming(false)} className="w-[440px] p-7">
            <div className="flex flex-col items-center text-center">
              <motion.div
                initial={{ rotate: -30, scale: 0.6 }}
                animate={{ rotate: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 14 }}
              >
                <SerfShell size={84} />
              </motion.div>
              <div className="mt-2 ui-label text-arc">Confirmar lanzamiento</div>
              <h3 className="font-display text-2xl font-bold text-gold-gradient">
                ¿Lanzar a {chosen.nombre}?
              </h3>
              <p className="mt-2 font-ui text-sm text-fg/80">
                {clip.base64
                  ? `Con tu mensaje de voz${clip.effect === 'normal' ? '' : ` y el efecto «${effectName}»`}.`
                  : 'Sin mensaje de voz.'}{' '}
                Gastarás 1 de tus {yo?.shells} SERF SHELLS. No se puede deshacer.
              </p>
              <div className="mt-5 flex gap-3">
                <Button variant="ghost" onClick={() => setConfirming(false)}>
                  Cancelar
                </Button>
                <Button onClick={() => void launch()}>Lanzar</Button>
              </div>
            </div>
          </Modal>
        )}
      </AnimatePresence>

      {createPortal(
        <>
          <AnimatePresence>
            {launched && <LaunchFx target={launched} onDone={closeLaunch} />}
          </AnimatePresence>
          <AnimatePresence>
            {incoming && !launched && (
              <IncomingFx castigo={incoming} onDone={() => setIncoming(null)} />
            )}
          </AnimatePresence>
        </>,
        document.body
      )}
    </motion.div>
  )
}
