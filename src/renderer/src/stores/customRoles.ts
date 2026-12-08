import { create } from 'zustand'
import type { CustomRole } from '@shared/lobbyRoles'

/**
 * Roles elegidos en la sala personalizada (por summonerId). Se conservan durante la
 * selección de campeones, donde el cliente no asigna posiciones en personalizadas.
 */
interface CustomRolesStore {
  roles: Record<number, CustomRole>
  set(summonerId: number, role: CustomRole): void
  clear(): void
}

export const useCustomRoles = create<CustomRolesStore>((set) => ({
  roles: {},
  set: (summonerId, role) => set((s) => ({ roles: { ...s.roles, [summonerId]: role } })),
  clear: () => set({ roles: {} })
}))
