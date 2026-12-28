import type { Server } from 'node:http'
import type { MatchMode, PlayerId, ServerMessage, Tourist, TouristId } from '@chot/shared'
import { TOURISTS } from '@chot/shared/tourists'
import { WebSocketServer, type WebSocket } from 'ws'
import type { TouristBrain } from './brain'
import { Doorman, visitorOf } from './limits'
import { parseClientMessage } from './messages'
import { Room } from './room'
import { Table, type Client, type TableMessage } from './table'
import type { AgentService } from './touristAgent'
import { grantVoice, type VoiceConfig } from './voiceToken'

/** How long an empty one-laptop room survives, so a refresh or a dropped connection can return to it. */
const EMPTY_ROOM_MS = 10 * 60 * 1000
/** How often two-device connections are checked. A dead one is noticed within two beats. */
const BEAT_MS = 5000
/** Far more than anybody can press or say. */
const MAX_MESSAGES = 300
const MESSAGE_WINDOW_MS = 5000
/** Keeps memory in check. */
const MAX_GAMES = 300
/** No I or O, which are easy to misread. */
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

interface RoomEntry {
  room: Room
  sockets: Set<WebSocket>
  expiry?: ReturnType<typeof setTimeout>
}

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message))
}

function castFor(mode: MatchMode, touristId: TouristId = 'backpacker'): Tourist[] {
  return mode === 'full' ? Object.values(TOURISTS) : [TOURISTS[touristId]]
}

