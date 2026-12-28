import { useEffect, useRef, useState, type RefObject } from 'react'
import { momentPauseMs } from '@chot/shared'
import type { ClientMessage, GameView } from '@chot/shared'
import type { LiveVoiceCall } from './liveVoice'
import { browserVoice } from './voice'

/** The tourist's voice in the Agora channel, when the server uses one. */
export type AgentVoice = Pick<LiveVoiceCall, 'hearTourist' | 'hushTourist'>

/**
 * Speaks each new tourist line once, and tells the server when it has finished.
 * Returns true while the voice can be heard, to move the tourist's mouth.
 */
export function useTouristVoice(
  view: GameView | null,
  send: (message: ClientMessage) => void,
  agent: RefObject<AgentVoice | null>,
): boolean {
  const [speaking, setSpeaking] = useState(false)
  const spoken = useRef<{ room: string; line: number; moment: number } | null>(null)
  const agentLine = useRef<number | null>(null)
  agentLine.current = view?.online?.agentLine ?? null
  const room = view?.code
  const phase = view?.phase
  const line = view?.line
  const moment = view?.moment
  const touristId = view?.tourist.id

  useEffect(() => {
    if (!room || !line || !touristId || (phase !== 'intro' && phase !== 'reply' && phase !== 'roundEnd')) {
      // Never talk over a player's turn.
      browserVoice.cancel()
      agent.current?.hushTourist()
      return
    }
    const last = spoken.current
    if (last?.room === room && last.line === line.id) return
    spoken.current = { room, line: line.id, moment: moment?.id ?? 0 }
    // After a refresh on the result screen, stay quiet instead of repeating the last line.
    if (last?.room !== room && phase === 'roundEnd') return

    const isNewMoment = moment && last?.room === room && moment.id !== last.moment
    const delayMs = isNewMoment ? momentPauseMs(moment) : 0
    const onStart = () => setSpeaking(true)
    const isExpected = () => agentLine.current === line.id
    const byAgent = isExpected()
      ? (agent.current?.hearTourist({ text: line.text, isExpected, delayMs, onStart }) ?? Promise.resolve(false))
      : null
    if (!byAgent) agent.current?.hushTourist()
    const said = byAgent
      ? byAgent.then((heard) => {
          if (!heard && spoken.current?.line === line.id) return browserVoice.speak(line.text, touristId, { onStart })
        })
      : browserVoice.speak(line.text, touristId, { delayMs, onStart })
    void said.then(() => {
      // A newer line may already be playing.
      if (spoken.current?.line === line.id) setSpeaking(false)
      send({ type: 'lineDone', lineId: line.id })
    })
  }, [room, phase, line, moment, touristId, send, agent])

  return speaking
}
