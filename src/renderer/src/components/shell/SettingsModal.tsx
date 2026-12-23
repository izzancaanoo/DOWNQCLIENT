import { useEffect, useState, type ReactNode } from 'react'
import { usePreload } from '@renderer/stores/preload'
import { motion } from 'framer-motion'
import type { UpdateStatus } from '@shared/types'
import { previewMusic, STYLES } from '@renderer/lib/music'
import { sfx } from '@renderer/lib/sfx'
import { OVERLAY_WIDGETS, setWidget, useSettings, type MusicStyle } from '@renderer/stores/settings'
import { cleanChannel } from '@renderer/lib/twitchChat'
import { Modal } from '../ui/Modal'
import { ServiceLogo } from './MediaPlayer'
import { MUSIC_SERVICES } from '@renderer/lib/musicServices'
import type { MusicLink } from '@shared/types'
import { WINDOW_SIZES, type WindowSizeInfo } from '@shared/windowSizes'
import { CURSOR_COLORS, CURSOR_SIZES, CURSOR_STYLES, cursorImages } from '@renderer/lib/cursor'

function Section({ title, children }: { title: string; children: ReactNode }): React.JSX.Element {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="ui-label text-[11px] text-arc">{title}</h3>
      <div className="flex flex-col gap-3 rounded-2xl border border-line-soft bg-ink/50 p-4">
        {children}
      </div>
    </section>
  )
}