export function attachSockets(
  server: Server,
  /** The visitor who opens a game pays for its AI. */
  brainFor: (visitor: string | null) => TouristBrain,
  voice: VoiceConfig | null,
  agents: AgentService | null = null,
): void {
  const doorman = new Doorman()
  /** One-laptop games. */
  const rooms = new Map<string, RoomEntry>()
  /** Two-device games. */
  const tables = new Map<string, Table>()

  function newCode(): string {
    for (;;) {
      const letter = () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]
      const code = `${letter()}${letter()}${letter()}${letter()}`
      if (!rooms.has(code) && !tables.has(code)) return code
    }
  }

  function createRoom(visitor: string | null, mode: MatchMode, touristId?: TouristId): RoomEntry {
    const sockets = new Set<WebSocket>()
    const room = new Room(newCode(), mode, castFor(mode, touristId), brainFor(visitor), () => {
      const view = room.view()
      for (const socket of sockets) send(socket, { type: 'state', view })
    })
    const entry = { room, sockets }
    rooms.set(room.code, entry)
    return entry
  }

  function createTable(visitor: string | null, mode: MatchMode, touristId?: TouristId): Table {
    const code = newCode()
    const table = new Table(code, mode, castFor(mode, touristId), brainFor(visitor), () => {
      table.dispose()
      tables.delete(code)
    }, agents)
    agents?.prepare()
    tables.set(code, table)
    return table
  }

  function leave(entry: RoomEntry, socket: WebSocket): void {
    entry.sockets.delete(socket)
    if (entry.sockets.size > 0) return
    entry.expiry = setTimeout(() => {
      entry.room.dispose()
      rooms.delete(entry.room.code)
    }, EMPTY_ROOM_MS)
  }

  new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 }).on('connection', (socket, request) => {
    const visitor = visitorOf(request)
    if (!doorman.enter(visitor)) return socket.close(1013, 'Too many connections')
    let messages = { count: 0, since: Date.now() }
    const client: Client = { send: (message) => send(socket, message) }
    let current: RoomEntry | null = null
    let table: Table | null = null
    /** Set while this client is recording, so closing the tab gives the turn back. */
    let recordingFor: PlayerId | null = null
    let beat: ReturnType<typeof setInterval> | undefined
    let answered = true

    function enterRoom(entry: RoomEntry): void {
      leaveTable()
      if (current && current !== entry) leave(current, socket)
      clearTimeout(entry.expiry)
      entry.sockets.add(socket)
      current = entry
      send(socket, { type: 'state', view: entry.room.view() })
    }

    function enterTable(next: Table): void {
      if (table !== next) leaveTable()
      if (current) leave(current, socket)
      current = null
      table = next
      clearInterval(beat)
      answered = true
      // A closed laptop or lost Wi-Fi never says goodbye, so keep checking.
      beat = setInterval(() => {
        if (!answered) return socket.terminate()
        answered = false
        socket.ping()
        client.send({ type: 'beat' })
      }, BEAT_MS)
    }

    function leaveTable(): void {
      clearInterval(beat)
      table?.leave(client)
      table = null
    }

    function mayOpenGame(): boolean {
      if (rooms.size + tables.size < MAX_GAMES && doorman.mayOpenGame(visitor)) return true
      client.send({ type: 'error', error: 'slowDown' })
      return false
    }

    function mayTryCode(): boolean {
      if (doorman.mayTryCode(visitor)) return true
      client.send({ type: 'error', error: 'slowDown' })
      return false
    }

    function wrongCode(error: 'wrongCode' | 'roomNotFound'): void {
      doorman.countWrongCode(visitor)
      client.send({ type: 'error', error })
    }

    function handleTable(message: TableMessage): void {
      switch (message.type) {
        case 'createOnline': {
          if (!mayOpenGame()) return
          const next = createTable(visitor, message.mode, message.touristId)
          enterTable(next)
          next.sit(client)
          return
        }
        case 'joinOnline': {
          if (message.key === undefined && !mayTryCode()) return
          const next = tables.get(message.code.trim().toUpperCase())
          if (message.key !== undefined) {
            if (next?.comeBack(message.key, client)) enterTable(next)
            else client.send({ type: 'error', error: 'roomNotFound' })
          } else if (!next) wrongCode('wrongCode')
          else if (next.has(client)) return
          else if (next.sit(client)) enterTable(next)
          else client.send({ type: 'error', error: 'roomFull' })
          return
        }
        case 'leave':
          leaveTable()
          return
        case 'voiceToken':
          // Without a stall there is no answer, like any other late message below.
          if (table?.has(client)) {
            client.send({ type: 'voice', grant: voice && grantVoice(voice, table.channel, message.uid) })
          }
          return
        case 'live':
          table?.relay(client, message.text)
      }
    }

    socket.on('pong', () => (answered = true))

    socket.on('message', (data) => {
      const now = Date.now()
      if (now - messages.since > MESSAGE_WINDOW_MS) messages = { count: 0, since: now }
      if (++messages.count > MAX_MESSAGES) return socket.terminate()

      const message = parseClientMessage(String(data))
      if (!message) return send(socket, { type: 'error', error: 'badMessage' })

      switch (message.type) {
        case 'create':
          if (mayOpenGame()) enterRoom(createRoom(visitor, message.mode, message.touristId))
          return
        case 'join': {
          if (!mayTryCode()) return
          const entry = rooms.get(message.code.toUpperCase())
          return entry ? enterRoom(entry) : wrongCode('roomNotFound')
        }
        case 'createOnline':
        case 'joinOnline':
        case 'leave':
        case 'voiceToken':
        case 'live':
          return handleTable(message)
      }

      if (table) {
        // Its stall has moved to another tab, which this one has already been told.
        if (!table.has(client)) return
        const error = table.handle(client, message)
        if (error) send(socket, { type: 'error', error })
        return
      }
      if (!current) return send(socket, { type: 'error', error: 'roomNotFound' })

      const error = current.room.handle(message)
      if (error) return send(socket, { type: 'error', error })
      if (message.type === 'recordStart') recordingFor = message.player
      else if (message.type === 'recordCancel' || message.type === 'pitch') recordingFor = null
    })

    socket.on('error', (error) => console.error('Socket error:', error.message))

    socket.on('close', () => {
      doorman.exit(visitor)
      clearInterval(beat)
      table?.drop(client)
      if (!current) return
      if (recordingFor) current.room.handle({ type: 'recordCancel', player: recordingFor })
      leave(current, socket)
    })
  })
}
