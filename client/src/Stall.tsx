import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { MAX_PITCHES, formatMoney, vi } from '@chot/shared'
import type { ClientMessage, GameView, PlayerId } from '@chot/shared'
import { KEYS } from './keys'
import { Scale } from './Scale'
import { play } from './sfx'
import { browserSpeech } from './speech'

const COLOURS: Record<PlayerId, string> = { A: '#e5352b', B: '#17a99a' }

/** The awnings differ in shape and pattern as well as colour. */
export function Awning({ player }: { player: PlayerId }) {
  const colour = COLOURS[player]
  const flaps = Array.from({ length: 8 }, (_, i) => i * 60)
  return (
    <svg className="awning" viewBox="-6 -6 492 132" aria-hidden="true">
      {flaps.map((x, i) => (
        <path
          key={x}
          d={
            player === 'A'
              ? `M${x} 0 H${x + 60} V84 L${x + 30} 114 L${x} 84Z`
              : `M${x} 0 H${x + 60} V82 A30 30 0 0 1 ${x} 82Z`
          }
          fill={i % 2 === 0 ? colour : '#fff6df'}
          stroke="#1c1326"
          strokeWidth="6"
          strokeLinejoin="round"
        />
      ))}
      {player === 'B' &&
        flaps.map((x, i) => (
          <circle key={x} cx={x + 30} cy="72" r="9" fill={i % 2 === 0 ? '#fff6df' : colour} />
        ))}
      <rect x="-2" y="-2" width="484" height="22" rx="8" fill="#1c1326" />
    </svg>
  )
}

interface StallProps {
  player: PlayerId
  view: GameView
  talking: boolean
  send: (message: ClientMessage) => void
  begin: (player: PlayerId) => void
  end: (player: PlayerId) => void
}

/** Shows the last interest change for a moment, and plays its sound. */
function useChange(view: GameView, player: PlayerId): number | null {
  const change = view.lastChange?.player === player ? view.lastChange : null
  const [shown, setShown] = useState<number | null>(null)
  // Every reply is a new line, so the same change twice in a row still counts.
  const lineId = view.line?.id
  const lastLine = useRef(lineId)

  useEffect(() => {
    const isNew = change !== null && view.phase === 'reply' && lineId !== lastLine.current
    lastLine.current = lineId
    if (!isNew) return
    setShown(change.delta)
    if (view.moment?.kind !== 'chotFailed') play(change.delta >= 0 ? 'up' : 'down')
    const timer = setTimeout(() => setShown(null), 2600)
    return () => clearTimeout(timer)
    // Only a new line can bring a new change.
  }, [lineId, view.phase])

  return shown
}

export function Stall({ player, view, talking, send, begin, end }: StallProps) {
  const { interest, price, pitchesUsed, chotBlockedBy, cutInBlockedBy } = view.players[player]
  const keys = KEYS[player]
  const waiting = view.phase === 'waiting' && !talking
  /** On this device, somebody else runs this stall. */
  const isRival = view.online !== null && view.online.you !== player
  const isTalkTime = view.phase === 'waiting' || view.phase === 'recording'
  const isTurn = view.currentPlayer === player && isTalkTime
  const change = useChange(view, player)
  const won = view.result?.outcome === 'sold' && view.result.winner === player

  const lastPrice = useRef(price)
  useEffect(() => {
    if (price !== null && price !== lastPrice.current) play('flip')
    lastPrice.current = price
  }, [price])

  // Clicking must not keep focus, or the space bar would press the button again.
  const click = (type: 'chot' | 'cutIn') => (event: { currentTarget: HTMLElement }) => {
    event.currentTarget.blur()
    send({ type, player })
  }

  const classes = ['stall', `stall-${player}`]
  if (isTurn) classes.push('turn')
  else if (isTalkTime) classes.push('dim')
  if (view.isCutIn) classes.push(view.currentPlayer === player ? 'shoving' : 'shoved')

  return (
    <section className={classes.join(' ')} aria-label={`Stall ${player}`}>
      {isTurn && <div className="turn-sign">{view.isCutIn ? 'Cutting in!' : isRival ? 'Their turn!' : 'Your turn!'}</div>}
      <Awning player={player} />
      <div className="letter">{player}</div>
      <div className="wall">
        <div className="scale-box">
          <Scale
            interest={interest}
            itemId={view.tourist.id}
            itemName={view.tourist.itemName}
            colour={COLOURS[player]}
            bounceKey={`${interest}-${pitchesUsed}`}
          />
          {change !== null && (
            <span className={`change ${change >= 0 ? 'up' : 'down'}`}>
              {change >= 0 ? `+${change}` : change}
            </span>
          )}
        </div>
        <div className="offer">
          <div
            className="price"
            key={price ?? 'none'}
            // Long prices shrink to fit the sign.
            style={{ '--fit': price === null ? 1 : Math.min(1, 3.8 / formatMoney(price).length) } as CSSProperties}
          >
            {price === null ? <span className="no-price">No price yet</span> : formatMoney(price)}
          </div>
          <p>It cost you {formatMoney(view.tourist.itemCost)}</p>
          <div className="tickets" role="img" aria-label={`Pitches used: ${pitchesUsed} of ${MAX_PITCHES}`}>
            {Array.from({ length: MAX_PITCHES }, (_, i) => (
              <i key={i} className={i < pitchesUsed ? 'used' : ''} />
            ))}
          </div>
          <p>
            {MAX_PITCHES - pitchesUsed} {MAX_PITCHES - pitchesUsed === 1 ? 'pitch' : 'pitches'} left
          </p>
        </div>
        {won && <div className="sold-mark">Sold!</div>}
      </div>
      {isRival ? <div className="counter rival">Your rival</div> : <div className="counter">
        <button
          className="talk"
          disabled={!browserSpeech || !isTurn}
          onPointerDown={() => begin(player)}
          onPointerUp={() => end(player)}
          onPointerLeave={() => end(player)}
        >
          <kbd>{keys.talk}</kbd> Hold to talk
        </button>
        <button className="chot" disabled={!waiting || chotBlockedBy !== null} onClick={click('chot')}>
          <kbd>{keys.chot}</kbd> {vi.gameName}
        </button>
        <button disabled={!waiting || cutInBlockedBy !== null} onClick={click('cutIn')}>
          <kbd>{keys.cutIn}</kbd> {vi.cutIn}
        </button>
      </div>}
    </section>
  )
}
