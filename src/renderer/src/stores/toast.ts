import { create } from 'zustand'

export type ToastKind = 'info' | 'success' | 'error'

export interface Toast {
  id: number
  kind: ToastKind
  text: string
  onClick?: () => void
}

interface ToastStore {
  toasts: Toast[]
  push(text: string, kind?: ToastKind, onClick?: () => void): void
  dismiss(id: number): void
}

let seq = 0

export const useToasts = create<ToastStore>((set, get) => ({
  toasts: [],
  push(text, kind = 'info', onClick) {
    const id = ++seq
    set({ toasts: [...get().toasts.slice(-3), { id, kind, text, onClick }] })
    setTimeout(() => get().dismiss(id), 4200)
  },
  dismiss(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) })
  }
}))

export const toast = (text: string, kind?: ToastKind): void => useToasts.getState().push(text, kind)
export const toastError = (err: unknown): void =>
  toast(err instanceof Error ? err.message : String(err), 'error')
