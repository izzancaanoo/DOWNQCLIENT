import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { MatchGame, MatchParticipant } from '@shared/types'
import { clock, queueName, timeAgo } from '@renderer/lib/queues'
import { sfx } from '@renderer/lib/sfx'
import { useProfile } from '@renderer/stores/profile'
import { useGameData } from '@renderer/stores/gameData'
import { useLcu } from '@renderer/stores/lcu'
import { useBackdrop } from '@renderer/stores/ui'
import { AnimatedNumber, PageHeader } from '@renderer/components/fx/motion'
import { EASE } from '@renderer/components/fx/variants'
import { ChampIcon, ItemIcon, PerkIcon, SpellIcon } from '@renderer/components/ui/GameIcons'
import { RoleIcon } from '@renderer/components/ui/RoleIcon'

const FILTERS = [
  { id: 'all', label: 'Todas', test: () => true },
  { id: 'ranked', label: 'Clasificatorias', test: (q: number) => q === 420 || q === 440 },
  { id: 'normal', label: 'Normales', test: (q: number) => q === 400 || q === 430 || q === 490 },
  { id: 'aram', label: 'ARAM', test: (q: number) => q === 450 },
  { id: 'custom', label: 'Personalizadas', test: (q: number) => q <= 0 }
]

const items = (p: MatchParticipant): number[] => {
  const s = p.stats
  return [s.item0, s.item1, s.item2, s.item3, s.item4, s.item5, s.item6]
}
const kda = (p: MatchParticipant): string => {
  const { kills, deaths, assists } = p.stats
  return deaths === 0 ? 'Perfecto' : ((kills + assists) / deaths).toFixed(2)
}

