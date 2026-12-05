import { AnimatePresence, motion } from 'framer-motion'
import type { ChampionSummary, GameflowPlayer, LiveEvent, LivePlayer } from '@shared/types'
import { champSplash, champTile } from '@renderer/lib/lcu'
import { clock, queueName } from '@renderer/lib/queues'
import { useGame } from '@renderer/stores/game'
import { useGameData } from '@renderer/stores/gameData'
import { useLcu } from '@renderer/stores/lcu'
import { useBackdrop } from '@renderer/stores/ui'
import { ChampIcon, ItemIcon } from '@renderer/components/ui/GameIcons'
import { RoleIcon } from '@renderer/components/ui/RoleIcon'
import { EASE } from '@renderer/components/fx/variants'
import { BuildCard } from './BuildCard'

function useChampLookup(): (p: LivePlayer) => ChampionSummary | undefined {
  const { championByAlias, champions } = useGameData()
  return (p) =>
    championByAlias.get(
      p.rawChampionName.replace('game_character_displayname_', '').toLowerCase()
    ) ?? champions.find((c) => c.name === p.championName)
}

const DRAGON: Record<string, string> = {
  Fire: 'infernal',
  Earth: 'de montaña',
  Water: 'del océano',
  Air: 'de nubes',
  Hextech: 'hextech',
  Chemtech: 'quimtech',
  Elder: 'ancestral'
}

function eventText(
  e: LiveEvent,
  team: (name?: string) => 'ORDER' | 'CHAOS' | null
): { icon: string; text: string; side: string | null } | null {
  const side = team(e.KillerName)
  switch (e.EventName) {
    case 'ChampionKill':
      return { icon: '⚔', text: `${e.KillerName} ha eliminado a ${e.VictimName}`, side }
    case 'FirstBlood':
      return { icon: '🩸', text: `¡Primera sangre para ${e.KillerName}!`, side }
    case 'DragonKill':
      return {
        icon: '🐉',
        text: `Dragón ${DRAGON[e.DragonType ?? ''] ?? ''} para ${side === 'ORDER' ? 'el equipo azul' : 'el equipo rojo'}`,
        side
      }
    case 'BaronKill':
      return {
        icon: '👁',
        text: `¡Barón Nashor derrotado por ${side === 'ORDER' ? 'azul' : 'rojo'}!`,
        side
      }
    case 'TurretKilled':
      return {
        icon: '🏰',
        text: `Torre destruida por ${side === 'ORDER' ? 'el equipo azul' : 'el equipo rojo'}`,
        side
      }
    case 'Ace':
      return { icon: '💀', text: `¡ACE! ${e.Acer} remata la pelea`, side: team(e.Acer) }
    case 'GameStart':
      return { icon: '✦', text: '¡Bienvenidos a la Grieta del Invocador!', side: null }
    case 'MinionsSpawning':
      return { icon: '⚑', text: 'Los súbditos han aparecido', side: null }
    default:
      return null
  }
}

