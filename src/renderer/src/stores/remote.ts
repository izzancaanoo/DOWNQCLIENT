import { create } from 'zustand'
import type { RemoteInfo } from '@shared/types'
import { api } from '@renderer/lib/lcu'

interface RemoteStore {
  info: RemoteInfo | null
  init(): void
}

let initialised = false

export const useRemote = create<RemoteStore>((set) => ({
  info: null,
  init() {
    if (initialised) return
    initialised = true
    void api.remote.info().then((info) => set({ info }))
    api.remote.onInfo((info) => set({ info }))
  }
}))
