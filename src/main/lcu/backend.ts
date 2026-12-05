import { EventEmitter } from 'node:events'
import type { HttpMethod, LcuEvent, LcuResponse, LcuStatus } from '../../shared/types'
import type { RawResponse } from './http'

/**
 * Un backend de la LCU: el real (cliente de LoL) o el simulado (modo demo).
 * Emite `status` (LcuStatus) y `event` (LcuEvent).
 */
export interface LcuBackend extends EventEmitter {
  readonly kind: 'real' | 'mock'
  start(): void
  stop(): void
  getStatus(): LcuStatus
  request<T = unknown>(method: HttpMethod, path: string, body?: unknown): Promise<LcuResponse<T>>
  raw(path: string): Promise<RawResponse>
}

export interface LcuBackendEvents {
  status: [LcuStatus]
  event: [LcuEvent]
}
