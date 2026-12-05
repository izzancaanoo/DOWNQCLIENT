import { asset, champIcon } from '@renderer/lib/lcu'
import { useGameData } from '@renderer/stores/gameData'

export function ChampIcon({
  id,
  className = 'h-10 w-10',
  round = false
}: {
  id: number
  className?: string
  round?: boolean
}): React.JSX.Element {
  const name = useGameData((s) => s.championById.get(id)?.name)
  if (!id)
    return (
      <span className={`block bg-ink-3 ${round ? 'rounded-full' : 'rounded-md'} ${className}`} />
    )
  return (
    <img
      src={champIcon(id)}
      alt={name ?? ''}
      title={name}
      draggable={false}
      className={`object-cover ${round ? 'rounded-full' : 'rounded-md'} ${className}`}
    />
  )
}

export function ItemIcon({
  id,
  className = 'h-7 w-7'
}: {
  id: number
  className?: string
}): React.JSX.Element {
  const item = useGameData((s) => s.itemById.get(id))
  if (!id || !item)
    return <span className={`block rounded-md border border-line-soft bg-ink/60 ${className}`} />
  return (
    <img
      src={asset(item.iconPath)}
      alt={item.name}
      title={item.name}
      className={`rounded-md border border-black/40 ${className}`}
      draggable={false}
    />
  )
}

export function SpellIcon({
  id,
  className = 'h-5 w-5'
}: {
  id: number
  className?: string
}): React.JSX.Element {
  const spell = useGameData((s) => s.spellById.get(id))
  if (!spell) return <span className={`block rounded bg-ink-3 ${className}`} />
  return (
    <img
      src={asset(spell.iconPath)}
      alt={spell.name}
      title={spell.name}
      className={`rounded ${className}`}
      draggable={false}
    />
  )
}

export function PerkIcon({
  id,
  className = 'h-5 w-5'
}: {
  id: number
  className?: string
}): React.JSX.Element {
  const perk = useGameData((s) => s.perkById.get(id) ?? s.styleById.get(id))
  if (!perk) return <span className={`block rounded-full bg-ink-3 ${className}`} />
  return (
    <img
      src={asset(perk.iconPath)}
      alt={perk.name}
      title={perk.name}
      className={className}
      draggable={false}
    />
  )
}
