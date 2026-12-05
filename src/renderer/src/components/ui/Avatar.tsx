import { motion } from 'framer-motion'
import { STATUS_COLOR } from './constants'
import { profileIcon } from '@renderer/lib/lcu'

interface Props {
  icon: number
  size?: number
  level?: number
  /** 0-100: progreso de nivel, dibujado como anillo */
  progress?: number
  status?: string
  className?: string
}

/** Icono de invocador con anillo dorado, nivel y estado. */
export function Avatar({
  icon,
  size = 48,
  level,
  progress,
  status,
  className = ''
}: Props): React.JSX.Element {
  const R = 46
  const C = 2 * Math.PI * R
  return (
    <div className={`relative shrink-0 ${className}`} style={{ width: size, height: size }}>
      {progress !== undefined ? (
        <svg viewBox="0 0 100 100" className="absolute -inset-[8%] h-[116%] w-[116%] -rotate-90">
          <circle
            cx="50"
            cy="50"
            r={R}
            fill="none"
            stroke="rgb(255 255 255 / 0.08)"
            strokeWidth="3"
          />
          <motion.circle
            cx="50"
            cy="50"
            r={R}
            fill="none"
            stroke="url(#dq-avatar-ring)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={C}
            initial={{ strokeDashoffset: C }}
            animate={{ strokeDashoffset: C * (1 - progress / 100) }}
            transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
          />
          <defs>
            <linearGradient id="dq-avatar-ring">
              <stop offset="0" stopColor="#ffe2a3" />
              <stop offset="1" stopColor="#5fd4e6" />
            </linearGradient>
          </defs>
        </svg>
      ) : (
        <div className="absolute -inset-[3px] rounded-full bg-[conic-gradient(from_200deg,#ffe2a3,#8a6a2c,#e2b65c,#ffe2a3)]" />
      )}
      <img
        src={profileIcon(icon)}
        alt=""
        className="relative h-full w-full rounded-full border-2 border-ink object-cover"
        draggable={false}
      />
      {level !== undefined && (
        <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full border border-gold/60 bg-ink px-1.5 font-ui text-[10px] font-bold leading-4 text-gold-hi">
          {level}
        </span>
      )}
      {status && (
        <span
          className="absolute bottom-0 right-0 h-[28%] w-[28%] rounded-full border-2 border-ink"
          style={{ background: STATUS_COLOR[status] ?? STATUS_COLOR.offline }}
        />
      )}
    </div>
  )
}
