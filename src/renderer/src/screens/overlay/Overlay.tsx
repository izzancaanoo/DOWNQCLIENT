import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { adaptBuild } from '@shared/itemSet'
import { AnimatePresence, motion } from 'framer-motion'
import type { LiveEvent, LiveGameData, LivePlayer } from '@shared/types'
import type { OverlayClip } from '@shared/api'
import { lcuGet } from '@renderer/lib/lcu'
import { useBuilds } from '@renderer/lib/builds'
import { clock } from '@renderer/lib/queues'
import { useGameData } from '@renderer/stores/gameData'
import {
  DEFAULT_PLACES,
  OVERLAY_WIDGETS,
  setWidget,
  useSettings,
  type OverlayWidget
} from '@renderer/stores/settings'
import { ItemIcon } from '@renderer/components/ui/GameIcons'
import { buildFeed } from '../game/feed'
import { BountyTracker, roundBounty, type Bounties } from '../game/bounty'
import { SAMPLE_GAME } from './sample'
import { TwitchChatWidget } from './TwitchChat'

type Side = 'ORDER' | 'CHAOS'

const k = (n: number): string =>
  n >= 1000
    ? `${(n / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}k`
    : String(Math.round(n))

/** Nombre del jugador local según la API del juego. */
function localName(g: LiveGameData): string {
  return (g.activePlayer.riotId ?? g.activePlayer.summonerName ?? '').split('#')[0]
}

function findLocal(g: LiveGameData): LivePlayer | undefined {
  const name = localName(g)
  return g.allPlayers.find(
    (p) => p.riotIdGameName === name || p.summonerName.split('#')[0] === name
  )
}

// ───────────────────────── elementos ─────────────────────────

function Card({
  children,
  className = ''
}: {
  children: ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <div
      className={`rounded-xl border border-gold/25 bg-[#070a12]/85 px-3 py-2 font-ui text-fg shadow-[0_6px_24px_rgb(0_0_0/0.5)] ${className}`}
    >
      {children}
    </div>
  )
}

function ClockWidget({ g }: { g: LiveGameData }): React.JSX.Element {
  const kills = (t: Side): number =>
    g.allPlayers.filter((p) => p.team === t).reduce((n, p) => n + p.scores.kills, 0)
  const team = (name?: string): Side | null =>
    g.allPlayers.find((p) => p.riotIdGameName === name || p.summonerName === name)?.team ?? null
  const count = (ev: string, t: Side): number =>
    g.events.Events.filter((e) => e.EventName === ev && team(e.KillerName) === t).length
  // Como en el juego: lado azul a la izquierda; el color dice cuál es tu equipo.
  const ally: Side = findLocal(g)?.team ?? 'ORDER'
  const tone = (s: Side): string => (s === ally ? 'text-arc' : 'text-loss')
  const left: Side = 'ORDER'
  const right: Side = 'CHAOS'
  return (
    <Card className="flex items-center gap-4">
      <div className="text-right">
        <div className={`font-display text-2xl font-bold leading-none ${tone(left)}`}>
          {kills(left)}
        </div>
        <div className="text-[10px] text-muted">
          🏰{count('TurretKilled', left)} 🐉{count('DragonKill', left)}
        </div>
      </div>
      <div className="font-display text-xl font-bold tabular-nums text-gold-hi">
        {clock(g.gameData.gameTime)}
      </div>
      <div>
        <div className={`font-display text-2xl font-bold leading-none ${tone(right)}`}>
          {kills(right)}
        </div>
        <div className="text-[10px] text-muted">
          🏰{count('TurretKilled', right)} 🐉{count('DragonKill', right)}
        </div>
      </div>
    </Card>
  )
}

function useItemGold(): (p: LivePlayer) => number {
  const itemById = useGameData((s) => s.itemById)
  return (p) =>
    p.items.reduce(
      (n, it) =>
        n + ((itemById.get(it.itemID)?.priceTotal ?? 0) || it.price || 0) * (it.count || 1),
      0
    )
}

