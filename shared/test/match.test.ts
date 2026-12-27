import { describe, expect, it } from 'vitest'
import { advanceMatch, awardBonus, chot, createMatch, matchTotals, matchWinner } from '../src/index'
import { TOURISTS } from '../src/tourists'
import type { MatchState, PlayerId, RoundResult } from '../src/index'

const all = [TOURISTS.backpacker, TOURISTS.grandpa, TOURISTS.influencer]

/** Closes the current round for `player` at `price` using the real Chốt! rule. */
function close(match: MatchState, player: PlayerId, price: number): MatchState {
  const { round } = match
  const ready = {
    ...round,
    players: { ...round.players, [player]: { ...round.players[player], interest: 80, price } },
  }
  const result = chot(ready, player)
  if (!result.ok || !result.sold) throw new Error('expected a sale')
  return { ...match, round: result.round }
}

const sold = (winner: PlayerId, profit: number): RoundResult => ({
  outcome: 'sold',
  how: 'chot',
  winner,
  price: 0,
  profit,
})

describe('match', () => {
  it('plays 3 tourists, swaps the starter and totals the profit', () => {
    let match = createMatch(all)
    expect(match.round).toMatchObject({ touristId: 'backpacker', starter: 'A' })
    match = advanceMatch(close(match, 'A', 8)) // +6
    expect(match.round).toMatchObject({ touristId: 'grandpa', starter: 'B', result: null })
    match = advanceMatch(close(match, 'B', 15)) // +10
    expect(match.round).toMatchObject({ touristId: 'influencer', starter: 'A' })
    expect(match.winner).toBeNull()
    match = advanceMatch(close(match, 'A', 9)) // +5
    expect(match).toMatchObject({ totals: { A: 11, B: 10 }, winner: 'A' })
    expect(match.results).toHaveLength(3)
  })

  it('ends a Quick round after 1 tourist', () => {
    const match = advanceMatch(close(createMatch([TOURISTS.grandpa], 'B'), 'B', 16))
    expect(match).toMatchObject({ totals: { A: 0, B: 11 }, winner: 'B' })
  })

  it('does not advance a running round, or bank a finished match twice', () => {
    const running = createMatch(all)
    expect(advanceMatch(running)).toBe(running)
    const done = advanceMatch(close(createMatch([TOURISTS.backpacker]), 'A', 5))
    expect(advanceMatch(done)).toBe(done)
  })

  it('loses the match by selling below cost, even against no sales', () => {
    const match = advanceMatch(close(createMatch([TOURISTS.backpacker]), 'A', 1))
    expect(match).toMatchObject({ totals: { A: -1, B: 0 }, winner: 'B' })
  })

  it('earns nothing when the tourist walks away, and can be a draw', () => {
    expect(matchTotals([{ outcome: 'walkedAway' }, sold('A', 3), sold('B', 3)])).toEqual({ A: 3, B: 3 })
    expect(matchWinner({ A: 3, B: 3 })).toBe('draw')
  })

  it('pays the bonus once per player per round, and only after the round', () => {
    let match = createMatch(all)
    expect(awardBonus(match, 'A')).toBe(match)
    match = awardBonus(close(match, 'B', 5), 'A')
    expect(awardBonus(match, 'A')).toBe(match)
    match = advanceMatch(match)
    expect(match.totals).toEqual({ A: 1, B: 3 })
    match = advanceMatch(awardBonus(awardBonus(close(match, 'A', 6), 'A'), 'B'))
    expect(match.totals).toEqual({ A: 3, B: 4 })
    match = advanceMatch(close(match, 'A', 5))
    expect(match).toMatchObject({ totals: { A: 4, B: 4 }, winner: 'draw' })
    expect(awardBonus(match, 'A')).toBe(match)
  })

  it('needs at least one tourist', () => {
    expect(() => createMatch([])).toThrow()
  })
})
