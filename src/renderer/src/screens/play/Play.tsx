import { AnimatePresence, motion } from 'framer-motion'
import { useLobby } from '@renderer/stores/lobby'
import { useBackdrop } from '@renderer/stores/ui'
import { QueuePicker } from './QueuePicker'
import { LobbyView } from './LobbyView'
import { CustomLobby } from './CustomLobby'

function PickerScreen(): React.JSX.Element {
  useBackdrop(undefined)
  return <QueuePicker />
}

export function Play(): React.JSX.Element {
  const lobby = useLobby((s) => s.lobby)
  const view = !lobby ? 'picker' : lobby.gameConfig?.isCustom ? 'custom' : 'lobby'
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={view}
        className="absolute inset-0"
        initial={{ opacity: 0, scale: 0.98, filter: 'blur(6px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        exit={{ opacity: 0, scale: 1.02, filter: 'blur(6px)' }}
        transition={{ duration: 0.35 }}
      >
        {view === 'picker' ? <PickerScreen /> : view === 'custom' ? <CustomLobby /> : <LobbyView />}
      </motion.div>
    </AnimatePresence>
  )
}
