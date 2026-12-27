import { describe, expect, it } from 'vitest'
import { matchImprovement } from '../src/sayAgain'

const improvements = [
  {
    said: 'you buy hat 8 dollar',
    better: "Could I offer you this hat for $8, please? It's handmade.",
    whyVi: '',
  },
  { said: 'hat good', better: 'This hat keeps you cool because it is light.', whyVi: '' },
]

describe('matchImprovement', () => {
  it.each([
    ['could I offer you this hat for eight dollars please it is handmade', 0],
    ['Could I offer you this hat for $8 please', 0],
    // Misheard or missing words are fine.
    ['could i offer you this hat for 8 dollar please is hand made', 0],
    ['good I offer you this had for eight dollars please its handmade', 0],
    ['this hat keep you cool because it light', 1],
    // Not close.
    ['you buy hat 8 dollar', null],
    ['hat good', null],
    ['hello', null],
    ['I love soup and I would like to buy a motorbike today', null],
    ['', null],
  ])('%s -> %s', (transcript, index) => {
    expect(matchImprovement(transcript, improvements)).toBe(index)
  })

  it('does not pay for repeating the old sentence, however close it is', () => {
    const near = [{ said: 'this hat is 8 dollar my friend', better: 'This hat is $8, my friend.', whyVi: '' }]
    expect(matchImprovement('This hat is 8 dollar, my friend', near)).toBeNull()
    expect(matchImprovement('this hat is 8 dollars my friend', near)).toBe(0)
  })

  it('copes with nothing to match', () => {
    expect(matchImprovement('hello', [])).toBeNull()
  })
})