function GoldWidget({ g }: { g: LiveGameData }): React.JSX.Element {
  const gold = useItemGold()
  const total = (t: Side): number =>
    g.allPlayers.filter((p) => p.team === t).reduce((n, p) => n + gold(p), 0)
  // Lado azul a la izquierda, como en el juego.
  const mine: Side = findLocal(g)?.team ?? 'ORDER'
  const blue = total('ORDER')
  const red = total('CHAOS')
  const share = blue + red > 0 ? blue / (blue + red) : 0.5
  const diff = mine === 'ORDER' ? blue - red : red - blue
  const blueMine = mine === 'ORDER'
  return (
    <Card className="w-64">
      <div className="flex items-center gap-2 text-xs">
        <span
          className={`w-11 text-right font-bold tabular-nums ${blueMine ? 'text-arc' : 'text-loss'}`}
        >
          {k(blue)}
        </span>
        <div
          className={`relative h-1.5 flex-1 overflow-hidden rounded-full ${blueMine ? 'bg-loss/60' : 'bg-arc/60'}`}
        >
          <motion.div
            className={`absolute inset-y-0 left-0 ${blueMine ? 'bg-arc' : 'bg-loss'}`}
            animate={{ width: `${share * 100}%` }}
          />
        </div>
        <span className={`w-11 font-bold tabular-nums ${blueMine ? 'text-loss' : 'text-arc'}`}>
          {k(red)}
        </span>
      </div>
      <div className="mt-1 text-center text-[11px] text-muted">
        Tu equipo:{' '}
        <b className={diff >= 0 ? 'text-win' : 'text-loss'}>
          {diff >= 0 ? '+' : '−'}
          {k(Math.abs(diff))}
        </b>
      </div>
    </Card>
  )
}

// Shutdown y oro de los asesinatos (estimados), una vez por cada lectura de la API.
const liveTracker = new BountyTracker()
const sampleTracker = new BountyTracker()
const bountyCache = new WeakMap<LiveGameData, Bounties>()
function bountiesOf(g: LiveGameData): Bounties {
  let b = bountyCache.get(g)
  if (!b) {
    b = (g === SAMPLE_GAME ? sampleTracker : liveTracker).update(g)
    bountyCache.set(g, b)
  }
  return b
}

function StatsWidget({ g }: { g: LiveGameData }): React.JSX.Element | null {
  const me = findLocal(g)
  if (!me) return null
  const minutes = Math.max(1, g.gameData.gameTime / 60)
  const s = me.scores
  const kda = (s.kills + s.assists) / Math.max(1, s.deaths)
  return (
    <Card className="flex items-center gap-4 text-sm">
      <div>
        <div className="font-bold tabular-nums">
          {s.kills}/<span className="text-loss">{s.deaths}</span>/{s.assists}
        </div>
        <div className="text-[10px] text-muted">KDA {kda.toFixed(1)}</div>
      </div>
      <div>
        <div className="font-bold tabular-nums">{s.creepScore}+</div>
        <div className="text-[10px] text-muted">{(s.creepScore / minutes).toFixed(1)} CS/min</div>
      </div>
      <div>
        <div className="font-bold tabular-nums text-gold-hi">
          {Math.round(g.activePlayer.currentGold)}
        </div>
        <div className="text-[10px] text-muted">oro</div>
      </div>
      <div title="Shutdown estimado: el oro extra que das si mueres">
        <div className="font-bold tabular-nums text-gold">
          {roundBounty(bountiesOf(g).shutdown.get(me.summonerName) ?? 0) || '—'}
        </div>
        <div className="text-[10px] text-muted">shutdown</div>
      </div>
    </Card>
  )
}

