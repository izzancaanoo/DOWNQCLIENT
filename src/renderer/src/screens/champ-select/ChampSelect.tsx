import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { api, champSplash, lcuGet } from '@renderer/lib/lcu'
import {
  flatActions,
  incomingSwap,
  localPlayer,
  myAction,
  NO_BAN,
  takenChampions,
  trustedIds
} from '@renderer/lib/champSelect'
import { useSettings } from '@renderer/stores/settings'
import { sfx } from '@renderer/lib/sfx'
import { queueName } from '@renderer/lib/queues'
import { useChampSelect } from '@renderer/stores/champSelect'
import { useCustomRoles } from '@renderer/stores/customRoles'
import { useGameData } from '@renderer/stores/gameData'
import { useRemote } from '@renderer/stores/remote'
import { useGame } from '@renderer/stores/game'
import { useBackdrop } from '@renderer/stores/ui'
import { toastError } from '@renderer/stores/toast'
import { Button } from '@renderer/components/ui/Button'
import { Crest } from '@renderer/components/brand/Crest'
import { IconRemote } from '@renderer/components/icons'
import { PhaseHeader } from './PhaseHeader'
import { TeamColumn } from './TeamColumn'
import { ChampionGrid } from './ChampionGrid'
import { SpellPicker } from './SpellPicker'
import { RuneBar } from './RuneBar'
import { SkinCarousel } from './SkinCarousel'
import { LockBurst, SwapPrompt } from './Effects'
import { prefetchChampModel } from '@renderer/lib/champModel'
import { BuildButton } from './BuildPanel'
import { TeamChat } from './TeamChat'
import { Bench } from './Bench'
import { applyRunes, applySpells, autoImportEnabled, sendItemSet } from '@renderer/lib/builds'
import { useLcu } from '@renderer/stores/lcu'
import { toast } from '@renderer/stores/toast'

/** Campeones ya importados automáticamente en esta selección (gameId:campeón). */
const autoImported = new Set<string>()

type Burst = { kind: 'lock' | 'ban'; championId: number; key: string }

