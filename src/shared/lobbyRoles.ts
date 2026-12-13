/**
 * Roles en partidas personalizadas. El cliente de LoL no tiene selector de posición en las
 * personalizadas, así que cada cliente DownQ anuncia el suyo con un mensaje en el chat de la
 * sala («[DownQ] rol: jungle») y los demás lo leen. Quien use el cliente normal solo ve el
 * mensaje.
 */
export const CUSTOM_ROLES = ['top', 'jungle', 'middle', 'bottom', 'utility'] as const
export type CustomRole = (typeof CUSTOM_ROLES)[number]

const TAG = '[DownQ] rol:'

export function roleMessage(role: CustomRole): string {
  return `${TAG} ${role}`
}

/** El rol anunciado en un mensaje, o null si no es un anuncio de rol. */
export function parseRoleMessage(body: string | undefined | null): CustomRole | null {
  if (typeof body !== 'string') return null
  const t = body.trim()
  if (!t.startsWith(TAG)) return null
  const r = t.slice(TAG.length).trim().toLowerCase()
  return (CUSTOM_ROLES as readonly string[]).includes(r) ? (r as CustomRole) : null
}
