import { useMemo, useState } from 'react'
import { MemberName } from '@renderer/components/ui/MemberName'
import { AnimatePresence, motion } from 'framer-motion'
import type { LobbyMember } from '@shared/types'
import { describeCustom } from '@shared/customGame'
import { CUSTOM_ROLES, type CustomRole } from '@shared/lobbyRoles'
import { champSplash, lcu, lcuGet } from '@renderer/lib/lcu'
import { useLobbyChat } from '@renderer/lib/lobbyChat'
import { useLobby } from '@renderer/stores/lobby'
import { useLcu } from '@renderer/stores/lcu'
import { useGameData } from '@renderer/stores/gameData'
import { useCustomRoles } from '@renderer/stores/customRoles'
import { useBackdrop } from '@renderer/stores/ui'
import { toastError } from '@renderer/stores/toast'
import { Button } from '@renderer/components/ui/Button'
import { Avatar } from '@renderer/components/ui/Avatar'
import { ChampIcon } from '@renderer/components/ui/GameIcons'
import { RoleIcon } from '@renderer/components/ui/RoleIcon'
import { ROLE_LABEL } from '@renderer/components/ui/constants'
import { EASE } from '@renderer/components/fx/variants'
import { InvitePanel } from './InvitePanel'
import { LobbyChatPanel } from './LobbyChatPanel'

/** Selector de rol del jugador local (las personalizadas no tienen uno propio). */
function RolePicker({
  value,
  onPick,
  mirrored
}: {
  value?: CustomRole
  onPick: (r: CustomRole) => void
  mirrored: boolean
}): React.JSX.Element {
  return (
    <div className={`flex gap-1 ${mirrored ? 'justify-end' : ''}`}>
      {CUSTOM_ROLES.map((r) => (
        <button
          key={r}
          title={ROLE_LABEL[r]}
          onClick={() => onPick(r)}
          className={`flex h-6 w-6 items-center justify-center rounded-md border transition-colors ${
            value === r
              ? 'border-gold bg-gold/20 text-gold-hi'
              : 'border-line-soft text-muted hover:border-gold/60 hover:text-gold-hi'
          }`}
        >
          <RoleIcon role={r} className="h-4 w-4" />
        </button>
      ))}
    </div>
  )
}

function Slot({
  m,
  index,
  side,
  isLocal,
  role,
  onRole
}: {
  m?: LobbyMember
  index: number
  side: 100 | 200
  isLocal: boolean
  role?: CustomRole
  onRole: (r: CustomRole) => void
}): React.JSX.Element {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: side === 100 ? -30 : 30 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.06, duration: 0.5, ease: EASE }}
      className={`flex min-h-11 max-h-[68px] flex-1 items-center gap-3 rounded-xl border px-3 ${
        m
          ? isLocal
            ? 'border-gold/60 bg-gold/[0.08]'
            : `border-line bg-ink-2/70`
          : 'border-dashed border-line-soft'
      } ${side === 200 ? 'flex-row-reverse text-right' : ''}`}
    >
      {m ? (
        <>
          {m.isBot && m.botChampionId ? (
            <ChampIcon id={m.botChampionId} className="h-10 w-10" round />
          ) : (
            <Avatar icon={m.summonerIconId} size={40} />
          )}
          <div className="min-w-0 flex-1">
            <div
              className={`truncate font-ui text-sm font-semibold ${isLocal ? 'text-gold-hi' : ''}`}
            >
              {m.isLeader && <span className="text-gold">♛ </span>}
              <MemberName m={m} />
            </div>
            {isLocal ? (
              <div className="mt-0.5">
                <RolePicker value={role} onPick={onRole} mirrored={side === 200} />
              </div>
            ) : (
              <div
                className={`font-ui text-[10px] uppercase tracking-wider ${side === 100 ? 'text-arc' : 'text-loss'}`}
              >
                {m.isBot ? 'Bot' : `Nivel ${m.summonerLevel}`}
              </div>
            )}
          </div>
          {!isLocal && role && (
            <span
              title={ROLE_LABEL[role]}
              className="flex flex-col items-center gap-0.5 text-gold-hi"
            >
              <RoleIcon role={role} className="h-6 w-6" />
              <span className="font-ui text-[9px] uppercase tracking-wider">
                {ROLE_LABEL[role]}
              </span>
            </span>
          )}
        </>
      ) : (
        <span className="w-full text-center font-ui text-xs uppercase tracking-[0.2em] text-muted/60">
          Hueco libre
        </span>
      )}
    </motion.div>
  )
}

