import { describe, expect, it } from 'vitest'
import { buildFeedback } from '../src/index'
import type { PitchRecord } from '../src/index'

const pitch = (transcript: string, score: number | null, better = `Better ${transcript}`): PitchRecord => ({
  player: 'A',
  transcript,
  scores: score === null ? null : { clarity: score, politeness: score, persuasion: score, personaFit: 0 },
  tip: { better, whyVi: 'Vì sao' },
})

describe('buildFeedback', () => {
  it('quotes the best pitch word for word and improves the two weakest', () => {
    const odd = '  Hello SIR,, dis hat "is" 8 dollar  '
    const feedback = buildFeedback([pitch('two', 2), pitch(odd, 9), pitch('five', 5), pitch('six', 6)], 'A')
    expect(feedback.best).toEqual({ text: odd, mood: 'great' })
    expect(feedback.improvements.map((i) => i.said)).toEqual(['two', 'five'])
    expect(feedback.averages).toEqual({ clarity: 5.5, politeness: 5.5, persuasion: 5.5 })
  })

  it('has nothing to say about a silent player', () => {
    expect(buildFeedback([pitch('hi', 5)], 'B')).toEqual({ best: null, improvements: [], averages: null })
  })

  it('keeps the first of two equally good pitches, and calls a poor one brave', () => {
    expect(buildFeedback([pitch('one', 1), pitch('uno', 1)], 'A').best).toEqual({ text: 'one', mood: 'brave' })
  })

  it('skips tips that are empty, repeated or no different from what was said', () => {
    const { improvements } = buildFeedback(
      [pitch('It is $8', 1, 'it is $8!'), pitch('a', 2, ' '), pitch('b', 3, 'Same.'), pitch('c', 4, 'same')],
      'A',
    )
    expect(improvements).toEqual([{ said: 'b', better: 'Same.', whyVi: 'Vì sao' }])
  })

  it('leaves pitches the AI never judged out of the averages', () => {
    expect(buildFeedback([pitch('a', null), pitch('b', 8)], 'A').averages?.clarity).toBe(8)
    const failed = buildFeedback([pitch('a', null)], 'A')
    expect(failed).toMatchObject({ averages: null, best: { text: 'a', mood: 'good' } })
    expect(failed.improvements).toHaveLength(1)
  })
})
