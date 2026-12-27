export type PlayerId = 'A' | 'B'
export type PerPlayer<T> = Record<PlayerId, T>

/** Room-level state machine. The server owns it and only calls the round rules in `waiting` or `judging`. */
export type GamePhase =
  | 'lobby'
  | 'intro'
  | 'waiting'
  | 'recording'
  | 'judging'
  | 'reply'
  | 'roundEnd'
  | 'matchEnd'

export type TouristId = 'backpacker' | 'grandpa' | 'influencer'

export interface Tourist {
  id: TouristId
  name: string
  personality: string
  likes: string
  hates: string
  /** Hidden from players. Never send to a client. */
  budget: number
  /** Loose price feelings for the AI, which is never told the budget. Keep them away from it. */
  priceSense: { fair: number; outrageous: number }
  item: { name: string; cost: number }
}

/** Raw AI scores: clarity, politeness and persuasion 0-10, personaFit -10 to 10. */
export interface PitchScores {
  clarity: number
  politeness: number
  persuasion: number
  personaFit: number
}

export interface PlayerRound {
  interest: number
  /** Value of `RoundState.step` when interest last changed. Breaks ties. */
  interestSince: number
  /** Latest offered price in USD, or null if none yet. */
  price: number | null
  /** Regular pitches used. Chen ngang! pitches are extra and not counted. */
  pitchesUsed: number
  cutInUsed: boolean
}

export type RoundResult =
  | {
      outcome: 'sold'
      /** `chot`: closed with Chốt!. `decision`: the tourist chose after all pitches. */
      how: 'chot' | 'decision'
      winner: PlayerId
      price: number
      profit: number
    }
  | { outcome: 'walkedAway' }

export interface RoundState {
  touristId: TouristId
  /** Hidden from players. Strip before sending state to a client. */
  budget: number
  itemCost: number
  starter: PlayerId
  players: PerPlayer<PlayerRound>
  /** Player whose Chen ngang! pitch is being waited for, if any. */
  cutInBy: PlayerId | null
  /** True once the current pitch has had its one free retry. */
  retryUsed: boolean
  /** Increases with every event that can change interest. */
  step: number
  /** Null while the round is running. */
  result: RoundResult | null
}

export type RuleError =
  | 'roundOver'
  | 'notYourTurn'
  | 'noPrice'
  | 'cutInOnOwnTurn'
  | 'cutInAlreadyUsed'
  | 'cutInPending'

/** Every player action either succeeds with extra data or is refused, leaving state unchanged. */
export type ActionResult<T = object> =
  | ({ ok: true; round: RoundState } & T)
  | { ok: false; error: RuleError }

export interface MatchState {
  /** One tourist per round: 1 for a Quick round, 3 for a full match. */
  tourists: Tourist[]
  firstStarter: PlayerId
  /** The round being played, or the last one once the match is over. */
  round: RoundState
  /** Results of finished rounds, in order. */
  results: RoundResult[]
  /** "Say it better" money for the whole match, including the current round. */
  bonuses: PerPlayer<number>
  /** Who has already had this round's bonus. */
  bonusTaken: PerPlayer<boolean>
  totals: PerPlayer<number>
  /** Null until every round is finished. */
  winner: PlayerId | 'draw' | null
}