function Team({
  side,
  members,
  me,
  leader,
  onAddBot,
  size,
  roles,
  onRole,
  onJoin
}: {
  side: 100 | 200
  members: LobbyMember[]
  me?: number
  leader: boolean
  onAddBot: (side: number) => Promise<void>
  /** jugadores por equipo */
  size: number
  roles: Record<number, CustomRole>
  onRole: (r: CustomRole) => void
  /** unirte a este equipo (si no estás en él y hay sitio) */
  onJoin?: () => void
}): React.JSX.Element {
  const full = members.length >= size
  return (
    <div className="glass flex min-h-0 flex-1 flex-col gap-1 rounded-[18px] px-4 py-3">
      <div
        className={`mb-1 flex items-center justify-between gap-2 ${side === 200 ? 'flex-row-reverse' : ''}`}
      >
        <span
          className={`font-display text-xl font-bold ${side === 100 ? 'text-arc' : 'text-loss'}`}
        >
          {side === 100 ? 'Equipo azul' : 'Equipo rojo'}
        </span>
        <div className={`flex gap-2 ${side === 200 ? 'flex-row-reverse' : ''}`}>
          {onJoin && !full && (
            <Button size="sm" variant="arc" onClick={onJoin}>
              Unirse
            </Button>
          )}
          {leader && !full && (
            <Button size="sm" variant="ghost" onClick={() => void onAddBot(side)}>
              + Bot
            </Button>
          )}
        </div>
      </div>
      {Array.from({ length: Math.max(size, members.length) }, (_, i) => (
        <Slot
          key={members[i]?.summonerId ?? `e${i}`}
          m={members[i]}
          index={i}
          side={side}
          isLocal={members[i]?.summonerId === me}
          role={members[i] ? roles[members[i].summonerId] : undefined}
          onRole={onRole}
        />
      ))}
    </div>
  )
}

type LobbyTeam = 'one' | 'two' | 'spectator'

/**
 * Cambia de equipo o pasa a espectador. El cliente usa POST /lol-lobby/v2/lobby/team/{equipo};
 * entre azul y rojo, si falla, se prueba también el antiguo «switch-teams».
 */
async function joinTeam(team: LobbyTeam): Promise<void> {
  try {
    await lcu('POST', `/lol-lobby/v2/lobby/team/${team}`)
  } catch (err) {
    window.downq?.win.log('personalizada', `equipo ${team}:`, (err as Error).message)
    if (team === 'spectator') throw err
    await lcu('POST', '/lol-lobby/v1/lobby/custom/switch-teams')
  }
}

/** Empieza la personalizada; el cliente responde 200 aunque no empiece y explica por qué. */
async function startCustom(): Promise<void> {
  try {
    const res = await lcu<{ success?: boolean; failedPlayers?: unknown[] } | null>(
      'POST',
      '/lol-lobby/v1/lobby/custom/start-champ-select'
    )
    window.downq?.win.log('personalizada', 'empezar:', JSON.stringify(res ?? null).slice(0, 300))
    if (res && res.success === false)
      throw new Error(
        res.failedPlayers?.length
          ? 'Algún jugador de la sala no puede entrar todavía'
          : 'El cliente de LoL no ha dejado empezar la partida'
      )
  } catch (err) {
    toastError(err)
  }
}

