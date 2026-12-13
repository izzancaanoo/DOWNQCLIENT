import { useEffect, useMemo, useRef, useState } from 'react'
import { isSystemChat } from '@shared/chat'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import type { Friend } from '@shared/types'
import { normalize } from '@renderer/lib/champSelect'
import { sfx } from '@renderer/lib/sfx'
import { useSocial } from '@renderer/stores/social'
import { useLobby } from '@renderer/stores/lobby'
import { useLcu } from '@renderer/stores/lcu'
import { useBackdrop, useUi } from '@renderer/stores/ui'
import { Avatar } from '@renderer/components/ui/Avatar'
import { STATUS_COLOR } from '@renderer/components/ui/constants'
import { Button } from '@renderer/components/ui/Button'
import { TIER_LABEL } from '@renderer/components/ui/constants'
import { PageHeader } from '@renderer/components/fx/motion'
import { Crest } from '@renderer/components/brand/Crest'
import { IconChevron, IconPlus, IconSearch, IconTrash } from '@renderer/components/icons'
import { friendStatusText, statusGroup } from './status'

const GROUPS = [
  { id: 'online', label: 'En línea' },
  { id: 'ingame', label: 'En partida' },
  { id: 'away', label: 'Ausentes' },
  { id: 'offline', label: 'Desconectados' }
] as const

const AVAILABILITY = [
  { id: 'chat', label: 'Conectado' },
  { id: 'away', label: 'Ausente' },
  { id: 'offline', label: 'Invisible' }
]