function Donut({ value }: { value: number }): React.JSX.Element {
  const R = 38
  const C = 2 * Math.PI * R
  return (
    <div className="relative h-24 w-24">
      <svg viewBox="0 0 100 100" className="-rotate-90">
        <circle
          cx="50"
          cy="50"
          r={R}
          fill="none"
          stroke="var(--color-loss)"
          strokeOpacity=".55"
          strokeWidth="9"
        />
        <motion.circle
          cx="50"
          cy="50"
          r={R}
          fill="none"
          stroke="var(--color-win)"
          strokeWidth="9"
          strokeDasharray={C}
          initial={{ strokeDashoffset: C }}
          animate={{ strokeDashoffset: C * (1 - value / 100) }}
          transition={{ duration: 1.4, ease: EASE, delay: 0.3 }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <AnimatedNumber
          value={value}
          suffix="%"
          className="font-display text-xl font-bold text-gold-hi"
        />
        <span className="text-[9px] uppercase tracking-wider text-muted">victorias</span>
      </div>
    </div>
  )
}

function Detail({ game }: { game: MatchGame }): React.JSX.Element {
  const puuid = useLcu((s) => s.summoner?.puuid)
  const maxDmg = Math.max(...game.participants.map((p) => p.stats.totalDamageDealtToChampions), 1)
  const name = (id: number): string => {
    const p = game.participantIdentities.find((x) => x.participantId === id)?.player
    return p?.gameName ?? p?.summonerName ?? 'Invocador'
  }
  const isMe = (id: number): boolean =>
    game.participantIdentities.find((x) => x.participantId === id)?.player.puuid === puuid
  return (
    <div className="grid grid-cols-2 gap-4 px-4 pb-4 pt-1">
      {[100, 200].map((team) => {
        const players = game.participants.filter((p) => p.teamId === team)
        const win = players[0]?.stats.win
        const kills = players.reduce((n, p) => n + p.stats.kills, 0)
        return (
          <div
            key={team}
            className={`rounded-xl border p-3 ${win ? 'border-win/25 bg-win/[0.04]' : 'border-loss/25 bg-loss/[0.04]'}`}
          >
            <div className="mb-2 flex items-center justify-between font-ui text-xs">
              <span
                className={`font-bold uppercase tracking-[0.2em] ${win ? 'text-win' : 'text-loss'}`}
              >
                {win ? 'Victoria' : 'Derrota'} · {team === 100 ? 'Azul' : 'Rojo'}
              </span>
              <span className="text-muted">{kills} asesinatos</span>
            </div>
            {players.map((p, i) => (
              <motion.div
                key={p.participantId}
                initial={{ opacity: 0, x: team === 100 ? -10 : 10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                className={`grid grid-cols-[28px_1fr_70px_80px_auto] items-center gap-2 rounded-lg px-1.5 py-1 ${isMe(p.participantId) ? 'bg-gold/10' : ''}`}
              >
                <ChampIcon id={p.championId} className="h-7 w-7" />
                <span
                  className={`truncate font-ui text-xs ${isMe(p.participantId) ? 'font-bold text-gold-hi' : ''}`}
                >
                  {name(p.participantId)}
                </span>
                <span className="font-ui text-xs tabular-nums">
                  {p.stats.kills}/<span className="text-loss">{p.stats.deaths}</span>/
                  {p.stats.assists}
                </span>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-white/5"
                  title={`${p.stats.totalDamageDealtToChampions.toLocaleString('es-ES')} de daño`}
                >
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-loss/70 to-gold"
                    initial={{ width: 0 }}
                    animate={{ width: `${(p.stats.totalDamageDealtToChampions / maxDmg) * 100}%` }}
                    transition={{ duration: 0.8, delay: 0.1 + i * 0.04 }}
                  />
                </div>
                <div className="flex gap-0.5">
                  {items(p).map((id, j) => (
                    <ItemIcon key={j} id={id} className="h-5 w-5" />
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

function MatchRow({ game, index }: { game: MatchGame; index: number }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const { details, loadDetail } = useProfile()
  const champName = useGameData((s) => s.championById.get(game.participants[0]?.championId)?.name)
  const p = game.participants[0]
  if (!p) return <div />
  const win = p.stats.win
  const minutes = game.gameDuration / 60
  const cs = p.stats.totalMinionsKilled + p.stats.neutralMinionsKilled
  const detail = details[game.gameId]
  const remake = game.gameDuration < 300

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 12) * 0.04, duration: 0.45, ease: EASE }}
      className={`shrink-0 overflow-hidden rounded-xl border transition-colors ${
        win
          ? 'border-win/20 bg-[linear-gradient(90deg,rgb(58_209_158/0.1),rgb(12_18_32/0.75)_35%)]'
          : 'border-loss/20 bg-[linear-gradient(90deg,rgb(255_93_108/0.1),rgb(12_18_32/0.75)_35%)]'
      }`}
    >
      <motion.button
        layout="position"
        onClick={() => {
          sfx.click()
          setOpen((v) => !v)
          if (!detail) void loadDetail(game.gameId)
        }}
        onMouseEnter={() => sfx.hover()}
        whileHover={{ x: 4 }}
        className="shine relative grid w-full grid-cols-[6px_150px_190px_130px_120px_1fr_24px] items-center gap-4 py-3 pr-4 text-left"
      >
        <span className={`h-full w-1.5 ${win ? 'bg-win' : 'bg-loss'}`} />
        <div>
          <div
            className={`font-ui text-sm font-bold uppercase tracking-[0.14em] ${win ? 'text-win' : 'text-loss'}`}
          >
            {remake ? 'Remake' : win ? 'Victoria' : 'Derrota'}
          </div>
          <div className="font-ui text-xs text-fg/80">{queueName(game.queueId)}</div>
          <div className="text-[11px] text-muted">
            {timeAgo(game.gameCreation)} · {clock(game.gameDuration)}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <ChampIcon id={p.championId} className="h-14 w-14 rounded-xl" />
            <span className="absolute -bottom-1 -right-1 rounded-md border border-ink bg-ink-3 px-1 font-ui text-[10px] font-bold">
              {p.stats.champLevel}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <SpellIcon id={p.spell1Id} className="h-6 w-6" />
            <SpellIcon id={p.spell2Id} className="h-6 w-6" />
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <PerkIcon id={p.stats.perk0} className="h-7 w-7 rounded-full bg-ink/60" />
            <PerkIcon id={p.stats.perkSubStyle} className="h-4 w-4" />
          </div>
          <div className="ml-1 hidden min-w-0 flex-col xl:flex">
            <span className="truncate font-display text-sm font-bold text-gold-hi">
              {champName}
            </span>
            {p.timeline.lane !== 'NONE' && (
              <RoleIcon
                role={p.timeline.role === 'DUO_SUPPORT' ? 'utility' : p.timeline.lane.toLowerCase()}
                className="h-4 w-4 text-muted"
              />
            )}
          </div>
        </div>
        <div>
          <div className="font-ui text-lg font-bold tabular-nums">
            {p.stats.kills} / <span className="text-loss">{p.stats.deaths}</span> /{' '}
            {p.stats.assists}
          </div>
          <div className="text-xs text-muted">
            <span className="text-gold">{kda(p)}</span> KDA
          </div>
        </div>
        <div className="font-ui text-xs text-muted">
          <div>
            <span className="text-fg">{cs}</span> CS ({(cs / minutes).toFixed(1)})
          </div>
          <div>
            <span className="text-fg">{(p.stats.goldEarned / 1000).toFixed(1)}k</span> oro
          </div>
          <div>
            <span className="text-fg">{p.stats.visionScore}</span> visión
          </div>
        </div>
        <div className="flex gap-1">
          {items(p).map((id, j) => (
            <ItemIcon key={j} id={id} className={`h-8 w-8 ${j === 6 ? 'ml-1 rounded-full' : ''}`} />
          ))}
        </div>
        <motion.span animate={{ rotate: open ? 180 : 0 }} className="text-muted">
          ▾
        </motion.span>
      </motion.button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
          >
            {detail ? (
              <Detail game={detail} />
            ) : (
              <div className="skeleton mx-4 mb-4 h-40 rounded-xl" />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  )
}

export function History(): React.JSX.Element {
  const { history, historyLoaded, loadHistory } = useProfile()
  const [filter, setFilter] = useState('all')
  useBackdrop(undefined, 0.3, 'gold')
  useEffect(() => {
    void loadHistory()
  }, [loadHistory])

  const list = useMemo(
    () => history.filter((g) => FILTERS.find((f) => f.id === filter)!.test(g.queueId)),
    [history, filter]
  )
  const stats = useMemo(() => {
    const ps = list.map((g) => g.participants[0]).filter(Boolean)
    const n = ps.length || 1
    const wins = ps.filter((p) => p.stats.win).length
    const k = ps.reduce((a, p) => a + p.stats.kills, 0) / n
    const d = ps.reduce((a, p) => a + p.stats.deaths, 0) / n
    const a = ps.reduce((x, p) => x + p.stats.assists, 0) / n
    const champs = new Map<number, { games: number; wins: number }>()
    for (const p of ps) {
      const c = champs.get(p.championId) ?? { games: 0, wins: 0 }
      c.games++
      if (p.stats.win) c.wins++
      champs.set(p.championId, c)
    }
    const top = [...champs.entries()].sort((x, y) => y[1].games - x[1].games).slice(0, 3)
    return { winrate: (wins / n) * 100, wins, losses: ps.length - wins, k, d, a, top }
  }, [list])

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col gap-5 px-10 py-8">
      <PageHeader eyebrow="Tus batallas" title="Historial">
        <div className="flex gap-1 rounded-full border border-line-soft bg-ink/60 p-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => {
                sfx.select()
                setFilter(f.id)
              }}
              className={`relative rounded-full px-3.5 py-1.5 font-ui text-[11px] font-semibold uppercase tracking-[0.12em] ${filter === f.id ? 'text-ink' : 'text-muted hover:text-fg'}`}
            >
              {filter === f.id && (
                <motion.span
                  layoutId="history-filter"
                  className="absolute inset-0 rounded-full bg-gold"
                />
              )}
              <span className="relative">{f.label}</span>
            </button>
          ))}
        </div>
      </PageHeader>

      <motion.div
        className="glass grid grid-cols-[auto_1fr_1fr_1.4fr] items-center gap-8 rounded-[18px] px-6 py-4"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
      >
        <Donut value={stats.winrate} />
        <div>
          <div className="ui-label text-muted">Últimas {list.length}</div>
          <div className="font-display text-2xl font-bold">
            <span className="text-win">{stats.wins}V</span> <span className="text-muted">·</span>{' '}
            <span className="text-loss">{stats.losses}D</span>
          </div>
        </div>
        <div>
          <div className="ui-label text-muted">KDA medio</div>
          <div className="font-display text-2xl font-bold tabular-nums">
            <AnimatedNumber value={stats.k} decimals={1} /> /{' '}
            <AnimatedNumber value={stats.d} decimals={1} className="text-loss" /> /{' '}
            <AnimatedNumber value={stats.a} decimals={1} />
          </div>
        </div>
        <div>
          <div className="ui-label text-muted">Campeones más jugados</div>
          <div className="mt-1.5 flex gap-4">
            {stats.top.map(([id, c], i) => (
              <motion.div
                key={id}
                className="flex items-center gap-2"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.4 + i * 0.1 }}
              >
                <ChampIcon id={id} className="h-9 w-9 rounded-lg" />
                <div className="font-ui text-xs">
                  <div className="font-bold text-gold-hi">
                    {Math.round((c.wins / c.games) * 100)}%
                  </div>
                  <div className="text-muted">{c.games} partidas</div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.div>

      <ul className="-mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-1 pb-4">
        {!historyLoaded &&
          Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="skeleton h-[84px] shrink-0 rounded-xl" />
          ))}
        {list.map((g, i) => (
          <MatchRow key={g.gameId} game={g} index={i} />
        ))}
        {historyLoaded && !list.length && (
          <li className="py-16 text-center text-sm text-muted">No hay partidas en este filtro.</li>
        )}
      </ul>
    </div>
  )
}
