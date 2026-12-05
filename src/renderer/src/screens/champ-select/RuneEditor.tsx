import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import type { Perk, PerkStyle, RunePage } from '@shared/types'
import { asset, lcu } from '@renderer/lib/lcu'
import { useGameData } from '@renderer/stores/gameData'
import { useChampSelect } from '@renderer/stores/champSelect'
import { toast, toastError } from '@renderer/stores/toast'
import { Button } from '@renderer/components/ui/Button'
import { IconClose, IconPlus, IconTrash } from '@renderer/components/icons'

interface Draft {
  id: number | null
  name: string
  primaryStyleId: number
  subStyleId: number
  primary: number[] // [keystone, fila1, fila2, fila3]
  secondary: number[] // 2 runas de filas distintas
  shards: number[] // 3 fragmentos
}

const strip = (html?: string): string =>
  (html ?? '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')

const mainSlots = (s?: PerkStyle): PerkStyle['slots'] =>
  s?.slots.filter((x) => x.type !== 'kStatMod') ?? []
const subSlots = (s?: PerkStyle): PerkStyle['slots'] =>
  s?.slots.filter((x) => x.type === 'kMixedRegularSplashable') ?? []
const shardSlots = (s?: PerkStyle): PerkStyle['slots'] =>
  s?.slots.filter((x) => x.type === 'kStatMod') ?? []

function fromPage(page: RunePage): Draft {
  const ids = page.selectedPerkIds
  return {
    id: page.id,
    name: page.name,
    primaryStyleId: page.primaryStyleId,
    subStyleId: page.subStyleId,
    primary: ids.slice(0, 4),
    secondary: ids.slice(4, 6),
    shards: ids.slice(6, 9)
  }
}

function emptyDraft(styles: PerkStyle[]): Draft {
  const primary = styles[0]
  return {
    id: null,
    name: 'Página DownQ',
    primaryStyleId: primary?.id ?? 8000,
    subStyleId: primary?.allowedSubStyles[0] ?? 8100,
    primary: [],
    secondary: [],
    shards: shardSlots(primary).map((s) => s.perks[0])
  }
}

function PerkButton({
  perk,
  active,
  size,
  onPick,
  onHover
}: {
  perk?: Perk
  active: boolean
  size: number
  onPick: () => void
  onHover: (p: Perk | null) => void
}): React.JSX.Element | null {
  if (!perk) return null
  return (
    <motion.button
      onClick={onPick}
      onMouseEnter={() => onHover(perk)}
      onMouseLeave={() => onHover(null)}
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.92 }}
      className={`relative rounded-full transition-[filter,opacity] duration-200 ${
        active ? '' : 'opacity-45 grayscale hover:opacity-90 hover:grayscale-0'
      }`}
      style={{ width: size, height: size }}
    >
      {active && (
        <motion.span
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="absolute -inset-1 rounded-full border-2 border-gold shadow-[0_0_14px_rgb(226_182_92/0.6)]"
        />
      )}
      <img
        src={asset(perk.iconPath)}
        alt={perk.name}
        className="relative h-full w-full"
        draggable={false}
      />
    </motion.button>
  )
}

function StylePicker({
  styles,
  value,
  exclude,
  onChange
}: {
  styles: PerkStyle[]
  value: number
  exclude?: number
  onChange: (id: number) => void
}): React.JSX.Element {
  return (
    <div className="flex gap-2">
      {styles
        .filter((s) => s.id !== exclude)
        .map((s) => (
          <motion.button
            key={s.id}
            onClick={() => onChange(s.id)}
            whileHover={{ y: -2 }}
            title={s.name}
            className={`relative h-10 w-10 rounded-full border p-1.5 transition-colors ${
              s.id === value
                ? 'border-gold bg-gold/10'
                : 'border-line-soft opacity-50 hover:opacity-100'
            }`}
          >
            <img src={asset(s.iconPath)} alt={s.name} className="h-full w-full" />
          </motion.button>
        ))}
    </div>
  )
}

