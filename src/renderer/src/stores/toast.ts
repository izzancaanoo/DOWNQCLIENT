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
/** Mensajes internos del cliente de LoL que no aportan nada al jugador. */
const NOISE =
  /permission|not (the )?(party )?leader|joined_room|left_room|(join|left|leave)[ _-]?(group|room)/i

export const toastError = (err: unknown): void => {
  const text = err instanceof Error ? err.message : String(err)
  const status = (err as { status?: number })?.status
  if (status === 403 || NOISE.test(text)) {
    // No se enseña, pero queda en el registro por si hace falta.
    window.downq?.win.log('aviso oculto', status ?? '', text)
    return
  }
  toast(text, 'error')
}
