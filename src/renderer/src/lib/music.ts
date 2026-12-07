/**
 * Música dinámica sintetizada con WebAudio (sin archivos ni derechos de autor).
 *
 * Tres estilos (Lo-fi, Épica, Synthwave) que se eligen en Ajustes. Cada «ambiente» del cliente
 * cambia la intensidad: en la cola suena tranquila, en la selección entra el ritmo, en los
 * baneos la armonía se vuelve tensa y en los últimos 30 s sube el tempo y entra todo.
 * Un secuenciador planifica las notas por adelantado (sin cortes al cambiar de ambiente).
 */
import { settings, useSettings, type MusicStyle } from '@renderer/stores/settings'

export type MusicMood = 'off' | 'queue' | 'select' | 'ban' | 'final'

interface Step {
  /** semicorchea dentro del compás (0..15) */
  s: number
  bar: number
  t: number
  /** duración de una semicorchea (s) */
  len: number
  chord: number[]
  /** 1 cola · 2 selección/baneos · 3 últimos segundos */
  level: 1 | 2 | 3
  tense: boolean
}

interface StyleSpec {
  label: string
  description: string
  bpm: number
  finalBpm: number
  /** retraso de las semicorcheas impares (0 = recto) */
  swing: number
  calm: number[][]
  tense: number[][]
  /** ruido de vinilo de fondo */
  crackle?: boolean
  play(e: Engine, x: Step): void
}

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12)
const chance = (p: number): boolean => Math.random() < p

// ───────────────────────── estilos ─────────────────────────

export const STYLES: Record<MusicStyle, StyleSpec> = {
  lofi: {
    label: 'Lo-fi',
    description: 'Piano eléctrico, acordes de jazz y ritmo relajado.',
    bpm: 76,
    finalBpm: 88,
    swing: 0.2,
    crackle: true,
    calm: [
      [53, 57, 60, 64],
      [52, 55, 59, 62],
      [50, 53, 57, 60],
      [48, 52, 55, 59]
    ],
    tense: [
      [57, 60, 64, 67],
      [53, 57, 60, 64],
      [50, 53, 57, 60],
      [52, 56, 59, 62]
    ],
    play(e, x) {
      const bar = x.len * 16
      if (x.s === 0) x.chord.forEach((n, i) => e.epiano(hz(n), x.t + i * 0.018, bar * 0.9, 0.11))
      if (x.s === 10 && x.level >= 2)
        x.chord.forEach((n, i) => e.epiano(hz(n), x.t + i * 0.012, bar * 0.35, 0.06))
      if (x.s === 0 || x.s === 7 || (x.level >= 2 && x.s === 10))
        e.sub(hz(x.chord[0] - 24), x.t, x.len * 5, 0.32)
      // Melodía suelta con notas del acorde.
      if (x.level >= 2 && [2, 6, 9, 14].includes(x.s) && chance(0.45)) {
        const n = x.chord[Math.floor(Math.random() * x.chord.length)] + 12
        e.epiano(hz(n), x.t, x.len * 3, 0.07)
      }
      if (x.s === 0 || x.s === 7 || (x.level >= 2 && x.s === 10)) e.kick(x.t, 0.5, true)
      if (x.level >= 2 && (x.s === 4 || x.s === 12)) e.snare(x.t, 0.18, true)
      if (x.s % 2 === 0) e.hat(x.t, x.s % 4 === 2 ? 0.05 : 0.03)
      if (x.level >= 3 && x.s % 2 === 1) e.hat(x.t, 0.025)
      if (x.level >= 3 && x.s === 14) e.kick(x.t, 0.4, true)
    }
  },

  epica: {
    label: 'Épica',
    description: 'Cuerdas, metales y timbales, como un tráiler.',
    bpm: 84,
    finalBpm: 104,
    swing: 0,
    calm: [
      [50, 53, 57],
      [46, 50, 53],
      [53, 57, 60],
      [48, 52, 55]
    ],
    tense: [
      [50, 53, 57],
      [46, 50, 53],
      [55, 58, 62],
      [57, 61, 64]
    ],
    play(e, x) {
      const bar = x.len * 16
      if (x.s === 0) {
        x.chord.forEach((n) => e.strings(hz(n), x.t, bar, 0.07))
        e.strings(hz(x.chord[0] - 12), x.t, bar, 0.08)
      }
      // Ostinato de cuerdas en corcheas (o arpegio lento en la cola).
      if (x.level >= 2 && x.s % 2 === 0) {
        const n = x.s % 4 === 0 ? x.chord[0] : x.chord[2]
        e.pluck(hz(n), x.t, 0.09, 1400)
      } else if (x.level === 1 && x.s % 4 === 0) {
        e.pluck(hz(x.chord[(x.s / 4) % x.chord.length] + 12), x.t, 0.06, 1800)
      }
      // Metales: tema largo.
      if (x.level >= 2 && (x.s === 0 || x.s === 8) && (x.tense || x.bar % 2 === 0))
        e.brass(hz(x.chord[x.s === 0 ? 2 : 1] + 12), x.t, x.len * 7.5, 0.06)
      if (x.s === 0 && (x.tense || x.level >= 2)) e.timpani(hz(x.chord[0] - 24), x.t, 0.7)
      if (x.level >= 3 && (x.s === 12 || x.s === 14)) e.timpani(hz(x.chord[0] - 24), x.t, 0.5)
      if (x.level >= 3 && (x.s === 4 || x.s === 12)) e.snare(x.t, 0.22, false)
      if (x.level >= 3 && x.s === 0 && x.bar % 4 === 0) e.swell(x.t, x.len * 16)
    }
  },

  synthwave: {
    label: 'Synthwave',
    description: 'Bajo pulsante, arpegios y batería ochentera.',
    bpm: 100,
    finalBpm: 118,
    swing: 0,
    calm: [
      [57, 60, 64],
      [53, 57, 60],
      [48, 52, 55],
      [55, 59, 62]
    ],
    tense: [
      [57, 60, 64],
      [53, 57, 60],
      [55, 59, 62],
      [52, 56, 59]
    ],
    play(e, x) {
      const bar = x.len * 16
      if (x.s === 0) x.chord.forEach((n) => e.strings(hz(n), x.t, bar, 0.045, 2600))
      const bassEvery = x.level >= 2 ? 2 : 4
      if (x.s % bassEvery === 0)
        e.bass(hz(x.chord[0] - 24 + (x.s % 4 === 2 ? 12 : 0)), x.t, x.len * 1.6, 0.2)
      if (x.level >= 2) {
        const seq = [0, 1, 2, 1]
        const n = x.chord[seq[x.s % 4]] + (x.s >= 8 ? 24 : 12)
        e.pluck(hz(n), x.t, 0.05, 3200)
      }
      const fourFloor = x.level >= 2 ? x.s % 4 === 0 : x.s === 0 || x.s === 8
      if (fourFloor) e.kick(x.t, 0.6, false)
      if (x.level >= 2 && (x.s === 4 || x.s === 12)) e.snare(x.t, 0.3, false)
      if (x.s % 4 === 2) e.hat(x.t, 0.05, x.level >= 3)
      if (x.level >= 3 && x.s % 2 === 1) e.hat(x.t, 0.025)
    }
  }
}

