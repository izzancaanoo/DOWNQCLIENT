type P = { className?: string }
const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  viewBox: '0 0 24 24'
}

export const IconHome = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <path d="M3 11 12 4l9 7" />
    <path d="M5 10v10h14V10" />
    <path d="M10 20v-5h4v5" />
  </svg>
)
export const IconPlay = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <path d="m12 3 8 5v8l-8 5-8-5V8z" />
    <path d="m10 9 5 3-5 3z" />
  </svg>
)
export const IconUsers = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" />
    <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.8.7 3 2.4 3.5 5.2" />
  </svg>
)
export const IconHistory = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7v5l3 2" />
  </svg>
)
export const IconRemote = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
    <path d="M11 18.5h2" />
    <path d="M3.5 8.5a8 8 0 0 0 0 7M20.5 8.5a8 8 0 0 1 0 7" />
  </svg>
)
export const IconUser = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
  </svg>
)
export const IconSearch = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </svg>
)
export const IconClose = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
)
export const IconMinus = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <path d="M6 12h12" />
  </svg>
)
export const IconSquare = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <rect x="6" y="6" width="12" height="12" rx="1" />
  </svg>
)
export const IconEdit = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <path d="M4 20h4L19 9l-4-4L4 16z" />
    <path d="m13.5 6.5 4 4" />
  </svg>
)
export const IconPlus = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)
export const IconTrash = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
  </svg>
)
export const IconChevron = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <path d="m6 9 6 6 6-6" />
  </svg>
)
export const IconLock = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
)
export const IconBrush = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <path d="M14 4l6 6-8.5 8.5a3 3 0 0 1-4.2 0l-1.8-1.8a3 3 0 0 1 0-4.2z" />
    <path d="M4 20c1.5 0 3-.5 3-2" />
  </svg>
)
export const IconShell = ({ className }: P): React.JSX.Element => (
  <svg {...base} className={className}>
    <path d="M10.5 19.5 3.2 14.6a2.4 2.4 0 0 1 .9-4.1 2.5 2.5 0 0 1 2.8-3.4 2.6 2.6 0 0 1 4.2-2 2.6 2.6 0 0 1 4.6 0 2.6 2.6 0 0 1 4.2 2 2.5 2.5 0 0 1 2.8 3.4 2.4 2.4 0 0 1 .9 4.1l-7.3 4.9z" />
    <path d="M12 18 6 9M12 18 9.6 6.5M12 18l2.4-11.5M12 18l6-9" strokeWidth="1.2" />
  </svg>
)
