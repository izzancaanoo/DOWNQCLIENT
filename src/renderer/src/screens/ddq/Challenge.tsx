import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { DdqTournament } from '@shared/types'
import {
  DDQ_TIER_KEY,
  ddqCompare,
  ddqGames,
  ddqSimulate,
  ddqWinrate,
  type DdqStanding
} from '@shared/ddqRules'
import { api } from '@renderer/lib/lcu'
import { normalize } from '@renderer/lib/champSelect'
import { sfx } from '@renderer/lib/sfx'
import { useLcu } from '@renderer/stores/lcu'
import { useBackdrop } from '@renderer/stores/ui'
import { AnimatedNumber, TiltCard } from '@renderer/components/fx/motion'
import { EASE, fadeUp, stagger } from '@renderer/components/fx/variants'
import { TierEmblem } from '@renderer/components/ui/TierEmblem'
import { TIER_COLORS } from '@renderer/components/ui/constants'
import { Button } from '@renderer/components/ui/Button'
import { Crest } from '@renderer/components/brand/Crest'
import { IconSearch } from '@renderer/components/icons'

const SITE = 'https://downqchallenge.up.railway.app/'

/** Jugadores de ejemplo (los mismos que usa la web sin servidor), solo para el modo demo. */
const SAMPLE: DdqTournament['jugadores'] = [
  {
    nombre: 'Jugador 1',
    tag: '#EUW',
    partidas: 'VVDVVVDVVDVVVDDVVVDVVVVDVVDVVVDVVDVVVVDV',
    cambio: 1
  },
  {
    nombre: 'Jugador 2',
    tag: '#EUW',
    partidas: 'VDVVDVVVDDVVDVVVDVDVVVDDVVVDVVDVVDVVDD',
    cambio: -1
  },
  { nombre: 'DownQ Tester', tag: '#DQC', partidas: 'VVDVVVDVVDVVDVVVDVDDVVVDV', cambio: 3 },
  { nombre: 'Jugador 3', tag: '#EUW', partidas: 'VVVDVVDVVVVDVDVVVDVVDVVVDV', cambio: 2 },
  { nombre: 'Jugador 4', tag: '#EUW', partidas: 'DVDVVDDVVDVDVVDDVVDVDVVDDVVDVVD', cambio: 0 },
  { nombre: 'Jugador 5', tag: '#EUW', partidas: 'VVVVDDDDDDDDDDVVVDDDDDDDD', cambio: -2 },
  { nombre: 'Jugador 6', tag: '#EUW', partidas: 'DDDVDDVDVVDDDVDD', cambio: 0 },
  { nombre: 'Jugador 7', tag: '#EUW', partidas: 'VVDVDVVDVVDDVVVDVD', cambio: 1 },
  { nombre: 'Jugador 8', tag: '#EUW', partidas: 'DVVDDVDDVDDV', cambio: -1 }
]

type Row = DdqStanding & {
  nombre: string
  tag?: string
  riotId: string
  cambio?: number
  descalificado?: boolean
  /** 0 si está descalificado */
  pos: number
}

/** Riot no distingue mayúsculas en los Riot ID. */
const isSame = (a: string, b: string): boolean => !!b && a.toLowerCase() === b.toLowerCase()
const rankLabel = (t: { tier: string; division: string | null }): string =>
  t.division ? `${t.tier} ${t.division}` : t.tier
const tierColor = (tier: string): string => TIER_COLORS[DDQ_TIER_KEY[tier] ?? 'UNRANKED'][0]

function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

