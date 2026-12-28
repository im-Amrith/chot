import { useEffect, useRef, useState } from 'react'
import type { ClientMessage, GameView, PlayerId } from '@chot/shared'
import { talkKind } from './useTalk'

export const PLAYERS: PlayerId[] = ['A', 'B']
export const KEYS: Record<PlayerId, { talk: string; chot: string; cutIn: string }> = {
  A: { talk: 'Q', chot: 'W', cutIn: 'E' },
  B: { talk: 'P', chot: 'O', cutIn: 'I' },
}

interface KeyActions {
  view: GameView | null
  /** The better lines are open, so talk keys are for saying them. */
  reviewing: boolean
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
  const { view, reviewing, talkingPlayer, begin } = actions
  const ready = early !== null && talkingPlayer === null && talkKind(view, reviewing, early) !== null
  useEffect(() => {
    if (!ready || early === null) return
    setEarly(null)
    begin(early)
  }, [ready, early, begin])

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const { view, reviewing, talkingPlayer, send, begin, toggleText } = latest.current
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
      for (const side of PLAYERS) {
        const keys = KEYS[side]
        // On their own device, a player may use either set of keys.
        const player = view.online?.you ?? side
        if (event.code === `Key${keys.talk}`) {
          if (talkingPlayer === null && talkKind(view, reviewing, player)) begin(player)
          else if (talkingPlayer !== player) setEarly(player)
        } else if (!isOpen) continue
        else if (event.code === `Key${keys.chot}`) send({ type: 'chot', player })
        else if (event.code === `Key${keys.cutIn}`) send({ type: 'cutIn', player })
      }
    }
    const up = (event: KeyboardEvent) => {
      for (const side of PLAYERS) {
        if (event.code !== `Key${KEYS[side].talk}`) continue
        const player = latest.current.view?.online?.you ?? side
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
