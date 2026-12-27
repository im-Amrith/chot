/** Player speech to text. Swap `browserSpeech` for another implementation to change the source. */
export interface SpeechToText {
  start(handlers: SpeechHandlers): SpeechSession
}

export type SpeechProblem = 'denied' | 'noMicrophone' | 'network' | 'other'

export interface SpeechHandlers {
  /** The whole transcript so far, including words that may still change. */
  onTranscript(text: string): void
  /** Listening has failed and stopped. */
  onProblem(problem: SpeechProblem): void
}

export interface SpeechSession {
  /** Stops listening and resolves with the final transcript, which may be empty. */
  stop(): Promise<string>
  /** Stops listening and throws the words away. */
  abort(): void
}

// Not in TypeScript's DOM types. Only the parts we use.
interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

type RecognitionClass = new () => Recognition

/** How long to wait for the last words after the key is released. */
const FINAL_WORDS_MS = 1500
/** Pause before listening again when the browser stops early. */
const RESTART_MS = 150

const PROBLEMS: Record<string, SpeechProblem> = {
  'not-allowed': 'denied',
  'service-not-allowed': 'denied',
  'audio-capture': 'noMicrophone',
  network: 'network',
  'language-not-supported': 'other',
}

function startSession(Recognizer: RecognitionClass, handlers: SpeechHandlers): SpeechSession {
  /** Words from earlier recognisers in this session. */
  let earlier = ''
  let current = ''
  let recognition: Recognition | null = null
  let restart: ReturnType<typeof setTimeout> | undefined
  let closed = false
  let finish: ((text: string) => void) | null = null

  const text = () => `${earlier} ${current}`.replace(/\s+/g, ' ').trim()

  function close(): void {
    closed = true
    clearTimeout(restart)
    recognition?.abort()
    recognition = null
  }

  function fail(problem: SpeechProblem): void {
    close()
    // If the player has already let go, whatever we heard is the answer.
    if (finish) finish(text())
    else handlers.onProblem(problem)
  }

  function listen(): void {
    const own = new Recognizer()
    recognition = own
    own.lang = 'en-US'
    own.continuous = true
    own.interimResults = true
    own.onresult = (event) => {
      if (closed) return
      current = Array.from(event.results, (result) => result[0]?.transcript ?? '').join(' ')
      handlers.onTranscript(text())
    }
    own.onerror = ({ error }) => {
      const problem = PROBLEMS[error]
      // Others, such as "no-speech", simply end this recogniser and we listen again.
      if (!closed && problem) fail(problem)
    }
    own.onend = () => {
      if (closed) return
      recognition = null
      earlier = text()
      current = ''
      if (finish) {
        close()
        finish(earlier)
      } else restart = setTimeout(listen, RESTART_MS)
    }
    try {
      own.start()
    } catch {
      fail('other')
    }
  }

  listen()

  return {
    stop: () =>
      new Promise((resolve) => {
        if (closed || !recognition) {
          close()
          resolve(text())
          return
        }
        finish = resolve
        recognition.stop()
        setTimeout(() => {
          if (closed) return
          close()
          resolve(text())
        }, FINAL_WORDS_MS)
      }),
    abort: close,
  }
}

const Recognizer: RecognitionClass | undefined =
  (window as { SpeechRecognition?: RecognitionClass }).SpeechRecognition ??
  (window as { webkitSpeechRecognition?: RecognitionClass }).webkitSpeechRecognition

/** Null when the browser cannot transcribe speech. */
export const browserSpeech: SpeechToText | null = Recognizer
  ? { start: (handlers) => startSession(Recognizer, handlers) }
  : null

/** Asks for the microphone before the game starts, so the prompt never interrupts a pitch. */
export async function requestMicrophone(): Promise<SpeechProblem | null> {
  // Undefined on plain http, except on localhost.
  if (!navigator.mediaDevices) return 'denied'
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    for (const track of stream.getTracks()) track.stop()
    return null
  } catch (error) {
    const name = error instanceof DOMException ? error.name : ''
    if (name === 'NotAllowedError') return 'denied'
    return name === 'NotFoundError' ? 'noMicrophone' : 'other'
  }
}
