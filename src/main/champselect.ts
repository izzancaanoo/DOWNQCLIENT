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

/**
 * Acción del jugador local que se puede ejecutar ahora mismo (o declarar en planificación).
 * Con `future`, también tu pick aunque aún no sea tu turno (para preseleccionar).
 */
export function findMyAction(
  session: ChampSelectSession,
  future = false
): ChampSelectAction | null {
  const mine = session.actions
    .flat()
    .filter((a) => a.actorCellId === session.localPlayerCellId && !a.completed)
  // En planificación el cliente de LoL marca el baneo como «en curso», pero lo único que se
  // puede hacer es declarar el pick.
  if (session.timer.phase === 'PLANNING') return mine.find((a) => a.type === 'pick') ?? null
  const active = mine.find((a) => a.isInProgress)
  if (active) return active
  if (future) return mine.find((a) => a.type === 'pick') ?? null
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
    // Con la sesión que ya tenemos (llega por eventos) para no perder tiempo; si no cuadra, se
    // pide de nuevo por si se perdió algún evento.
    const future = intent !== 'lock'
    if (!this.session || !findMyAction(this.session, future)) await this.refresh().catch(() => {})
    const session = this.session
    if (!session) throw new Error('No estás en selección de campeones')
    const action = findMyAction(session, future)
    if (!action) throw new Error('No es tu turno')
    if (intent === 'lock' && !action.isInProgress) throw new Error('Todavía no puedes fijar')

    const base = `${SESSION_URI}/actions/${action.id}`
    const what = `${intent} ${action.type} acción=${action.id} campeón=${championId} fase=${session.timer.phase}`
    const trace = (step: string, res: { status: number; data: unknown }): void => {
      if (!this.lcu.status.mock)
        log('selección', what, step, res.status, JSON.stringify(res.data ?? null).slice(0, 300))
    }

    const hover = await this.lcu.request('PATCH', base, { championId })
    if (!hover.ok || intent === 'lock') trace('PATCH', hover)
    if (!hover.ok) throw new Error(errorMessage(hover.data, 'No se pudo seleccionar el campeón'))
    if (intent !== 'lock') return

    // Tres formas de confirmar que usan las herramientas para la LCU; tras cada una se comprueba
    // en la sesión que de verdad ha quedado fijado/baneado antes de darlo por bueno.
    const attempts: [string, () => ReturnType<LcuService['request']>][] = [
      ['POST complete', () => this.lcu.request('POST', `${base}/complete`)],
      ['PATCH completed', () => this.lcu.request('PATCH', base, { championId, completed: true })],
      [
        'PATCH completed+type',
        () =>
          this.lcu.request('PATCH', base, {
            actorCellId: action.actorCellId,
            championId,
            completed: true,
            type: action.type,
            id: action.id
          })
      ]
    ]
    let last: { status: number; data: unknown } = hover
    for (const [step, run] of attempts) {
      const res = await run()
      trace(step, res)
      last = res
      if (await this.isCompleted(action.id)) return
    }
    throw new Error(
      errorMessage(
        last.data,
        action.type === 'ban'
          ? 'El cliente de LoL no ha aceptado el baneo'
          : 'El cliente de LoL no ha aceptado el pick'
      )
    )
  }

  /**
   * ¿La acción ya figura como completada? Responde en cuanto llega el evento de la sesión (lo
   * normal, casi al instante) y, si no llega, lo comprueba pidiendo la sesión.
   */
  private async isCompleted(actionId: number): Promise<boolean> {
    const done = (s: ChampSelectSession | null): boolean => {
      const a = s?.actions.flat().find((x) => x.id === actionId)
      return !!s && (!a || a.completed)
    }
    if (done(this.session)) return true
    const viaEvent = new Promise<boolean>((resolve) => {
      const on = (s: ChampSelectSession | null): void => {
        if (!done(s)) return
        this.off('session', on)
        resolve(true)
      }
      this.on('session', on)
      setTimeout(() => {
        this.off('session', on)
        resolve(false)
      }, 1200)
    })
    const viaPoll = (async (): Promise<boolean> => {
      for (const wait of [60, 150, 300, 500]) {
        await new Promise((r) => setTimeout(r, wait))
        const res = await this.lcu.request<ChampSelectSession>('GET', SESSION_URI)
        if (res.ok && done(res.data)) {
          this.set(res.data)
          return true
        }
      }
      return false
    })()
    return Promise.race([
      viaEvent.then((ok) => ok || viaPoll),
      viaPoll.then((ok) => ok || viaEvent)
    ])
  }

  private lastLog = ''

  private set(session: ChampSelectSession | null): void {
    this.session = session
    if (session && !this.lcu.status.mock) {
      // Diagnóstico: fase y acciones propias cada vez que cambian.
      const mine = session.actions
        .flat()
        .filter((a) => a.actorCellId === session.localPlayerCellId)
        .map(
          (a) =>
            `${a.type}#${a.id}${a.isInProgress ? '*' : ''}${a.completed ? '✓' : ''}:${a.championId}`
        )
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
