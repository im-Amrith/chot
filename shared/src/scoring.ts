import type { PitchScores } from './types'

/** Used when the AI fails, and for any score that is not a number. */
export const NEUTRAL_SCORES: PitchScores = {
  clarity: 5,
  politeness: 5,
  persuasion: 5,
  personaFit: 0,
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function clampInterest(value: number): number {
  return clamp(value, 0, 100)
}

export function clampScores(raw: PitchScores): PitchScores {
  const safe = (key: keyof PitchScores, min: number) =>
    clamp(Number.isNaN(raw[key]) ? NEUTRAL_SCORES[key] : raw[key], min, 10)
  return {
    clarity: safe('clarity', 0),
    politeness: safe('politeness', 0),
    persuasion: safe('persuasion', 0),
    personaFit: safe('personaFit', -10),
  }
}

/** round(average(clarity, politeness, persuasion) * 3) - 10 + personaFit, always a whole number. */
export function interestDelta(raw: PitchScores): number {
  const s = clampScores(raw)
  // average * 3 is just the sum, which avoids floating point drift.
  return Math.round(s.clarity + s.politeness + s.persuasion) - 10 + Math.round(s.personaFit)
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

/** Negative when sold below cost. */
export function profit(price: number, itemCost: number): number {
  return roundMoney(price - itemCost)
}

/** "$6", "$6.50" or "-$1". */
export function formatMoney(value: number): string {
  const amount = Math.abs(value)
  return `${value < 0 ? '-' : ''}$${Number.isInteger(amount) ? amount : amount.toFixed(2)}`
}
