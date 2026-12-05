import { memo, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import type { ChampionSummary, ChampSelectAction, ChampSelectSession } from '@shared/types'
import { champIcon } from '@renderer/lib/lcu'
import { NO_BAN, normalize, takenChampions, trustedIds } from '@renderer/lib/champSelect'
import { sfx } from '@renderer/lib/sfx'
import { useGameData } from '@renderer/stores/gameData'
import { useChampSelect } from '@renderer/stores/champSelect'
import { IconLock, IconSearch } from '@renderer/components/icons'
import { RoleIcon } from '@renderer/components/ui/RoleIcon'
import { ROLE_LABEL, type RoleKey } from '@renderer/components/ui/constants'

/** Si no hay datos de OP.GG: clases de campeón que suelen jugar cada posición (aproximado). */
const POSITION_CLASSES: Partial<Record<RoleKey, string[]>> = {
  top: ['fighter', 'tank'],
  jungle: ['fighter', 'assassin', 'tank'],
  middle: ['mage', 'assassin'],
  bottom: ['marksman'],
  utility: ['support']
}
const POSITIONS: RoleKey[] = ['top', 'jungle', 'middle', 'bottom', 'utility']

interface TileProps {
  champ: ChampionSummary
  selected: boolean
  disabled: boolean
  banned: boolean
  unowned: boolean
  allyHover: boolean
  index: number
  onSelect: (id: number) => void
}

const Tile = memo(function Tile({
  champ,
  selected,
  disabled,
  banned,
  unowned,
  allyHover,
  index,
  onSelect
}: TileProps) {
  return (
    <motion.button
      onClick={() => onSelect(champ.id)}
      onMouseEnter={() => !disabled && sfx.hover()}
      disabled={disabled}
      initial={{ opacity: 0, scale: 0.6, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{
        delay: Math.min(index, 40) * 0.008,
        type: 'spring',
        stiffness: 400,
        damping: 26
      }}
      whileHover={disabled ? undefined : { scale: 1.12, y: -4, zIndex: 5 }}
      whileTap={disabled ? undefined : { scale: 0.92 }}
      className="group relative flex flex-col items-center gap-1 outline-none"
      title={champ.name}
    >
      <div className="relative aspect-square w-full">
        <img
          src={champIcon(champ.id)}
          alt=""
          loading="lazy"
          draggable={false}
          className={`h-full w-full rounded-lg border object-cover transition-[filter,opacity,border-color,box-shadow] duration-200 ${
            banned
              ? 'border-loss/70 brightness-[0.45] grayscale-[0.7]'
              : disabled
                ? 'border-transparent opacity-25 grayscale'
                : 'border-line-soft group-hover:border-gold/80 group-hover:shadow-[0_0_22px_-2px_rgb(226_182_92/0.7)]'
          }`}
        />
        {selected && (
          <motion.span
            layoutId="champ-selection"
            className="pointer-events-none absolute -inset-[4px] rounded-[11px] border-2 border-gold shadow-[0_0_26px_rgb(226_182_92/0.8)]"
            transition={{ type: 'spring', stiffness: 520, damping: 34 }}
          >
            <motion.span
              className="absolute inset-0 rounded-[9px] bg-gold/20"
              animate={{ opacity: [0.2, 0.6, 0.2] }}
              transition={{ duration: 1.4, repeat: Infinity }}
            />
          </motion.span>
        )}
        {banned && (
          <motion.span
            className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg bg-loss/15"
            initial={{ scale: 1.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 18 }}
            title="Baneado"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-loss shadow-[0_0_16px_rgb(255_93_108/0.85)] ring-2 ring-ink/60">
              <IconLock className="h-[18px] w-[18px] text-white [stroke-width:2.4]" />
            </span>
          </motion.span>
        )}
        {unowned && !banned && (
          <IconLock className="absolute right-1 top-1 h-3.5 w-3.5 text-muted" />
        )}
        {allyHover && !disabled && (
          <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border border-ink bg-arc shadow-[0_0_8px_var(--color-arc)]" />
        )}
      </div>
      <span
        className={`w-full truncate text-center font-ui text-[10px] font-medium tracking-wide ${banned ? 'text-loss/80 line-through' : selected ? 'text-gold-hi' : 'text-muted group-hover:text-fg'}`}
      >
        {champ.name}
      </span>
    </motion.button>
  )
})

interface Props {
  session: ChampSelectSession
  action: ChampSelectAction | null
  selected: number
  onSelect: (id: number) => void
}

export function ChampionGrid({ session, action, selected, onSelect }: Props): React.JSX.Element {
  const champions = useGameData((s) => s.champions)
  const lanes = useGameData((s) => s.positions)
  const { pickable } = useChampSelect()
  const [query, setQuery] = useState('')
  const [position, setPosition] = useState<RoleKey | null>(null)

  const taken = useMemo(() => takenChampions(session), [session])
  const bannedIds = useMemo(
    () =>
      new Set(
        session.actions
          .flat()
          .filter((a) => a.type === 'ban' && a.completed && a.championId)
          .map((a) => a.championId)
      ),
    [session]
  )
  const allyHovers = useMemo(
    () =>
      new Set(
        session.myTeam
          .filter((p) => p.cellId !== session.localPlayerCellId)
          .map((p) => p.championId || p.championPickIntent)
          .filter(Boolean)
      ),
    [session]
  )

  const isBan = action?.type === 'ban'
  // En baneos solo se apagan los ya elegidos o baneados; en picks, además, los que no tienes.
  const allowed = isBan ? new Set<number>() : trustedIds(pickable, champions)

  const list = useMemo(() => {
    const q = normalize(query.trim())
    const lane = position ? lanes?.get(position) : null
    const classes = position && !lane?.size ? POSITION_CLASSES[position] : null
    // Mismo orden que el cliente: alfabético; el filtro de línea solo quita, no reordena.
    return champions.filter(
      (c) =>
        (!lane?.size || lane.has(c.id)) &&
        (!classes || c.roles.some((r) => classes.includes(r))) &&
        (!q || normalize(c.name).includes(q) || c.alias.toLowerCase().includes(q))
    )
  }, [champions, query, position, lanes])

  // Al elegir no salen los campeones que no tienes (los ya cogidos o baneados sí, apagados).
  const owned = (id: number): boolean => allowed.size === 0 || allowed.has(id) || taken.has(id)
  const visible = isBan ? list : list.filter((c) => owned(c.id))

  const isDisabled = (id: number): boolean =>
    taken.has(id) || (allowed.size > 0 && !allowed.has(id))

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 pb-3">
        <label className="flex h-10 min-w-[150px] max-w-60 flex-1 items-center gap-2 rounded-full border border-line bg-ink/70 px-4 transition-colors focus-within:border-gold/70 focus-within:shadow-[0_0_20px_-6px_rgb(226_182_92/0.6)]">
          <IconSearch className="h-4 w-4 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar"
            className="w-full bg-transparent font-ui text-sm text-fg placeholder:text-muted/70 focus:outline-none"
            autoFocus
          />
        </label>
        <div className="flex gap-1 rounded-full border border-line-soft bg-ink/60 p-1">
          {POSITIONS.map((r) => (
            <motion.button
              key={r}
              onClick={() => {
                sfx.select()
                setPosition(position === r ? null : r)
              }}
              whileHover={{ y: -2 }}
              title={ROLE_LABEL[r]}
              className={`relative flex h-8 w-9 items-center justify-center rounded-full ${position === r ? 'text-ink' : 'text-muted hover:text-gold-hi'}`}
            >
              {position === r && (
                <motion.span
                  layoutId="pos-pill"
                  className="absolute inset-0 rounded-full bg-gold"
                />
              )}
              <RoleIcon role={r} className="relative h-5 w-5" />
            </motion.button>
          ))}
        </div>
        <span className="ml-auto shrink-0 text-right font-ui text-xs text-muted">
          {visible.length} campeones
        </span>
      </div>

      <div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2 pb-2 pt-1">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(70px,1fr))] gap-x-2.5 gap-y-3">
          {isBan && !query && (
            <motion.button
              onClick={() => onSelect(NO_BAN)}
              onMouseEnter={() => sfx.hover()}
              whileHover={{ scale: 1.12, y: -4, zIndex: 5 }}
              whileTap={{ scale: 0.92 }}
              className="group relative flex flex-col items-center gap-1 outline-none"
              title="Ninguno"
            >
              <div className="relative flex aspect-square w-full items-center justify-center rounded-lg border border-line-soft bg-ink/80 group-hover:border-loss/80">
                <svg
                  viewBox="0 0 24 24"
                  className="h-1/2 w-1/2 text-loss/80"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M5.6 5.6l12.8 12.8" />
                </svg>
                {selected === NO_BAN && (
                  <motion.span
                    layoutId="champ-selection"
                    className="pointer-events-none absolute -inset-[4px] rounded-[11px] border-2 border-gold shadow-[0_0_26px_rgb(226_182_92/0.8)]"
                  />
                )}
              </div>
              <span
                className={`w-full truncate text-center font-ui text-[10px] font-medium tracking-wide ${selected === NO_BAN ? 'text-gold-hi' : 'text-muted'}`}
              >
                Ninguno
              </span>
            </motion.button>
          )}
          {visible.map((c, i) => (
            <Tile
              key={c.id}
              champ={c}
              index={i}
              selected={c.id === selected}
              disabled={isDisabled(c.id)}
              banned={bannedIds.has(c.id)}
              unowned={!isBan && allowed.size > 0 && !allowed.has(c.id) && !taken.has(c.id)}
              allyHover={allyHovers.has(c.id)}
              onSelect={onSelect}
            />
          ))}
        </div>
        {!visible.length && (
          <p className="py-10 text-center text-sm text-muted">
            Ningún campeón coincide con la búsqueda.
          </p>
        )}
      </div>
    </div>
  )
}