function PlayerRow({
  p,
  champ,
  side,
  local,
  index
}: {
  p: LivePlayer
  champ?: ChampionSummary
  side: 'ORDER' | 'CHAOS'
  local: boolean
  index: number
}): React.JSX.Element {
  const mirrored = side === 'CHAOS'
  return (
    <motion.div
      initial={{ opacity: 0, x: mirrored ? 40 : -40 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.06, duration: 0.5, ease: EASE }}
      className={`relative flex items-center gap-3 overflow-hidden rounded-xl border px-3 py-2.5 ${mirrored ? 'flex-row-reverse text-right' : ''} ${
        local ? 'border-gold/60 bg-gold/[0.09]' : 'border-line-soft bg-ink-2/70'
      }`}
    >
      <div className="relative">
        <ChampIcon
          id={champ?.id ?? 0}
          className={`h-12 w-12 rounded-lg transition-[filter] duration-500 ${p.isDead ? 'grayscale brightness-50' : ''}`}
        />
        <span className="absolute -bottom-1 -right-1 rounded border border-ink bg-ink-3 px-1 font-ui text-[10px] font-bold">
          {p.level}
        </span>
        <AnimatePresence>
          {p.isDead && (
            <motion.span
              initial={{ scale: 1.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 flex items-center justify-center font-display text-lg font-bold text-loss"
            >
              {Math.ceil(p.respawnTimer)}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <div className="min-w-0 flex-1">
        <div className={`flex items-center gap-1.5 ${mirrored ? 'flex-row-reverse' : ''}`}>
          <RoleIcon role={p.position} className="h-3.5 w-3.5 text-muted" />
          <span className={`truncate font-ui text-sm font-semibold ${local ? 'text-gold-hi' : ''}`}>
            {p.riotIdGameName ?? p.summonerName}
          </span>
        </div>
        <div className="font-display text-xs font-bold text-muted">{p.championName}</div>
      </div>
      <div className="w-24 text-center">
        <motion.div
          key={`${p.scores.kills}-${p.scores.deaths}-${p.scores.assists}`}
          initial={{ scale: 1.3, color: '#ffe2a3' }}
          animate={{ scale: 1, color: '#e8ecf4' }}
          className="font-ui text-base font-bold tabular-nums"
        >
          {p.scores.kills}/<span className="text-loss">{p.scores.deaths}</span>/{p.scores.assists}
        </motion.div>
        <div className="font-ui text-[11px] text-muted">{p.scores.creepScore} CS</div>
      </div>
      <div className={`flex gap-0.5 ${mirrored ? 'flex-row-reverse' : ''}`}>
        {Array.from({ length: 6 }, (_, i) => (
          <ItemIcon
            key={i}
            id={p.items.find((it) => it.slot === i)?.itemID ?? 0}
            className="h-6 w-6"
          />
        ))}
      </div>
    </motion.div>
  )
}

function Loading({ roster }: { roster: GameflowPlayer[][] }): React.JSX.Element {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-8">
      <motion.div
        className="font-display text-3xl font-bold text-shimmer"
        animate={{ opacity: [0.6, 1, 0.6] }}
        transition={{ duration: 2, repeat: Infinity }}
      >
        Cargando la Grieta del Invocador
      </motion.div>
      {roster.map((team, t) => (
        <div key={t} className="flex gap-4">
          {team.map((p, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: t ? 30 : -30, rotateY: 90 }}
              animate={{ opacity: 1, y: 0, rotateY: 0 }}
              transition={{ delay: (t * 5 + i) * 0.08, duration: 0.6, ease: EASE }}
              className={`relative h-[200px] w-[130px] overflow-hidden rounded-xl border ${t ? 'border-loss/40' : 'border-arc/40'}`}
            >
              <img src={champTile(p.championId)} alt="" className="h-full w-full object-cover" />
              <div className="absolute inset-0 bg-[linear-gradient(0deg,#070a12,transparent_55%)]" />
              <div className="absolute inset-x-0 bottom-2 truncate px-2 text-center font-ui text-xs font-semibold">
                {p.gameName ?? p.summonerName}
              </div>
              <motion.div
                className="absolute inset-x-0 bottom-0 h-1 origin-left bg-gold"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 2.4 + Math.random() * 1.2, ease: 'easeOut' }}
              />
            </motion.div>
          ))}
        </div>
      ))}
    </div>
  )
}

