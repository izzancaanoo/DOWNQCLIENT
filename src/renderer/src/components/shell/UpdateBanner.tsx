import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { UpdateStatus } from '@shared/types'
import { useLcu } from '@renderer/stores/lcu'
import { Button } from '../ui/Button'

const WAIT = 10
/** Fases en las que reiniciar no corta nada importante. */
const SAFE = new Set(['None', 'Lobby'])

/**
 * Actualización automática: se descarga sola y, cuando está lista y no estás en cola ni en
 * partida, la app se reinicia con la versión nueva tras una cuenta atrás.
 */
export function UpdateBanner(): React.JSX.Element {
  const [status, setStatus] = useState<UpdateStatus | null>(null)
  const [left, setLeft] = useState(WAIT)
  const [postponed, setPostponed] = useState(false)
  const phase = useLcu((s) => s.phase)
  const connected = useLcu((s) => s.status.state === 'connected')
  const safe = !connected || SAFE.has(phase)
  const ready = status?.state === 'ready'
  const counting = ready && safe && !postponed

  useEffect(() => {
    void window.downq.update.status().then(setStatus)
    return window.downq.update.onStatus(setStatus)
  }, [])

  useEffect(() => {
    if (!counting) return
    let n = WAIT
    const t = setInterval(() => {
      n -= 1
      setLeft(n)
      if (n <= 0) {
        clearInterval(t)
        window.downq.update.install()
      }
    }, 1000)
    return () => {
      clearInterval(t)
      setLeft(WAIT)
    }
  }, [counting])

  const show = status?.state === 'downloading' || (ready && !postponed)

  return (
    <AnimatePresence>
      {show && status && (
        <motion.div
          key="update"
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          className="glass hex-border fixed bottom-6 left-28 z-[60] w-[320px] rounded-2xl p-4 shadow-2xl"
        >
          <div className="ui-label text-[10px] text-arc">
            {ready ? 'Actualización lista' : 'Descargando actualización'}
          </div>
          <div className="mt-1 font-ui text-sm">
            DownQ Client <b className="text-gold-hi">{status.version}</b>
          </div>
          {!ready ? (
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
              <motion.div
                className="h-full bg-gradient-to-r from-gold to-gold-hi"
                animate={{ width: `${status.percent ?? 0}%` }}
              />
            </div>
          ) : (
            <>
              <div className="mt-1 font-ui text-xs text-muted">
                {safe
                  ? `Se reiniciará en ${left} s para instalarla.`
                  : 'Se instalará cuando acabes la cola o la partida.'}
              </div>
              <div className="mt-3 flex gap-2">
                <Button size="sm" className="flex-1" onClick={() => window.downq.update.install()}>
                  Reiniciar ahora
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1"
                  onClick={() => setPostponed(true)}
                >
                  Al cerrar
                </Button>
              </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