function BuildWidget({ g }: { g: LiveGameData }): React.JSX.Element | null {
  const me = findLocal(g)
  const { championByAlias, champions, itemById } = useGameData()
  const champ = me
    ? (championByAlias.get(
        me.rawChampionName.replace('game_character_displayname_', '').toLowerCase()
      ) ?? champions.find((c) => c.name === me.championName))
    : undefined
  const { result } = useBuilds(champ?.id ?? 0, me?.position ?? '')
  const build = result?.builds[0]
  if (!me || !build) return null
  const inventory = [...me.items].sort((x, y) => x.slot - y.slot).map((i) => i.itemID)
  const owned = new Set(inventory)
  // Se adapta a lo que compras aunque sigas otro orden u otros objetos.
  const next = adaptBuild(build, inventory, itemById).next
  if (!next) {
    return <Card className="text-xs text-win">✓ Build completa</Card>
  }
  const price = (id: number): number => itemById.get(id)?.priceTotal ?? 0
  const parts = [...(itemById.get(next)?.from ?? [])].sort((a, b) => price(b) - price(a))
  return (
    <Card>
      <div className="text-[10px] uppercase tracking-wider text-muted">Siguiente objeto</div>
      <div className="mt-1 flex items-center gap-1.5">
        {parts.map((c, i) => (
          <ItemIcon key={i} id={c} className={`h-7 w-7 ${owned.has(c) ? 'ring-2 ring-win' : ''}`} />
        ))}
        {parts.length > 0 && <span className="text-gold/70">→</span>}
        <ItemIcon id={next} className="h-9 w-9 ring-1 ring-gold" />
        <div className="ml-1 max-w-36">
          <div className="truncate text-xs font-semibold text-gold-hi">
            {itemById.get(next)?.name}
          </div>
          <div className="text-[10px] text-muted">{price(next)} de oro</div>
        </div>
      </div>
    </Card>
  )
}

const DRAGON_NAME: Record<string, string> = {
  Fire: 'infernal',
  Earth: 'de montaña',
  Water: 'del océano',
  Air: 'de nubes',
  Hextech: 'hextech',
  Chemtech: 'quimtech'
}

interface Objective {
  icon: string
  label: string
  /** segundo de partida en que aparece */
  at: number
  /** detalle (tipo de dragón, cuántas larvas quedan…) */
  note?: string
}

/**
 * Próximos objetivos con los tiempos de la temporada 2026: dragón a los 5:00 (reaparece a los
 * 5 min), larvas a los 8:00 (hasta las 14:45), heraldo a los 15:00 (hasta las 19:45) y barón a
 * los 20:00 (reaparece a los 6 min). El dragón ancestral sale 6 min después del alma.
 * El tipo de dragón se sabe a partir del tercero: desde ahí todos son del mismo elemento.
 */
function upcomingObjectives(g: LiveGameData): Objective[] {
  const t = g.gameData.gameTime
  const events = g.events.Events
  const all = (name: string): LiveEvent[] => events.filter((x) => x.EventName === name)
  const lastAt = (list: LiveEvent[]): number | null => list.at(-1)?.EventTime ?? null
  const out: Objective[] = []

  // Dragones
  const drakes = all('DragonKill')
  const elementals = drakes.filter((d) => d.DragonType !== 'Elder')
  const team = (name?: string): Side | null =>
    g.allPlayers.find((p) => p.riotIdGameName === name || p.summonerName === name)?.team ?? null
  const perTeam = (s: Side): number => elementals.filter((d) => team(d.KillerName) === s).length
  const soul = perTeam('ORDER') >= 4 || perTeam('CHAOS') >= 4
  const lastDrake = lastAt(drakes)
  if (soul) {
    out.push({ icon: '🐲', label: 'Dragón ancestral', at: (lastDrake ?? t) + 360 })
  } else {
    const kind = elementals[2]?.DragonType
    out.push({
      icon: '🐉',
      label: kind ? `Dragón ${DRAGON_NAME[kind] ?? ''}` : 'Dragón',
      at: lastDrake === null ? 300 : lastDrake + 300,
      note: kind ? undefined : elementals.length < 2 ? 'tipo al azar' : 'tipo nuevo'
    })
  }

  // Larvas del Vacío: un grupo de 3 a los 8:00; se van a las 14:45.
  const grubs = all('HordeKill').length
  if (grubs < 3 && t < 885)
    out.push({
      icon: '🪲',
      label: 'Larvas del Vacío',
      at: 480,
      note: grubs ? `quedan ${3 - grubs}` : undefined
    })

  // Heraldo: a los 15:00, se va a las 19:45.
  if (!all('HeraldKill').length && t < 1185)
    out.push({ icon: '🦀', label: 'Heraldo de la Grieta', at: 900 })

  // Barón
  const baron = lastAt(all('BaronKill'))
  out.push({ icon: '👁', label: 'Barón Nashor', at: baron === null ? 1200 : baron + 360 })

  return out.sort((a, b) => Math.max(a.at, t) - Math.max(b.at, t) || a.at - b.at)
}

