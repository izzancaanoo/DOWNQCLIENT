import { useEffect, useState } from 'react'
import type { ChampSelectTimer } from '@shared/types'
import { phaseDeadline } from '@shared/timer'

/** Milisegundos restantes de la fase actual, actualizados ~10 veces por segundo. */
export function useCountdown(
  timer: ChampSelectTimer | undefined,
  receivedAt: number
): { left: number; total: number } {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(id)
  }, [])
  if (!timer || timer.isInfinite) return { left: 0, total: 0 }
  return {
    left: Math.max(0, phaseDeadline(timer, receivedAt) - now),
    total: timer.totalTimeInPhase
  }
}
