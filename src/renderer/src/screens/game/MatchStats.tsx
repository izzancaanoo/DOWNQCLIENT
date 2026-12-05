import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import type { EogPlayer, EogStats } from '@shared/types'
import { clock } from '@renderer/lib/queues'
import { useGameData } from '@renderer/stores/gameData'
import type { GameTimeline } from '@renderer/stores/game'
import { Modal } from '@renderer/components/ui/Modal'
import { ChampIcon } from '@renderer/components/ui/GameIcons'

const S = (p: EogPlayer, k: string): number => p.stats[k] ?? 0
const fmt = (n: number): string => Math.round(n).toLocaleString('es-ES')
const kfmt = (n: number): string =>
  Math.abs(n) >= 1000
    ? `${(n / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })}k`
    : String(Math.round(n))

const ALLY = ['#5fd4e6', '#4fb3e8', '#7be0c8', '#8fb8ff', '#59c3a6']
const ENEMY = ['#ff5d6c', '#ff8a5c', '#e86fa8', '#ffb04d', '#c77dff']

type Tab = 'resumen' | 'graficas' | 'evolucion'

interface Row {
  label: string
  value: (p: EogPlayer) => number
  show?: (p: EogPlayer) => string
  /** clave que tiene que existir para enseñar la fila */
  needs?: string
}

const SECTIONS: { title: string; rows: Row[] }[] = [
  {
    title: 'Combate',
    rows: [
      {
        label: 'KDA',
        value: (p) =>
          (S(p, 'CHAMPIONS_KILLED') + S(p, 'ASSISTS')) / Math.max(1, S(p, 'NUM_DEATHS')),
        show: (p) => `${S(p, 'CHAMPIONS_KILLED')}/${S(p, 'NUM_DEATHS')}/${S(p, 'ASSISTS')}`
      },
      {
        label: 'Mayor racha',
        value: (p) => S(p, 'LARGEST_KILLING_SPREE'),
        needs: 'LARGEST_KILLING_SPREE'
      },
      {
        label: 'Mayor multiasesinato',
        value: (p) => S(p, 'LARGEST_MULTI_KILL'),
        needs: 'LARGEST_MULTI_KILL'
      },
      {
        label: 'Mayor crítico',
        value: (p) => S(p, 'LARGEST_CRITICAL_STRIKE'),
        needs: 'LARGEST_CRITICAL_STRIKE'
      },
      {
        label: 'Control de masas (s)',
        value: (p) => S(p, 'TIME_CCING_OTHERS'),
        needs: 'TIME_CCING_OTHERS'
      }
    ]
  },
  {
    title: 'Daño',
    rows: [
      { label: 'Daño a campeones', value: (p) => S(p, 'TOTAL_DAMAGE_DEALT_TO_CHAMPIONS') },
      {
        label: '· Físico',
        value: (p) => S(p, 'PHYSICAL_DAMAGE_DEALT_TO_CHAMPIONS'),
        needs: 'PHYSICAL_DAMAGE_DEALT_TO_CHAMPIONS'
      },
      {
        label: '· Mágico',
        value: (p) => S(p, 'MAGIC_DAMAGE_DEALT_TO_CHAMPIONS'),
        needs: 'MAGIC_DAMAGE_DEALT_TO_CHAMPIONS'
      },
      {
        label: '· Verdadero',
        value: (p) => S(p, 'TRUE_DAMAGE_DEALT_TO_CHAMPIONS'),
        needs: 'TRUE_DAMAGE_DEALT_TO_CHAMPIONS'
      },
      {
        label: 'Daño total',
        value: (p) => S(p, 'TOTAL_DAMAGE_DEALT'),
        needs: 'TOTAL_DAMAGE_DEALT'
      },
      {
        label: 'Daño recibido',
        value: (p) => S(p, 'TOTAL_DAMAGE_TAKEN'),
        needs: 'TOTAL_DAMAGE_TAKEN'
      },
      {
        label: 'Daño mitigado',
        value: (p) => S(p, 'TOTAL_DAMAGE_SELF_MITIGATED'),
        needs: 'TOTAL_DAMAGE_SELF_MITIGATED'
      },
      { label: 'Curación', value: (p) => S(p, 'TOTAL_HEAL'), needs: 'TOTAL_HEAL' },
      {
        label: 'Daño a estructuras',
        value: (p) => S(p, 'TOTAL_DAMAGE_DEALT_TO_BUILDINGS'),
        needs: 'TOTAL_DAMAGE_DEALT_TO_BUILDINGS'
      },
      {
        label: 'Daño a objetivos',
        value: (p) => S(p, 'TOTAL_DAMAGE_DEALT_TO_OBJECTIVES'),
        needs: 'TOTAL_DAMAGE_DEALT_TO_OBJECTIVES'
      }
    ]
  },
  {
    title: 'Visión',
    rows: [
      { label: 'Puntuación de visión', value: (p) => S(p, 'VISION_SCORE') },
      { label: 'Guardianes colocados', value: (p) => S(p, 'WARD_PLACED'), needs: 'WARD_PLACED' },
      { label: 'Guardianes destruidos', value: (p) => S(p, 'WARD_KILLED'), needs: 'WARD_KILLED' },
      {
        label: 'Guardianes de control',
        value: (p) => S(p, 'VISION_WARDS_BOUGHT_IN_GAME'),
        needs: 'VISION_WARDS_BOUGHT_IN_GAME'
      }
    ]
  },
  {
    title: 'Ingresos',
    rows: [
      { label: 'Oro ganado', value: (p) => S(p, 'GOLD_EARNED') },
      { label: 'Oro gastado', value: (p) => S(p, 'GOLD_SPENT'), needs: 'GOLD_SPENT' },
      { label: 'Súbditos', value: (p) => S(p, 'MINIONS_KILLED') },
      { label: 'Monstruos', value: (p) => S(p, 'NEUTRAL_MINIONS_KILLED') },
      { label: 'Torres', value: (p) => S(p, 'TURRETS_KILLED'), needs: 'TURRETS_KILLED' },
      { label: 'Nivel', value: (p) => S(p, 'LEVEL') }
    ]
  }
]