/** Sala personalizada: dos equipos, espectadores, roles, chat y empezar (cualquier modo). */
export function CustomLobby(): React.JSX.Element {
  const { lobby, leave } = useLobby()
  const summoner = useLcu((s) => s.summoner)
  const champions = useGameData((s) => s.champions)
  const roles = useCustomRoles((s) => s.roles)
  const [inviting, setInviting] = useState(false)
  const [moving, setMoving] = useState(false)
  const cfg = lobby?.gameConfig
  const me = summoner?.summonerId
  // El cliente a veces manda la sala a medias al entrar o cambiar de equipo: sin listas, vacías.
  const team100 = useMemo(() => cfg?.customTeam100 ?? [], [cfg?.customTeam100])
  const team200 = useMemo(() => cfg?.customTeam200 ?? [], [cfg?.customTeam200])
  const spectators = useMemo(() => cfg?.customSpectators ?? [], [cfg?.customSpectators])
  const members = useMemo(
    () => [...team100, ...team200, ...spectators],
    [team100, team200, spectators]
  )
  const chat = useLobbyChat(members, me)
  useBackdrop(champSplash(202), 0.28, 'gold')
  if (!lobby || !cfg) return <div />

  const leader = !!lobby.localMember?.isLeader
  const addBot = async (teamId: number): Promise<void> => {
    // Solo algunos campeones tienen bot; el cliente dice cuáles. Sin respuesta, uno cualquiera.
    const bots = await lcuGet<{ id: number; active?: boolean }[]>(
      '/lol-lobby/v2/lobby/custom/available-bots'
    ).catch(() => null)
    const pool = Array.isArray(bots) && bots.length ? bots.filter((b) => b.active !== false) : []
    const ids = pool.length ? pool.map((b) => b.id) : champions.map((c) => c.id)
    const taken = new Set(members.map((m) => m.botChampionId).filter(Boolean))
    const free = ids.filter((id) => !taken.has(id))
    const list = free.length ? free : ids
    await lcu('POST', '/lol-lobby/v1/lobby/custom/bots', {
      championId: list[Math.floor(Math.random() * list.length)] ?? 1,
      botDifficulty: 'MEDIUM',
      teamId: String(teamId)
    }).catch(toastError)
  }

  if (cfg.gameMode === 'PRACTICETOOL') return <PracticeLobby leader={leader} onLeave={leave} />
  const mode = describeCustom(cfg)
  const where: LobbyTeam | null = team100.some((m) => m.summonerId === me)
    ? 'one'
    : team200.some((m) => m.summonerId === me)
      ? 'two'
      : spectators.some((m) => m.summonerId === me)
        ? 'spectator'
        : null
  const move = (team: LobbyTeam): void => {
    if (moving || team === where) return
    setMoving(true)
    void joinTeam(team)
      .catch(toastError)
      .finally(() => setMoving(false))
  }
  const pickRole = (r: CustomRole): void => void chat.chooseRole(r).catch(toastError)

  return (
    <div className="relative flex h-full flex-col gap-5 px-10 py-7">
      <div className="flex items-start justify-between">
        <div>
          <div className="ui-label text-arc">Partida personalizada · {mode.pick}</div>
          <motion.h1
            className="font-display text-4xl font-bold text-gold-gradient"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {cfg.customLobbyName || 'Sala personalizada'}
          </motion.h1>
          <div className="mt-1 font-ui text-xs text-muted">
            {mode.map} · {mode.size}
            {spectators.length > 0 &&
              ` · ${spectators.length} espectador${spectators.length > 1 ? 'es' : ''}`}
          </div>
        </div>
        <div className="flex gap-3">
          <Button variant="arc" size="sm" onClick={() => setInviting((v) => !v)}>
            Invitar amigos
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void leave()}>
            Salir
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 items-stretch gap-6">
        <Team
          side={100}
          members={team100}
          me={me}
          leader={leader}
          onAddBot={addBot}
          size={mode.teamSize}
          roles={roles}
          onRole={pickRole}
          onJoin={where !== 'one' && !moving ? () => move('one') : undefined}
        />
        <div className="flex w-40 flex-col items-center justify-center gap-4">
          <motion.span
            className="font-display text-5xl font-bold text-gold-gradient"
            animate={{ scale: [1, 1.08, 1] }}
            transition={{ duration: 2.4, repeat: Infinity }}
          >
            VS
          </motion.span>
          {(where === 'one' || where === 'two') && (
            <Button
              size="sm"
              variant="ghost"
              disabled={moving}
              onClick={() => move(where === 'one' ? 'two' : 'one')}
            >
              ⇄ Cambiar
            </Button>
          )}
          {where !== 'spectator' && (
            <Button size="sm" variant="ghost" disabled={moving} onClick={() => move('spectator')}>
              👁 Espectar
            </Button>
          )}
        </div>
        <Team
          side={200}
          members={team200}
          me={me}
          leader={leader}
          onAddBot={addBot}
          size={mode.teamSize}
          roles={roles}
          onRole={pickRole}
          onJoin={where !== 'two' && !moving ? () => move('two') : undefined}
        />
      </div>

      <div className="flex h-44 shrink-0 gap-6">
        <div className="flex w-[440px] min-w-0 flex-col">
          <LobbyChatPanel chat={chat} members={members} me={me} />
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <div className="flex flex-wrap items-center justify-center gap-2 font-ui text-xs text-muted">
            <span className="ui-label text-[10px]">👁 Espectadores</span>
            {!spectators.length && <span className="text-muted/60">Nadie</span>}
            {spectators.map((m) => (
              <span
                key={m.summonerId}
                className={`flex items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2.5 ${m.summonerId === me ? 'border-gold/60 text-gold-hi' : 'border-line-soft bg-ink/60'}`}
              >
                <Avatar icon={m.summonerIconId} size={20} />
                <MemberName m={m} />
              </span>
            ))}
          </div>
          {leader ? (
            <Button
              variant="hextech"
              size="xl"
              className="min-w-80"
              onClick={() => void startCustom()}
            >
              Empezar partida
            </Button>
          ) : (
            <motion.div
              className="flex items-center gap-3 font-ui text-sm text-muted"
              animate={{ opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <span className="h-2 w-2 rounded-full bg-arc" />
              Esperando a que el organizador empiece la partida…
            </motion.div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {inviting && <InvitePanel onClose={() => setInviting(false)} />}
      </AnimatePresence>
    </div>
  )
}

/** Sala de la Herramienta de práctica: tú y hasta 4 amigos, sin rivales ni bots. */
function PracticeLobby({
  leader,
  onLeave
}: {
  leader: boolean
  onLeave: () => Promise<void>
}): React.JSX.Element {
  const lobby = useLobby((s) => s.lobby)
  const summoner = useLcu((s) => s.summoner)
  const [starting, setStarting] = useState(false)
  const [inviting, setInviting] = useState(false)
  useBackdrop(champSplash(84), 0.3, 'arc')

  const members = lobby?.members ?? []
  const pending = (lobby?.invitations ?? []).filter((i) => i.state === 'Pending')
  const max = Math.max(5, members.length)

  const start = async (): Promise<void> => {
    setStarting(true)
    try {
      // El cliente responde 200 aunque no empiece: el motivo viene en el cuerpo.
      const res = await lcu<{ success?: boolean; failedPlayers?: unknown[] } | null>(
        'POST',
        '/lol-lobby/v1/lobby/custom/start-champ-select'
      )
      window.downq?.win.log('práctica', 'empezar:', JSON.stringify(res ?? null).slice(0, 300))
      if (res && res.success === false)
        throw new Error(
          res.failedPlayers?.length
            ? 'Algún jugador de la sala no puede entrar todavía'
            : 'El cliente de LoL no ha dejado empezar la práctica'
        )
      // Si en unos segundos no ha empezado, se vuelve a poder pulsar.
      setTimeout(() => setStarting(false), 8000)
    } catch (err) {
      window.downq?.win.log('práctica', 'no se pudo empezar:', (err as Error).message)
      toastError(err)
      setStarting(false)
    }
  }

  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-7 px-10 py-7">
      <div className="absolute right-10 top-7 flex gap-3">
        <Button variant="arc" size="sm" onClick={() => setInviting((v) => !v)}>
          Invitar amigos
        </Button>
        <Button variant="ghost" size="sm" onClick={() => void onLeave()}>
          Salir
        </Button>
      </div>
      <motion.div
        className="text-center"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE }}
      >
        <div className="ui-label text-arc">Grieta del Invocador · Hasta 5 jugadores</div>
        <h1 className="font-display text-5xl font-bold text-gold-gradient">
          Herramienta de práctica
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-fg/70">
          Oro y nivel a tu gusto, reaparición instantánea y monstruos de prueba. Entrena solo o
          invita a tus amigos.
        </p>
      </motion.div>

      <div className="flex gap-3">
        {Array.from({ length: max }, (_, i) => {
          const m = members[i]
          const isMe = m?.summonerId === summoner?.summonerId
          return (
            <motion.div
              key={m?.summonerId ?? `free-${i}`}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: i * 0.06, duration: 0.45, ease: EASE }}
              className={`flex h-40 w-32 flex-col items-center justify-center gap-2 rounded-2xl border px-2 text-center ${
                m
                  ? isMe
                    ? 'glass hex-border border-gold/60'
                    : 'glass border-line'
                  : 'border-dashed border-line-soft'
              }`}
            >
              {m ? (
                <>
                  <Avatar icon={m.summonerIconId} size={56} level={m.summonerLevel} />
                  <div className="w-full truncate font-ui text-sm font-semibold text-gold-hi">
                    {m.isLeader && <span className="text-gold">♛ </span>}
                    <MemberName m={m} />
                  </div>
                  <div className="font-ui text-[10px] uppercase tracking-wider text-muted">
                    {isMe ? 'Tú' : 'Listo'}
                  </div>
                </>
              ) : (
                <button
                  onClick={() => setInviting(true)}
                  className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted hover:text-gold-hi"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-current text-2xl">
                    +
                  </span>
                  <span className="font-ui text-[10px] uppercase tracking-wider">
                    {pending[i - members.length] ? 'Invitado…' : 'Invitar'}
                  </span>
                </button>
              )}
            </motion.div>
          )
        })}
      </div>

      {leader ? (
        <Button
          variant="hextech"
          size="xl"
          className="min-w-80"
          disabled={starting}
          onClick={() => void start()}
        >
          {starting ? 'Entrando…' : 'Empezar'}
        </Button>
      ) : (
        <motion.div
          className="flex items-center gap-3 font-ui text-sm text-muted"
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          <span className="h-2 w-2 rounded-full bg-arc" />
          Esperando a que el líder empiece…
        </motion.div>
      )}

      <AnimatePresence>
        {inviting && <InvitePanel onClose={() => setInviting(false)} />}
      </AnimatePresence>
    </div>
  )
}
