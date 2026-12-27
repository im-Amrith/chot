import { useEffect, useRef } from 'react'
import type { ClientMessage, GameView } from '@chot/shared'
import { browserVoice } from './voice'

/** Speaks each new tourist line once, and tells the server when it has finished. */
export function useTouristVoice(view: GameView | null, send: (message: ClientMessage) => void) {
  const spoken = useRef<{ room: string; line: number } | null>(null)
  const room = view?.code
  const phase = view?.phase
  const line = view?.line
  const touristId = view?.tourist.id

  useEffect(() => {
    if (!room || !line || !touristId || (phase !== 'intro' && phase !== 'reply' && phase !== 'roundEnd')) {
      // Never talk over a player's turn.
      browserVoice.cancel()
      return
    }
    if (spoken.current?.room === room && spoken.current.line === line.id) return
    // After a refresh on the result screen, stay quiet instead of repeating the last line.
    const isRefresh = spoken.current?.room !== room && phase === 'roundEnd'
    spoken.current = { room, line: line.id }
    if (isRefresh) return
    void browserVoice
      .speak(line.text, touristId)
      .then(() => send({ type: 'lineDone', lineId: line.id }))
  }, [room, phase, line, touristId, send])
}
