import { AnimatePresence, motion } from 'framer-motion'
import { playerName } from '@shared/aliases'
import type { ChampSelectSession, ChampSelectTrade } from '@shared/types'
import { champSplash, lcu } from '@renderer/lib/lcu'
import {
  allyPickOrder,
  cellView,
  localPlayer,
  nextActors,
  SWAP_PATH,
  swapList,
  type CellView,
  type SwapKind
} from '@renderer/lib/champSelect'
import { sfx } from '@renderer/lib/sfx'
import { useCustomRoles } from '@renderer/stores/customRoles'
import { useGameData } from '@renderer/stores/gameData'
import { toastError } from '@renderer/stores/toast'
import { SpellIcon } from '@renderer/components/ui/GameIcons'
import { RoleIcon } from '@renderer/components/ui/RoleIcon'
import { ROLE_LABEL, roleKey, type RoleKey } from '@renderer/components/ui/constants'
import { EASE } from '@renderer/components/fx/variants'

const STATE_LABEL: Record<CellView['state'], string> = {
  idle: '',
  banning: 'Baneando',
  picking: 'Eligiendo',
  hovering: 'Declarado',
  locked: ''
}

export interface SwapItem {
  kind: SwapKind
  swap: ChampSelectTrade
  /** texto del botón al pasar el ratón */
  tip: string
  role?: RoleKey
}

const SHOWN = ['AVAILABLE', 'SENT', 'DECLINED']

function SwapIcon({ item }: { item: SwapItem }): React.JSX.Element {
  if (item.kind === 'position' && item.role)
    return <RoleIcon role={item.role} className="h-3.5 w-3.5" />
  if (item.kind === 'pickOrder')
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-3.5 w-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" />
      </svg>
    )
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 8h14l-4-4M20 16H6l4 4" />
    </svg>
  )
}

