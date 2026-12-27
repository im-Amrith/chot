import type { Emotion, PerPlayer, PitchScores, PlayerId, Tourist } from '@chot/shared'

export interface HistoryEntry {
  speaker: PlayerId | 'tourist'
  text: string
}

export interface PitchContext {
  tourist: Tourist
  player: PlayerId
  /** Untrusted player speech. */
  transcript: string
  players: PerPlayer<{ interest: number; price: number | null }>
  /** Earlier lines this round, oldest first. Does not include `transcript`. */
  history: HistoryEntry[]
}

/** The AI contract from CLAUDE.md. */
export interface PitchJudgement extends PitchScores {
  reply: string
  emotion: Emotion
  offerPrice: number | null
  tip: { better: string; whyVi: string }
}

/** Judges pitches. Never decides whether a sale happens. */
export interface TouristBrain {
  isMock: boolean
  judge(context: PitchContext): Promise<PitchJudgement>
}
