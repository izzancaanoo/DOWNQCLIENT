import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { EogPlayer } from '@shared/types'
import { champSplash } from '@renderer/lib/lcu'
import { clock } from '@renderer/lib/queues'
import { sfx } from '@renderer/lib/sfx'
import { useGame } from '@renderer/stores/game'
import { useProfile } from '@renderer/stores/profile'
import { useLcu } from '@renderer/stores/lcu'
import { useGameData } from '@renderer/stores/gameData'
import { useBackdrop } from '@renderer/stores/ui'
import { AnimatedNumber } from '@renderer/components/fx/motion'
import { EASE } from '@renderer/components/fx/variants'
import { Particles } from '@renderer/components/fx/Particles'
import { Button } from '@renderer/components/ui/Button'
import { ChampIcon, ItemIcon } from '@renderer/components/ui/GameIcons'
import { TierEmblem } from '@renderer/components/ui/TierEmblem'
import { TIER_LABEL } from '@renderer/components/ui/constants'
import { Crest } from '@renderer/components/brand/Crest'
import { MatchStats } from './MatchStats'

const S = (p: EogPlayer, k: string): number => p.stats[k] ?? 0

function LpBar(): React.JSX.Element | null {
  const { rankBefore, eog } = useGame()
  const ranked = useProfile((s) => s.ranked)
  const key = eog?.queueType
  const after = key && ranked?.queueMap[key]
  if (!after || !rankBefore || (key !== 'RANKED_SOLO_5x5' && key !== 'RANKED_FLEX_SR')) return null
  const sameDivision = after.tier === rankBefore.tier && after.division === rankBefore.division
  const delta = sameDivision ? after.leaguePoints - rankBefore.leaguePoints : null
  const promoted = !sameDivision && after.wins > rankBefore.wins
  return (
    <motion.div
      className="glass flex items-center gap-5 rounded-[18px] px-6 py-4"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 1.4 }}
    >
      <TierEmblem tier={after.tier} size={78} />
      <div className="min-w-[260px] flex-1">
        <div className="flex items-baseline justify-between">
          <span className="font-display text-xl font-bold text-gold-gradient">
            {TIER_LABEL[after.tier] ?? after.tier} {after.division}
          </span>
          <motion.span
            className={`font-display text-2xl font-bold ${delta === null ? (promoted ? 'text-win' : 'text-loss') : delta >= 0 ? 'text-win' : 'text-loss'}`}
            initial={{ scale: 2, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 2.2, type: 'spring', stiffness: 260, damping: 14 }}
          >
            {delta === null
              ? promoted
                ? '¡Ascenso!'
                : 'Descenso'
              : `${delta >= 0 ? '+' : ''}${delta} LP`}
          </motion.span>
        </div>
        <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-white/5">
          <motion.div
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-gold-lo via-gold to-gold-hi"
            initial={{ width: `${sameDivision ? rankBefore.leaguePoints : 0}%` }}
            animate={{ width: `${after.leaguePoints}%` }}
            transition={{ duration: 1.6, delay: 1.9, ease: EASE }}
          />
        </div>
        <div className="mt-1 font-ui text-xs text-muted">
          <AnimatedNumber value={after.leaguePoints} duration={1.6} className="font-bold text-fg" />{' '}
          LP
        </div>
      </div>
    </motion.div>
  )
}

