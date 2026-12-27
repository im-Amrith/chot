import { useCallback, useEffect, useRef, useState } from 'react'
import { CHOT_MIN_INTEREST, formatMoney, vi } from '@chot/shared'
import type {
  ClientMessage,
  Emotion,
  GameView,
  PlayerId,
  ServerError,
  TouristId,
} from '@chot/shared'
import { browserSpeech, requestMicrophone, type SpeechProblem } from './speech'
import { useGame } from './useGame'
import { useTalk, type Talk } from './useTalk'
import { useTouristVoice } from './useTouristVoice'

const KEYS: Record<PlayerId, { talk: string; chot: string; cutIn: string }> = {
  A: { talk: 'Q', chot: 'W', cutIn: 'E' },
  B: { talk: 'P', chot: 'O', cutIn: 'I' },
}
const PLAYERS: PlayerId[] = ['A', 'B']

const FACES: Record<Emotion, string> = {
  happy: '😊',
  amused: '😏',
  confused: '😕',
  annoyed: '😠',
  shocked: '😱',
  bored: '😑',
}

const ERRORS: Partial<Record<ServerError, string>> = {
  noPrice: `Say a price first, then press ${vi.gameName}`,
  cutInOnOwnTurn: "It's your turn already. Just talk!",
  cutInAlreadyUsed: `You have already used ${vi.cutIn} this round.`,
  cutInPending: 'Wait for the other cut-in to finish.',
  notYourTurn: "It's not your turn.",
  roomNotFound: 'That game has ended. Start a new one.',
}

const PROBLEMS: Record<SpeechProblem, string> = {
  denied:
    'The microphone is blocked. Allow it from the icon in the address bar, or type your pitch below.',
  noMicrophone: 'No microphone was found. Plug one in, or type your pitch below.',
  network: 'Speech recognition could not reach the internet. Type your pitch below, or try again.',
  other: 'Speech recognition stopped working. Type your pitch below, or try again.',
}

const TOAST_MS = 5000

