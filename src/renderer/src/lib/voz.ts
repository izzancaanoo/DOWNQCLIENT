/**
 * Efectos de voz de SERF SHELLS. Port fiel de js/voz.js de la web del torneo, para que el
 * audio que se envía suene igual que si se grabara desde la web.
 */

type Samples = Float32Array

// ───────────── cambiar el tono sin cambiar la duración (WSOLA) ─────────────

function stretch(x: Samples, factor: number, rate: number): Samples {
  const hop = Math.round(rate * 0.02)
  const size = hop * 2
  const range = Math.round(rate * 0.012)
  const out = new Float32Array(Math.ceil(x.length * factor) + size)
  let prev = 0
  for (let o = 0; o + size <= out.length; o += hop) {
    const target = Math.round(o / factor)
    let pos = target
    if (o) {
      let best = -Infinity
      for (let d = -range; d <= range; d += 4) {
        let sum = 0
        let energy = 1e-6
        for (let i = 0; i < hop; i += 4) {
          const v = x[target + d + i] || 0
          sum += v * (x[prev + hop + i] || 0)
          energy += v * v
        }
        const score = sum / Math.sqrt(energy)
        if (score > best) {
          best = score
          pos = target + d
        }
      }
    }
    for (let n = 0; n < size; n++)
      out[o + n] += (x[pos + n] || 0) * (0.5 - 0.5 * Math.cos((Math.PI * n) / hop))
    prev = pos
  }
  return out
}

function pitch(x: Samples, factor: number, rate: number): Samples {
  const long = stretch(x, factor, rate)
  const out = new Float32Array(x.length)
  for (let i = 0; i < out.length; i++) {
    const p = i * factor
    const k = Math.floor(p)
    const f = p - k
    out[i] = (long[k] || 0) * (1 - f) + (long[k + 1] || 0) * f
  }
  return out
}

// ───────────── piezas ─────────────

type Ctx = OfflineAudioContext

function filter(ctx: Ctx, type: BiquadFilterType, freq: number, q?: number): BiquadFilterNode {
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  if (q) f.Q.value = q
  return f
}
function gain(ctx: Ctx, value: number): GainNode {
  const g = ctx.createGain()
  g.gain.value = value
  return g
}
function wobble(
  ctx: Ctx,
  freq: number,
  depth: number,
  param: AudioParam,
  type: OscillatorType = 'sine'
): void {
  const o = ctx.createOscillator()
  const g = gain(ctx, depth)
  o.type = type
  o.frequency.value = freq
  o.connect(g)
  g.connect(param)
  o.start()
}
function ring(ctx: Ctx, freq: number, type?: OscillatorType): GainNode {
  const g = gain(ctx, 0)
  wobble(ctx, freq, 1, g.gain, type)
  return g
}
function vibrato(ctx: Ctx, freq: number, depth: number): DelayNode {
  const d = ctx.createDelay(0.1)
  d.delayTime.value = 0.02
  wobble(ctx, freq, depth, d.delayTime)
  return d
}
function echo(
  ctx: Ctx,
  input: AudioNode,
  output: AudioNode,
  time: number,
  feedback: number,
  wet: number
): void {
  const d = ctx.createDelay(1)
  const fb = gain(ctx, feedback)
  const soft = filter(ctx, 'lowpass', 2600)
  const w = gain(ctx, wet)
  d.delayTime.value = time
  input.connect(d)
  d.connect(soft)
  soft.connect(fb)
  fb.connect(d)
  soft.connect(w)
  w.connect(output)
}
function chain(...nodes: AudioNode[]): void {
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1])
}

// ───────────── efectos ─────────────

interface Effect {
  id: string
  nombre: string
  emoji: string
  /** segundos de más (para los ecos) */
  cola?: number
  antes?: (x: Samples, rate: number) => Samples
  conecta?: (ctx: Ctx, src: AudioNode, out: AudioNode) => void
}

const EFFECTS: Effect[] = [
  { id: 'normal', nombre: 'Normal', emoji: '🎙️' },
  { id: 'ardilla', nombre: 'Ardilla', emoji: '🐿️', antes: (x, r) => pitch(x, 1.7, r) },
  { id: 'gigante', nombre: 'Gigante', emoji: '🗿', antes: (x, r) => pitch(x, 0.62, r) },
  {
    id: 'robot',
    nombre: 'Robot',
    emoji: '🤖',
    conecta: (ctx, src, out) => {
      const mix = gain(ctx, 1)
      chain(src, ring(ctx, 55, 'square'), mix, filter(ctx, 'highpass', 180), out)
      chain(src, gain(ctx, 0.25), mix)
      echo(ctx, mix, out, 0.012, 0.6, 0.5)
    }
  },
  {
    id: 'alien',
    nombre: 'Alien',
    emoji: '👽',
    antes: (x, r) => pitch(x, 1.3, r),
    conecta: (ctx, src, out) => {
      const v = vibrato(ctx, 7, 0.004)
      chain(src, v, ring(ctx, 130), out)
      chain(v, gain(ctx, 0.5), out)
    }
  },
  {
    id: 'fantasma',
    nombre: 'Fantasma',
    emoji: '👻',
    cola: 1.2,
    antes: (x, r) => pitch(x, 1.15, r),
    conecta: (ctx, src, out) => {
      const t = gain(ctx, 0.65)
      wobble(ctx, 5, 0.35, t.gain)
      chain(src, vibrato(ctx, 4.5, 0.005), filter(ctx, 'highpass', 300), t, out)
      echo(ctx, t, out, 0.17, 0.55, 0.6)
      echo(ctx, t, out, 0.27, 0.5, 0.5)
    }
  },
  {
    id: 'megafono',
    nombre: 'Megáfono',
    emoji: '📢',
    conecta: (ctx, src, out) => {
      const dist = ctx.createWaveShaper()
      const curve = new Float32Array(1024)
      for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 511.5 - 1) * 12)
      dist.curve = curve
      chain(
        src,
        filter(ctx, 'highpass', 600, 1.2),
        gain(ctx, 2),
        dist,
        filter(ctx, 'lowpass', 3000, 1.5),
        filter(ctx, 'highpass', 500),
        out
      )
    }
  },
  {
    id: 'cueva',
    nombre: 'Cueva',
    emoji: '🦇',
    cola: 1.8,
    conecta: (ctx, src, out) => {
      chain(src, gain(ctx, 0.7), out)
      echo(ctx, src, out, 0.31, 0.6, 1)
      echo(ctx, src, out, 0.19, 0.55, 0.8)
      echo(ctx, src, out, 0.07, 0.5, 0.5)
    }
  },
  {
    id: 'agua',
    nombre: 'Bajo el agua',
    emoji: '🫧',
    conecta: (ctx, src, out) => {
      const f = filter(ctx, 'lowpass', 650, 6)
      wobble(ctx, 2.3, 280, f.frequency)
      chain(src, vibrato(ctx, 3, 0.006), f, out)
    }
  },
  { id: 'reves', nombre: 'Al revés', emoji: '🔄', antes: (x) => Float32Array.from(x).reverse() }
]

