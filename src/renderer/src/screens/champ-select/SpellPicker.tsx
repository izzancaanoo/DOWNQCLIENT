import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { ChampSelectPlayer } from '@shared/types'
import { asset } from '@renderer/lib/lcu'
import { useGameData } from '@renderer/stores/gameData'
import { useLcu } from '@renderer/stores/lcu'
import { updateMySelection } from '@renderer/stores/champSelect'
import { toastError } from '@renderer/stores/toast'

const strip = (html: string): string => html.replace(/<[^>]+>/g, '')

export function SpellPicker({
  me,
  gameMode
}: {
  me: ChampSelectPlayer
  gameMode: string
}): React.JSX.Element {
  const { spells, spellById } = useGameData()
  const level = useLcu((s) => s.summoner?.summonerLevel ?? 999)
  const [open, setOpen] = useState<0 | 1 | 2>(0)
  const ref = useRef<HTMLDivElement>(null)

  const available = useMemo(
    () => spells.filter((s) => s.gameModes.includes(gameMode) && s.summonerLevel <= level),
    [spells, gameMode, level]
  )

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) setOpen(0)
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])

  const choose = (id: number): void => {
    const current = open === 1 ? me.spell1Id : me.spell2Id
    const other = open === 1 ? me.spell2Id : me.spell1Id
    // Si eliges el que ya está en el otro hueco, se intercambian (como en el cliente).
    const patch =
      open === 1
        ? { spell1Id: id, spell2Id: id === other ? current : other }
        : { spell2Id: id, spell1Id: id === other ? current : other }
    setOpen(0)
    void updateMySelection(patch).catch(toastError)
  }

  return (
    <div ref={ref} className="relative flex items-center gap-2">
      {([1, 2] as const).map((slot) => {
        const spell = spellById.get(slot === 1 ? me.spell1Id : me.spell2Id)
        return (
          <motion.button
            key={slot}
            onClick={() => setOpen(open === slot ? 0 : slot)}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.94 }}
            className={`h-11 w-11 overflow-hidden rounded-lg border-2 transition-colors ${
              open === slot
                ? 'border-gold shadow-[0_0_16px_rgb(226_182_92/0.5)]'
                : 'border-line hover:border-gold/70'
            }`}
            title={spell?.name}
          >
            {spell ? (
              <img src={asset(spell.iconPath)} alt={spell.name} className="h-full w-full" />
            ) : (
              <span className="block h-full w-full bg-ink-3" />
            )}
          </motion.button>
        )
      })}

      <AnimatePresence>
        {open !== 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="panel absolute bottom-[calc(100%+12px)] left-0 z-30 w-[360px] p-3 shadow-2xl"
          >
            <div className="ui-label mb-2 text-muted">Hechizo {open}</div>
            <div className="grid grid-cols-6 gap-2">
              {available.map((s) => {
                const active = s.id === (open === 1 ? me.spell1Id : me.spell2Id)
                return (
                  <motion.button
                    key={s.id}
                    onClick={() => choose(s.id)}
                    whileHover={{ scale: 1.1 }}
                    className={`group relative overflow-hidden rounded-md border-2 ${active ? 'border-gold' : 'border-transparent hover:border-gold/60'}`}
                    title={`${s.name} — ${strip(s.description)}`}
                  >
                    <img src={asset(s.iconPath)} alt={s.name} className="aspect-square w-full" />
                  </motion.button>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
