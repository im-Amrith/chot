import {
  CHOT_FAIL_PENALTY,
  CUT_IN_SECONDS,
  PITCH_SECONDS,
  advanceMatch,
  applyPitch,
  awardBonus,
  buildFeedback,
  chot,
  chotBlockedBy,
  createMatch,
  currentPlayer,
  cutIn,
  cutInBlockedBy,
  failPitch,
  otherPlayer,
} from '@chot/shared'
import type {
  BetterTry,
  ClientMessage,
  Emotion,
  GamePhase,
  GameView,
  MatchMode,
  MatchState,
  Moment,
  PerPlayer,
  PitchRecord,
  PlayerId,
  PlayerView,
  RoundState,
  ServerError,
  Tourist,
  TouristLine,
} from '@chot/shared'
import type { HistoryEntry, PitchContext, TouristBrain } from './brain'
import { EMOTIONS, type Situation } from './lines'
import { fallbackJudgement, scriptedLine } from './mockBrain'
import { matchImprovement } from './sayAgain'

type MomentDetails = Moment extends infer M ? (M extends Moment ? Omit<M, 'id'> : never) : never

/** Messages about the game itself. The rest are about connections, and never reach a room. */
export type RoomMessage = Exclude<
  ClientMessage,
  { type: 'create' | 'join' | 'createOnline' | 'joinOnline' | 'leave' | 'voiceToken' | 'live' }
>

const noTries = (): PerPlayer<BetterTry> => ({
  A: { won: null, heard: null, tries: 0 },
  B: { won: null, heard: null, tries: 0 },
})

/** Extra time for the last words to be transcribed before a silent recording is dropped. */
const RECORDING_GRACE_MS = 5000
/** The tourist seems to think for at least this long, even with the instant mock. */
const MIN_THINKING_MS = 700

/** The longest a line should take to say, including a pause for a big moment. Used if no client reports that it has finished. */
export function maxLineMs(text: string): number {
  return 4500 + text.split(/\s+/).length * 600
}

/** One game. Owns all state and guarantees that every phase can move on. */
export class Room {
  private phase: GamePhase = 'lobby'
  private match: MatchState
  private line: TouristLine | null = null
  private lineCount = 0
  private history: HistoryEntry[] = []
  /** Every pitch of the match, by round. */
  private pitches: PitchRecord[][] = []
  private better = noTries()
  private lastPitch: GameView['lastPitch'] = null
  private lastChange: GameView['lastChange'] = null
  private moment: Moment | null = null
  private momentCount = 0
  private notice: GameView['notice'] = null
  /** True while the last reply was scripted because the AI failed. */
  private aiFailed = false
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(
    readonly code: string,
    private readonly mode: MatchMode,
    tourists: Tourist[],
    private readonly brain: TouristBrain,
    private readonly onChange: () => void,
  ) {
    this.match = createMatch(tourists)
  }

  /** Runs a client's request. Returns why it was refused, or null. */
  handle(message: RoomMessage): ServerError | null {
    switch (message.type) {
      case 'start':
        if (this.phase !== 'lobby') return 'notNow'
        this.startRound()
        return null

      case 'recordStart':
        if (this.phase !== 'waiting') return 'notNow'
        if (currentPlayer(this.round) !== message.player) return 'notYourTurn'
        this.notice = null
        this.enter('recording')
        this.after(this.pitchSeconds * 1000 + RECORDING_GRACE_MS, () => this.cancelRecording())
        return null

      case 'recordCancel':
        // May arrive late, after the server has already moved on. That is fine.
        if (currentPlayer(this.round) === message.player) this.cancelRecording()
        return null

      case 'pitch':
        if (this.phase !== 'waiting' && this.phase !== 'recording') return 'notNow'
        if (currentPlayer(this.round) !== message.player) return 'notYourTurn'
        this.receivePitch(message.player, message.transcript.trim())
        return null

      case 'chot':
        return this.tryChot(message.player)

      case 'cutIn': {
        if (this.phase !== 'waiting') return 'notNow'
        const result = cutIn(this.round, message.player)
        if (!result.ok) return result.error
        this.notice = null
        this.setRound(result.round)
        this.stage({ kind: 'cutIn', player: message.player })
        this.onChange()
        return null
      }

      case 'lineDone':
        if (message.lineId === this.line?.id && (this.phase === 'intro' || this.phase === 'reply')) {
          this.afterLine()
        }
        return null

      case 'sayBetter':
        return this.sayBetter(message.player, message.transcript.trim())

      case 'next':
        if (this.phase !== 'roundEnd') return 'notNow'
        this.match = advanceMatch(this.match)
        if (this.match.winner) {
          this.line = null
          this.enter('matchEnd')
        } else this.startRound()
        return null
    }
  }

