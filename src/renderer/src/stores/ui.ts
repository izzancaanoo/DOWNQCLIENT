import { useEffect } from 'react'
import { create } from 'zustand'

export type Route = 'home' | 'ddq' | 'play' | 'friends' | 'history' | 'profile' | 'serf' | 'remote'
export type Tint = 'gold' | 'arc' | 'loss' | 'win'

interface Backdrop {
  image?: string
  opacity?: number
  tint?: Tint
}

interface UiStore {
  route: Route
  /** conversación a abrir al ir a Amigos */
  chatWith: string | null
  backdrop: Backdrop
  go(route: Route): void
  openChat(friendId: string): void
  setBackdrop(b: Backdrop): void
}

export const useUi = create<UiStore>((set) => ({
  route: 'home',
  chatWith: null,
  backdrop: {},
  go: (route) => set({ route }),
  openChat: (friendId) => set({ route: 'friends', chatWith: friendId }),
  setBackdrop: (backdrop) => set({ backdrop })
}))

/** Fija el fondo animado de la app mientras la pantalla está montada. */
export function useBackdrop(image?: string, opacity = 0.3, tint: Tint = 'gold'): void {
  const setBackdrop = useUi((s) => s.setBackdrop)
  useEffect(() => {
    setBackdrop({ image, opacity, tint })
  }, [image, opacity, tint, setBackdrop])
}
