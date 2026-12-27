import { clampScores } from './scoring'
import type { PitchScores, PlayerId } from './types'

/** One pitch, kept for the feedback after the round. */
export interface PitchRecord {
  player: PlayerId
  /** Exactly what the player said. Never edit it, because it is quoted back to them. */
  transcript: string
  /** Null when the AI failed and nobody really judged this pitch. */
  scores: PitchScores | null
  tip: { better: string; whyVi: string }
}

export interface Improvement {
  said: string
  better: string
  whyVi: string
}

export interface Feedback {
  /** Câu chốt: the player's best pitch, word for word. Null if they said nothing. */
  best: { text: string; mood: 'great' | 'good' | 'brave' } | null
  improvements: Improvement[]
  /** 0-10 each, to one decimal. Null when no pitch was judged. */
  averages: { clarity: number; politeness: number; persuasion: number } | null
}

export const MAX_IMPROVEMENTS = 2
/** Out of 30. Below `good`, the quote is praised for courage only. */
const MOOD_FROM = { great: 21, good: 13 }
const UNJUDGED = 15

const plain = (text: string) => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(' ')

function total({ scores }: PitchRecord): number {
  if (!scores) return UNJUDGED
  const { clarity, politeness, persuasion } = clampScores(scores)
  return clarity + politeness + persuasion
}

export function buildFeedback(pitches: PitchRecord[], player: PlayerId): Feedback {
  const mine = pitches.filter((pitch) => pitch.player === player)
  const first = mine[0]
  if (!first) return { best: null, improvements: [], averages: null }

  const best = mine.reduce((top, pitch) => (total(pitch) > total(top) ? pitch : top), first)
  const score = total(best)

  // The weakest pitches have the most to gain.
  const improvements: Improvement[] = []
  for (const { transcript, tip } of [...mine].sort((a, b) => total(a) - total(b))) {
    const better = plain(tip.better)
    const isNew = !improvements.some((other) => plain(other.better) === better)
    if (better === '' || better === plain(transcript) || !isNew) continue
    improvements.push({ said: transcript, better: tip.better.trim(), whyVi: tip.whyVi })
    if (improvements.length === MAX_IMPROVEMENTS) break
  }

  const judged = mine.flatMap(({ scores }) => (scores ? [clampScores(scores)] : []))
  const average = (key: 'clarity' | 'politeness' | 'persuasion') =>
    Math.round((judged.reduce((sum, scores) => sum + scores[key], 0) / judged.length) * 10) / 10

  return {
    best: {
      text: best.transcript,
      mood: score >= MOOD_FROM.great ? 'great' : score >= MOOD_FROM.good ? 'good' : 'brave',
    },
    improvements,
    averages:
      judged.length === 0
        ? null
        : {
            clarity: average('clarity'),
            politeness: average('politeness'),
            persuasion: average('persuasion'),
          },
  }
}
