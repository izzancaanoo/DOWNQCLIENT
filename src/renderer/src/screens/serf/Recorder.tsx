import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { sfx } from '@renderer/lib/sfx'
import { VOICE_EFFECTS, applyEffect, toBase64, toSamples, toWav, waveform } from '@renderer/lib/voz'

type Phase = 'idle' | 'starting' | 'recording' | 'processing' | 'ready'
interface Clip {
  url: string
  base64: string
  wave: number[]
}

const BARS = 56

/** Graba un mensaje de voz, le aplica un efecto y deja listo el audio que se enviará. */
export function Recorder({
  rate,
  seconds,
  locked,
  onClip,
  onBusy
}: {
  rate: number
  seconds: number
  /** mientras se lanza no se puede tocar */
  locked: boolean
  onClip: (base64: string | null, effect: string) => void
  onBusy: (busy: boolean) => void
}): React.JSX.Element {
  const [phase, setPhaseState] = useState<Phase>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [live, setLive] = useState<number[]>(() => Array(BARS).fill(0))
  const [effect, setEffect] = useState('normal')
  const [clip, setClip] = useState<Clip | null>(null)
  const [msg, setMsg] = useState('')
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)

  const voice = useRef<Float32Array | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const raf = useRef(0)
  const job = useRef(0)
  const player = useRef<HTMLAudioElement>(null)
  const clipUrl = useRef<string | null>(null)

  const canRecord = typeof window.MediaRecorder !== 'undefined' && !!navigator.mediaDevices

  const setPhase = (p: Phase): void => {
    setPhaseState(p)
    onBusy(p === 'starting' || p === 'recording' || p === 'processing')
  }

  const dropClip = (): void => {
    if (clipUrl.current) URL.revokeObjectURL(clipUrl.current)
    clipUrl.current = null
    player.current?.pause()
    setClip(null)
    setPlaying(false)
    setProgress(0)
  }

  const stopStream = (): void => {
    cancelAnimationFrame(raf.current)
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
  }

  // Al desmontar: soltar el micrófono y los audios.
  useEffect(
    () => () => {
      job.current++
      if (rec.current?.state === 'recording') rec.current.stop()
      cancelAnimationFrame(raf.current)
      stream.current?.getTracks().forEach((t) => t.stop())
      if (clipUrl.current) URL.revokeObjectURL(clipUrl.current)
    },
    []
  )

  async function makeClip(fx: string, play: boolean): Promise<void> {
    if (!voice.current) return
    const mine = ++job.current
    setPhase('processing')
    dropClip()
    onClip(null, fx)
    try {
      const samples = await applyEffect(voice.current, rate, fx, seconds)
      const wav = toWav(samples, rate)
      const base64 = await toBase64(wav)
      if (mine !== job.current) return
      const url = URL.createObjectURL(wav)
      clipUrl.current = url
      setClip({ url, base64, wave: waveform(samples, BARS) })
      setPhase('ready')
      onClip(base64, fx)
      setMsg('')
      if (play)
        requestAnimationFrame(() => {
          void player.current?.play().catch(() => {})
        })
    } catch {
      if (mine !== job.current) return
      if (fx === 'normal') {
        voice.current = null
        setPhase('idle')
        setMsg('No se pudo preparar el audio. Prueba a grabarlo otra vez.')
        return
      }
      setEffect('normal')
      await makeClip('normal', false)
      setMsg('Ese efecto no ha funcionado. Se usará tu voz normal.')
    }
  }

  async function start(): Promise<void> {
    dropClip()
    voice.current = null
    onClip(null, effect)
    setMsg('')
    setPhase('starting')
    let s: MediaStream
    try {
      s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      })
    } catch (e) {
      setPhase('idle')
      const name = (e as Error).name
      setMsg(
        name === 'NotAllowedError'
          ? 'El micrófono está bloqueado. Permítelo en tu sistema y vuelve a probar.'
          : name === 'NotFoundError'
            ? 'No se ha encontrado ningún micrófono.'
            : 'No se pudo usar el micrófono.'
      )
      return
    }
    stream.current = s
    const chunks: Blob[] = []
    const r = new MediaRecorder(s)
    rec.current = r
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data)

    // Medidor en directo.
    const ctx = new AudioContext()
    const an = ctx.createAnalyser()
    an.fftSize = 512
    ctx.createMediaStreamSource(s).connect(an)
    const buf = new Uint8Array(an.fftSize)
    let t0 = -1
    let lastPush = 0
    const loop = (now: number): void => {
      if (t0 < 0) t0 = now
      const secs = (now - t0) / 1000
      if (now - lastPush > 45) {
        lastPush = now
        an.getByteTimeDomainData(buf)
        let peak = 0
        for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128) / 128)
        setLive((l) => [...l.slice(1), Math.min(1, peak * 2.2)])
        setElapsed(Math.min(secs, seconds))
      }
      if (secs >= seconds && r.state === 'recording') r.stop()
      else raf.current = requestAnimationFrame(loop)
    }

    r.onstop = () => {
      stopStream()
      void ctx.close()
      rec.current = null
      setPhase('processing')
      const mine = ++job.current
      toSamples(new Blob(chunks, { type: r.mimeType }), rate, seconds)
        .then((samples) => {
          if (mine !== job.current) return
          voice.current = samples
          return makeClip(effect, false)
        })
        .catch(() => {
          if (mine !== job.current) return
          setPhase('idle')
          setMsg('No se pudo preparar el audio. Prueba a grabarlo otra vez.')
        })
    }
    r.start()
    sfx.select()
    setLive(Array(BARS).fill(0))
    setElapsed(0)
    setPhase('recording')
    raf.current = requestAnimationFrame(loop)
  }

  const stop = (): void => {
    if (rec.current?.state === 'recording') rec.current.stop()
  }

  const remove = (): void => {
    job.current++
    voice.current = null
    dropClip()
    setPhase('idle')
    setMsg('')
    onClip(null, effect)
  }

  const chooseEffect = (id: string): void => {
    if (id === effect) return
    sfx.select()
    setEffect(id)
    setMsg('')
    if (voice.current) void makeClip(id, true)
    else onClip(null, id)
  }

  const togglePlay = (): void => {
    const p = player.current
    if (!p) return
    if (p.paused) void p.play().catch(() => {})
    else p.pause()
  }

  const recording = phase === 'recording'
  const busy = phase === 'starting' || phase === 'processing'
  const bars = clip ? clip.wave : live

  return (
    <div className="flex flex-col gap-3">
      <div
        className={`relative overflow-hidden rounded-2xl border p-4 transition-colors ${
          recording ? 'border-loss/60 bg-loss/[0.06]' : 'border-line bg-ink/50'
        }`}
      >
        <div className="flex items-center gap-4">
          {/* Botón de grabar */}
          {canRecord ? (
            <motion.button
              disabled={locked || busy}
              onClick={() => (recording ? stop() : void start())}
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
              title={recording ? 'Parar' : clip ? 'Grabar otra vez' : 'Grabar audio'}
            >
              <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90">
                <circle
                  cx="28"
                  cy="28"
                  r="25"
                  fill="none"
                  stroke="rgb(255 255 255 / 0.08)"
                  strokeWidth="3"
                />
                <motion.circle
                  cx="28"
                  cy="28"
                  r="25"
                  fill="none"
                  stroke={recording ? '#ff5d6c' : '#e2b65c'}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 25}
                  animate={{
                    strokeDashoffset:
                      2 * Math.PI * 25 * (1 - (recording ? elapsed / seconds : clip ? 1 : 0))
                  }}
                  transition={{ duration: 0.1 }}
                />
              </svg>
              {recording && (
                <motion.span
                  className="absolute inset-1 rounded-full bg-loss/25"
                  animate={{ scale: [1, 1.25, 1], opacity: [0.7, 0, 0.7] }}
                  transition={{ duration: 1.2, repeat: Infinity }}
                />
              )}
              <span
                className={`relative flex h-10 w-10 items-center justify-center rounded-full ${
                  recording ? 'bg-loss' : 'bg-[linear-gradient(180deg,#f3d48e,#e2b65c_50%,#b88d3c)]'
                }`}
              >
                {recording ? (
                  <span className="h-3.5 w-3.5 rounded-[3px] bg-white" />
                ) : (
                  <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#1a1205]" fill="currentColor">
                    <rect x="9" y="3" width="6" height="11" rx="3" />
                    <path
                      d="M6 11a6 6 0 0 0 12 0M12 17v4"
                      stroke="currentColor"
                      strokeWidth="2"
                      fill="none"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
              </span>
            </motion.button>
          ) : null}

          {/* Onda */}
          <div className="relative flex h-14 flex-1 items-center gap-[3px]">
            {bars.map((v, i) => {
              const played = clip && i / BARS < progress
              return (
                <motion.span
                  key={i}
                  className={`flex-1 rounded-full ${
                    recording
                      ? 'bg-loss'
                      : played
                        ? 'bg-gold-hi'
                        : clip
                          ? 'bg-arc/70'
                          : 'bg-white/10'
                  }`}
                  animate={{ height: `${Math.max(8, v * 100)}%` }}
                  transition={{
                    type: 'spring',
                    stiffness: 500,
                    damping: 30,
                    delay: clip && !recording ? i * 0.006 : 0
                  }}
                />
              )
            })}
            <AnimatePresence>
              {phase === 'idle' && !clip && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 flex items-center justify-center font-ui text-xs text-muted"
                >
                  {canRecord
                    ? `Pulsa el micro y graba hasta ${seconds} s (opcional)`
                    : 'Aquí no se puede usar el micrófono. Puedes lanzar sin audio.'}
                </motion.span>
              )}
              {busy && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 flex items-center justify-center gap-2 bg-ink/60 font-ui text-xs text-gold-hi backdrop-blur-[2px]"
                >
                  <motion.span
                    className="h-3.5 w-3.5 rounded-full border-2 border-gold border-t-transparent"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
                  />
                  {phase === 'starting' ? 'Abriendo el micrófono…' : 'Preparando el audio…'}
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          {/* Tiempo / reproducir */}
          <div className="flex w-[118px] shrink-0 items-center justify-end gap-2">
            {recording && (
              <span className="font-ui text-sm font-bold tabular-nums text-loss">
                {elapsed.toFixed(1)} / {seconds} s
              </span>
            )}
            {clip && !recording && (
              <>
                <motion.button
                  onClick={togglePlay}
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-arc/60 bg-arc/10 text-arc"
                  title={playing ? 'Pausa' : 'Escuchar'}
                >
                  {playing ? (
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                      <rect x="6" y="5" width="4" height="14" rx="1" />
                      <rect x="14" y="5" width="4" height="14" rx="1" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4" fill="currentColor">
                      <path d="M7 4v16l13-8z" />
                    </svg>
                  )}
                </motion.button>
                <motion.button
                  onClick={remove}
                  disabled={locked}
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-muted hover:border-loss/60 hover:text-loss disabled:opacity-40"
                  title="Borrar audio"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                  </svg>
                </motion.button>
              </>
            )}
          </div>
        </div>
        <audio
          ref={player}
          src={clip?.url}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false)
            setProgress(0)
          }}
          onTimeUpdate={(e) => {
            const a = e.currentTarget
            setProgress(a.duration ? a.currentTime / a.duration : 0)
          }}
          hidden
        />
      </div>

      {/* Efectos */}
      <div>
        <div className="mb-2 flex items-baseline justify-between">
          <span className="ui-label text-[10px] text-muted">Efecto de voz</span>
          <span className="font-ui text-[11px] text-muted">
            {clip ? 'Escúchalo: así sonará en OBS' : 'Elige uno antes o después de grabar'}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {VOICE_EFFECTS.map((fx) => {
            const on = fx.id === effect
            return (
              <motion.button
                key={fx.id}
                disabled={locked || recording || busy}
                onClick={() => chooseEffect(fx.id)}
                onMouseEnter={() => sfx.hover()}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.94 }}
                className={`relative flex items-center gap-1.5 rounded-xl border px-2.5 py-2 font-ui text-xs font-semibold transition-colors disabled:opacity-40 ${
                  on ? 'border-gold/70 text-gold-hi' : 'border-line text-fg/80 hover:border-gold/40'
                }`}
              >
                {on && (
                  <motion.span
                    layoutId="fx-on"
                    className="absolute inset-0 rounded-xl bg-gold/15"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <motion.span
                  className="relative text-base leading-none"
                  animate={on ? { rotate: [0, -12, 12, 0], scale: [1, 1.25, 1] } : {}}
                  transition={{ duration: 0.5 }}
                >
                  {fx.emoji}
                </motion.span>
                <span className="relative truncate">{fx.nombre}</span>
              </motion.button>
            )
          })}
        </div>
      </div>

      <AnimatePresence>
        {msg && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="font-ui text-xs text-loss"
          >
            {msg}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}
