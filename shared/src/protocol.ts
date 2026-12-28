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
  /** Returns to a one-laptop game after a refresh. */
  | { type: 'join'; code: string }
  | { type: 'createOnline'; mode: MatchMode; touristId?: TouristId }
  /** Takes the free stall in a two-device game, or with `key` returns to the stall you had. */
  | { type: 'joinOnline'; code: string; key?: string }
  /** Gives up a stall in a two-device game for good. */
  | { type: 'leave' }
  /** Asks for a pass to the live voice channel. The browser picks its own `uid`. */
  | { type: 'voiceToken'; uid: number }
  /** The words so far of the pitch being spoken, for the rival's subtitles. */
  | { type: 'live'; text: string }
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

export type ServerError =
  | RuleError
  | 'roomNotFound'
  | 'badMessage'
  | 'notNow'
  /** Nobody is waiting under that code. */
  | 'wrongCode'
  | 'roomFull'
  /** The rival is away, so the game is on hold. */
  | 'paused'
  /** The same stall was opened in another tab. */
  | 'replaced'
  /** Too many games or wrong codes from one address. */
  | 'slowDown'

/** What a browser needs to enter the live voice channel. The token is short-lived. */
export interface VoiceGrant {
  appId: string
  channel: string
  token: string
}

/** `away`: lost connection, place held. `gone`: not coming back. */
export type SeatState = 'empty' | 'here' | 'away' | 'gone'

/** The part of the view that only two-device games have. */
export interface OnlineView {
  /** The stall of the browser that receives this. */
  you: PlayerId
  seats: PerPlayer<SeatState>
  /** How much longer an `away` player's place is held, or null. */
  holdMs: number | null
  /** Who has finished reading the feedback. */
  ready: PerPlayer<boolean>
  /** The tourist line that a voice in the Agora channel says, or null if the browser should say it. */
  agentLine: number | null
}

export type ServerMessage =
  | { type: 'state'; view: GameView }
  | { type: 'error'; error: ServerError }
  /** The secret that lets this browser return to its stall. Never sent to the rival. */
  | { type: 'seat'; key: string }
  /** Null when the server has no Agora keys. */
  | { type: 'voice'; grant: VoiceGrant | null }
  | { type: 'live'; player: PlayerId; text: string }
  /** Sent every few seconds, so a browser can tell that its connection has died. */
  | { type: 'beat' }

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

/** Lets the stamp and its sound land before the tourist talks over them. */
export function momentPauseMs(moment: Moment): number {
  if (moment.kind === 'sold') return 1500
  if (moment.kind === 'chotFailed') return 1400
  return 0
}

/** Users of the voice channel from here on belong to the server. Browsers must pick a lower number. */
export const FIRST_RESERVED_UID = 2_000_000_000
/** The tourist's voice. */
export const AGENT_UID = FIRST_RESERVED_UID + 1
/** Never in the channel. The agent listens to this user, and so to nobody. */
export const NOBODY_UID = FIRST_RESERVED_UID + 2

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
  /** Null in one-laptop mode. */
  online: OnlineView | null
}
