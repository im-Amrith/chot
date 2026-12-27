import { describe, expect, it } from 'vitest'
import {
  applyPitch,
  chot,
  createRound,
  currentPlayer,
  cutIn,
  decideRound,
  failPitch,
} from '../src/index'
import { TOURISTS } from '../src/tourists'
import type { ActionResult, PitchScores, PlayerId, PlayerRound, RoundState } from '../src/index'

// Max: budget $9, cost $2
const newRound = (starter: PlayerId = 'A') => createRound(TOURISTS.backpacker, starter)

/** Scores that move interest by exactly `delta` (-20 to 30). */
function scoresFor(delta: number): PitchScores {
  const personaFit = Math.max(-10, Math.min(10, delta))
  const sum = delta - personaFit + 10
  return { clarity: sum / 3, politeness: sum / 3, persuasion: sum / 3, personaFit }
}

function must<T>(result: ActionResult<T>) {
  if (!result.ok) throw new Error(`refused: ${result.error}`)
  return result
}

const pitch = (round: RoundState, player: PlayerId, delta = 0, price: number | null = null) =>
  must(applyPitch(round, player, scoresFor(delta), price)).round

function withPlayers(
  a: Partial<PlayerRound>,
  b: Partial<PlayerRound> = {},
  round = newRound(),
): RoundState {
  return {
    ...round,
    players: { A: { ...round.players.A, ...a }, B: { ...round.players.B, ...b } },
  }
}

describe('turn order', () => {
  it.each(['A', 'B'] as const)('alternates from starter %s and ends after 6 pitches', (starter) => {
    let round = newRound(starter)
    const order: PlayerId[] = []
    for (let player = currentPlayer(round); player; player = currentPlayer(round)) {
      order.push(player)
      round = pitch(round, player)
    }
    expect(order.join('')).toBe(starter === 'A' ? 'ABABAB' : 'BABABA')
    expect(round.result).not.toBeNull()
  })

  it('refuses a pitch out of turn or after the round', () => {
    expect(applyPitch(newRound(), 'B', scoresFor(0), 5)).toEqual({ ok: false, error: 'notYourTurn' })
    const over = must(chot(withPlayers({ interest: 90, price: 5 }), 'A')).round
    expect(applyPitch(over, 'A', scoresFor(0), 5)).toEqual({ ok: false, error: 'roundOver' })
  })

  it('does not mutate the previous state', () => {
    const round = newRound()
    const before = structuredClone(round)
    pitch(round, 'A', 20, 5)
    must(cutIn(round, 'B'))
    expect(round).toEqual(before)
  })
})

describe('pitch', () => {
  it('moves only the speaker and records their price', () => {
    const { players } = pitch(newRound(), 'A', 15, 6)
    expect(players.A).toMatchObject({ interest: 55, price: 6, pitchesUsed: 1 })
    expect(players.B).toMatchObject({ interest: 40, price: null, pitchesUsed: 0 })
  })

  it.each([null, NaN, Infinity, -3])('keeps the previous price when the offer is %s', (offer) => {
    const round = pitch(withPlayers({ price: 7 }), 'A', 0, offer)
    expect(round.players.A.price).toBe(7)
  })

  it('accepts a free offer and rounds to cents', () => {
    expect(pitch(newRound(), 'A', 0, 0).players.A.price).toBe(0)
    expect(pitch(newRound(), 'A', 0, 4.999).players.A.price).toBe(5)
  })

  it('keeps interest within 0-100', () => {
    expect(pitch(withPlayers({ interest: 95 }), 'A', 30).players.A.interest).toBe(100)
    expect(pitch(withPlayers({ interest: 5 }), 'A', -20).players.A.interest).toBe(0)
  })
})

describe('failed transcript', () => {
  it('gives one free retry, then uses the pitch without changing interest', () => {
    const first = must(failPitch(newRound(), 'A'))
    expect(first.canRetry).toBe(true)
    expect(first.round.players.A.pitchesUsed).toBe(0)
    expect(currentPlayer(first.round)).toBe('A')

    const second = must(failPitch(first.round, 'A'))
    expect(second.canRetry).toBe(false)
    expect(second.round.players.A).toMatchObject({ pitchesUsed: 1, interest: 40 })
    expect(currentPlayer(second.round)).toBe('B')
    expect(must(failPitch(second.round, 'B')).canRetry).toBe(true)
  })

  it('can end the round on the last pitch', () => {
    let round = withPlayers({ pitchesUsed: 3 }, { pitchesUsed: 2 })
    round = must(failPitch(round, 'B')).round
    round = must(failPitch(round, 'B')).round
    expect(round.result).toEqual({ outcome: 'walkedAway' })
  })
})

