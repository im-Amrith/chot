import {
  CHOT_FAIL_PENALTY,
  CHOT_MIN_INTEREST,
  DECISION_MIN_INTEREST,
  MAX_PITCHES,
  START_INTEREST,
} from './constants'
import { clampInterest, interestDelta, profit, roundMoney } from './scoring'
import type {
  ActionResult,
  PitchScores,
  PlayerId,
  PlayerRound,
  RoundResult,
  RoundState,
  RuleError,
  Tourist,
} from './types'

export function otherPlayer(player: PlayerId): PlayerId {
  return player === 'A' ? 'B' : 'A'
}

export function createRound(tourist: Tourist, starter: PlayerId): RoundState {
  const player = (): PlayerRound => ({
    interest: START_INTEREST,
    interestSince: 0,
    price: null,
    pitchesUsed: 0,
    cutInUsed: false,
  })
  return {
    touristId: tourist.id,
    budget: tourist.budget,
    itemCost: tourist.item.cost,
    starter,
    players: { A: player(), B: player() },
    cutInBy: null,
    retryUsed: false,
    step: 0,
    result: null,
  }
}

/** Whose pitch the game is waiting for, including a Chen ngang!. Null when the round is over. */
export function currentPlayer(round: RoundState): PlayerId | null {
  if (round.result) return null
  if (round.cutInBy) return round.cutInBy
  const used = round.players.A.pitchesUsed + round.players.B.pitchesUsed
  return used % 2 === 0 ? round.starter : otherPlayer(round.starter)
}

function refuse(error: RuleError): { ok: false; error: RuleError } {
  return { ok: false, error }
}

function withPlayer(round: RoundState, id: PlayerId, change: Partial<PlayerRound>): RoundState {
  return { ...round, players: { ...round.players, [id]: { ...round.players[id], ...change } } }
}

function changeInterest(round: RoundState, id: PlayerId, delta: number): RoundState {
  const step = round.step + 1
  const before = round.players[id].interest
  const interest = clampInterest(before + delta)
  const next = { ...round, step }
  return interest === before ? next : withPlayer(next, id, { interest, interestSince: step })
}

/** Uses up the current pitch, and ends the round if it was the last one. */
function finishPitch(round: RoundState, player: PlayerId): RoundState {
  let next: RoundState = { ...round, cutInBy: null, retryUsed: false }
  if (round.cutInBy === null) {
    next = withPlayer(next, player, { pitchesUsed: round.players[player].pitchesUsed + 1 })
  }
  const { A, B } = next.players
  const allUsed = A.pitchesUsed >= MAX_PITCHES && B.pitchesUsed >= MAX_PITCHES
  return allUsed ? { ...next, result: decideRound(next) } : next
}

/** Applies a judged pitch. An invalid or null `offerPrice` keeps the previous price. */
export function applyPitch(
  round: RoundState,
  player: PlayerId,
  scores: PitchScores,
  offerPrice: number | null,
): ActionResult<{ delta: number }> {
  if (round.result) return refuse('roundOver')
  if (currentPlayer(round) !== player) return refuse('notYourTurn')

  const delta = interestDelta(scores)
  let next = changeInterest(round, player, delta)
  if (offerPrice !== null && Number.isFinite(offerPrice) && offerPrice >= 0) {
    next = withPlayer(next, player, { price: roundMoney(offerPrice) })
  }
  return { ok: true, round: finishPitch(next, player), delta }
}

/**
 * An empty or failed transcript. The first time, the player may simply try again.
 * The second time in a row, the pitch is lost with no score, so the round cannot get stuck.
 */
export function failPitch(
  round: RoundState,
  player: PlayerId,
): ActionResult<{ canRetry: boolean }> {
  if (round.result) return refuse('roundOver')
  if (currentPlayer(round) !== player) return refuse('notYourTurn')
  if (!round.retryUsed) return { ok: true, round: { ...round, retryUsed: true }, canRetry: true }
  return { ok: true, round: finishPitch(round, player), canRetry: false }
}

/** Why this player cannot press Chốt! now, or null if they can. Also drives the button state. */
export function chotBlockedBy(round: RoundState, player: PlayerId): RuleError | null {
  if (round.result) return 'roundOver'
  if (round.players[player].price === null) return 'noPrice'
  return null
}

/** Chốt! Allowed on either player's turn. Never uses up a pitch. */
export function chot(round: RoundState, player: PlayerId): ActionResult<{ sold: boolean }> {
  const blocked = chotBlockedBy(round, player)
  if (blocked) return refuse(blocked)

  const { interest, price } = round.players[player]
  if (price !== null && interest >= CHOT_MIN_INTEREST && price <= round.budget) {
    const result = sale(round, player, price, 'chot')
    return { ok: true, round: { ...round, cutInBy: null, result }, sold: true }
  }
  return { ok: true, round: changeInterest(round, player, -CHOT_FAIL_PENALTY), sold: false }
}

/** Why this player cannot use Chen ngang! now, or null if they can. Also drives the button state. */
export function cutInBlockedBy(round: RoundState, player: PlayerId): RuleError | null {
  if (round.result) return 'roundOver'
  if (round.players[player].cutInUsed) return 'cutInAlreadyUsed'
  if (round.cutInBy) return 'cutInPending'
  if (currentPlayer(round) === player) return 'cutInOnOwnTurn'
  return null
}

/** Chen ngang! The player takes an extra pitch, then the rival's turn resumes. */
export function cutIn(round: RoundState, player: PlayerId): ActionResult {
  const blocked = cutInBlockedBy(round, player)
  if (blocked) return refuse(blocked)
  const next = withPlayer(round, player, { cutInUsed: true })
  // A new speaker gets their own free retry.
  return { ok: true, round: { ...next, cutInBy: player, retryUsed: false } }
}

function sale(
  round: RoundState,
  winner: PlayerId,
  price: number,
  how: 'chot' | 'decision',
): RoundResult {
  return { outcome: 'sold', how, winner, price, profit: profit(price, round.itemCost) }
}

/** The favourite once all pitches are used: interest, then lower price, then who got there first. */
function favourite(round: RoundState): PlayerId {
  const { A, B } = round.players
  if (A.interest !== B.interest) return A.interest > B.interest ? 'A' : 'B'
  const priceA = A.price ?? Infinity
  const priceB = B.price ?? Infinity
  if (priceA !== priceB) return priceA < priceB ? 'A' : 'B'
  if (A.interestSince !== B.interestSince) return A.interestSince < B.interestSince ? 'A' : 'B'
  return round.starter
}

/** The tourist's decision when nobody has closed. Only the favourite is considered. */
export function decideRound(round: RoundState): RoundResult {
  const winner = favourite(round)
  const { interest, price } = round.players[winner]
  if (interest < DECISION_MIN_INTEREST || price === null || price > round.budget) {
    return { outcome: 'walkedAway' }
  }
  return sale(round, winner, price, 'decision')
}
