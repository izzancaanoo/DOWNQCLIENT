import { motion } from 'framer-motion'
import { fullBuild } from '@shared/itemSet'
import type { ChampionBuild } from '@shared/types'
import { useGameData } from '@renderer/stores/gameData'
import { ItemIcon, PerkIcon, SpellIcon } from '../ui/GameIcons'

const pct = (n?: number): string => (n === undefined ? '—' : `${(n * 100).toFixed(1)}%`)

/** Estadísticas de la build (victorias, popularidad, partidas). */
export function BuildStats({ build }: { build: ChampionBuild }): React.JSX.Element {
  return (
    <div className="flex gap-4 font-ui text-xs">
      <span>
        <b className={build.winRate !== undefined && build.winRate >= 0.5 ? 'text-win' : 'text-fg'}>
          {pct(build.winRate)}
        </b>{' '}
        <span className="text-muted">victorias</span>
      </span>
      <span>
        <b className="text-gold-hi">{pct(build.pickRate)}</b>{' '}
        <span className="text-muted">elección</span>
      </span>
      {build.games !== undefined && (
        <span className="text-muted">{build.games.toLocaleString('es-ES')} partidas</span>
      )}
    </div>
  )
}

/** Runas en miniatura: piedra angular grande, resto de la rama, secundaria y fragmentos. */
export function RunePreview({
  build,
  size = 'md'
}: {
  build: ChampionBuild
  size?: 'sm' | 'md'
}): React.JSX.Element {
  const [keystone, ...rest] = build.runes.selectedPerkIds
  const primary = rest.slice(0, 3)
  const secondary = rest.slice(3, 5)
  const shards = rest.slice(5, 8)
  const big = size === 'md' ? 'h-12 w-12' : 'h-9 w-9'
  const small = size === 'md' ? 'h-7 w-7' : 'h-6 w-6'
  return (
    <div className="flex items-center gap-3">
      <motion.div
        initial={{ scale: 0.5, rotate: -30 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 16 }}
      >
        <PerkIcon
          id={keystone}
          className={`${big} rounded-full bg-ink/70 p-0.5 ring-1 ring-gold/50`}
        />
      </motion.div>
      <div className="flex gap-1">
        {primary.map((id, i) => (
          <motion.span
            key={i}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * i }}
          >
            <PerkIcon id={id} className={`${small} rounded-full bg-ink/60`} />
          </motion.span>
        ))}
      </div>
      <span className="h-6 w-px bg-line" />
      <div className="flex items-center gap-1">
        <PerkIcon id={build.runes.subStyleId} className="h-5 w-5 opacity-80" />
        {secondary.map((id, i) => (
          <PerkIcon key={i} id={id} className={`${small} rounded-full bg-ink/60`} />
        ))}
      </div>
      <div className="flex gap-0.5">
        {shards.map((id, i) => (
          <PerkIcon key={i} id={id} className="h-4 w-4 rounded-full bg-ink/60" />
        ))}
      </div>
    </div>
  )
}

export function SpellsPreview({ build }: { build: ChampionBuild }): React.JSX.Element {
  return (
    <div className="flex gap-1">
      <SpellIcon id={build.spells[0]} className="h-7 w-7 border border-black/40" />
      <SpellIcon id={build.spells[1]} className="h-7 w-7 border border-black/40" />
    </div>
  )
}

function OwnedItem({
  id,
  i,
  owned
}: {
  id: number
  i: number
  owned?: Set<number>
}): React.JSX.Element {
  const has = owned?.has(id)
  return (
    <motion.div
      className="relative"
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: 0.04 * i, type: 'spring', stiffness: 300, damping: 20 }}
    >
      <ItemIcon id={id} className={`h-9 w-9 ${has ? 'ring-2 ring-win' : ''}`} />
      {has && (
        <motion.span
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-win text-[9px] font-bold text-ink"
        >
          ✓
        </motion.span>
      )}
    </motion.div>
  )
}

/** Objetos situacionales: buenas alternativas según la partida (en partida, con nombre al pasar). */
export function Situational({
  build,
  owned,
  size = 'h-7 w-7'
}: {
  build: ChampionBuild
  owned?: Set<number>
  size?: string
}): React.JSX.Element | null {
  const itemById = useGameData((s) => s.itemById)
  const full = fullBuild(build)
  const list = build.items.situational.filter((id) => !full.includes(id))
  if (!list.length) return null
  return (
    <div className="flex flex-col gap-1.5">
      <span className="ui-label text-[9px] text-muted">Situacionales buenos</span>
      <div className="flex flex-wrap gap-1.5">
        {list.map((id) => (
          <span key={id} title={itemById.get(id)?.name} className="relative">
            <ItemIcon
              id={id}
              className={`${size} ${owned?.has(id) ? 'ring-2 ring-win' : 'opacity-90'}`}
            />
          </span>
        ))}
      </div>
    </div>
  )
}