function ObjectivesWidget({ g }: { g: LiveGameData }): React.JSX.Element {
  const t = g.gameData.gameTime
  const list = upcomingObjectives(g)
  const [first, ...rest] = list
  return (
    <Card className="w-60">
      <div className="text-[10px] uppercase tracking-wider text-muted">Siguiente objetivo</div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-sm font-semibold text-gold-hi">
          {first.icon} {first.label}
        </span>
        {first.at <= t ? (
          <b className="shrink-0 text-sm text-win">¡Disponible!</b>
        ) : (
          <b className="shrink-0 text-sm tabular-nums text-gold-hi">{clock(first.at - t)}</b>
        )}
      </div>
      {first.note && <div className="text-[10px] text-muted">{first.note}</div>}
      <div className="mt-1.5 flex flex-col gap-0.5 border-t border-white/10 pt-1.5">
        {rest.map((o) => (
          <div key={o.label} className="flex items-center justify-between gap-2 text-xs">
            <span className="min-w-0 truncate text-fg/80">
              {o.icon} {o.label}
              {o.note && <span className="text-muted"> · {o.note}</span>}
            </span>
            {o.at <= t ? (
              <b className="shrink-0 text-win">Disponible</b>
            ) : (
              <b className="shrink-0 tabular-nums text-fg/80">{clock(o.at - t)}</b>
            )}
          </div>
        ))}
      </div>
      <div className="mt-1 text-[9px] text-muted">Tiempos aproximados</div>
    </Card>
  )
}

