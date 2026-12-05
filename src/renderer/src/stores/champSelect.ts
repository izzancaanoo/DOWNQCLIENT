import { create } from 'zustand'
import type { CarouselSkin, ChampSelectSession, RunePage } from '@shared/types'
import { lcu, lcuGet, onLcuEvent } from '@renderer/lib/lcu'
import { localPlayer } from '@renderer/lib/champSelect'

const SESSION = '/lol-champ-select/v1/session'

interface ChampSelectStore {
  session: ChampSelectSession | null
  /** Date.now() local al recibir la sesión, para calcular el temporizador. */
  receivedAt: number
  pickable: Set<number>
  bannable: Set<number>
  skins: CarouselSkin[]
  runePages: RunePage[]
  start(): () => void
  refreshSkins(): Promise<void>
  refreshRunes(): Promise<void>
}

/** Aspecto tal y como lo manda la LCU: el cliente real usa `childSkins` y `ownership`. */
type RawSkin = Partial<CarouselSkin> & {
  childSkins?: RawSkin[]
  ownership?: { owned?: boolean }
  chromaPreviewPath?: string | null
  colors?: string[]
}

const owned = (s: RawSkin): boolean => Boolean(s.unlocked ?? s.ownership?.owned)

/** Pasa la lista de la LCU (real o demo) a un formato seguro para la interfaz. */
export function normalizeSkins(raw: unknown): CarouselSkin[] {
  if (!Array.isArray(raw)) return []
  return (raw as RawSkin[])
    .filter((s) => s && typeof s.id === 'number' && !s.disabled)
    .map((s) => ({
      id: s.id!,
      championId: s.championId ?? Math.floor(s.id! / 1000),
      name: s.name ?? '',
      unlocked: owned(s),
      splashPath: s.splashPath || undefined,
      chromas: (Array.isArray(s.chromas)
        ? s.chromas
        : Array.isArray(s.childSkins)
          ? s.childSkins
          : []
      )
        .filter((c) => c && typeof c.id === 'number' && !(c as RawSkin).disabled)
        .map((c) => ({
          id: c.id!,
          name: c.name ?? '',
          chromaPreviewPath: c.chromaPreviewPath ?? null,
          unlocked: owned(c as RawSkin),
          colors: Array.isArray(c.colors) ? c.colors : undefined
        }))
    }))
}

export const useChampSelect = create<ChampSelectStore>((set, get) => {
  let lastSkinKey = ''
  let availabilityTimer: ReturnType<typeof setTimeout> | null = null

  const refreshAvailability = (): void => {
    if (availabilityTimer) clearTimeout(availabilityTimer)
    availabilityTimer = setTimeout(async () => {
      const [pick, ban] = await Promise.allSettled([
        lcuGet<number[]>('/lol-champ-select/v1/pickable-champion-ids'),
        lcuGet<number[]>('/lol-champ-select/v1/bannable-champion-ids')
      ])
      set({
        pickable: new Set(pick.status === 'fulfilled' ? pick.value : []),
        bannable: new Set(ban.status === 'fulfilled' ? ban.value : [])
      })
    }, 150)
  }

  const applySession = (session: ChampSelectSession | null): void => {
    set({ session, receivedAt: Date.now() })
    if (!session) return
    refreshAvailability()
    // El carrusel depende del campeón y de si ya está fijado (la previsualización no cuenta).
    const me = localPlayer(session)
    const locked = session.actions
      .flat()
      .some((a) => a.actorCellId === session.localPlayerCellId && a.type === 'pick' && a.completed)
    const key = `${me?.championId ?? 0}:${locked}`
    if (key !== lastSkinKey) {
      lastSkinKey = key
      void get().refreshSkins()
    }
  }

  return {
    session: null,
    receivedAt: 0,
    pickable: new Set(),
    bannable: new Set(),
    skins: [],
    runePages: [],

    /** Empieza a seguir la sesión. Devuelve la función para dejar de hacerlo. */
    start() {
      lastSkinKey = ''
      const offs = [
        onLcuEvent<ChampSelectSession>(SESSION, (e) => {
          if (e.uri !== SESSION) return
          applySession(e.eventType === 'Delete' ? null : e.data)
        }),
        onLcuEvent('/lol-champ-select/v1/pickable-champion-ids', refreshAvailability),
        onLcuEvent('/lol-champ-select/v1/skin-carousel-skins', () => void get().refreshSkins()),
        onLcuEvent('/lol-perks/v1/pages', () => void get().refreshRunes()),
        onLcuEvent('/lol-perks/v1/currentpage', () => void get().refreshRunes())
      ]
      void lcuGet<ChampSelectSession>(SESSION)
        .then(applySession)
        .catch(() => applySession(null))
      void get().refreshRunes()
      // Red de seguridad: si se pierde algún evento, la sesión se vuelve a pedir cada 2 s.
      const poll = setInterval(() => {
        if (Date.now() - get().receivedAt < 2000) return
        void lcuGet<ChampSelectSession>(SESSION)
          .then(applySession)
          .catch(() => {})
      }, 1000)
      return () => {
        clearInterval(poll)
        offs.forEach((off) => off())
      }
    },

    async refreshSkins() {
      try {
        set({ skins: normalizeSkins(await lcuGet('/lol-champ-select/v1/skin-carousel-skins')) })
      } catch {
        set({ skins: [] })
      }
    },

    async refreshRunes() {
      try {
        set({ runePages: await lcuGet<RunePage[]>('/lol-perks/v1/pages') })
      } catch {
        /* sin runas disponibles */
      }
    }
  }
})

export const updateMySelection = (patch: {
  spell1Id?: number
  spell2Id?: number
  selectedSkinId?: number
}): Promise<unknown> => lcu('PATCH', '/lol-champ-select/v1/session/my-selection', patch)
