import { useEffect, useRef, useState } from 'react'
import type { ClientMessage, GameView, PlayerId } from '@chot/shared'

export const PLAYERS: PlayerId[] = ['A', 'B']
export const KEYS: Record<PlayerId, { talk: string; chot: string; cutIn: string }> = {
  A: { talk: 'Q', chot: 'W', cutIn: 'E' },
  B: { talk: 'P', chot: 'O', cutIn: 'I' },
}

interface KeyActions {
  view: GameView | null
  talkingPlayer: PlayerId | null
  send: (message: ClientMessage) => void
  begin: (player: PlayerId) => void
  end: (player: PlayerId) => void
  toggleText: () => void
}

/** Returns the player who is holding their talk key before their turn has opened, if any. */
export function useKeys(actions: KeyActions): PlayerId | null {
  const latest = useRef(actions)
  latest.current = actions

  // People press early, while the tourist is still talking. Remember it and open the mic in time.
  const [early, setEarly] = useState<PlayerId | null>(null)
  const { view, begin } = actions
  const phase = view?.phase
  const turn = view?.currentPlayer
  useEffect(() => {
    if (phase !== 'waiting' || early === null || early !== turn) return
    setEarly(null)
    begin(early)
  }, [phase, turn, early, begin])

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const { view, talkingPlayer, send, begin, toggleText } = latest.current
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target instanceof HTMLInputElement) {
        if (event.key === 'Escape') toggleText()
        return
      }
      if (!view || view.phase === 'lobby' || view.phase === 'matchEnd') return
      // `code` is the physical key, so Vietnamese input methods cannot interfere.
      if (event.code === 'KeyT') {
        event.preventDefault()
        toggleText()
        return
      }
      const isOpen = view.phase === 'waiting' && talkingPlayer === null
      for (const player of PLAYERS) {
        const keys = KEYS[player]
        if (event.code === `Key${keys.talk}`) {
          if (isOpen && view.currentPlayer === player) begin(player)
          else if (talkingPlayer !== player) setEarly(player)
        } else if (!isOpen) continue
        else if (event.code === `Key${keys.chot}`) send({ type: 'chot', player })
        else if (event.code === `Key${keys.cutIn}`) send({ type: 'cutIn', player })
      }
    }
    const up = (event: KeyboardEvent) => {
      for (const player of PLAYERS) {
        if (event.code !== `Key${KEYS[player].talk}`) continue
        setEarly((waiting) => (waiting === player ? null : waiting))
        latest.current.end(player)
      }
    }
    // A key released in another window is never reported.
    const blur = () => setEarly(null)

    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])

  return early
}
