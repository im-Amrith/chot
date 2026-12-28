import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClientMessage, GameView, PlayerId } from '@chot/shared'
import { PITCH_SECONDS, otherPlayer } from '@chot/shared'
import { browserSpeech, type SpeechProblem, type SpeechSession } from './speech'
import { browserVoice } from './voice'

/**
 * What this player may use their microphone for right now: a pitch, or "Say it better" once the
 * feedback is open.
 */
export function talkKind(
  view: GameView | null,
  reviewing: boolean,
  player: PlayerId,
): 'pitch' | 'sayBetter' | null {
  if (view?.online) {
    const { you, seats } = view.online
    // Each device listens only to its own player, and the game is on hold while someone is away.
    if (you !== player || seats[otherPlayer(you)] !== 'here') return null
  }
  if (view?.phase === 'waiting' && view.currentPlayer === player) return 'pitch'
  if (!reviewing || view?.phase !== 'roundEnd') return null
  const canImprove = (view.feedback?.[player].improvements.length ?? 0) > 0
  return canImprove && view.better[player].won === null ? 'sayBetter' : null
}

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
  kind: 'pitch' | 'sayBetter'
  player: PlayerId
  session: SpeechSession | null
  startedAt: number
  finishing: boolean
  limit?: ReturnType<typeof setTimeout>
}

interface Handlers {
  onTap(): void
  /** Nothing was heard while saying a line better. It costs nothing. */
  onSilence(): void
  onProblem(problem: SpeechProblem): void
}

/** Hold-to-talk. One recording at a time, only when `talkKind` allows it. */
export function useTalk(
  view: GameView | null,
  reviewing: boolean,
  send: (message: ClientMessage) => void,
  handlers: Handlers,
) {
  const [talk, setTalk] = useState<Talk | null>(null)
  const active = useRef<Recording | null>(null)
  const latest = useRef({ view, reviewing, handlers })
  latest.current = { view, reviewing, handlers }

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
      if (mine.kind === 'pitch') send({ type: 'recordCancel', player })
      latest.current.handlers.onTap()
    } else if (mine.kind === 'sayBetter' && transcript === '') latest.current.handlers.onSilence()
    else send({ type: mine.kind, player, transcript })
  }, [clear, send])

  const begin = useCallback(
    (player: PlayerId) => {
      const { view, reviewing } = latest.current
      if (!browserSpeech || active.current || !view) return
      const kind = talkKind(view, reviewing, player)
      if (!kind) return
      // A better line may be playing. The microphone must never hear it.
      browserVoice.cancel()

      const ms = (kind === 'pitch' ? view.pitchSeconds : PITCH_SECONDS) * 1000
      const mine: Recording = {
        kind,
        player,
        session: null,
        startedAt: Date.now(),
        finishing: false,
      }
      active.current = mine
      setTalk({ player, text: '', finishing: false, endsAt: Date.now() + ms })
      if (kind === 'pitch') send({ type: 'recordStart', player })
      mine.limit = setTimeout(() => void end(player), ms)
      mine.session = browserSpeech.start({
        onTranscript: (text) => {
          if (active.current !== mine) return
          setTalk((now) => now && { ...now, text })
          if (kind === 'pitch' && latest.current.view?.online) send({ type: 'live', text })
        },
        onProblem: (problem) => {
          if (active.current !== mine) return
          clear()
          if (kind === 'pitch') send({ type: 'recordCancel', player })
          latest.current.handlers.onProblem(problem)
        },
      })
    },
    [clear, end, send],
  )

  // The game has moved on without us, for example after a lost connection.
  // Or the rival cut in at the very moment this player pressed their key.
  const phase = view?.phase
  const turn = view?.currentPlayer
  useEffect(() => {
    const mine = active.current
    const isTurn = (phase === 'waiting' || phase === 'recording') && mine?.player === turn
    if (mine?.kind === 'sayBetter' ? phase === 'roundEnd' : isTurn) return
    active.current?.session?.abort()
    clear()
  }, [phase, turn, clear])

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
