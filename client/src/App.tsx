import { useCallback, useEffect, useRef, useState } from 'react'
import { otherPlayer, vi } from '@chot/shared'
import type { ServerError } from '@chot/shared'
import { Backdrop } from './Backdrop'
import { useKeys } from './keys'
import { Market } from './Market'
import { closeMicrophone } from './micLevel'
import { Door, OnlineLobby, RivalMissing, VOICE_BADGE, invitedTo } from './Online'
import { Lobby, MatchEnd, Title, type Play } from './Screens'
import { isMuted, setMuted } from './sfx'
import { Review } from './Review'
import { browserSpeech, requestMicrophone, type SpeechProblem } from './speech'
import { useGame } from './useGame'
import { useLiveVoice } from './useLiveVoice'
import { useTalk } from './useTalk'
import { useTouristVoice, type AgentVoice } from './useTouristVoice'

const ERRORS: Partial<Record<ServerError, string>> = {
  noPrice: `Say a price first, then press ${vi.gameName}`,
  cutInOnOwnTurn: "It's your turn already. Just talk!",
  cutInAlreadyUsed: `You have already used ${vi.cutIn} this round.`,
  cutInPending: 'Wait for the other cut-in to finish.',
  notYourTurn: "It's not your turn.",
  roomNotFound: 'That game has ended. Start a new one.',
  wrongCode: 'No game has that code. Check the four letters with your rival.',
  roomFull: 'That game already has two players. Ask for a new code, or invite someone yourself.',
  slowDown: 'That was a lot of tries. Take a phở break and come back in a few minutes.',
  replaced: 'Your stall is now open in another tab.',
}

const PROBLEMS: Record<SpeechProblem, string> = {
  denied:
    'The microphone is blocked. Allow it from the icon in the address bar, or type your pitch below.',
  noMicrophone: 'No microphone was found. Plug one in, or type your pitch below.',
  busy: 'Another program is using the microphone. Close it and try again, or type your pitch below.',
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
  const { view, connected, rejoining, live, send, leave, getGrant } = useGame((error) => {
    const text = ERRORS[error]
    if (text) setToast(text)
  })

  /** Chosen on the title screen. */
  const [typing, setTyping] = useState(false)
  /** Keeps the text box open for the whole game when the mic cannot be used. */
  const [textOnly, setTextOnly] = useState(browserSpeech === null)
  const [textOpen, setTextOpen] = useState(false)
  const [asking, setAsking] = useState(false)
  const releaseMic = useRef<() => boolean>(() => false)
  const onProblem = useCallback((problem: SpeechProblem) => {
    // The game needs the player's words more than the rival needs to hear them.
    if ((problem === 'noMicrophone' || problem === 'other') && releaseMic.current()) {
      setToast("Your microphone can't do two jobs, so your rival no longer hears you. Try your pitch again.")
      return
    }
    setToast(PROBLEMS[problem])
    setTextOpen(true)
  }, [])

  /** The round whose feedback this player has opened. */
  const [reviewed, setReviewed] = useState('')
  const thisRound = view ? `${view.code}${view.roundNumber}` : ''
  const reviewing = view?.phase === 'roundEnd' && reviewed === thisRound

  const agentVoice = useRef<AgentVoice | null>(null)
  const speaking = useTouristVoice(view, send, agentVoice)
  const { talk, begin, end } = useTalk(view, reviewing, send, {
    onSilence: () => setToast("We didn't hear anything. Try again, it's free."),
    onTap: () => setToast('Hold the key down while you speak.'),
    onProblem,
  })
  const toggleText = useCallback(() => setTextOpen((open) => !open), [])
  const early = useKeys({ view, reviewing, talkingPlayer: talk?.player ?? null, send, begin, end, toggleText })

  /** The two-device screen, with the code from an invitation link. Null when it is closed. */
  const [door, setDoor] = useState<string | null>(() => invitedTo() || null)
  const online = view?.online ?? null
  const onlineCode = online ? view!.code : null
  /** The two-device room for which the microphone question has been settled. */
  const [micSettled, setMicSettled] = useState<string | null>(null)
  const wantsMic = !typing && browserSpeech !== null
  useEffect(() => {
    if (!onlineCode) return setMicSettled(null)
    setDoor(null)
    if (location.search) history.replaceState(null, '', location.pathname)
    let left = false
    void askForMic(wantsMic).then(() => !left && setMicSettled(onlineCode))
    return () => {
      left = true
    }
    // Asked once for each room.
  }, [onlineCode])

  const together = online !== null && Object.values(online.seats).every((s) => s === 'here' || s === 'away')
  const touristHasFloor = view?.phase === 'intro' || view?.phase === 'reply' || speaking
  const voice = useLiveVoice({
    room: together && micSettled === onlineCode ? onlineCode : null,
    withMic: !textOnly,
    ducked: touristHasFloor || talk !== null,
    getGrant,
  })
  releaseMic.current = voice.releaseMic
  agentVoice.current = voice

  const isPlaying = view !== null && view.phase !== 'matchEnd'
  useEffect(() => {
    if (!isPlaying) closeMicrophone()
  }, [isPlaying])

  const askForMic = async (withMic: boolean) => {
    const useMic = withMic && browserSpeech !== null
    setAsking(useMic)
    const problem = useMic ? await requestMicrophone() : null
    setAsking(false)
    if (problem) setToast(PROBLEMS[problem])
    setTextOnly(!useMic || problem !== null)
  }
  const start = async (withMic: boolean) => {
    await askForMic(withMic)
    send({ type: 'start' })
  }
  const playNow: Play = (mode, touristId) => {
    send({ type: 'create', mode, touristId })
    void start(!typing)
  }

  let screen
  if (rejoining) screen = <p className="notice">Returning to your stall...</p>
  else if (!view && door !== null) {
    screen = (
      <Door
        ready={connected}
        code={door}
        open={(mode, touristId) => send({ type: 'createOnline', mode, touristId })}
        join={(code) => send({ type: 'joinOnline', code })}
        back={() => {
          setDoor(null)
          if (location.search) history.replaceState(null, '', location.pathname)
        }}
      />
    )
  } else if (!view) {
    screen = (
      <Title
        play={playNow}
        ready={connected}
        typing={typing}
        setTyping={setTyping}
        online={() => setDoor('')}
      />
    )
  } else if (view.phase === 'lobby' && online) {
    screen = (
      <OnlineLobby
        view={view}
        online={online}
        asking={asking}
        voice={voice.status}
        start={() => send({ type: 'start' })}
        leave={leave}
      />
    )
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
        live={live}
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

  const rivalSeat = online?.seats[otherPlayer(online.you)]
  const rivalMissing =
    rivalSeat === 'gone' ? view?.phase !== 'matchEnd' : rivalSeat === 'away' && isPlaying && view.phase !== 'lobby'
  const voiceBadge = online && view?.phase !== 'lobby' ? VOICE_BADGE[voice.status] : undefined

  return (
    <>
      <Backdrop />
      {screen}
      {online && rivalMissing && <RivalMissing online={online} leave={leave} />}
      <div className="badges">
        {view && view.ai !== 'live' && (
          <span className="badge">{view.ai === 'mock' ? 'Mock AI' : 'AI offline: scripted reply'}</span>
        )}
        {voiceBadge && <span className="badge">{voiceBadge}</span>}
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
