import { useCallback, useEffect, useState } from 'react'
import { usePreload } from './stores/preload'
import { AnimatePresence, motion } from 'framer-motion'
import { useLcu } from './stores/lcu'
import { useGameData } from './stores/gameData'
import { useRemote } from './stores/remote'
import { useLobby } from './stores/lobby'
import { useSocial } from './stores/social'
import { useProfile } from './stores/profile'
import { useGame } from './stores/game'
import { useUi } from './stores/ui'
import { useSettings } from './stores/settings'
import { Intro } from './components/brand/Intro'
import { Ambient } from './components/fx/Ambient'
import { TitleBar } from './components/shell/TitleBar'
import { Sidebar } from './components/shell/Sidebar'
import { Toasts } from './components/shell/Toasts'
import { Invitations } from './components/shell/Invitations'
import { UpdateBanner } from './components/shell/UpdateBanner'
import { ErrorBoundary } from './components/shell/ErrorBoundary'
import { Director } from './components/shell/Director'
import { Connecting } from './screens/Connecting'
import { Home } from './screens/Home'
import { RemotePick } from './screens/RemotePick'
import { Play } from './screens/play/Play'
import { Friends } from './screens/friends/Friends'
import { History } from './screens/history/History'
import { Profile } from './screens/profile/Profile'
import { ReadyCheck } from './screens/ReadyCheck'
import { ChampSelect } from './screens/champ-select/ChampSelect'
import { InGame } from './screens/game/InGame'
import { PostGame } from './screens/game/PostGame'
import { Challenge } from './screens/ddq/Challenge'
import { SerfShells } from './screens/serf/SerfShells'

const IN_GAME = ['GameStart', 'InProgress', 'Reconnect']
const POST_GAME = ['WaitingForStats', 'PreEndOfGame', 'EndOfGame']

const page = {
  initial: { opacity: 0, y: 18, filter: 'blur(8px)', scale: 0.99 },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)', scale: 1 },
  exit: { opacity: 0, y: -12, filter: 'blur(8px)', scale: 1.01 },
  transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] as const }
}

export default function App(): React.JSX.Element {
  // Sin animaciones tampoco hay intro.
  const [intro, setIntro] = useState(() => useSettings.getState().animations)
  const { status, phase, init } = useLcu()
  const { route, go, backdrop } = useUi()
  const endIntro = useCallback(() => setIntro(false), [])

  useEffect(() => {
    init()
    useRemote.getState().init()
    useLobby.getState().init()
    useSocial.getState().init()
    useProfile.getState().init()
    useGame.getState().init()
    usePreload.getState().init()
  }, [init])

  const connected = status.state === 'connected'
  const summonerReady = useLcu((s) => !!s.summoner)
  useEffect(() => {
    if (!connected) return
    void useGameData.getState().load()
    void useLobby.getState().refresh()
    void useSocial.getState().load()
  }, [connected])
  useEffect(() => {
    if (connected && summonerReady) void useProfile.getState().load()
  }, [connected, summonerReady])

  // La fase del cliente manda: sala → Jugar, selección, partida, fin de partida.
  useEffect(() => {
    useGame.getState().onPhase(phase)
    if (phase === 'Lobby' || phase === 'Matchmaking') go('play')
  }, [phase, go])

  const screen = !connected
    ? 'connecting'
    : phase === 'ChampSelect'
      ? 'champ-select'
      : IN_GAME.includes(phase)
        ? 'in-game'
        : POST_GAME.includes(phase)
          ? 'post-game'
          : route
  const fullscreen = ['champ-select', 'in-game', 'post-game', 'connecting'].includes(screen)

  const content = (): React.JSX.Element => {
    switch (screen) {
      case 'connecting':
        return <Connecting />
      case 'champ-select':
        return <ChampSelect />
      case 'in-game':
        return <InGame />
      case 'post-game':
        return <PostGame />
      case 'play':
        return <Play />
      case 'friends':
        return <Friends />
      case 'history':
        return <History />
      case 'profile':
        return <Profile />
      case 'remote':
        return <RemotePick />
      case 'ddq':
        return <Challenge />
      case 'serf':
        return <SerfShells />
      default:
        return <Home />
    }
  }

  return (
    <div className="relative flex h-full flex-col">
      <TitleBar />
      <div className="relative flex min-h-0 flex-1">
        <Ambient
          image={backdrop.image}
          imageOpacity={backdrop.opacity}
          tint={backdrop.tint}
          particles={screen === 'champ-select' ? 3 : 4}
        />
        <AnimatePresence initial={false}>
          {!fullscreen && (
            <motion.div
              initial={{ x: -100, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -100, opacity: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex"
            >
              <Sidebar />
            </motion.div>
          )}
        </AnimatePresence>
        <main className="relative min-w-0 flex-1">
          <AnimatePresence mode="wait">
            <motion.div key={screen} className="absolute inset-0" {...page}>
              <ErrorBoundary resetKey={screen}>{content()}</ErrorBoundary>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <AnimatePresence>
        {connected && phase === 'ReadyCheck' && <ReadyCheck key="ready" />}
      </AnimatePresence>
      {connected && <Invitations />}
      {connected && <Director />}
      <UpdateBanner />
      <Toasts />
      <AnimatePresence>{intro && <Intro onDone={endIntro} />}</AnimatePresence>
    </div>
  )
}
