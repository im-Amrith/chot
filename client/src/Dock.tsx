import { useEffect, useRef, useState } from 'react'
import { formatMoney } from '@chot/shared'
import type { ClientMessage, GameView, PlayerId } from '@chot/shared'
import { KEYS } from './keys'
import { startLevel } from './micLevel'
import type { Talk } from './useTalk'

interface DockProps {
  view: GameView
  talk: Talk | null
  /** The rival's words so far, in a two-device game. */
  live: { player: PlayerId; text: string } | null
  /** Holding their talk key before their turn has opened. */
  early: PlayerId | null
  send: (message: ClientMessage) => void
  showText: boolean
  onTextSent: () => void
  /** Opens the best and better lines after the round. */
  openReview: () => void
}

/** The big subtitles, and under them what to do next. */
export function Dock(props: DockProps) {
  const { view, talk, live } = props
  const { phase, line, lastPitch, tourist } = view

  let speaker: PlayerId | 'tourist' = 'tourist'
  let text = line?.text ?? ''
  if (talk) {
    speaker = talk.player
    text = talk.text
  } else if (rivalTalking(view)) {
    speaker = rivalTalking(view)!
    text = live?.player === speaker ? live.text : ''
  } else if (phase === 'judging' && lastPitch) {
    speaker = lastPitch.player
    text = lastPitch.transcript
  }

  return (
    <footer className="dock">
      <div className={`subtitle by-${speaker}`}>
        <b className="speaker">{speaker === 'tourist' ? tourist.name : `Stall ${speaker}`}</b>
        <p className={text.length > 150 ? 'longest' : text.length > 105 ? 'long' : ''} aria-live="polite">
          {text || (talk ? <span className="hint">Speak now, in English</span> : speaker !== 'tourist' && <span className="hint">...</span>)}
        </p>
      </div>
      <div className="action">
        <Action {...props} />
      </div>
    </footer>
  )
}

/** The rival, while they pitch on their own device. */
function rivalTalking({ online, phase, currentPlayer }: GameView): PlayerId | null {
  return online && phase === 'recording' && currentPlayer !== online.you ? currentPlayer : null
}

/** Their clock runs on their device, so this one is a close copy. */
function RivalTalking({ player, seconds }: { player: PlayerId; seconds: number }) {
  const [endsAt] = useState(() => Date.now() + seconds * 1000)
  return (
    <>
      <p>Stall {player} is talking. Listen for a weak spot</p>
      <Countdown endsAt={endsAt} seconds={seconds} stopped={false} />
    </>
  )
}

function Action({ view, talk, early, send, showText, onTextSent, openReview }: DockProps) {
  const { phase, currentPlayer, notice, result, tourist } = view

  if (talk) {
    return (
      <>
        <MicLevel />
        <p>{talk.finishing ? 'Got it...' : `Stall ${talk.player} is talking`}</p>
        <Countdown endsAt={talk.endsAt} seconds={view.pitchSeconds} stopped={talk.finishing} />
      </>
    )
  }

  const rival = rivalTalking(view)
  if (rival) return <RivalTalking player={rival} seconds={view.pitchSeconds} />

  if (phase === 'roundEnd' && result) {
    return (
      <>
        <p className="result">
          {result.outcome === 'sold' ? (
            <>
              Stall {result.winner} sells for {formatMoney(result.price)}.{' '}
              {result.profit < 0
                ? `That loses ${formatMoney(-result.profit)}!`
                : `Profit: ${formatMoney(result.profit)}`}
            </>
          ) : (
            `${tourist.name} walks away. Nobody earns anything.`
          )}
        </p>
        <button className="big" onClick={openReview}>
          Hear the gossip
        </button>
      </>
    )
  }

  if (phase === 'waiting' && currentPlayer && view.online && currentPlayer !== view.online.you) {
    const { you } = view.online
    const mine = view.players[you]
    return (
      <p className={`prompt for-${currentPlayer}`}>
        Stall {currentPlayer} goes next.{' '}
        {mine.cutInBlockedBy === null && (
          <>
            <kbd>{KEYS[you].cutIn}</kbd> to cut in{mine.chotBlockedBy === null && ', '}
          </>
        )}
        {mine.chotBlockedBy === null && (
          <>
            <kbd>{KEYS[you].chot}</kbd> to close the deal
          </>
        )}
      </p>
    )
  }

  if (phase === 'waiting' && currentPlayer) {
    if (showText) {
      return (
        <TextPitch
          // A new box for each turn, so it is always empty and focused.
          key={`${currentPlayer}${view.isCutIn}${view.line?.id}`}
          player={currentPlayer}
          onSend={(transcript) => {
            send({ type: 'pitch', player: currentPlayer, transcript })
            onTextSent()
          }}
        />
      )
    }
    return (
      <p className={`prompt for-${currentPlayer}`}>
        {notice === 'retry' && <em>I didn't hear anything. Try again, it's free. </em>}
        {notice === 'pitchLost' && <em>Still nothing, so that pitch is lost. </em>}
        Stall {currentPlayer}: hold <kbd>{KEYS[currentPlayer].talk}</kbd> and sell! You have{' '}
        {view.pitchSeconds} seconds
      </p>
    )
  }

  if (phase === 'judging') return <p>{tourist.name} is thinking...</p>
  return (
    <p>
      {tourist.name} is talking.{' '}
      {currentPlayer && early === currentPlayer
        ? `Stall ${early}: keep holding, your microphone opens next.`
        : currentPlayer && `Stall ${currentPlayer} is next.`}
    </p>
  )
}

const BARS = 11

/** Drawn straight to the page on every frame, without re-rendering React. */
export function MicLevel() {
  const box = useRef<HTMLDivElement>(null)
  useEffect(
    () =>
      startLevel((level) => {
        const bars = box.current?.children ?? []
        for (let i = 0; i < bars.length; i++) {
          // Tallest in the middle, like a voice.
          const fromMiddle = Math.abs(i - (BARS - 1) / 2) / (BARS / 2)
          const height = 0.12 + level * (1 - fromMiddle * 0.65) * (0.8 + Math.random() * 0.2)
          ;(bars[i] as HTMLElement).style.transform = `scaleY(${Math.min(1, height)})`
        }
      }),
    [],
  )
  return (
    <div className="mic" ref={box} role="img" aria-label="Microphone level">
      {Array.from({ length: BARS }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  )
}

export function Countdown({ endsAt, seconds, stopped }: { endsAt: number; seconds: number; stopped: boolean }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (stopped) return
    const timer = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(timer)
  }, [stopped])
  const left = Math.max(0, (endsAt - now) / 1000)
  const whole = Math.ceil(left)
  return (
    <div className={`countdown ${whole <= 3 ? 'hurry' : ''}`} role="timer" aria-label={`${whole} seconds left`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="42" />
        <circle
          className="left"
          cx="50"
          cy="50"
          r="42"
          pathLength="1"
          strokeDasharray="1"
          strokeDashoffset={1 - left / seconds}
        />
      </svg>
      <b>{whole}</b>
    </div>
  )
}

function TextPitch({ player, onSend }: { player: PlayerId; onSend: (text: string) => void }) {
  const [text, setText] = useState('')
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (text.trim()) onSend(text)
      }}
    >
      <input
        autoFocus
        value={text}
        maxLength={300}
        aria-label={`Stall ${player}'s pitch`}
        placeholder={`Stall ${player}: type your pitch and press Enter`}
        onChange={(event) => setText(event.target.value)}
      />
      <button className="big" type="submit">
        Say it
      </button>
    </form>
  )
}
