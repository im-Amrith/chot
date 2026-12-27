import { useEffect, useRef, useState } from 'react'
import type { ClientMessage, GameView, Moment } from '@chot/shared'
import { browserVoice } from './voice'

/** Lets the stamp and its sound land before the tourist talks over them. */
function pauseFor(moment: Moment): number {
  if (moment.kind === 'sold') return 1500
  if (moment.kind === 'chotFailed') return 1400
  return 0
}

/**
 * Speaks each new tourist line once, and tells the server when it has finished.
 * Returns true while the voice can be heard, to move the tourist's mouth.
 */
export function useTouristVoice(
  view: GameView | null,
  send: (message: ClientMessage) => void,
): boolean {
  const [speaking, setSpeaking] = useState(false)
  const spoken = useRef<{ room: string; line: number; moment: number } | null>(null)
  const room = view?.code
  const phase = view?.phase
  const line = view?.line
  const moment = view?.moment
  const touristId = view?.tourist.id

  useEffect(() => {
    if (!room || !line || !touristId || (phase !== 'intro' && phase !== 'reply' && phase !== 'roundEnd')) {
      // Never talk over a player's turn.
      browserVoice.cancel()
      return
    }
    const last = spoken.current
    if (last?.room === room && last.line === line.id) return
    spoken.current = { room, line: line.id, moment: moment?.id ?? 0 }
    // After a refresh on the result screen, stay quiet instead of repeating the last line.
    if (last?.room !== room && phase === 'roundEnd') return

    const isNewMoment = moment && last?.room === room && moment.id !== last.moment
    void browserVoice
      .speak(line.text, touristId, {
        delayMs: isNewMoment ? pauseFor(moment) : 0,
        onStart: () => setSpeaking(true),
      })
      .then(() => {
        // A newer line may already be playing.
        if (spoken.current?.line === line.id) setSpeaking(false)
        send({ type: 'lineDone', lineId: line.id })
      })
  }, [room, phase, line, moment, touristId, send])

  return speaking
}
