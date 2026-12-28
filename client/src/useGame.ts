import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClientMessage, GameView, PlayerId, ServerError, ServerMessage, VoiceGrant } from '@chot/shared'

const ROOM_KEY = 'chot-room'
/** Proves which stall is ours in a two-device game. Absent in one-laptop mode. */
const SEAT_KEY = 'chot-seat'
const RECONNECT_MS = 1000
/** The server sends a beat every 5 seconds in two-device games. */
const SILENT_MS = 12_000
const GRANT_MS = 8000

function forgetRoom(): void {
  sessionStorage.removeItem(ROOM_KEY)
  sessionStorage.removeItem(SEAT_KEY)
}

/** Connects to the server, and returns to the same room after a refresh or a dropped connection. */
export function useGame(onError: (error: ServerError) => void) {
  const [view, setView] = useState<GameView | null>(null)
  const [connected, setConnected] = useState(false)
  /** True until we know whether a saved room still exists, so the title screen does not flash. */
  const [rejoining, setRejoining] = useState(() => sessionStorage.getItem(ROOM_KEY) !== null)
  /** What the rival is saying right now, in a two-device game. */
  const [live, setLive] = useState<{ player: PlayerId; text: string } | null>(null)
  const socketRef = useRef<WebSocket | null>(null)
  const grantRef = useRef<((grant: VoiceGrant | null) => void) | null>(null)
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError

  useEffect(() => {
    let closed = false
    let retry: ReturnType<typeof setTimeout> | undefined
    let silence: ReturnType<typeof setTimeout> | undefined

    function lost(socket: WebSocket): void {
      if (closed || socketRef.current !== socket) return
      clearTimeout(silence)
      socketRef.current = null
      setConnected(false)
      retry = setTimeout(connect, RECONNECT_MS)
      socket.close()
    }

    function connect(): void {
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
      const socket = new WebSocket(`${scheme}://${location.host}/ws`)
      socketRef.current = socket

      socket.onopen = () => {
        if (closed || socketRef.current !== socket) return
        setConnected(true)
        const code = sessionStorage.getItem(ROOM_KEY)
        const key = sessionStorage.getItem(SEAT_KEY)
        if (!code) return
        const message: ClientMessage = key ? { type: 'joinOnline', code, key } : { type: 'join', code }
        socket.send(JSON.stringify(message))
      }
      socket.onmessage = (event) => {
        if (closed || socketRef.current !== socket) return
        const message = JSON.parse(String(event.data)) as ServerMessage
        switch (message.type) {
          case 'beat':
            clearTimeout(silence)
            silence = setTimeout(() => lost(socket), SILENT_MS)
            return
          case 'seat':
            sessionStorage.setItem(SEAT_KEY, message.key)
            return
          case 'voice':
            grantRef.current?.(message.grant)
            return
          case 'live':
            setLive({ player: message.player, text: message.text })
            return
          case 'state':
            sessionStorage.setItem(ROOM_KEY, message.view.code)
            if (!message.view.online) sessionStorage.removeItem(SEAT_KEY)
            if (message.view.phase !== 'recording') setLive(null)
            setView(message.view)
            break
          case 'error':
            if (message.error === 'roomNotFound' || message.error === 'replaced') {
              forgetRoom()
              setView(null)
            }
            onErrorRef.current(message.error)
        }
        setRejoining(false)
      }
      socket.onclose = () => lost(socket)
    }

    // One-laptop games keep working without a network, so only a two-device game reacts.
    const offline = () => {
      if (sessionStorage.getItem(SEAT_KEY) && socketRef.current) lost(socketRef.current)
    }

    connect()
    window.addEventListener('offline', offline)
    return () => {
      closed = true
      clearTimeout(retry)
      clearTimeout(silence)
      window.removeEventListener('offline', offline)
      socketRef.current?.close()
    }
  }, [])

  const send = useCallback((message: ClientMessage) => {
    const socket = socketRef.current
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }, [])

  /** Back to the title screen. */
  const leave = useCallback(() => {
    if (sessionStorage.getItem(SEAT_KEY)) send({ type: 'leave' })
    forgetRoom()
    setView(null)
    // Reconnecting is the simplest way to leave the room on the server.
    socketRef.current?.close()
  }, [send])

  /** Asks the server for a pass to the live voice channel. */
  const getGrant = useCallback(
    (uid: number) =>
      new Promise<VoiceGrant | null>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('No voice token from the server')), GRANT_MS)
        grantRef.current = (grant) => {
          clearTimeout(timer)
          resolve(grant)
        }
        send({ type: 'voiceToken', uid })
      }),
    [send],
  )

  return { view, connected, rejoining, live, send, leave, getGrant }
}
