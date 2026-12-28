import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { PITCH_SECONDS, SAY_IT_BETTER_BONUS, formatMoney, otherPlayer, vi } from '@chot/shared'
import type { ClientMessage, Feedback, GameView, PlayerId } from '@chot/shared'
import { Countdown, MicLevel } from './Dock'
import { KEYS, PLAYERS } from './keys'
import { play } from './sfx'
import { browserSpeech } from './speech'
import { Awning } from './Stall'
import type { Talk } from './useTalk'
import { browserVoice } from './voice'

const MOODS: Record<NonNullable<Feedback['best']>['mood'], string> = {
  great: 'Smooth!',
  good: 'Not bad!',
  brave: 'Brave!',
}

const SCORES = [
  ['clarity', 'Clear'],
  ['politeness', 'Polite'],
  ['persuasion', 'Persuasive'],
] as const

/** Long quotes shrink, so they are never cut short. */
export const quoteSize = (text: string) => (text.length > 160 ? 'longest' : text.length > 80 ? 'long' : '')

export function Scores({ averages }: { averages: Feedback['averages'] }) {
  if (!averages) return null
  return (
    <dl className="scores">
      {SCORES.map(([key, label]) => (
        <div key={key}>
          <dt>{label}</dt>
          <dd>{averages[key]}</dd>
          <i style={{ transform: `scaleX(${averages[key] / 10})` }} />
        </div>
      ))}
    </dl>
  )
}

/** Shrinks a card's text until everything is visible, because pitches and tips can be long. */
function useFit() {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const outer = box.current
    const inner = outer?.firstElementChild
    if (!outer || !(inner instanceof HTMLElement)) return
    const fit = () => {
      for (let zoom = 1; zoom >= 0.6; zoom -= 0.04) {
        inner.style.zoom = String(zoom)
        if (outer.scrollHeight <= outer.clientHeight) return
      }
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(outer)
    return () => observer.disconnect()
  }, [])
  return box
}

interface ReviewProps {
  view: GameView
  feedback: NonNullable<GameView['feedback']>
  talk: Talk | null
  send: (message: ClientMessage) => void
  begin: (player: PlayerId) => void
  end: (player: PlayerId) => void
  showText: boolean
}

/** After each round: best lines, better lines, and a dollar for saying one of them. */
export function Review(props: ReviewProps) {
  const { view, feedback, talk, send } = props
  const { online } = view
  /** The better sentence being read out. */
  const [hearing, setHearing] = useState<string | null>(null)
  useEffect(() => () => browserVoice.cancel(), [])

  const hear = (id: string, text: string) => {
    setHearing(id)
    void browserVoice.speak(text, 'guide').then(() => setHearing((now) => (now === id ? null : now)))
  }

  return (
    <main className="review">
      <div className="cards">
        {PLAYERS.map((player) => (
          <Card
            key={player}
            {...props}
            player={player}
            mine={feedback[player]}
            hearing={hearing}
            hear={hear}
          />
        ))}
      </div>
      <button
        className="big"
        disabled={talk !== null || (online?.ready[online.you] ?? false)}
        onClick={() => send({ type: 'next' })}
      >
        {online?.ready[online.you]
          ? `Waiting for stall ${otherPlayer(online.you)}...`
          : view.roundNumber < view.roundCount
            ? 'Next tourist'
            : 'Who won?'}
      </button>
      {online?.ready[otherPlayer(online.you)] && (
        <p className="rival-ready">Stall {otherPlayer(online.you)} is ready</p>
      )}
    </main>
  )
}

interface CardProps extends ReviewProps {
  player: PlayerId
  mine: Feedback
  hearing: string | null
  hear: (id: string, text: string) => void
}

