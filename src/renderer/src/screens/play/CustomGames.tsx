import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { CustomGame } from '@shared/types'
import { lcu, lcuGet, onLcuEvent } from '@renderer/lib/lcu'
import { normalize } from '@renderer/lib/champSelect'
import { useLobby } from '@renderer/stores/lobby'
import { useLcu } from '@renderer/stores/lcu'
import { toastError } from '@renderer/stores/toast'
import { Button } from '@renderer/components/ui/Button'
import { Modal } from '@renderer/components/ui/Modal'
import { IconLock, IconSearch } from '@renderer/components/icons'

/** Navegador de partidas personalizadas + creación de sala de torneo. */
export function CustomGames(): React.JSX.Element {
  const [games, setGames] = useState<CustomGame[]>([])
  const [query, setQuery] = useState('')
  const [joining, setJoining] = useState<CustomGame | null>(null)
  const [password, setPassword] = useState('')
  const summoner = useLcu((s) => s.summoner)
  const [name, setName] = useState(`DownQChallenge · Sala de ${summoner?.gameName ?? 'invocador'}`)
  const [newPass, setNewPass] = useState('')
  const createCustom = useLobby((s) => s.createCustom)

  const refresh = (): void => {
    void lcu('POST', '/lol-lobby/v1/custom-games/refresh').catch(() => {})
    void lcuGet<CustomGame[]>('/lol-lobby/v1/custom-games').then(setGames, () => setGames([]))
  }
  useEffect(() => {
    refresh()
    return onLcuEvent<CustomGame[]>(
      '/lol-lobby/v1/custom-games',
      (e) => Array.isArray(e.data) && setGames(e.data)
    )
  }, [])

  const join = async (g: CustomGame, pass = ''): Promise<void> => {
    try {
      await lcu('POST', `/lol-lobby/v1/custom-games/${g.id}/join`, { password: pass })
      setJoining(null)
    } catch (err) {
      toastError(err)
    }
  }

  const list = games.filter((g) => !query || normalize(g.lobbyName).includes(normalize(query)))

  return (
    <div className="grid h-full grid-cols-[1fr_360px] gap-6">
      <div className="glass flex min-h-0 flex-col rounded-[18px] p-5">
        <div className="flex items-center gap-3">
          <label className="flex h-10 flex-1 items-center gap-2 rounded-full border border-line bg-ink/70 px-4 focus-within:border-gold/70">
            <IconSearch className="h-4 w-4 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar sala"
              className="w-full bg-transparent font-ui text-sm focus:outline-none"
            />
          </label>
          <Button variant="ghost" size="sm" onClick={refresh}>
            Actualizar
          </Button>
        </div>
        <div className="mt-4 grid grid-cols-[1fr_120px_110px_100px] px-3 ui-label text-[10px] text-muted">
          <span>Sala</span>
          <span>Organizador</span>
          <span>Jugadores</span>
          <span />
        </div>
        <ul className="mt-2 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
          <AnimatePresence initial={false}>
            {list.map((g, i) => (
              <motion.li
                key={g.id}
                layout
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ delay: i * 0.04 }}
                className="shine group grid shrink-0 grid-cols-[1fr_120px_110px_100px] items-center rounded-xl border border-transparent bg-white/[0.025] px-3 py-3 transition-colors hover:border-gold/30 hover:bg-gold/[0.05]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {g.hasPassword && <IconLock className="h-4 w-4 shrink-0 text-gold" />}
                  <span className="truncate font-ui text-sm font-semibold">{g.lobbyName}</span>
                </span>
                <span className="truncate text-sm text-muted">{g.ownerDisplayName}</span>
                <span className="flex items-center gap-2">
                  <span className="h-1.5 w-14 overflow-hidden rounded-full bg-white/5">
                    <motion.span
                      className="block h-full rounded-full bg-arc"
                      initial={{ width: 0 }}
                      animate={{ width: `${(g.filledPlayerSlots / g.maxPlayerSlots) * 100}%` }}
                    />
                  </span>
                  <span className="font-ui text-xs tabular-nums">
                    {g.filledPlayerSlots}/{g.maxPlayerSlots}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={g.filledPlayerSlots >= g.maxPlayerSlots}
                  onClick={() => (g.hasPassword ? setJoining(g) : void join(g))}
                >
                  Unirse
                </Button>
              </motion.li>
            ))}
          </AnimatePresence>
          {!list.length && (
            <li className="py-10 text-center text-sm text-muted">No hay salas que coincidan.</li>
          )}
        </ul>
      </div>

      <div className="glass flex flex-col gap-4 rounded-[18px] p-6">
        <div>
          <div className="ui-label text-arc">Organiza</div>
          <h2 className="font-display text-2xl font-bold text-gold-gradient">
            Crear sala de torneo
          </h2>
          <p className="mt-1 text-xs text-muted">
            Grieta del Invocador · 5v5 · Draft de torneo · Espectadores permitidos
          </p>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="ui-label text-[10px] text-muted">Nombre de la sala</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={48}
            className="rounded-lg border border-line bg-ink/70 px-3 py-2.5 font-ui text-sm focus:border-gold/70 focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="ui-label text-[10px] text-muted">Contraseña (opcional)</span>
          <input
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            type="password"
            maxLength={24}
            className="rounded-lg border border-line bg-ink/70 px-3 py-2.5 font-ui text-sm focus:border-gold/70 focus:outline-none"
          />
        </label>
        <div className="flex-1" />
        <Button
          size="lg"
          onClick={() => void createCustom(name.trim() || 'DownQChallenge', newPass)}
        >
          Crear sala
        </Button>
      </div>

      <AnimatePresence>
        {joining && (
          <Modal onClose={() => setJoining(null)} className="w-[400px] p-6">
            <h3 className="font-display text-xl font-bold text-gold-gradient">Sala protegida</h3>
            <p className="mt-1 text-sm text-muted">{joining.lobbyName}</p>
            <input
              autoFocus
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void join(joining, password)}
              placeholder="Contraseña"
              className="mt-4 w-full rounded-lg border border-line bg-ink/70 px-3 py-2.5 font-ui text-sm focus:border-gold/70 focus:outline-none"
            />
            <div className="mt-5 flex justify-end gap-3">
              <Button variant="ghost" size="sm" onClick={() => setJoining(null)}>
                Cancelar
              </Button>
              <Button size="sm" onClick={() => void join(joining, password)}>
                Unirse
              </Button>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  )
}