export function RuneEditor({ onClose }: { onClose: () => void }): React.JSX.Element {
  const { styles, styleById, perkById } = useGameData()
  const pages = useChampSelect((s) => s.runePages)
  const current = pages.find((p) => p.current)
  const [draft, setDraft] = useState<Draft>(() =>
    current?.isEditable ? fromPage(current) : emptyDraft(styles)
  )
  const [hovered, setHovered] = useState<Perk | null>(null)
  const [saving, setSaving] = useState(false)

  const primaryStyle = styleById.get(draft.primaryStyleId)
  const subStyle = styleById.get(draft.subStyleId)
  const editable = pages.filter((p) => p.isEditable)

  const valid =
    draft.primary.filter(Boolean).length === 4 &&
    draft.secondary.length === 2 &&
    draft.shards.length === 3
  const subRows = useMemo(() => subSlots(subStyle), [subStyle])

  const setPrimaryStyle = (id: number): void => {
    if (id === draft.primaryStyleId) return
    const style = styleById.get(id)
    const sub = id === draft.subStyleId || !style?.allowedSubStyles.includes(draft.subStyleId)
    setDraft({
      ...draft,
      primaryStyleId: id,
      subStyleId: sub ? (style?.allowedSubStyles[0] ?? draft.subStyleId) : draft.subStyleId,
      primary: [],
      secondary: sub ? [] : draft.secondary
    })
  }

  const pickPrimary = (row: number, perk: number): void => {
    const primary = [...draft.primary]
    primary[row] = perk
    setDraft({ ...draft, primary })
  }

  const pickSecondary = (perk: number): void => {
    const rowOf = (id: number): number => subRows.findIndex((r) => r.perks.includes(id))
    const row = rowOf(perk)
    let secondary = draft.secondary.filter((id) => rowOf(id) !== row)
    secondary = [...secondary, perk].slice(-2)
    setDraft({ ...draft, secondary })
  }

  const pickShard = (row: number, perk: number): void => {
    const shards = [...draft.shards]
    shards[row] = perk
    setDraft({ ...draft, shards })
  }

  const save = async (): Promise<void> => {
    setSaving(true)
    const body = {
      name: draft.name.trim() || 'Página DownQ',
      primaryStyleId: draft.primaryStyleId,
      subStyleId: draft.subStyleId,
      selectedPerkIds: [...draft.primary, ...draft.secondary, ...draft.shards],
      current: true
    }
    try {
      if (draft.id !== null) {
        const page = pages.find((p) => p.id === draft.id)
        await lcu('PUT', `/lol-perks/v1/pages/${draft.id}`, { ...page, ...body })
        await lcu('PUT', '/lol-perks/v1/currentpage', draft.id)
      } else {
        const created = await lcu<RunePage>('POST', '/lol-perks/v1/pages', body)
        if (created?.id) setDraft((d) => ({ ...d, id: created.id }))
      }
      toast('Runas guardadas', 'success')
      onClose()
    } catch (err) {
      toastError(err)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (page: RunePage): Promise<void> => {
    try {
      await lcu('DELETE', `/lol-perks/v1/pages/${page.id}`)
      if (draft.id === page.id) setDraft(emptyDraft(styles))
    } catch (err) {
      toastError(err)
    }
  }

  // Portal: la barra inferior usa backdrop-filter, que rompería position: fixed.
  return createPortal(
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        className="panel relative flex h-[min(640px,88vh)] !bg-ink-2 w-[min(1040px,92vw)] overflow-hidden shadow-2xl"
        initial={{ scale: 0.95, y: 16 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.97, y: 8 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      >
        {/* Lista de páginas */}
        <aside className="flex w-60 shrink-0 flex-col border-r border-line-soft bg-ink/40 p-3">
          <div className="ui-label mb-2 px-1 text-muted">Páginas de runas</div>
          <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
            {editable.map((p) => (
              <div
                key={p.id}
                className={`group flex items-center gap-2 rounded-lg px-2 py-2 transition-colors ${
                  draft.id === p.id ? 'bg-gold/10 text-gold-hi' : 'text-fg/80 hover:bg-white/[0.04]'
                }`}
              >
                <button
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  onClick={() => setDraft(fromPage(p))}
                >
                  {styleById.get(p.primaryStyleId) && (
                    <img
                      src={asset(styleById.get(p.primaryStyleId)!.iconPath)}
                      alt=""
                      className="h-5 w-5"
                    />
                  )}
                  <span className="truncate font-ui text-sm">{p.name}</span>
                </button>
                {p.isDeletable !== false && (
                  <button
                    className="opacity-0 transition-opacity group-hover:opacity-60 hover:!opacity-100 hover:text-loss"
                    onClick={() => void remove(p)}
                    title="Borrar página"
                  >
                    <IconTrash className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => setDraft(emptyDraft(styles))}
          >
            <IconPlus className="h-4 w-4" /> Nueva página
          </Button>
        </aside>

        {/* Editor */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-3 border-b border-line-soft px-6 py-3">
            <input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              maxLength={40}
              className="flex-1 bg-transparent font-display text-xl font-bold tracking-wide text-gold-hi focus:outline-none"
            />
            <Button size="sm" disabled={!valid || saving} onClick={() => void save()}>
              {saving ? 'Guardando…' : 'Guardar'}
            </Button>
            <button
              onClick={onClose}
              className="text-muted transition-colors hover:text-fg"
              aria-label="Cerrar"
            >
              <IconClose className="h-5 w-5" />
            </button>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-2 gap-8 overflow-y-auto px-8 py-5">
            {/* Rama principal */}
            <section className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="ui-label text-gold">Principal · {primaryStyle?.name}</span>
              </div>
              <StylePicker
                styles={styles}
                value={draft.primaryStyleId}
                onChange={setPrimaryStyle}
              />
              <AnimatePresence mode="wait">
                <motion.div
                  key={draft.primaryStyleId}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={{ duration: 0.2 }}
                  className="flex flex-col gap-4"
                >
                  {mainSlots(primaryStyle).map((slot, row) => (
                    <div
                      key={row}
                      className={`flex items-center justify-center gap-4 ${row === 0 ? 'pb-2' : ''}`}
                    >
                      {slot.perks.map((id) => (
                        <PerkButton
                          key={id}
                          perk={perkById.get(id)}
                          size={row === 0 ? 58 : 40}
                          active={draft.primary[row] === id}
                          onPick={() => pickPrimary(row, id)}
                          onHover={setHovered}
                        />
                      ))}
                    </div>
                  ))}
                </motion.div>
              </AnimatePresence>
            </section>

            {/* Rama secundaria + fragmentos */}
            <section className="flex flex-col gap-4">
              <span className="ui-label text-arc">Secundaria · {subStyle?.name}</span>
              <StylePicker
                styles={styles.filter((s) => primaryStyle?.allowedSubStyles.includes(s.id) ?? true)}
                value={draft.subStyleId}
                exclude={draft.primaryStyleId}
                onChange={(id) => setDraft({ ...draft, subStyleId: id, secondary: [] })}
              />
              <AnimatePresence mode="wait">
                <motion.div
                  key={draft.subStyleId}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={{ duration: 0.2 }}
                  className="flex flex-col gap-3"
                >
                  {subRows.map((slot, row) => (
                    <div key={row} className="flex items-center justify-center gap-4">
                      {slot.perks.map((id) => (
                        <PerkButton
                          key={id}
                          perk={perkById.get(id)}
                          size={36}
                          active={draft.secondary.includes(id)}
                          onPick={() => pickSecondary(id)}
                          onHover={setHovered}
                        />
                      ))}
                    </div>
                  ))}
                </motion.div>
              </AnimatePresence>

              <span className="ui-label mt-2 text-muted">Fragmentos</span>
              <div className="flex flex-col gap-2">
                {shardSlots(primaryStyle).map((slot, row) => (
                  <div key={row} className="flex items-center justify-center gap-4">
                    {slot.perks.map((id, i) => (
                      <PerkButton
                        key={`${id}-${i}`}
                        perk={perkById.get(id)}
                        size={26}
                        active={draft.shards[row] === id}
                        onPick={() => pickShard(row, id)}
                        onHover={setHovered}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Descripción de la runa bajo el cursor */}
          <div className="h-16 border-t border-line-soft px-6 py-2.5">
            <AnimatePresence mode="wait">
              {hovered ? (
                <motion.div
                  key={hovered.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <div className="font-ui text-sm font-semibold text-gold-hi">{hovered.name}</div>
                  <div className="line-clamp-2 text-xs text-muted">{strip(hovered.shortDesc)}</div>
                </motion.div>
              ) : (
                <motion.div
                  key="hint"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-xs text-muted"
                >
                  {valid
                    ? 'Página completa.'
                    : 'Elige una piedra angular, 3 runas principales, 2 secundarias de filas distintas y 3 fragmentos.'}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  )
}