function Card({ player, mine, view, talk, send, begin, end, showText, hearing, hear }: CardProps) {
  const { best, improvements, averages } = mine
  const { won, tries } = view.better[player]
  const body = useFit()

  const lastWon = useRef(won)
  const lastTries = useRef(tries)
  useEffect(() => {
    if (won !== null && lastWon.current === null) play('sold')
    else if (tries > lastTries.current) play('flip')
    lastWon.current = won
    lastTries.current = tries
  }, [won, tries])

  return (
    <section className={`card card-${player}`} aria-label={`Stall ${player}`}>
      <Awning player={player} />
      <div className="letter">{player}</div>
      <div className="card-body" ref={body}>
        <div className="card-fit">
          {best ? (
            <div className="best">
              <h3>
                <span lang="vi">{vi.bestLine}</span>
                <span className="mood">{MOODS[best.mood]}</span>
              </h3>
              <blockquote className={quoteSize(best.text)}>{best.text}</blockquote>
            </div>
          ) : (
            <p className="silent">Said nothing. Very mysterious.</p>
          )}

          {improvements.map(({ said, better, whyVi }, i) => {
            const id = `${player}${i}`
            return (
              <div key={id} className={`better ${won === i ? 'won' : ''}`}>
                <p className="said">
                  {said === best?.text ? (
                    'Even your best line can go up a notch:'
                  ) : (
                    <>
                      You said: <q>{said}</q>
                    </>
                  )}
                </p>
                <p className={`line ${quoteSize(better)}`}>{better}</p>
                <button
                  className="hear"
                  aria-label={`Hear it: ${better}`}
                  disabled={talk !== null}
                  onClick={(event) => {
                    event.currentTarget.blur()
                    hear(id, better)
                  }}
                >
                  {hearing === id ? 'Playing' : 'Hear it'}
                </button>
                <p className="why" lang="vi">
                  {whyVi}
                </p>
                {won === i && <span className="bonus-mark">+{formatMoney(SAY_IT_BETTER_BONUS)}</span>}
              </div>
            )
          })}
          {best && improvements.length === 0 && <p className="silent">Nothing to fix. Show-off.</p>}

          <Scores averages={averages} />
        </div>
      </div>
      {improvements.length > 0 && (
        <SayBetter
          player={player}
          view={view}
          talk={talk}
          send={send}
          begin={begin}
          end={end}
          showText={showText}
          either={improvements.length > 1}
        />
      )}
    </section>
  )
}

type SayBetterProps = Pick<ReviewProps, 'view' | 'talk' | 'send' | 'begin' | 'end' | 'showText'> & {
  player: PlayerId
  either: boolean
}

function SayBetter({ player, view, talk, send, begin, end, showText, either }: SayBetterProps) {
  const { won, heard } = view.better[player]
  const [text, setText] = useState('')
  const bonus = formatMoney(SAY_IT_BETTER_BONUS)

  if (won !== null) return <div className="say-better done">{bonus} earned. Beautifully said!</div>
  if (view.online && view.online.you !== player) {
    return (
      <div className="say-better rival">
        <p>Your rival can earn {bonus} by saying {either ? 'either' : 'the'} better line.</p>
      </div>
    )
  }

  if (talk?.player === player) {
    return (
      <div className="say-better">
        <MicLevel />
        <p className="live">{talk.text || 'Speak now'}</p>
        <Countdown endsAt={talk.endsAt} seconds={PITCH_SECONDS} stopped={talk.finishing} />
      </div>
    )
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    send({ type: 'sayBetter', player, transcript: text })
    setText('')
  }
  return (
    <div className="say-better">
      {showText || !browserSpeech ? (
        <form onSubmit={submit}>
          <input
            value={text}
            maxLength={300}
            aria-label={`Stall ${player} says it better`}
            placeholder={`Type ${either ? 'either' : 'the'} better line for ${bonus}`}
            onChange={(event) => setText(event.target.value)}
          />
          <button type="submit">Say it</button>
        </form>
      ) : (
        <button
          className="talk"
          disabled={talk !== null}
          onPointerDown={() => begin(player)}
          onPointerUp={() => end(player)}
          onPointerLeave={() => end(player)}
        >
          <kbd>{KEYS[player].talk}</kbd> Hold and say {either ? 'either' : 'the'} better line: +{bonus}
        </button>
      )}
      {heard !== null && (
        <p className="heard">
          Nearly! We caught <q>{heard}</q>. Have another go.
        </p>
      )}
    </div>
  )
}
