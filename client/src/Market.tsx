import { useEffect, useRef } from 'react'
import { formatMoney } from '@chot/shared'
import type { ClientMessage, GamePhase, GameView, PlayerId } from '@chot/shared'
import { Dock } from './Dock'
import { MomentOverlay, useMoment } from './Moments'
import { play } from './sfx'
import { Stall } from './Stall'
import { Tourist } from './Tourist'
import type { Talk } from './useTalk'

interface MarketProps {
  view: GameView
  talk: Talk | null
  live: { player: PlayerId; text: string } | null
  early: PlayerId | null
  /** The tourist's voice can be heard. */
  speaking: boolean
  send: (message: ClientMessage) => void
  begin: (player: PlayerId) => void
  end: (player: PlayerId) => void
  showText: boolean
  onTextSent: () => void
  openReview: () => void
}

/** Sounds for ordinary steps. The big moments have their own. */
function usePhaseSounds(view: GameView, talking: boolean): void {
  // Empty at first, because each round opens this screen again.
  const last = useRef<GamePhase | null>(null)
  useEffect(() => {
    const before = last.current
    last.current = view.phase
    if (before === view.phase) return
    if (view.phase === 'intro') play('arrive')
    if (view.phase === 'waiting' && before !== null && before !== 'recording' && !talking) play('turn')
  }, [view.phase, talking])
}

export function Market(props: MarketProps) {
  const { view, talk, live, early, speaking, send, begin, end, showText, onTextSent, openReview } = props
  const { tourist, phase } = view
  const moment = useMoment(view)
  usePhaseSounds(view, talk !== null)

  const thinking = phase === 'judging'
  const leaving = phase === 'roundEnd' && view.result?.outcome === 'walkedAway'
  const stall = (player: PlayerId) => (
    <Stall player={player} view={view} talking={talk !== null} send={send} begin={begin} end={end} />
  )

  const shake = moment?.kind === 'sold' && moment.how === 'chot' ? 'shake' : ''
  return (
    <main className={`market ${shake}`}>
      <div className="stage">
        {stall('A')}
        <section
          // A new tourist walks in for each round.
          key={view.roundNumber}
          className={`tourist ${leaving ? 'leaving' : ''} ${view.isCutIn ? `pushed-by-${view.currentPlayer}` : ''}`}
        >
          <div className="nameplate">
            <b>{tourist.name}</b>
            {phase === 'intro' && <span>{tourist.personality}</span>}
            {view.roundCount > 1 && phase !== 'intro' && (
              <span>
                Tourist {view.roundNumber} of {view.roundCount}
              </span>
            )}
          </div>
          {thinking && (
            <div className="thought" role="img" aria-label="Thinking">
              <i />
              <i />
              <i />
            </div>
          )}
          <Tourist
            id={tourist.id}
            expression={thinking ? 'thinking' : (view.line?.emotion ?? 'happy')}
            talking={speaking}
            label={`${tourist.name}, ${thinking ? 'thinking' : view.line?.emotion}`}
          />
        </section>
        {stall('B')}
      </div>
      {view.roundCount > 1 && phase !== 'intro' && (
        <>
          <p className="profit profit-A">Profit {formatMoney(view.totals.A)}</p>
          <p className="profit profit-B">Profit {formatMoney(view.totals.B)}</p>
        </>
      )}
      <Dock
        view={view}
        talk={talk}
        live={live}
        early={early}
        send={send}
        showText={showText}
        onTextSent={onTextSent}
        openReview={openReview}
      />
      {moment && <MomentOverlay moment={moment} />}
    </main>
  )
}
