import { useId, type ReactNode } from 'react'
import type { Emotion, TouristId } from '@chot/shared'

export type Expression = Emotion | 'thinking'

interface FaceRig {
  skin: string
  lid: string
  brow: string
  /** Distance of each eye from the middle, height of the eyes, and eye size. */
  eyeX: number
  eyeY: number
  eyeR: number
  mouthY: number
  browWidth: number
  lashes?: boolean
}

const INK = '#1c1326'

/** How far the lids close (0-1), how they slant, and where the pupils look, for [left, right]. */
const EYES: Record<Expression, { size: number; lid: number; slant: number; look: [number, number]; pupil: number }[]> = {
  happy: [],
  amused: [
    { size: 1, lid: 0.42, slant: 0, look: [0.4, 0.15], pupil: 0.5 },
    { size: 1, lid: 0.42, slant: 0, look: [0.4, 0.15], pupil: 0.5 },
  ],
  confused: [
    { size: 1.3, lid: 0, slant: 0, look: [0.3, -0.25], pupil: 0.36 },
    { size: 0.78, lid: 0.25, slant: 0, look: [-0.3, -0.1], pupil: 0.5 },
  ],
  annoyed: [
    { size: 1.05, lid: 0.45, slant: 1, look: [0.2, 0.2], pupil: 0.36 },
    { size: 1.05, lid: 0.45, slant: -1, look: [-0.2, 0.2], pupil: 0.36 },
  ],
  shocked: [
    { size: 1.5, lid: 0, slant: 0, look: [0, 0], pupil: 0.2 },
    { size: 1.5, lid: 0, slant: 0, look: [0, 0], pupil: 0.2 },
  ],
  bored: [
    { size: 1, lid: 0.62, slant: 0, look: [-0.35, 0.45], pupil: 0.5 },
    { size: 1, lid: 0.62, slant: 0, look: [-0.35, 0.45], pupil: 0.5 },
  ],
  thinking: [
    { size: 1.05, lid: 0.08, slant: 0, look: [0.35, -0.45], pupil: 0.48 },
    { size: 1.05, lid: 0.08, slant: 0, look: [0.35, -0.45], pupil: 0.48 },
  ],
}

/** Each brow: height above the eye and tilt in degrees. Positive tilt lowers the inner end. */
const BROWS: Record<Expression, [[number, number], [number, number]]> = {
  happy: [[20, -8], [20, -8]],
  amused: [[8, 4], [34, -14]],
  confused: [[32, -16], [2, 14]],
  annoyed: [[-4, 26], [-4, 26]],
  shocked: [[42, -10], [42, -10]],
  bored: [[6, -4], [6, -4]],
  thinking: [[14, 8], [28, -8]],
}

function Eye({ rig, expression, side }: { rig: FaceRig; expression: Expression; side: 0 | 1 }) {
  const clip = useId()
  const x = side === 0 ? -rig.eyeX : rig.eyeX
  const eye = EYES[expression][side]
  if (!eye) {
    // A big smile closes the eyes.
    const r = rig.eyeR
    return (
      <path
        d={`M${x - r} ${rig.eyeY + 8} Q${x} ${rig.eyeY - r * 1.5} ${x + r} ${rig.eyeY + 8}`}
        fill="none"
        stroke={INK}
        strokeWidth="9"
        strokeLinecap="round"
      />
    )
  }
  const r = rig.eyeR * eye.size
  const lidY = rig.eyeY - r + 2 * r * eye.lid
  const slope = eye.slant * r * 0.55
  return (
    <g>
      <clipPath id={clip}>
        <ellipse cx={x} cy={rig.eyeY} rx={r} ry={r * 1.08} />
      </clipPath>
      <ellipse cx={x} cy={rig.eyeY} rx={r} ry={r * 1.08} fill="#fff" />
      <g clipPath={`url(#${clip})`}>
        <circle cx={x + eye.look[0] * r * 0.6} cy={rig.eyeY + eye.look[1] * r * 0.7} r={r * eye.pupil} fill={INK} />
        <circle
          cx={x + eye.look[0] * r * 0.6 + r * eye.pupil * 0.35}
          cy={rig.eyeY + eye.look[1] * r * 0.7 - r * eye.pupil * 0.35}
          r={r * eye.pupil * 0.28}
          fill="#fff"
        />
        {eye.lid > 0 && (
          <path
            d={`M${x - r * 1.2} ${rig.eyeY - r * 1.4} H${x + r * 1.2} V${lidY + slope} L${x - r * 1.2} ${lidY - slope} Z`}
            fill={rig.lid}
            stroke={INK}
            strokeWidth="6"
          />
        )}
      </g>
      <ellipse cx={x} cy={rig.eyeY} rx={r} ry={r * 1.08} fill="none" stroke={INK} strokeWidth="6" />
    </g>
  )
}

