import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { CustomGame } from '@shared/types'
import {
  CUSTOM_MAPS,
  PICK_MODES,
  SPECTATORS,
  type CustomConfig,
  type SpectatorPolicy
} from '@shared/customGame'
import { champSplash, lcu, lcuGet, onLcuEvent } from '@renderer/lib/lcu'
import { sfx } from '@renderer/lib/sfx'
import { normalize } from '@renderer/lib/champSelect'
import { useLobby } from '@renderer/stores/lobby'
import { useLcu } from '@renderer/stores/lcu'
import { toastError } from '@renderer/stores/toast'
import { Button } from '@renderer/components/ui/Button'
import { Modal } from '@renderer/components/ui/Modal'
import { IconLock, IconSearch } from '@renderer/components/icons'

function Field({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="ui-label text-[10px] text-muted">{label}</span>
      {children}
    </div>
  )
}

/** Navegador de partidas personalizadas + creación de sala con cualquier modo. */
export function CustomGames(): React.JSX.Element {
  const [games, setGames] = useState<CustomGame[]>([])
  const [query, setQuery] = useState('')
  const [joining, setJoining] = useState<CustomGame | null>(null)
  const [password, setPassword] = useState('')
  const summoner = useLcu((s) => s.summoner)
  const [cfg, setCfg] = useState<CustomConfig>({
    name: `DownQChallenge · Sala de ${summoner?.gameName ?? 'invocador'}`,
    password: '',
    mapId: 11,
    pick: 6,
    teamSize: 5,
    spectators: 'AllAllowed'
  })
  const [creating, setCreating] = useState(false)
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
    <div className="grid h-full min-h-0 grid-cols-[1fr_370px] gap-6">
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
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_120px_110px_100px] gap-x-3 px-3 ui-label text-[10px] text-muted">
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
                className="shine group grid shrink-0 grid-cols-[minmax(0,1fr)_120px_110px_100px] gap-x-3 items-center rounded-xl border border-transparent bg-white/[0.025] px-3 py-3 transition-colors hover:border-gold/30 hover:bg-gold/[0.05]"
              >
                <span className="flex min-w-0 items-center gap-2" title={g.lobbyName}>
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

      <div className="glass flex min-h-0 flex-col gap-3.5 overflow-y-auto rounded-[18px] p-5">
        <div>
          <div className="ui-label text-arc">Organiza</div>
          <h2 className="font-display text-2xl font-bold text-gold-gradient">
            Crear personalizada
          </h2>
        </div>

        <Field label="Mapa">
          <div className="grid grid-cols-2 gap-2">
            {CUSTOM_MAPS.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  sfx.select()
                  // En el Abismo lo normal es todo aleatorio.
                  setCfg((c) => ({
                    ...c,
                    mapId: m.id,
                    pick: m.id === 12 && c.pick === 6 ? 4 : c.pick
                  }))
                }}
                className={`relative h-16 overflow-hidden rounded-xl border text-left transition-colors ${
                  cfg.mapId === m.id
                    ? 'border-gold shadow-[0_0_18px_-4px_rgb(226_182_92/0.7)]'
                    : 'border-line-soft opacity-70 hover:opacity-100'
                }`}
              >
                <img
                  src={champSplash(m.art)}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover object-[50%_25%]"
                />
                <span className="absolute inset-0 bg-[linear-gradient(0deg,rgb(7_10_18/0.95),rgb(7_10_18/0.2))]" />
                <span className="absolute bottom-1.5 left-2 right-2 font-ui text-[11px] font-bold leading-tight">
                  {m.label}
                </span>
              </button>
            ))}
          </div>
        </Field>

        <Field label="Tipo de selección">
          <div className="grid grid-cols-2 gap-1.5">
            {PICK_MODES.map((p) => (
              <button
                key={p.id}
                title={p.hint}
                onClick={() => {
                  sfx.select()
                  setCfg((c) => ({ ...c, pick: p.id }))
                }}
                className={`rounded-lg border px-2 py-2 font-ui text-xs font-semibold transition-colors ${
                  cfg.pick === p.id
                    ? 'border-gold bg-gold/15 text-gold-hi'
                    : 'border-line-soft text-muted hover:text-fg'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] leading-snug text-muted">
            {PICK_MODES.find((p) => p.id === cfg.pick)?.hint}
          </p>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Tamaño de equipo">
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => setCfg((c) => ({ ...c, teamSize: n }))}
                  className={`h-8 flex-1 rounded-lg border font-ui text-xs font-bold ${
                    cfg.teamSize === n
                      ? 'border-gold bg-gold/15 text-gold-hi'
                      : 'border-line-soft text-muted hover:text-fg'
                  }`}
                  title={`${n} contra ${n}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Espectadores">
            <select
              value={cfg.spectators}
              onChange={(e) =>
                setCfg((c) => ({ ...c, spectators: e.target.value as SpectatorPolicy }))
              }
              className="h-8 w-full rounded-lg border border-line bg-ink/70 px-2 font-ui text-xs focus:border-gold/70 focus:outline-none"
            >
              {SPECTATORS.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Nombre de la sala">
          <input
            value={cfg.name}
            onChange={(e) => setCfg((c) => ({ ...c, name: e.target.value }))}
            maxLength={48}
            className="w-full rounded-lg border border-line bg-ink/70 px-3 py-2 font-ui text-sm focus:border-gold/70 focus:outline-none"
          />
        </Field>
        <Field label="Contraseña (opcional)">
          <input
            value={cfg.password}
            onChange={(e) => setCfg((c) => ({ ...c, password: e.target.value }))}
            type="password"
            maxLength={24}
            className="w-full rounded-lg border border-line bg-ink/70 px-3 py-2 font-ui text-sm focus:border-gold/70 focus:outline-none"
          />
        </Field>

        <div className="flex-1" />
        <div className="text-center font-ui text-[11px] text-muted">
          {CUSTOM_MAPS.find((m) => m.id === cfg.mapId)?.label} · {cfg.teamSize}v{cfg.teamSize} ·{' '}
          {PICK_MODES.find((p) => p.id === cfg.pick)?.label}
        </div>
        <Button
          size="lg"
          disabled={creating}
          onClick={async () => {
            setCreating(true)
            await createCustom({ ...cfg, name: cfg.name.trim() || 'DownQChallenge' })
            setCreating(false)
          }}
        >
          {creating ? 'Creando…' : 'Crear sala'}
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
