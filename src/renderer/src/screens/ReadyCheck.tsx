import { useEffect } from 'react'
import { useSettings } from '@renderer/stores/settings'
import { AnimatePresence, motion } from 'framer-motion'
import { sfx } from '@renderer/lib/sfx'
import { queueName } from '@renderer/lib/queues'
import { useLobby } from '@renderer/stores/lobby'
import { Crest } from '@renderer/components/brand/Crest'
import { Button } from '@renderer/components/ui/Button'
import { Particles } from '@renderer/components/fx/Particles'

const TOTAL = 12
const TITLE = '¡PARTIDA ENCONTRADA!'

/** Comprobación de partida: anillo de cuenta atrás, aceptar o rechazar. */
export function ReadyCheck(): React.JSX.Element | null {
  const { search, lobby, accept, decline } = useLobby()
  const rc = search?.readyCheck
  const response = rc?.playerResponse ?? 'None'
  const everyone = rc?.state === 'EveryoneReady'

  useEffect(() => {
    sfx.matchFound()
    if (useSettings.getState().attention) window.downq.win.attention()
    const t = setInterval(() => {
      if (useLobby.getState().search?.readyCheck.playerResponse === 'None') sfx.matchFound()
    }, 3000)
    return () => clearInterval(t)
  }, [])

  const left = Math.max(0, TOTAL - (rc?.timer ?? 0))
  const R = 140
  const C = 2 * Math.PI * R

  return (
    <motion.div
      className="fixed inset-0 z-[55] flex items-center justify-center overflow-hidden bg-ink/80 backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4 } }}
    >
      <Particles density={6} arc={0.45} />
      <motion.div
        className="absolute h-[900px] w-[900px] rounded-full"
        style={{ background: 'radial-gradient(circle, rgb(226 182 92 / 0.28), transparent 60%)' }}
        animate={{ scale: [0.9, 1.08, 0.9], opacity: [0.6, 1, 0.6] }}
        transition={{ duration: 2.4, repeat: Infinity }}
      />

      <div className="relative flex flex-col items-center">
        <div className="relative flex h-[320px] w-[320px] items-center justify-center">
          {/* Ondas expansivas */}
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="absolute inset-0 rounded-full border border-gold/50"
              animate={{ scale: [1, 1.6], opacity: [0.5, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.7 }}
            />
          ))}
          <svg viewBox="0 0 320 320" className="absolute inset-0 -rotate-90">
            <circle
              cx="160"
              cy="160"
              r={R}
              fill="none"
              stroke="rgb(255 255 255 / 0.07)"
              strokeWidth="6"
            />
            <circle
              cx="160"
              cy="160"
              r={R}
              fill="none"
              stroke={
                everyone
                  ? 'var(--color-win)'
                  : response === 'Declined'
                    ? 'var(--color-loss)'
                    : 'url(#rc-grad)'
              }
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - left / TOTAL)}
              style={{
                transition: 'stroke-dashoffset 500ms linear',
                filter: 'drop-shadow(0 0 10px rgb(226 182 92 / 0.8))'
              }}
            />
            <defs>
              <linearGradient id="rc-grad">
                <stop offset="0" stopColor="#ffe2a3" />
                <stop offset="1" stopColor="#5fd4e6" />
              </linearGradient>
            </defs>
          </svg>
          <motion.svg
            viewBox="0 0 100 100"
            className="absolute inset-6"
            animate={{ rotate: 360 }}
            transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
          >
            <circle
              cx="50"
              cy="50"
              r="49"
              fill="none"
              stroke="rgb(95 212 230 / 0.4)"
              strokeWidth="0.5"
              strokeDasharray="1 5"
            />
          </motion.svg>
          <motion.div
            initial={{ scale: 0.3, rotate: -20, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 220, damping: 14, delay: 0.1 }}
            className="flex flex-col items-center"
            style={{ filter: 'drop-shadow(0 0 30px rgb(226 182 92 / 0.55))' }}
          >
            <Crest size={120} />
            <span className="mt-1 font-display text-4xl font-bold tabular-nums text-gold-hi">
              {Math.ceil(left)}
            </span>
          </motion.div>
        </div>

        <div className="mt-6 flex overflow-hidden font-display text-4xl font-bold tracking-[0.12em]">
          {TITLE.split('').map((ch, i) => (
            <motion.span
              key={i}
              className="text-shimmer"
              initial={{ y: '110%', opacity: 0 }}
              animate={{ y: '0%', opacity: 1 }}
              transition={{ delay: 0.25 + i * 0.03, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              {ch === ' ' ? ' ' : ch}
            </motion.span>
          ))}
        </div>
        <motion.div
          className="mt-1 ui-label text-muted"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
        >
          {queueName(lobby?.gameConfig.queueId)}
        </motion.div>

        <div className="mt-8 h-24">
          <AnimatePresence mode="wait">
            {response === 'None' ? (
              <motion.div
                key="buttons"
                className="flex flex-col items-center gap-3"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ delay: 0.5 }}
              >
                <motion.div
                  animate={{
                    boxShadow: ['0 0 0 0 rgb(226 182 92 / 0.6)', '0 0 0 18px rgb(226 182 92 / 0)']
                  }}
                  transition={{ duration: 1.3, repeat: Infinity }}
                  className="rounded-full"
                >
                  <Button size="xl" onClick={() => void accept()} className="min-w-72">
                    Aceptar
                  </Button>
                </motion.div>
                <button
                  onClick={() => void decline()}
                  className="font-ui text-xs font-semibold uppercase tracking-[0.2em] text-muted transition-colors hover:text-loss"
                >
                  Rechazar
                </button>
              </motion.div>
            ) : (
              <motion.div
                key="state"
                className="flex flex-col items-center gap-3"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <span
                  className={`font-ui text-lg font-semibold uppercase tracking-[0.2em] ${
                    response === 'Declined' ? 'text-loss' : 'text-win'
                  }`}
                >
                  {response === 'Declined'
                    ? 'Rechazada'
                    : everyone
                      ? '¡Todos listos!'
                      : 'Aceptada · esperando al resto'}
                </span>
                {response === 'Accepted' && (
                  <div className="flex gap-2">
                    {Array.from({ length: 10 }, (_, i) => (
                      <motion.span
                        key={i}
                        className="h-3 w-3 rounded-full border border-win/60"
                        initial={{ background: 'rgb(58 209 158 / 0)' }}
                        animate={{
                          background:
                            everyone || i < 3 + (rc?.timer ?? 0) * 1.6
                              ? 'rgb(58 209 158 / 1)'
                              : 'rgb(58 209 158 / 0)'
                        }}
                        transition={{ duration: 0.3 }}
                      />
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  )
}
