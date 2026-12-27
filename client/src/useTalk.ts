import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClientMessage, GameView, PlayerId } from '@chot/shared'
import { browserSpeech, type SpeechProblem, type SpeechSession } from './speech'

/** Shorter than this with no words is an accidental tap, not a failed pitch. */
const TAP_MS = 500

export interface Talk {
  player: PlayerId
  text: string
  /** Set once the key is released and the last words are being transcribed. */
  finishing: boolean
  endsAt: number
}

interface Recording {
  player: PlayerId
  session: SpeechSession | null
  startedAt: number
  finishing: boolean
  limit?: ReturnType<typeof setTimeout>
}

interface Handlers {
  onTap(): void
  onProblem(problem: SpeechProblem): void
}

/** Hold-to-talk. One recording at a time, only while the server is waiting for this player. */
export function useTalk(
  view: GameView | null,
  send: (message: ClientMessage) => void,
  handlers: Handlers,
) {
  const [talk, setTalk] = useState<Talk | null>(null)
  const active = useRef<Recording | null>(null)
  const latest = useRef({ view, handlers })
  latest.current = { view, handlers }

  const clear = useCallback(() => {
    clearTimeout(active.current?.limit)
    active.current = null
    setTalk(null)
  }, [])

  /** Ends this player's recording. Does nothing if someone else is talking. */
  const end = useCallback(async (player: PlayerId) => {
    const mine = active.current
    if (!mine?.session || mine.finishing || mine.player !== player) return
    mine.finishing = true
    clearTimeout(mine.limit)
    const heldMs = Date.now() - mine.startedAt
    setTalk((now) => now && { ...now, finishing: true })

    const transcript = await mine.session.stop()
    if (active.current !== mine) return
    clear()
    if (transcript === '' && heldMs < TAP_MS) {
      send({ type: 'recordCancel', player: mine.player })
      latest.current.handlers.onTap()
    } else send({ type: 'pitch', player: mine.player, transcript })
  }, [clear, send])

  const begin = useCallback(
    (player: PlayerId) => {
      const { view } = latest.current
      if (!browserSpeech || active.current) return
      if (view?.phase !== 'waiting' || view.currentPlayer !== player) return

      const ms = view.pitchSeconds * 1000
      const mine: Recording = {
        player,
        session: null,
        startedAt: Date.now(),
        finishing: false,
      }
      active.current = mine
      setTalk({ player, text: '', finishing: false, endsAt: Date.now() + ms })
      send({ type: 'recordStart', player })
      mine.limit = setTimeout(() => void end(player), ms)
      mine.session = browserSpeech.start({
        onTranscript: (text) => {
          if (active.current === mine) setTalk((now) => now && { ...now, text })
        },
        onProblem: (problem) => {
          if (active.current !== mine) return
          clear()
          send({ type: 'recordCancel', player })
          latest.current.handlers.onProblem(problem)
        },
      })
    },
    [clear, end, send],
  )

  // The game has moved on without us, for example after a lost connection.
  const phase = view?.phase
  useEffect(() => {
    if (phase === 'waiting' || phase === 'recording') return
    active.current?.session?.abort()
    clear()
  }, [phase, clear])

  // A key released in another window is never reported, so treat leaving as letting go.
  useEffect(() => {
    const release = () => {
      if (active.current) void end(active.current.player)
    }
    window.addEventListener('blur', release)
    return () => window.removeEventListener('blur', release)
  }, [end])

  return { talk, begin, end }
}
