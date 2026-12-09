import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { BAN_3D_DURATION, BAN_HIT, loadChampModel } from '@renderer/lib/champModel'
import { BanModel } from './BanModel'
import { playerName } from '@shared/aliases'
import type { ChampSelectSession } from '@shared/types'
import { champSplash, lcu } from '@renderer/lib/lcu'
import {
  allyPickOrder,
  incomingSwap,
  localPlayer,
  SWAP_PATH,
  type SwapKind
} from '@renderer/lib/champSelect'
import { sfx } from '@renderer/lib/sfx'
import { useGameData } from '@renderer/stores/gameData'
import { toastError } from '@renderer/stores/toast'
import { Button } from '@renderer/components/ui/Button'
import { ChampIcon } from '@renderer/components/ui/GameIcons'
import { RoleIcon } from '@renderer/components/ui/RoleIcon'
import { ROLE_LABEL, roleKey } from '@renderer/components/ui/constants'
import { EASE } from '@renderer/components/fx/variants'

const COLS = 5
const ROWS = 7
/** Fragmentos del retrato: cada uno sale volando en 3D con su propio giro (fijo, sin azar). */
const SHARDS = Array.from({ length: COLS * ROWS }, (_, i) => {
  const c = i % COLS
  const r = Math.floor(i / COLS)
  const dx = c - (COLS - 1) / 2
  const dy = r - (ROWS - 1) / 2
  const k = ((i * 37) % 17) / 17
  return {
    c,
    r,
    x: dx * (90 + k * 70),
    y: dy * (60 + k * 50) + 120 * k,
    z: 300 + k * 600,
    rx: (k - 0.5) * 540,
    ry: (0.5 - k) * 720,
    rz: (k - 0.5) * 160,
    delay: 0.02 * (Math.abs(dx) + Math.abs(dy))
  }
})

/**
 * Baneo sin modelo 3D (no ha llegado a tiempo): la carta del campeón entra girando en
 * profundidad, la cruza un tajo rojo y estalla en fragmentos que se apagan en gris.
 */
