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
  /** PRZPOINTS del premio de la BORRUT SHELL */
  premio: number
  /** primeras partidas del torneo: la victoria da `victoriaPlacement` y la derrota no quita */
  placements: number
  victoriaPlacement: number
}

const DEFAULTS: DdqPointsConfig = {
  victoria: 30,
  derrota: -10,
  porDivision: 100,
  derrotasParaBajar: 3,
  alBajar: 70,
  premio: 100,
  placements: 5,
  victoriaPlacement: 70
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

/**
 * Letras del historial: V victoria, D derrota; con AEGIS, G victoria doble y P derrota que no quita;
 * B, el premio de la BORRUT SHELL, y (-50), (+30)… PRZPOINTS de golpe. B y los (n) no son partidas.
 */
const clean = (hist: string): string[] =>
  String(hist || '')
    .toUpperCase()
    .match(/\([+-]?\d+\)|[VDGPB]/g) ?? []
const isWin = (r: string): boolean => r === 'V' || r === 'G'
const isGame = (r: string): boolean => isWin(r) || r === 'D' || r === 'P'

interface State {
  step: number
  pts: number
  streak: number
  games: number
}

function climb(st: State, cfg: DdqPointsConfig): void {
  while (st.step < TOP && st.pts >= cfg.porDivision) {
    st.pts -= cfg.porDivision
    st.step++
  }
}

function apply(st: State, r: string, cfg: DdqPointsConfig): void {
  if (isGame(r) && st.games++ < cfg.placements) {
    if (isWin(r)) {
      st.pts += cfg.victoriaPlacement * (r === 'G' ? 2 : 1)
      climb(st, cfg)
    }
    return
  }
  if (r.startsWith('(')) {
    st.pts += parseInt(r.slice(1), 10)
    climb(st, cfg)
    // Por debajo de 0 baja de división (en Hierro IV se queda en 0).
    while (st.pts < 0) {
      if (st.step > 0) {
        st.step--
        st.pts += cfg.porDivision
      } else st.pts = 0
    }
    return
  }
  if (isWin(r) || r === 'B') {
    if (r !== 'B') st.streak = 0
    st.pts += r === 'B' ? cfg.premio : cfg.victoria * (r === 'G' ? 2 : 1)
    climb(st, cfg)
  } else if (r === 'D') {
    st.streak++
    if (st.pts > 0) st.pts = Math.max(0, st.pts + cfg.derrota)
    else if (st.streak >= cfg.derrotasParaBajar && st.step > 0) {
      st.step--
      st.pts = cfg.alBajar
    }
  }
}

/** Reproduce el historial ("VVDVD…") partida a partida desde Hierro IV con 0 PRZPOINTS. */
export function ddqSimulate(hist: string, c?: Partial<DdqPointsConfig>): DdqStanding {
  const cfg = ddqConfig(c)
  const seq = clean(hist)
  const st: State = { step: 0, pts: 0, streak: 0, games: 0 }
  let v = 0
  let d = 0
  let peak = 0
  for (const r of seq) {
    if (isWin(r)) v++
    else if (isGame(r)) d++
    apply(st, r, cfg)
    if (st.step > peak) peak = st.step
  }
  return {
    step: st.step,
    tier: STEPS[st.step].tier,
    division: STEPS[st.step].division,
    pts: st.pts,
    v,
    d,
    streak: st.streak,
    peak,
    enRiesgo: st.step > 0 && st.pts === 0 && st.streak === cfg.derrotasParaBajar - 1,
    ultimas: seq.filter(isGame).slice(-5).join('').replace(/G/g, 'V').replace(/P/g, 'D')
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
