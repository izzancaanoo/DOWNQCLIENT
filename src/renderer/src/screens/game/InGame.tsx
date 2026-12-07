import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { ChampionSummary, GameflowPlayer, LivePlayer } from '@shared/types'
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
import { buildFeed, type FeedItem } from './feed'
import { roundBounty } from './bounty'

function useChampLookup(): (p: LivePlayer) => ChampionSummary | undefined {
  const { championByAlias, champions } = useGameData()
  return (p) =>
    championByAlias.get(
      p.rawChampionName.replace('game_character_displayname_', '').toLowerCase()
    ) ?? champions.find((c) => c.name === p.championName)
}

/** Oro invertido en objetos (la API del juego no da el oro de los demás jugadores). */
function itemGold(p: LivePlayer, price: (id: number) => number): number {
  return p.items.reduce((n, it) => n + (price(it.itemID) || it.price || 0) * (it.count || 1), 0)
}

const k = (n: number): string =>
  n >= 1000
    ? `${(n / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}k`
    : String(Math.round(n))

function Diff({ value, className = '' }: { value: number; className?: string }): React.JSX.Element {
  if (Math.abs(value) < 50) return <span className={`text-muted ${className}`}>=</span>
  return (
    <span className={`${value > 0 ? 'text-win' : 'text-loss'} ${className}`}>
      {value > 0 ? '+' : '−'}
      {k(Math.abs(value))}
    </span>
  )
}

/** Tu shutdown estimado (el juego no lo da en su API: se calcula con sus reglas). */
function MyBounty({ value }: { value: number }): React.JSX.Element {
  const v = roundBounty(value)
  return (
    <div title="Estimado con las reglas de Riot a partir de tus asesinatos, asistencias y farmeo. El juego no da este dato en su API; leerlo de la memoria sería baneable.">
      <div className="text-muted">Tu shutdown</div>
      <motion.div
        key={v}
        initial={{ scale: 1.3 }}
        animate={{ scale: 1 }}
        className={`font-display text-xl font-bold tabular-nums ${v > 0 ? 'text-gold-hi' : 'text-muted'}`}
      >
        {v > 0 ? `≈ ${v} de oro` : 'Ninguno'}
      </motion.div>
    </div>
  )
}

/** Oro que dio un asesinato, con el shutdown y las asistencias. */
function KillGoldLine({ gold }: { gold: NonNullable<FeedItem['gold']> }): React.JSX.Element {
  return (
    <span className="mt-0.5 block font-ui text-[10px] font-normal text-muted">
      <span className="font-bold text-gold-hi">+≈{gold.total} de oro</span>
      {gold.shutdown >= 10 && (
        <span className="font-semibold text-gold"> · incluye ≈{gold.shutdown} de shutdown</span>
      )}
      {gold.assist > 0 && <span> · ≈{gold.assist} por asistencia</span>}
    </span>
  )
}