describe('Chốt!', () => {
  it('is refused with no price yet, at no cost', () => {
    expect(chot(withPlayers({ interest: 90 }), 'A')).toEqual({ ok: false, error: 'noPrice' })
  })

  it('succeeds at exactly 70 interest and exactly the budget', () => {
    const { sold, round } = must(chot(withPlayers({ interest: 70, price: 9 }), 'A'))
    expect(sold).toBe(true)
    expect(round.result).toEqual({ outcome: 'sold', how: 'chot', winner: 'A', price: 9, profit: 7 })
    expect(currentPlayer(round)).toBeNull()
  })

  it('fails at 69 interest: -15, no pitch used, same turn', () => {
    const { sold, round } = must(chot(withPlayers({ interest: 69, price: 5 }), 'A'))
    expect(sold).toBe(false)
    expect(round.result).toBeNull()
    expect(round.players.A).toMatchObject({ interest: 54, pitchesUsed: 0, price: 5 })
    expect(currentPlayer(round)).toBe('A')
  })

  it('fails above budget even at 100 interest', () => {
    const { sold, round } = must(chot(withPlayers({ interest: 100, price: 9.01 }), 'A'))
    expect(sold).toBe(false)
    expect(round.players.A.interest).toBe(85)
  })

  it('never drops interest below 0', () => {
    const { round } = must(chot(withPlayers({ interest: 10, price: 5 }), 'A'))
    expect(round.players.A.interest).toBe(0)
  })

  it("works on the rival's turn and during a pending Chen ngang!", () => {
    const round = withPlayers({}, { interest: 80, price: 6 })
    expect(currentPlayer(round)).toBe('A')
    expect(must(chot(round, 'B')).round.result).toMatchObject({ winner: 'B', profit: 4 })

    const pending = must(cutIn(pitch(newRound(), 'A'), 'A')).round
    const ready = withPlayers({}, { interest: 80, price: 6 }, pending)
    expect(must(chot(ready, 'B')).sold).toBe(true)
  })

  it('is refused once the round is over', () => {
    const { round } = must(chot(withPlayers({ interest: 90, price: 5 }, { price: 5 }), 'A'))
    expect(chot(round, 'B')).toEqual({ ok: false, error: 'roundOver' })
  })
})

describe('Chen ngang!', () => {
  it("gives an extra pitch, then the rival's turn resumes", () => {
    let round = must(cutIn(newRound(), 'B')).round
    expect(currentPlayer(round)).toBe('B')
    round = pitch(round, 'B', 10, 6)
    expect(round.players.B).toMatchObject({ interest: 50, price: 6, pitchesUsed: 0 })
    expect(currentPlayer(round)).toBe('A')
  })

  it('is refused on your own turn and is not spent', () => {
    const round = newRound()
    expect(cutIn(round, 'A')).toEqual({ ok: false, error: 'cutInOnOwnTurn' })
    expect(round.players.A.cutInUsed).toBe(false)
  })

  it('is refused the second time in a round', () => {
    let round = pitch(must(cutIn(newRound(), 'B')).round, 'B')
    expect(cutIn(round, 'B')).toEqual({ ok: false, error: 'cutInAlreadyUsed' })
    round = pitch(pitch(round, 'A'), 'B')
    expect(currentPlayer(round)).toBe('A')
    expect(cutIn(round, 'B')).toEqual({ ok: false, error: 'cutInAlreadyUsed' })
  })

  it('cannot interrupt another Chen ngang!, but each player has their own', () => {
    let round = must(cutIn(newRound(), 'B')).round
    expect(cutIn(round, 'A')).toEqual({ ok: false, error: 'cutInPending' })
    round = pitch(pitch(round, 'B'), 'A')
    expect(must(cutIn(round, 'A')).round.cutInBy).toBe('A')
  })

  it('is used up by two failed transcripts, without costing a regular pitch', () => {
    let round = must(cutIn(newRound(), 'B')).round
    round = must(failPitch(round, 'B')).round
    round = must(failPitch(round, 'B')).round
    expect(currentPlayer(round)).toBe('A')
    expect(round.players.B).toMatchObject({ cutInUsed: true, pitchesUsed: 0 })
  })

  it('works before the final pitch, and is refused after the round', () => {
    let round = withPlayers({ pitchesUsed: 3 }, { pitchesUsed: 2 })
    round = pitch(must(cutIn(round, 'A')).round, 'A')
    expect(round.result).toBeNull()
    round = pitch(round, 'B')
    expect(round.result).not.toBeNull()
    expect(cutIn(round, 'B')).toEqual({ ok: false, error: 'roundOver' })
  })
})

describe('decision when all pitches are used', () => {
  const walkedAway = { outcome: 'walkedAway' }

  it('buys from the higher interest, even at a higher price', () => {
    const round = withPlayers({ interest: 60, price: 9 }, { interest: 59, price: 3 })
    expect(decideRound(round)).toEqual({
      outcome: 'sold',
      how: 'decision',
      winner: 'A',
      price: 9,
      profit: 7,
    })
  })

  it('needs at least 50 interest', () => {
    expect(decideRound(withPlayers({ interest: 50, price: 5 }))).toMatchObject({ winner: 'A' })
    expect(decideRound(withPlayers({ interest: 49, price: 5 }))).toEqual(walkedAway)
  })

  it('walks away if the favourite is over budget or named no price', () => {
    const rival = { interest: 60, price: 5 }
    expect(decideRound(withPlayers({ interest: 80, price: 10 }, rival))).toEqual(walkedAway)
    expect(decideRound(withPlayers({ interest: 80 }, rival))).toEqual(walkedAway)
  })

  it('breaks an interest tie by lower price, and any price beats none', () => {
    const tie = (a: number | null, b: number | null) =>
      decideRound(withPlayers({ interest: 60, price: a }, { interest: 60, price: b }))
    expect(tie(7, 6)).toMatchObject({ winner: 'B', price: 6 })
    expect(tie(null, 6)).toMatchObject({ winner: 'B', price: 6 })
    expect(tie(null, null)).toEqual(walkedAway)
  })

  it('breaks a full tie by who reached that interest first, in real play', () => {
    // B reaches 60 on their first pitch. A only gets there on their last.
    let round = pitch(newRound(), 'A', 0, 6)
    round = pitch(round, 'B', 20, 6)
    round = pitch(round, 'A')
    round = pitch(round, 'B')
    round = pitch(round, 'A', 20)
    round = pitch(round, 'B')
    expect(round.players.A.interest).toBe(round.players.B.interest)
    expect(round.result).toMatchObject({ outcome: 'sold', how: 'decision', winner: 'B' })
  })
})
