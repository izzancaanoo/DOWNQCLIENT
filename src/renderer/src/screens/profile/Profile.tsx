import { useEffect } from 'react'
import { motion } from 'framer-motion'
import type { ChampionMastery, RankedQueueStats } from '@shared/types'
import { champSplash, champTile } from '@renderer/lib/lcu'
import { useLcu } from '@renderer/stores/lcu'
import { useProfile } from '@renderer/stores/profile'
import { useGameData } from '@renderer/stores/gameData'
import { useSocial } from '@renderer/stores/social'
import { useBackdrop } from '@renderer/stores/ui'
import { AnimatedNumber, TiltCard } from '@renderer/components/fx/motion'
import { EASE, fadeUp, stagger } from '@renderer/components/fx/variants'
import { Avatar } from '@renderer/components/ui/Avatar'
import { ChampIcon } from '@renderer/components/ui/GameIcons'
import { TierEmblem } from '@renderer/components/ui/TierEmblem'
import { TIER_COLORS, TIER_LABEL } from '@renderer/components/ui/constants'

function RankCard({ title, q }: { title: string; q?: RankedQueueStats }): React.JSX.Element {
  const tier = q?.tier && q.tier !== 'NONE' ? q.tier : undefined
  const [hi] = TIER_COLORS[tier ?? 'UNRANKED']
  const games = (q?.wins ?? 0) + (q?.losses ?? 0)
  return (
    <TiltCard className="glass h-full overflow-hidden rounded-[20px] p-5" max={8}>
      <div
        className="absolute -right-10 -top-10 h-44 w-44 rounded-full blur-3xl"
        style={{ background: `${hi}33` }}
      />
      <div className="ui-label text-muted">{title}</div>
      <div className="mt-2 flex items-center gap-5">
        <TierEmblem tier={tier} size={120} />
        <div className="min-w-0 flex-1">
          <div className="font-display text-3xl font-bold" style={{ color: hi }}>
            {tier ? `${TIER_LABEL[tier]} ${q?.division ?? ''}` : 'Sin clasificar'}
          </div>
          {tier && q && (
            <>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/5">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: `linear-gradient(90deg, ${TIER_COLORS[tier][1]}, ${hi})` }}
                  initial={{ width: 0 }}
                  animate={{ width: `${q.leaguePoints}%` }}
                  transition={{ duration: 1.3, ease: EASE, delay: 0.4 }}
                />
              </div>
              <div className="mt-1.5 flex justify-between font-ui text-xs text-muted">
                <span>
                  <AnimatedNumber value={q.leaguePoints} className="text-base font-bold text-fg" />{' '}
                  LP
                </span>
                <span>
                  <span className="text-win">{q.wins}V</span> ·{' '}
                  <span className="text-loss">{q.losses}D</span> ·{' '}
                  <span className="text-gold-hi">
                    {games ? Math.round((q.wins / games) * 100) : 0}%
                  </span>
                </span>
              </div>
              {q.highestTier && (
                <div className="mt-2 font-ui text-[11px] text-muted">
                  Máximo esta temporada: {TIER_LABEL[q.highestTier] ?? q.highestTier}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </TiltCard>
  )
}

function Podium({ m, place }: { m: ChampionMastery; place: number }): React.JSX.Element {
  const name = useGameData((s) => s.championById.get(m.championId)?.name)
  const height = place === 1 ? 'h-[300px]' : 'h-[260px]'
  const ring = place === 1 ? 'var(--color-gold)' : place === 2 ? '#c9d4dc' : '#c98a5e'
  return (
    <motion.div
      variants={fadeUp}
      className={`${place === 1 ? 'order-2' : place === 2 ? 'order-1' : 'order-3'} flex flex-1 flex-col justify-end`}
    >
      <TiltCard className={`group ${height} overflow-hidden rounded-[20px] border`} max={12}>
        <img
          src={champTile(m.championId)}
          alt=""
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-1000 group-hover:scale-110"
        />
        <div className="absolute inset-0 bg-[linear-gradient(0deg,#070a12_10%,rgb(7_10_18/0.3)_60%,transparent)]" />
        <span
          className="absolute left-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border-2 font-display text-lg font-bold"
          style={{ borderColor: ring, color: ring, background: 'rgb(7 10 18 / 0.7)' }}
        >
          {place}
        </span>
        <div className="absolute inset-x-0 bottom-0 p-4 [transform:translateZ(30px)]">
          <div className="font-display text-2xl font-bold text-gold-gradient">{name}</div>
          <div className="flex items-center justify-between font-ui text-sm">
            <span className="rounded-full border border-gold/50 bg-ink/60 px-2 py-0.5 text-xs font-bold text-gold-hi">
              Maestría {m.championLevel}
            </span>
            <span>
              <AnimatedNumber value={m.championPoints} className="font-bold" />{' '}
              <span className="text-muted">pts</span>
            </span>
          </div>
        </div>
      </TiltCard>
    </motion.div>
  )
}

export function Profile(): React.JSX.Element {
  const summoner = useLcu((s) => s.summoner)
  const me = useSocial((s) => s.me)
  const { ranked, mastery, summonerProfile, load } = useProfile()
  const bg = summonerProfile?.backgroundSkinId
  useBackdrop(bg ? champSplash(Math.floor(bg / 1000), bg) : undefined, 0.5)
  useEffect(() => {
    void load()
  }, [load])
  if (!summoner) return <div />

  const totalPoints = mastery.reduce((n, m) => n + m.championPoints, 0)
  const top3 = mastery.slice(0, 3)
  const rest = mastery.slice(3, 15)

  return (
    <motion.div
      className="mx-auto flex h-full max-w-6xl flex-col gap-6 overflow-y-auto [&>*]:shrink-0 px-10 py-8"
      variants={stagger(0.08)}
      initial="hidden"
      animate="show"
    >
      <motion.section variants={fadeUp} className="flex items-center gap-7">
        <motion.div
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 16 }}
        >
          <Avatar
            icon={summoner.profileIconId}
            size={128}
            progress={summoner.percentCompleteForNextLevel ?? 0}
            level={summoner.summonerLevel}
          />
        </motion.div>
        <div>
          <div className="ui-label text-arc">Perfil de invocador</div>
          <h1 className="font-display text-6xl font-bold leading-none text-shimmer">
            {summoner.gameName}
          </h1>
          <div className="mt-2 flex items-center gap-3 font-ui text-sm text-muted">
            <span>#{summoner.tagLine}</span>
            <span className="h-1 w-1 rounded-full bg-gold/60" />
            <span>Nivel {summoner.summonerLevel}</span>
            <span className="h-1 w-1 rounded-full bg-gold/60" />
            <span>{summoner.percentCompleteForNextLevel ?? 0}% hasta el siguiente nivel</span>
          </div>
          {me?.statusMessage && (
            <div className="mt-2 font-ui text-sm italic text-fg/70">«{me.statusMessage}»</div>
          )}
        </div>
        <div className="ml-auto grid grid-cols-2 gap-x-8 gap-y-1 text-right">
          <span className="ui-label text-muted">Puntos de maestría</span>
          <span className="ui-label text-muted">Campeones dominados</span>
          <AnimatedNumber
            value={totalPoints}
            className="font-display text-2xl font-bold text-gold-hi"
          />
          <AnimatedNumber
            value={mastery.length}
            className="font-display text-2xl font-bold text-gold-hi"
          />
        </div>
      </motion.section>

      <div className="grid grid-cols-2 gap-5">
        <motion.div variants={fadeUp}>
          <RankCard title="Clasificatoria Solo/Dúo" q={ranked?.queueMap.RANKED_SOLO_5x5} />
        </motion.div>
        <motion.div variants={fadeUp}>
          <RankCard title="Clasificatoria Flexible" q={ranked?.queueMap.RANKED_FLEX_SR} />
        </motion.div>
      </div>

      <motion.div variants={fadeUp}>
        <div className="ui-label mb-3 text-muted">Campeones con más maestría</div>
        <motion.div className="flex items-end gap-5" variants={stagger(0.12)}>
          {top3.map((m, i) => (
            <Podium key={m.championId} m={m} place={i + 1} />
          ))}
        </motion.div>
      </motion.div>

      <motion.div variants={fadeUp} className="grid grid-cols-6 gap-3 pb-6">
        {rest.map((m, i) => (
          <motion.div
            key={m.championId}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 + i * 0.04 }}
            whileHover={{ y: -4, scale: 1.04 }}
            className="glass flex items-center gap-3 rounded-xl p-2.5"
          >
            <ChampIcon id={m.championId} className="h-11 w-11 rounded-lg" />
            <div className="font-ui text-xs">
              <div className="font-bold text-gold-hi">Nv. {m.championLevel}</div>
              <div className="text-muted">{(m.championPoints / 1000).toFixed(0)}k pts</div>
            </div>
          </motion.div>
        ))}
      </motion.div>
    </motion.div>
  )
}