function Countdown({ inicio, fin }: { inicio: string; fin: string }): React.JSX.Element {
  const now = useNow()
  const start = new Date(inicio).getTime()
  const end = new Date(fin).getTime()
  const before = now < start
  const over = now >= end
  const target = before ? start : end
  const left = Math.max(0, target - now)
  const units = [
    { k: 'días', v: Math.floor(left / 86_400_000) },
    { k: 'horas', v: Math.floor(left / 3_600_000) % 24 },
    { k: 'min', v: Math.floor(left / 60_000) % 60 },
    { k: 'seg', v: Math.floor(left / 1000) % 60 }
  ]
  const progress = before ? 0 : over ? 1 : (now - start) / (end - start)
  const fmt = new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid'
  })
  return (
    <div className="flex flex-col items-center gap-3">
      <span className="ui-label text-arc">
        {over ? 'Reto finalizado' : before ? 'El reto empieza en' : 'El reto termina en'}
      </span>
      <div className="flex gap-2">
        {units.map((u) => (
          <div key={u.k} className="glass flex w-[62px] flex-col items-center rounded-xl py-2">
            <div className="relative h-10 overflow-hidden">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={u.v}
                  className="block font-display text-[28px] font-bold leading-10 tabular-nums text-gold-hi"
                  initial={{ y: -30, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 30, opacity: 0 }}
                  transition={{ duration: 0.35, ease: EASE }}
                >
                  {String(u.v).padStart(2, '0')}
                </motion.span>
              </AnimatePresence>
            </div>
            <span className="font-ui text-[10px] uppercase tracking-[0.2em] text-muted">{u.k}</span>
          </div>
        ))}
      </div>
      <div className="w-[272px]">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-gold via-gold-hi to-arc"
            animate={{ width: `${progress * 100}%` }}
          />
        </div>
        <div className="mt-1.5 text-center font-ui text-[11px] text-muted">
          Del {fmt.format(new Date(inicio))} al {fmt.format(new Date(fin))} (hora de España)
        </div>
      </div>
    </div>
  )
}

function Podium({ rows, me }: { rows: Row[]; me: string }): React.JSX.Element | null {
  if (!rows.length) return null
  const order = [rows[1], rows[0], rows[2]].filter(Boolean)
  const PLACE = ['#ffd86b', '#c9d3e0', '#d08a55']
  return (
    <div className="flex items-end justify-center gap-5">
      {order.map((t) => {
        const first = t.pos === 1
        const isMe = isSame(t.riotId, me)
        return (
          <motion.div
            key={t.nombre + t.tag}
            variants={fadeUp}
            className={first ? 'w-[260px]' : 'w-[220px]'}
            animate={first ? { y: [0, -6, 0] } : undefined}
            transition={first ? { duration: 4, repeat: Infinity, ease: 'easeInOut' } : undefined}
          >
            <TiltCard
              className={`glass flex flex-col items-center rounded-[22px] px-5 ${first ? 'pb-6 pt-8' : 'pb-5 pt-6'} ${isMe ? 'ring-2 ring-gold' : ''}`}
              max={10}
            >
              <div
                className="absolute -top-24 h-40 w-40 rounded-full blur-3xl"
                style={{ background: `${PLACE[t.pos - 1]}33` }}
              />
              {first && (
                <motion.svg
                  viewBox="0 0 34 22"
                  className="absolute -top-5 h-9 w-14 text-[#ffd86b] drop-shadow-[0_0_12px_#ffd86b]"
                  initial={{ y: -20, opacity: 0, rotate: -15 }}
                  animate={{ y: 0, opacity: 1, rotate: 0 }}
                  transition={{ delay: 0.6, type: 'spring', stiffness: 220, damping: 12 }}
                >
                  <path d="M2 20 L4 6 L11 12 L17 2 L23 12 L30 6 L32 20 Z" fill="currentColor" />
                </motion.svg>
              )}
              <TierEmblem tier={DDQ_TIER_KEY[t.tier]} size={first ? 110 : 88} />
              <span
                className="mt-1 font-ui text-xs font-bold uppercase tracking-[0.24em]"
                style={{ color: PLACE[t.pos - 1] }}
              >
                {t.pos}.º puesto
              </span>
              <span
                className={`mt-1 max-w-full truncate font-display font-bold text-gold-gradient ${first ? 'text-2xl' : 'text-xl'}`}
              >
                {t.nombre}
              </span>
              <span className="font-ui text-[11px] text-muted">{t.tag}</span>
              <span
                className="mt-2 font-ui text-sm font-semibold"
                style={{ color: tierColor(t.tier) }}
              >
                {rankLabel(t)} · <AnimatedNumber value={t.pts} /> PRZ
              </span>
              <span className="font-ui text-[11px] text-muted">
                {t.v}V / {t.d}D · {Math.round(ddqWinrate(t) * 100)}%
              </span>
            </TiltCard>
          </motion.div>
        )
      })}
    </div>
  )
}