// ───────────────────────── motor ─────────────────────────

const MOOD_GAIN: Record<Exclude<MusicMood, 'off'>, number> = {
  queue: 0.8,
  select: 0.9,
  ban: 0.95,
  final: 1
}

class Engine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private dry: GainNode | null = null
  private send: GainNode | null = null
  private crackleSrc: AudioBufferSourceNode | null = null
  private mood: MusicMood = 'off'
  private style: MusicStyle = 'lofi'
  private timer: ReturnType<typeof setInterval> | null = null
  private next = 0
  private step = 0

  apply(mood: MusicMood, style: MusicStyle, volume: number): void {
    if (mood === 'off' || volume <= 0) return this.stop()
    this.ensure()
    const c = this.ctx!
    if (style !== this.style) this.step = 0
    this.style = style
    this.master!.gain.cancelScheduledValues(c.currentTime)
    this.master!.gain.setTargetAtTime(0.5 * volume * MOOD_GAIN[mood], c.currentTime, 0.6)
    this.crackle(!!STYLES[style].crackle)
    if (!this.timer) {
      this.next = c.currentTime + 0.1
      this.step = 0
      this.timer = setInterval(() => this.schedule(), 50)
    }
    this.mood = mood
  }

  /** Baja la música un momento para que se oiga bien un aviso. */
  duck(ms: number): void {
    if (!this.ctx || !this.master || this.mood === 'off') return
    const t = this.ctx.currentTime
    const g = this.master.gain
    const now = g.value
    g.cancelScheduledValues(t)
    g.setValueAtTime(now, t)
    g.linearRampToValueAtTime(now * 0.15, t + 0.08)
    g.setTargetAtTime(now, t + ms / 1000, 0.4)
  }

  private stop(): void {
    this.mood = 'off'
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    if (!this.ctx || !this.master) return
    this.master.gain.cancelScheduledValues(this.ctx.currentTime)
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4)
    this.crackle(false)
  }

  private ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    const c = new AudioContext()
    this.ctx = c
    this.master = c.createGain()
    this.master.gain.value = 0
    const comp = c.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.ratio.value = 3
    this.master.connect(comp).connect(c.destination)
    this.dry = c.createGain()
    this.dry.connect(this.master)
    // Reverberación generada (sala grande).
    const verb = c.createConvolver()
    const len = Math.floor(c.sampleRate * 2.6)
    const ir = c.createBuffer(2, len, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6)
    }
    verb.buffer = ir
    this.send = c.createGain()
    this.send.gain.value = 0.35
    this.send.connect(verb).connect(this.master)
  }

  private schedule(): void {
    if (!this.ctx || this.mood === 'off') return
    const spec = STYLES[this.style]
    const level: Step['level'] = this.mood === 'queue' ? 1 : this.mood === 'final' ? 3 : 2
    const tense = this.mood === 'ban' || this.mood === 'final'
    const bpm = this.mood === 'final' ? spec.finalBpm : spec.bpm
    const len = 60 / bpm / 4
    // Si la pestaña estuvo parada, se retoma desde ahora en vez de soltar todo de golpe.
    if (this.next < this.ctx.currentTime - 0.5) this.next = this.ctx.currentTime + 0.05
    while (this.next < this.ctx.currentTime + 0.25) {
      const s = this.step % 16
      const bar = Math.floor(this.step / 16)
      const chords = tense ? spec.tense : spec.calm
      const t = this.next + (s % 2 === 1 ? spec.swing * len : 0)
      try {
        spec.play(this, { s, bar, t, len, chord: chords[bar % chords.length], level, tense })
      } catch {
        /* una nota que falla no debe parar la música */
      }
      this.next += len
      this.step++
    }
  }

  // ───────────── piezas ─────────────

  /** Envolvente: sube en `a`, se mantiene y cae hacia `t + dur`. */
  private env(t: number, a: number, dur: number, peak: number, verb = 0.5): GainNode {
    const g = this.ctx!.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak, t + a)
    g.gain.setTargetAtTime(0, t + Math.max(a, dur * 0.6), Math.max(0.01, dur * 0.18))
    g.connect(this.dry!)
    if (verb) {
      const s = this.ctx!.createGain()
      s.gain.value = verb
      g.connect(s).connect(this.send!)
    }
    return g
  }

  private osc(
    type: OscillatorType,
    f: number,
    t: number,
    stop: number,
    dest: AudioNode,
    detune = 0
  ): void {
    const o = this.ctx!.createOscillator()
    o.type = type
    o.frequency.value = f
    o.detune.value = detune
    o.connect(dest)
    o.start(t)
    o.stop(stop)
  }

  private lp(freq: number, dest: AudioNode, q = 0.7): BiquadFilterNode {
    const f = this.ctx!.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = freq
    f.Q.value = q
    f.connect(dest)
    return f
  }

  /** Piano eléctrico: fundamental + armónico que se apaga rápido (campanilla). */
  epiano(f: number, t: number, dur: number, g: number): void {
    const body = this.env(t, 0.006, dur, g, 0.4)
    const filt = this.lp(2600, body)
    this.osc('sine', f, t, t + dur + 1, filt)
    this.osc('triangle', f, t, t + dur + 1, filt, 4)
    const bell = this.env(t, 0.003, 0.35, g * 0.35, 0.3)
    this.osc('sine', f * 4, t, t + 0.6, bell)
  }

  /** Cuerdas/pad: sierras desafinadas con ataque lento. */
  strings(f: number, t: number, dur: number, g: number, cutoff = 1700): void {
    const e = this.env(t, Math.min(0.7, dur * 0.3), dur, g, 0.8)
    const filt = this.lp(cutoff, e)
    for (const d of [-11, 0, 9]) this.osc('sawtooth', f, t, t + dur + 1.5, filt, d)
  }

  /** Nota corta (arpegio / ostinato). */
  pluck(f: number, t: number, g: number, cutoff: number): void {
    const e = this.env(t, 0.004, 0.32, g, 0.6)
    const filt = this.lp(cutoff, e, 2)
    filt.frequency.setValueAtTime(cutoff, t)
    filt.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff / 5), t + 0.25)
    this.osc('sawtooth', f, t, t + 0.6, filt)
    this.osc('triangle', f / 2, t, t + 0.6, filt)
  }

  /** Metal: sierras con filtro que se abre poco a poco. */
  brass(f: number, t: number, dur: number, g: number): void {
    const e = this.env(t, 0.18, dur, g, 0.7)
    const filt = this.lp(500, e, 1.2)
    filt.frequency.setValueAtTime(500, t)
    filt.frequency.linearRampToValueAtTime(2200, t + 0.4)
    this.osc('sawtooth', f, t, t + dur + 1, filt, -6)
    this.osc('sawtooth', f, t, t + dur + 1, filt, 6)
  }

  bass(f: number, t: number, dur: number, g: number): void {
    const e = this.env(t, 0.005, dur, g, 0)
    const filt = this.lp(900, e, 4)
    filt.frequency.setValueAtTime(1400, t)
    filt.frequency.exponentialRampToValueAtTime(260, t + dur)
    this.osc('sawtooth', f, t, t + dur + 0.3, filt)
    this.osc('square', f / 2, t, t + dur + 0.3, filt)
  }

  sub(f: number, t: number, dur: number, g: number): void {
    this.osc('sine', f, t, t + dur + 0.5, this.env(t, 0.01, dur, g, 0))
  }

  kick(t: number, g: number, soft: boolean): void {
    const e = this.env(t, 0.002, soft ? 0.28 : 0.4, g, 0)
    const o = this.ctx!.createOscillator()
    o.frequency.setValueAtTime(soft ? 110 : 150, t)
    o.frequency.exponentialRampToValueAtTime(42, t + 0.15)
    o.connect(soft ? this.lp(600, e) : e)
    o.start(t)
    o.stop(t + 0.5)
  }

  timpani(f: number, t: number, g: number): void {
    const e = this.env(t, 0.004, 1.1, g, 0.6)
    const o = this.ctx!.createOscillator()
    o.frequency.setValueAtTime(f * 1.5, t)
    o.frequency.exponentialRampToValueAtTime(f, t + 0.08)
    o.connect(this.lp(400, e))
    o.start(t)
    o.stop(t + 1.4)
    this.noise(t, 0.12, g * 0.3, 'lowpass', 500, 0.3)
  }

  snare(t: number, g: number, soft: boolean): void {
    this.noise(t, soft ? 0.14 : 0.22, g, 'bandpass', soft ? 1400 : 2200, soft ? 0.4 : 0.9)
    this.osc('triangle', 190, t, t + 0.1, this.env(t, 0.002, 0.08, g * 0.5, 0.3))
  }

  hat(t: number, g: number, open = false): void {
    this.noise(t, open ? 0.25 : 0.045, g, 'highpass', 7500, 0.2)
  }

  /** Platillo que crece (para las transiciones del final). */
  swell(t: number, dur: number): void {
    const c = this.ctx!
    const len = Math.floor(c.sampleRate * dur)
    const buf = c.createBuffer(1, len, c.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    const src = c.createBufferSource()
    src.buffer = buf
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.06, t + dur)
    g.gain.linearRampToValueAtTime(0, t + dur + 0.05)
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 5000
    src.connect(hp).connect(g).connect(this.send!)
    src.start(t)
  }

  private noise(
    t: number,
    dur: number,
    g: number,
    type: BiquadFilterType,
    freq: number,
    verb: number
  ): void {
    const c = this.ctx!
    const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const src = c.createBufferSource()
    src.buffer = buf
    const f = c.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    src.connect(f).connect(this.env(t, 0.001, dur, g, verb))
    src.start(t)
  }

  /** Ruido de vinilo continuo (solo lo-fi). */
  private crackle(on: boolean): void {
    if (!this.ctx) return
    if (!on) {
      this.crackleSrc?.stop()
      this.crackleSrc = null
      return
    }
    if (this.crackleSrc) return
    const c = this.ctx
    const len = c.sampleRate * 4
    const buf = c.createBuffer(1, len, c.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++)
      d[i] =
        (Math.random() * 2 - 1) * 0.02 + (Math.random() < 0.0004 ? (Math.random() - 0.5) * 0.6 : 0)
    const src = c.createBufferSource()
    src.buffer = buf
    src.loop = true
    const g = c.createGain()
    g.gain.value = 0.25
    src.connect(this.lp(4000, g))
    g.connect(this.dry!)
    src.start()
    this.crackleSrc = src
  }
}

