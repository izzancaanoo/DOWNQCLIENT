export const STATUS_COLOR: Record<string, string> = {
  chat: 'var(--color-win)',
  away: '#f5b942',
  dnd: 'var(--color-arc)',
  mobile: '#7b8aa6',
  offline: '#4a5468'
}

export type RoleKey = 'top' | 'jungle' | 'middle' | 'bottom' | 'utility' | 'fill' | 'unselected'

export const ROLE_LABEL: Record<RoleKey, string> = {
  top: 'Top',
  jungle: 'Jungla',
  middle: 'Mid',
  bottom: 'ADC',
  utility: 'Support',
  fill: 'Cualquiera',
  unselected: 'Sin elegir'
}

/** Normaliza 'TOP', 'MIDDLE', 'UTILITY', 'FILL', 'UNSELECTED', 'top'… */
export function roleKey(value?: string | null): RoleKey {
  const v = (value ?? '').toLowerCase()
  if (v === 'mid') return 'middle'
  if (v === 'support') return 'utility'
  if (v === 'adc' || v === 'bot') return 'bottom'
  if (['top', 'jungle', 'middle', 'bottom', 'utility', 'fill'].includes(v)) return v as RoleKey
  return 'unselected'
}

export const TIER_COLORS: Record<string, [string, string]> = {
  IRON: ['#9a8a82', '#4a3f3b'],
  BRONZE: ['#d89a72', '#6e3f27'],
  SILVER: ['#d6e2ea', '#6c7f8c'],
  GOLD: ['#ffe2a3', '#8a6a2c'],
  PLATINUM: ['#9df0e2', '#22766d'],
  EMERALD: ['#7ff0b0', '#16774a'],
  DIAMOND: ['#b9c8ff', '#3b4fb8'],
  MASTER: ['#e7a6ff', '#6d2a91'],
  GRANDMASTER: ['#ff9aa4', '#8d1e2a'],
  CHALLENGER: ['#fff2c2', '#2f8fa1'],
  UNRANKED: ['#8b95a9', '#2a3246']
}

export const TIER_LABEL: Record<string, string> = {
  IRON: 'Hierro',
  BRONZE: 'Bronce',
  SILVER: 'Plata',
  GOLD: 'Oro',
  PLATINUM: 'Platino',
  EMERALD: 'Esmeralda',
  DIAMOND: 'Diamante',
  MASTER: 'Maestro',
  GRANDMASTER: 'Gran Maestro',
  CHALLENGER: 'Aspirante',
  UNRANKED: 'Sin clasificar'
}