function FeedWidget({ g }: { g: LiveGameData }): React.JSX.Element {
  const feed = buildFeed(g.events.Events, g.allPlayers, localName(g), bountiesOf(g).kills).slice(-5)
  return (
    <div className="flex w-72 flex-col gap-1">
      <AnimatePresence initial={false}>
        {feed.map((f) => (
          <motion.div
            key={f.id}
            layout
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            className={`rounded-lg border-l-2 bg-[#070a12]/85 px-2.5 py-1 font-ui text-xs ${
              f.mine === true ? 'border-arc' : f.mine === false ? 'border-loss' : 'border-gold'
            } ${f.big ? 'font-semibold text-gold-hi' : 'text-fg'}`}
          >
            {f.icon} {f.text}
            {f.gold && (
              <span className="ml-1 font-semibold text-gold-hi">
                +≈{f.gold.total}
                {f.gold.shutdown >= 10 && (
                  <span className="text-gold"> ({f.gold.shutdown} shutdown)</span>
                )}
              </span>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

const RENDER: Record<
  OverlayWidget,
  (p: { g: LiveGameData; editing: boolean }) => React.JSX.Element | null
> = {
  clock: ClockWidget,
  gold: GoldWidget,
  stats: StatsWidget,
  build: BuildWidget,
  objectives: ObjectivesWidget,
  feed: FeedWidget,
  twitch: TwitchChatWidget
}

// ───────────────────────── colocación ─────────────────────────

function Placed({
  id,
  editing,
  children
}: {
  id: OverlayWidget
  editing: boolean
  children: ReactNode
}): React.JSX.Element {
  const place = useSettings((s) => s.overlayWidgets[id])
  const scale = useSettings((s) => s.overlayScale)
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const start = useRef<{ px: number; py: number; x: number; y: number } | null>(null)
  const x = drag?.x ?? place.x
  const y = drag?.y ?? place.y
  const label = OVERLAY_WIDGETS.find((w) => w.id === id)?.label

  return (
    <div
      className={`absolute ${editing ? 'cursor-move rounded-xl outline-2 outline-offset-4 outline-dashed outline-gold/70' : ''}`}
      style={{
        left: `${x * 100}%`,
        top: `${y * 100}%`,
        transform: `scale(${scale})`,
        transformOrigin: 'top left'
      }}
      onPointerDown={(e) => {
        if (!editing) return
        e.currentTarget.setPointerCapture(e.pointerId)
        start.current = { px: e.clientX, py: e.clientY, x, y }
      }}
      onPointerMove={(e) => {
        const s = start.current
        if (!s) return
        setDrag({
          x: Math.min(0.98, Math.max(0, s.x + (e.clientX - s.px) / window.innerWidth)),
          y: Math.min(0.98, Math.max(0, s.y + (e.clientY - s.py) / window.innerHeight))
        })
      }}
      onPointerUp={() => {
        if (drag) setWidget(id, drag)
        start.current = null
        setDrag(null)
      }}
    >
      {editing && (
        <div className="absolute -top-6 left-0 whitespace-nowrap rounded bg-gold px-1.5 font-ui text-[10px] font-bold uppercase text-ink">
          {label}
        </div>
      )}
      <div className={editing ? 'pointer-events-none' : ''}>{children}</div>
    </div>
  )
}

function EditBar(): React.JSX.Element {
  const s = useSettings()
  return (
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className="absolute left-1/2 top-[42%] z-50 flex -translate-x-1/2 flex-col items-center gap-2 rounded-2xl border border-gold/50 bg-[#0b1222]/95 px-5 py-3 font-ui shadow-2xl"
    >
      <div className="text-sm text-fg">
        <b className="text-gold-hi">Personalizar overlay</b> · arrastra cada elemento donde quieras
      </div>
      <div className="flex flex-wrap justify-center gap-1.5">
        {OVERLAY_WIDGETS.map((w) => {
          const on = s.overlayWidgets[w.id].on
          return (
            <button
              key={w.id}
              onClick={() => setWidget(w.id, { on: !on })}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${on ? 'border-gold bg-gold/20 text-gold-hi' : 'border-line text-muted'}`}
            >
              {on ? '✓ ' : ''}
              {w.label}
            </button>
          )
        })}
      </div>
      <div className="flex gap-2">
        <button
          onClick={() => s.set({ overlayWidgets: DEFAULT_PLACES })}
          className="rounded-full border border-line px-3 py-1 text-xs text-muted hover:text-fg"
        >
          Restablecer posiciones
        </button>
        <button
          onClick={() => window.downq.overlay.edit(false)}
          className="rounded-full bg-gold px-5 py-1 text-xs font-bold uppercase text-ink"
        >
          Listo
        </button>
      </div>
    </motion.div>
  )
}

/** Ventana del overlay (se carga con `#overlay`). */
// ───────────────────────── aviso de clip ─────────────────────────

const OBJECTIVE_ES: Record<string, string> = {
  Baron: 'Barón',
  Dragon: 'Dragón',
  Elder: 'Dragón Ancestral',
  Herald: 'Heraldo',
  Horde: 'Larvas del Vacío',
  Atakhan: 'Atakhan'
}

function clipLabel(c: OverlayClip): string {
  switch (c.kind) {
    case 'PENTAKILL':
      return 'Pentakill'
    case 'QUADRAKILL':
      return 'Quadrakill'
    case 'TRIPLEKILL':
      return 'Triplekill'
    case 'ACE':
      return 'Ace'
    case 'FIRST_BLOOD':
      return 'Primera sangre'
    case 'STEAL':
      return `Robo de ${OBJECTIVE_ES[c.objective ?? ''] ?? c.objective ?? 'objetivo'}`
  }
}

/** «Clip en marcha» cada vez que DownQClipper acepta una jugada; se va solo a los pocos segundos. */
function ClipNotices(): React.JSX.Element {
  const [clips, setClips] = useState<{ id: number; clip: OverlayClip }[]>([])
  useEffect(() => {
    let n = 0
    return window.downq.overlay.onClip((clip) => {
      const id = ++n
      setClips((list) => [...list.slice(-2), { id, clip }])
      setTimeout(() => setClips((list) => list.filter((c) => c.id !== id)), 5000)
    })
  }, [])
  return (
    <div className="pointer-events-none fixed left-1/2 top-[13%] z-50 flex -translate-x-1/2 flex-col items-center gap-2">
      <AnimatePresence>
        {clips.map(({ id, clip }) => (
          <motion.div
            key={id}
            layout
            initial={{ opacity: 0, y: -16, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="flex items-center gap-3 rounded-xl border border-[#9146ff]/60 bg-[#070a12]/90 py-2 pl-2.5 pr-4 font-ui text-fg shadow-[0_6px_28px_rgb(145_70_255/0.35)]"
          >
            <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-[#9146ff]">
              <motion.span
                className="absolute inset-0 rounded-lg bg-[#9146ff]"
                animate={{ scale: [1, 1.6], opacity: [0.6, 0] }}
                transition={{ duration: 1.2, repeat: Infinity }}
              />
              <svg viewBox="0 0 24 24" className="relative h-4 w-4" fill="white">
                <path d="M4 5h11a2 2 0 0 1 2 2v2.5l4-2.5v10l-4-2.5V17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />
              </svg>
            </span>
            <span className="leading-tight">
              <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-[#bf94ff]">
                Clip en marcha
              </span>
              <span className="block font-display text-base font-bold text-gold-hi">
                {clipLabel(clip)}
              </span>
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

export function OverlayApp(): React.JSX.Element {
  const [mode, setMode] = useState<'play' | 'edit'>('play')
  const [live, setLive] = useState<LiveGameData | null>(null)
  const widgets = useSettings((s) => s.overlayWidgets)
  const opacity = useSettings((s) => s.overlayOpacity)

  useEffect(() => {
    document.documentElement.style.background = 'transparent'
    document.body.style.background = 'transparent'
    void useGameData.getState().load()
    void window.downq.overlay.mode().then(setMode)
    return window.downq.overlay.onMode(setMode)
  }, [])

  useEffect(() => {
    let alive = true
    const tick = (): void => {
      lcuGet<LiveGameData>('/liveclientdata/allgamedata').then(
        (g) => alive && setLive(g),
        () => alive && setLive(null)
      )
    }
    tick()
    const t = setInterval(tick, 1000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])

  const editing = mode === 'edit'
  // Sin partida (p. ej. personalizando desde Ajustes) se enseñan datos de ejemplo.
  const g = useMemo(() => live ?? (editing ? SAMPLE_GAME : null), [live, editing])

  return (
    <div className={`fixed inset-0 select-none overflow-hidden ${editing ? 'bg-black/45' : ''}`}>
      {editing && <EditBar />}
      <ClipNotices />
      {g && (
        <div style={{ opacity: editing ? 1 : opacity }}>
          {OVERLAY_WIDGETS.filter((w) => widgets[w.id].on).map((w) => {
            const Widget = RENDER[w.id]
            return (
              <Placed key={w.id} id={w.id} editing={editing}>
                <Widget g={g} editing={editing} />
              </Placed>
            )
          })}
        </div>
      )}
    </div>
  )
}