// ───────────────────────── control ─────────────────────────

const engine = new Engine()
let wanted: MusicMood = 'off'
let preview: MusicStyle | null = null
/** suena Spotify / YouTube Music */
let external = false

function update(): void {
  const s = settings()
  try {
    if (preview) return engine.apply('select', preview, Math.max(0.15, s.musicVolume))
    const quiet = external && s.pauseOwnMusic && !!s.musicLink
    engine.apply(s.musicOn && !quiet ? wanted : 'off', s.musicStyle, s.musicVolume)
  } catch {
    /* sin audio */
  }
}

useSettings.subscribe(update)

/** Ambiente que pide el cliente (cola, selección…). */
export function setMusicMood(mood: MusicMood): void {
  if (mood === wanted) return
  wanted = mood
  update()
}

/** Escuchar un estilo desde Ajustes (null para dejar de escucharlo). */
export function previewMusic(style: MusicStyle | null): void {
  preview = style
  update()
}

/** Avisa de si está sonando la música vinculada (para callar la del cliente). */
export function setExternalPlaying(playing: boolean): void {
  if (playing === external) return
  external = playing
  update()
}

/** Baja la música mientras suena un aviso importante (p. ej. «te toca»). */
export function duckMusic(ms = 1800): void {
  try {
    engine.duck(ms)
  } catch {
    /* sin audio */
  }
}