export function App() {
  const [toast, setToast] = useState<string | null>(null)
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), TOAST_MS)
    return () => clearTimeout(timer)
  }, [toast])

  // Timing races such as a key pressed twice need no message.
  const { view, connected, rejoining, send, leave } = useGame((error) => {
    const text = ERRORS[error]
    if (text) setToast(text)
  })

  /** Keeps the text box open for the whole game when the mic cannot be used. */
  const [textOnly, setTextOnly] = useState(browserSpeech === null)
  const [textOpen, setTextOpen] = useState(false)
  const onProblem = useCallback((problem: SpeechProblem) => {
    setToast(PROBLEMS[problem])
    setTextOpen(true)
  }, [])

  useTouristVoice(view, send)
  const { talk, begin, end } = useTalk(view, send, {
    onTap: () => setToast('Hold the key down while you speak.'),
    onProblem,
  })

  const toggleText = useCallback(() => setTextOpen((open) => !open), [])
  const early = useKeys({ view, talkingPlayer: talk?.player ?? null, send, begin, end, toggleText })

  const startGame = async (withMic: boolean) => {
    const problem = withMic && browserSpeech ? await requestMicrophone() : null
    if (problem) setToast(PROBLEMS[problem])
    setTextOnly(!withMic || browserSpeech === null || problem !== null)
    send({ type: 'start' })
  }

  let screen
  if (rejoining) screen = <p className="center">Returning to your game...</p>
  else if (!view) screen = <Title send={send} connected={connected} />
  else if (view.phase === 'lobby') screen = <Lobby view={view} startGame={startGame} leave={leave} />
  else if (view.phase === 'matchEnd') screen = <MatchEnd view={view} leave={leave} />
  else {
    screen = (
      <Market
        view={view}
        talk={talk}
        early={early}
        send={send}
        begin={begin}
        end={end}
        showText={(textOnly || textOpen) && view.phase === 'waiting' && !talk}
        onTextSent={() => setTextOpen(false)}
      />
    )
  }

  return (
    <>
      {!connected && (
        <p className="banner" role="status">
          Connecting to the server...
        </p>
      )}
      {view && view.ai !== 'live' && (
        <span className="badge">{view.ai === 'mock' ? 'Mock AI' : 'AI offline: scripted reply'}</span>
      )}
      {screen}
      {toast && (
        <p className="toast" role="alert">
          {toast}
        </p>
      )}
    </>
  )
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
function useKeys(actions: KeyActions): PlayerId | null {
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

function Title({ send, connected }: { send: (message: ClientMessage) => void; connected: boolean }) {
  const quick: [TouristId, string][] = [
    ['backpacker', 'Max, who is stingy'],
    ['grandpa', 'Walter, who misses his cat'],
    ['influencer', 'Bella, who is almost famous'],
  ]
  return (
    <main className="center">
      <h1>{vi.gameName}</h1>
      <p>Two market stalls. One impossible tourist. The best English closes the deal.</p>
      <h2>Full match</h2>
      <button className="big" disabled={!connected} onClick={() => send({ type: 'create', mode: 'full' })}>
        Play 3 tourists
      </button>
      <h2>Quick round</h2>
      <div className="row">
        {quick.map(([touristId, label]) => (
          <button
            key={touristId}
            disabled={!connected}
            onClick={() => send({ type: 'create', mode: 'quick', touristId })}
          >
            {label}
          </button>
        ))}
      </div>
    </main>
  )
}

function Lobby(props: {
  view: GameView
  startGame: (withMic: boolean) => Promise<void>
  leave: () => void
}) {
  const [asking, setAsking] = useState(false)
  return (
    <main className="center">
      <h1>{vi.gameName}</h1>
      <p>
        Take turns to persuade the tourist, out loud, in English. Always say a price. The highest
        profit wins.
      </p>
      <table>
        <thead>
          <tr>
            <th>Move</th>
            <th>Stall A</th>
            <th>Stall B</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Hold to talk</td>
            <td>
              <kbd>{KEYS.A.talk}</kbd>
            </td>
            <td>
              <kbd>{KEYS.B.talk}</kbd>
            </td>
          </tr>
          <tr>
            <td>
              <b>{vi.gameName}</b> Close the deal. Needs {CHOT_MIN_INTEREST} interest and a fair price
            </td>
            <td>
              <kbd>{KEYS.A.chot}</kbd>
            </td>
            <td>
              <kbd>{KEYS.B.chot}</kbd>
            </td>
          </tr>
          <tr>
            <td>
              <b>{vi.cutIn}</b> Cut in on your rival's turn, once a round
            </td>
            <td>
              <kbd>{KEYS.A.cutIn}</kbd>
            </td>
            <td>
              <kbd>{KEYS.B.cutIn}</kbd>
            </td>
          </tr>
        </tbody>
      </table>
      {browserSpeech ? (
        <button
          className="big"
          disabled={asking}
          onClick={() => {
            setAsking(true)
            void props.startGame(true).finally(() => setAsking(false))
          }}
        >
          Start with microphone
        </button>
      ) : (
        <p>This browser cannot listen to speech. Use Chrome or Edge on a computer, or type.</p>
      )}
      {asking && <p>Choose "Allow" when the browser asks for the microphone.</p>}
      <div className="row">
        <button onClick={() => void props.startGame(false)}>Start with typing</button>
        <button onClick={props.leave}>Back</button>
      </div>
    </main>
  )
}

interface MarketProps {
  view: GameView
  talk: Talk | null
  /** Holding their talk key before their turn has opened. */
  early: PlayerId | null
  send: (message: ClientMessage) => void
  begin: (player: PlayerId) => void
  end: (player: PlayerId) => void
  showText: boolean
  onTextSent: () => void
}

function Market({ view, talk, early, send, begin, end, showText, onTextSent }: MarketProps) {
  const { tourist, line, currentPlayer } = view
  const stall = (player: PlayerId) => (
    <Stall player={player} view={view} talking={talk !== null} send={send} begin={begin} end={end} />
  )
  return (
    <main className="market">
      <header>
        Tourist {view.roundNumber} of {view.roundCount}. Profit: Stall A {formatMoney(view.totals.A)},
        Stall B {formatMoney(view.totals.B)}
      </header>
      {stall('A')}
      <section className="tourist">
        <h2>{tourist.name}</h2>
        <p>{tourist.personality}</p>
        <div className={`face ${view.phase === 'judging' ? 'thinking' : ''}`} role="img" aria-label={line?.emotion ?? 'waiting'}>
          {view.phase === 'judging' ? '🤔' : FACES[line?.emotion ?? 'happy']}
        </div>
        <p className="mood">{view.phase === 'judging' ? 'thinking...' : line?.emotion}</p>
        <blockquote aria-live="polite">
          {view.phase === 'judging' ? <ThinkingDots /> : line?.text}
        </blockquote>
      </section>
      {stall('B')}
      <footer>
        <Status view={view} talk={talk} early={early} send={send} />
        {showText && currentPlayer && (
          <TextPitch
            // A new box for each turn, so it is always empty and focused.
            key={`${currentPlayer}${view.isCutIn}${line?.id}`}
            player={currentPlayer}
            onSend={(transcript) => {
              send({ type: 'pitch', player: currentPlayer, transcript })
              onTextSent()
            }}
          />
        )}
      </footer>
    </main>
  )
}

function ThinkingDots() {
  return (
    <span className="dots" aria-label="Thinking">
      <i>.</i>
      <i>.</i>
      <i>.</i>
    </span>
  )
}

function Stall(props: {
  player: PlayerId
  view: GameView
  talking: boolean
  send: (message: ClientMessage) => void
  begin: (player: PlayerId) => void
  end: (player: PlayerId) => void
}) {
  const { player, view, talking, send, begin, end } = props
  const { interest, price, pitchesUsed, chotBlockedBy, cutInBlockedBy } = view.players[player]
  const keys = KEYS[player]
  const waiting = view.phase === 'waiting' && !talking
  const isTurn = view.currentPlayer === player
  const isTalkTime = view.phase === 'waiting' || view.phase === 'recording'
  const turnLabel = !isTalkTime ? 'Next' : view.isCutIn ? 'Cutting in' : 'Your turn'
  const change = view.lastChange?.player === player ? view.lastChange.delta : null
  // Clicking must not keep focus, or the space bar would press the button again.
  const click = (type: 'chot' | 'cutIn') => (event: { currentTarget: HTMLElement }) => {
    event.currentTarget.blur()
    send({ type, player })
  }
  return (
    <section className={`stall ${isTurn ? 'turn' : ''}`} aria-label={`Stall ${player}`}>
      <h2>
        Stall {player} {isTurn && <span className="tag">{turnLabel}</span>}
      </h2>
      <p>{view.tourist.itemName}</p>
      <p>Cost to you: {formatMoney(view.tourist.itemCost)}</p>
      <p className="price">{price === null ? 'No price yet' : formatMoney(price)}</p>
      <label>
        Interest: <b>{interest}</b>
        {change !== null && ` (${change >= 0 ? '+' : ''}${change})`}
        <meter min={0} max={100} low={50} high={CHOT_MIN_INTEREST} optimum={100} value={interest} />
      </label>
      <p>Pitches used: {pitchesUsed} of 3</p>
      <button
        disabled={!browserSpeech || !isTurn || (!waiting && !talking)}
        onPointerDown={() => begin(player)}
        onPointerUp={() => end(player)}
        onPointerLeave={() => end(player)}
      >
        <kbd>{keys.talk}</kbd> Hold to talk
      </button>
      <button disabled={!waiting || chotBlockedBy !== null} onClick={click('chot')}>
        <kbd>{keys.chot}</kbd> {vi.gameName}
      </button>
      <button disabled={!waiting || cutInBlockedBy !== null} onClick={click('cutIn')}>
        <kbd>{keys.cutIn}</kbd> {vi.cutIn}
      </button>
    </section>
  )
}

function Status({ view, talk, early, send }: Pick<MarketProps, 'view' | 'talk' | 'early' | 'send'>) {
  const { phase, currentPlayer, notice, lastPitch, result, tourist } = view

  if (talk) {
    return (
      <div className="status">
        <p>
          🎤 Stall {talk.player} {talk.finishing ? 'finishing...' : 'is talking. '}
          {!talk.finishing && <Countdown endsAt={talk.endsAt} />}
        </p>
        <p className="transcript">{talk.text || 'Speak now...'}</p>
      </div>
    )
  }

  if (phase === 'roundEnd' && result) {
    return (
      <div className="status">
        <p className="transcript">
          {result.outcome === 'sold'
            ? `${result.how === 'chot' ? `${vi.gameName} ` : ''}Stall ${result.winner} sells for ${formatMoney(result.price)}. Profit: ${formatMoney(result.profit)}`
            : `${tourist.name} walks away. Nobody earns anything.`}
        </p>
        <button className="big" onClick={() => send({ type: 'next' })}>
          {view.roundNumber < view.roundCount ? 'Next tourist' : 'See the result'}
        </button>
      </div>
    )
  }

  return (
    <div className="status">
      {phase === 'waiting' && currentPlayer && (
        <p className="prompt">
          {notice === 'retry' && "I didn't hear anything. Try again, it's free. "}
          {notice === 'pitchLost' && 'Still nothing, so that pitch is lost. '}
          Stall {currentPlayer}: hold <kbd>{KEYS[currentPlayer].talk}</kbd> and talk, up to{' '}
          {view.pitchSeconds} seconds
        </p>
      )}
      {(phase === 'intro' || phase === 'reply') && (
        <p>
          {tourist.name} is talking.{' '}
          {currentPlayer && early === currentPlayer
            ? `Stall ${early}: keep holding, your microphone opens next.`
            : 'Listen!'}
        </p>
      )}
      {phase === 'judging' && <p>{tourist.name} is thinking...</p>}
      {lastPitch && (
        <p className="transcript">
          Stall {lastPitch.player}: "{lastPitch.transcript}"
        </p>
      )}
    </div>
  )
}

function Countdown({ endsAt }: { endsAt: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(timer)
  }, [])
  return <b>{Math.max(0, Math.ceil((endsAt - now) / 1000))}s left</b>
}

function TextPitch({ player, onSend }: { player: PlayerId; onSend: (text: string) => void }) {
  const [text, setText] = useState('')
  return (
    <form
      className="row"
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
      <button type="submit">Say it</button>
    </form>
  )
}

function MatchEnd({ view, leave }: { view: GameView; leave: () => void }) {
  return (
    <main className="center">
      <h1>{view.winner === 'draw' ? "It's a draw!" : `Stall ${view.winner} wins!`}</h1>
      <p className="transcript">
        Stall A: {formatMoney(view.totals.A)}. Stall B: {formatMoney(view.totals.B)}
      </p>
      <button className="big" onClick={leave}>
        Play again
      </button>
    </main>
  )
}
