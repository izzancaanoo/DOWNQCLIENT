import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { ChampSelectPlayer } from '@shared/types'
import { asset, champSplash, champTile } from '@renderer/lib/lcu'
import { useGameData } from '@renderer/stores/gameData'
import { SkinStage } from './SkinStage'
import { prefetchSkin } from '@renderer/lib/skinModel'
import { sfx } from '@renderer/lib/sfx'
import { useChampSelect, updateMySelection } from '@renderer/stores/champSelect'
import { toastError } from '@renderer/stores/toast'
import { IconLock } from '@renderer/components/icons'

/** Selección de aspecto: el aspecto en 3D, tira para saltar entre ellos y cromas. */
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
  const alias = useGameData((st) =>
    focused ? (st.championById.get(focused.championId)?.alias ?? '') : ''
  )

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

  // Los aspectos de al lado se descargan ya, para que al pasar carguen al momento.
  const prevId = skins[focus - 1]?.id ?? 0
  const nextId = skins[focus + 1]?.id ?? 0
  useEffect(() => {
    for (const id of [nextId, prevId]) if (id) void prefetchSkin(alias, id).catch(() => {})
  }, [alias, prevId, nextId])

  // La miniatura del aspecto elegido siempre a la vista en la tira.
  const stripRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    stripRef.current
      ?.querySelector(`[data-i="${focus}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }, [focus])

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

  // Lo que se ve en 3D: el croma equipado si es de este aspecto, si no el aspecto.
  const shownId =
    focused && focused.chromas.some((c) => c.id === me.selectedSkinId)
      ? me.selectedSkinId
      : (focused?.id ?? 0)

  return (
    <div className="relative flex h-full min-h-0 flex-col items-center">
      {/* Nombre y estado, encima del modelo (sin taparlo) */}
      <div className="flex h-9 w-full shrink-0 items-center justify-center gap-2 px-12">
        <AnimatePresence mode="wait">
          <motion.div
            key={focused?.id}
            className="truncate font-display text-xl font-bold text-gold-hi"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
          >
            {focused?.name}
          </motion.div>
        </AnimatePresence>
        {focused && me.selectedSkinId === focused.id && (
          <span className="shrink-0 rounded-full bg-gold px-2 py-0.5 font-ui text-[10px] font-bold uppercase tracking-wider text-ink">
            ✓ Equipado
          </span>
        )}
        {focused && !focused.unlocked && (
          <span className="flex shrink-0 items-center gap-1 rounded-full border border-line bg-ink/80 px-2 py-0.5 font-ui text-[10px] uppercase tracking-wider text-muted">
            <IconLock className="h-3 w-3" /> No lo tienes
          </span>
        )}
      </div>
      <div
        className="relative min-h-0 w-full flex-1 overflow-hidden rounded-xl"
        onWheel={(e) => move(focus + (e.deltaY > 0 || e.deltaX > 0 ? 1 : -1))}
      >
        {focused && (
          <SkinStage
            alias={alias}
            skinId={shownId}
            splash={
              focused.splashPath
                ? asset(focused.splashPath)
                : champSplash(focused.championId, focused.id)
            }
            locked={!focused.unlocked}
          />
        )}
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

      {/* Tira de aspectos para saltar directamente */}
      <div
        ref={stripRef}
        className="flex max-w-full shrink-0 gap-1.5 overflow-x-auto px-2 pb-1 pt-2 [scrollbar-width:none]"
      >
        {skins.map((sk, i) => (
          <button
            key={sk.id}
            data-i={i}
            title={sk.name}
            onClick={() => move(i)}
            className={`h-9 w-9 shrink-0 overflow-hidden rounded-lg border-2 transition-transform hover:scale-110 ${i === focus ? 'border-gold' : 'border-transparent opacity-60'}`}
          >
            <img
              src={champTile(sk.championId, sk.id)}
              alt=""
              loading="lazy"
              draggable={false}
              className={`h-full w-full object-cover ${sk.unlocked ? '' : 'grayscale'}`}
            />
          </button>
        ))}
      </div>

      <div className="flex h-14 shrink-0 flex-col items-center justify-center gap-1.5">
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