function MeCard(): React.JSX.Element {
  const { me, setAvailability, setStatusMessage } = useSocial()
  const summoner = useLcu((s) => s.summoner)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  if (!me || !summoner) return <div className="skeleton h-20 rounded-xl" />
  return (
    <div className="relative flex items-center gap-3 rounded-xl border border-gold/30 bg-gold/[0.06] p-3">
      <Avatar icon={summoner.profileIconId} size={46} status={me.availability} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-ui text-sm font-bold text-gold-hi">{summoner.gameName}</div>
        {editing ? (
          <input
            autoFocus
            value={text}
            maxLength={60}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => {
              setEditing(false)
              void setStatusMessage(text)
            }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            className="w-full rounded bg-ink/60 px-1.5 py-0.5 text-xs focus:outline-none"
          />
        ) : (
          <button
            onClick={() => {
              setText(me.statusMessage)
              setEditing(true)
            }}
            className="max-w-full truncate text-left text-xs text-muted hover:text-fg"
          >
            {me.statusMessage || 'Escribe un mensaje de estado…'}
          </button>
        )}
      </div>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 rounded-full border border-line-soft px-2 py-1 font-ui text-[10px] uppercase tracking-wider text-muted hover:text-fg"
      >
        <span
          className="h-2 w-2 rounded-full"
          style={{ background: STATUS_COLOR[me.availability] }}
        />
        <IconChevron className="h-3 w-3" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            className="glass absolute right-2 top-[calc(100%+6px)] z-20 w-40 rounded-xl p-1 shadow-2xl"
            initial={{ opacity: 0, y: -6, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.95 }}
          >
            {AVAILABILITY.map((a) => (
              <li key={a.id}>
                <button
                  onClick={() => {
                    setOpen(false)
                    void setAvailability(a.id)
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-ui text-sm hover:bg-white/5"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: STATUS_COLOR[a.id] }}
                  />
                  {a.label}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

function FriendRow({
  f,
  active,
  unread,
  onOpen
}: {
  f: Friend
  active: boolean
  unread: number
  onOpen: () => void
}): React.JSX.Element {
  const offline = f.availability === 'offline'
  return (
    <motion.li
      layout="position"
      layoutId={`friend-${f.id}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <button
        onClick={onOpen}
        onMouseEnter={() => sfx.hover()}
        className={`group relative flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
          active ? 'bg-gold/[0.12]' : 'hover:bg-white/[0.05]'
        } ${offline ? 'opacity-55' : ''}`}
      >
        {active && (
          <motion.span
            layoutId="friend-active"
            className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-gold"
          />
        )}
        <Avatar icon={f.icon} size={38} status={f.availability} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className={`truncate font-ui text-sm font-semibold ${active ? 'text-gold-hi' : ''}`}
            >
              {f.gameName}
            </span>
            <span className="text-[10px] text-muted">#{f.gameTag}</span>
          </div>
          <div
            className={`truncate text-[11px] ${statusGroup(f) === 'ingame' ? 'text-arc' : 'text-muted'}`}
          >
            {friendStatusText(f)}
          </div>
        </div>
        <AnimatePresence>
          {unread > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              className="flex h-5 min-w-5 items-center justify-center rounded-full bg-loss px-1.5 font-ui text-[10px] font-bold text-white"
            >
              {unread}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
    </motion.li>
  )
}

function Chat({ friend }: { friend: Friend }): React.JSX.Element {
  const { messages, me, send, remove } = useSocial()
  const lobby = useLobby((s) => s.lobby)
  const invite = useLobby((s) => s.invite)
  const [text, setText] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const list = (messages[friend.id] ?? []).filter((m) => !isSystemChat(m))

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [list.length])

  const submit = (): void => {
    const body = text.trim()
    if (!body) return
    sfx.click()
    setText('')
    void send(friend.id, body)
  }

  const canInvite =
    lobby &&
    friend.availability === 'chat' &&
    !(lobby.members ?? []).some((m) => m.summonerId === friend.summonerId)

  return (
    <motion.div
      key={friend.id}
      className="flex h-full flex-col"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.3 }}
    >
      <div className="flex items-center gap-4 border-b border-line-soft px-6 py-4">
        <Avatar
          icon={friend.icon}
          size={52}
          status={friend.availability}
          level={Number(friend.lol.level) || undefined}
        />
        <div className="min-w-0 flex-1">
          <div className="font-display text-xl font-bold text-gold-gradient">
            {friend.gameName}{' '}
            <span className="font-ui text-sm font-normal text-muted">#{friend.gameTag}</span>
          </div>
          <div className="font-ui text-xs text-muted">
            {friendStatusText(friend)}
            {friend.lol.rankedLeagueTier && (
              <span className="text-gold/80">
                {' '}
                · {TIER_LABEL[friend.lol.rankedLeagueTier] ?? friend.lol.rankedLeagueTier}{' '}
                {friend.lol.rankedLeagueDivision}
              </span>
            )}
          </div>
        </div>
        {canInvite && (
          <Button size="sm" variant="arc" onClick={() => void invite(friend.summonerId)}>
            Invitar a la sala
          </Button>
        )}
        <button
          onClick={() => void remove(friend.id)}
          className="rounded-full p-2 text-muted transition-colors hover:bg-loss/10 hover:text-loss"
          title="Eliminar amigo"
        >
          <IconTrash className="h-4 w-4" />
        </button>
      </div>

      <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-6 py-5">
        {!list.length && (
          <p className="m-auto text-sm text-muted">Todavía no habéis hablado. ¡Rompe el hielo!</p>
        )}
        <AnimatePresence initial={false}>
          {list.map((m, i) => {
            const mine = m.fromId === me?.id
            const prev = list[i - 1]
            const grouped = prev && prev.fromId === m.fromId
            return (
              <motion.div
                key={m.id}
                layout
                initial={{ opacity: 0, y: 14, scale: 0.92, originX: mine ? 1 : 0 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                className={`flex max-w-[70%] flex-col ${mine ? 'self-end items-end' : 'self-start items-start'} ${grouped ? '' : 'mt-2'}`}
              >
                <div
                  className={`select-text rounded-2xl px-4 py-2 text-sm leading-relaxed ${
                    mine
                      ? 'rounded-br-md bg-[linear-gradient(135deg,#f0cd83,#c9993f)] text-[#1a1205]'
                      : 'rounded-bl-md border border-line-soft bg-ink-3/90 text-fg'
                  }`}
                >
                  {m.body}
                </div>
                {!list[i + 1] || list[i + 1].fromId !== m.fromId ? (
                  <span className="mt-0.5 px-1 text-[10px] text-muted">
                    {new Date(m.timestamp).toLocaleTimeString('es-ES', {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                ) : null}
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>

      <div className="border-t border-line-soft p-4">
        <div className="flex items-center gap-2 rounded-full border border-line bg-ink/70 py-1.5 pl-5 pr-1.5 transition-colors focus-within:border-gold/70">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder={
              friend.availability === 'offline'
                ? `${friend.gameName} está desconectado`
                : `Escribe a ${friend.gameName}…`
            }
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          <Button size="sm" onClick={submit} disabled={!text.trim()} silent>
            Enviar
          </Button>
        </div>
      </div>
    </motion.div>
  )
}

/** Solicitudes de amistad recibidas, con aceptar y rechazar. */
function Requests(): React.JSX.Element | null {
  const requests = useSocial((s) => s.requests)
  const answer = useSocial((s) => s.answerRequest)
  if (!requests.length) return null
  return (
    <div className="flex flex-col gap-1.5 rounded-2xl border border-gold/40 bg-gold/[0.06] p-2.5">
      <div className="ui-label px-1 text-[10px] text-gold-hi">
        Solicitudes de amistad · {requests.length}
      </div>
      <AnimatePresence initial={false}>
        {requests.map((r) => (
          <motion.div
            key={r.puuid}
            layout
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-2 rounded-xl bg-ink/60 px-2 py-1.5"
          >
            <Avatar icon={r.icon ?? 29} size={30} />
            <div className="min-w-0 flex-1 truncate font-ui text-sm font-semibold">
              {r.gameName}
              <span className="font-normal text-muted">#{r.gameTag}</span>
            </div>
            <button
              onClick={() => void answer(r, true)}
              title="Aceptar"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-win/60 text-win hover:bg-win/15"
            >
              ✓
            </button>
            <button
              onClick={() => void answer(r, false)}
              title="Rechazar"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-loss/60 text-loss hover:bg-loss/15"
            >
              ✕
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

export function Friends(): React.JSX.Element {
  const { friends, groups, active, open, unread, addFriend } = useSocial()
  const { chatWith } = useUi()
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [riotId, setRiotId] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({ offline: true })
  useBackdrop(undefined, 0.3, 'arc')

  useEffect(() => {
    if (chatWith) {
      void open(chatWith)
      useUi.setState({ chatWith: null })
    }
  }, [chatWith, open])

  const filtered = useMemo(
    () => friends.filter((f) => !query || normalize(f.gameName).includes(normalize(query))),
    [friends, query]
  )
  const activeFriend = friends.find((f) => f.id === active)

  // Carpetas del cliente de LoL (si las tienes); si no, por estado como antes.
  const sections = useMemo(() => {
    const ORDER = { online: 0, ingame: 1, away: 2, offline: 3 }
    const byStatus = (a: Friend, b: Friend): number =>
      ORDER[statusGroup(a)] - ORDER[statusGroup(b)] || a.gameName.localeCompare(b.gameName)
    const custom = groups.filter((g) => !g.name.startsWith('**') && !g.isMetaGroup)
    if (!custom.length) {
      return GROUPS.map((g) => ({
        id: g.id as string,
        label: g.label as string,
        list: filtered.filter((f) => statusGroup(f) === g.id),
        total: 0
      }))
    }
    const groupOf = (f: Friend): number => {
      const id = f.displayGroupId ?? f.groupId ?? 0
      return custom.some((g) => g.id === id) ? id : -1
    }
    const ordered = [...custom].sort(
      (a, b) => a.priority - b.priority || a.name.localeCompare(b.name)
    )
    const folder = (
      id: number,
      label: string
    ): { id: string; label: string; list: Friend[]; total: number } => {
      const all = filtered.filter((f) => groupOf(f) === id)
      return {
        id: `g${id}`,
        label,
        list: all.filter((f) => statusGroup(f) !== 'offline').sort(byStatus),
        total: all.length
      }
    }
    return [
      ...ordered.map((g) => folder(g.id, g.name)),
      folder(-1, 'General'),
      {
        id: 'offline',
        label: 'Desconectados',
        list: filtered.filter((f) => statusGroup(f) === 'offline').sort(byStatus),
        total: 0
      }
    ]
  }, [filtered, groups])

  const submitAdd = (): void => {
    const [name, tag] = riotId.split('#')
    if (!name?.trim()) return
    void addFriend(name.trim(), (tag ?? 'EUW').trim())
    setRiotId('')
    setAdding(false)
  }

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col gap-5 px-10 py-8">
      <PageHeader eyebrow="Social" title="Amigos">
        <span className="font-ui text-sm text-muted">
          <span className="font-bold text-win">
            {friends.filter((f) => f.availability !== 'offline').length}
          </span>{' '}
          conectados de {friends.length}
        </span>
      </PageHeader>

      <div className="grid min-h-0 flex-1 grid-cols-[360px_1fr] gap-5">
        <div className="glass flex min-h-0 flex-col gap-3 rounded-[18px] p-4">
          <MeCard />
          <div className="flex gap-2">
            <label className="flex h-9 flex-1 items-center gap-2 rounded-full border border-line bg-ink/70 px-3 focus-within:border-gold/70">
              <IconSearch className="h-4 w-4 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar"
                className="w-full bg-transparent font-ui text-sm focus:outline-none"
              />
            </label>
            <motion.button
              whileHover={{ rotate: 90, scale: 1.1 }}
              onClick={() => setAdding((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/50 text-gold-hi hover:bg-gold/10"
              title="Añadir amigo"
            >
              <IconPlus className="h-4 w-4" />
            </motion.button>
          </div>
          <AnimatePresence>
            {adding && (
              <motion.div
                className="flex gap-2 overflow-hidden"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
              >
                <input
                  autoFocus
                  value={riotId}
                  onChange={(e) => setRiotId(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && submitAdd()}
                  placeholder="Nombre#TAG"
                  className="flex-1 rounded-full border border-line bg-ink/70 px-4 py-2 font-ui text-sm focus:border-gold/70 focus:outline-none"
                />
                <Button size="sm" onClick={submitAdd}>
                  Añadir
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
          <Requests />

          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
            <LayoutGroup>
              {sections.map((g) => {
                const list = g.list
                if (!list.length && !g.total) return null
                return (
                  <div key={g.id} className="mb-2">
                    <button
                      onClick={() => setCollapsed({ ...collapsed, [g.id]: !collapsed[g.id] })}
                      className="flex w-full items-center gap-2 px-1 py-1.5 ui-label text-[10px] text-muted hover:text-fg"
                    >
                      <IconChevron
                        className={`h-3 w-3 transition-transform ${collapsed[g.id] ? '-rotate-90' : ''}`}
                      />
                      {g.label}
                      <span className="text-fg/60">
                        {g.total ? `${list.length}/${g.total}` : list.length}
                      </span>
                    </button>
                    <AnimatePresence initial={false}>
                      {!collapsed[g.id] && (
                        <motion.ul
                          className="overflow-hidden"
                          initial={{ height: 0 }}
                          animate={{ height: 'auto' }}
                          exit={{ height: 0 }}
                        >
                          <AnimatePresence initial={false}>
                            {list.map((f) => (
                              <FriendRow
                                key={f.id}
                                f={f}
                                active={f.id === active}
                                unread={unread[f.id] ?? 0}
                                onOpen={() => void open(f.id)}
                              />
                            ))}
                          </AnimatePresence>
                        </motion.ul>
                      )}
                    </AnimatePresence>
                  </div>
                )
              })}
            </LayoutGroup>
          </div>
        </div>

        <div className="glass min-h-0 overflow-hidden rounded-[18px]">
          <AnimatePresence mode="wait">
            {activeFriend ? (
              <Chat key={activeFriend.id} friend={activeFriend} />
            ) : (
              <motion.div
                key="empty"
                className="flex h-full flex-col items-center justify-center gap-4"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <motion.div
                  animate={{ y: [0, -8, 0] }}
                  transition={{ duration: 3, repeat: Infinity }}
                  className="opacity-60"
                >
                  <Crest size={90} />
                </motion.div>
                <p className="font-ui text-sm text-muted">Elige un amigo para empezar a chatear</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