/** Orden de objetos: inicio → build completa (6, u 8 en ADC) con flechas; situacionales aparte. */
export function ItemsPreview({
  build,
  owned
}: {
  build: ChampionBuild
  owned?: Set<number>
}): React.JSX.Element {
  const path = fullBuild(build)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {build.items.starter.map((id, i) => (
          <OwnedItem key={`s${i}`} id={id} i={i} owned={owned} />
        ))}
        <span className="mx-1 text-muted">›</span>
        {path.map((id, i) => (
          <div key={`p${i}`} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-gold/60">→</span>}
            <OwnedItem id={id} i={i + 2} owned={owned} />
          </div>
        ))}
      </div>
      {build.items.situational.length > 0 && (
        <div className="flex items-center gap-1.5">
          <span
            className="ui-label text-[9px] text-muted"
            title="Buenas alternativas según la partida"
          >
            Situacionales
          </span>
          {build.items.situational.map((id, i) => (
            <OwnedItem key={`x${i}`} id={id} i={i + 6} owned={owned} />
          ))}
        </div>
      )}
    </div>
  )
}

export function SkillOrder({ order }: { order?: string[] }): React.JSX.Element | null {
  if (!order?.length) return null
  return (
    <div className="flex items-center gap-1.5">
      <span className="ui-label text-[9px] text-muted">Habilidades</span>
      {order.map((k, i) => (
        <div key={k} className="flex items-center gap-1.5">
          {i > 0 && <span className="text-gold/60">›</span>}
          <span className="flex h-6 w-6 items-center justify-center rounded-md border border-gold/50 bg-gold/10 font-ui text-xs font-bold text-gold-hi">
            {k}
          </span>
        </div>
      ))}
    </div>
  )
}

export function SourceBadge({ build }: { build: ChampionBuild }): React.JSX.Element {
  return (
    <span
      className={`rounded-full border px-2 py-0.5 font-ui text-[10px] font-bold uppercase tracking-wider ${
        build.sample ? 'border-arc/50 text-arc' : 'border-gold/50 text-gold-hi'
      }`}
      title={build.sample ? 'Datos inventados para el modo demo' : undefined}
    >
      {build.sample ? 'Datos de ejemplo' : build.source}
    </span>
  )
}

/**
 * Orden de compra: cada objeto del núcleo con sus componentes delante (primero el más caro,
 * que es el que más rinde al volver a base). Las botas van tras el primer objeto, como suele
 * hacerse. Con `owned` (en partida) marca lo que ya tienes y resalta lo siguiente que comprar.
 */
export function BuyOrder({
  build,
  owned,
  compact = false
}: {
  build: ChampionBuild
  owned?: Set<number>
  compact?: boolean
}): React.JSX.Element | null {
  const itemById = useGameData((s) => s.itemById)
  const steps = fullBuild(build)
  if (!steps.length) return null
  const price = (id: number): number => itemById.get(id)?.priceTotal ?? 0
  const parts = (id: number): number[] =>
    [...(itemById.get(id)?.from ?? [])].sort((a, b) => price(b) - price(a))
  const next = owned ? steps.find((id) => !owned.has(id)) : undefined
  const size = compact ? 'h-6 w-6' : 'h-8 w-8'

  return (
    <div className="flex flex-col gap-1.5">
      <span className="ui-label text-[9px] text-muted">Orden de compra</span>
      {steps.map((id, i) => {
        const has = owned?.has(id)
        const isNext = id === next
        return (
          <motion.div
            key={`${id}-${i}`}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05 }}
            className={`flex items-center gap-1.5 rounded-lg px-1.5 py-1 ${isNext ? 'bg-gold/10 ring-1 ring-gold/50' : ''} ${has ? 'opacity-50' : ''}`}
          >
            <span className="w-4 text-center font-ui text-[10px] font-bold text-muted">
              {i + 1}
            </span>
            {parts(id).map((c, j) => (
              <ItemIcon
                key={j}
                id={c}
                className={`${size} opacity-90 ${owned?.has(c) ? 'ring-2 ring-win' : ''}`}
              />
            ))}
            {parts(id).length > 0 && <span className="text-gold/60">→</span>}
            <ItemIcon
              id={id}
              className={`${size} ${has ? 'ring-2 ring-win' : 'ring-1 ring-gold/60'}`}
            />
            <span className="min-w-0 flex-1 truncate font-ui text-[11px] text-fg/80">
              {itemById.get(id)?.name}
            </span>
            {isNext && (
              <span className="font-ui text-[9px] font-bold uppercase text-gold-hi">Siguiente</span>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}
