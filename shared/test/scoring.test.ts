import { describe, expect, it } from 'vitest'
import { NEUTRAL_SCORES, clampScores, interestDelta, profit } from '../src/index'

const scores = (clarity: number, politeness: number, persuasion: number, personaFit: number) => ({
  clarity,
  politeness,
  persuasion,
  personaFit,
})

describe('scoring', () => {
  it.each([
    [scores(10, 10, 10, 10), 30],
    [scores(0, 0, 0, -10), -20],
    [scores(7, 8, 5, 3), 13],
    [NEUTRAL_SCORES, 5],
  ])('follows the formula for %o', (input, expected) => {
    expect(interestDelta(input)).toBe(expected)
  })

  it('clamps out-of-range AI values', () => {
    expect(clampScores(scores(99, -5, 11, 50))).toEqual(scores(10, 0, 10, 10))
    expect(clampScores(scores(5, 5, 5, -50)).personaFit).toBe(-10)
    expect(interestDelta(scores(1000, 1000, 1000, 1000))).toBe(30)
    expect(interestDelta(scores(-1000, -1000, -1000, -1000))).toBe(-20)
  })

  it('treats NaN as neutral and always returns a whole number', () => {
    expect(clampScores(scores(NaN, NaN, NaN, NaN))).toEqual(NEUTRAL_SCORES)
    expect(Number.isInteger(interestDelta(scores(7.3, 6.1, 5.5, 2.4)))).toBe(true)
  })

  it('gives a negative profit below cost, without floating point noise', () => {
    expect(profit(1, 2)).toBe(-1)
    expect(profit(4.1, 4)).toBe(0.1)
  })
})
