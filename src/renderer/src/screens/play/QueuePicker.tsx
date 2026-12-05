import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { champSplash } from '@renderer/lib/lcu'
import { PRACTICE_TOOL, QUEUE_CARDS } from '@renderer/lib/queues'
import { sfx } from '@renderer/lib/sfx'
import { useLobby } from '@renderer/stores/lobby'
import { PageHeader, TiltCard } from '@renderer/components/fx/motion'
import { fadeUp, stagger } from '@renderer/components/fx/variants'
import { CustomGames } from './CustomGames'

type Tab = 'queues' | 'custom'

export function QueuePicker(): React.JSX.Element {
  const create = useLobby((s) => s.create)
  const createPractice = useLobby((s) => s.createPractice)
  const [tab, setTab] = useState<Tab>('queues')
  const [busy, setBusy] = useState<number | null>(null)

  const choose = async (id: number): Promise<void> => {
    sfx.confirm()
    setBusy(id)
    await (id === PRACTICE_TOOL ? createPractice() : create(id))
    setBusy(null)
  }

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col gap-6 px-10 py-8">
      <PageHeader eyebrow="Elige tu batalla" title="Jugar">
        <div className="flex gap-1 rounded-full border border-line-soft bg-ink/60 p-1">
          {(['queues', 'custom'] as const).map((t) => (
            <button
              key={t}
              onClick={() => {
                sfx.select()
                setTab(t)
              }}
              className={`relative rounded-full px-5 py-1.5 font-ui text-xs font-semibold uppercase tracking-[0.14em] ${tab === t ? 'text-ink' : 'text-muted hover:text-fg'}`}
            >
              {tab === t && (
                <motion.span
                  layoutId="play-tab"
                  className="absolute inset-0 rounded-full bg-gold"
                />
              )}
              <span className="relative">{t === 'queues' ? 'Colas' : 'Personalizadas'}</span>
            </button>
          ))}
        </div>
      </PageHeader>

      <AnimatePresence mode="wait">
        {tab === 'queues' ? (
          <motion.div
            key="queues"
            className="grid min-h-0 flex-1 grid-cols-5 gap-4"
            variants={stagger(0.09)}
            initial="hidden"
            animate="show"
            exit={{ opacity: 0, y: -10 }}
          >
            {QUEUE_CARDS.map((q) => (
              <motion.div key={q.id} variants={fadeUp} className="min-h-[380px]">
                <TiltCard
                  className="group h-full cursor-pointer overflow-hidden rounded-[20px] border border-line"
                  onClick={() => void choose(q.id)}
                >
                  <img
                    src={champSplash(q.art)}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover object-[60%_20%] transition-transform duration-[1.2s] ease-out group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-[linear-gradient(0deg,#070a12_8%,rgb(7_10_18/0.55)_50%,rgb(7_10_18/0.15))]" />
                  <div className="absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100 bg-[radial-gradient(circle_at_50%_100%,rgb(226_182_92/0.35),transparent_60%)]" />
                  {q.tag && (
                    <span className="absolute left-4 top-4 rounded-full border border-gold/60 bg-ink/70 px-2.5 py-1 font-ui text-[10px] font-bold uppercase tracking-[0.2em] text-gold-hi backdrop-blur">
                      ★ {q.tag}
                    </span>
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-5 [transform:translateZ(40px)]">
                    <div className="ui-label text-arc">{q.subtitle}</div>
                    <div className="font-display text-[25px] font-bold leading-tight text-gold-gradient [overflow-wrap:anywhere]">
                      {q.title}
                    </div>
                    <p className="mt-2 text-sm leading-snug text-fg/75">{q.description}</p>
                    <div className="mt-4 flex h-10 items-center justify-center rounded-full border border-gold/40 font-ui text-xs font-bold uppercase tracking-[0.2em] text-gold-hi transition-all duration-300 group-hover:border-gold group-hover:bg-gold group-hover:text-ink">
                      {busy === q.id ? 'Creando sala…' : 'Crear sala'}
                    </div>
                  </div>
                </TiltCard>
              </motion.div>
            ))}
          </motion.div>
        ) : (
          <motion.div
            key="custom"
            className="min-h-0 flex-1"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <CustomGames />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
