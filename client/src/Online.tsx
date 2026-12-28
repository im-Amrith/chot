import { useEffect, useState, type FormEvent } from 'react'
import { otherPlayer } from '@chot/shared'
import type { GameView, OnlineView } from '@chot/shared'
import type { VoiceStatus } from './liveVoice'
import type { Play } from './Screens'
import { CAST } from './Screens'
import { Awning } from './Stall'

const CODE_LENGTH = 4

/** The code in an invitation link, or an empty string. */
export const invitedTo = () =>
  (new URLSearchParams(location.search).get('room') ?? '').toUpperCase().slice(0, CODE_LENGTH)

function Headphones() {
  return (
    <p className="headphones">
      <svg viewBox="0 0 48 44" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round">
        <path d="M7 30 V22 A17 17 0 0 1 41 22 V30" />
        <path d="M7 27 V38 H13 V27Z M41 27 V38 H35 V27Z" fill="currentColor" strokeLinejoin="round" />
      </svg>
      <span>
        <b>Wear headphones, both of you.</b> Otherwise the microphones hear the tourist and each other.
      </span>
    </p>
  )
}

/** Where a two-device game starts: open a market, or join one. */
export function Door(props: {
  ready: boolean
  /** From an invitation link. */
  code: string
  open: Play
  join: (code: string) => void
  back: () => void
}) {
  const { ready, open, join, back } = props
  const [code, setCode] = useState(props.code)
  const invited = props.code !== ''

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (code.length === CODE_LENGTH) join(code)
  }
  return (
    <main className="notice door">
      <h2>{invited ? 'Your rival is waiting' : 'Play on two laptops'}</h2>
      <Headphones />
      {!window.isSecureContext && (
        <p className="warning">
          This address is not secure, so your browser will block the microphone. Open the game from an
          https:// address, or type your pitches.
        </p>
      )}
      <div className="doors">
        <form onSubmit={submit}>
          <h3>Join a rival</h3>
          <label htmlFor="code">Their 4-letter code</label>
          <input
            id="code"
            className="code-box"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            value={code}
            onChange={(event) =>
              setCode(event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH))
            }
          />
          <button className="big" type="submit" disabled={!ready || code.length !== CODE_LENGTH}>
            Join
          </button>
        </form>
        {!invited && (
          <div>
            <h3>Or invite one</h3>
            <p>Choose who you will both sell to</p>
            {CAST.map(({ id, name, is }) => (
              <button key={id} disabled={!ready} onClick={() => open('quick', id)}>
                {name}, {is}
              </button>
            ))}
            <button disabled={!ready} onClick={() => open('full')}>
              All three, one after another
            </button>
          </div>
        )}
      </div>
      <button onClick={back}>Back</button>
    </main>
  )
}

const VOICE: Record<VoiceStatus, string> = {
  off: 'Live voice connects when you are both here.',
  connecting: 'Connecting live voice...',
  on: 'Live voice is on. Say hello!',
  listenOnly: 'You can hear your rival, but they cannot hear you: no microphone.',
  needsClick: 'Click anywhere to hear your rival.',
  failed: 'Live voice is not connecting. Still trying. You can play without it.',
  unavailable: 'Live voice is not set up on this server. You can play without it.',
}

/** What to say during the game. Nothing, when it simply works. */
export const VOICE_BADGE: Partial<Record<VoiceStatus, string>> = {
  connecting: 'Connecting live voice...',
  listenOnly: 'Your rival cannot hear you',
  needsClick: 'Click to hear your rival',
  failed: 'Live voice lost, trying again',
  unavailable: 'No live voice',
}

/** Both players wait here until the host starts. */
export function OnlineLobby(props: {
  view: GameView
  online: OnlineView
  asking: boolean
  voice: VoiceStatus
  start: () => void
  leave: () => void
}) {
  const { view, online, asking, voice, start, leave } = props
  const { you, seats } = online
  const rival = otherPlayer(you)
  const rivalHere = seats[rival] === 'here'
  const [copied, setCopied] = useState(false)
  const link = `${location.origin}/?room=${view.code}`
  const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1'

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      // The link is on the screen, so it can still be copied by hand.
      setCopied(false)
    }
  }
  const goods = view.roundCount > 1 ? 'all three tourists' : view.tourist.name
  return (
    <main className="notice door lobby">
      <h2>{rivalHere ? 'Both stalls are ready' : 'Invite your rival'}</h2>
      {you === 'A' && !rivalHere && (
        <>
          <p className="code" aria-label={`Room code ${view.code.split('').join(' ')}`}>
            {view.code}
          </p>
          <div className="link">
            <code>{link}</code>
            <button onClick={() => void copy()}>{copied ? 'Copied' : 'Copy link'}</button>
          </div>
          {isLocal && <p className="small-print">This link only opens on this computer.</p>}
        </>
      )}
      <div className="seats">
        {(['A', 'B'] as const).map((player) => (
          <div key={player} className={`seat seat-${player} ${seats[player]}`}>
            <Awning player={player} />
            <div className="letter">{player}</div>
            <p>
              <b>{player === you ? 'You' : 'Your rival'}</b>
              <span>
                {seats[player] === 'here' ? 'Ready' : seats[player] === 'away' ? 'Reconnecting...' : 'Not here yet'}
              </span>
            </p>
          </div>
        ))}
      </div>
      {!rivalHere && <Headphones />}
      <p role="status">{asking ? 'Choose "Allow" when your browser asks for the microphone.' : VOICE[voice]}</p>
      {you === 'A' ? (
        rivalHere && (
          <button className="big" disabled={asking} onClick={start}>
            Open the stalls
          </button>
        )
      ) : (
        <p>Stall A opens the market. You will both sell to {goods}.</p>
      )}
      <button onClick={leave}>Leave</button>
    </main>
  )
}

/** Covers the game while the rival is missing. */
export function RivalMissing({ online, leave }: { online: OnlineView; leave: () => void }) {
  const rival = otherPlayer(online.you)
  const { holdMs } = online
  const gone = online.seats[rival] === 'gone'
  const [left, setLeft] = useState(0)
  useEffect(() => {
    if (holdMs === null) return
    const end = Date.now() + holdMs
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)))
    tick()
    const timer = setInterval(tick, 250)
    return () => clearInterval(timer)
  }, [holdMs])
  return (
    <div className="missing" role="alert">
      <div className="notice">
        <h2>{gone ? 'Your rival has packed up' : 'Your rival lost the connection'}</h2>
        <p>
          {gone
            ? 'Stall ' + rival + ' is closed. Start a new game to play again.'
            : `Holding stall ${rival} for ${left} more ${left === 1 ? 'second' : 'seconds'}. The game is paused.`}
        </p>
        <button className={gone ? 'big' : ''} onClick={leave}>
          {gone ? 'Back to the start' : 'Leave the game'}
        </button>
      </div>
    </div>
  )
}
