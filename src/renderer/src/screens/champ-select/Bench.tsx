import { AnimatePresence, motion } from 'framer-motion'
import type { ChampSelectSession } from '@shared/types'
import { lcu } from '@renderer/lib/lcu'
import { sfx } from '@renderer/lib/sfx'
import { useGameData } from '@renderer/stores/gameData'
import { toastError } from '@renderer/stores/toast'
import { ChampIcon } from '@renderer/components/ui/GameIcons'

/**
 * Banquillo de «Todo aleatorio» (y ARAM): campeones que se pueden coger con un clic y el botón
 * para cambiar tu campeón por otro al azar.
 */
export function Bench({ session }: { session: ChampSelectSession }): React.JSX.Element | null {
  const championById = useGameData((s) => s.championById)
  if (!session.benchEnabled) return null
  const bench = session.benchChampions ?? []
  const rerolls = session.rerollsRemaining ?? 0
  const swap = (id: number): void => {
    sfx.confirm()
    void lcu('POST', `/lol-champ-select/v1/session/bench/swap/${id}`).catch(toastError)
  }
  const reroll = (): void => {
    sfx.select()
    void lcu('POST', '/lol-champ-select/v1/session/my-selection/reroll').catch(toastError)
  }
  return (
    <div className="mb-3 flex items-center gap-3 rounded-2xl border border-line-soft bg-ink/60 px-3 py-2">
      <span className="ui-label shrink-0 text-[10px] text-muted">Banquillo</span>
      <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
        <AnimatePresence initial={false}>
          {bench.map((b) => (
            <motion.button
              key={b.championId}
              layout
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.5 }}
              whileHover={{ scale: 1.12, y: -2 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => swap(b.championId)}
              title={`Coger a ${championById.get(b.championId)?.name ?? 'este campeón'}`}
              className="shrink-0"
            >
              <ChampIcon
                id={b.championId}
                className="h-10 w-10 rounded-lg border border-line-soft hover:border-gold"
              />
            </motion.button>
          ))}
        </AnimatePresence>
        {!bench.length && <span className="text-xs text-muted">Vacío por ahora</span>}
      </div>
      <button
        onClick={reroll}
        disabled={rerolls <= 0}
        className="flex shrink-0 items-center gap-1.5 rounded-full border border-gold/50 px-3 py-1.5 font-ui text-[11px] font-bold uppercase tracking-wider text-gold-hi transition-colors hover:bg-gold/10 disabled:opacity-40"
        title="Cambiar tu campeón por otro al azar (el tuyo va al banquillo)"
      >
        🎲 Cambiar · {rerolls}
      </button>
    </div>
  )
}
