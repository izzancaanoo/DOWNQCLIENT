import { useEffect, useRef, useState } from 'react'
import { useMemberName } from '@renderer/lib/names'
import { AnimatePresence, motion } from 'framer-motion'
import type { LobbyMember } from '@shared/types'
import { clock, queueName, QUEUE_CARDS } from '@renderer/lib/queues'
import { champSplash } from '@renderer/lib/lcu'
import { sfx } from '@renderer/lib/sfx'
import { useLobby } from '@renderer/stores/lobby'
import { useLcu } from '@renderer/stores/lcu'
import { useBackdrop } from '@renderer/stores/ui'
import { Button } from '@renderer/components/ui/Button'
import { Avatar } from '@renderer/components/ui/Avatar'
import { RoleIcon } from '@renderer/components/ui/RoleIcon'
import { ROLE_LABEL, roleKey, type RoleKey } from '@renderer/components/ui/constants'
import { Rings } from '@renderer/components/fx/motion'
import { EASE } from '@renderer/components/fx/variants'
import { IconPlus } from '@renderer/components/icons'
import { InvitePanel } from './InvitePanel'

const ROLES: RoleKey[] = ['top', 'jungle', 'middle', 'bottom', 'utility', 'fill']
const toLcu = (r: RoleKey): string => r.toUpperCase()

function RolePicker({
  value,
  exclude,
  onPick,
  onClose
}: {
  value: string
  exclude?: string
  onPick: (r: string) => void
  onClose: () => void
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const close = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [onClose])
  return (
    <motion.div
      ref={ref}
      className="glass absolute bottom-[calc(100%+10px)] left-1/2 z-30 flex -translate-x-1/2 gap-1.5 rounded-2xl p-2 shadow-2xl"
      initial={{ opacity: 0, y: 10, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.95 }}
    >
      {ROLES.map((r, i) => {
        const disabled = exclude === toLcu(r) && r !== 'fill'
        const active = roleKey(value) === r
        return (
          <motion.button
            key={r}
            disabled={disabled}
            onClick={() => onPick(toLcu(r))}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
            whileHover={{ y: -3, scale: 1.08 }}
            className={`flex w-16 flex-col items-center gap-1 rounded-xl py-2 transition-colors disabled:opacity-25 ${
              active ? 'bg-gold/20 text-gold-hi' : 'text-muted hover:bg-white/5 hover:text-fg'
            }`}
          >
            <RoleIcon role={r} className="h-7 w-7" />
            <span className="font-ui text-[10px] font-semibold uppercase tracking-wider">
              {ROLE_LABEL[r]}
            </span>
          </motion.button>
        )
      })}
    </motion.div>
  )
}

