import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { ChampSelectPlayer } from '@shared/types'
import { asset, champSplash } from '@renderer/lib/lcu'
import { sfx } from '@renderer/lib/sfx'
import { useChampSelect, updateMySelection } from '@renderer/stores/champSelect'
import { toastError } from '@renderer/stores/toast'
import { IconLock } from '@renderer/components/icons'

/** Selección de aspecto en carrusel 3D (coverflow) + cromas. */
export function SkinCarousel({ me }: { me: ChampSelectPlayer }): React.JSX.Element {
  const skins = useChampSelect((s) => s.skins)
  const parent = skins.find(
    (s) => s.id === me.selectedSkinId || s.chromas.some((c) => c.id === me.selectedSkinId)
  )
  const selectedIndex = Math.max(
    0,
    skins.findIndex((s) => s.id === parent?.id)
  )
  const [focus, setFocus] = useState(selectedIndex)
  const [lastSelected, setLastSelected] = useState(selectedIndex)
  if (selectedIndex !== lastSelected) {
    setLastSelected(selectedIndex)
    setFocus(selectedIndex)
  }
  const focused = skins[focus]

  const select = (id: number, unlocked: boolean): void => {
    if (!unlocked || id === me.selectedSkinId) return
    sfx.select()
    void updateMySelection({ selectedSkinId: id }).catch(toastError)
  }
  const move = (to: number): void => {
    const i = Math.max(0, Math.min(skins.length - 1, to))
    if (i === focus) return
    sfx.hover()
    setFocus(i)
    if (skins[i]?.unlocked) select(skins[i].id, true)
  }

  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'ArrowLeft') move(focus - 1)
      if (e.key === 'ArrowRight') move(focus + 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  if (!skins.length) {
    return (
      <div className="flex h-full items-center justify-center">
        <motion.span
          className="h-10 w-10 rounded-full border-2 border-gold border-t-transparent"
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
        />
      </div>
    )
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col items-center">
      <div
        className="relative min-h-0 w-full flex-1 overflow-hidden rounded-xl [perspective:1100px] [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]"
        onWheel={(e) => move(focus + (e.deltaY > 0 || e.deltaX > 0 ? 1 : -1))}
      >
        {skins.map((s, i) => {
          const d = i - focus
          const abs = Math.abs(d)
          if (abs > 4) return null
          const active = d === 0
          return (
            <motion.button
              key={s.id}
              onClick={() => (active ? select(s.id, s.unlocked) : move(i))}
              className="absolute left-1/2 top-1/2 h-[88%] max-h-[380px] w-[230px] overflow-hidden rounded-2xl border"
              style={{
                zIndex: 10 - abs,
                borderColor: active ? 'var(--color-gold)' : 'rgb(214 178 101 / 0.2)'
              }}
              initial={false}
              animate={{
                x: `calc(-50% + ${d * 150 + Math.sign(d) * 60}px)`,
                y: '-50%',
                rotateY: d === 0 ? 0 : d > 0 ? -42 : 42,
                scale: active ? 1 : 0.78,
                opacity: abs > 3 ? 0 : 1 - abs * 0.18,
                filter: active ? 'brightness(1)' : 'brightness(0.55)'
              }}
              transition={{ type: 'spring', stiffness: 260, damping: 30 }}
            >
              <img
                src={s.splashPath ? asset(s.splashPath) : champSplash(s.championId, s.id)}
                alt=""
                className={`h-full w-full object-cover object-[50%_20%] ${s.unlocked ? '' : 'grayscale'}`}
                draggable={false}
              />
              <div className="absolute inset-0 bg-[linear-gradient(0deg,rgb(7_10_18/0.95)_5%,transparent_45%)]" />
              {!s.unlocked && (
                <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-ink/80 px-2 py-1 font-ui text-[10px] uppercase tracking-wider text-muted">
                  <IconLock className="h-3.5 w-3.5" /> Bloqueado
                </span>
              )}
              {active && me.selectedSkinId === s.id && (
                <motion.span
                  layoutId="skin-selected"
                  className="absolute left-3 top-3 rounded-full bg-gold px-2 py-0.5 font-ui text-[10px] font-bold uppercase tracking-wider text-ink"
                >
                  ✓ Equipado
                </motion.span>
              )}
              <div className="absolute inset-x-0 bottom-0 p-3 text-left">
                <div
                  className={`font-display text-sm font-bold leading-tight ${active ? 'text-gold-hi' : 'text-fg/80'}`}
                >
                  {s.name}
                </div>
              </div>
            </motion.button>
          )
        })}
        <button
          onClick={() => move(focus - 1)}
          className="absolute left-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-ink/70 text-gold-hi hover:border-gold"
        >
          ‹
        </button>
        <button
          onClick={() => move(focus + 1)}
          className="absolute right-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-ink/70 text-gold-hi hover:border-gold"
        >
          ›
        </button>
      </div>

      <div className="flex h-16 shrink-0 flex-col items-center justify-center gap-2">
        <AnimatePresence mode="wait">
          <motion.div
            key={focused?.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="font-ui text-xs text-muted"
          >
            {focus + 1} / {skins.length} · {focused?.unlocked ? 'Disponible' : 'No lo tienes'}
          </motion.div>
        </AnimatePresence>
        {focused && focused.unlocked && focused.chromas.length > 0 && (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => select(focused.id, true)}
              className={`h-6 w-6 rounded-full border-2 bg-[conic-gradient(#e2b65c,#5fd4e6,#e2b65c)] ${me.selectedSkinId === focused.id ? 'border-gold-hi' : 'border-transparent opacity-70'}`}
              title="Sin croma"
            />
            {focused.chromas.map((c, i) => (
              <motion.button
                key={c.id}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: i * 0.03 }}
                whileHover={{ scale: 1.25, y: -2 }}
                onClick={() => select(c.id, c.unlocked)}
                disabled={!c.unlocked}
                title={c.name}
                className={`h-6 w-6 rounded-full border-2 disabled:opacity-25 ${me.selectedSkinId === c.id ? 'border-gold-hi' : 'border-transparent'}`}
                style={{
                  background: c.colors?.length
                    ? `linear-gradient(135deg, ${c.colors[0]} 50%, ${c.colors[1] ?? c.colors[0]} 50%)`
                    : c.chromaPreviewPath
                      ? `center/cover url("${asset(c.chromaPreviewPath)}")`
                      : '#333'
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