export function PostGame(): React.JSX.Element {
  const { eog, timeline, playAgain, dismiss } = useGame()
  const [stats, setStats] = useState(false)
  const puuid = useLcu((s) => s.summoner?.puuid)
  const championById = useGameData((s) => s.championById)
  const local = eog?.localPlayer
  const myTeam = eog?.teams.find((t) => t.isPlayerTeam)
  const win = !!myTeam?.isWinningTeam
  useBackdrop(local ? champSplash(local.championId) : undefined, 0.38, win ? 'win' : 'loss')
  const played = useRef(false)

  useEffect(() => {
    if (!eog || played.current) return
    played.current = true
    if (win) sfx.victory()
    else sfx.defeat()
  }, [eog, win])

  if (!eog || !local) {
    return (
      <div className="flex h-full items-center justify-center">
        <motion.div
          animate={{ opacity: [0.4, 1, 0.4], scale: [0.95, 1, 0.95] }}
          transition={{ duration: 1.6, repeat: Infinity }}
        >
          <Crest size={90} />
        </motion.div>
      </div>
    )
  }

  const title = win ? 'VICTORIA' : 'DERROTA'
  const maxDmg = Math.max(
    ...eog.teams.flatMap((t) => t.players.map((p) => S(p, 'TOTAL_DAMAGE_DEALT_TO_CHAMPIONS'))),
    1
  )
  const minutes = eog.gameLength / 60
  const cs = S(local, 'MINIONS_KILLED') + S(local, 'NEUTRAL_MINIONS_KILLED')

  return (
    <div className="relative flex h-full flex-col gap-5 overflow-y-auto [&>*]:shrink-0 px-10 py-6">
      <Particles density={win ? 7 : 2} arc={win ? 0.2 : 0.6} />

      <div className="relative flex flex-col items-center">
        <motion.div
          className="absolute top-6 h-40 w-[700px] rounded-full blur-3xl"
          style={{ background: win ? 'rgb(226 182 92 / 0.35)' : 'rgb(255 93 108 / 0.25)' }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 1, ease: EASE }}
        />
        <div className="relative flex overflow-hidden font-display text-[88px] font-bold leading-none tracking-[0.18em]">
          {title.split('').map((ch, i) => (
            <motion.span
              key={i}
              className={win ? 'text-shimmer' : 'text-loss'}
              style={win ? undefined : { textShadow: '0 0 30px rgb(255 93 108 / 0.5)' }}
              initial={{ y: '120%', rotate: 8, opacity: 0 }}
              animate={{ y: '0%', rotate: 0, opacity: 1 }}
              transition={{ delay: 0.2 + i * 0.07, duration: 0.7, ease: EASE }}
            >
              {ch}
            </motion.span>
          ))}
        </div>
        <motion.div
          className="relative font-ui text-sm tracking-[0.3em] text-muted"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.9 }}
        >
          {clock(eog.gameLength)} · {championById.get(local.championId)?.name}
        </motion.div>
      </div>

      <div className="relative flex items-stretch justify-center gap-5">
        {[
          {
            label: 'KDA',
            value: `${S(local, 'CHAMPIONS_KILLED')} / ${S(local, 'NUM_DEATHS')} / ${S(local, 'ASSISTS')}`
          },
          { label: 'Súbditos', num: cs, sub: `${(cs / minutes).toFixed(1)}/min` },
          { label: 'Daño a campeones', num: S(local, 'TOTAL_DAMAGE_DEALT_TO_CHAMPIONS') },
          { label: 'Oro', num: S(local, 'GOLD_EARNED') },
          { label: 'Visión', num: S(local, 'VISION_SCORE') }
        ].map((s, i) => (
          <motion.div
            key={s.label}
            className="glass min-w-[150px] rounded-2xl px-5 py-3 text-center"
            initial={{ opacity: 0, y: 30, rotateX: -40 }}
            animate={{ opacity: 1, y: 0, rotateX: 0 }}
            transition={{ delay: 0.8 + i * 0.09, duration: 0.6, ease: EASE }}
          >
            <div className="ui-label text-[10px] text-muted">{s.label}</div>
            <div className="font-display text-2xl font-bold text-gold-hi">
              {s.value ?? <AnimatedNumber value={s.num ?? 0} />}
            </div>
            {s.sub && <div className="font-ui text-[11px] text-muted">{s.sub}</div>}
          </motion.div>
        ))}
      </div>

      <div className="relative flex justify-center">
        <LpBar />
      </div>

      <div className="relative grid grid-cols-2 gap-5">
        {[...eog.teams]
          .sort((a, b) => Number(b.isPlayerTeam) - Number(a.isPlayerTeam))
          .map((t, ti) => (
            <motion.div
              key={t.teamId}
              className={`glass rounded-[18px] p-4 ${t.isWinningTeam ? 'border-win/30' : 'border-loss/30'}`}
              initial={{ opacity: 0, x: ti ? 40 : -40 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 1.2, duration: 0.6 }}
            >
              <div className="mb-2 flex items-center justify-between font-ui text-xs">
                <span
                  className={`font-bold uppercase tracking-[0.2em] ${t.isWinningTeam ? 'text-win' : 'text-loss'}`}
                >
                  {t.isWinningTeam ? 'Victoria' : 'Derrota'} ·{' '}
                  {t.isPlayerTeam ? 'Tu equipo' : 'Equipo enemigo'}
                </span>
                <span className="text-muted">
                  {t.stats.CHAMPIONS_KILLED ?? 0} asesinatos · 🏰 {t.stats.TURRETS_KILLED ?? 0} · 🐉{' '}
                  {t.stats.DRAGONS_KILLED ?? 0}
                </span>
              </div>
              {t.players.map((p, i) => {
                const me = p.puuid === puuid
                return (
                  <motion.div
                    key={p.puuid}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 1.3 + i * 0.05 }}
                    className={`grid grid-cols-[32px_1fr_76px_90px_auto] items-center gap-2 rounded-lg px-2 py-1 ${me ? 'bg-gold/10' : ''}`}
                  >
                    <ChampIcon id={p.championId} className="h-8 w-8" />
                    <span
                      className={`truncate font-ui text-xs ${me ? 'font-bold text-gold-hi' : ''}`}
                    >
                      {p.gameName ?? p.summonerName}
                    </span>
                    <span className="font-ui text-xs tabular-nums">
                      {S(p, 'CHAMPIONS_KILLED')}/
                      <span className="text-loss">{S(p, 'NUM_DEATHS')}</span>/{S(p, 'ASSISTS')}
                    </span>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-loss/70 to-gold"
                        initial={{ width: 0 }}
                        animate={{
                          width: `${(S(p, 'TOTAL_DAMAGE_DEALT_TO_CHAMPIONS') / maxDmg) * 100}%`
                        }}
                        transition={{ delay: 1.5 + i * 0.05, duration: 0.8 }}
                      />
                    </div>
                    <div className="flex gap-0.5">
                      {p.items.map((id, j) => (
                        <ItemIcon key={j} id={id} className="h-5 w-5" />
                      ))}
                    </div>
                  </motion.div>
                )
              })}
            </motion.div>
          ))}
      </div>

      <motion.div
        className="relative flex justify-center gap-4 pb-4"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.8 }}
      >
        <Button variant="hextech" size="lg" onClick={() => void playAgain()}>
          Jugar de nuevo
        </Button>
        <Button variant="ghost" size="lg" onClick={() => setStats(true)}>
          📊 Ver estadísticas
        </Button>
        <Button variant="ghost" size="lg" onClick={() => void dismiss()}>
          Salir
        </Button>
      </motion.div>
      <AnimatePresence>
        {stats && eog && (
          <MatchStats
            eog={eog}
            timeline={timeline}
            local={puuid ?? eog.localPlayer.puuid}
            onClose={() => setStats(false)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
