import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { adaptBuild } from '@shared/itemSet'
import { sendItemSet, useBuilds } from '@renderer/lib/builds'
import { sfx } from '@renderer/lib/sfx'
import { useGameData } from '@renderer/stores/gameData'
import { useLcu } from '@renderer/stores/lcu'
import { toast, toastError } from '@renderer/stores/toast'
import { ItemIcon } from '@renderer/components/ui/GameIcons'
import { Situational, SourceBadge } from '@renderer/components/build/BuildPreview'
import { BuildsModal } from '../champ-select/BuildPanel'

/**
 * Build para tu campeón mientras juegas, compacta para que quepa sin desplazarse. Se adapta a
 * lo que compras: si sigues otro orden u otros objetos, salen los tuyos y lo que te falta.
 */
export function BuildCard({
  championId,
  role,
  inventory
}: {
  championId: number
  role: string
  /** objetos que llevas, en el orden del inventario */
  inventory: number[]
}): React.JSX.Element {
  const { result, loading } = useBuilds(championId, role)
  const champ = useGameData((s) => s.championById.get(championId))
  const itemById = useGameData((s) => s.itemById)
  const summonerId = useLcu((s) => s.summoner?.summonerId)
  const [more, setMore] = useState(false)
  const build = result?.builds[0]
  const owned = new Set(inventory)
  const plan = build ? adaptBuild(build, inventory, itemById) : null
  const done = plan ? plan.order.filter((id) => owned.has(id)).length : 0
  const total = plan?.order.length ?? 0
  const next = plan?.next ? itemById.get(plan.next) : undefined
  const parts = (next?.from ?? []).filter((c) => itemById.has(c))

  return (
    <motion.div
      className="glass flex shrink-0 flex-col gap-2 rounded-[18px] p-3"
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="ui-label truncate text-arc">Tu build · {champ?.name}</div>
          {build && (
            <div className="font-ui text-[11px] text-muted">
              {done}/{total} objetos
              {build.winRate !== undefined && <> · {(build.winRate * 100).toFixed(1)}% victorias</>}
            </div>
          )}
        </div>
        {build && <SourceBadge build={build} />}
      </div>
      {loading && <div className="skeleton h-24 rounded-xl" />}
      {!loading && build && plan && (
        <>
          <div className="flex items-center gap-1">
            {plan.order.map((id, i) => {
              const has = owned.has(id)
              const isNext = id === plan.next
              const extra = plan.extra.includes(id)
              return (
                <motion.div
                  key={`${id}-${i}`}
                  layout
                  className="relative"
                  title={`${itemById.get(id)?.name ?? ''}${extra ? ' (fuera de la build)' : ''}`}
                >
                  <ItemIcon
                    id={id}
                    className={`h-9 w-9 ${
                      has
                        ? 'ring-2 ring-win'
                        : isNext
                          ? 'ring-2 ring-gold shadow-[0_0_14px_rgb(226_182_92/0.6)]'
                          : 'opacity-45 grayscale-[0.4]'
                    }`}
                  />
                  {has && (
                    <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-win text-[8px] font-bold text-ink">
                      ✓
                    </span>
                  )}
                </motion.div>
              )
            })}
          </div>
          {next && plan.next && (
            <div className="flex items-center gap-1.5 rounded-lg bg-gold/10 px-2 py-1 ring-1 ring-gold/40">
              <span className="font-ui text-[9px] font-bold uppercase text-gold-hi">Siguiente</span>
              {parts.map((c, j) => (
                <ItemIcon
                  key={j}
                  id={c}
                  className={`h-5 w-5 ${owned.has(c) ? 'ring-2 ring-win' : 'opacity-80'}`}
                />
              ))}
              {parts.length > 0 && <span className="text-gold/60">→</span>}
              <ItemIcon id={plan.next} className="h-5 w-5" />
              <span className="min-w-0 flex-1 truncate font-ui text-[11px] text-fg/85">
                {next.name}
              </span>
              {next.priceTotal ? (
                <span className="font-ui text-[10px] font-bold text-gold-hi">
                  {next.priceTotal}
                </span>
              ) : null}
            </div>
          )}
          <Situational build={build} owned={owned} size="h-6 w-6" />
          <div className="flex gap-2">
            <button
              onClick={() => {
                if (!summonerId || !champ) return
                sendItemSet(build, summonerId, champ.name).then(() => {
                  sfx.confirm()
                  toast(
                    'Build guardada en la tienda. El juego carga los conjuntos al empezar, así que la verás en la próxima partida con este campeón.',
                    'success'
                  )
                }, toastError)
              }}
              className="flex-1 rounded-full border border-arc/50 py-1 font-ui text-[10px] font-bold uppercase tracking-wider text-arc transition-colors hover:bg-arc/10"
            >
              Enviar a la tienda
            </button>
            <button
              onClick={() => setMore(true)}
              className="flex-1 rounded-full border border-gold/50 py-1 font-ui text-[10px] font-bold uppercase tracking-wider text-gold-hi transition-colors hover:bg-gold/10"
            >
              Ver más
            </button>
          </div>
        </>
      )}
      {!loading && !build && (
        <p className="text-xs text-muted">{result?.error ?? 'Sin datos para este campeón.'}</p>
      )}
      <AnimatePresence>
        {more && (
          <BuildsModal
            championId={championId}
            role={role}
            onClose={() => setMore(false)}
            inChampSelect={false}
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}
