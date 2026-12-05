import type { ChampSelectTimer } from './types'

/**
 * Momento (epoch ms, reloj local) en que acaba la fase de selección.
 *
 * El cliente de LoL reenvía la sesión con cada cambio, pero `adjustedTimeLeftInPhase` está
 * calculado en `internalNowInEpochMs` (el último cambio del temporizador), no al enviar el
 * evento. Contar desde la llegada del evento hacía que el contador saltara hacia atrás.
 * El cliente corre en la misma máquina, así que su reloj y `Date.now()` coinciden.
 */
export function phaseDeadline(timer: ChampSelectTimer, receivedAt: number): number {
  const base = timer.internalNowInEpochMs
  // Si el dato no es razonable (reloj raro), se usa la hora de llegada como antes.
  const sane = base > 0 && Math.abs(base - receivedAt) < 5 * 60_000
  return (sane ? base : receivedAt) + timer.adjustedTimeLeftInPhase
}