// ───────────────────────── resumen (tabla) ─────────────────────────

function Summary({
  players,
  local,
  split
}: {
  players: EogPlayer[]
  local: string
  split: number
}): React.JSX.Element {
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <table className="w-full border-separate border-spacing-0 font-ui text-xs">
        <thead className="sticky top-0 z-10 bg-ink">
          <tr>
            <th className="w-44" />
            {players.map((p, i) => (
              <th
                key={p.puuid}
                className={`px-1 pb-2 pt-1 ${i === split ? 'border-l border-line-soft' : ''}`}
              >
                <ChampIcon
                  id={p.championId}
                  className={`mx-auto h-9 w-9 rounded-lg ring-2 ${p.puuid === local ? 'ring-gold' : i < split ? 'ring-arc/50' : 'ring-loss/50'}`}
                />
                <div className="mx-auto mt-1 max-w-16 truncate text-[10px] font-normal text-muted">
                  {p.gameName ?? p.summonerName}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        {SECTIONS.map((sec) => {
          const rows = sec.rows.filter(
            (r) => !r.needs || players.some((p) => p.stats[r.needs!] !== undefined)
          )
          if (!rows.length) return null
          return (
            <tbody key={sec.title}>
              <tr>
                <td colSpan={11} className="ui-label pb-1 pt-4 text-[10px] text-arc">
                  {sec.title}
                </td>
              </tr>
              {rows.map((r) => {
                const values = players.map(r.value)
                const max = Math.max(...values)
                return (
                  <tr key={r.label} className="group">
                    <td className="truncate py-1.5 pr-3 text-muted group-hover:text-fg">
                      {r.label}
                    </td>
                    {players.map((p, i) => {
                      const best = values[i] === max && max > 0
                      return (
                        <td
                          key={p.puuid}
                          className={`py-1.5 text-center tabular-nums group-hover:bg-white/[0.03] ${i === split ? 'border-l border-line-soft' : ''} ${best ? 'font-bold text-gold-hi' : p.puuid === local ? 'text-fg' : 'text-fg/75'}`}
                        >
                          {r.show
                            ? r.show(p)
                            : r.label === 'KDA'
                              ? values[i].toFixed(1)
                              : fmt(values[i])}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          )
        })}
      </table>
    </div>
  )
}

// ───────────────────────── gráficas de barras ─────────────────────────

const METRICS: {
  id: string
  label: string
  parts?: { key: string; color: string; label: string }[]
  key?: string
}[] = [
  {
    id: 'dmg',
    label: 'Daño a campeones',
    key: 'TOTAL_DAMAGE_DEALT_TO_CHAMPIONS',
    parts: [
      { key: 'PHYSICAL_DAMAGE_DEALT_TO_CHAMPIONS', color: '#ff8a5c', label: 'Físico' },
      { key: 'MAGIC_DAMAGE_DEALT_TO_CHAMPIONS', color: '#5fa8ff', label: 'Mágico' },
      { key: 'TRUE_DAMAGE_DEALT_TO_CHAMPIONS', color: '#f2f2f2', label: 'Verdadero' }
    ]
  },
  { id: 'taken', label: 'Daño recibido', key: 'TOTAL_DAMAGE_TAKEN' },
  { id: 'mitigated', label: 'Daño mitigado', key: 'TOTAL_DAMAGE_SELF_MITIGATED' },
  { id: 'heal', label: 'Curación', key: 'TOTAL_HEAL' },
  { id: 'gold', label: 'Oro', key: 'GOLD_EARNED' },
  { id: 'cs', label: 'Súbditos', key: 'MINIONS_KILLED' },
  { id: 'vision', label: 'Visión', key: 'VISION_SCORE' },
  { id: 'obj', label: 'Daño a objetivos', key: 'TOTAL_DAMAGE_DEALT_TO_OBJECTIVES' },
  { id: 'cc', label: 'Control de masas', key: 'TIME_CCING_OTHERS' }
]

function Bars({
  players,
  local,
  split
}: {
  players: EogPlayer[]
  local: string
  split: number
}): React.JSX.Element {
  const metrics = METRICS.filter((m) => players.some((p) => p.stats[m.key!] !== undefined))
  const [id, setId] = useState(metrics[0]?.id ?? 'dmg')
  const m = metrics.find((x) => x.id === id) ?? metrics[0]
  const total = (p: EogPlayer): number =>
    m.id === 'cs' ? S(p, 'MINIONS_KILLED') + S(p, 'NEUTRAL_MINIONS_KILLED') : S(p, m.key!)
  const max = Math.max(1, ...players.map(total))
  const stacked = m.parts && players.some((p) => p.stats[m.parts![0].key] !== undefined)
  const side = (from: number): EogPlayer[] =>
    from ? players.slice(split) : players.slice(0, split)
  const teamSum = (from: number): number => side(from).reduce((n, p) => n + total(p), 0)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-4 flex flex-wrap gap-2">
        {metrics.map((x) => (
          <button
            key={x.id}
            onClick={() => setId(x.id)}
            className={`rounded-full border px-3 py-1 font-ui text-xs font-semibold transition-colors ${x.id === m.id ? 'border-gold bg-gold/15 text-gold-hi' : 'border-line-soft text-muted hover:text-fg'}`}
          >
            {x.label}
          </button>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-6 overflow-y-auto">
        {[0, 1].map((from) => (
          <div key={from}>
            <div className="mb-2 flex items-baseline justify-between font-ui text-xs">
              <span className={`ui-label ${from ? 'text-loss' : 'text-arc'}`}>
                {from ? 'Equipo enemigo' : 'Tu equipo'}
              </span>
              <span className="text-muted">Total {kfmt(teamSum(from))}</span>
            </div>
            <div className="flex flex-col gap-2.5">
              {side(from).map((p, i) => {
                const v = total(p)
                return (
                  <div key={p.puuid} className="flex items-center gap-3">
                    <ChampIcon
                      id={p.championId}
                      className={`h-9 w-9 shrink-0 rounded-lg ${p.puuid === local ? 'ring-2 ring-gold' : ''}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex justify-between font-ui text-[11px]">
                        <span
                          className={`truncate ${p.puuid === local ? 'font-bold text-gold-hi' : 'text-muted'}`}
                        >
                          {p.gameName ?? p.summonerName}
                        </span>
                        <span className="font-bold tabular-nums text-fg">{fmt(v)}</span>
                      </div>
                      <div className="relative h-3 overflow-hidden rounded-full bg-white/5">
                        <motion.div
                          key={m.id}
                          className="absolute inset-y-0 left-0 flex overflow-hidden rounded-full"
                          initial={{ width: 0 }}
                          animate={{ width: `${(v / max) * 100}%` }}
                          transition={{ duration: 0.7, delay: i * 0.04 }}
                        >
                          {stacked ? (
                            m.parts!.map((part) => (
                              <span
                                key={part.key}
                                style={{
                                  width: `${v ? (S(p, part.key) / v) * 100 : 0}%`,
                                  background: part.color
                                }}
                              />
                            ))
                          ) : (
                            <span
                              className="h-full w-full"
                              style={{ background: from ? ENEMY[0] : ALLY[0] }}
                            />
                          )}
                        </motion.div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      {stacked && (
        <div className="mt-3 flex justify-center gap-4 font-ui text-[11px] text-muted">
          {m.parts!.map((part) => (
            <span key={part.key} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: part.color }} />
              {part.label}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

// ───────────────────────── evolución (líneas) ─────────────────────────

interface Series {
  key: string
  label: string
  color: string
  width?: number
  points: [number, number][]
  dashed?: boolean
}

const PAD = { l: 48, r: 14, t: 12, b: 26 }

function LineChart({
  series,
  zero,
  format = kfmt,
  W = 760,
  H = 240
}: {
  /** tamaño del dibujo (más pequeño = textos más grandes al estirarse) */
  W?: number
  H?: number
  series: Series[]
  /** dibuja la línea del 0 y colorea por encima/debajo (para diferencias) */
  zero?: boolean
  format?: (n: number) => string
}): React.JSX.Element {
  const [hover, setHover] = useState<number | null>(null)
  const all = series.flatMap((s) => s.points)
  const tMax = Math.max(60, ...all.map((p) => p[0]))
  let yMin = Math.min(0, ...all.map((p) => p[1]))
  let yMax = Math.max(1, ...all.map((p) => p[1]))
  if (zero) {
    const m = Math.max(Math.abs(yMin), Math.abs(yMax), 1)
    yMin = -m
    yMax = m
  }
  const x = (t: number): number => PAD.l + (t / tMax) * (W - PAD.l - PAD.r)
  const y = (v: number): number => PAD.t + (1 - (v - yMin) / (yMax - yMin)) * (H - PAD.t - PAD.b)
  const path = (pts: [number, number][]): string =>
    pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('')
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => yMin + f * (yMax - yMin))
  const tTicks = Array.from({ length: Math.floor(tMax / 300) + 1 }, (_, i) => i * 300)
  const times = series[0]?.points.map((p) => p[0]) ?? []

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const t = ((((e.clientX - r.left) / r.width) * W - PAD.l) / (W - PAD.l - PAD.r)) * tMax
          let best = 0
          times.forEach((tt, i) => {
            if (Math.abs(tt - t) < Math.abs(times[best] - t)) best = i
          })
          setHover(times.length ? best : null)
        }}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="dq-up" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5fd4e6" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#5fd4e6" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="dq-down" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#ff5d6c" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#ff5d6c" stopOpacity="0" />
          </linearGradient>
          <clipPath id="dq-above">
            <rect x="0" y="0" width={W} height={y(0)} />
          </clipPath>
          <clipPath id="dq-below">
            <rect x="0" y={y(0)} width={W} height={H} />
          </clipPath>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,.06)" />
            <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" fontSize="10" fill="#8792a8">
              {format(v)}
            </text>
          </g>
        ))}
        {tTicks.map((t) => (
          <text key={t} x={x(t)} y={H - 8} textAnchor="middle" fontSize="10" fill="#8792a8">
            {clock(t)}
          </text>
        ))}
        {zero && series[0] && (
          <>
            <path
              d={`${path(series[0].points)}L${x(series[0].points.at(-1)![0])},${y(0)}L${x(series[0].points[0][0])},${y(0)}Z`}
              fill="url(#dq-up)"
              clipPath="url(#dq-above)"
            />
            <path
              d={`${path(series[0].points)}L${x(series[0].points.at(-1)![0])},${y(0)}L${x(series[0].points[0][0])},${y(0)}Z`}
              fill="url(#dq-down)"
              clipPath="url(#dq-below)"
            />
            <line x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,.25)" />
          </>
        )}
        {series.map((s) => (
          <motion.path
            key={s.key}
            d={path(s.points)}
            fill="none"
            stroke={zero ? '#e2b65c' : s.color}
            strokeWidth={s.width ?? 2}
            strokeDasharray={s.dashed ? '5 4' : undefined}
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1, ease: 'easeOut' }}
          />
        ))}
        {hover !== null && times[hover] !== undefined && (
          <line
            x1={x(times[hover])}
            x2={x(times[hover])}
            y1={PAD.t}
            y2={H - PAD.b}
            stroke="rgba(226,182,92,.5)"
            strokeDasharray="3 3"
          />
        )}
      </svg>
      {hover !== null && times[hover] !== undefined && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-36 rounded-lg border border-line bg-ink/95 px-2.5 py-1.5 font-ui text-[11px] shadow-xl"
          style={{
            left: `${(x(times[hover]) / W) * 100}%`,
            transform:
              x(times[hover]) > W * 0.6 ? 'translateX(calc(-100% - 10px))' : 'translateX(10px)'
          }}
        >
          <div className="mb-1 font-bold text-gold-hi">{clock(times[hover])}</div>
          {series.map((s) => (
            <div key={s.key} className="flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: zero ? '#e2b65c' : s.color }}
              />
              <span className="flex-1 truncate text-muted">{s.label}</span>
              <span className="font-bold tabular-nums">{format(s.points[hover]?.[1] ?? 0)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Evolution({ timeline }: { timeline: GameTimeline | null }): React.JSX.Element {
  const [metric, setMetric] = useState<'gold' | 'cs' | 'level' | 'kills'>('gold')
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const data = useMemo(() => {
    if (!timeline || timeline.points.length < 2) return null
    const localTeam = timeline.players.find((p) => p.key === timeline.local)?.team ?? 'ORDER'
    const allies = timeline.players.filter((p) => p.team === localTeam)
    const enemies = timeline.players.filter((p) => p.team !== localTeam)
    const sum = (list: typeof allies, k: 'gold' | 'kills'): [number, number][] =>
      timeline.points.map(
        (pt) =>
          [pt.t, list.reduce((n, p) => n + (pt.stats[p.key]?.[k] ?? 0), 0)] as [number, number]
      )
    const allyGold = sum(allies, 'gold')
    const enemyGold = sum(enemies, 'gold')
    return {
      allies,
      enemies,
      diff: allyGold.map((p, i) => [p[0], p[1] - enemyGold[i][1]] as [number, number]),
      allyGold,
      enemyGold,
      allyKills: sum(allies, 'kills'),
      enemyKills: sum(enemies, 'kills')
    }
  }, [timeline])

  if (!timeline || !data)
    return (
      <p className="m-auto max-w-md text-center font-ui text-sm text-muted">
        No hay datos de la evolución de esta partida. Se apuntan mientras juegas con DownQ Client
        abierto, así que en la próxima partida aparecerán aquí.
      </p>
    )

  const players = [
    ...data.allies.map((p, i) => ({ ...p, color: ALLY[i % 5] })),
    ...data.enemies.map((p, i) => ({ ...p, color: ENEMY[i % 5] }))
  ]
  const perPlayer: Series[] = players
    .filter((p) => !hidden.has(p.key))
    .map((p) => ({
      key: p.key,
      label: `${p.name} (${p.champion})`,
      color: p.color,
      width: p.key === timeline.local ? 3.2 : 1.6,
      points: timeline.points.map(
        (pt) => [pt.t, pt.stats[p.key]?.[metric] ?? 0] as [number, number]
      )
    }))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pr-1">
      <section>
        <div className="mb-1 flex items-baseline justify-between">
          <h4 className="ui-label text-[11px] text-arc">Ventaja de oro</h4>
          <span className="font-ui text-[11px] text-muted">
            Arriba: ventaja de tu equipo · abajo: del enemigo (oro en objetos)
          </span>
        </div>
        <LineChart
          zero
          series={[
            {
              key: 'diff',
              label: 'Ventaja de tu equipo',
              color: '#e2b65c',
              width: 2.4,
              points: data.diff
            }
          ]}
        />
      </section>

      <section className="grid grid-cols-2 gap-5">
        <div>
          <h4 className="ui-label mb-1 text-[11px] text-arc">Oro por equipo</h4>
          <LineChart
            W={460}
            H={220}
            series={[
              { key: 'a', label: 'Tu equipo', color: ALLY[0], width: 2.4, points: data.allyGold },
              {
                key: 'e',
                label: 'Equipo enemigo',
                color: ENEMY[0],
                width: 2.4,
                points: data.enemyGold
              }
            ]}
          />
        </div>
        <div>
          <h4 className="ui-label mb-1 text-[11px] text-arc">Asesinatos por equipo</h4>
          <LineChart
            W={460}
            H={220}
            format={(n) => String(Math.round(n))}
            series={[
              { key: 'a', label: 'Tu equipo', color: ALLY[0], width: 2.4, points: data.allyKills },
              {
                key: 'e',
                label: 'Equipo enemigo',
                color: ENEMY[0],
                width: 2.4,
                points: data.enemyKills
              }
            ]}
          />
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-center gap-2">
          <h4 className="ui-label mr-2 text-[11px] text-arc">Por jugador</h4>
          {(
            [
              ['gold', 'Oro'],
              ['cs', 'CS'],
              ['level', 'Nivel'],
              ['kills', 'Asesinatos']
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setMetric(id)}
              className={`rounded-full border px-3 py-0.5 font-ui text-[11px] font-semibold ${metric === id ? 'border-gold bg-gold/15 text-gold-hi' : 'border-line-soft text-muted hover:text-fg'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <LineChart
          series={perPlayer}
          format={metric === 'gold' ? kfmt : (n) => String(Math.round(n))}
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {players.map((p) => {
            const off = hidden.has(p.key)
            return (
              <button
                key={p.key}
                onClick={() => {
                  const next = new Set(hidden)
                  if (off) next.delete(p.key)
                  else next.add(p.key)
                  setHidden(next)
                }}
                className={`flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-ui text-[11px] ${off ? 'border-line-soft text-muted/50' : 'border-line-soft text-fg'}`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    background: off ? 'transparent' : p.color,
                    border: `1px solid ${p.color}`
                  }}
                />
                {p.champion}
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}

// ───────────────────────── ventana ─────────────────────────

export function MatchStats({
  eog,
  timeline,
  local,
  onClose
}: {
  eog: EogStats
  timeline: GameTimeline | null
  local: string
  onClose: () => void
}): React.JSX.Element {
  const [tab, setTab] = useState<Tab>('resumen')
  const championById = useGameData((s) => s.championById)
  // Tu equipo primero.
  const teams = [...eog.teams].sort((a, b) => Number(b.isPlayerTeam) - Number(a.isPlayerTeam))
  const players = teams.flatMap((t) => t.players)
  const mine = teams[0]
  const split = mine?.players.length ?? 5
  const me = players.find((p) => p.puuid === local)

  return (
    <Modal onClose={onClose} className="flex h-[88vh] w-[min(1180px,94vw)] flex-col">
      <div className="flex items-center gap-5 border-b border-line-soft px-6 py-4">
        <div>
          <div className="ui-label text-arc">Estadísticas de la partida</div>
          <h2
            className={`font-display text-2xl font-bold ${mine?.isWinningTeam ? 'text-gold-gradient' : 'text-loss'}`}
          >
            {mine?.isWinningTeam ? 'Victoria' : 'Derrota'}
          </h2>
          <div className="font-ui text-xs text-muted">
            {clock(eog.gameLength)}
            {me && ` · ${championById.get(me.championId)?.name ?? ''}`}
          </div>
        </div>
        <div className="ml-6 flex gap-1 rounded-full border border-line-soft bg-ink/60 p-1">
          {(
            [
              ['resumen', 'Resumen'],
              ['graficas', 'Gráficas'],
              ['evolucion', 'Evolución']
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`relative rounded-full px-4 py-1.5 font-ui text-xs font-bold uppercase tracking-wider ${tab === id ? 'text-ink' : 'text-muted hover:text-fg'}`}
            >
              {tab === id && (
                <motion.span
                  layoutId="stats-tab"
                  className="absolute inset-0 rounded-full bg-gold"
                />
              )}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
        <div className="ml-auto flex gap-6 font-ui text-xs">
          {teams.map((t, i) => (
            <div key={t.teamId} className="text-center">
              <div className={`ui-label text-[10px] ${i ? 'text-loss' : 'text-arc'}`}>
                {i ? 'Enemigo' : 'Tu equipo'}
              </div>
              <div className="font-display text-xl font-bold">
                {t.stats.CHAMPIONS_KILLED ??
                  t.players.reduce((n, p) => n + S(p, 'CHAMPIONS_KILLED'), 0)}
              </div>
              <div className="text-[10px] text-muted">
                {kfmt(t.players.reduce((n, p) => n + S(p, 'GOLD_EARNED'), 0))} oro · 🏰{' '}
                {t.stats.TURRETS_KILLED ?? 0}
              </div>
            </div>
          ))}
        </div>
        <button
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-white/5 hover:text-fg"
          title="Cerrar"
        >
          ✕
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-6 py-4">
        {tab === 'resumen' && <Summary players={players} local={local} split={split} />}
        {tab === 'graficas' && <Bars players={players} local={local} split={split} />}
        {tab === 'evolucion' && <Evolution timeline={timeline} />}
      </div>
    </Modal>
  )
}