function MemberCard({
  m,
  isLocal,
  positions,
  index
}: {
  m: LobbyMember
  isLocal: boolean
  positions: boolean
  index: number
}): React.JSX.Element {
  const setPositions = useLobby((s) => s.setPositions)
  const [open, setOpen] = useState<0 | 1 | 2>(0)
  const first = m.firstPositionPreference
  const second = m.secondPositionPreference
  const pick = (slot: 1 | 2, r: string): void => {
    sfx.select()
    setOpen(0)
    if (slot === 1) void setPositions(r, r === second ? first : second)
    else void setPositions(first, r)
  }
  const { name, tag } = useMemberName(m)
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 40, rotateX: -25 }}
      animate={{ opacity: 1, y: 0, rotateX: 0 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ delay: index * 0.08, duration: 0.6, ease: EASE }}
      // Con el selector de rol abierto la tarjeta va por encima de las de al lado: el menú es
      // más ancho que ella y, si no, los clics acababan en «Invitar» del hueco vecino.
      style={{ zIndex: open ? 30 : undefined }}
      className={`relative flex h-[360px] w-[210px] flex-col items-center overflow-visible rounded-[20px] border p-5 [transform-style:preserve-3d] ${
        isLocal
          ? 'border-gold/50 bg-[linear-gradient(180deg,rgb(226_182_92/0.16),rgb(12_18_32/0.85)_45%)]'
          : 'border-line bg-[linear-gradient(180deg,rgb(95_212_230/0.1),rgb(12_18_32/0.85)_45%)]'
      }`}
    >
      {/* Estandarte */}
      <div className="absolute inset-x-6 top-0 h-24 rounded-b-[40px] bg-[linear-gradient(180deg,rgb(226_182_92/0.25),transparent)]" />
      {m.isLeader && (
        <motion.span
          className="absolute -top-3 rounded-full border border-gold/60 bg-ink px-2.5 py-0.5 font-ui text-[10px] font-bold uppercase tracking-[0.2em] text-gold-hi"
          initial={{ y: -10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.4 + index * 0.08 }}
        >
          ♛ Líder
        </motion.span>
      )}
      <motion.div className="relative mt-4" whileHover={{ scale: 1.06, rotate: 2 }}>
        <motion.span
          className="absolute -inset-3 rounded-full"
          style={{
            background:
              'conic-gradient(from 0deg, transparent, rgb(226 182 92 / 0.6), transparent 40%)'
          }}
          animate={{ rotate: 360 }}
          transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
        />
        <Avatar icon={m.summonerIconId} size={96} level={m.summonerLevel} />
      </motion.div>
      <div
        className={`mt-5 max-w-full truncate font-display text-lg font-bold ${isLocal ? 'text-gold-hi' : 'text-fg'}`}
      >
        {name}
      </div>
      {tag && <div className="font-ui text-xs text-muted">#{tag}</div>}

      {positions && (
        <div className="relative mt-auto flex gap-3">
          {([1, 2] as const).map((slot) => {
            const value = slot === 1 ? first : second
            const k = roleKey(value)
            const disabled = slot === 2 && roleKey(first) === 'fill'
            return (
              <div key={slot} className="relative">
                <motion.button
                  disabled={!isLocal || disabled}
                  onClick={() => {
                    sfx.click()
                    setOpen(open === slot ? 0 : slot)
                  }}
                  whileHover={isLocal ? { y: -3 } : undefined}
                  className={`flex h-16 w-16 flex-col items-center justify-center gap-0.5 rounded-xl border transition-colors disabled:cursor-default ${
                    k === 'unselected'
                      ? 'border-dashed border-gold/40 text-gold/60'
                      : slot === 1
                        ? 'border-gold/60 bg-gold/10 text-gold-hi'
                        : 'border-arc/40 bg-arc/5 text-arc'
                  } ${isLocal && !disabled ? 'hover:border-gold' : ''} ${disabled ? 'opacity-30' : ''}`}
                >
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={k}
                      initial={{ scale: 0.4, rotate: -40, opacity: 0 }}
                      animate={{ scale: 1, rotate: 0, opacity: 1 }}
                      exit={{ scale: 0.4, opacity: 0 }}
                    >
                      <RoleIcon role={k} className="h-7 w-7" />
                    </motion.span>
                  </AnimatePresence>
                  <span className="font-ui text-[9px] font-bold uppercase tracking-wider">
                    {slot === 1 ? '1ª' : '2ª'}
                  </span>
                </motion.button>
                <AnimatePresence>
                  {open === slot && (
                    <RolePicker
                      value={value}
                      exclude={slot === 2 ? first : undefined}
                      onPick={(r) => pick(slot, r)}
                      onClose={() => setOpen(0)}
                    />
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      )}
      {isLocal && positions && roleKey(first) === 'unselected' && (
        <motion.span
          className="absolute -bottom-7 font-ui text-[11px] text-gold"
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.6, repeat: Infinity }}
        >
          ↑ Elige tus posiciones
        </motion.span>
      )}
    </motion.div>
  )
}

function EmptySlot({
  index,
  onInvite,
  pending
}: {
  index: number
  onInvite: () => void
  pending?: string
}): React.JSX.Element {
  return (
    <motion.button
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.6, ease: EASE }}
      whileHover={{ y: -6, scale: 1.02 }}
      onClick={onInvite}
      className="group flex h-[360px] w-[210px] flex-col items-center justify-center gap-3 rounded-[20px] border border-dashed border-line text-muted transition-colors hover:border-gold/60 hover:bg-gold/[0.04] hover:text-gold-hi"
    >
      {pending ? (
        <>
          <motion.span
            className="h-12 w-12 rounded-full border-2 border-arc border-t-transparent"
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
          />
          <span className="font-ui text-xs">Invitado: {pending}</span>
        </>
      ) : (
        <>
          <motion.span
            className="flex h-14 w-14 items-center justify-center rounded-full border border-current"
            animate={{ scale: [1, 1.08, 1] }}
            transition={{ duration: 2, repeat: Infinity }}
          >
            <IconPlus className="h-6 w-6" />
          </motion.span>
          <span className="font-ui text-xs font-semibold uppercase tracking-[0.2em]">Invitar</span>
        </>
      )}
    </motion.button>
  )
}

interface Penalty {
  key: string
  who: string
  reason: string
  /** segundos que quedan (0 si no se sabe) */
  left: number
  lowPriority?: boolean
}

const PENALTY_REASON: Record<string, string> = {
  QUEUE_DODGER: 'por esquivar una selección de campeones',
  LEAVER_BUSTED: 'por abandonar partidas',
  LEAVER_BUSTER_TAINTED_WARNING: 'por abandonar partidas'
}

/** Retrasos de cola de la sala (quién los tiene y cuánto les queda), con cuenta atrás. */
function usePenalties(): Penalty[] {
  const { lobby, search, searchState, searchStateAt } = useLobby()
  const [now, setNow] = useState(() => Date.now())
  const errors = [...(searchState?.errors ?? []), ...(search?.errors ?? [])]
  const low = search?.lowPriorityData ?? searchState?.lowPriorityData
  const active = errors.length > 0 || (low?.penaltyTimeRemaining ?? 0) > 0
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [active])

  const name = (id: number): string => {
    if (id && id === lobby?.localMember?.summonerId) return 'Tú'
    const m = lobby?.members.find((x) => x.summonerId === id)
    return m?.gameName || m?.summonerName || 'Un miembro de la sala'
  }
  const elapsed = Math.max(0, (now - searchStateAt) / 1000)
  const list: Penalty[] = []
  const seen = new Set<string>()
  for (const e of errors) {
    const key = `${e.errorType}:${e.penalizedSummonerId}`
    if (seen.has(key)) continue
    seen.add(key)
    const left = Math.max(0, (e.penaltyTimeRemaining ?? 0) - elapsed)
    if (e.penaltyTimeRemaining > 0 && left <= 0) continue
    list.push({
      key,
      who: name(e.penalizedSummonerId),
      reason: PENALTY_REASON[e.errorType] ?? e.message ?? e.errorType,
      left
    })
  }
  if (low && low.penaltyTimeRemaining > 0) {
    const left = Math.max(0, low.penaltyTimeRemaining - elapsed)
    if (left > 0)
      list.push({
        key: 'low',
        who: low.penalizedSummonerIds.map(name).join(', ') || 'Un miembro de la sala',
        reason: 'cola de baja prioridad por abandonar partidas',
        left,
        lowPriority: true
      })
  }
  return list
}