export function ChampSelect(): React.JSX.Element {
  const { session, receivedAt, start, pickable } = useChampSelect()
  const champions = useGameData((s) => s.champions)
  const championById = useGameData((s) => s.championById)
  const remote = useRemote((s) => s.info)
  const queueId = useGame((s) => s.session?.gameData.queue.id)
  const [selected, setSelected] = useState(0)
  const [gameMode, setGameMode] = useState('CLASSIC')
  const [busy, setBusy] = useState(false)
  const [burst, setBurst] = useState<Burst | null>(null)
  /** efecto ya mostrado al pulsar (para no repetirlo cuando lo confirme el cliente) */
  const [optimistic, setOptimistic] = useState<string | null>(null)

  useEffect(() => start(), [start])
  useEffect(() => {
    lcuGet<{ gameData?: { queue?: { gameMode?: string } } }>('/lol-gameflow/v1/session')
      .then((s) => setGameMode(s.gameData?.queue?.gameMode || 'CLASSIC'))
      .catch(() => {})
  }, [])

  const action = session ? myAction(session) : null
  const me = session ? localPlayer(session) : undefined
  const phase = session?.timer.phase
  const mine = session
    ? flatActions(session).filter((a) => a.actorCellId === session.localPlayerCellId && a.completed)
    : []
  // En «Todo aleatorio» (y ARAM) no hay turnos: el campeón llega asignado.
  const hasPickTurn = session
    ? flatActions(session).some(
        (a) => a.actorCellId === session.localPlayerCellId && a.type === 'pick'
      )
    : true
  const assigned = !hasPickTurn || session?.benchEnabled ? (me?.championId ?? 0) : 0
  const lockedChamp = mine.find((a) => a.type === 'pick')?.championId ?? assigned
  const bannedChamp = mine.find((a) => a.type === 'ban')?.championId ?? 0
  const locked = lockedChamp > 0
  const completedCount = session
    ? flatActions(session).filter((a) => a.completed && a.type !== 'ten_bans_reveal').length
    : 0

  // Sincroniza la selección con el cliente (p. ej. pick remoto) y la limpia al cambiar de acción.
  const actionChamp = action?.championId || (phase === 'PLANNING' ? me?.championPickIntent : 0) || 0
  const syncKey = `${action?.id ?? 0}:${actionChamp}`
  const [lastSync, setLastSync] = useState(syncKey)
  if (syncKey !== lastSync) {
    setLastSync(syncKey)
    setSelected(actionChamp)
  }

  // Con tu campeón fijado ya no puedes cambiarlo: solo quedan los aspectos
  // (salvo que aún te toque banear, como en la segunda ronda del draft de torneo).
  const showSkins = locked && !!me && action?.type !== 'ban'

  // Efectos al fijar o banear (solo en el momento del cambio).
  // Incluye tu casilla: al cambiar de posición o de turno con un aliado cambian tus acciones,
  // y eso no es un pick ni un baneo nuevo.
  const cell = session?.localPlayerCellId ?? -1
  const burstKey = `${lockedChamp}:${bannedChamp}:${cell}`
  const [lastBurstKey, setLastBurstKey] = useState(burstKey)
  if (burstKey !== lastBurstKey) {
    const [prevLock, prevBan, prevCell] = lastBurstKey.split(':').map(Number)
    setLastBurstKey(burstKey)
    if (cell !== prevCell) {
      /* intercambio: sin efectos */
    } else if (lockedChamp && lockedChamp !== prevLock) {
      if (optimistic === `lock:${lockedChamp}`) setOptimistic(null)
      else setBurst({ kind: 'lock', championId: lockedChamp, key: burstKey })
    } else if (bannedChamp && bannedChamp !== prevBan) {
      if (optimistic === `ban:${bannedChamp}`) setOptimistic(null)
      else setBurst({ kind: 'ban', championId: bannedChamp, key: burstKey })
    }
  }
  useEffect(() => {
    if (!burst) return
    if (burst.kind === 'lock') sfx.lockIn()
    else sfx.ban()
    // El baneo avisa al terminar (dura más con el modelo 3D); esto es solo por si acaso.
    const t = setTimeout(() => setBurst(null), burst.kind === 'ban' ? 6500 : 1700)
    return () => clearTimeout(t)
  }, [burst])

  const endBurst = useCallback(() => setBurst(null), [])
  const animations = useSettings((st) => st.animations)

  // Al marcar campeón para banear se descarga su modelo 3D, para que esté listo al pulsar.
  const banAlias = useGameData((st) =>
    action?.type === 'ban' && selected > 0 ? (st.championById.get(selected)?.alias ?? '') : ''
  )
  useEffect(() => prefetchChampModel(banAlias), [banAlias])

  // Sonido suave cada vez que alguien fija o banea.
  const [lastCount, setLastCount] = useState(completedCount)
  if (completedCount !== lastCount) {
    setLastCount(completedCount)
    if (completedCount > lastCount) queueMicrotask(() => sfx.select())
  }

  // Preselección: tu pick aún no ha llegado pero ya puedes marcar campeón. Se manda al cliente
  // como intención (tus aliados lo ven) y al empezar tu turno se previsualiza solo.
  const futurePick =
    !action && !!session && !locked
      ? flatActions(session).some(
          (a) => a.actorCellId === session.localPlayerCellId && a.type === 'pick' && !a.completed
        )
      : false
  const [preselected, setPreselected] = useState(0)
  const canHover = action !== null
  const onSelect = useCallback(
    (id: number) => {
      sfx.select()
      setSelected(id)
      if (id === NO_BAN) return
      if (canHover) void api.champSelect.hover(id).catch(toastError)
      else if (futurePick) {
        setPreselected(id)
        // Si el cliente no deja declararlo todavía, se queda guardado aquí igualmente.
        void api.champSelect.hover(id).catch(() => {})
      }
    },
    [canHover, futurePick]
  )
  // Al llegar tu turno de pick, se previsualiza el preseleccionado si sigue libre.
  const pickTurnId = action?.type === 'pick' && action.isInProgress ? action.id : 0
  const [preApplied, setPreApplied] = useState(0)
  const applyPre = !!pickTurnId && !!preselected && !action?.championId
  if (pickTurnId && preselected && preApplied !== pickTurnId) {
    setPreApplied(pickTurnId)
    if (applyPre) setSelected(preselected)
  }
  useEffect(() => {
    if (applyPre) void api.champSelect.hover(preselected).catch(() => {})
  }, [applyPre, preselected])

  // Importación automática de la build más popular al fijar campeón.
  // En personalizadas el cliente no asigna posición: se usa el rol elegido en la sala.
  const customRole = useCustomRoles((st) => (me ? st.roles[me.summonerId] : undefined))
  const role = me?.assignedPosition || customRole || ''
  const gameId = session?.gameId ?? 0
  useEffect(() => {
    const key = `${gameId}:${lockedChamp}`
    if (!lockedChamp || !autoImportEnabled() || autoImported.has(key)) return
    autoImported.add(key)
    void api.builds.get(lockedChamp, role).then(async (res) => {
      const build = res.builds[0]
      if (!res.ok || !build) return
      const name = useGameData.getState().championById.get(lockedChamp)?.name ?? 'Campeón'
      try {
        await applyRunes(build, name)
        await applySpells(build)
        const summonerId = useLcu.getState().summoner?.summonerId
        if (summonerId) await sendItemSet(build, summonerId, name).catch(() => {})
        toast(`Build importada: ${build.title}${build.sample ? ' (ejemplo)' : ''}`, 'success')
      } catch (err) {
        toastError(err)
      }
    })
  }, [lockedChamp, role, gameId])

  const bgChamp = me?.championId || selected || me?.championPickIntent || 0
  useBackdrop(
    bgChamp ? champSplash(bgChamp, locked ? me?.selectedSkinId : undefined) : undefined,
    locked ? 0.4 : 0.22,
    action?.type === 'ban' ? 'loss' : 'arc'
  )

  const lock = async (): Promise<void> => {
    if (busy) return
    if (blocked) {
      sfx.error()
      toast(blocked, 'info')
      api.win.log(
        'selección: botón sin efecto',
        blocked,
        `acción=${action?.id}/${action?.type}/${action?.isInProgress ? 'en curso' : 'no'}`,
        `fase=${phase} elegido=${selected} disponibles=${pickable.size}`
      )
      return
    }
    setBusy(true)
    // El efecto sale al instante, sin esperar a que el cliente de LoL lo confirme.
    const kind = isBan ? 'ban' : 'lock'
    if (selected > 0) {
      setOptimistic(`${kind}:${selected}`)
      setBurst({ kind, championId: selected, key: `now:${kind}:${selected}` })
    }
    try {
      await api.champSelect.lock(selected === NO_BAN ? 0 : selected)
    } catch (err) {
      setOptimistic(null)
      setBurst(null)
      sfx.error()
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  if (!session) {
    return (
      <div className="flex h-full items-center justify-center">
        <motion.div
          animate={{ opacity: [0.4, 1, 0.4], scale: [0.95, 1.05, 0.95] }}
          transition={{ duration: 1.6, repeat: Infinity }}
        >
          <Crest size={90} />
        </motion.div>
      </div>
    )
  }

  const isBan = action?.type === 'ban'
  const allowed = isBan ? new Set<number>() : trustedIds(pickable, champions)
  const taken = takenChampions(session)
  const selectable =
    (isBan && selected === NO_BAN) ||
    (selected > 0 && !taken.has(selected) && (allowed.size === 0 || allowed.has(selected)))
  // Motivo por el que el botón no actuaría (se explica al pulsarlo en vez de no hacer nada).
  const blocked = !action
    ? 'Todavía no es tu turno'
    : phase === 'PLANNING' || !action.isInProgress
      ? 'Es la fase de declaración: podrás fijar cuando te toque'
      : !selected
        ? isBan
          ? 'Elige primero el campeón que quieres banear'
          : 'Elige primero un campeón'
        : taken.has(selected)
          ? 'Ese campeón ya está cogido o baneado'
          : !selectable
            ? 'No tienes ese campeón disponible'
            : null
  const canLock = !blocked && !busy
  const lockLabel = !action
    ? locked
      ? 'Campeón fijado'
      : futurePick && preselected
        ? 'Preseleccionado'
        : 'Esperando turno'
    : phase === 'PLANNING'
      ? 'Declarado'
      : isBan
        ? 'Banear'
        : 'Fijar'

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <PhaseHeader session={session} receivedAt={receivedAt} />

      <div className="relative flex min-h-0 flex-1 gap-5 px-6 pb-3 pt-4">
        <TeamColumn session={session} side="ally" />

        <motion.div
          className="glass flex min-w-0 flex-1 flex-col rounded-[18px] p-4"
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.2, duration: 0.5 }}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={showSkins ? 'skins' : 'champions'}
              className="min-h-0 flex-1"
              initial={
                showSkins
                  ? { opacity: 0, scale: 1.08, filter: 'blur(10px)' }
                  : { opacity: 0, y: 12, filter: 'blur(4px)' }
              }
              animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
              exit={
                showSkins
                  ? { opacity: 0, y: -12, filter: 'blur(4px)' }
                  : { opacity: 0, scale: 0.86, y: 40, filter: 'blur(12px)' }
              }
              transition={{ duration: showSkins ? 0.5 : 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              {showSkins && me ? (
                <div className="flex h-full min-h-0 flex-col">
                  <Bench session={session} />
                  <div className="min-h-0 flex-1">
                    <SkinCarousel me={me} />
                  </div>
                </div>
              ) : (
                <ChampionGrid
                  session={session}
                  action={action}
                  selected={selected}
                  onSelect={onSelect}
                />
              )}
            </motion.div>
          </AnimatePresence>

          {!showSkins && (
            <div className="flex items-center justify-center gap-5 border-t border-line-soft pt-3">
              <div className="min-w-0 flex-1 text-right">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={selected}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    className="font-display text-xl font-bold text-gold-gradient"
                  >
                    {selected === NO_BAN ? 'Sin baneo' : (championById.get(selected)?.name ?? '')}
                  </motion.span>
                </AnimatePresence>
              </div>
              <motion.div
                animate={
                  canLock
                    ? {
                        boxShadow: [
                          '0 0 0 0 rgb(226 182 92 / 0.5)',
                          '0 0 0 16px rgb(226 182 92 / 0)'
                        ]
                      }
                    : { boxShadow: '0 0 0 0 rgb(0 0 0 / 0)' }
                }
                transition={{ duration: 1.4, repeat: Infinity }}
                className="rounded-full"
              >
                <Button
                  size="lg"
                  variant={isBan ? 'danger' : 'gold'}
                  disabled={!action || busy}
                  onClick={() => void lock()}
                  className={`min-w-56 ${canLock ? '' : 'opacity-50 saturate-50'}`}
                  silent
                >
                  {lockLabel}
                </Button>
              </motion.div>
              <div className="flex-1 font-ui text-xs text-muted">{queueName(queueId)}</div>
            </div>
          )}
        </motion.div>

        <TeamColumn session={session} side="enemy" />
      </div>

      <motion.div
        className="relative flex h-[70px] shrink-0 items-center gap-6 border-t border-line-soft bg-ink/90 px-6"
        initial={{ y: 70 }}
        animate={{ y: 0 }}
        transition={{ delay: 0.3, duration: 0.5 }}
      >
        <TeamChat session={session} />
        {me && <SpellPicker me={me} gameMode={gameMode} />}
        <RuneBar />
        <BuildButton
          championId={lockedChamp || selected || me?.championPickIntent || 0}
          role={role}
        />
        <div className="flex-1" />
        {remote?.running && (
          <div className="flex items-center gap-2 rounded-full border border-arc/40 bg-arc/[0.06] px-3 py-1.5 text-arc">
            <motion.span
              animate={{ opacity: [1, 0.4, 1] }}
              transition={{ duration: 1.6, repeat: Infinity }}
            >
              <IconRemote className="h-4 w-4" />
            </motion.span>
            <span className="ui-label text-[10px]">
              Pick remoto · PIN {remote.pin} · {remote.clients.length} conectado
              {remote.clients.length === 1 ? '' : 's'}
            </span>
          </div>
        )}
      </motion.div>

      <AnimatePresence>
        {burst && animations && (
          <LockBurst
            key={burst.key}
            kind={burst.kind}
            championId={burst.championId}
            onDone={endBurst}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {incomingSwap(session) && <SwapPrompt key="swap" session={session} />}
      </AnimatePresence>
    </div>
  )
}