export const VOICE_EFFECTS = EFFECTS.map(({ id, nombre, emoji }) => ({ id, nombre, emoji }))

function level(x: Samples): { rms: number; peak: number } {
  let sum = 0
  let peak = 0
  for (let i = 0; i < x.length; i++) {
    sum += x[i] * x[i]
    peak = Math.max(peak, Math.abs(x[i]))
  }
  return { rms: Math.sqrt(sum / Math.max(1, x.length)), peak }
}

function limit(v: number): number {
  const a = Math.abs(v)
  const knee = 0.6
  const top = 0.97
  return a <= knee ? v : Math.sign(v) * (knee + (top - knee) * Math.tanh((a - knee) / (top - knee)))
}

function finish(x: Samples, original: Samples, rate: number): Samples {
  const a = level(original)
  const b = level(x)
  if (a.rms > 1e-3 && !(b.rms > a.rms * 0.01)) throw new Error('El efecto ha salido mudo')
  const g = b.rms > 1e-5 ? (a.rms / b.rms) * Math.sqrt(original.length / x.length) : 1
  const fade = Math.min(x.length, Math.round(rate * 0.02))
  for (let i = 0; i < x.length; i++) x[i] = limit(x[i] * g) * Math.min(1, (x.length - 1 - i) / fade)
  return x
}

/** Aplica un efecto a la voz (mono) y devuelve las muestras finales. */
export async function applyEffect(
  voice: Samples,
  rate: number,
  id: string,
  maxSeconds: number
): Promise<Samples> {
  const fx = EFFECTS.find((e) => e.id === id) ?? EFFECTS[0]
  if (!fx.antes && !fx.conecta) return voice
  await new Promise((r) => setTimeout(r, 30))
  let x = fx.antes ? fx.antes(voice, rate) : voice
  if (fx.conecta) {
    const total = Math.min(
      voice.length + Math.round((fx.cola ?? 0) * rate),
      Math.floor(maxSeconds * rate)
    )
    const ctx = new OfflineAudioContext(1, total, rate)
    const src = ctx.createBufferSource()
    const buffer = ctx.createBuffer(1, x.length, rate)
    buffer.getChannelData(0).set(x)
    src.buffer = buffer
    fx.conecta(ctx, src, ctx.destination)
    src.start()
    x = (await ctx.startRendering()).getChannelData(0)
  }
  return finish(x, voice, rate)
}

// ───────────── grabación → muestras → WAV ─────────────

/** Pasa la grabación (cualquier formato) a muestras mono a la frecuencia pedida. */
export async function toSamples(blob: Blob, rate: number, seconds: number): Promise<Samples> {
  const ctx = new AudioContext()
  let audio: AudioBuffer
  try {
    audio = await ctx.decodeAudioData(await blob.arrayBuffer())
  } finally {
    void ctx.close()
  }
  const off = new OfflineAudioContext(
    1,
    Math.max(1, Math.floor(Math.min(audio.duration, seconds) * rate)),
    rate
  )
  const src = off.createBufferSource()
  src.buffer = audio
  src.connect(off.destination)
  src.start()
  return (await off.startRendering()).getChannelData(0)
}

export function toWav(pcm: Samples, rate: number): Blob {
  const v = new DataView(new ArrayBuffer(44 + pcm.length * 2))
  const str = (o: number, s: string): void => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i))
  }
  str(0, 'RIFF')
  v.setUint32(4, 36 + pcm.length * 2, true)
  str(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, pcm.length * 2, true)
  for (let i = 0; i < pcm.length; i++)
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true)
  return new Blob([v], { type: 'audio/wav' })
}

export function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1])
    r.onerror = reject
    r.readAsDataURL(blob)
  })
}

/** Forma de onda resumida (0..1) para dibujarla. */
export function waveform(x: Samples, bars: number): number[] {
  const step = Math.max(1, Math.floor(x.length / bars))
  const out: number[] = []
  for (let b = 0; b < bars; b++) {
    let peak = 0
    for (let i = b * step; i < Math.min(x.length, (b + 1) * step); i += 8)
      peak = Math.max(peak, Math.abs(x[i]))
    out.push(peak)
  }
  const max = Math.max(0.05, ...out)
  return out.map((v) => v / max)
}

export const newAttemptId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('')