/** Tres tamaños fijos de ventana (la interfaz se amplía entera, así nunca se descuadra). */
function WindowSizePicker(): React.JSX.Element {
  const [info, setInfo] = useState<WindowSizeInfo | null>(null)
  useEffect(() => {
    void window.downq.win.size().then(setInfo)
  }, [])
  return (
    <div className="flex flex-col gap-2">
      <span>
        <span className="block font-ui text-sm text-fg">Tamaño de la ventana</span>
        <span className="block font-ui text-xs text-muted">
          Todo se ve igual en los tres, solo más grande.
        </span>
      </span>
      <div className="grid grid-cols-3 gap-3">
        {WINDOW_SIZES.map((sz) => {
          const chosen = info?.current === sz.id
          const fits = !info || info.fits.includes(sz.id)
          return (
            <button
              key={sz.id}
              disabled={!fits || chosen}
              onClick={() => {
                sfx.select()
                void window.downq.win.setSize(sz.id).then(setInfo)
              }}
              title={fits ? undefined : 'No cabe en tu pantalla'}
              className={`flex flex-col items-center gap-1 rounded-xl border px-3 py-3 transition-colors ${chosen ? 'border-gold bg-gold/10' : fits ? 'border-line-soft hover:border-gold/50' : 'cursor-not-allowed border-line-soft opacity-40'}`}
            >
              <span className="flex h-6 items-end">
                <span
                  className="rounded-[3px] border border-current text-muted"
                  style={{ width: sz.width / 48, height: sz.height / 48 }}
                />
              </span>
              <span
                className={`font-display text-base font-bold ${chosen ? 'text-gold-hi' : 'text-fg'}`}
              >
                {sz.label}
              </span>
              <span className="font-ui text-[11px] text-muted">
                {fits ? `${sz.width} × ${sz.height}` : 'No cabe en tu pantalla'}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function PreloadProgress(): React.JSX.Element | null {
  const st = usePreload((p) => p.state)
  if (!st || !st.total) return null
  const pct = Math.round((st.done / st.total) * 100)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
        <div className="h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
      </div>
      <span className="font-ui text-xs text-muted">
        {st.done >= st.total
          ? `Todos los modelos descargados (${st.total})`
          : `${st.done} de ${st.total} modelos · ${st.paused ? 'en pausa mientras juegas' : st.running ? 'descargando…' : 'parado'}`}
      </span>
    </div>
  )
}

function Toggle({
  label,
  hint,
  on,
  onChange
}: {
  label: string
  hint?: string
  on: boolean
  onChange: (v: boolean) => void
}): React.JSX.Element {
  return (
    <button
      onClick={() => onChange(!on)}
      className="flex items-center justify-between gap-4 text-left"
    >
      <span>
        <span className="block font-ui text-sm text-fg">{label}</span>
        {hint && <span className="block font-ui text-xs text-muted">{hint}</span>}
      </span>
      <span
        className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${on ? 'border-gold bg-gold/80' : 'border-line bg-white/5'}`}
      >
        <motion.span
          className={`absolute top-0.5 h-[18px] w-[18px] rounded-full ${on ? 'bg-ink' : 'bg-muted'}`}
          animate={{ left: on ? 22 : 2 }}
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        />
      </span>
    </button>
  )
}

function Slider({
  label,
  value,
  disabled,
  min = 0,
  max = 1,
  onChange,
  onRelease
}: {
  label: string
  value: number
  disabled?: boolean
  min?: number
  max?: number
  onChange: (v: number) => void
  onRelease?: () => void
}): React.JSX.Element {
  return (
    <label className={`flex items-center gap-4 ${disabled ? 'opacity-40' : ''}`}>
      <span className="w-28 shrink-0 font-ui text-sm text-fg">{label}</span>
      <input
        type="range"
        min={Math.round(min * 100)}
        max={Math.round(max * 100)}
        value={Math.round(value * 100)}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        onPointerUp={onRelease}
        onKeyUp={onRelease}
        className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/10 accent-[var(--color-gold)]"
      />
      <span className="w-10 text-right font-ui text-xs tabular-nums text-muted">
        {Math.round(value * 100)}%
      </span>
    </label>
  )
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: T
  options: { id: T; label: string }[]
  onChange: (v: T) => void
}): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="font-ui text-sm text-fg">{label}</span>
      <div className="flex gap-1 rounded-full border border-line-soft bg-ink/60 p-1">
        {options.map((o) => (
          <button
            key={o.id}
            onClick={() => onChange(o.id)}
            className={`rounded-full px-3 py-1 font-ui text-xs font-semibold ${value === o.id ? 'bg-gold text-ink' : 'text-muted hover:text-fg'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Estilo, color y tamaño del cursor propio, con vista previa. */
function CursorPicker(): React.JSX.Element {
  const color = useSettings((st) => st.cursorColor)
  const size = useSettings((st) => st.cursorSize)
  const style = useSettings((st) => st.cursorStyle)
  const set = useSettings((st) => st.set)
  const px = CURSOR_SIZES.find((c) => c.id === size)?.px ?? 28
  const img = cursorImages(style, color, px)
  const src = (svg: string): string => `data:image/svg+xml,${encodeURIComponent(svg)}`
  const preset = CURSOR_COLORS.some((c) => c.color.toLowerCase() === color.toLowerCase())
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line-soft bg-ink/40 p-3">
      <div className="grid grid-cols-4 gap-2">
        {CURSOR_STYLES.map((o) => (
          <button
            key={o.id}
            onClick={() => set({ cursorStyle: o.id })}
            className={`flex flex-col items-center gap-1.5 rounded-lg border py-2.5 transition-colors ${style === o.id ? 'border-gold bg-gold/10' : 'border-line-soft hover:border-line hover:bg-white/5'}`}
          >
            <span className="flex items-center gap-1">
              <img
                src={src(cursorImages(o.id, color, 28).normal)}
                alt=""
                width={28}
                height={28}
                draggable={false}
              />
              <img
                src={src(cursorImages(o.id, color, 28).pointer)}
                alt=""
                width={28}
                height={28}
                draggable={false}
              />
            </span>
            <span
              className={`font-ui text-xs font-semibold ${style === o.id ? 'text-gold-hi' : 'text-muted'}`}
            >
              {o.label}
            </span>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-5">
        <div className="flex h-[72px] w-[88px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[radial-gradient(circle,rgb(255_255_255/0.06),transparent_70%)]">
          <img src={src(img.normal)} alt="" width={px} height={px} draggable={false} />
          <img src={src(img.pointer)} alt="" width={px} height={px} draggable={false} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CURSOR_COLORS.map((c) => (
              <button
                key={c.color}
                title={c.label}
                onClick={() => set({ cursorColor: c.color })}
                className={`h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 ${color.toLowerCase() === c.color ? 'border-fg' : 'border-transparent'}`}
                style={{ background: c.color }}
              />
            ))}
            <label
              title="Otro color"
              className={`relative h-6 w-6 overflow-hidden rounded-full border-2 bg-[conic-gradient(#ff5d6c,#ffe2a3,#3ad19e,#5fd4e6,#b07cff,#ff5d6c)] transition-transform hover:scale-110 ${preset ? 'border-transparent' : 'border-fg'}`}
            >
              <input
                type="color"
                value={color}
                onChange={(e) => set({ cursorColor: e.target.value })}
                className="absolute inset-0 h-full w-full opacity-0"
              />
            </label>
          </div>
          <div className="flex gap-1 self-start rounded-full border border-line-soft bg-ink/60 p-1">
            {CURSOR_SIZES.map((o) => (
              <button
                key={o.id}
                onClick={() => set({ cursorSize: o.id })}
                className={`rounded-full px-3 py-1 font-ui text-xs font-semibold ${size === o.id ? 'bg-gold text-ink' : 'text-muted hover:text-fg'}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

const STYLE_ICON: Record<MusicStyle, string> = { lofi: '☕', epica: '⚔️', synthwave: '🌆' }

/** Ajustes del launcher (sonido, música, avisos, selección). */
export function SettingsModal({ onClose }: { onClose: () => void }): React.JSX.Element {
  const s = useSettings()
  const [listening, setListening] = useState<MusicStyle | null>(null)
  const [update, setUpdate] = useState<UpdateStatus | null>(null)

  useEffect(() => {
    void window.downq.update.status().then(setUpdate)
    // Al cerrar, se deja de escuchar la prueba y vuelve la música que tocaba.
    return () => previewMusic(null)
  }, [])

  const listen = (style: MusicStyle): void => {
    const next = listening === style ? null : style
    setListening(next)
    previewMusic(next)
  }

  return (
    <Modal onClose={onClose} className="flex max-h-[86vh] w-[620px] flex-col">
      <div className="flex items-center justify-between border-b border-line-soft px-6 py-4">
        <div>
          <div className="ui-label text-arc">DownQ Client</div>
          <h2 className="font-display text-2xl font-bold text-gold-gradient">Ajustes</h2>
        </div>
        <button
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-white/5 hover:text-fg"
          title="Cerrar"
        >
          ✕
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-5">
        <Section title="Pantalla">
          <WindowSizePicker />
          <Toggle
            label="Animaciones"
            hint="Desactívalas para que todo aparezca al instante y quieto: sin partículas, transiciones ni efectos al fijar o banear."
            on={s.animations}
            onChange={(v) => s.set({ animations: v })}
          />
          <Toggle
            label="Cursor propio"
            hint="Usa el cursor de DownQ en vez del de Windows. Elige su estilo, color y tamaño."
            on={s.cursorCustom}
            onChange={(v) => s.set({ cursorCustom: v })}
          />
          {s.cursorCustom && <CursorPicker />}
        </Section>

        <Section title="Música">
          <Toggle
            label="Música en la cola y la selección"
            hint="Cambia con los baneos y se acelera en los últimos 30 segundos."
            on={s.musicOn}
            onChange={(v) => s.set({ musicOn: v })}
          />
          <Slider
            label="Volumen"
            value={s.musicVolume}
            disabled={!s.musicOn}
            onChange={(v) => s.set({ musicVolume: v })}
          />
          <div className="grid grid-cols-3 gap-3">
            {(Object.keys(STYLES) as MusicStyle[]).map((id) => {
              const st = STYLES[id]
              const chosen = s.musicStyle === id
              return (
                <div
                  key={id}
                  role="button"
                  tabIndex={0}
                  onClick={() => s.set({ musicStyle: id })}
                  className={`relative flex cursor-pointer flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors ${chosen ? 'border-gold bg-gold/10' : 'border-line-soft hover:border-gold/50'}`}
                >
                  <span className="text-2xl">{STYLE_ICON[id]}</span>
                  <span
                    className={`font-display text-base font-bold ${chosen ? 'text-gold-hi' : 'text-fg'}`}
                  >
                    {st.label}
                  </span>
                  <span className="font-ui text-[11px] leading-snug text-muted">
                    {st.description}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      listen(id)
                    }}
                    className={`mt-1 rounded-full border px-2 py-1 font-ui text-[10px] font-bold uppercase tracking-wider ${listening === id ? 'border-loss text-loss' : 'border-arc/50 text-arc hover:bg-arc/10'}`}
                  >
                    {listening === id ? '■ Parar' : '▶ Escuchar'}
                  </button>
                  {chosen && (
                    <span className="absolute right-2 top-2 rounded-full bg-gold px-1.5 font-ui text-[9px] font-bold uppercase text-ink">
                      Elegida
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </Section>

        <Section title="Tu música">
          <p className="font-ui text-xs leading-relaxed text-muted">
            Vincula tu música para ver arriba lo que suena, controlarlo (pausa, siguiente, anterior)
            sin salir del cliente y sacarlo en el widget de música de OBS. No hace falta iniciar
            sesión ni Premium: usa el control multimedia del sistema, el de las teclas ▶/⏭ del
            teclado. «Cualquier reproductor» detecta lo que suene en cualquier app (clientes
            alternativos de Spotify, el navegador, VLC…).
          </p>
          <div className="grid grid-cols-2 gap-3">
            {([null, 'any', 'spotify', 'ytmusic'] as (MusicLink | null)[]).map((id) => {
              const chosen = s.musicLink === id
              return (
                <button
                  key={id ?? 'none'}
                  onClick={() => s.set({ musicLink: id })}
                  className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition-colors ${chosen ? 'border-gold bg-gold/10' : 'border-line-soft hover:border-gold/50'}`}
                >
                  {id ? (
                    <ServiceLogo service={id} className="h-6 w-6 shrink-0" />
                  ) : (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line text-xs text-muted">
                      ✕
                    </span>
                  )}
                  <span className="min-w-0">
                    <span
                      className={`block font-ui text-sm font-semibold ${chosen ? 'text-gold-hi' : 'text-fg'}`}
                    >
                      {id ? MUSIC_SERVICES[id].name : 'Ninguno'}
                    </span>
                    <span className="block font-ui text-[10px] text-muted">
                      {chosen
                        ? id
                          ? 'Vinculado'
                          : 'Sin vincular'
                        : id
                          ? 'Vincular'
                          : 'Desvincular'}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
          <Toggle
            label="Callar la música del cliente mientras suena la tuya"
            on={s.pauseOwnMusic}
            onChange={(v) => s.set({ pauseOwnMusic: v })}
          />
        </Section>

        <Section title="Efectos de sonido">
          <Toggle
            label="Sonidos de la interfaz"
            hint="Clics, partida encontrada, fijar campeón, avisos…"
            on={s.sfxOn}
            onChange={(v) => s.set({ sfxOn: v })}
          />
          <Slider
            label="Volumen"
            value={s.sfxVolume}
            disabled={!s.sfxOn}
            onChange={(v) => s.set({ sfxVolume: v })}
            onRelease={() => sfx.confirm()}
          />
        </Section>

        <Section title="Avisos">
          <Toggle
            label="Traer la ventana al frente"
            hint="Al encontrar partida y cuando te toca banear o elegir."
            on={s.attention}
            onChange={(v) => s.set({ attention: v })}
          />
          <Toggle
            label="Animación «TU TURNO»"
            on={s.turnBanner}
            onChange={(v) => s.set({ turnBanner: v })}
          />
          <Toggle
            label="Alarma de 10 segundos"
            hint="Si te toca elegir y quedan 10 s sin haber fijado."
            on={s.hurryAlarm}
            onChange={(v) => s.set({ hurryAlarm: v })}
          />
        </Section>

        <Section title="Selección de campeones">
          <Toggle
            label="Importar la build más popular al fijar"
            hint="Runas y hechizos de OP.GG automáticamente."
            on={s.autoImport}
            onChange={(v) => s.set({ autoImport: v })}
          />
          <Choice
            label="Destello al importar hechizos"
            value={s.flashKey}
            options={[
              { id: 'auto', label: 'Donde lo lleve' },
              { id: 'D', label: 'En la D' },
              { id: 'F', label: 'En la F' }
            ]}
            onChange={(v) => s.set({ flashKey: v })}
          />
        </Section>

        <Section title="Rendimiento">
          <Toggle
            label="Descargar los modelos 3D por adelantado"
            hint="Los de todos los campeones (≈1,4 GB, una sola vez), para que la animación de baneo salga al instante. Se para mientras juegas."
            on={s.preloadModels}
            onChange={(v) => s.set({ preloadModels: v })}
          />
          <PreloadProgress />
        </Section>

        <Section title="Overlay en partida">
          <Toggle
            label="Mostrar overlay durante la partida"
            hint="Ponlo con el juego en «Sin bordes» o «Ventana»: en pantalla completa no se ve. Ctrl+Mayús+O lo oculta o lo muestra."
            on={s.overlayOn}
            onChange={(v) => s.set({ overlayOn: v })}
          />
          <Slider
            label="Opacidad"
            value={s.overlayOpacity}
            min={0.3}
            disabled={!s.overlayOn}
            onChange={(v) => s.set({ overlayOpacity: v })}
          />
          <Slider
            label="Tamaño"
            value={s.overlayScale}
            min={0.6}
            max={1.6}
            disabled={!s.overlayOn}
            onChange={(v) => s.set({ overlayScale: v })}
          />
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            {OVERLAY_WIDGETS.map((w) => (
              <Toggle
                key={w.id}
                label={w.label}
                hint={w.hint}
                on={s.overlayWidgets[w.id].on}
                onChange={(v) => setWidget(w.id, { on: v })}
              />
            ))}
          </div>
          {s.overlayWidgets.twitch.on && (
            <label className="flex items-center justify-between gap-4">
              <span>
                <span className="block font-ui text-sm text-fg">Canal de Twitch</span>
                <span
                  className={`block font-ui text-xs ${s.twitchChannel && !cleanChannel(s.twitchChannel) ? 'text-loss' : 'text-muted'}`}
                >
                  {s.twitchChannel && !cleanChannel(s.twitchChannel)
                    ? 'Eso no parece un canal: pon el nombre o el enlace.'
                    : 'Vacío: el que tengas en la web del torneo. No hace falta iniciar sesión.'}
                </span>
              </span>
              <input
                value={s.twitchChannel}
                onChange={(e) => s.set({ twitchChannel: e.target.value })}
                placeholder="tu_canal"
                spellCheck={false}
                maxLength={80}
                className="w-48 shrink-0 rounded-full border border-line bg-ink/70 px-3 py-1.5 font-ui text-xs focus:border-gold/70 focus:outline-none"
              />
            </label>
          )}
          <button
            onClick={() => window.downq.overlay.edit(true)}
            className="self-start rounded-full border border-gold/60 px-4 py-2 font-ui text-xs font-bold uppercase tracking-wider text-gold-hi hover:bg-gold/10"
          >
            ✥ Personalizar posiciones
          </button>
          <p className="font-ui text-[11px] leading-relaxed text-muted">
            🛡 Compatible con Vanguard: es una ventana aparte por encima del juego. No se mete en el
            proceso del juego ni lee su memoria; solo usa los datos oficiales que Riot ofrece a las
            apps (los mismos que usan Porofessor, Blitz u OP.GG) y no muestra nada que no puedas ver
            ya en la partida.
          </p>
        </Section>

        <div className="flex items-center justify-between pb-1 font-ui text-xs text-muted">
          <span>
            Versión {update?.current ?? '—'}
            {update?.state === 'downloading' && ` · descargando la ${update.version}`}
            {update?.state === 'ready' && ` · la ${update.version} se instalará al reiniciar`}
          </span>
          <button
            onClick={() => s.reset()}
            className="rounded-full border border-line px-3 py-1 hover:border-gold/60 hover:text-gold-hi"
          >
            Restablecer ajustes
          </button>
        </div>
      </div>
    </Modal>
  )
}
