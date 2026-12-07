import { motion } from 'framer-motion'
import { sfx } from '@renderer/lib/sfx'
import { useUi, type Route } from '@renderer/stores/ui'
import { useLcu } from '@renderer/stores/lcu'
import { useSocial } from '@renderer/stores/social'
import { useLobby } from '@renderer/stores/lobby'
import { Avatar } from '../ui/Avatar'
import { Crest } from '../brand/Crest'
import {
  IconHistory,
  IconHome,
  IconPlay,
  IconRemote,
  IconShell,
  IconUser,
  IconUsers
} from '../icons'

const ITEMS: {
  id: Route
  label: string
  Icon: (p: { className?: string }) => React.JSX.Element
}[] = [
  { id: 'home', label: 'Inicio', Icon: IconHome },
  { id: 'play', label: 'Jugar', Icon: IconPlay },
  { id: 'friends', label: 'Amigos', Icon: IconUsers },
  { id: 'history', label: 'Historial', Icon: IconHistory },
  { id: 'profile', label: 'Perfil', Icon: IconUser },
  { id: 'serf', label: 'Serf Shells', Icon: IconShell },
  { id: 'remote', label: 'Pick remoto', Icon: IconRemote }
]

export function Sidebar(): React.JSX.Element {
  const { route, go } = useUi()
  const summoner = useLcu((s) => s.summoner)
  const unread = useSocial((s) => Object.values(s.unread).reduce((a, b) => a + b, 0))
  const requests = useSocial((s) => s.requests.length)
  const online = useSocial(
    (s) =>
      s.friends.filter((f) => !['offline', 'mobile'].includes(f.availability ?? 'offline')).length
  )
  const me = useSocial((s) => s.me)
  const inLobby = useLobby((s) => !!s.lobby)

  const ddqActive = route === 'ddq'
  return (
    <nav className="relative z-10 flex w-[92px] shrink-0 flex-col items-center gap-1 border-r border-line-soft bg-ink/55 py-4 backdrop-blur-md">
      {/* Pestaña del torneo, destacada */}
      <motion.button
        onClick={() => {
          sfx.select()
          go('ddq')
        }}
        onMouseEnter={() => sfx.hover()}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        title="DownQChallenge"
        className={`relative mb-2 flex w-[78px] flex-col items-center gap-1 rounded-2xl border px-1 pb-2 pt-2.5 ${
          ddqActive
            ? 'border-gold bg-gold/15'
            : 'border-gold/35 bg-gold/[0.06] hover:border-gold/70'
        }`}
        style={{
          ['--hex-a' as string]: 'var(--color-gold-hi)',
          ['--hex-b' as string]: 'var(--color-arc)'
        }}
      >
        {ddqActive && <span className="hex-border absolute inset-0 rounded-2xl" />}
        <motion.span
          animate={{ rotate: [0, -4, 4, 0] }}
          transition={{ duration: 4, repeat: Infinity }}
          className="drop-shadow-[0_0_10px_rgb(226_182_92/0.6)]"
        >
          <Crest size={30} compact />
        </motion.span>
        <span className="text-shimmer text-center font-display text-[10px] font-bold leading-[1.15] tracking-[0.04em]">
          DOWNQ
          <br />
          CHALLENGE
        </span>
      </motion.button>
      {ITEMS.map(({ id, label, Icon }, i) => {
        const active = route === id
        const badge = id === 'friends' ? unread + requests : 0
        return (
          <motion.button
            key={id}
            onClick={() => {
              sfx.select()
              go(id)
            }}
            onMouseEnter={() => sfx.hover()}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.05 * i, duration: 0.4 }}
            className={`group relative flex w-[74px] flex-col items-center gap-1 rounded-xl py-2.5 transition-colors ${
              active ? 'text-gold-hi' : 'text-muted hover:text-fg'
            }`}
            whileTap={{ scale: 0.92 }}
          >
            {active && (
              <motion.span
                layoutId="nav-active"
                className="absolute inset-0 rounded-xl border border-gold/40"
                style={{
                  background:
                    'radial-gradient(120% 90% at 50% 0%, rgb(226 182 92 / 0.22), rgb(226 182 92 / 0.03))'
                }}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            )}
            {active && (
              <motion.span
                layoutId="nav-bar"
                className="absolute -left-2.5 top-1/2 h-8 w-[3px] -translate-y-1/2 rounded-full bg-gold shadow-[0_0_14px_var(--color-gold)]"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            )}
            <motion.span
              className="relative"
              whileHover={{ y: -2, scale: 1.12 }}
              transition={{ type: 'spring', stiffness: 500, damping: 18 }}
            >
              <Icon
                className={`h-[22px] w-[22px] transition-[filter] ${active ? 'drop-shadow-[0_0_8px_rgb(226_182_92/0.7)]' : ''}`}
              />
              {badge > 0 && (
                <motion.span
                  key={badge}
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-loss px-1 font-ui text-[9px] font-bold text-white"
                >
                  {badge}
                </motion.span>
              )}
              {id === 'play' && inLobby && (
                <motion.span
                  className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-arc"
                  animate={{ scale: [1, 1.6, 1], opacity: [1, 0.5, 1] }}
                  transition={{ duration: 1.4, repeat: Infinity }}
                />
              )}
            </motion.span>
            <span className="relative font-ui text-[10px] font-semibold uppercase tracking-[0.1em]">
              {label}
            </span>
            {id === 'friends' && (
              <span className="relative -mt-1 font-ui text-[9px] text-win/80">
                {online} en línea
              </span>
            )}
          </motion.button>
        )
      })}

      <div className="flex-1" />
      {summoner && (
        <motion.button
          onClick={() => go('profile')}
          whileHover={{ scale: 1.06 }}
          className="flex flex-col items-center gap-1.5"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <Avatar
            icon={summoner.profileIconId}
            size={44}
            progress={summoner.percentCompleteForNextLevel ?? 0}
            status={me?.availability ?? 'chat'}
          />
          <span className="max-w-[80px] truncate font-ui text-[10px] font-semibold text-fg/80">
            {summoner.gameName}
          </span>
        </motion.button>
      )}
    </nav>
  )
}
