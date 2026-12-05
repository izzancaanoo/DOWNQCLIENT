import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { ChampionBuild } from '@shared/types'
import {
  applyRunes,
  applySpells,
  autoImportEnabled,
  sendItemSet,
  setAutoImport,
  useBuilds
} from '@renderer/lib/builds'
import { sfx } from '@renderer/lib/sfx'
import { useGameData } from '@renderer/stores/gameData'
import { useLcu } from '@renderer/stores/lcu'
import { toast, toastError } from '@renderer/stores/toast'
import { Modal } from '@renderer/components/ui/Modal'
import { Button } from '@renderer/components/ui/Button'
import { RoleIcon } from '@renderer/components/ui/RoleIcon'
import { ROLE_LABEL, roleKey, type RoleKey } from '@renderer/components/ui/constants'
import { ChampIcon } from '@renderer/components/ui/GameIcons'
import {
  BuildStats,
  BuyOrder,
  ItemsPreview,
  RunePreview,
  SkillOrder,
  SourceBadge,
  SpellsPreview
} from '@renderer/components/build/BuildPreview'
import { IconClose } from '@renderer/components/icons'

const ROLES: RoleKey[] = ['top', 'jungle', 'middle', 'bottom', 'utility']

function BuildCard({
  build,
  index,
  inChampSelect
}: {
  build: ChampionBuild
  index: number
  inChampSelect: boolean
}): React.JSX.Element {
  const champ = useGameData((s) => s.championById.get(build.championId))
  const summonerId = useLcu((s) => s.summoner?.summonerId)
  const [busy, setBusy] = useState<string | null>(null)
  const run = async (what: string, fn: () => Promise<unknown>, done: string): Promise<void> => {
    setBusy(what)
    try {
      await fn()
      sfx.confirm()
      toast(done, 'success')
    } catch (err) {
      sfx.error()
      toastError(err)
    } finally {
      setBusy(null)
    }
  }
  const name = champ?.name ?? 'Campeón'
  return (
    <motion.div
      className="glass flex flex-col gap-4 rounded-2xl p-5"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.1 }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-display text-lg font-bold text-gold-gradient">{build.title}</div>
          <BuildStats build={build} />
        </div>
        {build.url && (
          <button
            onClick={() => window.open(build.url, '_blank')}
            className="font-ui text-[10px] font-bold uppercase tracking-wider text-muted underline-offset-2 hover:text-gold-hi hover:underline"
          >
            Ver en {build.source} ↗
          </button>
        )}
        {index === 0 && (
          <span className="rounded-full bg-gold px-2 py-0.5 font-ui text-[10px] font-bold uppercase tracking-wider text-ink">
            ★ Top
          </span>
        )}
      </div>
      <div className="flex items-center justify-between gap-4">
        <RunePreview build={build} />
        <SpellsPreview build={build} />
      </div>
      <ItemsPreview build={build} />
      <BuyOrder build={build} />
      <SkillOrder order={build.skillOrder} />
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={!!busy}
          onClick={() =>
            void run('runes', () => applyRunes(build, name), `Runas importadas: ${build.title}`)
          }
        >
          {busy === 'runes' ? 'Importando…' : 'Importar runas'}
        </Button>
        {inChampSelect && (
          <Button
            size="sm"
            variant="ghost"
            disabled={!!busy}
            onClick={() => void run('spells', () => applySpells(build), 'Hechizos aplicados')}
          >
            Hechizos
          </Button>
        )}
        <Button
          size="sm"
          variant="arc"
          disabled={!!busy || !summonerId}
          onClick={() =>
            void run(
              'items',
              () => sendItemSet(build, summonerId!, name),
              'Objetos enviados a la tienda del juego'
            )
          }
        >
          Objetos a la tienda
        </Button>
      </div>
    </motion.div>
  )
}

