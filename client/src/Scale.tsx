import { CHOT_MIN_INTEREST, DECISION_MIN_INTEREST } from '@chot/shared'
import type { TouristId } from '@chot/shared'
import type { ReactNode } from 'react'

const INK = '#1c1326'
const line = { stroke: INK, strokeWidth: 6, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

/** Drawn to sit on the pan: the bottom middle is at 0,0. */
const ITEMS: Record<TouristId, ReactNode> = {
  backpacker: (
    <g {...line}>
      <path d="M-104 -2 Q-54 -34 -6 -106 Q0 -114 6 -106 Q54 -34 104 -2 Q0 24 -104 -2Z" fill="#f3d48a" />
      <path d="M-74 -14 Q0 6 74 -14 M-48 -38 Q0 -22 48 -38 M-26 -66 Q0 -56 26 -66" fill="none" stroke="#b98a35" strokeWidth="5" />
      <path d="M-30 5 Q-34 34 -12 38 M30 5 Q34 34 12 38" fill="none" stroke="#e5352b" strokeWidth="7" />
    </g>
  ),
  grandpa: (
    <g {...line}>
      <path d="M-78 0 V-54 H78 V0Z" fill="#a51d1d" />
      <path d="M-86 -52 V-80 Q0 -100 86 -80 V-52Z" fill="#c92a25" />
      <path d="M-66 -10 H66 M-66 -44 H66" stroke="#ffc928" strokeWidth="4" />
      <circle cy="-52" r="12" fill="#ffc928" strokeWidth="5" />
      {/* Lotus */}
      <path d="M-52 -18 Q-46 -36 -40 -18 Q-28 -30 -30 -14 H-62 Q-64 -30 -52 -18Z" fill="#ffc928" strokeWidth="3" />
      <path d="M46 -18 Q52 -36 58 -18 Q70 -30 68 -14 H36 Q34 -30 46 -18Z" fill="#ffc928" strokeWidth="3" />
    </g>
  ),
  influencer: (
    <g {...line}>
      <path d="M-88 0 Q-96 -44 -40 -48 Q0 -76 44 -50 Q98 -44 88 0Z" fill="#ff5fa8" />
      <path d="M-40 -48 Q-10 -20 -44 0 M44 -50 Q8 -26 34 0 M-4 -60 Q4 -30 -8 0" fill="none" stroke="#c22572" strokeWidth="5" />
      <path d="M58 -14 Q104 4 96 52 L74 44 L60 58 Q62 20 40 -4Z" fill="#ff8cc2" />
      <circle cx="-62" cy="-20" r="6" fill="#ffc928" stroke="none" />
      <circle cx="-20" cy="-36" r="6" fill="#ffc928" stroke="none" />
      <circle cx="20" cy="-20" r="6" fill="#ffc928" stroke="none" />
      <circle cx="62" cy="-34" r="6" fill="#ffc928" stroke="none" />
    </g>
  ),
}

const CENTRE = { x: 160, y: 268 }
/** 0 is at the bottom left and 100 at the bottom right, like the scales in the market. */
const angleFor = (value: number) => -135 + value * 2.7

function point(value: number, radius: number): string {
  const angle = ((angleFor(value) - 90) * Math.PI) / 180
  return `${(CENTRE.x + radius * Math.cos(angle)).toFixed(1)} ${(CENTRE.y + radius * Math.sin(angle)).toFixed(1)}`
}

function arc(from: number, to: number, radius: number): string {
  const large = (to - from) * 2.7 > 180 ? 1 : 0
  return `M${point(from, radius)} A${radius} ${radius} 0 ${large} 1 ${point(to, radius)}`
}

const TICKS = Array.from({ length: 21 }, (_, i) => i * 5)

/** The interest meter: a market scale. The needle must reach the gold zone to close with Chốt! */
export function Scale(props: {
  interest: number
  itemId: TouristId
  itemName: string
  colour: string
  /** Changes with every pitch, so the pan bounces again. */
  bounceKey: string
}) {
  const { interest, itemId, itemName, colour, bounceKey } = props
  return (
    <svg
      className="scale"
      viewBox="0 0 320 400"
      role="meter"
      aria-label={`Interest, with ${itemName} on the scale`}
      aria-valuenow={interest}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <g className="pan" key={bounceKey}>
        <path d="M146 136 h28 v34 h-28z" fill="#8b98a5" {...line} />
        <path d="M36 118 Q160 164 284 118 L268 136 Q160 172 52 136Z" fill="#dfe7ec" {...line} />
        <g transform="translate(160 134)">{ITEMS[itemId]}</g>
      </g>
      <path d="M62 392 L48 374 L70 168 Q160 148 250 168 L272 374 L258 392Z" fill={colour} {...line} />
      <circle cx={CENTRE.x} cy={CENTRE.y} r="101" fill="#fff6df" {...line} strokeWidth="8" />
      <path d={arc(DECISION_MIN_INTEREST, CHOT_MIN_INTEREST, 82)} stroke="#f2a65a" strokeWidth="18" fill="none" />
      <path d={arc(CHOT_MIN_INTEREST, 100, 82)} stroke="#ffc928" strokeWidth="26" fill="none" />
      <path d={arc(CHOT_MIN_INTEREST, 100, 68)} stroke={INK} strokeWidth="3" fill="none" />
      {TICKS.map((value) => (
        <path
          key={value}
          d={`M${point(value, 94)} L${point(value, value % 10 === 0 ? 78 : 86)}`}
          stroke={INK}
          strokeWidth={value % 10 === 0 ? 5 : 3}
        />
      ))}
      <g
        className="needle"
        style={{ transform: `rotate(${angleFor(interest)}deg)`, transformOrigin: `${CENTRE.x}px ${CENTRE.y}px` }}
      >
        <path d={`M${CENTRE.x - 8} ${CENTRE.y + 22} L${CENTRE.x} ${CENTRE.y - 84} L${CENTRE.x + 8} ${CENTRE.y + 22}Z`} fill="#e5352b" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      </g>
      <circle cx={CENTRE.x} cy={CENTRE.y} r="12" fill={INK} />
      <text x={CENTRE.x} y={CENTRE.y + 76} textAnchor="middle" fontFamily="Bungee" fontSize="52" fill={INK} stroke="#fff6df" strokeWidth="8" paintOrder="stroke">
        {interest}
      </text>
    </svg>
  )
}
