import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { asset, lcu } from '@renderer/lib/lcu'
import { useChampSelect } from '@renderer/stores/champSelect'
import { useGameData } from '@renderer/stores/gameData'
import { toastError } from '@renderer/stores/toast'
import { IconChevron, IconEdit } from '@renderer/components/icons'
import { RuneEditor } from './RuneEditor'

/** Selector de página de runas + acceso al editor. */
export function RuneBar(): React.JSX.Element {
  const pages = useChampSelect((s) => s.runePages)
  const { styleById, perkById } = useGameData()
  const [listOpen, setListOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const current = pages.find((p) => p.current)
  const keystone = current ? perkById.get(current.selectedPerkIds[0]) : undefined
  const sub = current ? styleById.get(current.subStyleId) : undefined

  useEffect(() => {
    if (!listOpen) return
    const close = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) setListOpen(false)
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [listOpen])

  const select = (id: number): void => {
    setListOpen(false)
    void lcu('PUT', '/lol-perks/v1/currentpage', id).catch(toastError)
  }

  return (
    <div ref={ref} className="relative flex items-center gap-2">
      <div className="flex items-center">
        <div className="relative mr-1 h-11 w-11">
          {keystone ? (
            <img src={asset(keystone.iconPath)} alt={keystone.name} className="h-11 w-11" />
          ) : (
            <span className="block h-11 w-11 rounded-full bg-ink-3" />
          )}
          {sub && (
            <img
              src={asset(sub.iconPath)}
              alt={sub.name}
              className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full bg-ink p-0.5"
            />
          )}
        </div>
        <button
          onClick={() => setListOpen((v) => !v)}
          className="flex h-10 w-56 items-center justify-between gap-2 rounded-l-full border border-line bg-ink/70 pl-4 pr-3 font-ui text-sm transition-colors hover:border-gold/60"
        >
          <span className="truncate">{current?.name ?? 'Sin página'}</span>
          <IconChevron
            className={`h-4 w-4 shrink-0 text-muted transition-transform ${listOpen ? 'rotate-180' : ''}`}
          />
        </button>
        <button
          onClick={() => setEditing(true)}
          className="flex h-10 items-center gap-1.5 rounded-r-full border border-l-0 border-line bg-ink/70 px-3.5 font-ui text-xs font-semibold uppercase tracking-[0.12em] text-gold transition-colors hover:border-gold/60 hover:bg-gold/10"
          title="Editar runas"
        >
          <IconEdit className="h-4 w-4" /> Runas
        </button>
      </div>

      <AnimatePresence>
        {listOpen && (
          <motion.ul
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.16 }}
            className="panel absolute bottom-[calc(100%+12px)] left-12 z-30 max-h-72 w-64 overflow-y-auto p-1.5 shadow-2xl"
          >
            {pages.map((p) => {
              const style = styleById.get(p.primaryStyleId)
              return (
                <li key={p.id}>
                  <button
                    onClick={() => select(p.id)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left font-ui text-sm transition-colors ${
                      p.current ? 'bg-gold/10 text-gold-hi' : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    {style && <img src={asset(style.iconPath)} alt="" className="h-5 w-5" />}
                    <span className="truncate">{p.name}</span>
                  </button>
                </li>
              )
            })}
          </motion.ul>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editing && <RuneEditor onClose={() => setEditing(false)} />}
      </AnimatePresence>
    </div>
  )
}
