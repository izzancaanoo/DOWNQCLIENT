import { motion } from 'framer-motion'
import { champSplash } from '@renderer/lib/lcu'
import { useLcu } from '@renderer/stores/lcu'
import { useProfile } from '@renderer/stores/profile'
import { useSocial } from '@renderer/stores/social'
import { useGameData } from '@renderer/stores/gameData'
import { useLobby } from '@renderer/stores/lobby'
import { useBackdrop, useUi } from '@renderer/stores/ui'
import { AnimatedNumber, TiltCard } from '@renderer/components/fx/motion'
import { fadeUp, stagger } from '@renderer/components/fx/variants'
import { Button } from '@renderer/components/ui/Button'
import { Avatar } from '@renderer/components/ui/Avatar'
import { ChampIcon } from '@renderer/components/ui/GameIcons'
import { TierEmblem } from '@renderer/components/ui/TierEmblem'
import { TIER_LABEL } from '@renderer/components/ui/constants'
import { Crest } from '@renderer/components/brand/Crest'

function greeting(): string {
  const h = new Date().getHours()
  return h < 6
    ? 'Buenas noches'
    : h < 14
      ? 'Buenos días'
      : h < 21
        ? 'Buenas tardes'
        : 'Buenas noches'
}

export function Home(): React.JSX.Element {
  const summoner = useLcu((s) => s.summoner)
  const { ranked, mastery, history } = useProfile()
  const friends = useSocial((s) => s.friends)
  const championById = useGameData((s) => s.championById)
  const go = useUi((s) => s.go)
  const openChat = useUi((s) => s.openChat)
  const createLobby = useLobby((s) => s.create)
  const top = mastery[0]
  useBackdrop(top ? champSplash(top.championId) : undefined, 0.42)

  const solo = ranked?.queueMap.RANKED_SOLO_5x5
  const recent = history.slice(0, 10)
  const wins = recent.filter((g) => g.participants[0]?.stats.win).length
  const online = friends
    .filter((f) => f.availability !== 'offline')
    .sort((a, b) => (a.availability === 'chat' ? -1 : 1) - (b.availability === 'chat' ? -1 : 1))

  return (
    <motion.div
      className="mx-auto flex h-full max-w-6xl flex-col gap-5 overflow-y-auto [&>*]:shrink-0 px-10 py-8"
      variants={stagger(0.08)}
      initial="hidden"
      animate="show"
    >
      {/* Héroe */}
      <motion.section
        variants={fadeUp}
        className="relative flex min-h-[260px] items-end justify-between gap-8 overflow-hidden rounded-[22px] border border-line p-9"
      >
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(7_10_18/0.92)_10%,rgb(7_10_18/0.5)_55%,transparent)]" />
        <div className="relative">
          <motion.div
            className="ui-label text-arc"
            initial={{ opacity: 0, letterSpacing: '0.6em' }}
            animate={{ opacity: 1, letterSpacing: '0.24em' }}
            transition={{ duration: 0.8 }}
          >
            {greeting()}, invocador
          </motion.div>
          <h1 className="mt-1 font-display text-6xl font-bold leading-none tracking-wide text-shimmer">
            {summoner?.gameName ?? '…'}
          </h1>
          <div className="mt-2 flex items-center gap-3 font-ui text-sm text-muted">
            <span className="text-fg/80">#{summoner?.tagLine}</span>
            <span className="h-1 w-1 rounded-full bg-gold/60" />
            <span>Nivel {summoner?.summonerLevel}</span>
            {solo && (
              <>
                <span className="h-1 w-1 rounded-full bg-gold/60" />
                <span className="text-gold-hi">
                  {TIER_LABEL[solo.tier] ?? solo.tier} {solo.division}
                </span>
              </>
            )}
          </div>
          <div className="mt-7 flex items-center gap-4">
            <Button variant="hextech" size="xl" onClick={() => go('play')}>
              ▶&nbsp; Jugar
            </Button>
            <Button
              variant="ghost"
              size="lg"
              onClick={() => void createLobby(420).then(() => go('play'))}
            >
              Clasificatoria rápida
            </Button>
          </div>
        </div>
        {top && (
          <motion.div
            className="relative text-right"
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.4, duration: 0.7 }}
          >
            <div className="ui-label text-muted">Tu campeón estrella</div>
            <div className="font-display text-3xl font-bold text-gold-hi">
              {championById.get(top.championId)?.name}
            </div>
            <div className="font-ui text-sm text-muted">
              Maestría {top.championLevel} · <AnimatedNumber value={top.championPoints} /> pts
            </div>
          </motion.div>
        )}
      </motion.section>

      <div className="grid grid-cols-[1.1fr_1fr_1fr] gap-5">
        {/* Rango */}
        <motion.div variants={fadeUp}>
          <TiltCard
            className="glass h-full rounded-[18px] p-5"
            max={6}
            onClick={() => go('profile')}
          >
            <div className="ui-label text-muted">Clasificatoria Solo/Dúo</div>
            <div className="mt-2 flex items-center gap-4">
              <TierEmblem tier={solo?.tier} size={92} />
              <div className="min-w-0 flex-1">
                <div className="font-display text-2xl font-bold text-gold-gradient">
                  {solo
                    ? `${TIER_LABEL[solo.tier] ?? solo.tier} ${solo.division}`
                    : 'Sin clasificar'}
                </div>
                {solo && (
                  <>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/5">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-gold-lo via-gold to-gold-hi"
                        initial={{ width: 0 }}
                        animate={{ width: `${solo.leaguePoints}%` }}
                        transition={{ duration: 1.2, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>
                    <div className="mt-1.5 flex justify-between font-ui text-xs text-muted">
                      <span>
                        <AnimatedNumber
                          value={solo.leaguePoints}
                          className="font-semibold text-gold-hi"
                        />{' '}
                        LP
                      </span>
                      <span>
                        <span className="text-win">{solo.wins}V</span> ·{' '}
                        <span className="text-loss">{solo.losses}D</span>
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </TiltCard>
        </motion.div>

        {/* Forma reciente */}
        <motion.div variants={fadeUp}>
          <TiltCard
            className="glass h-full rounded-[18px] p-5"
            max={6}
            onClick={() => go('history')}
          >
            <div className="flex items-center justify-between">
              <span className="ui-label text-muted">Últimas {recent.length} partidas</span>
              <span className="font-ui text-sm">
                <AnimatedNumber
                  value={recent.length ? (wins / recent.length) * 100 : 0}
                  suffix="%"
                  className="font-bold text-gold-hi"
                />{' '}
                <span className="text-muted">victorias</span>
              </span>
            </div>
            <div className="mt-4 grid grid-cols-5 gap-2">
              {recent.map((g, i) => {
                const p = g.participants[0]
                const win = p?.stats.win
                return (
                  <motion.div
                    key={g.gameId}
                    initial={{ opacity: 0, scale: 0.5, rotate: -10 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    transition={{
                      delay: 0.5 + i * 0.05,
                      type: 'spring',
                      stiffness: 300,
                      damping: 18
                    }}
                    className="relative"
                  >
                    <ChampIcon
                      id={p?.championId ?? 0}
                      className={`h-full w-full border-2 ${win ? 'border-win/70' : 'border-loss/60 grayscale-[0.5]'}`}
                    />
                    <span
                      className={`absolute -bottom-1 left-1/2 -translate-x-1/2 rounded px-1 font-ui text-[9px] font-bold ${win ? 'bg-win text-ink' : 'bg-loss text-white'}`}
                    >
                      {win ? 'V' : 'D'}
                    </span>
                  </motion.div>
                )
              })}
              {!recent.length &&
                Array.from({ length: 10 }, (_, i) => (
                  <div key={i} className="skeleton aspect-square rounded-md" />
                ))}
            </div>
          </TiltCard>
        </motion.div>

        {/* Amigos */}
        <motion.div variants={fadeUp}>
          <TiltCard className="glass h-full rounded-[18px] p-5" max={6}>
            <div className="flex items-center justify-between">
              <span className="ui-label text-muted">Amigos conectados</span>
              <span className="font-ui text-sm font-bold text-win">{online.length}</span>
            </div>
            <ul className="mt-3 flex flex-col gap-1.5">
              {online.slice(0, 4).map((f, i) => (
                <motion.li
                  key={f.id}
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5 + i * 0.07 }}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      openChat(f.id)
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-white/5"
                  >
                    <Avatar icon={f.icon} size={28} status={f.availability} />
                    <span className="flex-1 truncate font-ui text-sm">{f.gameName}</span>
                    <span className="font-ui text-[10px] uppercase tracking-wider text-muted">
                      {f.lol.gameStatus === 'inGame'
                        ? 'En partida'
                        : f.lol.gameStatus === 'outOfGame'
                          ? ''
                          : 'Ocupado'}
                    </span>
                  </button>
                </motion.li>
              ))}
            </ul>
          </TiltCard>
        </motion.div>
      </div>

      {/* Torneo */}
      <motion.section
        variants={fadeUp}
        className="shine relative flex items-center gap-6 overflow-hidden rounded-[18px] border border-gold/30 bg-[linear-gradient(100deg,rgb(226_182_92/0.14),rgb(95_212_230/0.06)_60%,transparent)] px-7 py-5"
      >
        <motion.div animate={{ y: [0, -4, 0] }} transition={{ duration: 3, repeat: Infinity }}>
          <Crest size={54} />
        </motion.div>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <span className="font-display text-2xl font-bold text-gold-gradient">
              DownQChallenge
            </span>
            <span className="rounded-full border border-arc/50 px-2.5 py-0.5 font-ui text-[10px] font-bold uppercase tracking-[0.2em] text-arc">
              Edición II
            </span>
          </div>
          <div className="mt-1 font-ui text-xs tracking-[0.3em] text-muted">
            SUBE <span className="text-gold">◆</span> RESISTE <span className="text-gold">◆</span>{' '}
            CORONA LA ESCALERA
          </div>
        </div>
        <Button
          variant="ghost"
          onClick={() => window.open('https://downqchallenge.up.railway.app/', '_blank')}
        >
          Ver clasificación
        </Button>
      </motion.section>
    </motion.div>
  )
}
