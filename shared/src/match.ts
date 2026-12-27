import { SAY_IT_BETTER_BONUS } from './constants'
import { createRound, otherPlayer } from './round'
import { roundMoney } from './scoring'
import type { MatchState, PerPlayer, PlayerId, RoundResult, Tourist } from './types'

/** The starting player swaps each round. */
export function starterForRound(firstStarter: PlayerId, roundIndex: number): PlayerId {
  return roundIndex % 2 === 0 ? firstStarter : otherPlayer(firstStarter)
}

export function matchTotals(
  results: RoundResult[],
  bonuses: PerPlayer<number> = { A: 0, B: 0 },
): PerPlayer<number> {
  const totals = { ...bonuses }
  for (const result of results) {
    if (result.outcome === 'sold') {
      totals[result.winner] = roundMoney(totals[result.winner] + result.profit)
    }
  }
  return totals
}

export function matchWinner(totals: PerPlayer<number>): PlayerId | 'draw' {
  if (totals.A === totals.B) return 'draw'
  return totals.A > totals.B ? 'A' : 'B'
}

/** Pass 1 tourist for a Quick round or 3 for a full match. */
export function createMatch(tourists: Tourist[], firstStarter: PlayerId = 'A'): MatchState {
  const first = tourists[0]
  if (!first) throw new Error('A match needs at least one tourist')
  return {
    tourists,
    firstStarter,
    round: createRound(first, firstStarter),
    results: [],
    bonuses: { A: 0, B: 0 },
    bonusTaken: { A: false, B: false },
    totals: { A: 0, B: 0 },
    winner: null,
  }
}

/**
 * Banks the finished round, then sets up the next one or ends the match.
 * Does nothing if the round is still running or the match is over.
 */
export function advanceMatch(match: MatchState): MatchState {
  if (!match.round.result || match.winner) return match
  const results = [...match.results, match.round.result]
  const totals = matchTotals(results, match.bonuses)
  const tourist = match.tourists[results.length]
  if (!tourist) return { ...match, results, totals, winner: matchWinner(totals) }
  const round = createRound(tourist, starterForRound(match.firstStarter, results.length))
  return { ...match, results, totals, round, bonusTaken: { A: false, B: false } }
}

/** Pays the "Say it better" bonus once the round is over. It reaches the totals with the round's profit. */
export function awardBonus(match: MatchState, player: PlayerId): MatchState {
  if (!match.round.result || match.winner || match.bonusTaken[player]) return match
  return {
    ...match,
    bonuses: { ...match.bonuses, [player]: match.bonuses[player] + SAY_IT_BETTER_BONUS },
    bonusTaken: { ...match.bonusTaken, [player]: true },
  }
}