function Brow({ rig, expression, side }: { rig: FaceRig; expression: Expression; side: 0 | 1 }) {
  const [height, tilt] = BROWS[expression][side]
  const x = side === 0 ? -rig.eyeX : rig.eyeX
  const y = rig.eyeY - rig.eyeR - 14 - height
  const half = rig.browWidth / 2
  return (
    <g
      className="brow"
      style={{ transform: `translate(${x}px, ${y}px) rotate(${side === 0 ? tilt : -tilt}deg)` }}
      fill="none"
      strokeLinecap="round"
    >
      <path d={`M${-half} 4 Q0 -8 ${half} 4`} stroke={INK} strokeWidth="23" />
      <path d={`M${-half} 4 Q0 -8 ${half} 4`} stroke={rig.brow} strokeWidth="13" />
    </g>
  )
}

const MOUTHS: Record<Expression, ReactNode> = {
  happy: (
    <>
      <path d="M-46 -12 Q0 -2 46 -12 Q42 42 0 44 Q-42 42 -46 -12Z" fill="#7a1230" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
      <path d="M-40 -9 Q0 0 40 -9 L36 6 Q0 14 -36 6Z" fill="#fff" />
      <path d="M-22 34 Q0 16 22 34 Q0 46 -22 34Z" fill="#ff6f86" />
    </>
  ),
  amused: (
    <>
      <path d="M-34 8 Q6 22 40 -16" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" />
      <path d="M32 -24 Q46 -18 46 -4" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  confused: (
    <path d="M-38 8 Q-26 -12 -13 6 T13 6 T38 0" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" />
  ),
  annoyed: (
    <>
      <path d="M-42 22 Q-40 -14 0 -14 Q40 -14 42 22 Q0 8 -42 22Z" fill="#fff" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
      <path d="M-22 -10 V13 M0 -14 V11 M22 -10 V13 M-40 4 Q0 -6 40 4" stroke={INK} strokeWidth="4" fill="none" />
    </>
  ),
  shocked: (
    <>
      <ellipse cy="22" rx="30" ry="42" fill="#7a1230" stroke={INK} strokeWidth="6" />
      <path d="M-20 46 Q0 24 20 46 Q0 66 -20 46Z" fill="#ff6f86" />
    </>
  ),
  bored: <path d="M-30 6 H18 Q28 6 30 14" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" />,
  thinking: <path d="M4 4 Q20 -6 34 2" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" />,
}

function Mouth({ expression, talking }: { expression: Expression; talking: boolean }) {
  if (!talking) return <>{MOUTHS[expression]}</>
  // The eyes and brows keep the mood while the mouth moves.
  return (
    <g className="talking-mouth">
      <ellipse cy="8" rx="34" ry="27" fill="#7a1230" stroke={INK} strokeWidth="6" />
      <path d="M-27 -6 Q0 -22 27 -6 Q0 2 -27 -6Z" fill="#fff" />
      <path d="M-19 24 Q0 8 19 24 Q0 36 -19 24Z" fill="#ff6f86" />
    </g>
  )
}

/** Cartoon marks around the head, so each mood reads from its outline alone. */
const MARKS: Record<Expression, ReactNode> = {
  happy: (
    <g fill="#ffc928" stroke={INK} strokeWidth="5" strokeLinejoin="round">
      <path d="M-178 -70 l9 20 21 3 -16 14 5 21 -19 -11 -19 11 5 -21 -16 -14 21 -3z" />
      <path d="M182 -96 l7 15 16 2 -12 11 4 16 -15 -8 -15 8 4 -16 -12 -11 16 -2z" />
    </g>
  ),
  amused: (
    <g fill="none" stroke="#ffc928" strokeWidth="9" strokeLinecap="round">
      <path d="M150 -70 q14 -10 26 -4" />
      <path d="M156 -38 q18 -4 30 6" />
    </g>
  ),
  confused: (
    <g className="mark-float" fontFamily="Bungee" fill="#ffc928" stroke={INK} strokeWidth="6" paintOrder="stroke">
      <text x="140" y="-96" fontSize="96">?</text>
      <text x="-206" y="-60" fontSize="64" transform="rotate(-16 -190 -60)">?</text>
    </g>
  ),
  annoyed: (
    <g className="mark-steam" fill="#fff" stroke={INK} strokeWidth="5">
      <path d="M-150 -96 q-34 -4 -30 -30 q-26 -10 -8 -32 q22 -14 32 8 q24 0 18 26 q4 18 -12 28z" />
      <path d="M150 -96 q34 -4 30 -30 q26 -10 8 -32 q-22 -14 -32 8 q-24 0 -18 26 q-4 18 12 28z" />
    </g>
  ),
  shocked: (
    <g stroke="#ffc928" strokeWidth="12" strokeLinecap="round">
      <path d="M-150 -110 L-190 -150 M-168 -56 L-218 -72 M150 -110 L190 -150 M168 -56 L218 -72 M-60 -168 L-74 -206 M60 -168 L74 -206" />
    </g>
  ),
  bored: (
    <g className="mark-float" fontFamily="Bungee" fill="#9fd8e6" stroke={INK} strokeWidth="6" paintOrder="stroke">
      <text x="134" y="-70" fontSize="54">z</text>
      <text x="172" y="-112" fontSize="76">z</text>
    </g>
  ),
  thinking: null,
}

function Face({ rig, expression, talking, over }: { rig: FaceRig; expression: Expression; talking: boolean; over?: ReactNode }) {
  return (
    <>
      <g className="blink">
        <Eye rig={rig} expression={expression} side={0} />
        <Eye rig={rig} expression={expression} side={1} />
        {rig.lashes && (
          <path
            d={`M${-rig.eyeX - 26} ${rig.eyeY - 14} l-15 -11 M${-rig.eyeX - 30} ${rig.eyeY} l-18 -3 M${rig.eyeX + 26} ${rig.eyeY - 14} l15 -11 M${rig.eyeX + 30} ${rig.eyeY} l18 -3`}
            stroke={INK}
            strokeWidth="6"
            strokeLinecap="round"
          />
        )}
      </g>
      <Brow rig={rig} expression={expression} side={0} />
      <Brow rig={rig} expression={expression} side={1} />
      <g transform={`translate(0 ${rig.mouthY})`}>
        <Mouth expression={expression} talking={talking} />
      </g>
      {over}
    </>
  )
}

/** The head is drawn around 0,0 so it can turn and bounce from the neck. */
interface Character {
  behind: ReactNode
  body: ReactNode
  head: (face: ReactNode) => ReactNode
  rig: FaceRig
  over?: ReactNode
  front: ReactNode
}

const line = { stroke: INK, strokeWidth: 7, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

const CHARACTERS: Record<TouristId, Character> = {
  // Everything Max owns is tied to the backpack, including the laundry.
  backpacker: {
    rig: { skin: '#eba06f', lid: '#d98a58', brow: '#5a3018', eyeX: 42, eyeY: -14, eyeR: 25, mouthY: 62, browWidth: 50 },
    behind: (
      <g {...line}>
        <rect x="88" y="96" width="344" height="470" rx="70" fill="#2f74b8" />
        <path d="M110 330 H410" stroke="#1f5288" strokeWidth="16" />
        <rect x="62" y="44" width="396" height="78" rx="39" fill="#ef8a2c" />
        <circle cx="100" cy="83" r="38" fill="#ffc07a" />
        <path d="M100 83 m-20 0 a20 20 0 1 1 20 20 a12 12 0 1 1 0 -24" fill="none" strokeWidth="5" />
        <path d="M190 46 V120 M330 46 V120" strokeWidth="14" stroke="#7a3d10" />
        {/* The frying pan */}
        <g className="dangle">
          <path d="M448 230 V330" strokeWidth="14" />
          <circle cx="448" cy="372" r="48" fill="#5b6470" />
          <circle cx="448" cy="372" r="30" fill="#454c57" strokeWidth="4" />
        </g>
        {/* The sock washed in the hostel sink */}
        <g className="dangle slow">
          <path d="M66 210 V262 L38 296 Q22 318 44 330 Q62 338 78 318 L104 288 V210Z" fill="#f6f0dc" />
          <path d="M66 226 H104 M66 242 H104" stroke="#e5352b" strokeWidth="7" />
          <path d="M84 196 V218" stroke="#d6a45c" strokeWidth="12" />
        </g>
      </g>
    ),
    body: (
      <g {...line}>
        <path d="M118 640 Q112 430 200 404 L320 404 Q408 430 402 640Z" fill="#eba06f" />
        <path d="M150 640 L164 420 Q212 470 260 470 Q308 470 356 420 L370 640Z" fill="#9fcf4a" />
        <path d="M178 412 Q160 500 168 640 M342 412 Q360 500 352 640" stroke="#1f5288" strokeWidth="26" fill="none" />
        <path d="M292 540 h26 v24 h-26z" fill="#ffc928" strokeWidth="5" />
      </g>
    ),
    head: (face) => (
      <>
        <g {...line}>
          <path d="M-34 90 V150 H34 V90Z" fill="#d98a58" />
          <circle cx="-112" cy="6" r="22" fill="#eba06f" />
          <circle cx="112" cy="6" r="22" fill="#eba06f" />
          <path d="M-108 -30 Q-108 -118 0 -118 Q108 -118 108 -30 V24 Q104 120 0 124 Q-104 120 -108 24Z" fill="#eba06f" />
          {/* Patchy beard */}
          <path d="M-107 18 Q-92 42 -62 40 Q-40 28 0 32 Q40 28 62 40 Q92 42 107 18 Q108 122 0 126 Q-108 122 -107 18Z" fill="#a5683d" strokeWidth="5" />
          <path d="M-52 62 Q0 26 52 62 Q46 108 0 110 Q-46 108 -52 62Z" fill="#eba06f" stroke="none" />
          {/* Hair that has not met a comb since Bangkok */}
          <path d="M-114 -24 L-134 -70 L-104 -66 L-116 -122 L-72 -104 L-62 -150 L-24 -118 L4 -158 L30 -118 L74 -146 L74 -104 L118 -114 L102 -68 L132 -62 L112 -24 Q92 -76 30 -74 Q-40 -72 -60 -62 Q-100 -56 -114 -24Z" fill="#7a4322" />
        </g>
        {face}
        <path d="M-15 24 Q0 -8 15 24 Q0 36 -15 24Z" fill="#e5533c" {...line} strokeWidth="5" />
      </>
    ),
    front: (
      <g {...line}>
        {/* A purse, guarded with both hands */}
        <path d="M204 556 Q194 634 260 636 Q326 634 316 556Z" fill="#8a4b1f" />
        <path d="M202 556 H318" stroke="#ffc928" strokeWidth="14" />
        <circle cx="250" cy="544" r="11" fill="#ffc928" strokeWidth="5" />
        <circle cx="272" cy="544" r="11" fill="#ffc928" strokeWidth="5" />
        <path d="M130 566 Q150 610 206 606" stroke={INK} strokeWidth="52" fill="none" />
        <path d="M130 566 Q150 610 206 606" stroke="#eba06f" strokeWidth="38" fill="none" />
        <path d="M390 566 Q370 610 314 606" stroke={INK} strokeWidth="52" fill="none" />
        <path d="M390 566 Q370 610 314 606" stroke="#eba06f" strokeWidth="38" fill="none" />
      </g>
    ),
  },

  // Walter never travels without Kevin's portrait.
  grandpa: {
    rig: { skin: '#f3c39d', lid: '#dfa57c', brow: '#f4f1ea', eyeX: 48, eyeY: -8, eyeR: 29, mouthY: 92, browWidth: 56 },
    behind: null,
    body: (
      <g {...line}>
        <path d="M84 640 Q80 440 190 410 H330 Q440 440 436 640Z" fill="#c2415f" />
        <path d="M196 410 L260 560 L324 410 Q260 440 196 410Z" fill="#fff6df" />
        <path d="M196 410 L260 560 V640 M324 410 L260 560" fill="none" />
        <path d="M112 520 L176 640 M408 520 L344 640" stroke="#93294a" strokeWidth="9" />
        <path d="M260 432 L214 410 V458Z M260 432 L306 410 V458Z" fill="#ffc928" />
        <circle cx="260" cy="433" r="12" fill="#ef8a2c" />
      </g>
    ),
    head: (face) => (
      <>
        <g {...line}>
          <path d="M-36 96 V156 H36 V96Z" fill="#dfa57c" />
          <ellipse cx="-124" cy="14" rx="26" ry="36" fill="#f3c39d" />
          <ellipse cx="124" cy="14" rx="26" ry="36" fill="#f3c39d" />
          <path d="M-114 -24 Q-112 -138 0 -138 Q112 -138 114 -24 Q124 60 92 104 Q56 142 0 142 Q-56 142 -92 104 Q-124 60 -114 -24Z" fill="#f3c39d" />
          <path d="M-110 -30 Q-152 -26 -150 -62 Q-162 -96 -126 -102 Q-108 -126 -88 -100 Q-100 -70 -110 -30Z" fill="#fbfaf5" />
          <path d="M110 -30 Q152 -26 150 -62 Q162 -96 126 -102 Q108 -126 88 -100 Q100 -70 110 -30Z" fill="#fbfaf5" />
          <path d="M-6 -136 Q-28 -166 -6 -176 M8 -136 Q22 -164 40 -164" fill="none" strokeWidth="6" />
        </g>
        {face}
        <g {...line}>
          <path d="M-22 36 Q-26 4 0 2 Q26 4 22 36 Q0 50 -22 36Z" fill="#ee9f7c" strokeWidth="6" />
          <path d="M0 48 Q-24 34 -52 50 Q-74 66 -92 50 Q-84 88 -40 82 Q-14 80 0 64 Q14 80 40 82 Q84 88 92 50 Q74 66 52 50 Q24 34 0 48Z" fill="#fbfaf5" strokeWidth="6" />
        </g>
      </>
    ),
    // Drawn over the eyes, or the lenses would hide them.
    over: (
      <g fill="none" stroke="#7b4a12" strokeWidth="9">
        <circle cx="-48" cy="-8" r="46" fill="#cfeef5" fillOpacity="0.18" />
        <circle cx="48" cy="-8" r="46" fill="#cfeef5" fillOpacity="0.18" />
        <path d="M-6 -14 Q0 -22 6 -14 M-94 -12 L-118 -20 M94 -12 L118 -20" strokeLinecap="round" />
      </g>
    ),
    front: (
      <g {...line}>
        <g transform="rotate(-5 260 560)">
          <rect x="176" y="490" width="168" height="144" rx="8" fill="#ffc928" />
          <rect x="194" y="508" width="132" height="126" fill="#4bb3a7" strokeWidth="5" />
          {/* Kevin */}
          <path d="M212 634 V570 L210 528 L236 546 Q260 538 284 546 L310 528 L308 570 V634Z" fill="#ef8a2c" strokeWidth="6" />
          <path d="M252 548 V564 M262 546 V566 M272 548 V564" stroke="#a9520f" strokeWidth="5" />
          <circle cx="240" cy="582" r="7" fill={INK} stroke="none" />
          <circle cx="280" cy="582" r="7" fill={INK} stroke="none" />
          <path d="M254 596 L260 602 L266 596 M260 602 V608 M222 600 L198 596 M222 608 L200 612 M298 600 L322 596 M298 608 L320 612" fill="none" strokeWidth="4" />
        </g>
        <path d="M96 590 Q130 626 178 606 M424 590 Q392 620 344 594" stroke={INK} strokeWidth="56" fill="none" />
        <path d="M96 590 Q130 626 178 606 M424 590 Q392 620 344 594" stroke="#c2415f" strokeWidth="42" fill="none" />
        <circle cx="184" cy="604" r="27" fill="#f3c39d" />
        <circle cx="338" cy="590" r="27" fill="#f3c39d" />
      </g>
    ),
  },

  // Bella brings the lighting.
  influencer: {
    rig: { skin: '#a5653f', lid: '#ff7ab8', brow: '#3a1a14', eyeX: 44, eyeY: -8, eyeR: 27, mouthY: 66, browWidth: 48, lashes: true },
    behind: (
      <g {...line}>
        <circle cx="122" cy="128" r="80" fill="#ff4fa0" />
        <circle cx="398" cy="128" r="80" fill="#ff4fa0" />
        <path d="M82 110 Q100 76 134 78 M358 78 Q400 70 428 104" stroke="#ffa3cf" strokeWidth="10" fill="none" />
        <path d="M150 190 Q120 420 170 460 H350 Q400 420 370 190Z" fill="#d92f82" />
      </g>
    ),
    body: (
      <g {...line}>
        <path d="M120 640 Q112 440 204 412 H316 Q408 440 400 640Z" fill="#a5653f" />
        <path d="M112 640 Q116 520 150 484 Q260 540 370 484 Q404 520 408 640Z" fill="#7a4fd0" />
        <path d="M150 484 Q260 540 370 484 L376 510 Q260 566 144 510Z" fill="#ffc928" />
        <path d="M206 424 Q260 488 314 424" fill="none" stroke="#ffc928" strokeWidth="9" />
        <path d="M260 456 l8 16 18 2 -13 12 4 18 -17 -9 -17 9 4 -18 -13 -12 18 -2z" fill="#ffc928" strokeWidth="4" />
      </g>
    ),
    head: (face) => (
      <>
        <g {...line}>
          <path d="M-30 90 V152 H30 V90Z" fill="#874f2f" />
          <circle cx="-108" cy="62" r="24" fill="none" stroke={INK} strokeWidth="17" />
          <circle cx="-108" cy="62" r="24" fill="none" stroke="#ffc928" strokeWidth="8" />
          <circle cx="108" cy="62" r="24" fill="none" stroke={INK} strokeWidth="17" />
          <circle cx="108" cy="62" r="24" fill="none" stroke="#ffc928" strokeWidth="8" />
          <path d="M-106 -20 Q-104 -124 0 -124 Q104 -124 106 -20 Q104 84 36 120 Q0 134 -36 120 Q-104 84 -106 -20Z" fill="#a5653f" />
          <path d="M-110 -8 Q-124 -136 0 -138 Q124 -136 110 -8 Q98 -64 62 -78 Q26 -60 -4 -82 Q-30 -56 -66 -74 Q-98 -54 -110 -8Z" fill="#ff4fa0" />
          {/* Sunglasses at night, for the brand */}
          <path d="M-84 -122 H-8 Q-8 -84 -46 -84 Q-84 -84 -84 -122Z M8 -122 H84 Q84 -84 46 -84 Q8 -84 8 -122Z" fill="#17a99a" />
          <path d="M-8 -116 H8" strokeWidth="9" />
          <path d="M-68 -112 L-50 -96 M24 -112 L42 -96" stroke="#9ff0e4" strokeWidth="6" />
        </g>
        <circle cx="-76" cy="36" r="15" fill="#e5557b" opacity="0.6" />
        <circle cx="76" cy="36" r="15" fill="#e5557b" opacity="0.6" />
        {face}
        <path d="M-10 26 Q0 34 10 26" fill="none" {...line} strokeWidth="6" />
      </>
    ),
    front: (
      <g {...line}>
        <g className="dangle">
          <circle cx="430" cy="380" r="68" fill="none" stroke={INK} strokeWidth="32" />
          <circle cx="430" cy="380" r="68" fill="none" stroke="#fffbe0" strokeWidth="19" />
          <rect x="406" y="334" width="48" height="92" rx="10" fill="#1c1326" />
          <circle cx="430" cy="350" r="6" fill="#ff4fa0" stroke="none" />
          <path d="M430 448 V560" strokeWidth="13" />
        </g>
        <path d="M374 620 Q440 620 430 552" stroke={INK} strokeWidth="50" fill="none" />
        <path d="M374 620 Q440 620 430 552" stroke="#a5653f" strokeWidth="36" fill="none" />
      </g>
    ),
  },
}

export function Tourist(props: {
  id: TouristId
  expression: Expression
  talking?: boolean
  label?: string
}) {
  const { id, expression, talking = false, label } = props
  const { behind, body, head, rig, over, front } = CHARACTERS[id]
  return (
    <svg
      className={`tourist-art is-${expression}`}
      viewBox="0 0 520 640"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <g className="breathe">
        {behind}
        {body}
        <g transform="translate(260 270)">
          <g className="head">
            {head(<Face rig={rig} expression={expression} talking={talking} over={over} />)}
            {MARKS[expression]}
          </g>
        </g>
        {front}
      </g>
    </svg>
  )
}
