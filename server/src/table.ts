import { randomBytes } from 'node:crypto'
import { REJOIN_SECONDS, otherPlayer } from '@chot/shared'
import type {
  ClientMessage,
  GameView,
  MatchMode,
  PerPlayer,
  PlayerId,
  SeatState,
  ServerError,
  ServerMessage,
  Tourist,
} from '@chot/shared'
import type { TouristBrain } from './brain'
import { Room, type RoomMessage } from './room'
import { RoundVoice, type AgentService } from './touristAgent'

/** One connected browser. */
export interface Client {
  send(message: ServerMessage): void
}

interface Seat {
  state: SeatState
  key: string
  client: Client | null
  awaySince: number
  hold?: ReturnType<typeof setTimeout>
}

/** Once one player is ready to move on, the other gets this long to finish reading. */
const READY_MS = 45_000

const newKey = () => randomBytes(16).toString('hex')
const PLAYERS: PlayerId[] = ['A', 'B']

/** A room shared by two browsers. Decides who sits where, and lets each act only for their own stall. */
export class Table {
  readonly room: Room
  /** Unguessable, so knowing the room code is not enough to listen in. */
  readonly channel: string
  private readonly seats: PerPlayer<Seat>
  private readonly ready = new Set<PlayerId>()
  private readyTimer: ReturnType<typeof setTimeout> | undefined
  /** Whose browser has finished speaking the current tourist line. */
  private heard = { lineId: 0, by: new Set<PlayerId>() }
  private readonly voice: RoundVoice | null

  constructor(
    code: string,
    mode: MatchMode,
    tourists: Tourist[],
    brain: TouristBrain,
    private readonly onEmpty: () => void,
    /** Null when browsers voice the tourist. */
    agents: AgentService | null = null,
  ) {
    const seat = (): Seat => ({ state: 'empty', key: newKey(), client: null, awaySince: 0 })
    this.seats = { A: seat(), B: seat() }
    this.channel = `chot-${code}-${newKey().slice(0, 12)}`
    this.voice = agents && new RoundVoice(agents, this.channel, () => this.broadcast())
    this.room = new Room(code, mode, tourists, brain, () => this.broadcast())
  }

  /** The host sits at A, the rival at B. Null when both stalls are taken. */
  sit(client: Client): PlayerId | null {
    const player = PLAYERS.find((id) => this.seats[id].state === 'empty')
    if (player) this.seatClient(player, client)
    return player ?? null
  }

  /** Back to the same stall. Null when it was not held any longer. */
  comeBack(key: string, client: Client): PlayerId | null {
    const player = PLAYERS.find((id) => this.seats[id].key === key)
    if (!player) return null
    const seat = this.seats[player]
    if (seat.state !== 'here' && seat.state !== 'away') return null
    if (seat.client && seat.client !== client) seat.client.send({ type: 'error', error: 'replaced' })
    // The rest of the current line is theirs to hear, but nobody has to wait for it.
    this.markHeard(player)
    this.seatClient(player, client)
    return player
  }

  /** The connection was lost. The stall is held for a while. */
  drop(client: Client): void {
    const player = this.playerOf(client)
    if (!player) return
    const seat = this.seats[player]
    seat.client = null
    seat.state = 'away'
    seat.awaySince = Date.now()
    seat.hold = setTimeout(() => this.vacate(player), REJOIN_SECONDS * 1000)
    // Gives the turn back if they were in the middle of a pitch.
    this.room.handle({ type: 'recordCancel', player })
    this.finishLine()
    this.broadcast()
  }

  /** The player chose to go. */
  leave(client: Client): void {
    const player = this.playerOf(client)
    if (player) this.vacate(player)
  }

  handle(client: Client, message: RoomMessage): ServerError | null {
    const player = this.playerOf(client)
    if (!player) return 'roomNotFound'
    if ('player' in message && message.player !== player) return 'notYourTurn'

    switch (message.type) {
      case 'lineDone':
        if (message.lineId !== this.room.view().line?.id) return null
        this.markHeard(player)
        this.finishLine()
        return null
      case 'recordCancel':
      case 'sayBetter':
        return this.room.handle(message)
      case 'pitch':
        // One that was already being spoken still counts.
        if (!this.bothHere() && this.room.view().phase !== 'recording') return 'paused'
        return this.room.handle(message)
      case 'start':
        if (player !== 'A') return 'notNow'
        return this.bothHere() ? this.room.handle(message) : 'paused'
      case 'next':
        return this.bothHere() ? this.markReady(player) : 'paused'
      default:
        return this.bothHere() ? this.room.handle(message) : 'paused'
    }
  }