function PenaltyList({ items }: { items: Penalty[] }): React.JSX.Element {
  return (
    <div className="flex max-w-[520px] flex-col gap-1.5">
      {items.map((p) => (
        <motion.div
          key={p.key}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 rounded-xl border border-loss/40 bg-loss/10 px-3 py-1.5 font-ui text-xs"
        >
          <span className="text-base">⏳</span>
          <span className="min-w-0 flex-1 text-fg">
            <b className="text-loss">{p.who}</b> {p.who === 'Tú' ? 'tienes' : 'tiene'} retraso de
            cola {p.reason}
          </span>
          {p.left > 0 && (
            <span className="font-display text-base font-bold tabular-nums text-loss">
              {clock(p.left)}
            </span>
          )}
        </motion.div>
      ))}
    </div>
  )
}

function SearchPanel(): React.JSX.Element {
  const { lobby, search, startSearch, cancelSearch } = useLobby()
  const phase = useLcu((s) => s.phase)
  const searching = phase === 'Matchmaking' && search?.searchState === 'Searching'
  const leader = !!lobby?.localMember?.isLeader
  const penalties = usePenalties()
  // La baja prioridad no impide buscar: se espera dentro de la cola.
  const blocking = penalties.filter((p) => !p.lowPriority)
  const wait = Math.max(0, ...blocking.map((p) => p.left))
  const can = !!lobby?.canStartActivity && leader && !blocking.length
  return (
    <div className="relative flex min-h-36 items-center justify-center">
      <AnimatePresence mode="wait">
        {searching && search ? (
          <motion.div
            key="searching"
            className="relative flex items-center gap-10"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
          >
            <div className="relative flex h-32 w-32 items-center justify-center">
              <Rings size={128} />
              <div className="text-center">
                <div className="font-display text-3xl font-bold tabular-nums text-gold-hi">
                  {clock(search.timeInQueue)}
                </div>
                <div className="font-ui text-[10px] uppercase tracking-[0.2em] text-muted">
                  est. {clock(search.estimatedQueueTime)}
                </div>
              </div>
            </div>
            <div>
              <motion.div className="font-display text-2xl font-bold text-shimmer">
                Buscando partida
              </motion.div>
              <div className="mt-1 flex gap-1 font-ui text-sm text-muted">
                {queueName(lobby?.gameConfig.queueId)}
                {[0, 1, 2].map((i) => (
                  <span key={i} className="typing-dot" style={{ animationDelay: `${i * 0.2}s` }}>
                    .
                  </span>
                ))}
              </div>
              {penalties.length > 0 && (
                <div className="mt-2">
                  <PenaltyList items={penalties} />
                </div>
              )}
              <Button
                variant="danger"
                size="sm"
                className="mt-3"
                onClick={() => void cancelSearch()}
              >
                Salir de la cola
              </Button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="idle"
            className="flex flex-col items-center gap-2"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <motion.div
              animate={can ? { scale: [1, 1.03, 1] } : {}}
              transition={{ duration: 2.2, repeat: Infinity }}
            >
              <Button
                variant="hextech"
                size="xl"
                className="min-w-80"
                disabled={!can}
                onClick={() => void startSearch()}
              >
                {blocking.length && wait > 0 ? `Disponible en ${clock(wait)}` : 'Buscar partida'}
              </Button>
            </motion.div>
            {penalties.length > 0 && <PenaltyList items={penalties} />}
            {!can && !blocking.length && (
              <span className="font-ui text-xs text-muted">
                {!leader
                  ? 'Solo el líder de la sala puede buscar partida'
                  : 'Todos los jugadores deben elegir sus posiciones'}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function LobbyView(): React.JSX.Element {
  const { lobby, leave } = useLobby()
  const summoner = useLcu((s) => s.summoner)
  const [inviting, setInviting] = useState(false)
  const card = QUEUE_CARDS.find((q) => q.id === lobby?.gameConfig.queueId)
  useBackdrop(card ? champSplash(card.art) : undefined, 0.3, 'arc')
  if (!lobby) return <div />

  const max = lobby.gameConfig.maxLobbySize
  const members = lobby.members
  const pending = lobby.invitations.filter((i) => i.state === 'Pending')
  const slots = Math.max(0, max - members.length)

  return (
    <div className="relative flex h-full flex-col px-10 py-7">
      <div className="flex items-start justify-between">
        <div>
          <motion.div
            className="ui-label text-arc"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
          >
            Sala · {card?.subtitle}
          </motion.div>
          <motion.h1
            className="font-display text-4xl font-bold text-gold-gradient"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {queueName(lobby.gameConfig.queueId)}
          </motion.h1>
          <div className="mt-1 font-ui text-xs text-muted">
            {members.length}/{max} jugadores · Grieta del Invocador
          </div>
        </div>
        <div className="flex gap-3">
          <Button variant="arc" size="sm" onClick={() => setInviting((v) => !v)}>
            Invitar amigos
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void leave()}>
            Salir de la sala
          </Button>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center gap-5 [perspective:1200px]">
        <AnimatePresence>
          {members.map((m, i) => (
            <MemberCard
              key={m.summonerId}
              m={m}
              index={i}
              isLocal={m.summonerId === summoner?.summonerId}
              positions={lobby.gameConfig.showPositionSelector}
            />
          ))}
          {Array.from({ length: slots }, (_, i) => (
            <EmptySlot
              key={`empty-${i}`}
              index={members.length + i}
              pending={pending[i]?.toSummonerName}
              onInvite={() => setInviting(true)}
            />
          ))}
        </AnimatePresence>
      </div>

      <SearchPanel />

      <AnimatePresence>
        {inviting && <InvitePanel onClose={() => setInviting(false)} />}
      </AnimatePresence>
    </div>
  )
}
