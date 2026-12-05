/**
 * Reglas de PRZPOINTS del DownQChallenge. Copia fiel de js/rules.js de la web del torneo
 * para que el ranking del cliente salga idéntico al de la web.
 */

export const DDQ_TIERS = [
  'Hierro',
  'Bronce',
  'Plata',
  'Oro',
  'Platino',
  'Esmeralda',
  'Diamante',
  'Maestro',
  'Gran Maestro',
  'Aspirante'
]
const APEX = DDQ_TIERS.indexOf('Maestro')

export interface DdqPointsConfig {
  victoria: number
  derrota: number
  porDivision: number
  derrotasParaBajar: number
  alBajar: number
}

const DEFAULTS: DdqPointsConfig = {
  victoria: 30,
  derrota: -10,
  porDivision: 100,
  derrotasParaBajar: 3,
  alBajar: 70
}

const STEPS: { tier: string; division: string | null }[] = []
DDQ_TIERS.forEach((tier, i) => {
  if (i < APEX) for (const division of ['IV', 'III', 'II', 'I']) STEPS.push({ tier, division })
  else STEPS.push({ tier, division: null })
})
const TOP = STEPS.length - 1

export function ddqConfig(c?: Partial<DdqPointsConfig>): DdqPointsConfig {
  const out = { ...DEFAULTS }
  for (const k of Object.keys(DEFAULTS) as (keyof DdqPointsConfig)[]) {
    if (c && typeof c[k] === 'number') out[k] = c[k] as number
  }
  return out
}

export interface DdqStanding {
  step: number
  tier: string
  division: string | null
  pts: number
  v: number
  d: number
  streak: number
  peak: number
  enRiesgo: boolean
  ultimas: string
}

/** Reproduce el historial ("VVDVD…") partida a partida desde Hierro IV con 0 PRZPOINTS. */
export function ddqSimulate(hist: string, c?: Partial<DdqPointsConfig>): DdqStanding {
  const cfg = ddqConfig(c)
  const seq = String(hist || '')
    .toUpperCase()
    .replace(/[^VD]/g, '')
  let step = 0
  let pts = 0
  let streak = 0
  let v = 0
  let d = 0
  let peak = 0
  for (const r of seq) {
    if (r === 'V') {
      v++
      streak = 0
      pts += cfg.victoria
      while (step < TOP && pts >= cfg.porDivision) {
        pts -= cfg.porDivision
        step++
      }
    } else {
      d++
      streak++
      if (pts > 0) pts = Math.max(0, pts + cfg.derrota)
      else if (streak >= cfg.derrotasParaBajar && step > 0) {
        step--
        pts = cfg.alBajar
      }
    }
    if (step > peak) peak = step
  }
  return {
    step,
    tier: STEPS[step].tier,
    division: STEPS[step].division,
    pts,
    v,
    d,
    streak,
    peak,
    enRiesgo: step > 0 && pts === 0 && streak === cfg.derrotasParaBajar - 1,
    ultimas: seq.slice(-5)
  }
}

export const ddqGames = (t: { v: number; d: number }): number => t.v + t.d
export const ddqWinrate = (t: { v: number; d: number }): number =>
  ddqGames(t) ? t.v / ddqGames(t) : 0

/** Orden del ranking: rango y PRZPOINTS; empate → % victorias; luego menos partidas. */
export function ddqCompare(
  c?: Partial<DdqPointsConfig>
): (a: DdqStanding, b: DdqStanding) => number {
  const cfg = ddqConfig(c)
  return (a, b) =>
    b.step * cfg.porDivision + b.pts - (a.step * cfg.porDivision + a.pts) ||
    ddqWinrate(b) - ddqWinrate(a) ||
    ddqGames(a) - ddqGames(b)
}

/** Nombre del rango del torneo → clave de color de los emblemas del cliente. */
export const DDQ_TIER_KEY: Record<string, string> = {
  Hierro: 'IRON',
  Bronce: 'BRONZE',
  Plata: 'SILVER',
  Oro: 'GOLD',
  Platino: 'PLATINUM',
  Esmeralda: 'EMERALD',
  Diamante: 'DIAMOND',
  Maestro: 'MASTER',
  'Gran Maestro': 'GRANDMASTER',
  Aspirante: 'CHALLENGER'
}
