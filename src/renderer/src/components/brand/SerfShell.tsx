import { useId } from 'react'

/** Concha SERF SHELL (el mismo dibujo que la web del torneo). */
export function SerfShell({
  size = 64,
  className,
  dim = false
}: {
  size?: number
  className?: string
  /** concha gastada (gris) */
  dim?: boolean
}): React.JSX.Element {
  const id = useId().replace(/:/g, '')
  const b = `b-${id}`
  const g = `g-${id}`
  return (
    <svg
      viewBox="-12 -7 224 224"
      width={size}
      height={size}
      className={className}
      style={dim ? { filter: 'grayscale(1) brightness(0.45)' } : undefined}
      aria-hidden
    >
      <defs>
        <radialGradient id={b} cx=".5" cy="1" r="1.05">
          <stop offset="0" stopColor="#e9fdff" />
          <stop offset=".3" stopColor="#5fd4e6" />
          <stop offset=".7" stopColor="#1c6f9c" />
          <stop offset="1" stopColor="#12315c" />
        </radialGradient>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff3cf" />
          <stop offset=".4" stopColor="#e2b65c" />
          <stop offset=".7" stopColor="#9a7230" />
          <stop offset="1" stopColor="#f6d88e" />
        </linearGradient>
      </defs>
      <path
        d="M88 152 L52 166 Q50 182 66 183 H134 Q150 182 148 166 L112 152 Z"
        fill={`url(#${g})`}
        stroke="#5a4317"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M87 166 L5.1 119.6 A21.3 21.3 0 0 1 14.9 82.9 A22.8 22.8 0 0 1 40.4 51.1 A23.8 23.8 0 0 1 78.5 32.5 A24.1 24.1 0 0 1 121.5 32.5 A23.8 23.8 0 0 1 159.6 51.1 A22.8 22.8 0 0 1 185.1 82.9 A21.3 21.3 0 0 1 194.9 119.6 L113 166 Z"
        fill={`url(#${b})`}
        stroke={`url(#${g})`}
        strokeWidth="7"
        strokeLinejoin="round"
      />
      <g fill="none" stroke="#fff3cf" strokeOpacity=".6" strokeWidth="3" strokeLinecap="round">
        <path d="M100 158 L14.9 82.9" />
        <path d="M100 158 L40.4 51.1" />
        <path d="M100 158 L78.5 32.5" />
        <path d="M100 158 L121.5 32.5" />
        <path d="M100 158 L159.6 51.1" />
        <path d="M100 158 L185.1 82.9" />
      </g>
      <path
        d="M100 112 L121 124 V148 L100 160 L79 148 V124 Z"
        fill="#0c1220"
        stroke={`url(#${g})`}
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path d="M100 122 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4 Z" fill="#ffe2a3" />
    </svg>
  )
}
