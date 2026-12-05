import { useState } from 'react'
import { fullBuild } from '@shared/itemSet'
import { AnimatePresence, motion } from 'framer-motion'
import { sendItemSet, useBuilds } from '@renderer/lib/builds'
import { sfx } from '@renderer/lib/sfx'
import { useGameData } from '@renderer/stores/gameData'
import { useLcu } from '@renderer/stores/lcu'
import { toast, toastError } from '@renderer/stores/toast'
import { BuyOrder, Situational, SourceBadge } from '@renderer/components/build/BuildPreview'
import { BuildsModal } from '../champ-select/BuildPanel'

/** Build más popular para tu campeón mientras juegas; marca los objetos que ya tienes. */
export function BuildCard({
  championId,
  role,
  owned
}: {
  championId: number
  role: string
  owned: Set<number>
}): React.JSX.Element {
  const { result, loading } = useBuilds(championId, role)
  const champ = useGameData((s) => s.championById.get(championId))
  const summonerId = useLcu((s) => s.summoner?.summonerId)
  const [more, setMore] = useState(false)
  const build = result?.builds[0]
  const full = build ? fullBuild(build) : []
  const done = full.filter((id) => owned.has(id)).length
  const total = full.length

  return (
    <motion.div
      className="glass flex shrink-0 flex-col gap-2.5 rounded-[18px] p-3.5"
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="ui-label text-arc">Tu build · {champ?.name}</div>
          {build && (
            <div className="font-ui text-[11px] text-muted">
              Build {done}/{total}
              {build.winRate !== undefined && <> · {(build.winRate * 100).toFixed(1)}% victorias</>}
            </div>
          )}
        </div>
        {build && <SourceBadge build={build} />}
      </div>
      {loading && <div className="skeleton h-28 rounded-xl" />}
      {!loading && build && (
        <>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-gold-lo via-gold to-win"
              animate={{ width: `${total ? (done / total) * 100 : 0}%` }}
              transition={{ duration: 0.8 }}
            />
          </div>
          <BuyOrder build={build} owned={owned} compact />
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
              className="flex-1 rounded-full border border-arc/50 py-1.5 font-ui text-[11px] font-bold uppercase tracking-wider text-arc transition-colors hover:bg-arc/10"
            >
              Enviar a la tienda
            </button>
            <button
              onClick={() => setMore(true)}
              className="flex-1 rounded-full border border-gold/50 py-1.5 font-ui text-[11px] font-bold uppercase tracking-wider text-gold-hi transition-colors hover:bg-gold/10"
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
