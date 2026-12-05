import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { LobbyMember } from '@shared/types'
import { champSplash, lcu } from '@renderer/lib/lcu'
import { useLobby } from '@renderer/stores/lobby'
import { useLcu } from '@renderer/stores/lcu'
import { useGameData } from '@renderer/stores/gameData'
import { useBackdrop } from '@renderer/stores/ui'
import { toastError } from '@renderer/stores/toast'
import { Button } from '@renderer/components/ui/Button'
import { Avatar } from '@renderer/components/ui/Avatar'
import { ChampIcon } from '@renderer/components/ui/GameIcons'
import { EASE } from '@renderer/components/fx/variants'
import { InvitePanel } from './InvitePanel'

function Slot({
  m,
  index,
  side,
  isLocal
}: {
  m?: LobbyMember
  index: number
  side: 100 | 200
  isLocal: boolean
}): React.JSX.Element {
  const accent = side === 100 ? 'arc' : 'loss'
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: side === 100 ? -30 : 30 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.06, duration: 0.5, ease: EASE }}
      className={`flex h-[68px] items-center gap-3 rounded-xl border px-3 ${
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
            <ChampIcon id={m.botChampionId} className="h-11 w-11" round />
          ) : (
            <Avatar icon={m.summonerIconId} size={44} />
          )}
          <div className="min-w-0 flex-1">
            <div
              className={`truncate font-ui text-sm font-semibold ${isLocal ? 'text-gold-hi' : ''}`}
            >
              {m.isLeader && <span className="text-gold">♛ </span>}
              {m.gameName ?? m.summonerName}
            </div>
            <div className={`font-ui text-[10px] uppercase tracking-wider text-${accent}`}>
              {m.isBot ? 'Bot' : `Nivel ${m.summonerLevel}`}
            </div>
          </div>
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
  onAddBot
}: {
  side: 100 | 200
  members: LobbyMember[]
  me?: number
  leader: boolean
  onAddBot: (side: number) => void
}): React.JSX.Element {
  return (
    <div className="glass flex flex-1 flex-col gap-2 rounded-[18px] p-4">
      <div
        className={`mb-1 flex items-center justify-between ${side === 200 ? 'flex-row-reverse' : ''}`}
      >
        <span
          className={`font-display text-xl font-bold ${side === 100 ? 'text-arc' : 'text-loss'}`}
        >
          {side === 100 ? 'Equipo azul' : 'Equipo rojo'}
        </span>
        {leader && members.length < 5 && (
          <Button size="sm" variant="ghost" onClick={() => onAddBot(side)}>
            + Bot
          </Button>
        )}
      </div>
      {Array.from({ length: 5 }, (_, i) => (
        <Slot
          key={members[i]?.summonerId ?? `e${i}`}
          m={members[i]}
          index={i}
          side={side}
          isLocal={members[i]?.summonerId === me}
        />
      ))}
    </div>
  )
}

/** Sala personalizada de torneo: dos equipos, bots, cambiar de lado y empezar. */
export function CustomLobby(): React.JSX.Element {
  const { lobby, leave } = useLobby()
  const summoner = useLcu((s) => s.summoner)
  const champions = useGameData((s) => s.champions)
  const [inviting, setInviting] = useState(false)
  useBackdrop(champSplash(202), 0.28, 'gold')
  if (!lobby) return <div />

  const cfg = lobby.gameConfig
  const me = summoner?.summonerId
  const leader = !!lobby.localMember?.isLeader
  const addBot = (teamId: number): void => {
    const champ = champions[Math.floor(Math.random() * champions.length)]
    void lcu('POST', '/lol-lobby/v1/lobby/custom/bots', {
      championId: champ?.id ?? 1,
      botDifficulty: 'MEDIUM',
      teamId: String(teamId)
    }).catch(toastError)
  }

  if (cfg.gameMode === 'PRACTICETOOL') return <PracticeLobby leader={leader} onLeave={leave} />

  return (
    <div className="relative flex h-full flex-col gap-6 px-10 py-7">
      <div className="flex items-start justify-between">
        <div>
          <div className="ui-label text-arc">Partida personalizada · Draft de torneo</div>
          <motion.h1
            className="font-display text-4xl font-bold text-gold-gradient"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {cfg.customLobbyName}
          </motion.h1>
          <div className="mt-1 font-ui text-xs text-muted">
            Grieta del Invocador · 5v5 · Espectadores permitidos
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
        <Team side={100} members={cfg.customTeam100} me={me} leader={leader} onAddBot={addBot} />
        <div className="flex w-40 flex-col items-center justify-center gap-4">
          <motion.span
            className="font-display text-5xl font-bold text-gold-gradient"
            animate={{ scale: [1, 1.08, 1] }}
            transition={{ duration: 2.4, repeat: Infinity }}
          >
            VS
          </motion.span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              void lcu('POST', '/lol-lobby/v1/lobby/custom/switch-teams').catch(toastError)
            }
          >
            ⇄ Cambiar
          </Button>
        </div>
        <Team side={200} members={cfg.customTeam200} me={me} leader={leader} onAddBot={addBot} />
      </div>

      <div className="flex h-24 items-center justify-center">
        {leader ? (
          <Button
            variant="hextech"
            size="xl"
            className="min-w-80"
            onClick={() =>
              void lcu('POST', '/lol-lobby/v1/lobby/custom/start-champ-select').catch(toastError)
            }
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
      await lcu('POST', '/lol-lobby/v1/lobby/custom/start-champ-select')
    } catch (err) {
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
                    {m.gameName ?? m.summonerName}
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