function PlayerRow({
  p,
  champ,
  side,
  local,
  index,
  gold,
  diff,
  bounty
}: {
  p: LivePlayer
  champ?: ChampionSummary
  side: 'ORDER' | 'CHAOS'
  local: boolean
  index: number
  gold: number
  /** frente a su rival de línea (null si no hay posiciones) */
  diff: number | null
  /** shutdown estimado */
  bounty: number
}): React.JSX.Element {
  const mirrored = side === 'CHAOS'
  return (
    <motion.div
      initial={{ opacity: 0, x: mirrored ? 40 : -40 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.06, duration: 0.5, ease: EASE }}
      className={`relative flex max-h-24 min-h-0 flex-1 items-center gap-2 overflow-hidden rounded-xl border px-2.5 py-1 ${mirrored ? 'flex-row-reverse text-right' : ''} ${
        local ? 'border-gold/60 bg-gold/[0.09]' : 'border-line-soft bg-ink-2/70'
      }`}
    >
      <div className="relative">
        <ChampIcon
          id={champ?.id ?? 0}
          className={`h-11 w-11 rounded-lg transition-[filter] duration-500 ${p.isDead ? 'grayscale brightness-50' : ''}`}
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
          {roundBounty(bounty) >= 50 && (
            <span
              title="Shutdown estimado: el oro extra que da al morir"
              className="shrink-0 rounded-full border border-gold/50 bg-gold/15 px-1.5 font-ui text-[10px] font-bold tabular-nums text-gold-hi"
            >
              💰 {roundBounty(bounty)}
            </span>
          )}
        </div>
        <div className="font-display text-xs font-bold text-muted">{p.championName}</div>
      </div>
      <div className="w-[76px] shrink-0 text-center">
        <motion.div
          key={`${p.scores.kills}-${p.scores.deaths}-${p.scores.assists}`}
          initial={{ scale: 1.3, color: '#ffe2a3' }}
          animate={{ scale: 1, color: '#e8ecf4' }}
          className="font-ui text-base font-bold tabular-nums"
        >
          {p.scores.kills}/<span className="text-loss">{p.scores.deaths}</span>/{p.scores.assists}
        </motion.div>
        <div
          className="font-ui text-[11px] text-muted"
          title="Riot solo da el CS de 10 en 10: en el juego puede ser hasta 9 más"
        >
          {p.scores.creepScore}+ CS
        </div>
      </div>
      <div
        className="w-12 shrink-0 text-center font-ui leading-tight"
        title="Oro en objetos · diferencia con su rival de línea"
      >
        <div className="text-[13px] font-bold tabular-nums text-gold-hi">{k(gold)}</div>
        {diff !== null && <Diff value={diff} className="text-[11px] font-semibold tabular-nums" />}
      </div>
      <div className="grid shrink-0 grid-cols-3 gap-0.5" dir={mirrored ? 'rtl' : undefined}>
        {Array.from({ length: 6 }, (_, i) => (
          <ItemIcon
            key={i}
            id={p.items.find((it) => it.slot === i)?.itemID ?? 0}
            className="h-5 w-5"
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
  const { live, session, bounties } = useGame()
  const summoner = useLcu((s) => s.summoner)
  const itemById = useGameData((s) => s.itemById)
  const lookup = useChampLookup()
  const localName = summoner?.gameName
  const localPlayer = live?.allPlayers.find((p) => p.riotIdGameName === localName)
  const localChamp = localPlayer ? lookup(localPlayer) : undefined
  useBackdrop(localChamp ? champSplash(localChamp.id) : undefined, 0.3, 'arc')

  const events = live?.events.Events
  const players = live?.allPlayers
  const feed = useMemo(
    () =>
      events && players ? buildFeed(events, players, localName, bounties?.kills).slice(-60) : [],
    // Solo se recalcula cuando llegan sucesos nuevos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events?.length, localName]
  )
  // Sucesos: bajan solos mientras estés abajo del todo; si subes, se quedan donde estás.
  const feedRef = useRef<HTMLUListElement>(null)
  const [pinned, setPinned] = useState(true)
  const [unseen, setUnseen] = useState(0)
  const pinnedRef = useRef(true)
  const seenRef = useRef(feed.length)
  useEffect(() => {
    const el = feedRef.current
    if (!el) return
    if (pinnedRef.current) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
      seenRef.current = feed.length
    } else setUnseen(Math.max(0, feed.length - seenRef.current))
  }, [feed.length])
  const lastTop = useRef(0)
  const onFeedScroll = (): void => {
    const el = feedRef.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24
    // Solo se suelta si el usuario sube (el desplazamiento automático siempre baja).
    const up = el.scrollTop < lastTop.current - 2
    lastTop.current = el.scrollTop
    const next = atBottom ? true : up ? false : pinnedRef.current
    if (next !== pinnedRef.current) {
      pinnedRef.current = next
      setPinned(next)
    }
    if (atBottom) {
      seenRef.current = feed.length
      setUnseen(0)
    }
  }
  const toBottom = (): void => {
    const el = feedRef.current
    pinnedRef.current = true
    setPinned(true)
    setUnseen(0)
    seenRef.current = feed.length
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }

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

  // Como en el juego: el lado azul a la izquierda y el rojo a la derecha. Los nombres y los
  // colores dicen cuál es tu equipo.
  const ally: 'ORDER' | 'CHAOS' = localPlayer?.team ?? 'ORDER'
  const enemy: 'ORDER' | 'CHAOS' = ally === 'ORDER' ? 'CHAOS' : 'ORDER'
  const sides: ('ORDER' | 'CHAOS')[] = ['ORDER', 'CHAOS']
  const tone = (t: 'ORDER' | 'CHAOS'): string => (t === ally ? 'text-arc' : 'text-loss')

  const price = (id: number): number => itemById.get(id)?.priceTotal ?? 0
  const gold = new Map(live.allPlayers.map((p) => [p, itemGold(p, price)]))
  const teamGold = (t: 'ORDER' | 'CHAOS'): number =>
    live.allPlayers.filter((p) => p.team === t).reduce((n, p) => n + (gold.get(p) ?? 0), 0)
  const allyGold = teamGold(ally)
  const enemyGold = teamGold(enemy)
  const laneDiff = (p: LivePlayer): number | null => {
    if (!p.position) return null
    const rival = live.allPlayers.find((x) => x.team !== p.team && x.position === p.position)
    return rival ? (gold.get(p) ?? 0) - (gold.get(rival) ?? 0) : null
  }
  const blueGold = teamGold('ORDER')
  const redGold = teamGold('CHAOS')
  const blueShare = blueGold + redGold > 0 ? blueGold / (blueGold + redGold) : 0.5

  const scoreBox = (t: 'ORDER' | 'CHAOS'): React.JSX.Element => (
    <div className={t === 'ORDER' ? 'text-right' : ''}>
      <motion.div
        key={score(t)}
        initial={{ scale: 1.5 }}
        animate={{ scale: 1 }}
        className={`font-display text-4xl font-bold leading-none ${tone(t)}`}
      >
        {score(t)}
      </motion.div>
      <div className="mt-1 whitespace-nowrap font-ui text-[11px] text-muted">
        🏰 {count('TurretKilled', t)} · 🐉 {count('DragonKill', t)} · 👁 {count('BaronKill', t)}
      </div>
    </div>
  )

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden px-6 py-4">
      <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <motion.span
              className="h-2 w-2 rounded-full bg-loss"
              animate={{ opacity: [1, 0.3, 1] }}
              transition={{ duration: 1.2, repeat: Infinity }}
            />
            <span className="ui-label text-[10px] text-loss">En directo</span>
          </div>
          <div className="truncate font-display text-xl font-bold text-gold-gradient">
            Partida en curso
          </div>
          <div className="truncate font-ui text-[11px] text-muted">
            {session?.gameData.isCustomGame
              ? 'Personalizada'
              : queueName(session?.gameData.queue.id)}{' '}
            ·{' '}
            {live.gameData.mapName === 'Map12' ? 'Abismo de los Lamentos' : 'Grieta del Invocador'}
          </div>
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-6">
            {scoreBox('ORDER')}
            <div className="glass flex flex-col items-center rounded-2xl px-5 py-1.5">
              <span className="font-display text-2xl font-bold tabular-nums text-gold-hi">
                {clock(live.gameData.gameTime)}
              </span>
              <span className="ui-label text-[8px] text-muted">tiempo de juego</span>
            </div>
            {scoreBox('CHAOS')}
          </div>
          <div
            className="flex w-[380px] items-center gap-2 font-ui text-xs"
            title="Oro en objetos de cada equipo"
          >
            <span className={`w-12 text-right font-bold tabular-nums ${tone('ORDER')}`}>
              {k(blueGold)}
            </span>
            <div
              className={`relative h-1.5 flex-1 overflow-hidden rounded-full ${ally === 'CHAOS' ? 'bg-arc/70' : 'bg-loss/50'}`}
            >
              <motion.div
                className={`absolute inset-y-0 left-0 rounded-full ${ally === 'ORDER' ? 'bg-arc' : 'bg-loss/80'}`}
                animate={{ width: `${blueShare * 100}%` }}
                transition={{ duration: 0.8 }}
              />
              <span className="absolute inset-y-0 left-1/2 w-px bg-ink" />
            </div>
            <span className={`w-12 font-bold tabular-nums ${tone('CHAOS')}`}>{k(redGold)}</span>
          </div>
          <div className="font-ui text-[11px] text-muted">
            Diferencia de oro:{' '}
            <span className={`font-bold ${allyGold >= enemyGold ? 'text-arc' : 'text-loss'}`}>
              {k(Math.abs(allyGold - enemyGold))} para{' '}
              {allyGold >= enemyGold ? 'tu equipo' : 'el enemigo'}
            </span>
          </div>
        </div>
        <div className="flex justify-end gap-6 text-right font-ui text-sm">
          {localPlayer && (
            <>
              <div>
                <div className="text-muted">Tu oro</div>
                <div className="font-display text-xl font-bold text-gold-hi">
                  {Math.round(live.activePlayer.currentGold).toLocaleString('es-ES')}
                </div>
              </div>
              <MyBounty value={bounties?.shutdown.get(localPlayer.summonerName) ?? 0} />
            </>
          )}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_300px_minmax(0,1fr)] gap-3">
        {sides.map((t, ti) => (
          <div
            key={t}
            className={`flex min-h-0 min-w-0 flex-col gap-1.5 ${ti === 1 ? 'order-3' : ''}`}
          >
            <div className={`ui-label shrink-0 ${tone(t)} ${ti === 1 ? 'text-right' : ''}`}>
              {t === ally ? 'Tu equipo' : 'Equipo enemigo'}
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
                  gold={gold.get(p) ?? 0}
                  diff={laneDiff(p)}
                  bounty={bounties?.shutdown.get(p.summonerName) ?? 0}
                />
              ))}
          </div>
        ))}
        <div className="order-2 flex min-h-0 flex-col gap-3">
          {localChamp && localPlayer && (
            <BuildCard
              championId={localChamp.id}
              role={localPlayer.position}
              inventory={[...localPlayer.items]
                .sort((a, b) => a.slot - b.slot)
                .map((i) => i.itemID)}
            />
          )}
          <div className="glass relative flex min-h-0 flex-1 flex-col rounded-[18px] p-3">
            <div className="ui-label mb-2 text-muted">Sucesos</div>
            <ul
              ref={feedRef}
              onScroll={onFeedScroll}
              className="-mr-2 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-2"
            >
              <AnimatePresence initial={false}>
                {feed.map((t) => (
                  <motion.li
                    key={t.id}
                    layout
                    initial={{ opacity: 0, y: 14, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    className={`flex shrink-0 items-start gap-2 rounded-lg border-l-2 px-2.5 py-1.5 text-xs ${
                      t.mine === true
                        ? 'border-arc'
                        : t.mine === false
                          ? 'border-loss'
                          : 'border-gold'
                    } ${t.big ? 'bg-gold/[0.09] font-semibold text-gold-hi' : 'bg-white/[0.03]'}`}
                  >
                    <span>{t.icon}</span>
                    <span className="flex-1 leading-snug">
                      {t.text}
                      {t.gold && <KillGoldLine gold={t.gold} />}
                    </span>
                    <span className="font-ui text-[10px] font-normal text-muted">
                      {clock(t.time)}
                    </span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            <AnimatePresence>
              {!pinned && (
                <motion.button
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  onClick={toBottom}
                  className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-gold/50 bg-ink/95 px-3 py-1 font-ui text-[11px] font-semibold text-gold-hi shadow-lg"
                >
                  ↓ {unseen > 0 ? `${unseen} nuevo${unseen > 1 ? 's' : ''}` : 'Ir abajo'}
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  )
}
