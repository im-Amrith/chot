import type { Feedback } from './feedback'
import type {
  GamePhase,
  PerPlayer,
  PlayerId,
  RoundResult,
  RuleError,
  TouristId,
} from './types'

export type MatchMode = 'quick' | 'full'

export type Emotion = 'happy' | 'amused' | 'confused' | 'annoyed' | 'shocked' | 'bored'

/** What a client may ask for. The server decides what happens. */
export type ClientMessage =
  /** `touristId` picks the Quick round tourist. Ignored for a full match. */
  | { type: 'create'; mode: MatchMode; touristId?: TouristId }
  | { type: 'join'; code: string }
  | { type: 'start' }
  | { type: 'recordStart'; player: PlayerId }
  /** The mic failed or the key was only tapped. Costs nothing. */
  | { type: 'recordCancel'; player: PlayerId }
  /** Ends a recording, or arrives on its own from the text box. */
  | { type: 'pitch'; player: PlayerId; transcript: string }
  | { type: 'chot'; player: PlayerId }
  | { type: 'cutIn'; player: PlayerId }
  /** The client has finished speaking this tourist line. */
  | { type: 'lineDone'; lineId: number }
  /** An attempt at one of the player's improved sentences, after the round. */
  | { type: 'sayBetter'; player: PlayerId; transcript: string }
  | { type: 'next' }

export type ServerError = RuleError | 'roomNotFound' | 'badMessage' | 'notNow'

export type ServerMessage =
  | { type: 'state'; view: GameView }
  | { type: 'error'; error: ServerError }

export interface TouristLine {
  id: number
  text: string
  emotion: Emotion
}

/** A big event for the client to stage once. `id` increases with every event in the room. */
export type Moment = { id: number } & (
  | { kind: 'sold'; player: PlayerId; how: 'chot' | 'decision' }
  | { kind: 'chotFailed'; player: PlayerId; reason: 'price' | 'interest' }
  | { kind: 'cutIn'; player: PlayerId }
  | { kind: 'walkAway' }
)

export interface PlayerView {
  interest: number
  price: number | null
  pitchesUsed: number
  cutInUsed: boolean
  /** Why each special move is unavailable, or null if the rules allow it now. */
  chotBlockedBy: RuleError | null
  cutInBlockedBy: RuleError | null
}

/** A player's go at "Say it better". */
export interface BetterTry {
  /** Which improvement earned the bonus, or null so far. */
  won: number | null
  /** What we heard on the last try that was not close enough. */
  heard: string | null
  tries: number
}

/** Everything a client may see. Must never include the hidden budget. */
export interface GameView {
  code: string
  mode: MatchMode
  phase: GamePhase
  roundNumber: number
  roundCount: number
  tourist: { id: TouristId; name: string; personality: string; itemName: string; itemCost: number }
  players: PerPlayer<PlayerView>
  /** Whose pitch it is, or null when the round is over. */
  currentPlayer: PlayerId | null
  /** True when the current pitch is a Chen ngang!. */
  isCutIn: boolean
  /** Longest allowed recording for the current pitch. */
  pitchSeconds: number
  line: TouristLine | null
  /** The last thing a player said this round. */
  lastPitch: { player: PlayerId; transcript: string } | null
  /** The last interest change this round. */
  lastChange: { player: PlayerId; delta: number } | null
  moment: Moment | null
  notice: 'retry' | 'pitchLost' | null
  result: RoundResult | null
  /** About this round at `roundEnd`, about the whole match at `matchEnd`, otherwise null. */
  feedback: PerPlayer<Feedback> | null
  better: PerPlayer<BetterTry>
  totals: PerPlayer<number>
  /** The part of the money that came from "Say it better". */
  bonuses: PerPlayer<number>
  winner: PlayerId | 'draw' | null
  /** `mock`: no API key. `failing`: the last reply was scripted because the AI did not answer. */
  ai: 'live' | 'mock' | 'failing'
}
