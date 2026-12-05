export interface QueueCard {
  id: number
  title: string
  subtitle: string
  description: string
  /** campeón cuyo splash ilustra la tarjeta */
  art: number
  tag?: string
}

/** No es una cola: la Herramienta de práctica es una personalizada con modo PRACTICETOOL. */
export const PRACTICE_TOOL = -2

export const QUEUE_CARDS: QueueCard[] = [
  {
    id: 420,
    title: 'Solo/Dúo',
    subtitle: 'Clasificatoria',
    description: 'La escalera del DownQChallenge. Juega solo o con un compañero.',
    art: 157,
    tag: 'Torneo'
  },
  {
    id: 440,
    title: 'Flexible',
    subtitle: 'Clasificatoria',
    description: 'Clasificatoria con tu grupo de 1, 2, 3 o 5 jugadores.',
    art: 64
  },
  {
    id: 400,
    title: 'Normal',
    subtitle: 'Reclutamiento',
    description: 'Selección con baneos y posiciones, sin LP en juego.',
    art: 103
  },
  {
    id: 450,
    title: 'ARAM',
    subtitle: 'Abismo de los Lamentos',
    description: 'Todos al medio. Una sola calle, peleas sin parar.',
    art: 99
  },
  {
    id: PRACTICE_TOOL,
    title: 'Práctica',
    subtitle: 'Herramienta de práctica',
    description: 'Entrena combos, objetos y tiempos tú solo, sin presión.',
    art: 84
  }
]

export function queueName(id?: number | null): string {
  switch (id) {
    case 420:
      return 'Clasificatoria Solo/Dúo'
    case 440:
      return 'Clasificatoria Flexible'
    case 400:
      return 'Normal (reclutamiento)'
    case 430:
      return 'Normal (a ciegas)'
    case 490:
      return 'Partida rápida'
    case 450:
      return 'ARAM'
    case 0:
    case -1:
      return 'Personalizada'
    default:
      return 'Partida'
  }
}

export function timeAgo(ms: number): string {
  const diff = Math.max(0, Date.now() - ms)
  const m = Math.floor(diff / 60_000)
  if (m < 1) return 'ahora'
  if (m < 60) return `hace ${m} min`
  const h = Math.floor(m / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.floor(h / 24)
  return d === 1 ? 'ayer' : `hace ${d} días`
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