/** Ventana de builds populares para un campeón, con pestañas por posición. */
export function BuildsModal({
  championId,
  role: initialRole,
  onClose,
  inChampSelect = true
}: {
  championId: number
  role: string
  onClose: () => void
  inChampSelect?: boolean
}): React.JSX.Element {
  const [role, setRole] = useState<RoleKey>(
    roleKey(initialRole) === 'unselected' ? 'middle' : roleKey(initialRole)
  )
  const { result, loading } = useBuilds(championId, role)
  const champ = useGameData((s) => s.championById.get(championId))
  const [auto, setAuto] = useState(autoImportEnabled())

  return (
    <Modal onClose={onClose} className="flex max-h-[86vh] w-[min(960px,92vw)] flex-col">
      <div className="flex items-center gap-4 border-b border-line-soft px-6 py-4">
        <ChampIcon id={championId} className="h-12 w-12 rounded-xl" />
        <div className="flex-1">
          <div className="ui-label text-arc">Builds populares</div>
          <div className="font-display text-2xl font-bold text-gold-gradient">{champ?.name}</div>
        </div>
        {result?.builds[0] && <SourceBadge build={result.builds[0]} />}
        <button onClick={onClose} className="text-muted hover:text-fg" aria-label="Cerrar">
          <IconClose className="h-5 w-5" />
        </button>
      </div>

      <div className="flex items-center gap-2 px-6 pt-4">
        {ROLES.map((r) => (
          <button
            key={r}
            onClick={() => {
              sfx.select()
              setRole(r)
            }}
            className={`relative flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-ui text-xs font-semibold uppercase tracking-wider ${
              role === r ? 'text-ink' : 'text-muted hover:text-fg'
            }`}
          >
            {role === r && (
              <motion.span
                layoutId="build-role"
                className="absolute inset-0 rounded-full bg-gold"
              />
            )}
            <RoleIcon role={r} className="relative h-4 w-4" />
            <span className="relative">{ROLE_LABEL[r]}</span>
          </button>
        ))}
      </div>

      <div className="min-h-[260px] flex-1 overflow-y-auto px-6 py-4">
        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div key="loading" className="grid grid-cols-2 gap-4" exit={{ opacity: 0 }}>
              <div className="skeleton h-64 rounded-2xl" />
              <div className="skeleton h-64 rounded-2xl" />
            </motion.div>
          ) : result?.ok && result.builds.length ? (
            <motion.div
              key={role}
              className={`grid gap-4 ${result.builds.length > 1 ? 'grid-cols-2' : 'mx-auto max-w-[560px] grid-cols-1'}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              {result.builds.map((b, i) => (
                <BuildCard key={i} build={b} index={i} inChampSelect={inChampSelect} />
              ))}
            </motion.div>
          ) : (
            <motion.div
              key="error"
              className="flex h-56 flex-col items-center justify-center gap-2 text-center"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <span className="font-display text-xl text-gold-hi">Builds no disponibles</span>
              <p className="max-w-md text-sm text-muted">
                {result?.error ?? 'No hay datos para este campeón y posición.'}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {inChampSelect && (
        <label className="flex cursor-pointer items-center gap-3 border-t border-line-soft px-6 py-3 font-ui text-sm">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => {
              setAuto(e.target.checked)
              setAutoImport(e.target.checked)
            }}
            className="h-4 w-4 accent-[#e2b65c]"
          />
          Importar automáticamente las runas y hechizos más populares al fijar campeón
        </label>
      )}
    </Modal>
  )
}

/** Botón de la barra inferior de la selección. */
export function BuildButton({
  championId,
  role
}: {
  championId: number
  role: string
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <>
      <motion.button
        whileHover={championId ? { y: -2 } : undefined}
        disabled={!championId}
        onClick={() => {
          sfx.click()
          setOpen(true)
        }}
        className="shine flex h-10 items-center gap-2 rounded-full border border-gold/50 bg-gold/[0.08] px-4 font-ui text-xs font-bold uppercase tracking-[0.14em] text-gold-hi transition-colors hover:bg-gold/[0.16] disabled:opacity-35"
        title={championId ? 'Runas y objetos populares' : 'Elige un campeón primero'}
      >
        ✦ Builds populares
      </motion.button>
      <AnimatePresence>
        {open && championId > 0 && (
          <BuildsModal championId={championId} role={role} onClose={() => setOpen(false)} />
        )}
      </AnimatePresence>
    </>
  )
}
