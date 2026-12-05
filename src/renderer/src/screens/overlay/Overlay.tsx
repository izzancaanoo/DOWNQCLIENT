import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { fullBuild } from '@shared/itemSet'
import { AnimatePresence, motion } from 'framer-motion'
import type { LiveGameData, LivePlayer } from '@shared/types'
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
  // Tu equipo a la izquierda.
  const ally: Side = findLocal(g)?.team ?? 'ORDER'
  const enemy: Side = ally === 'ORDER' ? 'CHAOS' : 'ORDER'
  return (
    <Card className="flex items-center gap-4">
      <div className="text-right">
        <div className="font-display text-2xl font-bold leading-none text-arc">{kills(ally)}</div>
        <div className="text-[10px] text-muted">
          🏰{count('TurretKilled', ally)} 🐉{count('DragonKill', ally)}
        </div>
      </div>
      <div className="font-display text-xl font-bold tabular-nums text-gold-hi">
        {clock(g.gameData.gameTime)}
      </div>
      <div>
        <div className="font-display text-2xl font-bold leading-none text-loss">{kills(enemy)}</div>
        <div className="text-[10px] text-muted">
          🏰{count('TurretKilled', enemy)} 🐉{count('DragonKill', enemy)}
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
  // Tu equipo a la izquierda.
  const mine: Side = findLocal(g)?.team ?? 'ORDER'
  const blue = total(mine)
  const red = total(mine === 'ORDER' ? 'CHAOS' : 'ORDER')
  const share = blue + red > 0 ? blue / (blue + red) : 0.5
  const diff = blue - red
  return (
    <Card className="w-64">
      <div className="flex items-center gap-2 text-xs">
        <span className="w-11 text-right font-bold tabular-nums text-arc">{k(blue)}</span>
        <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-loss/60">
          <motion.div
            className="absolute inset-y-0 left-0 bg-arc"
            animate={{ width: `${share * 100}%` }}
          />
        </div>
        <span className="w-11 font-bold tabular-nums text-loss">{k(red)}</span>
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
  const owned = new Set(me.items.map((i) => i.itemID))
  const steps = fullBuild(build)
  const next = steps.find((id) => id && !owned.has(id))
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

function ObjectiveRow({
  icon,
  label,
  at,
  t
}: {
  icon: string
  label: string
  at: number
  t: number
}): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span>
        {icon} {label}
      </span>
      {at <= t ? (
        <b className="text-win">¡Disponible!</b>
      ) : (
        <b className="tabular-nums text-gold-hi">{clock(at - t)}</b>
      )}
    </div>
  )
}

function ObjectivesWidget({ g }: { g: LiveGameData }): React.JSX.Element {
  const t = g.gameData.gameTime
  const events = g.events.Events
  const last = (name: string): number | null => {
    const e = [...events].reverse().find((x) => x.EventName === name)
    return e ? e.EventTime : null
  }
  // Tiempos habituales de aparición (pueden cambiar con los parches: por eso «aprox.»).
  const dragonAt = (last('DragonKill') ?? 0) + 300
  const baronLast = last('BaronKill')
  const baronAt = baronLast !== null ? baronLast + 360 : 1200
  return (
    <Card className="w-48">
      <ObjectiveRow icon="🐉" label="Dragón" at={dragonAt} t={t} />
      <ObjectiveRow icon="👁" label="Barón" at={baronAt} t={t} />
      <div className="mt-0.5 text-[9px] text-muted">Tiempos aproximados</div>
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

const RENDER: Record<OverlayWidget, (p: { g: LiveGameData }) => React.JSX.Element | null> = {
  clock: ClockWidget,
  gold: GoldWidget,
  stats: StatsWidget,
  build: BuildWidget,
  objectives: ObjectivesWidget,
  feed: FeedWidget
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
      {g && (
        <div style={{ opacity: editing ? 1 : opacity }}>
          {OVERLAY_WIDGETS.filter((w) => widgets[w.id].on).map((w) => {
            const Widget = RENDER[w.id]
            return (
              <Placed key={w.id} id={w.id} editing={editing}>
                <Widget g={g} />
              </Placed>
            )
          })}
        </div>
      )}
    </div>
  )
}