function FlatBan({ championId, name }: { championId: number; name: string }): React.JSX.Element {
  const art = champSplash(championId)
  const W = 300
  const H = 420
  // El splash es apaisado (1215×717): se escala a la altura de la carta y se centra.
  const BG_W = Math.round((H * 1215) / 717)
  const SHATTER = 1.05
  return (
    <motion.div
      className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center overflow-hidden"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4 } }}
    >
      {/* Viñeta roja con el arte difuminado detrás */}
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 1, 0] }}
        transition={{ duration: 2.3, times: [0, 0.1, 0.8, 1] }}
      >
        <img
          src={art}
          alt=""
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-2xl grayscale-[0.4]"
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle,rgb(255_93_108/0.3),rgb(7_10_18/0.92)_68%)]" />
      </motion.div>

      <div className="relative" style={{ perspective: 1100 }}>
        {/* Carta en 3D */}
        <motion.div
          className="relative"
          style={{ width: W, height: H, transformStyle: 'preserve-3d' }}
          initial={{ rotateY: -110, rotateX: 18, z: -500, opacity: 0 }}
          animate={{
            rotateY: [-110, 12, -8, 0],
            rotateX: [18, -6, 4, 0],
            z: [-500, 40, 0, 0],
            opacity: 1
          }}
          transition={{ duration: SHATTER, times: [0, 0.45, 0.75, 1], ease: 'easeOut' }}
        >
          {/* Resplandor detrás */}
          <div
            className="absolute -inset-6 rounded-[36px] bg-loss/50 blur-2xl"
            style={{ transform: 'translateZ(-60px)' }}
          />
          {/* Fragmentos (forman la carta entera hasta que estalla) */}
          {SHARDS.map((f, i) => (
            <motion.div
              key={i}
              className="absolute overflow-hidden"
              style={{
                left: (f.c * W) / COLS,
                top: (f.r * H) / ROWS,
                width: W / COLS + 0.5,
                height: H / ROWS + 0.5,
                backgroundImage: `url("${art}")`,
                backgroundSize: `${BG_W}px ${H}px`,
                backgroundPosition: `${-(f.c * W) / COLS - (BG_W - W) / 2}px ${-(f.r * H) / ROWS}px`,
                borderRadius:
                  i === 0
                    ? '22px 0 0 0'
                    : i === COLS - 1
                      ? '0 22px 0 0'
                      : i === COLS * (ROWS - 1)
                        ? '0 0 0 22px'
                        : i === COLS * ROWS - 1
                          ? '0 0 22px 0'
                          : 0,
                backfaceVisibility: 'hidden'
              }}
              initial={{ x: 0, y: 0, z: 0, rotateX: 0, rotateY: 0, rotateZ: 0, opacity: 1 }}
              animate={{
                x: [0, 0, f.x],
                y: [0, 0, f.y],
                z: [0, 0, f.z],
                rotateX: [0, 0, f.rx],
                rotateY: [0, 0, f.ry],
                rotateZ: [0, 0, f.rz],
                opacity: [1, 1, 0],
                filter: [
                  'grayscale(0) brightness(1)',
                  'grayscale(0.2) brightness(1.1)',
                  'grayscale(1) brightness(0.4)'
                ]
              }}
              transition={{
                duration: 2.1,
                times: [0, SHATTER / 2.1 + f.delay, 1],
                ease: 'easeIn'
              }}
            />
          ))}
          {/* Marco dorado-rojo */}
          <motion.div
            className="pointer-events-none absolute inset-0 rounded-[22px] border-2 border-loss/80 shadow-[inset_0_0_40px_rgb(255_93_108/0.45)]"
            style={{ transform: 'translateZ(2px)' }}
            animate={{ opacity: [1, 1, 0] }}
            transition={{ duration: SHATTER + 0.1, times: [0, 0.9, 1] }}
          />
          {/* Tajo */}
          <motion.span
            className="absolute left-1/2 top-1/2 h-2 w-[170%] rounded-full bg-white shadow-[0_0_34px_10px_var(--color-loss)]"
            style={{ x: '-50%', y: '-50%', rotate: -28, translateZ: 30 }}
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: [0, 0, 1, 1], opacity: [0, 1, 1, 0] }}
            transition={{ duration: SHATTER + 0.35, times: [0, 0.62, 0.78, 1] }}
          />
        </motion.div>

        {/* Onda expansiva al estallar */}
        <motion.span
          className="absolute left-1/2 top-1/2 h-40 w-40 rounded-full border-4 border-loss"
          style={{ x: '-50%', y: '-50%' }}
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: [0, 0, 5], opacity: [0, 0.9, 0] }}
          transition={{ duration: SHATTER + 0.7, times: [0, SHATTER / (SHATTER + 0.7), 1] }}
        />
      </div>

      {/* Sello */}
      <motion.div
        className="absolute bottom-[12vh] text-center"
        initial={{ scale: 2.6, opacity: 0, rotateX: 70 }}
        animate={{ scale: [2.6, 1, 1], opacity: [0, 1, 0], rotateX: [70, 0, 0], rotate: -5 }}
        transition={{ duration: 1.4, delay: SHATTER - 0.05, times: [0, 0.18, 1] }}
        style={{ transformPerspective: 800 }}
      >
        <div className="rounded-xl border-4 border-loss px-6 py-1 font-display text-5xl font-black tracking-[0.2em] text-loss shadow-[0_0_30px_rgb(255_93_108/0.6)]">
          BANEADO
        </div>
        <div className="mt-2 font-display text-2xl font-bold tracking-[0.18em] text-fg/90">
          {name.toUpperCase()}
        </div>
      </motion.div>
    </motion.div>
  )
}

