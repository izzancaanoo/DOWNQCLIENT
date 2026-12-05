import { AnimatePresence, motion } from 'framer-motion'
import { api, champIcon } from '@renderer/lib/lcu'
import { useRemote } from '@renderer/stores/remote'
import { useGameData } from '@renderer/stores/gameData'
import { toastError } from '@renderer/stores/toast'
import { Button } from '@renderer/components/ui/Button'

const time = (at: number): string =>
  new Date(at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })

/** Panel del servidor de pick a distancia. */
export function RemotePick(): React.JSX.Element {
  const info = useRemote((s) => s.info)
  const championById = useGameData((s) => s.championById)
  if (!info) return <div />

  const toggle = (): void => {
    void (info.running ? api.remote.stop() : api.remote.start()).catch(toastError)
  }

  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col gap-6 overflow-y-auto px-10 py-10">
      <div>
        <div className="ui-label text-arc">Capitanes y organización</div>
        <h1 className="font-display text-4xl font-bold tracking-wide text-gold-gradient">
          Pick a distancia
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Abre un servidor en tu red local para que el capitán o el organizador elija y fije tu
          campeón desde el móvil o cualquier navegador. Solo quien tenga el PIN puede conectarse.
        </p>
      </div>

      <div className="grid grid-cols-[1.2fr_1fr] gap-6">
        <div className="glass rounded-dq flex flex-col gap-5 p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="ui-label text-muted">Estado</div>
              <div
                className={`font-ui text-lg font-semibold ${info.running ? 'text-win' : 'text-muted'}`}
              >
                {info.running ? 'Servidor activo' : 'Servidor detenido'}
              </div>
            </div>
            <Button variant={info.running ? 'ghost' : 'gold'} onClick={toggle}>
              {info.running ? 'Detener' : 'Activar'}
            </Button>
          </div>

          {info.error && <p className="text-sm text-loss">{info.error}</p>}

          <AnimatePresence>
            {info.running && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="flex flex-col gap-5 overflow-hidden"
              >
                <div>
                  <div className="ui-label text-muted">PIN</div>
                  <div className="flex items-center gap-4">
                    <div className="font-display text-5xl font-bold tracking-[0.3em] text-gold-gradient select-text">
                      {info.pin}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void api.remote.regeneratePin()}
                    >
                      Nuevo PIN
                    </Button>
                  </div>
                </div>
                <div>
                  <div className="ui-label text-muted">Abre en el móvil (misma red Wi-Fi)</div>
                  <div className="mt-2 flex flex-col gap-1.5">
                    {info.urls.length ? (
                      info.urls.map((u) => (
                        <code
                          key={u}
                          className="select-text rounded-lg border border-line-soft bg-ink px-3 py-2 font-ui text-arc"
                        >
                          {u}
                        </code>
                      ))
                    ) : (
                      <span className="text-sm text-muted">No se detectó ninguna red local.</span>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    Si Windows pregunta por el firewall, permite el acceso en redes privadas.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="flex flex-col gap-6">
          <div className="glass rounded-dq p-6">
            <div className="ui-label text-muted">Conectados ({info.clients.length})</div>
            <ul className="mt-3 flex flex-col gap-2">
              <AnimatePresence initial={false}>
                {info.clients.map((c) => (
                  <motion.li
                    key={c.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2 text-sm"
                  >
                    <span className="font-ui font-semibold">{c.name}</span>
                    <span className="text-xs text-muted">{c.address}</span>
                  </motion.li>
                ))}
              </AnimatePresence>
              {!info.clients.length && <li className="text-sm text-muted">Nadie conectado.</li>}
            </ul>
          </div>

          <div className="glass rounded-dq p-6">
            <div className="ui-label text-muted">Actividad</div>
            <ul className="mt-3 flex flex-col gap-2">
              {info.activity.map((a, i) => (
                <li key={i} className="flex items-center gap-3 text-sm">
                  <img src={champIcon(a.championId)} className="h-7 w-7 rounded-md" alt="" />
                  <span className="flex-1">
                    <b className="font-ui">{a.client}</b>{' '}
                    {a.ok ? (a.kind === 'lock' ? 'fijó' : 'eligió') : 'falló con'}{' '}
                    {championById.get(a.championId)?.name ?? `#${a.championId}`}
                    {a.error && <span className="text-loss"> · {a.error}</span>}
                  </span>
                  <span className="text-xs text-muted">{time(a.at)}</span>
                </li>
              ))}
              {!info.activity.length && (
                <li className="text-sm text-muted">Sin actividad todavía.</li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