export function InGame(): React.JSX.Element {
  const { live, session } = useGame()
  const summoner = useLcu((s) => s.summoner)
  const lookup = useChampLookup()
  const localName = summoner?.gameName
  const localPlayer = live?.allPlayers.find((p) => p.riotIdGameName === localName)
  const localChamp = localPlayer ? lookup(localPlayer) : undefined
  useBackdrop(localChamp ? champSplash(localChamp.id) : undefined, 0.3, 'arc')

  if (!live) {
    return <Loading roster={[session?.gameData.teamOne ?? [], session?.gameData.teamTwo ?? []]} />
  }

  const team = (name?: string): 'ORDER' | 'CHAOS' | null => {
    const p = live.allPlayers.find((x) => x.riotIdGameName === name || x.summonerName === name)
    return p ? p.team : null
  }
  const score = (t: 'ORDER' | 'CHAOS'): number =>
    live.allPlayers.filter((p) => p.team === t).reduce((n, p) => n + p.scores.kills, 0)
  const count = (name: string, t: 'ORDER' | 'CHAOS'): number =>
    live.events.Events.filter((e) => e.EventName === name && team(e.KillerName) === t).length
  const feed = live.events.Events.slice(-9).reverse()

  return (
    <div className="flex h-full flex-col gap-5 px-8 py-6">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center">
        <div>
          <div className="flex items-center gap-2">
            <motion.span
              className="h-2.5 w-2.5 rounded-full bg-loss"
              animate={{ opacity: [1, 0.3, 1] }}
              transition={{ duration: 1.2, repeat: Infinity }}
            />
            <span className="ui-label text-loss">En directo</span>
          </div>
          <div className="font-display text-2xl font-bold text-gold-gradient">Partida en curso</div>
          <div className="font-ui text-xs text-muted">
            {queueName(session?.gameData.queue.id)} · Grieta del Invocador
          </div>
        </div>
        <div className="flex items-center gap-8">
          <div className="text-right">
            <motion.div
              key={score('ORDER')}
              initial={{ scale: 1.5 }}
              animate={{ scale: 1 }}
              className="font-display text-5xl font-bold text-arc"
            >
              {score('ORDER')}
            </motion.div>
            <div className="font-ui text-[11px] text-muted">
              🏰 {count('TurretKilled', 'ORDER')} · 🐉 {count('DragonKill', 'ORDER')} · 👁{' '}
              {count('BaronKill', 'ORDER')}
            </div>
          </div>
          <div className="glass flex flex-col items-center rounded-2xl px-6 py-2">
            <span className="font-display text-3xl font-bold tabular-nums text-gold-hi">
              {clock(live.gameData.gameTime)}
            </span>
            <span className="ui-label text-[9px] text-muted">tiempo de juego</span>
          </div>
          <div>
            <motion.div
              key={score('CHAOS')}
              initial={{ scale: 1.5 }}
              animate={{ scale: 1 }}
              className="font-display text-5xl font-bold text-loss"
            >
              {score('CHAOS')}
            </motion.div>
            <div className="font-ui text-[11px] text-muted">
              🏰 {count('TurretKilled', 'CHAOS')} · 🐉 {count('DragonKill', 'CHAOS')} · 👁{' '}
              {count('BaronKill', 'CHAOS')}
            </div>
          </div>
        </div>
        <div className="text-right font-ui text-sm">
          {localPlayer && (
            <>
              <div className="text-muted">Tu oro</div>
              <div className="font-display text-2xl font-bold text-gold-hi">
                {Math.round(live.activePlayer.currentGold).toLocaleString('es-ES')}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[1fr_360px_1fr] gap-5">
        {(['ORDER', 'CHAOS'] as const).map((t, ti) => (
          <div key={t} className={`flex flex-col gap-2 ${ti === 1 ? 'order-3' : ''}`}>
            <div className={`ui-label ${t === 'ORDER' ? 'text-arc' : 'text-right text-loss'}`}>
              {t === 'ORDER' ? 'Equipo azul' : 'Equipo rojo'}
            </div>
            {live.allPlayers
              .filter((p) => p.team === t)
              .map((p, i) => (
                <PlayerRow
                  key={p.summonerName}
                  p={p}
                  champ={lookup(p)}
                  side={t}
                  local={p.riotIdGameName === localName}
                  index={i}
                />
              ))}
          </div>
        ))}
        <div className="order-2 flex min-h-0 flex-col gap-4">
          {localChamp && localPlayer && (
            <BuildCard
              championId={localChamp.id}
              role={localPlayer.position}
              owned={new Set(localPlayer.items.map((i) => i.itemID))}
            />
          )}
          <div className="glass flex min-h-0 flex-1 flex-col rounded-[18px] p-4">
            <div className="ui-label mb-2 text-muted">Sucesos</div>
            <ul className="flex flex-col gap-1.5 overflow-hidden">
              <AnimatePresence initial={false} mode="popLayout">
                {feed.map((e) => {
                  const t = eventText(e, team)
                  if (!t) return null
                  return (
                    <motion.li
                      key={e.EventID}
                      layout
                      initial={{ opacity: 0, x: 30, scale: 0.9 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      exit={{ opacity: 0 }}
                      className={`flex items-start gap-2 rounded-lg border-l-2 bg-white/[0.03] px-2.5 py-1.5 text-xs ${
                        t.side === 'ORDER'
                          ? 'border-arc'
                          : t.side === 'CHAOS'
                            ? 'border-loss'
                            : 'border-gold'
                      }`}
                    >
                      <span>{t.icon}</span>
                      <span className="flex-1 leading-snug">{t.text}</span>
                      <span className="font-ui text-[10px] text-muted">{clock(e.EventTime)}</span>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
