import { EventEmitter } from 'node:events'
import type {
  ChampSelectAction,
  ChampSelectIntent,
  ChampSelectSession,
  LcuEvent
} from '../shared/types'
import type { LcuService } from './lcu/service'
import { log } from './log'

const SESSION_URI = '/lol-champ-select/v1/session'

/** Acción del jugador local que se puede ejecutar ahora mismo (o declarar en planificación). */
export function findMyAction(session: ChampSelectSession): ChampSelectAction | null {
  const mine = session.actions
    .flat()
    .filter((a) => a.actorCellId === session.localPlayerCellId && !a.completed)
  const active = mine.find((a) => a.isInProgress)
  if (active) return active
  if (session.timer.phase === 'PLANNING') return mine.find((a) => a.type === 'pick') ?? null
  return null
}

/**
 * Sigue la sesión de selección de campeones en el proceso main y ejecuta
 * acciones (previsualizar / fijar) en nombre del jugador local.
 * Lo usan el renderer (vía IPC) y el servidor de pick a distancia.
 *
 * Eventos: `session` (ChampSelectSession | null).
 */
export class ChampSelectService extends EventEmitter {
  session: ChampSelectSession | null = null

  constructor(private readonly lcu: LcuService) {
    super()
    lcu.on('event', (e: LcuEvent) => {
      if (e.uri !== SESSION_URI) return
      this.set(e.eventType === 'Delete' ? null : (e.data as ChampSelectSession))
    })
    lcu.on('status', () => void this.refresh())
  }

  async refresh(): Promise<void> {
    if (!this.lcu.connected) return this.set(null)
    const res = await this.lcu.request<ChampSelectSession>('GET', SESSION_URI)
    this.set(res.ok ? res.data : null)
  }

  async act(intent: ChampSelectIntent, championId: number): Promise<void> {
    if (!this.session) await this.refresh()
    const session = this.session
    if (!session) throw new Error('No estás en selección de campeones')
    const action = findMyAction(session)
    if (!action) throw new Error('No es tu turno')
    if (intent === 'lock' && !action.isInProgress) throw new Error('Todavía no puedes fijar')

    const base = `${SESSION_URI}/actions/${action.id}`
    const what = `${intent} ${action.type} acción=${action.id} campeón=${championId} fase=${session.timer.phase}`
    const hover = await this.lcu.request('PATCH', base, { championId })
    if (!hover.ok) {
      log('selección', what, 'PATCH', hover.status, JSON.stringify(hover.data).slice(0, 300))
      throw new Error(errorMessage(hover.data, 'No se pudo seleccionar el campeón'))
    }

    if (intent === 'lock') {
      let done = await this.lcu.request('POST', `${base}/complete`)
      if (!done.ok) {
        log('selección', what, 'POST complete', done.status, JSON.stringify(done.data).slice(0, 300))
        // Otra forma que acepta el cliente: marcar la acción como completada.
        done = await this.lcu.request('PATCH', base, { championId, completed: true })
        if (!done.ok)
          log('selección', what, 'PATCH completed', done.status, JSON.stringify(done.data).slice(0, 300))
      }
      if (!done.ok) throw new Error(errorMessage(done.data, 'No se pudo fijar el campeón'))
    }
  }

  private lastLog = ''

  private set(session: ChampSelectSession | null): void {
    this.session = session
    if (session && !this.lcu.status.mock) {
      // Diagnóstico: fase y acciones propias cada vez que cambian.
      const mine = session.actions
        .flat()
        .filter((a) => a.actorCellId === session.localPlayerCellId)
        .map((a) => `${a.type}#${a.id}${a.isInProgress ? '*' : ''}${a.completed ? '✓' : ''}:${a.championId}`)
      const line = `fase=${session.timer?.phase} celda=${session.localPlayerCellId} mías=[${mine.join(' ')}] grupos=${session.actions.length}`
      if (line !== this.lastLog) {
        this.lastLog = line
        log('selección', line)
      }
    }
    this.emit('session', session)
  }
}

function errorMessage(data: unknown, fallback: string): string {
  if (data && typeof data === 'object' && 'message' in data && typeof data.message === 'string') {
    return data.message
  }
  return fallback
}
