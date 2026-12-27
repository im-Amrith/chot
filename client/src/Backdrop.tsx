/** The night market: the clock tower, far stalls and strings of bulbs. Decoration only. */
const swag = (y: number, dip: number, x0: number, x1: number, count: number) => {
  const mid = (x0 + x1) / 2
  return {
    path: `M${x0} ${y} Q${mid} ${y + dip * 2} ${x1} ${y}`,
    bulbs: Array.from({ length: count }, (_, i) => {
      const t = (i + 0.5) / count
      return { x: x0 + (x1 - x0) * t, y: y + 4 * dip * t * (1 - t) }
    }),
  }
}

const STRINGS = [swag(20, 70, -40, 700, 9), swag(20, 90, 700, 1240, 8), swag(20, 70, 1240, 1960, 9)]
const WINDOWS = [
  [70, 470], [130, 470], [70, 540], [190, 610], [330, 430], [390, 500], [330, 570],
  [1520, 450], [1580, 520], [1520, 590], [1720, 400], [1780, 470], [1840, 400], [1840, 540],
]

export function Backdrop() {
  return (
    <svg className="backdrop" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0c2a47" />
          <stop offset="0.45" stopColor="#1a5a78" />
          <stop offset="0.72" stopColor="#e58a4b" />
        </linearGradient>
      </defs>
      <rect width="1920" height="1080" fill="url(#sky)" />
      <circle cx="1440" cy="180" r="62" fill="#fff0b8" />

      <g fill="#123f5a">
        <path d="M0 800 V440 H240 V560 H300 V390 H470 V640 H560 V800Z" />
        <path d="M1360 800 V640 H1480 V410 H1660 V360 H1920 V800Z" />
      </g>
      <g fill="#ffd36b">
        {WINDOWS.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="26" height="34" />
        ))}
      </g>

      {/* The market's clock tower */}
      <g fill="#c98a3f" stroke="#5e3a22" strokeWidth="8" strokeLinejoin="round">
        <path d="M480 800 V640 L560 580 H1360 L1440 640 V800Z" />
        <path d="M800 800 V330 H1120 V800Z" fill="#dc9f4e" />
        <path d="M776 330 L826 250 H1094 L1144 330Z" fill="#a34a2c" />
        <path d="M836 250 L876 196 H1044 L1084 250Z" fill="#a34a2c" />
        <path d="M960 196 V130" strokeWidth="12" />
        <circle cx="960" cy="430" r="66" fill="#fff6df" />
        <path d="M960 430 V384 M960 430 L994 448" strokeWidth="11" strokeLinecap="round" />
        <path d="M880 800 V640 Q960 540 1040 640 V800Z" fill="#7a3d20" />
        <path d="M530 700 H740 M1180 700 H1390" strokeWidth="14" />
      </g>

      <rect y="790" width="1920" height="290" fill="#6b3a3a" />
      <path
        d="M0 850 H1920 M0 930 H1920 M960 790 V1080 M700 790 L560 1080 M1220 790 L1360 1080 M440 790 L160 1080 M1480 790 L1760 1080"
        stroke="#83494a"
        strokeWidth="7"
      />

      {STRINGS.map(({ path, bulbs }) => (
        <g key={path}>
          <path d={path} fill="none" stroke="#1c1326" strokeWidth="6" />
          {bulbs.map(({ x, y }, i) => (
            <g key={x} className="bulb" style={{ animationDelay: `${(i % 4) * 0.7}s` }}>
              <circle cx={x} cy={y + 22} r="34" fill="#ffc928" opacity="0.22" />
              <circle cx={x} cy={y + 22} r="15" fill="#ffe89a" stroke="#1c1326" strokeWidth="5" />
            </g>
          ))}
        </g>
      ))}
    </svg>
  )
}
