/**
 * Sonidos de interfaz sintetizados con WebAudio (sin archivos). Volumen bajo,
 * se pueden silenciar desde la barra de título.
 */
import { duckMusic } from './music'
import { settings, useSettings } from '@renderer/stores/settings'

let ctx: AudioContext | null = null
let master: GainNode | null = null

const level = (): number => 0.32 * settings().sfxVolume

// El volumen cambia al momento al mover el control de Ajustes.
useSettings.subscribe((s) => {
  if (master && ctx) master.gain.setTargetAtTime(0.32 * s.sfxVolume, ctx.currentTime, 0.05)
})

export function isMuted(): boolean {
  return !settings().sfxOn
}

export function setMuted(value: boolean): void {
  useSettings.getState().set({ sfxOn: !value })
}

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (isMuted() || settings().sfxVolume <= 0) return null
  try {
    if (!ctx) {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.gain.value = level()
      master.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return { ctx, out: master! }
  } catch {
    return null
  }
}

function tone(
  freq: number,
  dur: number,
  opts: { type?: OscillatorType; gain?: number; delay?: number; slide?: number } = {}
): void {
  const a = audio()
  if (!a) return
  const t = a.ctx.currentTime + (opts.delay ?? 0)
  const osc = a.ctx.createOscillator()
  const g = a.ctx.createGain()
  osc.type = opts.type ?? 'sine'
  osc.frequency.setValueAtTime(freq, t)
  if (opts.slide) osc.frequency.exponentialRampToValueAtTime(opts.slide, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.3, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(g).connect(a.out)
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

function noise(dur: number, gain = 0.2, delay = 0, freq = 900): void {
  const a = audio()
  if (!a) return
  const t = a.ctx.currentTime + delay
  const buf = a.ctx.createBuffer(1, Math.floor(a.ctx.sampleRate * dur), a.ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length)
  const src = a.ctx.createBufferSource()
  src.buffer = buf
  const filter = a.ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = freq
  const g = a.ctx.createGain()
  g.gain.value = gain
  src.connect(filter).connect(g).connect(a.out)
  src.start(t)
}

let lastHover = 0

export const sfx = {
  hover(): void {
    const now = performance.now()
    if (now - lastHover < 60) return
    lastHover = now
    tone(1900, 0.04, { type: 'triangle', gain: 0.05 })
  },
  click(): void {
    tone(880, 0.07, { type: 'triangle', gain: 0.16 })
    tone(1320, 0.06, { type: 'sine', gain: 0.08, delay: 0.02 })
  },
  select(): void {
    tone(660, 0.09, { type: 'triangle', gain: 0.14, slide: 990 })
  },
  confirm(): void {
    ;[523, 659, 784].forEach((f, i) =>
      tone(f, 0.22, { type: 'triangle', gain: 0.14, delay: i * 0.06 })
    )
  },
  lockIn(): void {
    noise(0.5, 0.25, 0, 1400)
    ;[392, 523, 659, 1046].forEach((f, i) =>
      tone(f, 0.7, { type: 'sawtooth', gain: 0.05, delay: 0.04 + i * 0.03 })
    )
    tone(196, 0.8, { type: 'sine', gain: 0.3, slide: 98 })
  },
  ban(): void {
    noise(0.35, 0.3, 0, 300)
    tone(220, 0.4, { type: 'square', gain: 0.07, slide: 80 })
  },
  matchFound(): void {
    ;[659, 784, 988, 1318].forEach((f, i) =>
      tone(f, 0.35, { type: 'triangle', gain: 0.18, delay: i * 0.11 })
    )
    tone(1318, 0.9, { type: 'sine', gain: 0.12, delay: 0.45 })
  },
  message(): void {
    tone(1046, 0.08, { type: 'sine', gain: 0.14 })
    tone(1568, 0.12, { type: 'sine', gain: 0.1, delay: 0.07 })
  },
  victory(): void {
    ;[523, 659, 784, 1046, 1318].forEach((f, i) =>
      tone(f, 0.6, { type: 'triangle', gain: 0.14, delay: i * 0.12 })
    )
  },
  defeat(): void {
    ;[392, 330, 262].forEach((f, i) =>
      tone(f, 0.6, { type: 'triangle', gain: 0.14, delay: i * 0.18 })
    )
  },
  /** Concha lanzada: silbido que sube y estallido. */
  shell(): void {
    noise(0.6, 0.22, 0, 2400)
    tone(330, 0.55, { type: 'sawtooth', gain: 0.05, slide: 1760 })
    ;[784, 988, 1318].forEach((f, i) =>
      tone(f, 0.4, { type: 'triangle', gain: 0.13, delay: 0.45 + i * 0.07 })
    )
    noise(0.4, 0.3, 0.5, 600)
  },
  /** Clic de la ruleta al pasar por un castigo. */
  tick(): void {
    tone(2200, 0.025, { type: 'square', gain: 0.03 })
  },
  /** Ruleta parada / te ha caído un castigo. */
  punish(): void {
    tone(196, 0.5, { type: 'sawtooth', gain: 0.07, slide: 98 })
    ;[523, 415, 311].forEach((f, i) =>
      tone(f, 0.35, { type: 'square', gain: 0.05, delay: 0.12 + i * 0.12 })
    )
  },
  /**
   * ¡Te toca! Campanada clara (dos golpes de campana) que destaca sobre la música, que se baja
   * mientras suena.
   */
  yourTurn(): void {
    duckMusic(2200)
    const bell = (base: number, delay: number): void => {
      tone(base, 1.2, { type: 'sine', gain: 0.32, delay })
      tone(base * 2, 0.9, { type: 'sine', gain: 0.14, delay })
      tone(base * 3.01, 0.5, { type: 'triangle', gain: 0.06, delay })
    }
    noise(0.12, 0.25, 0, 3000)
    bell(880, 0)
    bell(1175, 0.22)
    ;[1318, 1760].forEach((f, i) =>
      tone(f, 0.5, { type: 'triangle', gain: 0.16, delay: 0.5 + i * 0.1 })
    )
  },
  /** Quedan 10 s: alarma doble. */
  hurry(): void {
    duckMusic(1200)
    for (let i = 0; i < 3; i++) {
      tone(1175, 0.12, { type: 'square', gain: 0.09, delay: i * 0.28 })
      tone(880, 0.12, { type: 'square', gain: 0.09, delay: i * 0.28 + 0.13 })
    }
  },
  error(): void {
    tone(220, 0.16, { type: 'square', gain: 0.06 })
    tone(180, 0.2, { type: 'square', gain: 0.06, delay: 0.1 })
  }
}
