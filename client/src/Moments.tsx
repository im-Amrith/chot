import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { vi } from '@chot/shared'
import type { GameView, Moment } from '@chot/shared'
import { play } from './sfx'

const LENGTH_MS: Record<Moment['kind'], number> = {
  sold: 2600,
  chotFailed: 2300,
  cutIn: 1500,
  walkAway: 1200,
}

/** The big event being staged right now, if any. Each one plays once, and never after a refresh. */
export function useMoment(view: GameView): Moment | null {
  const { moment } = view
  const seen = useRef(moment?.id ?? 0)
  const [showing, setShowing] = useState<Moment | null>(null)

  useEffect(() => {
    if (!moment || moment.id === seen.current) return
    seen.current = moment.id
    setShowing(moment)
    if (moment.kind === 'sold') play(moment.how === 'chot' ? 'chot' : 'sold')
    else play(moment.kind === 'chotFailed' ? 'fail' : moment.kind)
  }, [moment])

  useEffect(() => {
    if (!showing) return
    const timer = setTimeout(() => setShowing(null), LENGTH_MS[showing.kind])
    return () => clearTimeout(timer)
  }, [showing])

  return showing
}

const NOTES = 22

/** Banknotes flying from the tourist to the winner's stall. */
function Money({ player }: { player: 'A' | 'B' }) {
  const notes = useMemo(
    () =>
      Array.from({ length: NOTES }, (_, i) => ({
        '--rise': `${-14 - Math.random() * 22}rem`,
        '--x': `${(player === 'A' ? -1 : 1) * (30 + Math.random() * 24)}rem`,
        '--y': `${2 + Math.random() * 16}rem`,
        '--spin': `${(Math.random() - 0.5) * 1100}deg`,
        animationDelay: `${0.25 + i * 0.045}s`,
      })),
    [player],
  )
  return (
    <div className="money">
      {notes.map((style, i) => (
        <span key={i} style={style as CSSProperties}>
          $
        </span>
      ))}
    </div>
  )
}

export function MomentOverlay({ moment }: { moment: Moment }) {
  switch (moment.kind) {
    case 'sold':
      return (
        <div className="moment" key={moment.id}>
          {moment.how === 'chot' && (
            <div className="ray-box">
              <div className="rays" />
            </div>
          )}
          <Money player={moment.player} />
          <div className={`stamp ${moment.how}`}>
            {moment.how === 'chot' ? vi.gameName : 'Sold!'}
            <small>Stall {moment.player}</small>
          </div>
        </div>
      )
    case 'chotFailed':
      return (
        <div className="moment" key={moment.id}>
          {/* Two halves of the same stamp, so it can snap in the middle. */}
          <div className="stamp broken left" aria-hidden="true">
            {vi.gameName}
          </div>
          <div className="stamp broken right" aria-hidden="true">
            {vi.gameName}
          </div>
          <div className="shout">
            {moment.reason === 'price' ? vi.tooExpensive : vi.notYet}
            <small>{moment.reason === 'price' ? 'Too expensive!' : 'Not yet!'}</small>
          </div>
        </div>
      )
    case 'cutIn':
      return (
        <div className="moment" key={moment.id}>
          <div className={`shove from-${moment.player}`}>
            {vi.cutIn}
            <small>Stall {moment.player} cuts in</small>
          </div>
        </div>
      )
    case 'walkAway':
      return null
  }
}
