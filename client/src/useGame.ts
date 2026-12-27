import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClientMessage, GameView, ServerError, ServerMessage } from '@chot/shared'

const ROOM_KEY = 'chot-room'
const RECONNECT_MS = 1000

/** Connects to the server, and returns to the same room after a refresh or a dropped connection. */
export function useGame(onError: (error: ServerError) => void) {
  const [view, setView] = useState<GameView | null>(null)
  const [connected, setConnected] = useState(false)
  /** True until we know whether a saved room still exists, so the title screen does not flash. */
  const [rejoining, setRejoining] = useState(() => sessionStorage.getItem(ROOM_KEY) !== null)
  const socketRef = useRef<WebSocket | null>(null)
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError

  useEffect(() => {
    let closed = false
    let retry: ReturnType<typeof setTimeout> | undefined

    function connect(): void {
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
      const socket = new WebSocket(`${scheme}://${location.host}/ws`)
      socketRef.current = socket

      socket.onopen = () => {
        if (closed) return
        setConnected(true)
        const code = sessionStorage.getItem(ROOM_KEY)
        if (code) socket.send(JSON.stringify({ type: 'join', code } satisfies ClientMessage))
      }
      socket.onmessage = (event) => {
        if (closed) return
        const message = JSON.parse(String(event.data)) as ServerMessage
        if (message.type === 'state') {
          sessionStorage.setItem(ROOM_KEY, message.view.code)
          setView(message.view)
        } else {
          if (message.error === 'roomNotFound') {
            sessionStorage.removeItem(ROOM_KEY)
            setView(null)
          }
          onErrorRef.current(message.error)
        }
        setRejoining(false)
      }
      socket.onclose = () => {
        if (closed) return
        setConnected(false)
        retry = setTimeout(connect, RECONNECT_MS)
      }
    }

    connect()
    return () => {
      closed = true
      clearTimeout(retry)
      socketRef.current?.close()
    }
  }, [])

  const send = useCallback((message: ClientMessage) => {
    const socket = socketRef.current
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }, [])

  /** Back to the title screen. */
  const leave = useCallback(() => {
    sessionStorage.removeItem(ROOM_KEY)
    setView(null)
    // Reconnecting is the simplest way to leave the room on the server.
    socketRef.current?.close()
  }, [])

  return { view, connected, rejoining, send, leave }
}
