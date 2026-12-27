import type { Server } from 'node:http'
import type { MatchMode, PlayerId, ServerMessage, TouristId } from '@chot/shared'
import { TOURISTS } from '@chot/shared/tourists'
import { WebSocketServer, type WebSocket } from 'ws'
import type { TouristBrain } from './brain'
import { parseClientMessage } from './messages'
import { Room } from './room'

/** How long an empty room survives, so a refresh or a dropped connection can return to it. */
const EMPTY_ROOM_MS = 10 * 60 * 1000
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

export function attachSockets(server: Server, brain: TouristBrain): void {
  const rooms = new Map<string, RoomEntry>()

  function newCode(): string {
    for (;;) {
      const letter = () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]
      const code = `${letter()}${letter()}${letter()}${letter()}`
      if (!rooms.has(code)) return code
    }
  }

  function createRoom(mode: MatchMode, touristId: TouristId = 'backpacker'): RoomEntry {
    const tourists = mode === 'full' ? Object.values(TOURISTS) : [TOURISTS[touristId]]
    const sockets = new Set<WebSocket>()
    const room = new Room(newCode(), mode, tourists, brain, () => {
      const view = room.view()
      for (const socket of sockets) send(socket, { type: 'state', view })
    })
    const entry = { room, sockets }
    rooms.set(room.code, entry)
    return entry
  }

  function leave(entry: RoomEntry, socket: WebSocket): void {
    entry.sockets.delete(socket)
    if (entry.sockets.size > 0) return
    entry.expiry = setTimeout(() => {
      entry.room.dispose()
      rooms.delete(entry.room.code)
    }, EMPTY_ROOM_MS)
  }

  new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 }).on('connection', (socket) => {
    let current: RoomEntry | null = null
    /** Set while this client is recording, so closing the tab gives the turn back. */
    let recordingFor: PlayerId | null = null

    function enterRoom(entry: RoomEntry): void {
      if (current && current !== entry) leave(current, socket)
      clearTimeout(entry.expiry)
      entry.sockets.add(socket)
      current = entry
      send(socket, { type: 'state', view: entry.room.view() })
    }

    socket.on('message', (data) => {
      const message = parseClientMessage(String(data))
      if (!message) return send(socket, { type: 'error', error: 'badMessage' })

      if (message.type === 'create') return enterRoom(createRoom(message.mode, message.touristId))
      if (message.type === 'join') {
        const entry = rooms.get(message.code.toUpperCase())
        return entry ? enterRoom(entry) : send(socket, { type: 'error', error: 'roomNotFound' })
      }
      if (!current) return send(socket, { type: 'error', error: 'roomNotFound' })

      const error = current.room.handle(message)
      if (error) return send(socket, { type: 'error', error })
      if (message.type === 'recordStart') recordingFor = message.player
      else if (message.type === 'recordCancel' || message.type === 'pitch') recordingFor = null
    })

    socket.on('error', (error) => console.error('Socket error:', error.message))

    socket.on('close', () => {
      if (!current) return
      if (recordingFor) current.room.handle({ type: 'recordCancel', player: recordingFor })
      leave(current, socket)
    })
  })
}