  /** Puts the turn back to waiting at no cost, for example if the recording client disappears. */
  cancelRecording(): void {
    if (this.phase === 'recording') this.enter('waiting')
  }

  dispose(): void {
    clearTimeout(this.timer)
  }

  /** Built field by field so the hidden budget can never slip through. */
  view(): GameView {
    const { round, match } = this
    const tourist = this.tourist
    const player = (id: PlayerId): PlayerView => ({
      interest: round.players[id].interest,
      price: round.players[id].price,
      pitchesUsed: round.players[id].pitchesUsed,
      cutInUsed: round.players[id].cutInUsed,
      chotBlockedBy: chotBlockedBy(round, id),
      cutInBlockedBy: cutInBlockedBy(round, id),
    })
    return {
      code: this.code,
      mode: this.mode,
      phase: this.phase,
      roundNumber: match.winner ? match.results.length : match.results.length + 1,
      roundCount: match.tourists.length,
      tourist: {
        id: tourist.id,
        name: tourist.name,
        personality: tourist.personality,
        itemName: tourist.item.name,
        itemCost: tourist.item.cost,
      },
      players: { A: player('A'), B: player('B') },
      currentPlayer: currentPlayer(round),
      isCutIn: round.cutInBy !== null,
      pitchSeconds: this.pitchSeconds,
      line: this.line,
      lastPitch: this.lastPitch,
      lastChange: this.lastChange,
      moment: this.moment,
      notice: this.notice,
      result: round.result,
      feedback: this.feedback(),
      better: this.better,
      totals: match.totals,
      bonuses: match.bonuses,
      winner: match.winner,
      ai: this.brain.isMock ? 'mock' : this.aiFailed ? 'failing' : 'live',
      online: null,
    }
  }

  private feedback(): GameView['feedback'] {
    if (this.phase === 'roundEnd') {
      const pitches = this.pitches.at(-1) ?? []
      return { A: buildFeedback(pitches, 'A'), B: buildFeedback(pitches, 'B') }
    }
    if (this.phase === 'matchEnd') {
      const pitches = this.pitches.flat()
      return { A: buildFeedback(pitches, 'A'), B: buildFeedback(pitches, 'B') }
    }
    return null
  }

  private sayBetter(player: PlayerId, transcript: string): ServerError | null {
    if (this.phase !== 'roundEnd' || this.better[player].won !== null) return 'notNow'
    // Hearing nothing is not a try.
    if (transcript === '') return null
    const { improvements } = buildFeedback(this.pitches.at(-1) ?? [], player)
    const won = matchImprovement(transcript, improvements)
    if (won !== null) this.match = awardBonus(this.match, player)
    this.better = {
      ...this.better,
      [player]: { won, heard: won === null ? transcript : null, tries: this.better[player].tries + 1 },
    }
    this.onChange()
    return null
  }

  private get round(): RoundState {
    return this.match.round
  }

  private get tourist(): Tourist {
    const tourist = this.match.tourists.find((t) => t.id === this.round.touristId)
    if (!tourist) throw new Error(`Unknown tourist ${this.round.touristId}`)
    return tourist
  }

  private get pitchSeconds(): number {
    return this.round.cutInBy ? CUT_IN_SECONDS : PITCH_SECONDS
  }

  private setRound(round: RoundState): void {
    this.match = { ...this.match, round }
  }

  /** Changes phase, stops the old phase's timer and tells the clients. */
  private enter(phase: GamePhase): void {
    clearTimeout(this.timer)
    this.phase = phase
    this.onChange()
  }