/** Botones para pedir a un aliado cambiar campeón, rol o turno (como el cliente de LoL). */
function SwapActions({ items }: { items: SwapItem[] }): React.JSX.Element | null {
  const shown = items.filter((i) => SHOWN.includes(i.swap.state))
  return (
    <div className="absolute bottom-1.5 right-12 z-10 flex gap-1">
      <AnimatePresence>
        {shown.map((item) => {
          const { swap, kind } = item
          const sent = swap.state === 'SENT'
          const declined = swap.state === 'DECLINED'
          const canCancel = sent && kind !== 'trade'
          const tip = sent
            ? canCancel
              ? 'Petición enviada · clic para anular'
              : 'Petición enviada…'
            : declined
              ? 'Rechazado'
              : item.tip
          return (
            <motion.button
              key={kind}
              layout
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.4 }}
              whileHover={{ scale: 1.15, y: -2 }}
              whileTap={{ scale: 0.9 }}
              disabled={declined || (sent && !canCancel)}
              onMouseEnter={() => sfx.hover()}
              onClick={(e) => {
                e.stopPropagation()
                sfx.click()
                const action = sent ? 'cancel' : 'request'
                void lcu(
                  'POST',
                  `/lol-champ-select/v1/session/${SWAP_PATH[kind]}/${swap.id}/${action}`
                ).catch(toastError)
              }}
              className={`group/swap relative flex h-7 w-7 items-center justify-center rounded-full border bg-ink/80 ${
                declined
                  ? 'border-loss/70 bg-loss/25 text-loss'
                  : sent
                    ? 'border-arc/70 bg-arc/15 text-arc'
                    : 'border-gold/60 bg-ink/75 text-gold-hi hover:bg-gold hover:text-ink'
              }`}
            >
              {sent && (
                <motion.span
                  className="absolute -inset-[3px] rounded-full border-2 border-arc border-t-transparent"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
                />
              )}
              {declined ? <span className="text-xs font-bold">✕</span> : <SwapIcon item={item} />}
              <span className="pointer-events-none absolute bottom-full right-0 mb-1.5 whitespace-nowrap rounded-md border border-line bg-ink/95 px-2 py-1 font-ui text-[10px] font-semibold normal-case tracking-normal text-fg opacity-0 shadow-lg transition-opacity group-hover/swap:opacity-100">
                {tip}
              </span>
            </motion.button>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

function PlayerCard({
  view,
  side,
  index,
  swaps,
  next,
  name
}: {
  view: CellView
  side: 'ally' | 'enemy'
  index: number
  swaps?: SwapItem[]
  /** va justo después del turno actual ('pick' o 'ban') */
  next: string | null
  /** Riot ID o alias si el cliente lo oculta */
  name: string
}): React.JSX.Element {
  const champ = useGameData((s) => s.championById.get(view.championId))
  const { player, championId, state, isLocal } = view
  const active = state === 'picking' || state === 'banning'
  const locked = state === 'locked'
  const mirrored = side === 'enemy'
  const hiddenName = !player.gameName
  const accent = side === 'ally' ? 'var(--color-arc)' : 'var(--color-loss)'
  const customRole = useCustomRoles((st) => st.roles[player.summonerId])
  const role = roleKey(player.assignedPosition || customRole)

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, x: mirrored ? 60 : -60, rotateY: mirrored ? -25 : 25 }}
      animate={{ opacity: 1, x: 0, rotateY: 0, scale: active ? 1.03 : 1 }}
      transition={{ delay: 0.06 * index, duration: 0.55, ease: EASE }}
      style={{
        ['--hex-a' as string]: accent,
        ['--hex-b' as string]: side === 'ally' ? 'var(--color-gold-hi)' : '#ffb3bb'
      }}
      className={`group relative min-h-0 max-h-[120px] flex-1 rounded-xl ${active ? 'hex-border z-10' : ''} ${!active && next && !locked ? 'opacity-100 ring-1 ring-white/15' : ''}`}
    >
      <div
        className={`relative h-full overflow-hidden rounded-xl border bg-ink-2 ${isLocal ? 'border-gold/70' : 'border-line-soft'}`}
      >
        {/* Arte */}
        <AnimatePresence>
          {championId > 0 && (
            <motion.img
              key={`${championId}-${locked ? player.selectedSkinId : 0}`}
              src={champSplash(championId, locked ? player.selectedSkinId : undefined)}
              alt=""
              className={`absolute inset-y-0 h-full w-[78%] object-cover object-[50%_22%] ${mirrored ? 'left-0' : 'right-0'}`}
              initial={{ opacity: 0, scale: 1.3, x: mirrored ? -30 : 30 }}
              animate={{
                opacity: locked ? 1 : 0.5,
                scale: 1,
                x: 0,
                filter: locked ? 'saturate(1.1) brightness(1)' : 'saturate(0.3) brightness(0.8)'
              }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: EASE }}
            />
          )}
        </AnimatePresence>
        {!championId && role !== 'unselected' && (
          <RoleIcon
            role={role}
            className={`absolute top-1/2 h-20 w-20 -translate-y-1/2 text-white/[0.04] ${mirrored ? 'left-6' : 'right-6'}`}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(${mirrored ? '270deg' : '90deg'}, #0c1220 30%, rgb(12 18 32 / 0.6) 55%, transparent 90%)`
          }}
        />

        {/* Pulso del turno */}
        {active && (
          <motion.div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(ellipse at ${mirrored ? '0%' : '100%'} 50%, ${side === 'ally' ? 'rgb(95 212 230 / 0.25)' : 'rgb(255 93 108 / 0.25)'}, transparent 70%)`
            }}
            animate={{ opacity: [0.3, 1, 0.3] }}
            transition={{ duration: 1.6, repeat: Infinity }}
          />
        )}

        {/* Golpe al fijar: destello + barrido */}
        <AnimatePresence>
          {locked && (
            <motion.div
              key="flash"
              className="pointer-events-none absolute inset-0"
              initial={{ opacity: 1 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.9 }}
            >
              <div className="absolute inset-0 bg-gold-hi/40 mix-blend-overlay" />
              <motion.div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(100deg, transparent 30%, rgb(255 226 163 / 0.8) 50%, transparent 70%)'
                }}
                initial={{ x: mirrored ? '100%' : '-100%' }}
                animate={{ x: mirrored ? '-100%' : '100%' }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {isLocal && (
          <span
            className={`absolute inset-y-3 w-[3px] rounded-full bg-gold shadow-[0_0_10px_var(--color-gold)] ${mirrored ? 'right-0' : 'left-0'}`}
          />
        )}

        <div
          className={`relative flex h-full items-center gap-3 px-4 ${mirrored ? 'flex-row-reverse text-right' : ''}`}
        >
          <div className="flex min-w-0 flex-col">
            <span
              className={`flex items-center gap-1.5 ui-label text-[10px] text-muted ${mirrored ? 'flex-row-reverse' : ''}`}
            >
              {role !== 'unselected' && <RoleIcon role={role} className="h-3.5 w-3.5" />}
              {role !== 'unselected' ? ROLE_LABEL[role] : ''}
              {STATE_LABEL[state] && (
                <span style={{ color: accent }} className="flex items-center gap-0.5">
                  · {STATE_LABEL[state]}
                  {active &&
                    [0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className="typing-dot"
                        style={{ animationDelay: `${i * 0.2}s` }}
                      >
                        .
                      </span>
                    ))}
                </span>
              )}
            </span>
            <span
              className={`truncate font-ui text-[15px] font-semibold ${isLocal ? 'text-gold-hi' : hiddenName ? 'italic text-muted' : 'text-fg'}`}
            >
              {name}
              {isLocal && (
                <span className="ml-1.5 rounded bg-gold/20 px-1 text-[9px] uppercase tracking-wider text-gold">
                  Tú
                </span>
              )}
            </span>
            <AnimatePresence mode="wait">
              <motion.span
                key={champ?.id ?? 0}
                initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -6 }}
                className={`truncate font-display text-[15px] font-bold tracking-wide ${locked ? 'text-gold-gradient' : 'text-muted'}`}
              >
                {champ?.name ?? ''}
              </motion.span>
            </AnimatePresence>
          </div>
          {(side === 'ally' || locked) && player.spell1Id > 0 && (
            <div className={`flex flex-col gap-1 ${mirrored ? 'mr-auto' : 'ml-auto'}`}>
              <SpellIcon id={player.spell1Id} className="h-6 w-6 border border-black/40" />
              <SpellIcon id={player.spell2Id} className="h-6 w-6 border border-black/40" />
            </div>
          )}
        </div>
        {/* Quién elige ahora y quién va después, bien visible */}
        <AnimatePresence>
          {active && (
            <motion.span
              key="now"
              initial={{ opacity: 0, y: -8, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className={`absolute top-1.5 z-10 rounded-full px-2 py-0.5 font-ui text-[10px] font-black uppercase tracking-wider text-ink shadow-[0_0_14px_var(--hex-a)] ${mirrored ? 'left-2' : 'right-2'}`}
              style={{ background: accent }}
            >
              {state === 'banning' ? 'Baneando ahora' : 'Eligiendo ahora'}
            </motion.span>
          )}
          {!active && next && !locked && (
            <motion.span
              key="next"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={`absolute top-1.5 z-10 rounded-full border bg-ink/80 px-2 py-0.5 font-ui text-[10px] font-bold uppercase tracking-wider ${mirrored ? 'left-2' : 'right-2'}`}
              style={{ borderColor: accent, color: accent }}
            >
              {next === 'ban' ? 'Banea después' : 'Elige después'}
            </motion.span>
          )}
        </AnimatePresence>
        {swaps && swaps.length > 0 && <SwapActions items={swaps} />}
      </div>
    </motion.div>
  )
}

export function TeamColumn({
  session,
  side
}: {
  session: ChampSelectSession
  side: 'ally' | 'enemy'
}): React.JSX.Element {
  const players = side === 'ally' ? session.myTeam : session.theirTeam
  const me = localPlayer(session)
  const order = allyPickOrder(session)
  const myRole = roleKey(me?.assignedPosition)
  const upcoming = nextActors(session)

  const swapsFor = (cellId: number): SwapItem[] | undefined => {
    if (side !== 'ally' || !me || cellId === me.cellId) return undefined
    const other = session.myTeam.find((p) => p.cellId === cellId)
    const theirRole = roleKey(other?.assignedPosition)
    const items: SwapItem[] = []
    const find = (kind: SwapKind): ChampSelectTrade | undefined =>
      swapList(session, kind).find((t) => t.cellId === cellId)
    const turn = find('pickOrder')
    if (turn)
      items.push({
        kind: 'pickOrder',
        swap: turn,
        tip: `Cambiar turno · tú elegirías ${order.get(cellId) ?? '?'}.º (ahora ${order.get(me.cellId) ?? '?'}.º)`
      })
    const pos = find('position')
    if (pos)
      items.push({
        kind: 'position',
        swap: pos,
        role: theirRole,
        tip: `Cambiar rol · tú irías ${ROLE_LABEL[theirRole]} (ahora ${ROLE_LABEL[myRole]})`
      })
    const trade = find('trade')
    if (trade) items.push({ kind: 'trade', swap: trade, tip: 'Intercambiar campeón' })
    return items
  }

  return (
    <div className="flex h-full w-[300px] shrink-0 flex-col gap-2 [perspective:1000px]">
      {players.map((p, i) => (
        <PlayerCard
          key={side === 'ally' && p.puuid ? p.puuid : p.cellId}
          view={cellView(session, p)}
          side={side}
          index={i}
          swaps={swapsFor(p.cellId)}
          next={upcoming.cells.has(p.cellId) ? upcoming.type : null}
          name={playerName(session, p)}
        />
      ))}
    </div>
  )
}
