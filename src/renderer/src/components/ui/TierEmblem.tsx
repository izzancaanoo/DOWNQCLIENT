import { useId } from 'react'
import { motion } from 'framer-motion'
import { TIER_COLORS } from './constants'

const ORDER = [
  'IRON',
  'BRONZE',
  'SILVER',
  'GOLD',
  'PLATINUM',
  'EMERALD',
  'DIAMOND',
  'MASTER',
  'GRANDMASTER',
  'CHALLENGER'
]

/**
 * Emblema de rango propio: escudo facetado con alas que crecen con el rango y
 * un núcleo que brilla. No usa los emblemas oficiales.
 */
export function TierEmblem({
  tier,
  size = 96,
  animated = true
}: {
  tier?: string
  size?: number
  animated?: boolean
}): React.JSX.Element {
  const t = tier && TIER_COLORS[tier] ? tier : 'UNRANKED'
  const [hi, lo] = TIER_COLORS[t]
  const rank = Math.max(0, ORDER.indexOf(t))
  const id = useId().replace(/:/g, '')
  const wings = Math.min(4, Math.floor(rank / 2) + (rank > 0 ? 1 : 0))
  return (
    <motion.svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      initial={animated ? { scale: 0.6, opacity: 0, rotate: -8 } : false}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 200, damping: 16 }}
      style={{ filter: `drop-shadow(0 0 ${8 + rank}px ${hi}55)` }}
    >
      <defs>
        <linearGradient id={`t-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={hi} />
          <stop offset="1" stopColor={lo} />
        </linearGradient>
        <radialGradient id={`c-${id}`}>
          <stop offset="0" stopColor="#fff" stopOpacity=".95" />
          <stop offset=".4" stopColor={hi} stopOpacity=".8" />
          <stop offset="1" stopColor={hi} stopOpacity="0" />
        </radialGradient>
      </defs>
      {Array.from({ length: wings }, (_, i) => {
        const s = 1 - i * 0.16
        const y = 52 - i * 9
        return (
          <g key={i} opacity={0.9 - i * 0.15}>
            <path
              d={`M44 ${y} L${16 - i * 4} ${y - 14 * s} L${26 - i * 2} ${y + 16 * s} Z`}
              fill={`url(#t-${id})`}
            />
            <path
              d={`M76 ${y} L${104 + i * 4} ${y - 14 * s} L${94 + i * 2} ${y + 16 * s} Z`}
              fill={`url(#t-${id})`}
            />
          </g>
        )
      })}
      <path
        d="M60 14 L90 28 L90 64 C90 86 76 100 60 108 C44 100 30 86 30 64 L30 28 Z"
        fill={`url(#t-${id})`}
      />
      <path
        d="M60 22 L83 33 L83 64 C83 81 72 93 60 99 C48 93 37 81 37 64 L37 33 Z"
        fill="#0b1020"
        opacity=".82"
      />
      <path d="M60 22 L83 33 L60 44 L37 33 Z" fill={hi} opacity=".18" />
      <motion.circle
        cx="60"
        cy="60"
        r="15"
        fill={`url(#c-${id})`}
        animate={animated ? { opacity: [0.65, 1, 0.65], scale: [0.92, 1.06, 0.92] } : {}}
        transition={{ duration: 2.6, repeat: Infinity }}
        style={{ transformOrigin: '60px 60px' }}
      />
      <path d="M60 47 L71 60 L60 73 L49 60 Z" fill={hi} />
      {rank >= 7 && <path d="M46 14 L52 2 L60 10 L68 2 L74 14 Z" fill={`url(#t-${id})`} />}
    </motion.svg>
  )
}