function Trend({ c }: { c?: number }): React.JSX.Element {
  if (!c) return <span className="text-[10px] text-muted">–</span>
  return (
    <motion.span
      initial={{ y: c > 0 ? 6 : -6, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className={`font-ui text-[10px] font-bold ${c > 0 ? 'text-win' : 'text-loss'}`}
    >
      {c > 0 ? '▲' : '▼'}
      {Math.abs(c)}
    </motion.span>
  )
}

export function Challenge(): React.JSX.Element {
  const mock = useLcu((s) => s.status.mock)
  const summoner = useLcu((s) => s.summoner)
  const [data, setData] = useState<DdqTournament | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  useBackdrop(undefined, 0.3, 'gold')

  useEffect(() => {
    let alive = true
    const load = (): void => {
      void api.ddq.tournament().then((r) => {
        if (!alive) return
        if (r.ok && r.data) {
          setData(r.data)
          setError(null)
        } else setError(r.error ?? 'No se pudo cargar el ranking')
      })
    }
    load()
    const t = setInterval(load, 60_000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])

  const sample = !!data && data.jugadores.length === 0 && mock
  const rows = useMemo<Row[]>(() => {
    if (!data) return []
    const cfg = data.config.puntos
    const players = sample ? SAMPLE : data.jugadores
    const list = players.map((p) => ({
      ...ddqSimulate(p.historial ?? p.partidas, cfg),
      nombre: p.nombre,
      tag: p.tag,
      riotId: p.riotId ?? `${p.nombre}${p.tag ?? ''}`,
      cambio: p.cambio,
      descalificado: p.descalificado,
      pos: 0
    }))
    list.sort(ddqCompare(cfg))
    // Los descalificados, al final y sin puesto.
    const active = list.filter((r) => !r.descalificado)
    active.forEach((r, i) => (r.pos = i + 1))
    return [...active, ...list.filter((r) => r.descalificado)]
  }, [data, sample])
  const me = summoner ? `${summoner.gameName}#${summoner.tagLine}` : ''
  const filtered = rows.filter(
    (r) => !query || normalize(`${r.nombre} ${r.riotId}`).includes(normalize(query))
  )
  const totalGames = rows.reduce((n, r) => n + ddqGames(r), 0)
  const days = data
    ? Math.round(
        (new Date(data.config.fin).getTime() - new Date(data.config.inicio).getTime()) / 86_400_000
      )
    : 0
  const updated = data?.sincronizado
    ? new Intl.DateTimeFormat('es-ES', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'Europe/Madrid'
      }).format(new Date(data.sincronizado))
    : null

  return (
    <motion.div
      className="mx-auto flex h-full max-w-6xl flex-col gap-7 overflow-y-auto [&>*]:shrink-0 px-10 py-8"
      variants={stagger(0.08)}
      initial="hidden"
      animate="show"
    >
      {/* Cabecera */}
      <motion.section
        variants={fadeUp}
        className="relative flex items-center gap-8 overflow-hidden rounded-[24px] border border-gold/30 bg-[linear-gradient(110deg,rgb(226_182_92/0.16),rgb(12_18_32/0.6)_45%,rgb(95_212_230/0.08))] px-10 py-8"
      >
        <motion.div
          initial={{ scale: 0.4, rotate: -20, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 180, damping: 14 }}
          style={{ filter: 'drop-shadow(0 0 30px rgb(226 182 92 / 0.5))' }}
        >
          <motion.div animate={{ y: [0, -6, 0] }} transition={{ duration: 3.5, repeat: Infinity }}>
            <Crest size={110} />
          </motion.div>
        </motion.div>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <span className="rounded-full border border-arc/50 px-2.5 py-0.5 font-ui text-[10px] font-bold uppercase tracking-[0.2em] text-arc">
              Edición II
            </span>
            <span className="font-ui text-[11px] uppercase tracking-[0.2em] text-muted">
              Torneo de solos · Perezikelandia
            </span>
          </div>
          <h1 className="mt-1 font-display text-[42px] font-bold leading-none tracking-wide text-shimmer">
            DOWNQCHALLENGE
          </h1>
          <div className="mt-2 font-ui text-xs tracking-[0.35em] text-muted">PEREZIKELANDIA</div>
        </div>
        {data && <Countdown inicio={data.config.inicio} fin={data.config.fin} />}
      </motion.section>

      {/* Estadísticas */}
      <motion.div variants={fadeUp} className="grid grid-cols-4 gap-4">
        {[
          { label: 'Jugadores', node: <AnimatedNumber value={rows.length} /> },
          { label: 'Duración', node: <span>{days} días</span> },
          {
            label: 'Líder actual',
            node: <span className="truncate">{rows.find((r) => r.pos === 1)?.nombre ?? '—'}</span>
          },
          { label: 'Partidas jugadas', node: <AnimatedNumber value={totalGames} /> }
        ].map((s) => (
          <div key={s.label} className="glass rounded-2xl px-5 py-4">
            <div className="ui-label text-[10px] text-muted">{s.label}</div>
            <div className="mt-1 truncate font-display text-2xl font-bold text-gold-hi">
              {s.node}
            </div>
          </div>
        ))}
      </motion.div>

      {error && !data && (
        <motion.div
          variants={fadeUp}
          className="glass rounded-2xl p-6 text-center text-sm text-loss"
        >
          {error}
        </motion.div>
      )}

      {rows.length > 0 && (
        <motion.section variants={stagger(0.12)} className="pt-6">
          <Podium rows={rows.filter((r) => !r.descalificado)} me={me} />
        </motion.section>
      )}

      {/* Ranking */}
      <motion.section variants={fadeUp} className="glass flex flex-col gap-3 rounded-[20px] p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="ui-label text-arc">Clasificación en directo</div>
            <div className="font-display text-2xl font-bold text-gold-gradient">
              Ranking de jugadores
            </div>
            <div className="font-ui text-[11px] text-muted">
              {sample
                ? 'Datos de ejemplo (modo demo): todavía no hay jugadores inscritos.'
                : `Las partidas se detectan solas cada ${data?.cadaMinutos ?? 10} min.${updated ? ` Última actualización: ${updated}.` : ''}`}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex h-10 w-64 items-center gap-2 rounded-full border border-line bg-ink/70 px-4 focus-within:border-gold/70">
              <IconSearch className="h-4 w-4 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar jugador o Riot ID"
                className="w-full bg-transparent font-ui text-sm focus:outline-none"
              />
            </label>
            <Button variant="ghost" size="sm" onClick={() => window.open(SITE, '_blank')}>
              Web del torneo
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-[70px_1.6fr_1.3fr_110px_90px_1fr_130px] px-3 ui-label text-[10px] text-muted">
          <span>Pos.</span>
          <span>Jugador</span>
          <span>Rango</span>
          <span>PRZPOINTS</span>
          <span>V / D</span>
          <span>% victorias</span>
          <span>Últimas 5</span>
        </div>
        <ul className="flex flex-col gap-1.5">
          <AnimatePresence initial={false}>
            {filtered.map((t, i) => {
              const isMe = isSame(t.riotId, me)
              const wr = Math.round(ddqWinrate(t) * 100)
              return (
                <motion.li
                  key={t.nombre + t.tag}
                  layout
                  initial={{ opacity: 0, x: -24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 24 }}
                  transition={{ delay: Math.min(i, 15) * 0.035, duration: 0.4, ease: EASE }}
                  onMouseEnter={() => sfx.hover()}
                  className={`${t.descalificado ? 'opacity-50 ' : ''}shine grid grid-cols-[70px_1.6fr_1.3fr_110px_90px_1fr_130px] items-center rounded-xl border px-3 py-2.5 transition-colors ${
                    isMe
                      ? 'border-gold/60 bg-gold/[0.1]'
                      : t.pos === 1
                        ? 'border-[#ffd86b]/30 bg-[#ffd86b]/[0.05]'
                        : 'border-transparent bg-white/[0.025] hover:border-gold/25'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="font-display text-lg font-bold text-fg">{t.pos || '—'}</span>
                    {!t.descalificado && <Trend c={t.cambio} />}
                  </span>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gold/40 bg-gold/10 font-display text-sm font-bold text-gold-hi">
                      {t.nombre.match(/(\d+)$/)?.[1] ?? t.nombre.charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0">
                      <span
                        className={`block truncate font-ui text-sm font-semibold ${isMe ? 'text-gold-hi' : ''}`}
                      >
                        {t.nombre}
                        {isMe && (
                          <span className="ml-1.5 rounded bg-gold/25 px-1 text-[9px] uppercase tracking-wider text-gold">
                            Tú
                          </span>
                        )}
                      </span>
                      <span className="block font-ui text-[11px] text-muted">{t.tag}</span>
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    {!t.descalificado && (
                      <TierEmblem tier={DDQ_TIER_KEY[t.tier]} size={30} animated={false} />
                    )}
                    <span
                      className="font-ui text-sm font-semibold"
                      style={{ color: t.descalificado ? 'var(--color-loss)' : tierColor(t.tier) }}
                    >
                      {t.descalificado ? 'Descalificado' : rankLabel(t)}
                    </span>
                  </span>
                  <span className="flex flex-col">
                    <AnimatedNumber
                      value={t.pts}
                      className="font-display text-lg font-bold text-gold-hi"
                    />
                    {t.enRiesgo && (
                      <motion.span
                        className="font-ui text-[9px] font-bold uppercase tracking-wider text-loss"
                        animate={{ opacity: [1, 0.4, 1] }}
                        transition={{ duration: 1.4, repeat: Infinity }}
                        title="Con 0 PRZPOINTS y a una derrota de bajar"
                      >
                        Riesgo de bajar
                      </motion.span>
                    )}
                  </span>
                  <span className="font-ui text-sm">
                    <b className="text-win">{t.v}</b> / <span className="text-loss">{t.d}</span>
                  </span>
                  <span className="flex items-center gap-2 pr-4">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
                      <motion.span
                        className="block h-full rounded-full bg-gradient-to-r from-gold-lo to-gold"
                        initial={{ width: 0 }}
                        animate={{ width: `${wr}%` }}
                        transition={{ duration: 1, delay: 0.2 + i * 0.03 }}
                      />
                    </span>
                    <span className="w-9 font-ui text-xs tabular-nums">{wr}%</span>
                  </span>
                  <span className="flex gap-1">
                    {t.ultimas.split('').map((r, j) => (
                      <motion.span
                        key={j}
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.3 + j * 0.05 }}
                        className={`flex h-5 w-5 items-center justify-center rounded font-ui text-[10px] font-bold ${r === 'V' ? 'bg-win/20 text-win' : 'bg-loss/20 text-loss'}`}
                      >
                        {r}
                      </motion.span>
                    ))}
                  </span>
                </motion.li>
              )
            })}
          </AnimatePresence>
          {data && !filtered.length && (
            <li className="py-10 text-center text-sm text-muted">
              {rows.length
                ? 'Ningún jugador coincide con la búsqueda.'
                : 'Todavía no hay jugadores inscritos. El ranking aparecerá aquí cuando empiece el reto.'}
            </li>
          )}
          {!data &&
            !error &&
            Array.from({ length: 5 }, (_, i) => (
              <li key={i} className="skeleton h-14 rounded-xl" />
            ))}
        </ul>
      </motion.section>

      {/* Reglas */}
      {data && (
        <motion.section variants={fadeUp} className="grid grid-cols-4 gap-4 pb-6">
          {[
            {
              big: `+${data.config.puntos.victoria}`,
              text: 'PRZPOINTS por victoria',
              color: 'text-win'
            },
            {
              big: `${data.config.puntos.derrota}`,
              text: 'PRZPOINTS por derrota (nunca por debajo de 0)',
              color: 'text-loss'
            },
            {
              big: `${data.config.puntos.porDivision}`,
              text: 'PRZPOINTS para subir de división',
              color: 'text-gold-hi'
            },
            {
              big: `${data.config.puntos.derrotasParaBajar}`,
              text: `derrotas seguidas con 0 puntos para bajar (empiezas con ${data.config.puntos.alBajar})`,
              color: 'text-arc'
            }
          ].map((r) => (
            <div key={r.text} className="glass rounded-2xl px-5 py-4">
              <div className={`font-display text-3xl font-bold ${r.color}`}>{r.big}</div>
              <div className="font-ui text-xs text-muted">{r.text}</div>
            </div>
          ))}
        </motion.section>
      )}
    </motion.div>
  )
}
