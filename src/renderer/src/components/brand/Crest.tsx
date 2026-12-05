import { useId } from 'react'

interface CrestProps {
  size?: number
  className?: string
  /** sin corona ni laureles, para tamaños pequeños */
  compact?: boolean
}

/** Hojas de laurel a lo largo de un arco, a un lado del escudo. */
function Laurel({ side, fill }: { side: 1 | -1; fill: string }): React.JSX.Element {
  const leaves = Array.from({ length: 8 }, (_, i) => {
    const t = i / 7
    // Arco desde abajo (110°) hasta arriba a la izquierda (220°); el lado derecho se refleja.
    const deg = 110 + t * 110
    const phi = (deg * Math.PI) / 180
    const x0 = 100 + 90 * Math.cos(phi)
    const y = 124 + 90 * Math.sin(phi) * 0.95
    const x = side === -1 ? x0 : 200 - x0
    const rot = (deg - 35) * (side === -1 ? 1 : -1)
    const scale = 1 - t * 0.35
    return (
      <ellipse
        key={i}
        cx={x}
        cy={y}
        rx={6.5 * scale}
        ry={14 * scale}
        transform={`rotate(${rot} ${x} ${y})`}
        fill={fill}
        opacity={0.95 - t * 0.25}
      />
    )
  })
  return <g>{leaves}</g>
}

/** Escudo DownQ: corona, laureles, escudo dorado y núcleo hextech con chevrons hacia abajo. */
export function Crest({ size = 120, className, compact = false }: CrestProps): React.JSX.Element {
  const id = useId().replace(/:/g, '')
  const gold = `url(#g-${id})`
  return (
    <svg
      viewBox={compact ? '30 20 140 190' : '0 0 200 220'}
      width={size}
      height={size * (compact ? 190 / 140 : 1.1)}
      className={className}
      aria-label="DownQ"
      role="img"
    >
      <defs>
        <linearGradient id={`g-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe2a3" />
          <stop offset="0.5" stopColor="#e2b65c" />
          <stop offset="1" stopColor="#8a6a2c" />
        </linearGradient>
        <linearGradient id={`s-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a2440" />
          <stop offset="1" stopColor="#070a12" />
        </linearGradient>
        <radialGradient id={`a-${id}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#5fd4e6" stopOpacity="0.55" />
          <stop offset="1" stopColor="#5fd4e6" stopOpacity="0" />
        </radialGradient>
      </defs>

      {!compact && (
        <>
          <Laurel side={1} fill={gold} />
          <Laurel side={-1} fill={gold} />
          {/* Corona */}
          <path d="M70 40 L64 14 L84 27 L100 6 L116 27 L136 14 L130 40 Z" fill={gold} />
          <circle cx="100" cy="8" r="3.5" fill="#ffe2a3" />
          <circle cx="64" cy="14" r="3" fill="#ffe2a3" />
          <circle cx="136" cy="14" r="3" fill="#ffe2a3" />
          <rect x="68" y="38" width="64" height="6" rx="2" fill={gold} />
        </>
      )}

      {/* Escudo */}
      <path
        d="M100 48 L158 64 L158 116 C158 156 132 184 100 202 C68 184 42 156 42 116 L42 64 Z"
        fill={gold}
      />
      <path
        d="M100 57 L150 71 L150 116 C150 151 128 175 100 191 C72 175 50 151 50 116 L50 71 Z"
        fill={`url(#s-${id})`}
      />

      {/* Núcleo hextech */}
      <circle cx="100" cy="122" r="40" fill={`url(#a-${id})`} />
      <path
        d="M100 88 L129 105 L129 139 L100 156 L71 139 L71 105 Z"
        fill="none"
        stroke="#5fd4e6"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M84 106 L100 121 L116 106 M84 123 L100 138 L116 123"
        fill="none"
        stroke={gold}
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