/** Sello «BANEADO» con el nombre del campeón. */
function BanStamp({ name, delay }: { name: string; delay: number }): React.JSX.Element {
  return (
    <motion.div
      className="absolute bottom-[10vh] text-center"
      initial={{ scale: 2.6, opacity: 0, rotateX: 70 }}
      animate={{ scale: [2.6, 1, 1], opacity: [0, 1, 1, 0], rotateX: [70, 0, 0], rotate: -5 }}
      transition={{ duration: 1.9, delay, times: [0, 0.14, 0.8, 1] }}
      style={{ transformPerspective: 800 }}
    >
      <div className="rounded-xl border-4 border-loss px-6 py-1 font-display text-5xl font-black tracking-[0.2em] text-loss shadow-[0_0_30px_rgb(255_93_108/0.6)]">
        BANEADO
      </div>
      <div className="mt-2 font-display text-2xl font-bold tracking-[0.18em] text-fg/90">
        {name.toUpperCase()}
      </div>
    </motion.div>
  )
}

/**
 * Baneo con el campeón en 3D (modelo y animaciones del juego): entra con su burla, recibe
 * un tajo rojo, reproduce su animación de muerte y se apaga en gris.
 */
function ModelBan({
  championId,
  name,
  gltf
}: {
  championId: number
  name: string
  gltf: GLTF
}): React.JSX.Element {
  const D = BAN_3D_DURATION
  const hit = BAN_HIT / D
  return (
    <motion.div
      className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 1, 0] }}
      transition={{ duration: D, times: [0, 0.05, 0.9, 1] }}
    >
      <div className="absolute inset-0 bg-ink/90">
        <img
          src={champSplash(championId)}
          alt=""
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-2xl"
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_60%,rgb(255_93_108/0.28),rgb(7_10_18/0.94)_65%)]" />
      </div>
      {/* Suelo: halo bajo los pies */}
      <div className="absolute bottom-[14vh] h-16 w-[30vw] rounded-[50%] bg-loss/30 blur-2xl" />
      {/* El campeón; al recibir el baneo pierde el color */}
      <motion.div
        className="absolute inset-x-0 bottom-[6vh] top-[4vh]"
        animate={{
          filter: [
            'grayscale(0) brightness(1) drop-shadow(0 0 12px rgb(255 93 108 / 0.35))',
            'grayscale(0) brightness(1) drop-shadow(0 0 12px rgb(255 93 108 / 0.35))',
            'grayscale(0) brightness(2) drop-shadow(0 0 34px rgb(255 93 108 / 1))',
            'grayscale(1) brightness(0.5) drop-shadow(0 0 18px rgb(255 93 108 / 0.5))',
            'grayscale(1) brightness(0.5) drop-shadow(0 0 18px rgb(255 93 108 / 0.5))'
          ]
        }}
        transition={{ duration: D, times: [0, hit, hit + 0.03, hit + 0.25, 1] }}
      >
        <BanModel gltf={gltf} />
      </motion.div>
      {/* Destello rojo */}
      <motion.div
        className="absolute inset-0 bg-loss mix-blend-screen"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0, 0.5, 0, 0] }}
        transition={{ duration: D, times: [0, hit, hit + 0.02, hit + 0.1, 1] }}
      />
      {/* Tajo */}
      <motion.span
        className="absolute left-1/2 top-[45%] h-2 w-[70vw] rounded-full bg-white shadow-[0_0_34px_10px_var(--color-loss)]"
        style={{ x: '-50%', y: '-50%', rotate: -24 }}
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{ scaleX: [0, 0, 1, 1], opacity: [0, 1, 1, 0] }}
        transition={{ duration: 0.75, delay: BAN_HIT - 0.12, times: [0, 0.05, 0.3, 1] }}
      />
      {/* Onda expansiva */}
      <motion.span
        className="absolute left-1/2 top-1/2 h-40 w-40 rounded-full border-4 border-loss"
        style={{ x: '-50%', y: '-50%' }}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: [0, 6], opacity: [0.9, 0] }}
        transition={{ duration: 0.8, delay: BAN_HIT }}
      />
      <BanStamp name={name} delay={BAN_HIT + 0.05} />
    </motion.div>
  )
}