  private after(ms: number, run: () => void): void {
    clearTimeout(this.timer)
    this.timer = setTimeout(run, ms)
  }

  private startRound(): void {
    this.history = []
    this.pitches.push([])
    this.better = noTries()
    this.lastPitch = null
    this.lastChange = null
    this.notice = null
    this.sayScripted('intro', 'opening')
  }

  /** Enters a phase with a new tourist line. Intro and reply move on when it has been spoken. */
  private say(phase: 'intro' | 'reply' | 'roundEnd', text: string, emotion: Emotion): void {
    this.line = { id: ++this.lineCount, text, emotion }
    this.history.push({ speaker: 'tourist', text })
    this.enter(phase)
    if (phase !== 'roundEnd') this.after(maxLineMs(text), () => this.afterLine())
  }

  private sayScripted(
    phase: 'intro' | 'reply' | 'roundEnd',
    situation: Situation,
    player: PlayerId = 'A',
  ): void {
    const { players } = this.round
    const text = scriptedLine({
      touristId: this.round.touristId,
      situation,
      player,
      price: players[player].price,
      rivalPrice: players[otherPlayer(player)].price,
      history: this.history,
    })
    this.say(phase, text, EMOTIONS[situation])
  }

  private stage(details: MomentDetails): void {
    this.moment = { id: ++this.momentCount, ...details }
  }

  private afterLine(): void {
    if (this.round.result) this.endRound()
    else this.enter('waiting')
  }

  private endRound(): void {
    const { result } = this.round
    if (result?.outcome === 'sold') {
      this.stage({ kind: 'sold', player: result.winner, how: result.how })
      this.sayScripted('roundEnd', result.how === 'chot' ? 'soldChot' : 'soldDecision', result.winner)
    } else {
      this.stage({ kind: 'walkAway' })
      this.sayScripted('roundEnd', 'walkAway')
    }
  }

  private tryChot(player: PlayerId): ServerError | null {
    if (this.phase !== 'waiting') return 'notNow'
    const before = this.round.players[player]
    const result = chot(this.round, player)
    if (!result.ok) return result.error

    this.notice = null
    this.setRound(result.round)
    if (result.sold) {
      this.endRound()
      return null
    }
    this.lastChange = { player, delta: -Math.min(CHOT_FAIL_PENALTY, before.interest) }
    const tooExpensive = before.price !== null && before.price > this.round.budget
    this.stage({ kind: 'chotFailed', player, reason: tooExpensive ? 'price' : 'interest' })
    this.sayScripted('reply', tooExpensive ? 'refusePrice' : 'refuseUnsure', player)
    return null
  }

  private receivePitch(player: PlayerId, transcript: string): void {
    if (transcript === '') {
      const result = failPitch(this.round, player)
      if (!result.ok) return
      this.setRound(result.round)
      this.notice = result.canRetry ? 'retry' : 'pitchLost'
      this.afterLine()
      return
    }
    this.notice = null
    this.lastPitch = { player, transcript }
    this.enter('judging')
    void this.judge(player, transcript)
  }

  private async judge(player: PlayerId, transcript: string): Promise<void> {
    const context: PitchContext = {
      tourist: this.tourist,
      player,
      transcript,
      players: this.round.players,
      history: [...this.history],
    }
    const pause = new Promise((resolve) => setTimeout(resolve, MIN_THINKING_MS))
    let failed = false
    const judgement = await this.brain.judge(context).catch((error: unknown) => {
      console.error('AI failed, using a scripted reply:', error instanceof Error ? error.message : error)
      failed = true
      return fallbackJudgement(context)
    })
    await pause
    this.aiFailed = failed
    this.history.push({ speaker: player, text: transcript })

    const before = this.round.players[player].interest
    const result = applyPitch(this.round, player, judgement, judgement.offerPrice)
    if (result.ok) {
      this.setRound(result.round)
      this.pitches.at(-1)?.push({ player, transcript, scores: failed ? null : judgement, tip: judgement.tip })
      this.lastChange = { player, delta: result.round.players[player].interest - before }
    }
    this.say('reply', judgement.reply, judgement.emotion)
  }
}
