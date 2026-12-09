import { create } from 'zustand'
import type { PreloadState } from '@shared/api'
import { useSettings } from './settings'

/** Progreso de la descarga de modelos 3D por adelantado (primera instalación). */
interface PreloadStore {
  state: PreloadState | null
  init(): void
}

let initialised = false

export const usePreload = create<PreloadStore>((set) => ({
  state: null,
  init() {
    const api = window.downq?.models
    if (initialised || !api) return
    initialised = true
    void api.preloadState().then((s) => set({ state: s }))
    api.onPreload((s) => set({ state: s }))
    // Unos segundos después de abrir, para no competir con la carga inicial del cliente.
    setTimeout(() => api.preload(useSettings.getState().preloadModels), 8000)
    useSettings.subscribe((s, prev) => {
      if (s.preloadModels !== prev.preloadModels) api.preload(s.preloadModels)
    })
  }
}))
