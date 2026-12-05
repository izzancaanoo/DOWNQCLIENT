import { ROLE_LABEL, roleKey, type RoleKey } from './constants'

/** Icono propio de posición (top, jungla, mid, adc, support, cualquiera). */
export function RoleIcon({
  role,
  className = 'h-5 w-5'
}: {
  role: RoleKey | string
  className?: string
}): React.JSX.Element {
  const r = roleKey(role)
  const dim = 'currentColor'
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-label={ROLE_LABEL[r]}>
      {r === 'top' && (
        <>
          <path d="M3 3h13l-4 4H7v5l-4 4z" fill={dim} />
          <rect x="10" y="10" width="4" height="4" fill={dim} opacity=".5" />
          <path d="M21 8v13H8l4-4h5v-5z" fill={dim} opacity=".3" />
        </>
      )}
      {r === 'bottom' && (
        <>
          <path d="M21 21H8l4-4h5v-5l4-4z" fill={dim} />
          <rect x="10" y="10" width="4" height="4" fill={dim} opacity=".5" />
          <path d="M3 16V3h13l-4 4H7v5z" fill={dim} opacity=".3" />
        </>
      )}
      {r === 'middle' && (
        <>
          <path d="M17 3h4v4L7 21H3v-4z" fill={dim} />
          <path d="M3 3h9l-3 3H6v3l-3 3zM21 21h-9l3-3h3v-3l3-3z" fill={dim} opacity=".3" />
        </>
      )}
      {r === 'jungle' && (
        <path
          d="M5 2c3 3 4 6 4 10 1-2 2-3 3-3s2 1 3 3c0-4 1-7 4-10-1 4-1 8-3 11-1 2-1 5-1 9h-6c0-4 0-7-1-9C6 10 6 6 5 2z"
          fill={dim}
        />
      )}
      {r === 'utility' && (
        <>
          <path d="M9 4h6l-1 3h-4z" fill={dim} />
          <path d="M12 8l3 4-1 9h-4l-1-9z" fill={dim} />
          <path d="M2 7h6l2 3-3 3-5-3zM22 7h-6l-2 3 3 3 5-3z" fill={dim} opacity=".55" />
        </>
      )}
      {r === 'fill' && (
        <>
          <rect x="3" y="3" width="7.5" height="7.5" rx="1" fill={dim} />
          <rect x="13.5" y="3" width="7.5" height="7.5" rx="1" fill={dim} opacity=".55" />
          <rect x="3" y="13.5" width="7.5" height="7.5" rx="1" fill={dim} opacity=".55" />
          <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1" fill={dim} />
        </>
      )}
      {r === 'unselected' && (
        <circle cx="12" cy="12" r="7" stroke={dim} strokeWidth="2" strokeDasharray="3 3" />
      )}
    </svg>
  )
}