  /** Shows the rival the words of a pitch while it is being spoken. */
  relay(client: Client, text: string): void {
    const player = this.playerOf(client)
    if (!player) return
    const { phase, currentPlayer } = this.room.view()
    if (phase !== 'recording' || currentPlayer !== player) return
    this.seats[otherPlayer(player)].client?.send({ type: 'live', player, text })
  }

  /** True for a browser that has a stall here. */
  has(client: Client): boolean {
    return this.playerOf(client) !== null
  }

  dispose(): void {
    clearTimeout(this.readyTimer)
    for (const id of PLAYERS) clearTimeout(this.seats[id].hold)
    this.voice?.stop()
    this.room.dispose()
  }

  private playerOf(client: Client): PlayerId | null {
    return PLAYERS.find((id) => this.seats[id].client === client) ?? null
  }

  private bothHere(): boolean {
    return PLAYERS.every((id) => this.seats[id].state === 'here')
  }

  private seatClient(player: PlayerId, client: Client): void {
    const seat = this.seats[player]
    clearTimeout(seat.hold)
    seat.client = client
    seat.state = 'here'
    client.send({ type: 'seat', key: seat.key })
    this.broadcast()
  }

  private vacate(player: PlayerId): void {
    const seat = this.seats[player]
    clearTimeout(seat.hold)
    seat.client = null
    // Before the match starts, somebody else may still take the rival's stall.
    seat.state = player === 'B' && this.room.view().phase === 'lobby' ? 'empty' : 'gone'
    seat.key = newKey()
    if (PLAYERS.every((id) => this.seats[id].state === 'empty' || this.seats[id].state === 'gone')) {
      this.onEmpty()
      return
    }
    // The match cannot go on without them, so nothing more will be said.
    if (seat.state === 'gone') this.voice?.stop()
    this.room.handle({ type: 'recordCancel', player })
    this.finishLine()
    this.broadcast()
  }

  private markHeard(player: PlayerId): void {
    const lineId = this.room.view().line?.id ?? 0
    if (this.heard.lineId !== lineId) this.heard = { lineId, by: new Set() }
    this.heard.by.add(player)
  }

  /** Moves on once the tourist has stopped talking on every connected device. */
  private finishLine(): void {
    const lineId = this.room.view().line?.id
    if (lineId === undefined || this.heard.lineId !== lineId) return
    const here = PLAYERS.filter((id) => this.seats[id].state === 'here')
    if (here.length === 0 || !here.every((id) => this.heard.by.has(id))) return
    if (this.room.view().phase === 'roundEnd') this.voice?.stop()
    this.room.handle({ type: 'lineDone', lineId })
  }

  private markReady(player: PlayerId): ServerError | null {
    if (this.room.view().phase !== 'roundEnd') return 'notNow'
    this.ready.add(player)
    if (this.ready.size === PLAYERS.length) this.moveOn()
    else {
      clearTimeout(this.readyTimer)
      this.readyTimer = setTimeout(() => this.moveOn(), READY_MS)
      this.broadcast()
    }
    return null
  }

  private moveOn(): void {
    clearTimeout(this.readyTimer)
    this.ready.clear()
    this.room.handle({ type: 'next' })
  }

  private broadcast(): void {
    const view = this.room.view()
    this.voice?.follow(view)
    const { A, B } = this.seats
    const holds = PLAYERS.filter((id) => this.seats[id].state === 'away').map(
      (id) => this.seats[id].awaySince + REJOIN_SECONDS * 1000 - Date.now(),
    )
    for (const you of PLAYERS) {
      const online: GameView['online'] = {
        you,
        seats: { A: A.state, B: B.state },
        holdMs: holds.length > 0 ? Math.max(0, ...holds) : null,
        ready: { A: this.ready.has('A'), B: this.ready.has('B') },
        agentLine: this.voice?.agentLine ?? null,
      }
      this.seats[you].client?.send({ type: 'state', view: { ...view, online } })
    }
  }
}

export type TableMessage = Extract<
  ClientMessage,
  { type: 'createOnline' | 'joinOnline' | 'leave' | 'voiceToken' | 'live' }
>