/** Baneo: el campeón en 3D si su modelo llega a tiempo; si no, la carta que estalla. */
function BanBurst({
  championId,
  name,
  onDone
}: {
  championId: number
  name: string
  onDone?: () => void
}): React.JSX.Element {
  const alias = useGameData((s) => s.championById.get(championId)?.alias ?? '')
  const [model, setModel] = useState<GLTF | null | 'loading'>('loading')
  useEffect(() => {
    let alive = true
    void loadChampModel(alias, 1600).then((g) => alive && setModel(g))
    return () => {
      alive = false
    }
  }, [alias])
  const doneRef = useRef(onDone)
  useEffect(() => {
    doneRef.current = onDone
  }, [onDone])
  useEffect(() => {
    if (model === 'loading') return
    const t = setTimeout(() => doneRef.current?.(), (model ? BAN_3D_DURATION : 2.5) * 1000)
    return () => clearTimeout(t)
  }, [model])

  if (model === 'loading')
    return (
      <motion.div
        className="pointer-events-none fixed inset-0 z-40 bg-[radial-gradient(circle,rgb(255_93_108/0.18),rgb(7_10_18/0.85)_70%)]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
    )
  if (model) return <ModelBan championId={championId} name={name} gltf={model} />
  return <FlatBan championId={championId} name={name} />
}

/** Explosión a pantalla completa al fijar (dorado) o banear (rojo). */
export function LockBurst({
  kind,
  championId,
  onDone
}: {
  kind: 'lock' | 'ban'
  championId: number
  /** el baneo dura según si hay modelo 3D: avisa al terminar */
  onDone?: () => void
}): React.JSX.Element {
  const name = useGameData((s) => s.championById.get(championId)?.name ?? '')
  if (kind === 'ban') return <BanBurst championId={championId} name={name} onDone={onDone} />
  const color = 'rgb(226 182 92'
  return (
    <motion.div
      className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center overflow-hidden"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.5 } }}
    >
      {/* Fondo oscuro: el nombre se lee aunque detrás haya mucho */}
      <motion.div
        className="absolute inset-0 bg-ink"
        initial={{ opacity: 0.85 }}
        animate={{ opacity: [0.85, 0.85, 0] }}
        transition={{ duration: 1.7, times: [0, 0.7, 1] }}
      />
      <motion.img
        src={champSplash(championId)}
        alt=""
        className="absolute h-full w-full object-cover object-[50%_25%]"
        initial={{ opacity: 1, scale: 1.25 }}
        animate={{ opacity: [1, 0.75, 0], scale: 1 }}
        transition={{ duration: 1.6, ease: EASE, times: [0, 0.6, 1] }}
      />
      <motion.div
        className="absolute inset-0"
        style={{ background: `${color} / 0.4)` }}
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 0.5 }}
      />
      {/* Franja oscura detrás del nombre */}
      <motion.div
        className="absolute inset-x-0 h-44 bg-[linear-gradient(90deg,transparent,rgb(7_10_18/0.9)_25%,rgb(7_10_18/0.9)_75%,transparent)]"
        initial={{ scaleY: 0, opacity: 1 }}
        animate={{ scaleY: 1, opacity: [1, 1, 0] }}
        transition={{ duration: 1.6, times: [0, 0.75, 1] }}
      />
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="absolute rounded-full border-2"
          style={{ borderColor: `${color} / 0.8)`, width: 200, height: 200 }}
          initial={{ scale: 0.2, opacity: 1 }}
          animate={{ scale: 6 + i * 2, opacity: 0 }}
          transition={{ duration: 1.1, delay: i * 0.12, ease: 'easeOut' }}
        />
      ))}
      <motion.div
        className="relative text-center"
        initial={{ scale: 2.4, opacity: 0, letterSpacing: '0.6em' }}
        animate={{ scale: 1, opacity: [0, 1, 1, 0], letterSpacing: '0.14em' }}
        transition={{ duration: 1.6, times: [0, 0.15, 0.75, 1], ease: EASE }}
      >
        <div className="font-display text-7xl font-bold text-shimmer [filter:drop-shadow(0_3px_0_rgb(0_0_0/0.9))_drop-shadow(0_0_24px_rgb(226_182_92/0.6))]">
          {name.toUpperCase()}
        </div>
        <div className="mt-2 font-ui text-sm font-bold uppercase tracking-[0.5em] text-fg drop-shadow-[0_2px_6px_rgb(0_0_0/0.9)]">
          Fijado
        </div>
      </motion.div>
    </motion.div>
  )
}

