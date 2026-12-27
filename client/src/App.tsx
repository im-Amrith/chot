import { useCallback, useEffect, useState } from 'react'
import { vi } from '@chot/shared'
import type { ServerError } from '@chot/shared'
import { Backdrop } from './Backdrop'
import { useKeys } from './keys'
import { Market } from './Market'
import { closeMicrophone } from './micLevel'
import { Lobby, MatchEnd, Title, type Play } from './Screens'
import { isMuted, setMuted } from './sfx'
import { Review } from './Review'
import { browserSpeech, requestMicrophone, type SpeechProblem } from './speech'
import { useGame } from './useGame'
import { useTalk } from './useTalk'
import { useTouristVoice } from './useTouristVoice'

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

  /** Chosen on the title screen. */
  const [typing, setTyping] = useState(false)
  /** Keeps the text box open for the whole game when the mic cannot be used. */
  const [textOnly, setTextOnly] = useState(browserSpeech === null)
  const [textOpen, setTextOpen] = useState(false)
  const [asking, setAsking] = useState(false)
  const onProblem = useCallback((problem: SpeechProblem) => {
    setToast(PROBLEMS[problem])
    setTextOpen(true)
  }, [])

  /** The round whose feedback this player has opened. */
  const [reviewed, setReviewed] = useState('')
  const thisRound = view ? `${view.code}${view.roundNumber}` : ''
  const reviewing = view?.phase === 'roundEnd' && reviewed === thisRound

  const speaking = useTouristVoice(view, send)
  const { talk, begin, end } = useTalk(view, reviewing, send, {
    onSilence: () => setToast("We didn't hear anything. Try again, it's free."),
    onTap: () => setToast('Hold the key down while you speak.'),
    onProblem,
  })
  const toggleText = useCallback(() => setTextOpen((open) => !open), [])
  const early = useKeys({ view, reviewing, talkingPlayer: talk?.player ?? null, send, begin, end, toggleText })

  const isPlaying = view !== null && view.phase !== 'matchEnd'
  useEffect(() => {
    if (!isPlaying) closeMicrophone()
  }, [isPlaying])

  const start = async (withMic: boolean) => {
    const useMic = withMic && browserSpeech !== null
    setAsking(useMic)
    const problem = useMic ? await requestMicrophone() : null
    setAsking(false)
    if (problem) setToast(PROBLEMS[problem])
    setTextOnly(!useMic || problem !== null)
    send({ type: 'start' })
  }
  const playNow: Play = (mode, touristId) => {
    send({ type: 'create', mode, touristId })
    void start(!typing)
  }

  let screen
  if (rejoining) screen = <p className="notice">Returning to your stall...</p>
  else if (!view) {
    screen = <Title play={playNow} ready={connected} typing={typing} setTyping={setTyping} />
  } else if (view.phase === 'lobby') {
    screen = <Lobby asking={asking} start={(withMic) => void start(withMic)} leave={leave} />
  } else if (view.phase === 'matchEnd') screen = <MatchEnd view={view} leave={leave} />
  else if (reviewing && view.feedback) {
    screen = (
      <Review
        // Opens fresh for each round.
        key={thisRound}
        view={view}
        feedback={view.feedback}
        talk={talk}
        send={send}
        begin={begin}
        end={end}
        showText={textOnly || textOpen}
      />
    )
  } else {
    screen = (
      <Market
        view={view}
        talk={talk}
        early={early}
        speaking={speaking}
        send={send}
        begin={begin}
        end={end}
        showText={(textOnly || textOpen) && view.phase === 'waiting' && !talk}
        onTextSent={() => setTextOpen(false)}
        openReview={() => setReviewed(thisRound)}
      />
    )
  }

  return (
    <>
      <Backdrop />
      {screen}
      <div className="badges">
        {view && view.ai !== 'live' && (
          <span className="badge">{view.ai === 'mock' ? 'Mock AI' : 'AI offline: scripted reply'}</span>
        )}
        {!connected && (
          <span className="badge" role="status">
            Connecting to the server...
          </span>
        )}
      </div>
      <MuteButton />
      {toast && (
        <p className="toast" role="alert">
          {toast}
        </p>
      )}
    </>
  )
}

function MuteButton() {
  const [muted, setMutedState] = useState(isMuted)
  return (
    <button
      className="mute"
      aria-label="Sound effects"
      aria-pressed={!muted}
      title={muted ? 'Turn sound effects on' : 'Turn sound effects off'}
      onClick={(event) => {
        event.currentTarget.blur()
        setMuted(!muted)
        setMutedState(!muted)
      }}
    >
      <svg viewBox="0 0 48 40" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 14 H12 L23 5 V35 L12 26 H4Z" fill="currentColor" />
        <path d={muted ? 'M32 13 L45 27 M45 13 L32 27' : 'M31 13 Q36 20 31 27 M38 7 Q48 20 38 33'} />
      </svg>
    </button>
  )
}
