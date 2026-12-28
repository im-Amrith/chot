import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import { CHOT_MIN_INTEREST, formatMoney, vi } from '@chot/shared'
import type { GameView, MatchMode, PlayerId, TouristId } from '@chot/shared'
import { KEYS, PLAYERS } from './keys'
import { Scores, quoteSize } from './Review'
import { play } from './sfx'
import { browserSpeech } from './speech'
import { Awning } from './Stall'
import { Tourist } from './Tourist'

export const CAST: { id: TouristId; name: string; is: string }[] = [
  { id: 'grandpa', name: 'Walter', is: 'misses his cat' },
  { id: 'backpacker', name: 'Max', is: 'hates spending' },
  { id: 'influencer', name: 'Bella', is: 'wants it free' },
]

const STEPS: { key: 'talk' | 'chot' | 'cutIn'; title: string; text: string }[] = [
  { key: 'talk', title: 'Hold and talk', text: 'Sell in English. Say a price and a good reason.' },
  { key: 'chot', title: vi.gameName, text: `Close the deal once the scale passes ${CHOT_MIN_INTEREST}.` },
  { key: 'cutIn', title: vi.cutIn, text: "Cut in on your rival's turn, once a round." },
]

/** A short silent round, so a first-time visitor sees the game before playing it. */
function HowToPlay() {
  const small = useRef<HTMLVideoElement>(null)
  const large = useRef<HTMLVideoElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const open = () => {
    small.current?.pause()
    dialog.current?.showModal()
    if (!large.current) return
    large.current.currentTime = 0
    // A browser may refuse to start it. The controls are there for that.
    large.current.play().catch(() => {})
  }
  const closed = () => {
    large.current?.pause()
    if (!calm) small.current?.play().catch(() => {})
  }
  return (
    <>
      <button className="howto" onClick={open} aria-label="Watch how to play, 15 seconds, no sound">
        <video ref={small} src="/how-to-play.mp4" poster="/how-to-play.jpg" autoPlay={!calm} muted loop playsInline />
        <b>How to play</b>
      </button>
      <dialog
        ref={dialog}
        className="howto-large"
        aria-label="How to play"
        onClose={closed}
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
      >
        <video ref={large} src="/how-to-play.mp4" poster="/how-to-play.jpg" preload="none" muted loop playsInline controls />
        <button className="big" onClick={() => dialog.current?.close()}>
          Got it
        </button>
      </dialog>
    </>
  )
}

export type Play = (mode: MatchMode, touristId?: TouristId) => void

export function Title(props: {
  play: Play
  ready: boolean
  typing: boolean
  setTyping: (typing: boolean) => void
  /** Goes to the two-device screen. */
  online: () => void
}) {
  const { play: start, ready, typing, setTyping } = props
  return (
    <main className="title">
      <h1 className="marquee">{vi.gameName}</h1>
      <p className="tagline">Two stalls. One impossible tourist. The best English closes the deal.</p>

      <div className="arena">
        <HowToPlay />
        <div className="cast">
          {CAST.map(({ id, name, is }) => (
            <button key={id} disabled={!ready} onClick={() => start('quick', id)}>
              <Tourist id={id} expression="happy" />
              <span className="plate">
                <b>Sell to {name}</b>
                <span>{is}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="title-bar">
        <button className="big" disabled={!ready} onClick={() => start('full')}>
          Play all three
        </button>
        <button className="plain" onClick={props.online}>
          Play on two laptops
        </button>
        {browserSpeech ? (
          <button className="plain" aria-pressed={typing} onClick={() => setTyping(!typing)}>
            {typing ? 'Typing is on. Use the microphone' : 'No microphone? Type instead'}
          </button>
        ) : (
          <p>This browser cannot hear speech, so you will type. Use Chrome or Edge to talk.</p>
        )}
      </div>

      <ul className="how">
        {STEPS.map(({ key, title, text }) => (
          <li key={key}>
            <span className="keys">
              {PLAYERS.map((player) => (
                <span key={player} className={`for-${player}`}>
                  {player} <kbd>{KEYS[player][key]}</kbd>
                </span>
              ))}
            </span>
            <b>{title}</b>
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </main>
  )
}

/** Seen only while the browser asks for the microphone, or after a refresh at that moment. */
export function Lobby(props: {
  asking: boolean
  start: (withMic: boolean) => void
  leave: () => void
}) {
  return (
    <main className="notice">
      <h2>{props.asking ? 'Let the market hear you' : 'Ready to open?'}</h2>
      <p>
        {props.asking
          ? 'Choose "Allow" when your browser asks for the microphone.'
          : 'Your stalls are set up.'}
      </p>
      {!props.asking && browserSpeech && (
        <button className="big" onClick={() => props.start(true)}>
          Open the stalls
        </button>
      )}
      <div className="row">
        <button onClick={() => props.start(false)}>Type instead</button>
        <button onClick={props.leave}>Back</button>
      </div>
    </main>
  )
}

export function MatchEnd({ view, leave }: { view: GameView; leave: () => void }) {
  const { winner, totals, bonuses, feedback } = view
  useEffect(() => play(winner === 'draw' ? 'sold' : 'chot'), [winner])
  const rain = useMemo(
    () =>
      Array.from({ length: 26 }, () => ({
        left: `${Math.random() * 100}%`,
        animationDelay: `${Math.random() * 4}s`,
        animationDuration: `${3 + Math.random() * 3}s`,
      })),
    [],
  )
  const nobodySold = totals.A === 0 && totals.B === 0
  const stall = (player: PlayerId) => {
    const mine = feedback?.[player]
    return (
      <div className={`podium podium-${player} ${winner === player ? 'winner' : ''}`}>
        <Awning player={player} />
        <div className="letter">{player}</div>
        <div className="podium-wall">
          <p className="total">{formatMoney(totals[player])}</p>
          <p>
            {totals[player] < 0 ? 'lost, bravely' : 'profit'}
            {bonuses[player] > 0 && `, ${formatMoney(bonuses[player])} of it for saying it better`}
          </p>
          {mine?.best ? (
            <div className="best">
              <h3 lang="vi">{vi.bestLine}</h3>
              <blockquote className={quoteSize(mine.best.text)}>{mine.best.text}</blockquote>
            </div>
          ) : (
            <p className="silent">Never said a word.</p>
          )}
          {mine && <Scores averages={mine.averages} />}
        </div>
      </div>
    )
  }
  return (
    <main className={`match-end ${winner === 'draw' ? 'draw' : ''}`}>
      {winner !== 'draw' && (
        <div className="rain" aria-hidden="true">
          {rain.map((style: CSSProperties, i) => (
            <span key={i} style={style}>
              $
            </span>
          ))}
        </div>
      )}
      <h1 className="marquee small">{winner === 'draw' ? "It's a draw!" : `Stall ${winner} wins!`}</h1>
      <div className="podiums">
        {stall('A')}
        {stall('B')}
      </div>
      {nobodySold && <p className="tagline">Nobody sold a thing. The tourists send their regards.</p>}
      <button className="big" onClick={leave}>
        Play again
      </button>
    </main>
  )
}