const PROMPT_TITLE: Record<SwapKind, string> = {
  trade: 'Petición de intercambio',
  position: 'Petición de cambio de rol',
  pickOrder: 'Petición de cambio de turno'
}

function Badge({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <span className="flex h-14 w-14 flex-col items-center justify-center rounded-xl border border-gold/50 bg-gold/10 text-gold-hi">
      {children}
    </span>
  )
}

/** Petición entrante de un aliado: cambiar campeón, rol o turno de selección. */
export function SwapPrompt({ session }: { session: ChampSelectSession }): React.JSX.Element | null {
  const incoming = incomingSwap(session)
  const from = incoming ? session.myTeam.find((p) => p.cellId === incoming.swap.cellId) : undefined
  const me = localPlayer(session)
  if (!incoming || !from || !me) return null
  const { kind, swap } = incoming
  const order = allyPickOrder(session)
  const answer = (accept: boolean): void => {
    if (accept) sfx.confirm()
    void lcu(
      'POST',
      `/lol-champ-select/v1/session/${SWAP_PATH[kind]}/${swap.id}/${accept ? 'accept' : 'decline'}`
    ).catch(toastError)
  }
  const theirRole = roleKey(from.assignedPosition)
  const myRole = roleKey(me.assignedPosition)
  const side = (who: typeof me): React.JSX.Element =>
    kind === 'trade' ? (
      <ChampIcon id={who.championId} className="h-14 w-14 rounded-xl" />
    ) : kind === 'position' ? (
      <Badge>
        <RoleIcon role={roleKey(who.assignedPosition)} className="h-6 w-6" />
        <span className="font-ui text-[9px] font-bold uppercase tracking-wider">
          {ROLE_LABEL[roleKey(who.assignedPosition)]}
        </span>
      </Badge>
    ) : (
      <Badge>
        <span className="font-display text-xl font-bold leading-none">
          {order.get(who.cellId) ?? '?'}.º
        </span>
        <span className="font-ui text-[9px] font-bold uppercase tracking-wider">turno</span>
      </Badge>
    )
  const text =
    kind === 'trade' ? (
      <>quiere cambiarte su campeón</>
    ) : kind === 'position' ? (
      <>
        quiere tu rol: tú pasarías de <b>{ROLE_LABEL[myRole]}</b> a{' '}
        <b className="text-gold-hi">{ROLE_LABEL[theirRole]}</b>
      </>
    ) : (
      <>
        quiere tu turno: elegirías <b className="text-gold-hi">{order.get(from.cellId)}.º</b> en vez
        de {order.get(me.cellId)}.º
      </>
    )
  return (
    <motion.div
      key={`${kind}:${swap.id}`}
      className="glass hex-border fixed bottom-24 left-1/2 z-40 flex -translate-x-1/2 items-center gap-5 rounded-2xl px-6 py-4 shadow-2xl"
      initial={{ y: 80, opacity: 0, scale: 0.9 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: 60, opacity: 0, scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
    >
      {side(from)}
      <div className="max-w-[300px] text-center">
        <div className="ui-label text-arc">{PROMPT_TITLE[kind]}</div>
        <div className="font-ui text-sm">
          <b className="text-gold-hi">{playerName(session, from)}</b> {text}
        </div>
        <motion.div
          className="font-display text-2xl text-gold"
          animate={{ x: [-4, 4, -4] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        >
          ⇄
        </motion.div>
      </div>
      {side(me)}
      <div className="flex flex-col gap-2">
        <Button size="sm" onClick={() => answer(true)}>
          Aceptar
        </Button>
        <Button size="sm" variant="ghost" onClick={() => answer(false)}>
          Rechazar
        </Button>
      </div>
    </motion.div>
  )
}
